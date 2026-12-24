// All state lives in this tab. Nothing is stored in the browser.
"use strict";
const $ = (id) => document.getElementById(id);
const SLOTS = { morning: ["सुबह", "Morning"], afternoon: ["दोपहर", "Afternoon"], evening: ["शाम", "Evening"], night: ["रात", "Night"] };
const PARTS = { amount: ["कितनी", "how much"], times: ["कब", "when"], food: ["खाना", "food"], days: ["कितने दिन", "how many days"] };
const UNITS = { tablet: "tablet", capsule: "capsule", ml: "ml", drop: "drop" };
const FOODS = { before: "before food", after: "after food", with: "with food" };
const MAX_SECONDS = 25;

let medicines = [], turn = 0, state = null, lastAudio = [], player = null, recorder = null, busy = false, drafts = [], draftCount = 0;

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
// The sun's path over one day, with a pill at each time it is taken.
const SVG = "http://www.w3.org/2000/svg";
const POINTS = { morning: [75, 180, 62, 138], afternoon: [225, 80, 225, 42], evening: [375, 180, 398, 138], night: [525, 280, 525, 238] };
function draw(tag, attributes, text) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  if (text) el.textContent = text;
  return el;
}
function drawDay(box, m, language) {
  const svg = draw("svg", { viewBox: "0 0 600 320" });
  let path = "";
  for (let x = -900; x <= 1500; x += 6) path += `${path ? "L" : "M"}${x} ${(180 - 100 * Math.cos(((x - 225) / 300) * Math.PI)).toFixed(1)}`;
  svg.append(draw("path", { d: path, class: "path" }));
  for (const [slot, [x, y, labelX, labelY]] of Object.entries(POINTS)) {
    const on = m.times.includes(slot);
    svg.append(draw("text", { x: labelX, y: labelY, class: `${slot === "night" ? "low" : ""} ${on ? "" : "off"}` }, SLOTS[slot][language]));
    if (!on) { svg.append(draw("circle", { cx: x, cy: y, r: 7, class: "dot" })); continue; }
    const g = draw("g", { class: "pill" });
    const solid = m.unit === "tablet" || m.unit === "capsule";
    const count = solid && m.amount <= 3 ? Math.ceil(m.amount) : 0;
    if (count) for (let n = 0; n < count; n++) {
      const left = x - (count * 50 - 6) / 2 + n * 50, half = n + 1 > m.amount;
      g.append(draw("rect", { x: left, y: y - 12, width: 44, height: 24, rx: 12, fill: "#fff", stroke: "#111318", "stroke-width": 2.5, ...(half && { "stroke-dasharray": "4 4" }) }));
      g.append(draw("path", { d: `M${left + 22} ${y - 12}h-10a12 12 0 0 0 0 24h10z`, fill: "#d4111f", stroke: "#111318", "stroke-width": 2.5 }));
    } else {
      g.append(draw("rect", { x: x - 48, y: y - 18, width: 96, height: 36, rx: 18, fill: "#fff", stroke: "#111318", "stroke-width": 2.5 }));
      g.append(draw("text", { x, y: y + 8, style: "font-size:21px;fill:#111318" }, `${m.amount} ${UNITS[m.unit]}`));
    }
    svg.append(g);
  }
  box.replaceChildren(svg);
}

// Helper: enter and confirm
function drawList() {
  $("list").replaceChildren(...medicines.map((m, i) => {
    const li = make("li"), remove = make("button", "Remove", "link");
    remove.onclick = () => { medicines.splice(i, 1); drawList(); };
    li.append(make("b", m.name), make("span", describe(m)), remove);
    return li;
  }));
  $("ready").hidden = !medicines.length || drafts.length > 0;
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
  nextDraft();
};
$("skip").onclick = () => { problem(); nextDraft(); };

