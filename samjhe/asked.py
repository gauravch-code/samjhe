"""One question from a patient, kept encrypted with everything that happens to it."""

import asyncio
import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import replace
from typing import Literal
from weakref import WeakValueDictionary

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field, model_validator

from . import passes
from .clinic import keep_for
from .compare import ToCheck
from .doctors import AGAIN
from .languages import Language
from .models import Medicine

MAX_SOUND = 1_500_000  # 25 seconds are about 400,000 bytes
SOUNDS = ("audio/webm", "audio/mp4", "audio/ogg", "audio/wav", "audio/mpeg", "audio/aac", "audio/x-m4a")

GONE = ("gone", "This question is no longer here. Please ask it again.")


class Answer(BaseModel):
    said: str  # in the doctor's own words, with shorthand such as "BD" written out
    language: Language
    answer: str  # what the patient hears
    by: passes.Pass | None = None  # the other doctor who gave it, if it was not their own
    go_now: bool = False  # it sends the patient to a hospital or an ambulance at once


class Line(BaseModel):
    """One line that the paper agent picked for the doctor, word for word."""

    text: str
    report: str = ""  # the paper it stands on, or nothing for something this doctor answered before
    title: str = ""  # what that paper calls itself, and its date


class Found(BaseModel):
    lines: list[Line]
    read: int  # how many papers the agent opened
    papers: int  # of how many


class Event(BaseModel):
    """One line in the patient's record. Lines are only ever added."""

    at: float = Field(default_factory=time.time)
    what: Literal[
        "asked", "alerted", "busy", "silent", "closed", "passed", "accepted", "gave_back", "papers",
        "urgent", "answered", "heard", "garbled", "said_back", "agreed", "told", "called", "seen", "note", "unshared",
    ]  # fmt: skip
    by: passes.Pass | None = None  # the doctor who did it
    to: list[str] = []  # whom it was passed on to, or who was told
    text: str = ""  # exactly as it was said, or as the patient heard it
    language: Language | None = None
    shown: dict[Language, str] = {}  # the same in a doctor's language


class Question(BaseModel):
    id: str = Field(default_factory=lambda: secrets.token_urlsafe(18))
    patient: str
    medicines: list[Medicine]
    language: Language
    said: str  # as they said or typed it
    written: str = ""  # the same in its own script, if they typed Telugu or Hindi in English letters
    recorded: bool = False  # the doctor can hear them ask
    talked: bool = False  # the voice helper asked for the details, and the patient checked the text
    urgent: bool = False  # their newest words sound like an emergency: the patient is told to call 112, and the doctor sees it first
    emergency: bool = False  # the answer is about an emergency, so nobody is asked to say it back
    made: float = Field(default_factory=time.time)
    ends: float = 0  # it leaves together with the patient's papers
    state: str = "waiting"  # then answered, said_back, understood
    shown: dict[Language, str] = {}  # the question, in the doctor's language
    unsure: list[Language] = []  # that translation may mean something else
    found: Found | None = None  # what the paper agent picked out of the papers for this question
    drafts: dict[str, Answer] = {}  # an answer the doctor has not sent yet
    answer: Answer | None = None
    back: str = ""  # what the patient understood, in their words
    back_written: str = ""
    back_shown: dict[Language, str] = {}
    back_unsure: list[Language] = []
    to_check: dict[Language, list[ToCheck]] = {}  # words that may not match the answer. Not there yet, or it could not be done: no entry
    back_recorded: bool = False
    back_lost: bool = False  # they said that they did not understand, so there is nothing to agree to
    # Who is being asked: their own doctor, then the clinic, the city, all checked doctors, and then nobody is left.
    stage: str = "own"
    since: float = Field(default_factory=time.time)
    reached: bool = False  # their own doctor had the page open, or got an alert
    alerted: bool = False  # and it was an alert
    shared: bool = False  # the patient agreed that other doctors may see their papers
    helper: passes.Pass | None = None  # the other doctor who accepted
    specialty: str = ""  # of the patient's own doctor. Only the same kind of doctor may answer instead.
    unseen: bool = False  # another doctor helped, and the patient's own has not read it yet
    log: list[Event] = []  # everything that happened. It is saved together with the question, so none can get lost.
    passed: list[str] = []  # the rooms of doctors who said that they are busy, and are not asked again
    told: list[str] = []  # who knows that nobody has answered: the clinic, or nobody
    tried: int = 0  # how often the clinic was alerted
    called: bool = False

    @model_validator(mode="after")
    def _without_families(self):
        """Questions saved before 27 December 2026 can say that a family was told. That no longer exists."""
        self.told = [who for who in self.told if who != "family"]
        for event in self.log:
            event.to = [who for who in event.to if who != "family"]
        self.log = [event for event in self.log if event.what != "told" or event.to]
        return self

    def note(self, what: str, **more) -> None:
        self.log.append(Event(what=what, **more))

    @property
    def open(self) -> bool:
        """Is somebody still needed? A patient who said it back may have misunderstood."""
        return self.state in ("waiting", "said_back")

    @property
    def needs_call(self) -> bool:
        return self.open and self.stage == "nobody" and not self.helper


locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()


def lasting(owner: passes.Pass, question: Question) -> dict:
    """Everything about a question leaves on the same day, and with its patient."""
    keep = question.ends - question.made if question.ends else keep_for(owner)
    return {"parent": question.patient, "made": question.made, "keep": keep}


async def save(request: Request, owner: passes.Pass, question: Question, old: bytes | None = None) -> bool:
    """`owner` says whose patient this is, even while another doctor is answering.

    With `old`, save only if nobody else changed or removed it in the meantime.
    """
    store, data = request.app.state.store, question.model_dump_json().encode()
    rest = lasting(owner, question)
    if not await store.save("question", owner.room, question.id, data, old=old, **rest):
        return False
    # Questions that still need somebody are also listed in one place, so that none is forgotten.
    if question.open:
        doctor = passes.write(replace(owner, kind="doctor", patient=""))
        await store.save("open", "open", f"open-{question.id}", f"{question.id}\n{doctor}".encode(), **rest)
    else:
        await store.remove(f"open-{question.id}")
    return True


async def keep_sound(request: Request, owner: passes.Pass, question: Question, part: str, sound: bytes, kind: str) -> bool:
    """Keep the patient's own voice for the doctor. It leaves with the question. If it cannot be kept, the words are enough."""
    store = request.app.state.store
    try:
        if not sound or len(sound) > MAX_SOUND or kind not in SOUNDS or not await store.has_room(len(sound), owner.practice):
            return False
        await store.save("sound", owner.room, f"{part}-{question.id}", kind.encode() + b"\n" + sound, **lasting(owner, question))
    except Exception as error:  # noqa: BLE001 - a question must never get lost because of its recording
        print(f"[store] a recording was not kept: {type(error).__name__}")
        return False
    return True


async def _look(request: Request, owner: passes.Pass, key: str) -> tuple[Question, bytes]:
    found = await request.app.state.store.look("question", owner.room, key)
    question = Question.model_validate_json(found[0]) if found else None
    if not question or (owner.kind == "person" and question.patient != owner.patient):
        raise HTTPException(404, GONE)
    return question, found[1]


async def find(request: Request, owner: passes.Pass, key: str) -> Question:
    """Find a question. A patient reaches only their own."""
    return (await _look(request, owner, key))[0]


@asynccontextmanager
async def changing(request: Request, owner: passes.Pass, key: str):
    """One change at a time, so that two people cannot undo each other's.

    The lock is only for this process. During a deploy two versions of the site run on one database,
    so a change is also refused if the question is no longer as it was read, or was removed.
    """
    lock = locks.setdefault(key, asyncio.Lock())
    async with lock:
        question, old = await _look(request, owner, key)
        before = question.model_dump_json()
        yield question
        if question.model_dump_json() != before and not await save(request, owner, question, old):
            await _look(request, owner, key)  # says so if it was removed
            raise HTTPException(409, AGAIN)


async def every(request: Request, owner: passes.Pass, patient: str = "") -> list[Question]:
    found = await request.app.state.store.all("question", owner.room, patient)
    return [Question.model_validate_json(data) for data in found]


async def unfinished(request: Request) -> list[tuple[passes.Pass, Question]]:
    """Every question on the site that still needs somebody, with the doctor it was meant for."""
    found = []
    for data in await request.app.state.store.all("open", "open"):
        key, _, doctor = data.decode().partition("\n")
        owner = passes.read(doctor, "doctor")
        try:
            question = owner and await find(request, owner, key)
        except HTTPException:
            continue
        if question and question.open:
            found.append((owner, question))
    return found
