"""A voice helper that asks a patient what their doctor will want to know, before the question is sent.

It is a Sarvam voice agent. It only asks: prompts/helper.md says what, and when. Afterwards the conversation becomes
one message in the patient's own words. The patient hears it, can change it, and sends it. Only the doctor answers.

The sound goes through this server, so the key stays here and nobody can talk longer than allowed. Nothing said is
kept or logged here: it is gone when the page closes. Only demo patients can use it, because Sarvam keeps
recordings of its voice agents for as long as the account's own settings say.
"""

import asyncio
import base64
import json
import re
import time
from contextlib import suppress

import httpx
from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from websockets.asyncio.client import connect
from websockets.exceptions import WebSocketException

from . import config
from .check import _plain
from .doctors import allowed, still_answers
from .languages import VOICES, Language
from .pause import after_a_pause
from .passes import Pass
from .sarvam import FRIENDLY, LIMITS, SCRIPTS, SarvamError

SIGNED = "https://apps.sarvam.ai/api/app-runtime/orgs/{}/workspaces/{}/apps/{}/url"
MINUTE = 3.5  # rupees for each minute that has begun, December 2026
LONGEST = 180  # seconds. The page counts down the last of them.
MOST_AT_ONCE = 3  # conversations on the whole site
MOST_SOUND = 64_000  # bytes in one piece, two seconds
RATE = 16_000
LAST_WORDS = 1.5  # seconds. What was said right before the button is still on its way as text.
FULL = ("busy", "Too many people are talking to the helper right now. Wait a minute, or press the microphone and ask your question.")
NOTHING = ("nothing", "Nothing was heard. Please say it again.")

router = APIRouter()
talking: set[int] = set()


def offered(who: Pass) -> bool:
    return bool(config.VOICE_AGENT and config.VOICE_AGENT_KEY) and who.practice


def _message(kind: str, **more) -> str:
    return json.dumps({"type": f"client.{kind}", "origin": "client", "timestamp": time.time(), **more}, ensure_ascii=False)


async def _address(socket: WebSocket) -> str:
    """Where this one conversation takes place. Sarvam gives out a new address for each."""
    query = {"interaction_type": "call"}
    try:
        reply = await socket.app.state.sarvam.http.get(SIGNED.format(*config.VOICE_AGENT), params=query, headers={"X-API-Key": config.VOICE_AGENT_KEY})
    except httpx.HTTPError:
        raise SarvamError("unreachable", "Could not reach Sarvam. Check the internet connection, then try again.") from None
    if reply.status_code != 200:
        print(f"[sarvam] the voice agent returned {reply.status_code}")
        raise SarvamError(*FRIENDLY.get(reply.status_code, ("down", "Sarvam had a problem on its side. Try again in a moment.")))
    more = {**query, "user_identifier": "demo", "user_identifier_type": "custom", "input_sample_rate": RATE, "output_sample_rate": RATE}
    return str(httpx.URL(reply.json()["url"]).copy_merge_params(more))


def _goes_on(old: str, new: str) -> bool:
    """While somebody speaks, Sarvam sends the same sentence again and again, each time longer: "It says.", then
    "It says Metformin." The end of the last word may still have changed. Anything else is a new sentence: better to
    keep something twice than to lose what a patient said."""
    before, after = _plain(old).split(), _plain(new).split()
    if not before or len(after) < len(before):
        return False
    last = len(before) - 1
    return after[:last] == before[:last] and after[last][:2] == before[last][:2]


def unanswered(lines: list[dict]) -> str:
    """What the helper asked last, if it heard no answer to it. The patient is told, because the doctor may need it."""
    last = max((i for i, line in enumerate(lines) if line["who"] == "patient"), default=-1)
    asked = [ask.strip() for line in lines[last + 1 :] for ask in re.findall(r"[^.!?।]*\?", line["words"])]
    return asked[-1] if asked else ""


