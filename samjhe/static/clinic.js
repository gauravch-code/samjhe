// The assistant's page: add a patient with their papers, and send that patient their own link.
"use strict";
// This app is a clinic's with several doctors, or a doctor's who looks after their patients here too: the way back to that page.
const back = kept("desk") ? ["doctors", "doctor", "deskDoctors", "/clinics"] : kept("doctor") ? ["questions", "questions", "barQuestions", "/doctor"] : null;
const LONGEST = 2000;  // pixels: small print stays readable, and the photo stays small enough to send
const pass = ownLink("clinic");
const PHONE = /^[+\d][\d -]{4,18}$/;  // the server checks the same
let clinic = null, language = "en", busy = false, preparing = 0;
let picked = [];       // the papers for the new patient
let addingTo = null;   // or a patient who is already here

const askLink = (patient) => `${location.origin}/ask#${patient.link}`;
const send = (patient, done) => sendLink(askLink(patient), "Samjhe?", done);

/* ---------- One thing on the screen at a time: the list, a new patient, or one patient ---------- */
const framed = document.documentElement.classList.contains("framed");
let now = { view: "home" }, step = 1;  // which half of the form for a new patient
const VIEWS = { home: "everyone", new: "newPatient", one: "one", fix: "fixPatient" };
const shown = () => clinic.patients.find((patient) => patient.id === now.id);
function show(next, focus = true) {
  now = next;
  if (["one", "fix"].includes(now.view) && !shown()) now = { view: "home" };
  for (const [view, id] of Object.entries(VIEWS)) $(id).hidden = view !== now.view;
  $("who").hidden = step !== 1;
  $("papersStep").hidden = step !== 2;
  $("papersFor").textContent = $("name").value.trim();
  barAt(now.view === "new" && !back ? "add" : "patients");
  if (now.view === "one") drawOne();
  if (now.view === "fix") fillFix();
  if (!focus) return;
  [...$(VIEWS[now.view]).querySelectorAll("h1")].find((title) => title.offsetParent)?.focus({ preventScroll: true });
  scrollTo({ top: 0 });
  if (framed) setTimeout(() => parent.toScreens?.(), 60);  // there the page around this one has to move
}
// The phone's own back button works too. Inside the demo page there is no history of its own.
function go(next, instead = false) {
  if (!framed) history[instead ? "replaceState" : "pushState"](next, "");
  show(next);
}
function goBack() {
  if (now.view === "new" && step === 2) { step = 1; return true; }
  return false;
}
addEventListener("popstate", ({ state }) => {
  if (!clinic) return;
  if (goBack()) { history.pushState(now, ""); return show(now); }
  show(state?.view ? state : { view: "home" });
});
for (const b of document.querySelectorAll(".goBack")) b.onclick = () => { if (!framed) history.back(); else show(goBack() ? now : now.view === "fix" ? { view: "one", id: now.id } : { view: "home" }); };
$("add").onclick = () => { go({ view: "new" }); if (step === 1 && !$("name").value) $("name").focus(); };

/* ---------- Papers ---------- */
// Drawing the photo again makes it smaller, and leaves behind the place and time that phones hide in photos.
async function shrink(file) {
  if (file.type === "application/pdf") return file;
  let picture;
  // Older phones do not know the second part, and turn the photo the right way by themselves.
  try { picture = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => createImageBitmap(file)); }
  catch { throw Object.assign(new Error("That file type cannot be read. Use a JPG or PNG photo, or a PDF."), { code: "kind" }); }
  const scale = Math.min(1, LONGEST / Math.max(picture.width, picture.height)), canvas = make("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
}
function drawPicked() {
  $("picked").replaceChildren(...picked.map((paper) => {
    const li = make("li");
    if (paper.url) li.append(Object.assign(make("img"), { src: paper.url, alt: paper.name })); else li.append(make("span", t("docPdf"), "pdf"));
    li.append(make("span", paper.name, "fine"), button(t("clinicDrop"), "second small", () => {
      URL.revokeObjectURL(paper.url);
      picked = picked.filter((other) => other !== paper);
      drawPicked();
      $("files").focus();
    }));
    return li;
  }));
}
for (const input of [$("camera"), $("files")]) input.onchange = async () => {
  const files = [...input.files], to = addingTo;
  input.value = "";
  addingTo = null;
  const problem = $(to ? "knownError" : "filesError");
  problem.textContent = "";
  preparing++;  // saving now would leave these papers out, or give them to the next patient
  canSave();
  try {
    const papers = await Promise.all(files.map(async (file) => ({ name: file.name, blob: await shrink(file) })));
    if (to) return void (await addPapers(to, papers));
    picked.push(...papers.map((paper) => ({ ...paper, url: paper.blob.type === "application/pdf" ? "" : URL.createObjectURL(paper.blob) })));
    drawPicked();
  } catch (error) { problem.textContent = explainFailure(error); }
  finally { preparing--; canSave(); }
};
const canSave = () => { $("save").disabled = busy || preparing > 0; };
// Not every phone says when somebody closes the list of photos without choosing one.
for (const label of document.querySelectorAll(".starts label")) label.addEventListener("click", () => { addingTo = null; });
$("files").oncancel = $("camera").oncancel = () => { addingTo = null; };

