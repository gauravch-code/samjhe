"""Did a translation, or the AI voice, change a number, a time of day, a "before" or "after", or lose a "yes" or "no"?

Plain code compares the two texts, so that a doctor is told to look again. It cannot notice everything:
a "not" lost in the middle, for example. Sarvam Prism is asked about that, and the doctor reads the translation back.
"""

import re

from .check import DAYS, FOOD_WORDS, NUMBERS, SLOT_WORDS, WEEKS, _numbers, _plain, every_number, numbers_said, slots_in_order
from .known import in_english_words
from .models import Food, Slot

# People say these in many ways, and a translation often swaps one for another.
SAME = [
    (r"\btonight\b", "night"),
    (r"\b(twice|both|couple)\b|दोनों|दुबारा|दोबारा|రెండిం\w*|రెండూ|రెండుసార్లు|இரண்டும்|இருமுறை", " 2 "),
    (r"అరగంట", "సగం గంట"),
    # A quarter of a tablet. "A quarter past eight" and "పావు తక్కువ ఎనిమిది" are times.
    (r"\bthree[ -]quarters?\b|ముప్పావు|तीन चौथाई|\bपौन(?=\s)|முக்கால்", " 0.75 "),
    (r"\b(?:a |one )?quarter\b(?! past| to)|(?<![\u0c00-\u0c7f])పావు(?! ?తక్కువ)(?![\u0c00-\u0c7f])|चौथाई|(?<![\u0b80-\u0bff])கால்(?= (?:மாத்|ஸ்பூ|கப்))", " 0.25 "),
    # "It makes you sleepy" is not a time of day.
    (r"\b(sleep|drows|bed)\w*|नींद|सोने|నిద్ర\w*|పడుకు\w*|தூக்க\w*|தூங்\w*", "·"),
    # One word in most Indian languages, without an "after" or a "before"
    (r"\bday after tomorrow\b", "·"),
    ("இன்றிரவு", "இரவு"),
    (r"\b(thrice)\b|तीनों|మూడుసార్లు|மூன்றும்", " 3 "),
    # Hindi "दो" is "two", but after a verb it is "please do": "लिख दो" is "write it".
    (r"((?:लिख|बता|कर|भेज|रोक|रख|दे|दिखा|समझा|मिला|डाल|हटा|सुना|बुला|छोड़|छोड़|रहने|जाने|करने|लेने|खाने|पीने|आने|होने|सोने)\s+)दो(?=\s*(?:[।.,!?]|$)|\s+(?:ना|न|कि|तो)\s)", r"\1"),
    (r"\b(\d+|[a-z]+) (days?|weeks?|months?|hours?|minutes?) ago\b", r"before \1 \2"),
    ("క్రితం", "ముందు"),
    # "Only two", "only three" and so on.
    *((rf"(?<![\u0c00-\u0c7f]){only}(?![\u0c00-\u0c7f])", f" {number} ") for number, only in enumerate("ఒకటే రెండే మూడే నాలుగే ఐదే ఆరే".split(), 1)),
    # "Four years old" is one word.
    *((rf"(?<![\u0c00-\u0c7f]){years}(?:ే|ి)ళ్[లళ]", f" {number} ") for number, years in enumerate("రెండ మూడ నాలుగ ఐద ఆర ఏడ ఎనిమిద తొమ్మిద పద".split(), 2)),
    # "At three", "at four" and so on.
    *((rf"(?<![\u0c00-\u0c7f]){at}(?:ింటికి|ికి|ుకి)(?![\u0c00-\u0c7f])", f" {number} ") for number, at in enumerate("మూడ నాలుగ ఐద ఆర ఏడ ఎనిమిద తొమ్మిద పద పదకొండ పన్నెండ".split(), 3)),
]

