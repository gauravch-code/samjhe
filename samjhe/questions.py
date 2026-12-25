"""Carry a patient's question to their doctor, and the answer back, while both pages are open.

Questions wait in memory only, for a day at most. A restart clears them, and the patient's page
then says so. The doctor's name comes from the sealed link, so that nobody can change it.
"""

import asyncio
import re
import secrets
import time
from dataclasses import dataclass, field
from typing import Annotated

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

from . import passes
from .check import FOOD_WORDS, every_number, times_said
from .languages import VOICES, Language
from .models import Food, Medicine
from .reply import say, words_from
from .sarvam import SarvamError

KEEP_SECONDS = 24 * 3600
HERE_SECONDS = 20  # the doctor's page asks for news every few seconds
MOST_WAITING = 30  # for one doctor
MOST_QUESTIONS = 2_000
MAX_TEXT = 600

BAD_PASS = ("pass", "This link does not work. Ask for a new one.")
GONE = ("gone", "This question is no longer here. Please ask it again.")
NOT_HEARD = ("nothing", "Nothing was heard. Please say it again.")
BAD_DETAILS = ("details", "Please check the medicine details.")

router = APIRouter()
Pass = Annotated[str, Field(min_length=1, max_length=2_000)]
MEDICINES = TypeAdapter(Annotated[list[Medicine], Field(max_length=30)])


@dataclass
class Question:
    room: str
    who: str
    medicines: list[Medicine]
    language: Language
    said: str
    id: str = field(default_factory=lambda: secrets.token_urlsafe(18))
    made: float = field(default_factory=time.monotonic)
    state: str = "waiting"  # then answered, said_back, understood
    shown: dict[Language, str] = field(default_factory=dict)  # the question, in the doctor's language
    drafts: dict[str, dict] = field(default_factory=dict)  # answers the doctor has not sent yet
    answer: dict | None = None
    back: str = ""  # what the patient understood, in their words
    back_shown: dict[Language, str] = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


questions: dict[str, Question] = {}
last_seen: dict[str, float] = {}  # when each doctor's page last asked for news


def _forget_old() -> None:
    now = time.monotonic()
    for key in [key for key, question in questions.items() if now - question.made > KEEP_SECONDS]:
        del questions[key]
    for room in [room for room, seen in last_seen.items() if now - seen > KEEP_SECONDS]:
        del last_seen[room]


def _here(room: str) -> bool:
    return time.monotonic() - last_seen.get(room, float("-inf")) < HERE_SECONDS


def _doctor(given: str) -> passes.Doctor:
    if not (doctor := passes.doctor_from(given)):
        raise HTTPException(403, BAD_PASS)
    return doctor


def _asked(given: str) -> tuple[passes.Doctor, str]:
    if not (found := passes.asked_doctor(given)):
        raise HTTPException(403, BAD_PASS)
    return found


def _question(key: str, room: str | None = None) -> Question:
    """Find a question. A doctor can reach only their own patients' questions."""
    _forget_old()
    question = questions.get(key)
    if not question or (room is not None and question.room != room):
        raise HTTPException(404, GONE)
    return question


def _about(doctor: passes.Doctor) -> dict:
    return {"name": doctor.name, "registration": doctor.registration, "practice": doctor.practice}


# ---------- The doctor's page ----------


class Opened(BaseModel):
    doctor: Pass
    language: Language


class Chosen(BaseModel):
    doctor: Pass
    question: str = Field(max_length=60)
    draft: str = Field(default="", max_length=60)


@router.post("/api/doctor/practice")
async def practice_doctor():
    return {"doctor": passes.practice()}


async def _for_doctor(request: Request, question: Question, language: Language) -> dict:
    """The question as the doctor sees it. Each text is translated once, however often the page asks."""

    async def put(text: str, ready: dict[Language, str]) -> str:
        if text and language not in ready:
            try:
                ready[language] = await request.app.state.sarvam.pass_on(text, question.language, language)
            except SarvamError:
                ready[language] = ""  # the doctor sees the patient's own words, and is told
        return ready.get(language, "")

    async with question.lock:
        shown, back = await put(question.said, question.shown), await put(question.back, question.back_shown)
    return {
        "id": question.id,
        "state": question.state,
        "who": question.who,
        "minutes": int((time.monotonic() - question.made) / 60),
        "medicines": question.medicines,
        "language": question.language,
        "said": question.said,
        "shown": shown,
        "answer": question.answer["said"] if question.answer else "",
        "back": question.back,
        "back_shown": back,
    }


