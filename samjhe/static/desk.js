// A clinic signs up, types the code it heard on the phone, and then brings its doctors.
"use strict";
history.scrollRestoration = "manual";  // each step opens at its top, not where the form before it was left
const pass = ownLink("desk");
const wait = pass ? opening("openingClinic", () => look()) : null;
let news = null, inviteLink = "";

async function ask(url, fields = {}) { return (await post(`/api/clinics/${url}`, json({ desk: pass, ...fields }))).json(); }
async function look() {
  try {
    news = await ask("open");
    wait.done();
    if (isApp) keep("desk", pass);
    $("deskError").textContent = "";
    draw();
    if (news.state === "checked") makeInvite().catch(() => {});  // if it fails, the press tries again
  } catch (error) {
    if (["pass", "clinic_closed"].includes(error.code)) {
      wait.done();
      if (kept("desk") === pass) keep("desk", "");
      $("desk").hidden = $("phoning").hidden = true;
      $("signUp").hidden = false;
      $("linkError").textContent = explainFailure(error);
    } else if (news) $("deskError").textContent = explainFailure(error);
    else wait.failed(error);
  }
}

/* ---------- Signing up ---------- */
function drawNumber() {
  const facility = $("deskKind").value === "facility";
  $("deskNumberName").textContent = t(facility ? "deskFacility" : "deskState");
  $("deskNumber").placeholder = facility ? "IN0123456789" : "";
}
function drawKinds() {
  const chosen = $("deskKind").value || "facility";
  $("deskKind").replaceChildren(...["facility", "state"].map((kind) => Object.assign(make("option", t("deskKinds")[kind]), { value: kind })));
  $("deskKind").value = chosen;
  drawNumber();
}
$("deskKind").onchange = drawNumber;
$("signUpBack").onclick = () => { if (isApp || history.length < 2) location.href = isApp ? "/app" : "/doctor"; else history.back(); };
$("signUp").oninput = ({ target }) => { target.removeAttribute("aria-invalid"); $("signUpError").textContent = ""; };
// The problem is said at the field when the fields stand one under the other, and otherwise above the button.
function sayWrong(field, words) {
  $("signUpError").textContent = words;
  if (field && innerWidth < 1280) field.closest(".field").append($("signUpError")); else $("signUpSend").parentNode.before($("signUpError"));
  if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
  bring(field && innerWidth < 1280 ? field.closest(".field") : $("signUpError"));
}
$("signUp").onsubmit = async (event) => {
  event.preventDefault();
  const fields = [...$("signUp").querySelectorAll(".field :is(input, select)")], empty = fields.find((field) => field.value.trim().length < 2);
  for (const field of fields) field.removeAttribute("aria-invalid");
  if (empty) return sayWrong(empty, t("joinMissing"));
  $("signUpSend").disabled = true;
  try { location.hash = (await (await post("/api/clinics/join", json(Object.fromEntries(fields.map((field) => [field.name, field.value.trim()]))))).json()).desk; }
  catch (error) { sayWrong(error.code === "facility" ? $("deskNumber") : null, explainFailure(error)); }
  $("signUpSend").disabled = false;
};

/* ---------- The code from the phone call ---------- */
$("code").oninput = () => { $("codeError").textContent = ""; };
$("codeForm").onsubmit = async (event) => {
  event.preventDefault();
  if ($("code").value.replace(/\D/g, "").length !== 6) { $("codeError").textContent = t("deskSix"); return $("code").focus(); }
  $("codeSend").disabled = true;
  try { await ask("code", { code: $("code").value }); await look(); $("desk").querySelector("h1").focus({ preventScroll: true }); scrollTo({ top: 0 }); }
  catch (error) { $("codeError").textContent = explainFailure(error); $("code").select(); }
  $("codeSend").disabled = false;
};
$("deskCopy").onclick = () => sendLink(location.href, "Samjhe?", $("deskCopied"));

