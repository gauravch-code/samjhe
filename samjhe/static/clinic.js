// The assistant's page: add a patient with their papers, and send that patient their own link.
"use strict";
const LONGEST = 2000;  // pixels: small print stays readable, and the photo stays small enough to send
const pass = location.hash.slice(1);
let clinic = null, language = "en", ready = null, busy = false;
let picked = [];       // the papers for the new patient
let addingTo = null;   // or a patient who is already here

const askLink = (patient) => `${location.origin}/ask#${patient.link}`;
const send = (patient, done) => sendLink(askLink(patient), "Samjhe?", done);

/* ---------- Papers ---------- */
// Drawing the photo again makes it smaller, and leaves behind the place and time that phones hide in photos.
async function shrink(file) {
  if (file.type === "application/pdf") return file;
  let picture;
  try { picture = await createImageBitmap(file, { imageOrientation: "from-image" }); }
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
  try {
    const papers = await Promise.all(files.map(async (file) => ({ name: file.name, blob: await shrink(file) })));
    if (to) return void (await addPapers(to, papers));
    picked.push(...papers.map((paper) => ({ ...paper, url: paper.blob.type === "application/pdf" ? "" : URL.createObjectURL(paper.blob) })));
    drawPicked();
  } catch (error) { problem.textContent = explainFailure(error); }
};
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
  if (busy) return;
  const name = $("name").value.trim(), agreed = $("agreed").checked;
  $("nameError").textContent = name ? "" : t("clinicNeedName");
  $("agreedError").textContent = agreed ? "" : t("clinicNeedAgreed");
  $("name").toggleAttribute("aria-invalid", !name);
  if (!name) return $("name").focus();
  if (!agreed) return $("agreed").focus();
  busy = $("save").disabled = true;
  $("save").textContent = t("clinicSaving");
  $("saveError").textContent = "";
  try {
    const patient = await (await post("/api/clinic/patient", filled({ name, note: $("remember").value, language, agreed: true }, picked))).json();
    clinic.patients.unshift(patient);
    drawPatients();
    showReady(patient);
  } catch (error) { $("saveError").textContent = explainFailure(error); }
  busy = $("save").disabled = false;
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

/* ---------- Patients who are already here ---------- */
function drawPatients() {
  $("knownNone").hidden = Boolean(clinic.patients.length);
  $("patients").replaceChildren(...clinic.patients.map((patient) => {
    const li = make("li"), row = make("div", "", "tools");
    row.append(
      button(t("clinicSend"), "second small", () => send(patient, $("knownDone"))),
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

/* ---------- The page ---------- */
function setSpeaks(code) {
  language = code;
  const row = $("speaks");
  row.replaceChildren(row.querySelector("legend"), ...OFFERED.map((other) => choice(other, other === code, () => { setSpeaks(other); row.querySelector("[aria-pressed=true]").focus(); })));
}
function setLanguage(code) {
  helper = reads = code;
  try { localStorage.setItem("language", code); } catch { /* the choice still works for now */ }
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = t("clinicTitle");
  for (const id of ["nameError", "agreedError", "filesError", "saveError", "knownError", "knownDone", "readyDone"]) $(id).textContent = "";
  if (!clinic) return;
  $("clinicOf").textContent = clinic.practice ? t("practiceName") : clinic.name;
  drawPicked();
  drawPatients();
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
  } catch (error) { $("gate").hidden = false; $("gateError").textContent = explainFailure(error); }
}
open();
addEventListener("hashchange", () => location.reload());
addEventListener("beforeunload", (event) => { if (picked.length && !ready) event.preventDefault(); });
