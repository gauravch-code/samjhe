# What we measured

Back to the [README](../README.md).

## Eval results

The question that matters most: **how often does it tell a patient "correct" when they got it wrong?**

We wrote 54 answers a patient might give, each in English, Hindi and Telugu: right, wrong, incomplete, unsure, or with a symptom or question. AI voices spoke all 162, Saaras wrote them down, and three systems judged the same transcripts with the same Sarvam 105B model:

- **Samjhe?**: the model only lists what was said, without knowing the right answer. Code decides.
- **Plain chatbot**: the model gets the right instructions and gives a verdict for each part ([prompt](../evals/chatbot.md)).
- **Careful chatbot**: the same, but it must quote the patient before each verdict ([prompt](../evals/chatbot-quotes.md)).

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

Every answer, transcript and verdict is in [`evals/`](../evals), including the earlier runs. To score the saved results again without using credits:

```
uv run python -m evals.run --saved
```

### Does it notice a changed meaning?

We wrote 74 sentences a doctor or patient might say, each with a right and a wrong translation. The wording of the question to Prism was chosen on 28 of them. These are the other 46, mostly Hindi and Telugu:

| | |
|---|---|
| Changed meanings noticed | **46 of 46** |
| Right translations with a false alarm | **0 of 46** |

Until December 28 it was 43 of 46. Then we found that Prism ignores the field "criteria" of such a question when "instructions" is there too: with the opposite criteria it gave exactly the same number. All our careful explanations had stood in that field. We moved them, and named the kinds of mistakes that had been missed, so this result may be a little too good. The sentences are ours, so real mistakes may be harder. This check costs less than ₹0.01 for each answer.

```
uv run python -m evals.meaning
```

The same question to Prism gave no false alarm on 30 translations that the app itself had made.

### Are a doctor's answers translated correctly?

We wrote 34 answers with words that are easy to turn around, such as "unless", "every other day" and "instead of", and let the app translate them into ten languages. In the first 20 answers (200 translations) about 11 were wrong, and the doctor was warned about only 3. So the app now does two more things:

- It also compares the translation **back** with what the doctor said, in the doctor's own language. This found nearly all of the wrong ones.
- If anything looks wrong, a second model translates the answer again. The doctor gets the version with fewer doubts, and a warning if doubts are left.

Then we tried the other 14 answers, 140 translations:

| | |
|---|---|
| Translations replaced by the second model | 15. In our reading of the translation back, at least 9 of the first ones were wrong |
| Wrong ones left in the end | **2 of 140**, and the doctor is warned about both |
| Right ones with a warning that was not needed | **6 of 140** |

Another language model, GLM 5.3, judged which were wrong, and we read those that had a warning. No person who speaks these languages did. The warning about numbers was corrected on these same answers, where at first 21 warnings were not needed, so new ones may turn up. Normally the doctor waits 1.5 to 2 seconds for all of this, and up to 3 when the second model is asked.

```
uv run python -m evals.answers score hi te
```

### Does it point at what a patient got wrong?

We wrote 14 answers from a doctor, each with four replies in seven languages: right, wrong, or with something left out. The prompt was written with six of the answers. These are the other eight, once each for a doctor who reads English, Hindi and Telugu:

| | |
|---|---|
| Wrong replies with a highlight | **30 of 30** |
| Replies with something left out, and an underline | **14 of 15** |
| Right replies with a highlight that they did not need | **2 of 45** |

For English we also checked that the right words were marked, and they were. In Hindi and Telugu we only counted whether anything was marked. Six more replies got no result, because Sarvam was busy. The miss was "no sweets and no juice", where she only mentioned the sweets: it was highlighted as wrong, not as left out. One needless mark was "afternoon" for "lunch". This is a small sample, and we wrote the replies ourselves, so real ones will be harder. It costs about ₹0.03 for each reply.

```
uv run python -m evals.compare gemma scoring en
```

### Does it notice an emergency?

We wrote 73 messages a patient might send, 32 emergencies and 41 everyday ones, in English, and had Sarvam's model put them into the other ten languages:

| All eleven languages | |
|---|---|
| Emergencies noticed | **351 of 352** |
| Everyday questions with a false alarm | **0 of 451** |

