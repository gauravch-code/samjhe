"""Carry a patient's question to their doctor, and the doctor's answer back.

The patient only asks. Their link says who they are, so the doctor sees the question next to that
patient's reports. The doctor's name comes from the sealed link, so nobody can change it.
"""

import asyncio
import re
import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated
from weakref import WeakValueDictionary

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

from . import passes
from .alerts import alert
from .check import FOOD_WORDS, every_number, times_said
from .clinic import BAD_PASS, Given, Patient, allowed, find_patient, keep_for, patients_of
from .languages import VOICES, Language
from .models import Food, Medicine
from .reply import say, words_from
from .sarvam import SarvamError

HERE_SECONDS = 20  # the doctor's page asks for news every few seconds
MOST_WAITING = 5  # for one patient
MOST_QUESTIONS = 60  # for one patient, while they are kept
MAX_TEXT = 600

GONE = ("gone", "This question is no longer here. Please ask it again.")
NOT_HEARD = ("nothing", "Nothing was heard. Please say it again.")
BAD_DETAILS = ("details", "Please check the medicine details.")

router = APIRouter()
Key = Annotated[str, Field(max_length=60)]
MEDICINES = TypeAdapter(Annotated[list[Medicine], Field(max_length=30)])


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
    alerted: bool = False
    shown: dict[Language, str] = {}  # the question, in the doctor's language
    drafts: dict[str, Answer] = {}  # an answer the doctor has not sent yet
    answer: Answer | None = None
    back: str = ""  # what the patient understood, in their words
    back_shown: dict[Language, str] = {}


last_seen: dict[str, float] = {}  # when each doctor's page last asked for news
locks: WeakValueDictionary[str, asyncio.Lock] = WeakValueDictionary()


def _here(room: str) -> bool:
    return time.monotonic() - last_seen.get(room, float("-inf")) < HERE_SECONDS


async def _save(request: Request, who: passes.Pass, question: Question) -> None:
    data = question.model_dump_json().encode()
    await request.app.state.store.save(
        "question", who.room, question.id, data, parent=question.patient, made=question.made, keep=keep_for(who)
    )


async def _question(request: Request, who: passes.Pass, key: str) -> Question:
    """Find a question. A doctor reaches only their own patients' questions, and a patient only their own."""
    data = await request.app.state.store.load("question", who.room, key)
    question = Question.model_validate_json(data) if data else None
    if not question or (who.kind == "person" and question.patient != who.patient):
        raise HTTPException(404, GONE)
    return question


@asynccontextmanager
async def _changing(request: Request, who: passes.Pass, key: str):
    """One change at a time, so the doctor and the patient cannot undo each other's."""
    lock = locks.setdefault(key, asyncio.Lock())
    async with lock:
        question = await _question(request, who, key)
        yield question
        await _save(request, who, question)


async def _questions(request: Request, who: passes.Pass, patient: str = "") -> list[Question]:
    found = await request.app.state.store.all("question", who.room, patient)
    return [Question.model_validate_json(data) for data in found]


# ---------- The doctor's page ----------


class Opened(BaseModel):
    doctor: Given
    language: Language


class Chosen(BaseModel):
    doctor: Given
    question: Key
    draft: Key = ""


@router.post("/api/doctor/practice")
async def practice_doctor():
    return {"doctor": passes.practice()}


async def _translate(request: Request, who: passes.Pass, question: Question, language: Language) -> Question:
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
        async with _changing(request, who, question.id) as question:
            await put(question.said, question.shown)
            await put(question.back, question.back_shown)
    except HTTPException:
        pass  # removed in the meantime
    return question


