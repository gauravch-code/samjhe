// The link a patient takes home, and the reminders their own calendar can keep.
// Everything is inside the link or the file. This app stores none of it.
"use strict";
const TIMES = ["morning", "afternoon", "evening", "night"];
const KINDS = ["tablet", "capsule", "ml", "drop"], MEALS = [null, "before", "after", "with"];
const OPEN_ENDED = 30;  // days of reminders when the paper gives no number of days

/* ---------- The link ---------- */
// The part after # stays in the browser: it is not sent to any server when the page opens.
function packLink({ language, reads = language, medicines, inPerson = [], only = null, doctor = "" }) {
  const m = medicines.map((x) => [x.name, x.amount, KINDS.indexOf(x.unit), x.times.map((slot) => TIMES.indexOf(slot)), MEALS.indexOf(x.food ?? null), x.days ?? 0]);
  const bytes = new TextEncoder().encode(JSON.stringify({ l: language, r: reads, m, p: inPerson, o: TIMES.indexOf(only), ...(doctor && { d: doctor }) }));
  return "#" + btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
// Gives null for a link that is cut short or changed into something that makes no sense.
function openLink(hash) {
  try {
    const bytes = Uint8Array.from(atob(hash.slice(1).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const { l, r = l, m, p, o, d = "" } = JSON.parse(new TextDecoder().decode(bytes));
    const name = (text) => { if (typeof text !== "string" || !text.trim() || text.length > 120) throw 0; return text; };
    const pick = (list, i) => { if (!(i in list)) throw 0; return list[i]; };
    const medicines = m.map(([title, amount, unit, times, food, days]) => {
      if (!(amount > 0 && amount <= 100) || !times.length || !(Number.isInteger(days) && days >= 0 && days <= 365)) throw 0;
      return { name: name(title), amount, unit: pick(KINDS, unit), times: times.map((i) => pick(TIMES, i)), food: pick(MEALS, food), days: days || null };
    });
    if (typeof d !== "string" || !/^[\w.-]{0,2000}$/.test(d)) throw 0;
    if (medicines.length > 30 || p.length > 30 || !(medicines.length + p.length)) throw 0;
    return { language: String(l), reads: String(r), medicines, inPerson: p.map(name), only: o < 0 ? null : pick(TIMES, o), doctor: d };
  } catch { return null; }
}

/* ---------- Reminders ---------- */
// One time of day, cut wherever a medicine's days run out, so that no reminder names a finished medicine.
function stretches(medicines, slot) {
  const due = medicines.filter((m) => m.times.includes(slot)), last = (m) => m.days ?? OPEN_ENDED;
  const ends = [...new Set(due.map(last))].sort((a, b) => a - b);
  return ends.map((end, i) => { const from = ends[i - 1] ?? 0; return { from, count: end - from, medicines: due.filter((m) => last(m) > from) }; });
}
// The first dose is the next time the clock shows this time. Later stretches count from there.
function firstTime(clock, from, now = new Date()) {
  const [hours, minutes] = clock.split(":").map(Number), at = new Date(now);
  at.setHours(hours, minutes, 0, 0);
  if (at <= now) at.setDate(at.getDate() + 1);
  at.setDate(at.getDate() + from);
  return at;
}
function calendarFile(events, made = new Date()) {
  const when = (date) => date.toISOString().replace(/[-:]|\.\d+/g, "");
  const safe = (text) => text.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const size = (text) => new TextEncoder().encode(text).length;
  // Calendar files allow 75 bytes a line, and one Indian letter can take 3.
  const fold = (line) => {
    const lines = [""];
    for (const letter of line) { if (size(lines.at(-1) + letter) > 74) lines.push(""); lines[lines.length - 1] += letter; }
    return lines.join("\r\n ");
  };
  const rows = events.flatMap((e, i) => [
    "BEGIN:VEVENT", `UID:${made.getTime()}-${i}-${Math.random().toString(36).slice(2)}@samjhe`, `DTSTAMP:${when(made)}`,
    `DTSTART:${when(e.start)}`, "DURATION:PT10M", `RRULE:FREQ=DAILY;COUNT=${e.count}`,
    `SUMMARY:${safe(e.title)}`, `DESCRIPTION:${safe(e.text)}`, `URL:${e.url}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${safe(e.title)}`, "TRIGGER:PT0S", "END:VALARM", "END:VEVENT"]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Samjhe//Reminders//EN", "CALSCALE:GREGORIAN", ...rows, "END:VCALENDAR", ""].map(fold).join("\r\n");
}

// Android cannot open a calendar file, so there each reminder is a link that fills in Google Calendar.
function googleLink({ start, count, title, text }) {
  const two = (n) => String(n).padStart(2, "0");
  const when = (d) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
  const parts = { action: "TEMPLATE", text: title, details: text, dates: `${when(start)}/${when(new Date(start.getTime() + 600_000))}`, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone, recur: `RRULE:FREQ=DAILY;COUNT=${count}` };
  return `https://calendar.google.com/calendar/render?${new URLSearchParams(parts)}`;
}
