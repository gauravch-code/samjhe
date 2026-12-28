"""The web app. Explaining medicines keeps nothing. Only a clinic's patients and questions are kept, in store.py."""

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Annotated

import asyncpg
import httpx
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from starlette.exceptions import HTTPException as NoSuchPage

from . import alerts, clinic, config, desk, handover, helper, listening, mail, questions, relay, take_home, team, voice
from .check import check, only_spoken_times
from .languages import VOICES, FullLanguage, Language
from .limits import KnowVisitor
from .models import Medicine, Part, TakeHome, Verdict
from .reply import say, words_from
from .safety import Safe
from .sarvam import Sarvam, SarvamError
from .spoken import CODES, written
from .store import Store

MAX_TRIES = 2
MAX_TEXT = 1_000
MAX_PHOTO_BYTES = 10_000_000
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "application/pdf": "pdf"}
BAD_DETAILS = ("details", "Please check the medicine details.")
STATIC = config.ROOT / "samjhe" / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.sarvam, app.state.store = Sarvam(), Store.new()
    app.state.alerts = httpx.AsyncClient()
    watching = asyncio.create_task(relay.watch(app))
    yield
    watching.cancel()
    await app.state.alerts.aclose()
    await app.state.store.close()
    await app.state.sarvam.close()


class FreshFiles(StaticFiles):
    """Browsers must ask for changes, or an update could mix old and new files."""

    def file_response(self, *args, **kwargs):
        response = super().file_response(*args, **kwargs)
        response.headers["Cache-Control"] = "no-cache"
        return response


