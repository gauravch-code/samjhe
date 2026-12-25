# Plan: Samjhe?

What the app does is in the [README](README.md). This page says how the plan changed on the way, and what is left.

Track: Open Initiative. Final choice at submission.

## How the plan changed

1. **It began as teach-back at the clinic.** Patients often say "yes, I understood" when they have not. The app explained a prescription, asked the patient to say it back, and explained again what was missed.
2. **Then: what happens at home?** The patient got a voice note and reminders to take with them. But the questions that matter come at night, and no recording answers those.
3. **So the patient can ask their own doctor.** By voice, in their language. The doctor answers in theirs, and the patient says the answer back. Teach-back became the last step of every answer.
4. **A doctor cannot answer without the reports,** and a patient cannot describe their own condition. So the clinic's assistant saves the papers, the patient only asks, and the doctor sees both together.
5. **Doctors are busy, and old people lose links.** So a question moves on to other doctors when nobody answers, a person is told to call when no doctor is free, and the page stays on the patient's phone as an icon.

## Left out on purpose

- **Medical answers from the AI.** A doctor answers every question. This is a rule, not a missing feature.
- **Recording the doctor or pharmacist during the visit.** Everybody at the counter would have to agree to it every time.
- **Payments.** The idea is that patients never pay, clinics do, and doctors on the on-call list are paid for their shift. None of that is built.
- **Passwords and accounts for patients.** One private link opens one page.

## Safety rules

- The app never gives medical advice, and never judges a medicine, a dose or an answer.
- It never tells a patient that help is coming unless somebody was really told.
- Another doctor sees nothing about a patient before accepting, and is asked only if the patient agreed.
- "Unclear" is never counted as "correct". Unreadable text is left blank, never guessed.
- Never blame the patient. The app says "let me explain that better".
- What people say, type or photograph is never written to a log. All examples in this repository are made up.
- API keys and private settings stay in `.env`.

## Window

Dec 24, 1:30 PM EST to Dec 29, 1:30 PM EST (Dec 25 to 30, 12:00 AM India time).

- **First day:** both halves of the app, the accuracy test, and the clinic system.
- **Next:** try it on real phones (alerts, the icon, the microphone), and correct what a doctor or a fluent reader finds.
- **Dec 27:** no new features after this day.
- **Dec 28:** the video, and fixes only.
- **Dec 29:** final checks. Submit by 7:30 AM EST.
