// "Ask the doctor": one question at a time, in the patient's own language, answered by a person.
"use strict";
let doctor = null;   // whose link this is
let asked = null;    // the question on the screen, and how far it is
let mine = [];       // every question this patient has asked
let askAbout = () => [], askQuiet = () => {}, askTimer = null, askRecorder = null;
const doctorName = () => (doctor.practice ? p("practiceName") : doctor.name);
const inSentence = () => (doctor.practice ? p("practiceInside") : doctor.name);
const askBox = make("dialog", "", "ask patient");
// The patient's own page has the box always open. Other pages open it with a button.
const askInline = Boolean($("askHere"));
($("askHere") ?? document.body).append(askBox);

// Called once by each page. `about` gives the medicines, `quiet` stops the page's own voice.
async function meetDoctor(to, { about, quiet }) {
  const { questions, ...body } = await (await post("/api/ask/doctor", json({ to }))).json();
  doctor = { ...body, to };
  [askAbout, askQuiet, mine] = [about, quiet, questions];
  asked = mine.findLast((q) => q.state === "answered") ?? mine.findLast((q) => q.state !== "understood") ?? null;
  drawDoctor();
  askLook();
  return doctor;
}

/* ---------- On the page: who the doctor is, and the button ---------- */
function drawDoctor() {
  if (!doctor) return;
  const label = asked?.state === "answered" ? p("askAnswered", inSentence()) : p("askDoctor", inSentence());
  for (const slip of document.querySelectorAll(".doctorSlip")) {
    const who = make("p"), b = make("button", label, asked?.state === "answered" ? "solid" : "second");
    who.append(make("b", doctorName()), make("span", doctorIs(), doctor.practice ? "pretend" : ""));
    b.onclick = () => openAsk();
    slip.replaceChildren(who, b);
    slip.hidden = false;
  }
  for (const b of document.querySelectorAll(".askNow")) { b.textContent = label; b.hidden = false; }
}
const doctorIs = () => (doctor.practice ? p("notReal") : p("registration", doctor.registration));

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

function drawAsk(words = "") {
  dropRecording();
  askVoice?.abort();
  askBox.lang = reads;
  const head = make("div", "", "askHead"), who = make("p"), close = button(p("close"), "second small", closeAsk);
  who.append(make("b", doctorName()), make("span", doctorIs(), doctor.practice ? "pretend" : ""));
  head.append(who, close);
  const title = make("h2"), body = [], error = make("p", "", "error"), note = (text, cls = "fine") => { const el = make("p", text, cls); body.push(el); return el; };
  error.id = "askError";
  error.setAttribute("role", "alert");
  title.tabIndex = -1;
  const step = asked?.state ?? "say";
  if (step === "say") {
    title.textContent = p("askWhat");
    body.push(...speakOrType((fields) => askSend("/api/ask", { to: doctor.to, language: patient, medicines: JSON.stringify(askAbout()), ...fields }), words));
    note(p("askUrgent"), "urgent");
    note(p("askKept"));
  } else if (step === "waiting") {
    title.textContent = p("askSent", inSentence());
    note(p("youSaid", asked.said), "mine");
    note(p({ here: "askHere", alerted: "askAlerted", away: "askAway" }[asked.reach]), "");
    note(p("askUrgent"), "urgent");
    body.push(askAnother());
  } else if (step === "answered") {
    title.textContent = p("askAnswered", inSentence());
    body.push(answerText(asked), hearButton(asked, "solid big"));
    note(p("askBack"), "next");
    body.push(...speakOrType((fields) => askSend("/api/ask/back", { to: doctor.to, question: asked.id, ...fields })));
    body.push(button(p("askMore"), "second", () => askSend("/api/ask/back", { to: doctor.to, question: asked.id, text: WORDS[asked.language].askMore })));
  } else {
    title.textContent = step === "said_back" ? p("askChecking") : p("askDone");
    body.push(answerText(asked), hearButton(asked, "second"), askAnother());
  }
  askBox.replaceChildren(...(askInline ? [] : [head]), title, error, ...body);
  drawEarlier();
}
const askAnother = () => button(p("askAnother"), "second", () => { asked = null; drawAsk(); });
// The other questions, on the patient's own page only. An answer nobody has listened to yet opens in the box.
function drawEarlier() {
  if (!askInline) return;
  const list = mine.filter((q) => q !== asked).reverse(), items = list.map((q) => {
    const li = make("li");
    li.append(make("p", p("youSaid", q.said), "fine"));
    if (!q.answer) li.append(make("p", p("askSent", inSentence())));
    else if (q.state === "answered") li.append(button(p("askAnswered", inSentence()), "solid", () => { asked = q; drawAsk(); askBox.scrollIntoView({ block: "start" }); }));
    else li.append(answerText(q), hearButton(q, "second small"));
    return li;
  });
  $("earlier").hidden = !list.length;
  $("earlierList").replaceChildren(...items);
}
// Written in a language this person reads, if there is one: their own, or the doctor's.
function answerText(q) {
  const a = q.answer, own = reads !== q.language && reads === a.language;
  const el = make("p", own ? a.said : a.answer, "answerText");
  el.lang = own ? a.language : q.language;
  return el;
}

