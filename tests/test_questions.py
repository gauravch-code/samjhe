"""The patient only asks. The right doctor gets the question, with the right patient's reports, and nobody else does."""

import base64
import json
from dataclasses import astuple, replace

import pytest
from fastapi.testclient import TestClient
from py_vapid import Vapid02

from samjhe import alerts, config, main, passes, questions
from samjhe.changes import differs
from samjhe.languages import VOICES, Language
from samjhe.sarvam import already_in
from tests.clinic_site import ASSISTANT, DOCTOR, IN_ENGLISH, IN_TELUGU, OTHER, PNG, add, answer, ask, draft, inbox, phone, report, site, turn_on  # noqa: F401


# ---------- Who can open what ----------


def test_the_doctor_sees_the_reports_and_the_patient_only_asked(site):
    patient = add(site).json()
    assert ask(site, patient["link"]).status_code == 200
    card = inbox(site).json()["questions"][0]
    assert card["shown"] == IN_ENGLISH and card["medicines"][0]["name"] == "Test A"
    assert (card["patient"]["name"], card["patient"]["note"]) == ("Test Patient", "Weak kidneys")
    given = report(site, DOCTOR, card["id"], card["patient"]["reports"][0]["id"])
    assert given.content == PNG and given.headers["content-type"] == "image/png"


def test_a_patients_link_opens_nothing_but_their_questions(site):
    patient = add(site).json()
    link, key = patient["link"], patient["reports"][0]["id"]
    asked = ask(site, link).json()["id"]
    assert report(site, link, asked, key).status_code == inbox(site, link).status_code == 403
    assert report(site, ASSISTANT, asked, key).status_code == 403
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
    assert report(site, OTHER, question, patient["reports"][0]["id"]).status_code == 404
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
    assert (seen["name"], seen["registration"], seen["practice"], seen["second"]) == ("", "", True, False)
    patients = site.post("/api/clinic/open", json={"clinic": given}).json()["patients"]
    assert {p["name"] for p in patients} == {t["name"] for t in seen["tries"]} and len(patients) == 3
    for patient in patients:
        asked = ask(site, patient["link"]).json()["id"]
        for one in patient["reports"]:
            assert report(site, given, asked, one["id"]).content.startswith(b"\x89PNG")
    assert site.post("/api/ask/doctor", json={"to": seen["tries"][0]["link"]}).json()["practice"]
    assert [add(site, given).status_code for _ in range(8)] == [200] * 7 + [507]
    assert inbox(site).json()["tries"] == []  # a real doctor's page never opens a patient's link


def test_the_demo_doctor_can_start_with_a_question_that_is_translated_already(site):
    assert inbox(site, site.post("/api/doctor/practice", json={}).json()["doctor"]).json()["questions"] == []
    given = site.post("/api/doctor/practice", json={"asked": True}).json()["doctor"]
    [card] = inbox(site, given).json()["questions"]
    assert (card["patient"]["name"], card["language"], card["state"]) == ("Lakshmi Amma", "te", "waiting")
    assert card["shown"].startswith("Doctor, my knees hurt") and not card["said_differs"] and not card["said_unsure"]
    assert len(card["patient"]["reports"]) == 4 and site.passed_on == []  # nothing was translated by Sarvam
    ready = draft(site, card["id"], given).json()
    assert site.post("/api/doctor/send", json={"doctor": given, "question": card["id"], "draft": ready["draft"]}).status_code == 200
    # A demo that is open already gets the question only if nobody has asked anything there.
    again = {"asked": True, "doctor": given}
    assert site.post("/api/doctor/practice", json=again).json()["doctor"] == given and len(inbox(site, given).json()["questions"]) == 1
    empty = site.post("/api/doctor/practice", json={}).json()["doctor"]
    site.post("/api/doctor/practice", json={"asked": True, "doctor": empty})
    assert [q["patient"]["name"] for q in inbox(site, empty).json()["questions"]] == ["Lakshmi Amma"]
    assert site.post("/api/doctor/practice", json={"asked": True, "doctor": DOCTOR}).status_code == 403  # never a real doctor
    # The page shows these same words as an example, so they must stay the same.
    words = (config.ROOT / "samjhe" / "static" / "words.js").read_text(encoding="utf-8")
    assert all(text in words for text in questions.FIRST_QUESTION.values())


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


