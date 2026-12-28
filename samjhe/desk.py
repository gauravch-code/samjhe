"""A clinic signs up by itself, and then brings its own doctors.

1. The clinic gives its name, its number and its address. It is told that it will be phoned, but not asked for a
   phone number: whoever copied a real clinic's number would give their own phone.
2. Somebody finds the clinic in the official record, phones the number they find there, and asks if it signed up.
   Only then do they get a code, and read it out on that call.
3. The clinic types the code into its page. That proves that the page and the phone belong to the same people.
4. The clinic sends its doctors a link, and confirms each doctor who used it. The person who checks doctors still
   looks each one up in the medical register (team.py).
"""

import re
import secrets
import time
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, StringConstraints

from . import clinics, passes, team
from .clinics import CODE_LASTS, INVITE_DAYS, MOST_TRIES, Clinic, Step, changing_clinic, every_clinic, find_clinic, keep_clinic
from .doctors import BAD_PASS, Change, Doctor, Given, changing_doctor, everyone, keep_doctor, new_room

router = APIRouter()
CLINIC_CLOSED = ("clinic_closed", "This clinic’s page has been closed. Ask the person who runs Samjhe?.")
MOST_INVITED = 30  # doctors of one clinic who are not let in yet
FACILITY = re.compile(r"IN\d{10}")
Longer = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)]


def _plain(number: str) -> str:
    """The same number, however somebody wrote it."""
    return re.sub(r"[^\w]", "", number).upper()


# ---------- The clinic signs up ----------


class SignUp(BaseModel):
    name: team.Words
    kind: Literal["facility", "state"]
    number: team.Words
    address: Longer
    city: team.Words
    person: team.Words


@router.post("/api/clinics/join")
async def sign_up(request: Request, wanted: SignUp):
    """Gives the clinic its link at once. It opens nothing until the clinic knows the code from the call."""
    given = {key: " ".join(value.split()) for key, value in wanted.model_dump().items()}
    if wanted.kind == "facility":
        given["number"] = _plain(given["number"])
        if not FACILITY.fullmatch(given["number"]):
            raise HTTPException(422, ("facility", "A Facility ID starts with IN and has 10 digits after it."))
    if sum(clinic.state == "waiting" for clinic in await every_clinic(request)) >= team.MOST_WAITING:
        raise HTTPException(429, team.TOO_MANY)
    team.count_visitor()
    clinic = Clinic(room=new_room(), history=[Step(what="asked")], **given)
    await keep_clinic(request, clinic)
    return {"desk": clinic.link()}


class ByDesk(BaseModel):
    desk: Given


class WithCode(ByDesk):
    code: Annotated[str, StringConstraints(strip_whitespace=True, max_length=20)]


async def _clinic(request: Request, given: str, *kinds: str, waiting: bool = False) -> Clinic:
    who = passes.read(given, *(kinds or ("desk",)))
    clinic = await find_clinic(request, who.room) if who else None
    if clinic and clinic.state == "stopped":
        raise HTTPException(403, CLINIC_CLOSED)
    if not clinic or clinic.turn != who.turn:
        raise HTTPException(403, BAD_PASS)
    if clinic.state == "waiting" and not waiting:
        raise HTTPException(403, ("clinic_waiting", "This clinic has not been checked yet."))
    return clinic


async def _doctors(request: Request, clinic: Clinic) -> list[Doctor]:
    return [doctor for doctor in await everyone(request) if doctor.house == clinic.room]


@router.post("/api/clinics/open")
async def open_desk(request: Request, opened: ByDesk):
    clinic = await _clinic(request, opened.desk, waiting=True)
    about = clinic.model_dump(include={"name", "kind", "number", "address", "city", "state"})
    if clinic.state == "waiting":
        return {**about, "doctors": []}
    doctors = sorted(await _doctors(request, clinic), key=lambda doctor: (bool(doctor.vouched), doctor.state != "waiting", doctor.name.casefold()))
    shown = [
        {
            **doctor.model_dump(include={"room", "name", "registration", "council", "specialty", "state"}),
            "vouched": bool(doctor.vouched),
            "patients": clinic.patients_link(doctor.today()) if doctor.state == "checked" else "",
        }
        for doctor in doctors
    ]
    return {**about, "doctors": shown}


