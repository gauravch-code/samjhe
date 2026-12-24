"""Data shapes shared by the whole app."""

from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Slot(StrEnum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    EVENING = "evening"
    NIGHT = "night"


SLOT_ORDER = list(Slot)


class Food(StrEnum):
    BEFORE = "before"
    AFTER = "after"
    WITH = "with"


class Unit(StrEnum):
    TABLET = "tablet"
    CAPSULE = "capsule"
    ML = "ml"
    DROP = "drop"


class Part(StrEnum):
    """The parts of an instruction that a patient must be able to say back."""

    AMOUNT = "amount"
    TIMES = "times"
    FOOD = "food"
    DAYS = "days"


class Medicine(BaseModel):
    """One medicine, exactly as the helper confirmed it."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    amount: float = Field(gt=0, le=100)
    unit: Unit
    times: list[Slot] = Field(min_length=1, max_length=4)
    food: Food | None = None
    days: int | None = Field(default=None, ge=1, le=365)

    @field_validator("name")
    @classmethod
    def tidy_name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("Enter the medicine name.")
        return value

    @field_validator("times")
    @classmethod
    def order_times(cls, value: list[Slot]) -> list[Slot]:
        return [slot for slot in SLOT_ORDER if slot in value]

    def parts(self) -> list[Part]:
        """The parts to check. Rules the helper left blank are not checked."""
        found = [Part.AMOUNT, Part.TIMES]
        if self.food is not None:
            found.append(Part.FOOD)
        if self.days is not None:
            found.append(Part.DAYS)
        return found


Status = Literal["said", "not_said", "unclear"]


class HeardAmount(BaseModel):
    status: Status
    value: float | None
    quote: str


class HeardTimes(BaseModel):
    status: Status
    slots: list[Slot]
    per_day: int | None
    quote: str


class HeardFood(BaseModel):
    status: Status
    value: Food | None
    quote: str


class HeardDays(BaseModel):
    status: Status
    value: int | None
    quote: str


class Heard(BaseModel):
    """What the patient said. The model fills this in without seeing the right answer."""

    amount: HeardAmount
    times: HeardTimes
    food: HeardFood
    days: HeardDays
    needs_help: bool


class Verdict(StrEnum):
    CORRECT = "correct"
    MISSING = "missing"
    WRONG = "wrong"
    UNCLEAR = "unclear"
