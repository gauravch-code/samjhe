"""Tamil sentences, built only from facts the helper confirmed. Mirrors speech_en."""

from .models import Food, Heard, Medicine, Part, Slot, Unit, Verdict

NUMBERS = ["", "ஒரு", "இரண்டு", "மூன்று", "நான்கு", "ஐந்து", "ஆறு", "ஏழு", "எட்டு", "ஒன்பது", "பத்து"]
FRACTIONS = {
    0.25: "கால்", 0.5: "அரை", 0.75: "முக்கால்", 1.5: "ஒன்றரை", 2.5: "இரண்டரை",
    3.5: "மூன்றரை", 4.5: "நான்கரை", 5.5: "ஐந்தரை", 6.5: "ஆறரை", 7.5: "ஏழரை",
    8.5: "எட்டரை", 9.5: "ஒன்பதரை", 10.5: "பத்தரை",
}
UNITS = {
    Unit.TABLET: ("மாத்திரை", "மாத்திரைகள்"),
    Unit.CAPSULE: ("கேப்சூல்", "கேப்சூல்கள்"),
    Unit.ML: ("மில்லிலிட்டர்", "மில்லிலிட்டர்"),
    Unit.DROP: ("சொட்டு", "சொட்டுகள்"),
}
# Each time on its own, and as one of several ("in the morning and at night").
HALF = "அரை"  # for "½", which the voice would leave out
SLOTS = {
    Slot.MORNING: ("காலையில்", "காலையிலும்"),
    Slot.AFTERNOON: ("மதியம்", "மதியமும்"),
    Slot.EVENING: ("மாலையில்", "மாலையிலும்"),
    Slot.NIGHT: ("இரவில்", "இரவிலும்"),
}
FOODS = {
    Food.BEFORE: "சாப்பிடுவதற்கு முன்",
    Food.AFTER: "சாப்பிட்ட பிறகு",
    Food.WITH: "சாப்பாட்டுடன் சேர்த்து",
}
QUESTIONS = {
    Part.AMOUNT: "ஒரு முறைக்கு எவ்வளவு எடுக்க வேண்டும்",
    Part.TIMES: "எந்தெந்த நேரத்தில் எடுக்க வேண்டும்",
    Part.FOOD: "சாப்பிடுவதற்கு முன்பா, பிறகா",
    Part.DAYS: "எத்தனை நாட்கள் எடுக்க வேண்டும்",
}

NOT_HEARD = "மன்னிக்கவும், நீங்கள் சொன்னது சரியாகக் கேட்கவில்லை. இன்னொரு முறை சொல்லுங்கள்."
ASK_A_PERSON = (
    "இதை டாக்டரிடம் அல்லது மருந்தாளரிடம் கேட்பது நல்லது. "
    "உங்களுடன் இருப்பவரிடம் நான் சொல்கிறேன்."
)
CALL_HELPER = "பரவாயில்லை. இப்போது உங்களுடன் இருப்பவர் இதை உங்களுக்கு மீண்டும் விளக்குவார்."


def number(value: float) -> str:
    if value in FRACTIONS:
        return FRACTIONS[value]
    if value == int(value):
        value = int(value)
        return NUMBERS[value] if value < len(NUMBERS) else str(value)
    return str(value)


def amount(value: float, unit: Unit) -> str:
    one, many = UNITS[unit]
    return f"{number(value)} {one if value < 2 else many}"


def times(slots: list[Slot]) -> str:
    if len(slots) == 1:
        return SLOTS[slots[0]][0]
    return ", ".join(SLOTS[slot][1] for slot in slots)


def how_often(count: int) -> str:
    return f"ஒரு நாளைக்கு {number(count)} முறை"


def length(days: int) -> str:
    # "Only one day", so that it cannot be heard as "each day".
    return "ஒரு நாள் மட்டும்" if days == 1 else f"{number(days)} நாட்கள்"


def value(part: Part, medicine: Medicine) -> str:
    """The confirmed answer for one part, in a few words."""
    if part is Part.AMOUNT:
        return amount(medicine.amount, medicine.unit)
    if part is Part.TIMES:
        return times(medicine.times)
    if part is Part.FOOD:
        return FOODS[medicine.food]
    return length(medicine.days)