// Drafts from a photo go through the form one by one, so each is checked by a person.
function nextDraft() {
  drafts.shift();
  showDraft();
  drawList();
  if (draftCount && !drafts.length) { draftCount = 0; if (medicines.length) $("ready").scrollIntoView({ block: "center" }); }
}
function showDraft() {
  $("form").reset();
  document.querySelectorAll(".blank").forEach((el) => el.classList.remove("blank"));
  const draft = drafts[0];
  $("written").hidden = !draft?.written;
  $("note").hidden = $("skip").hidden = !draft;
  $("add").textContent = draft ? "This matches the paper" : "Add medicine";
  $("formTitle").textContent = draft ? `Check medicine ${draftCount - drafts.length + 1} of ${draftCount}` : medicines.length ? "Add another medicine" : "Or type a medicine";
  if (!draft) return;
  $("written").textContent = draft.written;
  $("name").value = draft.name;
  $("amount").value = draft.amount ?? "";
  $("unit").value = draft.unit ?? "";
  $("food").value = draft.food ?? "";
  $("days").value = draft.days ?? "";
  for (const box of document.querySelectorAll("[name=times]")) box.checked = draft.times.includes(box.value);
  const empty = [];
  const mark = (id, missing) => { if (missing) { $(id).closest(".field").classList.add("blank"); empty.push(id); } };
  mark("amount", draft.amount === null || draft.unit === null);
  mark("food", draft.food === null);
  mark("days", draft.days === null);
  if (!draft.times.length) document.querySelector("fieldset.field").classList.add("blank");
  $("note").textContent = draft.note || (empty.length || !draft.times.length ? "Fields with a red line were not found. Check the paper and fill them in." : "Compare every field with the paper.");
}
let previewUrl = "";
function clearPreview() {
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  $("preview").removeAttribute("src");
  $("preview").hidden = true;
}
$("photo").onchange = async () => {
  const file = $("photo").files[0];
  $("photo").value = "";
  if (!file || busy) return;
  clearPreview();
  if (file.type.startsWith("image/")) {
    $("preview").src = previewUrl = URL.createObjectURL(file);
    $("preview").hidden = false;
  }
  const title = $("dropTitle").textContent;
  $("dropTitle").textContent = "Reading the prescription…";
  $("drop").classList.add("busy");
  const form = new FormData();
  form.set("photo", file);
  const body = await call("/api/read", { method: "POST", body: form });
  $("dropTitle").textContent = title;
  $("drop").classList.remove("busy");
  if (!body) return;
  if (!body.drafts.length) return problem("No medicines were found in that photo. Try a clearer one, or type them.");
  drafts = body.drafts;
  draftCount = drafts.length;
  showDraft();
  drawList();
  $("form").scrollIntoView({ block: "start" });
};
$("example").onclick = () => {
  problem();
  drafts = []; draftCount = 0;
  medicines = [
    { name: "Example Tablet A", amount: 1, unit: "tablet", times: ["night"], food: "after", days: 5 },
    { name: "Example Capsule B", amount: 1, unit: "capsule", times: ["morning", "night"], food: "before", days: 7 },
  ];
  showDraft();
  drawList();
  $("ready").scrollIntoView({ block: "center" });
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
  for (const id of ["mic", "again", "next", "photo", "example", "add", "skip"]) $(id).disabled = on;
  $("start").disabled = on || !$("confirm").checked;
  $("micText").textContent = on ? "रुकिए" : "बोलिए";
}
function mark(good) {
  const svg = draw("svg", { viewBox: "0 0 24 24", role: "img", "aria-label": good ? "सही" : "फिर से" });
  svg.append(draw("path", { d: good ? "M4 13l5 5L20 6" : "M19 12a7 7 0 1 1-2-5M18 2v6h-6" }));
  return svg;
}
function drawFacts() {
  $("facts").replaceChildren(...state.facts.map(({ part, value }) => {
    const verdict = state.verdicts[part], row = make("div", "", verdict ? (verdict === "correct" ? "ok" : "redo") : "");
    row.append(make("dt", PARTS[part][0]), make("dd", value));
    if (verdict) row.append(mark(verdict === "correct"));
    return row;
  }));
}
function showAnswering(on) { for (const id of ["mic", "micText", "typing"]) $(id).hidden = !on; }
function hideAnswers(on) {  // no peeking while the patient answers
  $("talk").classList.toggle("secret", on);
  if (on) $("words").textContent = state.ask;  // the explanation contains the answer
  drawDay($("day"), on ? { ...state.medicine, times: [] } : state.medicine, 0);
}
function speakOut(body, words = body.text) {
  if (body.ask) state.ask = body.ask;
  $("words").textContent = words;
  lastAudio = body.audio;
  if (body.voice_error) problem(`The voice is not working. ${body.voice_error}`);
  play(body.audio);
}
async function begin() {
  const medicine = medicines[turn];
  state = { medicine, attempt: 1, correct: [], verdicts: {}, facts: [], ask: "", hard: new Set(), outcome: "not finished", question: false };
  medicine.result = state;
  show("talk");
  $("count").textContent = `दवा ${turn + 1} / ${medicines.length}`;
  $("medicine").textContent = medicine.name;
  $("words").textContent = $("said").textContent = "";
  $("next").hidden = true;
  showAnswering(true);
  $("facts").replaceChildren();
  hideAnswers(false);
  const current = state;
  const { result, ...facts } = medicine;
  const body = await call("/api/explain", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(facts) });
  if (state !== current) return;
  if (!body) { showAnswering(false); return; }
  state.facts = body.facts;
  drawFacts();
  speakOut(body, body.ask);
}
async function send(fields) {
  silence();
  hideAnswers(true);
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
    state.correct = state.facts.map((fact) => fact.part).filter((part) => body.verdicts[part] === "correct");
    for (const { part } of state.facts) if (body.verdicts[part] !== "correct") state.hard.add(part);
    state.question = state.question || body.needs_help;
    state.attempt++;
    drawFacts();
  }
  if (body.next === "retry") hideAnswers(false);
  if (body.next === "done" || body.next === "helper") {
    state.outcome = body.next;
    hideAnswers(false);
    showAnswering(false);
    $("next").hidden = false;
  }
  speakOut(body);
}
$("mic").onclick = async () => {
  if (busy) return;
  if (recorder) return recorder.stop();
  silence();
  problem();
  hideAnswers(true);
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
  if (!state.facts.length) return begin();
  hideAnswers(false);
  play(lastAudio);
};
$("start").onclick = () => { turn = 0; begin(); };
$("next").onclick = () => { silence(); if (++turn < medicines.length) begin(); else finish(); };

