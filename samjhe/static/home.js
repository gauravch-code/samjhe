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
  const mine = (hearing = new AbortController()), clips = [];
  let wake = () => {}, done = false, failure = null;
  $("homeError").textContent = "";
  $("listen").textContent = p("gettingVoice");
  player.play().catch(() => {});  // lets phones play what arrives after this tap
  fetchNote({ ...plan, language: patient }, (clip) => { clips.push(clip); wake(); }, mine.signal)
    .catch((error) => { failure = error; }).finally(() => { done = true; wake(); });
  for (let i = 0; hearing === mine; ) {
    if (i < clips.length) {
      const url = URL.createObjectURL(new Blob([clips[i++]], { type: "audio/mpeg" }));
      $("listen").textContent = p("stopVoice");
      await new Promise((over) => {
        player.onended = player.onerror = over;
        mine.signal.addEventListener("abort", over);
        player.src = url;
        player.play().catch(over);
      });
      URL.revokeObjectURL(url);
    } else if (done) break;
    else await new Promise((go) => { wake = go; mine.signal.addEventListener("abort", go); });
  }
  if (hearing !== mine) return;
  if (failure) $("homeError").textContent = explainFailure(failure);
  stopListening();
};

/* ---------- Reminders ---------- */
const due = plan ? TIMES.filter((slot) => plan.medicines.some((m) => m.times.includes(slot))) : [];
$("addCalendar").onclick = () => {
  const clocks = Object.fromEntries([...document.querySelectorAll("#clocks input")].map((input) => [input.name, input.value]));
  if (Object.values(clocks).some((clock) => !clock)) return void ($("homeDone").textContent = p("needTime"));
  const now = new Date();
  const events = due.flatMap((slot) => stretches(plan.medicines, slot).map(({ from, count, medicines }) => {
    // Each reminder opens a page that says only this dose, with the same voice and writing.
    const url = `${location.origin}/home${packLink({ language: patient, reads, medicines, only: slot })}`;
    const lines = medicines.map((m) => `${m.name}: ${describe({ ...m, days: null }, p, false)}`);
    return { start: firstTime(clocks[slot], from, now), count, title: p("dueNow")[slot], text: [...lines, "", p("tapToHear"), url].join("\n"), url };
  }));
  const link = make("a");
  link.href = URL.createObjectURL(new Blob([calendarFile(events, now)], { type: "text/calendar" }));
  link.download = "medicines.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  $("homeDone").textContent = p("calendarAdded");
};
$("sendPage").onclick = async () => {
  const url = `${location.origin}/home${packLink({ ...plan, language: patient, reads })}`;
  if (navigator.share) return void navigator.share({ title: p("daily"), url }).catch(() => {});
  await navigator.clipboard.writeText(url);
  $("homeDone").textContent = p("linkCopied");
};

/* ---------- The page ---------- */
function setVoice(code) {
  patient = code;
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
  $("homeDone").textContent = $("homeError").textContent = "";
  if (!plan) return;
  $("homeList").replaceChildren(dailyList(plan.medicines, plan.only));
  $("homeTold").textContent = plan.inPerson.length ? p("told", plan.inPerson.join(", ")) : "";
  const open = plan.medicines.filter((m) => !m.days).map((m) => m.name);
  $("openEnded").textContent = open.length ? p("openEnded", open.join(", "), OPEN_ENDED) : "";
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
addEventListener("hashchange", () => location.reload());
