"""The languages a patient can use. To add one, write its sentences and add a line here."""

from dataclasses import dataclass
from enum import StrEnum
from types import ModuleType

from . import config, speech_en, speech_hi


class Language(StrEnum):
    HINDI = "hi"
    ENGLISH = "en"


@dataclass(frozen=True)
class Voice:
    code: str  # the language code Sarvam uses
    words: ModuleType  # the sentences, built only from confirmed facts
    model: str = config.TTS_MODEL
    speaker: str = config.TTS_SPEAKER


VOICES = {
    Language.HINDI: Voice("hi-IN", speech_hi),
    Language.ENGLISH: Voice("en-IN", speech_en),
}
