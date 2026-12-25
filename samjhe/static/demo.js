// Front page only: one made-up conversation with a doctor. story.js shows it line by line as the page scrolls; a tap plays a line.
"use strict";
const demoVoice = new Audio(), lineButtons = [...document.querySelectorAll("#demo .play")];
demoVoice.preload = "none";
let line = 0;  // the buttons stay hidden until static/voices says the lines that are on the screen
const markPlaying = () => lineButtons.forEach((button, i) => button.classList.toggle("on", i === line && !demoVoice.paused));
demoVoice.onplaying = demoVoice.onpause = demoVoice.onended = demoVoice.onerror = markPlaying;
lineButtons.forEach((button, i) => {
  button.onclick = () => {
    if (i === line && !demoVoice.paused) return demoVoice.pause();
    line = i;
    demoVoice.src = `/static/voices/${helper}-${i + 1}.mp3`;
    demoVoice.play().catch(() => {});  // the words are on the screen as well
  };
});
function fillDemo() {
  demoVoice.pause();
  lineButtons.forEach((button, i) => {
    button.nextElementSibling.querySelector("b").textContent = t("demo")[i];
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
