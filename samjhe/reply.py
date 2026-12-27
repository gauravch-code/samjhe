"""Hearing a person and speaking back, shared by the patient's and the doctor's pages."""

import json
from collections.abc import AsyncIterator

from fastapi import HTTPException, Request, UploadFile
from fastapi.responses import StreamingResponse

from .languages import VOICES, Language
from .pause import after_a_pause
from .sarvam import SarvamError

MAX_AUDIO_BYTES = 5_000_000


def say(
    request: Request,
    language: Language,
    answer: dict,
    *texts: str,
    printed: list[str] | None = None,
    shown: str = "",
    clips: AsyncIterator[str] | None = None,
) -> StreamingResponse:
    """Send the answer at once, then each voice clip as it is ready, one JSON object a line.

    `shown` is what the screen says, if it is not in the same language as the voice.
    `clips` is the sound, if it is not simply the texts read aloud.

    The screen never waits for the voice, and still works if the voice fails.
    """

    async def lines():
        yield json.dumps({**answer, "text": shown or " ".join(texts)}, ensure_ascii=False) + "\n"
        try:
            first = True
            async for clip in clips or request.app.state.sarvam.speak(VOICES[language], *texts, printed=printed):
                yield json.dumps({"clip": clip if first else after_a_pause(clip)}) + "\n"
                first = False
        except SarvamError as error:
            yield json.dumps({"voice_error": error.message, "code": error.code}) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson")


async def _sound(audio: UploadFile) -> tuple[bytes, str, str]:
    """The recording, a name for it, and what kind it is."""
    sound = await audio.read(MAX_AUDIO_BYTES + 1)
    if len(sound) > MAX_AUDIO_BYTES:
        raise HTTPException(413, ("long", "That recording is too long. Keep the answer under 25 seconds."))
    kind = (audio.content_type or "audio/webm").split(";")[0]
    return sound, f"answer.{kind.split('/')[-1]}", kind


async def recorded(audio: UploadFile | None) -> tuple[bytes, str]:
    """The same recording once more, to keep it for the doctor."""
    if audio is None:
        return b"", ""
    await audio.seek(0)
    sound, _, kind = await _sound(audio)
    return sound, kind


async def words_from(
    request: Request, language: Language, text: str, audio: UploadFile | None, seconds: float
) -> str:
    """What the person said or typed. Empty if they said nothing. The sound is not saved here."""
    if audio is None:
        return text.strip()
    sound, name, kind = await _sound(audio)
    return await request.app.state.sarvam.listen(VOICES[language], sound, name, kind, seconds) if sound else ""


async def dictated(
    request: Request, language: Language, text: str, audio: UploadFile | None, seconds: float, names: list[str]
) -> tuple[str, list[dict]]:
    """The same for a doctor, with this patient's medicines spelled right, and what was changed for that."""
    if audio is None:
        return text.strip(), []
    sound, name, kind = await _sound(audio)
    return await request.app.state.sarvam.dictate(VOICES[language], sound, name, kind, seconds, names) if sound else ("", [])
