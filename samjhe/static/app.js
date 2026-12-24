// Everything lives in this tab. Nothing is stored in the browser.
"use strict";
const $ = (id) => document.getElementById(id);
const PARTS = { amount: ["कितनी", "how much"], times: ["कब", "when"], food: ["खाना", "food"], days: ["कितने दिन", "how many days"] };
const UNITS = { tablet: "tablet", capsule: "capsule", ml: "ml", drop: "drop" };
const FOODS = { before: "before food", after: "after food", with: "with food" };
const TYPES = ["image/jpeg", "image/png", "application/pdf"];
const MAX_SECONDS = 25;

let medicines = [], inPerson = [];          // the sheet
let drafts = [], draftCount = 0, correcting = false, editing = null; // the form
let turn = 0, state = null, busy = false;   // the conversation

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const chosen = () => [...document.querySelectorAll("[name=times]:checked")].map((box) => box.value);
function make(tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function show(id) {
  for (const section of document.querySelectorAll("main > section")) section.hidden = section.id !== id;
  $("clear").hidden = id === "start" || id === "reading";
  $("stop").hidden = id !== "talk";
  document.body.dataset.screen = id;
  scrollTo(0, 0);
  if (id === "start") drawStory();
  $(id).querySelector("h1:not([hidden] h1)")?.focus({ preventScroll: true });
}
function describe(m) {
  const unit = UNITS[m.unit] + (m.amount > 1 && m.unit !== "ml" ? "s" : "");
  return [`${m.amount} ${unit}`, m.times.map((t) => SLOTS[t][1].toLowerCase()).join(", "), FOODS[m.food], m.days && plural(m.days, "day")].filter(Boolean).join("; ");
}
function explainFailure(error) {
  if (!navigator.onLine) return "This device is offline. Reconnect, then try again.";
  if (error instanceof TypeError || error instanceof SyntaxError) return "This page lost contact with the app. Check that the app is still running, then try again.";
  return error.message;
}
async function post(url, options, signal) {
  const response = await fetch(url, { method: "POST", signal, ...options });
  if (response.ok) return response;
  throw new Error((await response.json()).error || "Something went wrong here. Try again.");
}

/* ---------- Photo ---------- */
let photoUrl = "", reading = null;
function dropPhoto() {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = "";
  $("paper").hidden = true;
  $("preview").removeAttribute("src");
}
// "reading" can also be started again from the desk, so remember where to return.
async function readPhoto(file) {
  const refuse = (text) => { $("startError").textContent = text; scrollTo(0, 0); };
  $("startError").textContent = "";
  if (!TYPES.includes(file.type)) return refuse(`“${file.name.split(".").pop().toUpperCase()}” files cannot be read. Use a JPG or PNG photo, or a PDF.`);
  if (file.size > 10_000_000) return refuse(`That file is ${Math.round(file.size / 1e6)} MB. The limit is 10 MB.`);
  if (!file.size) return refuse("That file is empty. Choose it again.");
  dropPhoto();
  photoUrl = URL.createObjectURL(file);
  $("open").href = photoUrl;
  $("preview").hidden = file.type === "application/pdf";
  if (!$("preview").hidden) $("preview").src = photoUrl;
  show("reading");
  const began = Date.now();
  const tick = () => { const s = Math.round((Date.now() - began) / 1000); $("readingTime").textContent = s < 12 ? "Usually takes 5 to 10 seconds." : `Still working, ${s} seconds so far. It stops by itself after about a minute.`; };
  tick();
  const timer = setInterval(tick, 1000), mine = reading = new AbortController(), form = new FormData();
  form.set("photo", file);
  try {
    const body = await (await post("/api/read", { body: form }, mine.signal)).json();
    if (!body.drafts.length) {
      show("start");
      $("startError").textContent = "No medicines were found in that photo. Get closer, keep the page flat, or type them instead.";
      return;
    }
    drafts = body.drafts;
    draftCount = drafts.length;
    $("paper").hidden = false;
    openDesk();
    $("warning").textContent = body.left_out ? `Some lines did not match the paper and were left out. ${plural(draftCount, "medicine")} found: count them on the paper and add any that are missing.` : "";
  } catch (error) {
    show("start");
    if (!mine.signal.aborted) $("startError").textContent = explainFailure(error);
  } finally { clearInterval(timer); if (reading === mine) reading = null; }
}
$("photo").onchange = () => { const file = $("photo").files[0]; $("photo").value = ""; if (file) readPhoto(file); };
$("cancel").onclick = () => reading?.abort();

/* ---------- Form ---------- */
// Long names wrap and stay fully visible.
function growName() { $("name").style.height = "auto"; $("name").style.height = `${$("name").scrollHeight + 1}px`; }
$("name").addEventListener("input", growName);
$("name").onkeydown = (event) => { if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); $("form").requestSubmit(); } };
addEventListener("resize", growName);
function openDesk() { fillForm(); drawList(); show("desk"); growName(); if (!drafts.length) $("name").focus({ preventScroll: true }); }
function drawPath() { drawDay($("path"), { times: chosen(), unit: $("unit").value, amount: Number($("amount").value) }, 1); }
function setError(id, text) {
  $(`${id}Error`).textContent = text;
  const input = $(id);
  if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
}
function fillForm() {
  const draft = drafts[0], from = editing ?? draft;
  for (const id of ["name", "when", "amount", "days"]) setError(id, "");
  $("form").reset();
  $("manual").hidden = !(draft?.in_person && !correcting && !editing);
  $("form").hidden = !$("manual").hidden;
  const place = `${draftCount - drafts.length + 1} of ${draftCount}`;
  if (!$("manual").hidden) {
    $("manualTitle").textContent = `Medicine ${place}: explain this one yourself`;
    $("manualWritten").textContent = draft.written || draft.name;
    $("manualWhy").textContent = `${draft.in_person} Samjhe? cannot check that kind of instruction yet. It will be listed on the final sheet so it is not forgotten.`;
    return;
  }
  $("formTitle").textContent = editing ? "Correct this medicine" : draft ? `Medicine ${place}: compare it with the paper` : medicines.length ? "Add another medicine" : "Add the first medicine";
  $("written").textContent = !editing && draft ? draft.written : "";
  $("add").textContent = editing ? "Save the correction" : draft ? "It matches the paper" : "Add medicine";
  $("skip").hidden = !editing && !draft;
  $("skip").textContent = editing ? "Cancel" : "Not a medicine. Skip";
  if (from) {
    $("name").value = from.name;
    $("amount").value = from.amount ?? "";
    $("unit").value = from.unit ?? "tablet";
    $("food").value = from.food ?? "";
    $("days").value = from.days ?? "";
    for (const box of document.querySelectorAll("[name=times]")) box.checked = from.times.includes(box.value);
    if (!editing) {
      if (from.amount === null || from.unit === null) setError("amount", "Not found on the paper. Fill it in.");
      if (!from.times.length) setError("when", "The paper does not name the times. Ask the prescriber if you are unsure.");
    }
  }
  drawPath();
  growName();
}
function moveOn() {
  if (editing) editing = null; else { drafts.shift(); correcting = false; }
  fillForm();
  drawList();
  if (drafts.length) { scrollTo(0, 0); ($("form").hidden ? $("manualTitle") : $("formTitle")).focus({ preventScroll: true }); }
  else if (draftCount) { draftCount = 0; $("listTitle").scrollIntoView({ block: "start" }); $("confirm").focus({ preventScroll: true }); }
  else $("name").focus();
}
$("form").onsubmit = (event) => {
  event.preventDefault();
  const name = $("name").value.trim().replace(/\s+/g, " "), times = chosen(), amount = Number($("amount").value), days = $("days").value;
  const twin = medicines.find((m) => m !== editing && m.name.toLowerCase() === name.toLowerCase());
  setError("name", !name ? "Write the name as it is printed." : twin ? "This name is already on the sheet. Correct that one, or add the strength here to tell them apart." : "");
  setError("when", times.length ? "" : "Tap at least one time of day.");
  setError("amount", !$("amount").value ? "How much is taken each time?" : amount < 0.5 || amount > 100 || amount % 0.5 ? "Use a number from 0.5 to 100, in halves." : "");
  setError("days", days && (!Number.isInteger(+days) || days < 1 || days > 365) || $("days").validity.badInput ? "Use whole days, from 1 to 365." : "");
  const wrong = $("form").querySelector("[aria-invalid]");
  if (wrong) return (wrong.id === "when" ? wrong.querySelector("input") : wrong).focus();
  const medicine = { name, amount, unit: $("unit").value, times, food: $("food").value || null, days: Number(days) || null };
  if (editing) medicines[medicines.indexOf(editing)] = medicine; else medicines.push(medicine);
  moveOn();
};
$("form").addEventListener("input", drawPath);
$("skip").onclick = moveOn;
$("inPerson").onclick = () => { inPerson.push({ name: drafts[0].name, written: drafts[0].written, why: drafts[0].in_person }); moveOn(); };
$("editManual").onclick = () => { correcting = true; fillForm(); $("name").focus(); };

