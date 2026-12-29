"""Small Sarvam client. It never logs or prints what the patient said."""

import asyncio
import base64
import hashlib
import json
import re
from collections.abc import AsyncIterator
from contextlib import suppress
from difflib import SequenceMatcher
from typing import Literal

import httpx
from pydantic import BaseModel, ValidationError

from . import config, names
from .aloud import aloud
from .changes import differs, lost_yes_or_no, misspoken, without_extra_no
from .check import _plain, every_number, numbers_said, times_said
from .compare import ToCheck, to_check
from .known import in_english_words
from .languages import VOICES, Language, Voice
from .limits import Limits
from .models import Food, Heard, Part, Slot, Unit
from .pause import full_stop
from .prescription import Draft, Found, clean, make_drafts
from .reasons import broken_reason, lost_reason, reason_first, said_once_why
from .typed import mended

BASE_URL = "https://api.sarvam.ai"
MAX_SPEECH_CHARS = 500
MAX_STORY = 600  # as long as a typed question may be
CHECKED_CHARS = 180  # about 20 seconds, because Sarvam listens to at most 30

# List prices in rupees, December 2026.
CHAT_IN, CHAT_OUT = 10 / 1_000_000, 25 / 1_000_000
CHECK_IN, CHECK_OUT = 35 / 1_000_000, 90 / 1_000_000
STT_MINUTE = 0.49
DICTATE_MINUTE = 0.50
SOUND_BYTES = 16_000
TRANSLITERATE_CHAR = 20 / 10_000
TTS_CHAR = 2 / 1_000
CLONE_CHAR = 2 / 1_000
PAGE = 0.50
DECIDE = 4 / 1_000_000
SURE_LANGUAGE = 0.7  # Prism must be this sure before typed words are written in another script
VERY_SURE_LANGUAGE = 0.9  # below this, words that are not English count as the language that this person speaks
CHECK_SECONDS = 10  # a check that takes longer is left out, so that nobody waits for it
AGAIN_SECONDS = 12  # the second model may take longer, because the first translation looked wrong
NAMES_SECONDS = 4  # after this, the voice reads a medicine name in English letters
OWN_VOICE_SECONDS = 15  # after this, the answer comes in the usual voice
ALIKE = 0.6  # how much of a sentence in a doctor's own voice must be heard again
MOST_PAGES = 20  # the most Sarvam reads from one file

MAX_PAGE_CHARS = 12_000
READ_SECONDS = 60
POLL_SECONDS = 1.5


class SarvamError(Exception):
    """Carries a message that is safe to show, and a code the page uses to translate it."""

    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


FRIENDLY = {
    400: ("file", "Sarvam could not use that file or recording. Try a different one."),
    401: ("key", "The Sarvam API key was not accepted. Check SARVAM_API_KEY in .env."),
    402: ("credits", "The Sarvam credits have run out. Nothing here is lost. Add credits, then try again."),
    403: ("key", "The Sarvam API key was not accepted. Check SARVAM_API_KEY in .env."),
    422: ("model", "This Sarvam account cannot use that model. Check TTS_MODEL in .env."),
    429: ("busy", "Too many requests at once. Wait ten seconds, then try again."),
}


LIMITS = {
    "today": "This free site has reached its limit for today. It starts again at midnight, India time.",
    "visitor": "This connection has used its share for this hour. Try again in the next hour.",
}
AT_ONCE = 8  # requests to Sarvam at the same time, so that a sudden rush cannot run past the limits
PAPERS_AT_ONCE = 3  # of those, for reading a clinic's papers. The rest stay free for people who are waiting.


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
    "amount": _part(each={"type": "array", "items": {"type": "number"}}, value=_nullable("number")),
    "times": _part(
        slots={"type": "array", "items": {"type": "string", "enum": [s.value for s in Slot]}},
        per_day=_nullable("integer"),
    ),
    "food": _part(value=_nullable("string", enum=["before", "after", "with"])),
    "days": _part(value=_nullable("integer")),
    "needs_help": {"type": "boolean"},
}


def _object(properties: dict) -> dict:
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


# Copying the words out first keeps the model from handing back an empty form for a full answer.
HEARD_SCHEMA = _object({"phrases": {"type": "array", "items": {"type": "string"}}, **_PARTS})
_SLOTS = {"type": "array", "items": {"type": "string", "enum": [slot.value for slot in Slot]}}
_FOUND = _object(
    {
        "written": {"type": "string"},
        "name": {"type": "string"},
        "amount_quote": {"type": "string"},
        "amount": _nullable("number"),
        "unit_quote": {"type": "string"},
        "unit": _nullable("string", enum=[unit.value for unit in Unit]),
        "slots_quote": {"type": "string"},
        "slots": _SLOTS,
        "food_quote": {"type": "string"},
        "food": _nullable("string", enum=[food.value for food in Food]),
        "days_quote": {"type": "string"},
        "days": _nullable("number"),
        "as_needed": {"type": "boolean"},
    }
)
PAGE_SCHEMA = _object({"medicines": {"type": "array", "items": _FOUND}})


