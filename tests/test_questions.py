"""Only an invited doctor can answer, and an answer never reaches the wrong patient or unseen."""

import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from samjhe import config, main, passes, questions
from samjhe.sarvam import Sarvam
from tests.test_check import medicine

MEDICINES = json.dumps([medicine().model_dump(mode="json")])
IN_TELUGU, IN_ENGLISH = "పాలతో వేసుకోకండి. 2 గంటలు ఆగండి.", "Can I take it with milk?"


@pytest.fixture
def site(monkeypatch):
    monkeypatch.setattr(config, "API_KEY", "test-key")
    monkeypatch.setattr(config, "CACHE_TEST_DATA", False)
    questions.questions.clear()
    questions.last_seen.clear()
    replies = {"Telugu": IN_TELUGU, "English": IN_ENGLISH}

    def sarvam(request):
        if request.url.path == "/text-to-speech":
            return httpx.Response(200, json={"audios": [base64.b64encode(b"sound").decode()]})
        if request.url.path == "/transliterate":
            return httpx.Response(200, json={"transliterated_text": ""})
        wanted = json.loads(json.loads(request.content)["messages"][1]["content"])["say_it_in"]
        message = {"content": json.dumps({"english": "", "answer": replies[wanted]})}
        return httpx.Response(200, json={"choices": [{"message": message}], "usage": {}})

    with TestClient(main.app) as client:
        transport = httpx.MockTransport(sarvam)
        main.app.state.sarvam = Sarvam(httpx.AsyncClient(transport=transport, base_url="https://sarvam.test"))
        client.replies = replies
        yield client


DOCTOR = passes.invite("Dr. Asha Rao", "TSMC 12345")
PATIENT = passes.patient_pass(passes.doctor_from(DOCTOR))


def ask(site, to=PATIENT, text="పాలతో వేసుకోవచ్చా?"):
    return site.post("/api/ask", data={"to": to, "language": "te", "medicines": MEDICINES, "text": text})


def inbox(site, doctor=DOCTOR):
    return site.post("/api/doctor/inbox", json={"doctor": doctor, "language": "en"})


def draft(site, question, doctor=DOCTOR, text="Don't take it with milk. Wait 2 hours."):
    return site.post("/api/doctor/draft", data={"doctor": doctor, "question": question, "language": "en", "text": text})


def news(site, question):
    return site.post("/api/ask/news", json={"question": question}).json()


def test_a_patient_link_never_opens_the_doctors_page(site):
    assert inbox(site).status_code == 200
    body, seal = PATIENT.split(".")
    facts = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    renamed = base64.urlsafe_b64encode(json.dumps(["doctor", *facts[1:]]).encode()).decode().rstrip("=")
    for forged in (PATIENT, f"{renamed}.{seal}", f"{renamed}.", "nonsense", "a.b", "é.é"):
        assert inbox(site, forged).status_code == 403, forged


def test_a_practice_doctor_has_no_name_and_says_so(site):
    given = site.post("/api/doctor/practice").json()["doctor"]
    seen = inbox(site, given).json()
    assert (seen["name"], seen["registration"], seen["practice"]) == ("", "", True)
    told = site.post("/api/ask/doctor", json={"to": seen["patients"]}).json()
    assert told["practice"] and told["here"]


def test_question_answer_and_say_back(site):
    question = ask(site).json()["question"]
    card = inbox(site).json()["questions"][0]
    assert card["shown"] == IN_ENGLISH and card["medicines"][0]["name"] == "Test A" and card["state"] == "waiting"

    ready = draft(site, question).json()
    assert ready["answer"] == IN_TELUGU and not ready["differs"]
    assert news(site, question)["answer"] is None  # nothing reaches the patient before the doctor sends it
    assert site.post("/api/doctor/send", json={"doctor": DOCTOR, "question": question, "draft": "guess"}).status_code == 409
    site.post("/api/doctor/send", json={"doctor": DOCTOR, "question": question, "draft": ready["draft"]})
    assert news(site, question)["answer"]["answer"] == IN_TELUGU

    heard = site.post("/api/ask/hear", json={"question": question, "to": PATIENT})
    assert "Dr. Asha Rao" in heard.text and "clip" in heard.text
    site.post("/api/ask/back", data={"question": question, "text": "పాలతో వద్దు"})
    assert inbox(site).json()["questions"][0]["state"] == "said_back"
    assert site.post("/api/doctor/agree", json={"doctor": DOCTOR, "question": question}).json()["state"] == "understood"


def test_another_doctor_cannot_see_or_answer(site):
    question, other = ask(site).json()["question"], passes.invite("Dr. Asha Rao", "TSMC 12345")
    assert inbox(site, other).json()["questions"] == []
    assert draft(site, question, other).status_code == 404
    another = passes.patient_pass(passes.doctor_from(other))
    assert site.post("/api/ask/hear", json={"question": question, "to": another}).status_code == 404


def test_the_doctor_is_warned_when_a_number_changes(site):
    question = ask(site).json()["question"]
    site.replies["Telugu"] = "పాలతో వేసుకోకండి. 3 గంటలు ఆగండి."
    assert draft(site, question, text="Don't take it with milk. Wait 2 hours.").json()["differs"]


def test_a_copied_sentence_is_not_a_translation(site):
    site.replies["Telugu"] = "Don't take it with milk."
    assert draft(site, ask(site).json()["question"]).json()["code"] == "translate"
    site.replies["English"] = "పాలతో వేసుకోవచ్చా?"
    ask(site)
    card = inbox(site).json()["questions"][1]
    assert card["shown"] == "" and card["said"]  # the doctor sees the patient's own words instead


def test_old_and_empty_questions_are_not_kept(site, monkeypatch):
    assert ask(site, text=" ").json()["code"] == "nothing"
    question = ask(site).json()["question"]
    monkeypatch.setattr(questions, "KEEP_SECONDS", -1)
    assert site.post("/api/ask/news", json={"question": question}).json()["code"] == "gone"
    assert not questions.questions


def test_one_doctor_cannot_be_flooded(site, monkeypatch):
    monkeypatch.setattr(questions, "MOST_WAITING", 1)
    ask(site)
    assert ask(site).json()["code"] == "full"


@pytest.mark.parametrize(
    ("said", "answer", "differs"),
    [
        ("Stop it tonight. You can take both.", "ఈరోజు రాత్రి ఆపేయండి. రెండింటినీ వేసుకోవచ్చు.", False),
        ("Don't drive after it, it makes you sleepy.", "इसे लेने के बाद गाड़ी न चलाएं, यह आपको नींद लाती है।", False),
        ("Wait half an hour.", "అరగంట ఆగండి.", False),
        ("Wait 2 hours.", "3 గంటలు ఆగండి.", True),
        ("Take it at night.", "ఉదయం వేసుకోండి.", True),
        ("Take it before food.", "खाने के बाद लीजिए।", True),
        ("Come back in 3 days.", "कुछ दिन बाद आइए।", True),
        ("Take both.", "ఒకటి వేసుకోండి.", True),
    ],
)
def test_the_warning_is_for_real_changes(said, answer, differs):
    assert questions._differs(said, answer) is differs
