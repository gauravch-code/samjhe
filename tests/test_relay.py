"""A busy doctor never leaves a patient waiting: the question moves on, and in the end a person calls."""

import json
import time
from types import SimpleNamespace

import pytest

from samjhe import main, passes, relay, speech_te
from tests.clinic_site import ASSISTANT, DOCTOR, add, ask, draft, inbox, phone, report, site, turn_on  # noqa: F401

NEAR, OWN = "Example Clinic, Warangal", passes.invite("Dr. Asha Rao", "TSMC 1", "Example Clinic, Warangal")
COLLEAGUE = passes.invite("Dr. Imran Khan", "TSMC 2", " example clinic,  Warangal ")
FAR = passes.invite("Dr. Sunita Roy", "WBMC 3", "Another Clinic")
SHARED = {"share": "true"}


def post(site, url, doctor, **more):
    return site.post(f"/api/doctor/{url}", json={"doctor": doctor, **more})


def later(site, minutes):
    """What the site does by itself after some minutes."""
    site.portal.call(relay.look_after, SimpleNamespace(app=main.app), time.time() + minutes * 60)


def asked(site, **more):
    patient = add(site, clinic=OWN, **{**SHARED, **more}).json()
    return patient, ask(site, patient["link"]).json()["id"]


def mine(site, link):
    return site.post("/api/ask/doctor", json={"to": link}).json()["questions"][0]


def test_a_busy_doctor_passes_the_question_to_one_who_accepts(site):
    post(site, "helps", COLLEAGUE, on=True)
    post(site, "helps", FAR, on=True)
    patient, question = asked(site)
    assert inbox(site, COLLEAGUE).json()["offers"] == []  # their own doctor comes first
    assert post(site, "busy", OWN, question=question).json() == {"stage": "clinic"}
    assert mine(site, patient["link"])["reach"] == "looking"

    offer = inbox(site, COLLEAGUE).json()
    assert offer["questions"] == [] and offer["offers"] == [{"id": question, "language": "te", "minutes": 0}]
    assert inbox(site, FAR).json()["offers"] == []  # the same clinic is asked first
    key = patient["reports"][0]["id"]
    assert report(site, COLLEAGUE, question, key).status_code == draft(site, question, COLLEAGUE).status_code == 404

    assert post(site, "accept", COLLEAGUE, question=question).status_code == 200
    card = inbox(site, COLLEAGUE).json()["questions"][0]
    assert card["patient"]["note"] == "Weak kidneys" and card["of"]["name"] == "Dr. Asha Rao"
    assert report(site, COLLEAGUE, question, key).status_code == 200
    assert mine(site, patient["link"])["by"]["name"] == "Dr. Imran Khan"

    assert draft(site, question, OWN).json()["code"] == "taken"  # never two answers
    ready = draft(site, question, COLLEAGUE).json()
    assert post(site, "send", COLLEAGUE, question=question, draft=ready["draft"]).status_code == 200
    heard = site.post("/api/ask/hear", json={"to": patient["link"], "question": question}).text
    assert "Dr. Imran Khan" in heard and "Dr. Asha Rao" not in heard
    site.post("/api/ask/back", data={"to": patient["link"], "question": question, "text": "సరే"})
    assert post(site, "agree", COLLEAGUE, question=question).status_code == 200

    # The helper's part is over, so the papers close again. Her own doctor sees who answered.
    assert report(site, COLLEAGUE, question, key).status_code == 403
    assert inbox(site, COLLEAGUE).json()["questions"][0]["patient"]["reports"] == []
    card = inbox(site, OWN).json()["questions"][0]
    assert card["by"]["name"] == "Dr. Imran Khan" and card["answer"]


