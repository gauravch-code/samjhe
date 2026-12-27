"""Reasons in a doctor's answer: "Do not take ibuprofen, because of your kidneys".

In these languages "because of" comes after the thing, and "because" is another word, which needs a whole sentence.
With the wrong one of the two, a patient hears "because you have a kidney". They also say the reason first, so the
translating model gets it first. In a test with 120 sentences in 10 languages that made 116 natural instead of 101.
A rule in the prompt made it worse: it copied the example, and "liver" became "kidney".
"""

import re

from .languages import Language

_START = "(?<![\u0900-\u0963\u0966-\u0d7f])"
_END = "(?![\u0900-\u0963\u0966-\u0d7f])"
# The endings that mean "because of", and the word for "because" that must not stand there
BECAUSE_OF = {
    Language.HINDI: ("वजह से|के कारण", "क्योंकि|क्यूंकि"),
    Language.TELUGU: ("వల్ల|కారణంగా", "ఎందుకంటే"),
    Language.TAMIL: ("காரணமாக|காரணத்தால்|னால்", "ஏனென்றால்|ஏனெனில்"),
    Language.BENGALI: ("কারণে|জন্য", f"{_START}কারণ{_END}"),
    Language.MARATHI: ("मुळे", f"{_START}कारण{_END}"),
    Language.GUJARATI: ("કારણે|લીધે", "કારણ કે|કેમ કે"),
    Language.KANNADA: ("ಕಾರಣ|ದಾಗಿ", "ಏಕೆಂದರೆ|ಯಾಕೆಂದರೆ"),
    Language.MALAYALAM: ("കാരണം|മൂലം|കൊണ്ട്", "(?<=, )കാരണം|എന്തെന്നാൽ"),
    Language.PUNJABI: ("ਕਰਕੇ|ਕਾਰਨ|ਵਜ੍ਹਾ", "ਕਿਉਂਕਿ"),
    Language.ODIA: ("କାରଣରୁ|ଯୋଗୁଁ|ପାଇଁ", f"{_START}କାରଣ{_END}"),
}


def has_reason(said: str, source: Language, target: Language) -> bool:
    """Whether an English sentence for one of these languages has a "because of"."""
    return source is Language.ENGLISH and target in BECAUSE_OF and bool(re.search(r"\b(because of|due to)\b", said, re.I))


# Only one instruction and one short reason are turned round. With two instructions the reason could land on the wrong one.
# A short thing, such as "your kidneys" or "the blood test". Anything longer may hold a second instruction, and stays where it is.
_THING = r"(?:(?:the|your|this|that|a|an|my|his|her) )?(?!(?:and|or|but|so|then|if|not)\b)[a-z-]+(?: (?!(?:and|or|but|so|then|if|not|take|come|stop|do|for|on|at|until|after|before|only)\b)[a-z-]+)?"
_LAST = re.compile(rf"^(?P<no>(?:yes|no), *)?(?P<what>[A-Z](?:(?!\b(?:and|or|but|so|then|if)\b)[^.!?,;:])*?),? (?:because of|due to) (?P<why>{_THING})(?=\s*(?:[.!]|$))", re.IGNORECASE)


def reason_first(said: str, source: Language, target: Language) -> str:
    """ "Do not take it, because of your kidneys" as "Because of your kidneys, do not take it", the order of these languages.

    Only the model that translates gets it. The doctor's own words are what everything is checked against.
    """
    if not has_reason(said, source, target):
        return said
    parts = re.split(r"(?<=[.!?])(\s+)", said)
    return "".join(_LAST.sub(_turned, part) if len(re.findall("because|due to", part, re.I)) == 1 else part for part in parts)


def _turned(found: re.Match) -> str:
    what = found["what"]
    first = what.split()[0]
    small = what if first == "I" or first.isupper() and len(first) > 1 else what[0].lower() + what[1:]
    return f"{found['no'] or ''}{'because' if found['no'] else 'Because'} of {found['why']}, {small}"


def _both(said: str) -> bool:
    return bool(re.search(r"\bbecause\b(?! of)", said, re.I))


def broken_reason(said: str, answer: str, source: Language, target: Language) -> bool:
    """Whether "because" stands where the doctor said "because of"."""
    return has_reason(said, source, target) and not _both(said) and bool(re.search(BECAUSE_OF[target][1], answer))


def lost_reason(said: str, answer: str, source: Language, target: Language) -> bool:
    """Whether the doctor gave a reason and the translation has no word for "because" or "because of"."""
    return has_reason(said, source, target) and not re.search("|".join(BECAUSE_OF[target]), answer)


def said_once_why(said: str, answer: str, source: Language, target: Language) -> str:
    """Without the extra "because" in "because because of your age". Only that one word goes, and only if "because of" follows it."""
    if not broken_reason(said, answer, source, target):
        return answer
    ending, word = BECAUSE_OF[target]
    return re.sub(rf"(?:{word}),? (?=[^.।]*?(?:{ending}){_END})", "", answer, count=1)
