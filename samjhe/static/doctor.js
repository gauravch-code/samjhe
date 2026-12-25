// The doctor's page: questions arrive by themselves, and nothing is sent before the doctor has checked it.
"use strict";
const EVERY = 4000;  // milliseconds between looks for news
// An alert opens the page with only the question's number. The doctor's own link is then found on this device,
// where it is kept only while alerts are on.
const kept = () => { try { return localStorage.getItem("doctor") ?? ""; } catch { return ""; } };
const pass = location.hash.includes(".") ? location.hash.slice(1) : kept();
let wanted = location.hash.startsWith("#q=") ? location.hash.slice(3) : "";
if (pass) history.replaceState(null, "", `#${pass}`);
const cards = new Map();  // question id -> what is on the screen, and what the doctor has typed so far
let news = null, timer = null, talking = null;

const inWords = (code) => new Intl.DisplayNames([helper], { type: "language" }).of(code);
function ago(minutes) {
  const say = new Intl.RelativeTimeFormat(helper, { numeric: "auto" });
  if (minutes < 1) return say.format(0, "second");
  if (minutes < 60) return say.format(-minutes, "minute");
  return minutes < 1440 ? say.format(-Math.floor(minutes / 60), "hour") : say.format(-Math.floor(minutes / 1440), "day");
}
function said(label, text, lang, cls = "") { const box = make("div", "", `says ${cls}`), words = make("p", text); words.lang = lang; box.append(make("span", label), words); return box; }

/* ---------- The patient's papers, exactly as the clinic saved them ---------- */
const papers = new Map();  // report id -> its file, fetched once
function paper(id) {
  if (!papers.has(id)) {
    const file = post("/api/clinic/report", json({ clinic: pass, report: id })).then(async (reply) => URL.createObjectURL(await reply.blob()));
    file.catch(() => papers.delete(id));
    papers.set(id, file);
  }
  return papers.get(id);
}
function picture(report, patient, at) {
  const img = make("img");
  img.alt = `${patient.name}, ${at + 1}`;
  paper(report.id).then((url) => { img.src = url; }).catch((error) => { img.alt = explainFailure(error); });
  return img;
}
function thumbnails(patient) {
  const row = make("div", "", "papers");
  row.append(...patient.reports.map((report, at) => {
    const b = button("", "paper", () => openPapers(patient, at));
    b.setAttribute("aria-label", `${t("docPapers")} ${at + 1}`);
    b.append(report.kind === "application/pdf" ? make("span", t("docPdf")) : picture(report, patient, at));
    return b;
  }));
  return row;
}
// Every paper of one patient, one under the other, with their name always in sight.
function openPapers(patient, at) {
  $("viewerName").textContent = patient.name;
  const pages = patient.reports.map((report, i) => {
    const page = make("figure"), link = make("a", report.kind === "application/pdf" ? `${t("docPdf")}: ${t("docBig")}` : t("docBig"), "second small");
    Object.assign(link, { target: "_blank", rel: "noopener" });
    paper(report.id).then((url) => { link.href = url; }).catch(() => {});
    if (report.kind !== "application/pdf") page.append(picture(report, patient, i));
    page.append(link);
    return page;
  });
  $("viewerPages").replaceChildren(...pages);
  $("viewer").showModal();
  Promise.allSettled([...pages].flatMap((page) => [...page.querySelectorAll("img")]).map((img) => img.decode())).then(() => pages[at].scrollIntoView({ block: "start" }));
}
$("viewerClose").onclick = () => $("viewer").close();

