"""A medicine's name may be written in another script, but never changed."""

import pytest

from samjhe import names

UNITS = {"mg": "MILLI", "mcg": "MICRO"}


@pytest.mark.parametrize("back", ["Paracetamol", "paracetamal", "Parasitamol"])
def test_same_name_in_another_spelling_is_accepted(back):
    assert names.same_sound("Paracetamol", back)


@pytest.mark.parametrize(
    "printed, back",
    [("Metformin", "Metaformal"), ("Amoxicillin", "Amoxilin"), ("Paracetamol", "Parekocetamol"), ("Dolo", ""), ("", "")],
)
def test_changed_names_are_refused(printed, back):
    assert not names.same_sound(printed, back)


def test_strength_and_codes_are_kept():
    said = names.spoken("Metformin SR 500mg", {"Metformin": "మెట్"}, UNITS)
    assert said == "మెట్ SR 500 MILLI"
    assert names.spoken("Thyro 25 mcg", {}, UNITS) == "Thyro 25 MICRO"
    assert names.words_to_rewrite("Metformin SR 500 mg", UNITS) == ["Metformin"]


def test_only_whole_names_are_swapped():
    said = {"Med A": "X", "Med A Plus": "Y", "A": "Z"}
    assert names.put_in("AI: Med A Plus, Med A, A.", said) == "AI: Y, X, Z."