@router.post("/api/clinics/code")
async def enter_code(request: Request, wanted: WithCode):
    """Every wrong try is written down before anybody hears that it was wrong, so tries at the same moment do not help."""
    found = await _clinic(request, wanted.desk, waiting=True)
    if found.state == "checked":
        return {}
    async with changing_clinic(request, found.room) as clinic:
        if clinic.state != "waiting":
            raise HTTPException(409, clinics.AGAIN)
        asked = bool(clinic.code) and time.time() < clinic.code_until
        if right := clinic.knows(re.sub(r"\D", "", wanted.code)):
            clinic.state = "checked"
            clinic.history.append(Step(what="checked"))
        else:
            clinic.tries += 1
        if right or clinic.tries >= MOST_TRIES:
            clinic.code, clinic.code_until = "", 0
    if right:
        return {}
    if not asked or not clinic.code:
        raise HTTPException(409, ("code_over", "There is no code that works now. We will phone your clinic with a new one."))
    raise HTTPException(422, ("code_wrong", "This code is not right. Check it and try again."))


# ---------- Its doctors ----------


@router.post("/api/clinics/invite")
async def invite(request: Request, wanted: ByDesk):
    clinic = await _clinic(request, wanted.desk)
    return {"invite": clinic.invite(), "days": INVITE_DAYS}


class Invited(BaseModel):
    invite: Given


@router.post("/api/clinics/invited")
async def who_invites(request: Request, given: Invited):
    """So that the doctor sees which clinic they are joining."""
    clinic = await _clinic(request, given.invite, "invite")
    return {"clinic": clinic.name, "city": clinic.city}


class JoinByInvite(team.Applying, Invited):
    pass


@router.post("/api/clinics/doctor")
async def doctor_joins(request: Request, wanted: JoinByInvite):
    clinic = await _clinic(request, wanted.invite, "invite")
    # All doctors of a clinic may share its internet address, so what counts here is the clinic and not the visitor.
    waiting = [doctor for doctor in await everyone(request) if doctor.state == "waiting"]
    if len(waiting) >= team.MOST_WAITING or sum(doctor.house == clinic.room for doctor in waiting) >= MOST_INVITED:
        raise HTTPException(429, team.TOO_MANY)
    about = wanted.model_dump(exclude={"invite"})
    doctor = Doctor(room=new_room(), clinic=clinic.name, city=clinic.city, house=clinic.room, history=[Change(what="asked")], **about)
    await keep_doctor(request, doctor)
    return {"doctor": doctor.link()}


class OneDoctor(ByDesk):
    room: Annotated[str, Field(max_length=60)]


class Vouch(OneDoctor):
    ours: bool


@router.post("/api/clinics/vouch")
async def vouch(request: Request, wanted: Vouch):
    """The clinic knows its own people. Its word stands for the phone call, not for the look into the register."""
    clinic = await _clinic(request, wanted.desk)
    async with changing_doctor(request, wanted.room) as doctor:
        _ours(clinic, doctor)
        if doctor.state != "waiting":
            raise HTTPException(409, ("let_in", "This doctor was let in already. Close their page instead."))
        if wanted.ours and not doctor.vouched:
            doctor.vouched = clinic.name
            doctor.history.append(Change(what="vouched", by=clinic.name))
    if not wanted.ours:
        await request.app.state.store.remove(f"doctor-{wanted.room}")
    return {}


@router.post("/api/clinics/leave")
async def doctor_leaves(request: Request, wanted: OneDoctor):
    """A doctor who no longer works there. Their waiting questions go to somebody else."""
    clinic = await _clinic(request, wanted.desk)
    await team.close_doctor(request, wanted.room, by=clinic.name, check=lambda doctor: _ours(clinic, doctor))
    return {}


def _ours(clinic: Clinic, doctor: Doctor) -> None:
    if doctor.house != clinic.room:
        raise HTTPException(404, ("no_doctor", "This doctor is no longer on the list."))


# ---------- Whoever checks the clinics ----------


class OneClinic(team.ByTeam):
    room: Annotated[str, Field(max_length=60)]


class Called(OneClinic):
    in_record: bool  # found in the official record, with this name and this address
    said_yes: bool  # and phoned on a number from there, where they said that they did sign up


MADE_UP = {"name": "Example Eye Clinic (made up)", "kind": "facility", "number": "IN0000000000", "address": "1 Example Road", "city": "Hyderabad", "person": "Ms. Rekha (made up)"}


