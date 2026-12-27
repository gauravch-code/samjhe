"""The languages that only patients use: the same promises as in the others, checked without any network."""

import json
import re

import pytest

from samjhe.aloud import aloud
from samjhe.changes import differs, lost_yes_or_no, misspoken
from samjhe.known import in_english_words
from samjhe.languages import FOR_PATIENTS, VOICES, Language
from samjhe.sarvam import already_in
from samjhe.spoken import CODES, written
from tests.clinic_site import DOCTOR, add, answer, inbox, site  # noqa: F401

ENGLISH = "No, take 1 tablet after food at night for 5 days. Come after 3 days."
SAID = {
    "bn": ("না, রাতে খাবারের পরে ১টি ট্যাবলেট ৫ দিন খান। তিন দিন পরে আসুন।", "পরে ১টি", "আগে ১টি"),
    "mr": ("नाही, रात्री जेवणानंतर १ गोळी ५ दिवस घ्या. तीन दिवसांनंतर या.", "जेवणानंतर", "जेवणापूर्वी"),
    "gu": ("ના, રાત્રે જમ્યા પછી 1 ગોળી 5 દિવસ લો. ત્રણ દિવસ પછી આવો.", "જમ્યા પછી", "જમ્યા પહેલાં"),
    "kn": ("ಬೇಡ, ರಾತ್ರಿ ಊಟದ ನಂತರ 1 ಮಾತ್ರೆ 5 ದಿನ ತೆಗೆದುಕೊಳ್ಳಿ. ಮೂರು ದಿನಗಳ ನಂತರ ಬನ್ನಿ.", "ಊಟದ ನಂತರ", "ಊಟದ ಮೊದಲು"),
    "ml": ("വേണ്ട, രാത്രി ഭക്ഷണത്തിനുശേഷം 1 ഗുളിക 5 ദിവസം കഴിക്കുക. മൂന്ന് ദിവസത്തിന് ശേഷം വരിക.", "ഭക്ഷണത്തിനുശേഷം", "ഭക്ഷണത്തിനുമുമ്പ്"),
    "pa": ("ਨਹੀਂ, ਰਾਤ ਨੂੰ ਖਾਣੇ ਤੋਂ ਬਾਅਦ 1 ਗੋਲੀ 5 ਦਿਨ ਲਓ। ਤਿੰਨ ਦਿਨਾਂ ਬਾਅਦ ਆਓ।", "ਖਾਣੇ ਤੋਂ ਬਾਅਦ", "ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ"),
    "or": ("ନା, ରାତିରେ ଖାଇବା ପରେ 1ଟି ଟାବଲେଟ୍ 5 ଦିନ ଖାଆନ୍ତୁ। ତିନି ଦିନ ପରେ ଆସନ୍ତୁ।", "ଖାଇବା ପରେ", "ଖାଇବା ପୂର୍ବରୁ"),
}
# Real translations by Sarvam of "Take 2 paracetamol in the afternoon and 1 at night". These said evening.
EVENING = {
    "mr": "संध्याकाळी paracetamol 500 mg च्या 2 गोळ्या घ्या आणि रात्री 1 गोळी घ्या.",
    "ml": "വൈകുന്നേരം 2 paracetamol 500 mg tablets കഴിക്കുക, രാത്രിയിൽ 1 കഴിക്കുക.",
    "pa": "ਸ਼ਾਮ ਨੂੰ paracetamol 500 mg ਦੀਆਂ 2 ਗੋਲੀਆਂ ਲਓ ਅਤੇ ਰਾਤ ਨੂੰ 1.",
}


def test_every_file_is_a_language():
    assert set(CODES) == set(FOR_PATIENTS) == set(SAID)


@pytest.mark.parametrize("code", CODES)
def test_a_right_translation_is_left_alone(code):
    assert not differs(ENGLISH, SAID[code][0], "en", code)
    assert not differs(SAID[code][0], ENGLISH, code, "en")
    assert not lost_yes_or_no(ENGLISH, SAID[code][0], "en", code)


