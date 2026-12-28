// The way around, for visitors: a menu with the front page and the demo, one demo clinic for the whole visit, and a
// small box that points at each place and says what it is for.
// A real patient or clinic, who came with a private link, sees none of this.
"use strict";
const { showPages, openDemo, rememberDemo, demoDoctor, lineIcon, fillLinks } = (() => {
const LINES = {
  start: '<path d="M3.500 11.500L12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20"/>', demo: '<circle cx="12" cy="12" r="9"/><path d="M10 8.500l5.500 3.500-5.500 3.500z"/>',
  patient: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
  doctor: '<path d="M5 3v6a5 5 0 0 0 10 0V3M10 14v2a5 5 0 0 0 9 2.600"/><circle cx="19.500" cy="15.500" r="2.200"/>',
  clinic: '<path d="M4 21V7l8-4 8 4v14M2.500 21h19M12 8v5M9.500 10.500h5M10 21v-4h4v4"/>',
  explain: '<path d="M6 3h9l4 4v14H6zM9.500 11h6M9.500 15h6M9.500 7H12"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>', done: '<path d="M5 12l5 5L20 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<path d="M12 15V3M8 7l4-4 4 4M8 10H5.500v11h13V10H16"/>', add: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8.500v7M8.500 12h7"/>', more: '<path d="M12 5.500v.01M12 12v.01M12 18.500v.01" stroke-width="3"/>', install: '<path d="M12 4v10M8 10l4 4 4-4M4 16v4h16v-4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
};
function lineIcon(name) {
  const box = document.createElement("template");
  box.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${LINES[name]}</svg>`;
  return box.content.firstChild;
}
const PLACES = { start: "/", demo: "/try", patient: "/try?as=patient", doctor: "/try?as=doctor", clinic: "/try?as=clinic", explain: "/#explain" }, MENU = ["start", "demo"];
const framedHere = document.documentElement.classList.contains("framed");

/* ---------- One demo clinic for the whole visit, in every tab: a patient that a visitor added is still there everywhere ---------- */
const DEMO = "demoClinic";
function demoDoctor() {
  try { const { doctor, until } = JSON.parse(localStorage.getItem(DEMO)); return until > Date.now() ? doctor : ""; } catch { return ""; }
}
function rememberDemo(doctor) {
  try { localStorage.setItem(DEMO, JSON.stringify({ doctor, until: Date.now() + 20 * 3600e3 })); } catch { /* the demo starts anew next time */ }
}
const openDemo = (as) => { location.href = PLACES[as]; };
function fillLinks() { for (const link of document.querySelectorAll("[data-page]")) link.href = PLACES[link.dataset.page]; }

/* ---------- The menu ---------- */
let current = "", shown = false;
function menuLink(page) {
  const link = make("a");
  link.dataset.page = page;
  if (page === current) link.setAttribute("aria-current", "page");
  const name = make("span");
  name.dataset.t = `go${start(page)}`;
  link.append(lineIcon(page), name);
  return link;
}
function showPages(page) {
  if (framedHere || shown) return;
  shown = true;
  current = page;
  document.body.classList.add("visitor");
  const menu = make("nav", "", "pages");
  menu.dataset.tLabel = "pagesLabel";
  menu.append(...MENU.map(menuLink));
  document.querySelector("header .brand").after(menu);
  fillLinks();
  fillWords();
  if (GUIDE[page]) startGuide(page);
}
/* ---------- The small box that shows the way: where to do what ---------- */
// For each page, what to point at. What is not on the screen at the moment is left out.
const GUIDE = {
  start: [["#tryNow", "guideTry"], ["#tourNext", "guideTour"], ["#languages", "guideLanguage"]],
  patient: [["[data-step=say] #askHere .mic", "guideMic"], ["[data-step=say] #askHere .typing", "guideType"], ["#speaks", "guideVoice"]],
  doctor: [["#cards .question", "guideQuestion"], ["#cards .about", "guidePapers"], ["#cards .speakIt", "guideSpeak"], ["#cards .busyOne", "guideBusy"]],
  clinic: [["#add", "guideAdd"], ["#patients .person", "guidePerson"]],
};
let box = null, stops = [], at = 0, lit = null;
const seenKey = (page) => `guide-${page}`;
const seen = (page) => { try { return localStorage.getItem(seenKey(page)); } catch { return "yes"; } };
const visible = (selector) => [...document.querySelectorAll(selector)].find((el) => el.checkVisibility?.({ visibilityProperty: true }) ?? el.offsetParent);
function startGuide(page) {
  const open = button("", "showMe", () => openGuide(page, true));
  open.dataset.t = "guideOpen";
  document.querySelector("main").after(open);
  fillWords();
  // It is there only while there is something to show, in a language the box knows.
  const check = () => { open.hidden = PATIENTS_ONLY.has(helper) || !GUIDE[page].some(([place]) => visible(place)); };
  check();
  setInterval(check, 500);
  if (page === "start" || seen(page)) return;  // the front page has its own steps with arrows, and the box would cover them
  // Once the page has its first news and its letters.
  let tries = 0;
  const wait = setInterval(() => {
    if (!open.hidden && !document.querySelector(".opening")) { clearInterval(wait); setTimeout(() => openGuide(page, false), 700); }
    else if (++tries > 40) clearInterval(wait);
  }, 250);
}
function openGuide(page, asked) {
  closeGuide(false);
  if (document.querySelector("dialog[open]:not(.inline)") || (page === "start" && document.body.dataset.screen !== "start")) return;
  stops = GUIDE[page].filter(([place]) => visible(place));
  if (!stops.length) return;
  at = 0;
  try { localStorage.setItem(seenKey(page), "yes"); } catch { /* it opens again next time */ }
  box = make("aside", "", "guideBox");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-labelledby", "guideTitle");
  box.tabIndex = -1;
  document.body.append(box);
  drawGuide();
  if (asked) box.focus({ preventScroll: true });
}
function closeGuide(back = true) {
  lit?.classList.remove("lit");
  lit = null;
  const had = box?.contains(document.activeElement);
  box?.remove();
  box = null;
  if (back && had) document.querySelector(".showMe")?.focus({ preventScroll: true });
}
function go(to) {
  if (to >= stops.length) return closeGuide();
  const forward = to > at;
  at = Math.max(0, to);
  drawGuide();
  box.querySelector(forward || !at ? ".arrow.next" : ".arrow")?.focus({ preventScroll: true });
}
function drawGuide() {
  if (!box) return;
  const [title, text] = t(stops[at][1]), head = make("h2", title), words = make("p", text), row = make("div"), shut = button("", "shut", () => closeGuide());
  head.id = "guideTitle";
  shut.append(lineIcon("close"));
  shut.setAttribute("aria-label", t("close"));
  const last = at === stops.length - 1, before = button("", "arrow", () => go(at - 1)), after = button("", "arrow next", () => go(at + 1));
  before.append(lineIcon("back"));
  before.setAttribute("aria-label", t("back"));
  before.disabled = !at;
  after.append(lineIcon(last ? "done" : "next"));
  after.setAttribute("aria-label", t(last ? "close" : "goOn"));
  row.append(before, make("span", `${at + 1} / ${stops.length}`), after);
  words.setAttribute("aria-live", "polite");
  box.replaceChildren(make("i"), shut, head, words, row);
  lit?.classList.remove("lit");
  lit = visible(stops[at][0]);
  if (!lit) return closeGuide();
  lit.classList.add("lit");
  const { top, bottom } = lit.getBoundingClientRect();
  if (!lit.closest("header") && (top < 90 || bottom > innerHeight - 90)) lit.scrollIntoView({ block: "center", behavior: "instant" });
  placeGuide();
}
// Beside the place it is about: below it if there is room, or else above it. The point of the box touches it.
function placeGuide() {
  if (!box || !lit) return;
  if (!lit.isConnected || !visible(stops[at][0])) return closeGuide(false);
  const place = lit.getBoundingClientRect(), width = box.offsetWidth, height = box.offsetHeight, middle = place.left + place.width / 2, left = Math.min(Math.max(12, middle - width / 2), innerWidth - width - 12);
  const below = place.bottom + 16 + height < innerHeight - 8, above = place.top - 16 - height > 8, top = below ? place.bottom + 16 : above ? place.top - 16 - height : innerHeight - height - 12;
  box.classList.toggle("over", !below && above);
  box.classList.toggle("loose", !below && !above);
  Object.assign(box.style, { left: `${left}px`, top: `${top}px` });
  box.style.setProperty("--point", `${Math.min(Math.max(26, middle - left), width - 26)}px`);
}
addEventListener("scroll", placeGuide, { passive: true });
addEventListener("resize", placeGuide);
addEventListener("keydown", (event) => {
  if (!box || event.target.closest("input, textarea, select")) return;
  if (event.key === "Escape") closeGuide();
  else if (event.key === "ArrowRight") go(at + 1);
  else if (event.key === "ArrowLeft") go(at - 1);
});
// Whoever starts to use the page has no need of the box any more. Another language says it again in that language.
document.addEventListener("click", ({ target }) => {
  if (!box || box.contains(target) || !target.isConnected && !target.closest?.("#languages") || target.closest?.(".showMe")) return;
  if (target.closest?.("#languages") || target.matches?.(".language")) return void setTimeout(drawGuide, 60);
  if (target.closest?.("a, button, input, textarea, select, summary")) closeGuide(false);
});
return { showPages, openDemo, rememberDemo, demoDoctor, lineIcon, fillLinks };
})();
