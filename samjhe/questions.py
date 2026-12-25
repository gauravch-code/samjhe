"""Carry a patient's question to a doctor, and the doctor's answer back.

The patient only asks. Their link says who they are, so the doctor sees the question next to that
patient's reports. The doctor's name comes from the sealed link, so nobody can change it.
"""

import asyncio
import re
import secrets
import time
from dataclasses import replace
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

from . import passes, relay
from .alerts import alert
from .asked import GONE, Answer, Question, changing, every, find, save, waiting
from .check import FOOD_WORDS, every_number, times_said
from .clinic import BAD_PASS, Given, Patient, allowed, find_patient, patients_of, show_report
from .languages import VOICES, Language
from .models import Food, Medicine
from .relay import TAKEN, Key
from .reply import say, words_from
from .sarvam import SarvamError

MOST_WAITING = 5  # for one patient
MOST_QUESTIONS = 60  # for one patient, while they are kept
MAX_TEXT = 600

NOT_HEARD = ("nothing", "Nothing was heard. Please say it again.")
BAD_DETAILS = ("details", "Please check the medicine details.")

router = APIRouter()
MEDICINES = TypeAdapter(Annotated[list[Medicine], Field(max_length=30)])


# ---------- The doctor's page ----------


class Opened(BaseModel):
    doctor: Given
    language: Language


class Chosen(BaseModel):
    doctor: Given
    question: Key
    draft: Key = ""


class OneReport(BaseModel):
    doctor: Given
    question: Key
    report: Key


@router.post("/api/doctor/practice")
async def practice_doctor(request: Request):
    first, second = passes.practice()
    await relay.set_helps(request, second, True)
    return {"doctor": passes.write(first)}


async def _translate(request: Request, owner: passes.Pass, question: Question, language: Language) -> Question:
    """Each text is translated once, however often the page asks."""

    def missing(question: Question) -> bool:
        return language not in question.shown or bool(question.back and language not in question.back_shown)

    async def put(text: str, ready: dict[Language, str]) -> None:
        if text and language not in ready:
            try:
                ready[language] = await request.app.state.sarvam.pass_on(text, question.language, language)
            except SarvamError:
                ready[language] = ""  # the doctor sees the patient's own words, and is told

    if not missing(question):
        return question
    try:
        async with changing(request, owner, question.id) as question:
            await put(question.said, question.shown)
            await put(question.back, question.back_shown)
    except HTTPException:
        pass  # removed in the meantime
    return question


@router.post("/api/doctor/inbox")
async def inbox(request: Request, opened: Opened):
    who, language = allowed(opened.doctor, "doctor"), opened.language
    relay.seen(who)
    own = {patient.id: patient for patient in await patients_of(request, who)}
    mine = [(who, question) for question in await every(request, who) if question.patient in own]
    others = await relay.taken(request, who)
    texts = await asyncio.gather(*(_translate(request, owner, question, language) for owner, question in mine + others))

    async def card(owner: passes.Pass, question: Question) -> dict:
        ours = owner.room == who.room
        patient = own[question.patient] if ours else await find_patient(request, owner.room, question.patient)
        about = patient.model_dump(include={"id", "name", "note", "reports"})
        if not ours and question.state == "understood":
            about.update(note="", reports=[])  # this doctor's part is over
        return {
            "id": question.id,
            "state": question.state,
            "stage": question.stage,
            "told": question.told,
            "minutes": int((time.time() - question.made) / 60),
            "patient": about,
            "medicines": question.medicines,
            "language": question.language,
            "said": question.said,
            "shown": question.shown.get(language, ""),
            "said_differs": _lost(question.said, question.shown.get(language, "")),
            "answer": question.answer.said if question.answer else "",
            "back": question.back,
            "back_shown": question.back_shown.get(language, ""),
            "back_differs": _lost(question.back, question.back_shown.get(language, "")),
            "of": None if ours else owner.about(),  # whose patient this really is
            "by": question.helper.about() if ours and question.helper else None,  # who is answering instead
        }

    cards = [await card(owner, question) for (owner, _), question in zip(mine + others, texts, strict=True)]
    helps, chosen = await relay.helps(request, who), await relay.settings(request, who)
    # Before accepting, a doctor learns only that somebody needs help, in which language, and since when.
    offers = [
        {"id": q.id, "language": q.language, "minutes": int((time.time() - q.made) / 60)}
        for owner, q in (await waiting(request) if helps else [])
        if relay.offered(owner, q, who)
    ]
    answer = {**who.about(), "questions": cards, "offers": offers, "helps": helps, "wait": chosen.wait}
    if who.name == passes.SECOND and who.practice:
        return {**answer, "assistant": "", "tries": [], "second_link": ""}
    # Only a practice doctor may open a patient's or a colleague's page, to see every side.
    people = sorted(own.values(), key=lambda patient: -patient.made) if who.practice else []
    tries = [{"name": p.name, "link": who.for_patient(p.id)} for p in people]
    second = passes.write(who.colleague()) if who.practice else ""
    return {**answer, "assistant": who.for_assistant(), "tries": tries, "second_link": second}


