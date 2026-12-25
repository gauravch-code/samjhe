"""Does Sarvam Prism notice when a translation changed the meaning?

evals/meaning.json has made-up sentences with a right and a wrong translation each. The question for Prism and
the limit were chosen on the part marked "choosing". Only the part marked "scoring" counts for the README.
Run `python -m evals.meaning`. It costs less than one rupee, and saved replies are free.
"""

import asyncio
import json
from pathlib import Path

from samjhe.questions import SAME_MEANING
from samjhe.sarvam import Sarvam

PAIRS = json.loads((Path(__file__).parent / "meaning.json").read_text("utf-8"))


async def main() -> None:
    sarvam, turns = Sarvam(), asyncio.Semaphore(2)

    async def ask(pair: dict, which: str) -> tuple[dict, str, float]:
        async with turns:
            before = sarvam.spent
            sure = await sarvam.same_meaning(pair["said"], pair[which])
            if sarvam.spent > before:
                await asyncio.sleep(0.5)  # stay below the number of requests allowed in a minute
            return pair, which, sure

    results = await asyncio.gather(*(ask(pair, which) for pair in PAIRS for which in ("right", "wrong")))
    await sarvam.close()
    for part in ("choosing", "scoring"):
        for which, label in (("wrong", "changed meanings noticed"), ("right", "right translations with a false alarm")):
            rows = [(pair, sure) for pair, kind, sure in results if kind == which and pair["set"] == part]
            alarms = sum(sure < SAME_MEANING for _, sure in rows)
            print(f"{part}: {alarms} of {len(rows)} {label}")
            for pair, sure in rows:
                if (sure < SAME_MEANING) != (which == "wrong"):
                    print(f"    not so: {sure:.2f} {pair['change']}: {pair['said'][:60]} -> {pair[which][:60]}")
        middle = sorted((sure, pair["change"], which) for pair, which, sure in results if pair["set"] == part and 0.15 < sure < 0.85)
        print(f"{part}: closest to the limit: {[(round(a, 2), b, c) for a, b, c in middle]}")


asyncio.run(main())
