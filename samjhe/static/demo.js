// Front page only: one made-up conversation with a doctor. story.js shows it line by line as the page scrolls; a tap plays a line.
"use strict";
const demoVoice = new Audio(), lineButtons = [...document.querySelectorAll("#demo .play")];
demoVoice.preload = "none";
let line = 0;
const markPlaying = () => lineButtons.forEach((button, i) => button.classList.toggle("on", i === line && !demoVoice.paused));
let clips = [];  // what is still to come
demoVoice.onplaying = demoVoice.onpause = demoVoice.onerror = markPlaying;
demoVoice.onended = () => { markPlaying(); if (clips.length) playNext(); };
function playNext() {
  demoVoice.src = `/static/voices/${clips.shift()}.mp3`;
  demoVoice.play().catch(() => {});  // the words are on the screen as well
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
  $("flow").querySelector("ol").replaceChildren(...t("flow").map(([title, text]) => { const li = make("li"); li.append(make("h3", title), make("p", text)); return li; }));
  drawStory();
}
// The front page is about asking a doctor. A clinic can also explain a prescription here: #explain, or a patient's link.
function chooseStart() {
  const explain = location.hash === "#explain" || location.hash.startsWith("#to=") || (history.state?.explain ?? false);
  $("explain").hidden = !explain;
  $("hello").hidden = $("demo").hidden = $("flow").hidden = explain;
  const known = Boolean(kept("ask"));  // a patient who keeps their own page on this phone
  $("myPage").hidden = !known;
  $("doctorsHere").hidden = known;
  $("tryNow").className = known ? "second" : "solid big";
}
