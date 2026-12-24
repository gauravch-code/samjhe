// Small pieces that every page uses.
"use strict";
const $ = (id) => document.getElementById(id);
function make(tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
const amountText = (n) => (n === 0.5 ? "½" : n % 1 === 0.5 ? `${Math.floor(n)}½` : String(n));
function describe(m, say, withTimes = true) {
  const unit = say("units")[m.unit][m.amount > 1 ? 1 : 0];
  const times = withTimes && m.times.map((slot) => say("slots")[slot].toLowerCase()).join(", ");
  return [`${amountText(m.amount)} ${unit}`, times, m.food && say("foods")[m.food].replace(" ", "\u00a0"), m.days && say("days", m.days).replace(" ", "\u00a0")].filter(Boolean).join("; ");
}
const translated = (code, message) => t("errors")[code] ?? message;
function explainFailure(error) {
  if (!navigator.onLine) return t("offline");
  if (error instanceof TypeError || error instanceof SyntaxError) return t("lost");
  return translated(error.code, error.message);
}
async function post(url, options, signal) {
  const response = await fetch(url, { method: "POST", signal, ...options });
  if (response.ok) return response;
  const body = await response.json();
  throw Object.assign(new Error(body.error || t("unknown")), { code: body.code });
}

function choice(code, chosen, act) {
  const b = make("button", WORDS[code].language, "language");
  b.type = "button";
  b.lang = code;
  b.setAttribute("aria-pressed", chosen);
  b.onclick = act;
  return b;
}

// What to take at each time of day, in the patient's language.
function dailyList(medicines, only = null) {
  const table = make("div", "", "times");
  for (const [slot, name] of Object.entries(p("slots"))) {
    const due = medicines.filter((m) => m.times.includes(slot));
    if (!due.length || (only && slot !== only)) continue;
    const row = make("div"), list = make("ul");
    for (const m of due) {
      const li = make("li");
      li.append(make("b", m.name), make("span", describe(only ? { ...m, days: null } : m, p, false)));
      list.append(li);
    }
    const title = make("h3");
    title.append(timePicture(slot), name);
    row.append(title, list);
    table.append(row);
  }
  return table;
}

// The spoken message as MP3 pieces, each handed over as soon as it arrives.
async function fetchNote({ language, medicines, inPerson = [], only = null }, onClip, signal) {
  const body = JSON.stringify({ medicines: medicines.map(({ name, amount, unit, times, food, days }) => ({ name, amount, unit, times, food, days })), in_person: inPerson, only });
  const response = await post(`/api/note?language=${language}`, { headers: { "Content-Type": "application/json" }, body }, signal);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let clips = 0;
  for (let rest = ""; ; ) {
    const { value, done } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = lines.pop();
    for (const line of lines) {
      const item = JSON.parse(line);
      // Half a message could leave out a medicine, so any failure stops it.
      if (item.voice_error) throw Object.assign(new Error(item.voice_error), { code: item.code });
      if (item.clip) { clips++; onClip(Uint8Array.from(atob(item.clip), (c) => c.charCodeAt(0))); }
    }
    if (done) break;
  }
  if (!clips) throw new TypeError("no sound");
}