STORY_SCHEMA = _object({"quotes": {"type": "array", "items": {"type": "string"}}, "message": {"type": "string"}, "urgent": {"type": "boolean"}})
PASS_ON_SCHEMA = _object({"english": {"type": "string"}, "answer": {"type": "string"}})
COMPARE_SCHEMA = _object({"parts": {"type": "array", "items": _object({"doctor": {"type": "string"}, "patient": {"type": "string"}, "match": {"type": "string", "enum": ["same", "different", "missing"]}})}})
# The name each language has in the prompt, and its letters.
SCRIPTS = {
    Language.HINDI: ("Hindi", "\u0900-\u097f"),
    Language.ENGLISH: ("English", "a-zA-Z"),
    Language.TELUGU: ("Telugu", "\u0c00-\u0c7f"),
    Language.TAMIL: ("Tamil", "\u0b80-\u0bff"),
    Language.BENGALI: ("Bengali", "\u0980-\u09ff"),
    Language.MARATHI: ("Marathi", "\u0900-\u097f"),
    Language.GUJARATI: ("Gujarati", "\u0a80-\u0aff"),
    Language.KANNADA: ("Kannada", "\u0c80-\u0cff"),
    Language.MALAYALAM: ("Malayalam", "\u0d00-\u0d7f"),
    Language.PUNJABI: ("Punjabi", "\u0a00-\u0a7f"),
    Language.ODIA: ("Odia", "\u0b00-\u0b7f"),
}
# Hindi and Marathi have the same letters. These small words tell them apart. "या" and "तो" are words of both.
SAME_LETTERS = {
    Language.HINDI: set("है हैं हूँ हूं था थी थे नहीं मत मैं मुझे मेरा मेरी मेरे आप आपका आपकी आपके को से का के की में और लीजिए लें कीजिए करें यह वह क्या पर भी बाद पहले".split()),
    Language.MARATHI: set("आहे आहेत आहोत नाही नाहीत नको नका मी मला माझा माझी माझे माझ्या तुम्ही तुमचा तुमची तुमचे तुमच्या आणि किंवा घ्या घेऊ घ्यायची करा हे ही ते ती का काय पण नंतर आधी आहात होते होता होती असेल".split()),
}


def _the_other_one(text: str, language: Language) -> int:
    """Above 0 if Devanagari text looks like Hindi where it should be Marathi, or the other way round."""
    if language not in SAME_LETTERS:
        return 0
    words = re.findall(r"[\u0900-\u097f]+", text)
    own = sum(word in SAME_LETTERS[language] for word in words)
    return sum(word in words_of for word in words for other, words_of in SAME_LETTERS.items() if other != language) - own


# Words that are English, and are not Hindi, Telugu or Tamil words typed in English letters.
# "the", "to", "me", "main", "is" and "are" are left out for that reason: Hindi has words that look the same.
ENGLISH_WORDS = set(
    "i my can cannot can't don't not will won't should and because have has had with without this that it of for from "
    "you your she he her his they what when which how after before take taking tablet tablets doctor's if am was were "
    "feel need go come tomorrow today morning night every day days".split()
)
# People also use these inside Telugu, Hindi and Tamil, so they do not show that a sentence is English.
BORROWED = set("tablet tablets doctor's morning night day days today tomorrow daily".split())


def looks_english(text: str) -> bool:
    if re.search("[\u0900-\u0d7f]", text):
        return False
    words = re.findall(r"[a-z']+", text.lower().replace("’", "'"))
    known = [word for word in words if word in ENGLISH_WORDS - BORROWED]
    return len(set(known)) >= 2 and len(known) >= 0.3 * len(words)


def _share(text: str, language: Language) -> float:
    """How much of the text is in this language's letters."""
    right = len(re.findall(f"[{SCRIPTS[language][1]}]", text))
    return right / max(1, len(re.findall(r"[^\W\d_]|[\u0900-\u0d7f]", text)))


def already_in(text: str, language: Language, chosen: Language | None = None) -> bool:
    """People do not always write in the language they chose. Such words must not be "translated" into themselves.

    `chosen` is the language of their page. If it is this one, fewer signs are enough. But a doctor whose
    page is in Hindi may still type in English, and a Hindi patient must not get that as it is.
    """
    if language is Language.ENGLISH:
        return looks_english(text) or (chosen is language and _share(text, language) > 0.5)
    if (chosen in SAME_LETTERS and chosen is not language and _the_other_one(text, language) >= 0) or _the_other_one(text, language) > 0:
        return False
    return _share(text, language) >= (0.3 if chosen is language else 0.6)


