// "Ask the doctor": one question at a time, in the patient's own language, answered by a person.
"use strict";
let doctor = null;   // whose link this is
let asked = null;    // the question on the screen, and how far it is
let mine = [];       // every question this patient has asked
let askAbout = () => [], askQuiet = () => {}, askTimer = null, askRecorder = null;
const doctorName = () => nameOf(doctor, p);
const inSentence = () => nameInside(doctor, p);
const whoAnswers = (q) => nameInside(q.by ?? doctor, p);  // another doctor, if theirs was busy
const askBox = make("dialog", "", "ask patient");
// The patient's own page has the box always open. Other pages open it with a button.
const askInline = Boolean($("askHere"));
($("askHere") ?? document.body).append(askBox);

// Called once by each page. `about` gives the medicines, `quiet` stops the page's own voice.
async function meetDoctor(to, { about, quiet }) {
  const { questions, ...body } = await (await post("/api/ask/doctor", json({ to }))).json();
  doctor = { ...body, to };
  [askAbout, askQuiet, mine] = [about, quiet, questions];
  if (!looking()) for (const q of mine) if (isNews(q)) unseen.add(q.id);
  asked = mine.findLast((q) => q.state === "answered") ?? mine.findLast((q) => q.state !== "understood") ?? null;
  drawDoctor();
  askLook();
  return doctor;
}

/* ---------- On the page: who the doctor is, and the button ---------- */
function drawDoctor() {
  if (!doctor) return;
  const label = asked?.state === "answered" ? p("askAnswered", whoAnswers(asked)) : p("askDoctor", inSentence());
  for (const slip of document.querySelectorAll(".doctorSlip")) {
    const who = make("p"), b = make("button", label, asked?.state === "answered" ? "solid" : "second");
    who.append(make("b", doctorName()), make("span", doctorIs(doctor, p), doctor.practice ? "pretend" : ""));
    b.onclick = () => openAsk();
    slip.replaceChildren(who, b);
    slip.hidden = false;
  }
  for (const b of document.querySelectorAll(".askNow")) { b.textContent = label; b.hidden = false; }
}

/* ---------- The box ---------- */
function openAsk(words = "") {
  askQuiet();
  if (words && asked?.state === "understood") asked = null;
  drawAsk(asked ? "" : words);
  if (!askBox.open) askBox.showModal();
  askBox.querySelector("h2").focus({ preventScroll: true });
  askBox.scrollTop = 0;
}
function closeAsk() { askBox.close(); }
askBox.onclose = () => { dropRecording(); askVoice?.abort(); if (asked?.state === "understood") asked = null; drawDoctor(); };

