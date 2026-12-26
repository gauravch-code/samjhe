"""When a doctor is busy, find another one. When nobody answers, make sure a person calls the patient.

1. The patient's own doctor is asked first. They can answer, or say that they are busy.
2. After that, or when the time they chose is over, doctors of the same clinic are asked.
3. Then every other checked doctor who said that they can help.
   In both steps only doctors with the same specialty: a heart patient's question never goes to a skin doctor.
4. If nobody accepts, the clinic and the family are told to call. The question stays open.

A group counts as asked only if somebody in it got an alert or has the page open. If nobody did, the
next one is asked at once, so the patient never waits for doctors who do not know about them.

Other doctors are asked only if the patient agreed, and see nothing about them before accepting.
"""

import asyncio
import os
import time
from dataclasses import replace
from types import SimpleNamespace
from typing import Annotated, Literal

from fastapi import APIRouter, FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

from . import config, doctors, passes
from .alerts import alert, place
from .asked import GONE, Question, changing, every, lasting, unfinished
from .clinic import PHONE, find_patient, keep_for
from .doctors import BAD_PASS, Given, allowed
from .store import DAY

HERE_SECONDS = 20  # open pages ask for news every few seconds
HELPERS_SECONDS = 3 * 60  # how long each group of other doctors has, before the next is asked too
ACCEPTED_SECONDS = 10 * 60  # how long a doctor who accepted has, before others are asked again
EVERY_SECONDS = 15
AWAKE_SECONDS = 5 * 60
ERASE_SECONDS = 60 * 60
MOST_TRIES = 10  # to alert the clinic and the family: after 1, 2, 4 minutes and so on, for 17 hours

TAKEN = ("taken", "Another doctor is already answering this.")

router = APIRouter()
Key = Annotated[str, Field(max_length=60)]
last_seen: dict[str, float] = {}  # when each doctor's or clinic's page last asked for news


def seen(who: passes.Pass) -> None:
    last_seen[place(who)] = time.monotonic()


def here(who: passes.Pass) -> bool:
    return time.monotonic() - last_seen.get(place(who), float("-inf")) < HERE_SECONDS


# ---------- What a doctor or clinic has chosen ----------


class Settings(BaseModel):
    wait: Literal[3, 10, 30] = 10  # minutes before other doctors are asked
    phone: str = ""  # the clinic's own number, which the patient can call
    voice: Literal["", "ready", "on"] = ""  # the doctor's own voice: recorded, then chosen for patients


async def settings(request: Request, who: passes.Pass) -> Settings:
    """People trying the site do not want to wait ten minutes."""
    data = await request.app.state.store.load("settings", who.room, f"settings-{who.room}")
    return Settings.model_validate_json(data) if data else Settings(wait=3 if who.practice else 10)


async def _keep(request: Request, who: passes.Pass, kind: str, room: str, key: str, data: bytes) -> None:
    keep = keep_for(who) if who.practice else 365 * DAY
    await request.app.state.store.save(kind, room, key, data, made=time.time(), keep=keep)


async def change_settings(request: Request, who: passes.Pass, **changes) -> None:
    new = (await settings(request, who)).model_copy(update=changes)
    await _keep(request, who, "settings", who.room, f"settings-{who.room}", new.model_dump_json().encode())


def _lists(who: passes.Pass) -> dict[str, str]:
    """Where a helping doctor is listed. A practice doctor is never listed among the real ones."""
    near = {f"near-{who.room}": who.group()}
    return near if who.practice else {**near, f"far-{who.room}": "everyone"}


async def helps(request: Request, who: passes.Pass) -> bool:
    return bool(await request.app.state.store.load("helper", who.group(), f"near-{who.room}"))


async def set_helps(request: Request, who: passes.Pass, on: bool) -> None:
    for key, room in _lists(who).items():
        if on:
            await _keep(request, who, "helper", room, key, passes.write(who).encode())
        else:
            await request.app.state.store.remove(key)


# ---------- From one doctor to the next ----------