function filled(fields, papers) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ clinic: pass, ...fields })) form.set(key, value);
  for (const { blob, name } of papers) form.append("files", blob, name);
  return { body: form };
}
async function addPapers(patient, papers) {
  if (!papers.length) return;
  $("knownDone").textContent = t("clinicSaving");
  try {
    Object.assign(patient, await (await post("/api/clinic/reports", filled({ patient: patient.id }, papers))).json());
    drawPatients();
    drawOne();
  } finally { $("knownDone").textContent = ""; }
}

/* ---------- A new patient ---------- */
$("newPatient").onsubmit = async (event) => {
  event.preventDefault();
  if (busy || preparing) return;
  if (step === 1) return toPapers();
  const name = $("name").value.trim(), phone = $("phone").value.trim(), agreed = $("agreed").checked;
  $("agreedError").textContent = agreed ? "" : t("clinicNeedAgreed");
  if (!agreed) { $("agreed").focus(); return bring($("agreedError")); }
  busy = true;
  canSave();
  $("save").textContent = t("clinicSaving");
  $("saveError").textContent = "";
  try {
    const patient = await (await post("/api/clinic/patient", filled({ name, note: $("remember").value, language, agreed: true, share: $("share").checked, phone, words: t(clinic.practice ? "clinicAgreedDemo" : "clinicAgreed"), share_words: t("clinicShare") }, picked))).json();
    clinic.patients.unshift(patient);
    drawPatients();
    startAgain();
    go({ view: "one", id: patient.id, fresh: true }, true);
  } catch (error) { $("saveError").textContent = explainFailure(error); }
  busy = false;
  canSave();
  $("save").textContent = t("clinicSave");
};
// What is being corrected is not marked as wrong any more.
for (const [field, problem] of [["name", "nameError"], ["phone", "phoneError"], ["agreed", "agreedError"], ["fixName", "fixNameError"], ["fixPhone", "fixPhoneError"]]) $(field).addEventListener("input", () => { $(field).removeAttribute("aria-invalid"); $(problem).textContent = ""; });
// The name and phone number in one of the two forms. Null if one of them has to be written again.
function whoIs(nameId, phoneId) {
  const name = $(nameId).value.trim(), phone = $(phoneId).value.trim(), goodPhone = !phone || PHONE.test(phone);
  $(`${nameId}Error`).textContent = name ? "" : t("clinicNeedName");
  $(nameId).toggleAttribute("aria-invalid", !name);
  $(`${phoneId}Error`).textContent = goodPhone ? "" : t("clinicBadPhone");
  $(phoneId).toggleAttribute("aria-invalid", !goodPhone);
  if (name && goodPhone) return { name, phone };
  $(name ? phoneId : nameId).focus();
  bring($(`${name ? phoneId : nameId}Error`));
  return null;
}
function toPapers() {
  if (!whoIs("name", "phone")) return;
  step = 2;
  show(now);
}
function startAgain() {
  for (const paper of picked) URL.revokeObjectURL(paper.url);
  picked = [];
  step = 1;
  $("newPatient").reset();
  setSpeaks(helper);
  drawPicked();
}