function drawList() {
  const row = (item, text, buttons) => { const li = make("li"), right = make("span", "", "tools"); right.append(...buttons); li.append(make("b", item.name), make("span", text), right); return li; };
  const button = (label, name, act) => { const b = make("button", label, "link"); b.setAttribute("aria-label", `${label} ${name}`); b.onclick = act; return b; };
  $("list").replaceChildren(
    ...medicines.map((m) => row(m, describe(m), [
      button("Correct", m.name, () => { editing = m; fillForm(); $("form").scrollIntoView({ block: "start" }); $("name").focus({ preventScroll: true }); }),
      button("Remove", m.name, () => { medicines = medicines.filter((other) => other !== m); if (editing === m) { editing = null; fillForm(); } drawList(); $("listTitle").focus(); })])),
    ...inPerson.map((m) => row(m, `Explain in person. ${m.why}`, [button("Remove", m.name, () => { inPerson = inPerson.filter((other) => other !== m); drawList(); $("listTitle").focus(); })])));
  const total = medicines.length + inPerson.length;
  $("empty").hidden = total > 0;
  $("listTitle").textContent = total ? `${plural(total, "medicine")} on the sheet` : "No medicines yet";
  $("handover").hidden = !medicines.length || drafts.length > 0;
  $("confirmText").textContent = total === 1 ? "There is 1 medicine on the paper, and I checked it." : `There are ${total} medicines on the paper, and I checked each one.`;
  $("confirm").checked = false;  // any change must be confirmed again
  $("begin").disabled = true;
}
$("listTitle").tabIndex = -1;
$("confirm").onchange = () => { $("begin").disabled = !$("confirm").checked; };
$("type").onclick = openDesk;
$("example").onclick = $("example2").onclick = () => {
  medicines = [
    { name: "Example Tablet A", amount: 1, unit: "tablet", times: ["night"], food: "after", days: 5 },
    { name: "Example Capsule B", amount: 1, unit: "capsule", times: ["morning", "night"], food: "before", days: 7 },
  ];
  openDesk();
  $("listTitle").scrollIntoView({ block: "center" });
  $("confirm").focus({ preventScroll: true });
};

