import pytest

from samjhe import speech_en, speech_hi, speech_ta, speech_te
from samjhe.check import SLOT_WORDS, check, only_spoken_times, quote_is_real, words_in_order
from samjhe.models import Heard, Medicine, Part, Verdict

SAID = "रात को एक गोली खाने के बाद पाँच दिन"


def medicine(**changes):
    facts = dict(name="Test A", amount=1, unit="tablet", times=["night"], food="after", days=5)
    return Medicine(**{**facts, **changes})


def heard(**changes):
    facts = dict(
        amount=dict(status="said", value=1, quote="एक गोली"),
        times=dict(status="said", slots=["night"], per_day=None, quote="रात को"),
        food=dict(status="said", value="after", quote="खाने के बाद"),
        days=dict(status="said", value=5, quote="पाँच दिन"),
        needs_help=False,
    )
    for part, change in changes.items():
        facts[part] = {**facts[part], **change}
    return Heard(**facts)


def test_everything_right():
    assert set(check(medicine(), heard(), SAID).values()) == {Verdict.CORRECT}


@pytest.mark.parametrize(
    "part, change",
    [
        ("amount", dict(value=2)),
        ("times", dict(slots=["morning"])),
        ("times", dict(slots=["morning", "night"])),
        ("times", dict(slots=["night"], per_day=2)),
        ("times", dict(slots=[], per_day=2)),
        ("food", dict(value="before")),
        ("days", dict(value=7)),
    ],
)
def test_wrong_answers_are_caught(part, change):
    said = SAID + " सुबह"
    assert check(medicine(), heard(**{part: change}), said)[Part(part)] is Verdict.WRONG


def test_half_of_the_times_is_missing_not_correct():
    both = medicine(times=["morning", "night"])
    assert check(both, heard(), SAID)[Part.TIMES] is Verdict.MISSING


def test_right_count_without_when_is_not_correct():
    result = check(medicine(), heard(times=dict(slots=[], per_day=1)), SAID)
    assert result[Part.TIMES] is Verdict.MISSING


@pytest.mark.parametrize("part", ["amount", "food", "days"])
def test_unclear_missing_value_and_invented_quote_are_never_correct(part):
    for change in (dict(status="unclear"), dict(value=None), dict(quote="तीन बार"), dict(quote="")):
        assert check(medicine(), heard(**{part: change}), SAID)[Part(part)] is Verdict.UNCLEAR


def test_quote_must_match_whole_words():
    assert quote_is_real("एक गोली", "बस, एक गोली।")
    assert not quote_is_real("1 दिन", "11 दिन")


def test_rules_left_blank_are_not_checked():
    assert medicine(food=None, days=None).parts() == [Part.AMOUNT, Part.TIMES]


def test_earlier_correct_answer_is_kept_until_contradicted():
    silent = heard(amount=dict(status="not_said", value=None, quote=""))
    assert check(medicine(), silent, SAID, {Part.AMOUNT})[Part.AMOUNT] is Verdict.CORRECT
    assert check(medicine(), silent, SAID)[Part.AMOUNT] is Verdict.MISSING
    changed = heard(amount=dict(value=2))
    assert check(medicine(), changed, SAID, {Part.AMOUNT})[Part.AMOUNT] is Verdict.WRONG
    unsure = heard(amount=dict(status="unclear"))
    assert check(medicine(), unsure, SAID, {Part.AMOUNT})[Part.AMOUNT] is Verdict.UNCLEAR


def test_script_states_only_confirmed_facts():
    text = speech_hi.explain(medicine(food=None, days=None))
    assert "एक गोली" in text and "रात को" in text
    assert "खाना" not in text and "दिन तक" not in text


def test_repair_mentions_only_what_was_missed():
    said = heard(days=dict(value=7))
    text = speech_hi.repair(medicine(), check(medicine(), said, SAID), said)
    assert "सात दिन" in text and "पाँच दिन तक" in text
    assert "गोली" not in text and "रात" not in text


@pytest.mark.parametrize("bad", [dict(times=[]), dict(amount=0), dict(name="  "), dict(days=0)])
def test_incomplete_medicine_is_refused(bad):
    with pytest.raises(ValueError):
        medicine(**bad)


@pytest.mark.parametrize("said", ["दिन में एक बार", "once a day", "రోజుకు ఒకసారి", "ஒரு நாளைக்கு ஒரு முறை"])
def test_a_time_the_patient_never_said_does_not_count(said):
    invented = heard(times=dict(status="said", slots=["night"], per_day=1, quote=said))
    assert check(medicine(), invented, said)[Part.TIMES] is Verdict.MISSING
    assert only_spoken_times(invented, said).times.slots == []


@pytest.mark.parametrize("words", [speech_hi, speech_en, speech_te, speech_ta])
def test_the_apps_own_words_for_each_time_are_recognised(words):
    for slot in SLOT_WORDS:
        said = words.times([slot])
        answer = heard(times=dict(status="said", slots=list(SLOT_WORDS), per_day=None, quote=said))
        assert only_spoken_times(answer, said).times.slots == [slot]


def test_an_unknown_word_for_an_extra_time_is_never_correct():
    answer = heard(times=dict(status="said", slots=["evening", "night"], per_day=None, quote="गोधूलि और रात को"))
    assert check(medicine(), answer, SAID + " गोधूलि और रात को")[Part.TIMES] is Verdict.UNCLEAR


def test_times_may_be_quoted_without_the_words_between_them():
    said = "One tablet in the morning and one at night"
    assert words_in_order("morning, night", said)
    assert not words_in_order("night, morning", said)
    assert not words_in_order("morning, evening", said)
    assert not words_in_order("", said)
