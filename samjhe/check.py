"""Compare what the patient said with what the helper confirmed.

Plain code makes every decision here. When in doubt the answer is UNCLEAR, never CORRECT.
"""

import re

from .models import Food, Heard, Medicine, Part, Slot, Verdict

# Beginnings of the words people use for each time of day, in every language the app speaks.
SLOT_WORDS = {
    Slot.MORNING: "सुबह सवेरे सबेरे नाश्त मॉर्निंग morning breakfast ఉదయ పొద్దున మార్నింగ్ టిఫిన్ காலை மார்னிங்",
    Slot.AFTERNOON: "दोपहर दुपहर लंच आफ्टरनून afternoon noon lunch మధ్యాహ్న లంచ్ மதிய மத்தியான லஞ்ச்",
    Slot.EVENING: "शाम इवनिंग evening సాయంత్ర సాయంకాల ఈవెనింగ్ மாலை சாயந்த சாயங்கால ஈவினிங்",
    Slot.NIGHT: "रात नाइट सोने सोते डिनर night bed sleep dinner రాత్రి నైట్ పడుకు డిన్నర్ "
    "இரவ இரவி ராத்திரி நைட் தூங்க படுக்க டின்னர்",
}

DINNER = tuple("dinner डिनर డిన్నర్ டின்னர்".split())  # can be in the evening or at night

NUMBER_WORDS = {
    0.5: "half हाफ हाफ़ आधा आधी आधे సగం అర హాఫ్ அரை ஹாஃப்",
    1: "one एक वन ఒక ఒకటి వన్ ஒரு ஒன்று ஒன்னு",
    1.5: "डेढ़ डेढ़ ఒకటిన్నర ஒன்றரை",
    2: "two दो टू రెండు టూ இரண்டு ரெண்டு",
    2.5: "ढाई ढ़ाई రెండున్నర இரண்டரை",
    3: "three तीन थ्री మూడు త్రీ மூன்று மூணு",
    4: "four चार फोर నాలుగు ఫోర్ நான்கு நாலு",
    5: "five पाँच पांच फाइव ఐదు ఫైవ్ ஐந்து அஞ்சு",
    6: "six छह छः छे सिक्स ఆరు సిక్స్ ஆறு",
    7: "seven सात सेवन ఏడు సెవెన్ ஏழு",
    8: "eight आठ एट ఎనిమిది ఎయిట్ எட்டு",
    9: "nine नौ नाइन తొమ్మిది నైన్ ஒன்பது",
    10: "ten दस टेन పది టెన్ பத்து",
}
NUMBERS = {word: number for number, words in NUMBER_WORDS.items() for word in words.split()}
# Hindi puts these before a number: "साढ़े सात" is seven and a half, "पौने दो" is one and three quarters.
QUARTER_WORDS = {"\u0938\u093e\u095d\u0947": 0.5, "\u0938\u093e\u0922\u093c\u0947": 0.5, "साढे": 0.5, "सवा": 0.25, "पौने": -0.25}  # the first word has two spellings that look the same
QUARTERS = rf"({'|'.join(QUARTER_WORDS)})\s+(\d+|{'|'.join(sorted(NUMBERS, key=len, reverse=True))})(?!\S*[\u0900-\u097f])"
# After these words a number is a length of time, a clock time, a count or a strength, not an amount.
NOT_AMOUNTS = tuple(
    "month hour minute o'clock am pm time mg mcg महीन घंट मिनट बजे बार एमजी "
    "నెల గంట నిమిష సార్లు సారి ఎంజీ மாத மணி நிமிட முறை தடவை".split()
)
DAYS = tuple("day दिन डेज़ डेज రోజు డేస్ நாள் நாட்க".split())
WEEKS = tuple("week हफ़्त हफ्त सप्ताह వార வார".split())

FOOD_WORDS = {
    Food.BEFORE: "before पहले ముందు ముందా ముందే முன் முன்பு முன்னாடி".split(),
    Food.AFTER: "after बाद తర్వాత తర్వాతా తరువాత తరవాత பிறகு பின் அப்புறம்".split(),
}
SLEEP_WORDS = tuple("bed sleep सोने పడుకు నిద్ర தூங்க படுக்க".split())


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


def _numbers(transcript: str) -> list[tuple[float, str]]:
    """Every number in the patient's own words, with the word that follows it."""
    text = re.sub(r"(\d+|one|two) and (?:a )?half", lambda m: f"{NUMBERS.get(m[1]) or int(m[1])}.5", transcript.lower())
    text = re.sub(QUARTERS, lambda m: f"{(NUMBERS.get(m[2]) or float(m[2])) + QUARTER_WORDS[m[1]]} ", text)
    words = re.findall(r"\d+(?:\.\d+)?|[^\s\d।॥.,!?;:\"“”‘()\-–—…]+", text)
    pairs = zip(words, [*words[1:], ""], strict=True)
    numbers = [(float(word) if word[0].isdigit() else NUMBERS.get(word), after) for word, after in pairs]
    return [(number, after) for number, after in numbers if number is not None]


def numbers_said(transcript: str) -> set[float]:
    """Every number that could be an amount."""
    return {number for number, after in _numbers(transcript) if not after.startswith(NOT_AMOUNTS + DAYS + WEEKS)}


def every_number(transcript: str) -> set[float]:
    """All numbers, whatever they count."""
    return {number for number, _ in _numbers(transcript)}


def days_said(transcript: str) -> set[float]:
    """Every number of days, with a week as seven."""
    said = _numbers(transcript)
    return {n for n, after in said if after.startswith(DAYS)} | {n * 7 for n, after in said if after.startswith(WEEKS)}


def food_said(transcript: str) -> set[Food]:
    """Whether they said before, after, or both. "Before I go to sleep" is not about food."""
    words, found = _plain(transcript).split(), set()
    for at, word in enumerate(words):
        near = words[at + 1 : at + 6] if word == "before" else words[max(at - 2, 0) : at]
        if not any(other.startswith(SLEEP_WORDS) for other in near):
            found |= {food for food, options in FOOD_WORDS.items() if word in options}
    return found


def times_said(transcript: str, already: set[Slot]) -> set[Slot]:
    """Every time of day in the patient's own words. Dinner fits an evening already found."""
    words = [w for w in _plain(transcript).split() if not (Slot.EVENING in already and w.startswith(DINNER))]
    return {slot for slot in Slot if any(w.startswith(tuple(SLOT_WORDS[slot].split())) for w in words)}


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
        if times_said(transcript, got) - got:
            # They named another time that the model left out, such as "and one at night".
            return Verdict.UNCLEAR
        return Verdict.CORRECT if got == wanted else Verdict.MISSING

    if said.value is None:
        return Verdict.UNCLEAR
    if said.value != getattr(medicine, part.value):
        return Verdict.WRONG
    if part is Part.AMOUNT and {*said.each, *numbers_said(transcript)} - {said.value}:
        # "Two in the morning and one at night" is not one amount, whatever the model made of it.
        return Verdict.UNCLEAR
    if part is Part.FOOD and food_said(transcript) - {said.value}:
        return Verdict.UNCLEAR  # "before or after, I don't remember"
    if part is Part.DAYS and days_said(transcript) - {said.value}:
        return Verdict.UNCLEAR  # "five days, or six days"
    return Verdict.CORRECT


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
