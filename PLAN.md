# Plan: Samjhe?

**It doesn't just explain your medicines. It checks that you understood.**

"Samjhe?" means "Understood?" Patients often say yes when they haven't. This app asks them to say the instructions back, finds what is missing or wrong, and explains only that part again.

Track: Open Initiative. Final choice at submission.

## Who uses it

A pharmacist, nurse or family member sits with the patient. The helper confirms the instructions. The patient only listens and talks.

## How it works

1. **Read:** Document AI reads a printed discharge sheet or prescription. The helper can also type it.
2. **Confirm:** the helper checks every medicine, dose, time, food rule and number of days. Nothing continues until they do.
3. **Explain:** Bulbul speaks one medicine at a time, in the patient's language. Code writes the script from the confirmed facts.
4. **Say it back:** the patient explains it in their own words. Saaras writes down what they said.
5. **Check:** Sarvam 105B pulls out what the patient said, as strict JSON. Code compares it with the confirmed facts: correct, missing, wrong or unclear.
6. **Repair:** the app explains only the part that was missed, then asks again. After two tries it calls the helper.
7. **Finish:** a simple picture schedule, and a list of what the patient found hard for the helper.

## Safety rules

- It never gives medical advice and never suggests, changes or judges a medicine or dose.
- It only repeats what the helper confirmed. Unreadable text is left blank, never guessed.
- "Unclear" is never counted as "correct".
- Medical questions go to the doctor or pharmacist. In an emergency, call 112.
- Never blame the patient. The app says "let me explain that better".
- Patient audio, images and text are not saved or logged by this app. All repo examples are made up.
- API keys and private settings stay in `.env`.

## Evals

- Made-up patient answers in Hindi, Telugu and Tamil: correct, missing, wrong and unclear.
- Main number: **wrong answers accepted as correct**. This is the dangerous mistake.
- Also: correct answers rejected, and results per language, with counts.
- Some samples are held back from tuning.

## Window

- Dec 24, 1:30 PM EST to Dec 29, 1:30 PM EST (Dec 25 to 30, 12:00 AM IST).
- Each IST day runs from 1:30 PM EST to 1:30 PM EST. One pushed commit is needed in each of the five.

## Days (IST dates)

- **Dec 25:** typed instructions, spoken explanation, say it back, check and repair, in Hindi. First web page.
- **Dec 26:** document photos with the helper's confirm step. Telugu and Tamil.
- **Dec 27:** eval sets, first eval run, picture schedule.
- **Dec 28:** fix the worst failures, rerun evals, README, demo video.
- **Dec 29:** final checks. Submit by 7:30 AM EST.

## Budget

1,100 credits. Cache responses for made-up test data only, never patient data. Print the cost of each run. Ask before large runs.