/* ---------- One question ---------- */
function drawAbout(q) {
  const box = make("div", "", "about"), before = news.questions.filter((other) => other.patient.id === q.patient.id && other.id !== q.id && other.answer);
  if (q.patient.note) box.append(make("p", q.patient.note, "remember"));
  box.append(make("h3", t("docPapers")), q.patient.reports.length ? thumbnails(q.patient) : make("p", t("docNoPapers"), "fine"));
  if (q.medicines.length) {
    const list = make("ul", "", "taking");
    for (const m of q.medicines) { const li = make("li"); li.append(make("b", m.name), make("span", describe(m, t))); list.append(li); }
    box.append(list);
  }
  if (before.length) {
    const list = make("details");
    list.append(make("summary", `${t("docBefore")} (${before.length})`), ...before.reverse().map((old) => said(`${ago(old.minutes)}: ${old.shown || old.said}`, old.answer, helper)));
    box.append(list);
  }
  return box;
}
function drawCard(card) {
  const q = card.q, question = make("p", q.shown || q.said, "question"), when = make("span", ago(q.minutes), "ago"), top = make("div", "", "top");
  card.el.className = `card${q.state === "waiting" || q.state === "said_back" ? " waiting" : ""}`;
  card.el.tabIndex = -1;
  card.ago = when;
  question.lang = q.shown ? helper : q.language;
  top.append(make("b", q.patient.name), when);
  card.error = make("p", "", "error");
  card.error.setAttribute("role", "alert");
  const asks = [];
  if (!q.shown) asks.push(make("p", t("docUntranslated"), "error"));
  else if (q.language !== helper) asks.push(said(t("docWords", inWords(q.language)), q.said, q.language));
  if (q.state === "understood") {
    const all = make("details"), title = make("summary");
    title.append(top, question, make("span", t("docDone"), "note"));
    all.append(title, ...asks, said(t("docYou"), q.answer, helper), said(t("docUnderstood"), q.back_shown || q.back, q.back_shown ? helper : q.language, "strong"), drawAbout(q));
    return card.el.replaceChildren(all, card.error);
  }
  const left = make("div", "", "asks"), body = make("div", "", "does");
  left.append(top, question, ...asks);
  if (q.answer && !card.again) body.append(said(t("docYou"), q.answer, helper));
  if (q.state === "answered" && !card.again) body.append(make("p", t("docSentWaiting"), "note"));
  if (q.back && !card.again) body.append(said(t("docUnderstood"), q.back_shown || q.back, q.back_shown ? helper : q.language, "strong"));
  if (q.state === "said_back" && !card.again) {
    const row = make("div", "", "actions");
    // Neither button stands out: a quick press on the wrong one would hide a misunderstanding.
    row.append(
      button(t("docRight"), "second", () => act(card, () => post("/api/doctor/agree", json({ doctor: pass, question: q.id })))),
      button(t("docAgain"), "second", () => { Object.assign(card, { again: true, text: q.answer }); drawCard(card); }));
    body.append(row);
  }
  if (q.state === "waiting" || card.again) body.append(card.draft ? drawDraft(card) : drawReply(card));
  body.append(card.error);
  card.el.replaceChildren(left, drawAbout(q), body);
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
    if (first) findAlerts();
    if (wanted) goTo(wanted);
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
  $("openAssistant").href = `${location.origin}/clinic#${news.assistant}`;
  $("trying").hidden = !news.tries.length;
  const seen = JSON.stringify([helper, news.tries]);
  if (seen === $("tries").dataset.seen) return;
  $("tries").dataset.seen = seen;
  $("tries").replaceChildren(...news.tries.map((person) => {
    const li = make("li"), link = make("a", person.name), url = `${location.origin}/ask#${person.link}`;
    Object.assign(link, { href: url, target: "_blank" });
    li.append(link, button(t("clinicSend"), "second small", () => sendLink(url, "Samjhe?", $("tryDone"))));
    return li;
  }));
}
$("sendAssistant").onclick = () => sendLink($("openAssistant").href, "Samjhe?", $("assistantDone"));