# When a clock time falls. Some hours have two names: 7 pm is evening to one person and night to another.
CLOCK = re.compile(r"\b(\d{1,2})(?:[:.]\d\d)?\s*([ap])\.?\s?m\b\.?", re.IGNORECASE)
LENGTHS = DAYS + WEEKS + tuple("month hour minute महीन घंट मिनट నెల గంట నిమిష மாத மணி நிமிட".split())
IN_SOME_DAYS = re.compile(r"\b(?:in|every) (?:a |an |\d+|[a-z]+) ?(?:days?|weeks?|months?|hours?|minutes?)\b", re.IGNORECASE)


# The same number can be written in many ways: "98480 12345", "8:30" and "half past eight", "three hundred and twenty five".
PHONE = re.compile(r"(?<![\d.,/])\d(?:[ -]?\d){9,}(?![.,/]?\d)")
QUARTER_PAST = {"00": "", "15": ".25", "30": ".50", "45": ".75"}
HALF_PAST = re.compile(r"\b(\d{1,2}):(00|15|30|45)(?!\d)|\b(\d{1,2})\.(00|15|30|45)(?=\s*[ap]\.?\s?m\b)", re.IGNORECASE)
ENGLISH = {word: number for word, number in NUMBERS.items() if word.isascii() and number >= 1 and number not in (100, 1000)}
LARGE = {"thousand": 1_000, "lakh": 100_000}
DIGITS = {"zero": "0", "oh": "0", **{word: str(number) for word, number in ENGLISH.items() if number < 10}}
ONE_BY_ONE = re.compile(rf"\b(?:{'|'.join(DIGITS)})(?:[ -](?:{'|'.join(DIGITS)})){{5,}}\b", re.IGNORECASE)
# "7 గంటల 45 నిమిషాలకు" and "7 बजकर 45 मिनट" are 7:45.
HOUR_AND_MINUTES = re.compile(r"\b(\d{1,2}) (?:గంట\S*|बजकर|घंटे|மணி) (15|30|45)(?= ?(?:నిమిష|मिनट|நிமிட))")
HOURS = [word for word, number in ENGLISH.items() if number <= 12]
SPOKEN_HOUR = re.compile(rf"\b({'|'.join(HOURS)}|1[0-2]|[1-9])(?: (fifteen|thirty|forty[ -]five))?(?=\s+[ap]\.?\s?m\b)|\b({'|'.join(HOURS)}) (thirty|forty[ -]five)(?! ?m)", re.IGNORECASE)
_WORD = rf"(?:{'|'.join(sorted(ENGLISH, key=len, reverse=True))})"
HUNDREDS = re.compile(rf"\b(?:{_WORD}[ -])*(?:hundred|thousand|lakh)\b(?:[ -](?:and )?(?:{_WORD}|hundred|thousand|lakh)\b)*", re.IGNORECASE)


def _hour(found: re.Match) -> str:
    hour, past = found[1] or found[3], (found[2] or found[4] or "").lower()
    return f"{ENGLISH.get(hour.lower()) or hour}{'.25' if past == 'fifteen' else '.50' if past == 'thirty' else '.75' if past else ''}"


def _hundreds(found: re.Match) -> str:
    total = part = 0
    for word in re.split("[ -]", found[0].lower()):
        if word in LARGE:
            total, part = total + (part or 1) * LARGE[word], 0
        elif word == "hundred":
            part = (part or 1) * 100
        elif word != "and":
            part += int(ENGLISH[word])
    return str(total + part)


def _same_numbers(text: str) -> str:
    text = ONE_BY_ONE.sub(lambda found: "".join(DIGITS[word] for word in re.split("[ -]", found[0].lower())), text)
    text = HOUR_AND_MINUTES.sub(lambda found: f"{found[1]}{QUARTER_PAST[found[2]]} ", text)
    text = PHONE.sub(lambda found: re.sub("[ -]", "", found[0]), text)
    text = HALF_PAST.sub(lambda found: f"{found[1] or found[3]}{QUARTER_PAST[found[2] or found[4]]}", text)
    return HUNDREDS.sub(_hundreds, SPOKEN_HOUR.sub(_hour, text))


