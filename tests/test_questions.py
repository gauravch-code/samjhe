"""The patient only asks. The right doctor gets the question, with the right patient's reports, and nobody else does."""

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

from samjhe import alerts, config, main, passes, questions
from samjhe.languages import VOICES
from samjhe.sarvam import Sarvam
from tests.test_check import medicine

MEDICINES = json.dumps([medicine().model_dump(mode="json")])
IN_TELUGU, IN_ENGLISH = "పాలతో వేసుకోకండి. 2 గంటలు ఆగండి.", "Can I take it with milk?"
PNG = b"\x89PNG\r\n\x1a\n secret blood report"
DOCTOR, OTHER = passes.invite("Dr. Asha Rao", "TSMC 12345"), passes.invite("Dr. Asha Rao", "TSMC 12345")
ASSISTANT = passes.read(DOCTOR, "doctor").for_assistant()


@pytest.fixture
def site(monkeypatch):
    monkeypatch.setattr(config, "API_KEY", "test-key")
    monkeypatch.setattr(config, "CACHE_TEST_DATA", False)
    monkeypatch.setattr(config, "DATABASE_URL", os.getenv("TEST_DATABASE_URL", ""))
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

    def phones(request):
        client.sent.append(request)
        return httpx.Response(client.phone_says)

    with TestClient(main.app) as client:
        transport = httpx.MockTransport(sarvam)
        main.app.state.sarvam = Sarvam(httpx.AsyncClient(transport=transport, base_url="https://sarvam.test"))
        main.app.state.alerts = httpx.AsyncClient(transport=httpx.MockTransport(phones))
        client.replies, client.sent, client.phone_says = replies, [], 201
        client.portal.call(main.app.state.store.shelf.forget, float("inf"))  # start empty
        client.kept = lambda: client.portal.call(main.app.state.store.shelf.size)
        yield client


def add(site, clinic=ASSISTANT, name="Test Patient", files=(PNG,), **more):
    data = {"clinic": clinic, "name": name, "note": "Weak kidneys", "language": "te", "agreed": "true", **more}
    return site.post("/api/clinic/patient", data=data, files=[("files", ("x.png", file, "image/png")) for file in files])


def ask(site, to, text="పాలతో వేసుకోవచ్చా?"):
    return site.post("/api/ask", data={"to": to, "language": "te", "medicines": MEDICINES, "text": text})


def inbox(site, doctor=DOCTOR):
    return site.post("/api/doctor/inbox", json={"doctor": doctor, "language": "en"})


def draft(site, question, doctor=DOCTOR, text="Don't take it with milk. Wait 2 hours."):
    return site.post("/api/doctor/draft", data={"doctor": doctor, "question": question, "language": "en", "text": text})


def report(site, given, key):
    return site.post("/api/clinic/report", json={"clinic": given, "report": key})


def answer(site, question):
    ready = draft(site, question).json()
    chosen = {"doctor": DOCTOR, "question": question, "draft": ready["draft"]}
    assert site.post("/api/doctor/send", json=chosen).status_code == 200


# ---------- Who can open what ----------


def test_the_doctor_sees_the_reports_and_the_patient_only_asked(site):
    patient = add(site).json()
    assert ask(site, patient["link"]).status_code == 200
    card = inbox(site).json()["questions"][0]
    assert card["shown"] == IN_ENGLISH and card["medicines"][0]["name"] == "Test A"
    assert (card["patient"]["name"], card["patient"]["note"]) == ("Test Patient", "Weak kidneys")
    given = report(site, DOCTOR, card["patient"]["reports"][0]["id"])
    assert given.content == PNG and given.headers["content-type"] == "image/png"


def test_a_patients_link_opens_nothing_but_their_questions(site):
    patient = add(site).json()
    link, key = patient["link"], patient["reports"][0]["id"]
    assert report(site, link, key).status_code == inbox(site, link).status_code == 403
    assert site.post("/api/clinic/open", json={"clinic": link}).status_code == add(site, link).status_code == 403
    told = site.post("/api/ask/doctor", json={"to": link}).json()
    assert told["patient"] == "Test Patient" and "Weak" not in json.dumps(told) and key not in json.dumps(told)

    second = add(site, name="Someone Else").json()["link"]
    question = ask(site, link).json()["id"]
    assert site.post("/api/ask/hear", json={"to": second, "question": question}).status_code == 404
    assert site.post("/api/ask/back", data={"to": second, "question": question, "text": "x"}).status_code == 404
    assert site.post("/api/ask/doctor", json={"to": second}).json()["questions"] == []