@router.post("/api/doctor/report")
async def give_report(request: Request, wanted: OneReport):
    """A report opens only through a question that this doctor may answer."""
    who = allowed(wanted.doctor, "doctor")
    owner = await relay.owner_of(request, who, wanted.question)
    question = await find(request, owner, wanted.question)
    if owner.room != who.room and (question.state == "understood" or not question.helper or question.helper.room != who.room):
        raise HTTPException(403, TAKEN)
    patient = await find_patient(request, owner.room, question.patient)
    if not patient or wanted.report not in [report.id for report in patient.reports]:
        raise HTTPException(404, GONE)
    return await show_report(request, owner.room, wanted.report)


def _answering(question: Question, owner: passes.Pass, who: passes.Pass) -> None:
    """Only one doctor answers: the one who accepted, or else the patient's own."""
    if (question.helper or owner).room != who.room:
        raise HTTPException(409, TAKEN)


# Doctors say these in many ways, and a translation often swaps one for another.
SAME = [
    (r"\btonight\b", "night"),
    (r"\b(twice|both|couple)\b|दोनों|दुबारा|दोबारा|రెండిం\w*|రెండూ|రెండుసార్లు|இரண்டும்|இருமுறை", " 2 "),
    (r"అరగంట", "సగం గంట"),
    # "It makes you sleepy" is not a time of day.
    (r"\b(sleep|drows|bed)\w*|नींद|सोने|నిద్ర\w*|పడుకు\w*|தூக்க\w*|தூங்\w*", ""),
    (r"\b(thrice)\b|तीनों|మూడుసార్లు|மூன்றும்", " 3 "),
]


def _plainer(text: str) -> str:
    for words, same in SAME:
        text = re.sub(words, same, text, flags=re.IGNORECASE)
    return text


def _before_or_after(text: str) -> set[Food]:
    words = set(re.findall(r"[^\s.,!?;:।]+", text.lower()))
    return {food for food, options in FOOD_WORDS.items() if words & set(options)}


def _differs(said: str, answer: str) -> bool:
    """True if a number, a time of day or a "before" or "after" may have changed on the way.

    "One" is left out, because "a tablet" and "one tablet" mean the same.
    """
    said, answer = _plainer(said), _plainer(answer)
    return (
        every_number(said) - {1.0} != every_number(answer) - {1.0}
        or times_said(said, set()) != times_said(answer, set())
        or _before_or_after(said) != _before_or_after(answer)
    )


def _lost(said: str, shown: str) -> bool:
    """The same check for what a patient said, so that the doctor does not trust a translation that lost something."""
    return bool(said and shown) and _differs(said, shown)


