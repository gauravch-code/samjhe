// The patient's own page. Their link already says who they are, so there is one thing to do: ask.
"use strict";
const link = ownLink("ask");
let remembered = null;
try { remembered = localStorage.getItem("language"); } catch { /* storage can be blocked */ }

function setReads(code) {
  if (askRecorder) return;
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => {
    if (askRecorder) return;  // a new language would throw away what is being said
    rememberLanguage(other);
    setReads(other);
    $("languages").querySelector("[aria-pressed=true]").focus();
  })));
  fillWords();
  $("icon").href = `/ask.webmanifest?language=${code}`;
  document.title = p("askTitle");
  $("askTitle").textContent = doctor ? p("askDoctor", inSentence()) : p(link ? "askTitle" : "noLinkTitle");
  if (!doctor) return;
  $("askFor").textContent = p("forPatient", doctor.patient);
  $("askIs").textContent = doctorIs(doctor, p);
  $("askIs").className = doctor.practice ? "pretend" : "";
  // What this person has typed so far stays.
  const typed = askBox.querySelector("textarea")?.value;
  drawAsk();
  if (typed) typeForThem(typed);
}
// The language they speak and hear. It is chosen before asking: the doctor checks the answer in exactly this language.
function chooseVoice(code) {
  if (askRecorder) return;
  const example = WORDS[patient].askExample;
  setVoice(code);
  const typed = askBox.querySelector("textarea")?.value;
  drawAsk();
  if (typed) typeForThem(typed === example ? WORDS[code].askExample : typed);
  $("speaks").querySelector("[aria-pressed=true]").focus({ preventScroll: true });
}
function setVoice(code) {
  if (askRecorder) return;
  patient = code;
  const row = $("speaks");
  row.replaceChildren(row.querySelector("legend"), ...OFFERED.map((other) => choice(other, other === code, () => chooseVoice(other))));
}
let wait = null;
async function begin() {
  setReads(firstLanguage());
  if (!link) {  // say where links come from, and let visitors try the page
    $("noLink").hidden = false;
    $("whereLink").hidden = !($("forgotten").hidden = location.hash !== "#forgotten");
    return;
  }
  wait ??= opening("openingAsk", begin);
  try {
    const { language } = await meetDoctor(link, { about: () => [], quiet: () => {} });
    wait.done();
    setVoice(OFFERED.includes(language) ? language : reads);
    $("askHere").hidden = $("speaks").hidden = false;
    rememberQuestions();
    drawKeep();
    askBox.className = "ask patient inline";
    askBox.show();
    // The clinic knows which language this person speaks. A choice made on this phone comes first.
    setReads(OFFERED.includes(remembered) ? remembered : patient);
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
const isIcon = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
function drawKeep() {
  $("keep").hidden = isIcon || window !== window.top;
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
begin();
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && doctor) askLook(); });