app = FastAPI(title="Samjhe?", lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(Safe)
app.add_middleware(KnowVisitor, header=config.VISITOR_HEADER)
if config.CACHE_TEST_DATA:
    app.include_router(listening.router)
app.include_router(handover.router)
for part in (clinic, questions, helper, relay, alerts, mail, team, desk, voice):
    app.include_router(part.router)
app.mount("/static", FreshFiles(directory=STATIC), name="static")


@app.exception_handler(SarvamError)
async def sarvam_problem(request: Request, error: SarvamError):
    return JSONResponse({"error": error.message, "code": error.code}, status_code=error.status)


@app.exception_handler(asyncpg.PostgresError)
@app.exception_handler(asyncpg.InterfaceError)
@app.exception_handler(OSError)
async def store_problem(request: Request, error: Exception):
    return JSONResponse({"error": "Saved information cannot be reached now. Try again in a minute.", "code": "store"}, 503)


@app.exception_handler(RequestValidationError)
async def bad_input(request: Request, error: RequestValidationError):
    # The default reply repeats the input, so replace it.
    return JSONResponse({"error": BAD_DETAILS[1], "code": BAD_DETAILS[0]}, status_code=422)


@app.exception_handler(HTTPException)
async def plain_problem(request: Request, error: HTTPException):
    code, message = error.detail if isinstance(error.detail, tuple) else ("", error.detail)
    return JSONResponse({"error": message, "code": code}, status_code=error.status_code)


@app.exception_handler(NoSuchPage)
async def no_such_page(request: Request, error: NoSuchPage):
    """An address nobody made. Only people who look at a page get a page back."""
    if error.status_code == 404 and request.method in ("GET", "HEAD") and not request.url.path.startswith(("/api/", "/static/")):
        return FileResponse(STATIC / "missing.html", status_code=404)
    return JSONResponse({"error": error.detail, "code": ""}, status_code=error.status_code, headers=error.headers)


def page(address: str):
    """A page people open. Link checkers and previews ask with HEAD first whether it is there."""
    return app.api_route(address, methods=["GET", "HEAD"])


@page("/")
async def home():
    return FileResponse(STATIC / "index.html")


@page("/app")
async def app_start():
    """What the installed app opens: patient, doctor or clinic, each with their own link, and no demo."""
    return FileResponse(STATIC / "app.html")


@app.post("/api/explain")
async def explain(
    request: Request,
    medicine: Medicine,
    language: FullLanguage = Language.HINDI,
    reading: FullLanguage | None = None,
):
    """`language` is what the patient hears. `reading` is what the screen shows."""
    parts = medicine.parts()

    def say_it(words) -> list[str]:
        return [words.explain(medicine), words.ask(parts)]

    screen = VOICES[reading or language].words
    question = screen.ask(parts)
    facts = [{"part": part, "value": screen.value(part, medicine)} for part in parts]
    answer = {"ask": question, "facts": facts}
    return say(
        request,
        language,
        answer,
        *say_it(VOICES[language].words),
        printed=[medicine.name],
        shown=" ".join(say_it(screen)),
    )


@page("/home")
async def at_home():
    """What the patient opens later. Its medicines are in the link, after the #, which browsers never send."""
    return FileResponse(STATIC / "home.html")


@page("/doctor")
async def doctor():
    """The doctor's page. Without a private link after the #, a doctor can only ask to join, or try a demo."""
    return FileResponse(STATIC / "doctor.html")


@page("/team")
async def team_page():
    """For whoever checks the doctors."""
    return FileResponse(STATIC / "team.html")


@page("/clinics")
async def desk_page():
    """A clinic signs up here, and later brings its doctors."""
    return FileResponse(STATIC / "clinics.html")


@page("/clinic")
async def clinic_page():
    """The assistant's page."""
    return FileResponse(STATIC / "clinic.html")


@page("/ask")
async def ask_page():
    """The patient's page, with one thing to do."""
    return FileResponse(STATIC / "ask.html")


@page("/privacy")
async def privacy_page():
    """What is kept, where, for how long, and whom to ask."""
    return FileResponse(STATIC / "privacy.html")


@page("/try")
async def both_sides():
    """A practice clinic with the patient's phone and the doctor's screen next to each other."""
    return FileResponse(STATIC / "try.html")


@app.get("/ask.webmanifest")
async def ask_icon(language: Language = Language.ENGLISH, android: bool = False):
    """The icon on the patient's phone.

    Android installs an app only if it has a start address. There the app finds the patient's link in the browser's
    own storage. On an iPhone the icon has storage of its own, so it must open the page it was made from.
    """
    name = VOICES[language].words.ICON
    icons = [{"src": f"/static/icons/icon-{size}.png", "sizes": f"{size}x{size}", "type": "image/png"} for size in (192, 512)]
    look = {"display": "standalone", "background_color": "#f1f5fb", "theme_color": "#f1f5fb", "icons": icons}
    if android:
        look |= {"id": "/ask", "start_url": "/ask", "scope": "/ask"}
    return JSONResponse({"name": name, "short_name": name, **look}, media_type="application/manifest+json")


@app.get("/patient-words.js")
async def patient_words():
    """The patient's page in the languages of `patient_languages/`."""
    words = json.dumps({code: written(code)["screen"] for code in CODES}, ensure_ascii=False)
    return Response(f"const PATIENT_WORDS = {words};", media_type="text/javascript", headers={"Cache-Control": "no-cache"})


@app.get("/alerts.js")
async def alert_worker():
    """A page may receive alerts only through a script served from the top of the site."""
    return Response((STATIC / "alerts.js").read_text(encoding="utf-8"), media_type="text/javascript", headers={"Cache-Control": "no-cache"})


@app.post("/api/note")
async def note(request: Request, wanted: TakeHome, language: FullLanguage = Language.HINDI):
    """The confirmed medicines as one spoken message, in MP3 so that phones and WhatsApp can play it."""
    text = take_home.message(VOICES[language].words, wanted)
    printed = [medicine.name for medicine in wanted.medicines] + wanted.in_person
    return say(request, language, {}, text, printed=printed)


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
    language: FullLanguage = Language.HINDI,
    reading: FullLanguage | None = None,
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
    words, screen = voice.words, VOICES[reading or language].words
    said = await sarvam.in_script(await words_from(request, language, text, audio, seconds), language)
    if not said:
        # Silence is not a wrong answer, so it does not use up a try.
        answer = {"next": "again", "verdicts": {}, "said": "", "ask": "", "needs_help": False}
        return say(request, language, answer, words.NOT_HEARD, shown=screen.NOT_HEARD)

    asked = [part for part in facts.parts() if part not in correct]
    heard = await sarvam.understand(said, asked)
    verdicts = check(facts, heard, said, correct)
    missed = [part for part, verdict in verdicts.items() if verdict is not Verdict.CORRECT]

    if heard.needs_help:
        step = "helper"
    elif not missed:
        step = "done"
    else:
        step = "helper" if attempt >= MAX_TRIES else "retry"

    def reply(words) -> list[str]:
        if heard.needs_help:
            return [words.ASK_A_PERSON]
        if step == "done":
            return [words.well_done(facts)]
        if step == "helper":
            return [words.CALL_HELPER]
        return [words.repair(facts, verdicts, only_spoken_times(heard, said)), words.ask(missed)]

    answer = {
        "next": step,
        "verdicts": verdicts,
        "said": said,
        "ask": screen.ask(missed) if step == "retry" else "",
        "needs_help": heard.needs_help,
    }
    return say(
        request,
        language,
        answer,
        *reply(words),
        printed=[facts.name],
        shown=" ".join(reply(screen)),
    )
