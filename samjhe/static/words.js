// Every word on screen, in each language. The spoken sentences live on the server, in speech_*.py.
// To add a language: copy one block, translate it, and add the same code to samjhe/languages.py.
"use strict";
const s = (n) => (n === 1 ? "" : "s");
const WORDS = {
  hi: {
    language: "हिन्दी",
    title: "समझे? दवा समझ में आई या नहीं",
    chooseLanguage: "भाषा चुनिए",
    slots: { morning: "सुबह", afternoon: "दोपहर", evening: "शाम", night: "रात" },
    units: { tablet: ["गोली", "गोलियाँ"], capsule: ["कैप्सूल", "कैप्सूल"], ml: ["ml", "ml"], drop: ["बूँद", "बूँदें"] },
    foods: { before: "खाने से पहले", after: "खाने के बाद", with: "खाने के साथ" },
    parts: { amount: "कितनी", times: "कब", food: "खाना", days: "कितने दिन" },
    days: (n) => `${n} दिन`,

    headline: "“हाँ, समझ गया” कहना और समझ जाना, एक बात नहीं है।",
    intro: "समझे? हर दवा बोलकर समझाता है, फिर मरीज़ से वही बात अपने शब्दों में पूछता है। जो छूट गया, वह आपको दिखता है।",
    photo: "पर्चे की फ़ोटो लीजिए",
    type: "लिखकर भरिए",
    privacy: "पहले मरीज़ का नाम और फ़ोन नंबर ढक दीजिए। फ़ोटो Sarvam AI पढ़ता है। यह ऐप फ़ोटो नहीं रखता।",
    how: "देखिए, यह कैसे काम करता है",
    story1: "पर्चे पर लिखा है: एक कैप्सूल, रात को।", story1b: "मरीज़ सिर हिलाते हैं। “हाँ, समझ गया।”",
    story2: "समझे? उनसे वही बात पूछता है।", story2b: "मरीज़ कहते हैं, “सुबह और रात को।” यानी दोगुनी दवा।",
    story3: "सिर्फ़ वही बात फिर से समझाई जाती है।", story3b: "बोलकर, मरीज़ की अपनी भाषा में। फिर एक बार और पूछा जाता है।",
    story4: "“एक कैप्सूल, रात को।”", story4b: "अब आप दोनों को पता है। कुछ साफ़ न हो, तो दिखेगा कि आपको क्या समझाना है।",
    tryIt: "नकली दवाओं से आज़माइए",
    footer: "आवाज़ AI की है। समझे? वही दोहराता है जो आपने जाँचा है, और कभी इलाज की सलाह नहीं देता। आवाज़ समझने के लिए Sarvam AI को भेजी जाती है; यह ऐप उसे नहीं रखता। इमरजेंसी में 112 पर फ़ोन कीजिए।",

    stop: "यहीं रोकिए", clear: "सब मिटाइए", cancel: "रद्द कीजिए",
    reading: "पर्चा पढ़ा जा रहा है",
    readingSoon: "आम तौर पर 5 से 10 सेकंड लगते हैं।",
    readingLong: (n) => `अभी पढ़ा जा रहा है, ${n} सेकंड हुए। करीब एक मिनट बाद यह अपने आप रुक जाएगा।`,
    photoAlt: "आपकी ली हुई पर्चे की फ़ोटो", fullSize: "बड़ा करके देखिए",
    badKind: (kind) => `“${kind}” फ़ाइल नहीं पढ़ी जा सकती। JPG या PNG फ़ोटो, या PDF चुनिए।`,
    badSize: (mb) => `यह फ़ाइल ${mb} MB की है। 10 MB तक की फ़ाइल चुनिए।`,
    badEmpty: "यह फ़ाइल ख़ाली है। फिर से चुनिए।",
    noneFound: "फ़ोटो में कोई दवा नहीं मिली। पास से, काग़ज़ सीधा रखकर फ़ोटो लीजिए, या लिखकर भरिए।",
    leftOut: (n) => `कुछ लाइनें पर्चे से मेल नहीं खाईं, इसलिए छोड़ दी गईं। ${n} दवाएँ मिलीं: पर्चे पर गिनिए, और जो छूटी हो उसे जोड़िए।`,

    first: "पहली दवा भरिए", another: "एक और दवा भरिए", correctThis: "यह दवा सुधारिए",
    compare: (i, n) => `दवा ${i} / ${n}: पर्चे से मिलाइए`,
    yourself: (i, n) => `दवा ${i} / ${n}: यह आप ख़ुद समझाइए`,
    why: { as_needed: "यह दवा सिर्फ़ ज़रूरत पड़ने पर लेनी है।", varies: "इसकी मात्रा दिन में बदलती है।" },
    cannotCheck: "समझे? अभी ऐसी दवा नहीं जाँच सकता। यह आख़िरी सूची में रहेगी, ताकि छूट न जाए।",
    addInPerson: "ख़ुद समझाने वाली सूची में रखिए", readWrong: "ग़लत पढ़ा गया। सुधारिए",
    name: "दवा का नाम और मात्रा (mg)", when: "कब लेनी है? समय पर दबाइए।", each: "एक बार में", form: "दवा का रूप",
    food: "खाना", daysLabel: "कितने दिन", notOnPaper: "पर्चे पर नहीं है",
    add: "दवा जोड़िए", matches: "पर्चे से मेल खाती है", save: "सुधार सेव कीजिए", skip: "यह दवा नहीं है। छोड़िए",
    needAmount: "पर्चे पर नहीं मिला। ख़ुद भरिए।", needWhen: "पर्चे पर समय नहीं लिखा। पक्का न हो तो डॉक्टर से पूछिए।",
    noName: "नाम वैसे ही लिखिए जैसे छपा है।", twin: "यह नाम सूची में पहले से है। उसे सुधारिए, या यहाँ mg भी लिखिए ताकि फ़र्क़ दिखे।",
    noWhen: "कम से कम एक समय चुनिए।", noAmount: "एक बार में कितनी लेनी है?", badAmount: "0.5 से 100 तक लिखिए, जैसे 1 या 1.5।", badDays: "1 से 365 तक पूरे दिन लिखिए।",

    noneYet: "अभी कोई दवा नहीं", onSheet: (n) => `सूची में ${n} ${n === 1 ? "दवा" : "दवाएँ"}`,
    empty: "जो दवा आप जोड़ेंगे, वह यहाँ दिखेगी। मरीज़ को सुनाने से पहले आप उसे एक बार और जाँच सकेंगे।", fillExample: "दो नकली दवाएँ भरिए",
    correct: "सुधारिए", remove: "हटाइए", inPerson: "ख़ुद समझाइए।",
    whichLanguage: "मरीज़ कौन-सी भाषा बोलते हैं?",
    confirm: (n) => (n === 1 ? "पर्चे पर 1 दवा है, और मैंने उसे जाँच लिया है।" : `पर्चे पर ${n} दवाएँ हैं, और मैंने हर एक जाँच ली है।`),
    begin: "अब मरीज़ को दीजिए",

    explainInPerson: (n) => (n === 1 ? "1 दवा आप ख़ुद समझाइए" : `${n} दवाएँ आप ख़ुद समझाइए`),
    allCorrect: (n) => (n === 1 ? "मरीज़ ने दवा सही बताई" : `मरीज़ ने सभी ${n} दवाएँ सही बताईं`),
    askedQuestion: "मरीज़ ने कोई सवाल पूछा या तकलीफ़ बताई। जाने से पहले डॉक्टर या फ़ार्मासिस्ट से बात कराइए।",
    stillUnclear: (parts) => `दो बार के बाद भी साफ़ नहीं: ${parts}।`,
    notChecked: "आज नहीं पूछी गई।", notExplained: "समझे? ने यह नहीं समझाई।",
    saidRight: "सही बताईं", firstTry: "पहली बार में सही।", secondTry: (parts) => `दूसरी बार में सही। मुश्किल बात: ${parts}।`,
    daily: "रोज़ की दवाएँ", print: "सूची प्रिंट कीजिए",

    sure: "सब मिटा दें?", keep: "रहने दीजिए",
    sureText: (n) => `${n ? `${n} ${n === 1 ? "दवा" : "दवाएँ"} और सारे जवाब` : "फ़ोटो और उसकी दवाएँ"} मिट जाएँगे। कुछ भी सेव नहीं है, इसलिए वापस नहीं आएगा।`,

    tryAgain: "फिर कोशिश कीजिए",
    offline: "इंटरनेट नहीं है। जोड़कर फिर कोशिश कीजिए।",
    lost: "ऐप से संपर्क टूट गया। देखिए कि ऐप चल रहा है, फिर कोशिश कीजिए।",
    unknown: "यहाँ कुछ गड़बड़ हुई। फिर कोशिश कीजिए।",
    noVoice: "आवाज़ नहीं चल रही, इसलिए मरीज़ को पढ़कर सुनाइए।",
    mic: {
      NotAllowedError: "माइक बंद है। ब्राउज़र की सेटिंग में इस साइट के लिए माइक चालू कीजिए, या नीचे जवाब लिखिए।",
      NotFoundError: "कोई माइक नहीं मिला। माइक लगाइए, या नीचे जवाब लिखिए।",
      NotReadableError: "कोई दूसरा ऐप माइक चला रहा है। उसे बंद कीजिए, या नीचे जवाब लिखिए।",
      other: "यह ब्राउज़र आवाज़ नहीं ले सकता। नीचे जवाब लिखिए।",
    },
    errors: {
      file: "यह फ़ाइल या रिकॉर्डिंग नहीं चली। दूसरी आज़माइए।", key: "Sarvam की API key सही नहीं है। .env फ़ाइल में SARVAM_API_KEY देखिए।",
      credits: "Sarvam के क्रेडिट ख़त्म हो गए। यहाँ कुछ नहीं मिटा। क्रेडिट जोड़कर फिर कोशिश कीजिए।", model: "यह आवाज़ इस खाते में नहीं चलती। .env फ़ाइल में TTS_MODEL देखिए।",
      busy: "अभी बहुत लोग इस्तेमाल कर रहे हैं। दस सेकंड रुककर फिर कोशिश कीजिए।", unreachable: "Sarvam तक नहीं पहुँच पाए। इंटरनेट देखकर फिर कोशिश कीजिए।",
      down: "Sarvam में अभी दिक़्क़त है। थोड़ी देर में फिर कोशिश कीजिए।", answer: "वह जवाब समझ नहीं आया। फिर कोशिश कीजिए।",
      slow: "पढ़ने में एक मिनट से ज़्यादा लगा, इसलिए रोक दिया। फिर कोशिश कीजिए, या लिखकर भरिए।", blurry: "फ़ोटो में लिखावट साफ़ नहीं है। अच्छी रोशनी में, काग़ज़ सीधा रखकर फिर लीजिए, या लिखकर भरिए।",
      details: "दवा की जानकारी फिर से देखिए।", kind: "यह फ़ाइल नहीं पढ़ी जा सकती। JPG या PNG फ़ोटो, या PDF चुनिए।", big: "यह फ़ाइल 10 MB से बड़ी है। छोटी फ़ोटो लीजिए।", long: "रिकॉर्डिंग बहुत लंबी है। 25 सेकंड से कम में बताइए।",
    },

    // The patient reads and hears these.
    count: (i, n) => `दवा ${i} / ${n}`, youSaid: (words) => `आपने कहा: ${words}`,
    good: "सही", redo: "फिर से बताइए", next: "अगली दवा", finished: "पूरा हुआ",
    listenAgain: "फिर से सुनिए", cannotSpeak: "बोल नहीं सकते? लिखकर बताइए", yourAnswer: "आपका जवाब", send: "भेजिए",
    speak: "बोलिए", stopSpeaking: "बात पूरी हुई, रोकिए",
    status: {
      loading: ["सुनिए", "आवाज़ आ रही है…"], playing: ["सुनिए", "बीच में भी बोल सकते हैं"], ready: ["बोलिए", "बटन दबाकर बताइए"],
      asking: ["रुकिए", "माइक चालू हो रहा है…"], recording: ["मैं सुन रही हूँ", ""], thinking: ["समझ रही हूँ", "बस एक पल…"], failed: ["रुकिए", "अभी कुछ ठीक नहीं है"], over: ["", ""],
    },
    silent: "आवाज़ नहीं आ रही, माइक के पास बोलिए", secondsLeft: (n) => `${n} सेकंड बाकी`, pressWhenDone: "बात पूरी हो तो बटन दबाइए",
  },

  en: {
    language: "English",
    title: "Samjhe? Did they understand their medicine?",
    chooseLanguage: "Choose a language",
    slots: { morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night" },
    units: { tablet: ["tablet", "tablets"], capsule: ["capsule", "capsules"], ml: ["ml", "ml"], drop: ["drop", "drops"] },
    foods: { before: "before food", after: "after food", with: "with food" },
    parts: { amount: "How much", times: "When", food: "Food", days: "How long" },
    days: (n) => `${n} day${s(n)}`,

    headline: "“Yes, I understood” is not the same as understanding.",
    intro: "Samjhe? explains each medicine aloud, then asks the patient to say it back. You see what they missed.",
    photo: "Photograph the prescription",
    type: "Type it instead",
    privacy: "Cover the patient’s name and phone number first. Sarvam AI reads the photo. This app does not keep it.",
    how: "See how it works",
    story1: "The paper says: one capsule, at night.", story1b: "The patient nods. “Yes, I understood.”",
    story2: "Samjhe? asks them to say it back.", story2b: "“Morning and night,” says the patient. That is double the dose.",
    story3: "It explains only that part again.", story3b: "Aloud, in the patient’s own language. Then it asks once more.",
    story4: "“One capsule, at night.”", story4b: "Now you both know. If something is still unclear, you see what to explain yourself.",
    tryIt: "Try it with made-up medicines",
    footer: "AI voice. Samjhe? repeats only what you confirm and never gives medical advice. Recordings go to Sarvam AI to be understood; this app does not keep them. In an emergency, call 112.",

    stop: "Stop here", clear: "Clear everything", cancel: "Cancel",
    reading: "Reading the prescription",
    readingSoon: "Usually takes 5 to 10 seconds.",
    readingLong: (n) => `Still working, ${n} seconds so far. It stops by itself after about a minute.`,
    photoAlt: "The prescription you photographed", fullSize: "Open it full size",
    badKind: (kind) => `“${kind}” files cannot be read. Use a JPG or PNG photo, or a PDF.`,
    badSize: (mb) => `That file is ${mb} MB. The limit is 10 MB.`,
    badEmpty: "That file is empty. Choose it again.",
    noneFound: "No medicines were found in that photo. Get closer, keep the page flat, or type them instead.",
    leftOut: (n) => `Some lines did not match the paper and were left out. ${n} medicine${s(n)} found: count them on the paper and add any that are missing.`,

    first: "Add the first medicine", another: "Add another medicine", correctThis: "Correct this medicine",
    compare: (i, n) => `Medicine ${i} of ${n}: compare it with the paper`,
    yourself: (i, n) => `Medicine ${i} of ${n}: explain this one yourself`,
    why: { as_needed: "Taken only when needed.", varies: "The dose changes during the day." },
    cannotCheck: "Samjhe? cannot check that kind of instruction yet. It will be listed on the final sheet so it is not forgotten.",
    addInPerson: "Add to the explain-in-person list", readWrong: "It was read wrongly. Correct it",
    name: "Medicine and strength", when: "When is it taken? Tap the times.", each: "Each time", form: "Form of the medicine",
    food: "Food", daysLabel: "Days", notOnPaper: "Not on the paper",
    add: "Add medicine", matches: "It matches the paper", save: "Save the correction", skip: "Not a medicine. Skip",
    needAmount: "Not found on the paper. Fill it in.", needWhen: "The paper does not name the times. Ask the prescriber if you are unsure.",
    noName: "Write the name as it is printed.", twin: "This name is already on the sheet. Correct that one, or add the strength here to tell them apart.",
    noWhen: "Tap at least one time of day.", noAmount: "How much is taken each time?", badAmount: "Use a number from 0.5 to 100, in halves.", badDays: "Use whole days, from 1 to 365.",

    noneYet: "No medicines yet", onSheet: (n) => `${n} medicine${s(n)} on the sheet`,
    empty: "Each medicine you add appears here, ready to check once more before the patient hears it.", fillExample: "Fill in two made-up medicines",
    correct: "Correct", remove: "Remove", inPerson: "Explain in person.",
    whichLanguage: "Which language does the patient speak?",
    confirm: (n) => (n === 1 ? "There is 1 medicine on the paper, and I checked it." : `There are ${n} medicines on the paper, and I checked each one.`),
    begin: "Hand over to the patient",

    explainInPerson: (n) => `Explain ${n} medicine${s(n)} in person`,
    allCorrect: (n) => (n === 1 ? "The medicine was said back correctly" : `All ${n} medicines were said back correctly`),
    askedQuestion: "The patient asked a question or mentioned a symptom. Speak to the doctor or pharmacist before they leave.",
    stillUnclear: (parts) => `Still not clear after two tries: ${parts}.`,
    notChecked: "Not checked today.", notExplained: "Samjhe? did not explain this one.",
    saidRight: "Said back correctly", firstTry: "Right the first time.", secondTry: (parts) => `Right on the second try. Hard part: ${parts}.`,
    daily: "Medicines for each day", print: "Print the sheet",

    sure: "Clear everything?", keep: "Keep it",
    sureText: (n) => `${n ? `${n} medicine${s(n)} and any answers` : "The photo and its medicines"} will be removed. Nothing is saved, so this cannot be undone.`,

    tryAgain: "Try again",
    offline: "This device is offline. Reconnect, then try again.",
    lost: "This page lost contact with the app. Check that the app is still running, then try again.",
    unknown: "Something went wrong here. Try again.",
    noVoice: "The voice is not working, so read the text aloud to the patient.",
    mic: {
      NotAllowedError: "The microphone is blocked. Allow it in the browser’s site settings, or type the answer below.",
      NotFoundError: "No microphone was found. Plug one in, or type the answer below.",
      NotReadableError: "Another app is using the microphone. Close it, or type the answer below.",
      other: "This browser cannot record here. Type the answer below.",
    },
    errors: {},  // the server already writes these in English

    count: (i, n) => `Medicine ${i} of ${n}`, youSaid: (words) => `You said: ${words}`,
    good: "Correct", redo: "Say this again", next: "Next medicine", finished: "Finished",
    listenAgain: "Listen again", cannotSpeak: "Cannot speak? Type your answer", yourAnswer: "Your answer", send: "Send",
    speak: "Speak", stopSpeaking: "I have finished speaking",
    status: {
      loading: ["Listen", "The voice is coming…"], playing: ["Listen", "You can speak at any time"], ready: ["Speak", "Press the button and tell me"],
      asking: ["Wait", "Turning on the microphone…"], recording: ["I am listening", ""], thinking: ["Understanding", "One moment…"], failed: ["Wait", "Something is not right"], over: ["", ""],
    },
    silent: "I cannot hear you. Speak near the phone", secondsLeft: (n) => `${n} second${s(n)} left`, pressWhenDone: "Press the button when you finish",
  },
};

let helper = "en", patient = "en";  // the person holding the phone, and the person taking the medicine
const t = (key, ...values) => { const words = WORDS[helper][key]; return typeof words === "function" ? words(...values) : words; };
const p = (key, ...values) => { const words = WORDS[patient][key]; return typeof words === "function" ? words(...values) : words; };

// data-t is for the helper and data-p for the patient. data-t-label and data-t-hint fill in attributes.
function fillWords() {
  document.documentElement.lang = helper;
  document.title = t("title");
  for (const [mark, say] of [["t", t], ["p", p]]) {
    for (const el of document.querySelectorAll(`[data-${mark}]`)) el.textContent = say(el.dataset[mark]);
  }
  for (const el of document.querySelectorAll("[data-t-label]")) el.setAttribute(el.tagName === "IMG" ? "alt" : "aria-label", t(el.dataset.tLabel));
  for (const el of document.querySelectorAll("[data-t-hint]")) el.placeholder = t(el.dataset.tHint);
  for (const el of document.querySelectorAll("[data-t-slot]")) el.textContent = t("slots")[el.dataset.tSlot];
  for (const el of document.querySelectorAll("[data-t-unit]")) el.textContent = t("units")[el.dataset.tUnit][0];
  for (const el of document.querySelectorAll("[data-t-food]")) el.textContent = t("foods")[el.dataset.tFood];
  for (const el of document.querySelectorAll(".patient")) el.lang = patient;
  for (const el of document.querySelectorAll(".helper")) el.lang = helper;
}

// Only the language is remembered on this device. Nothing about medicines or people is.
function firstLanguage() {
  let saved = null;
  try { saved = localStorage.getItem("language"); } catch { /* storage can be blocked */ }
  const wanted = [saved, ...(navigator.languages ?? [])].map((code) => (code ?? "").slice(0, 2));
  return wanted.find((code) => Object.hasOwn(WORDS, code)) ?? "en";
}
