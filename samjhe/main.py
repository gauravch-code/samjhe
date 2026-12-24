"""The web app. It keeps nothing: every request carries what it needs."""

import json
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from . import config, listening, take_home
from .check import check, only_spoken_times
from .languages import VOICES, Language
from .limits import KnowVisitor
from .models import Medicine, Part, TakeHome, Verdict
from .sarvam import Sarvam, SarvamError

MAX_TRIES = 2
MAX_AUDIO_BYTES = 5_000_000
MAX_TEXT = 1_000
MAX_PHOTO_BYTES = 10_000_000
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"}
BAD_DETAILS = ("details", "Please check the medicine details.")
STATIC = config.ROOT / "samjhe" / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.sarvam = Sarvam()
    yield
    await app.state.sarvam.close()


app = FastAPI(title="Samjhe?", lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(KnowVisitor, header=config.VISITOR_HEADER)
if config.CACHE_TEST_DATA:
    app.include_router(listening.router)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


@app.exception_handler(SarvamError)
async def sarvam_problem(request: Request, error: SarvamError):
    return JSONResponse({"error": error.message, "code": error.code}, status_code=error.status)


@app.exception_handler(RequestValidationError)
async def bad_input(request: Request, error: RequestValidationError):
    # The default reply repeats the input, so replace it.
    return JSONResponse({"error": BAD_DETAILS[1], "code": BAD_DETAILS[0]}, status_code=422)


@app.exception_handler(HTTPException)
async def plain_problem(request: Request, error: HTTPException):
    code, message = error.detail if isinstance(error.detail, tuple) else ("", error.detail)
    return JSONResponse({"error": message, "code": code}, status_code=error.status_code)


def say(
    request: Request,
    language: Language,
    answer: dict,
    *texts: str,
    codec: str = "wav",
    printed: list[str] | None = None,
) -> StreamingResponse:
    """Send the answer at once, then each voice clip as it is ready, one JSON object a line.

    The screen never waits for the voice, and still works if the voice fails.
    """

    async def lines():
        yield json.dumps({**answer, "text": " ".join(texts)}, ensure_ascii=False) + "\n"
        try:
            async for clip in request.app.state.sarvam.speak(
                VOICES[language], *texts, codec=codec, printed=printed
            ):
                yield json.dumps({"clip": clip}) + "\n"
        except SarvamError as error:
            yield json.dumps({"voice_error": error.message, "code": error.code}) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson")


@app.get("/")
async def home():
    return FileResponse(STATIC / "index.html")


@app.post("/api/explain")
async def explain(request: Request, medicine: Medicine, language: Language = Language.HINDI):
    words = VOICES[language].words
    parts = medicine.parts()
    question = words.ask(parts)
    facts = [{"part": part, "value": words.value(part, medicine)} for part in parts]
    answer = {"ask": question, "facts": facts}
    return say(
        request, language, answer, words.explain(medicine), question, printed=[medicine.name]
    )


@app.get("/home")
async def at_home():
    """What the patient opens later. Its medicines are in the link, after the #, which browsers never send."""
    return FileResponse(STATIC / "home.html")


@app.post("/api/note")
async def note(request: Request, wanted: TakeHome, language: Language = Language.HINDI):
    """The confirmed medicines as one spoken message, in MP3 so that phones and WhatsApp can play it."""
    text = take_home.message(VOICES[language].words, wanted)
    printed = [medicine.name for medicine in wanted.medicines] + wanted.in_person
    return say(request, language, {}, text, codec="mp3", printed=printed)


@app.post("/api/read")
async def read(request: Request, photo: Annotated[UploadFile, File()]):
    kind = (photo.content_type or "").split(";")[0]
    if kind not in PHOTO_TYPES:
        raise HTTPException(415, ("kind", "That file type cannot be read. Use a JPG or PNG photo, or a PDF."))
    data = await photo.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, ("big", "That file is over 10 MB. Take the photo again at a smaller size."))
    # The original file name can contain a patient's name, so it is not passed on.
    name = f"prescription.{PHOTO_TYPES[kind]}"
    drafts, left_out = await request.app.state.sarvam.read_prescription(data, name, kind)
    return {"drafts": drafts, "left_out": left_out}


@app.post("/api/check")
async def check_answer(
    request: Request,
    medicine: Annotated[str, Form(max_length=2_000)],
    language: Language = Language.HINDI,
    attempt: Annotated[int, Form(ge=1, le=MAX_TRIES)] = 1,
    already_correct: Annotated[str, Form(max_length=100)] = "",
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    try:
        facts = Medicine.model_validate_json(medicine)
        correct = {Part(part) for part in already_correct.split(",") if part}
    except (ValidationError, ValueError):
        raise HTTPException(422, BAD_DETAILS) from None

    sarvam, voice = request.app.state.sarvam, VOICES[language]
    words = voice.words
    said = text.strip()
    if audio is not None:
        sound = await audio.read(MAX_AUDIO_BYTES + 1)
        if len(sound) > MAX_AUDIO_BYTES:
            raise HTTPException(413, ("long", "That recording is too long. Keep the answer under 25 seconds."))
        said = ""
        if sound:
            kind = (audio.content_type or "audio/webm").split(";")[0]
            said = await sarvam.listen(
                voice, sound, f"answer.{kind.split('/')[-1]}", kind, seconds
            )
    if not said:
        # Silence is not a wrong answer, so it does not use up a try.
        answer = {"next": "again", "verdicts": {}, "said": "", "ask": "", "needs_help": False}
        return say(request, language, answer, words.NOT_HEARD)

    asked = [part for part in facts.parts() if part not in correct]
    heard = await sarvam.understand(said, asked)
    verdicts = check(facts, heard, said, correct)
    missed = [part for part, verdict in verdicts.items() if verdict is not Verdict.CORRECT]

    question = ""
    if heard.needs_help:
        step, spoken = "helper", [words.ASK_A_PERSON]
    elif not missed:
        step, spoken = "done", [words.well_done(facts)]
    elif attempt >= MAX_TRIES:
        step, spoken = "helper", [words.CALL_HELPER]
    else:
        step, question = "retry", words.ask(missed)
        spoken = [words.repair(facts, verdicts, only_spoken_times(heard, said)), question]
    answer = {
        "next": step,
        "verdicts": verdicts,
        "said": said,
        "ask": question,
        "needs_help": heard.needs_help,
    }
    return say(request, language, answer, *spoken, printed=[facts.name])