def sentence(part: Part, medicine: Medicine) -> str:
    """The confirmed instruction for one part, as something to say aloud."""
    words = value(part, medicine)
    if part is Part.AMOUNT:
        return f"ஒவ்வொரு முறையும் {words} எடுத்துக்கொள்ள வேண்டும்."
    if part is Part.TIMES:
        return f"{how_often(len(medicine.times))} எடுத்துக்கொள்ள வேண்டும்: {words}."
    return f"{words} எடுத்துக்கொள்ள வேண்டும்."


def explain(medicine: Medicine) -> str:
    facts = " ".join(sentence(part, medicine) for part in medicine.parts())
    return f"இப்போது {medicine.name} பற்றி கேளுங்கள். {facts}"


def ask(parts: list[Part]) -> str:
    """Ask for the instructions back. The app, not the patient, is on trial."""
    questions = ", ".join(QUESTIONS[part] for part in parts)
    return f"நான் சரியாக விளக்கினேனா என்று பார்க்க, உங்கள் சொந்த வார்த்தைகளில் சொல்லுங்கள்: {questions}?"


def _heard_words(part: Part, heard: Heard, medicine: Medicine) -> str | None:
    if part is Part.AMOUNT and heard.amount.value:
        return amount(heard.amount.value, medicine.unit)
    if part is Part.TIMES:
        if heard.times.slots:
            return times(heard.times.slots)
        if heard.times.per_day:
            return how_often(heard.times.per_day)
    if part is Part.FOOD and heard.food.value:
        return FOODS[heard.food.value]
    if part is Part.DAYS and heard.days.value:
        return length(heard.days.value)
    return None


def repair(medicine: Medicine, verdicts: dict[Part, Verdict], heard: Heard) -> str:
    """Explain again only what was missed."""
    lines = ["நல்ல முயற்சி. இதை இன்னும் தெளிவாகச் சொல்கிறேன்."]
    for part, verdict in verdicts.items():
        if verdict is Verdict.CORRECT:
            continue
        said = _heard_words(part, heard, medicine) if verdict is Verdict.WRONG else None
        if said:
            lines.append(f"எனக்குக் கேட்டது: {said}. ஆனால் மருந்துச் சீட்டில் வேறு மாதிரி இருக்கிறது.")
        lines.append(sentence(part, medicine))
    return " ".join(lines)


def well_done(medicine: Medicine) -> str:
    return f"மிகவும் நன்று! {medicine.name} பற்றி எல்லாவற்றையும் சரியாகச் சொன்னீர்கள்."


# The message a patient takes home.
HELLO = "வணக்கம். இது AI குரல். உங்கள் மருந்துகளைப் பற்றிக் கேளுங்கள்."
HEADINGS = {
    Slot.MORNING: "காலையில் எடுக்க வேண்டிய மருந்துகள்.",
    Slot.AFTERNOON: "மதியம் எடுக்க வேண்டிய மருந்துகள்.",
    Slot.EVENING: "மாலையில் எடுக்க வேண்டிய மருந்துகள்.",
    Slot.NIGHT: "இரவில் எடுக்க வேண்டிய மருந்துகள்.",
}
IF_UNSURE = "சந்தேகம் இருந்தால், டாக்டரிடம் அல்லது மருந்தாளரிடம் கேளுங்கள்."


def for_days(days: int) -> str:
    return length(days)


def dose(name: str, details: str) -> str:
    return f"{name}: {details}."


def as_told(name: str) -> str:
    return f"{name}: இதை உங்களுக்கு நேரில் விளக்கியபடியே எடுத்துக்கொள்ளுங்கள்."


# An answer from the patient's own doctor.
SAY_BACK = "இப்போது உங்கள் வார்த்தைகளில் சொல்லுங்கள், டாக்டர் என்ன சொன்னார்?"
NOT_SAID_WELL = "டாக்டரின் பதிலை என்னால் சரியாகச் சொல்ல முடியவில்லை. கிளினிக்கை அழையுங்கள்."


def doctor_says(name: str) -> str:
    """A pretend doctor has no name. The screen always says that it is a demo."""
    return f"{name} அவர்களின் பதில்:" if name else "உங்கள் டாக்டரின் பதில்:"


