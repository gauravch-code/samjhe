import pytest

from samjhe.models import Slot
from samjhe.prescription import Found, clean, make_drafts

PAGE_TEXT = clean("<td>Tab. Example A 500 mg</td> | 1-0-1 | after food | 5 days")
LINE = "Tab. Example A 500 mg 1-0-1 after food 5 days"


def found(**changes):
    facts = dict(
        written=LINE,
        name="Example A 500 mg",
        amount_quote="", amount=None,
        unit_quote="Tab.", unit="tablet",
        slots_quote="", slots=[],
        food_quote="after food", food="after",
        days_quote="5 days", days=5,
        as_needed=False,
    )
    return {**facts, **changes}


def draft(page=PAGE_TEXT, **changes):
    return make_drafts([Found(**found(**changes))], page)[0][0]


def test_facts_on_the_paper_are_copied():
    result = draft()
    assert (result.amount, result.unit, result.food, result.days) == (1, "tablet", "after", 5)
    assert result.times == [Slot.MORNING, Slot.NIGHT]


def test_code_overrules_the_model_on_dose_patterns():
    wrong = draft(slots_quote="1-0-1", slots=["afternoon"], amount_quote="1-0-1", amount=3)
    assert wrong.times == [Slot.MORNING, Slot.NIGHT] and wrong.amount == 1


def test_values_that_are_not_on_the_paper_are_left_blank():
    result = draft(days_quote="7 days", days=7, food_quote="", food="before")
    assert result.days is None and result.food is None


def test_left_out_medicines_are_counted_so_the_helper_is_told():
    entries = [Found(**found()), Found(**found(name="Invented B"))]
    drafts, left_out = make_drafts(entries, PAGE_TEXT)
    assert len(drafts) == 1 and left_out == 1


@pytest.mark.parametrize(
    "pattern, amount, times",
    [
        ("1-1-1", 1, ["morning", "afternoon", "night"]),
        ("0 - 0 - 2", 2, ["night"]),
        ("½-0-½", 0.5, ["morning", "night"]),
        ("1.5-0-1.5", 1.5, ["morning", "night"]),
        ("1½-0-1½", 1.5, ["morning", "night"]),
        ("1-0-1-0", 1, ["morning", "evening"]),
        ("1-0-2", None, ["morning", "night"]),
        ("12-05-2026", None, []),
    ],
)
def test_dose_patterns(pattern, amount, times):
    line = f"Tab. Example A 500 mg {pattern}"
    result = draft(page=line, written=line)
    assert result.amount == amount and result.times == times


def test_changing_dose_and_as_needed_warn_the_helper():
    line = "Tab. Example A 500 mg 1-0-2"
    assert draft(page=line, written=line).in_person == "varies"
    assert draft(as_needed=True).times == [] and draft(as_needed=True).in_person == "as_needed"


def test_long_names_are_never_cut():
    name = "Example A 500 mg " + "with clavulanate " * 5
    assert draft(page=f"{name} 5 days", name=name, written="").name == name.strip()


def test_a_strength_is_never_taken_for_an_amount():
    page = "4) Cap Example B 20 mg empty stomach\n5) Tab Example C 650 SOS"
    b = draft(page, written="4) Cap Example B 20 mg empty stomach", name="Cap Example B 20 mg", amount_quote="20 mg", amount=20, unit_quote="Cap", unit="capsule")
    assert b.amount is None and b.unit == "capsule"
    # The model added "mg" to the name, so the line itself is shown instead of dropping the medicine.
    c = draft(page, written="5) Tab Example C 650 SOS", name="Tab Example C 650 mg", amount_quote="650", amount=650, unit_quote="Tab", as_needed=True)
    assert c.amount is None and c.name == "Tab Example C 650 SOS" and c.in_person == "as_needed"
    syrup = draft("Syp Example D 10 ml", written="Syp Example D 10 ml", name="Syp Example D 10 ml", amount_quote="10 ml", amount=10, unit_quote="10 ml", unit="ml")
    assert (syrup.amount, syrup.unit) == (10, "ml")


def test_a_unit_must_match_the_word_on_the_paper():
    line = "Eye drops Example F 2 drops 4 times a day"
    result = draft(line, written=line, name="Example F", amount_quote="2", amount=2, unit_quote="2 drops", unit="ml")
    assert result.unit == "drop" and result.amount == 2


def test_times_in_plain_words_are_read_even_if_the_model_missed_them():
    line = "Tab Example D 1/2 tablet morning and night after food"
    assert draft(line, written=line, name="Example D").times == [Slot.MORNING, Slot.NIGHT]