@router.post("/api/doctor/draft")
async def draft(
    request: Request,
    doctor: Annotated[str, Form(max_length=2_000)],
    question: Annotated[str, Form(max_length=60)],
    language: Annotated[Language, Form()],
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    """Translate the doctor's answer, and back again, so the doctor can check it before sending."""
    who = allowed(doctor, "doctor")
    owner = await relay.owner_of(request, who, question)
    asked = await find(request, owner, question)
    _answering(asked, owner, who)
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    sarvam = request.app.state.sarvam
    answer = await sarvam.pass_on(said, language, asked.language)
    back = await sarvam.pass_on(answer, asked.language, language)
    key = secrets.token_urlsafe(9)
    async with changing(request, owner, question) as asked:
        _answering(asked, owner, who)
        asked.since = time.time()  # nobody else is asked while this doctor is writing
        asked.drafts = {key: Answer(said=said, language=language, answer=answer)}  # only the newest can be sent
    # Either translation can slip. If only the one back did, the doctor must still look twice.
    differs = _differs(said, answer) or _differs(said, back)
    return {"draft": key, "said": said, "answer": answer, "back": back, "differs": differs}


@router.post("/api/doctor/send")
async def send(request: Request, chosen: Chosen):
    """Only a draft the doctor has seen can be sent."""
    who = allowed(chosen.doctor, "doctor")
    owner = await relay.owner_of(request, who, chosen.question)
    async with changing(request, owner, chosen.question) as asked:
        _answering(asked, owner, who)
        if chosen.draft not in asked.drafts:
            raise HTTPException(409, GONE)
        asked.answer = asked.drafts.pop(chosen.draft)
        asked.state, asked.back, asked.back_shown = "answered", "", {}
    # Only now is the answer saved, so only now can the alert open it.
    await alert(request, replace(owner, kind="person", patient=asked.patient), "ALERT_ANSWER", asked.id)
    return {"state": asked.state}


@router.post("/api/doctor/agree")
async def agree(request: Request, chosen: Chosen):
    """The doctor says that the patient understood."""
    who = allowed(chosen.doctor, "doctor")
    owner = await relay.owner_of(request, who, chosen.question)
    async with changing(request, owner, chosen.question) as asked:
        _answering(asked, owner, who)
        if asked.state != "said_back":
            raise HTTPException(409, GONE)
        asked.state = "understood"
    return {"state": asked.state}


# ---------- The patient's page ----------


class To(BaseModel):
    to: Given


class Mine(To):
    question: Key


async def _asking(request: Request, to: str) -> tuple[passes.Pass, Patient]:
    who = allowed(to, "person")
    if not (patient := await find_patient(request, who.room, who.patient)):
        raise HTTPException(403, BAD_PASS)  # the clinic removed them, or their time is over
    return who, patient


def _seen(question: Question, who: passes.Pass) -> dict:
    """A question as the patient sees it."""
    own = "here" if relay.here(replace(who, kind="doctor")) else "alerted" if question.reached else "away"
    reach = "taken" if question.helper else {"own": own, "nobody": "nobody"}.get(question.stage, "looking")
    by = question.helper.about() if question.helper else None
    return {**question.model_dump(include={"id", "state", "language", "said", "answer", "told"}), "reach": reach, "by": by}


@router.post("/api/ask/doctor")
async def which_doctor(request: Request, to: To):
    """Who this link is for, and what they asked before. Never their note or reports."""
    who, patient = await _asking(request, to.to)
    mine = [_seen(q, who) for q in await every(request, who, patient.id)]
    phone = (await relay.settings(request, who)).phone
    return {**who.about(), "patient": patient.name, "language": patient.language, "phone": phone, "questions": mine}


@router.post("/api/ask")
async def ask(
    request: Request,
    to: Annotated[str, Form(max_length=2_000)],
    language: Annotated[Language, Form()],
    medicines: Annotated[str, Form(max_length=20_000)] = "[]",
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    who, patient = await _asking(request, to)
    try:
        taking = MEDICINES.validate_json(medicines)
    except ValidationError:
        raise HTTPException(422, BAD_DETAILS) from None
    before = await every(request, who, patient.id)
    if len(before) >= MOST_QUESTIONS or sum(q.state != "understood" for q in before) >= MOST_WAITING:
        raise HTTPException(429, ("full", "Too many questions are waiting. Please call the doctor instead."))
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    question = Question(patient=patient.id, medicines=taking, language=language, said=said, shared=patient.share)
    await save(request, who, question)
    doctor = replace(who, kind="doctor", patient="")
    if await alert(request, doctor, "ALERT_QUESTION", question.id) or relay.here(doctor):
        async with changing(request, who, question.id) as question:
            question.reached = True
    return _seen(question, who)


@router.post("/api/ask/hear")
async def hear(request: Request, mine: Mine):
    """Read the doctor's answer aloud, always saying who it is from. Or say that nobody is free yet."""
    who = allowed(mine.to, "person")
    question = await find(request, who, mine.question)
    if not question.answer and question.stage == "nobody":
        return say(request, question.language, {}, VOICES[question.language].words.nobody(question.told))
    if not question.answer:
        raise HTTPException(404, GONE)
    words, name = VOICES[question.language].words, (question.helper or who).spoken_name
    texts = [words.doctor_says(name), question.answer.answer]
    if question.state == "answered":
        texts.append(words.SAY_BACK)
    return say(request, question.language, {}, *texts, printed=[name] if name else None)


@router.post("/api/ask/back")
async def say_back(
    request: Request,
    to: Annotated[str, Form(max_length=2_000)],
    question: Annotated[str, Form(max_length=60)],
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    """What the patient understood. The doctor judges it, not the app."""
    who = allowed(to, "person")
    asked = await find(request, who, question)
    if not asked.answer:
        raise HTTPException(409, GONE)
    said = (await words_from(request, asked.language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    async with changing(request, who, question) as asked:
        asked.back, asked.back_shown, asked.state = said, {}, "said_back"
    await alert(request, asked.helper or replace(who, kind="doctor", patient=""), "ALERT_BACK", question)
    return _seen(asked, who)
