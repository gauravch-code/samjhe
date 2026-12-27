// The demo: a visitor takes the place of the patient, the doctor or the clinic, all in one made-up clinic.
// Each of them sees only their own screen, as in real life. A red number on another place says that something is new there.
"use strict";
let doctor = location.hash.slice(1) || demoDoctor(), places = [], open = { left: "", right: "first" };
const ROLES = ["patient", "doctor", "clinic"], wanted = new URLSearchParams(location.search).get("as");
let role = ROLES.includes(wanted) ? wanted : "patient";
const side = () => (role === "patient" ? "left" : "right");
const roleOf = (place) => (place.side === "left" ? "patient" : place.id === "clinic" ? "clinic" : "doctor");
let more = false;  // show every patient and every doctor, not only the two this is about
let next = "";  // the screen to open now, if it is not the one on view
const frames = new Map();  // each page opens once and stays open, so nothing is lost when switching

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
  $("people").hidden = !more && !people.some((place) => place.waiting && place.id !== open.left);
  $("rooms").hidden = rooms.length < 2 || role === "clinic";
  $("more").hidden = more || role === "clinic";
  for (const place of places) if (place.id === open[place.side]) frame(place);
  for (const [id, box] of frames) box.hidden = !Object.values(open).includes(id);
  const focused = document.activeElement?.dataset?.id;
  const pick = (place) => () => { open[place.side] = place.id; draw(); guide(); toScreens(); };
  $("people").replaceChildren(...people.map((place) => tab(place, place.id === open.left, pick(place))));
  $("rooms").replaceChildren(...rooms.map((place) => tab(place, place.id === open.right, pick(place))));
  $("sides").replaceChildren(...ROLES.map(roleButton));
  $("screens").dataset.main = side();
  $("screens").classList.toggle("alone", role === "clinic");
  if (role === "patient") frames.get(open.left)?.contentWindow.nowSeen?.();  // the voice has waited for this
  if (focused) [...document.querySelectorAll(`[data-id="${focused}"]`)].find((b) => b.offsetParent)?.focus();
}
function roleButton(who) {
  const wants = places.find((place) => place.id === next), waiting = who === role ? 0 : places.reduce((sum, place) => sum + (roleOf(place) === who && place.waiting || 0), 0);
  const b = button("", `as${wants && roleOf(wants) === who && who !== role ? " next" : ""}`, () => { const wanted = wants && roleOf(wants) === who; take(who); if (wanted) setTimeout(toNew, 60); }), words = make("span");
  b.setAttribute("aria-pressed", who === role);
  b.dataset.id = who;
  words.append(make("b", t(`go${start(who)}`)), make("small", t("asLine")[who]));
  b.append(lineIcon(who), words, ...(waiting ? [make("span", String(waiting), "count")] : []));
  return b;
}
// Whoever tries the doctor's side must find a question there. The server adds one only if nobody has asked anything yet.
const askFirst = () => post("/api/doctor/practice", json({ asked: true, doctor }));
async function fillDoctor() {
  const { contentWindow: page, contentDocument: inside } = frames.get(open.left) ?? {};
  if (inside?.body?.dataset.step !== "say" || inside.querySelector("textarea")?.value || places.some((place) => roleOf(place) !== "patient" && place.waiting)) return;
  try { await askFirst(); page.location.reload(); frames.get("first")?.contentWindow.look?.(); } catch { /* the line above still says what to do */ }
}
function take(who) {
  if (who === "doctor" && role !== who) fillDoctor();
  role = who;
  if (who === "clinic") open.right = "clinic";
  else if (open.right === "clinic" || who === "doctor") open.right = next === "second" ? "second" : "first";
  if (who === "patient") {  // the number on the button may be about another patient than the one who was open
    const news = places.filter((place) => roleOf(place) === who && place.waiting).map((place) => place.id);
    if (next.startsWith("person")) open.left = next;
    else if (news.length && !news.includes(open.left)) open.left = news[0];
  }
  history.replaceState(null, "", `?as=${who}${location.hash}`);
  draw();
  guide();
}
// A new step starts at the top of the screens, under the line that says what to do.
function toScreens(down = 0) {  // `down` is how far down in the screen the wanted place is
  const covered = $("pilot").getBoundingClientRect().bottom + 8, top = $("screens").getBoundingClientRect().top + down;
  if (down || top < covered) scrollBy({ top: top - covered, behavior: "instant" });
}
// Moves until `el`, inside the screen `box`, can be seen. With `first` it starts right under the guide.
function bringTo(box, el, first = false) {
  if (box.hidden) return;
  const { top } = box.getBoundingClientRect(), part = el.getBoundingClientRect();
  const above = top + part.top - $("pilot").getBoundingClientRect().bottom - 12, below = top + part.bottom - lowest() + 12;
  if (first || above < 0) scrollBy({ top: above, behavior: "instant" });
  else if (below > 0) scrollBy({ top: Math.min(below, above), behavior: "instant" });
}
// What the doctor has to look at now may be far down, under a question that was read before.
function toNew() {
  const box = frames.get(open[side()]), part = box?.contentWindow.newPart?.();
  if (part) bringTo(box, part, true); else toScreens();
}
// What to do next, in one sentence. It follows the patient whose screen is open.
let lastStep = "";
const LAST = 4, STEPS = { say: 0, here: 1, alerted: 1, away: 1, looking: 1, taken: 1, nobody: 1, called: 4, answered: 2, answeredAgain: 2, emergency: 4, said_back: 3, lost: 3, again: 3, helped: 4, understood: 4 };
function guide() {
  const person = places.find((place) => place.id === open.left), { step: now, by } = frames.get(open.left)?.contentDocument?.body?.dataset ?? {};
  if (!(now in STEPS)) return;
  for (const id of ["first", "second"]) frames.get(id)?.contentWindow.putFirst?.(person.as);
  // Once the clinic has pressed "I have called", this patient is not on its list any more. That is also so when this
  // page was opened again after the call.
  const toCall = now === "nobody" ? frames.get("clinic")?.contentWindow.hasToCall?.(person.as) : null;
  if (now !== "nobody") Object.assign(person, { had: false, began: true });
  else if (toCall || (toCall === false && !person.began)) person.had = true;
  const explains = ["said_back", "lost"].includes(now) && ["first", "second"].some((id) => frames.get(id)?.contentWindow.explaining?.(person.as));
  const step = person.had && toCall === false ? "called" : now === "answered" && frames.get(open.left).contentDocument.body.dataset.tried ? "answeredAgain" : explains ? "again" : now === "understood" && frames.get("first")?.contentWindow.unread?.(person.as) ? "helped" : now;
  const who = { say: person.id, answered: person.id, answeredAgain: person.id, understood: person.id, emergency: person.id, looking: "second", taken: "second", nobody: "clinic", called: person.id, said_back: by, lost: by, again: by }[step] ?? "first";
  const place = places.find((other) => other.id === who), idle = role === "clinic" && ["say", "understood", "emergency"].includes(step);
  const onView = idle || open[place.side] === who && roleOf(place) === role;  // nobody has to ask first to look around in the clinic
  if (next !== (onView ? "" : who)) { next = onView ? "" : who; draw(); }
  const busyInClinic = role === "clinic" && who !== "clinic" && !frames.get("clinic")?.contentWindow.atHome?.();  // a form of the clinic says itself what to do
  const seen = [helper, busyInClinic, role, person.id, step, next, place.waiting].join(), at = STEPS[step] + 1;
  if ($("now").dataset.seen === seen) return;
  $("now").dataset.seen = seen;
  $("now").hidden = busyInClinic;
  $("restart").hidden = role === "clinic" || step === "say";
  const say = t("tryNow")[step] ?? t("tryNow").own;
  if (lastStep && lastStep !== `${person.id} ${step}`) setTimeout(toNew, 60);  // once the new words have their place
  lastStep = `${person.id} ${step}`;
  // The screen to open is a button right here, because the buttons above may have scrolled away.
  const over = ["called", "understood", "emergency"].includes(step), line = idle ? t("tryClinicNow") : next && !over ? "" : say(person.name());
  const go = next && !idle ? button(t("tryOpen", roleOf(place) === role ? place.name() : t(`go${start(roleOf(place))}`)).replace(/[.।]$/, ""), "solid small", openNext) : null;
  if (go && place.waiting) go.append(make("span", String(place.waiting), "count"));  // on a phone the places above may be out of sight
  $("now").replaceChildren(...(at > LAST || idle ? [] : [make("b", t("stepOf", at, LAST)), " "]), line,
    ...(go ? [" ", go] : []));
}
function openNext() {
  const place = places.find((other) => other.id === next);
  if (!place) return;
  if (roleOf(place) === role) { open[place.side] = place.id; draw(); guide(); } else take(roleOf(place));
  toScreens();
  setTimeout(toNew, 60);  // once that screen has its height
  $("now").focus({ preventScroll: true });
}
// The part of a screen that can be seen now, counted from its top. A box that opens in there has to be in it.
function inView(box) {
  const { top } = box.getBoundingClientRect();
  return [Math.max(0, $("pilot").getBoundingClientRect().bottom - top), Math.min(lowest() - top, box.offsetHeight)];
}
// The number of waiting questions, or of new answers, is in each page's title already.
function count() {
  let changed = false;
  for (const place of places) {
    const found = frames.get(place.id)?.contentDocument?.title.match(/^\((\d+)\)/), waiting = found ? Number(found[1]) : 0;
    if (waiting !== (place.waiting ?? 0)) { place.waiting = waiting; changed = true; }
  }
  if (changed) draw();
}
// The clinic opens a patient's page: here it takes the patient's place, so that the visitor can answer it too.
function openPatient(url, name) {
  let place = places.find((other) => other.side === "left" && other.as === name);
  if (!place) places.unshift(place = { id: `person${places.filter((other) => other.side === "left").length}`, side: "left", url, as: name, name: () => name });
  open.left = place.id;
  take("patient");
  toScreens();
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
      ({ doctor } = await (await post("/api/doctor/practice", json({ asked: role === "doctor" }))).json());
    } else if (role === "doctor") await askFirst();
    history.replaceState(null, "", `?as=${role}#${doctor}`);
    const { tries, second_link: second, assistant } = await (await post("/api/doctor/inbox", json({ doctor, language: helper }))).json();
    places = [
      ...tries.map((person, i) => ({ id: `person${i}`, side: "left", url: `/ask#${person.link}`, as: person.name, name: () => inDemo(person.name, true) })),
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
// A new demo clinic, for whoever wants to see it from the start.
$("restart").onclick = () => { rememberDemo(""); location.href = `/try?as=${role}`; };
setLanguage(firstLanguage());
showPages("demo");
begin();
