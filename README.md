# Samjhe?

**It doesn't just explain your medicines. It checks that you understood.**

Built for the Sarvam Year-End Hackathon, Dec 25 to 30, 2026.

**Try it:** https://samjhe.onrender.com. If nobody has used it for a while, it takes about a minute to wake up.

**New here?** Scroll the front page: one made-up conversation unfolds line by line, and a tap plays each line in Hindi, English or Telugu. Its AI voices are saved in `samjhe/static/voices`, so playing them costs nothing.

> Status: in progress. Hindi, English and Telugu work from a photo or typed instructions. [Test results](#eval-results) are below.

## Problem

Patients often say "yes, I understood" when they have not, and many do not realise it. In [one study from Eastern India](https://pmc.ncbi.nlm.nih.gov/articles/PMC12236393/), about 37% of people had a poor overall understanding of their prescription.

Nurses use a method called teach-back: ask the patient to explain the instructions in their own words, then explain again whatever was missed. [A review of studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC7156054/) found it improves what patients know. Samjhe? does this by voice, with a pharmacist, nurse or family member present.

## How it works

1. A helper photographs the prescription (on a phone the button opens the camera), chooses a saved photo, or types the medicines, then checks every field against the paper.
2. The helper picks the patient's language, and the app explains one medicine aloud in it.
3. The patient says it back in their own words.
4. The app finds what was missing, wrong or unclear, and explains only that part again.
5. After two tries, or if the patient asks a medical question, it calls the helper.
6. The patient takes home a voice note of every medicine by time of day, and reminders for their own calendar.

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

The person holding the phone and the patient can use different languages. A nurse can work in English while the patient hears Telugu. Many people speak a language that they cannot read, so the voice and the writing are chosen separately. The writing starts in the helper's language. The page and reminders taken home keep both choices. Each language is one block in `samjhe/static/words.js` and one file of spoken sentences, such as `samjhe/speech_hi.py`. A test fails if a language is missing a word.

Tamil is written but not offered, because no fluent speaker has checked it. It is marked `unchecked` in `words.js`; removing that line turns it on.

A Telugu voice reads English letters badly, so medicine names are rewritten in Telugu script for the voice. The rewriting makes mistakes: it once turned Metformin into "Metaformal". Each word is therefore turned back into English letters, and used only if its consonants still match. If not, the voice reads the printed name. The screen always shows the printed name.

The language model never sees the correct answer, so it cannot fill gaps with it. It must quote the patient's exact words. If the quote is not in the transcript, that part is marked unclear.

A time of day counts only if the patient used a word for it. In testing, the model once turned "once a day" into "morning", so plain code now looks for the word itself.

Code also reads the transcript for anything the model left out. If the patient said "two in the morning and one at night" and the model reports only the two, the leftover "one" stops the answer from counting as correct. The same check covers times, food and days.

Prescriptions follow the same rule. A field that cannot be traced to words on the paper is left blank for the helper. Codes such as "BD" (twice a day) do not say which times, so the app does not guess them. Patterns such as "1-0-1" are read by plain code. If an entry does not match the paper, it is left out and the helper is told to count the medicines. Medicines taken only when needed, or with a changing dose, go on the final sheet to be explained in person.

### At home

- **Voice note.** One MP3 in the patient's language, made only from confirmed facts. It can be sent on WhatsApp and plays without this app. Medicines that were explained in person are named, so the note never sounds complete when it is not.
- **Reminders.** They go into the phone's own calendar, at times the patient chooses. An iPhone opens its calendar with all of them. Android opens Google Calendar once for each. Each reminder links to a page that says only that dose. When a medicine's days are over, its name leaves the reminders.
- **Nothing is saved.** The medicines are inside the link, after the `#`, which browsers do not send when a page opens. They are sent to make the voice when someone presses Listen. For an iPhone, the calendar file waits in the server's memory for ten minutes at an address nobody can guess, because iPhones open calendar files only from a website. Anyone with the link can read it.

## How to run

You need [uv](https://docs.astral.sh/uv/) and a [Sarvam API key](https://dashboard.sarvam.ai).

1. Copy `.env.example` to `.env` and add your key.
2. Start the app:

   ```
   uv run uvicorn samjhe.main:app
   ```

3. Open http://localhost:8000 and choose "Try it with made-up medicines", at the end of the page.

To check a language by ear, set `CACHE_TEST_DATA=1` in `.env` and open http://localhost:8000/listening. You hear each sentence, compare it with the English, and mark it right or wrong. This uses credits, about ₹3 to ₹5 for each language.

Run the tests, which use no credits:

```
uv run pytest
```

## Put it online

`render.yaml` sets the app up on [Render](https://render.com), which has a free plan. In Render, choose New, then Blueprint, pick this repository, and enter the values it asks for.

Anyone can open the site, so it has two spending limits: ₹150 a day in total and ₹40 an hour for each visitor. Change them with `DAILY_LIMIT_RUPEES` and `VISITOR_LIMIT_RUPEES`. The amounts are estimates from list prices.

## Eval results

The question that matters most: **how often does it tell a patient "correct" when they got it wrong?**

We wrote 54 answers a patient might give, each in English, Hindi and Telugu: right, wrong, incomplete, unsure, or with a symptom or question. AI voices spoke all 162, Saaras wrote them down, and three systems judged the same transcripts with the same Sarvam 105B model:

- **Samjhe?**: the model only lists what was said, without knowing the right answer. Code decides.
- **Plain chatbot**: the model gets the right instructions and gives a verdict for each part ([prompt](evals/chatbot.md)).
- **Careful chatbot**: the same, but it must quote the patient before each verdict ([prompt](evals/chatbot-quotes.md)).

This is the last set: 36 spoken answers, written after we stopped changing the app and saved to the repo before they were run.

| | Mistakes called correct | Correct parts asked again |
|---|---|---|
| **Samjhe?** | **0 of 30** | 6 of 114 (5%) |
| Plain chatbot | 4 of 30 | 9 of 114 (8%) |
| Careful chatbot | 0 of 29 | 15 of 111 (14%) |

"Mistakes" are parts the patient got wrong, left out or was unsure about. All three systems noticed the patient who mentioned a pregnancy, in every language. The careful chatbot gave no usable reply for one answer.

The other 126 answers were used to improve the app, so Samjhe? has an advantage on them:

| | Mistakes called correct | Correct parts asked again |
|---|---|---|
| Samjhe?, after the fixes | 0 of 78 | 21 of 414 (5%) |
| Plain chatbot | 29 of 78 | 27 of 414 (7%) |
| Careful chatbot | 7 of 77 | 35 of 411 (9%) |

What the testing changed:

- **Empty forms.** In the first run, the model sometimes returned nothing for a full answer, and 25 of 294 correct parts were asked again. It must now copy the whole answer out first.
- **A dangerous miss.** No scored run up to then had passed a mistake, but an extra check did: "2 in the morning and 1 in the evening" was accepted for a two-tablet medicine in Hindi and Telugu. While fixing that, one Telugu "before or after food, I don't remember" was accepted too. The code that reads the transcript itself came from these two.
- **Changing your mind.** Someone who says "two, no, one" is asked again. We count that as a mistake by the app, but left it, because asking again is safer.

What this does not show:

- 0 of 30 is a small sample. The true rate could still be as high as about 10%.
- The voices are clear AI voices, not patients in a noisy room, and we wrote the answers ourselves. No Hindi or Telugu speaker has checked the test sentences.
- We tuned our own prompt over several rounds, but not the chatbots' prompts. A better prompt would probably help them.

Every answer, transcript and verdict is in [`evals/`](evals), including the earlier runs. To score the saved results again without using credits:

```
uv run python -m evals.run --saved
```

## Known limits

- One Telugu speaker checked 35 example sentences by ear, corrected some, and approved the final versions, including the Telugu lines on the front page. The words on the Telugu screens have not been checked. No wording has been reviewed by a health worker yet.
- The name check compares consonants only, so a rewritten name with a wrong vowel can pass.
- The spending limits start again if the server restarts. While a limit is on, visitor addresses are kept in memory for up to an hour, and never saved.
- Checked medicine words are kept in memory until the server restarts, without any link to a patient.
- On Android, a link cannot set when the alert sounds, so the page asks the person to set it. Some other calendar apps ignore the alarm in a calendar file. On one real iPhone, reminders, sharing the voice note, opening the camera and the front page all worked. Android has not been tested on a real phone yet.
- A home link is not signed, so a changed link would show changed medicines. Open only links from someone you trust.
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
