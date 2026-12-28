// Everything about medicines lives in this tab. Only the chosen language is remembered.
"use strict";
const TYPES = ["image/jpeg", "image/png", "application/pdf"];

let medicines = [], inPerson = [];          // the sheet
let drafts = [], draftCount = 0, correcting = false, editing = null, adding = false; // the form
let turn = 0, state = null, busy = false;   // the conversation

const chosen = () => [...document.querySelectorAll("[name=times]:checked")].map((box) => box.value);
function show(id) {
  for (const section of document.querySelectorAll("main > section")) section.hidden = section.id !== id;
  $("clear").hidden = ["start", "reading", "talk"].includes(id);  // while talking there is one way out: stop
  $("stop").hidden = id !== "talk";
  $("languages").hidden = id !== "start";
  document.body.dataset.screen = id;
  scrollTo(0, 0);
  hush();
  $(id).querySelector("h1:not([hidden] h1)")?.focus({ preventScroll: true });
}
/* ---------- Language ---------- */
function setHelper(code) {
  helper = code;
  $("startError").textContent = "";
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setHelper(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  setPatient(code);
  fillFront();
}
// The writing starts in the helper's language, which someone in the room can surely read.
function setPatient(code, written = helper) {
  patient = code;
  reads = written;
  const row = (id, codes, chosen, act) => $(id).replaceChildren($(id).querySelector("legend"), ...codes.map((other) =>
    choice(other, other === chosen, () => { act(other); $(id).querySelector("[aria-pressed=true]").focus(); })));
  row("speaks", OFFERED, code, (other) => setPatient(other));
  row("reads", [...new Set([helper, code])], written, (other) => setPatient(code, other));
  $("reads").hidden = code === helper;
  fillWords();
  drawDoctor();
}

/* ---------- Photo ---------- */
let photoUrl = "", reading = null;
function dropPhoto() {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = "";
  $("paper").hidden = true;
  $("preview").removeAttribute("src");
}
async function readPhoto(file) {
  const refuse = (text) => { $("startError").textContent = text; scrollTo(0, 0); };
  $("startError").textContent = "";
  if (!TYPES.includes(file.type)) return refuse(t("badKind", file.name.split(".").pop().toUpperCase()));
  if (file.size > 10_000_000) return refuse(t("badSize", Math.round(file.size / 1e6)));
  if (!file.size) return refuse(t("badEmpty"));
  dropPhoto();
  photoUrl = URL.createObjectURL(file);
  $("open").href = photoUrl;
  $("preview").hidden = file.type === "application/pdf";
  if (!$("preview").hidden) $("preview").src = photoUrl;
  show("reading");
  const began = Date.now();
  const tick = () => { const s = Math.round((Date.now() - began) / 1000); $("readingTime").textContent = s < 12 ? t("readingSoon") : t("readingLong", s); };
  tick();
  const timer = setInterval(tick, 1000), mine = reading = new AbortController(), form = new FormData();
  form.set("photo", file);
  try {
    const body = await (await post("/api/read", { body: form }, mine.signal)).json();
    if (!body.drafts.length) {
      show("start");
      $("startError").textContent = t("noneFound");
      return;
    }
    drafts = body.drafts;
    draftCount = drafts.length;
    $("paper").hidden = false;
    openDesk();
    $("warning").textContent = body.left_out ? t("leftOut", draftCount) : "";
  } catch (error) {
    show("start");
    if (!mine.signal.aborted) $("startError").textContent = explainFailure(error);
  } finally { clearInterval(timer); if (reading === mine) reading = null; }
}
for (const input of [$("camera"), $("photo")]) input.onchange = () => { const file = input.files[0]; input.value = ""; if (file) readPhoto(file); };
// For visitors without a prescription at hand.
$("sample").onclick = async () => {
  try {
    const picture = await fetch("/static/practice/lakshmi-prescription.png");
    if (!picture.ok) throw new TypeError("no picture");
    readPhoto(new File([await picture.blob()], "prescription.png", { type: "image/png" }));
  } catch (error) { $("startError").textContent = explainFailure(error); }
};
$("cancel").onclick = () => reading?.abort();

/* ---------- Form ---------- */
// Long names wrap and stay fully visible.
function growName() { $("name").style.height = "auto"; $("name").style.height = `${$("name").scrollHeight + 1}px`; }
$("name").addEventListener("input", growName);
$("name").onkeydown = (event) => { if (event.key === "Enter" && !event.isComposing) { event.preventDefault(); $("form").requestSubmit(); } };
addEventListener("resize", growName);
function openDesk() { fillForm(); drawList(); show("desk"); growName(); if (!drafts.length) $("name").focus({ preventScroll: true }); }
function drawPath() { drawDay($("path"), { times: chosen(), unit: $("unit").value, amount: Number($("amount").value) }, helper); }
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
  const place = [draftCount - drafts.length + 1, draftCount];
  if (!$("manual").hidden) {
    $("manualTitle").textContent = t("yourself", ...place);
    $("manualWritten").textContent = draft.written || draft.name;
    $("manualWhy").textContent = `${t("why")[draft.in_person]} ${t("cannotCheck")}`;
    return;
  }
  $("formTitle").textContent = editing ? t("correctThis") : draft ? t("compare", ...place) : medicines.length ? t("another") : t("first");
  $("written").textContent = !editing && draft ? draft.written : "";
  $("add").textContent = editing ? t("save") : draft ? t("matches") : t("add");
  $("skip").hidden = !editing && !draft && !adding;
  $("skip").textContent = editing || !draft ? t("cancel") : t("skip");
  if (from) {
    $("name").value = from.name;
    $("amount").value = from.amount ?? "";
    $("unit").value = from.unit ?? "tablet";
    $("food").value = from.food ?? "";
    $("days").value = from.days ?? "";
    for (const box of document.querySelectorAll("[name=times]")) box.checked = from.times.includes(box.value);
    if (!editing) {
      if (from.amount === null || from.unit === null) setError("amount", t("needAmount"));
      if (!from.times.length) setError("when", t("needWhen"));
    }
  }
  drawPath();
  growName();
}
// One thing at a time: first every medicine that was read, then the finished list. The form comes back only when it is asked for.
function rest() {
  const done = medicines.length + inPerson.length > 0 && !drafts.length && !editing && !adding;
  $("desk").classList.toggle("resting", done);
  document.querySelector(".ready").hidden = drafts.length > 0;
  $("more").hidden = !done;
  if (done) $("form").hidden = true;
}
function moveOn() {
  adding = false;
  if (editing) editing = null; else { drafts.shift(); correcting = false; }
  fillForm();
  drawList();
  if (drafts.length) { scrollTo(0, 0); ($("form").hidden ? $("manualTitle") : $("formTitle")).focus({ preventScroll: true }); }
  else if (draftCount) { draftCount = 0; $("listTitle").scrollIntoView({ block: "start" }); $("confirm").focus({ preventScroll: true }); }
  else { $("listTitle").scrollIntoView({ block: "start" }); $("listTitle").focus({ preventScroll: true }); }
}
$("form").onsubmit = (event) => {
  event.preventDefault();
  const name = $("name").value.trim().replace(/\s+/g, " "), times = chosen(), amount = Number($("amount").value), days = $("days").value;
  const twin = medicines.find((m) => m !== editing && m.name.toLowerCase() === name.toLowerCase());
  setError("name", !name ? t("noName") : twin ? t("twin") : "");
  setError("when", times.length ? "" : t("noWhen"));
  setError("amount", !$("amount").value ? t("noAmount") : amount < 0.5 || amount > 100 || amount % 0.5 ? t("badAmount") : "");
  setError("days", days && (!Number.isInteger(+days) || days < 1 || days > 365) || $("days").validity.badInput ? t("badDays") : "");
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
  const button = (label, name, act) => { const b = make("button", label, "second small"); b.setAttribute("aria-label", `${label} ${name}`); b.onclick = act; return b; };
  $("list").replaceChildren(
    ...medicines.map((m) => row(m, describe(m, t), [
      button(t("correct"), m.name, () => { editing = m; adding = false; fillForm(); rest(); growName(); $("form").scrollIntoView({ block: "start" }); $("name").focus({ preventScroll: true }); }),
      button(t("remove"), m.name, () => { medicines = medicines.filter((other) => other !== m); if (editing === m) { editing = null; fillForm(); } drawList(); $("listTitle").focus(); })])),
    ...inPerson.map((m) => row(m, `${t("inPerson")} ${t("why")[m.why]}`, [button(t("remove"), m.name, () => { inPerson = inPerson.filter((other) => other !== m); drawList(); $("listTitle").focus(); })])));
  const total = medicines.length + inPerson.length;
  $("empty").hidden = total > 0;
  $("listTitle").textContent = total ? t("onSheet", total) : t("noneYet");
  $("handover").hidden = !medicines.length || drafts.length > 0;
  $("confirmText").textContent = t("confirm", total);
  $("confirm").checked = false;  // any change must be confirmed again
  $("begin").disabled = true;
  rest();
}
$("more").onclick = () => { adding = true; fillForm(); rest(); growName(); $("form").scrollIntoView({ block: "start" }); $("name").focus({ preventScroll: true }); };
$("listTitle").tabIndex = -1;
$("confirm").onchange = () => { $("begin").disabled = !$("confirm").checked; };
$("type").onclick = openDesk;
$("example2").onclick = () => {
  medicines = [
    { name: "Example Tablet A", amount: 1, unit: "tablet", times: ["night"], food: "after", days: 5 },
    { name: "Example Capsule B", amount: 1, unit: "capsule", times: ["morning", "night"], food: "before", days: 7 },
  ];
  openDesk();
  $("listTitle").scrollIntoView({ block: "center" });
  $("confirm").focus({ preventScroll: true });
};

