"""When a doctor is busy, find another one. When nobody answers, make sure a person calls the patient.

1. The patient's own doctor is asked first. They can answer, or say that they are busy.
2. After that, or when the time they chose is over, doctors of the same clinic are asked.
3. Then every other checked doctor who said that they can help.
4. If nobody accepts, the clinic and the family are told to call. The question stays open.

Other doctors are asked only if the patient agreed, and see nothing about them before accepting.
"""

import asyncio
import os
import time
from contextlib import suppress
from dataclasses import replace
from types import SimpleNamespace
from typing import Annotated, Literal

import asyncpg
import httpx
from fastapi import APIRouter, FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

from . import config, passes
from .alerts import alert, place
from .asked import GONE, Question, changing, every, save, waiting
from .clinic import BAD_PASS, NO_PATIENT, PHONE, Given, allowed, find_patient, keep_for
from .store import DAY

HERE_SECONDS = 20  # open pages ask for news every few seconds
HELPERS_SECONDS = 3 * 60  # how long each group of other doctors has, before the next is asked too
ACCEPTED_SECONDS = 10 * 60  # how long a doctor who accepted has, before others are asked again
EVERY_SECONDS = 15
AWAKE_SECONDS = 5 * 60
ERASE_SECONDS = 60 * 60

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


async def settings(request: Request, who: passes.Pass) -> Settings:
    """People trying the site do not want to wait ten minutes."""
    data = await request.app.state.store.load("settings", who.room, f"settings-{who.room}")
    return Settings.model_validate_json(data) if data else Settings(wait=3 if who.practice else 10)


async def _keep(request: Request, who: passes.Pass, kind: str, room: str, key: str, data: bytes) -> None:
    keep = keep_for(who) if who.practice else 365 * DAY
    await request.app.state.store.save(kind, room, key, data, made=time.time(), keep=keep)


async def _change_settings(request: Request, who: passes.Pass, **changes) -> None:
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
    if stage == "all" and owner.practice:
        return []
    found = await request.app.state.store.all("helper", owner.group() if stage == "clinic" else "everyone")
    doctors = [doctor for data in found if (doctor := passes.read(data.decode(), "doctor"))]
    free = [doctor for doctor in doctors if doctor.room not in (owner.room, *question.passed)]
    return free if stage == "clinic" else [doctor for doctor in free if doctor.group() != owner.group()]


def offered(owner: passes.Pass, question: Question, who: passes.Pass) -> bool:
    """May this doctor accept the question? They must also have said that they can help."""
    if who.room in (owner.room, *question.passed) or question.helper or question.state != "waiting" or not question.shared:
        return False
    if owner.group() == who.group():
        return question.stage != "own"
    return question.stage in ("all", "nobody") and not owner.practice and not who.practice


async def pass_on(request: Request, owner: passes.Pass, key: str, by: passes.Pass | None = None) -> Question:
    """Ask the next group. `by` is the doctor who said that they are busy, if one did."""
    asked: list[passes.Pass] = []
    async with changing(request, owner, key) as question:
        answering = question.helper or owner
        if question.state != "waiting" or (by and by.room != answering.room):
            raise HTTPException(409, TAKEN if question.helper else GONE)
        if by and not question.helper and question.stage != "own":
            return question  # others are being asked already
        if question.helper:
            await request.app.state.store.remove(f"taken-{key}")
            question.helper, question.drafts = None, {}
        if by:
            question.passed.append(by.room)
        question.since = time.time()
        left = {"own": ("clinic", "all"), "clinic": ("all",)}.get(question.stage, ()) if question.shared else ()
        question.stage, question.called = "nobody", False
        for stage in left:
            if asked := await _others(request, owner, question, stage):
                question.stage = stage
                break
    if question.stage != "nobody":
        await asyncio.gather(*(alert(request, doctor, "ALERT_OFFER", key) for doctor in asked))
        return question
    # Nobody is left. Tell people who can call the patient, and remember who really was told.
    clinic, family = replace(owner, kind="assistant"), replace(owner, kind="family", patient=question.patient)
    called, told = await asyncio.gather(alert(request, clinic, "ALERT_CALL", key), alert(request, family, "ALERT_FAMILY", key))
    async with changing(request, owner, key) as question:
        question.told = [name for name, yes in (("clinic", called or here(clinic)), ("family", told)) if yes]
    return question