def _plainer(text: str) -> str:
    text = _same_numbers(text)
    for words, same in SAME:
        text = re.sub(words, same, text, flags=re.IGNORECASE)
    return text


def _on_the_clock(hour: int, half: str) -> set[Slot]:
    if half == "a":
        return {Slot.NIGHT} if hour == 12 else {Slot.NIGHT, Slot.MORNING} if hour < 5 else {Slot.MORNING}
    if hour == 12 or hour < 4:
        return {Slot.AFTERNOON}
    return {Slot.AFTERNOON, Slot.EVENING} if hour < 6 else {Slot.EVENING, Slot.NIGHT} if hour < 9 else {Slot.NIGHT}


def _times(text: str) -> list[set[Slot]]:
    """Every time of day, in order. "9 pm at night" is one time, not two."""
    found: list[tuple[set[Slot], bool]] = []
    at = 0
    pieces = []
    for clock in CLOCK.finditer(text):
        pieces += [(slots, False) for slots in slots_in_order(text[at : clock.start()])]
        pieces.append((_on_the_clock(int(clock[1]) % 24, clock[2].lower()), True))
        at = clock.end()
    pieces += [(slots, False) for slots in slots_in_order(text[at:])]
    for slots, clock in pieces:
        if found and (clock or found[-1][1]) and found[-1][0] & slots:
            found[-1] = (found[-1][0] & slots, False)
        elif not found or found[-1][0] != slots:
            found.append((slots, clock))
    return [slots for slots, _ in found]


def _same_times(one: list[set[Slot]], two: list[set[Slot]]) -> bool:
    """In any order: the order alone is looked at together with the amounts."""
    left = list(two)
    for slots in sorted(one, key=len):
        match = next((other for other in left if other & slots), None)
        if match is None and not any(other & slots for other in two):
            return False
        if match is not None:
            left.remove(match)
    return all(any(slots & other for other in one) for slots in left)


THAN_BEFORE = re.compile(r"\b(?:than|as) before\b", re.IGNORECASE)

NOT = [[word] for word in "नहीं मत కాదు వద్దు இல்லை வேண்டாம்".split()]


def _before_and_after(text: str, other: str) -> list[Food]:
    """Every "before" and "after", in order, without the ones that only mean "first", "then" or "later"."""
    found = []
    for clause in re.split(r"[.,!?;:।\n]+|\band\b|\bthen\b", text.lower()):
        words = clause.split()
        for at, word in enumerate(words):
            food = next((food for food, options in FOOD_WORDS.items() if word in options), None)
            last, after = words[at - 1] if at else "", words[at + 1] if at + 1 < len(words) else ""
            if food is None:
                continue
            if not word.isascii():
                later = words[at + 2 : at + 3] if after.startswith("में") else words[at + 1 : at + 2]
                if (at == 0 or word == "बाद" and after.startswith("में")) and later not in NOT:
                    continue  # "first", "then", "later". But "before food, not after" really is "after".
                if food is Food.BEFORE and "·" in "".join(words[max(at - 2, 0) : at]):
                    continue  # "before sleeping" is "at bedtime"
                if food is Food.AFTER and last in ("ఆ", "उसके", "इसके"):
                    continue  # "after that" is "then"
                if word == "पहले" and not (last in ("से", "के") or last.startswith(LENGTHS)):
                    continue  # "पहले मुझे देखना होगा" is "first I must see you"
                if food is Food.AFTER and (last.startswith(LENGTHS) or last == "के" and words[at - 2].startswith(LENGTHS)):
                    if IN_SOME_DAYS.search(other):
                        continue  # "in 3 days" and "after 3 days" are the same
            elif food is Food.AFTER and after in ("that", "this") or food is Food.BEFORE and "·" in "".join(words[at + 1 : at + 4]):
                continue
            found.append(food)
    return found


