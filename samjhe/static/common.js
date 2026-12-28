// Small pieces that every page uses.
"use strict";
// Inside the page that shows both sides, the pages do not repeat its header.
if (window !== window.top) document.documentElement.classList.add("framed");
const $ = (id) => document.getElementById(id);
function make(tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}
function button(label, cls, act) { const b = make("button", label, cls); b.type = "button"; b.onclick = act; return b; }
// While a page gets its first news: what it is waiting for, and another try when that did not work.
// Nothing is shown for the first moment, so that a quick page does not flicker.
function opening(what, again) {
  const box = make("div", "", "opening"), text = make("p"), retry = button("", "solid", () => { api.wait(); again(); });
  let timer = null, late = null, redo = () => {};  // `redo` says it again after a change of language
  text.setAttribute("role", "status");
  box.append(text, retry);
  const say = (words, failed) => {
    redo = () => say(words, failed);
    box.hidden = false;
    box.classList.toggle("failed", failed);
    if (text.textContent !== words()) text.textContent = words();  // the same news is not read out twice
    retry.textContent = t("tryAgain");
    retry.hidden = !failed;
  };
  $("languages").addEventListener("click", () => { if (!box.hidden) redo(); });
  const stop = () => { clearTimeout(timer); clearTimeout(late); };
  const api = {
    wait() { stop(); box.hidden = true; timer = setTimeout(() => say(() => t(what), false), 350); late = setTimeout(() => say(() => t("openingSlow"), false), 9000); },
    failed(error) { stop(); say(() => explainFailure(error), true); },
    done() { stop(); box.remove(); },
  };
  document.querySelector("main").prepend(box);
  api.wait();
  return api;
}
// A long list shows its first few, and more on request.
function fewer(list, size, more) {
  const left = list.length - size.now;
  more.hidden = left <= 0;
  more.textContent = t("showMore", left);
  return list.slice(0, size.now);
}
const json = (body) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
// Phones offer their own list of apps. Elsewhere the link is copied, and `done` says so.
async function sendLink(url, title, done) {
  if (navigator.share) return void navigator.share({ title, url }).catch(() => {});  // closing the menu is not a problem
  try { await navigator.clipboard.writeText(url); done.textContent = t("linkCopied"); }
  catch { done.textContent = url; }
}
// A field for typing is as tall as its words, so nobody has to scroll inside it.
function grow(field) {
  field.style.height = "auto";
  if (field.scrollHeight) field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
}
for (const event of ["input", "focusin", "toggle"]) document.addEventListener(event, ({ target }) => { for (const field of target.tagName === "TEXTAREA" ? [target] : event === "toggle" ? target.querySelectorAll("textarea") : []) grow(field); }, true);
// Pages fade into each other, but not into the demo: its screens arrive during the fade, and that can crash Safari's
// engine. try.html has no fade either, for browsers that do not say here where the visitor is going.
addEventListener("pageswap", ({ viewTransition: fade, activation }) => {
  if (!fade || new URL(activation?.entry?.url ?? location.href).pathname !== "/try") return;
  fade.ready.catch(() => {});  // ended on purpose, so this is no error
  fade.skipTransition();
});
// Where the part of the window that can be seen ends: on a phone the menu lies over the lowest part.
function lowest() {
  const menu = document.querySelector(".pages");
  return innerHeight - (menu && getComputedStyle(menu).position === "fixed" && menu.getBoundingClientRect().top > innerHeight / 2 ? menu.offsetHeight : 0);
}
// Something new to read or press has to be on the screen. In the demo the page around this one does the scrolling.
function bring(el) {
  if (window === window.top) el.scrollIntoView({ block: el.offsetHeight < lowest() - 28 ? "nearest" : "start" });
  else setTimeout(() => { if (el.isConnected) parent.bringTo?.(frameElement, el); }, 60);
}
// Inside the demo a page is as tall as its words, so the middle of it may be out of sight. A box opens where the visitor looks.
function openBox(box) {
  box.showModal();
  if (window === window.top || !parent.inView) return;
  const [top, bottom] = parent.inView(frameElement), room = bottom - top - 24;
  Object.assign(box.style, { margin: "0 auto", maxHeight: `${room}px`, top: `${top + 12 + Math.max(0, (room - box.offsetHeight) / 2)}px` });
}
// How long ago, in the language of the page.
function ago(minutes, say = helper) {
  const words = new Intl.RelativeTimeFormat(say, { numeric: "auto" });
  if (minutes < 1) return WORDS[say].justNow;
  if (minutes < 60) return words.format(-minutes, "minute");
  return minutes < 1440 ? words.format(-Math.floor(minutes / 60), "hour") : words.format(-Math.floor(minutes / 1440), "day");
}
// A practice doctor has no name, so that nobody mistakes them for a real one.
const nameOf = (who, say = t) => (who.practice ? say(who.second ? "practiceSecond" : "practiceName") : who.name);
const nameInside = (who, say = t) => (who.practice ? say(who.second ? "practiceSecondInside" : "practiceInside") : who.name);
// The names and notes of the made-up patients of a demo, in the language of the page. What a clinic wrote itself stays as it is.
const inDemo = (text, practice, say = t) => (practice && say("madeUp")[WORDS.en.madeUp.indexOf(text)]) || text;
// The example answers of a demo exist in every language, so whoever changes the language in the middle can still read them.
function inExample(text, practice, to) {
  if (!practice || PATIENTS_ONLY.has(to)) return "";
  const which = ["docExample", "docExampleShort", "docExampleUrgent"].find((key) => Object.keys(WORDS).some((code) => WORDS[code][key] === text));
  return which ? WORDS[to][which] : "";
}
const doctorIs = (who, say = t) => (who.practice ? say("notReal") : [say("specialties")[who.specialty], say("registration", who.registration)].filter(Boolean).join(", "));
// A list of every kind of doctor, in the language of the page.
function fillSpecialties(select, chosen = "") {
  const first = Object.assign(make("option", t("joinChoose")), { value: "", disabled: true });
  const kinds = Object.entries(t("specialties")).map(([code, name]) => Object.assign(make("option", name), { value: code }));
  const [general, ...others] = kinds;
  select.replaceChildren(first, general, ...others.sort((a, b) => a.textContent.localeCompare(b.textContent, helper)));
  select.value = chosen;
}
// Calls the number with one tap. A practice clinic never calls anyone: `told` says so instead.
function callButton(number, label, cls, practice, told) {
  if (practice) return button(label, cls, told);
  const link = make("a", label, cls);
  link.href = `tel:${number.replace(/[^+\d]/g, "")}`;
  return link;
}
// iPhones play a sound that arrives later only from a player that a tap has started before.
const SILENCE = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";
const amountText = (n) => (n === 0.5 ? "½" : n % 1 === 0.5 ? `${Math.floor(n)}½` : String(n));
function describe(m, say, withTimes = true) {
  const unit = say("units")[m.unit][m.amount > 1 ? 1 : 0];
  const times = withTimes && m.times.map((slot) => say("slots")[slot].toLowerCase()).join(", ");
  return [`${amountText(m.amount)} ${unit}`, times, m.food && say("foods")[m.food].replace(" ", "\u00a0"), m.days && say("days", m.days).replace(" ", "\u00a0")].filter(Boolean).join("; ");
}
// Only a language that somebody chose is remembered, not one that the page guessed.
function rememberLanguage(code) { try { localStorage.setItem("language", code); } catch { /* the choice still works for now */ } }
// A patient's language has only the errors a patient can meet. For any other one, it says that something went wrong.
const translated = (code, message) => t("errors")[code] ?? (PATIENTS_ONLY.has(helper) ? t("unknown") : message);
function explainFailure(error) {
  if (!navigator.onLine) return t("offline");
  if (error instanceof TypeError || error instanceof SyntaxError) return t("lost");
  return translated(error.code, error.message);
}
const ONLY_LOOKS = /\/(inbox|calls|open|draft|report|record|hear|doctor)$/;
async function post(url, options, signal) {
  const response = await fetch(url, { method: "POST", signal, ...options });
  if (response.ok) {
    if (window !== window.top && !ONLY_LOOKS.test(url)) parent.catchUp?.(window);  // in the demo, the other screens know at once
    return response;
  }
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

// Eleven languages as buttons would fill the screen of a phone, so here they are one list to choose from.
function languageList(codes, chosen, act, named = (code) => WORDS[code].language) {
  const list = make("select", "", "languageList");
  for (const code of codes) {
    const option = new Option(named(code), code, false, code === chosen);
    option.lang = code;
    list.append(option);
  }
  list.onchange = () => act(list.value);
  return list;
}

// "తెలుగు (Telugu)": whoever reads this may not know the letters of the other language.
const inBoth = (code) => {
  const [own, theirs] = [WORDS[code].language, new Intl.DisplayNames([reads], { type: "language" }).of(code)];
  return own === theirs ? own : `${own} (${theirs})`;
};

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
function fetchNote({ language, medicines, inPerson = [], only = null }, onClip, signal) {
  const body = JSON.stringify({ medicines: medicines.map(({ name, amount, unit, times, food, days }) => ({ name, amount, unit, times, food, days })), in_person: inPerson, only });
  return fetchClips(`/api/note?language=${language}`, { headers: { "Content-Type": "application/json" }, body }, onClip, signal);
}
async function fetchClips(url, options, onClip, signal) {
  const response = await post(url, options, signal);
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
// Plays each piece as it arrives. Must be called right after a tap, or phones refuse. Gives back the error, if any.
async function playAsTheyCome(player, fetching, signal, onStart) {
  const clips = [];
  let wake = () => {}, done = false, failure = null;
  player.play().catch(() => {});  // lets phones play what arrives after this tap
  fetching((clip) => { clips.push(clip); wake(); }).catch((error) => { failure = error; }).finally(() => { done = true; wake(); });
  signal.addEventListener("abort", () => player.pause());
  for (let i = 0; !signal.aborted; ) {
    if (i < clips.length) {
      const url = URL.createObjectURL(new Blob([clips[i++]], { type: "audio/mpeg" }));
      onStart();
      await new Promise((over) => {
        player.onended = player.onerror = over;
        signal.addEventListener("abort", over);
        player.src = url;
        player.play().catch(over);
      });
      URL.revokeObjectURL(url);
    } else if (done) break;
    else await new Promise((go) => { wake = go; signal.addEventListener("abort", go); });
  }
  return failure;
}

/* ---------- Microphone ---------- */
// A recording as plain sound, which is the only kind that every phone's recording can be turned into.
async function plainSound(audio) {
  const context = new AudioContext(), rate = 24000;
  const sound = await context.decodeAudioData(await audio.arrayBuffer()).finally(() => context.close());
  const quiet = new OfflineAudioContext(1, Math.ceil(sound.duration * rate), rate), from = quiet.createBufferSource();
  from.buffer = sound;
  from.connect(quiet.destination);
  from.start();
  const wave = (await quiet.startRendering()).getChannelData(0), file = new DataView(new ArrayBuffer(44 + wave.length * 2));
  const write = (at, text) => [...text].forEach((c, i) => file.setUint8(at + i, c.charCodeAt(0)));
  write(0, "RIFF"); file.setUint32(4, 36 + wave.length * 2, true); write(8, "WAVEfmt "); file.setUint32(16, 16, true);
  file.setUint16(20, 1, true); file.setUint16(22, 1, true); file.setUint32(24, rate, true); file.setUint32(28, rate * 2, true);
  file.setUint16(32, 2, true); file.setUint16(34, 16, true); write(36, "data"); file.setUint32(40, wave.length * 2, true);
  wave.forEach((v, i) => file.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true));
  return new Blob([file], { type: "audio/wav" });
}
const MAX_SECONDS = 25, TOO_QUIET = 0.02;
// Records until stop(), or until the time is up, and then says that it was the time. drop() throws the sound away.
// A recording without any voice is never handed on: out of silence, the speech model writes "yes".
async function openMic({ wanted, hear, done, nothing }) {
  if (!navigator.mediaDevices || !window.MediaRecorder) throw new DOMException("", "NotSupportedError");
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((track) => track.stop());
  if (!wanted()) return void release();
  const chunks = [], began = Date.now(), me = new MediaRecorder(stream);
  const context = new AudioContext(), meter = context.createAnalyser(), wave = new Float32Array(meter.fftSize);
  context.createMediaStreamSource(stream).connect(meter);
  let loudest = 0, dropped = false, full = false, looks = 0;
  const timer = setInterval(() => {
    meter.getFloatTimeDomainData(wave);
    const level = Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 8), seconds = (Date.now() - began) / 1000;
    loudest = Math.max(loudest, level);
    if (context.state === "running") looks++;  // on some phones the meter sleeps, and then it cannot say that nobody spoke
    hear(level, seconds, loudest);
    if (seconds >= MAX_SECONDS) { full = true; stop(); }
  }, 90);
  const stop = () => { if (me.state === "recording") me.stop(); };
  me.ondataavailable = (event) => chunks.push(event.data);
  me.onstop = () => {
    clearInterval(timer);
    release();
    context.close();
    if (dropped) return;
    if (looks > 2 && loudest < TOO_QUIET) nothing(); else done(new Blob(chunks, { type: me.mimeType || "audio/webm" }), Math.min(60, (Date.now() - began) / 1000), full);
  };
  me.start();
  return { stop, drop: () => { dropped = true; stop(); } };
}
