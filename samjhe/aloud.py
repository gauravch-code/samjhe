"""Write a doctor's answer the way it must be spoken.

The AI voices silently leave out "½": "take ½ tablet" was heard as "take tablet", in Hindi, Telugu and
English. They also read "1-0-1" as one hundred and one. The screen still shows what the doctor sent.
"""

import re

from .languages import VOICES, Language, Voice
from .prescription import DOSES, FOUR, THREE

_PARTS = {"½": 0.5, "¼": 0.25, "¾": 0.75, "1/2": 0.5, "1/4": 0.25, "3/4": 0.75}
_FRACTION = re.compile(r"(?<![\d/.])(?:(\d+)\s*)?(½|¼|¾|(?<!\d)(?:1/2|1/4|3/4)(?![\d/]))")


def _number(value: float) -> str:
    return str(int(value)) if value == int(value) else str(value)


# What doctors write to each other. A patient would hear "take it BD".
_SHORT = [
    (r"\b(?:BD|BID|b\.d\.)(?!\w)", "twice a day"),
    (r"\b(?:TDS|TID|t\.d\.s\.)(?!\w)", "3 times a day"),
    (r"\bQID\b", "4 times a day"),
    (r"\bOD\b", "once a day"),
    (r"\bHS\b", "at bedtime"),
    (r"\b(?:SOS|PRN)\b(?: only\b)?", "only if needed"),
    (r"\b[Tt]abs?\b\.?", "tablet"),
    (r"\b[Cc]aps?\b\.?", "capsule"),
    (r"(?:\b[xX]|×) ?(\d+) ?(days?|weeks?|months?)\b", r"for \1 \2"),
    (r"(?:\b[xX]|×) ?(\d+)/7\b", r"for \1 days"),
]


def written_out(text: str) -> str:
    """Doctor's shorthand in words, before it is translated. The doctor still sees what the patient will hear."""
    if re.search("[\u0900-\u0d7f]", text):
        return text
    for short, words in _SHORT:
        text = re.sub(short, words, text)
    return _doses(text, VOICES[Language.ENGLISH])


def _doses(text: str, voice: Voice) -> str:
    slots = voice.words.SLOTS

    def doses(found: re.Match) -> str:
        amounts = [part for part in found.groups() if part]
        named = zip(FOUR if len(amounts) == 4 else THREE, amounts, strict=True)
        # Tamil has two forms for each time of day.
        names = [(slots[slot] if isinstance(slots[slot], str) else slots[slot][0], amount) for slot, amount in named]
        english = voice.code == "en-IN"  # "1 in the morning", but "ఉదయం 1"
        # In Hindi "आधी रात" is midnight, so "सुबह आधी, रात को आधी" needs a word in between.
        between = " और " if voice.code == "hi-IN" else ", "
        return between.join(f"{amount} {name}" if english else f"{name} {amount}" for name, amount in names if amount != "0") or found[0]

    return DOSES.sub(doses, text)


def aloud(text: str, voice: Voice) -> str:
    def fraction(found: re.Match) -> str:
        value = int(found[1] or 0) + _PARTS[found[2]]
        return f"{voice.words.HALF if value == 0.5 else _number(value)} "

    text = _FRACTION.sub(fraction, _doses(text, voice))
    return re.sub(r" +(?=[ .,;:!?।]|$)", "", text)
