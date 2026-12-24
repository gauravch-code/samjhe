import pytest

from samjhe.models import Slot
from samjhe.prescription import Found, clean, make_drafts

PAGE_TEXT = clean("<td>Tab. Example A 500 mg</td> | 1-0-1 | after food | 5 days")
LINE = "Tab. Example A 500 mg 1-0-1 after food 5 days"


def found(**changes):
    facts = dict(
        written=LINE,
        name="Example A 500 mg",
        amount=dict(quote="", value=None),
        unit=dict(quote="Tab.", value="tablet"),
        slots=dict(quote="", value=[]),
        food=dict(quote="after food", value="after"),
        days=dict(quote="5 days", value=5),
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
    wrong = draft(slots=dict(quote="1-0-1", value=["afternoon"]), amount=dict(quote="1-0-1", value=3))
    assert wrong.times == [Slot.MORNING, Slot.NIGHT] and wrong.amount == 1


def test_values_that_are_not_on_the_paper_are_left_blank():
    result = draft(days=dict(quote="7 days", value=7), food=dict(quote="", value="before"))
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
