"""The three helpers around a doctor's answer: names spelled right, a second translator, and the doctor's own voice."""

import base64
import io
import json
import time
import wave

import pytest

from samjhe import config, speech_en, speech_te
from samjhe.clinic import _as_said
from samjhe.sarvam import alike
from tests.clinic_site import ASSISTANT, DOCTOR, IN_ENGLISH, IN_TELUGU, OTHER, add, answer, ask, draft, inbox, site  # noqa: F401
from tests.test_doctors import TEAM, let_in

SAID = "Keep taking Metolar 25."


def spoken(site, question, finished, doctor=DOCTOR):
    site.finished = finished
    form = {"doctor": doctor, "question": question, "language": "en", "seconds": 5}
    return site.post("/api/doctor/draft", data=form, files={"audio": ("a.webm", b"sound", "audio/webm")})


def asked(site):
    patient = add(site).json()
    for _ in range(100):  # the names on a paper are read after the page has its reply
        if len(site.read) >= 3 and site.models:
            break
        time.sleep(0.02)
    time.sleep(0.05)
    return patient["link"], ask(site, patient["link"]).json()["id"]


# ---------- Dictation ----------


def test_the_names_on_the_papers_help_the_doctors_microphone(site):
    _, question = asked(site)
    fix = {"heard": "Metola 25", "wrote": "Metolar 25", "source": "vocabulary"}
    given = spoken(site, question, {"text": SAID, "transcript": "Keep taking Metola 25.", "corrections": [fix], "degraded": None}).json()
    assert given["said"] == SAID and given["fixes"] == [{"heard": "Metola 25", "wrote": "Metolar 25"}]
    assert '{"word": "Metolar 25"}' in site.dictated[0] and '{"word": "Test A"}' in site.dictated[0]
    assert not site.listened  # the doctor's voice went to one service only


def test_a_paper_is_read_only_for_its_names_and_nobody_is_shown_them(site):
    asked(site)
    card = inbox(site).json()["questions"][0]
    assert "Metolar" not in json.dumps(card)
    clinic = site.post("/api/clinic/open", json={"clinic": ASSISTANT}).json()
    assert "Metolar" not in json.dumps(clinic) and "read" not in clinic["patients"][0]


def test_the_names_leave_with_the_patient(site):
    asked(site)
    patient = site.post("/api/clinic/open", json={"clinic": ASSISTANT}).json()["patients"][0]["id"]
    assert site.kept() > 0
    site.post("/api/clinic/remove", json={"clinic": ASSISTANT, "patient": patient})
    assert site.kept() == 0


@pytest.mark.parametrize(
    ("heard", "text", "degraded"),
    [
        ("Take 2, no, one tablet.", "Take 2 one tablet at night.", None),  # it added a time
        ("Take it 3 times.", "Take it 2 times.", None),
        (SAID, SAID, "llm_timeout"),
        (SAID, "", None),
    ],
)
def test_dictation_never_touches_a_number_or_a_time(site, heard, text, degraded):
    _, question = asked(site)
    given = spoken(site, question, {"text": text, "transcript": heard, "corrections": [{"heard": "a", "wrote": "b"}], "degraded": degraded}).json()
    assert given["said"] == heard and given["fixes"] == []


def test_without_dictation_the_doctor_is_still_heard(site):
    _, question = asked(site)
    site.hears = [SAID]
    assert spoken(site, question, {}).json()["said"] == SAID


def test_a_patients_voice_never_goes_through_dictation(site):
    link = add(site).json()["link"]
    site.hears = ["పాలతో వేసుకోవచ్చా?"]
    sent = site.post("/api/ask", data={"to": link, "language": "te"}, files={"audio": ("a.webm", b"sound", "audio/webm")})
    assert sent.status_code == 200 and not site.dictated


@pytest.mark.parametrize(
    ("written", "said"),
    [("Tab. Dolo 650 mg", "Dolo 650"), ("SYP Ascoril 5 ml", "Ascoril 5"), ("Capsule Omez", "Omez"), ("Tablet X", "X"), ("Tabrecta", "Tabrecta"), ("Glycomet GP 1", "Glycomet GP 1")],
)
def test_names_are_listed_as_people_say_them(written, said):
    assert _as_said(written) == said


# ---------- The second translator ----------


def test_another_model_translates_back(site):
    _, question = asked(site)
    site.models.clear()
    given = draft(site, question).json()
    assert given["second"] and given["back"] == IN_ENGLISH
    assert site.models[0] == config.CHAT_MODEL and set(site.models[1:]) == {config.CHECK_MODEL}
    assert site.passed_on[-1] == {"said": IN_TELUGU, "say_it_in": "English"}  # never what the doctor said


def test_if_the_second_model_is_away_the_first_does_it_and_the_doctor_is_not_told_otherwise(site):
    _, question = asked(site)
    site.checks = False
    given = draft(site, question).json()
    assert given["back"] == IN_ENGLISH and given["second"] is False


# ---------- The doctor's own voice ----------


