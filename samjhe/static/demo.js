// Front page only: one made-up conversation with a doctor. story.js shows it line by line as the page scrolls; a tap plays a line.
"use strict";
const demoVoice = new Audio(), lineButtons = [...document.querySelectorAll("#demo .play")];
demoVoice.preload = "none";
// Beside each line, the face of the person who says it: the same people as in the windows.
lineButtons.forEach((button, i) => {
  const face = draw("svg", { class: i === 1 ? "face his" : "face hers", viewBox: "-60 -54 120 120", "aria-hidden": "true" });
  face.append(...(i === 1 ? doctorFigure : patientFigure)());
  button.before(face);
});
let line = 0;
let clips = [];  // what is still to come
const markPlaying = () => lineButtons.forEach((button, i) => button.classList.toggle("on", i === line && !demoVoice.paused));
demoVoice.onplaying = demoVoice.onpause = demoVoice.onerror = markPlaying;
demoVoice.onended = () => { markPlaying(); if (clips.length) playNext(); };
function playNext() {
  demoVoice.src = `/static/voices/${clips.shift()}.mp3?2`;
  demoVoice.play().catch(() => {});  // the words are on the screen as well
  markPlaying();
}
// In English, the page shows what the site is for: she speaks and hears Telugu, her doctor speaks and reads English.
const inTelugu = (i) => helper === "en" && i !== 1;
lineButtons.forEach((button, i) => {
  button.onclick = () => {
    if (i === line && !demoVoice.paused) return demoVoice.pause();
    line = i;
    clips = helper === "en" ? (i === 1 ? ["en-2", "te-2"] : [`te-${i + 1}`]) : [`${helper}-${i + 1}`];
    playNext();
  };
});
function fillDemo() {
  demoVoice.pause();
  clips = [];
  lineButtons.forEach((button, i) => {
    const words = button.nextElementSibling.querySelector("b"), other = button.nextElementSibling.querySelector("small");
    words.lang = inTelugu(i) ? "te" : helper;
    words.textContent = WORDS[words.lang].demo[i];
    other.hidden = helper !== "en";
    other.replaceChildren(...(i === 1 ? [document.createTextNode(`${t("demoHears")} `), Object.assign(make("span", WORDS.te.demo[i]), { lang: "te" })] : [document.createTextNode(WORDS.en.demo[i])]));
    button.setAttribute("aria-label", `${t("hearIt")}: ${t(i === 1 ? "appName" : "patientName")}`);
  });
  $("three").replaceChildren(...t("three").map((text) => make("li", text)));
  $("flow").querySelector("ol").replaceChildren(...t("flow").map(([title, text]) => { const li = make("li"), words = make("div"); words.append(make("h3", title), make("p", text)); li.append(words); return li; }));
  drawFlow();
  drawStory();
}
// The front page is about asking a doctor. A clinic can also explain a prescription here: #explain, or a patient's link.
function chooseStart() {
  const explain = location.hash === "#explain" || location.hash.startsWith("#to=") || (history.state?.explain ?? false);
  $("explain").hidden = !explain;
  $("hello").hidden = $("demo").hidden = $("flow").hidden = explain;
  const known = Boolean(kept("ask"));  // a patient who keeps their own page on this phone
  $("myPage").hidden = !known;
  $("patientsHere").hidden = known;
  $("tryNow").className = known ? "second" : "solid big";
}
