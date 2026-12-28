"""Letting doctors in. A doctor asks to join, a person checks them, and only then does their link open anything.

India's medical register has a search page for people, but we found no official way for a program to ask it.
So this page does not pretend to check anybody. It names the two things that a person has to do, and keeps
who did them and when. The second matters as much as the first: anyone can type a real doctor's name and number.

    uv run python -m samjhe.passes team "Your name"
"""

import time
from collections import Counter
from contextlib import suppress
from typing import Annotated

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, StringConstraints

from . import passes, relay, voice
from .alerts import forget_phones
from .asked import changing, every
from .clinic import PHONE
from .clinics import find_clinic
from .doctors import Change, Doctor, Given, Specialty, allowed, changing_doctor, everyone, keep_doctor, new_room
from .languages import FullLanguage, Language
from .limits import now, visitor
from .mail import Address, send
from .store import KEEP_PRACTICE

MOST_WAITING = 200
MOST_A_DAY = 5  # for one visitor
TOO_MANY = ("joins", "Too many requests to join. Please try again tomorrow.")
NOT_VOUCHED = ("not_vouched", "Their clinic has not confirmed this doctor yet.")

router = APIRouter()
Words = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
asked_today: Counter = Counter()


# ---------- A doctor asks to join ----------


class Applying(BaseModel):
    """What the medical register can be asked about."""

    name: Words
    registration: Words
    council: Words
    specialty: Specialty
    elsewhere: bool = False
    language: FullLanguage = Language.ENGLISH


class Joining(Applying):
    """A doctor who comes alone says where they can be found, too."""

    clinic: Words
    city: Words
    phone: Annotated[str, Field(min_length=5, max_length=20, pattern=PHONE)]
    email: Address


def count_visitor() -> None:
    today, who = str(now().date()), visitor.get()
    for old in [key for key in asked_today if key[0] != today]:
        del asked_today[old]
    if who and asked_today[today, who] >= MOST_A_DAY:
        raise HTTPException(429, TOO_MANY)
    asked_today[today, who] += 1


async def not_too_many(request: Request) -> None:
    if sum(doctor.state == "waiting" for doctor in await everyone(request)) >= MOST_WAITING:
        raise HTTPException(429, TOO_MANY)
    count_visitor()


@router.post("/api/team/join")
async def join(request: Request, wanted: Joining):
    """Gives the doctor their link at once. It opens nothing until somebody has checked them."""
    await not_too_many(request)
    doctor = Doctor(room=new_room(), history=[Change(what="asked")], **wanted.model_dump())
    doctor.clinic, doctor.city = " ".join(doctor.clinic.split()), " ".join(doctor.city.split())
    await keep_doctor(request, doctor)
    return {"doctor": doctor.link()}


# ---------- The person who checks them ----------


class ByTeam(BaseModel):
    team: Given


class One(ByTeam):
    room: Annotated[str, Field(max_length=60)]


class Checked(One):
    specialty: Specialty
    city: Annotated[str, StringConstraints(strip_whitespace=True, max_length=100)] | None = None  # corrected, if somebody wrote it in another way
    in_register: bool  # found the name and number in the medical register
    is_them: bool = False  # and reached this doctor through a number that they did not give us themselves. A clinic that signed up vouches instead.


async def by_team(request: Request, given: str) -> tuple[passes.Pass, str]:
    who = await allowed(request, given, "team")
    return who, who.room if who.practice else ""


MADE_UP = [
    ("Dr. Kavya Rao (made up)", "TSMC 00001", "Telangana Medical Council", Specialty.CARDIOLOGY, "waiting"),
    ("Dr. Arjun Mehta (made up)", "MMC 00002", "Maharashtra Medical Council", Specialty.CARDIOLOGY, "checked"),
    ("Dr. Sana Sheikh (made up)", "KMC 00003", "Karnataka Medical Council", Specialty.KIDNEYS, "checked"),
]


async def _fill(request: Request, room: str) -> None:
    """The practice page starts with made-up doctors, once."""
    store = request.app.state.store
    if await store.load("filled", room, f"filled-team-{room}"):
        return
    await store.save("filled", room, f"filled-team-{room}", b"yes", made=time.time(), keep=KEEP_PRACTICE)
    for name, registration, council, specialty, state in MADE_UP:
        history = [Change(what="asked")] + ([Change(what="checked")] if state == "checked" else [])
        about = {"council": council, "specialty": specialty, "clinic": "Example Hospital", "city": "Hyderabad", "phone": "00000 00000", "email": "doctor@example.com"}
        await keep_doctor(request, Doctor(room=new_room(), name=name, registration=registration, state=state, history=history, **about), room)


@router.post("/api/team/practice")
async def practice_team():
    return {"team": passes.team("", practice=True)}