DOUBLED = re.compile(r"\b(I|will|the|a|an|to|is|are|am|it|and|of|in|my|your|for|with|can|should) \1\b", re.IGNORECASE)


def said_once(answer: str, said: str) -> str:
    """Now and then the model stutters: "I will will take", or a whole sentence twice. Say it as often as the person did."""
    if not DOUBLED.search(said):
        answer = DOUBLED.sub(r"\1", answer)
    sentences, original = (re.split(r"(?<=[.!?।])\s+", text.strip()) for text in (answer, said))
    kept: list[str] = []
    for at, sentence in enumerate(sentences):
        extra = len(kept) + len(sentences) - at > len(original)
        if not (extra and len(sentence.split()) > 1 and sentence.casefold() in (one.casefold() for one in kept)):
            kept.append(sentence)
    return " ".join(kept)


async def _soon(check, seconds: float = CHECK_SECONDS):
    """Wait for a check, but not for long."""
    try:
        return await asyncio.wait_for(check, seconds)
    except TimeoutError:
        raise SarvamError("slow", "The check took too long.") from None


def _strange_letters(text: str, language: Language) -> bool:
    """Gemma once wrote a Telugu word in the middle of a Kannada sentence. The voice cannot read that."""
    return bool(re.search(r"[\u0900-\u0963\u0966-\u0d7f]", re.sub(f"[{SCRIPTS[language][1]}]", "", text)))


def alike(text: str, heard: str) -> float:
    """How much of a text can be heard again, from 0 to 1. Spaces, commas and capital letters do not count."""
    plain = [re.sub(r"[\W_]+", "", words).casefold() for words in (text, heard)]
    return SequenceMatcher(None, *plain, autojunk=False).ratio()


class PassedOn(BaseModel):
    english: str
    answer: str


class Matched(BaseModel):
    doctor: str
    patient: str
    match: Literal["same", "different", "missing"]


class Compared(BaseModel):
    parts: list[Matched]


class Story(BaseModel):
    quotes: list[str]
    message: str
    urgent: bool


class Page(BaseModel):
    medicines: list[Found]