def _turned(one: list, two: list) -> bool:
    """The same things, in another order."""
    return one != two and len(set(one)) > 1 and sorted(one) == sorted(two)


# "2 tablets at noon" once came back in Odia as "2 times a day". The number is the same, so it needs a look of its own.
HOW_OFTEN = re.compile(r"(?<![\d.])(?:[2-9]|1\d) ?(?:times?\b|बार|दफ़ा|दफा|సార్లు|முறை|தடவை|வேளை)")
OFTEN_IN_ENGLISH = re.compile(r"\b(?:times?|twice|thrice|once|doses?)\b", re.IGNORECASE)


def _became_how_often(said: str, answer: str, said_in: str, answer_in: str) -> bool:
    """Only against English, where every way of saying it is known. "দুবার" is one word that only counts as a number."""
    if (said_in == "en") == (answer_in == "en"):
        return False
    english, other = (said, answer) if said_in == "en" else (answer, said)
    return bool(HOW_OFTEN.search(_plainer(in_english_words(other, answer_in if said_in == "en" else said_in)))) and not OFTEN_IN_ENGLISH.search(english)


# "For one week" once vanished from a Hindi answer. "One" does not count as a number, so these words need a look of their own.
# Not "day": "3 times a day" is said without it in many languages. Telugu "వారు" is "they", and Tamil "மாத்திரை" is a tablet.
HOW_LONG = [
    re.compile(r"\bweek|हफ\u093c?्त|सप्ताह|(?<![\u0c00-\u0c7f])వార(?:ం|ాల|ాని)|(?<![\u0b80-\u0bff])வார(?:ம|த்|ங்)", re.IGNORECASE),
    re.compile(r"\bmonth|महीन|(?<![\u0900-\u097f])माह|(?<![\u0c00-\u0c7f])నెల|(?<![\u0b80-\u0bff])மா[தச](?:ம|த்|ங்)", re.IGNORECASE),
]
# "8 గంటలకు" is a clock time, so an hour only counts where the word cannot be one.
AN_HOUR, ANY_HOUR = re.compile(r"\bhour|घंट", re.IGNORECASE), re.compile(r"\bhour|घंट|గంట|மணி", re.IGNORECASE)


def _lost_how_long(one: str, two: str) -> bool:
    """Is a week, a month or an hour in only one of the two?"""
    if any(bool(length.search(one)) != bool(length.search(two)) for length in HOW_LONG):
        return True
    return any(AN_HOUR.search(a) and not ANY_HOUR.search(b) for a, b in ((one, two), (two, one)))


SENTENCE = re.compile(r"[.!?।]+(?=\s|$)")


def _lost_a_sentence(one: str, two: str) -> bool:
    """"Should I wait till tomorrow? My heart is beating very fast" once kept only its first half."""
    count, other = len(SENTENCE.findall(one)), len(SENTENCE.findall(two))
    return count > max(other, 1) and len(two) < len(one) * 0.5


def differs(said: str, answer: str, said_in: str = "", answer_in: str = "") -> bool:
    """True if a number, a time of day or a "before" or "after" may have changed on the way.

    "One" is left out, because "a tablet" and "one tablet" mean the same.
    """
    if _became_how_often(said, answer, said_in, answer_in) or _lost_a_sentence(said, answer) or _lost_a_sentence(answer, said):
        return True
    said, answer = _plainer(in_english_words(said, said_in, answer)), _plainer(in_english_words(answer, answer_in, said))
    if _lost_how_long(said, answer) or every_number(said) - {1.0} != every_number(answer) - {1.0}:
        return True
    times, times_after = _times(said), _times(answer)
    if not _same_times(times, times_after):
        return True
    foods, foods_after = _before_and_after(said, answer), _before_and_after(answer, said)
    if THAN_BEFORE.search(said) or THAN_BEFORE.search(answer):  # many languages say it with another word
        foods, foods_after = ([food for food in one if food is not Food.BEFORE] for one in (foods, foods_after))
    if set(foods) != set(foods_after) or _turned(foods, foods_after):
        return True
    # "2 in the morning and 3 at night": both orders may turn together, but not only one of them.
    # A strength such as "Dolo 650" may stand anywhere, and is not an amount.
    amounts, amounts_after = ([n for n in numbers_said(text, in_order=True) if n < 100] for text in (said, answer))
    names, names_after = [min(slots) for slots in times], [min(slots) for slots in times_after]
    return len(set(names)) > 1 and _turned(amounts, amounts_after) != _turned(names, names_after)


