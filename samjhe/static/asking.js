// The patient's own page. Their link already says who they are, so there is one thing to do: ask.
"use strict";
const link = ownLink("ask");
let remembered = null;
try { remembered = localStorage.getItem("language"); } catch { /* storage can be blocked */ }

function setReads(code) {
  if (askRecorder) return;
  helper = reads = code;
  const list = languageList(FOR_PATIENTS, code, (other) => {
    if (askRecorder) return void (list.value = code);  // a new language would throw away what is being said
    rememberLanguage(other);
    setReads(other);
    $("languages").firstChild.focus();
  });
  list.setAttribute("aria-label", WORDS[code].chooseLanguage);
  $("languages").replaceChildren(list);
  fillWords();
  $("byMachine").hidden = !WORDS[code].byMachine;
  $("byMachine").textContent = WORDS[code].byMachineNote ?? "";
  $("icon").href = `/ask.webmanifest?language=${code}${isApple ? "" : "&android=1"}`;
  document.title = p("askTitle");
  showUnseen();
  $("askTitle").textContent = doctor ? p("askDoctor", inSentence()) : p(link ? "askTitle" : "noLinkTitle");
  if (!doctor) return;
  $("askFor").textContent = p("forPatient", inDemo(doctor.patient, doctor.practice, p));
  $("askIs").textContent = doctorIs(doctor, p);
  $("askIs").className = doctor.practice ? "pretend" : "";
  drawSpeaker();
  $("keptFor").textContent = p(doctor.practice ? "askKeptDemo" : "askKept");
  // What this person has typed so far stays.
  const typed = askBox.querySelector("textarea")?.value;
  drawAsk();
  if (typed) typeForThem(typed);
}
// A woman's or a man's voice, for whoever finds one of them easier to listen to. Otherwise the doctor's choice counts.
function drawSpeaker() {
  const chosen = kept(speakerKey(link)), row = $("speaker").querySelector("div");
  row.replaceChildren(...[["", "voiceDoctor"], ["woman", "voiceWoman"], ["man", "voiceMan"]].map(([sort, label], i) => {
    const b = button(p(label), "language", () => { keep(speakerKey(link), sort); askVoice?.abort(); drawSpeaker(); row.children[i].focus(); });
    b.setAttribute("aria-pressed", sort === chosen);
    return b;
  }));
}
$("openSettings").onclick = () => openBox($("settings"));
$("settingsClose").onclick = () => $("settings").close();
// The language they speak and hear. It is chosen before asking: the doctor checks the answer in exactly this language.
function chooseVoice(code) {
  if (askRecorder) return void ($("speaks").querySelector("select").value = patient);
  const example = WORDS[patient].askExample;
  keep(voiceKey(link), code);
  setVoice(code);
  const typed = askBox.querySelector("textarea")?.value;
  drawAsk();
  if (typed) typeForThem(typed === example ? WORDS[code].askExample : typed);
  $("speaks").querySelector("select").focus({ preventScroll: true });
}
function setVoice(code) {
  if (askRecorder) return;
  patient = code;
  const row = $("speaks");
  row.replaceChildren(row.querySelector("legend"), languageList(FOR_PATIENTS, code, chooseVoice, inBoth));
}
let wait = null;
async function begin() {
  setReads(firstLanguage(FOR_PATIENTS));
  if (!link) {  // say where links come from, and let visitors try the page
    if (isApp && location.hash !== "#forgotten") return void location.replace("/app");
    $("noLink").hidden = false;
    $("whereLink").hidden = !($("forgotten").hidden = location.hash !== "#forgotten");
    showPages("patient");
    return;
  }
  wait ??= opening("openingAsk", begin);
  try {
    const { language: known } = await meetDoctor(link, { about: () => [], quiet: () => {} });
    wait.done();
    // What this person chose here comes before what the clinic wrote down.
    setVoice([kept(voiceKey(link)), known].find((code) => FOR_PATIENTS.includes(code)) ?? reads);
    // The demo patient has asked something already. A visitor who has not asked yet starts with the microphone.
    if (doctor.practice && !framed && !here() && !wanted && asked?.state === "waiting") asked = null;
    $("askHere").hidden = $("speaks").hidden = $("extra").hidden = $("openSettings").hidden = false;
    $("extra").append(document.querySelector(".aboutData"));
    if (isApp && !doctor.practice) keep("ask", link);  // whoever puts their link into the app wants to find it there again
    showBar([["ask", "mic", "askTitle", () => scrollTo({ top: 0, behavior: "smooth" })], ["call", "call", "callEmergency", "tel:112"], ["settings", "settings", "settings", () => openBox($("settings"))]], $("whom"), "doctor", "p");
    rememberQuestions();
    drawKeep();
    askBox.className = "ask patient inline";
    askBox.open = true;  // show() would move the page to the first field
    // The clinic knows which language this person speaks. A choice made on this phone comes first.
    // In a demo the page is read by a visitor, who may not know the language of the made-up patient.
    setReads(FOR_PATIENTS.includes(remembered) ? remembered : doctor.practice ? firstLanguage() : patient);
    if (doctor.practice) showPages("patient");
    if (wanted && (asked = mine.find((q) => q.id === wanted) ?? asked)) drawAsk();  // an alert was tapped
  } catch (error) {
    if (!doctor && error.code !== "pass") return wait.failed(error);
    wait.done();
    if (error.code === "pass") {  // the clinic removed them, or a practice clinic is over
      $("noLink").hidden = false;
      await forgetPage("ask", link);
      history.replaceState(null, "", "/ask");
    }
    $("askPageError").textContent = explainFailure(error);
  }
}

/* ---------- An icon on this phone, so that there is no link to remember ---------- */
let install = null;  // some phones can add the icon by themselves
addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); install = event; });
// Installed from the browser's own menu: the app has to find this link too.
addEventListener("appinstalled", () => { if (link) keep("ask", link); });
const isIcon = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
function drawKeep() {
  $("keep").hidden = !doctor || isIcon || window !== window.top;
  $("forget").hidden = !here();
}
const here = () => [kept("ask"), kept("alerts-ask")].includes(link);  // is this person's link kept on this phone?
function rememberQuestions() { if (here()) for (const q of mine) if (kept(`question-${q.id}`) !== link) keep(`question-${q.id}`, link); }
addEventListener("kept", drawKeep);
$("keepButton").onclick = async () => {
  keep("ask", link);
  drawKeep();
  const added = install && (install.prompt(), (await install.userChoice).outcome === "accepted");
  install = null;
  $("keepHow").textContent = p(added ? "keepDone" : isApple ? "keepIphone" : "keepOther");
  bring($("keepHow"));
};
// Nothing about this person stays on the screen or in the address.
$("forget").onclick = async () => { await forgetPage("ask", link); location.replace("/ask#forgotten"); };
// Someone who has asked from this phone will want to find the way back.
addEventListener("asked", () => { if (window === window.top) { keep("ask", link); rememberQuestions(); } });
if (canAlert) navigator.serviceWorker.addEventListener("message", ({ data }) => {
  wanted = data.question;
  const theirs = kept(`question-${wanted}`);
  if (theirs && theirs !== link) return void (location.hash = theirs);  // the other patient on this phone
  if (askRecorder || asked?.id === wanted) return askLook();
  asked = mine.find((q) => q.id === wanted) ?? asked;
  drawAsk();
  askLook();
});
$("tryPatient").onclick = () => openDemo("patient");
begin();
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && doctor) askLook(); });