async def _others(request: Request, owner: passes.Pass, question: Question, stage: str) -> list[passes.Pass]:
    if not question.specialty or (stage == "all" and owner.practice):
        return []
    found = await request.app.state.store.all("helper", owner.group() if stage == "clinic" else "everyone")
    listed = [doctor for data in found if (doctor := passes.read(data.decode(), "doctor"))]
    # As the list of doctors knows them today: their page may be closed, or their specialty corrected.
    today = await asyncio.gather(*(doctors.now(request, doctor) for doctor in listed))
    same = [doctor for doctor in today if doctor and doctor.specialty == question.specialty]
    free = [doctor for doctor in same if doctor.room not in (owner.room, *question.passed)]
    return free if stage == "clinic" else [doctor for doctor in free if doctor.group() != owner.group()]


def offered(owner: passes.Pass, question: Question, who: passes.Pass) -> bool:
    """May this doctor accept the question? They must also have said that they can help."""
    if who.room in (owner.room, *question.passed) or question.helper or question.state != "waiting" or not question.shared:
        return False
    if not question.specialty or question.specialty != who.specialty:
        return False
    if owner.group() == who.group():
        return question.stage != "own"
    return question.stage in ("all", "nobody") and not owner.practice and not who.practice


def _next(question: Question, gave_back: bool) -> tuple[str, ...]:
    """Whom to ask now. If a helping doctor gave it back, the others of that group are asked again."""
    if question.state == "said_back":
        return ("own",) if gave_back else ()
    if not question.shared:
        return ()
    return {"own": ("clinic", "all"), "clinic": ("clinic", "all"), "all": ("all",), "nobody": ("clinic", "all")}[question.stage][
        0 if gave_back or question.stage == "own" else 1 :
    ]


async def _move(request: Request, owner: passes.Pass, key: str, stage: str) -> Question | None:
    """None if somebody has answered or accepted it in the meantime."""
    async with changing(request, owner, key) as question:
        if question.helper or not question.open:
            return None
        question.stage, question.since = stage, time.time()
        question.told, question.tried, question.called = [], 0, False
        question.note("passed", to=[stage])
    return question


async def pass_on(request: Request, owner: passes.Pass, key: str, by: passes.Pass | None = None, now: float = 0) -> Question:
    """Ask the next group. `by` is the doctor who said that they are busy, if one did.

    `now` comes from the background task. It moves a question on only if that is still late at this moment.
    """
    wait = (await settings(request, owner)).wait
    async with changing(request, owner, key) as question:
        helper = question.helper
        if by and (question.state != "waiting" or by.room != (helper or owner).room):
            raise HTTPException(409, TAKEN if helper else GONE)
        if not question.open:
            raise HTTPException(409, GONE)
        if (now and not _late(question, wait, now)) or (by and not helper and question.stage != "own"):
            return question  # a doctor acted in the meantime, or others are being asked already
        if helper or question.stage == "own":
            # Without `by` and `now`, the doctor's page was closed.
            why = ("gave_back" if helper else "busy") if by else "silent" if now else "closed"
            question.note(why, by=helper or owner)
        if helper:
            question.helper, question.drafts = None, {}
        if gone := helper or by:
            question.passed.append(gone.room)
        question.since = time.time()
        stages = _next(question, bool(helper))
    if helper:
        await request.app.state.store.remove(f"taken-{key}")
    for stage in stages:
        wanted = [owner] if stage == "own" else await _others(request, owner, question, stage)
        if not wanted:
            continue
        # Saved first, so that a doctor who gets the alert can accept at once.
        if not (moved := await _move(request, owner, key, stage)):
            return question
        question = moved
        what = "ALERT_BACK" if stage == "own" else "ALERT_OFFER"
        alerted = await asyncio.gather(*(alert(request, doctor, what, key) for doctor in wanted))
        # Whoever tries the site can always open the second demo doctor.
        if any(alerted) or any(map(here, wanted)) or owner.practice:
            return question
    if moved := await _move(request, owner, key, "nobody"):
        question = await _tell(request, owner, moved)
    return question


