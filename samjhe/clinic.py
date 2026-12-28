"""The assistant's page: add a patient with their reports, and get a link for that patient.

The doctor's page can do all of this too. A patient's link can do none of it.
"""

import asyncio
import json
import re
import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, Field

from . import config, passes
from .doctors import AGAIN, Given, allowed, still_answers
from .languages import Language
from .sarvam import MAX_PAGE_CHARS, SarvamError
from .store import DAY, KEEP, KEEP_PRACTICE

MOST_PATIENTS = 500  # for one doctor
MOST_IN_PRACTICE = 10
MOST_REPORTS = 12  # for one patient
MAX_REPORT_BYTES = 5_000_000
SAMPLES = config.ROOT / "samjhe" / "static" / "practice"
READ_BEFORE = config.ROOT / "samjhe" / "made_up_papers.json"  # what Document AI read on them

PHONE = r"^[+\d][\d -]{4,18}$|^$"

NO_NAME = ("agree", "Write the patient's name, and ask if they agree.")
NO_PATIENT = ("patient", "This patient is no longer here.")

router = APIRouter()


class Report(BaseModel):
    id: str
    kind: str


class Entry(BaseModel):
    """What a patient agreed to, or what the clinic corrected. Entries are only ever added.

    It says when, and from which page. It cannot say which person, because pages open with a link and not a sign-in.
    """

    at: float = Field(default_factory=time.time)
    what: Literal["agreed", "shares", "shares_not", "corrected"]
    page: str = ""  # assistant or doctor
    words: str = ""  # the sentence that was ticked, exactly as the page showed it
    before: dict[str, str] = {}  # what was corrected, as it was


class Patient(BaseModel):
    id: str = Field(default_factory=lambda: secrets.token_urlsafe(12))
    name: str
    note: str = ""
    language: Language
    reports: list[Report] = []
    share: bool = False  # may another checked doctor see the papers and answer?
    phone: str = ""
    read: bool = False  # the patient agreed that Sarvam reads the medicine names in their papers
    history: list[Entry] = []
    made: float = Field(default_factory=time.time)

    def noted(self, who: passes.Pass, what: str, **more) -> None:
        self.history.append(Entry(what=what, page=who.kind, **more))


def keep_for(who: passes.Pass) -> float:
    return KEEP_PRACTICE if who.practice else KEEP


async def save_patient(request: Request, who: passes.Pass, patient: Patient) -> None:
    data = patient.model_dump_json().encode()
    await request.app.state.store.save("patient", who.room, patient.id, data, made=patient.made, keep=keep_for(who))


async def find_patient(request: Request, room: str, key: str) -> Patient | None:
    data = await request.app.state.store.load("patient", room, key)
    return Patient.model_validate_json(data) if data else None


async def _patient(request: Request, who: passes.Pass, key: str) -> Patient:
    if not (found := await find_patient(request, who.room, key)):
        raise HTTPException(404, NO_PATIENT)
    return found


@asynccontextmanager
async def changing_patient(request: Request, who: passes.Pass, key: str):
    """One change to one patient. Refused if somebody else changed or removed them at the same moment."""
    store = request.app.state.store
    if not (found := await store.look("patient", who.room, key)):
        raise HTTPException(404, NO_PATIENT)
    patient = Patient.model_validate_json(found[0])
    yield patient
    data = patient.model_dump_json().encode()
    if not await store.save("patient", who.room, key, data, made=patient.made, keep=keep_for(who), old=found[1]):
        await _patient(request, who, key)  # says so if they were removed
        raise HTTPException(409, AGAIN)


def kind_of(data: bytes) -> str | None:
    """What a file really is, whatever its name says."""
    for start, kind in ((b"\xff\xd8\xff", "image/jpeg"), (b"\x89PNG\r\n\x1a\n", "image/png"), (b"%PDF-", "application/pdf")):
        if data.startswith(start):
            return kind
    return None


async def _save_reports(request: Request, who: passes.Pass, patient: Patient, files: list[UploadFile]) -> list[Report]:
    """Saves the files, but not yet that they belong to this patient."""
    ready = []
    for file in files:
        data = await file.read(MAX_REPORT_BYTES + 1)
        if len(data) > MAX_REPORT_BYTES:
            raise HTTPException(413, ("big_report", "One of the files is over 5 MB. Take a photo of it instead."))
        if not (kind := kind_of(data)):
            raise HTTPException(415, ("kind", "That file type cannot be read. Use a JPG or PNG photo, or a PDF."))
        ready.append((Report(id=secrets.token_urlsafe(12), kind=kind), data))
    if len(patient.reports) + len(ready) > MOST_REPORTS:
        raise HTTPException(422, ("many_reports", f"One patient can have {MOST_REPORTS} files at most."))
    store = request.app.state.store
    if not await store.has_room(sum(len(data) for _, data in ready), practice=who.practice):
        raise HTTPException(507, ("no_space", "There is no space left for reports. Remove patients you no longer need."))
    for report, data in ready:
        whole = report.kind.encode() + b"\n" + data
        # A report never outlives its patient.
        await store.save("report", who.room, report.id, whole, parent=patient.id, made=patient.made, keep=keep_for(who))
    return [report for report, _ in ready]


