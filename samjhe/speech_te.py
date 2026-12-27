"""Telugu sentences, built only from facts the helper confirmed. Mirrors speech_en."""

from .models import Food, Heard, Medicine, Part, Slot, Unit, Verdict

NUMBERS = ["", "ఒక", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది", "పది"]
FRACTIONS = {
    0.25: "పావు", 0.5: "సగం", 0.75: "ముప్పావు", 1.5: "ఒకటిన్నర", 2.5: "రెండున్నర",
    3.5: "మూడున్నర", 4.5: "నాలుగున్నర", 5.5: "ఐదున్నర", 6.5: "ఆరున్నర", 7.5: "ఏడున్నర",
    8.5: "ఎనిమిదిన్నర", 9.5: "తొమ్మిదిన్నర", 10.5: "పదిన్నర",
}
UNITS = {
    Unit.TABLET: ("మాత్ర", "మాత్రలు"),
    Unit.CAPSULE: ("క్యాప్సూల్", "క్యాప్సూల్స్"),
    Unit.ML: ("మిల్లీలీటర్", "మిల్లీలీటర్లు"),
    Unit.DROP: ("చుక్క", "చుక్కలు"),
}
HALF = "సగం"  # for "½", which the voice would leave out
SLOTS = {
    Slot.MORNING: "ఉదయం",
    Slot.AFTERNOON: "మధ్యాహ్నం",
    Slot.EVENING: "సాయంత్రం",
    Slot.NIGHT: "రాత్రి",
}
FOODS = {
    Food.BEFORE: "భోజనానికి ముందు",
    Food.AFTER: "భోజనం తర్వాత",
    Food.WITH: "భోజనంతో పాటు",
}
QUESTIONS = {
    Part.AMOUNT: "ఒకసారికి ఎంత తీసుకోవాలి",
    Part.TIMES: "ఏయే సమయాల్లో తీసుకోవాలి",
    Part.FOOD: "భోజనానికి ముందా, తర్వాతా",
    Part.DAYS: "ఎన్ని రోజులు తీసుకోవాలి",
}

NOT_HEARD = "క్షమించండి, మీ మాట సరిగ్గా వినిపించలేదు. ఇంకోసారి చెప్పండి."
ASK_A_PERSON = (
    "ఈ విషయం డాక్టర్‌ని లేదా ఫార్మసిస్ట్‌ని అడగడం మంచిది. "
    "మీతో ఉన్నవారికి నేను చెబుతున్నాను."
)
CALL_HELPER = "పర్వాలేదు. ఇప్పుడు మీతో ఉన్నవారు మీకు ఇది మళ్ళీ వివరిస్తారు."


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
    return ", ".join(SLOTS[slot] for slot in slots)


def how_often(count: int) -> str:
    return "రోజుకు ఒకసారి" if count == 1 else f"రోజుకు {number(count)} సార్లు"


def length(days: int) -> str:
    # "Only one day", so that it cannot be heard as "each day".
    return "ఒక రోజు మాత్రమే" if days == 1 else f"{number(days)} రోజులు"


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
        return f"ప్రతిసారి {words} తీసుకోవాలి."
    if part is Part.TIMES:
        if len(medicine.times) == 1:
            return f"రోజుకు ఒకసారి {words} తీసుకోవాలి."
        return f"{how_often(len(medicine.times))} తీసుకోవాలి: {words}."
    return f"{words} తీసుకోవాలి."


def explain(medicine: Medicine) -> str:
    facts = " ".join(sentence(part, medicine) for part in medicine.parts())
    return f"ఇప్పుడు {medicine.name} గురించి వినండి. {facts}"


def ask(parts: list[Part]) -> str:
    """Ask for the instructions back. The app, not the patient, is on trial."""
    questions = ", ".join(QUESTIONS[part] for part in parts)
    return f"నేను సరిగ్గా వివరించానో లేదో చూడటానికి, మీ మాటల్లో చెప్పండి: {questions}?"


def _heard_words(part: Part, heard: Heard, medicine: Medicine) -> str | None:
    if part is Part.AMOUNT and heard.amount.value:
        return amount(heard.amount.value, medicine.unit)
    if part is Part.TIMES:
        if heard.times.slots:
            return f"{times(heard.times.slots)} తీసుకోవాలి"
        if heard.times.per_day:
            return f"{how_often(heard.times.per_day)} తీసుకోవాలి"
    if part is Part.FOOD and heard.food.value:
        return FOODS[heard.food.value]
    if part is Part.DAYS and heard.days.value:
        return length(heard.days.value)
    return None


def repair(medicine: Medicine, verdicts: dict[Part, Verdict], heard: Heard) -> str:
    """Explain again only what was missed."""
    lines = ["బాగా ప్రయత్నించారు. ఇది ఇంకొంచెం స్పష్టంగా చెబుతాను."]
    for part, verdict in verdicts.items():
        if verdict is Verdict.CORRECT:
            continue
        said = _heard_words(part, heard, medicine) if verdict is Verdict.WRONG else None
        if said:
            lines.append(f"నాకు {said} అని వినిపించింది. కానీ మందుల చీటీలో వేరేలా ఉంది.")
        lines.append(sentence(part, medicine))
    return " ".join(lines)


def well_done(medicine: Medicine) -> str:
    return f"చాలా బాగుంది! {medicine.name} గురించి అన్నీ సరిగ్గా చెప్పారు."


# The message a patient takes home.
HELLO = "నమస్కారం. ఇది AI వాయిస్. మీ మందుల గురించి వినండి."
HEADINGS = {
    Slot.MORNING: "ఉదయం తీసుకోవాల్సిన మందులు.",
    Slot.AFTERNOON: "మధ్యాహ్నం తీసుకోవాల్సిన మందులు.",
    Slot.EVENING: "సాయంత్రం తీసుకోవాల్సిన మందులు.",
    Slot.NIGHT: "రాత్రి తీసుకోవాల్సిన మందులు.",
}
IF_UNSURE = "సందేహం ఉంటే, డాక్టర్‌ని లేదా ఫార్మసిస్ట్‌ని అడగండి."


def for_days(days: int) -> str:
    return length(days)


def dose(name: str, details: str) -> str:
    return f"{name}: {details}."


def as_told(name: str) -> str:
    return f"{name}: ఈ మందును మీకు నేరుగా చెప్పినట్టే తీసుకోండి."


# An answer from the patient's own doctor.
SAY_BACK = "ఇప్పుడు మీ మాటల్లో చెప్పండి, డాక్టర్ ఏం చెప్పారు?"
NOT_SAID_WELL = "డాక్టర్ జవాబుని నేను సరిగ్గా చెప్పలేకపోయాను. క్లినిక్‌కి ఫోన్ చేయండి."


def doctor_says(name: str) -> str:
    """A pretend doctor has no name. The screen always says that it is a demo."""
    return f"{name} గారి జవాబు:" if name else "మీ డాక్టర్ గారి జవాబు:"


# A doctor reads the first aloud to add their voice, and hears the second in it. Patients hear the third before it.
MY_VOICE = "ఇది నా సొంత గొంతు. నా జవాబులను నా పేషెంట్లకు వాళ్ళ భాషలో ఈ గొంతుతో చదివి వినిపించడానికి నేను ఒప్పుకుంటున్నాను. ప్రతి జవాబును పంపే ముందు నేనే సరిచూసుకుంటాను. నా గొంతును ఎప్పుడైనా ఇక్కడి నుంచి తీసేయవచ్చు."
VOICE_TRY = "నమస్కారం. భోజనం తర్వాత ఒక మాత్ర వేసుకోండి. నన్ను అడగకుండా మందు ఆపకండి."
HELPER_HELLO = "నమస్కారం. నేను కంప్యూటర్‌ని. డాక్టర్‌కి విషయమంతా చెప్పడానికి మీకు సహాయం చేస్తాను. మీరు డాక్టర్‌ని ఏం అడగాలనుకుంటున్నారు?"
OWN_VOICE = "ఇది కంప్యూటర్, డాక్టర్ గారి గొంతుతో మాట్లాడుతోంది. జవాబును డాక్టర్ గారే సరిచూశారు."

ICON = "డాక్టర్‌ని అడగండి"  # under the icon on their home screen
WILL_CALL = {
    "clinic": "మీకు ఫోన్ చేయమని మీ క్లినిక్‌కి చెప్పాం.",
    "": "క్లినిక్‌కి ఫోన్ చేయండి, లేదా ఇంట్లో ఎవరినైనా సహాయం అడగండి.",
}


def nobody(told: list[str]) -> str:
    """Promises only what really happened: `told` has the clinic, or nobody."""
    return f"ఇప్పుడు డాక్టర్లు ఎవరూ ఖాళీగా లేరు. {WILL_CALL[' '.join(told)]} జవాబు వస్తే ఇక్కడే కనిపిస్తుంది. ఎమర్జెన్సీ అయితే 112కి ఫోన్ చేయండి."


# Said as soon as a question sounds like an emergency. The page shows the same words.
URGENT = "ఇది అత్యవసరంలా ఉంది. ఇక్కడ జవాబు కోసం ఆగకండి. వెంటనే 112కి ఫోన్ చేయండి లేదా ఆసుపత్రికి వెళ్ళండి."

# Alerts: a title and a line. Never a name, a question or an answer.
ALERT_QUESTION = ("ఒక పేషెంట్‌కి మీ సహాయం కావాలి", "ప్రశ్న, రిపోర్టులు చూడటానికి నొక్కండి.")
ALERT_URGENT = ("అత్యవసరం: పేషెంట్ ప్రమాదంలో ఉండవచ్చు", "వెంటనే చూడండి. 112కి ఫోన్ చేయమని వారికి చెప్పాం.")  # never what is wrong with them
ALERT_BACK = ("పేషెంట్ మీ జవాబును తిరిగి చెప్పారు", "సరిగ్గా అర్థమైందో లేదో చూడటానికి నొక్కండి.")
ALERT_ON = ("అలర్ట్‌లు ఆన్ అయ్యాయి", "మీకు చెప్పాల్సింది ఉంటే ఇక్కడ అలర్ట్ వస్తుంది.")
ALERT_OFFER = ("ఒక పేషెంట్‌కి డాక్టర్ కావాలి", "వారి డాక్టర్ బిజీగా ఉన్నారు. సహాయం చేయడానికి నొక్కండి.")
ALERT_CALL = ("ఒక పేషెంట్‌కి ఫోన్ చేయండి", "ఇంకా డాక్టర్లు ఎవరూ జవాబివ్వలేదు. ఏ పేషెంట్‌కో చూడటానికి నొక్కండి.")
ALERT_ANSWER = ("మీ డాక్టర్ జవాబు ఇచ్చారు", "వినడానికి నొక్కండి.")
ALERT_HELPED = ("మీ పేషెంట్‌కు మరో డాక్టర్ సహాయం చేశారు", "ఏం చెప్పారో చదవడానికి నొక్కండి.")
# Emails to a doctor.
MAIL_LET_IN = ("ఇప్పుడు మీరు పేషెంట్లకు జవాబు ఇవ్వవచ్చు", "మీ రిజిస్ట్రేషన్ సరిచూశారు. మీరు సేవ్ చేసుకున్న ప్రైవేట్ లింక్‌తో Samjhe? తెరవండి.")
MAIL_END = "ఈ ఈమెయిల్‌లో పేషెంట్ పేరు గానీ ప్రశ్న గానీ ఎప్పుడూ ఉండదు. ఈ ఈమెయిల్స్ ఆపడానికి మీ పేజీలో సెట్టింగ్స్ తెరవండి."