async def _tell(request: Request, owner: passes.Pass, question: Question) -> Question:
    """Nobody is left. Tell people who can call the patient, and remember who really was told."""
    clinic, family = replace(owner, kind="assistant"), replace(owner, kind="family", patient=question.patient)

    async def tell(name: str, who: passes.Pass, what: str) -> bool:
        return name in question.told or await alert(request, who, what, question.id) or (name == "clinic" and here(who))

    told = await asyncio.gather(tell("clinic", clinic, "ALERT_CALL"), tell("family", family, "ALERT_FAMILY"))
    async with changing(request, owner, question.id) as question:
        if question.needs_call:
            before, question.told = question.told, [name for name, yes in zip(("clinic", "family"), told, strict=True) if yes]
            if new := [name for name in question.told if name not in before]:
                question.note("told", to=new)
            question.tried += 1
    return question


async def accept(request: Request, who: passes.Pass, key: str) -> None:
    for owner, _ in [found for found in await unfinished(request) if found[1].id == key]:
        try:
            async with changing(request, owner, key) as question:
                if not (offered(owner, question, who) and await helps(request, who)):
                    break
                question.helper, question.since = who, time.time()
                question.note("accepted", by=who)
        except HTTPException:  # another doctor was a moment faster
            break
        # Only now is it certain that this doctor has it.
        row = passes.write(owner).encode()
        await request.app.state.store.save("taken", who.room, f"taken-{key}", row, **lasting(owner, question))
        return
    raise HTTPException(409, TAKEN)


async def taken(request: Request, who: passes.Pass) -> list[tuple[passes.Pass, Question]]:
    """Other doctors' patients whose question this doctor accepted."""
    owners = [passes.read(row.decode(), "doctor") for row in await request.app.state.store.all("taken", who.room)]
    rooms = {owner.room: owner for owner in owners if owner}
    return [(o, q) for o in rooms.values() for q in await every(request, o) if q.helper and q.helper.room == who.room]


# ---------- Nobody is forgotten ----------


def _late(question: Question, wait: int, now: float) -> bool:
    waited = now - question.since
    if question.helper:
        return waited > ACCEPTED_SECONDS
    if question.state == "said_back":
        # After their own doctor's answer, that doctor looks at it when they can. But if a helping doctor
        # answered and left, nobody may be looking, so the clinic is told in the end.
        return bool(question.answer and question.answer.by) and question.stage != "nobody" and waited > wait * 60
    if question.stage == "own":
        # A doctor who could not be reached at all does not need the whole time.
        return waited > (wait * 60 if question.reached else min(wait * 60, HELPERS_SECONDS))
    return question.stage != "nobody" and waited > HELPERS_SECONDS


def _tell_again(question: Question, now: float) -> bool:
    """An alert can fail, or the site can restart at that moment. So try until both were told."""
    if not question.needs_call or question.called or len(question.told) == 2 or question.tried > MOST_TRIES:
        return False
    return now - question.since > 60 * 2**question.tried


async def look_after(request: Request, now: float) -> int:
    """Pass on every question that has waited too long. Gives back how many the site must stay awake for."""

    async def one(owner: passes.Pass, question: Question) -> None:
        try:
            if _tell_again(question, now):
                await _tell(request, owner, question)
            elif _late(question, (await settings(request, owner)).wait, now):
                await pass_on(request, owner, question.id, now=now)
            elif question.stage == "own" and not question.helper and not await doctors.now(request, owner):
                await pass_on(request, owner, question.id)  # their own doctor has left in the meantime
        except HTTPException:
            pass  # answered or removed in this very moment
        except Exception as error:
            # One question must not stop the others. The message could repeat the patient's words, so only its kind.
            print(f"[watch] {type(error).__name__}")

    found = await unfinished(request)
    await asyncio.gather(*(one(owner, question) for owner, question in found))
    return sum(q.state == "waiting" and (not q.needs_call or q.tried <= MOST_TRIES) for _, q in found)