def _start_reading(request: Request, who: passes.Pass, patient: Patient, reports: list[Report]) -> None:
    if patient.read:
        for report in reports:
            reading = asyncio.create_task(_read_names(request, who, patient, report))
            _readings.add(reading)
            reading.add_done_callback(_readings.discard)


# ---------- Medicine names, so that the doctor's microphone spells them right ----------

_readings: set[asyncio.Task] = set()
MOST_NAMES = 60


async def _read_names(request: Request, who: passes.Pass, patient: Patient, report: Report) -> None:
    """The names are kept, and in the demo also the text, for the agent that looks through the papers (finder.py).

    A clinic can add hundreds of papers in a morning. They wait here for their turn, so that questions do not wait
    behind them. The paper is opened only then: hundreds of them would fill the memory, and some are removed by then.
    """
    sarvam = request.app.state.sarvam
    async with sarvam.papers:
        if not (whole := await request.app.state.store.load("report", who.room, report.id)):
            return
        try:
            text = await sarvam.read_paper(whole.partition(b"\n")[2], f"paper.{report.kind.split('/')[-1]}", report.kind)
            if who.practice and text.strip() and await find_patient(request, who.room, patient.id):
                kept = text[:MAX_PAGE_CHARS].encode()
                await request.app.state.store.save("text", who.room, f"text-{report.id}", kept, parent=patient.id, made=patient.made, keep=keep_for(who))
            found, _ = await sarvam.medicines_in(text)
        except SarvamError:
            return  # most papers have no medicines on them. The doctor can answer without this.
    if (names := [draft.name for draft in found]) and await find_patient(request, who.room, patient.id):
        kept = json.dumps(names).encode()
        await request.app.state.store.save("names", who.room, f"names-{report.id}", kept, parent=patient.id, made=patient.made, keep=keep_for(who))


async def text_of(request: Request, room: str, report: str) -> str:
    """What Sarvam read on a demo patient's paper, or nothing if it has not been read."""
    store = request.app.state.store
    if kept := await store.load("text", room, f"text-{report}"):
        return kept.decode()
    kind, _, name = (await store.load("report", room, report) or b"").partition(b"\n")
    return json.loads(READ_BEFORE.read_text("utf-8")).get(name.decode(), "") if kind == b"sample" else ""


def _as_said(name: str) -> str:
    """ "Tab. Dolo 650 mg" is said "Dolo 650"."""
    name = re.sub(r"^\s*(tab|tabs|tablet|cap|caps|capsule|syp|syr|syrup|inj|injection)\b[.\s]*", "", name, flags=re.I)
    return re.sub(r"(?<=\d)\s*(mg|mcg|ml|g|iu)\b", "", name, flags=re.I).strip(" .,-")[:60]


async def medicines_of(request: Request, room: str, patient: str, known: list[str]) -> list[str]:
    """What this patient takes: from their papers, and from what they scanned at home."""
    kept = await request.app.state.store.all("names", room, patient)
    names = [_as_said(name) for name in known + [name for names in kept for name in json.loads(names)]]
    return list({name.casefold(): name for name in names if len(name) > 2}.values())[:MOST_NAMES]


# ---------- A practice clinic starts with three made-up patients ----------

MADE_UP = [
    ("Lakshmi Amma", "71 years. Diabetes, and her kidneys are weak.", Language.TELUGU, ["lakshmi-prescription", "lakshmi-blood", "lakshmi-blood-june", "lakshmi-eyes"]),
    ("Ravi Kumar", "46 years. High blood pressure. Allergic to penicillin.", Language.HINDI, ["ravi-prescription", "ravi-blood"]),
    ("Farida Begum", "29 years. Five months pregnant. Low iron.", Language.ENGLISH, ["farida-prescription", "farida-blood"]),
]


async def fill_practice(request: Request, who: passes.Pass) -> None:
    store = request.app.state.store
    if not who.practice or who.name == passes.SECOND or await store.load("filled", who.room, f"filled-{who.room}"):
        return
    now = time.time()
    await store.save("filled", who.room, f"filled-{who.room}", b"yes", made=now, keep=KEEP_PRACTICE)
    for at, (name, note, language, samples) in enumerate(MADE_UP):
        patient = Patient(name=name, note=note, language=language, share=True, made=now - at)
        patient.noted(who, "agreed")
        patient.noted(who, "shares")
        for sample in samples:
            report = Report(id=secrets.token_urlsafe(12), kind="image/png")
            # The picture itself is part of the site, so only its name is kept.
            await store.save("report", who.room, report.id, f"sample\n{sample}".encode(), parent=patient.id, made=now, keep=KEEP_PRACTICE)
            patient.reports.append(report)
        await save_patient(request, who, patient)


