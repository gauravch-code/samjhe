"""Does the app notice an emergency in a patient's question, and leave everyday questions alone?

    uv run python -m evals.urgent            # English, Hindi and Telugu
    uv run python -m evals.urgent kn ml or   # other languages. Saved replies are free.

The wording of the question was settled with the part "first", and "harder" was written afterwards. The limit was lowered
from 0.5 to 0.4 after seeing both, so these numbers may be a little too good. The sentences are ours, written in English. The app itself translates them into the other languages, so a wrong
translation can also be the reason for a mistake.
"""

import asyncio
import json
import sys
from pathlib import Path

from samjhe.languages import Language
from samjhe.questions import URGENT
from samjhe.sarvam import Sarvam, SarvamError

SENTENCES = json.loads(Path(__file__).with_name("urgent.json").read_text("utf-8"))
AT_ONCE = 2


async def main(languages: list[Language]) -> None:
    sarvam, turn = Sarvam(), asyncio.Semaphore(AT_ONCE)

    async def one(kind: str, sentence: str, language: Language):
        async with turn:
            for _ in range(6):
                try:
                    before = sarvam.spent
                    said = await sarvam.pass_on(sentence, Language.ENGLISH, language)
                    sure = await sarvam.urgent(said)
                    if sarvam.spent > before:
                        await asyncio.sleep(1)  # stay below the number of requests allowed in a minute
                    return kind, language, sentence, said, sure
                except SarvamError as error:
                    print(f"  {language}: {error.code}")
                    await asyncio.sleep(15)
            return kind, language, sentence, "", None

    rows = await asyncio.gather(*(one(kind, s, language) for language in languages for part in SENTENCES.values() for kind, all_ in part.items() for s in all_))
    for name, part in SENTENCES.items():
        for language in languages:
            here = [row for row in rows if row[1] == language and row[4] is not None and row[2] in part[row[0]]]
            yes, no = [r for r in here if r[0] == "emergency"], [r for r in here if r[0] == "everyday"]
            noticed, alarms = sum(r[4] >= URGENT for r in yes), sum(r[4] >= URGENT for r in no)
            print(f"{name}, {language}: noticed {noticed} of {len(yes)}, false alarms {alarms} of {len(no)}")
    for kind, language, sentence, said, sure in sorted(rows, key=lambda row: row[4] if row[4] is not None else -1):
        if sure is None or (sure >= URGENT) != (kind == "emergency"):
            print(f"{language} {kind} {sure if sure is None else round(sure, 2)} | {sentence} | {said}")
    print("lowest emergencies:", sorted(round(r[4], 2) for r in rows if r[0] == "emergency" and r[4] is not None)[:12])
    await sarvam.close()
    print("highest everyday:", sorted((round(r[4], 2) for r in rows if r[0] == "everyday" and r[4] is not None), reverse=True)[:12])


if __name__ == "__main__":
    asyncio.run(main([Language(code) for code in sys.argv[1:] or ("en", "hi", "te")]))