@pytest.mark.parametrize("code", CODES)
def test_a_wrong_translation_is_noticed(code):
    right, after, before = SAID[code]
    assert after in right
    assert differs(ENGLISH, right.replace(after, before), "en", code)
    assert differs(ENGLISH.replace("5", "6"), right, "en", code)
    assert lost_yes_or_no(ENGLISH, re.split(r"[,.] ", right, maxsplit=1)[1], "en", code)


@pytest.mark.parametrize("code", EVENING)
def test_evening_is_not_afternoon(code):
    assert differs("Take 2 paracetamol 500 mg tablets in the afternoon and 1 at night.", EVENING[code], "en", code)


@pytest.mark.parametrize("code", CODES)
def test_the_voice_is_stopped_if_it_says_before_instead_of_after(code):
    right, after, before = SAID[code]
    assert not misspoken(right, right, code)
    assert misspoken(right, right.replace(after, before), code)


@pytest.mark.parametrize("code", CODES)
def test_halves_are_said_in_words(code):
    """The voice leaves out "½" without a sound."""
    voice = VOICES[Language(code)]
    tablet = {"bn": "ট্যাবলেট", "mr": "गोळी", "gu": "ગોળી", "kn": "ಮಾತ್ರೆ", "ml": "ഗുളിക", "pa": "ਗੋਲੀ", "or": "ଟାବଲେଟ୍"}[code]
    said = aloud(", ".join(f"{size} {tablet}" for size in ("½", "1.5", "2.5", "3.5")), voice)
    assert not re.search(r"[\d½]", said), said
    assert aloud("101.5", voice) == "101.5"  # a fever is read as it is written
    assert re.findall(r"\d+(?:\.\d+)?", in_english_words(said, code)) == ["0.5", "1.5", "2.5", "3.5"]


@pytest.mark.parametrize("code", CODES)
def test_no_number_word_means_two_numbers(code):
    words = [word for words in written(code)["vocab"]["numbers"].values() for word in words]
    assert len(words) == len(set(words))


@pytest.mark.parametrize("code", CODES)
def test_every_language_has_the_same_lines(code):
    for part in ("screen", "say"):
        lines, first = written(code)[part], written("bn")[part]
        assert lines.keys() == first.keys()
        for key, line in lines.items():
            assert line.strip() and set(re.findall(r"\{\w+\}", line)) == set(re.findall(r"\{\w+\}", first[key])), key
            assert not re.search(r"[^\W\d_]", line) or key.startswith(("typeHint", "say.")) or "112" not in first[key] or "112" in line, key


def test_hindi_is_not_taken_for_marathi():
    """They have the same letters, so a translation into the wrong one would look right."""
    hindi, marathi = "रात को खाने के बाद एक गोली लीजिए", "रात्री जेवणानंतर एक गोळी घ्या"
    assert not already_in(hindi, Language.MARATHI, Language.HINDI)
    assert not already_in(marathi, Language.HINDI, Language.MARATHI)
    assert already_in(hindi, Language.HINDI, Language.HINDI) and already_in(marathi, Language.MARATHI, Language.MARATHI)


@pytest.mark.parametrize(
    "code, wrong, right",
    [
        ("or", "ଦିନକୁ 2 ଥର 500 mg paracetamol tablet ଖାଆନ୍ତୁ।", "500 mg paracetamol ର 2 ଟି tablet ଖାଆନ୍ତୁ।"),  # Sarvam really wrote the first
        ("hi", "दिन में 2 बार paracetamol 500 mg लीजिए।", "paracetamol 500 mg की 2 गोलियाँ लीजिए।"),
        ("te", "రోజుకు 2 సార్లు paracetamol 500 mg వేసుకోండి.", "paracetamol 500 mg 2 మాత్రలు వేసుకోండి."),
        ("mr", "दिवसातून 2 वेळा paracetamol 500 mg घ्या.", "paracetamol 500 mg च्या 2 गोळ्या घ्या."),
    ],
)
def test_two_tablets_are_not_two_times(code, wrong, right):
    tablets, times = "Take 2 paracetamol 500 mg tablets.", "Take paracetamol 500 mg 2 times a day."
    assert differs(tablets, wrong, "en", code) and differs(wrong, tablets, code, "en")
    assert not differs(tablets, right, "en", code) and not differs(times, wrong, "en", code)
    assert not differs("Take paracetamol 500 mg twice a day.", wrong, "en", code)


