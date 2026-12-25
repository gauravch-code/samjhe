// The page a patient opens at home. Its medicines come from the link, and nothing is saved.
"use strict";
const CLOCKS = { morning: "08:00", afternoon: "14:00", evening: "18:00", night: "21:00" };
const plan = openLink(location.hash);

/* ---------- Listening ---------- */
const player = new Audio();
let hearing = null;
function stopListening() {
  hearing?.abort();
  hearing = null;
  player.pause();
  $("listen").textContent = p("listen");
}
$("listen").onclick = async () => {
  if (hearing) return stopListening();
  const mine = (hearing = new AbortController());
  $("homeError").textContent = "";
  $("listen").textContent = p("gettingVoice");
  const failure = await playAsTheyCome(player, (onClip) => fetchNote({ ...plan, language: patient }, onClip, mine.signal), mine.signal, () => { $("listen").textContent = p("stopVoice"); });
  if (hearing !== mine) return;
  if (failure) $("homeError").textContent = explainFailure(failure);
  stopListening();
};

/* ---------- Reminders ---------- */
const due = plan ? TIMES.filter((slot) => plan.medicines.some((m) => m.times.includes(slot))) : [];
function remindersFor(clocks, now) {
  return due.flatMap((slot) => stretches(plan.medicines, slot).map(({ from, count, medicines }) => {
    // Each reminder opens a page that says only this dose, with the same voice and writing.
    const url = `${location.origin}/home${packLink({ language: patient, reads, medicines, only: slot })}`;
    const lines = medicines.map((m) => `${m.name}: ${describe({ ...m, days: null }, p, false)}`);
    return { slot, start: firstTime(clocks[slot], from, now), count, title: p("dueNow")[slot], text: [...lines, "", p("tapToHear"), url].join("\n"), url };
  }));
}
// One button for each reminder. A used one turns plain, so the next one stands out.
function googleButtons(events) {
  const day = new Intl.DateTimeFormat(reads, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  $("google").replaceChildren(...events.map((event) => {
    const link = make("a", `${p("slots")[event.slot]}: ${day.format(event.start)}, ${p("days", event.count)}`, "solid");
    Object.assign(link, { href: googleLink(event), target: "_blank", rel: "noopener" });
    link.onclick = () => { link.className = "second"; };
    return link;
  }));
}
function forgetReminders() { $("addCalendar").hidden = false; $("google").replaceChildren(); $("homeDone").textContent = ""; }
$("addCalendar").onclick = async () => {
  forgetReminders();
  const clocks = Object.fromEntries([...document.querySelectorAll("#clocks input")].map((input) => [input.name, input.value]));
  if (Object.values(clocks).some((clock) => !clock)) return void ($("homeDone").textContent = p("needTime"));
  const now = new Date(), events = remindersFor(clocks, now);
  if (/Android/i.test(navigator.userAgent)) {
    $("addCalendar").hidden = true;  // the new buttons are the next step
    $("homeDone").textContent = p("googleSteps");
    return googleButtons(events);
  }
  $("addCalendar").disabled = true;
  try {
    // An iPhone opens its calendar only for a file that comes from a website.
    const reply = await post("/api/calendar", { headers: { "Content-Type": "text/calendar" }, body: calendarFile(events, now) });
    location.href = (await reply.json()).url;
    $("homeDone").textContent = p("calendarAdded");
  } catch (error) { $("homeDone").textContent = explainFailure(error); }
  $("addCalendar").disabled = false;
};
$("clocks").oninput = forgetReminders;
$("sendPage").onclick = async () => {
  const url = `${location.origin}/home${packLink({ ...plan, language: patient, reads })}`;
  if (navigator.share) return void navigator.share({ title: p("daily"), url }).catch(() => {});
  await navigator.clipboard.writeText(url);
  $("homeDone").textContent = p("linkCopied");
};

/* ---------- The page ---------- */
function setVoice(code) {
  patient = code;
  drawDoctor();
  forgetReminders();
  stopListening();
  const row = $("speaks");
  row.replaceChildren(row.querySelector("legend"), ...OFFERED.map((other) => choice(other, other === code, () => { setVoice(other); row.querySelector("[aria-pressed=true]").focus(); })));
}
// The buttons at the top change only the writing. The voice stays as it was.
function setLanguage(code) {
  helper = reads = code;
  if (plan) stopListening();
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = $("homeTitle").textContent = plan ? (plan.only ? p("dueNow")[plan.only] : p("daily")) : p("badLink");
  $("homeError").textContent = "";
  forgetReminders();
  if (!plan) return;
  $("homeList").replaceChildren(dailyList(plan.medicines, plan.only));
  $("homeTold").textContent = plan.inPerson.length ? p("told", plan.inPerson.join(", ")) : "";
  const open = plan.medicines.filter((m) => !m.days).map((m) => m.name);
  $("openEnded").textContent = open.length ? p("openEnded", open.join(", "), OPEN_ENDED) : "";
  drawDoctor();
  for (const label of document.querySelectorAll("#clocks span")) label.textContent = p("slots")[label.dataset.slot];
}
if (plan) {
  $("reminders").hidden = Boolean(plan.only) || !due.length;
  $("clocks").append(...due.map((slot) => {
    const label = make("label"), name = make("span"), input = make("input");
    name.dataset.slot = slot;
    Object.assign(input, { type: "time", name: slot, value: CLOCKS[slot], required: true });
    label.append(name, input);
    return label;
  }));
} else $("homeWork").hidden = true;
setLanguage(plan && OFFERED.includes(plan.reads) ? plan.reads : firstLanguage());
if (plan) setVoice(OFFERED.includes(plan.language) ? plan.language : reads);
if (plan?.doctor) {
  const facts = plan.medicines.map(({ name, amount, unit, times, food, days }) => ({ name, amount, unit, times, food, days }));
  meetDoctor(plan.doctor, { about: () => facts, quiet: stopListening, keep: true }).catch((error) => { $("homeError").textContent = explainFailure(error); });
}
addEventListener("hashchange", () => location.reload());
