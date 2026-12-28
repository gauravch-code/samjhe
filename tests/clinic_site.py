"""A clinic with pretend phones and a pretend Sarvam, for the tests that need one."""

import base64
import json
import os
from dataclasses import astuple, replace

import http_ece
import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient
from py_vapid import Vapid02

from samjhe import alerts, config, main, passes, questions, relay
from samjhe.languages import VOICES
from samjhe.prescription import Found
from samjhe.sarvam import Sarvam
from tests.test_check import medicine

MEDICINES = json.dumps([medicine().model_dump(mode="json")])
IN_TELUGU, IN_ENGLISH = "పాలతో వేసుకోకండి. 2 గంటలు ఆగండి.", "Can I take it with milk?"
PNG = b"\x89PNG\r\n\x1a\n secret blood report"
DOCTOR, OTHER = (passes.invite("Dr. Asha Rao", "TSMC 12345", specialty="kidneys") for _ in range(2))
ASSISTANT = passes.read(DOCTOR, "doctor").for_assistant()


@pytest.fixture
def site(monkeypatch):
    monkeypatch.setattr(config, "API_KEY", "test-key")
    monkeypatch.setattr(config, "CACHE_TEST_DATA", False)
    monkeypatch.setattr(config, "MAIL_KEY", "")
    monkeypatch.setattr(config, "DATABASE_URL", os.getenv("TEST_DATABASE_URL", ""))
    relay.last_seen.clear()
    monkeypatch.setattr(alerts, "TRY_AGAIN_AFTER", (0, 0, 0))
    replies = {"Telugu": IN_TELUGU, "English": IN_ENGLISH}

    def sarvam(request):
        if request.url.host == "chat.sarvamclaw.sarvam.ai":
            return client.paper_agent(request) if client.paper_agent else httpx.Response(500)
        if request.url.path == "/text-to-speech":
            asked = json.loads(request.content)
            client.spoken.append((asked["text"], asked["pace"]))
            return httpx.Response(200, json={"audios": [base64.b64encode(asked["text"].encode()).decode()]})
        if request.url.path == "/transliterate":
            return httpx.Response(200, json={"transliterated_text": client.written})
        if request.url.path == "/v2/systemone":
            sent = json.loads(request.content)
            questions = sent["questions"]
            answers = {name: {"probabilities": v} if isinstance(v := client.sure.get(name), dict) else {"noul": v} for name in questions}
            if isinstance(sent["state"], dict) and client.unsure_of in sent["state"].values():
                answers["same"] = {"noul": 0.03}
            return httpx.Response(200 if client.sure else 500, json={"answers": answers, "usage": {"input_tokens": 100}})
        if request.url.path == "/speech-to-text":
            client.listened.append(request)
            return httpx.Response(200, json={"transcript": client.hears.pop(0) if client.hears else ""})
        if request.url.path == "/v2/dictate":
            client.dictated.append(request.content.decode("utf-8", "ignore"))
            return httpx.Response(200 if client.finished else 500, json=client.finished)
        if request.url.path == "/voices/clone":
            client.cloned.append(request.content)
            return httpx.Response(200 if client.clones else 500, json={"audio_b64": base64.b64encode(b"own voice").decode()})
        if request.url.path.startswith("/doc-ai"):
            step = request.url.path.rsplit("/", 1)[-1]
            blocks = [{"text": "Tab. Metolar 25 mg 1-0-1", "reading_order": 1}]
            replies_to = {"parse": {"job_id": "1"}, "status": {"status": "completed"}, "results": {"documents": [{"pages": [{"blocks": blocks}]}]}}
            client.read.append(step)
            return httpx.Response(200, json=replies_to[step])
        client.models.append(json.loads(request.content)["model"])
        if client.models[-1] == config.CHECK_MODEL and not client.checks:
            return httpx.Response(500)
        if b"doctor_said" in request.content:
            client.compared.append(json.loads(json.loads(request.content)["messages"][1]["content"]))
            message = {"content": json.dumps({"parts": client.parts})}
            return httpx.Response(500 if client.parts is None else 200, json={"choices": [{"message": message}], "usage": {}})
        if b"say_it_in" not in request.content:  # looking for medicines on a paper
            found = {"written": "Tab. Metolar 25 mg 1-0-1", "name": "Metolar 25 mg", "amount": None, "unit": None, "slots": [], "food": None, "days": None, "as_needed": False}
            page = {"medicines": [{**{name: "" for name in Found.model_fields}, **found}]}
            return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(page)}}], "usage": {}})
        client.passed_on.append(json.loads(json.loads(request.content)["messages"][1]["content"]))
        wanted = client.passed_on[-1]["say_it_in"]
        said = replies[wanted].pop(0) if isinstance(replies[wanted], list) else replies[wanted]
        message = {"content": json.dumps({"english": "", "answer": said})}
        return httpx.Response(200, json={"choices": [{"message": message}], "usage": {}})

    def phones(request):
        client.sent.append(request)
        return httpx.Response(client.phone_says() if callable(client.phone_says) else client.phone_says)

    with TestClient(main.app) as client:
        transport = httpx.MockTransport(sarvam)
        main.app.state.sarvam = Sarvam(httpx.AsyncClient(transport=transport, base_url="https://sarvam.test"))
        main.app.state.alerts = httpx.AsyncClient(transport=httpx.MockTransport(phones))
        client.replies, client.sent, client.phone_says = replies, [], 201
        client.sure = {"same": 0.97, "words": {"en": 0.97, "te": 0.03}, "asking": 0.03}  # what Prism decides
        client.unsure_of = None  # Prism says that this does not mean the same
        client.written = ""  # words typed in English letters, in their own script
        client.spoken, client.listened, client.hears, client.passed_on = [], [], [], []  # `hears`: what the app's own voice sounds like
        client.dictated, client.cloned, client.read, client.models = [], [], [], []
        client.paper_agent = None  # a function that answers for the agent that looks through papers
        client.parts, client.compared = [], []  # where the reply does not match the answer. None: it cannot be compared
        client.finished, client.clones, client.checks = {}, True, True  # does each of them work?
        client.portal.call(main.app.state.store.shelf.forget, float("inf"))  # start empty

        async def kept():
            """How much is kept, apart from the list of doctors, which stays."""
            store = main.app.state.store
            return await store.shelf.size() - sum(len(row.body) for row in await store.shelf.find("doctor", "doctors", ""))

        client.kept = lambda: client.portal.call(kept)
        yield client


