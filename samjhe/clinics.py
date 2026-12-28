"""The list of clinics that signed up themselves: who they say they are, who phoned them, and whether their link still works.

A clinic's number proves nothing by itself: anybody can copy one, and the health registry gives a Facility ID
before anybody has checked the clinic. What counts is that somebody phoned a number which this form did not give,
and that whoever holds this page knows the code that was read out on that call.
"""

import hmac
import time
from contextlib import asynccontextmanager
from dataclasses import replace
from typing import Literal

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

from . import passes
from .store import DAY, KEEP, KEEP_PRACTICE

ALWAYS = 100 * 365 * DAY
CODE_LASTS = 3600
MOST_TRIES = 5
INVITE_DAYS = 7

AGAIN = ("again", "Somebody changed this at the same moment. Please try again.")
NO_CLINIC = ("no_clinic", "This clinic is no longer on the list.")


class Step(BaseModel):
    at: float = Field(default_factory=time.time)
    what: Literal["asked", "called", "checked", "link", "stopped", "started"]
    by: str = ""


class Clinic(BaseModel):
    room: str
    name: str
    kind: Literal["facility", "state"]  # a Facility ID of the health registry, or a registration with the state
    number: str
    address: str
    city: str
    person: str  # who signs up, to ask for on the phone. There is no phone number here on purpose.
    state: Literal["waiting", "checked", "stopped"] = "waiting"
    turn: int = 0
    code: str = ""  # sealed, never the code itself
    code_until: float = 0
    tries: int = 0
    made: float = Field(default_factory=time.time)
    history: list[Step] = []

    def link(self) -> str:
        return passes.write(passes.Pass("desk", self.name, "", False, self.room, turn=self.turn, listed=True))

    def invite(self) -> str:
        """For all doctors of this clinic. It only lets them ask: the clinic then confirms each one."""
        until = time.time() + INVITE_DAYS * DAY
        return passes.write(passes.Pass("invite", self.name, "", False, self.room, turn=self.turn, listed=True, until=until))

    def seal(self, code: str) -> str:
        return passes.seal(f"code\n{self.room}\n{code}")

    def knows(self, code: str) -> bool:
        return bool(self.code) and time.time() < self.code_until and hmac.compare_digest(self.code, self.seal(code))

    def patients_link(self, doctor: passes.Pass) -> str:
        """The assistant's page of one doctor. Unlike the doctor's own link for an assistant, it ends with the clinic's."""
        return replace(doctor, house=self.room, house_turn=self.turn + 1).for_assistant()


def shelf(practice_room: str = "") -> str:
    return f"clinics-{practice_room}" if practice_room else "clinics"


async def keep_clinic(request: Request, clinic: Clinic, practice_room: str = "", old: bytes | None = None) -> bool:
    keep = KEEP_PRACTICE if practice_room else KEEP if clinic.state == "waiting" else ALWAYS
    data = clinic.model_dump_json().encode()
    return await request.app.state.store.save("clinic", shelf(practice_room), f"clinic-{clinic.room}", data, made=clinic.made, keep=keep, old=old)


async def every_clinic(request: Request, practice_room: str = "") -> list[Clinic]:
    return [Clinic.model_validate_json(data) for data in await request.app.state.store.all("clinic", shelf(practice_room))]


async def find_clinic(request: Request, room: str) -> Clinic | None:
    data = await request.app.state.store.load("clinic", shelf(), f"clinic-{room}")
    return Clinic.model_validate_json(data) if data else None


@asynccontextmanager
async def changing_clinic(request: Request, room: str, practice_room: str = ""):
    """One change to one clinic. Refused if somebody else changed it at the same moment."""
    if not (found := await request.app.state.store.look("clinic", shelf(practice_room), f"clinic-{room}")):
        raise HTTPException(404, NO_CLINIC)
    clinic = Clinic.model_validate_json(found[0])
    yield clinic
    if not await keep_clinic(request, clinic, practice_room, found[1]):
        raise HTTPException(409, AGAIN)


async def still_theirs(request: Request, who: passes.Pass) -> bool:
    """Whether a link that a clinic made for its own staff still works."""
    if not who.house_turn:
        return True
    clinic = await find_clinic(request, who.house)
    return bool(clinic and clinic.state == "checked" and clinic.turn + 1 == who.house_turn)
