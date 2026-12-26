"""Emails to doctors: the right ones, and never a word about the patient."""

import json

import pytest

from samjhe import config
from tests.clinic_site import add, ask, draft, site  # noqa: F401
from tests.test_doctors import join, let_in, listed, nobody_has_asked_today, staff, what  # noqa: F401
from tests.test_relay import COLLEAGUE, OWN, asked, on_call, post


@pytest.fixture
def mails(site, monkeypatch):  # noqa: F811
    monkeypatch.setattr(config, "MAIL_KEY", "test-mail-key")
    monkeypatch.setattr(config, "MAIL_FROM", "samjhe@example.com")

    def sent():
        found = [json.loads(request.content) for request in site.sent if request.url.host == "api.brevo.com"]
        return [(mail["to"][0]["email"], mail["subject"]) for mail in found]

    return sent


def set_email(site, email, doctor=OWN, language="en"):  # noqa: F811
    return site.post("/api/doctor/email", json={"doctor": doctor, "language": language, "email": email})


def inbox(site, doctor=OWN):  # noqa: F811
    return site.post("/api/doctor/inbox", json={"doctor": doctor, "language": "en"}).json()


def test_a_doctor_is_emailed_when_let_in_and_not_before(site, mails):  # noqa: F811
    join(site)
    assert mails() == []  # anybody can write anybody's address in the form
    staff(site, "refuse", room=listed(site)["room"])
    assert mails() == []
    let_in(site)
    assert mails() == [("leela@example.com", "You can now answer patients")]


def test_the_doctor_is_emailed_when_asked_and_when_the_patient_says_it_back(site, mails):  # noqa: F811
    assert set_email(site, "asha@example.com").status_code == 200
    site.sent.clear()
    patient, question = asked(site)
    assert mails() == [("asha@example.com", "A patient needs your help")]
    post(site, "send", OWN, question=question, draft=draft(site, question, OWN).json()["draft"])
    site.post("/api/ask/back", data={"to": patient["link"], "question": question, "text": "సరే"})
    assert [title for _, title in mails()] == ["A patient needs your help", "A patient repeated your answer"]


def test_an_email_never_says_who_or_what(site, mails):  # noqa: F811
    set_email(site, "asha@example.com")
    site.sent.clear()
    patient, question = asked(site)
    said = str(site.post("/api/ask/doctor", json={"to": patient["link"]}).json()["questions"][0]["said"])
    [request] = [request for request in site.sent if request.url.host == "api.brevo.com"]
    whole = request.content.decode()
    assert said not in whole and patient["name"] not in whole and OWN not in whole and patient["link"] not in whole
    assert f"/doctor#q={question}" in whole and request.headers["api-key"] == "test-mail-key"


def test_a_colleague_is_emailed_that_somebody_needs_help(site, mails):  # noqa: F811
    on_call(site, COLLEAGUE)
    set_email(site, "imran@example.com", COLLEAGUE)
    site.sent.clear()
    _, question = asked(site)
    post(site, "busy", OWN, question=question)
    assert mails() == [("imran@example.com", "A patient needs a doctor")]


def test_an_email_counts_as_told_and_a_failed_one_does_not(site, mails):  # noqa: F811
    set_email(site, "asha@example.com")
    patient = add(site, OWN).json()
    ask(site, patient["link"])
    assert "alerted" in what(site, patient)
    other = add(site, OWN, "Second").json()
    site.phone_says = 402  # the free emails of today are used up
    assert ask(site, other["link"]).status_code == 200  # her question still arrives
    assert "alerted" not in what(site, other)


def test_a_wrong_address_is_not_kept(site, mails):  # noqa: F811
    set_email(site, "asha@example.com")
    site.phone_says = 400
    assert set_email(site, "wrong@example.com").status_code == 502
    assert inbox(site)["email"] == "asha@example.com"
    for bad in ("asha", "asha@", "a@b.c, d@e.f", "a b@c.d", "a@b.c\nBcc: x@y.z"):
        assert set_email(site, bad).status_code == 422, bad


def test_emails_can_be_stopped(site, mails):  # noqa: F811
    set_email(site, "asha@example.com")
    assert set_email(site, None).status_code == 200
    site.sent.clear()
    asked(site)
    assert mails() == [] and inbox(site)["email"] == ""


def test_the_demo_never_sends_an_email(site, mails):  # noqa: F811
    doctor = site.post("/api/doctor/practice").json()["doctor"]
    assert set_email(site, "anyone@example.com", doctor).status_code == 403
    assert "email" not in inbox(site, doctor) and mails() == []


def test_without_a_key_nothing_is_sent_or_offered(site):  # noqa: F811
    let_in(site)
    assert "email" not in inbox(site) and not site.sent


def test_the_language_of_the_page_is_the_language_of_the_email(site, mails):  # noqa: F811
    set_email(site, "asha@example.com", language="hi")
    assert mails() == [("asha@example.com", "सूचनाएँ चालू हैं")]
