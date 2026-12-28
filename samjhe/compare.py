"""Which words of the doctor's answer and of the patient's reply to look at, because they may not match.

A chat model points at them. This code throws away every word that is not really there. Nothing here says
that a patient understood: with nothing to point at, the doctor's page looks as it always did.
"""

from pydantic import BaseModel

MOST = 4  # with more marks than this, nothing stands out any more


class ToCheck(BaseModel):
    doctor: str = ""  # words of the answer, exactly as they stand there
    patient: str = ""  # words of the reply. Empty if the patient left it out.


def _there(quote: str, text: str) -> str:
    """The quote as it stands in the text, or nothing. Models change capitals and add a full stop."""
    quote = quote.strip().strip(".,;:!।\"“”'").strip()
    at = text.casefold().find(quote.casefold()) if quote else -1
    if at < 0 or len(text.casefold()) != len(text):
        return ""
    return text[at : at + len(quote)]


def _plain(text: str) -> str:
    return " ".join(word.strip(".,;:!?।").casefold() for word in text.split())


def to_check(answer: str, back: str, parts: list[tuple[str, str, str]]) -> list[ToCheck]:
    """`parts` are the words of the doctor, those of the patient, and "same", "different" or "missing"."""
    found: list[ToCheck] = []
    for doctor, patient, match in parts:
        doctor, patient = _there(doctor, answer), _there(patient, back)
        if match == "different" and patient and _plain(doctor) != _plain(patient):
            one = ToCheck(doctor=doctor, patient=patient)
        elif match == "missing" and doctor and _plain(doctor) not in _plain(back):
            one = ToCheck(doctor=doctor)
        else:
            continue
        if one not in found:
            found.append(one)
    return sorted(found, key=lambda one: not one.patient)[:MOST]