/* ---------- Voice out: clips play in order, each as soon as it arrives ---------- */
let voice = null, sound = null;
function silence() { voice?.wake?.(); voice = null; if (sound) { sound.pause(); sound = null; } }
async function playVoice(v) {
  silence();
  voice = v;
  for (let i = 0; voice === v; ) {
    if (i < v.clips.length) {
      sound = new Audio(`data:audio/wav;base64,${v.clips[i++]}`);
      setStatus("playing");
      const mine = sound, over = new Promise((done) => { mine.onended = mine.onpause = mine.onerror = done; });
      try { await mine.play(); await over; } catch { break; }
    } else if (v.done) break;
    else await new Promise((wake) => { v.wake = wake; });
  }
  if (voice === v) { voice = sound = null; setStatus("ready"); }
}

/* ---------- Talking with the patient ---------- */
const STATUS = {
  loading: ["सुनिए", "आवाज़ आ रही है…"], playing: ["सुनिए", "बीच में भी बोल सकते हैं"], ready: ["बोलिए", "बटन दबाकर बताइए"],
  asking: ["रुकिए", "माइक चालू हो रहा है…"], recording: ["मैं सुन रही हूँ", ""], thinking: ["समझ रही हूँ", "बस एक पल…"], failed: ["रुकिए", "अभी कुछ ठीक नहीं है"], over: ["", ""],
};
function setStatus(name) {
  if (!state) return;
  if (state.over) name = "over";
  document.body.dataset.voice = name;
  [$("micText").textContent, $("status").textContent] = STATUS[name];
  busy = name === "thinking" || name === "asking";
  $("mic").setAttribute("aria-label", name === "recording" ? "बात पूरी हुई, रोकिए" : "बोलिए");
  $("mic").disabled = busy || !state.facts.length;
  $("again").disabled = busy || name === "recording" || !state.voice?.clips.length;
  $("mic").hidden = $("typing").hidden = Boolean(state.over);
  $("next").hidden = !state.over;
}
// The first line is the answer. The rest are voice clips.
async function converse(url, options, onAnswer) {
  const mine = state;
  $("talkError").textContent = "";
  $("retry").hidden = true;
  const v = { clips: [], done: false, wake: null };
  let answered = false;
  try {
    const reader = (await post(url, options)).body.pipeThrough(new TextDecoderStream()).getReader();
    for (let rest = ""; ; ) {
      const { value, done } = await reader.read();
      const lines = (rest + (value ?? "")).split("\n");
      rest = lines.pop();
      if (state !== mine) return void reader.cancel();
      for (const line of lines) {
        const item = JSON.parse(line);
        if (!answered) { answered = true; mine.voice = v; onAnswer(item); setStatus("loading"); playVoice(v); }
        else if (item.clip) v.clips.push(item.clip);
        else if (item.voice_error) $("talkError").textContent = `The voice is not working, so read the text aloud to the patient. ${item.voice_error}`;
        v.wake?.();
      }
      if (done) break;
    }
    if (!answered) throw new TypeError("empty reply");
  } catch (error) {
    if (state !== mine) return;
    $("talkError").textContent = explainFailure(error);
    if (!answered) { setStatus("failed"); $("mic").disabled = !mine.facts.length; $("retry").hidden = false; $("retry").onclick = () => converse(url, options, onAnswer); $("retry").focus({ preventScroll: true }); $("talkError").scrollIntoView({ block: "center" }); return; }
  } finally { v.done = true; v.wake?.(); }
  // The patient may already be speaking, so keep the current status and only refresh the buttons.
  if (state === mine && !recorder) setStatus(document.body.dataset.voice);
}
function mark(good) {
  const svg = draw("svg", { viewBox: "0 0 24 24", role: "img", "aria-label": good ? "सही" : "फिर से बताइए" });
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
function hideAnswers(on) {  // no peeking while the patient answers
  $("talk").classList.toggle("secret", on);
  if (on) { $("note").textContent = ""; $("words").textContent = state.ask; }  // the explanation contains the answer
  drawDay($("day"), on ? { ...state.medicine, times: [] } : state.medicine, 0, { move: !on });
}
const factsOf = ({ result, ...facts }) => facts;

function introduce() {
  const medicine = medicines[turn];
  state = medicine.result = { medicine, attempt: 1, correct: [], verdicts: {}, facts: [], ask: "", hard: new Set(), outcome: "unchecked", question: false, over: false };
  $("count").textContent = medicines.length > 1 ? `दवा ${turn + 1} / ${medicines.length}` : "";
  $("medicine").textContent = medicine.name;
  $("note").textContent = $("words").textContent = $("said").textContent = "";
  $("typing").open = false;
  $("facts").replaceChildren();
  show("talk");
  hideAnswers(false);
  setStatus("thinking");
  $("micText").textContent = "सुनिए";
  converse("/api/explain", { headers: { "Content-Type": "application/json" }, body: JSON.stringify(factsOf(medicine)) }, (body) => {
    state.facts = body.facts;
    state.ask = $("words").textContent = body.ask;
    drawFacts();
    setStatus("loading");
    $("mic").focus({ preventScroll: true });
  });
}
function answer(fields) {
  silence();
  hideAnswers(true);
  setStatus("thinking");
  const form = new FormData();
  form.set("medicine", JSON.stringify(factsOf(state.medicine)));
  form.set("attempt", state.attempt);
  form.set("already_correct", state.correct.join(","));
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  converse("/api/check", { body: form }, (body) => {
    // The question is what the patient must act on, so it stands apart from the explanation.
    const split = body.ask && body.text.endsWith(body.ask);
    $("note").textContent = split ? body.text.slice(0, -body.ask.length).trim() : "";
    $("words").textContent = split ? body.ask : body.text;
    $("said").textContent = body.said ? `आपने कहा: ${body.said}` : "";
    // The microphone was switched off while thinking, which drops keyboard focus.
    setStatus("loading");
    ($("typing").open ? $("answer") : $("mic")).focus({ preventScroll: true });
    const showQuestion = () => $("words").scrollIntoView({ block: "nearest" });
    if (body.next === "again") return showQuestion();
    if (body.ask) state.ask = body.ask;
    state.verdicts = body.verdicts;
    const parts = state.facts.map((fact) => fact.part);
    state.correct = parts.filter((part) => body.verdicts[part] === "correct");
    for (const part of parts) if (body.verdicts[part] !== "correct") state.hard.add(part);
    state.question ||= body.needs_help;
    state.attempt++;
    showAnswers();
    drawFacts();
    showQuestion();
    if (body.next !== "retry") {
      state.outcome = body.next;
      state.over = true;
      $("next").textContent = turn + 1 < medicines.length ? "अगली दवा" : "पूरा हुआ";
      setStatus("over");
      $("next").focus({ preventScroll: true });
    }
  });
}
function showAnswers() { $("talk").classList.remove("secret"); drawDay($("day"), state.medicine, 0, { move: true }); }

/* ---------- Microphone ---------- */
let recorder = null;
async function record() {
  const mine = state;
  silence();
  $("talkError").textContent = "";
  $("retry").hidden = true;
  hideAnswers(true);
  setStatus("asking");
  let stream;
  try {
    if (!navigator.mediaDevices || !window.MediaRecorder) throw new DOMException("", "NotSupportedError");
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (error) {
    if (state !== mine) return;
    setStatus("ready");
    $("typing").open = true;
    $("talkError").textContent = { NotAllowedError: "The microphone is blocked. Allow it in the browser’s site settings, or type the answer below.", NotFoundError: "No microphone was found. Plug one in, or type the answer below.", NotReadableError: "Another app is using the microphone. Close it, or type the answer below." }[error.name] ?? "This browser cannot record here. Type the answer below.";
    return;
  }
  const release = () => stream.getTracks().forEach((track) => track.stop());
  if (state !== mine) return release();
  const chunks = [], began = Date.now(), me = recorder = new MediaRecorder(stream);
  // The ring grows with the patient's voice, so they can see they are being heard.
  const context = new AudioContext(), meter = context.createAnalyser(), wave = new Float32Array(meter.fftSize);
  context.createMediaStreamSource(stream).connect(meter);
  let loudest = 0;
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(wave);
    const level = Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 8);
    loudest = Math.max(loudest, level);
    $("mic").style.setProperty("--level", level.toFixed(2));
    const seconds = (Date.now() - began) / 1000, left = Math.ceil(MAX_SECONDS - seconds);
    $("status").textContent = seconds > 3 && loudest < 0.02 ? "आवाज़ नहीं आ रही, माइक के पास बोलिए" : left <= 7 ? `${left} सेकंड बाकी` : "बात पूरी हो तो बटन दबाइए";
    if (left <= 0 && me.state === "recording") me.stop();
  }, 90);
  me.ondataavailable = (event) => chunks.push(event.data);
  me.onstop = () => {
    clearInterval(timer);
    release();
    context.close();
    recorder = null;
    $("mic").style.removeProperty("--level");
    if (state === mine) answer({ audio: new Blob(chunks, { type: me.mimeType || "audio/webm" }), seconds: Math.min(60, (Date.now() - began) / 1000) });
  };
  me.start();
  setStatus("recording");
}
$("mic").onclick = () => { if (recorder) { if (recorder.state === "recording") recorder.stop(); } else if (!busy) record(); };
$("typed").onsubmit = (event) => {
  event.preventDefault();
  const text = $("answer").value.trim();
  if (!text) return $("answer").focus();
  if (busy || recorder || !state.facts.length) return;
  $("answer").value = "";
  answer({ text });
};
// Seeing the answer again is fine, but it hides as soon as they start to speak.
$("again").onclick = () => { if (!state.over) showAnswers(); playVoice({ ...state.voice, done: true, wake: null }); };
$("begin").onclick = () => { turn = 0; for (const m of medicines) delete m.result; introduce(); };
$("next").onclick = () => { silence(); if (++turn < medicines.length) introduce(); else finish(); };
function leaveTalk() { state = null; silence(); if (recorder?.state === "recording") recorder.stop(); }
$("stop").onclick = () => { leaveTalk(); finish(); };

