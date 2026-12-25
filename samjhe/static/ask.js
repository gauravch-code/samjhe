// "Ask the doctor": one question at a time, in the patient's own language, answered by a person.
"use strict";
let doctor = null;   // whose link this is
let asked = null;    // the question that was sent, and how far it is
let askAbout = () => [], askQuiet = () => {}, askKeep = false, askTimer = null, askRecorder = null;
const doctorName = () => (doctor.practice ? p("practiceName") : doctor.name);
const inSentence = () => (doctor.practice ? p("practiceInside") : doctor.name);
const askBox = make("dialog", "", "ask patient");
document.body.append(askBox);

// Called once by each page. `about` gives the medicines, `quiet` stops the page's own voice, `keep` is for the patient's own phone.
async function meetDoctor(to, { about, quiet, keep = false }) {
  const body = await (await post("/api/ask/doctor", askJson({ to }))).json();
  doctor = { ...body, to };
  [askAbout, askQuiet, askKeep] = [about, quiet, keep];
  if (keep) {
    try { const old = JSON.parse(localStorage.getItem("asked")); if (old?.to === to) { asked = { ...old, state: "waiting", said: "", here: false, answer: null }; askLook(); } } catch { /* nothing was kept */ }
  }
  drawDoctor();
}
const askJson = (body) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
// Only where to find the question is kept on the phone, never what was said.
function askRemember() {
  if (!askKeep) return;
  try { if (asked) localStorage.setItem("asked", JSON.stringify({ id: asked.id, to: asked.to, language: asked.language })); else localStorage.removeItem("asked"); } catch { /* it still works while the page is open */ }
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
  if (words && (!asked || asked.state === "understood")) asked = null;
  drawAsk(asked ? "" : words);
  if (!askBox.open) askBox.showModal();
  askBox.scrollTop = 0;
}
function closeAsk() { askBox.close(); }
askBox.onclose = () => { dropRecording(); askVoice?.abort(); if (asked?.state === "understood") { asked = null; askRemember(); } drawDoctor(); };

function drawAsk(words = "") {
  dropRecording();
  askVoice?.abort();
  askBox.lang = reads;
  const head = make("div", "", "askHead"), who = make("p"), close = make("button", p("close"), "second small");
  who.append(make("b", doctorName()), make("span", doctorIs(), doctor.practice ? "pretend" : ""));
  close.type = "button";
  close.onclick = closeAsk;
  head.append(who, close);
  const title = make("h2"), body = [], error = make("p", "", "error"), note = (text, cls = "fine") => { const el = make("p", text, cls); body.push(el); return el; };
  error.id = "askError";
  error.setAttribute("role", "alert");
  title.tabIndex = -1;
  const step = asked?.state ?? "say";
  if (step === "say") {
    title.textContent = p("askWhat");
    body.push(...speakOrType((fields) => askSend("/api/ask", { to: doctor.to, language: patient, medicines: JSON.stringify(askAbout()), who: askWho, ...fields }), words));
    const name = make("div", "", "field"), label = make("label", p("whoLabel")), input = make("input");
    Object.assign(input, { id: "askWho", maxLength: 60, autocomplete: "off", value: askWho });
    input.oninput = () => { askWho = input.value; };
    label.htmlFor = "askWho";
    name.append(label, input);
    body.push(name);
    note(p("askUrgent"), "urgent");
    note(p("askKept"));
  } else if (step === "waiting") {
    title.textContent = p("askSent", inSentence());
    if (asked.said) note(p("youSaid", asked.said), "mine");
    note(asked.here ? p("askHere") : p("askAway"), "");
    note(p("askUrgent"), "urgent");
  } else if (step === "answered") {
    title.textContent = p("askAnswered", inSentence());
    body.push(answerText(), hearButton("solid big"));
    note(p("askBack"), "next");
    body.push(...speakOrType((fields) => askSend("/api/ask/back", { question: asked.id, ...fields })));
    const more = make("button", p("askMore"), "second");
    more.type = "button";
    more.onclick = () => askSend("/api/ask/back", { question: asked.id, text: WORDS[asked.language].askMore });
    body.push(more);
  } else {
    title.textContent = step === "said_back" ? p("askChecking") : p("askDone");
    body.push(answerText(), hearButton("second"));
    if (step === "understood") {
      const another = make("button", p("askAnother"), "second");
      another.type = "button";
      another.onclick = () => { asked = null; askRemember(); drawAsk(); };
      body.push(another);
    }
  }
  askBox.replaceChildren(head, title, error, ...body);
  title.focus({ preventScroll: true });
}
let askWho = "";
// Written in a language this person reads, if there is one: their own, or the doctor's.
function answerText() {
  const a = asked.answer, own = reads !== asked.language && reads === a.language;
  const el = make("p", own ? a.said : a.answer, "answerText");
  el.lang = own ? a.language : asked.language;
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
  const form = new FormData(), language = patient;
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const held = [...askBox.querySelectorAll("button:not(.askHead button), textarea, input")];
  for (const el of held) el.disabled = true;
  const status = askBox.querySelector(".now span"), row = askBox.querySelector(".speak");
  delete row.dataset.voice;
  status.textContent = p("askSending");
  $("askError").textContent = "";
  try {
    const body = await (await post(url, { body: form })).json();
    asked = body.question ? { id: body.question, to: doctor.to, language, state: "waiting", said: body.said, here: body.here, answer: null } : { ...asked, state: body.state };
    askRemember();
    drawAsk();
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
  const mine = asked;
  if (!mine || mine.state === "understood") return;
  try {
    const body = await (await post("/api/ask/news", askJson({ question: mine.id }))).json();
    if (asked !== mine) return;
    const changed = body.state !== mine.state || body.answer?.answer !== mine.answer?.answer || (mine.state === "waiting" && (body.here !== mine.here || body.said !== mine.said));
    Object.assign(mine, body);
    if (changed) { askRemember(); drawDoctor(); if (askBox.open) drawAsk(); }
  } catch (error) {
    if (asked !== mine) return;
    if (error.code === "gone") return askLost(error);
  }
  askTimer = setTimeout(askLook, 4000);
}
function askLost(error) {
  asked = null;
  askRemember();
  drawDoctor();
  if (askBox.open) { drawAsk(); $("askError").textContent = explainFailure(error); }
}

/* ---------- Hearing the answer ---------- */
const askPlayer = new Audio();
let askVoice = null;
function hearButton(cls) {
  const b = make("button", p("askHear"), cls);
  b.type = "button";
  b.onclick = async () => {
    if (askVoice) return askVoice.abort();
    dropRecording();
    const mine = (askVoice = new AbortController());
    $("askError").textContent = "";
    b.textContent = p("gettingVoice");
    const failure = await playAsTheyCome(askPlayer, (onClip) => fetchClips("/api/ask/hear", askJson({ question: asked.id, to: doctor.to }), onClip, mine.signal), mine.signal, () => { b.textContent = p("stopVoice"); });
    if (askVoice === mine) askVoice = null;
    b.textContent = p("askHear");
    if (failure && !mine.signal.aborted) $("askError").textContent = explainFailure(failure);
  };
  return b;
}