/* ---------- One patient ---------- */
const called = (person) => inDemo(person.name, clinic.practice);
function drawOne() {
  const patient = shown();
  if (!patient) return;
  $("oneName").textContent = now.fresh ? t("clinicReady", patient.name) : called(patient);
  $("oneNew").hidden = !now.fresh;
  $("oneNote").textContent = inDemo(patient.note, clinic.practice);
  $("onePapers").textContent = [t("clinicReports", patient.reports.length), t("clinicDays", patient.days_left)].join(", ");
  $("oneOpen").href = askLink(patient);
  $("oneExplain").href = `${location.origin}/#to=${patient.link}`;
  $("knownDone").textContent = fixed ? t("clinicFixed") : "";
  $("knownError").textContent = "";
  fixed = false;
  drawAgreed(patient);
}
// What was agreed or corrected, and when, newest first.
function drawAgreed(patient) {
  const day = new Intl.DateTimeFormat(helper, { dateStyle: "medium", timeStyle: "short" });
  $("history").replaceChildren(...[...patient.history].reverse().map((entry) => {
    const li = make("li", ""), labels = { name: "clinicName", phone: "clinicPhone", language: "clinicLanguage", note: "clinicNote" };
    li.append(make("b", t("clinicHistory")[entry.what]));
    for (const [field, value] of Object.entries(entry.before)) li.append(make("p", `${t(labels[field])}: ${(field === "language" ? inBoth(value) : value) || "–"}`.replace("?:", "?")));
    li.append(make("span", day.format(entry.at * 1000)));
    if (entry.words) li.append(make("q", entry.words));
    return li;
  }));
  $("historyNone").hidden = patient.history.some((entry) => entry.what === "agreed");
  $("shareNow").textContent = t(patient.share ? "clinicShareStop" : "clinicShareStart");
}
// In the demo the patient's page opens beside the doctor's, and not in a tab of its own.
$("oneOpen").onclick = (event) => {
  if (!framed || !parent.openPatient) return;
  event.preventDefault();
  parent.openPatient($("oneOpen").href, shown().name);
};
$("shareNow").onclick = async () => {
  const patient = shown(), on = !patient.share;
  $("shareNow").disabled = true;
  $("knownError").textContent = "";
  try { Object.assign(patient, await (await post("/api/clinic/share", json({ clinic: pass, patient: patient.id, on, words: on ? t("clinicShare") : "" }))).json()); drawOne(); }
  catch (error) { $("knownError").textContent = explainFailure(error); }
  $("shareNow").disabled = false;
};

/* ---------- Correcting what was written about a patient ---------- */
let fixing = "";  // the patient whose details are in the form, so that a change of language keeps what was typed
let fixLanguage = "";
let fixed = false;  // just corrected, so the patient's own screen says so once
function fillFix() {
  const patient = shown();
  if (fixing !== patient.id) {
    fixing = patient.id;
    fixLanguage = patient.language;
    for (const [field, value] of [["fixName", patient.name], ["fixPhone", patient.phone], ["fixNote", patient.note]]) $(field).value = value;
    for (const id of ["fixNameError", "fixPhoneError", "fixError"]) $(id).textContent = "";
  }
  listSpeaks("fixSpeaks", fixLanguage, (code) => { fixLanguage = code; });
  grow($("fixNote"));
}
$("oneFix").onclick = () => { fixing = ""; go({ view: "fix", id: now.id }); };
$("fixPatient").onsubmit = async (event) => {
  event.preventDefault();
  const who = whoIs("fixName", "fixPhone"), patient = shown();
  if (!who || $("fixSave").disabled) return;
  $("fixSave").disabled = true;
  $("fixError").textContent = "";
  try {
    Object.assign(patient, await (await post("/api/clinic/correct", json({ clinic: pass, patient: patient.id, ...who, language: fixLanguage, note: $("fixNote").value }))).json());
    drawPatients();
    fixed = true;
    // Back to the screen before, so that one more press of "Back" leads to the list.
    if (framed) show({ view: "one", id: patient.id }); else history.back();
  } catch (error) { $("fixError").textContent = explainFailure(error); }
  $("fixSave").disabled = false;
};
$("oneSend").onclick = () => send(shown(), $("knownDone"));
$("oneAdd").onclick = () => { addingTo = shown(); $("files").click(); };
$("oneRemove").onclick = () => sure(shown());

