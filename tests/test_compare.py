"""The doctor's page points at words that may not match. It never invents one, and never says that all is well."""

import time

import pytest

from samjhe import questions
from samjhe.compare import MOST, ToCheck, to_check
from tests.clinic_site import DOCTOR, add, answer, ask, inbox, site  # noqa: F401

SAID, BACK = "Do not take ibuprofen. Take 1 paracetamol after food.", "I will take ibuprofen after food."


def test_only_words_that_are_really_there_are_marked():
    wrong = ToCheck(doctor="Do not take ibuprofen", patient="I will take ibuprofen")
    assert to_check(SAID, BACK, [("do not take ibuprofen.", "I will take ibuprofen", "different")]) == [wrong]
    assert to_check(SAID, BACK, [("Do not take ibuprofen", "I will take aspirin", "different")]) == []
    assert to_check(SAID, BACK, [("Do not take aspirin", "", "missing")]) == []
    assert to_check(SAID, BACK, [("", "", "different"), ("", "", "missing")]) == []


def test_the_same_words_and_words_the_patient_said_are_not_marked():
    assert to_check(SAID, BACK, [("after food", "after food", "different"), ("after food", "", "missing")]) == []
    assert to_check(SAID, BACK, [("Do not take ibuprofen", "I will take ibuprofen", "same")]) == []


def test_mistakes_come_before_what_was_left_out_and_there_are_never_many():
    left, wrong = ("Take 1 paracetamol", "", "missing"), ("Do not take ibuprofen", "I will take ibuprofen", "different")
    assert [bool(one.patient) for one in to_check(SAID, BACK, [left, wrong, left])] == [True, False]
    assert len(to_check("a b c d e f", "x", [(letter, "", "missing") for letter in "abcdef"])) == MOST


@pytest.fixture
def said_back(site):  # noqa: F811
    questions.not_before.clear()
    link = add(site).json()["link"]
    question = ask(site, link).json()["id"]
    answer(site, question)
    site.replies["English"] = "I will take it with milk."

    def say(words="పాలతో వేసుకుంటాను"):
        return site.post("/api/ask/back", data={"to": link, "question": question, "text": words}).json()

    def marks(enough=lambda found: found):
        for _ in range(40):
            found = inbox(site).json()["questions"][0]["to_check"]
            if enough(found):
                break
            time.sleep(0.02)
        return found

    return site, question, say, marks


WRONG = {"doctor": "Don't take it with milk", "patient": "take it with milk", "match": "different"}
MARK = {"doctor": "Don't take it with milk", "patient": "take it with milk"}


def test_the_doctor_sees_which_words_do_not_match(said_back):
    site, question, say, marks = said_back
    site.parts = [WRONG]
    assert "to_check" not in say()  # the patient is not told that a computer doubts them
    assert marks() == [MARK]
    inbox(site), inbox(site)
    assert len(site.compared) == 1  # it is paid for once
    assert site.compared[0]["patient_said"] == "I will take it with milk."


def test_a_new_reply_or_a_new_answer_starts_without_marks(said_back):
    site, question, say, marks = said_back
    site.parts = [WRONG]
    say()
    assert marks() == [MARK]
    site.parts = []
    say("పాలతో వద్దు")
    assert marks(lambda found: len(site.compared) == 2) == [] and len(site.compared) == 2
    answer(site, question)
    assert inbox(site).json()["questions"][0]["to_check"] == []


def test_without_the_model_the_page_works_as_before(said_back):
    site, question, say, marks = said_back
    site.parts = None
    say()
    assert marks(lambda found: questions.not_before) == []
    asked = len(site.compared)
    card = inbox(site).json()["questions"][0]
    assert card["state"] == "said_back" and card["back_shown"] and len(site.compared) == asked  # not again at once
    assert site.post("/api/doctor/agree", json={"doctor": DOCTOR, "question": question}).json()["state"] == "understood"


def test_somebody_who_did_not_understand_is_not_compared(said_back):
    site, _, say, marks = said_back
    site.sure = {**site.sure, "lost": 0.97}
    say("అర్థం కాలేదు")
    assert marks() == [] and not site.compared
