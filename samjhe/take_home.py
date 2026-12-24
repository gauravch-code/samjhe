"""The spoken message a patient takes home, arranged by time of day."""

from types import ModuleType

from .models import SLOT_ORDER, Part, TakeHome


def message(words: ModuleType, wanted: TakeHome) -> str:
    """Build the message only from confirmed facts, in one language.

    A reminder is about one time of day, so it is short and leaves out the number of days.
    """
    reminder = wanted.only is not None
    lines = [] if reminder else [words.HELLO]
    for slot in [wanted.only] if reminder else SLOT_ORDER:
        due = [medicine for medicine in wanted.medicines if slot in medicine.times]
        if not due:
            continue
        lines.append(words.HEADINGS[slot])
        for medicine in due:
            details = [words.value(Part.AMOUNT, medicine)]
            if medicine.food:
                details.append(words.value(Part.FOOD, medicine))
            if medicine.days and not reminder:
                details.append(words.for_days(medicine.days))
            lines.append(words.dose(medicine.name, ", ".join(details)))
    if not reminder:
        # Named, so that the message never sounds complete when it is not.
        lines += [words.as_told(name) for name in wanted.in_person]
    return " ".join([*lines, words.IF_UNSURE])