async def watch(app: FastAPI) -> None:
    """Runs as long as the site does, whatever goes wrong in between."""
    request, awake, erased = SimpleNamespace(app=app), time.monotonic(), -ERASE_SECONDS
    while True:
        await asyncio.sleep(EVERY_SECONDS)
        try:
            if time.monotonic() - erased > ERASE_SECONDS:
                await app.state.store.forget_old()
                erased = time.monotonic()
            left = await look_after(request, time.time())
            # A free host puts a quiet site to sleep. It must stay awake while somebody waits for an answer.
            if left and os.getenv("RENDER") and time.monotonic() - awake > AWAKE_SECONDS:
                awake = time.monotonic()
                await app.state.alerts.get(f"{config.SITE_URL}/api/alerts/key", timeout=20)
        except Exception as error:
            print(f"[watch] {type(error).__name__}")


# ---------- What the clinic and the family see ----------


class ByClinic(BaseModel):
    clinic: Given


class ClinicPhone(ByClinic):
    phone: Annotated[str, Field(max_length=20, pattern=PHONE)]


class Called(ByClinic):
    question: Key


class ByFamily(BaseModel):
    family: Given


def _minutes(question: Question) -> int:
    return int((time.time() - question.made) / 60)


@router.post("/api/clinic/calls")
async def calls(request: Request, opened: ByClinic):
    """Patients whom somebody should call. Not what they asked: the clinic does not answer that."""
    who = await allowed(request, opened.clinic, "assistant", "doctor")
    if who.kind == "assistant":
        seen(who)
    found = []
    for question in await every(request, who):
        if question.needs_call and not question.called:
            if patient := await find_patient(request, who.room, question.patient):
                found.append({"question": question.id, "name": patient.name, "phone": patient.phone, "minutes": _minutes(question)})
    return {"calls": found, "phone": (await settings(request, who)).phone}


@router.post("/api/clinic/called")
async def called(request: Request, done: Called):
    async with changing(request, await allowed(request, done.clinic, "assistant", "doctor"), done.question) as question:
        if not question.called:
            question.note("called")
        question.called = True
    return {}


@router.post("/api/clinic/phone")
async def clinic_phone(request: Request, wanted: ClinicPhone):
    await change_settings(request, await allowed(request, wanted.clinic, "assistant", "doctor"), phone=wanted.phone)
    return {}


@router.post("/api/family/open")
async def open_family(request: Request, opened: ByFamily):
    """Only whether the patient needs a call. Not their question, answers or papers."""
    who = await allowed(request, opened.family, "family")
    if not (patient := await find_patient(request, who.room, who.patient)):
        raise HTTPException(403, BAD_PASS)
    left = [_minutes(q) for q in await every(request, who, patient.id) if q.needs_call]
    # Nor what kind of doctor it is, because that can say what the patient has.
    return {**who.about(), "specialty": "", "patient": patient.name, "phone": patient.phone, "minutes": max(left, default=None)}


# ---------- What a doctor chooses ----------


class ByDoctor(BaseModel):
    doctor: Given


class Helps(ByDoctor):
    on: bool


class Wait(ByDoctor):
    minutes: Literal[3, 10, 30]


class About(ByDoctor):
    question: Key


@router.post("/api/doctor/helps")
async def can_help(request: Request, wanted: Helps):
    await set_helps(request, await allowed(request, wanted.doctor, "doctor"), wanted.on)
    return {}


@router.post("/api/doctor/wait")
async def how_long(request: Request, wanted: Wait):
    await change_settings(request, await allowed(request, wanted.doctor, "doctor"), wait=wanted.minutes)
    return {}


@router.post("/api/doctor/accept")
async def accept_question(request: Request, about: About):
    await accept(request, await allowed(request, about.doctor, "doctor"), about.question)
    return {}


@router.post("/api/doctor/busy")
async def busy(request: Request, about: About):
    who = await allowed(request, about.doctor, "doctor")
    owner = await owner_of(request, who, about.question)
    return {"stage": (await pass_on(request, owner, about.question, by=who)).stage}


async def owner_of(request: Request, who: passes.Pass, key: str) -> passes.Pass:
    """Whose patient asked this: this doctor's own, or another's whose question they accepted."""
    store = request.app.state.store
    if await store.load("question", who.room, key):
        return who
    if row := await store.load("taken", who.room, f"taken-{key}"):
        if owner := passes.read(row.decode(), "doctor"):
            return owner
    raise HTTPException(404, GONE)
