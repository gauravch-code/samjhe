"""Numbers, times of day, "before" and "after", "yes" and "no" in the languages of `patient_languages/`.

The checks in `check.py` and `changes.py` know English, Hindi, Telugu and Tamil. For the others, only the words that
matter are put into English here, so the same checks work and the older languages stay exactly as they were tested.
"""

import re
import unicodedata

from .spoken import CODES, written

_IN_SOME_DAYS = re.compile(r"\b(?:in|every) (?:a |an |\d+|[a-z]+) ?(?:days?|weeks?|months?|hours?|minutes?)\b", re.IGNORECASE)
_LENGTHS = ("day", "week", "month", "hour", "minute")
_TOKEN = re.compile(r"\d+(?:[.:/]\d+)*|[^\W\d_](?:[^\W\d_]|[\u0900-\u0963\u0966-\u0d7f\u200c\u200d'’])*|\s+|.", re.DOTALL)


def _word(token: str, vocab: dict) -> str:
    """The English for one word, or "" if it is not one of those that matter."""
    for number, words in vocab["numbers"].items():
        if token in words:
            return number
    for food in ("before", "after"):
        if token in vocab[food] or vocab["joined"] and token.endswith(tuple(word for word in vocab[food] if len(word) > 3)):
            return food
    return next((word for word, starts in vocab["starts"].items() if token.startswith(tuple(starts))), "")


def in_english_words(text: str, code: str, other: str = "") -> str:
    """`other` is the same sentence in the other language: "in 3 days" there is "after 3 days" in many Indian languages."""
    if code not in CODES:
        return text
    vocab, out, last, opens = written(code)["vocab"], [], "", True
    text = "".join(str(unicodedata.digit(sign)) if sign.isdigit() and not sign.isascii() else sign for sign in unicodedata.normalize("NFC", text))
    tokens = _TOKEN.findall(text)
    for at, token in enumerate(tokens):
        if token.isspace():
            out.append(token)
            continue
        if not token[0].isalnum():
            opens, last = opens or token in ".,!?;:।\n", "" if token in ".!?;।\n" else last
            out.append(token)
            continue
        if at == 0 and token in vocab["yes"] + vocab["no"]:
            out.append("yes" if token in vocab["yes"] else "no")
            continue
        word = _word(token, vocab)
        if word in ("before", "after") and token.startswith(tuple(start for name in _LENGTHS for start in vocab["starts"][name])):
            out.append("day ")  # "दिवसांनंतर" is "days" and "after" in one word
            last = "day"
        if token == vocab["half_past"]:
            word = "half_past"
        elif last == "half_past" and re.fullmatch(r"\d+", word or token):
            word = f"{int(word or token)}.5"  # "साडे सात" is seven and a half
        elif word in ("before", "after") and (opens and token in vocab[word] or last == "sleep" or word == "after" and last in _LENGTHS and _IN_SOME_DAYS.search(other)):
            word = ""  # "first", "then", "before going to bed", "in 3 days"
        elif word == "after" and tokens[at + 1 : at + 2] == ["-"]:
            word = ""
        # A word that does not matter stays away, so that it cannot be taken for something else.
        out.append({"half_past": "", "sleep": "·"}.get(word, word) or ("" if ord(token[0]) > 127 else token))
        last, opens = word or token, False
    return re.sub(r" {2,}", " ", "".join(out))