/* ---------- Patients who are already here ---------- */
const FEW = 6, listed = { now: FEW };
$("find").oninput = () => { listed.now = FEW; drawPatients(); };
$("morePatients").onclick = () => { const from = listed.now; listed.now += 20; drawPatients(); $("patients").children[from]?.querySelector("button").focus(); };
function drawPatients() {
  // Looking for one of a few patients is quicker with the eyes.
  $("find").hidden = clinic.patients.length <= FEW;
  const looked = $("find").hidden ? "" : $("find").value.trim().toLocaleLowerCase();
  const found = clinic.patients.filter((patient) => `${patient.name} ${patient.note} ${patient.phone}`.toLocaleLowerCase().includes(looked));
  $("knownNone").textContent = found.length ? "" : looked ? t("clinicNobody", $("find").value.trim()) : t("clinicNone");
  $("patients").replaceChildren(...fewer(found, listed, $("morePatients")).map((patient) => {
    const li = make("li"), row = button("", "person", () => go({ view: "one", id: patient.id }));
    row.append(make("b", called(patient)), make("span", inDemo(patient.note, clinic.practice) || t("clinicReports", patient.reports.length)));
    li.append(row);
    return li;
  }));
}
function sure(patient) {
  $("sureTitle").textContent = t("clinicSure", called(patient));
  $("sureNo").onclick = () => $("sure").close();
  $("sureYes").onclick = async () => {
    $("sure").close();
    $("knownError").textContent = "";
    try {
      await post("/api/clinic/remove", json({ clinic: pass, patient: patient.id }));
      clinic.patients = clinic.patients.filter((other) => other !== patient);
      drawPatients();
      if (now.view === "one") { if (framed) show({ view: "home" }); else history.back(); }
    } catch (error) { $("knownError").textContent = explainFailure(error); }
  };
  openBox($("sure"));
  $("sureNo").focus();
}

/* ---------- Patients whom somebody should call, because no doctor has answered ---------- */
let callTimer = null, callsSeen = "", hasNumber = true;
async function lookForCalls() {
  clearTimeout(callTimer);
  try {
    const { calls, phone } = await (await post("/api/clinic/calls", json({ clinic: pass }))).json();
    if (document.activeElement !== $("clinicNumber") && !$("clinicNumber").value) $("clinicNumber").value = phone;
    hasNumber = Boolean(phone);
    drawSetup();
    drawCalls(calls);
  } catch { /* the next look may work */ }
  clearTimeout(callTimer);
  callTimer = setTimeout(lookForCalls, window === window.top ? 8000 : 2000);  // visitors who try both sides should not wait
}
let toCall = null;  // the names on the list, once it is known
function hasToCall(name) { return toCall && toCall.includes(name); }  // for the page that shows both sides
function atHome() { return now.view === "home"; }
function drawCalls(calls) {
  toCall = calls.map((call) => call.name);
  const seen = JSON.stringify([helper, calls]);
  if (seen === callsSeen) return;
  callsSeen = seen;
  document.title = `${calls.length ? `(${calls.length}) ` : ""}${t("clinicPatients")}`;
  $("calls").hidden = !calls.length;
  $("callsDone").textContent = "";
  $("callList").replaceChildren(...calls.map((call) => {
    const li = make("li"), row = make("div", "", "actions"), told = () => { $("callsDone").textContent = t("callPractice"); };
    if (call.phone || clinic.practice) row.append(callButton(call.phone, t("clinicCall", call.phone || called(call)), "solid", clinic.practice, told));
    else row.append(make("p", t("clinicNoNumber"), "fine"));
    row.append(button(t("clinicCalled"), "second", async () => {
      try { await post("/api/clinic/called", json({ clinic: pass, question: call.question })); lookForCalls(); }
      catch (error) { $("callsDone").textContent = explainFailure(error); }
    }));
    li.append(make("b", called(call)), make("p", t("clinicCallWhy", ago(call.minutes))), row);
    return li;
  }));
}
$("number").onsubmit = async (event) => {
  event.preventDefault();
  const phone = $("clinicNumber").value.trim(), good = !phone || PHONE.test(phone);
  $("numberDone").className = good ? "" : "error";
  $("numberDone").textContent = good ? "" : t("clinicBadPhone");
  if (!good) return $("clinicNumber").focus();
  try { await post("/api/clinic/phone", json({ clinic: pass, phone })); hasNumber = Boolean(phone); drawSetup(); $("numberDone").textContent = t("clinicNumberSaved"); }
  catch (error) { $("numberDone").className = "error"; $("numberDone").textContent = explainFailure(error); }
};
const alerts = alertsFor("clinic", pass, { ask: "alertsAsk", why: "clinicAlertsWhy", on: "alertsOn", cls: "second" });
if (canAlert) navigator.serviceWorker.addEventListener("message", () => { lookForCalls(); scrollTo({ top: 0 }); });
// A real clinic has two things to set up once. Until then, one line on the first screen says so.
function drawSetup() { $("setup").hidden = clinic.practice || (hasNumber && (!canAlert || kept("alerts-clinic") === pass)); }
$("setup").onclick = $("openSettings").onclick = () => openBox($("settings"));
$("settingsClose").onclick = () => $("settings").close();
$("settings").onclose = drawSetup;

