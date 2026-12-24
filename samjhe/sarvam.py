"""Small Sarvam client. It never logs or prints what the patient said."""

import asyncio
import hashlib
import json

import httpx
from pydantic import ValidationError

from . import config
from .models import Heard, Part, Slot

BASE_URL = "https://api.sarvam.ai"
MAX_SPEECH_CHARS = 500

# List prices in rupees, December 2026.
CHAT_IN, CHAT_OUT = 10 / 1_000_000, 25 / 1_000_000
STT_MINUTE = 0.49
TTS_CHAR = 2 / 1_000


class SarvamError(Exception):
    """Carries a message that is safe to show on screen."""

    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.message = message
        self.status = status


FRIENDLY = {
    400: "Sarvam could not use that input. Please try again.",
    401: "The Sarvam API key was not accepted. Check SARVAM_API_KEY in .env.",
    402: "The Sarvam credits have run out. Add credits, then try again.",
    403: "The Sarvam API key was not accepted. Check SARVAM_API_KEY in .env.",
    422: "This Sarvam account cannot use that model. Check TTS_MODEL in .env.",
    429: "Sarvam is busy right now. Wait a few seconds and try again.",
}


def _nullable(kind: str, **extra) -> dict:
    return {"anyOf": [{"type": kind, **extra}, {"type": "null"}]}


def _part(**fields) -> dict:
    # The quote comes first, so the model finds the words before it interprets them.
    properties = {
        "quote": {"type": "string"},
        "status": {"type": "string", "enum": ["said", "not_said", "unclear"]},
        **fields,
    }
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


_PARTS = {
    "amount": _part(value=_nullable("number")),
    "times": _part(
        slots={"type": "array", "items": {"type": "string", "enum": [s.value for s in Slot]}},
        per_day=_nullable("integer"),
    ),
    "food": _part(value=_nullable("string", enum=["before", "after", "with"])),
    "days": _part(value=_nullable("integer")),
    "needs_help": {"type": "boolean"},
}
HEARD_SCHEMA = {
    "type": "object",
    "properties": _PARTS,
    "required": list(_PARTS),
    "additionalProperties": False,
}


class Sarvam:
    def __init__(self, http: httpx.AsyncClient | None = None):
        self.http = http or httpx.AsyncClient(base_url=BASE_URL, timeout=90)
        self.spent = 0.0

    async def close(self) -> None:
        await self.http.aclose()

    def _cost(self, label: str, rupees: float) -> None:
        self.spent += rupees
        print(f"[cost] {label}: about ₹{rupees:.3f} (this run: ₹{self.spent:.3f})")

    async def _post(self, path: str, **request) -> dict:
        if not config.API_KEY:
            raise SarvamError("Add SARVAM_API_KEY to the .env file, then restart.", 503)

        saved = None
        if config.CACHE_TEST_DATA and "json" in request:
            body = json.dumps([path, request["json"]], sort_keys=True, ensure_ascii=False)
            saved = config.CACHE_DIR / f"{hashlib.sha256(body.encode()).hexdigest()[:20]}.json"
            if saved.exists():
                return {**json.loads(saved.read_text("utf-8")), "_cached": True}

        headers = {"api-subscription-key": config.API_KEY}
        for attempt in range(3):
            try:
                response = await self.http.post(path, headers=headers, **request)
            except httpx.HTTPError:
                raise SarvamError("Could not reach Sarvam. Check the internet and try again.") from None
            if response.status_code not in (429, 503) or attempt == 2:
                break
            await asyncio.sleep(1.5 * 2**attempt)

        if response.status_code != 200:
            # Never include the reply body: it can repeat the patient's words.
            code = response.status_code
            print(f"[sarvam] {path} returned {code}")
            raise SarvamError(FRIENDLY.get(code, "Sarvam had a problem. Please try again."))
        reply = response.json()
        if saved:
            config.CACHE_DIR.mkdir(exist_ok=True)
            saved.write_text(json.dumps(reply, ensure_ascii=False), "utf-8")
        return reply

    async def speak(self, text: str) -> list[str]:
        """Return base64 WAV clips, to be played in order."""
        clips = []
        for piece in split_speech(text):
            reply = await self._post(
                "/text-to-speech",
                json={
                    "text": piece,
                    "language_code": "hi-IN",
                    "model": config.TTS_MODEL,
                    "speaker": config.TTS_SPEAKER,
                    "pace": 0.9,
                },
            )
            if not reply.get("_cached"):
                self._cost("speech out", len(piece) * TTS_CHAR)
            clips.extend(reply["audios"])
        return clips

    async def listen(self, audio: bytes, filename: str, content_type: str, seconds: float) -> str:
        """Turn the patient's voice into text. Never cached or saved."""
        reply = await self._post(
            "/speech-to-text",
            files={"file": (filename, audio, content_type)},
            data={"model": config.STT_MODEL, "mode": "transcribe", "language_code": "hi-IN"},
        )
        self._cost("speech in", min(max(seconds, 1), 30) / 60 * STT_MINUTE)
        return (reply.get("transcript") or "").strip()

    async def understand(self, transcript: str, asked: list[Part]) -> Heard:
        """Pull out what the patient said. The confirmed answer is never sent."""
        prompt = (config.ROOT / "prompts" / "heard.md").read_text("utf-8")
        question = {"asked_about": [part.value for part in asked], "patient_said": transcript}
        reply = await self._post(
            "/v2/chat/completions",
            json={
                "model": config.CHAT_MODEL,
                "messages": [
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": json.dumps(question, ensure_ascii=False)},
                ],
                "temperature": 0,
                "reasoning_effort": "medium",
                "max_tokens": 4000,
                "response_format": {
                    "type": "json_schema",
                    "json_schema": {"name": "heard", "strict": True, "schema": HEARD_SCHEMA},
                },
            },
        )
        usage = reply.get("usage") or {}
        if not reply.get("_cached"):
            self._cost(
                "understanding",
                usage.get("prompt_tokens", 0) * CHAT_IN
                + usage.get("completion_tokens", 0) * CHAT_OUT,
            )
        try:
            return Heard.model_validate_json(reply["choices"][0]["message"]["content"] or "")
        except (KeyError, IndexError, ValidationError):
            raise SarvamError("I could not work out that answer. Please try again.") from None


def split_speech(text: str, limit: int = MAX_SPEECH_CHARS) -> list[str]:
    """Split at sentence ends so that every piece fits the speech limit."""
    pieces, current = [], ""
    for part in text.replace("।", "।\n").replace("?", "?\n").replace("!", "!\n").split("\n"):
        part = part.strip()
        while len(part) > limit:
            pieces += [current] if current else []
            pieces, current, part = pieces + [part[:limit]], "", part[limit:]
        if current and len(current) + len(part) + 1 > limit:
            pieces.append(current)
            current = part
        else:
            current = f"{current} {part}".strip()
    return pieces + ([current] if current else [])
