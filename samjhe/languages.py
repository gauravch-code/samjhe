"""The languages a patient can use. To add one, write its sentences and add a line here."""

from dataclasses import dataclass, field, replace
from enum import StrEnum
from types import ModuleType
from typing import Annotated

from pydantic import AfterValidator

from . import config, speech_en, speech_hi, speech_ta, speech_te
from .spoken import Spoken


class Language(StrEnum):
    HINDI = "hi"
    ENGLISH = "en"
    TELUGU = "te"
    TAMIL = "ta"
    BENGALI = "bn"
    MARATHI = "mr"
    GUJARATI = "gu"
    KANNADA = "kn"
    MALAYALAM = "ml"
    PUNJABI = "pa"
    ODIA = "or"


@dataclass(frozen=True)
class Voice:
    code: str  # the language code Sarvam uses
    words: ModuleType | Spoken  # the sentences, built only from confirmed facts
    model: str = config.TTS_MODEL
    speaker: str = config.TTS_SPEAKER
    # Units as words. A voice that has them also gets medicine names in its own script.
    units: dict[str, str] = field(default_factory=dict)

    @property
    def language(self) -> str:
        """The language in this app, which for Odia is not the start of Sarvam's code."""
        return next(language for language, voice in VOICES.items() if voice.code == self.code)


TELUGU_UNITS = {"mg": "మిల్లీగ్రాములు", "mcg": "మైక్రోగ్రాములు", "ml": "మిల్లీలీటర్లు"}
TAMIL_UNITS = {"mg": "மில்லிகிராம்", "mcg": "மைக்ரோகிராம்", "ml": "மில்லிலிட்டர்"}

VOICES = {
    Language.HINDI: Voice("hi-IN", speech_hi),
    Language.ENGLISH: Voice("en-IN", speech_en),
    Language.TELUGU: Voice("te-IN", speech_te, units=TELUGU_UNITS),
    Language.TAMIL: Voice("ta-IN", speech_ta, units=TAMIL_UNITS),
}

# In these, a patient can ask their doctor and hear the answer. Doctors, clinics and the page for prescriptions
# stay in the languages above.
FOR_PATIENTS = (Language.BENGALI, Language.MARATHI, Language.GUJARATI, Language.KANNADA, Language.MALAYALAM, Language.PUNJABI, Language.ODIA)
MAN = "tarun_te_narration"  # understood in all eleven languages. The usual voice is a woman's.
SARVAM_CODES = {Language.ODIA: "od-IN"}  # browsers and the standard say "or"
VOICES |= {one: Voice(SARVAM_CODES.get(one, f"{one}-IN"), Spoken(one)) for one in FOR_PATIENTS}


def voice_for(language: Language, sort: str = "") -> Voice:
    """The voice for a language: a man's, if that was chosen."""
    return replace(VOICES[language], speaker=MAN) if sort == "man" else VOICES[language]


def _everywhere(language: Language) -> Language:
    if language in FOR_PATIENTS:
        raise ValueError("only the page for asking a doctor has this language")
    return language


FullLanguage = Annotated[Language, AfterValidator(_everywhere)]