/* ---------- Final sheet: what still needs a person comes first ---------- */
function finish() {
  state = null;
  const words = (parts) => parts.map((part) => PARTS[part][1]).join(", ");
  const missed = (r) => r.facts.map((fact) => fact.part).filter((part) => r.verdicts[part] !== "correct");
  const todo = [], fine = [];
  for (const m of medicines) {
    const r = m.result;
    if (r?.outcome === "done") fine.push([m.name, r.hard.size ? `Right on the second try. Hard part: ${words([...r.hard])}.` : "Right the first time."]);
    else if (r?.question) todo.push([m.name, "The patient asked a question or mentioned a symptom. Speak to the doctor or pharmacist before they leave."]);
    else if (r?.outcome === "helper") todo.push([m.name, `Still not clear after two tries: ${words(missed(r))}.`]);
    else todo.push([m.name, "Not checked today."]);
  }
  for (const m of inPerson) todo.push([m.name, `${m.why} Samjhe? did not explain this one.`]);
  const block = (title, rows, cls) => {
    if (!rows.length) return [];
    const list = make("ul", "", cls);
    for (const [name, text] of rows) { const li = make("li"); li.append(make("b", name), make("span", text)); list.append(li); }
    return title ? [make("h2", title), list] : [list];
  };
  $("endTitle").textContent = todo.length ? `Explain ${plural(todo.length, "medicine")} in person` : `${medicines.length === 1 ? "The medicine was" : `All ${medicines.length} medicines were`} said back correctly`;
  $("attention").replaceChildren(...block("", todo, "todo"));
  $("fine").replaceChildren(...block("Said back correctly", fine, "fine-list"));
  const table = make("div", "", "times"), hindi = make("h2", "रोज़ की दवाएँ");
  hindi.lang = table.lang = "hi";
  for (const slot of Object.keys(SLOTS)) {
    const due = medicines.filter((m) => m.times.includes(slot));
    if (!due.length) continue;
    const row = make("div"), list = make("ul");
    for (const m of due) {
      const value = (part) => m.result?.facts.find((fact) => fact.part === part)?.value;
      const li = make("li"), detail = m.result?.facts.length ? [value("amount"), value("food"), value("days")].filter(Boolean).join(", ") : describe({ ...m, times: [] });
      li.append(make("b", m.name), make("span", detail));
      list.append(li);
    }
    row.append(make("h3", SLOTS[slot][0]), list);
    table.append(row);
  }
  $("daily").replaceChildren(hindi, table);
  show("end");
}
$("print").onclick = () => print();

/* ---------- Leaving ---------- */
$("clear").onclick = () => {
  const total = medicines.length + inPerson.length;
  if (!total && !drafts.length) return clearAll();
  $("sureText").textContent = `${total ? `${plural(total, "medicine")} and any answers` : "The photo and its medicines"} will be removed. Nothing is saved, so this cannot be undone.`;
  $("sure").showModal();
};
$("sureNo").onclick = () => $("sure").close();
$("sureYes").onclick = () => { $("sure").close(); clearAll(); };
function clearAll() {
  leaveTalk();
  medicines = []; inPerson = []; drafts = []; draftCount = 0; editing = null; correcting = false;
  $("answer").value = $("warning").textContent = $("startError").textContent = "";
  dropPhoto();
  show("start");
}
addEventListener("beforeunload", (event) => { if (medicines.length || drafts.length) event.preventDefault(); });

document.body.dataset.screen = "start";
startStory();