@router.post("/api/team/open")
async def open_team(request: Request, opened: ByTeam):
    who, room = await by_team(request, opened.team)
    if room:
        await _fill(request, room)
    doctors = sorted(await everyone(request, room), key=lambda doctor: (doctor.state != "waiting", doctor.name.casefold()))
    return {"practice": who.practice, "name": who.name, "doctors": [doctor.model_dump(exclude={"turn"}) for doctor in doctors]}


@router.post("/api/team/check")
async def check_doctor(request: Request, wanted: Checked):
    who, room = await by_team(request, wanted.team)
    async with changing_doctor(request, wanted.room, room) as doctor:
        if not (wanted.in_register and (wanted.is_them or doctor.house)):
            raise HTTPException(422, ("both", "Do both checks first, then tick them."))
        if doctor.house and doctor.state == "waiting":
            house = await find_clinic(request, doctor.house)
            if not (doctor.vouched and house and house.state == "checked"):
                raise HTTPException(409, NOT_VOUCHED)
        if doctor.state == "waiting" or doctor.specialty != wanted.specialty:
            doctor.history.append(Change(what="checked", by=who.name))
        doctor.specialty = wanted.specialty
        if wanted.city is not None:
            doctor.city = " ".join(wanted.city.split())
        if let_in := doctor.state == "waiting":
            doctor.state = "checked"
    if let_in and not room:
        await relay.set_elsewhere(request, passes.read(doctor.link(), "doctor"), doctor.elsewhere)
        await send(request, doctor, "MAIL_LET_IN")
    # Questions that are waiting already must go to the right kind of doctor too.
    owner = passes.read(doctor.link(), "doctor")
    for question in [] if room else await every(request, owner):
        if question.open and question.specialty != doctor.specialty:
            with suppress(HTTPException):  # answered or removed in this very moment
                async with changing(request, owner, question.id) as question:
                    question.specialty = doctor.specialty
    return {}


@router.post("/api/team/refuse")
async def refuse(request: Request, wanted: One):
    """Only for somebody who was never let in. Their link then opens nothing, ever."""
    _, room = await by_team(request, wanted.team)
    async with changing_doctor(request, wanted.room, room) as doctor:
        if doctor.state != "waiting":
            raise HTTPException(409, ("let_in", "This doctor was let in already. Close their page instead."))
    await request.app.state.store.remove(f"doctor-{wanted.room}")
    return {}


@router.post("/api/team/link")
async def new_link(request: Request, wanted: One):
    """For a lost phone. The old links of the doctor and the assistant stop at once. Patients keep theirs."""
    who, room = await by_team(request, wanted.team)
    async with changing_doctor(request, wanted.room, room) as doctor:
        doctor.turn += 1
        doctor.history.append(Change(what="link", by=who.name))
    if room:
        return {"link": ""}
    for kind in ("doctor", "assistant"):
        await forget_phones(request, passes.Pass(kind, "", "", False, doctor.room))
    return {"link": doctor.link()}


@router.post("/api/team/stop")
async def stop(request: Request, wanted: One):
    """The doctor's page closes, and whoever waits for this doctor is passed on now."""
    who, room = await by_team(request, wanted.team)
    await close_doctor(request, wanted.room, by=who.name, practice_room=room)
    return {}


async def close_doctor(request: Request, key: str, by: str, practice_room: str = "", links_too: bool = False, check=lambda doctor: None) -> None:
    """`links_too` cancels the links of the doctor and their assistant as well: for a clinic that nobody trusts any more."""
    async with changing_doctor(request, key, practice_room) as doctor:
        check(doctor)
        if doctor.state != "checked":
            raise HTTPException(409, ("no_doctor", "This doctor is no longer on the list."))
        doctor.state = "stopped"
        doctor.turn += links_too
        doctor.history.append(Change(what="stopped", by=by))
    if practice_room:
        return
    owner = passes.read(doctor.link(), "doctor")
    await voice.forget(request, owner)
    waiting = [(owner, q) for q in await every(request, owner) if q.open and q.stage == "own" and not q.helper]
    waiting += [(other, q) for other, q in await relay.taken(request, owner) if q.open]
    for whose, question in waiting:
        with suppress(HTTPException):  # answered or removed in this very moment. The others still need somebody.
            await relay.pass_on(request, whose, question.id)


@router.post("/api/team/start")
async def start(request: Request, wanted: One):
    who, room = await by_team(request, wanted.team)
    async with changing_doctor(request, wanted.room, room) as doctor:
        if doctor.state != "stopped":
            raise HTTPException(409, ("no_doctor", "This doctor is no longer on the list."))
        doctor.state = "checked"
        doctor.history.append(Change(what="started", by=who.name))
    return {}
