// For the person who checks the doctors: who is waiting, and who was let in.
"use strict";
const REGISTER = "https://www.nmc.org.in/information-desk/indian-medical-register/";
const pass = location.hash.includes(".") ? location.hash.slice(1) : "";  // never kept on the device: this link is the most powerful one
const wait = pass ? opening("openingClinic", () => look()) : null;
const drafts = new Map();  // room -> what was chosen and ticked so far
const rows = { now: 20 };
let news = null, openRoom = "", links = new Map();

async function ask(url, fields) { return (await post(`/api/team/${url}`, json({ team: pass, ...fields }))).json(); }
async function look() {
  try {
    news = await ask("open", {});
    wait.done();
    $("teamError").textContent = "";
    $("team").hidden = false;
    draw();
  } catch (error) {
    if (error.code === "pass") { wait.done(); $("team").hidden = true; $("gate").hidden = false; $("gateError").textContent = explainFailure(error); }
    else if (news) $("teamError").textContent = explainFailure(error);
    else wait.failed(error);
  }
}

/* ---------- What we know about one doctor ---------- */
function details(doctor) {
  const list = make("dl", "", "facts");
  const add = (label, value) => { if (!value) return; const row = make("div"); row.append(make("dt", label), make("dd", value)); list.append(row); };
  add(t("joinNumber"), doctor.registration);
  add(t("joinCouncil"), doctor.council);
  add(t("joinClinic"), doctor.clinic);
  add(t("joinCity"), doctor.city);
  add(t("teamPhone"), doctor.phone);
  add(t("teamEmail"), doctor.email);
  return list;
}
function history(doctor) {
  const when = new Intl.DateTimeFormat(helper, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }), list = make("ul", "", "changes");
  for (const { at, what, by } of [...doctor.history].reverse()) list.append(make("li", `${t("teamHistory")[what]}${by ? ` (${by})` : ""}, ${when.format(new Date(at * 1000))}`));
  return list;
}
// Both checks, one after the other, and only then the button.
function checks(doctor, label, cls) {
  const form = make("form", "", "checks"), select = make("select"), id = `kind-${doctor.room}`, draft = drafts.get(doctor.room) ?? { specialty: doctor.specialty ?? "", city: doctor.city, in_register: false, is_them: false };
  const save = make("button", label, cls), error = make("p", "", "error"), register = make("a", t("teamRegister"), "plain"), field = make("div", "", "field"), name = make("label", t("teamSpecialty")), place = make("div", "", "field"), city = make("input"), cityName = make("label", t("joinCity"));
  drafts.set(doctor.room, draft);
  fillSpecialties(select, draft.specialty);
  select.id = name.htmlFor = id;
  select.onchange = () => { draft.specialty = select.value; };
  Object.assign(register, { href: REGISTER, target: "_blank", rel: "noopener" });
  error.setAttribute("role", "alert");
  field.append(name, select);
  Object.assign(city, { id: `city-${doctor.room}`, value: draft.city, maxLength: 100, oninput: () => { draft.city = city.value; } });
  cityName.htmlFor = city.id;
  place.append(cityName, city);
  const tick = (key, words) => {
    const row = make("label", "", "check"), box = make("input");
    Object.assign(box, { type: "checkbox", checked: draft[key], onchange: () => { draft[key] = box.checked; } });
    row.append(box, make("span", words));
    return row;
  };
  form.append(field, place, register, tick("in_register", t("teamFound")), tick("is_them", t("teamCalled")), error, save);
  form.oninput = () => { error.textContent = ""; };  // corrected, so it is not wrong any more
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!draft.specialty) { error.textContent = t("joinMissing"); return select.focus(); }
    if (!draft.in_register || !draft.is_them) { error.textContent = translated("both", "Do both checks first, then tick them."); return form.querySelector("input:not(:checked)").focus(); }
    save.disabled = true;
    try { await ask("check", { room: doctor.room, ...draft }); drafts.delete(doctor.room); openRoom = doctor.room; await look(); $(`doctor-${doctor.room}`)?.querySelector("summary").focus(); }
    catch (problem) { error.textContent = explainFailure(problem); save.disabled = false; }
  };
  return form;
}
// Asks once more, because none of these can be undone by pressing again.
function sure(kind, doctor, label, act) {
  $("sureTitle").textContent = t(`teamSure${kind}`, doctor.name);
  $("sureText").textContent = t(`teamSure${kind}Text`);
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

function drawWaiting(doctor) {
  const card = make("article", "", "card"), row = make("div", "", "also");
  row.append(button(t("teamRefuse"), "plain", () => sure("Refuse", doctor, t("teamRefuse"), () => ask("refuse", { room: doctor.room }))));
  card.append(make("h2", doctor.name), details(doctor), checks(doctor, t("teamLetIn"), "solid"), row);
  return card;
}
function drawListed(doctor) {
  const box = make("details", "", "doctorRow"), line = make("summary"), actions = make("div", "", "actions"), said = make("p"), stopped = doctor.state === "stopped";
  const kind = doctor.specialty ? t("specialties")[doctor.specialty] : t("teamNoSpecialty");
  box.id = `doctor-${doctor.room}`;
  box.open = doctor.room === openRoom;
  box.ontoggle = () => { if (box.open) openRoom = doctor.room; else if (openRoom === doctor.room) openRoom = ""; };
  line.append(make("b", doctor.name), make("span", stopped ? t("teamClosed") : [kind, doctor.clinic].filter(Boolean).join(", "), stopped || !doctor.specialty ? "off" : ""));
  said.setAttribute("role", "status");
  if (links.has(doctor.room)) {
    said.textContent = t("teamLinkReady");
    actions.append(button(t("clinicSend"), "solid", () => sendLink(`${location.origin}/doctor#${links.get(doctor.room)}`, "Samjhe?", said)));
  }
  if (stopped) actions.append(button(t("teamStart"), "second", async () => { try { await ask("start", { room: doctor.room }); await look(); } catch (error) { said.textContent = explainFailure(error); } }));
  else actions.append(
    button(t("teamLink"), "second", () => sure("Link", doctor, t("teamLink"), async () => { const { link } = await ask("link", { room: doctor.room }); if (link) links.set(doctor.room, link); })),
    button(t("teamStop"), "second", () => sure("Stop", doctor, t("teamStop"), () => ask("stop", { room: doctor.room }))));
  const correct = make("details", "", "correct");
  correct.open = drafts.has(doctor.room) && !doctor.specialty;
  correct.append(make("summary", t("teamCorrect")), checks(doctor, t("teamSave"), "second"));
  const inside = make("div");
  inside.append(details(doctor), history(doctor), actions, said, correct);
  box.append(line, inside);
  return box;
}
function draw() {
  const waiting = news.doctors.filter((doctor) => doctor.state === "waiting"), listed = news.doctors.filter((doctor) => doctor.state !== "waiting");
  const words = $("find").value.trim().toLowerCase(), found = words ? listed.filter((doctor) => [doctor.name, doctor.registration, doctor.clinic].join(" ").toLowerCase().includes(words)) : listed;
  $("madeUp").hidden = !news.practice;
  if (news.practice) showPages("");
  $("waitingNow").textContent = t("teamWaiting", waiting.length);
  $("toCheck").replaceChildren(...waiting.map(drawWaiting));
  $("find").hidden = listed.length < 8;
  $("listed").replaceChildren(...fewer(found, rows, $("moreListed")).map(drawListed));
  $("listedNone").textContent = !listed.length ? t("teamNone") : found.length ? "" : t("teamNobody", $("find").value.trim());
  document.title = `${waiting.length ? `(${waiting.length}) ` : ""}${t("teamTitle")}`;
}
$("find").oninput = () => { rows.now = 20; draw(); };
$("moreListed").onclick = () => { const from = rows.now; rows.now += 20; draw(); $("listed").children[from]?.querySelector("summary").focus(); };

/* ---------- The page ---------- */
async function practise() {
  $("practice").disabled = true;
  try { location.hash = (await (await post("/api/team/practice", {})).json()).team; }
  catch (error) { $("gate").hidden = false; $("gateError").textContent = explainFailure(error); }
  $("practice").disabled = false;
}
$("practice").onclick = practise;
function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = t("teamTitle");
  if (news) draw();
}
setLanguage(firstLanguage());
if (!pass) showPages("");
if (pass) look(); else if (location.hash === "#demo") practise(); else $("gate").hidden = false;
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && news && !$("sure").open && !document.activeElement.closest("form")) look(); });
