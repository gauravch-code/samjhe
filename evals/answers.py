"""Are a doctor's answers translated correctly, and is the doctor warned if not?

    uv run python -m evals.answers score hi te     # the 14 answers that nothing was chosen on
    uv run python -m evals.answers choose kn       # the 20 that the checks were improved with

It does what the app does with an answer, and prints every translation with its translation back. Somebody has to read
them: no program here knows which are right. One language costs about one rupee. Saved replies are free.
"""

import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace

from samjhe.languages import Language
from samjhe.questions import _better, _checked
from samjhe.sarvam import Sarvam, SarvamError

ANSWERS = json.loads(Path(__file__).with_name("answers.json").read_text("utf-8"))
ENGLISH = Language.ENGLISH


async def main(part: str, languages: list[Language]) -> None:
    sarvam, turn = Sarvam(), asyncio.Semaphore(2)
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(sarvam=sarvam)))

    async def one(said: str, language: Language):
        async with turn:
            for _ in range(6):
                try:
                    first = await _checked(request, said, await sarvam.pass_on(said, ENGLISH, language), ENGLISH, language)
                    return said, language, first, await _better(request, first, said, ENGLISH, language)
                except SarvamError as error:
                    print(f"  {language}: {error.code}")
                    await asyncio.sleep(10)
            return said, language, None, None

    rows = await asyncio.gather(*(one(said, language) for said in ANSWERS[part] for language in languages))
    await sarvam.close()
    done = [row for row in rows if row[3]]
    for said, language, first, best in done:
        notes = ["meaning may have changed"] * (best.meaning == "changed") + ["check the numbers"] * best.changed + ["second model"] * (best is not first)
        print(f"{language} | {said} | {best.answer} | {best.back} | {', '.join(notes)}")
    warned = sum(best.meaning == "changed" or best.changed for *_, best in done)
    print(f"{len(done)} of {len(rows)} translated, {sum(best is not first for *_, first, best in done)} by the second model, {warned} with a warning")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], [Language(code) for code in sys.argv[2:]]))
