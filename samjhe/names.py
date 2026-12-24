"""Help the voice say printed medicine names, without ever letting a name change.

A Telugu voice reads English letters badly, so names are rewritten in its own script.
The rewriting service makes mistakes: it once turned Metformin into "Metaformal". So each
word is turned back into English letters, and used only if its consonants still match.
"""

import re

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