# ---------- What the page asks for ----------


class Opened(BaseModel):
    clinic: Given


class About(Opened):
    patient: str = Field(max_length=60)


def shown(who: passes.Pass, patient: Patient) -> dict:
    left = (patient.made + keep_for(who) - time.time()) / DAY
    return {**patient.model_dump(exclude={"made", "read"}), "link": who.for_patient(patient.id), "days_left": max(1, round(left))}


async def patients_of(request: Request, who: passes.Pass) -> list[Patient]:
    await fill_practice(request, who)
    return [Patient.model_validate_json(data) for data in await request.app.state.store.all("patient", who.room)]


@router.post("/api/clinic/open")
async def open_clinic(request: Request, opened: Opened):
    who = await allowed(request, opened.clinic, "assistant", "doctor")
    patients = sorted(await patients_of(request, who), key=lambda patient: -patient.made)
    return {**who.about(), "clinic": who.clinic, "patients": [shown(who, patient) for patient in patients]}


@router.post("/api/clinic/patient")
async def add_patient(
    request: Request,
    clinic: Annotated[str, Form(max_length=2_000)],
    name: Annotated[str, Form(max_length=80)],
    language: Annotated[Language, Form()],
    agreed: Annotated[bool, Form()] = False,
    note: Annotated[str, Form(max_length=400)] = "",
    share: Annotated[bool, Form()] = False,
    phone: Annotated[str, Form(max_length=20, pattern=PHONE)] = "",
    words: Annotated[str, Form(max_length=1_000)] = "",
    share_words: Annotated[str, Form(max_length=1_000)] = "",
    files: Annotated[list[UploadFile], File()] = [],  # noqa: B006
):
    who = await allowed(request, clinic, "assistant", "doctor")
    await still_answers(request, who)
    patient = Patient(name=" ".join(name.split()), note=note.strip(), language=language, share=share, phone=phone, read=agreed)
    if not patient.name or not agreed:
        raise HTTPException(422, NO_NAME)
    if len(await request.app.state.store.all("patient", who.room)) >= (MOST_IN_PRACTICE if who.practice else MOST_PATIENTS):
        raise HTTPException(507, ("no_space", "There is no space left for reports. Remove patients you no longer need."))
    patient.noted(who, "agreed", words=words)
    if share:
        patient.noted(who, "shares", words=share_words)
    patient.reports = await _save_reports(request, who, patient, files)
    await save_patient(request, who, patient)
    _start_reading(request, who, patient, patient.reports)
    return shown(who, patient)


@router.post("/api/clinic/reports")
async def add_reports(
    request: Request,
    clinic: Annotated[str, Form(max_length=2_000)],
    patient: Annotated[str, Form(max_length=60)],
    files: Annotated[list[UploadFile], File()],
):
    who = await allowed(request, clinic, "assistant", "doctor")
    added = await _save_reports(request, who, await _patient(request, who, patient), files)
    async with changing_patient(request, who, patient) as found:
        found.reports += added
    _start_reading(request, who, found, added)
    return shown(who, found)


class Details(About):
    name: str = Field(max_length=80)
    phone: str = Field(max_length=20, pattern=PHONE)
    language: Language
    note: str = Field(max_length=400)


@router.post("/api/clinic/correct")
async def correct_patient(request: Request, wanted: Details):
    """Corrects what was written about a patient. Their papers, questions and link stay as they are."""
    who = await allowed(request, wanted.clinic, "assistant", "doctor")
    if not (name := " ".join(wanted.name.split())):
        raise HTTPException(422, NO_NAME)
    now = {"name": name, "phone": wanted.phone.strip(), "language": wanted.language, "note": wanted.note.strip()}
    async with changing_patient(request, who, wanted.patient) as patient:
        before = {field: str(getattr(patient, field)) for field, value in now.items() if getattr(patient, field) != value}
        if before:
            patient.noted(who, "corrected", before=before)
            for field, value in now.items():
                setattr(patient, field, value)
    return shown(who, patient)


async def show_report(request: Request, room: str, key: str) -> Response:
    """The report itself. It has no address of its own, so it opens only from a doctor's page."""
    if not (whole := await request.app.state.store.load("report", room, key)):
        raise HTTPException(404, NO_PATIENT)
    kind, _, data = whole.partition(b"\n")
    if kind == b"sample":
        kind, data = b"image/png", (SAMPLES / f"{data.decode()}.png").read_bytes()
    headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    return Response(data, media_type=kind.decode(), headers=headers)


@router.post("/api/clinic/remove")
async def remove_patient(request: Request, about: About):
    """Removes the patient, their reports and their questions. Their link stops working."""
    who = await allowed(request, about.clinic, "assistant", "doctor")
    await _patient(request, who, about.patient)
    await request.app.state.store.remove(about.patient)
    return {}