async def accept(request: Request, who: passes.Pass, key: str) -> None:
    for owner, _ in [found for found in await waiting(request) if found[1].id == key]:
        async with changing(request, owner, key) as question:
            if not (offered(owner, question, who) and await helps(request, who)):
                break
            question.helper, question.since = who, time.time()
            row = passes.write(owner).encode()
            rest = {"parent": question.patient, "made": question.made, "keep": keep_for(owner)}
            await request.app.state.store.save("taken", who.room, f"taken-{key}", row, **rest)
            return
    raise HTTPException(409, TAKEN)


async def taken(request: Request, who: passes.Pass) -> list[tuple[passes.Pass, Question]]:
    """Other doctors' patients whose question this doctor accepted."""
    owners = [passes.read(row.decode(), "doctor") for row in await request.app.state.store.all("taken", who.room)]
    rooms = {owner.room: owner for owner in owners if owner}
    return [(o, q) for o in rooms.values() for q in await every(request, o) if q.helper and q.helper.room == who.room]


# ---------- Nobody is forgotten ----------


def _late(question: Question, wait: int, now: float) -> bool:
    if question.helper:
        return now - question.since > ACCEPTED_SECONDS
    if question.stage == "own":
        # A doctor who could not be reached at all does not need the whole time.
        return now - question.since > (wait * 60 if question.reached else min(wait * 60, HELPERS_SECONDS))
    return question.stage != "nobody" and now - question.since > HELPERS_SECONDS


async def look_after(request: Request, now: float) -> int:
    """Pass on every question that has waited too long. Gives back how many are waiting."""
    found = await waiting(request)
    for owner, question in found:
        if _late(question, (await settings(request, owner)).wait, now):
            with suppress(HTTPException):  # answered or removed in this very moment
                await pass_on(request, owner, question.id)
    return len(found)


async def watch(app: FastAPI) -> None:
    """Runs as long as the site does."""
    request, awake, erased = SimpleNamespace(app=app), time.monotonic(), -ERASE_SECONDS
    while True:
        await asyncio.sleep(EVERY_SECONDS)
        with suppress(asyncpg.PostgresError, asyncpg.InterfaceError, OSError, httpx.HTTPError):
            if time.monotonic() - erased > ERASE_SECONDS:
                await app.state.store.forget_old()
                erased = time.monotonic()
            left = await look_after(request, time.time())
            # A free host puts a quiet site to sleep. It must stay awake while somebody waits for an answer.
            if left and os.getenv("RENDER") and time.monotonic() - awake > AWAKE_SECONDS:
                awake = time.monotonic()
                await app.state.alerts.get(f"{config.SITE_URL}/api/alerts/key", timeout=20)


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
    who = allowed(opened.clinic, "assistant", "doctor")
    if who.kind == "assistant":
        seen(who)
    found = []
    for question in await every(request, who):
        if question.state == "waiting" and question.stage == "nobody" and not question.called:
            if patient := await find_patient(request, who.room, question.patient):
                found.append({"question": question.id, "name": patient.name, "phone": patient.phone, "minutes": _minutes(question)})
    return {"calls": found, "phone": (await settings(request, who)).phone}


@router.post("/api/clinic/called")
async def called(request: Request, done: Called):
    async with changing(request, allowed(done.clinic, "assistant", "doctor"), done.question) as question:
        question.called = True
    return {}


@router.post("/api/clinic/phone")
async def clinic_phone(request: Request, wanted: ClinicPhone):
    await _change_settings(request, allowed(wanted.clinic, "assistant", "doctor"), phone=wanted.phone)
    return {}


@router.post("/api/family/open")
async def open_family(request: Request, opened: ByFamily):
    """Only whether the patient needs a call. Not their question, answers or papers."""
    who = allowed(opened.family, "family")
    if not (patient := await find_patient(request, who.room, who.patient)):
        raise HTTPException(403, BAD_PASS)
    left = [_minutes(q) for q in await every(request, who, patient.id) if q.state == "waiting" and q.stage == "nobody"]
    return {**who.about(), "patient": patient.name, "phone": patient.phone, "minutes": max(left, default=None)}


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
    await set_helps(request, allowed(wanted.doctor, "doctor"), wanted.on)
    return {}


@router.post("/api/doctor/wait")
async def how_long(request: Request, wanted: Wait):
    await _change_settings(request, allowed(wanted.doctor, "doctor"), wait=wanted.minutes)
    return {}


@router.post("/api/doctor/accept")
async def accept_question(request: Request, about: About):
    await accept(request, allowed(about.doctor, "doctor"), about.question)
    return {}


@router.post("/api/doctor/busy")
async def busy(request: Request, about: About):
    who = allowed(about.doctor, "doctor")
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