def test_somebody_who_did_not_understand_is_not_shown_as_a_right_answer(site):
    link = add(site).json()["link"]
    question = ask(site, link).json()["id"]
    answer(site, question)
    for sure, lost in ((0.96, True), (0.75, False), (None, False)):  # a bare "No" can get 0.75, and Prism can be away
        site.sure = {**site.sure, "lost": sure}
        seen = site.post("/api/ask/back", data={"to": link, "question": question, "text": "నాకు అర్థం కాలేదు"}).json()
        assert seen["back_lost"] is lost
        card = inbox(site).json()["questions"][0]
        assert card["back_lost"] is lost and card["back"] == "నాకు అర్థం కాలేదు"


def test_an_emergency_is_told_to_the_patient_and_marked_for_the_doctor(site, phone):
    address, read = phone
    link = add(site).json()["link"]
    turn_on(site, address)
    for sure, urgent in ((0.3, False), (None, False), (0.7, True)):  # Prism can be away, and then the question still arrives
        site.sure = {**site.sure, "urgent": sure}
        asked = ask(site, link).json()
        assert asked["urgent"] is urgent
        assert next(q for q in inbox(site).json()["questions"] if q["id"] == asked["id"])["urgent"] is urgent
        words = VOICES["hi"].words
        assert read(site.sent[-1])["title"] == (words.ALERT_URGENT if urgent else words.ALERT_QUESTION)[0]
    heard = site.post("/api/ask/hear", json={"to": link, "question": asked["id"], "warning": True})
    assert VOICES["te"].words.URGENT in heard.text and "clip" in heard.text
    patient = inbox(site).json()["questions"][0]["patient"]["id"]
    events = site.post("/api/doctor/record", json={"doctor": DOCTOR, "patient": patient}).json()["events"]
    assert [event["what"] for event in events].count("urgent") == 1
    # The doctor has read and answered it. What the patient says afterwards is checked again.
    answer(site, asked["id"])
    seen = lambda: next(q for q in inbox(site).json()["questions"] if q["id"] == asked["id"])["urgent"]  # noqa: E731
    assert not seen()
    for sure, urgent in ((0.1, False), (0.9, True)):
        site.sure = {**site.sure, "urgent": sure}
        site.post("/api/ask/back", data={"to": link, "question": asked["id"], "text": "ఇప్పుడు ఊపిరి ఆడటం లేదు"})
        assert seen() is urgent
    assert read(site.sent[-1])["title"] == words.ALERT_URGENT[0]


def test_nobody_has_to_repeat_an_answer_in_an_emergency(site):
    link = add(site).json()["link"]
    # An urgent question, an answer that sends them to a hospital, or Prism being away.
    for urgent, go_now, emergency in ((0.9, 0.9, True), (0.9, 0.1, True), (0.1, 0.9, True), (0.1, 0.1, False), (0.1, None, False)):
        site.sure = {**site.sure, "urgent": urgent, "go_now": go_now}
        asked = ask(site, link).json()["id"]
        answer(site, asked)
        seen = next(q for q in site.post("/api/ask/doctor", json={"to": link}).json()["questions"] if q["id"] == asked)
        assert (seen["emergency"], seen["answer"]["go_now"], seen["urgent"]) == (emergency, go_now == 0.9, False)
        card = lambda key=asked: next(q for q in inbox(site).json()["questions"] if q["id"] == key)  # noqa: E731
        assert card()["emergency"] is emergency and not card()["heard"]
        site.hears = [IN_TELUGU]  # the app listens to its own voice first
        heard = site.post("/api/ask/hear", json={"to": link, "question": asked}).text
        assert (VOICES["te"].words.SAY_BACK in heard) is not emergency
        assert card()["heard"]


