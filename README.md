# Samjhe?

**It doesn't just explain your medicines. It checks that you understood.**

Built for the Sarvam Year-End Hackathon, Dec 25 to 30, 2026.

> Status: in progress. Hindi and English work from a photo or typed instructions. Telugu, Tamil and evals are next.

## Problem

Patients often say "yes, I understood" when they have not, and many do not realise it. In [one study from Eastern India](https://pmc.ncbi.nlm.nih.gov/articles/PMC12236393/), about 37% of people had a poor overall understanding of their prescription.

Nurses use a method called teach-back: ask the patient to explain the instructions in their own words, then explain again whatever was missed. [A review of studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC7156054/) found it improves what patients know. Samjhe? does this by voice, with a pharmacist, nurse or family member present.

## How it works

1. A helper photographs the prescription or types the medicines, then checks every field against the paper.
2. The helper picks the patient's language, and the app explains one medicine aloud in it.
3. The patient says it back in their own words.
4. The app finds what was missing, wrong or unclear, and explains only that part again.
5. After two tries, or if the patient asks a medical question, it calls the helper.

## Architecture

```mermaid
flowchart LR
    F[Photo of prescription] --> V[Document AI reads it]
    V --> M[Sarvam 105B fills in drafts]
    M --> H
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

The person holding the phone and the patient can use different languages. A Hindi-speaking nurse can work in Hindi while the patient hears and sees English. Each language is one block in `samjhe/static/words.js` and one file of spoken sentences, such as `samjhe/speech_hi.py`. A test fails if a language is missing a word.

The language model never sees the correct answer, so it cannot fill gaps with it. It must quote the patient's exact words. If the quote is not in the transcript, that part is marked unclear.

Prescriptions follow the same rule. A field that cannot be traced to words on the paper is left blank for the helper. Codes such as "BD" (twice a day) do not say which times, so the app does not guess them. Patterns such as "1-0-1" are read by plain code. If an entry does not match the paper, it is left out and the helper is told to count the medicines. Medicines taken only when needed, or with a changing dose, go on the final sheet to be explained in person.

## How to run

You need [uv](https://docs.astral.sh/uv/) and a [Sarvam API key](https://dashboard.sarvam.ai).

1. Copy `.env.example` to `.env` and add your key.
2. Start the app:

   ```
   uv run uvicorn samjhe.main:app
   ```

3. Open http://localhost:8000 and choose "Try it with made-up medicines", at the end of the page.

Run the tests, which use no credits:

```
uv run pytest
```

## Eval results

_No results yet._

## Known limits

- Hindi and English only for now. The Hindi wording has not yet been reviewed by a health worker.
- The browser remembers the chosen language, and nothing else.
- "Take when needed" medicines and doses that change during the day are not supported.
- Tested only with a clear, printed, made-up prescription. Handwriting has not been tested.
- Speech recognition can mishear. The helper should stay with the patient.
- It has not been tested with real patients.

## Safety rules

- It never gives medical advice. It only repeats instructions a helper has confirmed.
- An unclear answer is never counted as correct.
- Patient photos, audio and text are not saved by this app. They are sent to Sarvam AI, whose own retention rules apply.
- Voices are AI-generated.
