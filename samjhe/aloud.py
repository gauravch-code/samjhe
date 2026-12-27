"""Write a doctor's answer the way it must be spoken.

The AI voices silently leave out "½": "take ½ tablet" was heard as "take tablet", in Hindi, Telugu and
English. They also read "1-0-1" as one hundred and one, and "1.5 tablets" as "one point five". People say ఒకటిన్నర,
डेढ़, "one and a half". The screen still shows what the doctor sent.
"""

import re

from .languages import VOICES, Language, Voice
from .prescription import DOSES, FOUR, THREE, dose

_PARTS = {"½": 0.5, "¼": 0.25, "¾": 0.75, "1/2": 0.5, "1/4": 0.25, "3/4": 0.75}
_FRACTION = re.compile(r"(?<![\d/.])(?:(\d+)\s*)?(½|¼|¾|(?<!\d)(?:1/2|1/4|3/4)(?![\d/]))")


# "1.5 tablets" is one and a half. But "creatinine 1.5" and "1.5 mg" really are read as "one point five".
_COUNTED = (
    "tab|cap|spoon|teaspoon|tablespoon|cup|glass|hour|drop|strip|మాత్ర|ట్యాబ్లెట్|టాబ్లెట్|క్యాప్సూల్|చెంచా|స్పూన్|గంట|గ్లాస|కప్పు|చుక్క|"
    "गोली|गोलि|टैबलेट|कैप्सूल|चम्मच|घंट|गिलास|कप|बूँद|மாத்திரை|கேப்சூல்|ஸ்பூன்|கரண்டி|மணி|கப்|டம்ளர்|சொட்டு|"
    "ট্যাবলেট|ক্যাপসুল|বড|চামচ|কাপ|গ্লাস|ঘণ্টা|ঘন্টা|ফোঁটা|টি|টা|गोळी|गोळ्या|टॅबलेट|टॅब्लेट|कॅप्सूल|चमच|ग्लास|तास|थेंब|"
    "ગોળી|ટેબ્લેટ|ટેબલેટ|કેપ્સ્યુલ|ચમચી|કપ|ગ્લાસ|કલાક|ટીપ|ಮಾತ್ರೆ|ಟ್ಯಾಬ್ಲೆಟ್|ಕ್ಯಾಪ್ಸುಲ್|ಚಮಚ|ಕಪ್|ಲೋಟ|ಗಂಟೆ|ಹನಿ|"
    "ഗുളിക|ടാബ്|ക്യാപ്|സ്പൂൺ|കപ്പ്|ഗ്ലാസ്|മണിക്കൂ|തുള്ളി|ਗੋਲੀ|ਟੈਬਲੇਟ|ਟੈਬਲੈਟ|ਕੈਪਸੂਲ|ਚਮਚ|ਕੱਪ|ਗਲਾਸ|ਘੰਟ|ਬੂੰਦ|ଟାବଲେଟ|ଗୋଳି|ବଟିକା|କ୍ୟାପସୁଲ|ଚାମଚ|କପ|ଗ୍ଲାସ|ଘଣ୍ଟ|ଟୋପା|ବୁନ୍ଦା|ଟି|ଟା"
)
_DECIMAL = re.compile(rf"(?<![\d.,])(\d+\.(?:5|25|75)0?)(?=\s*(?:{_COUNTED}))", re.IGNORECASE)
# "ఉదయం 1.5, రాత్రి 1" and "1.5 in the morning" are tablets too, unless a strength follows.
_AT = "ఉదయం|మధ్యాహ్నం|సాయంత్రం|రాత్రి|सुबह|दोपहर|दोपहर में|शाम|शाम को|रात|रात को|காலையில்|மதியம்|மாலையில்|இரவில்"
_AT_A_TIME = re.compile(
    rf"(?:(?P<at>(?:{_AT}) )(?P<one>\d+\.5)(?=\s*(?:[,;.।]\s|[.।]?$|and |और |మరియు ))|(?<![\d.,])(?P<two>\d+\.5)(?= (?:in the (?:morning|afternoon|evening)|at night)))"
)