The miss is in Odia, where the test translation had lost the half about the heart. The wording was improved after seeing results on these same messages, so on new ones it may do worse.

At first a child's harmless fever question sometimes counted as an emergency, and a baby of two months with a fever did not. So we wrote 32 more messages about fever and similar troubles, 14 emergencies and 18 everyday ones. In all eleven languages it notices **153 of 154** emergencies, with **0 of 198** false alarms. 18 of the 32 were used to choose the wording. The miss is in Kannada, where "talking nonsense" had become "just talking". We wrote all messages ourselves, and nobody has checked the translations.

```
uv run python -m evals.urgent
```

**The voice.** We had 96 sentences spoken and written down again, in Telugu, Hindi and English, with awkward numbers such as "½-0-½", "7:45" and phone numbers. This found a real mistake: the voice silently leaves out "½", in all three languages, so "take ½ tablet" was heard as "take tablet". The app now writes "half" before it speaks. "1.5 tablets" is said as people say it, ఒకటిన్నర or डेढ़, while "creatinine 1.5" stays "one point five". It also gave false alarms, such as "eight a.m." for "8 am". Those are fixed on these same sentences, so new ones may still turn up. Then we changed or removed a number or a time in what was heard, 190 times. The check noticed all of them. These sentences were spoken by the voices we used before. The calmer voice of today has been tried on fewer: in the six newest languages on 12 sentences, and every number and time was right.

**Typing in English letters.** We tried 81 short Telugu and Hindi messages, many of them hard ones with "not". The first version turned "paalu taganu", "I will not drink milk", into "I will drink milk", because one short vowel was written wrongly. That is fixed. In our own reading 12 of the 81 translations are still wrong. The doctor is warned about 10 of them, and also about 6 right ones.

## Languages

The person holding the phone and the patient can use different languages. A nurse can work in English while the patient hears Telugu. Many people speak a language that they cannot read, so the voice and the writing are chosen separately.

| Who | Languages |
| --- | --- |
| Patients who ask their doctor | Hindi, Telugu, Tamil, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, English |
| Doctors, clinics, and the page that explains a prescription | Hindi, Telugu, English |

**No person has checked Tamil, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi and Odia yet.** The patient's page says so, in that language. Nobody in this project reads them, so machines checked each other:

1. Gemma 4 wrote the lines, except in Tamil. GLM 5.3 and DeepSeek V4.1, which had not seen the English, each translated them back and named what had changed. Sarvam 105B looked for sentences that sound wrong.
2. To see whether that works at all, we hid mistakes in the lines, such as "before food" for "after food". Both found all 80 in these eight languages. In Hindi and Telugu, which we could compare, they found 28 of 28, and wrongly objected to 3 and 4 of 54 good lines.
3. They objected together to 17 of about 1,200 real lines. Those were rewritten and checked again.
4. The word lists for numbers, times, "before" and "after" were written separately, because a mistake there would switch off a safety check.
5. We sent 14 answers from a doctor through the app's own translation into each language. Four times "afternoon" became "evening". The app noticed each one. It now asks for a second translation when a number or a time differs, and all four came out right. In Odia, "2 tablets in the afternoon" once became "2 times a day". The app missed it, because the number was the same. It now looks for that too, in every language.
6. In every language we then went the whole way in the running app: a question by voice, the answer in English, the voice, and the patient saying it back. The questions were spoken by an AI voice, so this says little about a real person in a noisy room.

Hindi, Telugu, Tamil and English are blocks in `samjhe/static/words.js`, with a file of spoken sentences each, such as `samjhe/speech_hi.py`. The other seven are one file each in `samjhe/patient_languages/`. A test fails if a language is missing a word.

One calm voice speaks all eleven languages. We compared several by how sharp they sound and by how much Saaras understood.

The voices read English letters badly, so medicine names are rewritten in the patient's script for the voice. In ten languages, five names were understood 37 times out of 50 in English letters, and 48 times in the patient's. In English letters, "ibuprofen" was wrong in every one. The rewriting makes mistakes: it once turned Metformin into "Metaformal". Each word is therefore turned back into English letters, and used only if its consonants still match. If not, the voice reads the printed name. The screen always shows the printed name.