/* ---------- Voice out: clips play in order, each as soon as it arrives ---------- */
// iPhones only play sound from a player that was first started by a tap, so there is one player, started by the first tap.
const speaker = new Audio();
document.addEventListener("click", () => { if (!voice) { speaker.src = SILENCE; speaker.play().catch(() => {}); } }, { once: true, capture: true });

let voice = null;
function silence() { const old = voice; voice = null; speaker.pause(); old?.wake?.(); old?.stop?.(); }
async function playVoice(v) {
  silence();
  voice = v;
  for (let i = 0; voice === v; ) {
    if (i < v.clips.length) {
      speaker.src = `data:audio/mpeg;base64,${v.clips[i++]}`;
      setStatus("playing");
      await new Promise((over) => { v.stop = speaker.onended = speaker.onerror = over; speaker.play().catch(over); });
    } else if (v.done) break;
    else await new Promise((wake) => { v.wake = wake; });
  }
  if (voice === v) { voice = null; setStatus("ready"); }
}

/* ---------- Talking with the patient ---------- */
function setStatus(name) {
  if (!state) return;
  if (state.over) name = "over";
  document.body.dataset.voice = name;
  [$("micText").textContent, $("status").textContent] = p("status")[name];
  busy = name === "thinking" || name === "asking";
  $("mic").setAttribute("aria-label", name === "recording" ? p("stopSpeaking") : p("speak"));
  $("mic").disabled = busy || !state.facts.length;
  $("again").disabled = busy || name === "recording" || !state.voice?.clips.length;
  $("mic").hidden = $("typed").hidden = Boolean(state.over);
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
        else if (item.voice_error) $("talkError").textContent = `${t("noVoice")} ${translated(item.code, item.voice_error)}`;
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
  const svg = draw("svg", { viewBox: "0 0 24 24", role: "img", "aria-label": good ? p("good") : p("redo") });
  svg.append(draw("path", { d: good ? "M4 13l5 5L20 6" : "M19 12a7 7 0 1 1-2-5M18 2v6h-6" }));
  return svg;
}
function drawFacts() {
  $("facts").replaceChildren(...state.facts.map(({ part, value }) => {
    const verdict = state.verdicts[part], row = make("div", "", verdict ? (verdict === "correct" ? "ok" : "redo") : "");
    row.append(make("dt", p("parts")[part]), make("dd", value));
    if (verdict) row.append(mark(verdict === "correct"));
    return row;
  }));
}
function hideAnswers(on) {  // no peeking while the patient answers
  $("talk").classList.toggle("secret", on);
  if (on) { $("note").textContent = ""; $("words").textContent = state.ask; }  // the explanation contains the answer
  drawDay($("day"), on ? { ...state.medicine, times: [] } : state.medicine, reads, { move: !on });
}
const factsOf = ({ result, ...facts }) => facts;