# A doctor reads the first aloud to add their voice, and hears the second in it. Patients hear the third before it.
MY_VOICE = "இது என் சொந்தக் குரல். என் பதில்களை என் நோயாளிகளுக்கு அவர்களின் மொழியில் இந்தக் குரலில் வாசித்துக் காட்ட நான் சம்மதிக்கிறேன். ஒவ்வொரு பதிலையும் அனுப்பும் முன் நானே சரிபார்க்கிறேன். என் குரலை எப்போது வேண்டுமானாலும் இங்கிருந்து நீக்கலாம்."
VOICE_TRY = "வணக்கம். சாப்பாட்டுக்குப் பிறகு ஒரு மாத்திரை போடுங்கள். என்னைக் கேட்காமல் மருந்தை நிறுத்தாதீர்கள்."
HELPER_HELLO = "வணக்கம். நான் ஒரு கணினி. டாக்டரிடம் எல்லாவற்றையும் சொல்ல உங்களுக்கு உதவுகிறேன். டாக்டரிடம் என்ன கேட்க விரும்புகிறீர்கள்?"
OWN_VOICE = "இது கணினி, டாக்டரின் குரலில் பேசுகிறது. பதிலை டாக்டரே சரிபார்த்தார்."

ICON = "டாக்டரிடம் கேளுங்கள்"  # under the icon on their home screen
WILL_CALL = {
    "clinic": "உங்களை அழைக்கும்படி உங்கள் கிளினிக்கிடம் சொல்லியிருக்கிறோம்.",
    "": "கிளினிக்கை அழையுங்கள், அல்லது வீட்டில் யாரிடமாவது உதவி கேளுங்கள்.",
}


def nobody(told: list[str]) -> str:
    """Promises only what really happened: `told` has the clinic, or nobody."""
    return f"இப்போது எந்த டாக்டரும் ஓய்வாக இல்லை. {WILL_CALL[' '.join(told)]} பதில் வந்தால் இங்கேயே தெரியும். அவசரம் என்றால் 112ஐ அழையுங்கள்."


# Said as soon as a question sounds like an emergency. The page shows the same words.
URGENT = "இது அவசரமாகத் தெரிகிறது. இங்கே பதிலுக்காகக் காத்திருக்காதீர்கள். உடனே 112-ஐ அழையுங்கள் அல்லது மருத்துவமனைக்குச் செல்லுங்கள்."

# Alerts: a title and a line. Never a name, a question or an answer.
ALERT_QUESTION = ("ஒரு நோயாளிக்கு உங்கள் உதவி தேவை", "கேள்வியையும் அறிக்கைகளையும் பார்க்கத் தொடுங்கள்.")
ALERT_URGENT = ("அவசரம்: நோயாளி ஆபத்தில் இருக்கலாம்", "உடனே பாருங்கள். 112-ஐ அழைக்கும்படி அவர்களிடம் சொல்லியுள்ளோம்.")  # never what is wrong with them
ALERT_BACK = ("நோயாளி உங்கள் பதிலைத் திரும்பச் சொன்னார்", "சரியாகப் புரிந்ததா என்று பார்க்கத் தொடுங்கள்.")
ALERT_ON = ("அறிவிப்புகள் இயங்குகின்றன", "நீங்கள் தேவைப்படும்போது இங்கே தெரியும்.")
ALERT_OFFER = ("ஒரு நோயாளிக்கு டாக்டர் தேவை", "அவர்களின் டாக்டர் வேலையாக இருக்கிறார். உதவத் தொடுங்கள்.")
ALERT_CALL = ("ஒரு நோயாளியை அழையுங்கள்", "இன்னும் எந்த டாக்டரும் பதில் சொல்லவில்லை. யார் என்று பார்க்கத் தொடுங்கள்.")
ALERT_ANSWER = ("உங்கள் டாக்டர் பதில் சொல்லிவிட்டார்", "கேட்கத் தொடுங்கள்.")
ALERT_HELPED = ("உங்கள் நோயாளிக்கு வேறொரு மருத்துவர் உதவினார்", "என்ன சொன்னார் என்று படிக்க தட்டுங்கள்.")
# Emails to a doctor.
MAIL_LET_IN = ("இப்போது நீங்கள் நோயாளிகளுக்குப் பதில் சொல்லலாம்", "உங்கள் பதிவு சரிபார்க்கப்பட்டது. நீங்கள் சேமித்த தனிப்பட்ட இணைப்பால் Samjhe? திறங்கள்.")
MAIL_END = "இந்த மின்னஞ்சலில் நோயாளியின் பெயரோ கேள்வியோ இருக்காது. இவற்றை நிறுத்த, உங்கள் பக்கத்தில் அமைப்புகளைத் திறங்கள்."
