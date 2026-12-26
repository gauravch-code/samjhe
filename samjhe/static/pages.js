// The way around, for visitors: one menu on every page, one demo clinic behind all of them, the next page at the end
// of each, and a small box that points at each place and says what it is for.
// A real patient, family or clinic, who came with a private link, sees none of this.
"use strict";
const { showPages, openDemo, rememberDemo, demoLanguage, readDemoIn, lineIcon, fillLinks } = (() => {
const LINES = {
  start: '<circle cx="5" cy="6" r="2.4"/><circle cx="19" cy="18" r="2.4"/><path d="M7.500 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h7.500"/>',
  patient: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
  doctor: '<path d="M5 3v6a5 5 0 0 0 10 0V3M10 14v2a5 5 0 0 0 9 2.600"/><circle cx="19.500" cy="15.500" r="2.200"/>',
  clinic: '<path d="M4 21V7l8-4 8 4v14M2.500 21h19M12 8v5M9.500 10.500h5M10 21v-4h4v4"/>',
  family: '<path d="M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"/>',
  explain: '<path d="M6 3h9l4 4v14H6zM9.500 11h6M9.500 15h6M9.500 7H12"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', next: '<path d="M5 12h14M13 6l6 6-6 6"/>', done: '<path d="M5 12l5 5L20 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>', play: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
};
function lineIcon(name) {
  const box = document.createElement("template");
  box.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${LINES[name]}</svg>`;
  return box.content.firstChild;
}
const PLACES = { start: "/", patient: "/ask", doctor: "/doctor", clinic: "/clinic", family: "/family", explain: "/#explain" }, MENU = ["start", "patient", "doctor", "clinic", "family"];
const framedHere = document.documentElement.classList.contains("framed");

/* ---------- One demo clinic for all pages, so that a question asked on one of them arrives on the next ---------- */
const read = (key) => { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* each page still opens a demo of its own */ } };
let demo = read("demo");
if (demo && demo.until < Date.now()) demo = null;
const hrefOf = (page) => demo?.[page] ?? PLACES[page];
async function rememberDemo(doctor, { tries, assistant }) {
  const { patients } = await (await post("/api/clinic/open", json({ clinic: assistant }))).json(), first = patients.find((person) => person.link === tries[0].link) ?? patients[0];
  demo = { until: Date.now() + 20 * 3600e3, patient: `/ask#${tries[0].link}`, doctor: `/doctor#${doctor}`, clinic: `/clinic#${assistant}`, family: `/family#${first.family}` };
  write("demo", demo);
  fillLinks();
}
// Opens that page of the demo clinic, and makes the clinic first if there is none.
async function openDemo(page, language = "") {
  write("demoLanguage", language);
  if (!demo) {
    const { doctor } = await (await post("/api/doctor/practice", json({ asked: true }))).json();
    await rememberDemo(doctor, await (await post("/api/doctor/inbox", json({ doctor, language: helper }))).json());
  }
  if (language) keep(voiceKey(demo.patient), language);  // a new choice on the front page replaces an older one
  location.href = demo[page];
}
const demoLanguage = () => read("demoLanguage") || "";
// A visitor who changes the language on the screen keeps it when the page opens again.
function readDemoIn(code) { if (demoLanguage()) write("demoLanguage", code); }
function fillLinks() { for (const link of document.querySelectorAll("[data-page]")) link.href = hrefOf(link.dataset.page); }

/* ---------- The menu, and the next page ---------- */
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
function step(page, back) {
  const link = make("a", "", back ? "backwards" : ""), words = make("span"), small = make("small"), name = make("b"), arrow = make("span", "", back ? "arrow" : "arrow next");
  link.dataset.page = page;
  small.dataset.t = back ? "pageBefore" : "pageNext";
  name.dataset.t = `go${start(page)}`;
  words.append(small, name);
  arrow.append(lineIcon(back ? "back" : "next"));
  link.append(...(back ? [arrow, words] : [words, arrow]));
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
  const at = MENU.indexOf(page);
  if (at >= 0) {
    const walk = make("nav", "", "walk");
    walk.dataset.tLabel = "pageNext";
    walk.append(...(at ? [step(MENU[at - 1], true)] : []), step(MENU[at + 1] ?? "explain", false));
    document.querySelector("main").after(walk);
  }
  fillLinks();
  fillWords();
  if (GUIDE[page]) startGuide(page);
}
// The arch that was pressed grows into the page behind it, in browsers that can do this.
document.addEventListener("click", ({ target }) => {
  const door = target.closest(".arches a");
  if (door) door.style.viewTransitionName = "door";
});
addEventListener("pageshow", () => { for (const door of document.querySelectorAll(".arches a")) door.style.viewTransitionName = ""; });

/* ---------- The small box that shows the way: where to do what ---------- */
// For each page, what to point at. What is not on the screen at the moment is left out.
const GUIDE = {
  start: [["#tryNow", "guideTry"], [".pages [data-page=patient]", "guidePatient"], [".pages [data-page=doctor]", "guideDoctor"], [".pages [data-page=clinic]", "guideClinic"], [".pages [data-page=family]", "guideFamily"], ["#languages", "guideLanguage"]],
  patient: [["#askHere .mic", "guideMic"], ["#askHere .typing", "guideType"], ["#speaks", "guideVoice"], [".pages [data-page=doctor]", "guideToDoctor"]],
  doctor: [["#cards .question", "guideQuestion"], ["#cards .about", "guidePapers"], ["#cards .speakIt", "guideSpeak"], ["#cards .busyOne", "guideBusy"], [".pages [data-page=patient]", "guideToPatient"]],
  clinic: [["#add", "guideAdd"], ["#patients .person", "guidePerson"], [".pages [data-page=family]", "guideToFamily"]],
};
let box = null, stops = [], at = 0, lit = null;
const seenKey = (page) => `guide-${page}`;
const seen = (page) => { try { return localStorage.getItem(seenKey(page)); } catch { return "yes"; } };
const visible = (selector) => [...document.querySelectorAll(selector)].find((el) => el.checkVisibility?.({ visibilityProperty: true }) ?? el.offsetParent);
function startGuide(page) {
  const open = button("", "showMe", () => openGuide(page, true));
  open.dataset.t = "guideOpen";
  document.querySelector(".walk")?.before(open);
  fillWords();
  if (seen(page)) return;
  // Once the page has its first news and its letters.
  let tries = 0;
  const wait = setInterval(() => {
    if (GUIDE[page].some(([place]) => !place.startsWith(".pages") && visible(place)) && !document.querySelector(".opening")) { clearInterval(wait); setTimeout(() => openGuide(page, false), 700); }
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
return { showPages, openDemo, rememberDemo, demoLanguage, readDemoIn, lineIcon, fillLinks };
})();