def test_only_the_first_doctor_to_accept_gets_it(site):
    for doctor in (COLLEAGUE, FAR):
        post(site, "helps", doctor, on=True)
    _, question = asked(site)
    assert post(site, "accept", COLLEAGUE, question=question).json()["code"] == "taken"  # not offered yet
    post(site, "busy", OWN, question=question)
    later(site, 4)
    assert len(inbox(site, FAR).json()["offers"]) == len(inbox(site, COLLEAGUE).json()["offers"]) == 1
    assert post(site, "accept", FAR, question=question).status_code == 200
    assert post(site, "accept", COLLEAGUE, question=question).json()["code"] == "taken"
    assert inbox(site, COLLEAGUE).json()["offers"] == []


def test_a_silent_doctor_is_passed_over_after_the_time_they_chose(site, phone):  # noqa: F811
    post(site, "helps", COLLEAGUE, on=True)
    turn_on(site, phone[0], OWN)
    patient, _ = asked(site)
    assert post(site, "wait", OWN, minutes=30).status_code == 200
    later(site, 29)
    assert mine(site, patient["link"])["reach"] == "alerted"
    later(site, 31)
    assert mine(site, patient["link"])["reach"] == "looking"


def test_a_doctor_who_could_not_be_reached_does_not_use_up_the_time(site):
    post(site, "helps", COLLEAGUE, on=True)
    patient, _ = asked(site)
    later(site, 4)
    assert mine(site, patient["link"])["reach"] == "looking"


def test_nobody_else_is_asked_while_the_doctor_is_writing(site, monkeypatch):
    post(site, "helps", COLLEAGUE, on=True)
    patient, question = asked(site)
    soon = time.time() + 170
    monkeypatch.setattr(relay.time, "time", lambda: soon)
    ready = draft(site, question, OWN).json()
    later(site, 2)
    assert mine(site, patient["link"])["reach"] == "away"
    # Even when others are asked, what the doctor has written can still be sent.
    later(site, 4)
    assert mine(site, patient["link"])["reach"] == "looking"
    assert post(site, "send", OWN, question=question, draft=ready["draft"]).status_code == 200


def test_a_helper_who_gives_it_back_is_not_asked_again(site):
    for doctor in (COLLEAGUE, FAR):
        post(site, "helps", doctor, on=True)
    _, question = asked(site)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    assert post(site, "busy", COLLEAGUE, question=question).json() == {"stage": "all"}
    assert inbox(site, COLLEAGUE).json()["offers"] == []
    assert post(site, "accept", COLLEAGUE, question=question).json()["code"] == "taken"
    assert len(inbox(site, FAR).json()["offers"]) == 1


def test_a_doctor_who_accepts_and_goes_quiet_loses_the_question(site):
    for doctor in (COLLEAGUE, FAR):
        post(site, "helps", doctor, on=True)
    patient, question = asked(site)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    later(site, 9)
    assert mine(site, patient["link"])["reach"] == "taken"
    later(site, 11)
    assert mine(site, patient["link"])["reach"] == "looking"
    assert inbox(site, COLLEAGUE).json()["questions"] == []
    assert report(site, COLLEAGUE, question, patient["reports"][0]["id"]).status_code == 404
    assert len(inbox(site, FAR).json()["offers"]) == 1


def test_no_other_doctor_is_asked_without_the_patients_agreement(site):
    post(site, "helps", COLLEAGUE, on=True)
    patient, question = asked(site, share="false")
    assert post(site, "busy", OWN, question=question).json() == {"stage": "nobody"}
    assert inbox(site, COLLEAGUE).json()["offers"] == []
    assert post(site, "accept", COLLEAGUE, question=question).json()["code"] == "taken"
    assert mine(site, patient["link"])["reach"] == "nobody"