@router.post("/api/doctor/inbox")
async def inbox(request: Request, opened: Opened):
    doctor = _doctor(opened.doctor)
    _forget_old()
    last_seen[doctor.room] = time.monotonic()
    mine = [question for question in questions.values() if question.room == doctor.room]
    cards = await asyncio.gather(*(_for_doctor(request, question, opened.language) for question in mine))
    return {**_about(doctor), "patients": passes.patient_pass(doctor), "questions": cards}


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
    asked = _question(question, _doctor(doctor).room)
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    sarvam = request.app.state.sarvam
    answer = await sarvam.pass_on(said, language, asked.language)
    back = await sarvam.pass_on(answer, asked.language, language)
    key = secrets.token_urlsafe(9)
    asked.drafts = {key: {"said": said, "language": language, "answer": answer}}  # only the newest can be sent
    return {"draft": key, "said": said, "answer": answer, "back": back, "differs": _differs(said, answer)}


@router.post("/api/doctor/send")
async def send(chosen: Chosen):
    """Only a draft the doctor has seen can be sent."""
    asked = _question(chosen.question, _doctor(chosen.doctor).room)
    if chosen.draft not in asked.drafts:
        raise HTTPException(409, GONE)
    asked.answer = asked.drafts.pop(chosen.draft)
    asked.state, asked.back, asked.back_shown = "answered", "", {}
    return {"state": asked.state}


@router.post("/api/doctor/agree")
async def agree(chosen: Chosen):
    """The doctor says that the patient understood."""
    asked = _question(chosen.question, _doctor(chosen.doctor).room)
    if asked.state != "said_back":
        raise HTTPException(409, GONE)
    asked.state = "understood"
    return {"state": asked.state}


# ---------- The patient's page ----------


class To(BaseModel):
    to: Pass


class Mine(BaseModel):
    question: str = Field(max_length=60)


class Hearing(Mine, To):
    pass


@router.post("/api/ask/doctor")
async def which_doctor(to: To):
    doctor, room = _asked(to.to)
    return {**_about(doctor), "here": _here(room)}


@router.post("/api/ask")
async def ask(
    request: Request,
    to: Annotated[str, Form(max_length=2_000)],
    language: Annotated[Language, Form()],
    who: Annotated[str, Form(max_length=60)] = "",
    medicines: Annotated[str, Form(max_length=20_000)] = "[]",
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    _, room = _asked(to)
    try:
        taking = MEDICINES.validate_json(medicines)
    except ValidationError:
        raise HTTPException(422, BAD_DETAILS) from None
    _forget_old()
    waiting = sum(q.room == room and q.state != "understood" for q in questions.values())
    if waiting >= MOST_WAITING or len(questions) >= MOST_QUESTIONS:
        raise HTTPException(429, ("full", "Too many questions are waiting. Please call the doctor instead."))
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    question = Question(room, " ".join(who.split()), taking, language, said)
    questions[question.id] = question
    return {"question": question.id, "said": said, "here": _here(room)}


@router.post("/api/ask/news")
async def news(mine: Mine):
    question = _question(mine.question)
    return {"state": question.state, "here": _here(question.room), "said": question.said, "answer": question.answer}


@router.post("/api/ask/hear")
async def hear(request: Request, mine: Hearing):
    """Read the doctor's answer aloud, always saying who it is from."""
    question, (doctor, room) = _question(mine.question), _asked(mine.to)
    if question.room != room or not question.answer:
        raise HTTPException(404, GONE)
    words = VOICES[question.language].words
    texts = [words.doctor_says(doctor.name), question.answer["answer"], words.SAY_BACK]
    return say(request, question.language, {}, *texts, printed=[doctor.name] if doctor.name else None)


@router.post("/api/ask/back")
async def say_back(
    request: Request,
    question: Annotated[str, Form(max_length=60)],
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    """What the patient understood. The doctor judges it, not the app."""
    asked = _question(question)
    if not asked.answer:
        raise HTTPException(409, GONE)
    said = (await words_from(request, asked.language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    asked.back, asked.back_shown, asked.state = said, {}, "said_back"
    return {"state": asked.state, "said": said}
