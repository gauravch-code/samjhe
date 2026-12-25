"""Words typed in English letters, after Sarvam has written them in their own script.

One short vowel can turn "I will not" into "I will": people type "vesukonu" and mean వేసుకోను, "I will not take
it". Sarvam writes వేసుకొను, "I will take it", which only old books still say. Nobody speaks like that today,
so in Telugu the endings below mean "not".
"""

import re

_WILL_NOT = re.compile(r"(?<=[\u0c00-\u0c7f])కొను(?![\u0c00-\u0c7f])")
_OLD_WILL = "\u0c41\u0c28\u0c41"  # the end of తాగును, "will drink". "taganu" is తాగను, "will not drink".
_TWO_LETTERS = re.compile(r"([bcdgjkpst])h|([a-z])\2", re.IGNORECASE)


# వెళ్ళాను is "I went" and వెళ్ళను is "I will not go". Typed, both are "vellanu", so nobody can know which.
_TWO_MEANINGS = re.compile(r"[a-z](?:g|p|l|(?<!n)n)anu\b", re.IGNORECASE)


def two_meanings(typed: str, written: str) -> bool:
    """Is there a word that may be "I did" or "I will not"?"""
    return bool(re.search("[\u0c00-\u0c7f]", written) and _TWO_MEANINGS.search(typed))


def mended(typed: str, written: str) -> str:
    """The text with these endings put right, or "" if a word was lost on the way."""
    letters = len(re.findall("[b-df-hj-np-tv-z]", _TWO_LETTERS.sub("t", typed), re.IGNORECASE))
    words, told = typed.split(), written.split()
    if len(told) < len(words) and len(re.findall("[\u0901\u0902\u0915-\u0939\u0b82\u0b95-\u0bb9\u0c02\u0c15-\u0c39]", written)) <= letters - 2:
        return ""
    if len(words) == len(told):
        for at, word in enumerate(words):
            bare = told[at].rstrip(".,!?")
            if word.lower().rstrip(".,!?").endswith("anu") and bare.endswith(_OLD_WILL):
                told[at] = bare[: -len(_OLD_WILL)] + _OLD_WILL[1:] + told[at][len(bare) :]
        written = " ".join(told)
    return _WILL_NOT.sub("కోను", written)
