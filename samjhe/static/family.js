// For a son or daughter: whether somebody should call the patient now. Never what the patient asked.
"use strict";
const pass = ownLink("family");
let news = null, timer = null, seen = "";
const alerts = alertsFor("family", pass, { ask: "alertsAsk", why: "familyAlertsWhy", on: "alertsOn" });
const wait = pass ? opening("openingFamily", () => look()) : null;

function draw() {
  const now = JSON.stringify([helper, news]);
  if (now === seen) return;
  seen = now;
  const needed = news.minutes !== null, said = make("p", "", "fine"), box = [];
  $("familyTitle").textContent = needed ? t("familyCall", news.patient) : t("familyTitle", news.patient);
  $("familyNow").className = needed ? "card waiting" : "";
  box.push(make("p", needed ? t("familyCallWhy", ago(news.minutes)) : t("familyNone")));
  if (needed && (news.phone || news.practice)) box.push(callButton(news.phone, t("clinicCall", news.phone || news.patient), "solid big", news.practice, () => { said.textContent = t("callPractice"); }), said);
  $("familyNow").replaceChildren(...box);
  document.title = $("familyTitle").textContent;
}
async function look() {
  clearTimeout(timer);
  if (!pass) { $("noLink").hidden = $("visit").hidden = false; return void showPages("family"); }
  try {
    const first = !news;
    news = await (await post("/api/family/open", json({ family: pass }))).json();
    if (first) wait.done();
    $("familyError").textContent = "";
    $("familyHere").hidden = false;
    draw();
    if (first) alerts.find();
    if (first && news.practice) showPages("family");
  } catch (error) {
    if (!news && error.code !== "pass") wait.failed(error);
    else { wait.done(); $("familyError").textContent = explainFailure(error); }
    if (error.code === "pass") { $("familyHere").hidden = true; $("visit").hidden = false; forgetPage("family", pass); return; }
  }
  timer = setTimeout(look, 8000);
}
function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  if (news) { draw(); alerts.draw(); }
}
$("tryFamily").onclick = async () => {
  $("tryFamily").disabled = true;
  try { await openDemo("family"); }
  catch (error) { $("familyError").textContent = explainFailure(error); }
  $("tryFamily").disabled = false;
};
setLanguage(firstLanguage());
look();
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
