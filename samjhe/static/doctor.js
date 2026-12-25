// The doctor's page: questions arrive by themselves, and nothing is sent before the doctor has checked it.
"use strict";
const EVERY = 4000;  // milliseconds between looks for news
const pass = location.hash.slice(1);
const cards = new Map();  // question id -> what is on the screen, and what the doctor has typed so far
let news = null, timer = null, talking = null;

const json = (body) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const inWords = (code) => new Intl.DisplayNames([helper], { type: "language" }).of(code);
function button(label, cls, act) { const b = make("button", label, cls); b.type = "button"; b.onclick = act; return b; }
function said(label, text, lang, cls = "") { const box = make("div", "", `says ${cls}`), words = make("p", text); words.lang = lang; box.append(make("span", label), words); return box; }

/* ---------- One question ---------- */
function drawCard(card) {
  const q = card.q, body = [];
  card.el.className = `card${q.state === "waiting" || q.state === "said_back" ? " waiting" : ""}`;
  const top = make("div", "", "top"), when = make("span", t("docMinutes", q.minutes), "ago");
  top.append(make("b", q.who || t("docPatient")), when);
  card.ago = when;
  const question = make("p", q.shown || q.said, "question");
  question.lang = q.shown ? helper : q.language;
  body.push(top, question);
  if (!q.shown) body.push(make("p", t("docUntranslated"), "error"));
  else if (q.language !== helper) body.push(said(t("docWords", inWords(q.language)), q.said, q.language));
  if (q.medicines.length) {
    const list = make("ul", "", "taking");
    for (const m of q.medicines) { const li = make("li"); li.append(make("b", m.name), make("span", describe(m, t))); list.append(li); }
    body.push(list);
  }
  if (q.answer && !card.again) body.push(said(t("docYou"), q.answer, helper));
  if (q.state === "answered" && !card.again) body.push(make("p", t("docSentWaiting"), "note"));
  if (q.back && !card.again) body.push(said(t("docUnderstood"), q.back_shown || q.back, q.back_shown ? helper : q.language, "strong"));
  if (q.state === "said_back" && !card.again) {
    const row = make("div", "", "actions");
    // Neither button stands out: a quick press on the wrong one would hide a misunderstanding.
    row.append(
      button(t("docRight"), "second", () => act(card, () => post("/api/doctor/agree", json({ doctor: pass, question: q.id })))),
      button(t("docAgain"), "second", () => { Object.assign(card, { again: true, text: q.answer }); drawCard(card); }));
    body.push(row);
  }
  if (q.state === "understood") body.push(make("p", t("docDone"), "note"));
  if (q.state === "waiting" || card.again) body.push(card.draft ? drawDraft(card) : drawReply(card));
  card.error = make("p", "", "error");
  card.error.setAttribute("role", "alert");
  body.push(card.error);
  card.el.replaceChildren(...body);
}
function drawReply(card) {
  const box = make("form", "", "reply"), text = make("textarea"), label = make("label", t("docType"));
  const mic = button(t("docSpeak"), "solid big speakIt", () => record(card, mic, text, check));
  const check = make("button", t("docCheck"), "second");
  Object.assign(text, { rows: 2, maxLength: 600, value: card.text ?? "", id: `text-${card.q.id}` });
  label.htmlFor = text.id;
  text.oninput = () => { card.text = text.value; };
  box.onsubmit = (event) => {
    event.preventDefault();
    if (!text.value.trim()) return text.focus();
    prepare(card, { text: text.value });
  };
  box.append(mic, label, text, check);
  return box;
}
function drawDraft(card) {
  const d = card.draft, box = make("div", "", "draft"), row = make("div", "", "actions");
  const same = card.q.language === helper;
  box.append(said(t("docYou"), d.said, helper));
  if (!same) box.append(said(t("docTheyHear", inWords(card.q.language)), d.answer, card.q.language), said(t("docMeans"), d.back, helper, "strong"));
  if (d.differs) box.append(make("p", t("docDiffers"), "error"));
  row.append(
    button(t("docSendAnswer"), "solid", () => act(card, async () => {
      await post("/api/doctor/send", json({ doctor: pass, question: card.q.id, draft: d.draft }));
      Object.assign(card, { draft: null, again: false, text: "" });
    })),
    button(t("docChange"), "second", () => { Object.assign(card, { draft: null, text: d.said }); drawCard(card); card.el.querySelector("textarea").focus(); }));
  box.append(row);
  return box;
}

