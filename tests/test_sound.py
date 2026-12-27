"""Pauses, the names of medicines, a woman's or a man's voice, and the patient's own recording."""

import base64
import json

import pytest

from samjhe import listening, passes
from samjhe.languages import MAN, VOICES, Language
from samjhe.names import USUAL, spelled_right
from samjhe.pause import SILENCE, after_a_pause, full_stop
from tests.clinic_site import ASSISTANT, DOCTOR, IN_TELUGU, OTHER, add, answer, ask, inbox, site  # noqa: F401

SOUND = b"\x1aE\xdf\xa3 the patient, out of breath"


# ---------- Pauses ----------


@pytest.mark.parametrize("rate", SILENCE)
def test_a_clip_gets_silence_of_its_own_kind(rate):
    clip = base64.b64encode(SILENCE[rate][:4] + b"speech").decode()
    assert base64.b64decode(after_a_pause(clip)) == SILENCE[rate] + SILENCE[rate][:4] + b"speech"
    assert len(base64.b64decode(after_a_pause(clip, 2))) == 2 * len(SILENCE[rate]) + 10


@pytest.mark.parametrize("sound", [b"RIFF1234WAVE", b"", b"abc", b"\xff\xfb\x90\x64"])
def test_another_kind_of_sound_stays_as_it_is(sound):
    clip = base64.b64encode(sound).decode()
    assert after_a_pause(clip) == clip


@pytest.mark.parametrize(
    ("text", "code", "said"),
    [("Take it", "en-IN", "Take it."), ("दूध के साथ मत लीजिए", "hi-IN", "दूध के साथ मत लीजिए।"), ("వద్దు,", "te-IN", "వద్దు."), ("Ready?", "en-IN", "Ready?"), ("ठीक है।", "hi-IN", "ठीक है।"), ("", "en-IN", "")],
)
def test_every_sentence_ends(text, code, said):
    assert full_stop(text, code) == said


def test_there_is_a_longer_pause_before_the_patient_is_asked(site, monkeypatch):  # noqa: F811
    silence = SILENCE[22050]
    monkeypatch.setattr("samjhe.sarvam.Sarvam._say", lambda self, voice, piece, pace=0.9: _clip(silence[:4] + piece.encode()))
    link = add(site).json()["link"]
    key = ask(site, link).json()["id"]
    answer(site, key)
    site.hears = [IN_TELUGU]  # the app listens to the answer first
    lines = [json.loads(line) for line in site.post("/api/ask/hear", json={"to": link, "question": key}).text.splitlines()]
    clips = [base64.b64decode(line["clip"]) for line in lines if "clip" in line]
    assert [len(clip) - len(clip.replace(silence, b"")) for clip in clips] == [0, len(silence), 2 * len(silence)]


async def _clip(sound):
    return [base64.b64encode(sound).decode()]


# ---------- Names ----------


def test_every_medicine_has_every_language():
    languages = {language.value for language in Language} - {"en"}
    assert all(set(spellings) == languages and all(spellings.values()) for spellings in USUAL.values())


