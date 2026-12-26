// The demo: a visitor takes the place of the patient, the doctor or the clinic, all in one made-up clinic.
// That place has the wide side of the page, and who is on the other end is beside it.
// On a phone there is room for one screen at a time.
"use strict";
let doctor = location.hash.slice(1) || demoDoctor(), places = [], open = { left: "", right: "first" };
const ROLES = ["patient", "doctor", "clinic"], wanted = new URLSearchParams(location.search).get("as");
let role = ROLES.includes(wanted) ? wanted : "patient";
const side = () => (role === "patient" ? "left" : "right");
const roleOf = (place) => (place.side === "left" ? "patient" : place.id === "clinic" ? "clinic" : "doctor");
let more = false;  // show every patient and every doctor, not only the two this is about
let next = "";  // the screen to open now, if it is not the one on view
const frames = new Map();  // each page opens once and stays open, so nothing is lost when switching
const small = matchMedia("(max-width:980px)");

function frame(place) {
  if (frames.has(place.id)) return frames.get(place.id);
  const box = make("iframe");
  Object.assign(box, { src: place.url, title: place.name(), allow: "microphone; autoplay; clipboard-write" });
  frames.set(place.id, box);
  // Each screen is as tall as what is on it, so only the page itself scrolls and never a box inside it.
  box.onload = () => {
    const inside = box.contentDocument.body, fit = () => { if (!box.hidden) box.style.height = `${Math.ceil(inside.getBoundingClientRect().height)}px`; };
    new ResizeObserver(fit).observe(inside);
    fit();
  };
  (place.side === "left" ? $("phoneScreen") : $("roomScreen")).append(box);
  return box;
}
// The shorter side stops under the guide, or, when it is taller than the window, once its last line is in view.
function hold() {
  const under = parseFloat(getComputedStyle($("pilot")).top) + $("pilot").offsetHeight + 14;
  for (const side of document.querySelectorAll(".side")) side.style.top = `${Math.min(under, innerHeight - side.offsetHeight - 14)}px`;
}
const holding = new ResizeObserver(hold);
for (const part of [$("pilot"), ...document.querySelectorAll(".side")]) holding.observe(part);
addEventListener("resize", hold);
function tab(place, chosen, act) {
  const b = button(place.name(), `language${place.id === next ? " next" : ""}`, act);
  b.setAttribute("aria-pressed", chosen);
  b.dataset.id = place.id;
  if (place.waiting) b.append(make("span", String(place.waiting), "count"));
  return b;
}
function draw() {
  // The second doctor appears when the story needs one.
  const needed = (place) => roleOf(place) === "doctor" && (more || place.id === "first" || place.id === open.right || place.id === next || place.waiting);
  const people = places.filter((place) => place.side === "left"), rooms = places.filter(needed);
  $("people").hidden = !more;
  $("rooms").hidden = rooms.length < 2 || role === "clinic";
  $("more").hidden = more;
  for (const place of places) if (place.id === open[place.side]) frame(place);
  for (const [id, box] of frames) box.hidden = !Object.values(open).includes(id);
  const focused = document.activeElement?.dataset?.id;
  const pick = (place) => () => { open[place.side] = place.id; draw(); guide(); toScreens(); };
  $("people").replaceChildren(...people.map((place) => tab(place, place.id === open.left, pick(place))));
  $("rooms").replaceChildren(...rooms.map((place) => tab(place, place.id === open.right, pick(place))));
  $("sides").replaceChildren(...ROLES.map(roleButton));
  $("screens").dataset.main = side();
  if (focused) [...document.querySelectorAll(`[data-id="${focused}"]`)].find((b) => b.offsetParent)?.focus();
}
function roleButton(who) {
  const wants = places.find((place) => place.id === next), waiting = who === role ? 0 : places.reduce((sum, place) => sum + (roleOf(place) === who && place.waiting || 0), 0);
  const b = button("", `as${wants && roleOf(wants) === who && who !== role ? " next" : ""}`, () => take(who)), words = make("span");
  b.setAttribute("aria-pressed", who === role);
  b.dataset.id = who;
  words.append(make("b", t(`go${start(who)}`)), make("small", t("asLine")[who]));
  b.append(lineIcon(who), words, ...(waiting ? [make("span", String(waiting), "count")] : []));
  return b;
}
function take(who) {
  role = who;
  if (who === "clinic") open.right = "clinic";
  else if (open.right === "clinic" || who === "doctor") open.right = next === "second" ? "second" : "first";
  if (who === "patient" && next.startsWith("person")) open.left = next;
  history.replaceState(null, "", `?as=${who}${location.hash}`);
  draw();
  guide();
}
// A new step starts at the top of the screens, under the line that says what to do.
function toScreens(down = 0) {  // `down` is how far down in the screen the wanted place is
  const covered = $("pilot").getBoundingClientRect().bottom + 8, top = $("screens").getBoundingClientRect().top + down;
  if (down || top < covered) scrollBy({ top: top - covered, behavior: "instant" });
}
// What to do next, in one sentence. It follows the patient whose screen is open.
let lastStep = "";
const LAST = 4, STEPS = { say: 0, here: 1, alerted: 1, away: 1, looking: 1, taken: 1, nobody: 1, called: 1, answered: 2, said_back: 3, again: 3, helped: 4, understood: 4 };
function guide() {
  const person = places.find((place) => place.id === open.left), { step: now, by } = frames.get(open.left)?.contentDocument?.body?.dataset ?? {};
  if (!(now in STEPS)) return;
  for (const id of ["first", "second"]) frames.get(id)?.contentWindow.putFirst?.(person.name());
  // Once the clinic has pressed "I have called", its list is empty again.
  const clinic = places.find((place) => place.id === "clinic");
  if (now !== "nobody") clinic.had = false; else if (clinic.waiting) clinic.had = true;
  const explains = now === "said_back" && ["first", "second"].some((id) => frames.get(id)?.contentWindow.explaining?.(person.name()));
  const step = now === "nobody" && clinic.had && !clinic.waiting ? "called" : explains ? "again" : now === "understood" && frames.get("first")?.contentWindow.unread?.(person.name()) ? "helped" : now;
  const who = { say: person.id, answered: person.id, understood: person.id, looking: "second", taken: "second", nobody: "clinic", called: "clinic", said_back: by, again: by }[step] ?? "first";
  const place = places.find((other) => other.id === who), idle = role === "clinic" && ["say", "understood"].includes(step);
  const onView = idle || open[place.side] === who && (!small.matches || side() === place.side);  // nobody has to ask first to look around in the clinic
  if (next !== (onView ? "" : who)) { next = onView ? "" : who; draw(); }
  const seen = [helper, role, person.id, step, next, small.matches].join(), at = STEPS[step] + 1;
  if ($("now").dataset.seen === seen) return;
  $("now").dataset.seen = seen;
  $("now").hidden = false;
  const say = t("tryNow")[step] ?? t("tryNow").own, tabName = roleOf(place) === role ? place.name() : t(`go${start(roleOf(place))}`);
  if (lastStep && lastStep !== `${person.id} ${step}`) setTimeout(toScreens, 60);  // once the new words have their place
  lastStep = `${person.id} ${step}`;
  const line = idle ? t("tryClinicNow") : next && step !== "understood" ? t("tryOpen", tabName) : say(person.name());
  $("now").replaceChildren(...(at > LAST || idle ? [] : [make("b", t("stepOf", at, LAST)), " "]), line);
}
// The number of waiting questions is in each page's title already.
function count() {
  let changed = false;
  for (const place of places) {
    const found = frames.get(place.id)?.contentDocument?.title.match(/^\((\d+)\)/), waiting = found ? Number(found[1]) : 0;
    if (waiting !== (place.waiting ?? 0)) { place.waiting = waiting; changed = true; }
  }
  if (changed) draw();
}
// Something was sent on one screen: the others look for it now, and not at their next turn.
function catchUp(from) {
  for (const { contentWindow: page } of frames.values()) if (page !== from) (page.askLook ?? page.look ?? page.lookForCalls)?.();
}
async function begin() {
  $("tryError").textContent = "";
  $("tryWait").textContent = t("tryBothWait");
  try {
    if (!doctor) {
      ({ doctor } = await (await post("/api/doctor/practice", {})).json());
    }
    history.replaceState(null, "", `?as=${role}#${doctor}`);
    const { tries, second_link: second, assistant } = await (await post("/api/doctor/inbox", json({ doctor, language: helper }))).json();
    places = [
      ...tries.map((person, i) => ({ id: `person${i}`, side: "left", url: `/ask#${person.link}`, name: () => person.name })),
      { id: "first", side: "right", url: `/doctor#${doctor}`, name: () => t("tryFirst") },
      { id: "second", side: "right", url: `/doctor#${second}`, name: () => t("trySecond") },
      { id: "clinic", side: "right", url: `/clinic#${assistant}`, name: () => t("tryClinic") },
    ];
    open.left = "person0";
    if (role === "clinic") open.right = "clinic";
    $("screens").hidden = $("sides").hidden = false;
    draw();
    for (const id of ["second", "clinic"]) frame(places.find((place) => place.id === id)).hidden = open.right !== id;  // so that they count what waits
    setInterval(() => { count(); guide(); }, 500);
    rememberDemo(doctor);
  } catch (error) {
    $("tryError").textContent = explainFailure(error);
    if (error.code === "pass" && doctor) {  // a demo clinic lasts one day, so here is a new one
      doctor = "";
      rememberDemo("");
      return begin();
    }
  }
  $("tryWait").textContent = "";
}
function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => {
    rememberLanguage(other);
    setLanguage(other);
    // Without opening them again, so that nothing typed in there is lost.
    for (const { contentWindow: page } of frames.values()) (page.setReads ?? page.setLanguage)?.(other);
    $("languages").querySelector("[aria-pressed=true]").focus();
  })));
  fillWords();
  document.title = `${t("goDemo")}. Samjhe?`;
  if (places.length) { draw(); guide(); }
}
$("more").onclick = () => { more = true; draw(); guide(); $("people").querySelector("button")?.focus(); };
setLanguage(firstLanguage());
showPages("demo");
begin();
small.addEventListener("change", () => { if (places.length) { draw(); guide(); } });