def test_what_the_voice_helper_noticed_is_kept(site):
    site.sure = {**site.sure, "urgent": 0.1}
    asked = ask(site, add(site).json()["link"], talked="true", urgent="true").json()
    assert asked["urgent"] and inbox(site).json()["questions"][0]["urgent"]


def test_every_patient_can_hear_the_warning():
    assert all("112" in voice.words.URGENT for voice in VOICES.values())
    assert len({voice.words.URGENT for voice in VOICES.values()}) == len(VOICES)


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


def test_a_phone_that_turned_alerts_off_is_forgotten(site, phone, monkeypatch):
    turn_on(site, phone[0])
    site.phone_says, site.sent[:] = 410, []
    link = add(site).json()["link"]
    assert ask(site, link).json()["reach"] == "away"
    tries = len(alerts.TRY_AGAIN_AFTER) + 1
    assert len(site.sent) == tries  # one "gone" can be a mistake of the service
    ask(site, link)
    assert len(site.sent) == 2 * tries  # and a new address is not forgotten at once
    monkeypatch.setattr(alerts, "NEW", 0)
    ask(site, link)
    ask(site, link)
    assert len(site.sent) == 3 * tries


def test_one_wrong_answer_from_the_service_loses_no_alert(site, phone):
    says = iter([410, 201])
    site.phone_says = lambda: next(says)
    assert turn_on(site, phone[0]).status_code == 200


@pytest.mark.parametrize(
    ("said", "answer", "changed"),
    [
        ("Stop it tonight. You can take both.", "ఈరోజు రాత్రి ఆపేయండి. రెండింటినీ వేసుకోవచ్చు.", False),
        ("Don't drive after it, it makes you sleepy.", "इसे लेने के बाद गाड़ी न चलाएं, यह आपको नींद लाती है।", False),
        ("Wait half an hour.", "అరగంట ఆగండి.", False),
        ("Wait 2 hours.", "3 గంటలు ఆగండి.", True),
        ("Take it at night.", "ఉదయం వేసుకోండి.", True),
        ("Take it before food.", "खाने के बाद लीजिए।", True),
        ("Come back in 3 days.", "कुछ दिन बाद आइए।", True),
        ("Take both.", "ఒకటి వేసుకోండి.", True),
        # Changed amounts
        ("Take 1/2 tablet at night.", "रात को 2 गोली लीजिए।", True),
        ("Give .5 ml.", "5 मिलीलीटर दीजिए।", True),
        ("Take 1½ tablets.", "1 गोली लीजिए।", True),
        ("Take 500 mg.", "50 mg लीजिए।", True),
        ("Take 2 in the morning and 3 at night.", "सुबह 3 और रात को 2 लीजिए।", True),
        ("Take 1 in the morning and 2 at night.", "ఉదయం 2, రాత్రి 1 వేసుకోండి.", True),
        ("Take the white one before food and the red one after food.", "सफ़ेद वाली खाने के बाद और लाल वाली खाने से पहले लीजिए।", True),
        ("Take it at 9 pm.", "सुबह 9 बजे लीजिए।", True),
        ("Take it at 9 pm.", "9 बजे लीजिए।", True),
        ("Come back in 3 days.", "5 दिन बाद आइए।", True),
        ("Take it after food for 3 days.", "3 दिन लीजिए।", True),
        # The same, said another way
        ("Take 1/2 tablet at night.", "रात को आधी गोली लीजिए।", False),
        ("Take 2 in the morning and 3 at night.", "सुबह 2 और रात को 3 लीजिए।", False),
        ("Take 2 tablets for 5 days.", "5 दिन तक 2 गोली लीजिए।", False),
        ("Take it at 9 pm.", "रात 9 बजे लीजिए।", False),
        ("Take it at 7 pm.", "शाम 7 बजे लीजिए।", False),
        ("Take it at 9 pm at night.", "रात 9 बजे लीजिए।", False),
        ("Come back in 3 days.", "3 दिन बाद आइए।", False),
        ("Come back after 3 days.", "3 రోజుల తర్వాత రండి.", False),
        ("I took it 2 days ago.", "2 दिन पहले ली थी।", False),
        ("నేను 2 రోజుల క్రితం వేసుకున్నాను.", "I took it 2 days ago.", False),
        ("Take it for fifteen days.", "15 दिन लीजिए।", False),
        ("Take 60,000 units once a week.", "हफ़्ते में एक बार 60000 यूनिट लीजिए।", False),
        ("Take five hundred mg.", "500 mg लीजिए।", False),
        ("Take twenty five units.", "25 यूनिट लीजिए।", False),
        ("कोई दवाई लिख दो।", "Please prescribe a medicine.", False),
        ("रात को दो।", "Two at night.", False),
        ("పదిహేను రోజులుగా దగ్గు ఉంది.", "I have had a cough for 15 days.", False),
        ("Take it later.", "बाद में लीजिए।", False),
        ("No, please do not take a painkiller. I must check you first. Come and see me tomorrow morning.",
         "नहीं, दर्द की गोली मत लीजिए। पहले मुझे आपको देखना होगा। कल सुबह मुझसे मिलने आइए।", False),
        ("No, please do not take a painkiller. I must check you first. Come and see me tomorrow morning.",
         "వద్దు, నొప్పి మాత్ర వేసుకోకండి. ముందు నేను మిమ్మల్ని చూడాలి. రేపు ఉదయం నన్ను కలవండి.", False),
        ("Your platelets are 150 x10³/µL.", "आपके प्लेटलेट 150 x10³/µL हैं।", False),
    ],
)
def test_the_warning_is_for_real_changes(said, answer, changed):
    assert differs(said, answer) is changed


