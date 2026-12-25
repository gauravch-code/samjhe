import pytest

from samjhe import speech_en, speech_hi, speech_ta, speech_te
from samjhe.check import SLOT_WORDS, check, days_said, food_said, numbers_said, only_spoken_times, quote_is_real, words_in_order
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


def test_different_amounts_at_different_times_are_never_correct():
    assert check(medicine(), heard(amount=dict(each=[1, 1])), SAID)[Part.AMOUNT] is Verdict.CORRECT
    assert check(medicine(), heard(amount=dict(each=[1, 2])), SAID)[Part.AMOUNT] is Verdict.UNCLEAR


@pytest.mark.parametrize(
    "said, numbers",
    [
        ("2 गोली सुबह और 1 शाम को खाने के बाद 3 दिन।", {2, 1}),
        ("2 మాత్రలు పొద్దున, ఒకటి సాయంత్రం, మూడు రోజులు", {2, 1}),
        ("One and a half tablets at 8 PM for five days", {1.5}),
        ("650 mg वाली एक गोली, दिन में 2 बार, रात 9 बजे, एक हफ़्ते तक", {1}),
        ("डेढ़ गोली", {1.5}),
        ("half a tablet, 1.5 ml", {0.5, 1.5}),
        ("1/2 tablet, .5 ml, 1½ and 1 1/2 capsules", {0.5, 1.5}),
        ("60,000 units, 1,50,000 more", {60000, 150000}),
        ("five hundred, twenty one, पाँच सौ", {500, 21}),
        ("150 x10³/µL", {150, 10}),
        ("120/80", {120, 80}),
    ],
)
def test_numbers_that_could_be_amounts(said, numbers):
    assert numbers_said(said) == numbers


def test_a_second_amount_the_model_left_out_is_never_correct():
    said = "रात को एक गोली खाने के बाद पाँच दिन, और सुबह दो"
    assert check(medicine(), heard(), said)[Part.AMOUNT] is Verdict.UNCLEAR


def test_a_second_time_the_model_left_out_is_never_correct():
    said = "रात को एक गोली खाने के बाद पाँच दिन, और एक सुबह"
    assert check(medicine(), heard(), said)[Part.TIMES] is Verdict.UNCLEAR


def test_dinner_fits_an_evening_medicine():
    said = "one tablet every evening before dinner"
    times = dict(status="said", slots=["evening"], per_day=None, quote="every evening")
    assert check(medicine(times=["evening"]), heard(times=times), said)[Part.TIMES] is Verdict.CORRECT


@pytest.mark.parametrize(
    "said, foods",
    [
        ("తినడానికి ముందా తర్వాత గుర్తులేదు", {"before", "after"}),
        ("before food or after food, I don't remember", {"before", "after"}),
        ("after my dinner, before I go to sleep", {"after"}),
        ("खाने के बाद, सोने से पहले", {"after"}),
        ("भोजन के साथ, afternoon", set()),
    ],
)
def test_words_about_food(said, foods):
    assert food_said(said) == foods


def test_both_before_and_after_food_is_never_correct():
    said = SAID + ", या खाने से पहले"
    assert check(medicine(), heard(), said)[Part.FOOD] is Verdict.UNCLEAR


def test_two_different_lengths_are_never_correct():
    assert days_said("two weeks, or 10 days") == {14, 10}
    assert check(medicine(), heard(), SAID + " या छह दिन")[Part.DAYS] is Verdict.UNCLEAR


@pytest.mark.parametrize("said, number", [("साढ़े सात मिलीलीटर", 7.5), ("साढ़े 7 मिलीलीटर", 7.5), ("सवा दो गोली", 2.25), ("पौने दो गोली", 1.75)])
def test_hindi_halves_and_quarters_are_not_heard_as_whole_numbers(said, number):
    """"सवा दो" is two and a quarter. Hearing only "दो" would pass a wrong amount."""
    assert numbers_said(said) == {number}
