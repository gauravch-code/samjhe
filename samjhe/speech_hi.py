"""Hindi sentences, built only from facts the helper confirmed."""

from .models import Food, Heard, Medicine, Part, Slot, Unit, Verdict

NUMBERS = ["", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस"]
FRACTIONS = {0.25: "चौथाई", 0.75: "पौन", 1.5: "डेढ़", 2.5: "ढाई"}
UNITS = {
    Unit.TABLET: ("गोली", "गोलियाँ"),
    Unit.CAPSULE: ("कैप्सूल", "कैप्सूल"),
    Unit.ML: ("मिलीलीटर", "मिलीलीटर"),
    Unit.DROP: ("बूँद", "बूँदें"),
}
HALF = "आधी"  # for "½", which the voice would leave out
SLOTS = {
    Slot.MORNING: "सुबह",
    Slot.AFTERNOON: "दोपहर में",
    Slot.EVENING: "शाम को",
    Slot.NIGHT: "रात को",
}
FOODS = {
    Food.BEFORE: "खाना खाने से पहले",
    Food.AFTER: "खाना खाने के बाद",
    Food.WITH: "खाने के साथ",
}
QUESTIONS = {
    Part.AMOUNT: "एक बार में कितनी लेनी है",
    Part.TIMES: "किस-किस समय लेनी है",
    Part.FOOD: "खाने से पहले लेनी है या बाद में",
    Part.DAYS: "कितने दिन लेनी है",
}

NOT_HEARD = "माफ़ कीजिए, मुझे आपकी आवाज़ ठीक से नहीं आई। एक बार फिर बताइए।"
ASK_A_PERSON = (
    "यह बात डॉक्टर या फ़ार्मासिस्ट से पूछना सबसे अच्छा है। "
    "मैं आपके साथ वाले व्यक्ति को बता रही हूँ।"
)
CALL_HELPER = "कोई बात नहीं। अब आपके साथ वाले व्यक्ति आपको यह फिर से समझाएँगे।"


def number(value: float) -> str:
    if value in FRACTIONS:
        return FRACTIONS[value]
    if value == int(value):
        value = int(value)
        return NUMBERS[value] if value < len(NUMBERS) else str(value)
    return f"साढ़े {number(int(value))}" if value % 1 == 0.5 and value > 3 else str(value)


def amount(value: float, unit: Unit) -> str:
    one, many = UNITS[unit]
    if value == 0.5:
        return f"{'आधी' if unit in (Unit.TABLET, Unit.DROP) else 'आधा'} {one}"
    return f"{number(value)} {one if value < 2 else many}"


def times(slots: list[Slot]) -> str:
    words = [SLOTS[slot] for slot in slots]
    return words[0] if len(words) == 1 else f"{', '.join(words[:-1])} और {words[-1]}"


def value(part: Part, medicine: Medicine) -> str:
    """The confirmed answer for one part, in a few words."""
    if part is Part.AMOUNT:
        return amount(medicine.amount, medicine.unit)
    if part is Part.TIMES:
        return times(medicine.times)
    if part is Part.FOOD:
        return FOODS[medicine.food]
    return f"{number(medicine.days)} दिन"


def sentence(part: Part, medicine: Medicine) -> str:
    """The confirmed instruction for one part, as something to say aloud."""
    words = value(part, medicine)
    if part is Part.AMOUNT:
        return f"एक बार में {words} लीजिए।"
    if part is Part.TIMES:
        return f"दिन में {number(len(medicine.times))} बार लेनी है, {words}।"
    if part is Part.FOOD:
        return f"{words} लेनी है।"
    return f"{for_days(medicine.days)} लेनी है।"


def explain(medicine: Medicine) -> str:
    facts = " ".join(sentence(part, medicine) for part in medicine.parts())
    return f"अब {medicine.name} के बारे में सुनिए। {facts}"


def ask(parts: list[Part]) -> str:
    """Ask for the instructions back. The app, not the patient, is on trial."""
    questions = ", ".join(QUESTIONS[part] for part in parts)
    return f"मैंने ठीक से समझाया या नहीं, यह देखने के लिए आप अपने शब्दों में बताइए: {questions}?"


def _heard_words(part: Part, heard: Heard, medicine: Medicine) -> str | None:
    if part is Part.AMOUNT and heard.amount.value:
        return amount(heard.amount.value, medicine.unit)
    if part is Part.TIMES:
        if heard.times.slots:
            return times(heard.times.slots)
        if heard.times.per_day:
            return f"दिन में {number(heard.times.per_day)} बार"
    if part is Part.FOOD and heard.food.value:
        return FOODS[heard.food.value]
    if part is Part.DAYS and heard.days.value:
        return f"{number(heard.days.value)} दिन"
    return None


def repair(medicine: Medicine, verdicts: dict[Part, Verdict], heard: Heard) -> str:
    """Explain again only what was missed."""
    lines = ["आपने अच्छी कोशिश की। एक बात मैं और साफ़ बताती हूँ।"]
    for part, verdict in verdicts.items():
        if verdict is Verdict.CORRECT:
            continue
        said = _heard_words(part, heard, medicine) if verdict is Verdict.WRONG else None
        if said:
            lines.append(f"मैंने सुना: {said}। लेकिन पर्चे के हिसाब से {sentence(part, medicine)}")
        else:
            lines.append(sentence(part, medicine))
    return " ".join(lines)


def well_done(medicine: Medicine) -> str:
    return f"बहुत बढ़िया! {medicine.name} की सारी बातें आपने सही बताईं।"


# The message a patient takes home.
HELLO = "नमस्ते। यह AI की आवाज़ है। अपनी दवाओं के बारे में सुनिए।"
HEADINGS = {
    Slot.MORNING: "सुबह की दवा।",
    Slot.AFTERNOON: "दोपहर की दवा।",
    Slot.EVENING: "शाम की दवा।",
    Slot.NIGHT: "रात की दवा।",
}
IF_UNSURE = "कोई शक हो, तो डॉक्टर या फ़ार्मासिस्ट से पूछिए।"


def for_days(days: int) -> str:
    return "सिर्फ़ एक दिन" if days == 1 else f"{number(days)} दिन तक"


def dose(name: str, details: str) -> str:
    return f"{name}: {details}।"


def as_told(name: str) -> str:
    return f"{name}: यह दवा वैसे ही लीजिए, जैसे आपको सामने समझाई गई।"


# An answer from the patient's own doctor.
SAY_BACK = "अब अपने शब्दों में बताइए, डॉक्टर ने क्या कहा?"
NOT_SAID_WELL = "मैं डॉक्टर का जवाब ठीक से नहीं बोल पाया। क्लिनिक को फ़ोन कीजिए।"


def doctor_says(name: str) -> str:
    """A pretend doctor has no name. The screen always says that it is a demo."""
    return f"{name} का जवाब है:" if name else "आपके डॉक्टर का जवाब है:"


# A doctor reads the first aloud to add their voice, and hears the second in it. Patients hear the third before it.
MY_VOICE = "यह मेरी अपनी आवाज़ है। मैं राज़ी हूँ कि समझे ऐप मेरे जवाब मेरे मरीज़ों को उनकी भाषा में इसी आवाज़ में पढ़कर सुनाए। हर जवाब भेजने से पहले उसकी जाँच मेरी ज़िम्मेदारी है। मेरी आवाज़ यहाँ से कभी भी हटाई जा सकती है।"
VOICE_TRY = "नमस्ते। खाने के बाद एक गोली लीजिए। मुझसे पूछे बिना दवा बंद मत कीजिए।"
HELPER_HELLO = "नमस्ते। मैं एक कंप्यूटर हूँ। डॉक्टर को पूरी बात बताने में मैं आपकी मदद करता हूँ। आपको डॉक्टर से क्या पूछना है?"
OWN_VOICE = "यह कंप्यूटर है, जो डॉक्टर की आवाज़ में बोल रहा है। जवाब डॉक्टर ने ख़ुद जाँचा है।"

ICON = "डॉक्टर से पूछिए"  # under the icon on their home screen
WILL_CALL = {
    "clinic": "हमने आपके क्लिनिक को बता दिया है कि वे आपको फ़ोन करें।",
    "": "क्लिनिक को फ़ोन कीजिए, या घर में किसी से मदद लीजिए।",
}


def nobody(told: list[str]) -> str:
    """Promises only what really happened: `told` has the clinic, or nobody."""
    return f"अभी कोई डॉक्टर ख़ाली नहीं है। {WILL_CALL[' '.join(told)]} अगर जवाब आया, तो यहीं दिखेगा। इमरजेंसी में 112 पर फ़ोन कीजिए।"


# Said as soon as a question sounds like an emergency. The page shows the same words.
URGENT = "यह गंभीर लगता है। यहाँ जवाब का इंतज़ार मत कीजिए। अभी 112 पर फ़ोन कीजिए या अस्पताल जाइए।"

# Alerts: a title and a line. Never a name, a question or an answer.
ALERT_QUESTION = ("एक मरीज़ को आपकी मदद चाहिए", "सवाल और रिपोर्ट देखने के लिए दबाइए।")
ALERT_URGENT = ("अर्जेंट: मरीज़ ख़तरे में हो सकते हैं", "अभी देखिए। उन्हें 112 पर फ़ोन करने को कहा गया है।")  # never what is wrong with them
ALERT_BACK = ("मरीज़ ने आपका जवाब दोहराया", "सही समझा या नहीं, देखने के लिए दबाइए।")
ALERT_ON = ("सूचनाएँ चालू हैं", "जब आपकी ज़रूरत होगी, यहाँ बताया जाएगा।")
ALERT_OFFER = ("एक मरीज़ को डॉक्टर चाहिए", "उनके अपने डॉक्टर व्यस्त हैं। मदद करने के लिए दबाइए।")
ALERT_CALL = ("एक मरीज़ को फ़ोन कीजिए", "अभी तक किसी डॉक्टर ने जवाब नहीं दिया। किसे फ़ोन करना है, यह देखने के लिए दबाइए।")
ALERT_ANSWER = ("आपके डॉक्टर का जवाब आ गया", "सुनने के लिए दबाइए।")
ALERT_HELPED = ("दूसरे डॉक्टर ने आपके मरीज़ की मदद की", "क्या बात हुई, पढ़ने के लिए दबाइए।")
# Emails to a doctor.
MAIL_LET_IN = ("अब आप मरीज़ों को जवाब दे सकते हैं", "आपका रजिस्ट्रेशन जाँच लिया गया है। अपने सेव किए हुए निजी लिंक से Samjhe? खोलिए।")
MAIL_END = "इस ईमेल में मरीज़ का नाम या सवाल कभी नहीं होता। ये ईमेल बंद करने के लिए अपने पेज पर सेटिंग खोलिए।"
