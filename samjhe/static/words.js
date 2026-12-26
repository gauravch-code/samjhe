// Every word on screen, in each language. The spoken sentences live on the server, in speech_*.py.
// To add a language: copy one block, translate it, and add the same code to samjhe/languages.py.
"use strict";
const s = (n) => (n === 1 ? "" : "s");
// The start of a sentence, for names such as “the practice doctor”.
const start = (name) => `${name[0].toUpperCase()}${name.slice(1)}`;
const WORDS = {
  hi: {
    language: "हिन्दी",
    title: "समझे? घर से अपने डॉक्टर से पूछिए",
    chooseLanguage: "भाषा चुनिए",
    slots: { morning: "सुबह", afternoon: "दोपहर", evening: "शाम", night: "रात" },
    units: { tablet: ["गोली", "गोलियाँ"], capsule: ["कैप्सूल", "कैप्सूल"], ml: ["ml", "ml"], drop: ["बूँद", "बूँदें"] },
    foods: { before: "खाने से पहले", after: "खाने के बाद", with: "खाने के साथ" },
    parts: { amount: "कितनी", times: "कब", food: "खाना", days: "कितने दिन" },
    days: (n) => `${n} दिन`,

    explainTitle: "“हाँ, समझ में आ गया” कहना और सच में समझना, एक ही बात नहीं है।", headline: "घर बैठे अपने डॉक्टर से पूछिए, अपनी भाषा में।",
    explainIntro: "क्लिनिक के स्टाफ़ के लिए। “समझे?” हर दवा बोलकर समझाता है, फिर मरीज़ से कहता है कि वही बात अपने शब्दों में दोहराएँ। जो छूट गया, वह आपको दिखता है।", three: ["क्लिनिक आपको एक लिंक भेजता है।", "लिंक खोलिए और अपनी भाषा में बोलकर पूछिए। 10 भाषाएँ हैं।", "आपके डॉक्टर जवाब देते हैं। वे व्यस्त हों, तो दूसरे डॉक्टर।"],
    photo: "पर्चे की फ़ोटो लीजिए",
    type: "लिखकर भरिए",
    privacy: "पहले मरीज़ का नाम और फ़ोन नंबर ढक दीजिए। फ़ोटो Sarvam AI पढ़ता है। यह ऐप फ़ोटो नहीं रखता।",
    choosePhoto: "पर्चे की फ़ोटो चुनिए",
    useSample: "नमूने का पर्चा लीजिए",
    how: "देखिए, यह कैसे काम करता है", demoTitle: "वे पूछती हैं। डॉक्टर जवाब देते हैं। वे दोहराती हैं।",
    paperSays: "लक्ष्मी अम्मा के काग़ज़ों में लिखा है (उदाहरण)", patientName: "लक्ष्मी अम्मा", appName: "उनके डॉक्टर", hearIt: "सुनिए",
    // The recordings in static/voices say exactly these lines.
    demo: ["डॉक्टर साहब, मेरे घुटनों में दर्द है। मेरे पास आइबुप्रोफेन की गोली है। क्या मैं ले लूँ?", "मैंने आपकी रिपोर्ट देखी है। आइबुप्रोफेन मत लीजिए, वह आपके गुर्दों को नुकसान पहुँचा सकती है। उसकी जगह, खाने के बाद पैरासिटामोल की एक गोली लीजिए।", "आइबुप्रोफेन नहीं लूँगी। खाने के बाद पैरासिटामोल की एक गोली लूँगी।"],
    tryNowButton: "आज़माकर देखिए", docSettings: "सेटिंग", docOthers: "दूसरे सवाल", tryMore: "और मरीज़, और डॉक्टर",
    tryIt: "डेमो मरीज़ के साथ आज़माइए",
    footer: "आवाज़ AI की है। जवाब डॉक्टर देते हैं। “समझे?” ख़ुद कभी इलाज की सलाह नहीं देता।", call112: "इमरजेंसी में 112 पर फ़ोन कीजिए।",
    menuHow: "कैसे काम करता है", menuPatients: "मरीज़ों के लिए", menuDoctors: "डॉक्टरों के लिए", footDoctors: "डॉक्टरों और क्लिनिक के लिए", footMine: "मेरा पेज खोलिए", footCheck: "डॉक्टर की जाँच कैसे होती है", footExplain: "पर्चा समझाइए", footAbout: "Samjhe? के बारे में", footFilm: "फ़िल्म देखिए", footCode: "कोड देखिए", footMade: "सर्वम के साल के आख़िरी हैकाथॉन के लिए बनाया गया। अभी कोई असली क्लिनिक इसे इस्तेमाल नहीं करता।",

    stop: "यहीं रोकिए", clear: "सब मिटाइए", cancel: "रद्द कीजिए",
    reading: "पर्चा पढ़ा जा रहा है",
    readingSoon: "आम तौर पर 5 से 10 सेकंड लगते हैं।",
    readingLong: (n) => `अभी पढ़ा जा रहा है, ${n} सेकंड हुए। करीब एक मिनट बाद यह अपने आप रुक जाएगा।`,
    photoAlt: "आपकी ली हुई पर्चे की फ़ोटो", fullSize: "बड़ा करके देखिए",
    badKind: (kind) => `“${kind}” फ़ाइल नहीं पढ़ी जा सकती। JPG या PNG फ़ोटो, या PDF चुनिए।`,
    badSize: (mb) => `यह फ़ाइल ${mb} MB की है। 10 MB तक की फ़ाइल चुनिए।`,
    badEmpty: "यह फ़ाइल ख़ाली है। फिर से चुनिए।",
    noneFound: "फ़ोटो में कोई दवा नहीं मिली। पास से, काग़ज़ सीधा रखकर फ़ोटो लीजिए, या लिखकर भरिए।",
    leftOut: (n) => `कुछ लाइनें पर्चे से मेल नहीं खाईं, इसलिए छोड़ दी गईं। ${n} ${n === 1 ? "दवा मिली" : "दवाएँ मिलीं"}: पर्चे पर गिनिए, और जो छूटी हो उसे जोड़िए।`,

    first: "पहली दवा भरिए", another: "एक और दवा भरिए", correctThis: "यह दवा सुधारिए",
    compare: (i, n) => `दवा ${i} (कुल ${n}): पर्चे से मिलाइए`,
    yourself: (i, n) => `दवा ${i} (कुल ${n}): यह आप ख़ुद समझाइए`,
    why: { as_needed: "यह दवा सिर्फ़ ज़रूरत पड़ने पर लेनी है।", varies: "इसकी मात्रा दिन में बदलती है।" },
    cannotCheck: "“समझे?” अभी ऐसी दवा नहीं जाँच सकता। यह आख़िरी सूची में रहेगी, ताकि छूट न जाए।",
    addInPerson: "ख़ुद समझाने वाली सूची में रखिए", readWrong: "ग़लत पढ़ा गया। सुधारिए",
    name: "दवा का नाम और मात्रा (mg)", when: "कब लेनी है? समय चुनिए।", each: "एक बार में", form: "दवा का रूप",
    food: "खाना", daysLabel: "कितने दिन", notOnPaper: "पर्चे पर नहीं है",
    add: "दवा जोड़िए", matches: "पर्चे से मेल खाती है", save: "सुधार सेव कीजिए", skip: "यह दवा नहीं है। छोड़िए",
    needAmount: "पर्चे पर नहीं मिला। ख़ुद भरिए।", needWhen: "पर्चे पर समय नहीं लिखा। पक्का न हो तो डॉक्टर से पूछिए।",
    noName: "नाम वैसे ही लिखिए जैसे छपा है।", twin: "यह नाम सूची में पहले से है। उसे सुधारिए, या यहाँ mg भी लिखिए ताकि फ़र्क़ दिखे।",
    noWhen: "कम से कम एक समय चुनिए।", noAmount: "एक बार में कितनी लेनी है?", badAmount: "0.5 से 100 तक लिखिए, जैसे 1 या 1.5।", badDays: "1 से 365 तक कोई पूरी संख्या लिखिए, जैसे 5।",

    noneYet: "अभी कोई दवा नहीं", onSheet: (n) => `सूची में ${n} ${n === 1 ? "दवा" : "दवाएँ"}`,
    empty: "जो दवा आप जोड़ेंगे, वह यहाँ दिखेगी। मरीज़ को सुनाने से पहले आप उसे एक बार और जाँच सकेंगे।", fillExample: "उदाहरण की दो दवाएँ भरिए",
    correct: "सुधारिए", remove: "हटाइए", inPerson: "ख़ुद समझाइए।",
    whichLanguage: "मरीज़ कौन-सी भाषा बोलते हैं?",
    writtenIn: "लिखा हुआ किस भाषा में दिखे?", voiceIn: "आवाज़ किस भाषा में हो?",
    confirm: (n) => (n === 1 ? "पर्चे पर 1 दवा है, और मैंने उसे जाँच लिया है।" : `पर्चे पर ${n} दवाएँ हैं, और मैंने हर एक जाँच ली है।`),
    begin: "अब मरीज़ को दीजिए",

    explainInPerson: (n) => (n === 1 ? "1 दवा आप ख़ुद समझाइए" : `${n} दवाएँ आप ख़ुद समझाइए`),
    allCorrect: (n) => (n === 1 ? "मरीज़ ने दवा सही बताई" : `मरीज़ ने सभी ${n} दवाएँ सही बताईं`),
    askedQuestion: "मरीज़ ने कोई सवाल पूछा या तकलीफ़ बताई। मरीज़ के जाने से पहले डॉक्टर या फ़ार्मासिस्ट से बात कराइए।",
    stillUnclear: (parts) => `दो बार के बाद भी साफ़ नहीं: ${parts}।`,
    notChecked: "आज नहीं पूछी गई।", notExplained: "“समझे?” ने यह नहीं समझाई।",
    saidRight: "सही बताईं", firstTry: "पहली बार में सही।", secondTry: (parts) => `दूसरी बार में सही। मुश्किल बात: ${parts}।`,
    daily: "रोज़ की दवाएँ", print: "सूची प्रिंट कीजिए",

    takeHome: "मरीज़ के साथ घर भेजने के लिए",
    noteAbout: "हर दवा, समय के हिसाब से, मरीज़ की भाषा में एक वॉइस नोट। यह किसी भी फ़ोन पर चलता है, इस ऐप के बिना भी।",
    makeNote: "वॉइस नोट बनाइए", makingNote: "वॉइस नोट बन रहा है…", sendNote: "वॉइस नोट भेजिए", saveNote: "वॉइस नोट सेव कीजिए", setReminders: "याद दिलाने का समय चुनिए",

    sure: "सब मिटा दें?", keep: "रहने दीजिए",
    sureText: (n) => `${n ? `${n} ${n === 1 ? "दवा" : "दवाएँ"} और सारे जवाब मिट जाएँगे` : "फ़ोटो और उसकी दवाएँ मिट जाएँगी"}। कुछ भी सेव नहीं है, इसलिए वापस नहीं आएगा।`,

    tryAgain: "फिर कोशिश कीजिए",
    openingAsk: "डॉक्टर ढूँढ रहे हैं…", openingDoctor: "मरीज़ों के सवाल ला रहे हैं…", openingClinic: "मरीज़ों की सूची ला रहे हैं…", openingFamily: "देख रहे हैं कि फ़ोन करना है या नहीं…", openingSlow: "इंटरनेट धीमा है। अब भी कोशिश जारी है…",
    showMore: (n) => `और दिखाइए (${n})`, clinicFind: "नाम, बीमारी या फ़ोन नंबर से ढूँढिए", clinicNobody: (words) => `“${words}” से कोई मरीज़ नहीं मिला।`,
    offline: "इंटरनेट नहीं चल रहा। इंटरनेट चालू करके फिर कोशिश कीजिए।",
    lost: "संपर्क टूट गया। अपना इंटरनेट देखिए, फिर कोशिश कीजिए।",
    unknown: "यहाँ कुछ गड़बड़ हुई। फिर कोशिश कीजिए।",
    noVoice: "आवाज़ नहीं चल रही, इसलिए मरीज़ को पढ़कर सुनाइए।",
    mic: {
      NotAllowedError: "माइक बंद है। ब्राउज़र की सेटिंग में इस साइट के लिए माइक चालू कीजिए, या नीचे जवाब लिखिए।",
      NotFoundError: "कोई माइक नहीं मिला। माइक लगाइए, या नीचे जवाब लिखिए।",
      NotReadableError: "कोई दूसरा ऐप माइक चला रहा है। उसे बंद कीजिए, या नीचे जवाब लिखिए।",
      other: "यह ब्राउज़र आवाज़ नहीं ले सकता। नीचे जवाब लिखिए।",
    },
    errors: {
      not_checked: "आपका रजिस्ट्रेशन अभी जाँचा नहीं गया है।", stopped: "इन डॉक्टर का पेज बंद कर दिया गया है। अपने क्लिनिक में Samjhe? चलाने वाले से पूछिए।", away: "ये डॉक्टर अब यहाँ जवाब नहीं देते। अपने क्लिनिक को फ़ोन कीजिए।", no_doctor: "ये डॉक्टर अब सूची में नहीं हैं।", joins: "जुड़ने के लिए बहुत सारे लोगों ने लिखा है। कल फिर कोशिश कीजिए।", both: "पहले दोनों जाँच कीजिए, फिर दोनों पर निशान लगाइए।", let_in: "इन डॉक्टर को पहले ही आने दिया गया है। इनका पेज बंद कीजिए।",
      taken: "दूसरे डॉक्टर इसका जवाब पहले से दे रहे हैं।",
      agree: "मरीज़ का नाम लिखिए, और पूछिए कि वे राज़ी हैं या नहीं।", patient: "यह मरीज़ अब यहाँ नहीं है।", voice_sound: "यह रिकॉर्डिंग काम नहीं कर रही। फिर से रिकॉर्ड कीजिए।", voice_short: "यह बहुत छोटी थी। पूरा वाक्य पढ़िए।", voice_words: "ऐप को वे वाक्य सुनाई नहीं दिए। जैसा लिखा है, वैसा ही ज़ोर से पढ़िए।", voice_none: "यहाँ आपकी आवाज़ की रिकॉर्डिंग नहीं है। पहले रिकॉर्ड कीजिए।", big_report: "एक फ़ाइल 5 MB से बड़ी है। उसकी फ़ोटो लीजिए।", many_reports: "एक मरीज़ की ज़्यादा से ज़्यादा 12 फ़ाइलें हो सकती हैं।", no_space: "रिपोर्ट के लिए जगह नहीं बची। जिनकी ज़रूरत नहीं, उन मरीज़ों को हटाइए।", store: "सेव की हुई जानकारी अभी नहीं खुल रही। एक मिनट बाद कोशिश कीजिए।", alerts: "इस ब्राउज़र में सूचना नहीं आ सकती। Chrome या iPhone पर Safari आज़माइए।", phones: "5 जगह सूचनाएँ पहले से चालू हैं। पहले एक जगह बंद कीजिए।", mail_failed: "पहला ईमेल नहीं भेजा जा सका। पता देखकर फिर से कोशिश कीजिए।", mail_demo: "डेमो से ईमेल नहीं जाते।", alerts_failed: "पहली सूचना नहीं पहुँची। फिर से कोशिश कीजिए।",
      pass: "यह लिंक नहीं चलता। नया लिंक माँगिए।", gone: "यह सवाल अब यहाँ नहीं है। फिर से पूछिए।", again: "किसी और ने इसे अभी-अभी बदला है। फिर से कोशिश कीजिए।", done: "यह सवाल पूरा हो चुका है।", nothing: "कुछ सुनाई नहीं दिया। फिर से बोलिए।", full: "आपके कई सवालों के जवाब अभी बाकी हैं, इसलिए यह सवाल नहीं भेजा गया। अब डॉक्टर को फ़ोन कीजिए।", translate: "इसका अनुवाद नहीं हो पाया। दूसरे शब्दों में कहिए।",
      today: "आज की मुफ़्त सीमा पूरी हो गई। यह रात 12 बजे (भारत के समय से) फिर चालू होगा।",
      visitor: "इस कनेक्शन की इस घंटे की सीमा पूरी हो गई। अगले घंटे फिर कोशिश कीजिए।",
      file: "यह फ़ाइल या रिकॉर्डिंग नहीं चली। दूसरी आज़माइए।", key: "Sarvam की API key सही नहीं है। .env फ़ाइल में SARVAM_API_KEY देखिए।",
      credits: "Sarvam के क्रेडिट ख़त्म हो गए। यहाँ कुछ नहीं मिटा। क्रेडिट जोड़कर फिर कोशिश कीजिए।", model: "यह आवाज़ इस खाते में नहीं चलती। .env फ़ाइल में TTS_MODEL देखिए।",
      busy: "अभी बहुत लोग इस्तेमाल कर रहे हैं। दस सेकंड रुककर फिर कोशिश कीजिए।", unreachable: "Sarvam तक नहीं पहुँच पाए। इंटरनेट देखकर फिर कोशिश कीजिए।",
      down: "Sarvam में अभी दिक़्क़त है। थोड़ी देर में फिर कोशिश कीजिए।", answer: "वह जवाब समझ नहीं आया। फिर कोशिश कीजिए।",
      slow: "पढ़ने में एक मिनट से ज़्यादा लगा, इसलिए रोक दिया। फिर कोशिश कीजिए, या लिखकर भरिए।", garbled: "आवाज़ में कोई संख्या या समय साफ़ नहीं आया, इसलिए उसे रोक दिया। क्लिनिक को फ़ोन कीजिए।", blurry: "फ़ोटो में लिखावट साफ़ नहीं है। अच्छी रोशनी में, काग़ज़ सीधा रखकर फिर लीजिए, या लिखकर भरिए।",
      details: "दवा की जानकारी फिर से देखिए।", kind: "यह फ़ाइल नहीं पढ़ी जा सकती। JPG या PNG फ़ोटो, या PDF चुनिए।", big: "यह फ़ाइल 10 MB से बड़ी है। छोटी फ़ोटो लीजिए।", long: "रिकॉर्डिंग बहुत लंबी है। 25 सेकंड से कम में बताइए।",
    },

    // The patient reads and hears these.
    count: (i, n) => `दवा ${i} (कुल ${n})`, youSaid: (words) => `आपने कहा: ${words}`,
    good: "सही", redo: "फिर से बताइए", next: "अगली दवा", finished: "पूरा हुआ",
    listenAgain: "फिर से सुनिए", cannotSpeak: "बोलने में दिक़्क़त हो, तो लिखकर बताइए", yourAnswer: "आपका जवाब", send: "भेजिए",
    speak: "बोलिए", stopSpeaking: "बात पूरी हुई, रोकिए",
    status: {
      loading: ["सुनिए", "आवाज़ तैयार हो रही है…"], playing: ["सुनिए", "चाहें, तो बीच में ही बोलिए"], ready: ["बोलिए", "बटन दबाकर बताइए"],
      asking: ["रुकिए", "माइक चालू हो रहा है…"], recording: ["मैं सुन रही हूँ", ""], thinking: ["समझ रही हूँ", "बस एक पल…"], failed: ["रुकिए", "ऐप में कुछ गड़बड़ है"], over: ["", ""],
    },
    silent: "आपकी आवाज़ नहीं आ रही, फ़ोन के पास बोलिए", secondsLeft: (n) => `${n} सेकंड बाकी`, pressWhenDone: "बात पूरी हो तो बटन दबाइए",

    // The page the patient opens at home.
    listen: "सुनिए", stopVoice: "आवाज़ रोकिए", gettingVoice: "आवाज़ तैयार हो रही है…",
    dueNow: { morning: "सुबह की दवाएँ", afternoon: "दोपहर की दवाएँ", evening: "शाम की दवाएँ", night: "रात की दवाएँ" },
    told: (names) => `${names}: वैसे ही लीजिए, जैसे आपको सामने समझाया गया।`, ifUnsure: "कोई शक हो, तो डॉक्टर या फ़ार्मासिस्ट से पूछिए।",
    reminders: "याद दिलाना", chooseTimes: "पर्चे पर घड़ी का समय नहीं लिखा। जो समय आपको ठीक लगे, चुनिए।",
    openEnded: (names, days) => `पर्चे पर ${names} के दिन नहीं लिखे। ${days} दिन बाद याद दिलाना बंद हो जाएगा। इसका मतलब यह नहीं कि दवा बंद करनी है।`,
    addCalendar: "इस फ़ोन के कैलेंडर में जोड़िए", calendarAdded: "आपका कैलेंडर खुलना चाहिए। “Add All” दबाइए, फिर देखिए कि पहला समय वहाँ दिख रहा है। अगर कोई डाउनलोड दिखे, तो उसे दबाकर खोलिए।",
    googleSteps: "हर एक को दबाइए, Google Calendar खुलेगा। वहाँ सूचना का समय “At time of event” चुनिए, फिर Save दबाइए।",
    sendPage: "यह पेज दूसरे फ़ोन पर भेजिए", linkCopied: "लिंक कॉपी हो गया। इसे मैसेज में पेस्ट कीजिए।", linkPrivate: "जिसके पास लिंक है, वह ये दवाएँ देख सकता है।",
    tapToHear: "सुनने के लिए यह लिंक खोलिए:", needTime: "हर एक के लिए समय चुनिए।",
    badLink: "यह लिंक अधूरा है। जिसने भेजा है, उससे फिर से भेजने को कहिए।",

    // Asking the doctor. The patient reads and hears these.
    tryDemo: "डेमो: ये मरीज़ और डॉक्टर असली नहीं हैं", practiceName: "डेमो डॉक्टर", practiceInside: "डेमो डॉक्टर", notReal: "ये असली डॉक्टर नहीं हैं। यह सिर्फ़ साइट आज़माने के लिए है।", registration: (n) => `रजिस्ट्रेशन नंबर ${n}`,
    askDoctor: (name) => `${name} से पूछिए`, askIn: "आप इस भाषा में बोलेंगे और सुनेंगे", askWhat: "आपको क्या पूछना है?", askPress: "बटन दबाकर बोलिए", askListening: "सुन रही हूँ। बात पूरी हो तो बटन दबाइए",
    askKept: "डॉक्टर को आपकी बात उनकी अपनी भाषा में, आपके काग़ज़ों के साथ दिखती है। आपका सवाल ज़्यादा से ज़्यादा 30 दिन रखा जाता है।", askUrgent: "इमरजेंसी में यहाँ इंतज़ार मत कीजिए। 112 पर फ़ोन कीजिए।", askTurnOff: "रोकिए, मत भेजिए",
    askSending: "भेज रहे हैं…", askSent: (name) => `${name} को भेज दिया`, askHere: "डॉक्टर के पास यह साइट अभी खुली है। जवाब यहीं दिखेगा।", askAway: "डॉक्टर के पास यह साइट अभी खुली नहीं है। जब वे इसे खोलेंगे, तब उन्हें आपका सवाल दिखेगा। इंतज़ार न कर सकें, तो उन्हें फ़ोन कीजिए।",
    askAnswered: (name) => `${name} का जवाब आ गया`, askHear: "जवाब सुनिए", askBack: "अब अपने शब्दों में बताइए कि डॉक्टर ने क्या कहा", askChecking: "डॉक्टर देख रहे हैं कि आपने क्या कहा",
    askDone: "डॉक्टर कहते हैं कि आपने सही समझा", askAnother: "कुछ और पूछिए", askMore: "मुझे समझ नहीं आया", close: "बंद कीजिए", typeInstead: "लिखकर बताइए", typeHint: "आप अंग्रेज़ी अक्षरों में भी लिख सकते हैं, जैसे “doodh ke saath le sakte hain?”",

    // The doctor's page.
    tryDoctor: "डॉक्टर वाला पेज देखिए", doctorAnswered: "डॉक्टर ने उनके सवाल का जवाब दे दिया।", askedWaiting: "डॉक्टर ने अभी उनके सवाल का जवाब नहीं दिया।",
    docTitle: "आपके मरीज़ों के सवाल", docInvited: "डॉक्टरों और क्लिनिक के लिए", docWhy: "हर डॉक्टर का पेज खुलने से पहले एक व्यक्ति उनकी जाँच करता है। वह मेडिकल रजिस्टर में रजिस्ट्रेशन नंबर देखता है, फिर क्लिनिक को फ़ोन करता है। अभी कोई असली क्लिनिक इस साइट का इस्तेमाल नहीं करता।", docPractice: "डेमो डॉक्टर बनकर देखिए", docPracticeClinic: "डेमो क्लिनिक बनकर देखिए",
    docNone: "अभी कोई सवाल नहीं। सवाल यहाँ अपने आप दिखेंगे।", docWaiting: (n) => `${n} सवाल बाकी`,
    docWords: (language) => `उनके शब्द, ${language} में`, docUntranslated: "इसका अनुवाद नहीं हो पाया। ये मरीज़ के अपने शब्द हैं।", docLost: "हो सकता है कि अनुवाद में कोई संख्या, समय, “पहले” या “बाद” छूट गया हो। पक्का न हो, तो मरीज़ से फिर पूछिए।",
    docSpeak: "बोलकर जवाब दीजिए", docStop: "बात पूरी हुई", docCheck: "अनुवाद देखिए", docWorking: "अनुवाद हो रहा है…",
    docChecker: "यह अनुवाद दूसरे AI ने किया है, जिसने आपका जवाब नहीं देखा।", voiceTitle: "अपनी आवाज़ में जवाब दीजिए", voiceWhy: "अभी मरीज़ आपके जवाब कंप्यूटर की आवाज़ में सुनते हैं। आप चाहें तो वह आवाज़ आपकी जैसी हो सकती है, मरीज़ की भाषा में। मरीज़ को हर बार बताया जाता है कि कंप्यूटर बोल रहा है।", voiceRead: "शांत जगह में इसे ज़ोर से पढ़िए:", voiceRecord: "मेरी आवाज़ रिकॉर्ड कीजिए", voiceAgain: "फिर से रिकॉर्ड कीजिए", voiceListen: "अब सुनिए, आप इन भाषाओं में कैसे लगते हैं:", voiceUse: "मरीज़ों के लिए मेरी आवाज़ चलाइए", voiceDelete: "मेरी आवाज़ हटाइए", voiceReady: "रिकॉर्ड हो गई। मरीज़ों को अभी यह सुनाई नहीं देती।", voiceOn: "चालू है। मरीज़ आपके जवाब आपकी आवाज़ में सुनते हैं।", voiceGone: "आपकी आवाज़ हटा दी गई।", voiceKept: "यह छोटी रिकॉर्डिंग यहाँ सुरक्षित रहती है, ज़्यादा से ज़्यादा एक साल। आप इसे कभी भी हटा सकते हैं।", docFixed: (wrote, heard) => `दवा का नाम काग़ज़ों जैसा लिखा: ${wrote}। माइक ने सुना था: ${heard}।`,
    docYou: "आपका जवाब", docTheyHear: (language) => `मरीज़ यह सुनेंगे, ${language} में`, docMeans: "आपकी भाषा में इसका मतलब", docUnsure: "यह अनुवाद ग़लत हो सकता है। पक्का न हो, तो मरीज़ से कहिए कि दूसरे शब्दों में फिर से बताएँ।", docMeaning: "शायद मतलब बदल गया है। हो सकता है कि “नहीं” छूट गया हो, या बात उलटी हो गई हो। भेजने से पहले दोनों मिलाइए।", docUnchecked: "मतलब की जाँच नहीं हो पाई। भेजने से पहले दोनों को ध्यान से मिलाइए।", docDiffers: "हो सकता है कि कोई संख्या, समय, “पहले” या “बाद” बदल गया हो। भेजने से पहले दोनों मिलाइए।",
    docSendAnswer: "मरीज़ को भेजिए", docChange: "बदलिए", docSentWaiting: "भेज दिया। अब मरीज़ इसे अपने शब्दों में बताएँगे।", docUnderstood: "मरीज़ ने यह समझा",
    docBack: "वापस", docRight: "हाँ, यह सही है", docAgain: "फिर से समझाइए", docDone: "सही समझा",
    askAlerted: "डॉक्टर के फ़ोन पर सूचना भेज दी है। जवाब यहीं दिखेगा।", forPatient: (name) => `${name} के लिए`, askEarlier: "आपके पहले के सवाल", askTitle: "अपने डॉक्टर से पूछिए",

    // The assistant's page.
    clinicTitle: "मरीज़ जोड़िए", clinicInvited: "यह पेज डॉक्टर के सहायक के लिए है", clinicWhy: "डॉक्टर का पेज सहायक को एक निजी लिंक देता है। आपके पास लिंक है, तो उसे खोलिए।",
    clinicOnlyMadeUp: "डेमो क्लिनिक: सिर्फ़ मनगढ़ंत जानकारी डालिए। एक दिन बाद सब मिट जाता है।",
    clinicName: "मरीज़ का नाम", clinicNote: "डॉक्टर को क्या याद रखना है", clinicNoteHint: "उम्र, बीमारी, एलर्जी, गर्भावस्था", clinicLanguage: "मरीज़ कौन सी भाषा बोलते हैं?",
    clinicFiles: "पर्चा और रिपोर्ट", clinicPhoto: "काग़ज़ों की फ़ोटो लीजिए", clinicChoose: "फ़ाइलें चुनिए", clinicPicked: (n) => `${n} ${n === 1 ? "फ़ाइल" : "फ़ाइलें"} तैयार`, clinicDrop: "यह फ़ाइल हटाइए",
    clinicAgreed: "मरीज़ राज़ी हैं कि क्लिनिक ये काग़ज़ यहाँ 30 दिन रखे, और Sarvam AI उनके सवालों का अनुवाद करे और काग़ज़ों से दवाओं के नाम पढ़े।", clinicSave: "सेव करके लिंक बनाइए", clinicSaving: "सेव हो रहा है…",
    clinicReady: (name) => `${name} का लिंक तैयार है`, clinicReadyAbout: "इसे मरीज़ को या घर के किसी सदस्य को भेजिए। वे इसे खोलकर पूछेंगे। डॉक्टर सवाल के साथ ये काग़ज़ देखेंगे।",
    clinicSend: "लिंक भेजिए", clinicOpen: "मरीज़ वाला पेज खोलिए", clinicExplain: "अभी दवाएँ समझाइए",
    clinicPatients: "मरीज़", back: "वापस", goOn: "आगे", clinicSetup: "अभी बाकी है: सूचनाएँ और क्लिनिक का फ़ोन नंबर", clinicNone: "अभी कोई मरीज़ नहीं। मरीज़ को जोड़ने के बाद उनका लिंक यहाँ से भेजिए।", clinicReports: (n) => (n ? `${n} ${n === 1 ? "फ़ाइल" : "फ़ाइलें"}` : "कोई काग़ज़ नहीं"), clinicDays: (n) => `${n} दिन में सब मिट जाएगा`,
    clinicMore: "काग़ज़ जोड़िए", clinicRemove: "हटाइए", clinicSure: (name) => `${name} को हटाएँ?`, clinicSureText: "उनके काग़ज़, सवाल और जवाब मिट जाएँगे, और उनका लिंक नहीं चलेगा। मिटने के बाद कुछ भी वापस नहीं आएगा।",
    clinicNeedName: "मरीज़ का नाम लिखिए।", clinicNeedAgreed: "पहले मरीज़ से पूछिए, फिर इस पर निशान लगाइए।",

    // Reports and alerts on the doctor's page.
    docPapers: "उनके काग़ज़", docNoPapers: "क्लिनिक ने कोई काग़ज़ नहीं जोड़ा।", docBefore: "पहले पूछा था", docPdf: "PDF फ़ाइल", docBig: "नए टैब में खोलिए",
    docAssistant: "आपके सहायक का पेज", docAssistantAbout: "सहायक वहाँ मरीज़ और उनके काग़ज़ जोड़ते हैं। उनके पेज पर सवाल और जवाब नहीं दिखते।", docAssistantOpen: "खोलिए", docAssistantSend: "लिंक भेजिए",
    docTry: "मरीज़ की तरफ़ से देखिए", docTryAbout: "डेमो मरीज़ बनकर कुछ पूछिए, और यहाँ जवाब दीजिए।",
    alertsHead: "मरीज़ पूछे तो आपको तुरंत पता चले", alertsAsk: "इस फ़ोन या कंप्यूटर पर सूचना दीजिए", alertsWhy: "मरीज़ के पूछने पर यहाँ सूचना आएगी, पेज बंद हो तब भी। सूचना में नाम या सवाल कभी नहीं दिखता।", alertsOn: "यहाँ सूचनाएँ चालू हैं।", alertsOff: "सूचनाएँ बंद कीजिए",
    alertsBlocked: "इस साइट की सूचनाएँ बंद हैं। ब्राउज़र की सेटिंग में इजाज़त दीजिए, फिर कोशिश कीजिए।", alertsIphone: "iPhone पर पहले Share दबाइए, फिर “Add to Home Screen”। वहाँ से Samjhe? खोलकर सूचनाएँ चालू कीजिए।", alertsNo: "इस ब्राउज़र में सूचना नहीं आ सकती। Chrome या iPhone पर Safari आज़माइए।",
    pasteLink: "या अपना निजी लिंक यहाँ डालिए", pasteOpen: "खोलिए",

    // The front page and the page that shows both sides.
    demoNote: "उम्र 71 साल। शुगर है। गुर्दे कमज़ोर हैं।", forDoctors: "डॉक्टर और क्लिनिक के लिए",
    explainLink: "क्लिनिक में पर्चा समझाइए", explainBack: "पहले पेज पर जाइए",
    tryBothTitle: "दोनों तरफ़ से आज़माइए: मरीज़ और डॉक्टर", tryBothWait: "डेमो क्लिनिक बन रहा है…",
    tryPatient: "मरीज़", tryFirst: "डॉक्टर", trySecond: "दूसरे डॉक्टर", tryClinic: "क्लिनिक", trySides: "किसकी स्क्रीन",

    // Guides for people who see the site for the first time.
    flowTitle: "सवाल जवाब मिलने तक रुकता नहीं", flowAi: "हर जवाब डॉक्टर का होता है। AI सिर्फ़ लिखता है, अनुवाद करता है और बोलता है।",
    flow: [
      ["क्लिनिक उन्हें एक लिंक भेजता है", "न खाता, न पासवर्ड। लिंक उनके फ़ोन में रहता है, अगले सवाल के लिए भी।"],
      ["सवाल पहले उनके अपने डॉक्टर के पास जाता है", "डॉक्टर को अलर्ट मिलता है। वे सवाल अपनी भाषा में पढ़ते हैं, और साथ में मरीज़ की रिपोर्ट देखते हैं।"],
      ["वे व्यस्त हों, तो उसी क्लिनिक के दूसरे डॉक्टर से पूछा जाता है", "सिर्फ़ उसी तरह के डॉक्टर से: दिल का सवाल दिल के डॉक्टर के पास जाता है। डॉक्टर एक बटन दबाकर सवाल आगे भेजते हैं। वे कुछ न करें, तो थोड़ी देर बाद वह अपने-आप आगे जाता है।"],
      ["वहाँ भी कोई ख़ाली न हो, तो क्लिनिक के बाहर के डॉक्टर से", "यहाँ भी उसी तरह के डॉक्टर, जिनकी जाँच हो चुकी है, और तभी जब मरीज़ राज़ी हों। हाँ कहने से पहले उन्हें मरीज़ के बारे में कुछ नहीं दिखता।"],
      ["फिर भी कोई न मिले, तो क्लिनिक से फ़ोन करने को कहा जाता है", "मरीज़ चाहें तो घरवालों को भी बताया जाता है। मरीज़ को एक बड़ा बटन दिखता है, जिससे क्लिनिक को फ़ोन लगता है।"],
    ],
    demoHears: "वे अपनी भाषा में सुनती हैं:",
    docGets: [
      "मरीज़ अपनी भाषा में बोलकर पूछते हैं।",
      "आप उसे अपनी भाषा में पढ़ते हैं, और बोलकर या लिखकर जवाब देते हैं।",
      "आप व्यस्त हों, तो दूसरे डॉक्टर से पूछा जा सकता है।",
    ],
    // What visitors can use instead of inventing something: an answer, and saying it back right or wrong.
    docExample: "मैंने आपकी रिपोर्ट देखी है। आइबुप्रोफेन मत लीजिए, वह आपके गुर्दों को नुकसान पहुँचा सकती है। उसकी जगह, खाने के बाद पैरासिटामोल की एक गोली लीजिए।", docUseExample: "नमूने का जवाब लीजिए",
    askRight: "आइबुप्रोफेन नहीं लेनी है। खाने के बाद पैरासिटामोल की एक गोली लेनी है।", askUseReply: "नमूने के शब्द लीजिए",
    askWrong: "खाने के बाद आइबुप्रोफेन ले सकते हैं।",
    trySteps: ["पूछिए", "जवाब दीजिए", "दोहराइए", "पक्का कीजिए"],
    tryOpen: (name) => `“${name}” खोलिए।`,
    tryNow: {
      say: (name) => `आप ${name} हैं। मरीज़ की स्क्रीन पर “${t("askUseExample")}” दबाइए, फिर “${t("send")}”।`,
      own: (name) => `अब आप डॉक्टर हैं। ${name} के सवाल का जवाब दीजिए: “${t("docUseExample")}” दबाइए, या अपना जवाब लिखिए। फिर “${t("docCheck")}” दबाइए और भेजिए। या “${t("docBusy")}” दबाइए।`,
      looking: () => `पहले डॉक्टर व्यस्त हैं। “${t("docAccept")}” दबाइए। उससे पहले दूसरे डॉक्टर को न नाम दिखता है, न सवाल।`,
      taken: () => `अब आप दूसरे डॉक्टर हैं, और सवाल और रिपोर्ट खुल गए हैं। “${t("docUseExample")}” दबाइए, फिर “${t("docCheck")}”, और भेजिए।`,
      nobody: () => "कोई डॉक्टर ख़ाली नहीं है, इसलिए अब ज़रूरी है कि क्लिनिक मरीज़ को फ़ोन करे। क्लिनिक को सिर्फ़ यही दिखता है, सवाल कभी नहीं। डॉक्टर अब भी जवाब दे सकते हैं।",
      called: () => `क्लिनिक ने फ़ोन कर लिया। सवाल खुला रहता है, इसलिए डॉक्टर अब भी जवाब दे सकते हैं। फिर से शुरू करने के लिए मरीज़ की स्क्रीन पर “${t("askAnother")}” दबाइए।`,
      answered: () => `मरीज़ जवाब सुनते हैं और दोहराते हैं। “${t("askUseReply")}” दबाइए, फिर “${t("send")}”। पहले नमूने में जान-बूझकर ग़लती है, ताकि आप देखें कि डॉक्टर उसे कैसे पकड़ते हैं।`,
      said_back: (name) => `डॉक्टर पढ़ते हैं कि ${name} ने क्या समझा। ग़लत हो, तो “${t("docAgain")}” दबाइए। सही हो, तो “${t("docRight")}”।`,
      again: () => `फिर से समझाइए, और आसान शब्दों में। फिर “${t("docCheck")}” दबाइए और भेजिए।`,
      helped: () => `दूसरे डॉक्टर का काम पूरा हुआ। अब पहले डॉक्टर पढ़ सकते हैं कि जवाब किसने दिया और क्या बात हुई। “${t("seen")}” दबाइए। नीचे “${t("recordTitle")}” में हर क़दम का समय लिखा है।`,
      understood: () => `पूरा हुआ। डॉक्टर को पता है कि मरीज़ समझ गए। डॉक्टर व्यस्त हों तो क्या होता है, यह देखने के लिए “${t("askAnother")}” दबाइए, फिर से पूछिए, और डॉक्टर बनकर “${t("docBusy")}” दबाइए।`,
    },

    // When the doctor is busy.
    justNow: "अभी-अभी",
    practiceSecond: "दूसरे डेमो डॉक्टर", practiceSecondInside: "दूसरे डेमो डॉक्टर", askExample: "डॉक्टर साहब, मेरे घुटनों में दर्द है। मेरे पास आइबुप्रोफेन की गोली है। क्या मैं ले लूँ?", askUseExample: "नमूने का सवाल लीजिए",
    askLooking: "आपके डॉक्टर व्यस्त हैं। हम दूसरे डॉक्टरों से पूछ रहे हैं।", askTaken: (own, other) => `${own} व्यस्त हैं। आपका सवाल अब ${other} के पास है।`, askNobodyTitle: "अभी कोई डॉक्टर ख़ाली नहीं है",
    askNobody: (told) => `${{ "clinic,family": "हमने आपके क्लिनिक और घरवालों को बता दिया है कि वे आपको फ़ोन करें।", clinic: "हमने आपके क्लिनिक को बता दिया है कि वे आपको फ़ोन करें।", family: "हमने आपके घरवालों को बता दिया है कि वे आपको फ़ोन करें।", "": "क्लिनिक को फ़ोन कीजिए, या घर में किसी से मदद लीजिए।" }[told.join()]} अगर जवाब आया, तो यहीं दिखेगा।`,
    callClinic: "क्लिनिक को फ़ोन कीजिए", callEmergency: "इमरजेंसी: 112 पर फ़ोन कीजिए", callPractice: "यह डेमो क्लिनिक है, इसलिए फ़ोन नहीं लगाया गया।",
    noLinkTitle: "इस पेज के लिए आपका निजी लिंक चाहिए", noLinkAsk: "यह लिंक आपका क्लिनिक देता है। इसे एक बार खोलिए, फिर यह पेज अपने फ़ोन में रख लीजिए।",
    noLinkFamily: "मरीज़ चाहें, तो क्लिनिक यह लिंक घर के किसी व्यक्ति को देता है।", forgotten: "यह फ़ोन आपको भूल गया है। वापस आने के लिए क्लिनिक का लिंक खोलिए।",
    keepTitle: "इसे अपने फ़ोन में रख लीजिए", keepWhy: "फ़ोन की स्क्रीन पर एक छोटी तस्वीर बन जाएगी। उसे दबाने पर यह पेज खुलेगा। लिंक या पासवर्ड याद नहीं रखना पड़ेगा।", keepButton: "इस फ़ोन में रखिए",
    keepIphone: "Safari में Share बटन दबाइए, फिर “Add to Home Screen”, फिर “Add”।", keepOther: "ब्राउज़र का मेन्यू खोलिए, फिर “Add to Home screen” दबाइए।", keepDone: "फ़ोन की होम स्क्रीन पर नई छोटी तस्वीर देखिए।", keepForget: "इस फ़ोन से मुझे हटाइए",
    answerAlerts: "जवाब आने पर मुझे बताइए", answerAlertsOn: "जवाब आने पर यह फ़ोन आपको बताएगा।",
    docBusy: "मैं व्यस्त हूँ, आगे भेजिए", docPassed: "दूसरे डॉक्टरों से पूछा जा रहा है। आप अब भी जवाब दे सकते हैं।",
    docNobody: (told) => `${{ "clinic,family": "कोई और डॉक्टर ख़ाली नहीं है। क्लिनिक और घरवालों को बता दिया है कि वे मरीज़ को फ़ोन करें।", clinic: "कोई और डॉक्टर ख़ाली नहीं है। क्लिनिक को बता दिया है कि वे मरीज़ को फ़ोन करें।", family: "कोई और डॉक्टर ख़ाली नहीं है। घरवालों को बता दिया है कि वे मरीज़ को फ़ोन करें।", "": "कोई और डॉक्टर ख़ाली नहीं है, और किसी को बताया नहीं जा सका। जवाब दीजिए, या क्लिनिक से मरीज़ को फ़ोन करवाइए।" }[told.join()]} आप अब भी जवाब दे सकते हैं।`,
    docBy: (name) => `यह सवाल अब ${name} के पास है।`, docByDone: (name) => `जवाब दिया: ${name}`, docOf: (name) => `${name} के मरीज़`, docClosed: "आपका काम पूरा हुआ, इसलिए उनके काग़ज़ फिर बंद हो गए।",
    docOffers: "दूसरे डॉक्टर के मरीज़ को मदद चाहिए", docOffer: (language, when) => `भाषा: ${language}। सवाल ${when} पूछा गया।`, docOffersWhy: "हाँ कहने के बाद ही आपको सवाल और रिपोर्ट दिखेंगे। फिर कोई और डॉक्टर इसे नहीं ले सकता।", docAccept: "हाँ, यह सवाल मुझे दीजिए",
    docHelps: "दूसरे डॉक्टरों के मरीज़ों की मदद", docHelpsWhy: "जब आपकी ही तरह के कोई और डॉक्टर व्यस्त हों, तो आपसे पूछा जा सकता है। हाँ कहने से पहले मरीज़ के बारे में कुछ नहीं दिखता।", docHelpsOn: "चालू है। आपकी ही तरह के दूसरे डॉक्टर व्यस्त हों तो आपसे पूछा जा सकता है।", docHelpsStart: "हाँ, मुझसे पूछिए", docHelpsStop: "मुझसे मत पूछिए",
    docWait: "अगर आप जवाब न दे पाएँ", docWaitWhy: "इतनी देर बाद आपकी ही तरह के दूसरे डॉक्टरों से पूछा जाता है, अगर मरीज़ इसके लिए राज़ी हैं। सिर्फ़ उनसे, जिनका रजिस्ट्रेशन हमने जाँचा है।", docMinutes: (n) => `${n} मिनट`,
    docSecond: "दूसरे डॉक्टर का पेज खोलिए", docBothSides: "मरीज़ और डॉक्टर, दोनों की स्क्रीन एक ही पेज पर देखिए",

    specialties: { general: "सामान्य डॉक्टर", cardiology: "कार्डियोलॉजी (दिल)", chest: "रेस्पिरेटरी मेडिसिन (फेफड़े)", children: "पीडियाट्रिक्स (बच्चे)", diabetes: "एंडोक्राइनोलॉजी (शुगर, थायरॉइड)", ent: "ईएनटी (कान, नाक, गला)", eyes: "ऑप्थैल्मोलॉजी (आँखें)", kidneys: "नेफ्रोलॉजी (गुर्दे)", mind: "साइकियाट्री (मानसिक सेहत)", nerves: "न्यूरोलॉजी (दिमाग, नसें)", bones: "ऑर्थोपेडिक्स (हड्डी, जोड़)", skin: "डर्मेटोलॉजी (त्वचा)", stomach: "गैस्ट्रोएंटरोलॉजी (पेट, लिवर)", surgery: "जनरल सर्जरी", urine: "यूरोलॉजी (पेशाब, प्रोस्टेट)", women: "गायनेकोलॉजी (महिलाएँ, गर्भ)", cancer: "ऑन्कोलॉजी (कैंसर)", blood: "हेमेटोलॉजी (ख़ून)", joints: "रुमेटोलॉजी (गठिया)" },
    iAmPatient: "मैं मरीज़ हूँ", iAmDoctor: "मैं डॉक्टर हूँ",
    docNoSpecialty: "आप किस तरह के डॉक्टर हैं, यह अभी हमारी सूची में नहीं है। इसलिए आपके मरीज़ों के सवाल किसी और डॉक्टर को नहीं भेजे जाते। Samjhe? चलाने वाले से इसे जोड़ने को कहिए।",

    joinTitle: "जुड़ने के लिए लिखिए", joinName: "आपका पूरा नाम, जैसा मेडिकल रजिस्टर में है", joinNumber: "रजिस्ट्रेशन नंबर", joinCouncil: "मेडिकल काउंसिल", joinCouncilHint: "जैसे, Telangana Medical Council",
    joinSpecialty: "आप किस तरह के डॉक्टर हैं", joinChoose: "एक चुनिए", joinClinic: "क्लिनिक या अस्पताल", joinEmail: "आपका ईमेल", joinBadEmail: "ईमेल पूरा लिखिए, जैसे name@example.com।", teamEmail: "ईमेल, जो उन्होंने दिया", mailTitle: "ईमेल से भी बताइए", mailWhy: "कभी फ़ोन की सूचना छूट जाए, तो ईमेल रहेगा। ईमेल में मरीज़ का नाम या सवाल कभी नहीं होता।", mailSave: "सेव कीजिए", mailStop: "ईमेल बंद कीजिए", mailSent: (to) => `हमने ${to} पर एक ईमेल भेजा है। न दिखे तो स्पैम में देखिए।`, joinPhone: "आपका फ़ोन नंबर", joinSend: "मेरी जानकारी भेजिए", joinMissing: "हर लाइन भरिए।",
    joinWaitTitle: "हम आपका रजिस्ट्रेशन जाँच रहे हैं", joinWait: "एक व्यक्ति मेडिकल रजिस्टर में आपका नाम देखता है, फिर आपके क्लिनिक को फ़ोन करता है। उसके बाद यह पेज अपने-आप खुल जाता है।", joinKeep: "इस पेज का लिंक सँभालकर रखिए। यह आपका निजी लिंक है, इसे किसी को मत दीजिए।", joinCopy: "मेरा लिंक सेव कीजिए",
    tryTitle: "सिर्फ़ देखना चाहते हैं?", tryTeam: "देखिए, डॉक्टर की जाँच कैसे होती है",

    teamTitle: "डॉक्टर", teamGate: "यह पेज डॉक्टरों की जाँच करने वाले के लिए है", teamGateWhy: "यह एक निजी लिंक से खुलता है, जो सिर्फ़ इस साइट के मालिक बना सकते हैं।", teamPractice: "बनावटी डॉक्टरों के साथ देखिए", teamMadeUp: "डेमो: ये डॉक्टर असली नहीं हैं।",
    teamWaiting: (n) => (n ? `${n} की जाँच बाकी है` : "किसी की जाँच बाकी नहीं है।"), teamListed: "जाँचे हुए डॉक्टर", teamNone: "अभी कोई नहीं।", teamFind: "नाम, नंबर या क्लिनिक से खोजिए", teamNobody: (words) => `“${words}” नाम का कोई डॉक्टर नहीं मिला।`,
    teamPhone: "फ़ोन नंबर, जो उन्होंने दिया", teamSpecialty: "विशेषज्ञता", teamRegister: "भारत का मेडिकल रजिस्टर खोलिए", teamFound: "यह नाम, नंबर और विशेषज्ञता मुझे मेडिकल रजिस्टर में मिल गई।", teamCalled: "क्लिनिक का नंबर मैंने ख़ुद ढूँढा, इस फ़ॉर्म से नहीं लिया। फ़ोन करने पर उन्होंने कहा कि इसी डॉक्टर ने जुड़ने को कहा है।",
    teamLetIn: "इस डॉक्टर को आने दीजिए", teamRefuse: "मना कीजिए", teamSave: "विशेषज्ञता सेव कीजिए", teamCorrect: "विशेषज्ञता सुधारिए", teamNoSpecialty: "विशेषज्ञता नहीं लिखी, इसलिए सवाल आगे नहीं भेजे जाते",
    teamClosed: "पेज बंद है", teamLink: "नया लिंक बनाइए", teamStop: "इस डॉक्टर का पेज बंद कीजिए", teamStart: "पेज फिर से खोलिए", teamLinkReady: "नया लिंक तैयार है। इसे सिर्फ़ उसी नंबर पर भेजिए जो आपने जाँचा है।",
    teamSureLink: (name) => `${name} के लिए नया लिंक बनाएँ?`, teamSureLinkText: "डॉक्टर और असिस्टेंट के पुराने लिंक तुरंत बंद हो जाएँगे। मरीज़ों के लिंक चलते रहेंगे।",
    teamSureStop: (name) => `${name} का पेज बंद करें?`, teamSureStopText: "वे कुछ पढ़ या जवाब नहीं दे पाएँगे। उनके पास रुके सवाल अभी दूसरे डॉक्टरों को जाएँगे, या क्लिनिक से फ़ोन करने को कहा जाएगा।",
    teamSureRefuse: (name) => `${name} को मना करें?`, teamSureRefuseText: "उनकी जानकारी मिटा दी जाएगी, और उनका लिंक कभी नहीं चलेगा।",
    teamHistory: { asked: "जुड़ने को कहा", checked: "जाँच हुई", link: "नया लिंक बना", stopped: "पेज बंद हुआ", started: "पेज फिर खुला" },

    recordTitle: "अब तक जो-जो हुआ", recordAdded: "मरीज़ को जोड़ा गया", noteLabel: "नोट लिखिए", noteFor: "उनके अपने डॉक्टर के लिए नोट लिखिए", noteHint: "जैसे: वे कहती हैं कि रात 8 बजे आइबुप्रोफ़ेन ली", noteSave: "अपने नाम से जोड़िए", noteWhy: "साथ में आपका नाम, रजिस्ट्रेशन नंबर और समय लिखा जाता है। नोट बाद में बदला नहीं जा सकता।",
    unseen: "दूसरे डॉक्टर ने आपके मरीज़ की मदद की है। क्या बात हुई, पढ़िए, फिर “देख लिया” दबाइए।", unseenRow: "दूसरे डॉक्टर ने मदद की है। पढ़ लीजिए।", seen: "देख लिया",
    record: { asked: "मरीज़ ने पूछा", alerted: "उनके डॉक्टर को अलर्ट गया", busy: "व्यस्त थे, सवाल आगे भेजा", silent: "समय पर जवाब नहीं आया", closed: "इन डॉक्टर का पेज बंद हुआ", gave_back: "सवाल वापस किया", passed_own: "सवाल मरीज़ के अपने डॉक्टर के पास वापस गया", passed_clinic: "क्लिनिक में इसी तरह के दूसरे डॉक्टरों से पूछा गया", passed_all: "क्लिनिक के बाहर इसी तरह के डॉक्टरों से पूछा गया", passed_nobody: "कोई डॉक्टर ख़ाली नहीं था", accepted: "सवाल लिया", papers: "काग़ज़ स्क्रीन पर दिखे", answered: "जवाब दिया", heard: "जवाब मरीज़ को पढ़कर सुनाया गया", garbled: "आवाज़ साफ़ नहीं थी, इसलिए मरीज़ को जवाब नहीं सुनाया गया", said_back: "मरीज़ ने अपने शब्दों में बताया", agreed: "पक्का किया कि मरीज़ समझ गए", told_clinic: "क्लिनिक से फ़ोन करने को कहा गया", told_family: "घरवालों से फ़ोन करने को कहा गया", called: "क्लिनिक ने बताया कि फ़ोन कर दिया", seen: "दूसरे डॉक्टर ने जो किया, वह पढ़ा", note: "नोट" },

    // Calls, for the clinic and the family.
    clinicPhone: "मरीज़ का फ़ोन नंबर", clinicPhoneHint: "कोई डॉक्टर जवाब न दे, तो फ़ोन करने के लिए", clinicBadPhone: "फ़ोन नंबर अंकों में लिखिए।", clinicShare: "मरीज़ राज़ी हैं कि अगर उनके डॉक्टर व्यस्त हों, तो दूसरे डॉक्टर ये काग़ज़ देखकर जवाब दे सकते हैं। सिर्फ़ वे डॉक्टर, जिनका रजिस्ट्रेशन हमने जाँचा है।",
    clinicCalls: "इन मरीज़ों को फ़ोन कीजिए", clinicCallWhy: (when) => `इन्होंने ${when} डॉक्टर से कुछ पूछा। अभी तक जवाब नहीं मिला।`, clinicCall: (number) => `फ़ोन कीजिए: ${number}`, clinicNoNumber: "फ़ोन नंबर नहीं लिखा गया था।", clinicCalled: "मैंने फ़ोन कर लिया",
    clinicNumber: "क्लिनिक का फ़ोन नंबर", clinicNumberWhy: "जब कोई डॉक्टर ख़ाली न हो, तो मरीज़ को इस नंबर पर फ़ोन करने का बटन मिलता है।", clinicNumberSave: "नंबर सेव कीजिए", clinicNumberSaved: "नंबर सेव हो गया।",
    clinicAlertsHead: "किसी मरीज़ को फ़ोन करना हो तो तुरंत पता चले", clinicAlertsWhy: "जब किसी मरीज़ को फ़ोन करना हो, तो यह फ़ोन या कंप्यूटर आपको बताता है, पेज बंद हो तब भी। सूचना में नाम कभी नहीं दिखता।",
    clinicFamily: "घरवालों के लिए लिंक", clinicFamilyAbout: "मरीज़ चाहें, तो जवाब न मिलने पर उनके बेटे या बेटी को बताया जा सकता है। उन्हें सवाल, जवाब या काग़ज़ कभी नहीं दिखते।",
    familyTitle: (name) => `${name} को फ़ोन करने की ज़रूरत हुई, तो हम आपको बताएँगे`, familyFine: "आपको सिर्फ़ यह दिखता है कि फ़ोन करना है या नहीं। सवाल, जवाब या काग़ज़ कभी नहीं दिखते।", familyNone: "अभी फ़ोन करने की ज़रूरत नहीं है।",
    familyCall: (name) => `${name} को अभी फ़ोन कीजिए`, familyCallWhy: (when) => `उन्होंने ${when} डॉक्टर से कुछ पूछा। अभी तक जवाब नहीं मिला।`, familyAlertsWhy: "जब कोई डॉक्टर जवाब न दे, तो यह फ़ोन आपको बताता है, पेज बंद हो तब भी।",
  },

  en: {
    language: "English",
    title: "Samjhe? Ask your doctor from home",
    chooseLanguage: "Choose a language",
    slots: { morning: "Morning", afternoon: "Afternoon", evening: "Evening", night: "Night" },
    units: { tablet: ["tablet", "tablets"], capsule: ["capsule", "capsules"], ml: ["ml", "ml"], drop: ["drop", "drops"] },
    foods: { before: "before food", after: "after food", with: "with food" },
    parts: { amount: "How much", times: "When", food: "Food", days: "How long" },
    days: (n) => `${n} day${s(n)}`,

    explainTitle: "“Yes, I understood” is not the same as understanding.", headline: "Ask your doctor from home, in your language.",
    explainIntro: "For clinic staff. Samjhe? explains each medicine aloud, then asks the patient to say it back. You see what they missed.", three: ["Your clinic sends you a link.", "Open it and ask by voice, in any of 10 languages.", "Your doctor answers. If they are busy, another doctor can."],
    photo: "Photograph the prescription",
    type: "Type it instead",
    privacy: "Cover the patient’s name and phone number first. Sarvam AI reads the photo. This app does not keep it.",
    choosePhoto: "Choose a photo of the prescription",
    useSample: "Use a made-up prescription",
    how: "See how it works", demoTitle: "She asks. Her doctor answers. She says it back.",
    paperSays: "Lakshmi Amma’s papers say (made-up)", patientName: "Lakshmi Amma, in Telugu", appName: "Her doctor, in English", hearIt: "Listen",
    // The recordings in static/voices say exactly these lines.
    demo: ["Doctor, my knees hurt. I have an ibuprofen tablet. Can I take it?", "I have read your reports. Do not take ibuprofen. It can harm your kidneys. Take one paracetamol tablet after food instead.", "I will not take ibuprofen. I will take one paracetamol tablet after food."],
    tryNowButton: "Try it now", docSettings: "Settings", docOthers: "Other questions", tryMore: "More patients and doctors",
    tryIt: "Try it with a made-up patient",
    footer: "The voice is AI. The answers come from doctors. Samjhe? never gives medical advice itself.", call112: "In an emergency, call 112.",
    menuHow: "How it works", menuPatients: "For patients", menuDoctors: "For doctors", footDoctors: "For doctors and clinics", footMine: "Open my page", footCheck: "How a doctor is checked", footExplain: "Explain a prescription", footAbout: "About Samjhe?", footFilm: "Watch the film", footCode: "See the code", footMade: "Made for the Sarvam Year-End Hackathon. No real clinic uses it yet.",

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
    openingAsk: "Finding your doctor…", openingDoctor: "Getting your patients’ questions…", openingClinic: "Getting your patients…", openingFamily: "Checking if somebody should call…", openingSlow: "The internet is slow. Still trying…",
    showMore: (n) => `Show more (${n})`, clinicFind: "Find by name, illness or phone number", clinicNobody: (words) => `No patient matches “${words}”.`,
    offline: "This device is offline. Reconnect, then try again.",
    lost: "The connection was lost. Check your internet, then try again.",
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
    listen: "Listen", stopVoice: "Stop the voice", gettingVoice: "The voice is coming…",
    dueNow: { morning: "Medicines for the morning", afternoon: "Medicines for the afternoon", evening: "Medicines for the evening", night: "Medicines for the night" },
    told: (names) => `${names}: take as explained to you in person.`, ifUnsure: "If you are unsure, ask your doctor or pharmacist.",
    reminders: "Reminders", chooseTimes: "The prescription gives no exact times. Choose what suits you.",
    openEnded: (names, days) => `The paper gives no number of days for ${names}. The reminders stop after ${days} days. That does not mean you should stop the medicine.`,
    addCalendar: "Add to this phone’s calendar", calendarAdded: "Your calendar should open. Tap “Add All”, then check that the first reminder is there. If you see a download instead, tap it to open it.",
    googleSteps: "Tap each one to open it in Google Calendar. Set the notification to “At time of event”, then tap Save.",
    sendPage: "Send this page to another phone", linkCopied: "Link copied. Paste it into a message.", linkPrivate: "Anyone with the link can see these medicines.",
    tapToHear: "Open this link to hear it:", needTime: "Choose a time for each one.",
    badLink: "This link is incomplete. Ask the person who sent it to send it again.",

    // Asking the doctor. The patient reads and hears these.
    tryDemo: "Demo: these patients and doctors are not real", practiceName: "Demo doctor", practiceInside: "the demo doctor", notReal: "For trying the site. Not a real doctor.", registration: (n) => `Registration number ${n}`,
    askDoctor: (name) => `Ask ${name}`, askIn: "You speak and hear", askWhat: "What do you want to ask?", askPress: "Press the button and speak", askListening: "Listening. Press when you finish",
    askKept: "The doctor reads your words in their own language, next to your papers. Your question is kept for up to 30 days.", askUrgent: "In an emergency, do not wait here. Call 112.", askTurnOff: "Stop and do not send",
    askSending: "Sending…", askSent: (name) => `Sent to ${name}`, askHere: "The doctor has this site open now. The answer will appear here.", askAway: "The doctor does not have this site open now. They will see your question when they open it. If you cannot wait, call them.",
    askAnswered: (name) => `${start(name)} answered`, askHear: "Hear the answer", askBack: "Now say in your own words what the doctor told you", askChecking: "The doctor is checking what you said",
    askDone: "The doctor says you understood correctly", askAnother: "Ask something else", askMore: "I did not understand", close: "Close", typeInstead: "Type instead", typeHint: "You can write in simple words.",

    // The doctor's page.
    tryDoctor: "Try the doctor’s page", doctorAnswered: "The doctor answered their question.", askedWaiting: "The doctor has not answered their question yet.",
    docTitle: "Your patients’ questions", docInvited: "For doctors and clinics", docWhy: "A person checks every doctor before their page opens. They look up the registration number in the medical register, then phone the clinic. No real clinic uses this site yet.", docPractice: "Try it as a demo doctor", docPracticeClinic: "Try it as a demo clinic",
    docNone: "No questions yet. They appear here by themselves.", docWaiting: (n) => `${n} waiting`,
    docWords: (language) => `Their words, in ${language}`, docUntranslated: "This could not be translated. These are the patient’s own words.", docLost: "The translation may have lost a number, a time, or “before” or “after”. If you are not sure, ask the patient again.",
    docSpeak: "Speak your answer", docStop: "Finish", docCheck: "Check the translation", docWorking: "Translating…",
    docChecker: "Translated back by a second AI, which did not see your answer.", voiceTitle: "Answer in your own voice", voiceWhy: "Patients hear your answers in a computer voice. If you like, it can sound like you, in the patient’s language. They are told every time that a computer is speaking.", voiceRead: "Read this aloud in a quiet place:", voiceRecord: "Record my voice", voiceAgain: "Record it again", voiceListen: "Now hear how you sound in:", voiceUse: "Use my voice for patients", voiceDelete: "Delete my voice", voiceReady: "Recorded. Patients do not hear it yet.", voiceOn: "On. Patients hear your answers in your voice.", voiceGone: "Your voice was deleted.", voiceKept: "The short recording is kept here, encrypted, for a year at most. You can delete it at any time.", docFixed: (wrote, heard) => `Medicine name spelled as in the papers: ${wrote}. The microphone heard: ${heard}.`,
    docYou: "Your answer", docTheyHear: (language) => `The patient will hear this, in ${language}`, docMeans: "In your language, that means", docUnsure: "This translation may be wrong. If you are not sure, ask the patient to say it again in other words.", docMeaning: "The meaning may have changed. A “not” may be lost, or something may be turned around. Compare the two before sending.", docUnchecked: "The meaning could not be checked this time. Compare the two carefully before sending.", docDiffers: "A number, a time, or “before” or “after” may have changed. Compare the two before sending.",
    docSendAnswer: "Send to the patient", docChange: "Change it", docSentWaiting: "Sent. The patient will now say it back in their own words.", docUnderstood: "The patient understood it as",
    docBack: "Back", docRight: "Yes, that is right", docAgain: "Explain again", docDone: "Understood correctly",
    askAlerted: "The doctor has been alerted on their phone. The answer will appear here.", forPatient: (name) => `For ${name}`, askEarlier: "Your earlier questions", askTitle: "Ask your doctor",

    // The assistant's page.
    clinicTitle: "Add a patient", clinicInvited: "This page is for a doctor’s assistant", clinicWhy: "The doctor’s page gives the assistant a private link. If you have one, open that link.",
    clinicOnlyMadeUp: "Demo clinic: made-up details only. Deleted after a day.",
    clinicName: "Patient’s name", clinicNote: "What the doctor must remember", clinicNoteHint: "Age, illness, allergies, pregnancy", clinicLanguage: "Which language does the patient speak?",
    clinicFiles: "Prescription and reports", clinicPhoto: "Photograph the papers", clinicChoose: "Choose files", clinicPicked: (n) => `${n} file${s(n)} ready`, clinicDrop: "Remove this file",
    clinicAgreed: "The patient agreed that the clinic keeps these papers here for 30 days, and that Sarvam AI translates their questions and reads the medicine names on the papers.", clinicSave: "Save and make their link", clinicSaving: "Saving…",
    clinicReady: (name) => `${name}’s link is ready`, clinicReadyAbout: "Send it to the patient, or to someone in the family. They open it and ask. The doctor sees these papers next to the question.",
    clinicSend: "Send the link", clinicOpen: "Open the patient’s page", clinicExplain: "Explain their medicines now",
    clinicPatients: "Patients", back: "Back", goOn: "Next", clinicSetup: "Still to do: alerts and the clinic’s phone number", clinicNone: "No patients yet. Add one, then send them their link from here.", clinicReports: (n) => (n ? `${n} file${s(n)}` : "No papers"), clinicDays: (n) => `deleted in ${n} day${s(n)}`,
    clinicMore: "Add papers", clinicRemove: "Remove", clinicSure: (name) => `Remove ${name}?`, clinicSureText: "Their papers, questions and answers will be deleted, and their link will stop working. This cannot be undone.",
    clinicNeedName: "Write the patient’s name.", clinicNeedAgreed: "Ask the patient first, then tick this.",

    // Reports and alerts on the doctor's page.
    docPapers: "Their papers", docNoPapers: "The clinic added no papers.", docBefore: "Asked before", docPdf: "PDF file", docBig: "Open in a new tab",
    docAssistant: "Your assistant’s page", docAssistantAbout: "Your assistant adds patients and their papers there. Their page does not show the questions or answers.", docAssistantOpen: "Open it", docAssistantSend: "Send the link",
    docTry: "See the patient’s side", docTryAbout: "Ask something as a made-up patient, and answer it here.",
    alertsHead: "Know at once when a patient asks", alertsAsk: "Alert me on this device", alertsWhy: "When a patient asks, this device tells you, even when the page is closed. The alert never shows a name or the question.", alertsOn: "Alerts are on for this device.", alertsOff: "Turn alerts off",
    alertsBlocked: "Alerts are blocked for this site. Allow notifications in the browser’s settings, then try again.", alertsIphone: "On an iPhone, first tap Share, then “Add to Home Screen”. Open Samjhe? from there and turn alerts on.", alertsNo: "This browser cannot receive alerts. Try Chrome, or Safari on an iPhone.",
    pasteLink: "Or paste your private link here", pasteOpen: "Open",

    // The front page and the page that shows both sides.
    demoNote: "71 years. Diabetes. Her kidneys are weak.", forDoctors: "For doctors and clinics",
    explainLink: "Explain a prescription at the clinic", explainBack: "Back to the front page",
    tryBothTitle: "Try both sides: patient and doctor", tryBothWait: "Setting up a made-up clinic…",
    tryPatient: "Patient", tryFirst: "Doctor", trySecond: "Second doctor", tryClinic: "Clinic", trySides: "Whose screen",

    // Guides for people who see the site for the first time.
    flowTitle: "A question keeps going until someone answers", flowAi: "Every answer comes from a doctor. The AI only writes down, translates and speaks.",
    flow: [
      ["The clinic sends her a link", "No sign-up and no password. The link stays on her phone, for the next question too."],
      ["Her own doctor gets the question first", "The doctor gets an alert, and reads the question in their own language with her reports beside it."],
      ["Busy? Another doctor in the same clinic is asked", "Only one of the same specialty: a heart question goes to a heart doctor. The doctor passes it on with one tap. If they do nothing, it moves on by itself after a few minutes."],
      ["Nobody free there? A doctor outside the clinic is asked", "Again the same specialty, a checked doctor, and only if she agreed. They see nothing about her until they accept."],
      ["Still nobody? The clinic is asked to call her", "Her family is told too, if she wants. She gets one big button that calls the clinic."],
    ],
    demoHears: "She hears it in Telugu:",
    docGets: [
      "Your patients ask by voice, in their own language.",
      "You read it in yours, and answer by speaking or typing.",
      "If you are busy, another doctor can be asked.",
    ],
    // What visitors can use instead of inventing something: an answer, and saying it back right or wrong.
    docExample: "I have read your reports. Do not take ibuprofen. It can harm your kidneys. Take one paracetamol tablet after food instead.", docUseExample: "Use an example answer",
    askRight: "I will not take ibuprofen. I will take one paracetamol tablet after food.", askUseReply: "Use an example reply",
    askWrong: "I can take the ibuprofen after food.",
    trySteps: ["Ask", "Answer", "Say it back", "Confirm"],
    tryOpen: (name) => `Open “${name}”.`,
    tryNow: {
      say: (name) => `You are ${name}. On the patient’s screen, press “${t("askUseExample")}”, then “${t("send")}”.`,
      own: (name) => `Now you are the doctor. To answer ${name}, press “${t("docUseExample")}” or type one. Then press “${t("docCheck")}” and send it. Or press “${t("docBusy")}”.`,
      looking: () => `The first doctor is busy. Press “${t("docAccept")}”. Before that, the second doctor sees no name and no question.`,
      taken: () => `Now you are the second doctor, and the question and the reports are open. Press “${t("docUseExample")}”, then “${t("docCheck")}”, and send it.`,
      nobody: () => "No doctor is free, so the clinic has to call the patient. The clinic sees only that, never the question. A doctor can still answer.",
      called: () => `The clinic has called. The question stays open, so a doctor can still answer it. To start again, press “${t("askAnother")}” on the patient’s screen.`,
      answered: () => `The patient hears the answer and says it back. Press “${t("askUseReply")}”, then “${t("send")}”. The first one has a mistake on purpose, so you can see the doctor catch it.`,
      said_back: (name) => `The doctor reads what ${name} understood. If it is wrong, press “${t("docAgain")}”. If it is right, press “${t("docRight")}”.`,
      again: () => `Now explain it again in simpler words. Then press “${t("docCheck")}” and send it.`,
      helped: () => `The second doctor is done, and the first doctor can read who answered and what was said. Press “${t("seen")}”. “${t("recordTitle")}” below shows every step with its time.`,
      understood: () => `Done. The doctor knows that the patient understood. To see what happens when a doctor is busy, press “${t("askAnother")}”, ask again, and then press “${t("docBusy")}” as the doctor.`,
    },

    // When the doctor is busy.
    justNow: "just now",
    practiceSecond: "Second demo doctor", practiceSecondInside: "the second demo doctor", askExample: "Doctor, my knees hurt. I have an ibuprofen tablet. Can I take it?", askUseExample: "Use an example question",
    askLooking: "Your doctor is busy. We are asking other doctors now.", askTaken: (own, other) => `${start(own)} is busy. ${start(other)} is answering you.`, askNobodyTitle: "No doctor is free yet",
    askNobody: (told) => `${{ "clinic,family": "Your clinic and your family have been asked to call you.", clinic: "Your clinic has been asked to call you.", family: "Your family has been asked to call you.", "": "Please call the clinic, or ask someone at home to help you." }[told.join()]} If an answer comes, it will be here.`,
    callClinic: "Call the clinic", callEmergency: "Emergency: call 112", callPractice: "This is a demo clinic, so no call was made.",
    noLinkTitle: "You need a private link to open this page", noLinkAsk: "Your clinic gives it to you. Open it once, and you can keep this page on your phone.",
    noLinkFamily: "If the patient wants, the clinic gives this link to someone in the family.", forgotten: "This phone has forgotten you. To come back, open the link from your clinic.",
    keepTitle: "Put this on your phone", keepWhy: "You get an icon that opens this page. There is no link or password to remember.", keepButton: "Put it on this phone",
    keepIphone: "In Safari, tap the Share button, then “Add to Home Screen”, then “Add”.", keepOther: "Open the browser’s menu, then tap “Add to Home screen”.", keepDone: "Look for the new icon on the home screen.", keepForget: "Forget me on this phone",
    answerAlerts: "Tell me when the answer comes", answerAlertsOn: "This phone will tell you when the answer comes.",
    docBusy: "I’m busy, pass it on", docPassed: "Other doctors of your specialty are being asked. You can still answer.",
    docNobody: (told) => `${{ "clinic,family": "No other doctor is free. The clinic and the family have been asked to call the patient.", clinic: "No other doctor is free. The clinic has been asked to call the patient.", family: "No other doctor is free. The family has been asked to call the patient.", "": "No other doctor is free, and nobody could be told. Please answer, or have the clinic call the patient." }[told.join()]} You can still answer.`,
    docBy: (name) => `${start(name)} is answering this.`, docByDone: (name) => `Answered by ${name}`, docOf: (name) => `Patient of ${name}`, docClosed: "Their papers are closed again, because your part is done.",
    docOffers: "Another doctor’s patient needs help", docOffer: (language, when) => `Speaks ${language}. Asked ${when}.`, docOffersWhy: "Accept to see the question and the reports. After that, no other doctor can take it.", docAccept: "I will answer",
    docHelps: "Help other doctors’ patients", docHelpsWhy: "When another doctor of your specialty is busy, you may be asked. You see nothing about the patient until you accept.", docHelpsOn: "On. You may be asked when another doctor of your specialty is busy.", docHelpsStart: "I can help", docHelpsStop: "Stop asking me",
    docWait: "If you do not answer", docWaitWhy: "Other checked doctors of your specialty are asked after this time, if the patient agreed to that.", docMinutes: (n) => `${n} minutes`,
    docSecond: "Open the second doctor", docBothSides: "See both sides on one page",

    // Which kind of doctor. The codes are the server's own list.
    specialties: { general: "General doctor", cardiology: "Cardiology (heart)", chest: "Respiratory medicine (lungs)", children: "Paediatrics (children)", diabetes: "Endocrinology (diabetes, thyroid)", ent: "ENT (ear, nose, throat)", eyes: "Ophthalmology (eyes)", kidneys: "Nephrology (kidneys)", mind: "Psychiatry (mental health)", nerves: "Neurology (brain, nerves)", bones: "Orthopaedics (bones, joints)", skin: "Dermatology (skin)", stomach: "Gastroenterology (stomach, liver)", surgery: "General surgery", urine: "Urology (urine, prostate)", women: "Gynaecology (women, pregnancy)", cancer: "Oncology (cancer)", blood: "Haematology (blood)", joints: "Rheumatology (arthritis)" },
    iAmPatient: "I am a patient", iAmDoctor: "I am a doctor",
    docNoSpecialty: "Your specialty is not on our list yet, so your patients’ questions are never passed on to another doctor. Ask the person who runs Samjhe? to add it.",

    // A doctor asks to join.
    joinTitle: "Ask to join", joinName: "Your full name, as in the medical register", joinNumber: "Registration number", joinCouncil: "Medical council", joinCouncilHint: "For example, Telangana Medical Council",
    joinSpecialty: "Your specialty", joinChoose: "Choose one", joinClinic: "Clinic or hospital", joinEmail: "Your email", joinBadEmail: "Write the whole email address, like name@example.com.", teamEmail: "Email they gave", mailTitle: "Email me too", mailWhy: "In case you miss an alert on your phone. The email never says who the patient is or what they asked.", mailSave: "Save", mailStop: "Stop the emails", mailSent: (to) => `We sent a first email to ${to}. If you cannot see it, look in spam.`, joinPhone: "Your phone number", joinSend: "Send my details", joinMissing: "Please fill in every line.",
    joinWaitTitle: "We are checking your registration", joinWait: "A person looks you up in the medical register, then phones your clinic. After that, this page opens by itself.", joinKeep: "Save this page’s link. It is your private way in, so do not share it.", joinCopy: "Save my link",
    tryTitle: "Only want to look around?", tryTeam: "See how a doctor is checked",

    // The page of the person who checks the doctors.
    teamTitle: "Doctors", teamGate: "This page is for the person who checks doctors", teamGateWhy: "It opens with a private link that only the owner of this site can make.", teamPractice: "Look at it with made-up doctors", teamMadeUp: "Demo: these doctors are made up.",
    teamWaiting: (n) => (n ? `${n} waiting to be checked` : "Nobody is waiting to be checked."), teamListed: "Doctors who were let in", teamNone: "Nobody yet.", teamFind: "Find a doctor by name, number or clinic", teamNobody: (words) => `No doctor matches “${words}”.`,
    teamPhone: "Phone number they gave", teamSpecialty: "Specialty", teamRegister: "Open India’s medical register", teamFound: "I found this name, number and specialty in the medical register.", teamCalled: "I found the clinic’s number myself, not from this form. I phoned, and they said this doctor did ask to join.",
    teamLetIn: "Let this doctor in", teamRefuse: "Refuse", teamSave: "Save the specialty", teamCorrect: "Correct the specialty", teamNoSpecialty: "No specialty yet, so questions are not passed on",
    teamClosed: "Page closed", teamLink: "Make a new link", teamStop: "Close this doctor’s page", teamStart: "Open the page again", teamLinkReady: "The new link is ready. Send it only to the number you checked.",
    teamSureLink: (name) => `Make a new link for ${name}?`, teamSureLinkText: "The old links of the doctor and the assistant stop working at once. Patients keep theirs.",
    teamSureStop: (name) => `Close the page of ${name}?`, teamSureStopText: "They can no longer read or answer anything. Questions that wait for them go to other doctors now, or their clinic is asked to call.",
    teamSureRefuse: (name) => `Refuse ${name}?`, teamSureRefuseText: "Their details are deleted, and their link will never work.",
    teamHistory: { asked: "Asked to join", checked: "Checked", link: "New link made", stopped: "Page closed", started: "Page opened again" },

    // Everything that happened with one patient.
    recordTitle: "Everything that happened", recordAdded: "Patient added", noteLabel: "Add a note", noteFor: "Add a note for their own doctor", noteHint: "For example: she says she took ibuprofen at 8 PM", noteSave: "Sign and add", noteWhy: "Your name, your registration number and the time are added. A note cannot be changed later.",
    unseen: "Another doctor helped your patient. Read what was said, then press “Seen”.", unseenRow: "Another doctor helped. Please read it.", seen: "Seen",
    record: { asked: "The patient asked", alerted: "Their doctor got an alert", busy: "Busy, so passed it on", silent: "No answer in time", closed: "This doctor’s page was closed", gave_back: "Gave the question back", passed_own: "The question went back to the patient’s own doctor", passed_clinic: "Doctors of the same specialty in the clinic were asked", passed_all: "Doctors of the same specialty outside the clinic were asked", passed_nobody: "No doctor was free", accepted: "Took the question", papers: "Was shown the papers", answered: "Answered", heard: "The answer was read aloud to the patient", garbled: "The voice was not clear, so the patient did not hear the answer", said_back: "The patient said it back", agreed: "Confirmed that the patient understood", told_clinic: "The clinic was asked to call", told_family: "The family was asked to call", called: "The clinic said that it has called", seen: "Read what the other doctor did", note: "Note" },

    // Calls, for the clinic and the family.
    clinicPhone: "Patient’s phone number", clinicPhoneHint: "To call them if no doctor answers", clinicBadPhone: "Write the phone number in digits.", clinicShare: "If their doctor is busy, another checked doctor may see these papers and answer.",
    clinicCalls: "Please call these patients", clinicCallWhy: (when) => `Asked a doctor something ${when}. Nobody has answered yet.`, clinicCall: (number) => `Call ${number}`, clinicNoNumber: "No phone number was saved.", clinicCalled: "I have called",
    clinicNumber: "The clinic’s phone number", clinicNumberWhy: "When no doctor is free, patients get a button that calls it.", clinicNumberSave: "Save the number", clinicNumberSaved: "Saved.",
    clinicAlertsHead: "Know at once when a patient needs a call", clinicAlertsWhy: "When a patient needs a call, this device tells you, even when the page is closed. The alert never shows a name.",
    clinicFamily: "Link for the family", clinicFamilyAbout: "If the patient wants, a son or daughter can be told when nobody has answered. They never see the question, the answer or the papers.",
    familyTitle: (name) => `We tell you if ${name} needs a call`, familyFine: "You see only whether a call is needed, never the question, the answer or the papers.", familyNone: "No call is needed now.",
    familyCall: (name) => `Please call ${name} now`, familyCallWhy: (when) => `They asked a doctor something ${when}. Nobody has answered yet.`, familyAlertsWhy: "When nobody answers, this phone tells you, even when this page is closed.",
  },

  te: {
    language: "తెలుగు",
    title: "Samjhe? ఇంటి నుంచే మీ డాక్టర్‌ని అడగండి",
    chooseLanguage: "భాష ఎంచుకోండి",
    slots: { morning: "ఉదయం", afternoon: "మధ్యాహ్నం", evening: "సాయంత్రం", night: "రాత్రి" },
    units: { tablet: ["మాత్ర", "మాత్రలు"], capsule: ["క్యాప్సూల్", "క్యాప్సూల్స్"], ml: ["ml", "ml"], drop: ["చుక్క", "చుక్కలు"] },
    foods: { before: "భోజనానికి ముందు", after: "భోజనం తర్వాత", with: "భోజనంతో పాటు" },
    parts: { amount: "ఎంత", times: "ఎప్పుడు", food: "భోజనం", days: "ఎన్ని రోజులు" },
    days: (n) => `${n} ${n === 1 ? "రోజు" : "రోజులు"}`,

    explainTitle: "“అర్థమైంది” అనడం, నిజంగా అర్థం కావడం ఒకటి కాదు.", headline: "ఇంటి నుంచే మీ డాక్టర్‌ని అడగండి, మీ భాషలో.",
    explainIntro: "క్లినిక్ సిబ్బంది కోసం. Samjhe? ప్రతి మందు గురించి మాటల్లో వివరించి, అదే విషయాన్ని పేషెంట్‌ని తిరిగి చెప్పమంటుంది. వారు ఏది మర్చిపోయారో మీకు కనిపిస్తుంది.", three: ["క్లినిక్ మీకు ఒక లింక్ పంపుతుంది.", "దాన్ని తెరిచి, మీ భాషలో మాట్లాడి అడగండి. 10 భాషలు ఉన్నాయి.", "మీ డాక్టర్ జవాబిస్తారు. వారు బిజీగా ఉంటే, వేరే డాక్టర్."],
    photo: "మందుల చీటీ ఫోటో తీయండి",
    type: "టైప్ చేయండి",
    privacy: "ముందు పేషెంట్ పేరు, ఫోన్ నంబర్ కనిపించకుండా కప్పండి. ఫోటోను Sarvam AI చదువుతుంది. ఈ యాప్ ఫోటోను సేవ్ చేయదు.",
    choosePhoto: "చీటీ ఫోటో ఎంచుకోండి",
    useSample: "ఉదాహరణ చీటీ వాడండి",
    how: "ఎలా పనిచేస్తుందో చూడండి", demoTitle: "ఆమె అడుగుతారు. డాక్టర్ జవాబిస్తారు. ఆమె తిరిగి చెప్తారు.",
    paperSays: "లక్ష్మి అమ్మ కాగితాల్లో ఇలా రాసి ఉంది (కల్పితం)", patientName: "లక్ష్మి అమ్మ", appName: "ఆమె డాక్టర్", hearIt: "వినండి",
    // The recordings in static/voices say exactly these lines.
    demo: ["డాక్టర్ గారూ, నా మోకాళ్ళు నొప్పిగా ఉన్నాయి. నా దగ్గర ఐబుప్రొఫెన్ మాత్ర ఉంది. అది వేసుకోవచ్చా?", "మీ రిపోర్టులు చూశాను. ఐబుప్రొఫెన్ వేసుకోకండి, అది మీ కిడ్నీలకు హాని చేయవచ్చు. దాని బదులు, భోజనం తర్వాత ఒక పారాసిటమాల్ మాత్ర వేసుకోండి.", "ఐబుప్రొఫెన్ వేసుకోను. భోజనం తర్వాత ఒక పారాసిటమాల్ మాత్ర వేసుకుంటాను."],
    tryNowButton: "ఇప్పుడే ప్రయత్నించండి", docSettings: "సెట్టింగ్స్", docOthers: "ఇతర ప్రశ్నలు", tryMore: "మరికొందరు పేషెంట్లు, డాక్టర్లు",
    tryIt: "కల్పిత పేషెంట్‌తో ప్రయత్నించండి",
    footer: "వాయిస్ AIది. జవాబులు డాక్టర్లవి. Samjhe? తనంతట తాను ఎప్పుడూ వైద్య సలహా ఇవ్వదు.", call112: "ఎమర్జెన్సీ అయితే 112కి ఫోన్ చేయండి.",
    menuHow: "ఎలా పనిచేస్తుంది", menuPatients: "పేషెంట్ల కోసం", menuDoctors: "డాక్టర్ల కోసం", footDoctors: "డాక్టర్లు, క్లినిక్‌ల కోసం", footMine: "నా పేజీ తెరవండి", footCheck: "డాక్టర్‌ని ఎలా సరిచూస్తాం", footExplain: "మందుల చీటీ వివరించండి", footAbout: "Samjhe? గురించి", footFilm: "సినిమా చూడండి", footCode: "కోడ్ చూడండి", footMade: "సర్వం సంవత్సరాంతపు హ్యాకథాన్ కోసం తయారుచేశాం. ఇంకా ఏ నిజమైన క్లినిక్ దీన్ని వాడటం లేదు.",

    stop: "ఇక్కడ ఆపండి", clear: "అన్నీ తొలగించండి", cancel: "రద్దు చేయండి",
    reading: "మందుల చీటీ చదువుతోంది",
    readingSoon: "సాధారణంగా 5 నుండి 10 సెకన్లు పడుతుంది.",
    readingLong: (n) => `ఇంకా చదువుతోంది, ${n} సెకన్లు అయింది. సుమారు ఒక నిమిషం తర్వాత దానంతట అదే ఆగిపోతుంది.`,
    photoAlt: "మీరు తీసిన మందుల చీటీ ఫోటో", fullSize: "పెద్దదిగా చూడండి",
    badKind: (kind) => `“${kind}” ఫైల్ చదవడం కుదరదు. JPG లేదా PNG ఫోటో, లేదా PDF ఎంచుకోండి.`,
    badSize: (mb) => `ఈ ఫైల్ ${mb} MB ఉంది. 10 MB లోపు ఫైల్ ఎంచుకోండి.`,
    badEmpty: "ఈ ఫైల్ ఖాళీగా ఉంది. మళ్ళీ ఎంచుకోండి.",
    noneFound: "ఫోటోలో మందులేవీ కనిపించలేదు. దగ్గరగా, కాగితం మడతలు లేకుండా పెట్టి ఫోటో తీయండి, లేదా టైప్ చేయండి.",
    leftOut: (n) => `కొన్ని లైన్లు చీటీతో సరిపోలలేదు, అందుకే వదిలేశాం. ${n} ${n === 1 ? "మందు దొరికింది" : "మందులు దొరికాయి"}: చీటీలో లెక్కపెట్టి, ఇక్కడ లేనివి చేర్చండి.`,

    first: "మొదటి మందు చేర్చండి", another: "ఇంకో మందు చేర్చండి", correctThis: "ఈ మందును సరిచేయండి",
    compare: (i, n) => `మందు ${i} / ${n}: చీటీతో సరిచూడండి`,
    yourself: (i, n) => `మందు ${i} / ${n}: దీన్ని మీరే వివరించండి`,
    why: { as_needed: "ఇది అవసరమైనప్పుడు మాత్రమే తీసుకోవాలి.", varies: "దీని మోతాదు రోజులో మారుతుంది." },
    cannotCheck: "ఇలాంటి మందును సరిచూడటం Samjhe? యాప్‌లో ఇంకా కుదరదు. మర్చిపోకుండా ఇది చివరి జాబితాలో ఉంటుంది.",
    addInPerson: "మీరే వివరించే జాబితాలో చేర్చండి", readWrong: "తప్పుగా చదివింది. సరిచేయండి",
    name: "మందు పేరు, మోతాదు (mg)", when: "ఎప్పుడు తీసుకోవాలి? సమయం మీద నొక్కండి.", each: "ప్రతిసారి", form: "మందు రకం",
    food: "భోజనం", daysLabel: "ఎన్ని రోజులు", notOnPaper: "చీటీలో లేదు",
    add: "మందు చేర్చండి", matches: "చీటీతో సరిపోయింది", save: "మార్పు సేవ్ చేయండి", skip: "ఇది మందు కాదు. వదిలేయండి",
    needAmount: "చీటీలో దొరకలేదు. మీరే రాయండి.", needWhen: "చీటీలో సమయం లేదు. సందేహం ఉంటే డాక్టర్‌ని అడగండి.",
    noName: "పేరును చీటీలో ఉన్నట్టే రాయండి.", twin: "ఈ పేరు జాబితాలో ఇప్పటికే ఉంది. దాన్ని సరిచేయండి, లేదా తేడా తెలిసేలా ఇక్కడ mg కూడా రాయండి.",
    noWhen: "కనీసం ఒక సమయం ఎంచుకోండి.", noAmount: "ఒకసారికి ఎంత తీసుకోవాలి?", badAmount: "0.5 నుండి 100 వరకు రాయండి, ఉదాహరణకు 1 లేదా 1.5.", badDays: "1 నుండి 365 వరకు పూర్తి రోజులు రాయండి.",

    noneYet: "ఇంకా మందులు లేవు", onSheet: (n) => `జాబితాలో ${n} ${n === 1 ? "మందు" : "మందులు"}`,
    empty: "మీరు చేర్చే ప్రతి మందు ఇక్కడ కనిపిస్తుంది. పేషెంట్‌కి వినిపించే ముందు ఇంకోసారి సరిచూడవచ్చు.", fillExample: "రెండు ఉదాహరణ మందులు నింపండి",
    correct: "సరిచేయండి", remove: "తీసేయండి", inPerson: "మీరే వివరించండి.",
    whichLanguage: "పేషెంట్ ఏ భాష మాట్లాడతారు?",
    writtenIn: "రాసినది ఏ భాషలో కనిపించాలి?", voiceIn: "ఏ భాషలో వినాలనుకుంటున్నారు?",
    confirm: (n) => (n === 1 ? "చీటీలో 1 మందు ఉంది, దాన్ని నేను సరిచూశాను." : `చీటీలో ${n} మందులు ఉన్నాయి, ప్రతి ఒక్కటీ నేను సరిచూశాను.`),
    begin: "ఇప్పుడు పేషెంట్ వంతు",

    explainInPerson: (n) => `${n} ${n === 1 ? "మందు" : "మందులు"} మీరే వివరించండి`,
    allCorrect: (n) => (n === 1 ? "పేషెంట్ మందు గురించి సరిగ్గా చెప్పారు" : `పేషెంట్ ${n} మందుల గురించీ సరిగ్గా చెప్పారు`),
    askedQuestion: "పేషెంట్ ఒక ప్రశ్న అడిగారు లేదా ఏదో ఇబ్బంది చెప్పారు. వెళ్ళే ముందు డాక్టర్‌తో లేదా ఫార్మసిస్ట్‌తో మాట్లాడించండి.",
    stillUnclear: (parts) => `రెండుసార్లు ప్రయత్నించినా స్పష్టంగా లేదు: ${parts}.`,
    notChecked: "ఈరోజు అడగలేదు.", notExplained: "Samjhe? దీన్ని వివరించలేదు.",
    saidRight: "సరిగ్గా చెప్పినవి", firstTry: "మొదటిసారే సరిగ్గా చెప్పారు.", secondTry: (parts) => `రెండోసారి సరిగ్గా చెప్పారు. కష్టమైనది: ${parts}.`,
    daily: "రోజూ తీసుకోవాల్సిన మందులు", print: "జాబితా ప్రింట్ చేయండి",

    takeHome: "పేషెంట్ ఇంటికి తీసుకెళ్ళడానికి",
    noteAbout: "ప్రతి మందు, సమయం ప్రకారం, పేషెంట్ భాషలో ఒక వాయిస్ నోట్. ఈ యాప్ లేకపోయినా ఏ ఫోన్‌లోనైనా వినవచ్చు.",
    makeNote: "వాయిస్ నోట్ తయారు చేయండి", makingNote: "వాయిస్ నోట్ తయారవుతోంది…", sendNote: "వాయిస్ నోట్ పంపండి", saveNote: "వాయిస్ నోట్ సేవ్ చేయండి", setReminders: "గుర్తు చేసే సమయాలు పెట్టండి",

    sure: "అన్నీ తొలగించాలా?", keep: "ఉంచండి",
    sureText: (n) => `${n ? `${n} ${n === 1 ? "మందు" : "మందులు"}, జవాబులు అన్నీ` : "ఫోటో, అందులోని మందులు"} పోతాయి. ఏదీ సేవ్ కాలేదు, కాబట్టి తిరిగి రావు.`,

    tryAgain: "మళ్ళీ ప్రయత్నించండి",
    openingAsk: "మీ డాక్టర్‌ని వెతుకుతున్నాం…", openingDoctor: "పేషెంట్ల ప్రశ్నలు తెస్తున్నాం…", openingClinic: "పేషెంట్ల వివరాలు తెస్తున్నాం…", openingFamily: "ఫోన్ చేయాలా అని చూస్తున్నాం…", openingSlow: "ఇంటర్నెట్ నెమ్మదిగా ఉంది. ఇంకా ప్రయత్నిస్తున్నాం…",
    showMore: (n) => `ఇంకా చూపించండి (${n})`, clinicFind: "పేరు, జబ్బు లేదా ఫోన్ నంబర్‌తో వెతకండి", clinicNobody: (words) => `“${words}”తో పేషెంట్ ఎవరూ దొరకలేదు.`,
    offline: "ఇంటర్నెట్ లేదు. కనెక్ట్ చేసి మళ్ళీ ప్రయత్నించండి.",
    lost: "కనెక్షన్ తెగిపోయింది. మీ ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.",
    unknown: "ఏదో తప్పు జరిగింది. మళ్ళీ ప్రయత్నించండి.",
    noVoice: "వాయిస్ పనిచేయడం లేదు, కాబట్టి పేషెంట్‌కి మీరే చదివి వినిపించండి.",
    mic: {
      NotAllowedError: "మైక్ ఆపి ఉంది. బ్రౌజర్ సెట్టింగ్స్‌లో ఈ సైట్‌కి మైక్ అనుమతించండి, లేదా కింద జవాబు టైప్ చేయండి.",
      NotFoundError: "మైక్ దొరకలేదు. మైక్ పెట్టండి, లేదా కింద జవాబు టైప్ చేయండి.",
      NotReadableError: "వేరే యాప్ మైక్ వాడుతోంది. దాన్ని మూసేయండి, లేదా కింద జవాబు టైప్ చేయండి.",
      other: "ఈ బ్రౌజర్‌లో రికార్డ్ చేయడం కుదరదు. కింద జవాబు టైప్ చేయండి.",
    },
    errors: {
      not_checked: "మీ రిజిస్ట్రేషన్ ఇంకా సరిచూడలేదు.", stopped: "ఈ డాక్టర్ పేజీ మూసేశారు. మీ క్లినిక్‌లో Samjhe? నడిపే వారిని అడగండి.", away: "ఈ డాక్టర్ ఇప్పుడు ఇక్కడ జవాబివ్వడం లేదు. మీ క్లినిక్‌కి ఫోన్ చేయండి.", no_doctor: "ఈ డాక్టర్ ఇప్పుడు జాబితాలో లేరు.", joins: "చేరడానికి చాలామంది అడిగారు. రేపు మళ్ళీ ప్రయత్నించండి.", both: "ముందు రెండూ సరిచూసి, తర్వాత రెండిటికీ టిక్ పెట్టండి.", let_in: "ఈ డాక్టర్‌ని ఇప్పటికే రానిచ్చారు. దానికి బదులు వారి పేజీ మూసేయండి.",
      taken: "వేరే డాక్టర్ ఇప్పటికే దీనికి జవాబిస్తున్నారు.",
      agree: "పేషెంట్ పేరు రాసి, ఒప్పుకుంటారా అని వారిని అడగండి.", patient: "ఈ పేషెంట్ వివరాలు ఇప్పుడు ఇక్కడ లేవు.", voice_sound: "ఈ రికార్డింగ్ పనికిరాదు. మళ్ళీ రికార్డ్ చేయండి.", voice_short: "అది చాలా చిన్నది. మొత్తం చదవండి.", voice_words: "యాప్‌కి ఆ మాటలు వినిపించలేదు. రాసినట్టే గట్టిగా చదవండి.", voice_none: "ఇక్కడ మీ గొంతు రికార్డింగ్ లేదు. ముందు రికార్డ్ చేయండి.", big_report: "ఒక ఫైల్ 5 MB కన్నా పెద్దది. దాని ఫోటో తీయండి.", many_reports: "ఒక పేషెంట్‌కి ఎక్కువలో ఎక్కువ 12 ఫైళ్లు ఉండవచ్చు.", no_space: "రిపోర్టులకు చోటు లేదు. అవసరం లేని పేషెంట్లను తీసేయండి.", store: "సేవ్ చేసిన వివరాలు ఇప్పుడు తెరుచుకోవడం లేదు. ఒక నిమిషం తర్వాత ప్రయత్నించండి.", alerts: "ఈ బ్రౌజర్‌కి అలర్ట్‌లు రావు. Chrome లేదా iPhone లో Safari వాడండి.", phones: "ఇప్పటికే 5 చోట్ల అలర్ట్‌లు ఆన్‌లో ఉన్నాయి. ముందు ఒక చోట ఆపండి.", mail_failed: "మొదటి ఈమెయిల్ పంపలేకపోయాం. అడ్రస్ చూసి మళ్ళీ ప్రయత్నించండి.", mail_demo: "డెమో నుండి ఈమెయిల్స్ వెళ్ళవు.", alerts_failed: "మొదటి అలర్ట్ చేరలేదు. మళ్ళీ ప్రయత్నించండి.",
      pass: "ఈ లింక్ పనిచేయదు. కొత్త లింక్ అడగండి.", gone: "ఈ ప్రశ్న ఇక్కడ లేదు. మళ్ళీ అడగండి.", again: "వేరొకరు దీన్ని ఇప్పుడే మార్చారు. మళ్ళీ ప్రయత్నించండి.", done: "ఈ ప్రశ్న ముగిసింది.", nothing: "ఏమీ వినిపించలేదు. మళ్ళీ చెప్పండి.", full: "చాలా ప్రశ్నలు ఉన్నాయి. డాక్టర్‌కి ఫోన్ చేయండి.", translate: "ఇది అనువాదం కాలేదు. వేరే మాటల్లో చెప్పండి.",
      today: "ఈ రోజు ఉచిత పరిమితి అయిపోయింది. రాత్రి 12 గంటలకు (భారత సమయం) మళ్ళీ మొదలవుతుంది.",
      visitor: "ఈ కనెక్షన్‌కి ఈ గంట పరిమితి అయిపోయింది. వచ్చే గంటలో మళ్ళీ ప్రయత్నించండి.",
      file: "ఈ ఫైల్ లేదా రికార్డింగ్ పనిచేయలేదు. వేరేది ప్రయత్నించండి.", key: "Sarvam API key సరిగ్గా లేదు. .env ఫైల్‌లో SARVAM_API_KEY చూడండి.",
      credits: "Sarvam క్రెడిట్లు అయిపోయాయి. ఇక్కడ ఏదీ పోలేదు. క్రెడిట్లు చేర్చి మళ్ళీ ప్రయత్నించండి.", model: "ఈ వాయిస్ ఈ ఖాతాలో పనిచేయదు. .env ఫైల్‌లో TTS_MODEL చూడండి.",
      busy: "ఇప్పుడు చాలామంది వాడుతున్నారు. పది సెకన్లు ఆగి మళ్ళీ ప్రయత్నించండి.", unreachable: "Sarvamని చేరుకోలేకపోయాం. ఇంటర్నెట్ చూసి మళ్ళీ ప్రయత్నించండి.",
      down: "Sarvamలో ఇప్పుడు సమస్య ఉంది. కాసేపటి తర్వాత మళ్ళీ ప్రయత్నించండి.", answer: "ఆ జవాబు అర్థం కాలేదు. మళ్ళీ ప్రయత్నించండి.",
      slow: "చదవడానికి ఒక నిమిషం దాటింది, అందుకే ఆపేశాం. మళ్ళీ ప్రయత్నించండి, లేదా టైప్ చేయండి.", garbled: "వాయిస్‌లో ఒక సంఖ్య లేదా సమయం స్పష్టంగా రాలేదు, అందుకే ఆపేశాం. క్లినిక్‌కి ఫోన్ చేయండి.", blurry: "ఫోటోలో అక్షరాలు స్పష్టంగా లేవు. మంచి వెలుతురులో, కాగితం మడతలు లేకుండా పెట్టి మళ్ళీ తీయండి, లేదా టైప్ చేయండి.",
      details: "మందు వివరాలు మళ్ళీ చూడండి.", kind: "ఈ ఫైల్ చదవడం కుదరదు. JPG లేదా PNG ఫోటో, లేదా PDF ఎంచుకోండి.", big: "ఈ ఫైల్ 10 MB కంటే పెద్దది. చిన్న ఫోటో తీయండి.", long: "రికార్డింగ్ చాలా పెద్దది. 25 సెకన్లలోపు చెప్పండి.",
    },

    count: (i, n) => `${n} మందుల్లో ${i}వ మందు`, youSaid: (words) => `మీరు చెప్పింది: ${words}`,
    good: "సరైనది", redo: "ఇది మళ్ళీ చెప్పండి", next: "తర్వాతి మందు", finished: "పూర్తయింది",
    listenAgain: "మళ్ళీ వినండి", cannotSpeak: "మాట్లాడటం కష్టంగా ఉంటే టైప్ చేయండి", yourAnswer: "మీ జవాబు", send: "పంపండి",
    speak: "మాట్లాడండి", stopSpeaking: "చెప్పడం అయిపోయింది, ఆపండి",
    status: {
      loading: ["వినండి", "వాయిస్ వస్తోంది…"], playing: ["వినండి", "మధ్యలో కూడా మాట్లాడవచ్చు"], ready: ["చెప్పండి", "బటన్ నొక్కి చెప్పండి"],
      asking: ["ఆగండి", "మైక్ ఆన్ అవుతోంది…"], recording: ["నేను వింటున్నాను", ""], thinking: ["అర్థం చేసుకుంటున్నాను", "ఒక్క క్షణం…"], failed: ["ఆగండి", "ఏదో సరిగ్గా లేదు"], over: ["", ""],
    },
    silent: "మీ మాట వినిపించడం లేదు, ఫోన్ దగ్గరగా పెట్టుకుని మాట్లాడండి", secondsLeft: (n) => `ఇంకా ${n} ${n === 1 ? "సెకను" : "సెకన్లు"}`, pressWhenDone: "చెప్పడం అయ్యాక బటన్ నొక్కండి",

    // The page the patient opens at home.
    listen: "వినండి", stopVoice: "వాయిస్ ఆపండి", gettingVoice: "వాయిస్ వస్తోంది…",
    dueNow: { morning: "ఉదయం మందులు", afternoon: "మధ్యాహ్నం మందులు", evening: "సాయంత్రం మందులు", night: "రాత్రి మందులు" },
    told: (names) => `${names}: మీకు నేరుగా చెప్పినట్టే తీసుకోండి.`, ifUnsure: "సందేహం ఉంటే, డాక్టర్‌ని లేదా ఫార్మసిస్ట్‌ని అడగండి.",
    reminders: "గుర్తు చేయడం", chooseTimes: "చీటీలో ఎన్ని గంటలకో రాసి లేదు. మీకు వీలైన సమయం ఎంచుకోండి.",
    openEnded: (names, days) => `చీటీలో ${names} ఎన్ని రోజులు వాడాలో రాసి లేదు. ${days} రోజుల తర్వాత గుర్తు చేయడం ఆగిపోతుంది. అంటే మందు ఆపేయాలని కాదు.`,
    addCalendar: "ఈ ఫోన్ క్యాలెండర్‌లో చేర్చండి", calendarAdded: "మీ క్యాలెండర్ తెరుచుకోవాలి. “Add All” నొక్కండి, తర్వాత మొదటి సమయం అక్కడ ఉందో లేదో చూడండి. డౌన్‌లోడ్ కనిపిస్తే, దాన్ని నొక్కి తెరవండి.",
    googleSteps: "ఒక్కొక్కటి నొక్కండి, Google Calendar తెరుచుకుంటుంది. అక్కడ నోటిఫికేషన్‌ను “At time of event” గా పెట్టి, Save నొక్కండి.",
    sendPage: "ఈ పేజీని వేరే ఫోన్‌కి పంపండి", linkCopied: "లింక్ కాపీ అయింది. మెసేజ్‌లో పేస్ట్ చేయండి.", linkPrivate: "లింక్ ఉన్న ఎవరైనా ఈ మందులను చూడగలరు.",
    tapToHear: "వినడానికి ఈ లింక్ తెరవండి:", needTime: "ప్రతి దానికీ సమయం ఎంచుకోండి.",
    badLink: "ఈ లింక్ పూర్తిగా లేదు. పంపినవారిని మళ్ళీ పంపమని అడగండి.",

    // Asking the doctor. The patient reads and hears these.
    tryDemo: "డెమో: ఈ పేషెంట్లు, డాక్టర్లు నిజమైన వాళ్ళు కాదు", practiceName: "డెమో డాక్టర్", practiceInside: "డెమో డాక్టర్", notReal: "సైట్ చూడటానికి మాత్రమే. నిజమైన డాక్టర్ కాదు.", registration: (n) => `రిజిస్ట్రేషన్ నంబర్ ${n}`,
    askDoctor: (name) => `${name} గారిని అడగండి`, askIn: "మీరు మాట్లాడే, వినే భాష", askWhat: "మీరు ఏం అడగాలనుకుంటున్నారు?", askPress: "బటన్ నొక్కి మాట్లాడండి", askListening: "వింటున్నాను. పూర్తయ్యాక బటన్ నొక్కండి",
    askKept: "డాక్టర్ మీ మాటలను తన భాషలో చదువుతారు, పక్కనే మీ కాగితాలు చూస్తారు. మీ ప్రశ్నను 30 రోజుల వరకే ఇక్కడ ఉంచుతాం.", askUrgent: "ఎమర్జెన్సీ అయితే ఇక్కడ జవాబు కోసం ఎదురు చూడకండి. 112కి ఫోన్ చేయండి.", askTurnOff: "ఆపండి, పంపకండి",
    askSending: "పంపుతున్నాం…", askSent: (name) => `${name} గారికి పంపాం`, askHere: "డాక్టర్ ఇప్పుడు ఆన్‌లైన్‌లో ఉన్నారు. జవాబు ఇక్కడే కనిపిస్తుంది.", askAway: "డాక్టర్ ఇప్పుడు ఆన్‌లైన్‌లో లేరు. ఆన్‌లైన్‌లోకి వచ్చినప్పుడు వారికి మీ ప్రశ్న కనిపిస్తుంది. అప్పటి వరకు ఆగలేకపోతే, డాక్టర్‌కి ఫోన్ చేయండి.",
    askAnswered: (name) => `${name} గారు జవాబిచ్చారు`, askHear: "జవాబు వినండి", askBack: "ఇప్పుడు డాక్టర్ ఏం చెప్పారో మీ మాటల్లో చెప్పండి", askChecking: "మీరు చెప్పింది డాక్టర్ చూస్తున్నారు",
    askDone: "మీరు సరిగ్గా అర్థం చేసుకున్నారని డాక్టర్ చెప్పారు", askAnother: "ఇంకేదైనా అడగండి", askMore: "నాకు అర్థం కాలేదు", close: "మూసేయండి", typeInstead: "టైప్ చేయండి", typeHint: "ఇంగ్లీష్ అక్షరాల్లో కూడా టైప్ చేయవచ్చు. ఉదాహరణ: “paalatho vesukovacha?”",

    // The doctor's page.
    tryDoctor: "డాక్టర్ పేజీ చూడండి", doctorAnswered: "వారి ప్రశ్నకు డాక్టర్ జవాబు ఇచ్చారు.", askedWaiting: "వారి ప్రశ్నకు డాక్టర్ ఇంకా జవాబు ఇవ్వలేదు.",
    docTitle: "మీ పేషెంట్ల ప్రశ్నలు", docInvited: "డాక్టర్లు, క్లినిక్‌ల కోసం", docWhy: "ప్రతి డాక్టర్ పేజీ తెరిచే ముందు ఒకరు వారిని సరిచూస్తారు. మెడికల్ రిజిస్టర్‌లో రిజిస్ట్రేషన్ నంబర్ చూసి, తర్వాత క్లినిక్‌కి ఫోన్ చేస్తారు. ఇంకా ఏ నిజమైన క్లినిక్ ఈ సైట్ వాడటం లేదు.", docPractice: "డెమో డాక్టర్‌గా ప్రయత్నించి చూడండి", docPracticeClinic: "డెమో క్లినిక్‌గా ప్రయత్నించి చూడండి",
    docNone: "ఇంకా ప్రశ్నలు లేవు. అవి ఇక్కడ వాటంతట అవే కనిపిస్తాయి.", docWaiting: (n) => (n === 1 ? "1 ప్రశ్న ఉంది" : `${n} ప్రశ్నలు ఉన్నాయి`),
    docWords: (language) => `వారి మాటలు (${language})`, docUntranslated: "ఇది అనువాదం కాలేదు. ఇవి పేషెంట్ సొంత మాటలు.", docLost: "అనువాదంలో ఒక సంఖ్య, సమయం, “ముందు” లేదా “తర్వాత” తప్పిపోయి ఉండవచ్చు. మీకు కచ్చితంగా తెలియకపోతే, పేషెంట్‌ని మళ్ళీ అడగండి.",
    docSpeak: "మాట్లాడి జవాబు ఇవ్వండి", docStop: "పూర్తయింది", docCheck: "అనువాదం చూడండి", docWorking: "అనువాదం అవుతోంది…",
    docChecker: "దీన్ని రెండో AI అనువదించింది. అది మీ జవాబును చూడలేదు.", voiceTitle: "మీ సొంత గొంతుతో జవాబు ఇవ్వండి", voiceWhy: "ఇప్పుడు పేషెంట్లు మీ జవాబులను కంప్యూటర్ గొంతులో వింటారు. మీకు ఇష్టమైతే అది మీ గొంతులా, పేషెంట్ భాషలో వినిపిస్తుంది. మాట్లాడేది కంప్యూటర్ అని ప్రతిసారీ పేషెంట్‌కి చెబుతాం.", voiceRead: "నిశ్శబ్దంగా ఉన్న చోట దీన్ని గట్టిగా చదవండి:", voiceRecord: "నా గొంతు రికార్డ్ చేయండి", voiceAgain: "మళ్ళీ రికార్డ్ చేయండి", voiceListen: "ఈ భాషల్లో మీ గొంతు ఎలా ఉందో వినండి:", voiceUse: "పేషెంట్ల కోసం నా గొంతు వాడండి", voiceDelete: "నా గొంతు తీసేయండి", voiceReady: "రికార్డ్ అయింది. పేషెంట్లకు ఇది ఇంకా వినిపించదు.", voiceOn: "ఆన్‌లో ఉంది. పేషెంట్లు మీ జవాబులను మీ గొంతులో వింటారు.", voiceGone: "మీ గొంతు తీసేశాం.", voiceKept: "ఈ చిన్న రికార్డింగ్ ఇక్కడ భద్రంగా, ఎక్కువలో ఎక్కువ ఒక సంవత్సరం ఉంటుంది. మీరు ఎప్పుడైనా తీసేయవచ్చు.", docFixed: (wrote, heard) => `మందు పేరు కాగితాల్లో ఉన్నట్టే రాశాం: ${wrote}. మైక్‌కి వినిపించింది: ${heard}.`,
    docYou: "మీ జవాబు", docTheyHear: (language) => `పేషెంట్ వినేది (${language})`, docMeans: "మీ భాషలో దీని అర్థం", docUnsure: "ఈ అనువాదం తప్పు కావచ్చు. మీకు కచ్చితంగా తెలియకపోతే, వేరే మాటల్లో మళ్ళీ చెప్పమని పేషెంట్‌ని అడగండి.", docMeaning: "అర్థం మారి ఉండవచ్చు. “వద్దు” లేదా “కాదు” పోయి ఉండవచ్చు, లేదా మాట తిరగబడి ఉండవచ్చు. పంపే ముందు రెండూ పోల్చి చూడండి.", docUnchecked: "ఈసారి అర్థాన్ని సరిచూడలేకపోయాం. పంపే ముందు రెండూ జాగ్రత్తగా పోల్చి చూడండి.", docDiffers: "ఏదైనా సంఖ్య, సమయం, లేదా “ముందు”, “తర్వాత” మారి ఉండవచ్చు. పంపే ముందు రెండూ పోల్చి చూడండి.",
    docSendAnswer: "పేషెంట్‌కి పంపండి", docChange: "మార్చండి", docSentWaiting: "పంపాం. ఇప్పుడు పేషెంట్ తమ మాటల్లో చెబుతారు.", docUnderstood: "పేషెంట్‌కి ఇలా అర్థమైంది",
    docBack: "వెనక్కి", docRight: "అవును, ఇది సరైనది", docAgain: "మళ్ళీ వివరించండి", docDone: "సరిగ్గా అర్థమైంది",
    askAlerted: "డాక్టర్ ఫోన్‌కి అలర్ట్ పంపాం. జవాబు ఇక్కడే కనిపిస్తుంది.", forPatient: (name) => `${name} కోసం`, askEarlier: "మీరు ఇంతకు ముందు అడిగినవి", askTitle: "మీ డాక్టర్‌ని అడగండి",

    // The assistant's page.
    clinicTitle: "కొత్త పేషెంట్‌ని చేర్చండి", clinicInvited: "ఈ పేజీ డాక్టర్ అసిస్టెంట్ కోసం", clinicWhy: "డాక్టర్ పేజీ నుంచి అసిస్టెంట్‌కి ఒక ప్రైవేట్ లింక్ వస్తుంది. మీ దగ్గర లింక్ ఉంటే దాన్ని తెరవండి.",
    clinicOnlyMadeUp: "డెమో క్లినిక్: కల్పిత వివరాలు మాత్రమే ఇవ్వండి. ఒక రోజు తర్వాత అంతా డిలీట్ అవుతుంది.",
    clinicName: "పేషెంట్ పేరు", clinicNote: "డాక్టర్ గుర్తుంచుకోవాల్సినవి", clinicNoteHint: "వయసు, జబ్బు, అలర్జీలు, గర్భం", clinicLanguage: "పేషెంట్ ఏ భాష మాట్లాడతారు?",
    clinicFiles: "ప్రిస్క్రిప్షన్, రిపోర్టులు", clinicPhoto: "కాగితాల ఫోటో తీయండి", clinicChoose: "ఫైళ్లు ఎంచుకోండి", clinicPicked: (n) => (n === 1 ? "1 ఫైల్ సిద్ధం" : `${n} ఫైళ్లు సిద్ధం`), clinicDrop: "ఈ ఫైల్ తీసేయండి",
    clinicAgreed: "క్లినిక్ ఈ కాగితాలను ఇక్కడ 30 రోజులు ఉంచడానికి, పేషెంట్ ప్రశ్నలను Sarvam AI వేరే భాషలోకి మార్చి, కాగితాల్లోని మందుల పేర్లు చదవడానికి, ఈ రెండిటికీ పేషెంట్ ఒప్పుకున్నారు.", clinicSave: "సేవ్ చేసి లింక్ తయారు చేయండి", clinicSaving: "సేవ్ అవుతోంది…",
    clinicReady: (name) => `${name} లింక్ సిద్ధం`, clinicReadyAbout: "దీన్ని పేషెంట్‌కి గానీ ఇంట్లో ఒకరికి గానీ పంపండి. వారు తెరిచి అడుగుతారు. డాక్టర్ ప్రశ్నతో పాటు ఈ కాగితాలు చూస్తారు.",
    clinicSend: "లింక్ పంపండి", clinicOpen: "పేషెంట్ పేజీ తెరవండి", clinicExplain: "ఇప్పుడు మందులు వివరించండి",
    clinicPatients: "పేషెంట్లు", back: "వెనక్కి", goOn: "తర్వాత", clinicSetup: "ఇంకా చేయాల్సినవి: అలర్ట్‌లు, క్లినిక్ ఫోన్ నంబర్", clinicNone: "ఇంకా పేషెంట్లు లేరు. ఒకరిని చేర్చాక, వారి లింక్ ఇక్కడి నుంచి పంపండి.", clinicReports: (n) => (n ? (n === 1 ? "1 ఫైల్" : `${n} ఫైళ్లు`) : "కాగితాలు లేవు"), clinicDays: (n) => (n === 1 ? "1 రోజులో డిలీట్ అవుతుంది" : `${n} రోజుల్లో డిలీట్ అవుతుంది`),
    clinicMore: "కాగితాలు చేర్చండి", clinicRemove: "తీసేయండి", clinicSure: (name) => `${name} గారి వివరాలు తీసేయాలా?`, clinicSureText: "వారి కాగితాలు, ప్రశ్నలు, జవాబులు డిలీట్ అవుతాయి, వారి లింక్ పనిచేయదు. వీటిని తిరిగి తెచ్చుకోలేరు.",
    clinicNeedName: "పేషెంట్ పేరు రాయండి.", clinicNeedAgreed: "ముందు పేషెంట్‌ని అడిగి, తర్వాత దీనికి టిక్ పెట్టండి.",

    // Reports and alerts on the doctor's page.
    docPapers: "వారి కాగితాలు", docNoPapers: "క్లినిక్ కాగితాలు చేర్చలేదు.", docBefore: "ఇంతకు ముందు అడిగినవి", docPdf: "PDF ఫైల్", docBig: "కొత్త ట్యాబ్‌లో తెరవండి",
    docAssistant: "మీ అసిస్టెంట్ పేజీ", docAssistantAbout: "మీ అసిస్టెంట్ అక్కడ పేషెంట్ల వివరాలు, కాగితాలు పెడతారు. అసిస్టెంట్ పేజీలో ప్రశ్నలు, జవాబులు కనిపించవు.", docAssistantOpen: "తెరవండి", docAssistantSend: "లింక్ పంపండి",
    docTry: "పేషెంట్‌కి ఎలా కనిపిస్తుందో చూడండి", docTryAbout: "కల్పిత పేషెంట్‌లా ఏదైనా అడగండి, ఇక్కడ జవాబివ్వండి.",
    alertsHead: "పేషెంట్ అడిగితే మీకు వెంటనే తెలుస్తుంది", alertsAsk: "ఈ ఫోన్ లేదా కంప్యూటర్‌లో అలర్ట్ ఇవ్వండి", alertsWhy: "పేషెంట్ అడిగినప్పుడు ఇక్కడ అలర్ట్ వస్తుంది, పేజీ మూసి ఉన్నా సరే. అలర్ట్‌లో పేరు గానీ ప్రశ్న గానీ కనిపించదు.", alertsOn: "ఇక్కడ అలర్ట్‌లు ఆన్‌లో ఉన్నాయి.", alertsOff: "అలర్ట్‌లు ఆపేయండి",
    alertsBlocked: "ఈ సైట్ అలర్ట్‌లు బ్లాక్ అయ్యాయి. బ్రౌజర్ సెట్టింగ్స్‌లో అనుమతి ఇచ్చి మళ్ళీ ప్రయత్నించండి.", alertsIphone: "iPhone లో ముందు Share నొక్కి, “Add to Home Screen” నొక్కండి. అక్కడి నుంచి Samjhe? తెరిచి అలర్ట్‌లు ఆన్ చేయండి.", alertsNo: "ఈ బ్రౌజర్‌కి అలర్ట్‌లు రావు. Chrome లేదా iPhone లో Safari వాడండి.",
    pasteLink: "లేదా మీ ప్రైవేట్ లింక్ ఇక్కడ పెట్టండి", pasteOpen: "తెరవండి",

    // The front page and the page that shows both sides.
    demoNote: "71 ఏళ్ళు. షుగర్ ఉంది. కిడ్నీలు బలహీనంగా ఉన్నాయి.", forDoctors: "డాక్టర్లు, క్లినిక్‌ల కోసం",
    explainLink: "క్లినిక్‌లో మందుల చీటీ వివరించండి", explainBack: "మొదటి పేజీకి వెళ్ళండి",
    tryBothTitle: "రెండు వైపులా ప్రయత్నించండి: పేషెంట్, డాక్టర్", tryBothWait: "కల్పిత క్లినిక్ సిద్ధమవుతోంది…",
    tryPatient: "పేషెంట్", tryFirst: "డాక్టర్", trySecond: "రెండో డాక్టర్", tryClinic: "క్లినిక్", trySides: "ఎవరి స్క్రీన్",

    // Guides for people who see the site for the first time.
    flowTitle: "జవాబు దొరికే వరకు ప్రశ్న ఆగదు", flowAi: "ప్రతి జవాబు డాక్టర్‌దే. AI కేవలం రాస్తుంది, అనువదిస్తుంది, చదివి వినిపిస్తుంది.",
    flow: [
      ["క్లినిక్ ఆమెకు ఒక లింక్ పంపుతుంది", "సైన్-అప్ లేదు, పాస్‌వర్డ్ లేదు. లింక్ ఆమె ఫోన్‌లోనే ఉంటుంది, తర్వాతి ప్రశ్నకి కూడా."],
      ["ప్రశ్న ముందు ఆమె సొంత డాక్టర్‌కి వెళ్తుంది", "డాక్టర్‌కి అలర్ట్ వస్తుంది. ప్రశ్నను తన భాషలో చదువుతారు, పక్కనే ఆమె రిపోర్టులు చూస్తారు."],
      ["ఆ డాక్టర్ బిజీగా ఉంటే, అదే క్లినిక్‌లో వేరే డాక్టర్‌ని అడుగుతాం", "అదే రకం డాక్టర్‌ని మాత్రమే: గుండె ప్రశ్న గుండె డాక్టర్‌కే వెళ్తుంది. డాక్టర్ ఒక్క బటన్‌తో ప్రశ్నను పంపిస్తారు. ఏమీ చేయకపోతే, కొన్ని నిమిషాల తర్వాత అదే ముందుకు వెళ్తుంది."],
      ["అక్కడ ఎవరూ ఖాళీగా లేకపోతే, క్లినిక్ బయటి డాక్టర్‌ని అడుగుతాం", "ఇక్కడ కూడా అదే రకం, సరిచూసిన డాక్టర్లు మాత్రమే, అదీ ఆమె ఒప్పుకుంటేనే. సరే అనే వరకు వారికి ఆమె గురించి ఏమీ కనిపించదు."],
      ["అప్పటికీ ఎవరూ లేకపోతే, ఫోన్ చేయమని క్లినిక్‌కి చెప్తాం", "ఆమె కోరుకుంటే ఇంట్లో వాళ్ళకి కూడా చెప్తాం. క్లినిక్‌కి ఫోన్ చేసే ఒక పెద్ద బటన్ ఆమెకి కనిపిస్తుంది."],
    ],
    demoHears: "ఆమె తన భాషలో వింటుంది:",
    docGets: [
      "పేషెంట్లు తమ భాషలో మాట్లాడి అడుగుతారు.",
      "మీరు దాన్ని మీ భాషలో చదివి, మాట్లాడి లేదా టైప్ చేసి జవాబు ఇస్తారు.",
      "మీరు బిజీగా ఉంటే వేరే డాక్టర్‌ని అడగవచ్చు.",
    ],
    // What visitors can use instead of inventing something: an answer, and saying it back right or wrong.
    docExample: "మీ రిపోర్టులు చూశాను. ఐబుప్రొఫెన్ వేసుకోకండి, అది మీ కిడ్నీలకు హాని చేయవచ్చు. దాని బదులు, భోజనం తర్వాత ఒక పారాసిటమాల్ మాత్ర వేసుకోండి.", docUseExample: "ఉదాహరణ జవాబు వాడండి",
    askRight: "ఐబుప్రొఫెన్ వేసుకోను. భోజనం తర్వాత ఒక పారాసిటమాల్ మాత్ర వేసుకుంటాను.", askUseReply: "ఉదాహరణ మాటలు వాడండి",
    askWrong: "భోజనం తర్వాత ఐబుప్రొఫెన్ వేసుకోవచ్చు.",
    trySteps: ["అడగండి", "జవాబివ్వండి", "తిరిగి చెప్పండి", "సరిచూడండి"],
    tryOpen: (name) => `“${name}” తెరవండి.`,
    tryNow: {
      say: (name) => `మీరు ${name}. పేషెంట్ స్క్రీన్‌లో “${t("askUseExample")}” నొక్కి, తర్వాత “${t("send")}” నొక్కండి.`,
      own: (name) => `ఇప్పుడు మీరు డాక్టర్. ${name} ప్రశ్నకు జవాబివ్వండి: “${t("docUseExample")}” నొక్కండి, లేదా మీ జవాబు టైప్ చేయండి. తర్వాత “${t("docCheck")}” నొక్కి పంపండి. లేదా “${t("docBusy")}” నొక్కండి.`,
      looking: () => `మొదటి డాక్టర్ బిజీగా ఉన్నారు. “${t("docAccept")}” నొక్కండి. అంతకు ముందు రెండో డాక్టర్‌కి పేరు గానీ ప్రశ్న గానీ కనిపించదు.`,
      taken: () => `ఇప్పుడు మీరు రెండో డాక్టర్. ప్రశ్న, రిపోర్టులు తెరుచుకున్నాయి. “${t("docUseExample")}” నొక్కి, తర్వాత “${t("docCheck")}” నొక్కి పంపండి.`,
      nobody: () => "డాక్టర్లు ఎవరూ ఖాళీగా లేరు, కాబట్టి క్లినిక్ పేషెంట్‌కి ఫోన్ చేయాలి. క్లినిక్‌కి ఇది మాత్రమే కనిపిస్తుంది, ప్రశ్న ఎప్పుడూ కనిపించదు. డాక్టర్ ఇప్పటికీ జవాబివ్వవచ్చు.",
      called: () => `క్లినిక్ ఫోన్ చేసింది. ప్రశ్న అలాగే ఉంటుంది, కాబట్టి డాక్టర్ ఇప్పటికీ జవాబివ్వవచ్చు. మళ్ళీ మొదలుపెట్టడానికి పేషెంట్ స్క్రీన్‌లో “${t("askAnother")}” నొక్కండి.`,
      answered: () => `పేషెంట్ జవాబు విని, తిరిగి చెప్తారు. “${t("askUseReply")}” నొక్కి, తర్వాత “${t("send")}” నొక్కండి. డాక్టర్ తప్పును ఎలా పట్టుకుంటారో చూడటానికి, మొదటి దానిలో కావాలనే ఒక తప్పు ఉంది.`,
      said_back: (name) => `${name} గారికి ఏం అర్థమైందో డాక్టర్ చదువుతారు. తప్పుగా ఉంటే “${t("docAgain")}” నొక్కండి. సరిగ్గా ఉంటే “${t("docRight")}” నొక్కండి.`,
      again: () => `ఇంకా సులువైన మాటల్లో మళ్ళీ వివరించండి. తర్వాత “${t("docCheck")}” నొక్కి పంపండి.`,
      helped: () => `రెండో డాక్టర్ పని పూర్తయింది. ఎవరు జవాబిచ్చారో, ఏం చెప్పారో మొదటి డాక్టర్ ఇప్పుడు చదవవచ్చు. “${t("seen")}” నొక్కండి. కింద “${t("recordTitle")}” లో ప్రతి అడుగు, దాని సమయం ఉన్నాయి.`,
      understood: () => `పూర్తయింది. పేషెంట్‌కి అర్థమైందని డాక్టర్‌కి తెలుసు. డాక్టర్ బిజీగా ఉంటే ఏం జరుగుతుందో చూడటానికి “${t("askAnother")}” నొక్కి, మళ్ళీ అడిగి, డాక్టర్‌గా “${t("docBusy")}” నొక్కండి.`,
    },

    // When the doctor is busy.
    justNow: "ఇప్పుడే",
    practiceSecond: "రెండో డెమో డాక్టర్", practiceSecondInside: "రెండో డెమో డాక్టర్", askExample: "డాక్టర్ గారూ, నా మోకాళ్ళు నొప్పిగా ఉన్నాయి. నా దగ్గర ఐబుప్రొఫెన్ మాత్ర ఉంది. అది వేసుకోవచ్చా?", askUseExample: "ఉదాహరణ ప్రశ్న వాడండి",
    askLooking: "మీ డాక్టర్ బిజీగా ఉన్నారు. వేరే డాక్టర్లను అడుగుతున్నాం.", askTaken: (own, other) => `${own} బిజీగా ఉన్నారు. ${other} మీకు జవాబిస్తున్నారు.`, askNobodyTitle: "ఇప్పుడు డాక్టర్లు ఎవరూ ఖాళీగా లేరు",
    askNobody: (told) => `${{ "clinic,family": "మీకు ఫోన్ చేయమని మీ క్లినిక్‌కి, మీ ఇంట్లో వాళ్ళకి చెప్పాం.", clinic: "మీకు ఫోన్ చేయమని మీ క్లినిక్‌కి చెప్పాం.", family: "మీకు ఫోన్ చేయమని మీ ఇంట్లో వాళ్ళకి చెప్పాం.", "": "క్లినిక్‌కి ఫోన్ చేయండి, లేదా ఇంట్లో ఎవరినైనా సహాయం అడగండి." }[told.join()]} జవాబు వస్తే ఇక్కడే కనిపిస్తుంది.`,
    callClinic: "క్లినిక్‌కి ఫోన్ చేయండి", callEmergency: "ఎమర్జెన్సీ: 112కి ఫోన్ చేయండి", callPractice: "ఇది డెమో క్లినిక్, అందుకే ఫోన్ వెళ్ళలేదు.",
    noLinkTitle: "ఈ పేజీకి మీ సొంత లింక్ కావాలి", noLinkAsk: "ఈ లింక్ మీ క్లినిక్ ఇస్తుంది. ఒకసారి తెరిస్తే, ఈ పేజీని మీ ఫోన్‌లో ఉంచుకోవచ్చు.",
    noLinkFamily: "పేషెంట్ కోరుకుంటే, క్లినిక్ ఈ లింక్‌ని ఇంట్లో వాళ్ళకి ఇస్తుంది.", forgotten: "మీ లింక్‌ని ఈ ఫోన్ నుంచి తీసేశాం. మళ్ళీ రావడానికి క్లినిక్ ఇచ్చిన లింక్ తెరవండి.",
    keepTitle: "దీన్ని మీ ఫోన్‌లో పెట్టుకోండి", keepWhy: "ఫోన్‌లో ఒక గుర్తు వస్తుంది, దాన్ని నొక్కితే ఈ పేజీ తెరుచుకుంటుంది. లింక్ గానీ పాస్‌వర్డ్ గానీ గుర్తుపెట్టుకోనక్కర్లేదు.", keepButton: "ఈ ఫోన్‌లో పెట్టండి",
    keepIphone: "Safariలో Share బటన్ నొక్కి, “Add to Home Screen”, తర్వాత “Add” నొక్కండి.", keepOther: "బ్రౌజర్ మెనూ తెరిచి, “Add to Home screen” నొక్కండి.", keepDone: "హోమ్ స్క్రీన్‌లో కొత్త గుర్తు కోసం చూడండి.", keepForget: "ఈ ఫోన్ నుంచి నా లింక్ తీసేయండి",
    answerAlerts: "జవాబు వచ్చినప్పుడు నాకు చెప్పండి", answerAlertsOn: "జవాబు వచ్చినప్పుడు ఈ ఫోన్ మీకు చెప్తుంది.",
    docBusy: "నేను బిజీగా ఉన్నాను, వేరేవారికి పంపండి", docPassed: "వేరే డాక్టర్లను అడుగుతున్నాం. మీరు ఇప్పటికీ జవాబివ్వవచ్చు.",
    docNobody: (told) => `${{ "clinic,family": "వేరే డాక్టర్లు ఎవరూ ఖాళీగా లేరు. పేషెంట్‌కి ఫోన్ చేయమని క్లినిక్‌కి, ఇంట్లో వాళ్ళకి చెప్పాం.", clinic: "వేరే డాక్టర్లు ఎవరూ ఖాళీగా లేరు. పేషెంట్‌కి ఫోన్ చేయమని క్లినిక్‌కి చెప్పాం.", family: "వేరే డాక్టర్లు ఎవరూ ఖాళీగా లేరు. పేషెంట్‌కి ఫోన్ చేయమని ఇంట్లో వాళ్ళకి చెప్పాం.", "": "వేరే డాక్టర్లు ఎవరూ ఖాళీగా లేరు, ఎవరికీ చెప్పలేకపోయాం. మీరు జవాబివ్వండి, లేదా క్లినిక్‌తో పేషెంట్‌కి ఫోన్ చేయించండి." }[told.join()]} మీరు ఇప్పటికీ జవాబివ్వవచ్చు.`,
    docBy: (name) => `${name} దీనికి జవాబిస్తున్నారు.`, docByDone: (name) => `జవాబిచ్చినవారు: ${name}`, docOf: (name) => `${name} గారి పేషెంట్`, docClosed: "మీ పని పూర్తయింది కాబట్టి, వారి కాగితాలు మళ్ళీ మూసుకున్నాయి.",
    docOffers: "వేరే డాక్టర్ పేషెంట్‌కి సహాయం కావాలి", docOffer: (language, when) => `భాష: ${language}. ${when} అడిగారు.`, docOffersWhy: "మీరు ఒప్పుకున్న తర్వాతే ప్రశ్న, రిపోర్టులు కనిపిస్తాయి. తర్వాత వేరే డాక్టర్ తీసుకోలేరు.", docAccept: "నేను జవాబిస్తాను",
    docHelps: "వేరే డాక్టర్ల పేషెంట్లకు సహాయం", docHelpsWhy: "మీలాంటి స్పెషాలిటీ ఉన్న వేరే డాక్టర్ బిజీగా ఉంటే మిమ్మల్ని అడగవచ్చు. మీరు ఒప్పుకునే వరకు పేషెంట్ గురించి ఏమీ కనిపించదు.", docHelpsOn: "ఆన్‌లో ఉంది. మీలాంటి స్పెషాలిటీ ఉన్న వేరే డాక్టర్ బిజీగా ఉంటే మిమ్మల్ని అడగవచ్చు.", docHelpsStart: "నేను సహాయం చేస్తాను", docHelpsStop: "నన్ను అడగకండి",
    docWait: "మీరు జవాబివ్వలేకపోతే", docWaitWhy: "ఇంత సమయం తర్వాత, పేషెంట్ ఒప్పుకుని ఉంటే, అదే స్పెషాలిటీ ఉన్న, సరిచూసిన వేరే డాక్టర్లను అడుగుతాం.", docMinutes: (n) => `${n} నిమిషాలు`,
    docSecond: "రెండో డాక్టర్ పేజీ తెరవండి", docBothSides: "రెండు వైపులూ ఒకే పేజీలో చూడండి",

    specialties: { general: "జనరల్ డాక్టర్", cardiology: "కార్డియాలజీ (గుండె)", chest: "రెస్పిరేటరీ మెడిసిన్ (ఊపిరితిత్తులు)", children: "పీడియాట్రిక్స్ (పిల్లలు)", diabetes: "ఎండోక్రినాలజీ (షుగర్, థైరాయిడ్)", ent: "ఈఎన్‌టీ (చెవి, ముక్కు, గొంతు)", eyes: "ఆఫ్తాల్మాలజీ (కళ్ళు)", kidneys: "నెఫ్రాలజీ (కిడ్నీలు)", mind: "సైకియాట్రీ (మానసిక ఆరోగ్యం)", nerves: "న్యూరాలజీ (మెదడు, నరాలు)", bones: "ఆర్థోపెడిక్స్ (ఎముకలు, కీళ్ళు)", skin: "డెర్మటాలజీ (చర్మం)", stomach: "గ్యాస్ట్రోఎంటరాలజీ (కడుపు, లివర్)", surgery: "జనరల్ సర్జరీ", urine: "యూరాలజీ (మూత్రం, ప్రోస్టేట్)", women: "గైనకాలజీ (స్త్రీలు, గర్భం)", cancer: "ఆంకాలజీ (క్యాన్సర్)", blood: "హెమటాలజీ (రక్తం)", joints: "రుమటాలజీ (కీళ్ళ వాతం)" },
    iAmPatient: "నేను పేషెంట్‌ని", iAmDoctor: "నేను డాక్టర్‌ని",
    docNoSpecialty: "మీరు ఏ రకం డాక్టరో ఇంకా మా జాబితాలో లేదు. అందుకే మీ పేషెంట్ల ప్రశ్నలు వేరే డాక్టర్‌కి వెళ్ళవు. దాన్ని చేర్చమని Samjhe? నడిపే వారిని అడగండి.",

    joinTitle: "చేరడానికి వివరాలు ఇవ్వండి", joinName: "మెడికల్ రిజిస్టర్‌లో ఉన్నట్టు మీ పూర్తి పేరు", joinNumber: "రిజిస్ట్రేషన్ నంబర్", joinCouncil: "మెడికల్ కౌన్సిల్", joinCouncilHint: "ఉదాహరణకి, Telangana Medical Council",
    joinSpecialty: "మీరు ఏ రకం డాక్టర్", joinChoose: "ఒకటి ఎంచుకోండి", joinClinic: "క్లినిక్ లేదా ఆసుపత్రి", joinEmail: "మీ ఈమెయిల్", joinBadEmail: "ఈమెయిల్ పూర్తిగా రాయండి, ఉదాహరణకు name@example.com.", teamEmail: "వారు ఇచ్చిన ఈమెయిల్", mailTitle: "ఈమెయిల్‌లో కూడా చెప్పండి", mailWhy: "ఫోన్‌లో అలర్ట్ మిస్ అయినా ఈమెయిల్ ఉంటుంది. అందులో పేషెంట్ పేరు గానీ ప్రశ్న గానీ ఉండదు.", mailSave: "సేవ్ చేయండి", mailStop: "ఈమెయిల్స్ ఆపండి", mailSent: (to) => `${to} కి ఒక ఈమెయిల్ పంపాం. కనిపించకపోతే స్పామ్‌లో చూడండి.`, joinPhone: "మీ ఫోన్ నంబర్", joinSend: "నా వివరాలు పంపండి", joinMissing: "ప్రతి వరుస నింపండి.",
    joinWaitTitle: "మీ రిజిస్ట్రేషన్ సరిచూస్తున్నాం", joinWait: "ఒకరు మెడికల్ రిజిస్టర్‌లో మీ పేరు చూసి, మీ క్లినిక్‌కి ఫోన్ చేస్తారు. ఆ తర్వాత ఈ పేజీ దానంతట అదే తెరుచుకుంటుంది.", joinKeep: "ఈ పేజీ లింక్ దాచుకోండి. ఇది మీ సొంత లింక్, ఎవరికీ ఇవ్వకండి.", joinCopy: "నా లింక్ సేవ్ చేయండి",
    tryTitle: "ఊరికే చూడాలనుకుంటున్నారా?", tryTeam: "డాక్టర్‌ని ఎలా సరిచూస్తామో చూడండి",

    teamTitle: "డాక్టర్లు", teamGate: "ఈ పేజీ డాక్టర్లను సరిచూసే వారి కోసం", teamGateWhy: "ఇది ఒక సొంత లింక్‌తో తెరుచుకుంటుంది. ఆ లింక్‌ని ఈ సైట్ యజమాని మాత్రమే తయారు చేయగలరు.", teamPractice: "కల్పిత డాక్టర్లతో చూడండి", teamMadeUp: "డెమో: ఈ డాక్టర్లు నిజమైన వాళ్ళు కాదు.",
    teamWaiting: (n) => (n ? `${n} మందిని సరిచూడాలి` : "సరిచూడాల్సిన వాళ్ళు ఎవరూ లేరు."), teamListed: "సరిచూసిన డాక్టర్లు", teamNone: "ఇంకా ఎవరూ లేరు.", teamFind: "పేరు, నంబర్ లేదా క్లినిక్‌తో వెతకండి", teamNobody: (words) => `“${words}” తో ఏ డాక్టర్ దొరకలేదు.`,
    teamPhone: "వారు ఇచ్చిన ఫోన్ నంబర్", teamSpecialty: "స్పెషాలిటీ", teamRegister: "భారత మెడికల్ రిజిస్టర్ తెరవండి", teamFound: "ఈ పేరు, నంబర్, స్పెషాలిటీ మెడికల్ రిజిస్టర్‌లో నాకు దొరికాయి.", teamCalled: "క్లినిక్ నంబర్ నేనే వెతికాను, ఈ ఫారం నుంచి తీసుకోలేదు. ఫోన్ చేస్తే, చేరమని అడిగింది ఈ డాక్టరే అని చెప్పారు.",
    teamLetIn: "ఈ డాక్టర్‌ని రానివ్వండి", teamRefuse: "కుదరదని చెప్పండి", teamSave: "స్పెషాలిటీ సేవ్ చేయండి", teamCorrect: "స్పెషాలిటీ సరిచేయండి", teamNoSpecialty: "స్పెషాలిటీ లేదు, అందుకే ప్రశ్నలు వేరేవారికి వెళ్ళవు",
    teamClosed: "పేజీ మూసి ఉంది", teamLink: "కొత్త లింక్ చేయండి", teamStop: "ఈ డాక్టర్ పేజీ మూసేయండి", teamStart: "పేజీ మళ్ళీ తెరవండి", teamLinkReady: "కొత్త లింక్ సిద్ధంగా ఉంది. మీరు సరిచూసిన నంబర్‌కి మాత్రమే పంపండి.",
    teamSureLink: (name) => `${name} కోసం కొత్త లింక్ చేయాలా?`, teamSureLinkText: "డాక్టర్, అసిస్టెంట్ పాత లింకులు వెంటనే ఆగిపోతాయి. పేషెంట్ల లింకులు పనిచేస్తూనే ఉంటాయి.",
    teamSureStop: (name) => `${name} పేజీ మూసేయాలా?`, teamSureStopText: "వారు ఇక ఏమీ చదవలేరు, జవాబివ్వలేరు. వారి కోసం ఆగిన ప్రశ్నలు ఇప్పుడే వేరే డాక్టర్లకు వెళ్తాయి, లేదా ఫోన్ చేయమని క్లినిక్‌కి చెప్తాం.",
    teamSureRefuse: (name) => `${name}కి కుదరదని చెప్పాలా?`, teamSureRefuseText: "వారి వివరాలు తీసేస్తాం. వారి లింక్ ఎప్పటికీ పనిచేయదు.",
    teamHistory: { asked: "చేరతామని అడిగారు", checked: "సరిచూశారు", link: "కొత్త లింక్ చేశారు", stopped: "పేజీ మూసేశారు", started: "పేజీ మళ్ళీ తెరిచారు" },

    recordTitle: "ఇప్పటివరకు జరిగినవన్నీ", recordAdded: "పేషెంట్‌ని చేర్చారు", noteLabel: "నోట్ రాయండి", noteFor: "వారి సొంత డాక్టర్ కోసం నోట్ రాయండి", noteHint: "ఉదాహరణకి: రాత్రి 8 గంటలకు ఐబుప్రోఫెన్ వేసుకున్నానని చెప్పారు", noteSave: "నా పేరుతో చేర్చండి", noteWhy: "మీ పేరు, రిజిస్ట్రేషన్ నంబర్, సమయం కూడా చేరుతాయి. నోట్‌ని తర్వాత మార్చలేరు.",
    unseen: "వేరే డాక్టర్ మీ పేషెంట్‌కి సహాయం చేశారు. ఏం చెప్పారో చదివి, “చూశాను” నొక్కండి.", unseenRow: "వేరే డాక్టర్ సహాయం చేశారు. దయచేసి చదవండి.", seen: "చూశాను",
    record: { asked: "పేషెంట్ అడిగారు", alerted: "వారి డాక్టర్‌కి అలర్ట్ వెళ్ళింది", busy: "బిజీగా ఉండి, వేరేవారికి పంపారు", silent: "సమయానికి జవాబు రాలేదు", closed: "ఈ డాక్టర్ పేజీ మూసేశారు", gave_back: "ప్రశ్నను తిరిగి ఇచ్చారు", passed_own: "ప్రశ్న పేషెంట్ సొంత డాక్టర్‌కి తిరిగి వెళ్లింది", passed_clinic: "క్లినిక్‌లో అదే రకం డాక్టర్లను అడిగాం", passed_all: "క్లినిక్ బయట అదే రకం డాక్టర్లను అడిగాం", passed_nobody: "డాక్టర్లు ఎవరూ ఖాళీగా లేరు", accepted: "ప్రశ్న తీసుకున్నారు", papers: "కాగితాలు స్క్రీన్‌పై కనిపించాయి", answered: "జవాబిచ్చారు", heard: "జవాబును పేషెంట్‌కి చదివి వినిపించాం", garbled: "వాయిస్ స్పష్టంగా లేదు, అందుకే పేషెంట్‌కి జవాబు వినిపించలేదు", said_back: "పేషెంట్ తన మాటల్లో చెప్పారు", agreed: "పేషెంట్‌కి అర్థమైందని నిర్ధారించారు", told_clinic: "ఫోన్ చేయమని క్లినిక్‌కి చెప్పాం", told_family: "ఫోన్ చేయమని ఇంట్లో వాళ్ళకి చెప్పాం", called: "ఫోన్ చేశామని క్లినిక్ చెప్పింది", seen: "వేరే డాక్టర్ చేసింది చదివారు", note: "నోట్" },

    // Calls, for the clinic and the family.
    clinicPhone: "పేషెంట్ ఫోన్ నంబర్", clinicPhoneHint: "డాక్టర్లు ఎవరూ జవాబివ్వకపోతే ఫోన్ చేయడానికి", clinicBadPhone: "ఫోన్ నంబర్‌ను అంకెల్లో రాయండి.", clinicShare: "వారి డాక్టర్ బిజీగా ఉంటే, రిజిస్ట్రేషన్ సరిచూసిన వేరే డాక్టర్ ఈ కాగితాలు చూసి జవాబివ్వవచ్చు.",
    clinicCalls: "ఈ పేషెంట్లకు ఫోన్ చేయండి", clinicCallWhy: (when) => `${when} డాక్టర్‌ని ఒక ప్రశ్న అడిగారు. ఇంకా ఎవరూ జవాబివ్వలేదు.`, clinicCall: (number) => `ఫోన్ చేయండి: ${number}`, clinicNoNumber: "ఫోన్ నంబర్ రాసి లేదు.", clinicCalled: "నేను ఫోన్ చేశాను",
    clinicNumber: "క్లినిక్ ఫోన్ నంబర్", clinicNumberWhy: "డాక్టర్లు ఎవరూ ఖాళీగా లేనప్పుడు, పేషెంట్లకు ఈ నంబర్‌కి ఫోన్ చేసే బటన్ కనిపిస్తుంది.", clinicNumberSave: "నంబర్ సేవ్ చేయండి", clinicNumberSaved: "సేవ్ అయింది.",
    clinicAlertsHead: "పేషెంట్‌కి ఫోన్ చేయాల్సి వస్తే మీకు వెంటనే తెలుస్తుంది", clinicAlertsWhy: "పేషెంట్‌కి ఫోన్ చేయాల్సి వస్తే, పేజీ మూసి ఉన్నా ఈ ఫోన్ లేదా కంప్యూటర్ మీకు చెప్తుంది. అలర్ట్‌లో పేరు ఎప్పుడూ కనిపించదు.",
    clinicFamily: "ఇంట్లో వాళ్ళ కోసం లింక్", clinicFamilyAbout: "పేషెంట్ కోరుకుంటే, ఎవరూ జవాబివ్వనప్పుడు వారి కొడుకుకు లేదా కూతురికి చెప్పవచ్చు. వారికి ప్రశ్న, జవాబు, కాగితాలు ఎప్పుడూ కనిపించవు.",
    familyTitle: (name) => `${name} గారికి ఫోన్ చేయాల్సి వస్తే మీకు చెప్తాం`, familyFine: "ఫోన్ చేయాలా వద్దా అన్నది మాత్రమే మీకు కనిపిస్తుంది. ప్రశ్న, జవాబు, కాగితాలు ఎప్పుడూ కనిపించవు.", familyNone: "ఇప్పుడు ఫోన్ చేయనక్కర్లేదు.",
    familyCall: (name) => `${name} గారికి ఇప్పుడే ఫోన్ చేయండి`, familyCallWhy: (when) => `వారు ${when} డాక్టర్‌ని ఒక ప్రశ్న అడిగారు. ఇంకా ఎవరూ జవాబివ్వలేదు.`, familyAlertsWhy: "ఎవరూ జవాబివ్వనప్పుడు, పేజీ మూసి ఉన్నా ఈ ఫోన్ మీకు చెప్తుంది.",
  },

  ta: {
    byMachine: true,  // no fluent speaker has checked it, so only patients are offered it, with this note
    byMachineNote: "இந்தப் பக்கத்தைக் கணினி மொழிபெயர்த்தது. இதை இன்னும் எந்த மனிதரும் சரிபார்க்கவில்லை. ஏதாவது புரியவில்லை என்றால் கிளினிக்கிற்கு போன் செய்யுங்கள்.",
    language: "தமிழ்",
    title: "Samjhe? வீட்டிலிருந்தே உங்கள் டாக்டரிடம் கேளுங்கள்",
    chooseLanguage: "மொழியைத் தேர்ந்தெடுங்கள்",
    slots: { morning: "காலை", afternoon: "மதியம்", evening: "மாலை", night: "இரவு" },
    units: { tablet: ["மாத்திரை", "மாத்திரைகள்"], capsule: ["கேப்சூல்", "கேப்சூல்கள்"], ml: ["ml", "ml"], drop: ["சொட்டு", "சொட்டுகள்"] },
    foods: { before: "சாப்பிடுவதற்கு முன்", after: "சாப்பிட்ட பிறகு", with: "சாப்பாட்டுடன்" },
    parts: { amount: "எவ்வளவு", times: "எப்போது", food: "சாப்பாடு", days: "எத்தனை நாள்" },
    days: (n) => `${n} ${n === 1 ? "நாள்" : "நாட்கள்"}`,

    explainTitle: "“புரிந்தது” என்று சொல்வதும், உண்மையில் புரிவதும் ஒன்றல்ல.", headline: "வீட்டிலிருந்தே உங்கள் டாக்டரிடம் கேளுங்கள், உங்கள் மொழியில்.",
    explainIntro: "கிளினிக் ஊழியர்களுக்கு. Samjhe? ஒவ்வொரு மருந்தையும் குரலில் விளக்கி, அதையே நோயாளியைத் திரும்பச் சொல்லச் சொல்லும். எது விடுபட்டது என்று உங்களுக்குத் தெரியும்.", three: ["கிளினிக் உங்களுக்கு ஒரு இணைப்பை அனுப்பும்.", "அதைத் திறந்து, உங்கள் மொழியில் பேசிக் கேளுங்கள். 10 மொழிகள் உள்ளன.", "உங்கள் டாக்டர் பதில் சொல்வார். அவர் வேலையாக இருந்தால், வேறு டாக்டர்."],
    photo: "மருந்துச் சீட்டைப் படம் எடுங்கள்",
    type: "டைப் செய்யுங்கள்",
    privacy: "முதலில் நோயாளியின் பெயரையும் போன் எண்ணையும் மறைத்துவிடுங்கள். படத்தை Sarvam AI படிக்கிறது. இந்த ஆப் படத்தைச் சேமிக்காது.",
    choosePhoto: "சீட்டின் படத்தைத் தேர்ந்தெடுங்கள்",
    useSample: "மாதிரிச் சீட்டைப் பயன்படுத்துங்கள்",
    how: "இது எப்படி வேலை செய்கிறது என்று பாருங்கள்", demoTitle: "அவர் கேட்கிறார். டாக்டர் பதில் சொல்கிறார். அவர் திரும்பச் சொல்கிறார்.",
    paperSays: "லக்ஷ்மி அம்மாவின் தாள்களில் உள்ளது (கற்பனை)", patientName: "லக்ஷ்மி அம்மா", appName: "அவரது டாக்டர்", hearIt: "கேளுங்கள்",
    // The recordings in static/voices say exactly these lines.
    demo: ["டாக்டர், என் முழங்கால்கள் வலிக்கின்றன. என்னிடம் ஐப்யூபுரூஃபன் மாத்திரை இருக்கிறது. அதைப் போடலாமா?", "உங்கள் அறிக்கைகளைப் பார்த்தேன். ஐப்யூபுரூஃபன் போடாதீர்கள், அது உங்கள் சிறுநீரகங்களுக்குத் தீங்கு செய்யலாம். அதற்குப் பதிலாக, சாப்பாட்டுக்குப் பிறகு ஒரு பாராசிட்டமால் மாத்திரை போடுங்கள்.", "ஐப்யூபுரூஃபன் போட மாட்டேன். சாப்பாட்டுக்குப் பிறகு ஒரு பாராசிட்டமால் மாத்திரை போடுவேன்."],
    tryNowButton: "இப்போதே முயலுங்கள்", docSettings: "அமைப்புகள்", docOthers: "மற்ற கேள்விகள்", tryMore: "மேலும் நோயாளிகள், டாக்டர்கள்",
    tryIt: "கற்பனை நோயாளியுடன் முயற்சி செய்யுங்கள்",
    footer: "குரல் AI உடையது. பதில்கள் டாக்டர்களுடையவை. Samjhe? தானாக ஒருபோதும் மருத்துவ ஆலோசனை தராது.", call112: "அவசரம் என்றால் 112ஐ அழையுங்கள்.",
    menuHow: "எப்படி வேலை செய்கிறது", menuPatients: "நோயாளிகளுக்கு", menuDoctors: "டாக்டர்களுக்கு", footDoctors: "டாக்டர்கள், கிளினிக்குகளுக்கு", footMine: "என் பக்கத்தைத் திறங்கள்", footCheck: "டாக்டரை எப்படிச் சரிபார்க்கிறோம்", footExplain: "மருந்துச் சீட்டை விளக்குங்கள்", footAbout: "Samjhe? பற்றி", footFilm: "படத்தைப் பாருங்கள்", footCode: "கோடைப் பாருங்கள்", footMade: "சர்வம் ஆண்டு இறுதி ஹேக்கத்தானுக்காக உருவாக்கப்பட்டது. இன்னும் எந்த உண்மையான கிளினிக்கும் இதைப் பயன்படுத்தவில்லை.",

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
    openingAsk: "உங்கள் டாக்டரைத் தேடுகிறோம்…", openingDoctor: "நோயாளிகளின் கேள்விகளைப் பெறுகிறோம்…", openingClinic: "நோயாளிகளின் பட்டியலைப் பெறுகிறோம்…", openingFamily: "அழைக்க வேண்டுமா என்று பார்க்கிறோம்…", openingSlow: "இன்டர்நெட் மெதுவாக உள்ளது. இன்னும் முயல்கிறோம்…",
    showMore: (n) => `மேலும் காட்டு (${n})`, clinicFind: "பெயர், நோய் அல்லது தொலைபேசி எண்ணால் தேடுங்கள்", clinicNobody: (words) => `“${words}” என்று எந்த நோயாளியும் இல்லை.`,
    offline: "இன்டர்நெட் இல்லை. இணைத்துவிட்டு மீண்டும் முயற்சி செய்யுங்கள்.",
    lost: "தொடர்பு துண்டிக்கப்பட்டது. உங்கள் இன்டர்நெட்டைப் பார்த்துவிட்டு மீண்டும் முயலுங்கள்.",
    unknown: "ஏதோ தவறு நடந்தது. மீண்டும் முயற்சி செய்யுங்கள்.",
    noVoice: "குரல் வேலை செய்யவில்லை, அதனால் நோயாளிக்கு நீங்களே படித்துக் காட்டுங்கள்.",
    mic: {
      NotAllowedError: "மைக் தடுக்கப்பட்டுள்ளது. பிரவுசர் அமைப்பில் இந்தத் தளத்துக்கு மைக்கை அனுமதியுங்கள், அல்லது கீழே பதிலை டைப் செய்யுங்கள்.",
      NotFoundError: "மைக் கிடைக்கவில்லை. மைக்கை இணையுங்கள், அல்லது கீழே பதிலை டைப் செய்யுங்கள்.",
      NotReadableError: "வேறொரு ஆப் மைக்கைப் பயன்படுத்துகிறது. அதை மூடுங்கள், அல்லது கீழே பதிலை டைப் செய்யுங்கள்.",
      other: "இந்தப் பிரவுசரில் பதிவு செய்ய முடியாது. கீழே பதிலை டைப் செய்யுங்கள்.",
    },
    errors: {
      not_checked: "உங்கள் பதிவு இன்னும் சரிபார்க்கப்படவில்லை.", stopped: "இந்த டாக்டரின் பக்கம் மூடப்பட்டது. உங்கள் கிளினிக்கில் Samjhe? நடத்துபவரிடம் கேளுங்கள்.", away: "இந்த டாக்டர் இனி இங்கே பதில் சொல்ல மாட்டார். உங்கள் கிளினிக்கை அழையுங்கள்.", no_doctor: "இந்த டாக்டர் இப்போது பட்டியலில் இல்லை.", joins: "சேர நிறைய பேர் கேட்டுள்ளனர். நாளை மீண்டும் முயலுங்கள்.", both: "முதலில் இரண்டையும் சரிபார்த்து, பிறகு இரண்டிலும் குறியிடுங்கள்.", let_in: "இந்த டாக்டர் ஏற்கனவே அனுமதிக்கப்பட்டார். அதற்குப் பதில் அவர் பக்கத்தை மூடுங்கள்.",
      taken: "வேறு டாக்டர் ஏற்கனவே இதற்குப் பதில் சொல்கிறார்.",
      agree: "நோயாளியின் பெயரை எழுதி, சம்மதமா என்று கேளுங்கள்.", patient: "இந்த நோயாளி இப்போது இங்கே இல்லை.", voice_sound: "இந்தப் பதிவைப் பயன்படுத்த முடியவில்லை. மீண்டும் பதிவு செய்யுங்கள்.", voice_short: "அது மிகவும் சிறியது. முழுவதையும் வாசியுங்கள்.", voice_words: "அந்த வார்த்தைகள் கேட்கவில்லை. எழுதியுள்ளபடியே சத்தமாக வாசியுங்கள்.", voice_none: "உங்கள் குரல் பதிவு இங்கே இல்லை. முதலில் பதிவு செய்யுங்கள்.", big_report: "ஒரு கோப்பு 5 MB-ஐ விடப் பெரியது. அதைப் படம் எடுங்கள்.", many_reports: "ஒரு நோயாளிக்கு அதிகபட்சம் 12 கோப்புகள்.", no_space: "அறிக்கைகளுக்கு இடமில்லை. தேவையற்ற நோயாளிகளை நீக்குங்கள்.", store: "சேமித்த தகவல் இப்போது திறக்கவில்லை. ஒரு நிமிடம் கழித்து முயலுங்கள்.", alerts: "இந்த உலாவியில் அறிவிப்புகள் வராது. Chrome அல்லது iPhone-ல் Safari பயன்படுத்துங்கள்.", phones: "ஏற்கனவே 5 சாதனங்களில் அறிவிப்புகள் உள்ளன. முதலில் ஒன்றை நிறுத்துங்கள்.", mail_failed: "முதல் மின்னஞ்சலை அனுப்ப முடியவில்லை. முகவரியைப் பார்த்து மீண்டும் முயலுங்கள்.", mail_demo: "மாதிரிப் பக்கம் மின்னஞ்சல் அனுப்பாது.", alerts_failed: "முதல் அறிவிப்பு வரவில்லை. மீண்டும் முயலுங்கள்.",
      pass: "இந்த இணைப்பு வேலை செய்யவில்லை. புதியதைக் கேளுங்கள்.", gone: "இந்தக் கேள்வி இப்போது இங்கே இல்லை. மீண்டும் கேளுங்கள்.", again: "வேறொருவர் இதை இப்போதுதான் மாற்றினார். மீண்டும் முயலுங்கள்.", done: "இந்தக் கேள்வி முடிந்தது.", nothing: "எதுவும் கேட்கவில்லை. மீண்டும் சொல்லுங்கள்.", full: "நிறைய கேள்விகள் காத்திருக்கின்றன. அதற்குப் பதிலாக டாக்டரை அழையுங்கள்.", translate: "இதை மொழிபெயர்க்க முடியவில்லை. வேறு வார்த்தைகளில் சொல்லுங்கள்.",
      today: "இன்றைய இலவச வரம்பு முடிந்துவிட்டது. இரவு 12 மணிக்கு (இந்திய நேரம்) மீண்டும் தொடங்கும்.",
      visitor: "இந்த இணைப்புக்கான இந்த மணிநேர வரம்பு முடிந்துவிட்டது. அடுத்த மணிநேரத்தில் மீண்டும் முயற்சி செய்யுங்கள்.",
      file: "இந்தக் கோப்பு அல்லது பதிவு வேலை செய்யவில்லை. வேறொன்றை முயற்சி செய்யுங்கள்.", key: "Sarvam API key சரியாக இல்லை. .env கோப்பில் SARVAM_API_KEY பாருங்கள்.",
      credits: "Sarvam கிரெடிட்கள் தீர்ந்துவிட்டன. இங்கே எதுவும் அழியவில்லை. கிரெடிட்களைச் சேர்த்து மீண்டும் முயற்சி செய்யுங்கள்.", model: "இந்தக் குரல் இந்தக் கணக்கில் வேலை செய்யாது. .env கோப்பில் TTS_MODEL பாருங்கள்.",
      busy: "இப்போது பலர் பயன்படுத்துகிறார்கள். பத்து வினாடிகள் பொறுத்து மீண்டும் முயற்சி செய்யுங்கள்.", unreachable: "Sarvamஐ அடைய முடியவில்லை. இன்டர்நெட்டைப் பார்த்து மீண்டும் முயற்சி செய்யுங்கள்.",
      down: "Sarvamஇல் இப்போது சிக்கல் உள்ளது. சிறிது நேரம் கழித்து மீண்டும் முயற்சி செய்யுங்கள்.", answer: "அந்தப் பதில் புரியவில்லை. மீண்டும் முயற்சி செய்யுங்கள்.",
      slow: "படிக்க ஒரு நிமிடத்துக்கு மேல் ஆனதால் நிறுத்திவிட்டோம். மீண்டும் முயற்சி செய்யுங்கள், அல்லது டைப் செய்யுங்கள்.", garbled: "குரலில் ஒரு எண் அல்லது நேரம் தெளிவாக வரவில்லை, அதனால் நிறுத்திவிட்டோம். கிளினிக்கை அழையுங்கள்.", blurry: "படத்தில் எழுத்துகள் தெளிவாக இல்லை. நல்ல வெளிச்சத்தில், காகிதத்தைச் சமமாக வைத்து மீண்டும் எடுங்கள், அல்லது டைப் செய்யுங்கள்.",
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
    listen: "கேளுங்கள்", stopVoice: "குரலை நிறுத்துங்கள்", gettingVoice: "குரல் வருகிறது…",
    dueNow: { morning: "காலை மருந்துகள்", afternoon: "மதிய மருந்துகள்", evening: "மாலை மருந்துகள்", night: "இரவு மருந்துகள்" },
    told: (names) => `${names}: உங்களுக்கு நேரில் விளக்கியபடியே எடுத்துக்கொள்ளுங்கள்.`, ifUnsure: "சந்தேகம் இருந்தால், டாக்டரிடம் அல்லது மருந்தாளரிடம் கேளுங்கள்.",
    reminders: "நினைவூட்டல்", chooseTimes: "சீட்டில் கடிகார நேரம் இல்லை. உங்களுக்கு வசதியான நேரத்தைத் தேர்ந்தெடுங்கள்.",
    openEnded: (names, days) => `${names} எத்தனை நாள் என்று சீட்டில் இல்லை. ${days} நாட்களுக்குப் பிறகு நினைவூட்டல் நின்றுவிடும். மருந்தை நிறுத்த வேண்டும் என்று அர்த்தமில்லை.`,
    addCalendar: "இந்த போனின் காலண்டரில் சேருங்கள்", calendarAdded: "உங்கள் காலண்டர் திறக்க வேண்டும். “Add All” அழுத்துங்கள், பிறகு முதல் நேரம் அங்கே இருக்கிறதா என்று பாருங்கள். டவுன்லோட் தெரிந்தால், அதை அழுத்தித் திறங்கள்.",
    googleSteps: "ஒவ்வொன்றையும் அழுத்துங்கள், Google Calendar திறக்கும். அங்கே அறிவிப்பை “At time of event” என வைத்து, Save அழுத்துங்கள்.",
    sendPage: "இந்தப் பக்கத்தை வேறு போனுக்கு அனுப்புங்கள்", linkCopied: "லிங்க் காப்பி ஆனது. மெசேஜில் பேஸ்ட் செய்யுங்கள்.", linkPrivate: "லிங்க் உள்ள யாரும் இந்த மருந்துகளைப் பார்க்கலாம்.",
    tapToHear: "கேட்க இந்த லிங்கைத் திறங்கள்:", needTime: "ஒவ்வொன்றுக்கும் நேரத்தைத் தேர்ந்தெடுங்கள்.",
    badLink: "இந்த லிங்க் முழுமையாக இல்லை. அனுப்பியவரிடம் மீண்டும் அனுப்பச் சொல்லுங்கள்.",

    // Asking the doctor. The patient reads and hears these.
    tryDemo: "டெமோ: இந்த நோயாளிகளும் டாக்டர்களும் உண்மையானவர்கள் அல்ல", practiceName: "டெமோ டாக்டர்", practiceInside: "டெமோ டாக்டர்", notReal: "தளத்தைப் பார்க்க மட்டுமே. உண்மையான டாக்டர் இல்லை.", registration: (n) => `பதிவு எண் ${n}`,
    askDoctor: (name) => `${name} அவர்களிடம் கேளுங்கள்`, askIn: "நீங்கள் பேசும், கேட்கும் மொழி", askWhat: "நீங்கள் என்ன கேட்க விரும்புகிறீர்கள்?", askPress: "பட்டனை அழுத்திப் பேசுங்கள்", askListening: "கேட்கிறேன். முடிந்ததும் பட்டனை அழுத்துங்கள்",
    askKept: "டாக்டர் உங்கள் வார்த்தைகளைத் தங்கள் மொழியில், உங்கள் காகிதங்களுடன் படிப்பார். உங்கள் கேள்வி அதிகபட்சம் 30 நாட்கள் வைக்கப்படும்.", askUrgent: "அவசரம் என்றால் இங்கே காத்திருக்க வேண்டாம். 112-ஐ அழையுங்கள்.", askTurnOff: "நிறுத்துங்கள், அனுப்ப வேண்டாம்",
    askSending: "அனுப்புகிறோம்…", askSent: (name) => `${name} அவர்களுக்கு அனுப்பினோம்`, askHere: "டாக்டரிடம் இந்தத் தளம் இப்போது திறந்திருக்கிறது. பதில் இங்கேயே தெரியும்.", askAway: "டாக்டரிடம் இந்தத் தளம் இப்போது திறந்திருக்கவில்லை. திறக்கும்போது உங்கள் கேள்வி தெரியும். காத்திருக்க முடியாவிட்டால் அவரை அழையுங்கள்.",
    askAnswered: (name) => `${name} பதில் வந்தது`, askHear: "பதிலைக் கேளுங்கள்", askBack: "டாக்டர் என்ன சொன்னார் என்று இப்போது உங்கள் வார்த்தைகளில் சொல்லுங்கள்", askChecking: "நீங்கள் சொன்னதை டாக்டர் பார்க்கிறார்",
    askDone: "நீங்கள் சரியாகப் புரிந்துகொண்டீர்கள் என்று டாக்டர் சொல்கிறார்", askAnother: "வேறு ஏதாவது கேளுங்கள்", askMore: "எனக்குப் புரியவில்லை", close: "மூடுங்கள்", typeInstead: "எழுதிச் சொல்லுங்கள்", typeHint: "ஆங்கில எழுத்துகளிலும் எழுதலாம். உதாரணம்: “paaloda saapidalama?”",

    // The doctor's page.
    tryDoctor: "டாக்டர் பக்கத்தைப் பாருங்கள்", doctorAnswered: "அவர்களின் கேள்விக்கு டாக்டர் பதில் சொல்லிவிட்டார்.", askedWaiting: "அவர்களின் கேள்விக்கு டாக்டர் இன்னும் பதில் சொல்லவில்லை.",
    docTitle: "உங்கள் நோயாளிகளின் கேள்விகள்", docInvited: "டாக்டர்கள், கிளினிக்குகளுக்கு", docWhy: "ஒவ்வொரு டாக்டரின் பக்கமும் திறக்கும் முன் ஒருவர் அவரைச் சரிபார்க்கிறார். மருத்துவப் பதிவேட்டில் பதிவு எண்ணைப் பார்த்து, பிறகு கிளினிக்கை அழைக்கிறார். இன்னும் எந்த உண்மையான கிளினிக்கும் இந்தத் தளத்தைப் பயன்படுத்தவில்லை.", docPractice: "டெமோ டாக்டராகப் பாருங்கள்", docPracticeClinic: "டெமோ கிளினிக்காகப் பாருங்கள்",
    docNone: "இன்னும் கேள்விகள் இல்லை. அவை இங்கே தானாகவே தெரியும்.", docWaiting: (n) => (n === 1 ? "1 கேள்வி உள்ளது" : `${n} கேள்விகள் உள்ளன`),
    docWords: (language) => `அவர்களின் வார்த்தைகள், ${language}`, docUntranslated: "இதை மொழிபெயர்க்க முடியவில்லை. இவை நோயாளியின் சொந்த வார்த்தைகள்.", docLost: "மொழிபெயர்ப்பில் ஒரு எண், நேரம், “முன்” அல்லது “பின்” விடுபட்டிருக்கலாம். உறுதியாகத் தெரியாவிட்டால், நோயாளியிடம் மீண்டும் கேளுங்கள்.",
    docSpeak: "பேசிப் பதில் சொல்லுங்கள்", docStop: "முடிந்தது", docCheck: "மொழிபெயர்ப்பைப் பாருங்கள்", docWorking: "மொழிபெயர்க்கிறோம்…",
    docChecker: "இதை இரண்டாவது AI மொழிபெயர்த்தது. அது உங்கள் பதிலைப் பார்க்கவில்லை.", voiceTitle: "உங்கள் சொந்தக் குரலில் பதில் சொல்லுங்கள்", voiceWhy: "இப்போது நோயாளிகள் உங்கள் பதில்களைக் கணினிக் குரலில் கேட்கிறார்கள். நீங்கள் விரும்பினால், அது உங்கள் குரல் போல, நோயாளியின் மொழியில் ஒலிக்கும். பேசுவது கணினி என்று ஒவ்வொரு முறையும் சொல்லப்படும்.", voiceRead: "அமைதியான இடத்தில் இதைச் சத்தமாக வாசியுங்கள்:", voiceRecord: "என் குரலைப் பதிவு செய்யுங்கள்", voiceAgain: "மீண்டும் பதிவு செய்யுங்கள்", voiceListen: "இந்த மொழிகளில் உங்கள் குரலைக் கேளுங்கள்:", voiceUse: "நோயாளிகளுக்கு என் குரலைப் பயன்படுத்துங்கள்", voiceDelete: "என் குரலை நீக்குங்கள்", voiceReady: "பதிவானது. நோயாளிகளுக்கு இது இன்னும் கேட்காது.", voiceOn: "இயங்குகிறது. நோயாளிகள் உங்கள் பதில்களை உங்கள் குரலில் கேட்கிறார்கள்.", voiceGone: "உங்கள் குரல் நீக்கப்பட்டது.", voiceKept: "இந்தச் சிறிய பதிவு இங்கே பாதுகாப்பாக, அதிகபட்சம் ஒரு வருடம் இருக்கும். எப்போது வேண்டுமானாலும் நீக்கலாம்.", docFixed: (wrote, heard) => `மருந்தின் பெயர் காகிதங்களில் உள்ளபடி எழுதப்பட்டது: ${wrote}. மைக் கேட்டது: ${heard}.`,
    docYou: "உங்கள் பதில்", docTheyHear: (language) => `நோயாளி இதைக் கேட்பார், ${language}`, docMeans: "உங்கள் மொழியில் இதன் பொருள்", docUnsure: "இந்த மொழிபெயர்ப்பு தவறாக இருக்கலாம். உறுதியாகத் தெரியாவிட்டால், வேறு வார்த்தைகளில் மீண்டும் சொல்லச் சொல்லுங்கள்.", docMeaning: "அர்த்தம் மாறியிருக்கலாம். “வேண்டாம்” அல்லது “இல்லை” விடுபட்டிருக்கலாம், அல்லது தலைகீழாக மாறியிருக்கலாம். அனுப்பும் முன் இரண்டையும் ஒப்பிடுங்கள்.", docUnchecked: "இந்த முறை அர்த்தத்தைச் சரிபார்க்க முடியவில்லை. அனுப்பும் முன் இரண்டையும் கவனமாக ஒப்பிடுங்கள்.", docDiffers: "ஒரு எண், நேரம், அல்லது “முன்”, “பின்” மாறியிருக்கலாம். அனுப்பும் முன் இரண்டையும் ஒப்பிடுங்கள்.",
    docSendAnswer: "நோயாளிக்கு அனுப்புங்கள்", docChange: "மாற்றுங்கள்", docSentWaiting: "அனுப்பினோம். இப்போது நோயாளி தன் வார்த்தைகளில் சொல்வார்.", docUnderstood: "நோயாளி இப்படிப் புரிந்துகொண்டார்",
    docBack: "பின்செல்", docRight: "ஆம், இது சரி", docAgain: "மீண்டும் விளக்குங்கள்", docDone: "சரியாகப் புரிந்தது",
    askAlerted: "டாக்டரின் போனுக்கு அறிவிப்பு அனுப்பினோம். பதில் இங்கேயே தெரியும்.", forPatient: (name) => `${name} அவர்களுக்காக`, askEarlier: "நீங்கள் முன்பு கேட்டவை", askTitle: "உங்கள் டாக்டரிடம் கேளுங்கள்",

    // The assistant's page.
    clinicTitle: "நோயாளியைச் சேருங்கள்", clinicInvited: "இந்தப் பக்கம் டாக்டரின் உதவியாளருக்கு", clinicWhy: "டாக்டரின் பக்கம் உதவியாளருக்கு ஒரு தனிப்பட்ட இணைப்பைத் தரும். உங்களிடம் இருந்தால் அதைத் திறங்கள்.",
    clinicOnlyMadeUp: "டெமோ கிளினிக்: கற்பனை விவரங்கள் மட்டும். ஒரு நாளில் அனைத்தும் நீக்கப்படும்.",
    clinicName: "நோயாளியின் பெயர்", clinicNote: "டாக்டர் நினைவில் வைக்க வேண்டியது", clinicNoteHint: "வயது, நோய், ஒவ்வாமை, கர்ப்பம்", clinicLanguage: "நோயாளி எந்த மொழி பேசுகிறார்?",
    clinicFiles: "மருந்துச் சீட்டும் அறிக்கைகளும்", clinicPhoto: "காகிதங்களைப் படம் எடுங்கள்", clinicChoose: "கோப்புகளைத் தேர்ந்தெடுங்கள்", clinicPicked: (n) => `${n} கோப்பு தயார்`, clinicDrop: "இந்தக் கோப்பை நீக்குங்கள்",
    clinicAgreed: "கிளினிக் இந்தக் காகிதங்களை 30 நாட்கள் இங்கே வைத்திருக்கவும், Sarvam AI கேள்விகளை மொழிபெயர்க்கவும், காகிதங்களில் உள்ள மருந்துப் பெயர்களைப் படிக்கவும் நோயாளி சம்மதித்தார்.", clinicSave: "சேமித்து இணைப்பை உருவாக்குங்கள்", clinicSaving: "சேமிக்கிறோம்…",
    clinicReady: (name) => `${name} அவர்களின் இணைப்பு தயார்`, clinicReadyAbout: "இதை நோயாளிக்கு அல்லது குடும்பத்தில் ஒருவருக்கு அனுப்புங்கள். அவர்கள் திறந்து கேட்பார்கள். டாக்டர் கேள்வியுடன் இந்தக் காகிதங்களையும் பார்ப்பார்.",
    clinicSend: "இணைப்பை அனுப்புங்கள்", clinicOpen: "நோயாளி பக்கத்தைத் திறங்கள்", clinicExplain: "இப்போது மருந்துகளை விளக்குங்கள்",
    clinicPatients: "நோயாளிகள்", back: "பின்செல்", goOn: "அடுத்து", clinicSetup: "இன்னும் செய்ய வேண்டியவை: அறிவிப்புகள், கிளினிக் எண்", clinicNone: "இன்னும் நோயாளிகள் இல்லை. ஒருவரைச் சேர்த்த பிறகு, அவரின் இணைப்பை இங்கிருந்து அனுப்புங்கள்.", clinicReports: (n) => (n ? `${n} கோப்பு` : "காகிதங்கள் இல்லை"), clinicDays: (n) => `${n} நாளில் நீக்கப்படும்`,
    clinicMore: "காகிதங்களைச் சேருங்கள்", clinicRemove: "நீக்குங்கள்", clinicSure: (name) => `${name} அவர்களை நீக்கவா?`, clinicSureText: "அவர்களின் காகிதங்கள், கேள்விகள், பதில்கள் நீக்கப்படும், இணைப்பும் வேலை செய்யாது. திரும்பப் பெற முடியாது.",
    clinicNeedName: "நோயாளியின் பெயரை எழுதுங்கள்.", clinicNeedAgreed: "முதலில் நோயாளியிடம் கேட்டு, பிறகு இதைக் குறியிடுங்கள்.",

    // Reports and alerts on the doctor's page.
    docPapers: "அவர்களின் காகிதங்கள்", docNoPapers: "கிளினிக் காகிதங்களைச் சேர்க்கவில்லை.", docBefore: "முன்பு கேட்டது", docPdf: "PDF கோப்பு", docBig: "புதிய தாவலில் திறங்கள்",
    docAssistant: "உங்கள் உதவியாளரின் பக்கம்", docAssistantAbout: "உதவியாளர் அங்கே நோயாளிகளையும் காகிதங்களையும் சேர்ப்பார். அவர்கள் பக்கத்தில் கேள்விகளும் பதில்களும் தெரியாது.", docAssistantOpen: "திறங்கள்", docAssistantSend: "இணைப்பை அனுப்புங்கள்",
    docTry: "நோயாளியின் பக்கத்தைப் பாருங்கள்", docTryAbout: "கற்பனை நோயாளியாக ஏதாவது கேளுங்கள், இங்கே பதில் சொல்லுங்கள்.",
    alertsHead: "நோயாளி கேட்டால் உடனே தெரிந்துகொள்ளுங்கள்", alertsAsk: "இந்தச் சாதனத்தில் அறிவியுங்கள்", alertsWhy: "நோயாளி கேட்கும்போது, பக்கம் மூடியிருந்தாலும், இங்கே அறிவிப்பு வரும். அதில் பெயரோ கேள்வியோ தெரியாது.", alertsOn: "இங்கே அறிவிப்புகள் இயங்குகின்றன.", alertsOff: "அறிவிப்புகளை நிறுத்துங்கள்",
    alertsBlocked: "இந்தத் தளத்தின் அறிவிப்புகள் தடுக்கப்பட்டுள்ளன. உலாவி அமைப்புகளில் அனுமதித்து மீண்டும் முயலுங்கள்.", alertsIphone: "iPhone-ல் முதலில் Share, பிறகு “Add to Home Screen” அழுத்துங்கள். அங்கிருந்து Samjhe? திறந்து அறிவிப்புகளை இயக்குங்கள்.", alertsNo: "இந்த உலாவியில் அறிவிப்புகள் வராது. Chrome அல்லது iPhone-ல் Safari பயன்படுத்துங்கள்.",
    pasteLink: "அல்லது உங்கள் தனிப்பட்ட இணைப்பை இங்கே ஒட்டுங்கள்", pasteOpen: "திறங்கள்",

    // The front page and the page that shows both sides.
    demoNote: "71 வயது. சர்க்கரை நோய். சிறுநீரகங்கள் பலவீனமாக உள்ளன.", forDoctors: "டாக்டர்கள், கிளினிக்குகளுக்கு",
    explainLink: "கிளினிக்கில் மருந்துச் சீட்டை விளக்குங்கள்", explainBack: "முதல் பக்கத்துக்குச் செல்லுங்கள்",
    tryBothTitle: "இரு பக்கமும் முயலுங்கள்: நோயாளி, டாக்டர்", tryBothWait: "கற்பனை கிளினிக் தயாராகிறது…",
    tryPatient: "நோயாளி", tryFirst: "டாக்டர்", trySecond: "இரண்டாவது டாக்டர்", tryClinic: "கிளினிக்", trySides: "யாருடைய திரை",

    // Guides for people who see the site for the first time.
    flowTitle: "பதில் கிடைக்கும் வரை கேள்வி நிற்காது", flowAi: "ஒவ்வொரு பதிலும் டாக்டருடையது. AI எழுதுகிறது, மொழிபெயர்க்கிறது, பேசுகிறது, அவ்வளவுதான்.",
    flow: [
      ["கிளினிக் அவருக்கு ஒரு இணைப்பை அனுப்புகிறது", "கணக்கு வேண்டாம், கடவுச்சொல் வேண்டாம். அடுத்த கேள்விக்கும் இணைப்பு அவர் போனிலேயே இருக்கும்."],
      ["கேள்வி முதலில் அவரது சொந்த டாக்டருக்குச் செல்கிறது", "டாக்டருக்கு அறிவிப்பு வருகிறது. கேள்வியைத் தன் மொழியில் படித்து, பக்கத்தில் அறிக்கைகளைப் பார்க்கிறார்."],
      ["அவர் வேலையாக இருந்தால், அதே கிளினிக்கின் வேறு டாக்டரைக் கேட்கிறோம்", "அதே துறை டாக்டர் மட்டும்: இதயக் கேள்வி இதய டாக்டருக்கே செல்லும். டாக்டர் ஒரு பொத்தானால் கேள்வியை அனுப்புகிறார். எதுவும் செய்யாவிட்டால், சில நிமிடங்களில் அது தானாகவே செல்லும்."],
      ["அங்கும் யாரும் இல்லாவிட்டால், கிளினிக்குக்கு வெளியே உள்ள டாக்டரைக் கேட்கிறோம்", "இங்கும் அதே துறை, சரிபார்க்கப்பட்ட டாக்டர்கள் மட்டும், அதுவும் அவர் ஒப்புக்கொண்டால் மட்டும். ஏற்கும் வரை அவரைப் பற்றி எதுவும் தெரியாது."],
      ["அப்போதும் யாரும் இல்லாவிட்டால், அழைக்கும்படி கிளினிக்குக்குச் சொல்கிறோம்", "அவர் விரும்பினால் குடும்பத்தினருக்கும் சொல்கிறோம். கிளினிக்கை அழைக்கும் ஒரு பெரிய பொத்தான் அவருக்குத் தெரியும்."],
    ],
    demoHears: "அவர் தன் மொழியில் கேட்கிறார்:",
    docGets: [
      "நோயாளிகள் தங்கள் மொழியில் பேசிக் கேட்கிறார்கள்.",
      "நீங்கள் அதை உங்கள் மொழியில் படித்து, பேசியோ எழுதியோ பதில் சொல்கிறீர்கள்.",
      "நீங்கள் வேலையாக இருந்தால் வேறு டாக்டரைக் கேட்கலாம்.",
    ],
    // What visitors can use instead of inventing something: an answer, and saying it back right or wrong.
    docExample: "உங்கள் அறிக்கைகளைப் பார்த்தேன். ஐப்யூபுரூஃபன் போடாதீர்கள், அது உங்கள் சிறுநீரகங்களுக்குத் தீங்கு செய்யலாம். அதற்குப் பதிலாக, சாப்பாட்டுக்குப் பிறகு ஒரு பாராசிட்டமால் மாத்திரை போடுங்கள்.", docUseExample: "மாதிரி பதிலைப் பயன்படுத்துங்கள்",
    askRight: "ஐப்யூபுரூஃபன் போட மாட்டேன். சாப்பாட்டுக்குப் பிறகு ஒரு பாராசிட்டமால் மாத்திரை போடுவேன்.", askUseReply: "மாதிரிச் சொற்களைப் பயன்படுத்துங்கள்",
    askWrong: "சாப்பாட்டுக்குப் பிறகு ஐப்யூபுரூஃபன் போடலாம்.",
    trySteps: ["கேளுங்கள்", "பதில் சொல்லுங்கள்", "திரும்பச் சொல்லுங்கள்", "உறுதி செய்யுங்கள்"],
    tryOpen: (name) => `“${name}” திறக்கவும்.`,
    tryNow: {
      say: (name) => `நீங்கள் ${name}. நோயாளியின் திரையில் “${t("askUseExample")}”, பிறகு “${t("send")}” தொடுங்கள்.`,
      own: (name) => `இப்போது நீங்கள் டாக்டர். ${name} கேட்ட கேள்விக்குப் பதில் சொல்லுங்கள்: “${t("docUseExample")}” தொடுங்கள், அல்லது உங்கள் பதிலை எழுதுங்கள். பிறகு “${t("docCheck")}” தொட்டு அனுப்புங்கள். அல்லது “${t("docBusy")}” தொடுங்கள்.`,
      looking: () => `முதல் டாக்டர் வேலையாக இருக்கிறார். “${t("docAccept")}” தொடுங்கள். அதற்கு முன் இரண்டாவது டாக்டருக்குப் பெயரோ கேள்வியோ தெரியாது.`,
      taken: () => `இப்போது நீங்கள் இரண்டாவது டாக்டர், கேள்வியும் அறிக்கைகளும் திறந்துள்ளன. “${t("docUseExample")}”, பிறகு “${t("docCheck")}” தொட்டு அனுப்புங்கள்.`,
      nobody: () => "எந்த டாக்டரும் ஓய்வாக இல்லை, அதனால் கிளினிக் நோயாளியை அழைக்க வேண்டும். கிளினிக்குக்கு இது மட்டும் தெரியும், கேள்வி ஒருபோதும் தெரியாது. டாக்டர் இன்னும் பதில் சொல்லலாம்.",
      called: () => `கிளினிக் அழைத்துவிட்டது. கேள்வி திறந்தே இருக்கும், அதனால் டாக்டர் இன்னும் பதில் சொல்லலாம். மீண்டும் தொடங்க நோயாளியின் திரையில் “${t("askAnother")}” தொடுங்கள்.`,
      answered: () => `நோயாளி பதிலைக் கேட்டு, திரும்பச் சொல்கிறார். “${t("askUseReply")}”, பிறகு “${t("send")}” தொடுங்கள். டாக்டர் தவறை எப்படிப் பிடிக்கிறார் என்று காட்ட, முதல் மாதிரியில் வேண்டுமென்றே ஒரு தவறு உள்ளது.`,
      said_back: (name) => `${name} அவர்களுக்கு என்ன புரிந்தது என்று டாக்டர் படிக்கிறார். தவறாக இருந்தால் “${t("docAgain")}” தொடுங்கள். சரியாக இருந்தால் “${t("docRight")}” தொடுங்கள்.`,
      again: () => `இன்னும் எளிய சொற்களில் மீண்டும் விளக்குங்கள். பிறகு “${t("docCheck")}” தொட்டு அனுப்புங்கள்.`,
      helped: () => `இரண்டாவது டாக்டரின் வேலை முடிந்தது. யார் பதில் சொன்னார், என்ன சொன்னார் என்று முதல் டாக்டர் இப்போது படிக்கலாம். “${t("seen")}” தொடுங்கள். கீழே “${t("recordTitle")}” ஒவ்வொரு படியையும் நேரத்துடன் காட்டுகிறது.`,
      understood: () => `முடிந்தது. நோயாளி புரிந்துகொண்டது டாக்டருக்குத் தெரியும். டாக்டர் வேலையாக இருந்தால் என்ன நடக்கும் என்று பார்க்க “${t("askAnother")}” தொட்டு, மீண்டும் கேட்டு, டாக்டராக “${t("docBusy")}” தொடுங்கள்.`,
    },

    // When the doctor is busy.
    justNow: "இப்போதுதான்",
    practiceSecond: "இரண்டாவது டெமோ டாக்டர்", practiceSecondInside: "இரண்டாவது டெமோ டாக்டர்", askExample: "டாக்டர், என் முழங்கால்கள் வலிக்கின்றன. என்னிடம் ஐப்யூபுரூஃபன் மாத்திரை இருக்கிறது. அதைப் போடலாமா?", askUseExample: "மாதிரிக் கேள்வியைப் பயன்படுத்துங்கள்",
    askLooking: "உங்கள் டாக்டர் வேலையாக இருக்கிறார். இப்போது வேறு டாக்டர்களைக் கேட்கிறோம்.", askTaken: (own, other) => `${own} வேலையாக இருக்கிறார். ${other} உங்களுக்குப் பதில் சொல்கிறார்.`, askNobodyTitle: "இப்போது எந்த டாக்டரும் ஓய்வாக இல்லை",
    askNobody: (told) => `${{ "clinic,family": "உங்களை அழைக்கும்படி உங்கள் கிளினிக்கிடமும் வீட்டில் இருப்பவர்களிடமும் சொல்லியிருக்கிறோம்.", clinic: "உங்களை அழைக்கும்படி உங்கள் கிளினிக்கிடம் சொல்லியிருக்கிறோம்.", family: "உங்களை அழைக்கும்படி வீட்டில் இருப்பவர்களிடம் சொல்லியிருக்கிறோம்.", "": "கிளினிக்கை அழையுங்கள், அல்லது வீட்டில் யாரிடமாவது உதவி கேளுங்கள்." }[told.join()]} பதில் வந்தால் இங்கேயே தெரியும்.`,
    callClinic: "கிளினிக்கை அழையுங்கள்", callEmergency: "அவசரம்: 112ஐ அழையுங்கள்", callPractice: "இது முயற்சி செய்து பார்க்கும் கிளினிக், அதனால் அழைப்பு செல்லவில்லை.",
    noLinkTitle: "இந்தப் பக்கத்துக்கு உங்கள் தனிப்பட்ட இணைப்பு தேவை", noLinkAsk: "இதை உங்கள் கிளினிக் தரும். ஒருமுறை திறந்தால், இந்தப் பக்கத்தை உங்கள் போனில் வைத்துக்கொள்ளலாம்.",
    noLinkFamily: "நோயாளி விரும்பினால், கிளினிக் இந்த இணைப்பைக் குடும்பத்தில் ஒருவருக்குத் தரும்.", forgotten: "இந்த போன் உங்களை மறந்துவிட்டது. மீண்டும் வர, கிளினிக் தந்த இணைப்பைத் திறக்கவும்.",
    keepTitle: "இதை உங்கள் போனில் வைத்துக்கொள்ளுங்கள்", keepWhy: "போனில் ஒரு சின்னம் வரும், அதைத் தொட்டால் இந்தப் பக்கம் திறக்கும். இணைப்போ கடவுச்சொல்லோ நினைவில் வைக்க வேண்டாம்.", keepButton: "இந்தப் போனில் வையுங்கள்",
    keepIphone: "Safariயில் Share பொத்தானைத் தொட்டு, “Add to Home Screen”, பிறகு “Add” தொடுங்கள்.", keepOther: "பிரவுசர் மெனுவைத் திறந்து, “Add to Home screen” தொடுங்கள்.", keepDone: "முகப்புத் திரையில் புதிய சின்னத்தைப் பாருங்கள்.", keepForget: "இந்தப் போனில் என்னை மறந்துவிடுங்கள்",
    answerAlerts: "பதில் வந்ததும் எனக்குச் சொல்லுங்கள்", answerAlertsOn: "பதில் வந்ததும் இந்தப் போன் உங்களுக்குச் சொல்லும்.",
    docBusy: "நான் வேலையாக இருக்கிறேன், வேறு ஒருவருக்கு அனுப்புங்கள்", docPassed: "வேறு டாக்டர்களைக் கேட்கிறோம். நீங்கள் இன்னும் பதில் சொல்லலாம்.",
    docNobody: (told) => `${{ "clinic,family": "வேறு எந்த டாக்டரும் ஓய்வாக இல்லை. நோயாளியை அழைக்கும்படி கிளினிக்கிடமும் குடும்பத்தினரிடமும் சொல்லியிருக்கிறோம்.", clinic: "வேறு எந்த டாக்டரும் ஓய்வாக இல்லை. நோயாளியை அழைக்கும்படி கிளினிக்கிடம் சொல்லியிருக்கிறோம்.", family: "வேறு எந்த டாக்டரும் ஓய்வாக இல்லை. நோயாளியை அழைக்கும்படி குடும்பத்தினரிடம் சொல்லியிருக்கிறோம்.", "": "வேறு எந்த டாக்டரும் ஓய்வாக இல்லை, யாருக்கும் சொல்ல முடியவில்லை. நீங்கள் பதில் சொல்லுங்கள், அல்லது கிளினிக் நோயாளியை அழைக்கச் சொல்லுங்கள்." }[told.join()]} நீங்கள் இன்னும் பதில் சொல்லலாம்.`,
    docBy: (name) => `${name} இதற்குப் பதில் சொல்கிறார்.`, docByDone: (name) => `பதில் சொன்னவர்: ${name}`, docOf: (name) => `${name} அவர்களின் நோயாளி`, docClosed: "உங்கள் வேலை முடிந்ததால், அவர்களின் தாள்கள் மீண்டும் மூடப்பட்டன.",
    docOffers: "வேறு டாக்டரின் நோயாளிக்கு உதவி தேவை", docOffer: (language, when) => `மொழி: ${language}. கேட்டது: ${when}.`, docOffersWhy: "நீங்கள் ஏற்ற பிறகே கேள்வியும் அறிக்கைகளும் தெரியும். பிறகு வேறு டாக்டர் எடுக்க முடியாது.", docAccept: "நான் பதில் சொல்கிறேன்",
    docHelps: "மற்ற டாக்டர்களின் நோயாளிகளுக்கு உதவி", docHelpsWhy: "உங்கள் துறையில் வேறு டாக்டர் வேலையாக இருந்தால் உங்களைக் கேட்கலாம். நீங்கள் ஏற்கும் வரை நோயாளியைப் பற்றி எதுவும் தெரியாது.", docHelpsOn: "இயங்குகிறது. உங்கள் துறையில் வேறு டாக்டர் வேலையாக இருந்தால் உங்களைக் கேட்கலாம்.", docHelpsStart: "நான் உதவுகிறேன்", docHelpsStop: "என்னைக் கேட்க வேண்டாம்",
    docWait: "நீங்கள் பதில் சொல்லாவிட்டால்", docWaitWhy: "இவ்வளவு நேரம் கழித்து, நோயாளி ஒப்புக்கொண்டிருந்தால், அதே துறையில் சரிபார்க்கப்பட்ட வேறு டாக்டர்களைக் கேட்கிறோம்.", docMinutes: (n) => `${n} நிமிடங்கள்`,
    docSecond: "இரண்டாவது டாக்டரின் பக்கத்தைத் திறக்கவும்", docBothSides: "இரு பக்கங்களையும் ஒரே பக்கத்தில் பாருங்கள்",

    specialties: { general: "பொது டாக்டர்", cardiology: "கார்டியாலஜி (இதயம்)", chest: "சுவாச மருத்துவம் (நுரையீரல்)", children: "பீடியாட்ரிக்ஸ் (குழந்தைகள்)", diabetes: "எண்டோகிரைனாலஜி (சர்க்கரை, தைராய்டு)", ent: "ஈஎன்டி (காது, மூக்கு, தொண்டை)", eyes: "ஆப்தல்மாலஜி (கண்)", kidneys: "நெஃப்ராலஜி (சிறுநீரகம்)", mind: "சைக்கியாட்ரி (மனநலம்)", nerves: "நியூராலஜி (மூளை, நரம்பு)", bones: "ஆர்த்தோபீடிக்ஸ் (எலும்பு, மூட்டு)", skin: "டெர்மட்டாலஜி (தோல்)", stomach: "கேஸ்ட்ரோஎன்டராலஜி (வயிறு, கல்லீரல்)", surgery: "பொது அறுவை சிகிச்சை", urine: "யூராலஜி (சிறுநீர், புராஸ்டேட்)", women: "கைனகாலஜி (பெண்கள், கர்ப்பம்)", cancer: "ஆன்காலஜி (புற்றுநோய்)", blood: "ஹீமட்டாலஜி (இரத்தம்)", joints: "ருமட்டாலஜி (மூட்டுவாதம்)" },
    iAmPatient: "நான் நோயாளி", iAmDoctor: "நான் டாக்டர்",
    docNoSpecialty: "நீங்கள் எந்தத் துறை டாக்டர் என்பது இன்னும் எங்கள் பட்டியலில் இல்லை. அதனால் உங்கள் நோயாளிகளின் கேள்விகள் வேறு டாக்டருக்குச் செல்லாது. அதைச் சேர்க்கும்படி Samjhe? நடத்துபவரிடம் கேளுங்கள்.",

    joinTitle: "சேர விவரங்கள் தாருங்கள்", joinName: "மருத்துவப் பதிவேட்டில் உள்ளபடி உங்கள் முழுப் பெயர்", joinNumber: "பதிவு எண்", joinCouncil: "மருத்துவக் கவுன்சில்", joinCouncilHint: "எடுத்துக்காட்டு: Telangana Medical Council",
    joinSpecialty: "உங்கள் துறை", joinChoose: "ஒன்றைத் தேர்ந்தெடுங்கள்", joinClinic: "கிளினிக் அல்லது மருத்துவமனை", joinEmail: "உங்கள் மின்னஞ்சல்", joinBadEmail: "மின்னஞ்சலை முழுதாக எழுதுங்கள், எ.கா. name@example.com.", teamEmail: "அவர்கள் தந்த மின்னஞ்சல்", mailTitle: "மின்னஞ்சலிலும் சொல்லுங்கள்", mailWhy: "போனில் அறிவிப்பைத் தவறவிட்டாலும் மின்னஞ்சல் இருக்கும். அதில் நோயாளியின் பெயரோ கேள்வியோ இருக்காது.", mailSave: "சேமியுங்கள்", mailStop: "மின்னஞ்சல்களை நிறுத்துங்கள்", mailSent: (to) => `${to} க்கு ஒரு மின்னஞ்சல் அனுப்பினோம். தெரியாவிட்டால் ஸ்பேமில் பாருங்கள்.`, joinPhone: "உங்கள் போன் எண்", joinSend: "என் விவரங்களை அனுப்புங்கள்", joinMissing: "எல்லா வரிகளையும் நிரப்புங்கள்.",
    joinWaitTitle: "உங்கள் பதிவைச் சரிபார்க்கிறோம்", joinWait: "ஒருவர் மருத்துவப் பதிவேட்டில் உங்கள் பெயரைப் பார்த்து, பிறகு உங்கள் கிளினிக்கை அழைப்பார். அதன் பின் இந்தப் பக்கம் தானாகவே திறக்கும்.", joinKeep: "இந்தப் பக்கத்தின் இணைப்பைச் சேமித்து வையுங்கள். இது உங்கள் தனிப்பட்ட இணைப்பு, யாருக்கும் தராதீர்கள்.", joinCopy: "என் இணைப்பைச் சேமியுங்கள்",
    tryTitle: "சும்மா பார்க்க வேண்டுமா?", tryTeam: "டாக்டரை எப்படிச் சரிபார்க்கிறோம் என்று பாருங்கள்",

    teamTitle: "டாக்டர்கள்", teamGate: "இந்தப் பக்கம் டாக்டர்களைச் சரிபார்ப்பவருக்கானது", teamGateWhy: "இது ஒரு தனிப்பட்ட இணைப்பால் திறக்கும். அதை இந்தத் தளத்தின் உரிமையாளர் மட்டுமே உருவாக்க முடியும்.", teamPractice: "கற்பனை டாக்டர்களுடன் பாருங்கள்", teamMadeUp: "டெமோ: இந்த டாக்டர்கள் உண்மையானவர்கள் அல்ல.",
    teamWaiting: (n) => (n ? `${n} பேரைச் சரிபார்க்க வேண்டும்` : "சரிபார்க்க யாரும் இல்லை."), teamListed: "சரிபார்க்கப்பட்ட டாக்டர்கள்", teamNone: "இன்னும் யாரும் இல்லை.", teamFind: "பெயர், எண் அல்லது கிளினிக்கால் தேடுங்கள்", teamNobody: (words) => `“${words}” என்று எந்த டாக்டரும் இல்லை.`,
    teamPhone: "அவர்கள் தந்த போன் எண்", teamSpecialty: "துறை", teamRegister: "இந்திய மருத்துவப் பதிவேட்டைத் திறங்கள்", teamFound: "இந்தப் பெயர், எண், துறை மருத்துவப் பதிவேட்டில் எனக்குக் கிடைத்தன.", teamCalled: "கிளினிக்கின் எண்ணை நானே தேடினேன், இந்தப் படிவத்திலிருந்து எடுக்கவில்லை. அழைத்தபோது, சேரக் கேட்டது இந்த டாக்டர்தான் என்றார்கள்.",
    teamLetIn: "இந்த டாக்டரை அனுமதியுங்கள்", teamRefuse: "மறுத்துவிடுங்கள்", teamSave: "துறையைச் சேமியுங்கள்", teamCorrect: "துறையைத் திருத்துங்கள்", teamNoSpecialty: "துறை இல்லை, அதனால் கேள்விகள் வேறு யாருக்கும் செல்லாது",
    teamClosed: "பக்கம் மூடப்பட்டுள்ளது", teamLink: "புதிய இணைப்பை உருவாக்குங்கள்", teamStop: "இந்த டாக்டரின் பக்கத்தை மூடுங்கள்", teamStart: "பக்கத்தை மீண்டும் திறங்கள்", teamLinkReady: "புதிய இணைப்பு தயார். நீங்கள் சரிபார்த்த எண்ணுக்கு மட்டும் அனுப்புங்கள்.",
    teamSureLink: (name) => `${name}: புதிய இணைப்பை உருவாக்கவா?`, teamSureLinkText: "டாக்டர், உதவியாளரின் பழைய இணைப்புகள் உடனே நின்றுவிடும். நோயாளிகளின் இணைப்புகள் தொடர்ந்து வேலை செய்யும்.",
    teamSureStop: (name) => `${name}: பக்கத்தை மூடவா?`, teamSureStopText: "அவர்களால் இனி எதையும் படிக்கவோ பதில் சொல்லவோ முடியாது. காத்திருக்கும் கேள்விகள் இப்போதே வேறு டாக்டர்களுக்குச் செல்லும், அல்லது கிளினிக்கை அழைக்கச் சொல்வோம்.",
    teamSureRefuse: (name) => `${name}: மறுக்கவா?`, teamSureRefuseText: "அவர்களின் விவரங்கள் நீக்கப்படும். அவர்களின் இணைப்பு எப்போதும் வேலை செய்யாது.",
    teamHistory: { asked: "சேரக் கேட்டார்", checked: "சரிபார்க்கப்பட்டது", link: "புதிய இணைப்பு", stopped: "பக்கம் மூடப்பட்டது", started: "பக்கம் மீண்டும் திறக்கப்பட்டது" },

    recordTitle: "இதுவரை நடந்த அனைத்தும்", recordAdded: "நோயாளி சேர்க்கப்பட்டார்", noteLabel: "குறிப்பு எழுதுங்கள்", noteFor: "அவர்களின் சொந்த டாக்டருக்குக் குறிப்பு எழுதுங்கள்", noteHint: "எடுத்துக்காட்டு: இரவு 8 மணிக்கு ஐபுப்ரோஃபென் எடுத்ததாகச் சொல்கிறார்", noteSave: "என் பெயரில் சேருங்கள்", noteWhy: "உங்கள் பெயர், பதிவு எண், நேரம் சேர்க்கப்படும். குறிப்பைப் பிறகு மாற்ற முடியாது.",
    unseen: "வேறு டாக்டர் உங்கள் நோயாளிக்கு உதவினார். என்ன சொன்னார் என்று படித்து, “பார்த்தேன்” தொடுங்கள்.", unseenRow: "வேறு டாக்டர் உதவினார். படியுங்கள்.", seen: "பார்த்தேன்",
    record: { asked: "நோயாளி கேட்டார்", alerted: "அவர்களின் டாக்டருக்கு அறிவிப்பு சென்றது", busy: "வேலையாக இருந்ததால் வேறு டாக்டருக்கு அனுப்பினார்", silent: "நேரத்தில் பதில் வரவில்லை", closed: "இந்த டாக்டரின் பக்கம் மூடப்பட்டது", gave_back: "கேள்வியைத் திருப்பிக் கொடுத்தார்", passed_own: "கேள்வி நோயாளியின் சொந்த டாக்டரிடம் திரும்பிச் சென்றது", passed_clinic: "கிளினிக்கில் அதே துறை டாக்டர்களைக் கேட்டோம்", passed_all: "கிளினிக்குக்கு வெளியே அதே துறை டாக்டர்களைக் கேட்டோம்", passed_nobody: "எந்த டாக்டரும் ஓய்வாக இல்லை", accepted: "கேள்வியை ஏற்றார்", papers: "காகிதங்கள் திரையில் காட்டப்பட்டன", answered: "பதில் சொன்னார்", heard: "பதில் நோயாளிக்கு வாசிக்கப்பட்டது", garbled: "குரல் தெளிவாக இல்லை, அதனால் நோயாளி பதிலைக் கேட்கவில்லை", said_back: "நோயாளி தன் வார்த்தைகளில் சொன்னார்", agreed: "நோயாளி புரிந்துகொண்டதை உறுதி செய்தார்", told_clinic: "கிளினிக்கை அழைக்கச் சொன்னோம்", told_family: "குடும்பத்தினரை அழைக்கச் சொன்னோம்", called: "அழைத்துவிட்டதாகக் கிளினிக் சொன்னது", seen: "வேறு டாக்டர் செய்ததைப் படித்தார்", note: "குறிப்பு" },

    // Calls, for the clinic and the family.
    clinicPhone: "நோயாளியின் போன் எண்", clinicPhoneHint: "எந்த டாக்டரும் பதில் சொல்லாவிட்டால் அழைக்க", clinicBadPhone: "போன் எண்ணை இலக்கங்களில் எழுதுங்கள்.", clinicShare: "அவர்களின் டாக்டர் வேலையாக இருந்தால், சரிபார்க்கப்பட்ட வேறு டாக்டர் இந்தத் தாள்களைப் பார்த்துப் பதில் சொல்லலாம்.",
    clinicCalls: "இந்த நோயாளிகளை அழையுங்கள்", clinicCallWhy: (when) => `டாக்டரிடம் கேட்டது: ${when}. இன்னும் யாரும் பதில் சொல்லவில்லை.`, clinicCall: (number) => `${number} எண்ணை அழையுங்கள்`, clinicNoNumber: "போன் எண் எழுதப்படவில்லை.", clinicCalled: "நான் அழைத்துவிட்டேன்",
    clinicNumber: "கிளினிக்கின் போன் எண்", clinicNumberWhy: "எந்த டாக்டரும் ஓய்வாக இல்லாதபோது, இந்த எண்ணை அழைக்கும் பொத்தான் நோயாளிகளுக்குத் தெரியும்.", clinicNumberSave: "எண்ணைச் சேமியுங்கள்", clinicNumberSaved: "சேமிக்கப்பட்டது.",
    clinicAlertsHead: "நோயாளியை அழைக்க வேண்டுமானால் உடனே தெரிந்துகொள்ளுங்கள்", clinicAlertsWhy: "ஒரு நோயாளியை அழைக்க வேண்டியபோது, பக்கம் மூடியிருந்தாலும் இந்தச் சாதனம் உங்களுக்குச் சொல்லும். அறிவிப்பில் பெயர் ஒருபோதும் தெரியாது.",
    clinicFamily: "குடும்பத்தினருக்கான இணைப்பு", clinicFamilyAbout: "நோயாளி விரும்பினால், யாரும் பதில் சொல்லாதபோது அவரது மகனுக்கோ மகளுக்கோ சொல்லலாம். கேள்வி, பதில், தாள்கள் அவர்களுக்கு ஒருபோதும் தெரியாது.",
    familyTitle: (name) => `${name} அவர்களை அழைக்க வேண்டியிருந்தால் உங்களுக்குச் சொல்வோம்`, familyFine: "அழைக்க வேண்டுமா என்பது மட்டுமே உங்களுக்குத் தெரியும். கேள்வி, பதில், தாள்கள் ஒருபோதும் தெரியாது.", familyNone: "இப்போது அழைக்க வேண்டியதில்லை.",
    familyCall: (name) => `${name} அவர்களை இப்போதே அழையுங்கள்`, familyCallWhy: (when) => `டாக்டரிடம் கேட்டது: ${when}. இன்னும் யாரும் பதில் சொல்லவில்லை.`, familyAlertsWhy: "யாரும் பதில் சொல்லாதபோது, பக்கம் மூடியிருந்தாலும் இந்தப் போன் உங்களுக்குச் சொல்லும்.",
  },
};

const OFFERED = Object.keys(WORDS).filter((code) => !WORDS[code].byMachine);
// More languages for patients only, from /patient-words.js. A machine wrote and checked them, and the page says so.
// Their sentences have places such as {name}. What a patient never sees stays in English.
for (const [code, said] of Object.entries(typeof PATIENT_WORDS === "undefined" ? {} : PATIENT_WORDS)) {
  const words = WORDS[code] = { ...WORDS.en, errors: {}, byMachine: true };
  const fill = (text, ...values) => text.replace(/\{(\w+)\}/g, (place, name) => values[name === "other" ? 1 : 0] ?? place);
  for (const [key, line] of Object.entries(said)) {
    const text = line.replace("}-", "}-\u2060");  // a line never ends between a name and its ending
    const [name, part] = key.split(/\.(.*)/s);
    if (part !== undefined && typeof WORDS.en[name] === "object") words[name] = { ...words[name], [part]: text };
    else if (part === undefined) words[name] = text.includes("{") ? (...values) => fill(text, ...values) : text;
  }
  words.askNobody = (told) => said[`askNobody.${told.join()}`];
}
const PATIENTS_ONLY = new Set(Object.keys(typeof PATIENT_WORDS === "undefined" ? {} : PATIENT_WORDS));
const FOR_PATIENTS = [...OFFERED, ...Object.keys(WORDS).filter((code) => WORDS[code].byMachine)];

// What the helper reads, what the patient hears, and what the patient's screens are written in.
// Many people speak a language that they cannot read, so the last two are separate.
let helper = "en", patient = "en", reads = "en";
const t = (key, ...values) => { const words = WORDS[helper][key]; return typeof words === "function" ? words(...values) : words; };
const p = (key, ...values) => { const words = WORDS[reads][key]; return typeof words === "function" ? words(...values) : words; };

// data-t is for the helper and data-p for the patient's screens. data-t-label, data-t-hint and data-p-hint fill in attributes.
function fillWords() {
  document.documentElement.lang = helper;
  document.title = t("title");
  for (const [mark, say] of [["t", t], ["p", p]]) {
    for (const el of document.querySelectorAll(`[data-${mark}]`)) el.textContent = say(el.dataset[mark]);
  }
  for (const el of document.querySelectorAll("[data-t-label]")) el.setAttribute(el.tagName === "IMG" ? "alt" : "aria-label", t(el.dataset.tLabel));
  for (const el of document.querySelectorAll("[data-t-hint]")) el.placeholder = t(el.dataset.tHint);
  for (const el of document.querySelectorAll("[data-p-hint]")) el.placeholder = p(el.dataset.pHint);
  for (const el of document.querySelectorAll("[data-t-slot]")) el.textContent = t("slots")[el.dataset.tSlot];
  for (const el of document.querySelectorAll("[data-t-unit]")) el.textContent = t("units")[el.dataset.tUnit][0];
  for (const el of document.querySelectorAll("[data-t-food]")) el.textContent = t("foods")[el.dataset.tFood];
  for (const el of document.querySelectorAll(".patient")) el.lang = reads;
  for (const el of document.querySelectorAll(".helper")) el.lang = helper;
}

// Only the language is remembered on this device. Nothing about medicines or people is.
function firstLanguage(offered = OFFERED) {
  let saved = null;
  try { saved = localStorage.getItem("language"); } catch { /* storage can be blocked */ }
  const wanted = [saved, ...(navigator.languages ?? [])].map((code) => (code ?? "").slice(0, 2));
  return wanted.find((code) => offered.includes(code)) ?? "en";
}