/* ---------- The page ---------- */
function listSpeaks(id, code, act) {
  const row = $(id);
  row.replaceChildren(row.querySelector("legend"), languageList(FOR_PATIENTS, code, act, inBoth));
}
function setSpeaks(code) {
  language = code;
  listSpeaks("speaks", code, (other) => { language = other; });
}
function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = t("clinicPatients");
  if (language) setSpeaks(language);
  for (const id of ["nameError", "agreedError", "filesError", "saveError", "phoneError", "fixNameError", "fixPhoneError", "fixError", "numberDone", "knownError", "knownDone"]) $(id).textContent = "";
  if (!clinic) return;
  if (isApp && !clinic.practice) $("clinicOf").replaceChildren(lineIcon("clinic"), make("b", clinic.clinic || nameOf(clinic)), ...clinic.clinic ? [make("span", nameOf(clinic))] : []);
  else $("clinicOf").textContent = nameOf(clinic);
  drawPicked();
  drawPatients();
  alerts.draw();
  callsSeen = "";
  lookForCalls();
  if (now.view === "one") drawOne();
  if (now.view === "fix") fillFix();
}
let wait = null;
async function open() {
  setLanguage(firstLanguage());
  setSpeaks(helper);
  if (!pass && isApp) return void location.replace("/app");
  if (!pass) { $("gate").hidden = false; return void showPages("clinic"); }
  wait ??= opening("openingClinic", open);
  try {
    clinic = await (await post("/api/clinic/open", json({ clinic: pass }))).json();
    wait.done();
    if (isApp && !back && !clinic.practice) keep("clinic", pass);
    showBar([...back ? [back] : [], ["patients", "clinic", "clinicPatients", () => { if (now.view !== "home") go({ view: "home" }); }], ...back ? [] : [["add", "add", "clinicTitle", () => $("add").click()]], ["settings", "settings", "settings", () => openBox($("settings"))]], $("clinicOf"), "clinic");
    if (back) barAt("patients"); else document.body.classList.add("hasTab");
    $("madeUp").hidden = !clinic.practice;
    if (clinic.practice) document.querySelector("[data-t=clinicAgreed]").dataset.t = "clinicAgreedDemo";
    $("clinic").hidden = $("openSettings").hidden = false;
    $("settingsLanguages").append($("languages"));
    setLanguage(helper);
    if (!framed) history.replaceState(now, "");
    show(now, false);
    alerts.find();
    if (clinic.practice) showPages("clinic");
  } catch (error) {
    if (error.code !== "pass") return wait.failed(error);
    wait.done();
    $("gate").hidden = false;
    $("gateError").textContent = explainFailure(error);
  }
}
$("tryClinic").onclick = () => openDemo("clinic");
open();
addEventListener("hashchange", () => location.reload());
addEventListener("beforeunload", (event) => { if (picked.length) event.preventDefault(); });
