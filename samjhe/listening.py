"""A page for checking each language by ear. It exists only in test mode (CACHE_TEST_DATA=1).

Some people understand a language but do not read it. They hear each sentence, compare it
with the English, and mark it right or wrong. Marks go to tmp/, which Git ignores.
"""

import json
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from . import config
from .languages import VOICES, FullLanguage, Language
from .pause import after_a_pause
from .models import Food, Heard, Medicine, Part, Slot, Unit, Verdict

router = APIRouter()
MARKS = config.ROOT / "tmp"


class Mark(BaseModel):
    language: FullLanguage
    english: Annotated[str, Field(max_length=1_000)]
    text: Annotated[str, Field(max_length=1_000)]
    verdict: Literal["right", "wrong"]
    note: Annotated[str, Field(max_length=1_000)] = ""


class Line(BaseModel):
    language: FullLanguage
    text: Annotated[str, Field(min_length=1, max_length=1_000)]


def med(**changes) -> Medicine:
    facts = {"name": "Paracetamol 500 mg", "amount": 1, "unit": Unit.TABLET, "times": [Slot.NIGHT]}
    return Medicine(**facts | {"food": Food.AFTER, "days": 5} | changes)


def heard(**changes) -> Heard:
    nothing = {"status": "not_said", "value": None, "quote": ""}
    times = {"status": "not_said", "slots": [], "per_day": None, "quote": ""}
    facts = {"amount": nothing, "times": times, "food": nothing, "days": nothing, "needs_help": False}
    return Heard(**facts | changes)


def spoken(words) -> list[str]:
    """Every kind of sentence a patient can hear. The same calls in English give the meaning."""
    amounts = [(0.5, "tablet"), (1, "tablet"), (1.5, "tablet"), (2, "tablet"), (2.5, "ml"), (1, "capsule"), (2, "drop")]
    lines = [words.sentence(Part.AMOUNT, med(amount=n, unit=unit)) for n, unit in amounts]
    for times in (["morning"], ["afternoon"], ["evening"], ["night"], ["morning", "night"], list(Slot)):
        lines.append(words.sentence(Part.TIMES, med(times=times)))
    lines += [words.sentence(Part.FOOD, med(food=food)) for food in Food]
    lines += [words.sentence(Part.DAYS, med(days=days)) for days in (1, 3, 7, 10)]
    lines.append(words.ask(list(Part)))
    said = {"status": "said", "quote": "x"}
    wrong = {Part.TIMES: Verdict.WRONG}
    lines.append(words.repair(med(), wrong, heard(times=said | {"slots": ["morning"], "per_day": None})))
    lines.append(words.repair(med(), {Part.AMOUNT: Verdict.WRONG}, heard(amount=said | {"value": 2})))
    lines.append(words.repair(med(), {Part.DAYS: Verdict.MISSING}, heard()))
    lines += [words.well_done(med()), words.NOT_HEARD, words.ASK_A_PERSON, words.CALL_HELPER]
    lines += [words.HELLO, *words.HEADINGS.values(), words.as_told("Paracetamol 500 mg"), words.IF_UNSURE]
    return lines


@router.get("/listening")
async def page():
    return FileResponse(config.ROOT / "samjhe" / "static" / "listening.html")


@router.get("/api/listening/{language}")
async def lines(language: FullLanguage):
    pairs = zip(spoken(VOICES[Language.ENGLISH].words), spoken(VOICES[language].words), strict=True)
    file = MARKS / f"marks-{language}.jsonl"
    marks = [json.loads(row) for row in file.read_text("utf-8").splitlines()] if file.exists() else []
    return {
        "lines": [{"english": english, "text": text} for english, text in pairs],
        "marks": {f"{mark['english']}\n{mark['text']}": mark["verdict"] for mark in marks},
    }


@router.post("/api/listening/say")
async def say(request: Request, line: Line):
    clips = request.app.state.sarvam.speak(VOICES[line.language], line.text, printed=["Paracetamol 500 mg"])
    return {"clips": [after_a_pause(clip) if i else clip for i, clip in enumerate([clip async for clip in clips])]}


@router.post("/api/listening/mark")
async def mark(mark: Mark):
    MARKS.mkdir(exist_ok=True)
    row = mark.model_dump(mode="json") | {"at": datetime.now().isoformat(timespec="seconds")}
    with (MARKS / f"marks-{mark.language}.jsonl").open("a", encoding="utf-8") as file:
        file.write(json.dumps(row, ensure_ascii=False) + "\n")
    return {"saved": True}