@pytest.mark.parametrize(
    ("said", "source", "wrong", "language", "right"),
    [
        ("Do not take ibuprofen.", "en", "इबुप्रोफेन मत लीजिए।", "hi", "आइबुप्रोफेन मत लीजिए।"),
        ("Do not take ibuprofen.", "en", "இப்யூப்ரோஃபென் வேண்டாம்.", "ta", "ஐபுப்ரோஃபென் வேண்டாம்."),
        ("Do not take ibuprofen.", "en", "ಇಬುಪ್ರೊಫೆನ್ ಬೇಡ.", "kn", "ಐಬುಪ್ರೋಫೆನ್ ಬೇಡ."),
        ("Do not take ibuprofen.", "en", "ഇബുപ്രോഫെൻ വേണ്ട.", "ml", "ഐബുപ്രോഫെൻ വേണ്ട."),
        ("Do not take ibuprofen.", "en", "ઇબુપ્રોફેન ન લો.", "gu", "આઇબુપ્રોફેન ન લો."),
        ("Do not take ibuprofen.", "en", "ଇବୁପ୍ରୋଫେନ୍ ନିଅନ୍ତୁ ନାହିଁ।", "or", "ଆଇବୁପ୍ରୋଫେନ୍ ନିଅନ୍ତୁ ନାହିଁ।"),
        ("ఐబుప్రోఫెన్ వద్దు.", "te", "इबुप्रोफेन मत लीजिए।", "hi", "आइबुप्रोफेन मत लीजिए।"),  # the doctor spoke Telugu
        ("Stop ibuprofen.", "en", "ఇబుప్రోఫెన్‌ను ఆపండి.", "te", "ఐబుప్రోఫెన్‌ను ఆపండి."),  # its ending stays
        ("Stop ibuprofen.", "en", "ఇబుప్రోఫెను ఆపండి.", "te", "ఐబుప్రోఫెను ఆపండి."),
    ],
)
def test_names_are_spelled_as_they_are_said(said, source, wrong, language, right):
    assert spelled_right(said, source, wrong, language) == right
    assert spelled_right(said, source, right, language) == right


@pytest.mark.parametrize(
    ("said", "answer", "language"),
    [
        ("Drink water.", "इबुप्रोफेन मत लीजिए।", "hi"),  # the doctor did not name it, so nothing is put right
        ("Take paracetamol.", "पर्याप्त पानी पीजिए और परसों आइए। paracetamol लीजिए।", "hi"),
        ("Take paracetamol after food.", "భోజనం తర్వాత paracetamol వేసుకోండి. పరవాలేదు, పారాసిటమాల్ మంచిది.", "te"),
        ("Take Dolo at night.", "रात को डोलो लीजिए। दो लीजिए।", "hi"),
        ("Take ibuprofen.", "Take ibuprofen.", "en"),
        ("Stop aspirin and go to the hospital.", "ఆస్పిరిన్ ఆపి ఆసుపత్రికి వెళ్ళండి.", "te"),
        ("Stop aspirin and go to the hospital.", "ആസ്പിരിൻ നിർത്തി ആശുപത്രിയിൽ പോകൂ.", "ml"),
        ("No amoxicillin, you are allergic to penicillin.", "एमॉक्सिसिलिन नहीं, आपको पेनिसिलिन से एलर्जी है।", "hi"),
        ("Take thyroxine for your thyroid.", "थायरॉइड के लिए थायरॉक्सिन लीजिए।", "hi"),
    ],
)
def test_no_other_word_becomes_a_medicine(said, answer, language):
    assert spelled_right(said, "en", answer, language) == answer


def test_none_of_our_own_words_would_be_taken_for_a_medicine():
    """Every sentence of the app, as if the doctor had named every medicine at once."""
    every = " ".join(USUAL)
    for code in ("hi", "te", "ta"):
        for line in listening.spoken(VOICES[Language(code)].words):
            assert spelled_right(every, "en", line, code) == line


# ---------- A woman's or a man's voice ----------


def heard_with(site, monkeypatch, link, key, **more):
    speakers = []

    async def say(self, voice, piece, pace=0.9):
        speakers.append(voice.speaker)
        return ["YQ=="]

    monkeypatch.setattr("samjhe.sarvam.Sarvam._say", say)
    assert site.post("/api/ask/hear", json={"to": link, "question": key, **more}).status_code == 200
    return set(speakers)


def test_the_doctor_chooses_and_the_patient_may_choose_otherwise(site, monkeypatch):  # noqa: F811
    link = add(site).json()["link"]
    key = ask(site, link).json()["id"]
    answer(site, key)
    usual = {VOICES[Language.TELUGU].speaker}
    assert inbox(site).json()["speaks"] == "woman" and heard_with(site, monkeypatch, link, key) == usual
    assert site.post("/api/doctor/speaks", json={"doctor": DOCTOR, "voice": "man"}).status_code == 200
    assert inbox(site).json()["speaks"] == "man" and heard_with(site, monkeypatch, link, key) == {MAN}
    assert heard_with(site, monkeypatch, link, key, voice="woman") == usual
    assert heard_with(site, monkeypatch, link, key, voice="man") == {MAN}