/* ---------- The clinic's doctors ---------- */
const about = (doctor) => [t("specialties")[doctor.specialty], `${doctor.council}, ${doctor.registration}`].filter(Boolean).join(". ");
function sure(title, text, label, act) {
  $("sureTitle").textContent = title;
  $("sureText").textContent = text;
  $("sureYes").textContent = label;
  $("sureError").textContent = "";
  $("sureYes").onclick = async () => {
    $("sureYes").disabled = true;
    try { await act(); $("sure").close(); await look(); }
    catch (error) { $("sureError").textContent = explainFailure(error); }
    $("sureYes").disabled = false;
  };
  $("sure").showModal();
}
$("sureNo").onclick = () => $("sure").close();
function drawNew(doctor) {
  const card = make("article", "", "card"), row = make("div", "", "actions"), vouch = (ours) => ask("vouch", { room: doctor.room, ours });
  row.append(
    button(t("deskOurs"), "solid", () => sure(t("deskSure", doctor.name), t("deskSureText"), t("deskOurs"), () => vouch(true))),
    button(t("deskNotOurs"), "second", () => sure(t("teamSureRefuse", doctor.name), t("teamSureRefuseText"), t("deskNotOurs"), () => vouch(false))));
  card.append(make("h2", doctor.name), make("p", about(doctor)), row);
  return card;
}
function drawOurs(doctor) {
  const row = make("li"), words = make("div"), actions = make("div", "", "actions");
  words.append(make("b", doctor.name), make("span", about(doctor)));
  if (doctor.state === "waiting") words.append(make("span", t("deskRegister"), "soon"));
  if (doctor.state === "stopped") words.append(make("span", t("teamClosed"), "off"));
  if (doctor.patients) {
    const open = make("a", t("clinicPatients"), "second");
    open.href = `/clinic#${doctor.patients}`;
    open.setAttribute("aria-label", `${t("clinicPatients")}: ${doctor.name}`);
    actions.append(open, button(t("deskLeft"), "plain", () => sure(t("deskLeftSure", doctor.name), t("teamSureStopText"), t("teamStop"), () => ask("leave", { room: doctor.room }))));
  }
  row.append(words, actions);
  return row;
}
function draw() {
  const waiting = news.state === "waiting", unknown = news.doctors.filter((doctor) => !doctor.vouched), ours = news.doctors.filter((doctor) => doctor.vouched);
  $("signUp").hidden = true;
  $("phoning").hidden = !waiting;
  $("desk").hidden = waiting;
  document.title = t(waiting ? "deskPhoning" : "deskDoctors");
  if (waiting) return;
  $("deskIs").textContent = news.name;
  $("deskNumbered").textContent = `${t(news.kind === "facility" ? "deskFacility" : "deskState")}: ${news.number}`;
  $("toConfirm").replaceChildren(...unknown.map(drawNew));
  $("ours").replaceChildren(...ours.map(drawOurs));
  $("deskNone").hidden = news.doctors.length > 0;
  showBar([["doctors", "doctor", "deskDoctors", () => { scrollTo({ top: 0 }); look(); }], ["invite", "add", "deskInvite", () => { $("inviting").scrollIntoView({ block: "center" }); $("invite").focus({ preventScroll: true }); }]], $("deskOf"), "clinic");
  barCount("doctors", unknown.length);
}
// Made ahead of the press: phones open their list of apps only right after a tap, and not after waiting for the server.
async function makeInvite() { inviteLink ||= `${location.origin}/doctor#join=${(await ask("invite")).invite}`; }
$("invite").onclick = async () => {
  try {
    if (!inviteLink) await makeInvite();
    $("invited").textContent = "";
    await sendLink(inviteLink, t("deskInvited", news.name), $("invited"));
  } catch (error) { $("invited").textContent = explainFailure(error); }
};

function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  drawKinds();
  document.title = t("deskSignUp");
  if (news) draw();
}
setLanguage(firstLanguage());
if (pass) look(); else { $("signUp").hidden = false; showPages(""); }
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && news?.state === "checked" && !$("sure").open) look(); });
