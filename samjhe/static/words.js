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
    choosePhoto: "फ़ोटो चुनिए",
    gameTitle: "क्या आप ग़लती पकड़ सकते हैं?", gameStep: (i, n) => `मरीज़ ${i} / ${n}`,
    paperSays: "पर्चे पर लिखा है", hearPatient: "मरीज़ की बात सुनिए", understood: "सही समझे", notRight: "कुछ ग़लत है",
    gameRight: "सही पकड़ा।", gameWrong: "नहीं, फिर से देखिए।", nextPatient: "अगला मरीज़", seeScore: "नतीजा देखिए", playAgain: "फिर से खेलिए",
    patients: ["हाँ, हाँ, समझ गया। एक सुबह लूँगा और एक रात को, पाँच दिन तक।", "एक सुबह लेनी है और एक रात को, दोनों बार खाना खाने के बाद।", "रात को एक लूँगा। और जब ठीक लगेगा, तो बंद कर दूँगा।"],
    reasons: ["सुबह वाली एक ज़्यादा है। दवा दोगुनी हो गई।", "समय सही है, और खाने के बाद भी। कुछ नहीं छूटा।", "पर्चे पर 7 दिन लिखा है। बीच में बंद करना भी ग़लती है।"],
    score: (n) => (n === 3 ? "आपने तीनों सही पहचाने।" : `आपने 3 में से ${n} सही पहचाने।`),
    scoreAbout: "Samjhe? हर मरीज़ से वापस सुनता है, हर बात जाँचता है, और जो छूट गया, बस वही फिर समझाता है।",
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
    writtenIn: "लिखा हुआ किस भाषा में दिखे?", voiceIn: "आवाज़ किस भाषा में हो?",
    confirm: (n) => (n === 1 ? "पर्चे पर 1 दवा है, और मैंने उसे जाँच लिया है।" : `पर्चे पर ${n} दवाएँ हैं, और मैंने हर एक जाँच ली है।`),
    begin: "अब मरीज़ को दीजिए",

    explainInPerson: (n) => (n === 1 ? "1 दवा आप ख़ुद समझाइए" : `${n} दवाएँ आप ख़ुद समझाइए`),
    allCorrect: (n) => (n === 1 ? "मरीज़ ने दवा सही बताई" : `मरीज़ ने सभी ${n} दवाएँ सही बताईं`),
    askedQuestion: "मरीज़ ने कोई सवाल पूछा या तकलीफ़ बताई। जाने से पहले डॉक्टर या फ़ार्मासिस्ट से बात कराइए।",
    stillUnclear: (parts) => `दो बार के बाद भी साफ़ नहीं: ${parts}।`,
    notChecked: "आज नहीं पूछी गई।", notExplained: "समझे? ने यह नहीं समझाई।",
    saidRight: "सही बताईं", firstTry: "पहली बार में सही।", secondTry: (parts) => `दूसरी बार में सही। मुश्किल बात: ${parts}।`,
    daily: "रोज़ की दवाएँ", print: "सूची प्रिंट कीजिए",

    takeHome: "मरीज़ के घर ले जाने के लिए",
    noteAbout: "हर दवा, समय के हिसाब से, मरीज़ की भाषा में एक वॉइस नोट। यह किसी भी फ़ोन पर चलता है, इस ऐप के बिना भी।",
    makeNote: "वॉइस नोट बनाइए", makingNote: "वॉइस नोट बन रहा है…", sendNote: "वॉइस नोट भेजिए", saveNote: "वॉइस नोट सेव कीजिए", setReminders: "याद दिलाने का समय चुनिए",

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
      today: "आज की मुफ़्त सीमा पूरी हो गई। यह रात 12 बजे (भारत के समय से) फिर चालू होगा।",
      visitor: "इस कनेक्शन की इस घंटे की सीमा पूरी हो गई। अगले घंटे फिर कोशिश कीजिए।",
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

    // The page the patient opens at home.
    listen: "सुनिए", stopVoice: "रोकिए", gettingVoice: "आवाज़ आ रही है…",
    dueNow: { morning: "सुबह की दवाएँ", afternoon: "दोपहर की दवाएँ", evening: "शाम की दवाएँ", night: "रात की दवाएँ" },
    told: (names) => `${names}: वैसे ही लीजिए, जैसे आपको सामने समझाया गया।`, ifUnsure: "कोई शक हो, तो डॉक्टर या फ़ार्मासिस्ट से पूछिए।",
    reminders: "याद दिलाना", chooseTimes: "पर्चे पर घड़ी का समय नहीं लिखा। जो समय आपको ठीक लगे, चुनिए।",
    openEnded: (names, days) => `पर्चे पर ${names} के दिन नहीं लिखे। ${days} दिन बाद याद दिलाना बंद हो जाएगा। इसका मतलब यह नहीं कि दवा बंद करनी है।`,
    addCalendar: "इस फ़ोन के कैलेंडर में जोड़िए", calendarAdded: "आपका कैलेंडर खुलना चाहिए। “Add All” दबाइए, फिर देखिए कि पहला समय वहाँ दिख रहा है। अगर कोई डाउनलोड दिखे, तो उसे दबाकर खोलिए।",
    googleSteps: "हर एक को दबाइए, Google Calendar खुलेगा। वहाँ सूचना का समय “At time of event” चुनिए, फिर Save दबाइए।",
    sendPage: "यह पेज दूसरे फ़ोन पर भेजिए", linkCopied: "लिंक कॉपी हो गया। इसे मैसेज में पेस्ट कीजिए।", linkPrivate: "जिसके पास लिंक है, वह ये दवाएँ देख सकता है।",
    tapToHear: "सुनने के लिए यह लिंक खोलिए:", needTime: "हर एक के लिए समय चुनिए।",
    badLink: "यह लिंक अधूरा है। जिसने भेजा है, उससे फिर से भेजने को कहिए।",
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
    choosePhoto: "Choose a photo",
    gameTitle: "Can you catch the mistake?", gameStep: (i, n) => `Patient ${i} of ${n}`,
    paperSays: "The paper says", hearPatient: "Hear the patient", understood: "They understood", notRight: "Something is wrong",
    gameRight: "You got it.", gameWrong: "Not quite.", nextPatient: "Next patient", seeScore: "See your score", playAgain: "Play again",
    patients: ["Yes, yes, I understood. One in the morning and one at night, for five days.", "One in the morning and one at night, both times after I eat.", "One at night. And once I feel better, I’ll stop."],
    reasons: ["The morning one is extra. That doubles the dose.", "Right times, and after food. Nothing was missed.", "The paper says 7 days. Stopping early is a mistake too."],
    score: (n) => (n === 3 ? "You got all 3 right." : `You got ${n} of 3 right.`),
    scoreAbout: "Samjhe? asks every patient to say it back, checks each part, and explains only what they missed.",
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
    writtenIn: "Which language should the writing be in?", voiceIn: "Which language should the voice speak?",
    confirm: (n) => (n === 1 ? "There is 1 medicine on the paper, and I checked it." : `There are ${n} medicines on the paper, and I checked each one.`),
    begin: "Hand over to the patient",

    explainInPerson: (n) => `Explain ${n} medicine${s(n)} in person`,
    allCorrect: (n) => (n === 1 ? "The medicine was said back correctly" : `All ${n} medicines were said back correctly`),
    askedQuestion: "The patient asked a question or mentioned a symptom. Speak to the doctor or pharmacist before they leave.",
    stillUnclear: (parts) => `Still not clear after two tries: ${parts}.`,
    notChecked: "Not checked today.", notExplained: "Samjhe? did not explain this one.",
    saidRight: "Said back correctly", firstTry: "Right the first time.", secondTry: (parts) => `Right on the second try. Hard part: ${parts}.`,
    daily: "Medicines for each day", print: "Print the sheet",

    takeHome: "For the patient to take home",
    noteAbout: "A voice note with every medicine by time of day, in the patient’s language. It plays on any phone, without this app.",
    makeNote: "Make a voice note", makingNote: "Making the voice note…", sendNote: "Send the voice note", saveNote: "Save the voice note", setReminders: "Set reminders",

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

    // The page the patient opens at home.
    listen: "Listen", stopVoice: "Stop", gettingVoice: "The voice is coming…",
    dueNow: { morning: "Medicines for the morning", afternoon: "Medicines for the afternoon", evening: "Medicines for the evening", night: "Medicines for the night" },
    told: (names) => `${names}: take as explained to you in person.`, ifUnsure: "If you are unsure, ask your doctor or pharmacist.",
    reminders: "Reminders", chooseTimes: "The prescription gives no exact times. Choose what suits you.",
    openEnded: (names, days) => `The paper gives no number of days for ${names}. The reminders stop after ${days} days. That does not mean you should stop the medicine.`,
    addCalendar: "Add to this phone’s calendar", calendarAdded: "Your calendar should open. Tap “Add All”, then check that the first reminder is there. If you see a download instead, tap it to open it.",
    googleSteps: "Tap each one to open it in Google Calendar. Set the notification to “At time of event”, then tap Save.",
    sendPage: "Send this page to another phone", linkCopied: "Link copied. Paste it into a message.", linkPrivate: "Anyone with the link can see these medicines.",
    tapToHear: "Open this link to hear it:", needTime: "Choose a time for each one.",
    badLink: "This link is incomplete. Ask the person who sent it to send it again.",
  },

  te: {
    language: "తెలుగు",
    title: "Samjhe? మందుల గురించి అర్థమైందా?",
    chooseLanguage: "భాష ఎంచుకోండి",
    slots: { morning: "ఉదయం", afternoon: "మధ్యాహ్నం", evening: "సాయంత్రం", night: "రాత్రి" },
    units: { tablet: ["మాత్ర", "మాత్రలు"], capsule: ["క్యాప్సూల్", "క్యాప్సూల్స్"], ml: ["ml", "ml"], drop: ["చుక్క", "చుక్కలు"] },
    foods: { before: "భోజనానికి ముందు", after: "భోజనం తర్వాత", with: "భోజనంతో పాటు" },
    parts: { amount: "ఎంత", times: "ఎప్పుడు", food: "భోజనం", days: "ఎన్ని రోజులు" },
    days: (n) => `${n} ${n === 1 ? "రోజు" : "రోజులు"}`,

    headline: "“అర్థమైంది” అనడం, నిజంగా అర్థం కావడం ఒకటి కాదు.",
    intro: "Samjhe? ప్రతి మందు గురించి గట్టిగా చెప్పి, అదే విషయాన్ని రోగిని తిరిగి చెప్పమంటుంది. వారు ఏది మర్చిపోయారో మీకు కనిపిస్తుంది.",
    photo: "మందుల చీటీ ఫోటో తీయండి",
    type: "టైప్ చేయండి",
    privacy: "ముందు రోగి పేరు, ఫోన్ నంబర్ కనిపించకుండా కప్పండి. ఫోటోను Sarvam AI చదువుతుంది. ఈ యాప్ ఫోటోను దాచుకోదు.",
    choosePhoto: "ఫోటో ఎంచుకోండి",
    gameTitle: "తప్పు పట్టుకోగలరా?", gameStep: (i, n) => `రోగి ${i} / ${n}`,
    paperSays: "చీటీలో ఉంది", hearPatient: "రోగి మాట వినండి", understood: "సరిగ్గా అర్థమైంది", notRight: "ఏదో తప్పు ఉంది",
    gameRight: "సరిగ్గా చెప్పారు.", gameWrong: "కాదు, మళ్ళీ చూడండి.", nextPatient: "తర్వాతి రోగి", seeScore: "ఫలితం చూడండి", playAgain: "మళ్ళీ ఆడండి",
    patients: ["ఆ, అర్థమైంది. పొద్దున ఒకటి, రాత్రి ఒకటి, ఐదు రోజులు వేసుకుంటాను.", "పొద్దున ఒకటి, రాత్రి ఒకటి, రెండుసార్లూ తిన్న తర్వాత వేసుకోవాలి.", "రాత్రి ఒకటి వేసుకుంటాను. తగ్గిపోగానే ఆపేస్తాను."],
    reasons: ["పొద్దున ఒకటి ఎక్కువ. మందు రెట్టింపు అవుతుంది.", "సమయాలు సరిగ్గా ఉన్నాయి, తిన్న తర్వాత అని కూడా చెప్పారు. ఏదీ మర్చిపోలేదు.", "చీటీలో 7 రోజులు అని ఉంది. మధ్యలో ఆపేయడం కూడా తప్పే."],
    score: (n) => (n === 3 ? "మూడూ సరిగ్గా చెప్పారు." : `3లో ${n} సరిగ్గా చెప్పారు.`),
    scoreAbout: "Samjhe? ప్రతి రోగిని తిరిగి చెప్పమంటుంది, ప్రతి విషయం చూస్తుంది, మర్చిపోయింది మాత్రమే మళ్ళీ చెబుతుంది.",
    tryIt: "ఉదాహరణ మందులతో ప్రయత్నించండి",
    footer: "ఇది AI గొంతు. Samjhe? మీరు సరిచూసినదే చెబుతుంది, వైద్య సలహా ఎప్పుడూ ఇవ్వదు. మాటలను అర్థం చేసుకోవడానికి Sarvam AIకి పంపుతాం; ఈ యాప్ వాటిని దాచుకోదు. అత్యవసరమైతే 112కి ఫోన్ చేయండి.",

    stop: "ఇక్కడ ఆపండి", clear: "అన్నీ తొలగించండి", cancel: "రద్దు చేయండి",
    reading: "మందుల చీటీ చదువుతోంది",
    readingSoon: "సాధారణంగా 5 నుండి 10 సెకన్లు పడుతుంది.",
    readingLong: (n) => `ఇంకా చదువుతోంది, ${n} సెకన్లు అయింది. సుమారు ఒక నిమిషం తర్వాత దానంతట అదే ఆగిపోతుంది.`,
    photoAlt: "మీరు తీసిన మందుల చీటీ ఫోటో", fullSize: "పెద్దదిగా చూడండి",
    badKind: (kind) => `“${kind}” ఫైల్ చదవడం కుదరదు. JPG లేదా PNG ఫోటో, లేదా PDF ఎంచుకోండి.`,
    badSize: (mb) => `ఈ ఫైల్ ${mb} MB ఉంది. 10 MB లోపు ఫైల్ ఎంచుకోండి.`,
    badEmpty: "ఈ ఫైల్ ఖాళీగా ఉంది. మళ్ళీ ఎంచుకోండి.",
    noneFound: "ఫోటోలో మందులేవీ కనిపించలేదు. దగ్గరగా, కాగితం సమానంగా పెట్టి ఫోటో తీయండి, లేదా టైప్ చేయండి.",
    leftOut: (n) => `కొన్ని లైన్లు చీటీతో సరిపోలలేదు, అందుకే వదిలేశాం. ${n} ${n === 1 ? "మందు దొరికింది" : "మందులు దొరికాయి"}: చీటీలో లెక్కపెట్టి, లేనివి చేర్చండి.`,

    first: "మొదటి మందు చేర్చండి", another: "ఇంకో మందు చేర్చండి", correctThis: "ఈ మందును సరిచేయండి",
    compare: (i, n) => `మందు ${i} / ${n}: చీటీతో సరిచూడండి`,
    yourself: (i, n) => `మందు ${i} / ${n}: దీన్ని మీరే వివరించండి`,
    why: { as_needed: "ఇది అవసరమైనప్పుడు మాత్రమే తీసుకోవాలి.", varies: "దీని మోతాదు రోజులో మారుతుంది." },
    cannotCheck: "Samjhe? ఇలాంటి మందును ఇంకా పరీక్షించలేదు. మర్చిపోకుండా ఇది చివరి జాబితాలో ఉంటుంది.",
    addInPerson: "మీరే వివరించే జాబితాలో చేర్చండి", readWrong: "తప్పుగా చదివింది. సరిచేయండి",
    name: "మందు పేరు, మోతాదు (mg)", when: "ఎప్పుడు తీసుకోవాలి? సమయం మీద నొక్కండి.", each: "ప్రతిసారి", form: "మందు రకం",
    food: "భోజనం", daysLabel: "ఎన్ని రోజులు", notOnPaper: "చీటీలో లేదు",
    add: "మందు చేర్చండి", matches: "చీటీతో సరిపోయింది", save: "మార్పు సేవ్ చేయండి", skip: "ఇది మందు కాదు. వదిలేయండి",
    needAmount: "చీటీలో దొరకలేదు. మీరే రాయండి.", needWhen: "చీటీలో సమయం లేదు. సందేహం ఉంటే డాక్టర్‌ని అడగండి.",
    noName: "పేరును చీటీలో ఉన్నట్టే రాయండి.", twin: "ఈ పేరు జాబితాలో ఇప్పటికే ఉంది. దాన్ని సరిచేయండి, లేదా తేడా తెలిసేలా ఇక్కడ mg కూడా రాయండి.",
    noWhen: "కనీసం ఒక సమయం ఎంచుకోండి.", noAmount: "ఒకసారికి ఎంత తీసుకోవాలి?", badAmount: "0.5 నుండి 100 వరకు రాయండి, ఉదాహరణకు 1 లేదా 1.5.", badDays: "1 నుండి 365 వరకు పూర్తి రోజులు రాయండి.",

    noneYet: "ఇంకా మందులు లేవు", onSheet: (n) => `జాబితాలో ${n} ${n === 1 ? "మందు" : "మందులు"}`,
    empty: "మీరు చేర్చే ప్రతి మందు ఇక్కడ కనిపిస్తుంది. రోగికి వినిపించే ముందు ఇంకోసారి సరిచూడవచ్చు.", fillExample: "రెండు ఉదాహరణ మందులు నింపండి",
    correct: "సరిచేయండి", remove: "తీసేయండి", inPerson: "మీరే వివరించండి.",
    whichLanguage: "రోగి ఏ భాష మాట్లాడతారు?",
    writtenIn: "రాసినది ఏ భాషలో కనిపించాలి?", voiceIn: "గొంతు ఏ భాషలో మాట్లాడాలి?",
    confirm: (n) => (n === 1 ? "చీటీలో 1 మందు ఉంది, దాన్ని నేను సరిచూశాను." : `చీటీలో ${n} మందులు ఉన్నాయి, ప్రతి ఒక్కటీ నేను సరిచూశాను.`),
    begin: "ఇప్పుడు రోగికి ఇవ్వండి",

    explainInPerson: (n) => `${n} ${n === 1 ? "మందు" : "మందులు"} మీరే వివరించండి`,
    allCorrect: (n) => (n === 1 ? "రోగి మందు గురించి సరిగ్గా చెప్పారు" : `రోగి ${n} మందుల గురించీ సరిగ్గా చెప్పారు`),
    askedQuestion: "రోగి ఒక ప్రశ్న అడిగారు లేదా ఏదో ఇబ్బంది చెప్పారు. వెళ్ళే ముందు డాక్టర్‌తో లేదా ఫార్మసిస్ట్‌తో మాట్లాడించండి.",
    stillUnclear: (parts) => `రెండుసార్లు ప్రయత్నించినా స్పష్టంగా లేదు: ${parts}.`,
    notChecked: "ఈరోజు అడగలేదు.", notExplained: "Samjhe? దీన్ని వివరించలేదు.",
    saidRight: "సరిగ్గా చెప్పినవి", firstTry: "మొదటిసారే సరిగ్గా చెప్పారు.", secondTry: (parts) => `రెండోసారి సరిగ్గా చెప్పారు. కష్టమైనది: ${parts}.`,
    daily: "రోజూ తీసుకోవాల్సిన మందులు", print: "జాబితా ప్రింట్ చేయండి",

    takeHome: "రోగి ఇంటికి తీసుకెళ్ళడానికి",
    noteAbout: "ప్రతి మందు, సమయం ప్రకారం, రోగి భాషలో ఒక వాయిస్ నోట్. ఈ యాప్ లేకపోయినా ఏ ఫోన్‌లోనైనా వినవచ్చు.",
    makeNote: "వాయిస్ నోట్ తయారు చేయండి", makingNote: "వాయిస్ నోట్ తయారవుతోంది…", sendNote: "వాయిస్ నోట్ పంపండి", saveNote: "వాయిస్ నోట్ సేవ్ చేయండి", setReminders: "గుర్తు చేసే సమయాలు పెట్టండి",

    sure: "అన్నీ తొలగించాలా?", keep: "ఉంచండి",
    sureText: (n) => `${n ? `${n} ${n === 1 ? "మందు" : "మందులు"}, జవాబులు అన్నీ` : "ఫోటో, అందులోని మందులు"} పోతాయి. ఏదీ సేవ్ కాలేదు, కాబట్టి తిరిగి రావు.`,

    tryAgain: "మళ్ళీ ప్రయత్నించండి",
    offline: "ఇంటర్నెట్ లేదు. కనెక్ట్ చేసి మళ్ళీ ప్రయత్నించండి.",
    lost: "యాప్‌తో సంబంధం తెగిపోయింది. యాప్ నడుస్తోందో చూసి మళ్ళీ ప్రయత్నించండి.",
    unknown: "ఏదో తప్పు జరిగింది. మళ్ళీ ప్రయత్నించండి.",
    noVoice: "గొంతు పనిచేయడం లేదు, కాబట్టి రోగికి మీరే చదివి వినిపించండి.",
    mic: {
      NotAllowedError: "మైక్ ఆపి ఉంది. బ్రౌజర్ సెట్టింగ్స్‌లో ఈ సైట్‌కి మైక్ అనుమతించండి, లేదా కింద జవాబు టైప్ చేయండి.",
      NotFoundError: "మైక్ దొరకలేదు. మైక్ పెట్టండి, లేదా కింద జవాబు టైప్ చేయండి.",
      NotReadableError: "వేరే యాప్ మైక్ వాడుతోంది. దాన్ని మూసేయండి, లేదా కింద జవాబు టైప్ చేయండి.",
      other: "ఈ బ్రౌజర్ రికార్డ్ చేయలేదు. కింద జవాబు టైప్ చేయండి.",
    },
    errors: {
      today: "ఈ రోజు ఉచిత పరిమితి అయిపోయింది. రాత్రి 12 గంటలకు (భారత సమయం) మళ్ళీ మొదలవుతుంది.",
      visitor: "ఈ కనెక్షన్‌కి ఈ గంట పరిమితి అయిపోయింది. వచ్చే గంటలో మళ్ళీ ప్రయత్నించండి.",
      file: "ఈ ఫైల్ లేదా రికార్డింగ్ పనిచేయలేదు. వేరేది ప్రయత్నించండి.", key: "Sarvam API key సరిగ్గా లేదు. .env ఫైల్‌లో SARVAM_API_KEY చూడండి.",
      credits: "Sarvam క్రెడిట్లు అయిపోయాయి. ఇక్కడ ఏదీ పోలేదు. క్రెడిట్లు చేర్చి మళ్ళీ ప్రయత్నించండి.", model: "ఈ గొంతు ఈ ఖాతాలో పనిచేయదు. .env ఫైల్‌లో TTS_MODEL చూడండి.",
      busy: "ఇప్పుడు చాలామంది వాడుతున్నారు. పది సెకన్లు ఆగి మళ్ళీ ప్రయత్నించండి.", unreachable: "Sarvamని చేరుకోలేకపోయాం. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.",
      down: "Sarvamలో ఇప్పుడు సమస్య ఉంది. కాసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి.", answer: "ఆ జవాబు అర్థం కాలేదు. మళ్ళీ ప్రయత్నించండి.",
      slow: "చదవడానికి ఒక నిమిషం దాటింది, అందుకే ఆపేశాం. మళ్ళీ ప్రయత్నించండి, లేదా టైప్ చేయండి.", blurry: "ఫోటోలో అక్షరాలు స్పష్టంగా లేవు. మంచి వెలుతురులో, కాగితం సమానంగా పెట్టి మళ్ళీ తీయండి, లేదా టైప్ చేయండి.",
      details: "మందు వివరాలు మళ్ళీ చూడండి.", kind: "ఈ ఫైల్ చదవడం కుదరదు. JPG లేదా PNG ఫోటో, లేదా PDF ఎంచుకోండి.", big: "ఈ ఫైల్ 10 MB కంటే పెద్దది. చిన్న ఫోటో తీయండి.", long: "రికార్డింగ్ చాలా పెద్దది. 25 సెకన్లలోపు చెప్పండి.",
    },

    count: (i, n) => `మందు ${i} / ${n}`, youSaid: (words) => `మీరు చెప్పింది: ${words}`,
    good: "సరైనది", redo: "ఇది మళ్ళీ చెప్పండి", next: "తర్వాతి మందు", finished: "పూర్తయింది",
    listenAgain: "మళ్ళీ వినండి", cannotSpeak: "మాట్లాడలేరా? టైప్ చేయండి", yourAnswer: "మీ జవాబు", send: "పంపండి",
    speak: "మాట్లాడండి", stopSpeaking: "చెప్పడం అయిపోయింది, ఆపండి",
    status: {
      loading: ["వినండి", "గొంతు వస్తోంది…"], playing: ["వినండి", "మధ్యలో కూడా మాట్లాడవచ్చు"], ready: ["చెప్పండి", "బటన్ నొక్కి చెప్పండి"],
      asking: ["ఆగండి", "మైక్ ఆన్ అవుతోంది…"], recording: ["నేను వింటున్నాను", ""], thinking: ["అర్థం చేసుకుంటున్నాను", "ఒక్క క్షణం…"], failed: ["ఆగండి", "ఏదో సరిగ్గా లేదు"], over: ["", ""],
    },
    silent: "మీ మాట వినిపించడం లేదు, మైక్ దగ్గర మాట్లాడండి", secondsLeft: (n) => `ఇంకా ${n} సెకన్లు`, pressWhenDone: "చెప్పడం అయ్యాక బటన్ నొక్కండి",

    // The page the patient opens at home.
    listen: "వినండి", stopVoice: "ఆపండి", gettingVoice: "గొంతు వస్తోంది…",
    dueNow: { morning: "ఉదయం మందులు", afternoon: "మధ్యాహ్నం మందులు", evening: "సాయంత్రం మందులు", night: "రాత్రి మందులు" },
    told: (names) => `${names}: మీకు ఎదురుగా వివరించినట్టే తీసుకోండి.`, ifUnsure: "సందేహం ఉంటే, డాక్టర్‌ని లేదా ఫార్మసిస్ట్‌ని అడగండి.",
    reminders: "గుర్తు చేయడం", chooseTimes: "చీటీలో గడియారం సమయం లేదు. మీకు వీలైన సమయం ఎంచుకోండి.",
    openEnded: (names, days) => `చీటీలో ${names} ఎన్ని రోజులో లేదు. ${days} రోజుల తర్వాత గుర్తు చేయడం ఆగిపోతుంది. అంటే మందు ఆపేయాలని కాదు.`,
    addCalendar: "ఈ ఫోన్ క్యాలెండర్‌లో చేర్చండి", calendarAdded: "మీ క్యాలెండర్ తెరుచుకోవాలి. “Add All” నొక్కండి, తర్వాత మొదటి సమయం అక్కడ ఉందో లేదో చూడండి. డౌన్‌లోడ్ కనిపిస్తే, దాన్ని నొక్కి తెరవండి.",
    googleSteps: "ఒక్కొక్కటి నొక్కండి, Google Calendar తెరుచుకుంటుంది. అక్కడ నోటిఫికేషన్‌ను “At time of event” గా పెట్టి, Save నొక్కండి.",
    sendPage: "ఈ పేజీని వేరే ఫోన్‌కి పంపండి", linkCopied: "లింక్ కాపీ అయింది. మెసేజ్‌లో పేస్ట్ చేయండి.", linkPrivate: "లింక్ ఉన్న ఎవరైనా ఈ మందులను చూడగలరు.",
    tapToHear: "వినడానికి ఈ లింక్ తెరవండి:", needTime: "ప్రతి దానికీ సమయం ఎంచుకోండి.",
    badLink: "ఈ లింక్ పూర్తిగా లేదు. పంపినవారిని మళ్ళీ పంపమని అడగండి.",
  },

  ta: {
    unchecked: true,  // no fluent speaker has checked it yet, so it is not offered
    language: "தமிழ்",
    title: "Samjhe? மருந்து பற்றிப் புரிந்ததா?",
    chooseLanguage: "மொழியைத் தேர்ந்தெடுங்கள்",
    slots: { morning: "காலை", afternoon: "மதியம்", evening: "மாலை", night: "இரவு" },
    units: { tablet: ["மாத்திரை", "மாத்திரைகள்"], capsule: ["கேப்சூல்", "கேப்சூல்கள்"], ml: ["ml", "ml"], drop: ["சொட்டு", "சொட்டுகள்"] },
    foods: { before: "சாப்பிடுவதற்கு முன்", after: "சாப்பிட்ட பிறகு", with: "சாப்பாட்டுடன்" },
    parts: { amount: "எவ்வளவு", times: "எப்போது", food: "சாப்பாடு", days: "எத்தனை நாள்" },
    days: (n) => `${n} ${n === 1 ? "நாள்" : "நாட்கள்"}`,

    headline: "“புரிந்தது” என்று சொல்வதும், உண்மையில் புரிவதும் ஒன்றல்ல.",
    intro: "Samjhe? ஒவ்வொரு மருந்தையும் குரலில் விளக்கி, அதையே நோயாளியைத் திரும்பச் சொல்லச் சொல்லும். எது விடுபட்டது என்று உங்களுக்குத் தெரியும்.",
    photo: "மருந்துச் சீட்டைப் படம் எடுங்கள்",
    type: "டைப் செய்யுங்கள்",
    privacy: "முதலில் நோயாளியின் பெயரையும் போன் எண்ணையும் மறைத்துவிடுங்கள். படத்தை Sarvam AI படிக்கிறது. இந்த ஆப் படத்தைச் சேமிக்காது.",
    choosePhoto: "படத்தைத் தேர்ந்தெடுங்கள்",
    gameTitle: "தவறைக் கண்டுபிடிக்க முடியுமா?", gameStep: (i, n) => `நோயாளி ${i} / ${n}`,
    paperSays: "சீட்டில் உள்ளது", hearPatient: "நோயாளி சொல்வதைக் கேளுங்கள்", understood: "சரியாகப் புரிந்தது", notRight: "ஏதோ தவறு உள்ளது",
    gameRight: "சரியாகச் சொன்னீர்கள்.", gameWrong: "இல்லை, மீண்டும் பாருங்கள்.", nextPatient: "அடுத்த நோயாளி", seeScore: "முடிவைப் பாருங்கள்", playAgain: "மீண்டும் விளையாடுங்கள்",
    patients: ["ஆமாம், புரிந்தது. காலையில் ஒன்று, இரவில் ஒன்று, ஐந்து நாட்கள்.", "காலையில் ஒன்று, இரவில் ஒன்று, இரண்டு முறையும் சாப்பிட்ட பிறகு.", "இரவில் ஒன்று. சரியானதும் நிறுத்திவிடுவேன்."],
    reasons: ["காலையில் ஒன்று அதிகம். மருந்து இரட்டிப்பாகிறது.", "நேரம் சரி, சாப்பிட்ட பிறகு என்பதும் சரி. எதுவும் விடுபடவில்லை.", "சீட்டில் 7 நாட்கள் உள்ளது. பாதியில் நிறுத்துவதும் தவறு."],
    score: (n) => (n === 3 ? "மூன்றும் சரி." : `3இல் ${n} சரி.`),
    scoreAbout: "Samjhe? ஒவ்வொரு நோயாளியையும் திரும்பச் சொல்லச் சொல்லும், ஒவ்வொன்றையும் சரிபார்க்கும், விடுபட்டதை மட்டும் மீண்டும் விளக்கும்.",
    tryIt: "மாதிரி மருந்துகளுடன் முயற்சி செய்யுங்கள்",
    footer: "இது AI குரல். Samjhe? நீங்கள் சரிபார்த்ததை மட்டுமே சொல்லும், மருத்துவ ஆலோசனை தராது. பேச்சைப் புரிந்துகொள்ள Sarvam AIக்கு அனுப்புகிறோம்; இந்த ஆப் அதைச் சேமிக்காது. அவசரத்தில் 112ஐ அழையுங்கள்.",

    stop: "இங்கே நிறுத்துங்கள்", clear: "எல்லாவற்றையும் நீக்குங்கள்", cancel: "ரத்து செய்யுங்கள்",
    reading: "மருந்துச் சீட்டைப் படிக்கிறது",
    readingSoon: "பொதுவாக 5 முதல் 10 வினாடிகள் ஆகும்.",
    readingLong: (n) => `இன்னும் படிக்கிறது, ${n} வினாடிகள் ஆகிவிட்டன. சுமார் ஒரு நிமிடத்தில் தானாகவே நின்றுவிடும்.`,
    photoAlt: "நீங்கள் எடுத்த மருந்துச் சீட்டின் படம்", fullSize: "பெரிதாகப் பாருங்கள்",
    badKind: (kind) => `“${kind}” கோப்பைப் படிக்க முடியாது. JPG அல்லது PNG படம், அல்லது PDF தேர்ந்தெடுங்கள்.`,
    badSize: (mb) => `இந்தக் கோப்பு ${mb} MB. 10 MBக்குள் உள்ள கோப்பைத் தேர்ந்தெடுங்கள்.`,
    badEmpty: "இந்தக் கோப்பு காலியாக உள்ளது. மீண்டும் தேர்ந்தெடுங்கள்.",
    noneFound: "படத்தில் மருந்து எதுவும் கிடைக்கவில்லை. அருகில், காகிதத்தைச் சமமாக வைத்துப் படம் எடுங்கள், அல்லது டைப் செய்யுங்கள்.",
    leftOut: (n) => `சில வரிகள் சீட்டுடன் பொருந்தவில்லை, அதனால் விட்டுவிட்டோம். ${n} ${n === 1 ? "மருந்து கிடைத்தது" : "மருந்துகள் கிடைத்தன"}: சீட்டில் எண்ணிப் பார்த்து, விடுபட்டதைச் சேருங்கள்.`,

    first: "முதல் மருந்தைச் சேருங்கள்", another: "இன்னொரு மருந்தைச் சேருங்கள்", correctThis: "இந்த மருந்தைத் திருத்துங்கள்",
    compare: (i, n) => `மருந்து ${i} / ${n}: சீட்டுடன் ஒப்பிடுங்கள்`,
    yourself: (i, n) => `மருந்து ${i} / ${n}: இதை நீங்களே விளக்குங்கள்`,
    why: { as_needed: "இதைத் தேவைப்படும்போது மட்டும் எடுக்க வேண்டும்.", varies: "இதன் அளவு நாளுக்குள் மாறுகிறது." },
    cannotCheck: "Samjhe? இப்படிப்பட்ட மருந்தை இன்னும் சோதிக்க முடியாது. மறக்காமல் இருக்க இது கடைசிப் பட்டியலில் இருக்கும்.",
    addInPerson: "நீங்களே விளக்கும் பட்டியலில் சேருங்கள்", readWrong: "தவறாகப் படித்தது. திருத்துங்கள்",
    name: "மருந்தின் பெயர், அளவு (mg)", when: "எப்போது எடுக்க வேண்டும்? நேரத்தைத் தொடுங்கள்.", each: "ஒவ்வொரு முறையும்", form: "மருந்தின் வகை",
    food: "சாப்பாடு", daysLabel: "எத்தனை நாள்", notOnPaper: "சீட்டில் இல்லை",
    add: "மருந்தைச் சேருங்கள்", matches: "சீட்டுடன் பொருந்துகிறது", save: "திருத்தத்தைச் சேமியுங்கள்", skip: "இது மருந்து அல்ல. விட்டுவிடுங்கள்",
    needAmount: "சீட்டில் கிடைக்கவில்லை. நீங்களே எழுதுங்கள்.", needWhen: "சீட்டில் நேரம் இல்லை. சந்தேகம் இருந்தால் டாக்டரிடம் கேளுங்கள்.",
    noName: "பெயரைச் சீட்டில் உள்ளபடியே எழுதுங்கள்.", twin: "இந்தப் பெயர் பட்டியலில் ஏற்கனவே உள்ளது. அதைத் திருத்துங்கள், அல்லது வித்தியாசம் தெரிய இங்கே mg அளவையும் எழுதுங்கள்.",
    noWhen: "குறைந்தது ஒரு நேரத்தைத் தேர்ந்தெடுங்கள்.", noAmount: "ஒரு முறைக்கு எவ்வளவு எடுக்க வேண்டும்?", badAmount: "0.5 முதல் 100 வரை எழுதுங்கள், உதாரணமாக 1 அல்லது 1.5.", badDays: "1 முதல் 365 வரை முழு நாட்களை எழுதுங்கள்.",

    noneYet: "இன்னும் மருந்துகள் இல்லை", onSheet: (n) => `பட்டியலில் ${n} ${n === 1 ? "மருந்து" : "மருந்துகள்"}`,
    empty: "நீங்கள் சேர்க்கும் ஒவ்வொரு மருந்தும் இங்கே தெரியும். நோயாளி கேட்பதற்கு முன் இன்னொரு முறை சரிபார்க்கலாம்.", fillExample: "இரண்டு மாதிரி மருந்துகளை நிரப்புங்கள்",
    correct: "திருத்துங்கள்", remove: "நீக்குங்கள்", inPerson: "நீங்களே விளக்குங்கள்.",
    whichLanguage: "நோயாளி எந்த மொழி பேசுகிறார்?",
    writtenIn: "எழுத்து எந்த மொழியில் இருக்க வேண்டும்?", voiceIn: "குரல் எந்த மொழியில் பேச வேண்டும்?",
    confirm: (n) => (n === 1 ? "சீட்டில் 1 மருந்து உள்ளது, அதை நான் சரிபார்த்தேன்." : `சீட்டில் ${n} மருந்துகள் உள்ளன, ஒவ்வொன்றையும் நான் சரிபார்த்தேன்.`),
    begin: "இப்போது நோயாளியிடம் கொடுங்கள்",

    explainInPerson: (n) => `${n} ${n === 1 ? "மருந்தை" : "மருந்துகளை"} நீங்களே விளக்குங்கள்`,
    allCorrect: (n) => (n === 1 ? "நோயாளி மருந்தைப் பற்றிச் சரியாகச் சொன்னார்" : `நோயாளி ${n} மருந்துகளையும் பற்றிச் சரியாகச் சொன்னார்`),
    askedQuestion: "நோயாளி ஒரு கேள்வி கேட்டார் அல்லது ஏதோ தொந்தரவு சொன்னார். போவதற்கு முன் டாக்டரிடம் அல்லது மருந்தாளரிடம் பேச வையுங்கள்.",
    stillUnclear: (parts) => `இரண்டு முறைக்குப் பிறகும் தெளிவாக இல்லை: ${parts}.`,
    notChecked: "இன்று கேட்கவில்லை.", notExplained: "Samjhe? இதை விளக்கவில்லை.",
    saidRight: "சரியாகச் சொன்னவை", firstTry: "முதல் முறையே சரி.", secondTry: (parts) => `இரண்டாவது முறை சரி. கடினமானது: ${parts}.`,
    daily: "தினமும் எடுக்க வேண்டிய மருந்துகள்", print: "பட்டியலை அச்சிடுங்கள்",

    takeHome: "நோயாளி வீட்டுக்கு எடுத்துச் செல்ல",
    noteAbout: "ஒவ்வொரு மருந்தும், நேரப்படி, நோயாளியின் மொழியில் ஒரு வாய்ஸ் நோட். இந்த ஆப் இல்லாமலும் எந்த போனிலும் கேட்கலாம்.",
    makeNote: "வாய்ஸ் நோட் உருவாக்குங்கள்", makingNote: "வாய்ஸ் நோட் உருவாகிறது…", sendNote: "வாய்ஸ் நோட்டை அனுப்புங்கள்", saveNote: "வாய்ஸ் நோட்டைச் சேமியுங்கள்", setReminders: "நினைவூட்டும் நேரத்தை அமையுங்கள்",

    sure: "எல்லாவற்றையும் நீக்கவா?", keep: "வைத்திருங்கள்",
    sureText: (n) => `${n ? `${n} ${n === 1 ? "மருந்தும்" : "மருந்துகளும்"} எல்லாப் பதில்களும்` : "படமும் அதில் உள்ள மருந்துகளும்"} நீக்கப்படும். எதுவும் சேமிக்கப்படவில்லை, அதனால் திரும்பக் கிடைக்காது.`,

    tryAgain: "மீண்டும் முயற்சி செய்யுங்கள்",
    offline: "இன்டர்நெட் இல்லை. இணைத்துவிட்டு மீண்டும் முயற்சி செய்யுங்கள்.",
    lost: "ஆப்புடன் தொடர்பு துண்டிக்கப்பட்டது. ஆப் இயங்குகிறதா என்று பார்த்து மீண்டும் முயற்சி செய்யுங்கள்.",
    unknown: "ஏதோ தவறு நடந்தது. மீண்டும் முயற்சி செய்யுங்கள்.",
    noVoice: "குரல் வேலை செய்யவில்லை, அதனால் நோயாளிக்கு நீங்களே படித்துக் காட்டுங்கள்.",
    mic: {
      NotAllowedError: "மைக் தடுக்கப்பட்டுள்ளது. பிரவுசர் அமைப்பில் இந்தத் தளத்துக்கு மைக்கை அனுமதியுங்கள், அல்லது கீழே பதிலை டைப் செய்யுங்கள்.",
      NotFoundError: "மைக் கிடைக்கவில்லை. மைக்கை இணையுங்கள், அல்லது கீழே பதிலை டைப் செய்யுங்கள்.",
      NotReadableError: "வேறொரு ஆப் மைக்கைப் பயன்படுத்துகிறது. அதை மூடுங்கள், அல்லது கீழே பதிலை டைப் செய்யுங்கள்.",
      other: "இந்தப் பிரவுசரில் பதிவு செய்ய முடியாது. கீழே பதிலை டைப் செய்யுங்கள்.",
    },
    errors: {
      today: "இன்றைய இலவச வரம்பு முடிந்துவிட்டது. இரவு 12 மணிக்கு (இந்திய நேரம்) மீண்டும் தொடங்கும்.",
      visitor: "இந்த இணைப்புக்கான இந்த மணிநேர வரம்பு முடிந்துவிட்டது. அடுத்த மணிநேரத்தில் மீண்டும் முயற்சி செய்யுங்கள்.",
      file: "இந்தக் கோப்பு அல்லது பதிவு வேலை செய்யவில்லை. வேறொன்றை முயற்சி செய்யுங்கள்.", key: "Sarvam API key சரியாக இல்லை. .env கோப்பில் SARVAM_API_KEY பாருங்கள்.",
      credits: "Sarvam கிரெடிட்கள் தீர்ந்துவிட்டன. இங்கே எதுவும் அழியவில்லை. கிரெடிட்களைச் சேர்த்து மீண்டும் முயற்சி செய்யுங்கள்.", model: "இந்தக் குரல் இந்தக் கணக்கில் வேலை செய்யாது. .env கோப்பில் TTS_MODEL பாருங்கள்.",
      busy: "இப்போது பலர் பயன்படுத்துகிறார்கள். பத்து வினாடிகள் பொறுத்து மீண்டும் முயற்சி செய்யுங்கள்.", unreachable: "Sarvamஐ அடைய முடியவில்லை. இன்டர்நெட்டைப் பார்த்து மீண்டும் முயற்சி செய்யுங்கள்.",
      down: "Sarvamஇல் இப்போது சிக்கல் உள்ளது. சிறிது நேரம் கழித்து மீண்டும் முயற்சி செய்யுங்கள்.", answer: "அந்தப் பதில் புரியவில்லை. மீண்டும் முயற்சி செய்யுங்கள்.",
      slow: "படிக்க ஒரு நிமிடத்துக்கு மேல் ஆனதால் நிறுத்திவிட்டோம். மீண்டும் முயற்சி செய்யுங்கள், அல்லது டைப் செய்யுங்கள்.", blurry: "படத்தில் எழுத்துகள் தெளிவாக இல்லை. நல்ல வெளிச்சத்தில், காகிதத்தைச் சமமாக வைத்து மீண்டும் எடுங்கள், அல்லது டைப் செய்யுங்கள்.",
      details: "மருந்து விவரங்களை மீண்டும் பாருங்கள்.", kind: "இந்தக் கோப்பைப் படிக்க முடியாது. JPG அல்லது PNG படம், அல்லது PDF தேர்ந்தெடுங்கள்.", big: "இந்தக் கோப்பு 10 MBஐ விடப் பெரியது. சிறிய படம் எடுங்கள்.", long: "பதிவு மிக நீளமாக உள்ளது. 25 வினாடிகளுக்குள் சொல்லுங்கள்.",
    },

    count: (i, n) => `மருந்து ${i} / ${n}`, youSaid: (words) => `நீங்கள் சொன்னது: ${words}`,
    good: "சரி", redo: "இதை மீண்டும் சொல்லுங்கள்", next: "அடுத்த மருந்து", finished: "முடிந்தது",
    listenAgain: "மீண்டும் கேளுங்கள்", cannotSpeak: "பேச முடியாதா? டைப் செய்யுங்கள்", yourAnswer: "உங்கள் பதில்", send: "அனுப்புங்கள்",
    speak: "பேசுங்கள்", stopSpeaking: "சொல்லி முடித்தேன், நிறுத்துங்கள்",
    status: {
      loading: ["கேளுங்கள்", "குரல் வருகிறது…"], playing: ["கேளுங்கள்", "நடுவிலும் பேசலாம்"], ready: ["சொல்லுங்கள்", "பட்டனை அழுத்திச் சொல்லுங்கள்"],
      asking: ["பொறுங்கள்", "மைக் ஆன் ஆகிறது…"], recording: ["நான் கேட்கிறேன்", ""], thinking: ["புரிந்துகொள்கிறேன்", "ஒரு நிமிடம்…"], failed: ["பொறுங்கள்", "ஏதோ சரியாக இல்லை"], over: ["", ""],
    },
    silent: "உங்கள் குரல் கேட்கவில்லை, மைக் அருகில் பேசுங்கள்", secondsLeft: (n) => `இன்னும் ${n} வினாடிகள்`, pressWhenDone: "சொல்லி முடித்ததும் பட்டனை அழுத்துங்கள்",

    // The page the patient opens at home.
    listen: "கேளுங்கள்", stopVoice: "நிறுத்துங்கள்", gettingVoice: "குரல் வருகிறது…",
    dueNow: { morning: "காலை மருந்துகள்", afternoon: "மதிய மருந்துகள்", evening: "மாலை மருந்துகள்", night: "இரவு மருந்துகள்" },
    told: (names) => `${names}: உங்களுக்கு நேரில் விளக்கியபடியே எடுத்துக்கொள்ளுங்கள்.`, ifUnsure: "சந்தேகம் இருந்தால், டாக்டரிடம் அல்லது மருந்தாளரிடம் கேளுங்கள்.",
    reminders: "நினைவூட்டல்", chooseTimes: "சீட்டில் கடிகார நேரம் இல்லை. உங்களுக்கு வசதியான நேரத்தைத் தேர்ந்தெடுங்கள்.",
    openEnded: (names, days) => `${names} எத்தனை நாள் என்று சீட்டில் இல்லை. ${days} நாட்களுக்குப் பிறகு நினைவூட்டல் நின்றுவிடும். மருந்தை நிறுத்த வேண்டும் என்று அர்த்தமில்லை.`,
    addCalendar: "இந்த போனின் காலண்டரில் சேருங்கள்", calendarAdded: "உங்கள் காலண்டர் திறக்க வேண்டும். “Add All” அழுத்துங்கள், பிறகு முதல் நேரம் அங்கே இருக்கிறதா என்று பாருங்கள். டவுன்லோட் தெரிந்தால், அதை அழுத்தித் திறங்கள்.",
    googleSteps: "ஒவ்வொன்றையும் அழுத்துங்கள், Google Calendar திறக்கும். அங்கே அறிவிப்பை “At time of event” என வைத்து, Save அழுத்துங்கள்.",
    sendPage: "இந்தப் பக்கத்தை வேறு போனுக்கு அனுப்புங்கள்", linkCopied: "லிங்க் காப்பி ஆனது. மெசேஜில் பேஸ்ட் செய்யுங்கள்.", linkPrivate: "லிங்க் உள்ள யாரும் இந்த மருந்துகளைப் பார்க்கலாம்.",
    tapToHear: "கேட்க இந்த லிங்கைத் திறங்கள்:", needTime: "ஒவ்வொன்றுக்கும் நேரத்தைத் தேர்ந்தெடுங்கள்.",
    badLink: "இந்த லிங்க் முழுமையாக இல்லை. அனுப்பியவரிடம் மீண்டும் அனுப்பச் சொல்லுங்கள்.",
  },
};

const OFFERED = Object.keys(WORDS).filter((code) => !WORDS[code].unchecked);

// What the helper reads, what the patient hears, and what the patient's screens are written in.
// Many people speak a language that they cannot read, so the last two are separate.
let helper = "en", patient = "en", reads = "en";
const t = (key, ...values) => { const words = WORDS[helper][key]; return typeof words === "function" ? words(...values) : words; };
const p = (key, ...values) => { const words = WORDS[reads][key]; return typeof words === "function" ? words(...values) : words; };

// data-t is for the helper and data-p for the patient's screens. data-t-label and data-t-hint fill in attributes.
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
  for (const el of document.querySelectorAll(".patient")) el.lang = reads;
  for (const el of document.querySelectorAll(".helper")) el.lang = helper;
}

// Only the language is remembered on this device. Nothing about medicines or people is.
function firstLanguage() {
  let saved = null;
  try { saved = localStorage.getItem("language"); } catch { /* storage can be blocked */ }
  const wanted = [saved, ...(navigator.languages ?? [])].map((code) => (code ?? "").slice(0, 2));
  return wanted.find((code) => OFFERED.includes(code)) ?? "en";
}
