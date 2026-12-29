"""The app does not trust its own translation, its own voice, or words typed in the wrong letters."""

import base64
import json

import pytest

from samjhe import config, sarvam
from samjhe.aloud import aloud, written_out
from samjhe.changes import differs, lost_yes_or_no, misspoken
from samjhe.languages import VOICES, Language
from samjhe.typed import mended, two_meanings
from tests.clinic_site import DOCTOR, IN_ENGLISH, IN_TELUGU, add, answer, ask, draft, inbox, site  # noqa: F401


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


def test_the_doctor_is_warned_when_only_the_translation_back_shows_the_mistake(site, monkeypatch):
    """"Unless you feel dizzy" became "until you feel dizzy" in Kannada. Between two languages, Prism did not see it."""
    question = ask(site, add(site).json()["link"]).json()["id"]
    first = draft(site, question).json()
    assert first["meaning"] == "same"
    site.unsure_of = first["back"]
    assert draft(site, question).json()["meaning"] == "changed"


GOOD = "దీన్ని పాలతో తీసుకోకండి. 2 గంటలు ఆగండి."


def second_model_says(site, answer):
    async def again(*_):
        if not answer:
            raise sarvam.SarvamError("busy", "Too many requests at once.")
        return answer

    site.app.state.sarvam.pass_on_again = again