@pytest.mark.parametrize(
    ("text", "language", "same"),
    [
        ("I should not take the pain tablet because my kidneys are weak.", Language.ENGLISH, True),
        ("Can I take it with milk?", Language.ENGLISH, True),
        ("नहीं लेना है", Language.HINDI, True),
        ("Dolo 650 వేసుకోను", Language.TELUGU, True),
        ("mokalu noppiga unnayi, mandu vesukovacha", Language.ENGLISH, False),  # Telugu in English letters
        ("main yeh goli doodh ke saath le sakti hoon kya", Language.ENGLISH, False),  # Hindi in English letters
        ("नहीं लेना है", Language.TELUGU, False),
        ("I will not take it.", Language.HINDI, False),
    ],
)
def test_words_already_in_the_right_language_are_left_alone(text, language, same):
    assert already_in(text, language) is same


def test_a_patient_who_types_in_english_is_shown_word_for_word(site):
    question = ask(site, add(site).json()["link"], text="Can I take it? My kidneys are weak.").json()["id"]
    site.replies["English"] = "My kidneys are exact."  # what the model really made of it on 24 Dec 2026
    card = inbox(site).json()["questions"][0]
    assert card["id"] == question and card["shown"] == card["said"] == "Can I take it? My kidneys are weak."


def test_the_doctor_is_warned_when_the_patients_words_lost_a_time(site):
    ask(site, add(site).json()["link"], text="రేపు ఉదయం 2 మాత్రలు వేసుకోవచ్చా?")
    site.replies["English"] = "Can I take the tablets?"
    assert inbox(site).json()["questions"][0]["said_differs"] is True


def test_pages_answer_whoever_only_asks_whether_they_are_there(site):
    """Link checkers and previews send HEAD. A refusal would look like a broken link."""
    for path in ("/", "/try", "/ask", "/doctor", "/clinic", "/team", "/privacy", "/home"):
        reply = site.head(path)
        assert (reply.status_code, reply.content) == (200, b""), path
    assert site.head("/nothing").status_code == 404