function drawCards() {
  const order = { waiting: 0, said_back: 0, answered: 1, understood: 2 };
  const list = [...news.questions].sort((a, b) => order[a.state] - order[b.state] || b.minutes - a.minutes);
  for (const [id, card] of cards) if (!list.some((q) => q.id === id)) { card.el.remove(); cards.delete(id); }
  for (const q of list) {
    if (!cards.has(q.id)) { cards.set(q.id, { el: make("article"), seen: "" }); }
    const card = cards.get(q.id), { minutes, ...rest } = q;
    const seen = JSON.stringify([helper, rest, list.filter((other) => other.patient.id === q.patient.id && other.id !== q.id).map((other) => other.answer)]);
    card.q = q;
    // A card is drawn again only when something in it changed, so typing and recording are never interrupted.
    if (seen !== card.seen) { card.seen = seen; drawCard(card); } else card.ago.textContent = ago(minutes);
  }
  const inOrder = list.map((q) => cards.get(q.id).el);
  // Moving a card would take the focus away from the doctor, so wait until they are done.
  const inUse = $("cards").contains(document.activeElement) || talking;
  if (inUse) $("cards").append(...inOrder.filter((el) => !el.isConnected));
  else if (inOrder.some((el, i) => $("cards").children[i] !== el)) $("cards").replaceChildren(...inOrder);
  const waiting = list.filter((q) => order[q.state] === 0).length;
  const text = list.length ? (waiting ? t("docWaiting", waiting) : "") : t("docNone");
  if ($("waiting").textContent !== text) $("waiting").textContent = text;
  document.title = `${waiting ? `(${waiting}) ` : ""}${t("docTitle")}`;
}
// An alert was tapped: go straight to that question.
function goTo(id) {
  const card = cards.get(id);
  if (!card) return;
  wanted = "";
  const closed = card.el.querySelector(":scope > details");
  if (closed) closed.open = true;
  card.el.focus({ preventScroll: true });
  card.el.scrollIntoView({ block: "start", behavior: "smooth" });
}

/* ---------- Alerts on this device ---------- */
const canAlert = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let phone = null;  // this device's own address for alerts, once they are on
async function findAlerts() {
  if (canAlert && kept() === pass) phone = await (await navigator.serviceWorker.getRegistration("/doctor"))?.pushManager.getSubscription() ?? null;
  drawAlerts();
}
function drawAlerts(problem = "") {
  const b = $("alertsButton");
  b.hidden = !canAlert;
  b.disabled = false;
  b.textContent = t(phone ? "alertsOff" : "alertsAsk");
  b.className = phone ? "second" : "solid";
  $("alertsText").textContent = problem || t(!canAlert ? (isApple ? "alertsIphone" : "alertsNo") : phone ? "alertsOn" : "alertsWhy");
  $("alertsText").className = problem ? "error" : "";
}
$("alertsButton").onclick = async () => {
  $("alertsButton").disabled = true;
  let problem = "";
  try {
    if (phone) {
      await post("/api/alerts/off", json({ doctor: pass, endpoint: phone.endpoint }));
      await phone.unsubscribe();
      phone = null;
      localStorage.removeItem("doctor");
      return drawAlerts();
    }
    if ((await Notification.requestPermission()) !== "granted") return drawAlerts(t("alertsBlocked"));
    const { key } = await (await fetch("/api/alerts/key")).json(), worker = await navigator.serviceWorker.register("/alerts.js", { scope: "/doctor" });
    await navigator.serviceWorker.ready;
    await (await worker.pushManager.getSubscription())?.unsubscribe();  // it may belong to an older key
    const address = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    try { await post("/api/alerts/on", json({ doctor: pass, language: helper, phone: address.toJSON() })); }
    catch (error) { await address.unsubscribe(); throw error; }
    localStorage.setItem("doctor", pass);
    phone = address;
  } catch (error) { problem = error instanceof DOMException ? t("alertsNo") : explainFailure(error); }
  drawAlerts(problem);
};
if (canAlert) navigator.serviceWorker.addEventListener("message", ({ data }) => { wanted = data.question; look(); });

/* ---------- The page ---------- */
function refuse(error) {
  $("inbox").hidden = true;
  $("gate").hidden = false;
  $("gateError").textContent = error ? explainFailure(error) : "";
}
$("paste").onsubmit = (event) => {
  event.preventDefault();
  const given = $("pasted").value.trim().split("#").pop();
  if (given.includes(".")) location.hash = given; else $("pasted").focus();
};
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
  if (news) drawAlerts();
  if (pass) look();
}
if (!pass) refuse();
setLanguage(firstLanguage());
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && news) look(); });
