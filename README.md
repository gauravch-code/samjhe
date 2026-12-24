# Samjhe?

**It doesn't just explain your medicines. It checks that you understood.**

Built for the Sarvam Year-End Hackathon, Dec 25 to 30, 2026.

> Status: in progress. Hindi works from typed instructions. Document photos, Telugu, Tamil and evals are next.

## Problem

Patients often say "yes, I understood" when they have not, and many do not realise it. In [one study from Eastern India](https://pmc.ncbi.nlm.nih.gov/articles/PMC12236393/), about 37% of people had a poor overall understanding of their prescription.

Nurses use a method called teach-back: ask the patient to explain the instructions in their own words, then explain again whatever was missed. [A review of studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC7156054/) found it improves what patients know. Samjhe? does this by voice, with a pharmacist, nurse or family member present.

## How it works

1. A helper enters each medicine and confirms it matches the prescription.
2. The app explains one medicine aloud in Hindi.
3. The patient says it back in their own words.
4. The app finds what was missing, wrong or unclear, and explains only that part again.
5. After two tries, or if the patient asks a medical question, it calls the helper.

## Architecture

```mermaid
flowchart LR
    H[Helper confirms facts] --> S[Code writes the script]
    S --> T[Bulbul speaks]
    T --> P[Patient says it back]
    P --> A[Saaras writes it down]
    A --> L[Sarvam 105B lists what was said]
    L --> C{Code compares with the facts}
    H --> C
    C -->|all correct| D[Done]
    C -->|something missed| S
    C -->|two tries or a question| X[Call the helper]
```

The language model never sees the correct answer, so it cannot fill gaps with it. It must quote the patient's exact words. If the quote is not in the transcript, that part is marked unclear.

## How to run

You need [uv](https://docs.astral.sh/uv/) and a [Sarvam API key](https://dashboard.sarvam.ai).

1. Copy `.env.example` to `.env` and add your key.
2. Start the app:

   ```
   uv run uvicorn samjhe.main:app
   ```

3. Open http://localhost:8000 and choose "Use a made-up example".

Run the tests, which use no credits:

```
uv run pytest
```

## Eval results

_No results yet._

## Known limits

- Hindi only for now.
- "Take when needed" medicines and doses that change during the day are not supported.
- Speech recognition can mishear. The helper should stay with the patient.
- It has not been tested with real patients.

## Safety rules

- It never gives medical advice. It only repeats instructions a helper has confirmed.
- An unclear answer is never counted as correct.
- Patient audio and text are not saved by this app. They are sent to Sarvam AI, whose own retention rules apply.
- Voices are AI-generated.