def test_when_nobody_answers_the_clinic_and_the_family_are_told(site, phone):  # noqa: F811
    address, read = phone
    patient, question = asked(site, phone="+91 99999 00000")
    staff = passes.read(OWN, "doctor").for_assistant()
    turn_on(site, address, staff)
    turn_on(site, address, patient["family"])
    site.sent.clear()
    later(site, 4)
    told = [read(request) for request in site.sent]
    assert len(told) == 2 and "Test Patient" not in str(told) and "పాలతో" not in str(told)
    assert mine(site, patient["link"])["told"] == ["clinic", "family"]

    calls = site.post("/api/clinic/calls", json={"clinic": staff}).json()["calls"]
    assert calls == [{"question": question, "name": "Test Patient", "phone": "+91 99999 00000", "minutes": 0}]
    family = site.post("/api/family/open", json={"family": patient["family"]}).json()
    assert family["minutes"] == 0 and "పాలతో" not in json.dumps(family) and "kidney" not in json.dumps(family)
    site.post("/api/clinic/called", json={"clinic": staff, "question": question})
    assert site.post("/api/clinic/calls", json={"clinic": staff}).json()["calls"] == []

    # The question is still open to her own doctor.
    ready = draft(site, question, OWN).json()
    assert post(site, "send", OWN, question=question, draft=ready["draft"]).status_code == 200
    assert site.post("/api/family/open", json={"family": patient["family"]}).json()["minutes"] is None


def test_the_patient_is_not_told_that_help_is_coming_when_it_is_not(site):
    patient, _ = asked(site)
    later(site, 4)
    seen = mine(site, patient["link"])
    assert seen["reach"] == "nobody" and seen["told"] == []
    heard = site.post("/api/ask/hear", json={"to": patient["link"], "question": seen["id"]}).text
    assert speech_te.WILL_CALL[""] in heard and speech_te.WILL_CALL["clinic"] not in heard


@pytest.mark.parametrize("language", ["en", "hi", "te", "ta"])
def test_the_icon_has_a_name_in_every_language(site, language):
    icon = site.get(f"/ask.webmanifest?language={language}").json()
    assert icon["name"] and "start_url" not in icon  # it must open the patient's own page


def test_the_patient_is_alerted_when_the_answer_is_there(site, phone):  # noqa: F811
    address, read = phone
    patient, question = asked(site)
    assert turn_on(site, address, patient["link"]).status_code == 200
    site.sent.clear()
    ready = draft(site, question, OWN).json()
    post(site, "send", OWN, question=question, draft=ready["draft"])
    assert [read(request)["question"] for request in site.sent] == [question]


def test_practice_and_real_doctors_never_mix(site):
    first = post(site, "practice", "").json()["doctor"]
    seen = inbox(site, first).json()
    second = seen["second_link"]
    for doctor in (COLLEAGUE, FAR):
        post(site, "helps", doctor, on=True)
    question = ask(site, seen["tries"][0]["link"]).json()["id"]
    post(site, "busy", first, question=question)
    assert inbox(site, COLLEAGUE).json()["offers"] == inbox(site, FAR).json()["offers"] == []
    other = inbox(site, second).json()
    assert other["second"] and other["tries"] == [] and len(other["offers"]) == 1
    _, real = asked(site)
    later(site, 60)
    assert len(inbox(site, second).json()["offers"]) == 1  # still only the practice one
    another = passes.write(passes.practice()[1])
    post(site, "helps", another, on=True)
    assert inbox(site, another).json()["offers"] == []  # nor another person's practice clinic


@pytest.mark.parametrize("number", ["<b>1</b>", "javascript:alert(1)", "12", "9" * 30])
def test_a_phone_number_is_only_a_phone_number(site, number):
    assert add(site, phone=number).status_code == 422
    assert site.post("/api/clinic/phone", json={"clinic": ASSISTANT, "phone": number}).status_code == 422


def test_links_of_the_family_and_the_patient_open_nothing_else(site):
    patient, _ = asked(site)
    for link in (patient["family"], patient["link"]):
        assert inbox(site, link).status_code == 403
        assert site.post("/api/clinic/calls", json={"clinic": link}).status_code == 403
        assert post(site, "helps", link, on=True).status_code == 403
    assert site.post("/api/ask/doctor", json={"to": patient["family"]}).status_code == 403
    assert site.post("/api/family/open", json={"family": patient["link"]}).status_code == 403
    assert DOCTOR != OWN
