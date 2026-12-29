# Known limits and safety rules

Back to the [README](../README.md).

## Known limits

- The check for emergencies can miss one. If Sarvam cannot be reached, a question goes out unchecked. That is why the button for 112 is always on the patient's page.
- One Telugu speaker checked 35 example sentences by ear, corrected some, and approved the final versions. The newer texts, about asking a doctor, have not been checked by a fluent Hindi or Telugu reader. No wording has been reviewed by a health worker yet.
- It needs a phone with internet. Somebody with a basic phone needs a relative or a neighbour to open the page.
- The app cannot phone anyone. When no doctor is free, it alerts the clinic. If the clinic did not switch alerts on, the patient is told to call, and nothing more. A phone number that patients can call from any phone is the next step. It costs money every month, so it is not built.
- The waiting times are kept by the server. If it restarts, it carries on with the questions in the database. The free host puts a quiet site to sleep, so the site calls itself every five minutes while a question is waiting.
- An answer plays by itself only if the phone allows that. If not, the patient presses the button.
- The name check compares consonants only, so a rewritten name with a wrong vowel can pass.
- The spending limits start again if the server restarts. While a limit is on, visitor addresses are kept in memory for up to an hour, and never saved.
- The check on a doctor or a clinic is only as good as the person who does it. The app cannot tell whether they really looked and phoned. It is not automatic: we found no official way for a program to ask the medical register, and India's health registries (ABDM) need an approved connection. With one, doctors could sign in there with a code sent to the phone the registry knows.
- A real clinic can still vouch for somebody who is not a doctor. The look into the medical register makes that harder, and the history shows who confirmed whom.
- Anyone who gets a private link can use it until it is cancelled. A doctor's and an assistant's are cancelled with a new link, a patient's by removing the patient. The link of whoever checks the doctors ends after 90 days, or when the secret changes, which cancels everything. Real use would need sign-ins.
- A doctor has one specialty here. The names follow common practice in India, but no medical council has reviewed the list.
- The record is deleted with the patient, after 30 days or when the clinic removes them. A hospital has to keep records for years, so it would need longer storage and backups. Whoever runs the database could also delete rows.
- A doctor who is also a patient could be offered their own question, without a name on it, if they help other doctors of that specialty.
- Anyone with a patient's link can read that patient's questions and answers. It does not open their papers. The assistant makes these links, so the assistant could open one too.
- The privacy page is in Hindi, Telugu, Tamil and English. Patients who read one of the other seven languages see it in English. No lawyer has read it, and no fluent reader has checked the Hindi, Telugu and Tamil.
- Uploaded papers are not checked for viruses.
- The key to the encrypted papers is on the same server that shows them. It protects a stolen copy of the database, not a stolen server.
- While alerts are on, the private link is kept in that browser, so an alert can open the right page. A patient's page is remembered on their phone after the first question. "Forget me on this phone" removes it.
- Alerts for all four pages were tested with real notifications in Chrome on a computer, not yet on a real phone. The phone's maker decides when an alert arrives, and it can be late. Google's service sometimes refuses a new device for some seconds, so the app tries again.
- The emails to doctors were tested only against a stand-in for Brevo so far.
- The icon on the Home Screen has not been tested on a real phone yet.
- Before a clinic could use this with real patients, it would need a legal and medical review.
- The warning about changed numbers was fixed on 24 translations and 6 deliberate mistakes that we wrote, and gives the right result on all of them. On the live site it then missed a "500" that came back as "50", so it now checks the translation back too, and the patient's words as well. A review then found more mistakes, such as "five hundred" and swapped times. Each is now a test. False alarms have not been measured on real conversations. This check does not notice other changes, such as a lost "not". Prism is asked about those, and misses some, so the doctor must still read the translation back.
- The highlights in what a patient says back can miss a mistake, or mark a right reply. The doctor has to read both texts, highlighted or not. If the doctor changes the language of the page after answering, nothing is highlighted.
- Dictate, the second model and the doctor's own voice were each tried on a few sentences only, with AI-made recordings and not with a real doctor. They are not in the measurements above.
- A name that is not on the patient's papers can still be misheard. The doctor reads the text before sending it.
- Dictate can also tidy up a sentence in which the doctor corrects themself. In our test in Telugu that turned "two, no, one tablet" into "2 one tablet", so that is switched off. If a number or a time differs from what was heard, the app keeps the raw words.
- The voice check listens for numbers, times, "before" and "after", and not for other words. If Saaras cannot be reached, the answer is played unchecked.
- Telugu and Hindi typed in English letters are often unclear. "vellanu" may be "I went" or "I will not go", so the doctor is always warned about such words. Speaking works better, and is the big button.
- Only common shorthand is written out: OD, BD, TDS, QID, HS, SOS, "1-0-1" and "x 3 days".
- No doctor and no fluent Hindi reader has checked the translations. In eight of the eleven languages no person has checked anything, see [Languages](RESULTS.md#languages).
- Translations can be wrong, most often with "unless", "every other day" and "instead of". In our last test 2 of 140 were, and the doctor was warned about both, see [Results](RESULTS.md). A mistake without a warning is still possible, so the doctor must read the translation back.
- Real translations into the newer languages were tried on 14 answers each. The checks for numbers and times were corrected on those same answers, so new false warnings may turn up.
- Checked medicine words are kept in memory until the server restarts, without any link to a patient.
- On Android, a link cannot set when the alert sounds, so the page asks the person to set it. Some other calendar apps ignore the alarm in a calendar file. On one real iPhone, reminders, sharing the voice note, opening the camera and the front page all worked. Android has not been tested on a real phone yet.
- A home link is not signed, so a changed link would show changed medicines. Open only links from someone you trust.
- "Take when needed" medicines and doses that change during the day are not supported.
- Tested only with a clear, printed, made-up prescription. Handwriting has not been tested.
- Speech recognition can mishear. The helper should stay with the patient.
- It has not been tested with real patients.

## Safety rules

- It never gives medical advice. It only repeats instructions a helper has confirmed, and answers a doctor has checked and sent.
- An unclear answer is never counted as correct.
- A demo doctor is never shown as a real one. Every screen calls them "Demo doctor". The voice does not, so that a demo sounds like real use.
- When medicines are explained, photos, audio and text are not saved by this app. A clinic's patients, papers and questions are, encrypted, for 30 days at most. When a patient speaks to the doctor, that recording is kept too, encrypted, so that the doctor can hear them. It is deleted with the question, the patient reads this before speaking, and the clinic can never play it. What the doctor says is not saved. Only a doctor who wants to answer in their own voice leaves a sample of up to 15 seconds. It is kept encrypted for a year at most, and sent to Sarvam with each answer that is read in that voice. Speech, questions and prescription photos to be read go to Sarvam AI, whose own retention rules apply. For the voice helper that is one day. So do papers added by a clinic, to find the medicine names.
- Voices are AI-generated.
