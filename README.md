# Samjhe?

**Ask your own doctor from home, by voice, in your language. Then say the answer back, so the doctor knows you understood it.**

"Samjhe?" is Hindi for "Understood?". Most apps stop when the answer is sent. This one stops when the patient has understood it.

### [Try it now](https://samjhe.onrender.com/try) · [Watch the demo](https://samjhe.onrender.com/static/demo.mp4) (3 and a half minutes, with sound)

[![A silent clip of the demo. Lakshmi Amma asks in Hindi whether she can take ibuprofen. Her doctor reads it in English and says no. She says it back wrong, the doctor sees that and explains again, and then she has it right.](docs/demo.gif)](https://samjhe.onrender.com/static/demo.mp4)

**Patients can ask and listen in ten Indian languages: Hindi, Telugu, Tamil, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi and Odia. English works too.**

## The problem

Lakshmi is 71, speaks no English and does not type. At night her knees hurt, and there is ibuprofen in the drawer. Is that all right with her weak kidneys? Her doctor saw thirty people that day, writes only in English, and would need her reports to answer. So she guesses. (She is made up. The situation is not.)

Even at the clinic, patients often say "yes, I understood" when they have not. In [one study from Eastern India](https://pmc.ncbi.nlm.nih.gov/articles/PMC12236393/), about 37% of people had a poor overall understanding of their prescription. Nurses have a method for this, called teach-back: ask the patient to say it in their own words. [A review of studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC7156054/) found that it improves what patients know. Samjhe? brings it to every answer.

## What is different

1. **The answer comes back.** She says what she understood. The doctor confirms it, or explains again.
2. **A doctor answers, never the AI.** The AI writes down, translates and speaks.
3. **The doctor already has her reports.** The clinic saved them, so she does not have to explain her illness.
4. **She presses one button and speaks.** She does not need to read or type.
5. **The app does not trust itself.** It checks whether its translation lost a "not", and listens to its own voice before she hears it.
6. **An emergency does not wait.** Chest pain gets "Call 112" at once, not a place in a queue.

## Use it

**Open [samjhe.onrender.com](https://samjhe.onrender.com). There is nothing to download or install.** It works in the browser of a phone or a computer. To have it as an app, press "Get the app" on the first page: you get an icon that opens Samjhe? like any other app.

### Try it in two minutes

Open the **[demo](https://samjhe.onrender.com/try)**. No account needed, and everybody in it is made up. A line at the top always says what to press next.

1. **Patient:** press "Use an example question", then "Send".
2. **Doctor:** press "Use an example answer", then "Check the translation", and send it.
3. **Patient:** hear the answer, press "Use an example reply", then "Send". The first reply is wrong on purpose.
4. **Doctor:** see the mistake, and press "Explain again".

You can also speak instead of using the examples, in any of eleven languages. The free host sleeps when nobody visits, so the first page can take a minute.

![The doctor's page in the demo. Left: the question in English, with the patient's own Telugu words under it. Right: her age and illness in red, three lines that an agent found in her papers, and the papers.](docs/doctor.png)

## How it works

```mermaid
flowchart TB
    A[Clinic saves her papers<br/>and sends a private link] --> Q[She asks by voice,<br/>in her language]
    Q --> D[Her doctor reads it in English,<br/>beside her reports]
    D --> C[Doctor answers.<br/>A second AI translates it back<br/>to check it]
    C --> H[She hears it,<br/>and says it back]
    H --> R{Did she<br/>understand?}
    R -->|no| D
    R -->|yes| E[Done]
    Q -->|emergency| X[Call 112 now]
    D -.->|busy| O[Another doctor of the<br/>same specialty is asked]
```

Every part is explained in [How it works, in detail](docs/HOW-IT-WORKS.md): the three checks, busy doctors, emergencies, who can see what, and the record of each step.

## What each Sarvam product does

| Product | What it does here | Why that one |
| --- | --- | --- |
| Saaras | Writes down what the patient says, and listens to the AI voice before she does | Her exact words matter, so nothing may tidy them |
| Sarvam 105B | Translates questions and answers | Told to write the plain meaning first, it kept meanings that the translation models changed |
| Bulbul | Reads everything aloud | She does not need to read |
| Dictate | Writes down what the doctor says | It knows the medicine names on this patient's papers, so "Metola 25" becomes "Metolar 25" |
| Token Factory (Gemma 4) | Translates the answer back for the doctor, and points at the words she got wrong when she says it back | A model that checks its own work can make the same mistake twice |
| Prism | Says how sure it is that the meaning stayed the same, and whether a question is an emergency | It only decides and never writes, so it cannot put words into the doctor's mouth |
| Managed Agents (Cowork) | Finds the lines in her papers that matter for this question | Which paper to open next depends on what the last one said |
| Voice Agents | A helper that asks what the doctor will want to know | "My knees hurt" is not enough for a doctor to answer |
| Content Studio (voice cloning) | Reads the answer in the doctor's own voice, if the doctor wants that | She knows that voice, and is told that a computer speaks |
| Document AI | Reads prescriptions, and the medicine names on her papers | Nobody has to type them |
| Transliterate | Turns "paalatho" into పాలతో | Many people type their language in English letters |

If Dictate, the second model or the doctor's voice cannot be reached, another one takes over, and the answer still arrives. The Managed Agent and the voice helper work only in the demo so far.

## Does it work?

| What we tested | Result |
| --- | --- |
| Patient's mistakes that were called correct, in 36 spoken answers | **0 of 30** (a plain chatbot: 4 of 30) |
| Emergencies noticed, in eleven languages | **351 of 352** |
| Everyday questions wrongly called an emergency | **0 of 451** |
| Changed meanings noticed in translations | **46 of 46**, with no false alarm |
| Wrong replies to the doctor with the wrong words highlighted | **30 of 30**. 2 of 45 right replies got a mark too |

We wrote these tests ourselves, with AI voices, and the first row is from explaining a prescription at the clinic. **No real patient has used it yet.** [How we tested, and what the numbers do not show](docs/RESULTS.md).

**Languages.** Patients can use all eleven. Doctors and clinics can use Hindi, Telugu or English. For eight of the languages only machines have checked the wording, and the patient's page says so. [How each was checked](docs/RESULTS.md#languages).

## Do you run a small clinic?

**I would like to work with small clinics that want to use Samjhe?** You know what your patients ask after they go home, and that is what should decide what gets built next.

We would start with the [demo](https://samjhe.onrender.com/try) and made-up patients, together with your staff. Real patients come only after a legal and a medical review.

To start, [open an issue on GitHub](https://github.com/gauravch-code/samjhe/issues/new?title=Our%20clinic%20would%20like%20to%20try%20Samjhe) and say which city you are in and which languages your patients speak. Issues are public, so please leave out anything about a patient.

## For developers: run the code yourself

**You do not need this to use Samjhe?.** It is for people who want to run or change the code on their own computer. You need [uv](https://docs.astral.sh/uv/) and a [Sarvam API key](https://dashboard.sarvam.ai).

```
git clone https://github.com/gauravch-code/samjhe.git
cd samjhe
cp .env.example .env
```

Put your key into `.env` as `SARVAM_API_KEY`, then start it:

```
uv run uvicorn samjhe.main:app
```

Open http://localhost:8000/try. The tests need no key and cost nothing: `uv run pytest`.

[Putting it online, and every setting](docs/SETUP.md).

## Rules it follows

- It never gives medical advice. A doctor checks and sends every answer.
- An unclear answer is never counted as understood.
- Nobody becomes a doctor by filling in a form. A person checks the medical register, and the clinic confirms who the doctor is. A clinic that signs up is phoned first, on a number from the official record.
- Names, papers, questions and recordings are encrypted, and deleted after 30 days at most.
- A demo doctor is never shown as a real one, and the voices are made by AI.

It is a prototype. Before a clinic could use it with real patients, it needs a legal and a medical review. [All known limits](docs/LIMITS.md).

## More

[How it works, in detail](docs/HOW-IT-WORKS.md) · [What we measured](docs/RESULTS.md) · [Setup](docs/SETUP.md) · [Known limits](docs/LIMITS.md) · [How the plan changed](PLAN.md) · [Launch film](https://x.com/Ginzer23/status/2136602668097511889)

Built for the Sarvam Year-End Hackathon, December 25 to 30, 2026. Track: Open Initiative.