let drawnStep = "";
function drawAsk(words = "") {
  dropRecording();
  askVoice?.abort();
  askBox.lang = reads;
  const head = make("div", "", "askHead"), who = make("p"), close = button(p("close"), "second small", closeAsk);
  who.append(make("b", doctorName()), make("span", doctorIs(doctor, p), doctor.practice ? "pretend" : ""));
  head.append(who, close);
  const title = make("h2"), body = [], error = make("p", "", "error"), note = (text, cls = "fine") => { const el = make("p", text, cls); body.push(el); return el; };
  error.id = "askError";
  error.setAttribute("role", "alert");
  title.tabIndex = -1;
  const step = asked?.state === "answered" && asked.emergency ? "emergency" : asked?.state ?? "say";
  // For the page that shows both sides: how far this is, and whether another doctor is answering.
  if (askInline) Object.assign(document.body.dataset, { step: step === "waiting" ? asked.reach : step === "said_back" && asked.back_lost ? "lost" : step, by: asked?.by ? "second" : "first", tried: saidBack.has(asked?.id) ? "yes" : "" });
  const danger = asked?.urgent ? [make("p", p("helperUrgent"), "error danger"), ...calls(false), hearButton(asked, "second small", true)] : [];
  if (danger.length) danger[1].firstChild.className = "solid big";  // the one thing to do now
  if (step === "say") {
    title.textContent = p("askWhat");
    body.push(...speakOrType((fields) => askSend("/api/ask", { to: doctor.to, language: patient, medicines: JSON.stringify(askAbout()), ...fields }), words));
    // On the page with both sides this button comes first: visitors there try the site, they have no question.
    if (doctor.practice && !words) body[framed ? "unshift" : "push"](example("askUseExample", "askExample", patient));
    if (askInline && !words) body.push(...helperOffer());
    body.push(...calls(false));
    if (!askInline) note(p(doctor.practice ? "askKeptDemo" : "askKept"));  // the patient's own page says it under "More"
  } else if (step === "waiting") {
    const nobody = asked.reach === "nobody";
    title.textContent = nobody ? p("askNobodyTitle") : p("askSent", inSentence());
    note(whereItIs(asked), nobody ? "where" : "");
    // Listening belongs to the words above it. The calls come after, as a group of their own.
    if (nobody) body.push(hearButton(asked, "second small"), ...calls(true, danger.length));
    note(p("youSaid", asked.said), "mine");
    // Whoever tries the site is the doctor too. This leads to the same question on the doctor's side.
    const visitor = askInline && doctor.practice && !framed && demoDoctor();
    if (visitor) body.push(button(p("askAsDoctor"), "solid big", () => openDemo("doctor")));
    if (askInline) body.push(answerAlerts(visitor));
    if (!nobody && !danger.length) body.push(...calls(false));
    body.push(askAnother());
  } else if (step === "emergency") {
    // Only the doctor's words and the call. Somebody in danger has nothing to repeat or to type.
    const go = asked.answer.go_now, row = calls(false);
    title.textContent = p("askAnswered", whoAnswers(asked));
    if (go) row[0].firstChild.className = "solid big";
    body.push(answerText(asked), ...(go ? row : []), ...alsoHeard(asked), hearButton(asked, go ? "second" : "solid big"), ...(go ? [] : row), askAnother());
  } else if (step === "answered") {
    title.textContent = p("askAnswered", whoAnswers(asked));
    body.push(answerText(asked), ...alsoHeard(asked), hearButton(asked, "solid big"));
    note(p("askBack"), "next");
    const examples = make("div", "", "actions");
    // The first example is wrong on purpose, so that visitors see the doctor catch it. After that comes a right one.
    examples.append(example("askUseReply", saidBack.has(asked.id) ? "askRight" : "askWrong", asked.language));
    if (doctor.practice && framed) body.push(examples);
    body.push(...speakOrType((fields) => saidBack.add(asked.id) && askSend("/api/ask/back", { to: doctor.to, question: asked.id, ...fields })));
    body.push(button(p("askMore"), "second", () => askSend("/api/ask/back", { to: doctor.to, question: asked.id, text: WORDS[asked.language].askMore })));
    if (doctor.practice && !framed) body.push(examples);
  } else {
    title.textContent = step === "said_back" ? p("askChecking") : p("askDone");
    if (step === "said_back" && asked.back) note(p("youSaid", asked.back), "mine");
    body.push(answerText(asked), hearButton(asked, "second"), askAnother());
  }
  askBox.replaceChildren(...(askInline ? [] : [head]), ...danger, title, error, ...body);
  // When something new happens, its headline must be on the screen, also after scrolling down.
  const now = [asked?.id, step, asked?.reach].join();
  if (askInline && drawnStep && drawnStep !== now) scrollTo({ top: askBox.getBoundingClientRect().top + scrollY - 14 });
  drawnStep = now;
  drawEarlier();
}
// Visitors who try the site have nothing to ask. This types something for them, and says what it means.
const framed = document.documentElement.classList.contains("framed");
const saidBack = new Set();
function example(label, words, language) {
  return button(p(label), framed ? "second small" : "plain", () => {
    const form = typeForThem(WORDS[language][words]);
    form.querySelector(".inMyWords")?.remove();
    if (language !== reads) form.append(make("p", p(words), "fine inMyWords"));
    form.querySelector(".solid").focus();
  });
}
function typeForThem(words) {
  const form = askBox.querySelector(".typing");
  if (!form) return null;
  form.querySelector("textarea").value = words;
  grow(form.querySelector("textarea"));
  return form;
}
// Where the question is now, in one sentence. It promises only what has really happened.
function whereItIs(q) {
  if (q.reach === "nobody") return p("askNobody", q.told);
  if (q.reach === "taken") return p("askTaken", inSentence(), whoAnswers(q));
  return p({ here: "askHere", alerted: "askAlerted", away: "askAway", looking: "askLooking" }[q.reach]);
}
// One tap calls a person. The clinic comes first when no doctor is free.
function calls(first, clinicOnly = false) {
  const row = make("div", "", "actions calls"), done = make("p", "", "fine"), told = () => { done.textContent = p("callPractice"); };
  done.setAttribute("role", "status");
  if (first && (doctor.phone || doctor.practice)) row.append(callButton(doctor.phone, p("callClinic"), "solid big", doctor.practice, told));
  if (!clinicOnly) row.append(callButton("112", p("callEmergency"), first ? "second big" : "second", doctor.practice, told));
  return [row, done];
}
// The same alerts as on the doctor's page: this phone says when the answer is there.
function answerAlerts(quiet) {
  const box = make("div", "", "answerAlerts"), text = make("p"), b = button("", "second", () => {});
  [text.id, b.id] = ["alertsText", "alertsButton"];
  box.append(b, text);
  if (canAlert) queueMicrotask(() => { if (box.isConnected) alertsFor("ask", doctor.to, { ask: "answerAlerts", why: "", on: "answerAlertsOn", ...(quiet && { cls: "second" }) }, p).find(); });
  else box.hidden = true;  // the page itself still shows and says the answer
  return box;
}
const askAnother = () => button(p("askAnother"), "plain", () => { asked = null; drawAsk(); askBox.querySelector("h2").focus({ preventScroll: true }); });
// The other questions, on the patient's own page only. An answer nobody has listened to yet opens in the box.
function drawEarlier() {
  if (!askInline) return;
  const list = mine.filter((q) => q !== asked).reverse(), items = list.map((q) => {
    const li = make("li");
    li.append(make("p", p("youSaid", q.said), "fine"));
    if (!q.answer) li.append(make("p", whereItIs(q)));
    else if (q.state === "answered") li.append(button(p("askAnswered", whoAnswers(q)), "solid", () => { asked = q; drawAsk(); askBox.scrollIntoView({ block: "start" }); askBox.querySelector("h2").focus({ preventScroll: true }); }));
    else li.append(answerText(q), hearButton(q, "second small"));
    return li;
  });
  // An answer nobody has heard yet comes first on the page. Whoever is speaking or typing stays where they are.
  const news = list.some((q) => q.state === "answered"), here = $("askNew"), before = here.getBoundingClientRect().top;
  if (news !== Boolean(here.previousElementSibling === $("earlier"))) here[news ? "before" : "after"]($("earlier"));
  $("earlier").hidden = !list.length;
  $("earlierList").replaceChildren(...items);
  if (askRecorder || askBox.querySelector("textarea:focus")) scrollBy({ top: here.getBoundingClientRect().top - before, behavior: "instant" });
}
// Written in a language this person reads, if there is one: their own, or the doctor's.
function answerText(q) {
  const a = q.answer, own = reads === q.language ? "" : inExample(a.said, doctor.practice, reads) || (reads === a.language ? a.said : "");
  const el = make("p", own || a.answer, "answerText");
  el.lang = own ? reads : q.language;
  return el;
}
// Whoever reads another language than they hear sees the words of the voice as well.
function alsoHeard(q) {
  if (answerText(q).lang === q.language || !WORDS[reads].askVoiceSays) return [];
  const words = make("span", q.answer.answer), el = make("p", `${p("askVoiceSays", new Intl.DisplayNames([reads], { type: "language" }).of(q.language))} `, "fine heard");
  words.lang = q.language;
  el.append(words);
  return [el];
}

