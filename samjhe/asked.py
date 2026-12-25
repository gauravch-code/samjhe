"""One question from a patient, kept encrypted with everything that happens to it."""

import asyncio
import secrets
import time
from contextlib import asynccontextmanager
from dataclasses import replace
from weakref import WeakValueDictionary

from fastapi import HTTPException, Request
from pydantic import BaseModel, Field

from . import passes
from .clinic import keep_for
from .languages import Language
from .models import Medicine

GONE = ("gone", "This question is no longer here. Please ask it again.")


class Answer(BaseModel):
    said: str  # in the doctor's own words
    language: Language
    answer: str  # what the patient hears


class Question(BaseModel):
    id: str = Field(default_factory=lambda: secrets.token_urlsafe(18))
    patient: str
    medicines: list[Medicine]
    language: Language
    said: str
    made: float = Field(default_factory=time.time)
    state: str = "waiting"  # then answered, said_back, understood
    shown: dict[Language, str] = {}  # the question, in the doctor's language
    drafts: dict[str, Answer] = {}  # an answer the doctor has not sent yet
    answer: Answer | None = None
    back: str = ""  # what the patient understood, in their words
    back_shown: dict[Language, str] = {}
    # Who is being asked: their own doctor, then the clinic, then all checked doctors, then nobody is left.
    stage: str = "own"
    since: float = Field(default_factory=time.time)
    reached: bool = False  # their own doctor had the page open, or got an alert
    shared: bool = False  # the patient agreed that other doctors may see their papers
    helper: passes.Pass | None = None  # the other doctor who accepted
    passed: list[str] = []  # the rooms of doctors who said that they are busy, and are not asked again
    told: list[str] = []  # who knows that nobody has answered: clinic, family
    called: bool = False


locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()


async def save(request: Request, owner: passes.Pass, question: Question) -> None:
    """`owner` says whose patient this is, even while another doctor is answering."""
    store, rest = request.app.state.store, {"parent": question.patient, "made": question.made, "keep": keep_for(owner)}
    await store.save("question", owner.room, question.id, question.model_dump_json().encode(), **rest)
    # Questions without an answer are also listed in one place, so that none is forgotten.
    if question.state == "waiting":
        doctor = passes.write(replace(owner, kind="doctor", patient=""))
        await store.save("open", "open", f"open-{question.id}", f"{question.id}\n{doctor}".encode(), **rest)
    else:
        await store.remove(f"open-{question.id}")


async def find(request: Request, owner: passes.Pass, key: str) -> Question:
    """Find a question. A patient reaches only their own."""
    data = await request.app.state.store.load("question", owner.room, key)
    question = Question.model_validate_json(data) if data else None
    if not question or (owner.kind == "person" and question.patient != owner.patient):
        raise HTTPException(404, GONE)
    return question


@asynccontextmanager
async def changing(request: Request, owner: passes.Pass, key: str):
    """One change at a time, so that two people cannot undo each other's."""
    lock = locks.setdefault(key, asyncio.Lock())
    async with lock:
        question = await find(request, owner, key)
        yield question
        await save(request, owner, question)


async def every(request: Request, owner: passes.Pass, patient: str = "") -> list[Question]:
    found = await request.app.state.store.all("question", owner.room, patient)
    return [Question.model_validate_json(data) for data in found]


async def waiting(request: Request) -> list[tuple[passes.Pass, Question]]:
    """Every question on the site that has no answer yet, with the doctor it was meant for."""
    found = []
    for data in await request.app.state.store.all("open", "open"):
        key, _, doctor = data.decode().partition("\n")
        owner = passes.read(doctor, "doctor")
        try:
            question = owner and await find(request, owner, key)
        except HTTPException:
            continue
        if question and question.state == "waiting":
            found.append((owner, question))
    return found
