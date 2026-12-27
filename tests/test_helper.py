"""The voice helper, with a pretend voice agent that speaks the same protocol as Sarvam's."""

import asyncio
import base64
import json
import threading
import time

import httpx
import pytest
from starlette.websockets import WebSocketDisconnect
from websockets.asyncio.server import serve

from samjhe import config, helper, main
from samjhe.sarvam import Sarvam
from tests.clinic_site import DOCTOR, add, inbox, site  # noqa: F401

TALK = [("bot", "Since when?"), ("user", "My knees hurt since 3 days."), ("bot", "Have you taken anything?"), ("user", "No.")]
FILLER = b"\0\0" * 800  # what the real one sends between its turns, all the time
STORY = {"quotes": ["My knees hurt since 3 days"], "message": "My knees hurt since 3 days. I have not taken anything for it.", "urgent": False}


class Agent:
    """What the pretend agent says, and what it was sent."""

    def __init__(self):
        self.talk, self.story, self.got, self.ends, self.signed, self.told, self.late = TALK, STORY, [], True, 200, [], None

    async def __call__(self, line):
        def news(kind, **more):
            return json.dumps({"type": f"server.{kind}", **more})

        self.got.append(json.loads(await line.recv()))
        await line.send(news("action.interaction_connected"))
        await line.send(news("system.ping", event_id="p1"))
        await line.send(news("media.audio_chunk", audio_base64=base64.b64encode(FILLER).decode(), sample_rate=8000))
        await line.send(news("media.audio_chunk", audio_base64=base64.b64encode(b"\1\0" * 80).decode(), sample_rate=16000))
        await line.send(news("media.audio_chunk", audio_base64="", status="completed"))
        for role, content in self.talk:
            await line.send(news("event.transcription", role=role, content=content))
        if self.ends:
            await line.send(news("action.interaction_end"))
        async for raw in line:
            self.got.append(json.loads(raw))
            if self.late and len(self.got) == 6:  # while the last sound is on its way
                await line.send(news("event.transcription", role="bot", content="Too late?"))
                await line.send(news("event.transcription", role=self.late[0], content=self.late[1]))

    def kinds(self):
        return [message["type"] for message in self.got]


@pytest.fixture
def agent(site, monkeypatch):  # noqa: F811
    agent, up, port, stop = Agent(), threading.Event(), [], None

    async def listen():
        nonlocal stop
        stop = asyncio.Event()
        async with serve(agent, "127.0.0.1", 0) as server:
            port.append(server.sockets[0].getsockname()[1])
            up.set()
            await stop.wait()

    loop = asyncio.new_event_loop()
    thread = threading.Thread(target=lambda: loop.run_until_complete(listen()), daemon=True)
    thread.start()
    assert up.wait(5)

    def sarvam(request):
        if "app-runtime" in request.url.path:
            agent.address = request
            return httpx.Response(agent.signed, json={"url": f"ws://127.0.0.1:{port[0]}/talk?key=signed", "reference_id": "1"})
        if request.url.path == "/text-to-speech":
            return httpx.Response(200, json={"audios": [base64.b64encode(b"voice").decode()]})
        if request.url.path == "/speech-to-text":
            return httpx.Response(200, json={"transcript": agent.story["message"]})
        if request.url.path == "/v2/systemone":
            return httpx.Response(500)
        agent.told.append(json.loads(json.loads(request.content)["messages"][-1]["content"]))
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(agent.story)}}], "usage": {}})

    monkeypatch.setattr(config, "VOICE_AGENT", ("org", "space", "app"))
    monkeypatch.setattr(config, "VOICE_AGENT_KEY", "agent-key")
    main.app.state.sarvam = Sarvam(httpx.AsyncClient(transport=httpx.MockTransport(sarvam), base_url="https://sarvam.test"))
    yield agent
    loop.call_soon_threadsafe(stop.set)
    thread.join(5)
    loop.close()


def practice_patient(site):  # noqa: F811
    doctor = site.post("/api/doctor/practice").json()["doctor"]
    return inbox(site, doctor).json()["tries"][0]["link"]