/* ---------- Speaking or typing ---------- */
const MIC = '<svg viewBox="0 0 48 48" aria-hidden="true"><g class="m"><rect x="18" y="6" width="12" height="23" rx="6"/><path d="M11 23a13 13 0 0 0 26 0M24 36v7"/></g><rect class="s" x="14" y="14" width="20" height="20"/></svg>';
function speakOrType(send, words = "") {
  const row = make("div", "", "speak"), mic = make("button", "", "mic"), now = make("div", "", "now"), status = make("span", p("askPress"));
  const drop = make("button", p("askTurnOff"), "second small"), long = make("small", `${p("askLong", MAX_SECONDS)} ${p("askHeard")}`), typing = make("form", "", "typing"), text = make("textarea"), noMic = make("p", "", "error noMic");
  noMic.setAttribute("role", "alert");
  mic.type = drop.type = "button";
  mic.innerHTML = MIC;
  mic.setAttribute("aria-label", p("speak"));
  drop.hidden = true;
  drop.onclick = () => drawAsk();
  mic.onclick = async () => {
    wakePlayer();
    if (askRecorder) return askRecorder.stop();
    askVoice?.abort();
    $("askError").textContent = noMic.textContent = "";
    mic.disabled = true;
    try {
      askRecorder = await openMic({
        wanted: () => mic.isConnected && askBox.open,
        hear: (level, seconds, loudest) => {
          mic.style.setProperty("--level", level.toFixed(2));
          const left = Math.ceil(MAX_SECONDS - seconds);
          status.textContent = seconds > 3 && loudest < TOO_QUIET ? p("silent") : left <= 10 ? p("secondsLeft", left) : p("askListening");
        },
        nothing: () => {
          askRecorder = null;
          if (!mic.isConnected || !askBox.open) return;
          drawAsk();
          $("askError").textContent = p("silent");
          bring($("askError"));
        },
        done: (audio, seconds, full) => {
          askRecorder = null;
          if (!mic.isConnected || !askBox.open) return;
          if (!full) return send({ audio, seconds });
          // The time was up in the middle of a sentence, perhaps. Whether that is sent is for the patient to say.
          askRecorder = { stop() {}, drop() {} };
          row.dataset.voice = "full";
          status.textContent = p("askTimeUp", MAX_SECONDS);
          const yes = button(p("send"), "solid", () => { askRecorder = null; send({ audio, seconds }); });
          drop.textContent = p("helperAgain");
          drop.before(yes);
          yes.focus({ preventScroll: true });
        },
      });
      if (!askRecorder) return;
      row.dataset.voice = "recording";
      mic.setAttribute("aria-label", p("stopSpeaking"));
      drop.hidden = false;
    } catch (error) { noMic.textContent = p("mic")[error.name] ?? p("mic").other; bring(noMic); }  // next to the button that was pressed
    mic.disabled = false;
  };
  Object.assign(text, { rows: 1, maxLength: 600, value: words, placeholder: p("typeInstead") });
  text.setAttribute("aria-label", p("yourAnswer"));
  typing.append(text, make("p", p("typeHint"), "note"), make("button", p("send"), "solid"));
  typing.onsubmit = (event) => { event.preventDefault(); if (text.value.trim()) send({ text: text.value }); else text.focus(); };
  now.append(status, long, drop);
  row.append(mic, now);
  return words ? [typing, row, noMic] : [row, noMic, typing];
}
function dropRecording() { const old = askRecorder; askRecorder = null; old?.drop(); }
// If the reply got lost on the way, the question may have arrived all the same. It must not be sent twice.
let unsure = null;  // the questions that were known before that one was sent
async function arrived({ text }) {
  const { questions } = await (await post("/api/ask/doctor", json({ to: doctor.to }))).json();
  const known = unsure;
  unsure = null;
  if (asked) return questions.find((q) => q.id === asked.id && q.state !== asked.state);
  return questions.find((q) => !known.includes(q.id) && (!text || q.said === text.trim()));
}
async function askSend(url, fields) {
  wakePlayer();
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const held = [...askBox.querySelectorAll("button:not(.askHead button), textarea, input")];
  for (const el of held) el.disabled = true;
  const status = askBox.querySelector(".now span"), row = askBox.querySelector(".speak");
  if (row.dataset.voice !== "full") delete row.dataset.voice;
  status.textContent = p("askSending");
  $("askError").textContent = "";
  const known = mine.map((q) => q.id);
  try {
    const body = (unsure && (await arrived(fields))) || (await (await post(url, { body: form })).json());
    asked ??= mine.find((q) => q.id === body.id) ?? null;
    if (asked) Object.assign(asked, body); else mine.push(asked = body);
    dispatchEvent(new Event("asked"));
    drawAsk();
    askBox.querySelector("h2").focus({ preventScroll: true });
    if (asked.urgent) askBox.querySelector(".hear").click();  // for whoever cannot read the warning
    drawDoctor();
    askLook();
  } catch (error) {
    if (error.code === "gone") return askLost(error);
    if (!error.code) unsure ??= known;
    for (const el of held) el.disabled = false;
    status.textContent = row.classList.contains("told") ? "" : row.dataset.voice === "full" ? p("askTimeUp", MAX_SECONDS) : p("askPress");
    $("askError").textContent = explainFailure(error);
    bring($("askError"));
  }
}

