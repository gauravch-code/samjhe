"""Does the doctor's page point at what a patient got wrong, and leave right replies alone?

evals/compare.json has made-up answers with replies in seven languages: right, wrong, or with something left out.
Each reply is translated for the doctor first, as in the app. The prompt was written with the part marked
"choosing". Only the part marked "scoring" counts for docs/RESULTS.md.
Run `python -m evals.compare`, or `python -m evals.compare gemma scoring hi` for a doctor who speaks Hindi. It costs
about two rupees. The right words are only looked up for English. For others, it counts whether anything was marked.
"""

import asyncio
import json
import sys
from pathlib import Path

from samjhe import config
from samjhe.languages import Language
from samjhe.sarvam import Sarvam, SarvamError

CASES = json.loads((Path(__file__).parent / "compare.json").read_text("utf-8"))
MODEL = {"gemma": config.CHECK_MODEL, "sarvam": config.CHAT_MODEL}


async def main(model: str = "gemma", only: str = "all", doctor: str = "en") -> None:
    sarvam, turns, reads = Sarvam(), asyncio.Semaphore(3), Language(doctor)

    async def ask(case: dict, reply: list) -> tuple:
        language, kind, words, about = reply
        async with turns:
            for _ in range(4):
                try:
                    said = await sarvam.pass_on(case["said"], Language.ENGLISH, reads)
                    shown = await sarvam.pass_on(words, Language(language), reads)
                    return {**case, "said": said}, language, kind, about, shown, await sarvam.compare(said, shown, model=MODEL[model])
                except SarvamError as error:
                    last = error.code
                    await asyncio.sleep(4)
            return case, language, kind, about, last, None

    results = await asyncio.gather(*(ask(case, reply) for case in CASES if only in ("all", case["set"]) for reply in case["replies"]))
    for part in ("choosing", "scoring"):
        for kind in ("right", "wrong", "missing"):
            rows = [row for row in results if row[0]["set"] == part and row[2] == kind and row[5] is not None]
            good = 0
            for case, language, _, about, shown, marks in rows:
                words = " ".join(f"{one.doctor} {one.patient}" for one in marks if (kind == "wrong") == bool(one.patient)).lower()
                looked_for = about.split("|") if reads == Language.ENGLISH else [""]
                fine = not marks if kind == "right" else bool(words) and any(word.lower() in words for word in looked_for)
                good += fine
                if not fine:
                    print(f"  not so, {kind}, {language}: {case['said']} | {shown} | {[(one.doctor, one.patient) for one in marks]}")
            if rows:
                print(f"{part}, {kind}: {good} of {len(rows)} " + ("with nothing marked" if kind == "right" else "with the right words marked"))
    print("not answered:", [row[4] for row in results if row[5] is None], f"cost: {sarvam.spent:.2f} rupees")
    await sarvam.close()


asyncio.run(main(*sys.argv[1:]))