def talk(site, to, language="en", say=()):  # noqa: F811
    """Everything the page gets, until the line is closed."""
    news = []
    with site.websocket_connect("/api/ask/helper") as line:
        line.send_json({"to": to, "language": language})
        for piece in say:
            line.send_bytes(piece) if isinstance(piece, bytes) else line.send_text(piece)
        try:
            while True:
                got = line.receive()
                if got["type"] == "websocket.close":
                    break
                news.append(got.get("bytes") or json.loads(got["text"]))
        except WebSocketDisconnect:
            pass
    return news


def named(news, name):
    return [piece[name] for piece in news if isinstance(piece, dict) and name in piece]


def test_a_conversation_becomes_one_message_to_check(site, agent):  # noqa: F811
    news = talk(site, practice_patient(site), say=(b"\0\0" * 1600,))
    assert named(news, "ready") == [True] and b"\1\0" * 80 in news and FILLER not in news
    hello, *words = named(news, "words")
    assert "computer" in hello and words == [words for _, words in TALK]
    assert named(news, "story") == [STORY["message"]] and named(news, "urgent") == [False] and named(news, "clip")
    start = agent.got[0]
    assert start["initial_language_name"] == "English" and "computer" in start["initial_bot_message"]
    assert "client.system.pong" in agent.kinds()
    assert agent.told[0]["conversation"][1] == {"who": "patient", "words": "My knees hurt since 3 days."}
    assert not helper.talking


def test_a_sentence_that_grows_counts_once(site, agent):  # noqa: F811
    growing = ["My.", "My knee.", "My knees hurt sins", "My knees hurt since 3 days."]
    agent.talk = [*(("user", words) for words in growing), ("user", "I fell."), ("user", "I took two."), ("bot", "Is it getting worse?"), ("user", "No.")]
    news = talk(site, practice_patient(site))
    said = [line["words"] for line in agent.told[0]["conversation"]]
    assert said == ["My knees hurt since 3 days.", "I fell.", "I took two.", "Is it getting worse?", "No."]
    assert named(news, "again") == [False, False, True, True, True, False, False, False, False]


def test_the_key_never_reaches_the_page(site, agent):  # noqa: F811
    news = talk(site, practice_patient(site))
    assert agent.address.headers["X-API-Key"] == "agent-key"
    assert "test-key" not in str(news) and "signed" not in str(news)


def test_a_closed_page_ends_the_call_at_sarvam_too(site, agent):  # noqa: F811
    agent.ends = False
    with site.websocket_connect("/api/ask/helper") as line:
        line.send_json({"to": practice_patient(site), "language": "en"})
        assert line.receive_json()["ready"]
    for _ in range(50):
        if "client.action.interaction_end" in agent.kinds():
            break
        time.sleep(0.05)
    assert "client.action.interaction_end" in agent.kinds() and not helper.talking


def test_a_question_without_an_answer_is_shown_to_the_patient(site, agent):  # noqa: F811
    """Somebody answered while the helper was still speaking, and their headache never reached the message."""
    to = practice_patient(site)
    assert named(talk(site, to), "missed") == [""]
    agent.talk = [*TALK, ("bot", "I see. Has anything else come with it?"), ("bot", "Thank you, I am writing this down.")]
    assert named(talk(site, to), "missed") == ["Has anything else come with it?"]
    agent.story = {**STORY, "urgent": True}  # then only one thing matters
    assert named(talk(site, to), "missed") == [""]


def test_the_last_words_before_the_button_still_count(site, agent):  # noqa: F811
    agent.ends, agent.late = False, ("user", "And a small headache.")
    news = talk(site, practice_patient(site), say=(b"\0\0" * 1600, "done"))
    assert agent.told[0]["conversation"][-1] == {"who": "patient", "words": "And a small headache."}
    assert "Too late?" not in named(news, "words")


def test_the_patient_can_end_it(site, agent):  # noqa: F811
    agent.ends = False
    news = talk(site, practice_patient(site), say=(b"\0\0" * 1600, "done"))
    assert named(news, "story") == [STORY["message"]] or named(news, "code") == ["nothing"]  # ended before anything was said
    assert "client.action.interaction_end" in agent.kinds()