/* ---------- Waiting for the doctor ---------- */
// What this person can see of a question. Once it is answered, who was asked before no longer matters.
const onScreen = (q) => JSON.stringify(q && q.state !== "waiting" ? { ...q, reach: "", told: [] } : q);
async function askLook() {
  clearTimeout(askTimer);
  if (!mine.some((q) => q.state !== "understood")) return;
  const before = JSON.stringify(mine), shown = onScreen(asked), step = asked && [asked.state, asked.reach].join();
  try {
    const { questions, phone } = await (await post("/api/ask/doctor", json({ to: doctor.to }))).json();
    doctor.phone = phone;
    // What was sent while this was on its way is newer than this news.
    if (before === JSON.stringify(mine)) {
      if (asked && !questions.some((q) => q.id === asked.id)) return askLost({ code: "gone", message: "" });
      const known = new Set(mine.filter(isNews).map(newsOf));
      mine = questions.map((q) => Object.assign(mine.find((old) => old.id === q.id) ?? {}, q));
      if (before !== JSON.stringify(mine)) {
        if (!looking()) for (const q of mine) if (isNews(q) && !known.has(newsOf(q))) unseen.add(q.id);
        showUnseen();
        drawDoctor();
        // Only a change in the question on the screen draws it again, so speaking and typing are never interrupted.
        if (askBox.open && shown !== onScreen(asked)) { drawAsk(); sayNews(step); } else drawEarlier();
      }
    }
  } catch (error) { if (error.code === "pass") return askLost(error); }
  clearTimeout(askTimer);
  askTimer = setTimeout(askLook, 4000);
}
function askLost(error) {
  mine = mine.filter((q) => q !== asked);
  asked = null;
  drawDoctor();
  if (askBox.open) { drawAsk(); $("askError").textContent = explainFailure(error); }
}