def recording(seconds=12.0, rate=24_000, channels=1, width=2):
    out = io.BytesIO()
    with wave.open(out, "wb") as sound:
        sound.setnchannels(channels)
        sound.setsampwidth(width)
        sound.setframerate(rate)
        sound.writeframes(b"\1" * int(seconds * rate * channels * width))
    return out.getvalue()


def record(site, sound=None, heard=speech_en.MY_VOICE, doctor=DOCTOR):
    site.hears = [heard]
    return site.post("/api/doctor/voice", data={"doctor": doctor, "language": "en"}, files={"audio": ("v.wav", sound or recording(), "audio/wav")})


def use(site, what, doctor=DOCTOR):
    return site.post("/api/doctor/voice/use", json={"doctor": doctor, "use": what})


def heard_by_patient(site, link, question):
    """Every piece of sound, as text. The pretend Sarvam gives back the words that it should say."""
    lines = [json.loads(line) for line in site.post("/api/ask/hear", json={"to": link, "question": question}).text.splitlines()]
    return [base64.b64decode(line["clip"]).decode() for line in lines if "clip" in line]


def test_a_doctor_records_listens_and_then_patients_hear_that_voice(site):
    link, question = asked(site)
    answer(site, question)
    assert inbox(site).json()["voice"] == "" and inbox(site).json()["voice_words"] == speech_en.MY_VOICE
    assert record(site).json() == {"voice": "ready"}
    site.hears = [IN_TELUGU]
    assert "own voice" not in heard_by_patient(site, link, question)  # not before the doctor says yes
    site.hears = [speech_te.VOICE_TRY]
    tried = site.post("/api/doctor/voice/hear", json={"doctor": DOCTOR, "language": "te"}).json()
    assert [base64.b64decode(clip) for clip in tried["clips"]] == [b"own voice"]
    assert use(site, "on").json() == {"voice": "on"} and inbox(site).json()["voice"] == "on"
    site.hears = [IN_TELUGU]
    clips = heard_by_patient(site, link, question)
    # Who it is from, that a computer speaks, the answer, and "tell me in your own words".
    assert clips[1:3] == [speech_te.OWN_VOICE, "own voice"] and clips[3] == speech_te.SAY_BACK
    assert b"te-IN" in site.cloned[-1]


@pytest.mark.parametrize("wrong", ["down", "another number", "babble"])
def test_if_the_own_voice_fails_the_usual_one_says_it(site, wrong):
    link, question = asked(site)
    answer(site, question)
    record(site)
    use(site, "on")
    site.clones = wrong != "down"
    bad = {"down": [], "another number": [IN_TELUGU.replace("2", "3")] * 2, "babble": ["అ 2 గంటలు"] * 2}[wrong]
    site.hears = bad + [IN_TELUGU]
    clips = heard_by_patient(site, link, question)
    assert "own voice" not in clips and speech_te.OWN_VOICE not in clips
    assert len(clips) == 3 and "గంటలు" in clips[1]


def test_another_persons_recording_is_refused(site):
    assert record(site, heard="The weather is lovely today and we are going to the market.").status_code == 422
    assert record(site, heard="").status_code == 422
    assert inbox(site).json()["voice"] == "" and use(site, "on").status_code == 404


@pytest.mark.parametrize("sound", [b"not a sound", recording(3), recording(channels=2), recording(rate=8_000), recording(width=1), recording()[:30], recording(70)])
def test_bad_recordings_are_refused_before_they_cost_anything(site, sound):
    assert record(site, sound).status_code in (413, 415, 422)
    assert not site.listened


def test_only_the_doctor_can_add_their_voice(site):
    link = add(site).json()["link"]
    for other in (ASSISTANT, link, "x.y"):
        assert record(site, doctor=other).status_code == 403
        assert use(site, "on", other).status_code == 403
        assert site.post("/api/doctor/voice/hear", json={"doctor": other, "language": "te"}).status_code == 403
    record(site)
    assert use(site, "on", OTHER).status_code == 404  # another doctor's voice is not theirs to use


def test_a_deleted_voice_is_gone(site):
    link, question = asked(site)
    answer(site, question)
    record(site)
    use(site, "on")
    assert use(site, "delete").json() == {"voice": ""}
    site.hears = [IN_TELUGU]
    assert "own voice" not in heard_by_patient(site, link, question)
    assert use(site, "on").status_code == 404


def test_recording_again_waits_for_a_new_yes(site):
    record(site)
    use(site, "on")
    assert record(site).json() == {"voice": "ready"} and inbox(site).json()["voice"] == "ready"


def test_a_doctor_who_leaves_takes_their_voice_along(site):
    doctor, room = let_in(site)
    record(site, doctor=doctor)
    use(site, "on", doctor)
    load = lambda: site.portal.call(site.app.state.store.load, "voice", room, f"voice-{room}")  # noqa: E731
    assert load()
    assert site.post("/api/team/stop", json={"team": TEAM, "room": room}).status_code == 200
    assert not load()


def test_alike_hears_the_same_sentence_in_other_spelling():
    assert alike("Hello, take 1 tablet.", "hello take 1 tablet") == 1
    assert alike(speech_en.MY_VOICE, speech_te.MY_VOICE) < 0.1 and alike("abc", "") == 0
