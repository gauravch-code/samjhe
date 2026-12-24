// All state lives in this tab. Nothing is stored in the browser.
"use strict";
const $ = (id) => document.getElementById(id);
const SLOTS = { morning: ["सुबह", "Morning"], afternoon: ["दोपहर", "Afternoon"], evening: ["शाम", "Evening"], night: ["रात", "Night"] };
const PARTS = { amount: ["कितनी", "how much"], times: ["कब", "when"], food: ["खाना", "food"], days: ["कितने दिन", "number of days"] };
const UNITS = { tablet: "tablet", capsule: "capsule", ml: "ml", drop: "drop" };
const FOODS = { before: "before food", after: "after food", with: "with food" };
const MAX_SECONDS = 25;

let medicines = [], turn = 0, state = null, lastAudio = [], player = null, recorder = null, busy = false;

function make(tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function show(id) {
  for (const name of ["setup", "talk", "end"]) $(name).hidden = name !== id;
  $("restart").hidden = id === "setup";
  scrollTo(0, 0);
}
function problem(text) {
  $("problem").textContent = text || "";
  $("problem").hidden = !text;
}
function describe(m) {
  const unit = UNITS[m.unit] + (m.amount > 1 && m.unit !== "ml" ? "s" : "");
  return [`${m.amount} ${unit}`, m.times.map((t) => SLOTS[t][1].toLowerCase()).join(" and "),
    FOODS[m.food], m.days && `${m.days} day${m.days > 1 ? "s" : ""}`].filter(Boolean).join(", ");
}
function drawDay(box, m, language) {
  box.replaceChildren(...Object.keys(SLOTS).map((slot) => {
    const cell = make("div", "", `slot ${slot}`);
    if (m.times.includes(slot)) {
      const pills = make("span", "", "pills");
      if ((m.unit === "tablet" || m.unit === "capsule") && m.amount <= 3) {
        for (let n = 1; n <= m.amount; n++) pills.append(make("i"));
        if (m.amount % 1) pills.append(make("i", "", "half"));
        pills.setAttribute("role", "img");
        pills.setAttribute("aria-label", `${m.amount} ${UNITS[m.unit]}`);
      } else pills.textContent = `${m.amount} ${UNITS[m.unit]}`;
      cell.append(pills);
    }
    cell.append(make("span", SLOTS[slot][language]));
    return cell;
  }));
}

// Helper: enter and confirm
function drawList() {
  $("list").replaceChildren(...medicines.map((m, i) => {
    const li = make("li"), text = make("div"), remove = make("button", "Remove", "quiet");
    text.append(make("b", m.name), make("span", describe(m)));
    remove.onclick = () => { medicines.splice(i, 1); drawList(); };
    li.append(text, remove);
    return li;
  }));
  $("confirmRow").hidden = $("start").hidden = !medicines.length;
  $("confirm").checked = false;  // any change must be confirmed again
  $("start").disabled = true;
}
$("confirm").onchange = () => { $("start").disabled = !$("confirm").checked; };
$("form").onsubmit = (event) => {
  event.preventDefault();
  const times = [...document.querySelectorAll("[name=times]:checked")].map((box) => box.value);
  if (!times.length) return problem("Choose at least one time of day.");
  problem();
  medicines.push({ name: $("name").value.trim(), amount: Number($("amount").value), unit: $("unit").value,
    times, food: $("food").value || null, days: Number($("days").value) || null });
  $("form").reset();
  drawList();
};
$("example").onclick = () => {
  problem();
  medicines = [
    { name: "Example Tablet A", amount: 1, unit: "tablet", times: ["night"], food: "after", days: 5 },
    { name: "Example Capsule B", amount: 1, unit: "capsule", times: ["morning", "night"], food: "before", days: 7 },
  ];
  drawList();
};

// Voice out
function silence() { if (player) { player.pause(); player = null; } }
async function play(clips) {
  silence();
  for (const clip of clips) {
    const mine = player = new Audio(`data:audio/wav;base64,${clip}`);
    try {
      await mine.play();
      await new Promise((done) => { mine.onended = mine.onpause = mine.onerror = done; });
    } catch { return; }
    if (player !== mine) return;
  }
}

// Patient: listen, then say it back
async function call(url, options) {
  problem();
  setBusy(true);
  try {
    const response = await fetch(url, options);
    const body = await response.json();
    if (!response.ok) throw new Error(body.error || "Something went wrong. Please try again.");
    return body;
  } catch (error) {
    problem(error instanceof TypeError ? "Could not reach the app. Is it still running?" : error.message);
    return null;
  } finally { setBusy(false); }
}
function setBusy(on) {
  busy = on;
  for (const id of ["mic", "again", "next", "start"]) $(id).disabled = on;
  $("micText").textContent = on ? "रुकिए" : "बोलिए";
}
function drawParts() {
  $("parts").replaceChildren(...state.parts.map((part) => {
    const verdict = state.verdicts[part];
    return make("li", PARTS[part][0], verdict ? (verdict === "correct" ? "correct" : "again") : "");
  }));
}
function speakOut(body) {
  $("words").textContent = body.text;
  lastAudio = body.audio;
  if (body.voice_error) problem(`The voice is not working. ${body.voice_error}`);
  play(body.audio);
}
async function begin() {
  const medicine = medicines[turn];
  state = { medicine, attempt: 1, correct: [], verdicts: {}, parts: [], hard: new Set(), outcome: "not finished", question: false };
  medicine.result = state;
  show("talk");
  $("count").textContent = `दवा ${turn + 1} / ${medicines.length}`;
  $("medicine").textContent = medicine.name;
  $("words").textContent = $("said").textContent = "";
  $("next").hidden = true;
  $("mic").hidden = $("typing").hidden = false;
  $("parts").replaceChildren();
  $("day").className = "";
  drawDay($("day"), medicine, 0);
  const current = state;
  const { result, ...facts } = medicine;
  const body = await call("/api/explain", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(facts) });
  if (state !== current) return;
  if (!body) { $("mic").hidden = $("typing").hidden = true; return; }
  state.parts = body.parts;
  drawParts();
  speakOut(body);
}
async function send(fields) {
  silence();
  $("day").className = "secret";
  const { result, ...facts } = state.medicine;
  const form = new FormData();
  form.set("medicine", JSON.stringify(facts));
  form.set("attempt", state.attempt);
  form.set("already_correct", state.correct.join(","));
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const current = state;
  const body = await call("/api/check", { method: "POST", body: form });
  if (!body || state !== current) return;
  $("said").textContent = body.said ? `आपने कहा: ${body.said}` : "";
  if (body.next !== "again") {
    state.verdicts = body.verdicts;
    state.correct = state.parts.filter((part) => body.verdicts[part] === "correct");
    for (const part of state.parts) if (body.verdicts[part] !== "correct") state.hard.add(part);
    state.question = state.question || body.question;
    state.attempt++;
    drawParts();
  }
  if (body.next === "retry") $("day").className = "";
  if (body.next === "done" || body.next === "helper") {
    state.outcome = body.next;
    $("day").className = "";
    $("mic").hidden = $("typing").hidden = true;
    $("next").hidden = false;
  }
  speakOut(body);
}
$("mic").onclick = async () => {
  if (busy) return;
  if (recorder) return recorder.stop();
  silence();
  problem();
  $("day").className = "secret";  // no peeking while answering
  $("mic").disabled = true;
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    $("mic").disabled = false;
    $("typing").open = true;
    return problem("The microphone is blocked. Allow it in the browser, or type the answer.");
  }
  $("mic").disabled = false;
  const chunks = [], started = Date.now(), current = state;
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (event) => chunks.push(event.data);
  const timer = setTimeout(() => recorder?.stop(), MAX_SECONDS * 1000);
  recorder.onstop = () => {
    clearTimeout(timer);
    stream.getTracks().forEach((track) => track.stop());
    const type = recorder.mimeType || "audio/webm";
    recorder = null;
    $("mic").className = "";
    $("micText").textContent = "बोलिए";
    if (state === current) send({ audio: new Blob(chunks, { type }), seconds: (Date.now() - started) / 1000 });
  };
  recorder.start();
  $("mic").className = "on";
  $("micText").textContent = "हो गया";
};
$("typed").onsubmit = (event) => {
  event.preventDefault();
  const text = $("answer").value.trim();
  if (!text || busy || recorder) return;
  $("answer").value = "";
  send({ text });
};
$("again").onclick = () => {
  if (recorder) return;
  if (!state.parts.length) return begin();
  $("day").className = "";
  play(lastAudio);
};
$("start").onclick = () => { turn = 0; begin(); };
$("next").onclick = () => { silence(); if (++turn < medicines.length) begin(); else finish(); };

