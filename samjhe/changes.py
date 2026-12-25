"""Did a translation change a number, a time of day, or a "before" or "after"?

Plain code compares the two texts, so that a doctor is told to look again. It cannot notice everything:
a lost "not", for example. Sarvam Prism is asked about that, and the doctor reads the translation back.
"""

import re

from .check import DAYS, FOOD_WORDS, WEEKS, every_number, numbers_said, slots_in_order
from .models import Food, Slot

# People say these in many ways, and a translation often swaps one for another.
HOURS = "one two three four five six seven eight nine ten eleven twelve".split()
SAME = [
    (rf"\b({'|'.join(HOURS)})(?=\s+[ap]\.?\s?m\b)", lambda hour: str(HOURS.index(hour[1].lower()) + 1)),  # "eight a.m."
    (r"\btonight\b", "night"),
    (r"\b(twice|both|couple)\b|दोनों|दुबारा|दोबारा|రెండిం\w*|రెండూ|రెండుసార్లు|இரண்டும்|இருமுறை", " 2 "),
    (r"అరగంట", "సగం గంట"),
    # "It makes you sleepy" is not a time of day.
    (r"\b(sleep|drows|bed)\w*|नींद|सोने|నిద్ర\w*|పడుకు\w*|தூக்க\w*|தூங்\w*", "·"),
    (r"\b(thrice)\b|तीनों|మూడుసార్లు|மூன்றும்", " 3 "),
    # Hindi "दो" is "two", but after a verb it is "please do": "लिख दो" is "write it".
    (r"((?:लिख|बता|कर|भेज|रोक|रख|दे|दिखा|समझा|मिला|डाल|हटा|सुना|बुला|छोड़|छोड़|रहने|जाने|करने|लेने|खाने|पीने|आने|होने|सोने)\s+)दो(?=\s*(?:[।.,!?]|$)|\s+(?:ना|न|कि|तो)\s)", r"\1"),
    (r"\b(\d+|[a-z]+) (days?|weeks?|months?|hours?|minutes?) ago\b", r"before \1 \2"),
    ("క్రితం", "ముందు"),
]

# When a clock time falls. Some hours have two names: 7 pm is evening to one person and night to another.
CLOCK = re.compile(r"\b(\d{1,2})(?:[:.]\d\d)?\s*([ap])\.?\s?m\b\.?", re.IGNORECASE)
LENGTHS = DAYS + WEEKS + tuple("month hour minute महीन घंट मिनट నెల గంట నిమిష மாத மணி நிமிட".split())
IN_SOME_DAYS = re.compile(r"\bin (?:a |an |\d+|[a-z]+) ?(?:days?|weeks?|months?|hours?|minutes?)\b", re.IGNORECASE)


def _plainer(text: str) -> str:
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
                if at == 0 or word == "बाद" and after.startswith("में"):
                    continue  # "first", "then", "later"
                if word == "पहले" and not (last in ("से", "के") or last.startswith(LENGTHS)):
                    continue  # "पहले मुझे देखना होगा" is "first I must see you"
                if food is Food.AFTER and (last.startswith(LENGTHS) or last == "के" and words[at - 2].startswith(LENGTHS)):
                    if IN_SOME_DAYS.search(other):
                        continue  # "in 3 days" and "after 3 days" are the same
            found.append(food)
    return found


def _turned(one: list, two: list) -> bool:
    """The same things, in another order."""
    return one != two and len(set(one)) > 1 and sorted(one) == sorted(two)


def differs(said: str, answer: str) -> bool:
    """True if a number, a time of day or a "before" or "after" may have changed on the way.

    "One" is left out, because "a tablet" and "one tablet" mean the same.
    """
    said, answer = _plainer(said), _plainer(answer)
    if every_number(said) - {1.0} != every_number(answer) - {1.0}:
        return True
    times, times_after = _times(said), _times(answer)
    if not _same_times(times, times_after):
        return True
    foods, foods_after = _before_and_after(said, answer), _before_and_after(answer, said)
    if set(foods) != set(foods_after) or _turned(foods, foods_after):
        return True
    # "2 in the morning and 3 at night": both orders may turn together, but not only one of them.
    amounts, amounts_after = numbers_said(said, in_order=True), numbers_said(answer, in_order=True)
    names, names_after = [min(slots) for slots in times], [min(slots) for slots in times_after]
    return len(set(names)) > 1 and _turned(amounts, amounts_after) != _turned(names, names_after)

