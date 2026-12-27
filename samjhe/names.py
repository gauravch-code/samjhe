"""Help the voice say printed medicine names, without ever letting a name change.

A Telugu voice reads English letters badly, so names are rewritten in its own script.
The rewriting service makes mistakes: it once turned Metformin into "Metaformal". So each
word is turned back into English letters, and used only if its consonants still match.
"""

import json
import re
from difflib import SequenceMatcher
from functools import lru_cache

from . import config

SOUNDS = [
    ("ph", "f"), ("th", "t"), ("sh", "s"), ("ch", "k"), ("ck", "k"), ("x", "ks"), ("q", "k"), ("w", "v"),
    (r"c(?=[eiy])", "s"), ("c", "k"), (r"g(?=[eiy])", "j"), ("[zj]", "s"), (r"(.)\1+", r"\1"), ("[aeiouhy]", ""),
]  # fmt: skip


def same_sound(printed: str, returned: str) -> bool:
    """True if two spellings have the same consonants, in the same order."""

    def bones(word: str) -> str:
        word = re.sub("[^a-z]", "", word.lower())
        for pattern, sound in SOUNDS:
            word = re.sub(pattern, sound, word)
        return word

    return bool(bones(printed)) and bones(printed) == bones(returned)


def words_to_rewrite(name: str, units: dict[str, str]) -> list[str]:
    """The words of a name. Short codes such as SR are left to be read as letters."""
    return [word for word in re.findall("[A-Za-z]+", name) if len(word) > 2 and word.lower() not in units]


def spoken(name: str, rewritten: dict[str, str], units: dict[str, str]) -> str:
    """The name as the voice should read it."""

    def swap(match: re.Match) -> str:
        word = match[0]
        if word.lower() in units:
            before = name[: match.start()].rstrip()
            return f" {units[word.lower()]}" if before[-1:].isdigit() else word
        return rewritten.get(word, word)

    return " ".join(re.sub("[A-Za-z]+", swap, name).split())


def put_in(text: str, names: dict[str, str]) -> str:
    """Swap printed names for spoken ones, longest first, and only where they stand alone."""
    for name in sorted(names, key=len, reverse=True):
        text = re.sub(rf"(?<![A-Za-z0-9]){re.escape(name)}(?![A-Za-z0-9])", lambda _, n=name: names[n], text)
    return text


# ---------- Common medicines, as each language writes and says them ----------

# Translations often spell them wrongly: "ibuprofen" began like "in" instead of "eye" in seven languages, and the
# voice reads what is written. Every spelling was read aloud and heard again.
USUAL: dict[str, dict[str, str]] = json.loads((config.ROOT / "samjhe" / "medicine_names.json").read_text("utf-8"))
_BY_NAME = {name.lower(): spellings for name, spellings in USUAL.items()}
LIKE = 0.82  # from here on, two spellings may be the same name. "రెండిటికీ" (for both) is 0.75 like "ranitidine".
BONES = 0.86  # and their consonants must be as alike as this
SHORT = 6  # a shorter name is too easily like an ordinary word
STOP = "\u094d"  # the sign that takes the vowel away, at the same place in every script
CHILLU = {"ൻ": "ന്", "ൽ": "ല്", "ർ": "ര്", "ൺ": "ണ്", "ൾ": "ള്"}  # Malayalam writes some endings as one letter
WORD = r"[\u0900-\u0963\u0966-\u0d7f\u200c\u200d]+"
LETTERS = dict(zip("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह", "k k g g n s s j j n t t t t n t t t t n p p b b m y r l v s s s h".split(), strict=True))
VOWELS = dict(zip("अआइईउऊऋएऐओऔ", "a a i i u u r e e o o".split(), strict=True)) | {"ऍ": "e", "ऎ": "e", "ऑ": "o", "ऒ": "o", "ॲ": "e"}
SIGNS = dict(zip("ािीुूृेैोौ", "a i i u u r e e o o".split(), strict=True)) | {"ॅ": "e", "ॆ": "e", "ॉ": "o", "ॊ": "o", "ं": "n", "ँ": "n"}


def usual(name: str, language: str) -> str:
    """How this language writes a common medicine, or nothing."""
    return _BY_NAME.get(name.lower(), {}).get(language, "")


@lru_cache(4096)
def _loosely(word: str) -> str:
    """Roughly how a word sounds. The scripts of India have their letters in the same order, so one table does for all."""
    said = ""
    for letter in "".join(CHILLU.get(c, c) for c in word):
        same = chr(0x900 + (ord(letter) - 0x900) % 0x80) if 0x900 <= ord(letter) < 0xD80 else letter
        said += LETTERS.get(same) or VOWELS.get(same) or SIGNS.get(same) or ""
    return said


def _alike(one: str, other: str) -> float:
    a, b = _loosely(one), _loosely(other)
    both = SequenceMatcher(None, a, b, autojunk=False)
    # Most words are nothing like a medicine, and that can be seen without a full comparison.
    if both.real_quick_ratio() < LIKE or both.quick_ratio() < LIKE:
        return 0.0
    bones = [re.sub("[aeiou]", "", word) for word in (a, b)]
    return both.ratio() if SequenceMatcher(None, *bones, autojunk=False).ratio() >= BONES else 0.0


def _best(word: str, spelling: str) -> tuple[float, int]:
    """How much the start of a word is like this name, and where the name ends. "ఐబుప్రోఫెన్‌ను" has an ending after it."""
    whole = len(word)
    return max((round(_alike(word[:end], spelling), 3), end) for end in range(max(1, whole - 6), whole + 1) if word[end - 1] not in "\u200c\u200d")


def _medicines_in(text: str, language: str) -> list[str]:
    latin = {word.lower() for word in re.findall("[A-Za-z]+", text)}
    words = [word for word in re.findall(WORD, text) if len(_loosely(word)) >= SHORT]
    found = []
    for name, spellings in _BY_NAME.items():
        spelling = spellings.get(language, "")
        close = spelling and len(_loosely(spelling)) >= SHORT and any(_best(word, spelling)[0] >= LIKE for word in words)
        if name in latin or close:
            found.append(name)
    return found


def _with_ending(spelling: str, ending: str) -> str:
    """Put the rest of the word back. An ending that starts with a vowel sign needs a letter to stand on."""
    first = ending[:1]
    if first and 0x3E <= (ord(first) - 0x900) % 0x80 <= 0x4C and 0x900 <= ord(first) < 0xD80:
        spelling = "".join(CHILLU.get(c, c) if i == len(spelling) - 1 else c for i, c in enumerate(spelling))
        if (ord(spelling[-1]) - 0x900) % 0x80 == ord(STOP) - 0x900:
            spelling = spelling[:-1]
    return spelling + ending


def spelled_right(said: str, source: str, answer: str, language: str) -> str:
    """A translation with the common medicines in it spelled as this language says them.

    Only medicines that the doctor named are looked for, so no other word can turn into one.
    """
    wanted = {name: _BY_NAME[name][language] for name in _medicines_in(said, source) if _BY_NAME[name].get(language)}
    if not wanted:
        return answer

    def mend(match: re.Match) -> str:
        word = match[0]
        if any(word.startswith(spelling) for spelling in wanted.values()):
            return word
        close = [(*_best(word, spelling), spelling) for spelling in wanted.values() if len(_loosely(spelling)) >= SHORT]
        like, end, spelling = max(close, default=(0, 0, ""))
        return _with_ending(spelling, word[end:]) if LIKE <= like < 1 else word  # 1 sounds right already

    return re.sub(WORD, mend, answer)