/* ---------- Speaking or typing ---------- */
const MIC = '<svg viewBox="0 0 48 48" aria-hidden="true"><g class="m"><rect x="18" y="6" width="12" height="23" rx="6"/><path d="M11 23a13 13 0 0 0 26 0M24 36v7"/></g><rect class="s" x="14" y="14" width="20" height="20"/></svg>';
function speakOrType(send, words = "") {
  const row = make("div", "", "speak"), mic = make("button", "", "mic"), now = make("div", "", "now"), status = make("span", p("askPress"));
  const drop = make("button", p("askTurnOff"), "second small"), typing = make("details"), form = make("form"), text = make("textarea");
  mic.type = drop.type = "button";
  mic.innerHTML = MIC;
  mic.setAttribute("aria-label", p("speak"));
  drop.hidden = true;
  drop.onclick = () => drawAsk();
  mic.onclick = async () => {
    if (askRecorder) return askRecorder.stop();
    askVoice?.abort();
    $("askError").textContent = "";
    mic.disabled = true;
    try {
      askRecorder = await openMic({
        wanted: () => mic.isConnected && askBox.open,
        hear: (level, seconds, loudest) => {
          mic.style.setProperty("--level", level.toFixed(2));
          const left = Math.ceil(MAX_SECONDS - seconds);
          status.textContent = seconds > 3 && loudest < 0.02 ? p("silent") : left <= 7 ? p("secondsLeft", left) : p("askListening");
        },
        done: (audio, seconds) => { askRecorder = null; if (mic.isConnected && askBox.open) send({ audio, seconds }); },
      });
      if (!askRecorder) return;
      row.dataset.voice = "recording";
      mic.setAttribute("aria-label", p("stopSpeaking"));
      drop.hidden = false;
    } catch (error) { typing.open = true; $("askError").textContent = p("mic")[error.name] ?? p("mic").other; }
    mic.disabled = false;
  };
  Object.assign(text, { rows: 2, maxLength: 600, value: words });
  text.setAttribute("aria-label", p("yourAnswer"));
  typing.open = Boolean(words);
  form.append(text, make("button", p("send"), "solid"));
  form.onsubmit = (event) => { event.preventDefault(); if (text.value.trim()) send({ text: text.value }); else text.focus(); };
  typing.append(make("summary", p("typeInstead")), form);
  now.append(status, drop);
  row.append(mic, now);
  return words ? [typing, row] : [row, typing];
}
function dropRecording() { const old = askRecorder; askRecorder = null; old?.drop(); }
async function askSend(url, fields) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const held = [...askBox.querySelectorAll("button:not(.askHead button), textarea, input")];
  for (const el of held) el.disabled = true;
  const status = askBox.querySelector(".now span"), row = askBox.querySelector(".speak");
  delete row.dataset.voice;
  status.textContent = p("askSending");
  $("askError").textContent = "";
  try {
    const body = await (await post(url, { body: form })).json();
    if (asked) Object.assign(asked, body); else mine.push(asked = body);
    drawAsk();
    askBox.querySelector("h2").focus({ preventScroll: true });
    drawDoctor();
    askLook();
  } catch (error) {
    if (error.code === "gone") return askLost(error);
    for (const el of held) el.disabled = false;
    status.textContent = p("askPress");
    $("askError").textContent = explainFailure(error);
  }
}

/* ---------- Waiting for the doctor ---------- */
async function askLook() {
  clearTimeout(askTimer);
  if (!mine.some((q) => q.state !== "understood")) return;
  const before = JSON.stringify(mine), shown = JSON.stringify(asked);
  try {
    const { questions } = await (await post("/api/ask/doctor", json({ to: doctor.to }))).json();
    // What was sent while this was on its way is newer than this news.
    if (before === JSON.stringify(mine)) {
      if (asked && !questions.some((q) => q.id === asked.id)) return askLost({ code: "gone", message: "" });
      mine = questions.map((q) => Object.assign(mine.find((old) => old.id === q.id) ?? {}, q));
      if (before !== JSON.stringify(mine)) {
        drawDoctor();
        // Only a change in the question on the screen draws it again, so speaking and typing are never interrupted.
        if (askBox.open && shown !== JSON.stringify(asked)) drawAsk(); else drawEarlier();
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
function hearButton(q, cls) {
  const b = button(p("askHear"), cls, async () => {
    if (askVoice) return askVoice.abort();
    dropRecording();
    askQuiet();
    const now = (askVoice = new AbortController());
    $("askError").textContent = "";
    b.textContent = p("gettingVoice");
    const failure = await playAsTheyCome(askPlayer, (onClip) => fetchClips("/api/ask/hear", json({ question: q.id, to: doctor.to }), onClip, now.signal), now.signal, () => { b.textContent = p("stopVoice"); });
    if (askVoice === now) askVoice = null;
    b.textContent = p("askHear");
    if (failure && !now.signal.aborted) $("askError").textContent = explainFailure(failure);
  });
  return b;
}
