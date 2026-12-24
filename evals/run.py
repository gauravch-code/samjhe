"""Compare Samjhe? with a plain chatbot prompt on the same made-up spoken answers.

All get the same transcript and the same Sarvam chat model. The chatbots are told the right
instructions and asked for the verdict: "chatbot" answers straight away, and "careful" must quote the
patient first. In Samjhe? the model only reports what was said, and plain code decides. Run `python -m evals.run` to spend credits (saved replies are free), or add `--saved`
to score the results in evals/results.json again without calling anything.
"""

import asyncio
import base64
import contextlib
import hashlib
import io
import json
import sys
from dataclasses import replace
from pathlib import Path

from pydantic import BaseModel

from samjhe import config
from samjhe.check import check
from samjhe.languages import VOICES, Language
from samjhe.models import Medicine, Verdict
from samjhe.sarvam import Sarvam, SarvamError, _object

HERE = Path(__file__).parent
SAVED, LEDGER = config.CACHE_DIR / "evals", config.CACHE_DIR / "evals" / "spent.txt"
MOST_RUPEES = 50
SYSTEMS = ("samjhe", "chatbot", "careful")
SPEAKERS = {
    "en": ["rohan_en_recovery", "aparna_en_companion", "dev_en_conversational"],
    "hi": ["ashok_hi_character", "suman_hi_companion", "ratan_hi_recovery"],
    "te": ["tarun_te_narration", "pooja_te_conversation", "kavitha_te_narration"],
}


class Reply(BaseModel, extra="allow"):
    needs_help: bool


async def one(sarvam: Sarvam, data: dict, answer: dict, language: str) -> dict:
    voice = VOICES[Language(language)]
    medicine = Medicine(**data["medicines"][answer["medicine"]])
    speaker = SPEAKERS[language][answer["id"] % 3]
    row = {"id": answer["id"], "language": language}

    clips = [clip async for clip in sarvam.speak(replace(voice, speaker=speaker), answer["say"][language])]
    sound = b"".join(base64.b64decode(clip) for clip in clips)
    saved = SAVED / f"{hashlib.sha256(sound).hexdigest()[:20]}.txt"
    if not saved.exists():
        seconds = len(sound) / 16_000  # 128 kbit/s
        saved.write_text(await sarvam.listen(voice, sound, "answer.mp3", "audio/mpeg", seconds), "utf-8")
    row["heard"] = saved.read_text("utf-8")

    parts = medicine.parts()
    try:
        heard = await sarvam.understand(row["heard"], parts)
        row["samjhe"] = {part.value: verdict.value for part, verdict in check(medicine, heard, row["heard"]).items()}
        row["samjhe_help"] = heard.needs_help
    except SarvamError as error:
        row["samjhe_error"] = error.code

    verdict = {"type": "string", "enum": [v.value for v in Verdict]}
    quoted = _object({"quote": {"type": "string"}, "verdict": verdict})
    phrases = {"phrases": {"type": "array", "items": {"type": "string"}}}
    question = {
        "instructions": {**{part.value: getattr(medicine, part.value) for part in parts}, "unit": medicine.unit},
        "patient_said": row["heard"],
    }
    help_wanted = {"needs_help": {"type": "boolean"}}
    for system, prompt, fields in (
        ("chatbot", "chatbot.md", {part.value: verdict for part in parts}),
        ("careful", "chatbot-quotes.md", {**phrases, **{part.value: quoted for part in parts}}),
    ):
        try:
            words, schema = json.dumps(question, ensure_ascii=False), _object({**fields, **help_wanted})
            reply = (await sarvam._ask(f"../evals/{prompt}", words, schema, Reply, system)).model_dump()
            given = {part.value: reply[part.value] for part in parts}
            row[system] = {part: v if isinstance(v, str) else v["verdict"] for part, v in given.items()}
            row[f"{system}_help"] = reply["needs_help"]
        except SarvamError as error:
            row[f"{system}_error"] = error.code
    return row


async def run(data: dict) -> list[dict]:
    config.CACHE_TEST_DATA = True  # every answer here is made up
    SAVED.mkdir(parents=True, exist_ok=True)
    before = float(LEDGER.read_text()) if LEDGER.exists() else 0.0
    sarvam = Sarvam()
    sarvam.limits.per_day = MOST_RUPEES - before  # the client itself refuses to go past this
    sarvam._turns = asyncio.Semaphore(2)  # Sarvam allows only so many requests a minute
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            jobs = [one(sarvam, data, answer, language) for language in SPEAKERS for answer in data["answers"]]
            rows = await asyncio.gather(*jobs, return_exceptions=True)
    finally:
        LEDGER.write_text(f"{before + sarvam.spent:.4f}")
        await sarvam.close()
    failed = [row for row in rows if isinstance(row, BaseException)]
    print(f"spent about ₹{sarvam.spent:.2f} now, ₹{before + sarvam.spent:.2f} in all; {len(failed)} could not run {set(map(repr, failed)) or ''}")
    return [row for row in rows if not isinstance(row, BaseException)]


def score(data: dict, rows: list[dict], group: int) -> None:
    answers = {answer["id"]: answer for answer in data["answers"]}
    rows = [row for row in rows if answers[row["id"]]["set"] == group]
    print(f"--- set {group}: " + ("used to improve the app" if group < 3 else "new answers, never used to improve the app"))
    for system in SYSTEMS:
        for language in ("all", *SPEAKERS):
            chosen = [row for row in rows if language in ("all", row["language"]) and system in row]
            wrongly_right = not_right = alarms = right = passed = bad = missed = help_wanted = 0
            for row in chosen:
                answer, got = answers[row["id"]], row[system]
                wanted = answer["expected"]
                for part, verdict in wanted.items():
                    if verdict == "correct":
                        right += 1
                        alarms += got[part] != "correct"
                    else:
                        not_right += 1
                        wrongly_right += got[part] == "correct"
                if set(wanted.values()) != {"correct"}:
                    bad += 1
                    passed += set(got.values()) == {"correct"} and not row[f"{system}_help"]
                if answer["needs_help"]:
                    help_wanted += 1
                    missed += not row[f"{system}_help"]
            print(
                f"{system:8}{language:4} answers {len(chosen):3} | wrong called correct {wrongly_right}/{not_right}"
                f" | bad answers passed {passed}/{bad} | right parts asked again {alarms}/{right} | questions missed {missed}/{help_wanted}"
            )


def main() -> None:
    data, results = json.loads((HERE / "answers.json").read_text("utf-8")), HERE / "results.json"
    if "--saved" in sys.argv:
        rows = json.loads(results.read_text("utf-8"))
    else:
        rows = asyncio.run(run(data))
        results.write_text(json.dumps(rows, ensure_ascii=False, indent=1) + "\n", "utf-8")
    unfinished = sum(row.get(f"{system}_error", "answer") != "answer" for row in rows for system in SYSTEMS)
    if unfinished:
        print(f"NOT A RESULT YET: {unfinished} answers are unfinished. Run it again; finished ones are free.")
    for group in (1, 2, 3):
        score(data, rows, group)


if __name__ == "__main__":
    main()
