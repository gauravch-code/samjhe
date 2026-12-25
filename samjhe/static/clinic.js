// The assistant's page: add a patient with their papers, and send that patient their own link.
"use strict";
const LONGEST = 2000;  // pixels: small print stays readable, and the photo stays small enough to send
const pass = ownLink("clinic");
const PHONE = /^[+\d][\d -]{4,18}$/;  // the server checks the same
let clinic = null, language = "en", ready = null, busy = false, preparing = 0;
let picked = [];       // the papers for the new patient
let addingTo = null;   // or a patient who is already here

const askLink = (patient) => `${location.origin}/ask#${patient.link}`;
const familyLink = (patient) => `${location.origin}/family#${patient.family}`;
const send = (patient, done) => sendLink(askLink(patient), "Samjhe?", done);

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
  } finally { $("knownDone").textContent = ""; }
}

/* ---------- A new patient ---------- */
$("newPatient").onsubmit = async (event) => {
  event.preventDefault();
  if (busy || preparing) return;
  const name = $("name").value.trim(), agreed = $("agreed").checked, phone = $("phone").value.trim(), goodPhone = !phone || PHONE.test(phone);
  $("nameError").textContent = name ? "" : t("clinicNeedName");
  $("agreedError").textContent = agreed ? "" : t("clinicNeedAgreed");
  $("name").toggleAttribute("aria-invalid", !name);
  $("phoneError").textContent = goodPhone ? "" : t("clinicBadPhone");
  $("phone").toggleAttribute("aria-invalid", !goodPhone);
  if (!name) return $("name").focus();
  if (!goodPhone) return $("phone").focus();
  if (!agreed) return $("agreed").focus();
  busy = true;
  canSave();
  $("save").textContent = t("clinicSaving");
  $("saveError").textContent = "";
  try {
    const patient = await (await post("/api/clinic/patient", filled({ name, note: $("remember").value, language, agreed: true, share: $("share").checked, phone }, picked))).json();
    clinic.patients.unshift(patient);
    drawPatients();
    showReady(patient);
  } catch (error) { $("saveError").textContent = explainFailure(error); }
  busy = false;
  canSave();
  $("save").textContent = t("clinicSave");
};
function showReady(patient) {
  ready = patient;
  $("newPatient").hidden = true;
  $("ready").hidden = false;
  $("readyDone").textContent = "";
  $("readyTitle").textContent = t("clinicReady", patient.name);
  $("readyOpen").href = askLink(patient);
  $("readyExplain").href = `${location.origin}/#to=${patient.link}`;
  $("readyTitle").focus({ preventScroll: true });
  scrollTo({ top: 0 });
}
function startAgain() {
  ready = null;
  for (const paper of picked) URL.revokeObjectURL(paper.url);
  picked = [];
  $("newPatient").reset();
  drawPicked();
  $("ready").hidden = true;
  $("newPatient").hidden = false;
}
$("next").onclick = () => { startAgain(); $("name").focus(); };
$("readySend").onclick = () => send(ready, $("readyDone"));
$("readyFamily").onclick = () => sendLink(familyLink(ready), "Samjhe?", $("readyDone"));

/* ---------- Patients who are already here ---------- */
function drawPatients() {
  $("knownNone").hidden = Boolean(clinic.patients.length);
  $("patients").replaceChildren(...clinic.patients.map((patient) => {
    const li = make("li"), row = make("div", "", "tools");
    row.append(
      button(t("clinicSend"), "second small", () => send(patient, $("knownDone"))),
      button(t("clinicFamily"), "second small", () => sendLink(familyLink(patient), "Samjhe?", $("knownDone"))),
      button(t("clinicMore"), "second small", () => { addingTo = patient; $("files").click(); }),
      button(t("clinicRemove"), "plain", () => sure(patient)));
    li.append(make("b", patient.name), make("p", patient.note), make("p", [t("clinicReports", patient.reports.length), t("clinicDays", patient.days_left)].join(", "), "fine"), row);
    return li;
  }));
}
function sure(patient) {
  $("sureTitle").textContent = t("clinicSure", patient.name);
  $("sureNo").onclick = () => $("sure").close();
  $("sureYes").onclick = async () => {
    $("sure").close();
    $("knownError").textContent = "";
    try {
      await post("/api/clinic/remove", json({ clinic: pass, patient: patient.id }));
      clinic.patients = clinic.patients.filter((other) => other !== patient);
      if (ready === patient) startAgain();
      drawPatients();
    } catch (error) { $("knownError").textContent = explainFailure(error); }
  };
  $("sure").showModal();
  $("sureNo").focus();
}