def test_an_assistant_adds_patients_but_cannot_answer(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    assert inbox(site, ASSISTANT).status_code == draft(site, question, ASSISTANT).status_code == 403
    assert site.post("/api/clinic/open", json={"clinic": ASSISTANT}).json()["patients"][0]["name"] == "Test Patient"


def test_another_doctor_with_the_same_name_sees_nothing(site):
    patient = add(site).json()
    question = ask(site, patient["link"]).json()["id"]
    assert inbox(site, OTHER).json()["questions"] == []
    assert draft(site, question, OTHER).status_code == 404
    assert report(site, OTHER, patient["reports"][0]["id"]).status_code == 404
    assert site.post("/api/clinic/remove", json={"clinic": OTHER, "patient": patient["id"]}).status_code == 404


def test_a_link_cannot_be_changed_into_another(site):
    link = add(site).json()["link"]
    seal = link.split(".")[1]
    raised = replace(passes.read(link, "person"), kind="doctor")
    body = base64.urlsafe_b64encode(json.dumps(astuple(raised)).encode()).decode().rstrip("=")
    for forged in (link, f"{body}.{seal}", f"{body}.", "nonsense", "a.b", "é.é"):
        assert inbox(site, forged).status_code == 403, forged


# ---------- Adding and removing patients ----------


def test_nothing_is_kept_without_agreement_or_from_a_false_file(site):
    assert add(site, agreed="false").json()["code"] == "agree"
    assert add(site, files=[b"<script>alert(1)</script>"]).json()["code"] == "kind"
    assert add(site, files=[PNG] * 13).json()["code"] == "many_reports"
    assert site.post("/api/clinic/open", json={"clinic": ASSISTANT}).json()["patients"] == []


def test_removing_a_patient_removes_everything_about_them(site):
    patient = add(site).json()
    ask(site, patient["link"])
    assert site.kept() > 0
    assert site.post("/api/clinic/remove", json={"clinic": ASSISTANT, "patient": patient["id"]}).status_code == 200
    assert site.kept() == 0
    assert ask(site, patient["link"]).json()["code"] == "pass"


def test_a_practice_clinic_is_filled_and_always_says_so(site):
    given = site.post("/api/doctor/practice").json()["doctor"]
    seen = inbox(site, given).json()
    assert (seen["name"], seen["registration"], seen["practice"]) == ("", "", True)
    patients = site.post("/api/clinic/open", json={"clinic": given}).json()["patients"]
    assert {p["name"] for p in patients} == {t["name"] for t in seen["tries"]} and len(patients) == 3
    for patient in patients:
        for one in patient["reports"]:
            assert report(site, given, one["id"]).content.startswith(b"\x89PNG")
    assert site.post("/api/ask/doctor", json={"to": seen["tries"][0]["link"]}).json()["practice"]
    assert [add(site, given).status_code for _ in range(8)] == [200] * 7 + [507]
    assert inbox(site).json()["tries"] == []  # a real doctor's page never opens a patient's link


# ---------- Question and answer ----------


def test_question_answer_and_say_back(site):
    link = add(site).json()["link"]
    question = ask(site, link).json()["id"]
    site.replies["English"] = "Do not take it with milk. Wait 2 hours."
    ready = draft(site, question).json()
    assert ready["answer"] == IN_TELUGU and not ready["differs"]

    def seen():
        return site.post("/api/ask/doctor", json={"to": link}).json()["questions"][0]

    assert seen()["answer"] is None  # nothing reaches the patient before the doctor sends it
    chosen = {"doctor": DOCTOR, "question": question}
    assert site.post("/api/doctor/send", json={**chosen, "draft": "guess"}).status_code == 409
    site.post("/api/doctor/send", json={**chosen, "draft": ready["draft"]})
    assert seen()["answer"]["answer"] == IN_TELUGU

    heard = site.post("/api/ask/hear", json={"to": link, "question": question})
    assert "Dr. Asha Rao" in heard.text and "clip" in heard.text
    site.post("/api/ask/back", data={"to": link, "question": question, "text": "పాలతో వద్దు"})
    assert inbox(site).json()["questions"][0]["state"] == "said_back"
    assert site.post("/api/doctor/agree", json=chosen).json()["state"] == "understood"
    assert site.post("/api/ask/doctor", json={"to": link}).json()["questions"][0]["answer"]["answer"] == IN_TELUGU


def test_the_doctor_is_warned_when_a_number_changes(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.replies["English"] = "Do not take it with milk. Wait 2 hours."
    assert not draft(site, question).json()["differs"]
    site.replies["Telugu"] = "పాలతో వేసుకోకండి. 3 గంటలు ఆగండి."
    assert draft(site, question).json()["differs"]


def test_the_doctor_is_warned_when_only_the_translation_back_changes(site):
    """Seen on the live site: the Telugu was right, but came back as 50."""
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.replies.update(Telugu="లేదు. భోజనం తర్వాత 1 పారాసెటమాల్ 500 తీసుకోండి.", English="No. Take 1 Paracetamol 50 only after food.")
    assert draft(site, question, text="No. Take one paracetamol 500 after food.").json()["differs"]


def test_a_copied_sentence_is_not_a_translation(site):
    link = add(site).json()["link"]
    site.replies["Telugu"] = "Don't take it with milk."
    assert draft(site, ask(site, link).json()["id"]).json()["code"] == "translate"
    site.replies["English"] = "పాలతో వేసుకోవచ్చా?"
    ask(site, link)
    card = inbox(site).json()["questions"][1]
    assert card["shown"] == "" and card["said"]  # the doctor sees the patient's own words instead


def test_empty_and_endless_questions_are_refused(site):
    link = add(site).json()["link"]
    assert ask(site, link, text=" ").json()["code"] == "nothing"
    assert [ask(site, link).status_code for _ in range(6)] == [200] * 5 + [429]


def test_the_rest_of_the_site_works_when_the_database_is_away(monkeypatch):
    monkeypatch.setattr(config, "DATABASE_URL", "postgresql://nobody@127.0.0.1:9/none")
    with TestClient(main.app) as client:
        assert client.get("/").status_code == 200
        reply = client.post("/api/clinic/open", json={"clinic": ASSISTANT})
        assert (reply.status_code, reply.json()["code"]) == (503, "store")


# ---------- Alerts ----------


@pytest.fixture
def phone():
    key, secret = ec.generate_private_key(ec.SECP256R1()), b"0123456789abcdef"
    keys = {"p256dh": alerts._text(alerts._point(key.public_key())), "auth": alerts._text(secret)}

    def read(request):
        return json.loads(http_ece.decrypt(request.content, private_key=key, auth_secret=secret, version="aes128gcm"))

    return {"endpoint": "https://web.push.apple.com/abc", "keys": keys}, read


def turn_on(site, phone, doctor=DOCTOR):
    return site.post("/api/alerts/on", json={"doctor": doctor, "language": "hi", "phone": phone})


def test_the_doctors_phone_is_alerted_without_giving_anything_away(site, phone):
    address, read = phone
    link = add(site).json()["link"]
    assert ask(site, link).json()["reach"] == "away" and not site.sent
    assert turn_on(site, address).status_code == 200
    asked = ask(site, link).json()
    assert asked["reach"] == "alerted"
    first, second = (read(request) for request in site.sent)
    assert first["title"] == VOICES["hi"].words.ALERT_ON[0]
    assert second["question"] == asked["id"] and second["title"] == VOICES["hi"].words.ALERT_QUESTION[0]
    assert "Test Patient" not in str(second) and "పాలతో" not in str(second)
    sealed = site.sent[1].headers["authorization"].split("t=")[1].split(",")[0]
    assert Vapid02.verify(sealed and site.sent[1].headers["authorization"])


def test_alerts_go_only_to_phones_of_this_doctor(site, phone):
    address, _ = phone
    link = add(site).json()["link"]
    assert turn_on(site, address, OTHER).status_code == 200
    assert turn_on(site, address, link).status_code == turn_on(site, address, ASSISTANT).status_code == 403
    ask(site, link)
    assert len(site.sent) == 1  # only the other doctor's "alerts are on"


@pytest.mark.parametrize(
    "endpoint",
    ["https://evil.example/x", "http://web.push.apple.com/x", "https://web.push.apple.com.evil.example/x",
     "https://evilpush.apple.com/x", "https://fcm.googleapis.com:8443/x", "https://x@169.254.169.254/x"],
)
def test_nothing_is_sent_to_an_address_that_is_not_a_phones(site, phone, endpoint):
    assert turn_on(site, {**phone[0], "endpoint": endpoint}).json()["code"] == "alerts"
    assert not site.sent


def test_a_phone_that_turned_alerts_off_is_forgotten(site, phone):
    turn_on(site, phone[0])
    site.phone_says = 410
    link = add(site).json()["link"]
    assert ask(site, link).json()["reach"] == "away"
    ask(site, link)
    assert len(site.sent) == 2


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