class Talk:
    """One conversation: the page on one side, the voice agent on the other."""

    def __init__(self, page: WebSocket, agent):
        self.page, self.agent = page, agent
        self.lines: list[dict] = []  # who said what, in memory only
        self.closing = False  # the patient has pressed the button, and only their last words are still wanted

    async def from_page(self) -> None:
        """The patient's voice, until they press the button that ends it."""
        while True:
            got = await self.page.receive()
            if got["type"] == "websocket.disconnect":
                raise WebSocketDisconnect(got.get("code") or 1000)
            if got.get("bytes"):
                await self.pass_sound(got["bytes"][:MOST_SOUND])
            elif got.get("text"):  # the page has only one thing to say: that this is all
                self.closing = True
                for _ in range(int(LAST_WORDS * 10)):
                    await self.pass_sound(bytes(RATE // 10 * 2))
                    await asyncio.sleep(0.1)
                return

    async def pass_sound(self, sound: bytes) -> None:
        await self.agent.send(_message("media.audio_chunk", audio_base64=base64.b64encode(sound).decode(), format="audio/wav", sample_rate=RATE))

    async def from_agent(self) -> None:
        """The helper's voice, and what both of them said, until the helper ends it."""
        async for raw in self.agent:
            got = json.loads(raw)
            kind = got.get("type", "").removeprefix("server.")
            if self.closing and (kind == "media.audio_chunk" or got.get("role", "user") != "user"):
                continue
            # Between its turns the agent sends silence without end, at another rate. The page would take it for speech
            # and keep the patient's microphone closed.
            if kind == "media.audio_chunk" and got.get("audio_base64") and got.get("sample_rate", RATE) == RATE:
                await self.page.send_bytes(base64.b64decode(got["audio_base64"]))
            elif kind == "event.transcription" and (words := (got.get("content") or "").strip()):
                who = "patient" if got.get("role") == "user" else "helper"
                again = bool(self.lines) and self.lines[-1]["who"] == who and _goes_on(self.lines[-1]["words"], words)
                self.lines[len(self.lines) - again :] = [{"who": who, "words": words}]
                await self.page.send_json({"who": who, "words": words, "again": again})
            elif kind == "event.user_interrupt":
                await self.page.send_json({"hush": True})
            elif kind == "system.ping":
                await self.agent.send(_message("system.pong", event_id=got.get("event_id")))
            elif kind == "action.interaction_end":
                return

    async def pay(self) -> None:
        """Count each minute as it begins. A limit that is reached ends the conversation, and nothing said is lost."""
        sarvam = self.page.app.state.sarvam
        for _ in range(0, LONGEST, 60):
            sarvam._cost("talking to the helper", MINUTE)
            await asyncio.sleep(60)
            if sarvam.limits.reached():
                return

    async def run(self) -> None:
        """Whoever ends it first ends it for all."""
        parts = [asyncio.create_task(part) for part in (self.from_page(), self.from_agent(), self.pay())]
        try:
            done, _ = await asyncio.wait(parts, return_when=asyncio.FIRST_COMPLETED)
            for part in done:
                part.result()
        finally:
            for part in parts:
                part.cancel()
            await asyncio.gather(*parts, return_exceptions=True)


async def _talk(socket: WebSocket, who: Pass, language: Language) -> list[dict]:
    if len(talking) >= MOST_AT_ONCE:
        raise HTTPException(429, FULL)
    if limit := socket.app.state.sarvam.limits.reached():
        raise SarvamError(limit, LIMITS[limit], 429)
    talking.add(id(socket))
    talk, hello = None, VOICES[language].words.HELPER_HELLO
    try:
        async with connect(await _address(socket), max_size=4_000_000, open_timeout=10, close_timeout=2) as agent:
            await agent.send(_message(
                "action.interaction_start",
                agent_variables={"specialty": who.specialty or "general medicine", "language_name": SCRIPTS[language][0]},
                initial_language_name=SCRIPTS[language][0],
                initial_bot_message=hello,
            ))  # fmt: skip
            await socket.send_json({"ready": True, "seconds": LONGEST})
            await socket.send_json({"who": "helper", "words": hello, "again": False})  # Sarvam sends no text for this one
            talk = Talk(socket, agent)
            try:
                await talk.run()
            finally:  # also when the page was closed: Sarvam would go on listening, and counting minutes
                with suppress(WebSocketException):
                    await agent.send(_message("action.interaction_end"))
    except (WebSocketException, OSError, TimeoutError):
        # The line broke. What was said until then is still worth writing down.
        if not talk or not talk.lines:
            raise SarvamError("unreachable", "Could not reach Sarvam. Check the internet connection, then try again.") from None
    finally:
        talking.discard(id(socket))
    return talk.lines


@router.websocket("/api/ask/helper")
async def helper(socket: WebSocket):
    """The page first says whose link it has. After the conversation it gets the message, and the sound of it."""
    await socket.accept()
    try:
        first = await asyncio.wait_for(socket.receive_json(), 10)
        who = await allowed(socket, str(first["to"])[:2_000], "person")
        language = Language(first["language"])
        await still_answers(socket, who)
        if not offered(who):
            raise HTTPException(404, ("", "The helper is not available here."))
        lines = await _talk(socket, who, language)
        if not any(line["who"] == "patient" for line in lines):
            raise HTTPException(422, NOTHING)
        await socket.send_json({"writing": True})
        sarvam = socket.app.state.sarvam
        story, urgent = await sarvam.story(lines, language)
        if not story:
            raise HTTPException(422, NOTHING)
        await socket.send_json({"story": story, "urgent": urgent, "missed": "" if urgent else unanswered(lines)})
        # Whoever cannot read hears what will be sent. The text is on the screen already, so a missing voice is no error.
        with suppress(SarvamError):
            for i, clip in enumerate(await sarvam.speak_checked(VOICES[language], story)):
                await socket.send_json({"clip": after_a_pause(clip) if i else clip})
        await socket.close()
    except WebSocketDisconnect:
        pass  # they closed the page
    except HTTPException as error:
        await _failed(socket, *error.detail)
    except SarvamError as error:
        await _failed(socket, error.code, error.message)
    except (KeyError, TypeError, ValueError, TimeoutError):
        await _failed(socket, "details", "Please check the details.")


async def _failed(socket: WebSocket, code: str, message: str) -> None:
    with suppress(WebSocketDisconnect, RuntimeError):
        await socket.send_json({"error": message, "code": code})
        await socket.close()
