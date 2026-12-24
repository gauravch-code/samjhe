"""Turn the text of a prescription into drafts for the helper to check.

Drafts are never used directly. Anything that cannot be traced to the paper is left blank.
"""

import re

from pydantic import BaseModel

from .check import quote_is_real
from .models import Food, Slot, Unit

MAX_MEDICINES = 15

# "1-0-1" means morning, afternoon, night. A fourth number adds the evening.
_ONE = r"(\d|½|1/2)"
_GAP = r"\s*[-–—+]\s*"
_DOSES = re.compile(rf"(?<![\d/–—+-]){_ONE}{_GAP}{_ONE}{_GAP}{_ONE}(?:{_GAP}{_ONE})?(?![\d/–—+-])")
_THREE = [Slot.MORNING, Slot.AFTERNOON, Slot.NIGHT]
_FOUR = [Slot.MORNING, Slot.AFTERNOON, Slot.EVENING, Slot.NIGHT]


class Number(BaseModel):
    quote: str
    value: float | None


class UnitField(BaseModel):
    quote: str
    value: Unit | None


class SlotsField(BaseModel):
    quote: str
    value: list[Slot]


class FoodField(BaseModel):
    quote: str
    value: Food | None


class Found(BaseModel):
    """One medicine as the model copied it from the page."""

    written: str
    name: str
    amount: Number
    unit: UnitField
    slots: SlotsField
    food: FoodField
    days: Number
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
    note: str = ""


def clean(text: str) -> str:
    """Remove table marks and tags so that quotes can be matched."""
    text = re.sub(r"<[^>]{0,200}>", " ", text)
    lines = (" ".join(line.replace("|", " ").split()) for line in text.splitlines())
    return "\n".join(line for line in lines if line)


def _doses(line: str) -> list[float] | None:
    match = _DOSES.search(line)
    if not match:
        return None
    return [0.5 if part in ("½", "1/2") else float(part) for part in match.groups() if part]


def _draft(found: Found, page: str) -> Draft | None:
    if not quote_is_real(found.name, page):
        return None
    line = found.written if quote_is_real(found.written, page) else ""
    source = line or page

    def real(field):
        return field.value if quote_is_real(field.quote, source) else None

    amount, days = real(found.amount), real(found.days)
    draft = Draft(
        written=line,
        name=" ".join(found.name.split())[:60],
        amount=amount if amount and 0 < amount <= 100 else None,
        unit=real(found.unit),
        times=real(found.slots) or [],
        food=real(found.food),
        days=int(days) if days and days == int(days) and 1 <= days <= 365 else None,
    )

    doses = _doses(line)
    if doses:
        # Plain code reads "1-0-1", so the model cannot get it wrong.
        slots = _FOUR if len(doses) == 4 else _THREE
        draft.times = [slot for slot, dose in zip(slots, doses) if dose]
        sizes = {dose for dose in doses if dose}
        draft.amount = sizes.pop() if len(sizes) == 1 else None
        if sizes:
            draft.note = "The dose changes during the day. This app cannot check that yet, so explain it in person."
    if found.as_needed:
        draft.times = []
        draft.note = "Taken only when needed. This app cannot check that yet, so explain it in person."
    return draft


def make_drafts(found: list[Found], page: str) -> list[Draft]:
    drafts = (_draft(item, page) for item in found[:MAX_MEDICINES])
    return [draft for draft in drafts if draft]
