"""Compare what the patient said with what the helper confirmed.

Plain code makes every decision here. When in doubt the answer is UNCLEAR, never CORRECT.
"""

import re

from .models import Heard, Medicine, Part, Slot, Verdict

# Beginnings of the words people use for each time of day, in every language the app speaks.
SLOT_WORDS = {
    Slot.MORNING: "सुबह सवेरे सबेरे नाश्त मॉर्निंग morning breakfast ఉదయ పొద్దున మార్నింగ్ టిఫిన్ காலை மார்னிங்",
    Slot.AFTERNOON: "दोपहर दुपहर लंच आफ्टरनून afternoon noon lunch మధ్యాహ్న లంచ్ மதிய மத்தியான லஞ்ச்",
    Slot.EVENING: "शाम इवनिंग evening సాయంత్ర సాయంకాల ఈవెనింగ్ மாலை சாயந்த சாயங்கால ஈவினிங்",
    Slot.NIGHT: "रात नाइट सोने सोते डिनर night bed sleep dinner రాత్రి నైట్ పడుకు డిన్నర్ "
    "இரவ இரவி ராத்திரி நைட் தூங்க படுக்க டின்னர்",
}


def _plain(text: str) -> str:
    """Lower-case, with punctuation and extra spaces removed."""
    return " ".join(re.sub(r"[।॥.,!?;:'\"“”‘’()\-–—…]", " ", text.lower()).split())


def quote_is_real(quote: str, transcript: str) -> bool:
    """True if the quoted words appear, as whole words, in the transcript."""
    wanted = _plain(quote)
    return bool(wanted) and f" {wanted} " in f" {_plain(transcript)} "


def words_in_order(quote: str, transcript: str) -> bool:
    """True if every quoted word was said, in the same order, even with other words between them.

    "One in the morning and one at night" may be quoted as "morning, night". This is enough for
    times only, because `only_spoken_times` also looks for each time of day by itself.
    """
    wanted, words = _plain(quote).split(), iter(_plain(transcript).split())
    return bool(wanted) and all(word in words for word in wanted)


def only_spoken_times(heard: Heard, transcript: str) -> Heard:
    """Drop any time of day the patient has no word for.

    The model once turned "once a day" into "morning". If the prescription says morning,
    that would wrongly count as correct, so plain code looks for the word itself.
    """
    words = _plain(transcript).split()

    def spoken(slot: Slot) -> bool:
        return any(word.startswith(start) for word in words for start in SLOT_WORDS[slot].split())

    slots = [slot for slot in heard.times.slots if spoken(slot)]
    return heard.model_copy(update={"times": heard.times.model_copy(update={"slots": slots})})


def _check_part(part: Part, medicine: Medicine, heard: Heard, transcript: str) -> Verdict:
    said = getattr(heard, part.value)
    if said.status == "not_said":
        return Verdict.MISSING
    really_said = words_in_order if part is Part.TIMES else quote_is_real
    if said.status != "said" or not really_said(said.quote, transcript):
        return Verdict.UNCLEAR

    if part is Part.TIMES:
        wanted, got = set(medicine.times), set(only_spoken_times(heard, transcript).times.slots)
        if said.per_day is not None and said.per_day != len(wanted):
            return Verdict.WRONG
        if not got:
            # "Twice a day" has the right count, but not when.
            return Verdict.MISSING if said.per_day is not None else Verdict.UNCLEAR
        if got - wanted:
            return Verdict.WRONG
        if got != set(said.slots):
            # A time was reported that we cannot find in their words. Never call that correct.
            return Verdict.UNCLEAR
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
