// Front page only: one made-up conversation. story.js shows it line by line as the page scrolls; a tap plays a line.
"use strict";
const demoVoice = new Audio(), lineButtons = [...document.querySelectorAll("#demo .play")];
demoVoice.preload = "none";
let line = 0;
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
  $("demoPaper").textContent = describe({ amount: 1, unit: "capsule", times: ["night"], food: null, days: 5 }, t);
  lineButtons.forEach((button, i) => {
    button.nextElementSibling.querySelector("b").textContent = t("demo")[i];
    button.setAttribute("aria-label", `${t("hearIt")}: ${t(i === 1 ? "appName" : "patientName")}`);
  });
  drawStory();
}