@router.post("/api/doctor/inbox")
async def inbox(request: Request, opened: Opened):
    who = allowed(opened.doctor, "doctor")
    last_seen[who.room] = time.monotonic()
    patients = {patient.id: patient for patient in await patients_of(request, who)}
    found = [question for question in await _questions(request, who) if question.patient in patients]
    found = await asyncio.gather(*(_translate(request, who, question, opened.language) for question in found))

    def card(question: Question) -> dict:
        patient = patients[question.patient]
        return {
            "id": question.id,
            "state": question.state,
            "minutes": int((time.time() - question.made) / 60),
            "patient": patient.model_dump(include={"id", "name", "note", "reports"}),
            "medicines": question.medicines,
            "language": question.language,
            "said": question.said,
            "shown": question.shown.get(opened.language, ""),
            "answer": question.answer.said if question.answer else "",
            "back": question.back,
            "back_shown": question.back_shown.get(opened.language, ""),
        }

    # Only a practice doctor may open a patient's page, to see both sides.
    tries = [{"name": p.name, "link": who.for_patient(p.id)} for p in patients.values()] if who.practice else []
    return {**who.about(), "assistant": who.for_assistant(), "tries": tries, "questions": [card(q) for q in found]}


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
    asked = await _question(request, who, question)
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    sarvam = request.app.state.sarvam
    answer = await sarvam.pass_on(said, language, asked.language)
    back = await sarvam.pass_on(answer, asked.language, language)
    key = secrets.token_urlsafe(9)
    async with _changing(request, who, question) as asked:
        asked.drafts = {key: Answer(said=said, language=language, answer=answer)}  # only the newest can be sent
    # Either translation can slip. If only the one back did, the doctor must still look twice.
    differs = _differs(said, answer) or _differs(said, back)
    return {"draft": key, "said": said, "answer": answer, "back": back, "differs": differs}


@router.post("/api/doctor/send")
async def send(request: Request, chosen: Chosen):
    """Only a draft the doctor has seen can be sent."""
    async with _changing(request, allowed(chosen.doctor, "doctor"), chosen.question) as asked:
        if chosen.draft not in asked.drafts:
            raise HTTPException(409, GONE)
        asked.answer = asked.drafts.pop(chosen.draft)
        asked.state, asked.back, asked.back_shown = "answered", "", {}
    return {"state": asked.state}


@router.post("/api/doctor/agree")
async def agree(request: Request, chosen: Chosen):
    """The doctor says that the patient understood."""
    async with _changing(request, allowed(chosen.doctor, "doctor"), chosen.question) as asked:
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
    reach = "here" if _here(who.room) else "alerted" if question.alerted else "away"
    return {**question.model_dump(include={"id", "state", "language", "said", "answer"}), "reach": reach}


@router.post("/api/ask/doctor")
async def which_doctor(request: Request, to: To):
    """Who this link is for, and what they asked before. Never their note or reports."""
    who, patient = await _asking(request, to.to)
    mine = [_seen(q, who) for q in await _questions(request, who, patient.id)]
    return {**who.about(), "patient": patient.name, "language": patient.language, "questions": mine}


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
    before = await _questions(request, who, patient.id)
    if len(before) >= MOST_QUESTIONS or sum(q.state != "understood" for q in before) >= MOST_WAITING:
        raise HTTPException(429, ("full", "Too many questions are waiting. Please call the doctor instead."))
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    question = Question(patient=patient.id, medicines=taking, language=language, said=said)
    await _save(request, who, question)
    if await alert(request, who, "ALERT_QUESTION", question.id):
        async with _changing(request, who, question.id) as question:
            question.alerted = True
    return _seen(question, who)


@router.post("/api/ask/hear")
async def hear(request: Request, mine: Mine):
    """Read the doctor's answer aloud, always saying who it is from."""
    who = allowed(mine.to, "person")
    question = await _question(request, who, mine.question)
    if not question.answer:
        raise HTTPException(404, GONE)
    words = VOICES[question.language].words
    texts = [words.doctor_says(who.name), question.answer.answer]
    if question.state == "answered":
        texts.append(words.SAY_BACK)
    return say(request, question.language, {}, *texts, printed=[who.name] if who.name else None)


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
    asked = await _question(request, who, question)
    if not asked.answer:
        raise HTTPException(409, GONE)
    said = (await words_from(request, asked.language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    async with _changing(request, who, question) as asked:
        asked.back, asked.back_shown, asked.state = said, {}, "said_back"
    await alert(request, who, "ALERT_BACK", question)
    return _seen(asked, who)