async def _team(request: Request, given: str) -> tuple[passes.Pass, str]:
    return await team.by_team(request, given)


@router.post("/api/team/clinics")
async def list_clinics(request: Request, opened: team.ByTeam):
    who, room = await _team(request, opened.team)
    if room and not await request.app.state.store.load("filled", room, f"filled-clinics-{room}"):
        await request.app.state.store.save("filled", room, f"filled-clinics-{room}", b"yes", made=time.time(), keep=clinics.KEEP_PRACTICE)
        await keep_clinic(request, Clinic(room=new_room(), history=[Step(what="asked")], **MADE_UP), room)
    found = await every_clinic(request, room)
    used = [_plain(clinic.number) for clinic in found if clinic.state != "waiting"]
    shown = [
        {**clinic.model_dump(exclude={"turn", "code", "tries"}), "used": clinic.state == "waiting" and _plain(clinic.number) in used}
        for clinic in sorted(found, key=lambda clinic: (clinic.state != "waiting", clinic.name.casefold()))
    ]
    return {"clinics": shown}


@router.post("/api/team/clinics/code")
async def make_code(request: Request, wanted: Called):
    """The code is shown once, to be read out on the call that is still going on."""
    who, room = await _team(request, wanted.team)
    if not (wanted.in_record and wanted.said_yes):
        raise HTTPException(422, ("both", "Do both checks first, then tick them."))
    code = f"{secrets.randbelow(1_000_000):06}"
    others = await every_clinic(request, room)
    async with changing_clinic(request, wanted.room, room) as clinic:
        if clinic.state != "waiting":
            raise HTTPException(409, ("clinic_in", "This clinic was let in already."))
        if any(other.state != "waiting" and _plain(other.number) == _plain(clinic.number) for other in others):
            raise HTTPException(409, ("clinic_twice", "Another clinic already uses this number. Make a new link for that one instead."))
        clinic.code, clinic.code_until, clinic.tries = clinic.seal(code), time.time() + CODE_LASTS, 0
        clinic.history.append(Step(what="called", by=who.name))
    return {"code": code}


@router.post("/api/team/clinics/refuse")
async def refuse_clinic(request: Request, wanted: OneClinic):
    _, room = await _team(request, wanted.team)
    async with changing_clinic(request, wanted.room, room) as clinic:
        if clinic.state != "waiting":
            raise HTTPException(409, ("clinic_in", "This clinic was let in already."))
    await request.app.state.store.remove(f"clinic-{wanted.room}")
    return {}


@router.post("/api/team/clinics/link")
async def new_clinic_link(request: Request, wanted: OneClinic):
    """For a lost phone. The old link, its invites and its way to the patients stop at once. Doctors keep their links."""
    who, room = await _team(request, wanted.team)
    async with changing_clinic(request, wanted.room, room) as clinic:
        if clinic.state != "checked":
            raise HTTPException(409, clinics.NO_CLINIC)
        clinic.turn += 1
        clinic.history.append(Step(what="link", by=who.name))
    return {"link": "" if room else clinic.link()}


@router.post("/api/team/clinics/stop")
async def stop_clinic(request: Request, wanted: OneClinic):
    """The clinic vouched for its doctors. When the clinic is closed, that word is gone, so their pages close too."""
    who, room = await _team(request, wanted.team)
    async with changing_clinic(request, wanted.room, room) as clinic:
        if clinic.state != "checked":
            raise HTTPException(409, clinics.NO_CLINIC)
        clinic.state = "stopped"
        clinic.turn += 1
        clinic.history.append(Step(what="stopped", by=who.name))
    for doctor in [] if room else await _doctors(request, clinic):
        if doctor.state == "waiting":
            await request.app.state.store.remove(f"doctor-{doctor.room}")
        elif doctor.state == "checked":
            await team.close_doctor(request, doctor.room, by=who.name, links_too=True)
    return {}


@router.post("/api/team/clinics/start")
async def start_clinic(request: Request, wanted: OneClinic):
    """The clinic opens again with a new link. Its doctors are opened one by one, by somebody who looked."""
    who, room = await _team(request, wanted.team)
    async with changing_clinic(request, wanted.room, room) as clinic:
        if clinic.state != "stopped":
            raise HTTPException(409, clinics.NO_CLINIC)
        clinic.state = "checked"
        clinic.history.append(Step(what="started", by=who.name))
    return {"link": "" if room else clinic.link()}
