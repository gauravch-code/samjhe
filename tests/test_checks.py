"""The app does not trust its own translation, its own voice, or words typed in the wrong letters."""

import base64
import json

import pytest

from samjhe.changes import differs
from tests.clinic_site import DOCTOR, IN_TELUGU, add, answer, ask, draft, inbox, site  # noqa: F401


def hear(site, link, question):
    lines = site.post("/api/ask/hear", json={"to": link, "question": question}).text.splitlines()
    lines = [json.loads(line) for line in lines]
    clips = [base64.b64decode(line["clip"]).decode() for line in lines if "clip" in line]
    return clips, [line["code"] for line in lines if "voice_error" in line]


@pytest.fixture
def answered(site):
    link = add(site).json()["link"]
    question = ask(site, link).json()["id"]
    answer(site, question)
    site.spoken.clear()
    return link, question


# ---------- Did the translation keep the meaning? ----------


def test_the_doctor_is_warned_when_the_meaning_changes(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    assert draft(site, question).json()["meaning"] == "same"
    site.sure["same"] = 0.2
    ready = draft(site, question).json()
    assert ready["meaning"] == "changed" and ready["draft"]  # the doctor decides, not the app


def test_a_doctor_can_still_answer_when_prism_is_down_and_is_told(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.sure = {}
    ready = draft(site, question).json()
    assert ready["meaning"] == "unchecked" and ready["answer"] == IN_TELUGU


def test_an_answer_in_the_patients_own_language_needs_no_check(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.sure = {}
    assert draft(site, question, text=IN_TELUGU).json()["meaning"] == "same"


# ---------- Did the voice say the right numbers? ----------


def test_the_app_listens_to_an_answer_before_the_patient_does(site, answered):
    site.hears = ["పాలతో వేసుకోకండి, రెండు గంటలు ఆగండి."]
    clips, errors = hear(site, *answered)
    assert not errors and clips[1] == IN_TELUGU and len(clips) == 3 and len(site.listened) == 1


def test_a_wrong_number_is_said_once_more(site, answered):
    site.hears = ["పాలతో వేసుకోకండి. 3 గంటలు ఆగండి.", IN_TELUGU]
    clips, errors = hear(site, *answered)
    assert not errors and clips.count(IN_TELUGU) == 1 and len(clips) == 3
    paces = [pace for text, pace in site.spoken if text == IN_TELUGU]
    assert len(set(paces)) == 2  # not the same sound again


def test_a_number_that_stays_wrong_is_never_heard(site, answered):
    site.hears = ["పాలతో వేసుకోకండి. 3 గంటలు ఆగండి.", ""]
    clips, errors = hear(site, *answered)
    assert errors == ["garbled"] and IN_TELUGU not in clips
    assert "క్లినిక్" in clips[-1]  # they are told aloud to call the clinic


def test_an_answer_without_numbers_is_not_listened_to(site):
    link = add(site).json()["link"]
    question = ask(site, link).json()["id"]
    site.replies["Telugu"] = "కంగారు పడకండి. ఇది మామూలే."
    answer(site, question)
    assert hear(site, link, question)[1] == [] and not site.listened


@pytest.mark.parametrize("text, heard", [
    ("Drink 10 ml of the syrup at 8 am.", "Drink 10 milliliter of the syrup at eight a.m."),
    ("Dolo 650 mg సగం మాత్ర రాత్రి వేసుకోండి.", "డోలో 650 మిల్లీగ్రామ్ సగం మాత్ర రాత్రి వేసుకోండి."),
    ("दो हफ़्ते लीजिए। शाम को मत लीजिए।", "2 हफ़्ते लीजिए, शाम को मत लीजिए।"),
])
def test_what_sarvam_really_heard_counts_as_right(text, heard):
    assert not differs(text, heard)


# ---------- Telugu and Hindi typed in English letters ----------


def test_telugu_in_english_letters_is_written_in_telugu(site):
    site.sure.update(indian=0.97, asking=0.95)
    site.written = "పాలతో వేసుకోవచ్చు"
    link = add(site).json()["link"]
    # The long vowel that makes it a question is lost, so the question mark has to stay.
    assert ask(site, link, text="paalatho vesukovacha").json()["said"] == "పాలతో వేసుకోవచ్చు?"
    card = inbox(site).json()["questions"][0]
    assert card["said"] == "పాలతో వేసుకోవచ్చు?" and not card["said_differs"]


def test_english_words_stay_english(site):
    site.written = "వాట్ అబౌట్ కాఫీ"
    link = add(site).json()["link"]
    for typed in ("What about coffee?", "Can I take this with milk?", "పాలు ok?"):
        assert ask(site, link, text=typed).json()["said"] == typed


def test_a_question_is_not_lost_when_its_letters_cannot_be_changed(site):
    link = add(site).json()["link"]
    site.sure.update(indian=0.97)
    assert ask(site, link, text="noppi taggaledu").json()["said"] == "noppi taggaledu"  # nothing came back
    site.sure = {}
    assert ask(site, link, text="noppi taggaledu").json()["said"] == "noppi taggaledu"  # Prism is down