/* ---------- Hearing the answer ---------- */
const askPlayer = new Audio();
let askVoice = null;
function wakePlayer() { if (!askVoice) { askPlayer.src = SILENCE; askPlayer.play().catch(() => {}); } }
// Some people cannot read the news, so the page says it, if they are looking at it. If the phone does not
// allow a sound by itself, the button is there.
const isNews = (q) => q.state === "answered" || (q.state === "waiting" && q.reach === "nobody");
const newsOf = (q) => [q.id, q.state, q.reach].join();
// In the demo this page may be open behind another screen.
const looking = () => !document.hidden && (!framed || frameElement.checkVisibility());
const unseen = new Set();  // the questions with news that came while nobody was looking
let toSay = false;  // the voice waits until this page is on view
function showUnseen() {
  document.title = document.title.replace(/^(\(\d+\) )?/, unseen.size ? `(${unseen.size}) ` : "");
}
// The demo calls this whenever this screen is on view.
function nowSeen() {
  if (!looking()) return;
  if (unseen.size) { unseen.clear(); showUnseen(); }
  if (toSay) { toSay = false; sayNews(""); }
}
document.addEventListener("visibilitychange", () => { if (looking()) nowSeen(); });
function sayNews(before) {
  if (!asked || !isNews(asked) || before === [asked.state, asked.reach].join()) return;
  if (framed && !frameElement.checkVisibility()) return void (toSay = true);
  if (!document.hidden) {
    askVoice = null;  // drawing the news has stopped the voice before it, such as the warning
    askBox.querySelector(".hear:not(.warns)")?.click();
  }
}
function hearButton(q, cls, warning = false) {
  const label = q.answer && !warning ? "askHear" : "listen", b = button(p(label), `${cls} hear${warning ? " warns" : ""}`, async () => {
    if (askVoice) return askVoice.abort();
    dropRecording();
    askQuiet();
    const now = (askVoice = new AbortController());
    $("askError").textContent = "";
    b.textContent = p("gettingVoice");
    const failure = await playAsTheyCome(askPlayer, (onClip) => fetchClips("/api/ask/hear", json({ question: q.id, to: doctor.to, warning, voice: kept(speakerKey(doctor.to)) }), onClip, now.signal), now.signal, () => { b.textContent = p("stopVoice"); });
    if (askVoice === now) askVoice = null;
    b.textContent = p(label);
    if (failure && !now.signal.aborted) { $("askError").textContent = explainFailure(failure); bring($("askError")); }
  });
  return b;
}
