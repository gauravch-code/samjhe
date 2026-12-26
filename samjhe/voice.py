"""A doctor's own voice, for reading their answers to patients in any language.

Only the doctor can add it, by reading a sentence aloud that says so. The app listens to that sentence, so a
recording of somebody saying something else is refused. The doctor hears the result before any patient does, and
can delete it at any time. The sample is encrypted like everything else that is kept.
"""

import io
import time
import wave
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel

from . import passes, relay
from .doctors import Given, allowed, now
from .languages import VOICES, FullLanguage, Language
from .sarvam import alike
from .store import DAY, KEEP_PRACTICE

MOST_BYTES = 3_000_000
SHORTEST, LONGEST = 5, 14.5  # seconds of a sample. Sarvam takes at most 15.
READ_ALOUD = 0.7  # how much of the sentence must be heard

BAD_SOUND = ("voice_sound", "That recording cannot be used. Please record it again.")
SHORT = ("voice_short", "That was too short. Please read the whole sentence.")
OTHER_WORDS = ("voice_words", "The app did not hear that sentence. Please read it aloud exactly as it is written.")
NO_VOICE = ("voice_none", "There is no recording of your voice here. Please record it first.")

router = APIRouter()


def _key(who: passes.Pass) -> str:
    return f"voice-{who.room}"


async def forget(request: Request, who: passes.Pass) -> None:
    await request.app.state.store.remove(_key(who))
    await relay.change_settings(request, who, voice="")


async def sample_of(request: Request, who: passes.Pass) -> bytes | None:
    """The voice in which this doctor's answers are read. None if they did not choose that, or have left."""
    if (await relay.settings(request, who)).voice != "on" or not await now(request, who):
        return None
    return await request.app.state.store.load("voice", who.room, _key(who))


def shortened(sound: bytes) -> tuple[bytes, float]:
    """The first seconds of a recording, and how long all of it was. The page sends plain 16-bit sound."""
    try:
        with wave.open(io.BytesIO(sound)) as given:
            rate, frames = given.getframerate(), given.getnframes()
            if (given.getnchannels(), given.getsampwidth()) != (1, 2) or not 16_000 <= rate <= 48_000:
                raise HTTPException(415, BAD_SOUND)
            data = given.readframes(int(rate * LONGEST))
    except (wave.Error, EOFError):
        raise HTTPException(415, BAD_SOUND) from None
    if len(data) / 2 / rate < SHORTEST:
        raise HTTPException(422, SHORT)
    out = io.BytesIO()
    with wave.open(out, "wb") as kept:
        kept.setnchannels(1)
        kept.setsampwidth(2)
        kept.setframerate(rate)
        kept.writeframes(data)
    return out.getvalue(), frames / rate


@router.post("/api/doctor/voice")
async def record(
    request: Request,
    doctor: Annotated[str, Form(max_length=2_000)],
    language: Annotated[FullLanguage, Form()],
    audio: Annotated[UploadFile, File()],
):
    """Keep a sample. No patient hears it before the doctor has listened to it and said yes."""
    who = await allowed(request, doctor, "doctor")
    sound = await audio.read(MOST_BYTES + 1)
    if len(sound) > MOST_BYTES:
        raise HTTPException(413, BAD_SOUND)
    sample, seconds = shortened(sound)
    voice = VOICES[language]
    heard = await request.app.state.sarvam.listen(voice, sound, "voice.wav", "audio/wav", seconds)
    if alike(voice.words.MY_VOICE, heard) < READ_ALOUD:
        raise HTTPException(422, OTHER_WORDS)
    store = request.app.state.store
    if not await store.has_room(len(sample), practice=who.practice):
        raise HTTPException(507, ("no_space", "There is no space left for reports. Remove patients you no longer need."))
    keep = KEEP_PRACTICE if who.practice else 365 * DAY
    await store.save("voice", who.room, _key(who), sample, made=time.time(), keep=keep)
    await relay.change_settings(request, who, voice="ready")
    return {"voice": "ready"}


class Wanted(BaseModel):
    doctor: Given
    language: Language


@router.post("/api/doctor/voice/hear")
async def hear(request: Request, wanted: Wanted):
    """The doctor listens to their own voice in a language that a patient speaks."""
    who = await allowed(request, wanted.doctor, "doctor")
    if not (sample := await request.app.state.store.load("voice", who.room, _key(who))):
        raise HTTPException(404, NO_VOICE)
    voice = VOICES[wanted.language]
    return {"clips": await request.app.state.sarvam.speak_like(voice, voice.words.VOICE_TRY, sample)}


class Choice(BaseModel):
    doctor: Given
    use: Literal["on", "delete"]


@router.post("/api/doctor/voice/use")
async def use(request: Request, choice: Choice):
    who = await allowed(request, choice.doctor, "doctor")
    if choice.use == "delete":
        await forget(request, who)
        return {"voice": ""}
    if not await request.app.state.store.load("voice", who.room, _key(who)):
        raise HTTPException(404, NO_VOICE)
    await relay.change_settings(request, who, voice="on")
    return {"voice": "on"}