// Helper: what to do next
function finish() {
  const help = medicines.filter((m) => m.result.outcome !== "done").length;
  $("endTitle").textContent = help ? `Explain ${help} medicine${help > 1 ? "s" : ""} again` : "The patient said everything back correctly";
  $("results").replaceChildren(...medicines.map((m) => {
    const card = make("article", "", "result"), day = make("div", "", "mini"), r = m.result;
    drawDay(day, m, 1);
    const left = r.parts.filter((part) => r.verdicts[part] !== "correct");
    const names = (parts) => parts.map((part) => PARTS[part][1]).join(", ");
    const note = r.question ? "The patient asked a question or mentioned a symptom. Please talk to the doctor or pharmacist."
      : left.length ? `Still not clear: ${names(left)}. Please explain this in person.`
      : r.hard.size ? `Said back correctly after a second explanation. Hard part: ${names([...r.hard])}.`
      : "Said back correctly the first time.";
    card.append(day, make("h2", m.name), make("p", describe(m)), make("p", note));
    return card;
  }));
  show("end");
}
$("print").onclick = () => print();
$("restart").onclick = () => {
  if (recorder) { state = null; recorder.stop(); }
  silence(); problem();
  state = null; medicines = [];
  $("answer").value = "";
  drawList(); show("setup");
};
