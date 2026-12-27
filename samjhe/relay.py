"""When a doctor is busy, find another one. When nobody answers, make sure a person calls the patient.

1. The patient's own doctor is asked first. They can answer, or say that they are busy.
2. After that, or when the time they chose is over, doctors of the same clinic are asked, unless they switched it off.
3. Then checked doctors in the same city who said that they can help patients of other clinics.
4. Then such doctors anywhere.
   Always only doctors with the same specialty: a heart patient's question never goes to a skin doctor.
5. If nobody accepts, the clinic is told to call. The question stays open.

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

from . import cities, config, doctors, passes
from .alerts import alert, place
from .asked import GONE, Question, changing, every, lasting, unfinished
from .clinic import PHONE, About as OnePatient, changing_patient, find_patient, keep_for, shown
from .doctors import Given, allowed
from .store import DAY

HERE_SECONDS = 20  # open pages ask for news every few seconds
HELPERS_SECONDS = 3 * 60  # how long each group of other doctors has, before the next is asked too
ACCEPTED_SECONDS = 10 * 60  # how long a doctor who accepted has, before others are asked again
EVERY_SECONDS = 15
AWAKE_SECONDS = 5 * 60
ERASE_SECONDS = 60 * 60
MOST_TRIES = 10  # to alert the clinic: after 1, 2, 4 minutes and so on, for 17 hours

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
    speaks: Literal["woman", "man"] = "woman"  # the voice that reads this doctor's answers aloud
    colleagues: bool = True  # asked when another doctor of the same clinic is busy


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


async def elsewhere(request: Request, who: passes.Pass) -> bool:
    """Did this doctor say that they can help patients of other clinics?"""
    return bool(await request.app.state.store.load("helper", "everyone", f"far-{who.room}"))


async def set_elsewhere(request: Request, who: passes.Pass, on: bool) -> None:
    if who.practice:
        return  # a practice doctor is never listed among the real ones
    if on:
        await _keep(request, who, "helper", "everyone", f"far-{who.room}", passes.write(who).encode())
    else:
        await request.app.state.store.remove(f"far-{who.room}")


async def helps(request: Request, who: passes.Pass, owner: passes.Pass) -> bool:
    """May this doctor be asked about patients of `owner`? Colleagues are, unless they switched it off."""
    if owner.group() == who.group():
        return (await settings(request, who)).colleagues
    return await elsewhere(request, who)


# ---------- From one doctor to the next ----------


async def _others(request: Request, owner: passes.Pass, question: Question, stage: str) -> list[passes.Pass]:
    """The doctors to ask in this step. Each doctor is asked in one step only, the nearest."""
    if not question.specialty or (stage != "clinic" and owner.practice):
        return []
    # As the list of doctors knows them today: their page may be closed, or their specialty corrected.
    everyone = [owner.colleague()] if owner.practice else [d.today() for d in await doctors.everyone(request) if d.state == "checked"]
    same = [doctor for doctor in everyone if doctor.specialty == question.specialty]
    free = [doctor for doctor in same if doctor.room not in (owner.room, *question.passed) and _step(owner, doctor) == stage]
    willing = await asyncio.gather(*(helps(request, doctor, owner) for doctor in free))
    return [doctor for doctor, yes in zip(free, willing, strict=True) if yes]


def _step(owner: passes.Pass, who: passes.Pass) -> str:
    if owner.group() == who.group():
        return "clinic"
    return "city" if cities.same(owner.city, who.city) else "all"


def offered(owner: passes.Pass, question: Question, who: passes.Pass) -> bool:
    """May this doctor accept the question? They must also have said that they can help."""
    if who.room in (owner.room, *question.passed) or question.helper or question.state != "waiting" or not question.shared:
        return False
    if not question.specialty or question.specialty != who.specialty:
        return False
    if owner.practice != who.practice:
        return False
    # Whoever was asked in an earlier step can still accept.
    return question.stage in {"clinic": ("clinic", "city", "all", "nobody"), "city": ("city", "all", "nobody"), "all": ("all", "nobody")}[_step(owner, who)]


def _next(question: Question, gave_back: bool) -> tuple[str, ...]:
    """Whom to ask now. If a helping doctor gave it back, the others of that group are asked again."""
    if question.state == "said_back":
        return ("own",) if gave_back else ()
    if not question.shared:
        return ()
    steps = ("clinic", "city", "all")
    if question.stage in ("own", "nobody"):
        return steps
    return steps[steps.index(question.stage) + (0 if gave_back else 1) :]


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
        what = "ALERT_URGENT" if question.urgent else "ALERT_BACK" if stage == "own" else "ALERT_OFFER"
        alerted = await asyncio.gather(*(alert(request, doctor, what, key) for doctor in wanted))
        # Whoever tries the site can always open the second demo doctor.
        if any(alerted) or any(map(here, wanted)) or owner.practice:
            return question
    if moved := await _move(request, owner, key, "nobody"):
        question = await _tell(request, owner, moved)
    return question


async def _tell(request: Request, owner: passes.Pass, question: Question) -> Question:
    """Nobody is left. Tell the clinic to call the patient, and remember whether it really was told."""
    clinic = replace(owner, kind="assistant")
    told = await alert(request, clinic, "ALERT_CALL", question.id) or here(clinic)
    async with changing(request, owner, question.id) as question:
        if question.needs_call:
            if told and not question.told:
                question.told = ["clinic"]
                question.note("told", to=["clinic"])
            question.tried += 1
    return question


async def accept(request: Request, who: passes.Pass, key: str) -> None:
    for owner, _ in [found for found in await unfinished(request) if found[1].id == key]:
        try:
            async with changing(request, owner, key) as question:
                if not (offered(owner, question, who) and await helps(request, who, owner)):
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


async def share(request: Request, owner: passes.Pass, patient: str, on: bool) -> None:
    """The patient changed their mind about other doctors, so their questions follow. What is done stays in the record.

    Whoever was answering instead loses the question and the papers at once, and their own doctor is asked again.
    """
    for key in [question.id for question in await every(request, owner, patient) if question.shared != on]:
        try:
            async with changing(request, owner, key) as question:
                question.shared = on
                if on:
                    continue
                helped, away = question.helper, question.helper or question.stage in ("clinic", "city", "all")
                question.helper = None
                if helped:
                    question.drafts = {}
                if helped or question.open:
                    question.note("unshared")
        except HTTPException:  # removed in this very moment
            continue
        if helped:
            await request.app.state.store.remove(f"taken-{key}")
        if away and question.open and await _move(request, owner, key, "own"):
            await alert(request, owner, "ALERT_BACK", key)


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
    """An alert can fail, or the site can restart at that moment. So try until the clinic was told."""
    if not question.needs_call or question.called or question.told or question.tried > MOST_TRIES:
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


# ---------- What the clinic sees ----------


class ByClinic(BaseModel):
    clinic: Given


class ClinicPhone(ByClinic):
    phone: Annotated[str, Field(max_length=20, pattern=PHONE)]


class Called(ByClinic):
    question: Key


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


class Shares(OnePatient):
    on: bool
    words: str = Field(default="", max_length=1_000)


@router.post("/api/clinic/share")
async def change_sharing(request: Request, wanted: Shares):
    """The patient agrees to other doctors now, or does not agree any more."""
    who = await allowed(request, wanted.clinic, "assistant", "doctor")
    async with changing_patient(request, who, wanted.patient) as patient:
        if patient.share != wanted.on:
            patient.share = wanted.on
            patient.noted(who, "shares" if wanted.on else "shares_not", words=wanted.words)
    await share(request, replace(who, kind="doctor", patient=""), patient.id, wanted.on)
    return shown(who, patient)


@router.post("/api/clinic/phone")
async def clinic_phone(request: Request, wanted: ClinicPhone):
    await change_settings(request, await allowed(request, wanted.clinic, "assistant", "doctor"), phone=wanted.phone)
    return {}


# ---------- What a doctor chooses ----------


class ByDoctor(BaseModel):
    doctor: Given


class Helps(ByDoctor):
    whose: Literal["colleagues", "elsewhere"]  # patients of the same clinic, or of others
    on: bool


class Wait(ByDoctor):
    minutes: Literal[3, 10, 30]


class Speaks(ByDoctor):
    voice: Literal["woman", "man"]


class About(ByDoctor):
    question: Key


@router.post("/api/doctor/helps")
async def can_help(request: Request, wanted: Helps):
    who = await allowed(request, wanted.doctor, "doctor")
    if wanted.whose == "colleagues":
        await change_settings(request, who, colleagues=wanted.on)
    else:
        await set_elsewhere(request, who, wanted.on)
    return {}


@router.post("/api/doctor/wait")
async def how_long(request: Request, wanted: Wait):
    await change_settings(request, await allowed(request, wanted.doctor, "doctor"), wait=wanted.minutes)
    return {}


@router.post("/api/doctor/speaks")
async def which_voice(request: Request, wanted: Speaks):
    """Chosen by the doctor, never guessed from a name."""
    await change_settings(request, await allowed(request, wanted.doctor, "doctor"), speaks=wanted.voice)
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
