"""What the voice says to patients in the languages that a machine wrote and a machine checked.

These patients ask their doctor and hear the answer. The other pages stay in the languages that have a
`speech_` file. Each language is one file in `patient_languages/`: `screen` for the page, `say` for the voice,
and `vocab` with the words people use for numbers and times.
"""

import json
from functools import cache
from pathlib import Path

from . import speech_en
from .models import Slot

FILES = Path(__file__).parent / "patient_languages"
CODES = tuple(sorted(file.stem for file in FILES.glob("*.json")))


@cache
def written(code: str) -> dict[str, dict]:
    return json.loads((FILES / f"{code}.json").read_text("utf-8"))


class Spoken:
    """The same names as in the `speech_` files, as far as a patient who asks a doctor needs them."""

    def __init__(self, code: str):
        self._say, vocab = written(code)["say"], written(code)["vocab"]
        for name in ("NOT_HEARD", "SAY_BACK", "NOT_SAID_WELL", "HELPER_HELLO", "OWN_VOICE", "VOICE_TRY", "ICON", "HALF"):
            setattr(self, name, self._say[name])
        self.URGENT = written(code)["screen"]["helperUrgent"]  # the page shows the same words
        self.SLOTS = {slot: self._say[f"slot.{slot}"] for slot in Slot}
        self.ALERT_ANSWER = self._say["ALERT_ANSWER.title"], self._say["ALERT_ANSWER.line"]
        self.ALERT_ON = self._say["ALERT_ON.title"], self._say["ALERT_ON.line"]
        self._numbers = {float(number): words[0] for number, words in vocab["numbers"].items()}
        self._half_past = vocab["half_past"]

    def __getattr__(self, name: str):
        """What only a doctor or a clinic hears or reads is not in this language."""
        return getattr(speech_en, name)

    def number(self, value: float) -> str:
        if value > 2.5 and value % 1 == 0.5 and self._half_past and int(value) in self._numbers:
            return f"{self._half_past} {self._numbers[int(value)]}"
        return self._numbers.get(float(value)) or str(value)

    def doctor_says(self, name: str) -> str:
        return self._say["doctor_says"].replace("{name}", name) if name else self._say["doctor_says_unnamed"]

    def nobody(self, told: list[str]) -> str:
        return self._say[f"nobody.{' '.join(told)}"]