YES = r"yes|yeah|yep|हाँ|हां|जी हाँ|जी हां|जी(?!\s+नहीं)|अवश्य|అవును|అవునండి|సరే|సరేనండి|ஆமாம்|ஆம்|சரி"
NO = "no|nope|नहीं|जी नहीं|ना|వద్దు|వద్దండి|లేదు|లేదండి|కాదు|కాదండి|வேண்டாம்|இல்லை|கூடாது"
# A word of its own: "No, use water". "No painkiller" and "नहीं लेना है" are only the start of a longer thought.
OPENS = re.compile(rf"\s*(?:(?P<yes>{YES})|(?P<no>{NO}))\s*(?:[.,!;:।–—-]|$|please\b)", re.IGNORECASE)
BEGINS = re.compile(rf"\s*(?:(?P<yes>{YES})|(?P<no>{NO}|do not|don['’]t))(?![\w\u0900-\u0d7f])", re.IGNORECASE)


def lost_yes_or_no(said: str, answer: str, said_in: str = "", answer_in: str = "") -> bool:
    """True if somebody began with a clear "yes" or "no" and the translation does not."""
    said, answer = in_english_words(said, said_in), in_english_words(answer, answer_in)
    opened = OPENS.match(said)
    begins = opened and BEGINS.match(answer)
    return bool(opened) and (not begins or begins.lastgroup != opened.lastgroup)


# The first word or two, up to a comma or a full stop, with more after it
FIRST_WORDS = re.compile(r"\s*([^\s,.।!]+(?: [^\s,.।!]+)?)\s*[,.।!]\s+(?=\S)")


def without_extra_no(said: str, answer: str, said_in: str, answer_in: str) -> str:
    """The answer without a "no" at its start that nobody said: "Rest for 3 days" once became "No, rest for 3 days" in Bengali.

    Only for English, where it is plain that there was none. If a "not" or "never" stands near the start, nothing is cut.
    """
    start = FIRST_WORDS.match(answer)
    if said_in != "en" or not start or re.search(r"\b(no|not|never|nope|none|nothing|cannot)\b|n['’]t\b", " ".join(said.split()[:5]), re.IGNORECASE):
        return answer
    opened = OPENS.match(in_english_words(start[1] + ",", answer_in))
    return answer[start.end():] if opened and opened.lastgroup == "no" else answer


def _in_order(text: str) -> list[float | str]:
    """Every number, time of day, "before" and "after", one after the other. "One" is left out, as in `differs`."""
    text = re.sub(r"(?<=\d)\s*([ap])\.?\s?m\b\.?", r" \1m", _plainer(text), flags=re.IGNORECASE)
    kinds = {slot: tuple(words.split()) for slot, words in SLOT_WORDS.items()}
    named = [
        next((kind for kind, starts in kinds.items() if word.startswith(starts)), None)
        or next((food for food, options in FOOD_WORDS.items() if word in options), None)
        or (word if word in ("am", "pm") else None)
        for word in _plain(text).split()
    ]
    return [number for number, _ in _numbers(text) if number != 1] + [name for name in named if name]


def misspoken(text: str, heard: str, code: str = "") -> bool:
    """Did the AI voice say what is written? Both are in the same language, so everything must be there, in order.

    Speech recognition sets commas as it likes, so they do not count.
    """
    return _in_order(in_english_words(text, code)) != _in_order(in_english_words(heard, code))
