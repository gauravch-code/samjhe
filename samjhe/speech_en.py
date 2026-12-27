"""English sentences, built only from facts the helper confirmed. Mirrors speech_hi."""

from .models import Food, Heard, Medicine, Part, Slot, Unit, Verdict

NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]
UNITS = {
    Unit.TABLET: ("tablet", "tablets"),
    Unit.CAPSULE: ("capsule", "capsules"),
    Unit.ML: ("millilitre", "millilitres"),
    Unit.DROP: ("drop", "drops"),
}
HALF = "half"  # for "½", which the voice would leave out
SLOTS = {
    Slot.MORNING: "in the morning",
    Slot.AFTERNOON: "in the afternoon",
    Slot.EVENING: "in the evening",
    Slot.NIGHT: "at night",
}
FOODS = {Food.BEFORE: "before food", Food.AFTER: "after food", Food.WITH: "with food"}
COUNTS = ["", "once a day", "twice a day", "three times a day", "four times a day"]
QUESTIONS = {
    Part.AMOUNT: "how much you take each time",
    Part.TIMES: "at what times of the day",
    Part.FOOD: "before food or after food",
    Part.DAYS: "for how many days",
}

NOT_HEARD = "Sorry, I could not hear you properly. Please say it once more."
ASK_A_PERSON = (
    "It is best to ask a doctor or pharmacist about that. "
    "I am letting the person with you know."
)
CALL_HELPER = "That is all right. The person with you will now explain this to you again."


def number(value: float) -> str:
    if value == int(value):
        value = int(value)
        return NUMBERS[value] if value < len(NUMBERS) else str(value)
    if value > 1 and value % 1 == 0.5:
        return f"{number(int(value))} and a half"
    return {0.25: "a quarter", 0.75: "three quarters"}.get(value) or str(value)


def amount(value: float, unit: Unit) -> str:
    one, many = UNITS[unit]
    if value == 0.5:
        return f"half a {one}"
    if value < 1:
        return f"{number(value)} of a {one}" if value in (0.25, 0.75) else f"{value} {many}"
    return f"{number(value)} {one if value == 1 else many}"


def times(slots: list[Slot]) -> str:
    words = [SLOTS[slot] for slot in slots]
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} and {words[-1]}"


def length(days: int) -> str:
    return f"{number(days)} day{'' if days == 1 else 's'}"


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
        return f"Take {words} each time."
    if part is Part.TIMES:
        return f"Take it {COUNTS[len(medicine.times)]}, {words}."
    if part is Part.FOOD:
        return f"Take it {words}."
    return f"Take it for {words}."


def explain(medicine: Medicine) -> str:
    facts = " ".join(sentence(part, medicine) for part in medicine.parts())
    return f"Now listen to how to take {medicine.name}. {facts}"


def ask(parts: list[Part]) -> str:
    """Ask for the instructions back. The app, not the patient, is on trial."""
    questions = ", ".join(QUESTIONS[part] for part in parts)
    return f"I want to check that I explained it well. Please tell me in your own words: {questions}?"


def _heard_words(part: Part, heard: Heard, medicine: Medicine) -> str | None:
    if part is Part.AMOUNT and heard.amount.value:
        return amount(heard.amount.value, medicine.unit)
    if part is Part.TIMES:
        if heard.times.slots:
            return times(heard.times.slots)
        if heard.times.per_day:
            return f"{number(heard.times.per_day)} times a day"
    if part is Part.FOOD and heard.food.value:
        return FOODS[heard.food.value]
    if part is Part.DAYS and heard.days.value:
        return length(heard.days.value)
    return None


def repair(medicine: Medicine, verdicts: dict[Part, Verdict], heard: Heard) -> str:
    """Explain again only what was missed."""
    lines = ["Good try. Let me make this clearer."]
    for part, verdict in verdicts.items():
        if verdict is Verdict.CORRECT:
            continue
        said = _heard_words(part, heard, medicine) if verdict is Verdict.WRONG else None
        if said:
            lines.append(f"I heard: {said}. But the prescription says something else.")
        lines.append(sentence(part, medicine))
    return " ".join(lines)


def well_done(medicine: Medicine) -> str:
    return f"Very good! You said everything about {medicine.name} correctly."


# The message a patient takes home.
HELLO = "Hello. This is an AI voice. Here are your medicines."
HEADINGS = {
    Slot.MORNING: "Medicines to take in the morning.",
    Slot.AFTERNOON: "Medicines to take in the afternoon.",
    Slot.EVENING: "Medicines to take in the evening.",
    Slot.NIGHT: "Medicines to take at night.",
}
IF_UNSURE = "If you are unsure, ask your doctor or pharmacist."


def for_days(days: int) -> str:
    return "for one day only" if days == 1 else f"for {length(days)}"


def dose(name: str, details: str) -> str:
    return f"{name}: {details}."


def as_told(name: str) -> str:
    return f"{name}: take this one the way it was explained to you in person."


# An answer from the patient's own doctor.
SAY_BACK = "Now tell me in your own words: what did the doctor say?"
NOT_SAID_WELL = "I could not say your doctor's answer properly. Please call the clinic."


def doctor_says(name: str) -> str:
    """A pretend doctor has no name. The screen always says that it is a demo."""
    return f"{name} says:" if name else "Your doctor says:"


# A doctor reads the first aloud to add their voice, and hears the second in it. Patients hear the third before it.
MY_VOICE = "This is my own voice. I agree that Samjhe may use it to read my answers aloud to my patients, in the language they speak. Before I send an answer, I check it myself. I can delete my voice here at any time."
VOICE_TRY = "Hello. Take one tablet after food. Please do not stop it without asking me."
HELPER_HELLO = "Hello. I am a computer, and I help you tell your doctor everything. What do you want to ask the doctor?"
OWN_VOICE = "This is a computer speaking in the doctor's voice. The doctor checked the answer."

ICON = "Ask my doctor"  # under the icon on their home screen
WILL_CALL = {
    "clinic": "Your clinic has been asked to call you.",
    "": "Please call the clinic, or ask someone at home to help you.",
}


def nobody(told: list[str]) -> str:
    """Promises only what really happened: `told` has the clinic, or nobody."""
    return f"No doctor is free yet. {WILL_CALL[' '.join(told)]} If an answer comes, it will be here. In an emergency, call 112."


# Said as soon as a question sounds like an emergency. The page shows the same words.
URGENT = "This sounds urgent. Do not wait for an answer here. Call 112 or go to a hospital now."

# Alerts: a title and a line. Never a name, a question or an answer.
ALERT_QUESTION = ("A patient needs your help", "Tap to see the question and their reports.")
ALERT_URGENT = ("Urgent: a patient may be in danger", "Tap now. They were told to call 112.")  # never what is wrong with them
ALERT_BACK = ("A patient repeated your answer", "Tap to check that they understood.")
ALERT_ON = ("Alerts are on", "You will be told here when you are needed.")
ALERT_OFFER = ("A patient needs a doctor", "Their own doctor is busy. Tap to help.")
ALERT_CALL = ("A patient needs a call", "No doctor has answered yet. Tap to see who.")
ALERT_ANSWER = ("Your doctor has answered", "Tap to hear the answer.")
ALERT_HELPED = ("Another doctor helped your patient", "Tap to read what was said.")
# Emails to a doctor.
MAIL_LET_IN = ("You can now answer patients", "Your registration was checked. Open Samjhe? with the private link you saved.")
MAIL_END = "This email never says who the patient is or what they asked. To stop these emails, open Settings on your page."