def add(site, clinic=ASSISTANT, name="Test Patient", files=(PNG,), **more):
    data = {"clinic": clinic, "name": name, "note": "Weak kidneys", "language": "te", "agreed": "true", **more}
    return site.post("/api/clinic/patient", data=data, files=[("files", ("x.png", file, "image/png")) for file in files])


def ask(site, to, text="పాలతో వేసుకోవచ్చా?", **more):
    return site.post("/api/ask", data={"to": to, "language": "te", "medicines": MEDICINES, "text": text, **more})


def inbox(site, doctor=DOCTOR):
    return site.post("/api/doctor/inbox", json={"doctor": doctor, "language": "en"})


def draft(site, question, doctor=DOCTOR, text="Don't take it with milk. Wait 2 hours."):
    return site.post("/api/doctor/draft", data={"doctor": doctor, "question": question, "language": "en", "text": text})


def report(site, given, question, key):
    return site.post("/api/doctor/report", json={"doctor": given, "question": question, "report": key})


def answer(site, question):
    ready = draft(site, question).json()
    chosen = {"doctor": DOCTOR, "question": question, "draft": ready["draft"]}
    assert site.post("/api/doctor/send", json=chosen).status_code == 200


@pytest.fixture
def phone():
    key, secret = ec.generate_private_key(ec.SECP256R1()), b"0123456789abcdef"
    keys = {"p256dh": alerts._text(alerts._point(key.public_key())), "auth": alerts._text(secret)}

    def read(request):
        return json.loads(http_ece.decrypt(request.content, private_key=key, auth_secret=secret, version="aes128gcm"))

    return {"endpoint": "https://web.push.apple.com/abc", "keys": keys}, read


def turn_on(site, phone, doctor=DOCTOR):
    return site.post("/api/alerts/on", json={"link": doctor, "language": "hi", "phone": phone})
