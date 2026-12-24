"""Data shapes shared by the whole app."""

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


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


class TakeHome(BaseModel):
    """What the patient takes home: confirmed medicines, and names of those explained in person."""

    model_config = ConfigDict(extra="forbid")

    medicines: list[Medicine] = Field(max_length=30)
    in_person: list[Annotated[str, Field(min_length=1, max_length=120)]] = Field(default=[], max_length=30)
    only: Slot | None = None  # a reminder speaks about one time of day

    @model_validator(mode="after")
    def has_something_to_say(self):
        due = [m for m in self.medicines if self.only is None or self.only in m.times]
        if not due and (self.only or not self.in_person):
            raise ValueError("There is no medicine to talk about.")
        return self


Status = Literal["said", "not_said", "unclear"]


class HeardAmount(BaseModel):
    status: Status
    each: list[float] = []  # every amount they gave, such as two in the morning and one at night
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