/* ---------- Patients whom somebody should call, because no doctor has answered ---------- */
let callTimer = null, callsSeen = "";
async function lookForCalls() {
  clearTimeout(callTimer);
  try {
    const { calls, phone } = await (await post("/api/clinic/calls", json({ clinic: pass }))).json();
    if (document.activeElement !== $("clinicNumber") && !$("clinicNumber").value) $("clinicNumber").value = phone;
    drawCalls(calls);
  } catch { /* the next look may work */ }
  clearTimeout(callTimer);
  callTimer = setTimeout(lookForCalls, window === window.top ? 8000 : 2000);  // visitors who try both sides should not wait
}
function drawCalls(calls) {
  const seen = JSON.stringify([helper, calls]);
  if (seen === callsSeen) return;
  callsSeen = seen;
  document.title = `${calls.length ? `(${calls.length}) ` : ""}${t("clinicTitle")}`;
  $("calls").hidden = !calls.length;
  $("callsDone").textContent = "";
  $("callList").replaceChildren(...calls.map((call) => {
    const li = make("li"), row = make("div", "", "actions"), told = () => { $("callsDone").textContent = t("callPractice"); };
    if (call.phone || clinic.practice) row.append(callButton(call.phone, t("clinicCall", call.phone || call.name), "solid", clinic.practice, told));
    else row.append(make("p", t("clinicNoNumber"), "fine"));
    row.append(button(t("clinicCalled"), "second", async () => {
      try { await post("/api/clinic/called", json({ clinic: pass, question: call.question })); lookForCalls(); }
      catch (error) { $("callsDone").textContent = explainFailure(error); }
    }));
    li.append(make("b", call.name), make("p", t("clinicCallWhy", ago(call.minutes))), row);
    return li;
  }));
}
$("number").onsubmit = async (event) => {
  event.preventDefault();
  const phone = $("clinicNumber").value.trim(), good = !phone || PHONE.test(phone);
  $("numberDone").className = good ? "" : "error";
  $("numberDone").textContent = good ? "" : t("clinicBadPhone");
  if (!good) return $("clinicNumber").focus();
  try { await post("/api/clinic/phone", json({ clinic: pass, phone })); $("numberDone").textContent = t("clinicNumberSaved"); }
  catch (error) { $("numberDone").className = "error"; $("numberDone").textContent = explainFailure(error); }
};
const alerts = alertsFor("clinic", pass, { ask: "alertsAsk", why: "clinicAlertsWhy", on: "alertsOn" });
if (canAlert) navigator.serviceWorker.addEventListener("message", () => { lookForCalls(); scrollTo({ top: 0 }); });

/* ---------- The page ---------- */
function setSpeaks(code) {
  language = code;
  const row = $("speaks");
  row.replaceChildren(row.querySelector("legend"), ...OFFERED.map((other) => choice(other, other === code, () => { setSpeaks(other); row.querySelector("[aria-pressed=true]").focus(); })));
}
function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = t("clinicTitle");
  for (const id of ["nameError", "agreedError", "filesError", "saveError", "phoneError", "numberDone", "knownError", "knownDone", "readyDone"]) $(id).textContent = "";
  if (!clinic) return;
  $("clinicOf").textContent = nameOf(clinic);
  drawPicked();
  drawPatients();
  alerts.draw();
  callsSeen = "";
  lookForCalls();
  if (ready) $("readyTitle").textContent = t("clinicReady", ready.name);
}
async function open() {
  setLanguage(firstLanguage());
  setSpeaks(helper);
  if (!pass) return void ($("gate").hidden = false);
  try {
    clinic = await (await post("/api/clinic/open", json({ clinic: pass }))).json();
    $("madeUp").hidden = !clinic.practice;
    $("clinic").hidden = false;
    setLanguage(helper);
    alerts.find();
  } catch (error) { $("gate").hidden = false; $("gateError").textContent = explainFailure(error); }
}
open();
addEventListener("hashchange", () => location.reload());
addEventListener("beforeunload", (event) => { if (picked.length && !ready) event.preventDefault(); });
