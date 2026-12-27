"""Does the app notice that a doctor sends the patient to a hospital now? Then the patient does not have to say it back.

    uv run python -m evals.go_now            # in the four languages of doctors. Saved replies are free.

The sentences are ours, written in English and translated by the app itself.
"""

import asyncio
import json
from pathlib import Path

from samjhe.languages import Language
from samjhe.questions import GO_NOW
from samjhe.sarvam import Sarvam

SENTENCES = json.loads(Path(__file__).with_name("go_now.json").read_text("utf-8"))


async def main() -> None:
    sarvam, turn = Sarvam(), asyncio.Semaphore(2)

    async def one(kind: str, sentence: str, language: Language):
        async with turn:
            before = sarvam.spent
            said = await sarvam.pass_on(sentence, Language.ENGLISH, language)
            sure = await sarvam.go_now(said)
            if sarvam.spent > before:
                await asyncio.sleep(0.5)  # stay below the number of requests allowed in a minute
            return kind, language, sentence, said, sure

    rows = await asyncio.gather(*(one(kind, s, Language(code)) for code in ("en", "hi", "te", "ta") for kind, all_ in SENTENCES.items() for s in all_))
    for kind in SENTENCES:
        right = [row for row in rows if row[0] == kind and (row[4] >= GO_NOW) == (kind == "now")]
        print(f"{kind}: right {len(right)} of {len([row for row in rows if row[0] == kind])}")
    for kind, language, sentence, said, sure in rows:
        if (sure >= GO_NOW) != (kind == "now"):
            print(f"{language} {kind} {sure:.2f} | {sentence} | {said}")
    print("lowest now:", sorted(round(r[4], 2) for r in rows if r[0] == "now")[:8], "highest later:", sorted((round(r[4], 2) for r in rows if r[0] == "later"), reverse=True)[:8])
    await sarvam.close()


if __name__ == "__main__":
    asyncio.run(main())