/* ---------- Answering ---------- */
async function act(card, work) {
  for (const b of card.el.querySelectorAll("button")) b.disabled = true;
  try { await work(); card.seen = ""; await look(); }
  catch (error) { drawCard(card); card.error.textContent = explainFailure(error); }
}
async function prepare(card, fields) {
  for (const el of card.el.querySelectorAll("button, textarea")) el.disabled = true;
  card.el.querySelector(".speakIt").textContent = t("docWorking");
  const form = new FormData(), language = helper;
  for (const [key, value] of Object.entries({ doctor: pass, question: card.q.id, language, ...fields })) form.set(key, value);
  let failure = "";
  try {
    const draft = await (await post("/api/doctor/draft", { body: form })).json();
    if (language === helper) card.draft = draft;  // a draft in the old language cannot be checked any more
    card.text = draft.said;
  } catch (error) { failure = explainFailure(error); }
  drawCard(card);
  card.error.textContent = failure;
  card.el.querySelector(".draft .solid")?.focus({ preventScroll: true });
}
async function record(card, mic, text, check) {
  if (talking) { if (talking.mic === mic) talking.recorder?.stop(); return; }
  const mine = (talking = { mic, recorder: null });
  card.error.textContent = "";
  mic.disabled = true;
  try {
    mine.recorder = await openMic({
      wanted: () => mic.isConnected,
      hear: (level, seconds) => { mic.style.setProperty("--level", level.toFixed(2)); mic.textContent = `${t("docStop")} (${Math.max(0, Math.ceil(MAX_SECONDS - seconds))})`; },
      done: (audio, seconds) => { talking = null; if (mic.isConnected) prepare(card, { audio, seconds }); },
    });
    if (!mine.recorder) return void (talking = null);
    mic.disabled = false;
    mic.classList.add("on");
    mic.textContent = t("docStop");
    text.disabled = check.disabled = true;
  } catch (error) {
    talking = null;
    mic.disabled = false;
    card.error.textContent = t("mic")[error.name] ?? t("mic").other;
    text.focus();
  }
}

/* ---------- News ---------- */
async function look() {
  clearTimeout(timer);
  const language = helper;
  try {
    const body = await (await post("/api/doctor/inbox", json({ doctor: pass, language }))).json();
    if (language !== helper) return;
    const first = !news;
    news = body;
    $("inboxError").textContent = "";
    if (first) { $("gate").hidden = true; $("inbox").hidden = false; }
    drawDoctor();
    drawCards();
  } catch (error) {
    if (error.code === "pass") return refuse(error);
    $(news ? "inboxError" : "gateError").textContent = explainFailure(error);
  }
  clearTimeout(timer);
  timer = setTimeout(look, EVERY);
}
function drawDoctor() {
  $("doctorName").textContent = news.practice ? t("practiceName") : news.name;
  $("doctorIs").textContent = news.practice ? t("notReal") : t("registration", news.registration);
  $("doctorIs").className = news.practice ? "pretend" : "";
  $("openPatient").href = patientLink();
}
const patientLink = () => `${location.origin}/#to=${news.patients}`;
function drawCards() {
  const order = { waiting: 0, said_back: 0, answered: 1, understood: 2 };
  const list = [...news.questions].sort((a, b) => order[a.state] - order[b.state] || b.minutes - a.minutes);
  for (const [id, card] of cards) if (!list.some((q) => q.id === id)) { card.el.remove(); cards.delete(id); }
  for (const q of list) {
    if (!cards.has(q.id)) { cards.set(q.id, { el: make("article"), seen: "" }); }
    const card = cards.get(q.id), { minutes, ...rest } = q, seen = JSON.stringify([helper, rest]);
    card.q = q;
    // A card is drawn again only when something in it changed, so typing and recording are never interrupted.
    if (seen !== card.seen) { card.seen = seen; drawCard(card); } else card.ago.textContent = t("docMinutes", minutes);
  }
  const wanted = list.map((q) => cards.get(q.id).el);
  // Moving a card would take the focus away from the doctor, so wait until they are done.
  const inUse = $("cards").contains(document.activeElement) || talking;
  if (inUse) $("cards").append(...wanted.filter((el) => !el.isConnected));
  else if (wanted.some((el, i) => $("cards").children[i] !== el)) $("cards").replaceChildren(...wanted);
  const waiting = list.filter((q) => order[q.state] === 0).length;
  const text = list.length ? (waiting ? t("docWaiting", waiting) : "") : t("docNone");
  if ($("waiting").textContent !== text) $("waiting").textContent = text;
  document.title = `${waiting ? `(${waiting}) ` : ""}${t("docTitle")}`;
}
$("sendLink").onclick = async () => {
  if (navigator.share) return void navigator.share({ title: "Samjhe?", url: patientLink() }).catch(() => {});
  await navigator.clipboard.writeText(patientLink());
  $("linkDone").textContent = t("linkCopied");
};

/* ---------- The page ---------- */
function refuse(error) {
  $("inbox").hidden = true;
  $("gate").hidden = false;
  $("gateError").textContent = error ? explainFailure(error) : "";
}
$("practice").onclick = async () => {
  $("practice").disabled = true;
  try {
    const { doctor } = await (await post("/api/doctor/practice", {})).json();
    location.hash = doctor;  // the page's own address now opens this doctor again
  } catch (error) { $("gateError").textContent = explainFailure(error); $("practice").disabled = false; }
};
function setLanguage(code) {
  helper = reads = code;
  try { localStorage.setItem("language", code); } catch { /* the choice still works for now */ }
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { if (!talking) { setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); } })));
  fillWords();
  document.title = t("docInvited");
  for (const card of cards.values()) card.draft = null;  // it was written in the other language
  if (pass) look();
}
if (!pass) refuse();
setLanguage(firstLanguage());
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && news) look(); });