def test_a_translation_that_looks_wrong_is_tried_again_by_the_second_model(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.unsure_of = IN_TELUGU
    second_model_says(site, GOOD)
    ready = draft(site, question).json()
    assert ready["answer"] == GOOD and ready["meaning"] == "same"


@pytest.mark.parametrize("answer", [IN_TELUGU, ""])
def test_the_first_translation_and_its_warning_stay_if_the_second_is_no_better(site, answer):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.unsure_of = IN_TELUGU
    second_model_says(site, answer)
    ready = draft(site, question).json()
    assert ready["answer"] == IN_TELUGU and ready["meaning"] == "changed"


def test_a_patient_s_question_is_tried_again_too(site):
    site.unsure_of = IN_ENGLISH
    second_model_says(site, "May I have it with milk?")
    ask(site, add(site).json()["link"])
    card = inbox(site).json()["questions"][0]
    assert card["shown"] == "May I have it with milk?" and not card["said_unsure"]


def test_a_good_translation_is_not_tried_again(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    second_model_says(site, GOOD)
    site.sure["same"] = 0.97
    same = draft(site, question, text=IN_TELUGU).json()
    assert same["answer"] == IN_TELUGU


def test_letters_of_another_script_are_noticed():
    assert sarvam._strange_letters("ಈ ಊತವು BP మాత్రದಿಂದ ಆಗಿದೆ.", Language.KANNADA)
    assert not sarvam._strange_letters("ಈ ಊತವು BP ಮಾತ್ರೆಯಿಂದ ಆಗಿದೆ।", Language.KANNADA)


def test_nothing_is_written_where_prism_does_not_read_it():
    """Next to "instructions", a yes or no question ignores its "criteria". The list of emergencies stood there for days."""
    for file in ("urgent", "same_meaning", "same_question", "go_now", "not_understood"):
        for question in json.loads((config.ROOT / "prompts" / f"{file}.json").read_text("utf-8")).values():
            assert "criteria" not in question


def test_a_doctor_can_still_answer_when_prism_is_down_and_is_told(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.sure = {}
    ready = draft(site, question).json()
    assert ready["meaning"] == "unchecked" and ready["answer"] == IN_TELUGU


def test_an_answer_in_the_patients_own_language_needs_no_check(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.sure = {}
    assert draft(site, question, text=IN_TELUGU).json()["meaning"] == "same"


def test_the_doctor_is_warned_when_a_question_may_be_translated_wrongly(site, answered):
    link, question = answered
    inbox(site)  # the first question was translated well
    site.sure["same"] = 0.1
    ask(site, link, text="రేపు రావాలా వద్దా?")
    site.post("/api/ask/back", data={"to": link, "question": question, "text": "పాలతో వద్దు"})
    cards = inbox(site).json()["questions"]
    assert {card["said_unsure"] for card in cards} == {True, False}
    assert next(card for card in cards if card["id"] == question)["back_unsure"]
    site.sure["same"] = 0.97
    site.post("/api/ask/back", data={"to": link, "question": question, "text": "పాలతో తీసుకోను"})
    assert not next(card for card in inbox(site).json()["questions"] if card["id"] == question)["back_unsure"]


def test_a_question_reaches_the_doctor_when_prism_is_down(site):
    link = add(site).json()["link"]
    site.sure = {}
    ask(site, link)
    card = inbox(site).json()["questions"][0]
    assert card["shown"] and not card["said_unsure"]


@pytest.mark.parametrize("language, text, spoken", [
    ("te", "1.5 మాత్రలు ఉదయం", "ఒకటిన్నర మాత్రలు ఉదయం"),
    ("te", "2½ మాత్రలు", "రెండున్నర మాత్రలు"),
    ("te", "ఉదయం 1.5, రాత్రి 1.", "ఉదయం ఒకటిన్నర, రాత్రి 1."),
    ("hi", "रात को 2.5 और सुबह 1", "रात को ढाई और सुबह 1"),
    ("en", "1.5 in the morning", "one and a half in the morning"),
    ("te", "ఉదయం 1.5 mg", "ఉదయం 1.5 mg"),
    ("te", "½ గంట ఆగండి.", "అరగంట ఆగండి."),
    ("hi", "1.5 गोली", "डेढ़ गोली"),
    ("hi", "3.5 चम्मच", "साढ़े तीन चम्मच"),
    ("en", "Take 1.5 tablets.", "Take one and a half tablets."),
    ("en", "Your creatinine is 1.5.", "Your creatinine is 1.5."),  # this one really is "one point five"
    ("te", "1.5 mg మాత్ర", "1.5 mg మాత్ర"),
    ("te", "భోజనం తర్వాత 1 పారాసెటమాల్ మాత్ర తీసుకోండి.", "భోజనం తర్వాత ఒక పారాసెటమాల్ మాత్ర తీసుకోండి."),
    ("te", "1 గంట ఆగండి. మధ్యాహ్నం 1 గంటకి రండి.", "ఒక గంట ఆగండి. మధ్యాహ్నం 1 గంటకి రండి."),  # an hour, and one o'clock
    ("te", "1 లేదా 2 మాత్రలు", "1 లేదా 2 మాత్రలు"),
    ("te", "11 రోజు, 2-1 మాత్ర", "11 రోజు, 2-1 మాత్ర"),
    ("ta", "சாப்பிட்ட பிறகு 1 மாத்திரை", "சாப்பிட்ட பிறகு ஒரு மாத்திரை"),
])
def test_one_and_a_half_is_said_as_people_say_it(language, text, spoken):
    assert aloud(text, VOICES[Language(language)]) == spoken
    assert not misspoken(text, spoken) and not misspoken(spoken, text)


@pytest.mark.parametrize("dose", ["1.5-0-1.5", "1½-0-1½", "1 1/2-0-1 1/2"])
def test_one_and_a_half_in_a_dose_never_becomes_five(dose):
    assert aloud(written_out(dose), VOICES[Language.ENGLISH]).count("one and a half in the morning") == 1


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
    assert not misspoken(text, heard) and misspoken(text, "")


@pytest.mark.parametrize("language, text, heard", [
    ("te", "½ మాత్ర రాత్రి వేసుకోండి.", "సగం మాత్ర రాత్రి వేసుకోండి."),
    ("te", "1-0-1 లాగా 10 రోజులు వేసుకోండి.", "ఉదయం 1, రాత్రి 1 లాగా 10 రోజులు వేసుకోండి."),
    ("hi", "बुखार हो, तो ½ गोली लीजिए।", "बुखार हो तो आधी गोली लीजिए।"),
    ("hi", "क्लिनिक का नंबर 98480 12345 है।", "क्लिनिक का नंबर 9848012345 है।"),
    ("hi", "रात साढ़े नौ बजे से पहले खा लीजिए, और ढाई घंटे बाद सोइए।", "रात 9:30 बजे से पहले खा लीजिए और 2.5 घंटे बाद सोइए।"),
    ("en", "Your BP is 150/90. Take the tablet at 8:30 am every day.", "Your BP is one hundred and fifty by ninety. Take the tablet at eight thirty A.M. every day."),
    ("en", "Take one and a half tablets. Not more than 325 mg.", "Take one and a half tablets, not more than three hundred and twenty five milligram."),
    ("en", "Eat before 9 pm, and do not walk 10,000 steps after that.", "Eat before nine p.m. and do not walk 10000 steps after that."),
    ("te", "ఉదయం 7:45 కి ఖాళీ కడుపుతో రండి.", "ఉదయం 7 గంటల 45 నిమిషాలకు ఖాళీ కడుపుతో రండి."),
    ("en", "Come at 3 pm, or call 040-2345 6789.", "Come at three p.m. Or call zero four zero two three four five six seven eight nine."),
    ("en", "Your platelets are 150,000.", "Your platelets are one lakh fifty thousand."),
    ("en", "Take 1½ tablets and ¼ spoon.", "Take 1.5 tablets and 0.25 spoon."),
])
def test_awkward_numbers_are_spoken_and_heard_well(language, text, heard):
    assert not misspoken(aloud(text, VOICES[Language(language)]), heard)


@pytest.mark.parametrize("text, heard", [
    ("Take ½ a tablet.", "Take a tablet."),  # what the voices really did
    ("జ్వరం ఉంటే ½ మాత్ర వేసుకోండి.", "జ్వరం ఉంటే మాత్ర వేసుకోండి."),
    ("Take 2 in the morning and 2 at night.", "Take 2 in the morning and at night."),
    ("Take it at 8 am.", "Take it at 8 pm."),
    ("Take it before food.", "Take it after food."),
    ("Not more than 325 mg.", "Not more than three hundred and fifty two milligram."),
    ("Take it in the morning, not at night.", "Take it at night, not in the morning."),
])
def test_a_voice_that_says_it_wrongly_is_noticed(text, heard):
    assert misspoken(text, heard)


def test_a_dose_pattern_is_spoken_as_times_of_day():
    english, telugu = VOICES[Language.ENGLISH], VOICES[Language.TELUGU]
    assert aloud("Take it 1-0-½ for 5 days.", english) == "Take it 1 in the morning, half at night for 5 days."
    assert aloud("1-1-1-1", english) == "1 in the morning, 1 in the afternoon, 1 in the evening, 1 at night"
    assert aloud("½-0-½", VOICES[Language.HINDI]) == "सुबह आधी और रात को आधी"  # not "आधी रात", midnight
    assert aloud("1-0-1", telugu) == "ఉదయం 1, రాత్రి 1"
    for same in ("BP 150/90", "2-3 days", "28-12-2026", "11/2/2026", "0-0-0", "No.", "98480-12345"):
        assert aloud(same, english) == same


@pytest.mark.parametrize("said, answer", [
    ("Skip tonight's dose, then go back to the usual one tomorrow morning.", "ఈరోజు రాత్రి డోస్ వదలండి, ఆ తర్వాత రేపు ఉదయం మామూలు దానికి తిరిగి వెళ్ళండి."),
    ("Take it before breakfast, not after.", "नाश्ते से पहले इसे लें, बाद में नहीं।"),
    ("Come at 8:30 am.", "सुबह साढ़े आठ बजे आइए।"),
    ("Call 98480 12345.", "9848012345 కి ఫోన్ చేయండి."),
    ("tablet Dolo 650 1 in the morning, 1 at night for 3 days.", "ఉదయం 1 మాత్ర Dolo 650, రాత్రి 1 మాత్ర 3 రోజుల పాటు."),
    ("½ tablet at bedtime", "పడుకునే ముందు ½ మాత్ర వేసుకోండి."),
    ("½ tablet at bedtime", "Take half a tablet before going to sleep."),
    ("Take it at bedtime.", "सोने से पहले लीजिए।"),
    ("2 వేసుకోను, రాత్రి 9:00కి ఒకటే వేసుకుంటా.", "I will not take 2, I will take only 1 at 9:00 at night."),
    ("Take only 2 tablets.", "రెండే మాత్రలు వేసుకోండి."),
    ("Only for 3 days.", "మూడే రోజులు."),
    ("Come at 9 at night.", "రాత్రి తొమ్మిదింటికి రండి."),
    ("Come at 10 in the morning.", "ఉదయం పదికి రండి."),
    ("Not more than five hundred and fifty mg.", "550 mg కంటే ఎక్కువ వద్దు."),
    ("Take half a tablet every morning for one week.", "एक हफ़्ते तक हर सुबह आधी गोली लीजिए।"),
    ("Come back after a month.", "నెల తర్వాత మళ్ళీ రండి."),
    ("Wait for an hour.", "ஒரு மணி நேரம் காத்திருங்கள்."),
    ("Come at 8 in the morning.", "ఉదయం 8 గంటలకు రండి."),
    ("My daughter is four years old.", "మా పాపకి నాలుగేళ్లు."),
    ("Ask them to come.", "వారిని రమ్మనండి."),
    ("Skip one dose and start again the day after tomorrow.", "एक डोज़ छोड़ दें और परसों से फिर से शुरू करें।"),
    ("You can eat rice, but less than before.", "आप चावल खा सकते हैं, लेकिन पहले से कम।"),
    ("Check your sugar 2 hours after lunch.", "दोपहर के खाने के 2 घंटे बाद शुगर चेक करें।"),
])
def test_a_right_translation_gives_no_false_alarm(said, answer):
    assert not differs(said, answer)


@pytest.mark.parametrize("said, answer", [
    ("14 units in the morning, 8 at night.", "ఉదయం 8 యూనిట్లు, రాత్రి 14."),
    ("Take it before food.", "భోజనం తర్వాత వేసుకోండి."),
    ("Come at 8:30 am.", "सुबह साढ़े नौ बजे आइए।"),
    ("Not more than five hundred and fifty mg.", "500 mg కంటే ఎక్కువ వద్దు."),
    ("Call 98480 12345.", "9848012354 కి ఫోన్ చేయండి."),
    ("Take ½ tablet.", "మాత్ర వేసుకోండి."),
    ("Come at 9:30 at night.", "రాత్రి 9:00కి రండి."),
    ("Take only 3 tablets.", "రెండే మాత్రలు వేసుకోండి."),
    ("Take half a tablet every morning for one week.", "हर सुबह आधा टैबलेट लीजिए।"),
    ("Take one tablet a day for a month.", "రోజూ ఒక మాత్ర వేసుకోండి."),
    ("Do not eat for an hour.", "சாப்பிட வேண்டாம்."),
    ("Take it for one week.", "నెల రోజులు వేసుకోండి."),
    ("Take it before lunch.", "दोपहर के खाने के बाद लीजिए।"),
    ("Take it after lunch.", "शाम के खाने के बाद लीजिए।"),
    ("Should I wait till tomorrow? My heart is beating very fast and I nearly fainted.", "क्या मैं कल तक इंतज़ार करूँ?"),
])
def test_a_wrong_translation_is_still_noticed(said, answer):
    assert differs(said, answer)


# ---------- A doctor's shorthand ----------


@pytest.mark.parametrize("short, words", [
    ("Tab Dolo 1-0-1 x 3 days.", "tablet Dolo 1 in the morning, 1 at night for 3 days."),
    ("BD after food", "twice a day after food"),
    ("Tab. Crocin 500 mg SOS only, max TDS", "tablet Crocin 500 mg only if needed, max 3 times a day"),
    ("OD x 5/7, HS", "once a day for 5 days, at bedtime"),
])
def test_shorthand_is_written_out(short, words):
    assert written_out(short) == words


def test_ordinary_words_are_left_alone():
    for same in ("Your BP is 150/90.", "I had a tablet.", "No table salt. Cape gooseberries are fine.", "He was odd.", "BD అన్నం తర్వాత", "Do it 2-3 days."):
        assert written_out(same) == same


def test_the_patient_never_gets_shorthand(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.replies["Telugu"] = "భోజనం తర్వాత రోజుకి 2 సార్లు."
    site.replies["English"] = "Twice a day after food."
    ready = draft(site, question, text="BD after food").json()
    assert ready["said"] == "BD after food" and not ready["differs"]
    assert site.passed_on[-2]["said"] == "twice a day after food"
    site.post("/api/doctor/send", json={"doctor": DOCTOR, "question": question, "draft": ready["draft"]})
    assert inbox(site).json()["questions"][0]["answer"] == "twice a day after food"  # she may read English herself


# ---------- A check that hangs ----------


def test_nobody_waits_long_for_a_check(site, answered, monkeypatch):
    import asyncio

    async def hangs(*_, **__):
        await asyncio.sleep(60)

    link, question = answered
    monkeypatch.setattr(sarvam, "CHECK_SECONDS", 0.05)
    monkeypatch.setattr(sarvam.Sarvam, "listen", hangs)
    clips, errors = hear(site, link, question)
    assert len(clips) == 3 and not errors
    monkeypatch.setattr(sarvam.Sarvam, "_decide", hangs)
    assert ask(site, link, text="noppi taggaledu").status_code == 200
    assert draft(site, question).json()["meaning"] == "unchecked"


# ---------- Telugu and Hindi typed in English letters ----------


def typed_in(site, language, written, asking=0.03):
    site.sure.update(words={language: 0.95, "en": 0.05}, asking=asking)
    site.written = written


def test_the_doctor_sees_what_was_typed_and_the_check_reads_telugu(site):
    typed_in(site, "te", "రెండు మాత్రలు వేసుకోవచ్చు", asking=0.95)
    site.replies["English"] = "Can I take 2 tablets?"
    link = add(site).json()["link"]
    assert ask(site, link, text="rendu matralu vesukovacha").json()["said"] == "rendu matralu vesukovacha"
    card = inbox(site).json()["questions"][0]
    assert card["said"] == "rendu matralu vesukovacha" and card["shown"] == "Can I take 2 tablets?" and not card["said_differs"]
    # The long vowel that makes it a question is lost, so the question mark has to stay.
    assert site.passed_on[-1]["said"] == "రెండు మాత్రలు వేసుకోవచ్చు?"
    assert "rendu matralu vesukovacha" in site.passed_on[-1].values()


@pytest.mark.parametrize("typed, written, read", [
    ("mathirai sapidalam", "மாத்திரை சாப்பிடலாம்", "மாத்திரை சாப்பிடலாம்"),  # you can take it
    ("mathirai sapidalama", "மாத்திரை சாப்பிடலாம்", "மாத்திரை சாப்பிடலாம்?"),  # can I take it?
])  # fmt: skip
def test_a_tamil_permission_does_not_become_a_question(site, typed, written, read):
    typed_in(site, "ta", written, asking=0.95)
    site.replies["English"] = "About the tablet"
    assert ask(site, add(site).json()["link"], language="ta", text=typed).status_code == 200
    inbox(site)
    assert site.passed_on[-1]["said"] == read


def test_the_translator_is_told_what_the_typed_words_are():
    """Without this it believed the machine's spelling, and "can I take it?" became "sublingual"."""
    assert '"the_same_as_typed_in_english_letters"' in (sarvam.config.ROOT / "prompts" / "pass_on.md").read_text("utf-8")


def test_what_a_patient_understood_may_be_typed_that_way_too(site, answered):
    link, question = answered
    typed_in(site, "te", "పాలతో వద్దు, 2 గంటలు ఆగాలి")
    site.replies["English"] = "Not with milk, wait 3 hours"
    assert site.post("/api/ask/back", data={"to": link, "question": question, "text": "paalatho vaddu, 2 gantalu aagali"}).status_code == 200
    card = inbox(site).json()["questions"][0]
    assert card["back"] == "paalatho vaddu, 2 gantalu aagali" and card["back_differs"]


@pytest.mark.parametrize("words", [
    {"te": 0.51, "hi": 0.13, "ta": 0.15, "en": 0.01, "other": 0.2},
    {"te": 0.07, "ta": 0.85, "en": 0.01, "other": 0.07},  # "udayam sagam" looks like Tamil
])
def test_few_words_count_as_what_the_patient_speaks(site, words):
    site.sure.update(words=words)
    site.written = "రేపు రాను"
    ask(site, add(site).json()["link"], text="repu ranu")
    inbox(site)
    assert site.passed_on[-1]["said"] == "రేపు రాను"


@pytest.mark.parametrize("typed, written, right", [
    ("paalatho vesukonu, repu vastanu", "పాలతో వేసుకొను, రేపు వస్తాను", "పాలతో వేసుకోను, రేపు వస్తాను"),
    ("avunu, paalu taganu.", "అవును, పాలు తాగును.", "అవును, పాలు తాగను."),
    ("tablet aapanu", "టాబ్లెట్", ""),  # "I will not stop" was lost
    ("ee roju tala noppi ga undi", "ఈ రోజు తల నొప్పిగా ఉంది", "ఈ రోజు తల నొప్పిగా ఉంది"),
    ("mandu konukkovala", "మందు కొనుక్కోవాలా", "మందు కొనుక్కోవాలా"),
    ("kal nahi aa sakta", "कल नहीं आ सकता", "कल नहीं आ सकता"),
])
def test_will_not_does_not_become_will(typed, written, right):
    assert mended(typed, written) == right


def test_a_typed_word_with_two_meanings_is_marked(site):
    for typed in ("doctor daggariki vellanu", "paalu taganu.", "nenu tinanu", "tablet aapanu"):
        assert two_meanings(typed, "తెలుగు")
    for typed in ("repu vastanu", "tablet vesukunnanu", "marchipoyanu", "repu ranu", "vesukonu", "avunu"):
        assert not two_meanings(typed, "తెలుగు")
    assert not two_meanings("main khana lagwanu", "मैं")
    typed_in(site, "te", "డాక్టర్ దగ్గరికి వెళ్ళాను")
    ask(site, add(site).json()["link"], text="doctor daggariki vellanu")
    assert inbox(site).json()["questions"][0]["said_unsure"]


def test_a_translation_is_compared_with_what_was_typed_too(site):
    link = add(site).json()["link"]
    typed_in(site, "te", "పాలు వేసుకుంటా")
    site.sure["same"] = 0.97
    site.unsure_of = "paalu voddu"  # the wrong letters and the translation agree with each other
    ask(site, link, text="paalu voddu")
    assert inbox(site).json()["questions"][0]["said_unsure"]


def test_words_that_nobody_translated_are_marked(site):
    link = add(site).json()["link"]
    site.replies["English"] = "ranu"
    site.sure["words"] = {"other": 0.7, "te": 0.2, "en": 0.05}
    ask(site, link, text="ranu")
    assert inbox(site).json()["questions"][0]["said_unsure"]
    site.replies["English"] = "BP high"
    site.sure["words"] = {"en": 0.74, "te": 0.05}
    ask(site, link, text="BP high")
    assert not next(card for card in inbox(site).json()["questions"] if card["said"] == "BP high")["said_unsure"]


def test_english_words_stay_english(site):
    site.written = "వాట్ అబౌట్ కాఫీ"
    link = add(site).json()["link"]
    for typed in ("What about coffee?", "Can I take this with milk?", "పాలు ok?"):
        ask(site, link, text=typed)
    inbox(site)
    assert all("వాట్" not in str(sent) for sent in site.passed_on)


@pytest.mark.parametrize("words, written", [
    ({"te": 0.95, "en": 0.05}, ""),  # nothing came back
    ({"te": 0.95, "en": 0.05}, "ఎన్నా సాపidalం"),  # half in one script and half in another
    ({"te": 0.1, "hi": 0.1, "other": 0.75, "en": 0.05}, "నొప్పి"),  # perhaps no words at all
    ({"te": 0.5, "en": 0.3}, "నొప్పి"),  # may be English
    ({"other": 0.95, "en": 0.05}, "నొప్పి"),
    (None, "నొప్పి"),  # Prism gave no answer
])
def test_a_question_is_not_lost_when_its_letters_cannot_be_changed(site, words, written):
    link = add(site).json()["link"]
    site.sure, site.written = ({"words": words, "asking": 0.03} if words else {}), written
    assert ask(site, link, text="noppi taggaledu").json()["said"] == "noppi taggaledu"
    assert inbox(site).json()["questions"][0]["shown"] == "Can I take it with milk?"
    assert site.passed_on[-1]["said"] == "noppi taggaledu"


# ---------- A "yes" or "no" at the start ----------


@pytest.mark.parametrize("said, answer, lost", [
    ("No, please come and see me tomorrow morning.", "రేపు ఉదయం వచ్చి నన్ను చూడండి.", True),  # it happened on Dec 26
    ("No, please come and see me tomorrow morning.", "వద్దు, దయచేసి రేపు ఉదయం వచ్చి నన్ను చూడండి.", False),
    ("No. Come and see me first.", "లేదు. ముందు నన్ను కలవండి.", False),
    ("no please wait until Monday", "सोमवार तक रुकिए।", True),
    ("Yes, but only after food.", "भोजन के बाद ही।", True),
    ("Yes, but only after food.", "जी हाँ, लेकिन सिर्फ़ खाने के बाद।", False),
    ("Yes, you can.", "जी नहीं, आप ले सकते हैं।", True),
    ("No, use water.", "जी नहीं, पानी से लीजिए।", False),
    ("Yes, you can stop.", "வேண்டாம், நிறுத்தலாம்.", True),
    ("వద్దు. ఆపకండి.", "Don't. Do not stop.", False),
    ("వద్దు, రేపు రండి.", "Come tomorrow.", True),
    ("नहीं, कल आइए।", "Come tomorrow.", True),
    # Not an answer of its own, so there is nothing to lose.
    ("No painkiller, please.", "దయచేసి పెయిన్ కిల్లర్ వద్దు.", False),
    ("नहीं लेना है।", "Do not take it.", False),
    ("Nothing to worry about.", "కంగారు పడకండి.", False),
    ("Take it at night.", "రాత్రి వేసుకోండి.", False),
])
def test_a_lost_yes_or_no_is_noticed(said, answer, lost):
    assert lost_yes_or_no(said, answer) is lost


def test_a_lost_no_is_translated_once_more(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.replies["Telugu"] = ["రేపు రండి.", "వద్దు, రేపు రండి."]
    ready = draft(site, question, text="No, please come tomorrow.").json()
    assert (ready["answer"], ready["meaning"]) == ("వద్దు, రేపు రండి.", "same")


def test_a_no_that_stays_lost_is_shown_to_the_doctor(site):
    question = ask(site, add(site).json()["link"]).json()["id"]
    site.replies["Telugu"] = "రేపు రండి."
    ready = draft(site, question, text="No, please come tomorrow.").json()
    assert (ready["answer"], ready["meaning"]) == ("రేపు రండి.", "changed")  # Prism said it was the same


def test_the_translator_never_gets_the_conversation(site):
    """With the question beside it, it once answered that question itself: "No, it is not dangerous. Call 112 now." """
    link = add(site).json()["link"]
    question = ask(site, link).json()["id"]
    answer(site, question)
    site.post("/api/ask/back", data={"to": link, "question": question, "language": "te", "text": "వేసుకోను."})
    inbox(site)
    assert len(site.passed_on) >= 4 and all(set(one) == {"said", "say_it_in"} for one in site.passed_on)