def test_odia_has_another_code_at_sarvam():
    """Browsers say "or" and Sarvam says "od". The check of the voice looks for the words of "or"."""
    voice = VOICES[Language.ODIA]
    assert voice.code == "od-IN" and voice.language == "or"
    assert all(voice.language == language for language, voice in VOICES.items())


def test_a_patient_can_ask_and_hear_in_bengali(site):  # noqa: F811
    site.replies["Bengali"] = "না, খাবেন না। 2 ঘণ্টা অপেক্ষা করুন।"
    link = add(site, language="bn").json()["link"]
    sent = site.post("/api/ask", data={"to": link, "language": "bn", "text": "আমি কি দুধ দিয়ে খেতে পারি?"})
    assert sent.status_code == 200
    assert inbox(site).json()["questions"][0]["shown"]
    answer(site, sent.json()["id"])
    heard = site.post("/api/ask/hear", json={"to": link, "question": sent.json()["id"]})
    assert heard.status_code == 200 and "অপেক্ষা" in "".join(text for text, _ in site.spoken)


@pytest.mark.parametrize("code", CODES)
def test_doctors_and_the_page_for_prescriptions_refuse_them(site, code):  # noqa: F811
    assert site.post("/api/doctor/inbox", json={"doctor": DOCTOR, "language": code}).status_code == 422
    assert site.post("/api/explain", data={"language": code}).status_code == 422


def test_the_page_gets_them(site):  # noqa: F811
    words = site.get("/patient-words.js")
    assert words.headers["content-type"].startswith("text/javascript") and all(f'"{code}"' in words.text for code in CODES)
    for code in CODES:
        assert site.get(f"/ask.webmanifest?language={code}").json()["name"]


def test_the_voice_gets_medicine_names_in_the_patients_letters(site, monkeypatch):  # noqa: F811
    """The screen keeps the name as it is on the packet."""
    own = {"Ascoril": "ఆస్కోరిల్", "Metolar": "మెటాఫార్మల్"}
    back = {"ఆస్కోరిల్": "Ascoril", "మెటాఫార్మల్": "Metaformal"}

    async def rewritten(self, text, source, target, label):
        return (own if source == "en-IN" else back).get(text, "")

    monkeypatch.setattr("samjhe.sarvam.Sarvam._transliterate", rewritten)
    site.replies["Telugu"] = "ibuprofen వద్దు, Ascoril వద్దు. Metolar 500 mg వేసుకోండి."
    link = add(site).json()["link"]
    sent = site.post("/api/ask", data={"to": link, "language": "te", "text": "వేసుకోవచ్చా?"}).json()
    answer(site, sent["id"])
    assert site.post("/api/ask/hear", json={"to": link, "question": sent["id"]}).status_code == 200
    spoken = " ".join(text for text, _ in site.spoken)
    assert "ఐబుప్రోఫెన్ వద్దు, ఆస్కోరిల్ వద్దు" in spoken and "ibuprofen" not in spoken
    shown = site.post("/api/ask/doctor", json={"to": link}).json()["questions"][0]
    assert "ibuprofen వద్దు" in json.dumps(shown, ensure_ascii=False)
    assert "Metolar 500 mg" in spoken  # its other spelling did not sound the same, so the printed one is read


def test_android_gets_an_app_and_an_iphone_an_icon_of_this_very_page(site):  # noqa: F811
    assert site.get("/ask.webmanifest?language=bn&android=1").json()["start_url"] == "/ask"
    assert "start_url" not in site.get("/ask.webmanifest?language=bn").json()
