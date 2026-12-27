"""Reasons: "because of your kidneys" must not become "because you have a kidney"."""

import pytest

from samjhe.changes import without_extra_no
from samjhe.languages import Language
from samjhe.reasons import BECAUSE_OF, broken_reason, lost_reason, reason_first, said_once_why
from samjhe.sarvam import _the_other_one

SAID = "Do not take ibuprofen, because of your kidneys."
EN, HI = Language.ENGLISH, Language.HINDI


def test_every_language_has_its_word():
    assert set(BECAUSE_OF) == set(Language) - {EN}


@pytest.mark.parametrize(
    "said, given",
    [
        (SAID + " Take one tablet after food", "Because of your kidneys, do not take ibuprofen. Take one tablet after food"),
        ("Stop aspirin for 5 days due to the operation.", "Because of the operation, stop aspirin for 5 days."),
        ("No, do not take it because of your stomach ulcer.", "No, because of your stomach ulcer, do not take it."),
        # Something else may be in these, so they stay as they are.
        ("Take it because of the fever and come on Monday.", None),
        ("Do not take it because of your kidneys, only paracetamol.", None),
        ("Rest because of fever 3 days", None),
        ("Take paracetamol, but do not take ibuprofen because of your kidneys.", None),
        ("Take paracetamol and stop ibuprofen because of your kidneys.", None),
        ("Do not take it because of your age or because of the fever.", None),
        ("Take it because you have fever.", None),
    ],
)
def test_the_reason_comes_first(said, given):
    assert reason_first(said, EN, HI) == (given or said)
    assert reason_first(said, EN, EN) == said and reason_first(said, HI, Language.TELUGU) == said


@pytest.mark.parametrize(
    "code, answer",
    [
        ("hi", "आइबुप्रोफेन न लें, क्योंकि आपकी किडनी है।"),
        ("pa", "ਆਈਬਿਊਪ੍ਰੋਫੈਨ ਨਾ ਲਓ, ਕਿਉਂਕਿ ਤੁਹਾਡੇ ਗੁਰਦੇ ਹਨ।"),
        ("ta", "இப்யூப்ரோஃபனை எடுத்துக்கொள்ளாதீர்கள், ஏனென்றால் உங்கள் சிறுநீரகங்கள்."),
        ("mr", "आयबुप्रोफेन घेऊ नका, कारण तुमच्या किडनीला."),
        ("bn", "কালকে না খেয়ে আসুন, কারণ রক্ত পরীক্ষা."),
    ],
)
def test_a_broken_reason_is_seen(code, answer):
    assert broken_reason(SAID, answer, EN, Language(code))
    assert said_once_why(SAID, answer, EN, Language(code)) == answer  # nothing to repair here, so nothing is cut
    assert not broken_reason("Do not take it because you have fever", answer, EN, Language(code))


@pytest.mark.parametrize(
    "code, answer, better",
    [
        ("pa", "ਸਿਰਫ਼ ਅੱਧੀ ਗੋਲੀ ਲਓ ਕਿਉਂਕਿ ਤੁਹਾਡੀ ਉਮਰ ਕਰਕੇ।", "ਸਿਰਫ਼ ਅੱਧੀ ਗੋਲੀ ਲਓ ਤੁਹਾਡੀ ਉਮਰ ਕਰਕੇ।"),
        ("hi", "इसे मत लीजिए, क्योंकि आपकी किडनी की वजह से.", "इसे मत लीजिए, आपकी किडनी की वजह से."),
        ("mr", "औषध घेऊ नका कारण तुमच्या अल्सरमुळे.", "औषध घेऊ नका तुमच्या अल्सरमुळे."),
        ("te", "మీ కిడ్నీల వల్ల వేసుకోకండి.", "మీ కిడ్నీల వల్ల వేసుకోకండి."),
        ("bn", "আপনার বয়সের কারণে অর্ধেক খান।", "আপনার বয়সের কারণে অর্ধেক খান।"),
    ],
)
def test_because_is_said_once(code, answer, better):
    assert said_once_why(SAID, answer, EN, Language(code)) == better
    assert not broken_reason(SAID, better, EN, Language(code))


def test_a_reason_that_is_gone_is_seen():
    heat = "Drink more water because of the heat."
    assert lost_reason(heat, "ఎక్కువ నీరు తాగండి.", EN, Language.TELUGU)
    assert not lost_reason(heat, "వేడి వల్ల ఎక్కువ నీరు తాగండి.", EN, Language.TELUGU)
    assert not lost_reason("Drink more water.", "ఎక్కువ నీరు తాగండి.", EN, Language.TELUGU)


@pytest.mark.parametrize(
    "said, code, answer, better",
    [
        ("Rest for 3 days and drink water.", "bn", "না, ৩ দিন বিশ্রাম নিন এবং জল খান।", "৩ দিন বিশ্রাম নিন এবং জল খান।"),
        ("Rest for 3 days.", "hi", "नहीं, 3 दिन आराम कीजिए।", "3 दिन आराम कीजिए।"),
        ("Rest for 3 days.", "te", "వద్దు, 3 రోజులు విశ్రాంతి తీసుకోండి.", "3 రోజులు విశ్రాంతి తీసుకోండి."),
        # A "no" that the doctor said, or may have meant, stays.
        ("No, rest for 3 days.", "bn", "না, ৩ দিন বিশ্রাম নিন।", None),
        ("Do not take it.", "bn", "না, এটা খাবেন না।", None),
        ("You must not take it.", "hi", "नहीं, इसे मत लीजिए।", None),
        ("Come tomorrow without eating.", "bn", "কালকে না খেয়ে আসুন।", None),
        ("Of course, take it.", "hi", "हाँ, ज़रूर लीजिए।", None),
    ],
)
def test_nobody_hears_a_no_that_was_not_said(said, code, answer, better):
    assert without_extra_no(said, answer, "en", code) == (better or answer)


def test_come_tomorrow_in_marathi_is_not_hindi():
    assert _the_other_one("उद्या नाश्ता न करता या, रक्त तपासणीमुळे.", Language.MARATHI) <= 0
    assert _the_other_one("रात को खाने के बाद एक गोली लीजिए", Language.MARATHI) > 0