class Sarvam:
    def __init__(self, http: httpx.AsyncClient | None = None):
        self.http = http or httpx.AsyncClient(base_url=BASE_URL, timeout=90)
        self.spent = 0.0
        self.limits = Limits(config.DAILY_LIMIT, config.VISITOR_LIMIT)
        self._turns = asyncio.Semaphore(AT_ONCE)
        self.papers = asyncio.Semaphore(PAPERS_AT_ONCE)
        self._sending: set[asyncio.Task] = set()
        self._checked_names: dict[tuple[str, str], str] = {}  # medicine words only, until restart

    async def close(self) -> None:
        await self.http.aclose()

    def _cost(self, label: str, rupees: float) -> None:
        self.spent += rupees
        self.limits.add(rupees)
        print(f"[cost] {label}: about ₹{rupees:.3f} (this run: ₹{self.spent:.3f})")

    async def _send(self, method: str, path: str, booked: bool, **request) -> httpx.Response:
        """Wait for a turn, then send. What has been sent is always finished, even if nobody waits for it any more.

        People press "Stop the voice" or close the page. Breaking off a request at that moment can leave its
        connection open for good, and after a hundred of those nothing could be sent at all.
        """
        await self._turns.acquire()
        try:
            if method != "GET" and not booked and (limit := self.limits.reached()):
                raise SarvamError(limit, LIMITS[limit], 429)
            sending = asyncio.create_task(self.http.request(method, path, **request))
        except BaseException:
            self._turns.release()
            raise

        def done(task: asyncio.Task) -> None:
            self._sending.discard(task)
            self._turns.release()

        self._sending.add(sending)
        sending.add_done_callback(done)
        return await asyncio.shield(sending)

    async def _call(self, method: str, path: str, *, booked: bool = False, **request) -> dict:
        """Send one request. Checking on a job is free, and `booked` means it is already counted."""
        if not config.API_KEY:
            raise SarvamError("key", "Add SARVAM_API_KEY to the .env file, then restart.", 503)

        saved = None
        if config.CACHE_TEST_DATA and "json" in request:
            body = json.dumps([path, request["json"]], sort_keys=True, ensure_ascii=False)
            saved = config.CACHE_DIR / f"{hashlib.sha256(body.encode()).hexdigest()[:20]}.json"
            if saved.exists():
                return {**json.loads(saved.read_text("utf-8")), "_cached": True}

        headers = {"api-subscription-key": config.API_KEY}
        for attempt in range(3):
            try:
                response = await self._send(method, path, booked, headers=headers, **request)
            except httpx.HTTPError:
                raise SarvamError("unreachable", "Could not reach Sarvam. Check the internet connection, then try again.") from None
            if response.status_code not in (429, 503) or attempt == 2:
                break
            await asyncio.sleep(1.5 * 2**attempt)

        if response.status_code not in (200, 201):
            # Never include the reply body: it can repeat the patient's words.
            code = response.status_code
            print(f"[sarvam] {path.split('/job/')[0]} returned {code}")
            raise SarvamError(*FRIENDLY.get(code, ("down", "Sarvam had a problem on its side. Try again in a moment.")))
        reply = response.json()
        if saved:
            config.CACHE_DIR.mkdir(exist_ok=True)
            saved.write_text(json.dumps(reply, ensure_ascii=False), "utf-8")
        return reply

    async def _spoken_names(self, voice: Voice, printed: list[str]) -> dict[str, str]:
        """Medicine names in the voice's own script. Any doubt or failure keeps the printed word."""
        words = {word for name in printed for word in names.words_to_rewrite(name, voice.units)}

        async def rewrite(word: str) -> str:
            if known := names.usual(word, voice.language) or self._checked_names.get((voice.code, word)):
                return known

            try:
                local = await self._transliterate(word, "en-IN", voice.code, "names")
                back = await self._transliterate(local, voice.code, "en-IN", "names") if local else ""
            except SarvamError:
                return word
            if not names.same_sound(word, back):
                return word
            if len(self._checked_names) < 1000:
                self._checked_names[voice.code, word] = local
            return local

        rewritten = dict(zip(words, await asyncio.gather(*map(rewrite, words)), strict=True))
        return {name: names.spoken(name, rewritten, voice.units) for name in printed}

    async def _for_voice(self, text: str, voice: Voice) -> str:
        """A doctor's answer as the voice should read it. The screen keeps the names as they are on the packet.

        In ten languages, five medicine names in English letters were understood 37 times out of 50, and
        48 times in the language's own letters. "ibuprofen" was wrong in every one.
        """
        said = aloud(text, voice)
        if voice.code == "en-IN":
            return said
        words = {word for word in re.findall(r"(?<![A-Za-z0-9])[A-Za-z]{4,}(?![A-Za-z0-9])", said)}
        with suppress(SarvamError):
            said = names.put_in(said, await _soon(self._spoken_names(voice, sorted(words)), NAMES_SECONDS))
        return said

    async def speak(
        self, voice: Voice, *texts: str, printed: list[str] | None = None
    ) -> AsyncIterator[str]:
        """Give base64 sound clips in order, each as soon as it is ready.

        `printed` lists the medicine names in the texts, so that they can be said properly.
        """
        if printed and voice.units:
            said = await self._spoken_names(voice, printed)
            texts = [names.put_in(text, said) for text in texts]
        for piece in (piece for text in texts for piece in split_speech(text)):
            for clip in await self._say(voice, piece):
                yield clip

    async def _say(self, voice: Voice, piece: str, pace: float = 0.9) -> list[str]:
        piece = full_stop(piece, voice.code)
        reply = await self._call(
            "POST",
            "/text-to-speech",
            json={
                "text": piece,
                "language_code": voice.code,
                "model": voice.model,
                "speaker": voice.speaker,
                "pace": pace,
                "output_audio_codec": "mp3",
            },
        )
        if not reply.get("_cached"):
            self._cost("speech out", len(piece) * TTS_CHAR)
        return reply["audios"]

    async def speak_checked(self, voice: Voice, text: str) -> list[str]:
        """Say a doctor's answer, and listen to it before anybody else does.

        The sound is turned back into text. If a number, a time, or a "before" or "after" is not as written,
        that piece is said once more. If it is still wrong, nothing is given back: half an answer could mislead.
        """

        async def sure(piece: str) -> list[str]:
            if not misspoken(piece, "", voice.language):
                return await self._say(voice, piece)  # it has nothing of that kind
            for pace in (0.9, 0.85):
                clips = await self._say(voice, piece, pace)
                sound = b"".join(base64.b64decode(clip) for clip in clips)
                try:
                    heard = await _soon(self.listen(voice, sound, "answer.mp3", "audio/mpeg", len(sound) / SOUND_BYTES))
                except SarvamError as error:
                    print(f"[sarvam] the voice could not be checked: {error.code}")
                    return clips  # the voice itself is fine as far as we know, and the text is on the screen too
                if not misspoken(piece, heard, voice.language):
                    return clips
            raise SarvamError("garbled", "The voice did not say a number or a time clearly, so it was stopped. Please call the clinic.")

        said = await asyncio.gather(*(sure(piece) for piece in split_speech(await self._for_voice(text, voice), CHECKED_CHARS)))
        return [clip for clips in said for clip in clips]

    async def _say_like(self, voice: Voice, piece: str, sample: bytes) -> bytes:
        """Say it in the voice of `sample`, in any language. The sample goes along each time and is not saved at Sarvam."""
        reply = await self._call(
            "POST",
            "/voices/clone",
            files={"ref_audio": ("voice.wav", sample, "audio/wav")},
            data={"text": full_stop(piece, voice.code), "language_code": voice.code, "output_audio_codec": "mp3"},
        )
        self._cost("speech in a doctor's voice", len(piece) * CLONE_CHAR)
        return base64.b64decode(reply["audio_b64"])

    async def speak_like(self, voice: Voice, text: str, sample: bytes) -> list[str]:
        """Say a doctor's answer in their own voice, all of it or nothing.

        Every piece is listened to, also those without a number: copying a voice is newer than the usual voices.
        """

        async def sure(piece: str) -> str:
            for _ in range(2):
                sound = await self._say_like(voice, piece, sample)
                heard = await self.listen(voice, sound, "answer.mp3", "audio/mpeg", len(sound) / SOUND_BYTES)
                if not misspoken(piece, heard, voice.language) and alike(piece, heard) >= ALIKE:
                    return base64.b64encode(sound).decode()
            raise SarvamError("garbled", "Your voice did not come out clearly. Please try again.")

        pieces = split_speech(await self._for_voice(text, voice), CHECKED_CHARS)
        return list(await _soon(asyncio.gather(*map(sure, pieces)), OWN_VOICE_SECONDS))

    async def dictate(
        self, voice: Voice, audio: bytes, filename: str, content_type: str, seconds: float, names: list[str]
    ) -> tuple[str, list[dict]]:
        """Turn the doctor's voice into text, with the medicines of this patient spelled as in their papers.

        Gives the text, and each name that was changed. Never used for patients: their exact words matter.
        """
        try:
            reply = await self._call(
                "POST",
                "/v2/dictate",
                files={"file": (filename, audio, content_type)},
                data={
                    "language_code": voice.code,
                    "mode": "transcribe",
                    "style": json.dumps({"preset": "light"}),  # "clean" once made "2 one tablet" of a corrected dose
                    "vocabulary": json.dumps([{"word": name} for name in names], ensure_ascii=False),
                },
            )
        except SarvamError:
            return await self.listen(voice, audio, filename, content_type, seconds), []
        length = (reply.get("usage") or {}).get("audio_duration_s") or seconds
        self._cost("dictation", min(max(length, 1), 30) / 60 * DICTATE_MINUTE)
        heard, text = (reply.get("transcript") or "").strip(), (reply.get("text") or "").strip()
        if not text or reply.get("degraded") or differs(heard, text):
            return heard, []  # it may tidy the words, but never touch a number, a time, or a "before"
        fixes = [{"heard": fix["heard"], "wrote": fix["wrote"]} for fix in reply.get("corrections") or []]
        return text, [fix for fix in fixes if fix["heard"].casefold() != fix["wrote"].casefold()]

    async def listen(
        self, voice: Voice, audio: bytes, filename: str, content_type: str, seconds: float
    ) -> str:
        """Turn the patient's voice into text. Never cached or saved."""
        reply = await self._call(
            "POST",
            "/speech-to-text",
            files={"file": (filename, audio, content_type)},
            data={"model": config.STT_MODEL, "mode": "transcribe", "language_code": voice.code},
        )
        # The browser says how long it was, so do not simply believe it. A browser records at most this much each second.
        self._cost("speech in", min(max(seconds, len(audio) / SOUND_BYTES, 1), 30) / 60 * STT_MINUTE)
        return (reply.get("transcript") or "").strip()

    async def _ask(self, prompt: str, question: str, schema: dict, shape: type[BaseModel], what: str, effort: str = "medium", model: str = config.CHAT_MODEL):
        """Ask a chat model for an answer that must match the schema."""
        ours = model == config.CHAT_MODEL
        cost_in, cost_out = (CHAT_IN, CHAT_OUT) if ours else (CHECK_IN, CHECK_OUT)
        reply = await self._call(
            "POST",
            "/v2/chat/completions",
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": (config.ROOT / "prompts" / prompt).read_text("utf-8")},
                    {"role": "user", "content": question},
                ],
                "temperature": 0,
                **({"reasoning_effort": effort} if ours else {}),
                "max_tokens": 4000,
                "response_format": {
                    "type": "json_schema",
                    "json_schema": {"name": "answer", "strict": True, "schema": schema},
                },
            },
        )
        usage = reply.get("usage") or {}
        if not reply.get("_cached"):
            self._cost(
                what,
                usage.get("prompt_tokens", 0) * cost_in
                + usage.get("completion_tokens", 0) * cost_out,
            )
        try:
            return shape.model_validate_json(reply["choices"][0]["message"]["content"] or "")
        except (KeyError, IndexError, ValidationError):
            raise SarvamError("answer", "I could not work out that answer. Please try again.") from None

    async def understand(self, transcript: str, asked: list[Part]) -> Heard:
        """Pull out what the patient said. The confirmed answer is never sent."""
        question = {"asked_about": [part.value for part in asked], "patient_said": transcript}
        words = json.dumps(question, ensure_ascii=False)
        heard = await self._ask("heard.md", words, HEARD_SCHEMA, Heard, "understanding")
        blank = all(getattr(heard, part.value).status == "not_said" for part in Part)
        if blank and (numbers_said(transcript) or times_said(transcript, set())):
            # Now and then the model hands back an empty form for a full answer. Ask once more.
            again = await self._ask("heard.md", words, HEARD_SCHEMA, Heard, "understanding again", "low")
            return again.model_copy(update={"needs_help": heard.needs_help or again.needs_help})
        return heard

    async def pass_on(self, said: str, source: Language, target: Language, typed: str = "", model: str = config.CHAT_MODEL) -> str:
        """Say the same thing in another language. Raises an error rather than give back a bad one.

        `typed` is how they typed it in English letters, if they did. Each spelling can explain the other.
        It never gets the rest of the conversation. When it did, "Call 112 now" became "No, it is not dangerous. Call 112 now".
        """
        if already_in(said, target, chosen=source):
            return said
        name, letters = SCRIPTS[target]
        plain = {"said": reason_first(said, source, target), "say_it_in": name}
        both = {**plain, "the_same_as_typed_in_english_letters": typed} if typed else plain
        second_best = ()
        for effort, question in (("medium", both), ("low", {**plain, "said": said})):
            words = json.dumps(question, ensure_ascii=False)
            try:
                answer = (await self._ask("pass_on.md", words, PASS_ON_SCHEMA, PassedOn, "passing on", effort, model)).answer.strip()
            except SarvamError as error:
                if error.code != "answer" and not second_best:
                    raise
                continue
            # Now and then the model copies the sentence instead of translating it. Medicine names stay in English.
            right, all_letters = len(re.findall(f"[{letters}]", answer)), len(re.findall(r"[^\W\d_]|[\u0900-\u0d7f]", answer))
            if right and right >= all_letters * (0.9 if target is Language.ENGLISH else 0.4) and _the_other_one(answer, target) <= 0:
                answer = without_extra_no(said, said_once(answer, said), source, target)
                answer = said_once_why(said, answer, source, target)
                lost = lost_yes_or_no(said, answer, source, target), lost_reason(said, answer, source, target)
                if not any(lost) and not differs(said, answer, source, target) and not broken_reason(said, answer, source, target):
                    return answer
                # "Afternoon" once became "evening" in four languages. A second try often gets it right.
                if not second_best or lost < second_best[0]:
                    second_best = lost, answer
        if second_best:
            return second_best[1]  # whoever shows it says that something may be missing
        raise SarvamError("translate", "That could not be translated. Please say it another way.")

    async def story(self, talk: list[dict], language: Language) -> tuple[str, bool]:
        """One message to the doctor out of a conversation with the voice helper, and whether it sounds urgent.

        The model must name the patient's own words for it. If it cannot, or if a number is new, or if the model
        cannot be reached, the patient's words are used as they are: less tidy, but nothing is made up.
        In a test with seven conversations, sarvam-105b often gave back an empty form. gemma4 never did.
        """
        told = " ".join(line["words"] for line in talk if line["who"] == "patient")
        words = json.dumps({"write_in": SCRIPTS[language][0], "conversation": talk}, ensure_ascii=False)
        try:
            found = await self._ask("story.md", words, STORY_SCHEMA, Story, "writing down", model=config.CHECK_MODEL)
        except SarvamError as error:
            print(f"[sarvam] the message could not be written: {error.code}")
            return told[:MAX_STORY], False
        message = found.message.strip()
        if not message:
            return "", found.urgent
        both = " ".join(line["words"] for line in talk)
        # In any order: "I want to ask if I can take it" is often quoted as "can I take it?".
        said = set(_plain(told).split())
        real = bool(found.quotes) and all(set(_plain(quote).split()) <= said for quote in found.quotes)
        new = every_number(in_english_words(message, language)) - every_number(in_english_words(both, language)) - {1.0}
        if not real or new or len(message) > MAX_STORY:
            print(f"[sarvam] the message was not used: {'words' if not real else 'numbers' if new else 'length'}")
            message = told[:MAX_STORY]
        return message, found.urgent

    async def pass_on_again(self, said: str, source: Language, target: Language) -> str:
        """The same from the second model, for when the first one's translation looks wrong."""
        answer = await _soon(self.pass_on(said, source, target, model=config.CHECK_MODEL), AGAIN_SECONDS)
        if _strange_letters(answer, target):
            raise SarvamError("translate", "That could not be translated. Please say it another way.")
        return answer

    async def pass_back(self, answer: str, source: Language, target: Language) -> tuple[str, bool]:
        """Translate an answer back for the doctor with a second model, which never saw what the doctor said.

        A model that checks its own work can make the same mistake twice, and then both look right.
        If the second one cannot be reached, the first does it, and False says so.
        """
        try:
            return await _soon(self.pass_on(answer, source, target, model=config.CHECK_MODEL)), True
        except SarvamError:
            return await self.pass_on(answer, source, target), False

    async def same_meaning(self, said: str, heard: str) -> float:
        """How likely it is that the patient hears what the doctor said, from 0 to 1.

        Prism only decides, it never writes. So it cannot put words into the doctor's mouth.
        """
        if said == heard:
            return 1.0
        return (await _soon(self._decide("same_meaning.json", {"doctor_said": said, "patient_hears": heard})))["same"]

    async def same_question(self, said: str, shown: str) -> float:
        """The same for what a patient said, and what their doctor reads."""
        if said != shown:
            return (await _soon(self._decide("same_question.json", {"patient_said": said, "doctor_reads": shown})))["same"]
        if not re.search("[a-zA-Z]", said) or looks_english(said):
            return 1.0
        # Nothing was translated. That is right for English words, and not for Telugu in English letters.
        return 1.0 if (await _soon(self._decide("typed.json", said)))["words"]["en"] > 0.3 else 0.0

    async def compare(self, answer: str, back: str, model: str = config.CHECK_MODEL) -> list[ToCheck]:
        """Where the patient's own words may not match the doctor's answer. Both are in the doctor's language.

        The model may only point at words that are really there. It never writes anything the doctor reads.
        """
        words = json.dumps({"doctor_said": answer, "patient_said": back}, ensure_ascii=False)
        found = await self._ask("compare.md", words, COMPARE_SCHEMA, Compared, "comparing", model=model)
        return to_check(answer, back, [(part.doctor, part.patient, part.match) for part in found.parts])

    async def not_understood(self, said: str) -> float:
        """How likely it is that a patient only said that they did not understand."""
        return (await _soon(self._decide("not_understood.json", said)))["lost"]

    async def urgent(self, said: str) -> float:
        """How likely it is that somebody needs an ambulance or a hospital now."""
        return (await _soon(self._decide("urgent.json", said)))["urgent"]

    async def go_now(self, said: str) -> float:
        """How likely it is that the doctor sends the patient to a hospital now."""
        return (await _soon(self._decide("go_now.json", said)))["go_now"]

    async def _decide(self, prompt: str, state: str | dict) -> dict:
        """Ask Prism. It gives back how likely a "yes" is, or how likely each choice is."""
        questions = json.loads((config.ROOT / "prompts" / prompt).read_text("utf-8"))
        request = {"model": config.DECIDE_MODEL, "state": state, "questions": questions}
        reply = await self._call("POST", "/v2/systemone", json=request)
        if not reply.get("_cached"):
            self._cost("deciding", (reply.get("usage") or {}).get("input_tokens", 0) * DECIDE)
        try:
            answers = {name: reply["answers"][name] for name in questions}
            return {
                name: {choice: float(sure) for choice, sure in answer["probabilities"].items()} if "probabilities" in answer else float(answer["noul"])
                for name, answer in answers.items()
            }
        except (AttributeError, KeyError, TypeError, ValueError):
            raise SarvamError("answer", "I could not work out that answer. Please try again.") from None

    async def _transliterate(self, text: str, source: str, target: str, label: str) -> str:
        request = {"input": text, "source_language_code": source, "target_language_code": target}
        reply = await self._call("POST", "/transliterate", json=request)
        if not reply.get("_cached"):
            self._cost(label, len(text) * TRANSLITERATE_CHAR)
        return (reply.get("transliterated_text") or "").strip()

    async def in_script(self, typed: str, speaks: Language | None = None) -> str:
        """Many people type Telugu or Hindi in English letters: "rendu tablets vesukovacha".

        Written in their own script, the numbers and times can be checked like any other sentence. Which
        language it is comes from the words: people type Hindi on a Telugu page too. Few words, such as
        "udayam sagam", look like Tamil to Prism, so then it is what this person speaks.
        English stays as it is, and so does everything if there is any doubt or problem.
        """
        if not re.search("[a-zA-Z]", typed) or re.search("[\u0900-\u0d7f]", typed) or looks_english(typed):
            return typed
        try:
            sure = await _soon(self._decide("typed.json", typed))
            language, enough = max(sure["words"], key=sure["words"].get), SURE_LANGUAGE
            indian = sum(sure["words"].get(one, 0) for one in SCRIPTS if one != Language.ENGLISH)
            not_english = sure["words"]["en"] < 0.1 and indian >= 0.25
            if speaks in SCRIPTS and speaks != Language.ENGLISH and not_english and sure["words"][language] < VERY_SURE_LANGUAGE:
                language, enough = speaks, 0
            if sure["words"].get(language, 0) < enough or language not in SCRIPTS or language == Language.ENGLISH:
                return typed
            code = VOICES[language].code
            written = await _soon(self._transliterate(typed, "en-IN", code, "their own script"))
        except SarvamError as error:
            print(f"[sarvam] typed words were left in English letters: {error.code}")
            return typed
        written = mended(typed, written)
        if not written or re.search("[a-zA-Z][\u0900-\u0d7f]|[\u0900-\u0d7f][a-zA-Z]", written):
            return typed  # a word that is half in one script and half in another is a mistake
        # In Telugu, "can I take it?" and "you can take it" differ by one long vowel, which people do not type.
        # In Tamil they do type it: "sapidalam" is "you can take it", and it must not become a question.
        allowed = language == Language.TAMIL and re.search(r"l[ae]*m\b", typed.lower())
        return written if sure["asking"] < 0.5 or "?" in written or allowed else f"{written.rstrip('.। ')}?"

    async def read_paper(self, photo: bytes, filename: str, content_type: str) -> str:
        """Everything written on a photo or PDF. The photo is never saved here."""
        # Count the most this file can cost now, so that many files at once cannot run past the limits.
        most = (MOST_PAGES if content_type == "application/pdf" else 1) * PAGE
        if limit := self.limits.reached():
            raise SarvamError(limit, LIMITS[limit], 429)
        self.limits.add(most)
        try:
            async with asyncio.timeout(READ_SECONDS):  # by the clock: the page says that it stops after about a minute
                job = await self._call(
                    "POST",
                    "/doc-ai/v1/job/parse",
                    booked=True,
                    files={"file": (filename, photo, content_type)},
                    data={"language": "hi-IN", "output_format": "md", "content_type": "mixed"},
                )
                path = f"/doc-ai/v1/job/{job['job_id']}"
                while (status := (await self._call("GET", f"{path}/status")).get("status")) in ("pending", "running"):
                    await asyncio.sleep(POLL_SECONDS)
        except TimeoutError:
            raise SarvamError("slow", "Reading took longer than a minute, so it was stopped. Try again, or type the medicines.") from None
        if status not in ("completed", "partially_completed"):
            raise SarvamError("blurry", "The text in that photo is not clear enough. Try again in bright light with the page flat, or type the medicines.")

        results = await self._call("GET", f"{path}/results")
        pages = [page for doc in results.get("documents", []) for page in doc.get("pages", [])]
        self.limits.add(-most)
        self._cost("reading the photo", len(pages) * PAGE)
        blocks = [
            block.get("text") or ""
            for page in pages
            for block in sorted(page.get("blocks", []), key=lambda b: b.get("reading_order") or 0)
        ]
        return "\n".join(blocks)

    async def read_prescription(self, photo: bytes, filename: str, content_type: str) -> tuple[list[Draft], int]:
        """Read a photo or PDF into drafts for the helper to check."""
        return await self.medicines_in(await self.read_paper(photo, filename, content_type))

    async def medicines_in(self, paper: str) -> tuple[list[Draft], int]:
        if not (text := clean(paper)):
            return [], 0
        found = await self._ask("prescription.md", text[:MAX_PAGE_CHARS], PAGE_SCHEMA, Page, "finding medicines")
        drafts, left_out = make_drafts(found.medicines, text)
        return drafts, left_out + (len(text) > MAX_PAGE_CHARS)


def split_speech(text: str, limit: int = MAX_SPEECH_CHARS) -> list[str]:
    """Split at sentence ends so that every piece fits the speech limit."""
    pieces, current = [], ""
    for part in text.replace("।", "।\n").replace(". ", ".\n").replace("?", "?\n").replace("!", "!\n").split("\n"):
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
