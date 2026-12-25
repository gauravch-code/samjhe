"""Turn the text of a prescription into drafts for the helper to check.

Drafts are never used directly. Anything that cannot be traced to the paper is left blank.
"""

import re
from typing import Literal

from pydantic import BaseModel

from .check import quote_is_real
from .models import Food, Slot, Unit

MAX_MEDICINES = 30
MAX_NAME = 120

# "1-0-1" means morning, afternoon, night. A fourth number adds the evening.
_ONE = r"(\d ?½|\d 1/2|\d?\.5|½|1/2|\d)"
_GAP = r"\s*[-–—+]\s*"
# Without the dots, "1.5-0-1.5" would be read as five tablets in the morning.
DOSES = re.compile(rf"(?<![\d./–—+-]){_ONE}{_GAP}{_ONE}{_GAP}{_ONE}(?:{_GAP}{_ONE})?(?![\d/–—+½-]|\.\d| 1/2)")
# "2 drops" must never become 2 ml.
_UNIT_WORDS = {
    Unit.TABLET: re.compile(r"\btab", re.I),
    Unit.CAPSULE: re.compile(r"\bcap", re.I),
    Unit.ML: re.compile(r"ml\b|millilit", re.I),
    Unit.DROP: re.compile(r"\b(drop|gtt)", re.I),
}
THREE = [Slot.MORNING, Slot.AFTERNOON, Slot.NIGHT]
FOUR = [Slot.MORNING, Slot.AFTERNOON, Slot.EVENING, Slot.NIGHT]


_STRENGTH = re.compile(r"\d\s*(mg|mcg|µg|g|gm|iu|%)(?!\w)", re.I)
_SLOT_WORDS = {
    Slot.MORNING: re.compile(r"\bmorning\b", re.I),
    Slot.AFTERNOON: re.compile(r"\bafternoon\b", re.I),
    Slot.EVENING: re.compile(r"\bevening\b", re.I),
    Slot.NIGHT: re.compile(r"\b(night|bedtime)\b", re.I),
}


class Found(BaseModel):
    """One medicine as the model copied it from the page. Each value has the words it was read from.

    The form is flat on purpose. With a small form inside each field, the model sometimes got stuck.
    """

    written: str
    name: str
    amount_quote: str
    amount: float | None
    unit_quote: str
    unit: Unit | None
    slots_quote: str
    slots: list[Slot]
    food_quote: str
    food: Food | None
    days_quote: str
    days: float | None
    as_needed: bool


class Draft(BaseModel):
    """What the helper sees. None or an empty list means "read it from the paper"."""

    written: str
    name: str
    amount: float | None = None
    unit: Unit | None = None
    times: list[Slot] = []
    food: Food | None = None
    days: int | None = None
    in_person: Literal["", "varies", "as_needed"] = ""  # why this app cannot check it


def clean(text: str) -> str:
    """Remove table marks and tags so that quotes can be matched."""
    text = re.sub(r"<[^>]{0,200}>", " ", text)
    lines = (" ".join(line.replace("|", " ").split()) for line in text.splitlines())
    return "\n".join(line for line in lines if line)


def _doses(line: str) -> list[float] | None:
    match = DOSES.search(line)
    if not match:
        return None
    return [dose(part) for part in match.groups() if part]


def dose(part: str) -> float:
    """ "1", "½", "1½", "1 1/2" and "1.5" as numbers."""
    whole = re.sub(r"\s*(½|1/2)$", "", part)
    return float(whole or 0) + (0.5 if whole != part else 0)


def _draft(found: Found, page: str) -> Draft | None:
    line = found.written if quote_is_real(found.written, page) else ""
    name = found.name
    if not quote_is_real(name, page):
        # The model changed the name, such as "650" into "650 mg". If it still starts on this line, show the line.
        if not line or not quote_is_real(" ".join(name.split()[:2]), line):
            return None
        name = re.sub(r"^\s*\d{1,2}[.)]\s*", "", line)
    if len(name) > MAX_NAME:
        return None
    source = line or page

    def real(field: str):
        return getattr(found, field) if quote_is_real(getattr(found, f"{field}_quote"), source) else None

    amount, days, unit = real("amount"), real("days"), real("unit")
    if unit and not _UNIT_WORDS[unit].search(found.unit_quote):
        unit = None
    named = [kind for kind, word in _UNIT_WORDS.items() if word.search(line)]
    if not unit and len(named) == 1:
        unit = named[0]
    # A strength is not an amount: "Tab Example 20 mg" does not mean twenty tablets.
    if _STRENGTH.search(found.amount_quote) or (unit not in (Unit.ML, Unit.DROP) and quote_is_real(found.amount_quote, name)):
        amount = None
    draft = Draft(
        written=line,
        name=" ".join(name.split()),
        amount=amount if amount and 0 < amount <= 100 else None,
        unit=unit,
        times=real("slots") or [slot for slot, word in _SLOT_WORDS.items() if word.search(line)],
        food=real("food"),
        days=int(days) if days and days == int(days) and 1 <= days <= 365 else None,
    )

    doses = _doses(line)
    if doses:
        # Plain code reads "1-0-1", so the model cannot get it wrong.
        slots = FOUR if len(doses) == 4 else THREE
        draft.times = [slot for slot, dose in zip(slots, doses) if dose]
        sizes = {dose for dose in doses if dose}
        draft.amount = sizes.pop() if len(sizes) == 1 else None
        if sizes:
            draft.in_person = "varies"
    if found.as_needed:
        draft.times = []
        draft.in_person = "as_needed"
    return draft


def make_drafts(found: list[Found], page: str) -> tuple[list[Draft], int]:
    """Return the drafts, and how many entries were left out so the helper can be told."""
    drafts = (_draft(item, page) for item in found[:MAX_MEDICINES])
    kept = [draft for draft in drafts if draft]
    return kept, len(found) - len(kept)
