// The doctor's page: questions arrive by themselves, and nothing is sent before the doctor has checked it.
"use strict";
const EVERY = 4000;  // milliseconds between looks for news
const SOON = 1200;  // while something is still being translated
const invite = /^#join=(.+)/.exec(location.hash)?.[1] ?? "";  // a clinic asked this doctor to join
const pass = invite ? "" : ownLink("doctor");
const cards = new Map();  // question id -> what is on the screen, and what the doctor has typed so far
let news = null, timer = null, talking = null;
let opened = "", picked = "";  // the one question on the screen, and whether the doctor chose it themself

const wait = pass ? opening("openingDoctor", () => look()) : null;
const inWords = (code) => new Intl.DisplayNames([helper], { type: "language" }).of(code);
function said(label, text, lang, cls = "") { const box = make("div", "", `says ${cls}`), words = make("p", text); words.lang = lang; box.append(make("span", label), words); return box; }
// Marks words where they stand. Nothing is added to the text, so the lines and the buttons under it stay where they are.
function markIn(box, words, cls) {
  for (const word of words) {
    const text = word && [...box.querySelector("p").childNodes].find((node) => node.nodeType === 3 && node.data.includes(word));
    if (!text) continue;
    const found = text.splitText(text.data.indexOf(word)), mark = make("mark", word, cls);
    found.splitText(word.length);
    found.replaceWith(mark);
  }
  return box;
}

/* ---------- The patient's papers, exactly as the clinic saved them ---------- */
const papers = new Map();  // report id -> its file, fetched once
function paper(q, id) {
  if (!papers.has(id)) {
    const file = post("/api/doctor/report", json({ doctor: pass, question: q.id, report: id })).then(async (reply) => URL.createObjectURL(await reply.blob()));
    file.catch(() => papers.delete(id));
    papers.set(id, file);
  }
  return papers.get(id);
}
function picture(q, report, at) {
  const img = make("img");
  img.alt = `${called(q)}, ${at + 1}`;
  paper(q, report.id).then((url) => { img.src = url; }).catch((error) => { img.alt = explainFailure(error); });
  return img;
}
function thumbnails(q) {
  const row = make("div", "", "papers");
  row.append(...q.patient.reports.map((report, at) => {
    const b = button("", "paper", () => openPapers(q, at));
    b.setAttribute("aria-label", `${t("docPapers")} ${at + 1}`);
    b.append(report.kind === "application/pdf" ? make("span", t("docPdf")) : picture(q, report, at));
    return b;
  }));
  return row;
}
// Every paper of one patient, one under the other, with their name always in sight.
function openPapers(q, at) {
  $("viewerName").textContent = called(q);
  const pages = q.patient.reports.map((report, i) => {
    const page = make("figure"), link = make("a", report.kind === "application/pdf" ? `${t("docPdf")}: ${t("docBig")}` : t("docBig"), "second small");
    Object.assign(link, { target: "_blank", rel: "noopener" });
    paper(q, report.id).then((url) => { link.href = url; }).catch(() => {});
    if (report.kind !== "application/pdf") page.append(picture(q, report, i));
    page.append(link);
    return page;
  });
  const end = make("div", "", "end");
  end.append(button(t("close"), "second", () => $("viewer").close()));
  $("viewerPages").replaceChildren(...pages, end);
  $("viewer").showModal();
  Promise.allSettled([...pages].flatMap((page) => [...page.querySelectorAll("img")]).map((img) => img.decode())).then(() => {
    if (!framed) return pages[at].scrollIntoView({ block: "start" });
    if (!$("viewer").open) return;
    // On the page with both sides the papers lie open at their full height, and that page does the scrolling.
    document.body.style.minHeight = `${$("viewerPages").offsetTop + $("viewerPages").offsetHeight}px`;
    setTimeout(() => parent.toScreens?.(at ? pages[at].offsetTop : 0), 150);
  });
}
$("viewer").onclose = () => { document.body.style.minHeight = ""; if (framed) setTimeout(() => parent.toScreens?.(), 60); };
$("viewerClose").onclick = () => $("viewer").close();

/* ---------- The patient's own voice ---------- */
// How somebody says it can matter as much as what they say: out of breath, in pain, unsure.
const theirVoice = new Audio();
let hearing = "";  // the recording that is playing now
function hearThem(q, part) {
  const key = `${part}-${q.id}`, box = make("div", "", "hearThem"), wrong = make("p", "", "error");
  const b = button("", "second small", async () => {
    if (hearing === key) return stopHearing();
    if (talking) return;  // the microphone is on
    stopHearing();
    hearing = key;
    showHearing();
    wrong.textContent = "";
    theirVoice.src = SILENCE;
    theirVoice.play().catch(() => {});  // lets phones play what arrives after this tap
    let url = "";
    try {
      const sound = await (await post("/api/doctor/sound", json({ doctor: pass, question: q.id, part }))).blob();
      if (hearing !== key) return;
      url = URL.createObjectURL(sound);
      await new Promise((over, failed) => { theirVoice.onended = theirVoice.onpause = over; theirVoice.onerror = failed; theirVoice.src = url; theirVoice.play().catch((error) => { if (error.name !== "AbortError") failed(error); }); });
    } catch (error) { if (hearing === key) wrong.textContent = error.code ? explainFailure(error) : t("docHearFail"); }
    if (url) URL.revokeObjectURL(url);
    if (hearing === key) stopHearing();
  });
  wrong.setAttribute("role", "alert");
  b.dataset.hears = key;
  box.append(b, wrong);
  nameHearing(b);
  return box;
}
function nameHearing(b) { const on = b.dataset.hears === hearing; b.replaceChildren(lineIcon(on ? "pause" : "play"), make("span", t(on ? "stopVoice" : "docHearThem"))); }
function showHearing() { for (const b of document.querySelectorAll("[data-hears]")) nameHearing(b); }
function stopHearing() { hearing = ""; theirVoice.onended = theirVoice.onpause = theirVoice.onerror = null; theirVoice.pause(); showHearing(); }