// Helper: what to do next
function finish() {
  const help = medicines.filter((m) => m.result.outcome !== "done").length;
  $("endTitle").textContent = help ? `Explain ${help} medicine${help > 1 ? "s" : ""} again` : "The patient said everything back correctly";
  $("results").replaceChildren(...medicines.map((m) => {
    const card = make("article", "", "result"), day = make("div", "", "sun"), text = make("div"), r = m.result;
    drawDay(day, m, 1);
    const left = r.facts.map((fact) => fact.part).filter((part) => r.verdicts[part] !== "correct");
    const names = (parts) => parts.map((part) => PARTS[part][1]).join(", ");
    const note = r.question ? "The patient asked a question or mentioned a symptom. Please talk to the doctor or pharmacist."
      : left.length ? `Still not clear: ${names(left)}. Please explain this in person.`
      : r.hard.size ? `Said back correctly after a second explanation. Hard part: ${names([...r.hard])}.`
      : "Said back correctly the first time.";
    text.append(make("h2", m.name), make("p", describe(m)), make("p", note, r.outcome === "done" ? "" : "todo"));
    card.append(day, text);
    return card;
  }));
  show("end");
}
$("print").onclick = () => print();
$("restart").onclick = () => {
  if (recorder) { state = null; recorder.stop(); }
  silence(); problem();
  state = null; medicines = []; drafts = []; draftCount = 0;
  clearPreview(); showDraft();
  $("answer").value = "";
  drawList(); show("setup");
};

drawDay($("cover"), { times: ["morning", "night"], unit: "capsule", amount: 1 }, 0);
