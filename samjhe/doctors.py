"""The list of doctors: who they are, their specialty, who checked them, and whether their link still works.

A link proves only that we made it. Whether it opens anything is decided here, each time it is used. So a
doctor's link can be cancelled and made again, and the doctor keeps their patients.
"""

import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import replace
from enum import StrEnum
from typing import Annotated, Literal

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

from . import clinics, passes
from .store import DAY, KEEP, KEEP_PRACTICE

ALWAYS = 100 * 365 * DAY  # a doctor stays on the list. A doctor who is still waiting leaves after 30 days.

BAD_PASS = ("pass", "This link does not work. Ask for a new one.")
NOT_CHECKED = ("not_checked", "Your registration has not been checked yet.")
STOPPED = ("stopped", "This doctor’s page has been closed. Ask the person who runs Samjhe? at your clinic.")
AWAY = ("away", "This doctor no longer answers here. Please call your clinic.")
AGAIN = clinics.AGAIN

Given = Annotated[str, Field(min_length=1, max_length=2_000)]


class Specialty(StrEnum):
    """The names follow the medical council's list of degrees (PGMER 2023). The screen adds everyday words."""

    GENERAL = "general"
    CARDIOLOGY = "cardiology"
    CHEST = "chest"
    CHILDREN = "children"
    DIABETES = "diabetes"
    ENT = "ent"
    EYES = "eyes"
    KIDNEYS = "kidneys"
    MIND = "mind"
    NERVES = "nerves"
    BONES = "bones"
    SKIN = "skin"
    STOMACH = "stomach"
    SURGERY = "surgery"
    URINE = "urine"
    WOMEN = "women"
    CANCER = "cancer"
    BLOOD = "blood"
    JOINTS = "joints"


class Change(BaseModel):
    at: float = Field(default_factory=time.time)
    what: Literal["asked", "checked", "vouched", "link", "stopped", "started"]
    by: str = ""


class Doctor(BaseModel):
    room: str
    name: str
    registration: str
    council: str = ""  # where they are registered
    specialty: Specialty | None = None
    clinic: str = ""
    city: str = ""
    phone: str = ""
    email: str = ""  # for alerts
    language: str = "en"  # of those emails
    elsewhere: bool = False  # wants to help patients of other clinics, from the day they are let in
    state: Literal["waiting", "checked", "stopped"] = "waiting"
    house: str = ""  # the clinic that invited them, if it signed up itself (clinics.py)
    vouched: str = ""  # that clinic's name, once it said that this is its doctor
    turn: int = 0  # goes up with each new link, and then the older ones no longer work
    made: float = Field(default_factory=time.time)
    history: list[Change] = []

    def link(self) -> str:
        about = passes.Pass("doctor", self.name, self.registration, False, self.room, clinic=self.clinic)
        return passes.write(replace(about, turn=self.turn, listed=True))

    def today(self) -> passes.Pass:
        """This doctor with everything the list knows now, to compare with others."""
        return _as_listed(passes.Pass("doctor", "", "", False, self.room, turn=self.turn, listed=True), self)


def shelf(practice_room: str = "") -> str:
    """Each practice clinic has its own list of made-up doctors, apart from the real one."""
    return f"doctors-{practice_room}" if practice_room else "doctors"


async def keep_doctor(request: Request, doctor: Doctor, practice_room: str = "", old: bytes | None = None) -> bool:
    keep = KEEP_PRACTICE if practice_room else KEEP if doctor.state == "waiting" else ALWAYS
    data, name = doctor.model_dump_json().encode(), f"doctor-{doctor.room}"
    return await request.app.state.store.save("doctor", shelf(practice_room), name, data, made=doctor.made, keep=keep, old=old)


async def everyone(request: Request, practice_room: str = "") -> list[Doctor]:
    found = await request.app.state.store.all("doctor", shelf(practice_room))
    return [Doctor.model_validate_json(data) for data in found]


async def listed_doctor(request: Request, who: passes.Pass) -> Doctor | None:
    if data := await request.app.state.store.load("doctor", shelf(), f"doctor-{who.room}"):
        return Doctor.model_validate_json(data)
    if who.listed:
        return None  # refused, or never checked
    # Made by hand with `python -m samjhe.passes`, which is done only after checking the medical register.
    known = who.specialty if who.specialty in set(Specialty) else None
    doctor = Doctor(room=who.room, name=who.name, registration=who.registration, specialty=known, clinic=who.clinic, city=who.city, state="checked")
    await keep_doctor(request, doctor)
    return doctor


async def now(request: Request, who: passes.Pass) -> passes.Pass | None:
    """The same doctor as the list knows them today. None if they may not answer."""
    if who.practice:
        return who
    doctor = await listed_doctor(request, who)
    return _as_listed(who, doctor) if doctor and doctor.state == "checked" else None


def _as_listed(who: passes.Pass, doctor: Doctor) -> passes.Pass:
    return replace(who, name=doctor.name, registration=doctor.registration, clinic=doctor.clinic, city=doctor.city, specialty=doctor.specialty or "", house=doctor.house)


async def allowed(request: Request, given: str, *kinds: str) -> passes.Pass:
    """Who this link belongs to, if it may open this page now."""
    if not (who := passes.read(given, *kinds)):
        raise HTTPException(403, BAD_PASS)
    if who.practice or who.kind == "team":
        return who
    if not (doctor := await listed_doctor(request, who)):
        raise HTTPException(403, BAD_PASS)
    if who.kind in ("doctor", "assistant") and who.turn != doctor.turn:
        raise HTTPException(403, BAD_PASS)
    if who.kind == "assistant" and (who.house_turn and who.house != doctor.house or not await clinics.still_theirs(request, who)):
        raise HTTPException(403, BAD_PASS)
    if doctor.state == "waiting":
        raise HTTPException(403, NOT_CHECKED)
    # The clinic and the patient keep their pages: somebody may still have to call.
    if doctor.state == "stopped" and who.kind == "doctor":
        raise HTTPException(403, STOPPED)
    return _as_listed(who, doctor)


async def still_answers(request: Request, who: passes.Pass) -> None:
    """Nobody may send something new to a doctor who has left."""
    if not await now(request, who):
        raise HTTPException(409, AWAY)


@asynccontextmanager
async def changing_doctor(request: Request, room: str, practice_room: str = ""):
    """One change to one doctor. Refused if somebody else changed them at the same moment."""
    found = await request.app.state.store.look("doctor", shelf(practice_room), f"doctor-{room}")
    if not found:
        raise HTTPException(404, ("no_doctor", "This doctor is no longer on the list."))
    doctor = Doctor.model_validate_json(found[0])
    yield doctor
    if not await keep_doctor(request, doctor, practice_room, found[1]):
        raise HTTPException(409, AGAIN)


def new_room() -> str:
    return secrets.token_urlsafe(12)