def test_only_the_doctor_sets_the_voice(site):  # noqa: F811
    assert site.post("/api/doctor/speaks", json={"doctor": ASSISTANT, "voice": "man"}).status_code == 403
    assert site.post("/api/doctor/speaks", json={"doctor": DOCTOR, "voice": "robot"}).status_code == 422


# ---------- The patient's own voice ----------


def speak(site, link, kind="audio/webm;codecs=opus", sound=SOUND):
    site.hears = ["పాలతో వేసుకోవచ్చా?"]
    return site.post("/api/ask", data={"to": link, "language": "te"}, files={"audio": ("a", sound, kind)}).json()["id"]


def sound(site, key, doctor=DOCTOR, part="asked"):
    return site.post("/api/doctor/sound", json={"doctor": doctor, "question": key, "part": part})


def test_the_doctor_hears_the_patient_ask_and_say_it_back(site):  # noqa: F811
    added = add(site).json()
    key = speak(site, added["link"])
    card = inbox(site).json()["questions"][0]
    assert card["recorded"] and not card["back_recorded"]
    played = sound(site, key)
    assert played.content == SOUND and played.headers["content-type"] == "audio/webm" and played.headers["cache-control"] == "no-store"
    answer(site, key)
    site.hears = ["పాలతో వద్దు."]
    site.post("/api/ask/back", data={"to": added["link"], "question": key}, files={"audio": ("a", b"back", "audio/mp4")})
    assert inbox(site).json()["questions"][0]["back_recorded"] and sound(site, key, part="back").content == b"back"
    site.post("/api/ask/back", data={"to": added["link"], "question": key, "text": "పాలతో వద్దు."})  # typed this time
    assert not inbox(site).json()["questions"][0]["back_recorded"]
    assert "recorded" not in json.dumps(site.post("/api/ask/doctor", json={"to": added["link"]}).json())


def test_the_recording_is_unreadable_in_the_database_and_leaves_with_the_patient(site):  # noqa: F811
    patient = add(site).json()
    speak(site, patient["link"])

    async def bodies():
        return [row.body for row in await site.app.state.store.shelf.find("sound", passes.read(DOCTOR, "doctor").room, "")]

    assert len(site.portal.call(bodies)) == 1 and b"breath" not in site.portal.call(bodies)[0]
    key = inbox(site).json()["questions"][0]["patient"]["id"]
    site.post("/api/clinic/remove", json={"clinic": ASSISTANT, "patient": key})
    assert site.portal.call(bodies) == []


def test_nobody_else_can_hear_it(site):  # noqa: F811
    link = add(site).json()["link"]
    key = speak(site, link)
    assert sound(site, key, OTHER).status_code == 404
    assert [sound(site, key, who).status_code for who in (ASSISTANT, link, "x")] == [403, 403, 403]


@pytest.mark.parametrize(("kind", "size"), [("text/html", 10), ("audio/webm", 1_600_000)])
def test_a_question_arrives_also_if_its_recording_is_not_kept(site, kind, size):  # noqa: F811
    key = speak(site, add(site).json()["link"], kind, b"x" * size)
    assert not inbox(site).json()["questions"][0]["recorded"] and sound(site, key).status_code == 404


def test_a_question_arrives_also_if_the_store_has_no_room(site, monkeypatch):  # noqa: F811
    link = add(site).json()["link"]

    async def full(*_):
        raise OSError

    monkeypatch.setattr("samjhe.store.Store.has_room", full)
    speak(site, link)
    assert not inbox(site).json()["questions"][0]["recorded"]


def test_a_typed_question_has_no_recording(site):  # noqa: F811
    ask(site, add(site).json()["link"])
    assert not inbox(site).json()["questions"][0]["recorded"]
