// The patient's phone and the doctor's screen next to each other, in one made-up clinic.
// On a phone there is room for one screen at a time.
"use strict";
let doctor = location.hash.slice(1), places = [], open = { left: "", right: "first" }, onPhone = "left";
let next = "";  // the screen to open now, if it is not the one on view
const frames = new Map();  // each page opens once and stays open, so nothing is lost when switching
const small = matchMedia("(max-width:980px)");

function frame(place) {
  if (frames.has(place.id)) return frames.get(place.id);
  const box = make("iframe");
  Object.assign(box, { src: place.url, title: place.name(), allow: "microphone; autoplay; clipboard-write" });
  frames.set(place.id, box);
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
  const people = places.filter((place) => place.side === "left"), rooms = places.filter((place) => place.side === "right");
  for (const place of places) if (place.id === open[place.side]) frame(place);
  for (const [id, box] of frames) box.hidden = !Object.values(open).includes(id);
  const focused = document.activeElement?.dataset?.id;
  const pick = (place) => () => { open[place.side] = place.id; onPhone = place.side; draw(); guide(); };
  $("people").replaceChildren(...people.map((place) => tab(place, place.id === open.left, pick(place))));
  $("rooms").replaceChildren(...rooms.map((place) => tab(place, place.id === open.right, pick(place))));
  // On a phone: the patient, then everyone else, in one row.
  const patient = people.find((place) => place.id === open.left);
  $("sides").replaceChildren(...[{ ...patient, name: () => t("tryPatient") }, ...rooms].map((place) => tab(place, place.side === onPhone && place.id === open[place.side], pick(place))));
  $("screens").dataset.side = onPhone;
  // The row can be wider than a phone, so bring the tab that matters into it.
  const row = $("sides"), matters = row.querySelector(".next") ?? row.querySelector("[aria-pressed=true]");
  if (matters) row.scrollLeft += matters.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - matters.offsetWidth) / 2;
  if (focused) [...document.querySelectorAll(`[data-id="${focused}"]`)].find((b) => b.offsetParent)?.focus();
}
// What to do next, in one sentence. It follows the patient whose screen is open.
const STEPS = { say: 0, here: 1, alerted: 1, away: 1, looking: 1, taken: 1, nobody: 1, called: 1, answered: 2, said_back: 3, understood: 4 };
function guide() {
  const person = places.find((place) => place.id === open.left), { step: now, by } = frames.get(open.left)?.contentDocument?.body?.dataset ?? {};
  if (!(now in STEPS)) return;
  for (const id of ["first", "second"]) frames.get(id)?.contentWindow.putFirst?.(person.name());
  // Once the clinic has pressed "I have called", its list is empty again.
  const clinic = places.find((place) => place.id === "clinic");
  if (now !== "nobody") clinic.had = false; else if (clinic.waiting) clinic.had = true;
  const step = now === "nobody" && clinic.had && !clinic.waiting ? "called" : now;
  const who = { say: person.id, answered: person.id, understood: person.id, looking: "second", taken: "second", nobody: "clinic", called: "clinic", said_back: by }[step] ?? "first";
  const place = places.find((other) => other.id === who), onView = open[place.side] === who && (!small.matches || onPhone === place.side);
  if (next !== (onView ? "" : who)) { next = onView ? "" : who; draw(); }
  const seen = [helper, person.id, step, next, small.matches].join(), at = STEPS[step], names = t("trySteps");
  if ($("guide").dataset.seen === seen) return;
  $("guide").dataset.seen = seen;
  $("guide").hidden = false;
  $("steps").replaceChildren(...names.map((name, i) => {
    const li = make("li", name, i < at ? "done" : "");
    if (i === at) li.setAttribute("aria-current", "step");
    return li;
  }));
  const say = t("tryNow")[step] ?? t("tryNow").own, tabName = small.matches && place.side === "left" ? t("tryPatient") : place.name();
  $("now").textContent = `${next ? `${t("tryOpen", tabName)} ` : ""}${say(person.name())}`;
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
async function begin() {
  $("tryError").textContent = "";
  $("tryWait").textContent = t("tryBothWait");
  try {
    if (!doctor) {
      ({ doctor } = await (await post("/api/doctor/practice", {})).json());
      history.replaceState(null, "", `#${doctor}`);
    }
    const { tries, second_link: second, assistant } = await (await post("/api/doctor/inbox", json({ doctor, language: helper }))).json();
    places = [
      ...tries.map((person, i) => ({ id: `person${i}`, side: "left", url: `/ask#${person.link}`, name: () => person.name })),
      { id: "first", side: "right", url: `/doctor#${doctor}`, name: () => t("tryFirst") },
      { id: "second", side: "right", url: `/doctor#${second}`, name: () => t("trySecond") },
      { id: "clinic", side: "right", url: `/clinic#${assistant}`, name: () => t("tryClinic") },
    ];
    open.left = "person0";
    $("screens").hidden = $("sides").hidden = false;
    draw();
    for (const id of ["second", "clinic"]) frame(places.find((place) => place.id === id)).hidden = true;  // so that they count what waits
    setInterval(() => { count(); guide(); }, 500);
  } catch (error) {
    $("tryError").textContent = explainFailure(error);
    if (error.code === "pass") { doctor = ""; history.replaceState(null, "", "/try"); }  // a practice clinic lasts one day
  }
  $("tryWait").textContent = "";
}
function setLanguage(code) {
  helper = reads = code;
  try { localStorage.setItem("language", code); } catch { /* the choice still works for now */ }
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { setLanguage(other); for (const box of frames.values()) box.contentWindow.location.reload(); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = t("tryBothTitle");
  if (places.length) { draw(); guide(); }
}
setLanguage(firstLanguage());
begin();
small.addEventListener("change", () => { if (places.length) { draw(); guide(); } });
