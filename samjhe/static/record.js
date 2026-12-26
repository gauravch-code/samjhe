// The patient's record on the doctor's page: every step with its time and who did it, newest first.
// Lines are only ever added. A doctor who helps does not see it, but can leave a note for the patient's own doctor.
"use strict";
const LINES = 30;  // shown at first, and added with each press on "Show more"

function drawRecord(card) {
  const q = card.q, box = make("details", "", "record"), list = make("div", "", "lines"), more = button("", "second", () => { card.lines += LINES; fill(); });
  const fill = () => { if (card.events) list.replaceChildren(...drawEvents(card)); more.hidden = !card.events || card.events.length <= card.lines; more.textContent = more.hidden ? "" : t("showMore", card.events.length - card.lines); };
  card.lines ??= LINES;
  box.append(make("summary", t(q.of ? "noteFor" : "recordTitle")));
  if (!q.of || q.state !== "understood") box.append(drawNote(card)); else return make("div");  // the helper's part is done
  if (!q.of) box.append(list, more);
  const load = async () => {
    try {
      const news = await (await post("/api/doctor/record", json({ doctor: pass, patient: q.patient.id }))).json();
      card.events = [...news.events, { what: "added", at: news.added, to: [], shown: {} }];
      fill();
    } catch (error) { if (!card.events) list.replaceChildren(make("p", explainFailure(error), "error")); }
  };
  box.ontoggle = () => { card.recordOpen = box.open; if (box.open && !q.of) load(); };
  fill();
  box.open = Boolean(card.recordOpen);
  return box;
}
function drawNote(card) {
  const form = make("form", "", "typing"), text = make("textarea"), add = make("button", t("noteSave"), "second"), error = make("p", "", "error");
  Object.assign(text, { rows: 1, maxLength: 600, value: card.note ?? "", placeholder: t("noteHint") });
  text.setAttribute("aria-label", t("noteLabel"));
  text.oninput = () => { card.note = text.value; card.noted = false; error.textContent = ""; };
  if (card.noted) { error.className = "note"; error.textContent = t("clinicNumberSaved"); }
  error.setAttribute("role", "alert");
  if (!card.q.of) form.append(make("b", t("noteLabel")));  // for a helping doctor the line above says it already
  form.append(text, make("p", t("noteWhy"), "note"), add, error);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!text.value.trim()) return text.focus();
    add.disabled = true;
    try {
      await post("/api/doctor/note", json({ doctor: pass, question: card.q.id, language: helper, text: text.value }));
      text.value = card.note = "";
      card.noted = true;
      text.blur();
      drawCard(card);
    } catch (problem) { error.className = "error"; error.textContent = explainFailure(problem); }
    add.disabled = false;
  };
  return form;
}
// One heading for each day, and under it the lines of that day.
function drawEvents(card) {
  const day = new Intl.DateTimeFormat(helper, { weekday: "long", day: "numeric", month: "long" }), time = new Intl.DateTimeFormat(helper, { hour: "numeric", minute: "2-digit" });
  const parts = [];
  let today = "", list = null;
  for (const event of card.events.slice(0, card.lines)) {
    const at = new Date(event.at * 1000), date = day.format(at);
    if (date !== today) { today = date; list = make("ol"); parts.push(make("h3", date), list); }
    const li = make("li"), when = make("time", time.format(at)), what = make("div");
    when.dateTime = at.toISOString();
    what.append(make("b", titleOf(event)));
    if (event.by) what.append(make("span", event.by.practice ? nameOf(event.by) : `${event.by.name}, ${t("registration", event.by.registration)}`, "who"));
    if (event.text) what.append(...wordsOf(event, card.q.language));
    li.append(when, what);
    list.append(li);
  }
  return parts;
}
function titleOf({ what, to }) {
  if (what === "added") return t("recordAdded");
  const names = t("record");
  return to.length ? to.map((who) => names[`${what}_${who}`]).join(". ") : names[what];
}
// First in a language that a doctor reads, and under it the exact words that were said or heard.
function wordsOf({ text, shown, language }) {
  const mine = shown[helper] ? helper : Object.keys(shown)[0], main = make("p", mine ? shown[mine] : text);
  main.lang = mine ?? language;
  if (!mine || shown[mine] === text) return [main];
  const exact = make("p", text, "exact");
  exact.lang = language;
  return [main, exact];
}
