"""Compare what the patient said with what the helper confirmed.

Plain code makes every decision here. When in doubt the answer is UNCLEAR, never CORRECT.
"""

import re

from .models import Heard, Medicine, Part, Verdict


def _plain(text: str) -> str:
    """Lower-case, with punctuation and extra spaces removed."""
    return " ".join(re.sub(r"[।॥.,!?;:'\"“”‘’()\-–—…]", " ", text.lower()).split())


def quote_is_real(quote: str, transcript: str) -> bool:
    """True if the quoted words appear, as whole words, in the transcript."""
    wanted = _plain(quote)
    return bool(wanted) and f" {wanted} " in f" {_plain(transcript)} "


def _check_part(part: Part, medicine: Medicine, heard: Heard, transcript: str) -> Verdict:
    said = getattr(heard, part.value)
    if said.status == "not_said":
        return Verdict.MISSING
    if said.status != "said" or not quote_is_real(said.quote, transcript):
        return Verdict.UNCLEAR

    if part is Part.TIMES:
        wanted, got = set(medicine.times), set(said.slots)
        if said.per_day is not None and said.per_day != len(wanted):
            return Verdict.WRONG
        if not got:
            # "Twice a day" has the right count, but not when.
            return Verdict.MISSING if said.per_day is not None else Verdict.UNCLEAR
        if got - wanted:
            return Verdict.WRONG
        return Verdict.CORRECT if got == wanted else Verdict.MISSING

    if said.value is None:
        return Verdict.UNCLEAR
    return Verdict.CORRECT if said.value == getattr(medicine, part.value) else Verdict.WRONG


def check(
    medicine: Medicine,
    heard: Heard,
    transcript: str,
    already_correct: set[Part] | None = None,
) -> dict[Part, Verdict]:
    """Give a verdict for each part.

    A part that was correct on an earlier try stays correct if the patient does not
    mention it again. If they now say something else about it, the new answer counts.
    """
    already_correct = already_correct or set()
    verdicts = {}
    for part in medicine.parts():
        verdict = _check_part(part, medicine, heard, transcript)
        if verdict is Verdict.MISSING and part in already_correct:
            if getattr(heard, part.value).status == "not_said":
                verdict = Verdict.CORRECT
        verdicts[part] = verdict
    return verdicts
