// Front page only: the way of one question in six steps, the eleven languages, and what happens when a doctor is busy.
// Nothing here is needed to use the app.
"use strict";
const { hush, fillFront, chooseStart } = (() => {
const demoVoice = new Audio();
demoVoice.preload = "none";
let clips = [], view = 0, tongue = "te";  // what is still to be played, the step on view, the language that is picked
// In English, the page shows what the site is for: she speaks and hears Telugu, her doctor speaks and reads English.
const hers = () => (helper === "en" ? "te" : helper);
const box = (tag, cls, ...inside) => { const el = make(tag, "", cls); el.append(...inside); return el; };
const inHers = (text, cls = "") => Object.assign(make("p", text, cls), { lang: hers() });

/* ---------- One question in six steps, with her phone and the screen at the clinic ---------- */
const papers = () => box("div", "sheets", ...["prescription", "blood"].map((name) => Object.assign(make("img"), { src: `/static/practice/lakshmi-${name}.png`, alt: "", width: 1000, height: 1240 })));
const press = (label, icon) => { const el = make("p", "", "press"); el.append(...(icon ? [lineIcon(icon)] : []), label); return el; };
const herPhone = (...inside) => box("div", "", make("small", t("patientName")), ...inside, box("div", "round", lineIcon("mic")));
const screen = (page, ...inside) => box("div", "", box("p", "bar", lineIcon(page), t(`go${start(page)}`)), box("div", "pad", ...inside));
const small = (text) => make("small", text), big = (text) => make("p", text, "says1"), warn = (text) => make("p", text, "warn");
const fine = (text) => box("p", "fits", lineIcon("done"), text);
const line = (n) => WORDS[helper].demo[n], line2 = (n) => WORDS[hers()].demo[n];
// For each step: which side it is about, the page where it happens, her phone, the screen, and what can be heard.
const STEPS = [
  { page: "clinic", phone: () => herPhone(inHers(WORDS[hers()].askTitle, "head")), screen: () => screen("clinic", big(t("clinicTitle")), small(t("clinicName")), box("p", "filled", t("patientName")), small(t("clinicFiles")), papers(), press(t("clinicSave"))) },
  { page: "patient", phone: () => herPhone(inHers(WORDS[hers()].askTitle, "head"), inHers(line2(0))), screen: () => screen("doctor", small(t("docTitle")), make("p", t("docNone"))), hear: () => [`${hers()}-1`] },
  { page: "doctor", phone: () => herPhone(inHers(WORDS[hers()].askTitle, "head"), inHers(line2(0))), screen: () => screen("doctor", small(t("patientName")), big(line(0)), warn(t("demoNote")), papers(), press(t("docSpeak"), "mic")) },
  { page: "doctor", phone: () => herPhone(inHers(WORDS[hers()].askTitle, "head"), inHers(line2(0))), screen: () => screen("doctor", small(t("docYou")), big(line(1)), ...(helper === "en" ? [small(t("docTheyHear", new Intl.DisplayNames([helper], { type: "language" }).of(hers()))), inHers(line2(1))] : []), fine(t("tourChecked")), press(t("docSendAnswer"))), hear: () => (helper === "en" ? ["en-2"] : []) },
  { page: "patient", phone: () => herPhone(inHers(line2(1)), inHers(WORDS[hers()].askBack, "head")), screen: () => screen("doctor", small(t("docUnderstood")), big(line(2)), press(t("docRight"))), hear: () => [`${hers()}-2`, `${hers()}-3`] },
  { page: "doctor", phone: () => herPhone(inHers(WORDS[hers()].askTitle, "head"), inHers(line2(0))), screen: () => screen("doctor", small(t("patientName")), big(line(0)), make("p", t("tourOther")), press(t("docBusy"))) },
];
function picture(kind, inside, page, near) {
  const link = box("a", `${kind} ${near ? "near" : "far"}`, inside);
  link.dataset.page = page;
  // For a screen reader the words of the step say it all, and this is only the way to the page.
  inside.setAttribute("aria-hidden", "true");
  link.setAttribute("aria-label", t("tourOpen", t(`go${start(page)}`)));
  if (!near) { link.tabIndex = -1; link.setAttribute("aria-hidden", "true"); }
  return link;
}
function drawTour() {
  hush();
  $("tourWords").replaceChildren(...t("tour").map(([title, text], i) => {
    const words = box("div", "", make("h2", title), make("p", text));
    if (STEPS[i].hear?.().length) { const b = button("", "hear", () => hear("step", STEPS[i].hear())); b.append(lineIcon("play"), make("span", t("hearIt"))); words.append(b); }
    return words;
  }));
  $("tourViews").replaceChildren(...STEPS.map(({ page, phone, screen: desk }, i) => {
    const patient = page === "patient", other = i === 0 ? "clinic" : "doctor";
    return box("div", "", picture("phone", phone(), "patient", patient), picture("desk", desk(), patient ? other : page, !patient));
  }));
  fillPlaces();
  showStep(view);
}
function showStep(to) {
  view = Math.min(STEPS.length - 1, Math.max(0, to));
  hush();
  for (const list of [$("tourWords"), $("tourViews")]) [...list.children].forEach((el, i) => { el.classList.toggle("on", i === view); el.inert = i !== view; });
  $("tourBack").disabled = view === 0;
  $("tourNext").disabled = view === STEPS.length - 1;
  $("tourAt").textContent = `${view + 1} / ${STEPS.length}`;
}
$("tourBack").append(lineIcon("back"));
$("tourNext").append(lineIcon("next"));
// On a small phone the picture of a step is below the window. Whoever turns the steps gets words and picture together.
function turn(by) {
  showStep(view + by);
  if ($("tourViews").getBoundingClientRect().bottom <= lowest() || $("tourWords").getBoundingClientRect().top < 40) return;
  scrollBy({ top: $("tourWords").getBoundingClientRect().top - 14, behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "instant" : "smooth" });
}
for (const [id, by] of [["tourBack", -1], ["tourNext", 1]]) $(id).onclick = () => {
  turn(by);
  if ($(id).disabled) $(by > 0 ? "tourBack" : "tourNext").focus({ preventScroll: true });
};
// On a phone, a swipe turns to the next step.
let from = null;
$("tour").addEventListener("touchstart", ({ touches: [one] }) => { from = [one.clientX, one.clientY]; }, { passive: true });
$("tour").addEventListener("touchend", ({ changedTouches: [one] }) => {
  const x = one.clientX - from[0], y = one.clientY - from[1];
  if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) turn(x < 0 ? 1 : -1);
}, { passive: true });

/* ---------- Hearing a step. While a voice speaks, the lines behind it move ---------- */
let rest = 0;
function hush() { clearTimeout(rest); clips = []; demoVoice.pause(); }
function playNext() {
  demoVoice.src = `/static/voices/${clips.shift()}.mp3?2`;
  demoVoice.play().catch(() => {});  // the words are on the screen as well
}
let heard = "";  // whose button was pressed: a step, or a language
function hear(which, names) {
  const again = heard === which && !demoVoice.paused;
  hush();
  if (again) return;
  heard = which;
  clips = names;
  playNext();
}
const marked = () => {
  const on = !demoVoice.paused && !demoVoice.ended;
  $("tour").classList.toggle("speaking", on && heard === "step");
  for (const b of document.querySelectorAll("#tourWords .on .hear, #tongueTry")) b.firstChild?.replaceWith(lineIcon(on && (b.id === "tongueTry") === (heard === "language") ? "pause" : "play"));
};
demoVoice.onplaying = demoVoice.onpause = demoVoice.onerror = marked;
demoVoice.onended = () => { marked(); if (clips.length) rest = setTimeout(playNext, 700); };  // a breath between two people

/* ---------- The eleven languages ---------- */
// The recordings are of this one question in each language.
const example = (code) => WORDS[code].demo && !WORDS[code].byMachine ? WORDS[code].demo[0] : WORDS[code].askExample;
function drawTongues() {
  $("tongues").replaceChildren(...FOR_PATIENTS.map((code) => choice(code, code === tongue, () => { if (heard === "language") hush(); tongue = code; drawTongues(); $("tongues").querySelector("[aria-pressed=true]").focus({ preventScroll: true }); })));
  Object.assign($("tongueLine"), { textContent: example(tongue), lang: tongue });
  $("tongueTry").replaceChildren(lineIcon("play"), make("span", t("hearIn", new Intl.DisplayNames([helper], { type: "language" }).of(tongue))));
}
$("tongueTry").onclick = () => hear("language", [`${tongue}-1`]);

/* ---------- What happens when a doctor is busy ---------- */
const big64 = (inside) => { const el = make("template"); el.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true">${inside}</svg>`; return el.content.firstChild; };
const FRAMES = [
  ["clinic", '<rect x="8" y="5" width="29" height="54" rx="5"/><path d="M19 53h7"/><path class="over" d="M23 18h33v19H38l-8 7v-7h-7z"/><path d="M30 25h18M30 31h11"/>'],
  ["doctor", '<path d="M14 6h-4v17a13 13 0 0 0 26 0V6h-4M23 36v6a11 11 0 0 0 22 0v-5"/><circle cx="45" cy="31" r="6"/><circle cx="45" cy="31" r="2"/>'],
  ["", '<g stroke-dasharray="3 4"><circle cx="19" cy="21" r="8"/><path d="M5 54c0-13 6-19 14-19s14 6 14 19"/></g><circle cx="45" cy="21" r="8"/><path d="M31 54c0-13 6-19 14-19s14 6 14 19M41 36l4 9 4-9"/>'],
  ["", '<path d="M20 58V16h32v42M4 58h56M4 58V34h16M36 24v12M30 30h12M31 58V46h10v12M10 42h4M10 50h4"/>'],
  ["", '<path d="M57 45v8a5 5 0 0 1-5.500 5A49 49 0 0 1 6 12.500 5 5 0 0 1 11 7h8l5 13-5.500 4a38 38 0 0 0 17.500 17.500l4-5.500z"/><path d="M39 7a19 19 0 0 1 18 18M39 16a10 10 0 0 1 9 9"/>'],
];
function drawPlaces() {
  $("hang").replaceChildren(...t("flow").map(([title, text], i) => {
    const [page, inside] = FRAMES[i], words = box("div", "", make("h3", title), make("p", text)), li = box("li", "", ...(i ? [box("span", "arrow next", lineIcon("next"))] : []), box("div", "frame", big64(inside)), words);
    if (page) { const link = make("a", t("tourTry")[page], "plain"); link.dataset.page = page; words.append(link); }
    return li;
  }));
  // The first three open the demo in that person's place.
  $("arches").replaceChildren(...["patient", "doctor", "clinic", "explain"].map((page) => {
    const link = box("a", "", lineIcon(page), make("b", t(`go${start(page)}`)), make("span", t("goAbout")[page]));
    link.dataset.page = page;
    return link;
  }));
}
function fillPlaces() { drawPlaces(); drawTongues(); fillLinks(); }
function fillFront() { drawTour(); }

// The front page is about asking a doctor. A clinic can also explain a prescription here: #explain, or a patient's link.
function chooseStart() {
  const explain = location.hash === "#explain" || location.hash.startsWith("#to=") || (history.state?.explain ?? false);
  $("explain").hidden = !explain;
  $("hello").hidden = explain;
  const known = Boolean(kept("ask"));  // a patient who keeps their own page on this phone
  $("myPage").hidden = !known;
  $("tryNow").className = known ? "second big" : "solid big";
}
return { hush, fillFront, chooseStart };
})();