# The voices read "1 మాత్ర" as "number-one tablet" (ఒకటి). People say ఒక, and ஒரு in Tamil.
_ONE = {
    "te-IN": ("ఒక", re.compile(
        r"(?<![\d.,/:-])(?<!ype )(?<!టైప్ )1(?= (?:(?!లేదా|నుంచి|నుండి)[^\s\d.,;:]+ ){0,2}"
        r"(?:మాత్ర|ట్యాబ్లెట్|టాబ్లెట్|క్యాప్సూల్|చెంచా|స్పూన్|గ్లాసు|కప్పు|చుక్క|గంట|రోజు|వారం|నెల)(?![\u0c00-\u0c7f]))")),
    "ta-IN": ("ஒரு", re.compile(
        r"(?<![\d.,/:-])(?<!ype )(?<!டைப் )1(?= (?:(?!அல்லது|முதல்)[^\s\d.,;:]+ ){0,2}"
        r"(?:மாத்திரை|கேப்சூல்|ஸ்பூன்|கரண்டி|கப்|டம்ளர்|சொட்டு|மணி நேரம்|நாள்|வாரம்|மாதம்)(?![\u0b80-\u0bff]))")),
}


def _number(value: float, voice: Voice) -> str:
    """0.5, 1.5 and so on, as people say them."""
    if value == 0.5:
        return voice.words.HALF
    said = voice.words.number(value)
    return str(value) if said == str(value) else said


# What doctors write to each other. A patient would hear "take it BD".
_SHORT = [
    (r"\b(?:BD|BID|b\.d\.)(?!\w)", "twice a day"),
    (r"\b(?:TDS|TID|t\.d\.s\.)(?!\w)", "3 times a day"),
    (r"\bQID\b", "4 times a day"),
    (r"\bOD\b", "once a day"),
    (r"\bHS\b", "at bedtime"),
    (r"\b(?:SOS|PRN)\b(?: only\b)?", "only if needed"),
    (r"\b[Tt]abs?\b\.?", "tablet"),
    (r"\b[Cc]aps?\b\.?", "capsule"),
    (r"(?:\b[xX]|×) ?(\d+) ?(days?|weeks?|months?)\b", r"for \1 \2"),
    (r"(?:\b[xX]|×) ?(\d+)/7\b", r"for \1 days"),
]


def written_out(text: str) -> str:
    """Doctor's shorthand in words, before it is translated. The doctor still sees what the patient will hear."""
    if re.search("[\u0900-\u0d7f]", text):
        return text
    for short, words in _SHORT:
        text = re.sub(short, words, text)
    return _doses(text, VOICES[Language.ENGLISH])


def _doses(text: str, voice: Voice) -> str:
    slots = voice.words.SLOTS

    def doses(found: re.Match) -> str:
        amounts = [re.sub(r"^0?(\d?)\.5$", r"\1½", part) for part in found.groups() if part]
        named = zip(FOUR if len(amounts) == 4 else THREE, amounts, strict=True)
        # Tamil has two forms for each time of day.
        names = [(slots[slot] if isinstance(slots[slot], str) else slots[slot][0], amount) for slot, amount in named]
        english = voice.code == "en-IN"  # "1 in the morning", but "ఉదయం 1"
        # In Hindi "आधी रात" is midnight, so "सुबह आधी, रात को आधी" needs a word in between.
        between = " और " if voice.code == "hi-IN" else ", "
        return between.join(f"{amount} {name}" if english else f"{name} {amount}" for name, amount in names if dose(amount)) or found[0]

    return DOSES.sub(doses, text)


def aloud(text: str, voice: Voice) -> str:
    def fraction(found: re.Match) -> str:
        return f"{_number(int(found[1] or 0) + _PARTS[found[2]], voice)} "

    text = _FRACTION.sub(fraction, _doses(text, voice))
    text = _DECIMAL.sub(lambda found: f"{_number(float(found[1]), voice)} ", text)
    text = _AT_A_TIME.sub(lambda found: f"{found['at'] or ''}{_number(float(found['one'] or found['two']), voice)}", text)
    if voice.code in _ONE:
        one, before_a_thing = _ONE[voice.code]
        text = before_a_thing.sub(one, text)
    # Half an hour, a glass and a cup are "he" in Hindi. A tablet is "she".
    text = re.sub(r"आधी\s+(?=घंट|गिलास|कप|कैप्सूल|चम्मच)", "आधा ", text)
    text = re.sub(r"సగం\s+(?=గంట)", "అర", text)
    text = re.sub(" {2,}", " ", text)
    return re.sub(r" +(?=[ .,;:!?।]|$)", "", text)
