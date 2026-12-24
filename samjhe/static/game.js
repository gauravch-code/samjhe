// Front page only: three made-up patients. Who understood? The words and voices were written for this game.
"use strict";
const PATIENTS = [
  { times: ["night"], food: null, days: 5, right: false, slip: true },   // takes an extra one in the morning
  { times: ["morning", "night"], food: "after", days: null, right: true },
  { times: ["night"], food: null, days: 7, right: false },               // stops too early
];
let round = 0, points = 0, answered = null;
const patientVoice = new Audio();
patientVoice.preload = "none";
patientVoice.onplaying = () => $("gamePlay").classList.add("on");
patientVoice.onpause = patientVoice.onended = patientVoice.onerror = () => $("gamePlay").classList.remove("on");

function playPatient() {
  if (!patientVoice.paused) return patientVoice.pause();
  patientVoice.src = `/static/voices/${helper}-${round + 1}.mp3`;
  patientVoice.play().catch(() => {});  // the words are on the screen as well
}
function fillGame() {
  patientVoice.pause();
  if (round === PATIENTS.length) { $("score").textContent = t("score", points); return; }
  const it = PATIENTS[round];
  $("gameStep").textContent = t("gameStep", round + 1, PATIENTS.length);
  $("gamePaper").textContent = describe({ amount: 1, unit: "capsule", ...it }, t);
  $("gameSaid").textContent = `“${t("patients")[round]}”`;
  $("gamePlay").setAttribute("aria-label", t("hearPatient"));
  $("gameAsk").hidden = answered !== null;
  $("gameNext").hidden = answered === null;
  $("gameNext").textContent = round + 1 < PATIENTS.length ? t("nextPatient") : t("seeScore");
  $("gameTold").replaceChildren(...(answered === null ? [] : [make("b", t(answered ? "gameRight" : "gameWrong")), make("span", t("reasons")[round])]));
}
function startRound(n) {
  round = n;
  answered = null;
  const over = n === PATIENTS.length;
  $("gameRound").hidden = over;
  $("gameEnd").hidden = !over;
  fillGame();
  moveScene({ day: n, extra: !over && PATIENTS[n].times.includes("morning") ? 1 : 0, ghost: 0 });
}
function guess(understood) {
  answered = understood === PATIENTS[round].right;
  if (answered) points++;
  if (PATIENTS[round].slip) { scene.ghost = 1; moveScene({ extra: 1 }); }
  fillGame();
  $("gameNext").focus({ preventScroll: true });
}
$("gamePlay").onclick = playPatient;
$("sayYes").onclick = () => guess(true);
$("sayNo").onclick = () => guess(false);
$("gameNext").onclick = () => {
  startRound(round + 1);
  if (round < PATIENTS.length) playPatient(); else $("score").focus({ preventScroll: true });
};
$("playAgain").onclick = () => { points = 0; startRound(0); playPatient(); };