function introduce() {
  const medicine = medicines[turn];
  state = medicine.result = { medicine, attempt: 1, correct: [], verdicts: {}, facts: [], ask: "", hard: new Set(), outcome: "unchecked", question: false, over: false };
  $("count").textContent = medicines.length > 1 ? p("count", turn + 1, medicines.length) : "";
  $("medicine").textContent = medicine.name;
  $("note").textContent = $("words").textContent = $("said").textContent = "";
  $("answer").value = "";  // what was typed belongs to the medicine before
  grow($("answer"));
  $("askNow").className = "second small askNow";
  $("facts").replaceChildren();
  show("talk");
  hideAnswers(false);
  setStatus("thinking");
  $("micText").textContent = p("status").loading[0];
  converse(`/api/explain?language=${patient}&reading=${reads}`, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(factsOf(medicine)) }, (body) => {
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
  converse(`/api/check?language=${patient}&reading=${reads}`, { body: form }, (body) => {
    // The question is what the patient must act on, so it stands apart from the explanation.
    const split = body.ask && body.text.endsWith(body.ask);
    $("note").textContent = split ? body.text.slice(0, -body.ask.length).trim() : "";
    $("words").textContent = split ? body.ask : body.text;
    $("said").textContent = body.said ? p("youSaid", body.said) : "";
    // The microphone was switched off while thinking, which drops keyboard focus.
    setStatus("loading");
    ($("answer").value ? $("answer") : $("mic")).focus({ preventScroll: true });
    const showQuestion = () => $("words").scrollIntoView({ block: "nearest" });
    if (body.next === "again") return showQuestion();
    if (body.ask) state.ask = body.ask;
    state.verdicts = body.verdicts;
    const parts = state.facts.map((fact) => fact.part);
    state.correct = parts.filter((part) => body.verdicts[part] === "correct");
    for (const part of parts) if (body.verdicts[part] !== "correct") state.hard.add(part);
    state.question ||= body.needs_help;
    if (body.needs_help) state.words = body.said;  // ready to send to the doctor
    $("askNow").className = body.needs_help ? "solid askNow" : "second small askNow";
    state.attempt++;
    showAnswers();
    drawFacts();
    showQuestion();
    if (body.next !== "retry") {
      state.outcome = body.next;
      state.over = true;
      $("next").textContent = turn + 1 < medicines.length ? p("next") : p("finished");
      setStatus("over");
      $("next").focus({ preventScroll: true });
    }
  });
}
function showAnswers() { $("talk").classList.remove("secret"); drawDay($("day"), state.medicine, reads, { move: true }); }

/* ---------- Microphone ---------- */
let recorder = null;
async function record() {
  const mine = state;
  silence();
  $("talkError").textContent = "";
  $("retry").hidden = true;
  hideAnswers(true);
  setStatus("asking");
  try {
    const me = await openMic({
      wanted: () => state === mine && !askBox.open,
      // The ring grows with the patient's voice, so they can see they are being heard.
      hear: (level, seconds, loudest) => {
        const left = Math.ceil(MAX_SECONDS - seconds);
        $("mic").style.setProperty("--level", level.toFixed(2));
        $("status").textContent = seconds > 3 && loudest < TOO_QUIET ? p("silent") : left <= 7 ? p("secondsLeft", left) : p("pressWhenDone");
      },
      nothing: () => {
        recorder = null;
        $("mic").style.removeProperty("--level");
        if (state !== mine) return;
        setStatus("ready");
        $("status").textContent = p("silent");
      },
      done: (audio, seconds) => {
        recorder = null;
        $("mic").style.removeProperty("--level");
        if (state === mine) answer({ audio, seconds });
      },
    });
    if (state !== mine) return void me?.drop();
    if (!me) return setStatus("ready");
    recorder = me;
    setStatus("recording");
  } catch (error) {
    if (state !== mine) return;
    setStatus("ready");
    $("talkError").textContent = t("mic")[error.name] ?? t("mic").other;
  }
}
function dropAnswer() { if (!recorder) return; recorder.drop(); recorder = null; $("mic").style.removeProperty("--level"); }
$("mic").onclick = () => { if (recorder) recorder.stop(); else if (!busy) record(); };
$("typed").onsubmit = (event) => {
  event.preventDefault();
  const text = $("answer").value.trim();
  if (!text) return $("answer").focus();
  if (busy || recorder || !state.facts.length) return;
  $("answer").value = "";
  grow($("answer"));
  answer({ text });
};
// Seeing the answer again is fine, but it hides as soon as they start to speak.
$("again").onclick = () => { if (!state.over) showAnswers(); playVoice({ ...state.voice, done: true, wake: null, stop: null }); };
$("begin").onclick = () => { turn = 0; for (const m of medicines) delete m.result; introduce(); };
$("next").onclick = () => { silence(); if (++turn < medicines.length) introduce(); else finish(); };
function leaveTalk() { state = null; silence(); dropAnswer(); }
$("stop").onclick = () => { leaveTalk(); finish(); };

/* ---------- Final sheet: what still needs a person comes first ---------- */
function finish() {
  state = null;
  const words = (parts) => parts.map((part) => t("parts")[part].toLowerCase()).join(", ");
  const missed = (r) => r.facts.map((fact) => fact.part).filter((part) => r.verdicts[part] !== "correct");
  const todo = [], fine = [];
  for (const m of medicines) {
    const r = m.result;
    if (r?.outcome === "done") fine.push([m.name, r.hard.size ? t("secondTry", words([...r.hard])) : t("firstTry")]);
    else if (r?.question) todo.push([m.name, r.sent ? t(r.sent.answer ? "doctorAnswered" : "askedWaiting") : t("askedQuestion")]);
    else if (r?.outcome === "helper") todo.push([m.name, t("stillUnclear", words(missed(r)))]);
    else todo.push([m.name, t("notChecked")]);
  }
  for (const m of inPerson) todo.push([m.name, `${t("why")[m.why]} ${t("notExplained")}`]);
  const block = (title, rows, cls) => {
    if (!rows.length) return [];
    const list = make("ul", "", cls);
    for (const [name, text] of rows) { const li = make("li"); li.append(make("b", name), make("span", text)); list.append(li); }
    return title ? [make("h2", title), list] : [list];
  };
  $("endTitle").textContent = todo.length ? t("explainInPerson", todo.length) : t("allCorrect", medicines.length);
  $("attention").replaceChildren(...block("", todo, "todo"));
  $("fine").replaceChildren(...block(t("saidRight"), fine, "fine-list"));
  $("daily").replaceChildren(make("h2", p("daily")), dailyList(medicines));
  forgetNote();
  show("end");
}
$("print").onclick = () => print();

/* ---------- To take home ---------- */
let noteFile = null, noteWork = null;
const takeHome = () => ({ language: patient, reads, medicines, inPerson: inPerson.map((m) => m.name), doctor: doctor?.to });
function forgetNote() {
  noteWork?.abort();
  noteFile = noteWork = null;
  if ($("noteSound").src) URL.revokeObjectURL($("noteSound").src);
  $("noteSound").removeAttribute("src");
  $("noteReady").hidden = true;
  $("makeNote").hidden = $("makeNote").disabled = false;
  $("makeNote").textContent = t("makeNote");
  $("noteError").textContent = "";
  $("remind").href = `/home${packLink(takeHome())}`;
}
$("makeNote").onclick = async () => {
  const work = (noteWork = new AbortController()), parts = [];
  $("makeNote").disabled = true;
  $("makeNote").textContent = t("makingNote");
  $("noteError").textContent = "";
  try {
    await fetchNote(takeHome(), (clip) => parts.push(clip), work.signal);
    if (noteWork !== work) return;
    noteFile = new File(parts, "medicines.mp3", { type: "audio/mpeg" });
    $("noteSound").src = $("saveNote").href = URL.createObjectURL(noteFile);
    // A phone opens its share menu only right after a tap, so sending is a second button.
    $("sendNote").hidden = !navigator.canShare?.({ files: [noteFile] });
    $("saveNote").className = $("sendNote").hidden ? "solid big" : "second";
    $("makeNote").hidden = true;
    $("noteReady").hidden = false;
    $("noteSound").focus();
  } catch (error) {
    if (noteWork !== work) return;
    $("makeNote").disabled = false;
    $("makeNote").textContent = t("makeNote");
    $("noteError").textContent = explainFailure(error);
  }
};
$("sendNote").onclick = () => navigator.share({ files: [noteFile] }).catch(() => {});  // closing the menu is not a problem

/* ---------- Leaving ---------- */
$("clear").onclick = () => {
  const total = medicines.length + inPerson.length;
  if (!total && !drafts.length) return clearAll();
  $("sureText").textContent = t("sureText", total);
  $("sure").showModal();
};
$("sureNo").onclick = () => $("sure").close();
$("sureYes").onclick = () => { $("sure").close(); clearAll(); };
function clearAll() {
  leaveTalk();
  medicines = []; inPerson = []; drafts = []; draftCount = 0; editing = null; correcting = adding = false;
  $("answer").value = $("warning").textContent = $("startError").textContent = "";
  // The next patient must not get this one's link, on the screen or in what they take home.
  doctor = asked = null;
  mine = [];
  try { sessionStorage.removeItem("doctor"); } catch { /* nothing to remove */ }
  for (const el of document.querySelectorAll(".doctorSlip, .askNow")) el.hidden = true;
  history.replaceState({ explain: true }, "", "/#explain");
  forgetNote();
  dropPhoto();
  setPatient(helper);
  show("start");
}
addEventListener("beforeunload", (event) => { if (medicines.length || drafts.length) event.preventDefault(); });

/* ---------- The doctor, if this page was opened from a doctor's link ---------- */
$("askNow").onclick = () => openAsk(state?.words);
function quiet() {
  silence();
  if (!recorder) return;
  dropAnswer();
  setStatus("ready");
}
askBox.addEventListener("close", () => { if (state && asked && state.question) state.sent = asked; });
async function findDoctor() {
  let to = location.hash.startsWith("#to=") ? location.hash.slice(4) : "";
  // Kept for this tab only, because moving around the page changes the address.
  try { if (to) sessionStorage.setItem("doctor", to); else to = sessionStorage.getItem("doctor") ?? ""; } catch { /* it still works until a reload */ }
  if (!to) return;
  try {
    const { language } = await meetDoctor(to, { about: () => medicines.map(factsOf), quiet });
    if (!medicines.length && OFFERED.includes(language)) setPatient(language);
  }
  catch (error) {
    if (error.code === "pass") try { sessionStorage.removeItem("doctor"); } catch { /* nothing to remove */ }
    $("startError").textContent = explainFailure(error);
  }
}

document.body.dataset.screen = "start";
chooseStart();
setHelper(firstLanguage());
if (!location.hash.startsWith("#to=")) showPages($("explain").hidden ? "start" : "explain");
if (location.hash === "#flow") $("flow").scrollIntoView();
findDoctor();
addEventListener("load", () => setTimeout(() => { history.scrollRestoration = "auto"; }));
addEventListener("hashchange", () => {
  if (location.hash.startsWith("#to=")) return location.reload();
  const wasHere = !$("hello").hidden;
  chooseStart();
  if ($("start").hidden) return;
  if (wasHere !== !$("hello").hidden) {  // the menu and the box belong to one of the two
    history.scrollRestoration = "manual";  // or the new page would open as far down as the old one was
    return location.reload();
  }
  if (location.hash === "#flow") $("flow").scrollIntoView();
});