def test_it_ends_by_itself_after_the_longest_time(site, agent, monkeypatch):  # noqa: F811
    agent.ends = False
    monkeypatch.setattr(helper, "LONGEST", 0)
    news = talk(site, practice_patient(site))
    assert named(news, "story") or named(news, "code") == ["nothing"]


def test_a_number_that_nobody_said_is_not_written_down(site, agent):  # noqa: F811
    agent.story = {**STORY, "message": "My knees hurt since 5 days."}
    assert named(talk(site, practice_patient(site)), "story") == ["My knees hurt since 3 days. No."]


def test_words_that_nobody_said_are_not_written_down(site, agent):  # noqa: F811
    agent.story = {**STORY, "quotes": ["I have a fever"], "message": "I have a fever."}
    assert named(talk(site, practice_patient(site)), "story") == ["My knees hurt since 3 days. No."]


def test_if_the_writing_fails_her_own_words_are_used(site, agent):  # noqa: F811
    agent.story = {"message": "a broken answer"}
    assert named(talk(site, practice_patient(site)), "story") == ["My knees hurt since 3 days. No."]


def test_an_urgent_story_says_so(site, agent):  # noqa: F811
    agent.story = {**STORY, "urgent": True}
    assert named(talk(site, practice_patient(site)), "urgent") == [True]


def test_silence_is_not_a_question(site, agent):  # noqa: F811
    agent.talk = [("bot", "Hello?")]
    assert named(talk(site, practice_patient(site)), "code") == ["nothing"] and not agent.told


def test_only_demo_patients_can_use_it(site, agent):  # noqa: F811
    to = add(site).json()["link"].split("#")[-1]
    assert not site.post("/api/ask/doctor", json={"to": to}).json()["helper"]
    assert named(talk(site, to), "error") and not agent.got
    assert named(talk(site, DOCTOR), "code") == ["pass"] and not agent.got


@pytest.mark.parametrize("missing", ["VOICE_AGENT", "VOICE_AGENT_KEY"])
def test_without_its_settings_there_is_no_helper(site, agent, monkeypatch, missing):  # noqa: F811
    to = practice_patient(site)
    assert site.post("/api/ask/doctor", json={"to": to}).json()["helper"]
    monkeypatch.setattr(config, missing, "")
    assert not site.post("/api/ask/doctor", json={"to": to}).json()["helper"]
    assert named(talk(site, to), "error") and not agent.got


def test_it_costs_and_the_limit_holds(site, agent):  # noqa: F811
    to, sarvam = practice_patient(site), main.app.state.sarvam
    talk(site, to)
    assert sarvam.spent >= helper.MINUTE
    sarvam.limits.reached = lambda: "today"
    before = len(agent.got)
    assert named(talk(site, to), "code") == ["today"] and len(agent.got) == before


def test_too_many_at_once(site, agent, monkeypatch):  # noqa: F811
    monkeypatch.setattr(helper, "MOST_AT_ONCE", 0)
    assert named(talk(site, practice_patient(site)), "code") == ["busy"]


@pytest.mark.parametrize("status, code", [(402, "credits"), (429, "busy"), (500, "down")])
def test_trouble_at_sarvam_is_said_plainly(site, agent, status, code):  # noqa: F811
    agent.signed = status
    assert named(talk(site, practice_patient(site)), "code") == [code] and not helper.talking


def test_the_doctor_sees_that_a_helper_asked(site, agent):  # noqa: F811
    doctor = site.post("/api/doctor/practice").json()["doctor"]
    to = inbox(site, doctor).json()["tries"][0]["link"]
    sent = site.post("/api/ask", data={"to": to, "language": "en", "text": STORY["message"], "talked": "true"})
    assert sent.status_code == 200, sent.text
    card = next(q for q in inbox(site, doctor).json()["questions"] if q["said"] == STORY["message"])
    assert card["talked"] is True


def test_the_specialty_goes_along_but_nothing_private(site, agent):  # noqa: F811
    talk(site, practice_patient(site))
    assert set(agent.got[0]["agent_variables"]) == {"specialty", "language_name"}
    assert "Lakshmi" not in json.dumps(agent.got[0])