/* ---------- One question ---------- */
// The lines that the paper agent picked for this question, word for word. Each one opens the paper it stands on.
function drawFound(q) {
  if (q.looking) return [make("p", t("docLooking"), "note looking")];
  if (!q.found) return [];
  const list = make("ul", "", "found");
  for (const line of q.found.lines) {
    const li = make("li"), at = q.patient.reports.findIndex((report) => report.id === line.report);
    const row = at < 0 ? make("div") : button("", "", () => openPapers(q, at));
    row.append(make("b", line.text), make("span", at < 0 ? t("docFoundBefore") : line.title || `${t("docPapers")} ${at + 1}`));
    li.append(row);
    list.append(li);
  }
  const read = make("p", t("docFoundRead", q.found.read, q.found.papers), "fine");
  return [make("h3", t("docFound")), q.found.lines.length ? list : make("p", t("docFoundNone")), read];
}
const called = (q) => inDemo(q.patient.name, news.practice);
function drawAbout(q) {
  const box = make("div", "", "about"), before = news.questions.filter((other) => other.patient.id === q.patient.id && other.id !== q.id && other.answer);
  if (q.patient.note) box.append(make("p", inDemo(q.patient.note, news.practice), "remember"));
  if (q.state === "waiting" && !q.by) box.append(...drawFound(q));
  // Another doctor's patient: once they have understood, their papers are closed again.
  const none = t(q.of && q.state === "understood" ? "docClosed" : "docNoPapers");
  box.append(make("h3", t("docPapers")), q.patient.reports.length ? thumbnails(q) : make("p", none, "fine"));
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
// Does this question wait for this doctor? Not while another one is answering it.
const needsMe = (q) => q.unseen || (!q.by && (q.state === "waiting" || q.state === "said_back"));
const alarms = (q) => q.urgent && needsMe(q);  // their newest words sound like an emergency
// Every other question is one line, with its first words and how far it is.
function drawRow(card) {
  const q = card.q, name = make("b", called(q)), about = make("span", "", "about"), when = make("span", ago(q.minutes), "ago"), words = make("span", q.shown || q.said, "start");
  const state = q.unseen ? t("unseenRow") : q.by && q.state === "waiting" ? t("docBy", nameInside(q.by)) : { waiting: "", said_back: `${t(q.back_lost ? "docLostHead" : "docUnderstood")}: ${q.back_shown || q.back}`, answered: t(q.emergency ? "docSentUrgent" : "docSentWaiting"), understood: t("docDone") }[q.state];
  const b = button("", "row", () => { if (talking) return; opened = picked = q.id; drawCards(); card.el.focus({ preventScroll: true }); card.el.scrollIntoView({ block: "nearest" }); });
  words.lang = q.shown ? helper : q.language;
  about.append(name, when);
  if (alarms(q)) about.append(make("span", t("urgent"), "tag"));
  b.append(about, words);
  if (state) b.append(make("span", state, "note"));
  card.ago = when;
  card.error = make("p", "", "error");
  card.el.className = needsMe(q) ? "closed needs" : "closed";
  card.el.removeAttribute("tabindex");
  card.el.replaceChildren(b, card.error);
}
function drawCard(card) {
  if (card.q.id !== opened) return drawRow(card);
  const q = card.q, question = make("p", q.shown || q.said, (q.shown || q.said).length > 160 ? "question long" : "question"), when = make("span", ago(q.minutes), "ago"), top = make("div", "", "top");
  card.el.className = q.state !== "waiting" || card.draft ? "card talked" : "card";  // on a phone, the answer then comes before the papers
  card.el.tabIndex = -1;
  card.ago = when;
  question.lang = q.shown ? helper : q.language;
  top.append(make("b", q.of ? `${called(q)} (${t("docOf", nameInside(q.of))})` : called(q)), when);
  card.error = make("p", "", "error");
  card.error.setAttribute("role", "alert");
  const asks = [];
  if (q.translating && !q.shown) asks.push(make("p", t("docWorking"), "note"));
  else if (!q.shown) asks.push(make("p", t("docUntranslated"), "error"));
  else if (q.said !== q.shown) asks.push(said(t("docWords", inWords(q.language)), q.said, q.language));
  if (q.talked) asks.push(make("p", t("docTalked"), "fine"));
  if (q.said_unsure) asks.push(make("p", t("docUnsure"), "error"));
  else if (q.said_differs) asks.push(make("p", t("docLost"), "error"));
  const lost = q.back_lost && q.state === "said_back";
  // The button of the patient's page says exactly this, so it is not said twice.
  const pressed = lost && q.back === WORDS[q.language].askMore;
  const understood = pressed ? [make("p", t("docLostHead"), "note")] : q.back ? [said(t(lost ? "docLostHead" : "docUnderstood"), q.back_shown || q.back, q.back_shown ? helper : q.language, "strong")] : [];
  understood[0]?.classList.add("understood");
  if (pressed) { /* there is nothing to translate */ }
  else if (q.back && q.translating && !q.back_shown) understood.push(make("p", t("docWorking"), "note"));
  else if (q.back && !q.back_shown) understood.push(make("p", t("docUntranslated"), "error"));
  else if (q.back !== q.back_shown) understood.push(said(t("docWords", inWords(q.language)), q.back, q.language));
  if (q.back_unsure) understood.push(make("p", t("docUnsure"), "error"));
  else if (q.back_differs) understood.push(make("p", t("docLost"), "error"));
  if (q.back && q.back_recorded) understood.push(hearThem(q, "back"));
  const left = make("div", "", "asks"), body = make("div", "", "does");
  if (alarms(q)) left.append(make("p", t("docUrgent"), "alarm"));
  left.append(top, question, ...(q.recorded ? [hearThem(q, "asked")] : []), ...asks);
  // One kind of mark at a time: after a mistake the doctor explains again anyway, and the next reply is compared too.
  const wrong = q.to_check.filter((one) => one.patient), left_out = wrong.length ? [] : q.to_check;
  if (q.answer && !card.again) {
    const answer = said(answeredBy(q), inExample(q.answer, news.practice, helper) || q.answer, helper);
    body.append(markIn(markIn(answer, wrong.map((one) => one.doctor), "off"), left_out.map((one) => one.doctor), "left"));
  }
  if (wrong.length) markIn(understood[0], wrong.map((one) => one.patient), "off");
  if (q.by && q.state === "waiting") body.append(make("p", t("docBy", nameInside(q.by)), "note"));
  if (q.state === "waiting" && !q.by && !q.of && q.stage !== "own") body.append(make("p", q.stage === "nobody" ? t("docNobody", q.told) : t("docPassed"), "note"));
  if (q.state === "answered" && !card.again) {
    body.append(make("p", t(q.emergency ? "docSentUrgent" : "docSentWaiting"), "note"));
    if (q.emergency) body.append(q.heard ? make("p", t("record").heard, "note") : make("p", t("docNotHeard"), "error"));
  }
  body.append(...understood);
  if (q.state === "understood") body.append(make("p", t("docDone"), "note done"));
  // Under what the other doctor did, so that it is read before it is marked as seen.
  if (q.unseen) {
    const box = make("div", "", "helped");
    box.append(make("p", t("unseen")), button(t("seen"), "solid", () => act(card, () => post("/api/doctor/seen", json({ doctor: pass, question: q.id })))));
    body.append(box);
  }
  // In a demo nobody else is there to say it back, so the visitor goes on as the patient.
  if (q.state === "answered" && news.practice && !framed) body.append(Object.assign(make("a", t("docTry"), "solid big"), { href: $("openBoth").href }));
  if (q.state === "said_back" && !card.again && !q.by) {
    // With nothing to point at, nothing is said: it must never look as if the app had found the reply right.
    if (wrong.length || left_out.length) body.append(make("p", [wrong.length && t("docOff"), left_out.length && t("docLeft")].filter(Boolean).join(" "), "compare"));
    const row = make("div", "", "actions");
    // Neither button stands out: a quick press on the wrong one would hide a misunderstanding.
    // Whoever says "I did not understand" has said nothing that could be right.
    row.append(...(lost ? [] : [
      button(t("docRight"), "second", () => act(card, () => post("/api/doctor/agree", json({ doctor: pass, question: q.id }))))]),
      button(t("docAgain"), lost ? "solid big" : "second", () => { Object.assign(card, { again: true, text: inExample(q.answer, news.practice, helper) || q.answer }); drawCard(card); card.el.querySelector(".speakIt").focus({ preventScroll: true }); if (framed) parent.guide?.(); else bring(card.el.querySelector(".reply")); }));
    body.append(row);
  }
  if (!q.by && (q.state === "waiting" || card.again)) body.append(card.draft ? drawDraft(card) : drawReply(card));
  if (!body.contains(card.error)) body.append(card.error);
  card.el.replaceChildren(left, drawAbout(q), body, drawRecord(card));
  const field = card.el.querySelector(".reply textarea");
  if (field?.value) grow(field);
}
// For the page with both sides: the part of the open question that the doctor has not dealt with yet.
function newPart() {
  const card = cards.get(opened);
  if (card?.again) return card.el.querySelector(".draft, .reply");
  return card?.q.state === "said_back" && !card.q.by ? card.el.querySelector(".understood") : null;
}
const answeredBy = (q) => (q.answered_by ? t("docByDone", nameInside(q.answered_by)) : t("docYou"));
function drawReply(card) {
  const box = make("form", "", "reply"), text = make("textarea"), typing = make("div", "", "typing"), others = make("div", "", "less");
  const mic = button(t("docSpeak"), "solid big speakIt", () => record(card, mic, text, check));
  const check = make("button", t("docCheck"), "solid");
  Object.assign(text, { rows: 1, maxLength: 600, value: card.text ?? "", placeholder: t("typeInstead"), id: `text-${card.q.id}` });
  text.setAttribute("aria-label", t("docYou"));
  typing.append(text, check);
  text.oninput = () => { card.text = text.value; };
  box.onsubmit = (event) => {
    event.preventDefault();
    if (!text.value.trim()) return text.focus();
    prepare(card, { text: text.value });
  };
  // Visitors have nothing to answer, so this comes first for them. Only the first made-up patient has weak kidneys, and
  // whoever explains again uses fewer words.
  const example = t(card.q.urgent ? "docExampleUrgent" : !card.again && card.q.patient.name === WORDS.en.madeUp[0] ? "docExample" : "docExampleShort");
  if (news.practice) box.append(button(t("docUseExample"), "second small", () => { text.value = card.text = example; grow(text); check.focus(); }));
  box.append(mic, card.error, typing, others);  // "type the answer below" has to stand above the place for typing
  if (card.again) others.append(button(t("docBack"), "plain", () => { Object.assign(card, { again: false, draft: null, text: "" }); drawCard(card); card.el.focus({ preventScroll: true }); }));
  // The patient's own doctor can pass a question on once, and a helping doctor can give it back.
  if (card.q.state === "waiting" && (card.q.of || card.q.stage === "own")) others.append(button(t("docBusy"), "plain busyOne", () => act(card, () => post("/api/doctor/busy", json({ doctor: pass, question: card.q.id })))));
  return box;
}
function drawDraft(card) {
  const d = card.draft, box = make("div", "", "draft"), row = make("div", "", "actions");
  const same = card.q.language === helper;
  box.append(said(t("docYou"), d.said, helper));
  for (const fix of d.fixes) box.append(make("p", t("docFixed", fix.wrote, fix.heard), "note"));
  if (!same) {
    const means = said(t("docMeans"), d.back, helper, "strong");
    if (d.second) means.append(make("small", t("docChecker")));
    box.append(said(t("docTheyHear", inWords(card.q.language)), d.answer, card.q.language), means);
  }
  if (d.meaning === "changed") box.append(make("p", t("docMeaning"), "error"));
  if (d.differs) box.append(make("p", t("docDiffers"), "error"));
  if (d.meaning === "unchecked") box.append(make("p", t("docUnchecked"), "note"));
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
  try { await work(); card.seen = picked = ""; await look(); }
  catch (error) { drawCard(card); card.error.textContent = explainFailure(error); }
  // The button that was pressed is gone, so go to the question that is open now.
  if (document.activeElement === document.body) cards.get(opened)?.el.focus({ preventScroll: true });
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
  bring(card.el.querySelector(".draft") ?? card.error);
}
async function record(card, mic, text, check) {
  if (talking) { if (talking.mic === mic) talking.recorder?.stop(); return; }
  stopHearing();
  const mine = (talking = { mic, recorder: null });
  card.error.textContent = "";
  mic.disabled = true;
  try {
    mine.recorder = await openMic({
      wanted: () => mic.isConnected,
      hear: (level, seconds) => { mic.style.setProperty("--level", level.toFixed(2)); mic.textContent = `${t("docStop")} (${Math.max(0, Math.ceil(MAX_SECONDS - seconds))})`; },
      nothing: () => { talking = null; if (mic.isConnected) { drawCard(card); card.error.textContent = translated("nothing", "Nothing was heard. Please say it again."); } },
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
let looks = 0, sayUntil = 0;
// What went wrong stays long enough to be read, although the page looks for news all the time.
function sayProblem(error) { $("inboxError").textContent = $("settingsError").textContent = explainFailure(error); sayUntil = Date.now() + 15000; }
async function look() {
  clearTimeout(timer);
  const language = helper, turn = ++looks;
  try {
    const body = await (await post("/api/doctor/inbox", json({ doctor: pass, language }))).json();
    if (turn !== looks) return;  // an older reply would show what is over
    const first = !news;
    news = body;
    if (Date.now() > sayUntil) $("inboxError").textContent = "";
    if (first) {
      wait.done();
      if (isApp && !news.practice) keep("doctor", pass);
      // The assistant's page is there for the doctor too: many small clinics have no assistant.
      showBar([["questions", "questions", "barQuestions", "/doctor"], ...news.assistant ? [["patients", "clinic", "clinicPatients", `/clinic#${news.assistant}`]] : [], ["settings", "settings", "settings", () => openBox($("settings"))]], $("whose"), "doctor");
      $("checking").hidden = true;
      $("gate").hidden = true;
      $("inbox").hidden = $("openSettings").hidden = false;
      $("settingsLanguages").append($("languages"));
    }
    drawDoctor();
    drawOffers();
    drawCards();
    if (first) alerts.find();
    if (first && news.practice) showPages("doctor");
    if (wanted) goTo(wanted);
  } catch (error) {
    if (turn !== looks) return;
    if (error.code === "pass" || error.code === "stopped") return refuse(error);
    if (error.code === "not_checked") return stillChecking();
    if (news) $("inboxError").textContent = explainFailure(error); else wait.failed(error);
  }
  clearTimeout(timer);
  timer = setTimeout(look, news?.questions.some((q) => q.translating || q.looking) ? SOON : EVERY);
}
function drawDoctor() {
  $("doctorName").textContent = nameOf(news);
  $("doctorIs").textContent = doctorIs(news);
  $("noSpecialty").hidden = Boolean(news.specialty);
  $("doctorIs").className = news.practice ? "pretend" : "";
  $("assistant").hidden = !news.assistant;
  $("openAssistant").href = `${location.origin}/clinic#${news.assistant}`;
  $("trying").hidden = !news.tries.length;
  $("openSecond").href = `${location.origin}/doctor#${news.second_link}`;
  $("openBoth").href = `${location.origin}/try#${pass}`;
  $("helpsNear").checked = news.colleagues;
  $("helpsFar").checked = news.elsewhere;
  $("helpsElse").hidden = news.practice;  // the demo has one clinic
  drawWaits();
  drawSpeaker();
  drawMail();
  drawVoice();
  const seen = JSON.stringify([helper, news.tries]);
  if (seen === $("tries").dataset.seen) return;
  $("tries").dataset.seen = seen;
  $("tries").replaceChildren(...news.tries.map((person) => {
    const li = make("li"), link = make("a", inDemo(person.name, true)), url = `${location.origin}/ask#${person.link}`;
    Object.assign(link, { href: url, target: "_blank" });
    li.append(link, button(t("clinicSend"), "second small", () => sendLink(url, "Samjhe?", $("tryDone"))));
    return li;
  }));
}
$("sendAssistant").onclick = () => sendLink($("openAssistant").href, "Samjhe?", $("assistantDone"));

async function choose(url, fields) {
  $("inboxError").textContent = $("settingsError").textContent = "";
  try { await post(url, json({ doctor: pass, ...fields })); } catch (error) { sayProblem(error); }
  await look();
}
for (const [id, whose] of [["helpsNear", "colleagues"], ["helpsFar", "elsewhere"]]) $(id).onchange = async () => { $(id).disabled = true; await choose("/api/doctor/helps", { whose, on: $(id).checked }); $(id).checked = news[whose]; $(id).disabled = false; };
const isEmail = (text) => /^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$/.test(text.trim());
// Only where the site can send emails, and never in the demo.
function drawMail() {
  $("mail").hidden = news.email === undefined;
  $("mailStop").hidden = !news.email;
  if (document.activeElement !== $("mailTo") && $("mailTo").dataset.kept !== news.email) $("mailTo").value = $("mailTo").dataset.kept = news.email ?? "";
}
async function setMail(email) {
  const buttons = $("mail").querySelectorAll("button");
  $("mailDone").textContent = "";
  $("mailDone").className = "";
  for (const one of buttons) one.disabled = true;
  try {
    await post("/api/doctor/email", json({ doctor: pass, language: helper, email }));
    if (email) $("mailDone").textContent = t("mailSent", email); else $("mailTo").value = "";
  } catch (error) { [$("mailDone").textContent, $("mailDone").className] = [explainFailure(error), "error"]; }
  await look();
  for (const one of buttons) one.disabled = false;
}
$("mail").querySelector("form").onsubmit = (event) => {
  event.preventDefault();
  const email = $("mailTo").value.trim();
  if (isEmail(email)) return setMail(email);
  [$("mailDone").textContent, $("mailDone").className] = [t("joinBadEmail"), "error"];
  $("mailTo").focus();
};
$("mailStop").onclick = () => setMail(null);
/* ---------- The doctor's own voice ---------- */
const voicePlayer = new Audio();
let voiceBusy = false, voiceAnew = false;  // sending or playing; and "record it again" was pressed
function drawVoice() {
  if (voiceBusy || talking?.mic === $("voiceRecord")) return;
  const seen = JSON.stringify([helper, news.voice, voiceAnew]), reading = !news.voice || voiceAnew;
  if (seen === $("voice").dataset.seen) return;
  $("voice").dataset.seen = seen;
  $("voiceWords").textContent = news.voice_words;
  $("voiceRecord").textContent = t("voiceRecord");
  $("voiceReading").hidden = $("voiceRecord").hidden = !reading;
  $("voiceMine").hidden = reading;
  $("voiceUse").hidden = news.voice === "on";
  $("voiceState").textContent = news.voice ? t(news.voice === "on" ? "voiceOn" : "voiceReady") : "";
  $("voiceState").className = news.voice === "on" ? "note done" : "note";
  $("voiceTries").replaceChildren(...OFFERED.map((code) => { const b = choice(code, false, () => hearMyself(b, code)); b.removeAttribute("aria-pressed"); return b; }));
}
// One thing at a time. What went wrong is said right here, and the buttons come back.
async function voiceWork(work) {
  if (voiceBusy) return;
  voiceBusy = true;
  $("voiceError").textContent = $("voiceDone").textContent = "";
  const buttons = $("voice").querySelectorAll("button");
  for (const b of buttons) b.disabled = true;
  try { await work(); } catch (error) { $("voiceError").textContent = error.name === "EncodingError" ? translated("voice_sound", "That recording cannot be used. Please record it again.") : explainFailure(error); }
  for (const b of buttons) b.disabled = false;
  voiceBusy = false;
  $("voice").dataset.seen = "";
  drawVoice();
}
async function hearMyself(b, language) {
  voicePlayer.src = SILENCE;
  voicePlayer.play().catch(() => {});  // lets phones play what arrives after this tap
  await voiceWork(async () => {
    b.textContent = "…";
    const { clips } = await (await post("/api/doctor/voice/hear", json({ doctor: pass, language }))).json();
    for (const clip of clips) await new Promise((over) => { voicePlayer.onended = voicePlayer.onerror = over; voicePlayer.src = `data:audio/mpeg;base64,${clip}`; voicePlayer.play().catch(over); });
  });
}
async function chooseVoice(use) {
  await voiceWork(async () => {
    news.voice = (await (await post("/api/doctor/voice/use", json({ doctor: pass, use }))).json()).voice;
    voiceAnew = false;
    if (use === "delete") $("voiceDone").textContent = t("voiceGone");
  });
  (use === "delete" ? $("voiceRecord") : $("voiceDelete")).focus();
}
$("voiceUse").onclick = () => chooseVoice("on");
$("voiceDelete").onclick = () => chooseVoice("delete");
$("voiceAgain").onclick = () => { voiceAnew = true; drawVoice(); $("voiceRecord").focus(); };
$("voiceRecord").onclick = async () => {
  const mic = $("voiceRecord");
  if (talking) { if (talking.mic === mic) talking.recorder?.stop(); return; }
  if (voiceBusy) return;
  const mine = (talking = { mic, recorder: null }), over = () => { talking = null; mic.disabled = false; mic.classList.remove("on"); mic.textContent = t("voiceRecord"); };
  $("voiceError").textContent = $("voiceDone").textContent = "";
  mic.disabled = true;
  try {
    mine.recorder = await openMic({
      wanted: () => $("settings").open,
      hear: (level, seconds) => { mic.style.setProperty("--level", level.toFixed(2)); mic.textContent = `${t("docStop")} (${Math.max(0, Math.ceil(MAX_SECONDS - seconds))})`; },
      nothing: () => { over(); $("voiceError").textContent = translated("nothing", "Nothing was heard. Please say it again."); },
      done: (audio) => {
        over();
        voiceWork(async () => {
          mic.textContent = t("docWorking");
          const form = new FormData();
          for (const [key, value] of Object.entries({ doctor: pass, language: helper, audio: await plainSound(audio) })) form.set(key, value);
          news.voice = (await (await post("/api/doctor/voice", { body: form })).json()).voice;
          voiceAnew = false;
        });
      },
    });
    if (!mine.recorder) return over();
    mic.disabled = false;
    mic.classList.add("on");
  } catch (error) { over(); $("voiceError").textContent = t("mic")[error.name] ?? t("mic").other; }
};
$("settings").addEventListener("close", () => { voicePlayer.pause(); if (talking?.mic === $("voiceRecord")) { const { recorder } = talking; talking = null; $("voiceRecord").classList.remove("on"); $("voice").dataset.seen = ""; recorder?.drop(); } });

function drawSpeaker() {
  const row = $("speaker").querySelector("div"), seen = `${helper} ${news.speaks}`;
  if (row.dataset.seen === seen) return;
  const inUse = row.contains(document.activeElement);
  row.dataset.seen = seen;
  row.replaceChildren(...[["woman", "voiceWoman"], ["man", "voiceMan"]].map(([sort, label]) => {
    const b = button(t(label), "language", () => choose("/api/doctor/speaks", { voice: sort }));
    b.setAttribute("aria-pressed", sort === news.speaks);
    return b;
  }));
  if (inUse) row.querySelector("[aria-pressed=true]").focus();
}
function drawWaits() {
  const row = $("waits").querySelector("div"), seen = `${helper} ${news.wait}`;
  if (row.dataset.seen === seen) return;
  const inUse = row.contains(document.activeElement);
  row.dataset.seen = seen;
  row.replaceChildren(...[3, 10, 30].map((minutes) => {
    const b = button(t("docMinutes", minutes), "language", () => choose("/api/doctor/wait", { minutes }));
    b.setAttribute("aria-pressed", minutes === news.wait);
    return b;
  }));
  if (inUse) row.querySelector("[aria-pressed=true]").focus();
}

// Other doctors' patients. Nothing here says who they are or what they asked.
function drawOffers() {
  const seen = JSON.stringify([helper, news.offers]);
  if (seen === $("offers").dataset.seen) return;
  $("offers").dataset.seen = seen;
  $("offers").replaceChildren(...[...news.offers].sort((a, b) => b.urgent - a.urgent).map((offer) => {
    const box = make("article", "", "card waiting offer"), words = make("div");
    if (offer.urgent) words.append(make("span", t("urgent"), "tag"));
    words.append(make("h2", t("docOffers")), make("p", [t("specialties")[offer.specialty], t("docOffer", inWords(offer.language), ago(offer.minutes))].filter(Boolean).join(". ")), make("p", t("docOffersWhy"), "fine"));
    const yes = button(t("docAccept"), "solid big", async () => {
      yes.disabled = true;
      wanted = offer.id;  // once accepted, the page goes straight to it
      try { await post("/api/doctor/accept", json({ doctor: pass, question: offer.id })); await look(); }
      catch (error) { wanted = ""; yes.disabled = false; sayProblem(error); look(); }
    });
    box.append(words, yes);
    return box;
  }));
}

// On the page with both sides, the patient whose screen is open comes first.
let beside = "";
function explaining(name) { return [...cards.values()].some((card) => card.again && card.q.patient.name === name); }
function unread(name) { return Boolean(news?.questions.some((q) => q.unseen && q.patient.name === name)); }  // another doctor helped
function putFirst(name) { if (name !== beside) { beside = name; picked = ""; if (news) drawCards(); } }
// One question at a time: the one the doctor tapped, or else the next one that waits for them.
function chooseOpen(list) {
  const now = list.find((q) => q.id === opened), card = cards.get(opened);
  const here = !beside || now?.patient.name === beside;  // an answer that is not sent yet waits in its card
  if (now && (talking || picked === opened || (here && (card?.draft || card?.again)) || card?.el.querySelector("textarea:focus"))) return;
  // An emergency goes before any question that the doctor has not begun to answer.
  const alarm = !beside && list.find(alarms);
  if (alarm && !(now && alarms(now))) return void (opened = alarm.id);
  if (now && needsMe(now) && (!beside || now.patient.name === beside)) return;
  const next = list.find((q) => needsMe(q) && q.patient.name === beside) ?? (now && needsMe(now) ? now : list.find(needsMe));
  opened = next?.id ?? now?.id ?? list.find((q) => q.state === "answered")?.id ?? "";
}
function drawCards() {
  const order = { waiting: 0, said_back: 0, answered: 1, understood: 2 };
  const place = (q) => (alarms(q) ? -2 : 0) + (q.unseen ? 0 : q.by && order[q.state] === 0 ? 1 : order[q.state]) - (q.patient.name === beside && needsMe(q) ? 1 : 0);
  const list = [...news.questions].sort((a, b) => place(a) - place(b) || b.minutes - a.minutes);
  for (const [id, card] of cards) if (!list.some((q) => q.id === id)) { card.el.remove(); cards.delete(id); }
  const before = opened;
  chooseOpen(list);
  for (const q of list) {
    if (!cards.has(q.id)) { cards.set(q.id, { el: make("article"), seen: "" }); }
    const card = cards.get(q.id), { minutes, ...rest } = q;
    const seen = JSON.stringify([helper, q.id === opened, rest, list.filter((other) => other.patient.id === q.patient.id && other.id !== q.id).map((other) => other.answer)]);
    card.q = q;
    // A card is drawn again only when something in it changed, and never while the doctor speaks or types in it.
    const inside = (talking && card.el.contains(talking.mic)) || card.el.querySelector("textarea:focus");
    if (seen !== card.seen && !inside) { card.seen = seen; drawCard(card); } else card.ago.textContent = ago(minutes);
  }
  // Whatever is already in its place stays there, so that nobody loses what they are typing.
  const fill = (box, els) => { if (els.length !== box.children.length || els.some((el, i) => box.children[i] !== el)) box.replaceChildren(...els); };
  const rest = list.filter((q) => q.id !== opened && !alarms(q)).map((q) => cards.get(q.id).el);
  fill($("alarms"), list.filter((q) => q.id !== opened && alarms(q)).map((q) => cards.get(q.id).el));  // above what the doctor is doing now
  fill($("rows"), fewer(rest, rows, $("moreRows")));
  fill($("cards"), opened ? [cards.get(opened).el] : []);
  $("others").hidden = !rest.length;
  $("inbox").classList.toggle("one", Boolean(opened));
  // The next patient's question starts at the top, so that the doctor sees whose it is.
  if (before && opened !== before && $("cards").getBoundingClientRect().top < 0) $("cards").scrollIntoView({ block: "start" });
  const waiting = list.filter(needsMe).length + news.offers.length;
  barCount("questions", waiting);
  const text = list.length || news.offers.length ? (waiting ? t("docWaiting", waiting) : "") : t(framed ? "tryWaits" : "docNone");
  if ($("waiting").textContent !== text) $("waiting").textContent = text;
  // In the demo the other side is empty until somebody asks.
  const none = framed && !list.length && !news.offers.length;
  $("inbox").classList.toggle("none", none);
  if (!none) $("inbox").querySelector(":scope>.ic")?.remove(); else if (!$("inbox").querySelector(":scope>.ic")) $("waiting").before(lineIcon("doctor"));
  $("waiting").classList.toggle("quiet", waiting === 1 && list.length > 0);  // one question needs no counting, but screen readers say that it came
  document.title = `${waiting ? `(${waiting}) ` : ""}${t("docTitle")}`;
}
const rows = { now: 8 };
$("moreRows").onclick = () => { const from = rows.now; rows.now += 20; drawCards(); $("rows").children[from]?.querySelector("button").focus(); };
// An alert was tapped: go straight to that question.
function goTo(id) {
  const card = cards.get(id);
  if (!card || talking) return;
  wanted = "";
  opened = picked = id;
  drawCards();
  card.el.focus({ preventScroll: true });
  card.el.scrollIntoView({ block: "start", behavior: "smooth" });
}

/* ---------- Alerts on this device ---------- */
const alerts = alertsFor("doctor", pass, { ask: "alertsAsk", why: "alertsWhy", on: "alertsOn", cls: "second" });
if (canAlert) navigator.serviceWorker.addEventListener("message", ({ data }) => { wanted = data.question; look(); });

/* ---------- The page ---------- */
const framed = document.documentElement.classList.contains("framed");
$("openSettings").onclick = () => openBox($("settings"));
$("settingsClose").onclick = () => $("settings").close();
function refuse(error) {
  wait?.done();
  $("settings").close();
  $("top").prepend($("languages"));
  $("openSettings").hidden = true;
  $("inbox").hidden = $("checking").hidden = true;
  $("gate").hidden = false;
  $("gateError").textContent = error ? explainFailure(error) : "";
}
/* ---------- A doctor who is not on the list yet ---------- */
// They have their link already. It opens the page once somebody has checked them.
function stillChecking() {
  wait.done();
  if (isApp) keep("doctor", pass);
  news = null;
  $("inbox").hidden = $("gate").hidden = true;
  $("checking").hidden = false;
  document.title = t("joinWaitTitle");
  timer = setTimeout(look, 20000);
}
$("joinCopy").onclick = () => sendLink(location.href, "Samjhe?", $("joinCopied"));
let inviter = "";
function sayInviter() { if (inviter) { $("joinTitle").textContent = t("deskInvited", inviter); $("joinWhy").textContent = t("deskInvitedWhy"); } }
function openJoin(yes) {
  $("join").hidden = !yes;
  $("gate").hidden = yes;
  document.title = t(yes ? "joinTitle" : "docInvited");
  (yes ? $("joinName") : $("openJoin")).focus();
  scrollTo({ top: 0 });
}
$("openJoin").onclick = () => openJoin(true);
$("joinBack").onclick = () => { if (isApp) location.replace("/app"); else openJoin(false); };
// A field that is being corrected is not marked as wrong any more.
$("join").oninput = ({ target }) => { target.removeAttribute("aria-invalid"); $("joinError").textContent = ""; };
$("join").onsubmit = async (event) => {
  event.preventDefault();
  const fields = [...$("join").querySelectorAll(".field:not([hidden]) :is(input, select)")], empty = fields.find((field) => field.value.trim().length < (field.tagName === "SELECT" ? 1 : 2));
  const phone = $("joinPhone").value.trim(), bad = empty ?? (invite ? null : !/^[+\d][\d -]{4,18}$/.test(phone) ? $("joinPhone") : isEmail($("joinEmail").value) ? null : $("joinEmail"));
  for (const field of fields) if (field === bad) field.setAttribute("aria-invalid", "true"); else field.removeAttribute("aria-invalid");
  $("joinError").textContent = bad ? t(empty ? "joinMissing" : bad === $("joinEmail") ? "joinBadEmail" : "clinicBadPhone") : "";
  // One field under the other makes a long page, so there the problem is said at the field. Otherwise above the button.
  if (bad && innerWidth < 1280) bad.closest(".field").append($("joinError")); else $("joinSend").parentNode.before($("joinError"));
  if (bad) { bad.focus(); return bring(innerWidth < 1280 ? bad.closest(".field") : $("joinError")); }
  $("joinSend").disabled = true;
  try { location.hash = (await (await post(invite ? "/api/clinics/doctor" : "/api/team/join", json({ ...invite && { invite }, language: helper, elsewhere: $("joinHelps").checked, ...Object.fromEntries(fields.map((field) => [field.name, field.value.trim()])) }))).json()).doctor; }
  catch (error) { $("joinError").textContent = explainFailure(error); bring($("joinError")); }
  $("joinSend").disabled = false;
};
$("paste").querySelector("form").onsubmit = (event) => {
  event.preventDefault();
  const given = $("pasted").value.trim().split("#").pop();
  if (given.includes(".")) location.hash = given; else $("pasted").focus();
};
$("practice").onclick = () => openDemo("doctor");
function setLanguage(code) {
  if (talking) return;
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { if (!talking) { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); } })));
  fillWords();
  $("gets").replaceChildren(...t("docGets").map((line) => make("li", line)));
  document.title = t("docInvited");
  sayInviter();
  fillSpecialties($("joinSpecialty"), $("joinSpecialty").value);
  for (const card of cards.values()) card.draft = null;  // it was written in the other language
  if (news) alerts.draw();
  if (pass) look();
}
if (!pass) refuse();
setLanguage(firstLanguage());
if (!pass && !invite) showPages("doctor");
if (invite) join(); else if (!pass && isApp) openJoin(true);  // the app has asked already who they are
// The clinic is known already, and vouches for its doctor. So there is less to fill in.
async function join() {
  try {
    const { clinic } = await (await post("/api/clinics/invited", json({ invite }))).json();
    for (const field of $("join").querySelectorAll(".field:has(#joinClinic, #joinCity, #joinPhone, #joinEmail)")) field.hidden = true;
    inviter = clinic;
    openJoin(true);
    sayInviter();
  } catch (error) { $("gateError").textContent = explainFailure(error); }
}
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && news) look(); });
