// Checking a language by ear, one sentence at a time. Test mode only.
"use strict";
const SETS = { voice: "What the patient hears", screen: "Words on the screens" };
const player = new Audio();
let language = "te", set = "voice", queue = [], total = 0, tally = { right: 0, wrong: 0 }, turn = 0;

// An answer is about one pair, so a sentence is asked again when its wording or its English changes.
const key = (line) => `${line.english}\n${line.text}`;

// Every phrase in words.js, with sample values where a phrase needs them. Codes and file errors come last.
function phrases(code) {
  const samples = { days: [5], badKind: ["DOCX"], badSize: [14], leftOut: [3], compare: [1, 3], yourself: [1, 3], count: [1, 3], secondsLeft: [5], readingLong: [15], youSaid: ["…"], told: ["Paracetamol"], openEnded: ["Paracetamol", 30] };
  const partly = { stillUnclear: (words) => [words.parts.times], secondTry: (words) => [words.parts.times] };
  const flat = (value, words, key) => typeof value === "function" ? [value(...(partly[key]?.(words) ?? samples[key] ?? [2]))]
    : typeof value === "object" ? Object.entries(value).flatMap(([k, v]) => flat(v, words, k)) : [value];
  const keys = Object.keys(WORDS.en).filter((key) => !["language", "title", "errors", "mic", "byMachine", "byMachineNote"].includes(key));
  const lines = (words) => keys.flatMap((key) => flat(words[key], words, key));
  const english = lines(WORDS.en), other = lines(WORDS[code]);
  return english.map((text, i) => ({ english: text, text: other[i] })).filter((line) => /\p{L}/u.test(line.text));
}
async function load() {
  const mine = ++turn;
  player.pause();
  buttons();
  const body = await (await fetch(`/api/listening/${language}`)).json();
  if (mine !== turn) return;
  const all = [...new Map((set === "voice" ? body.lines : phrases(language)).map((line) => [line.text, line])).values()];
  queue = all.filter((line) => !body.marks[key(line)]);
  total = all.length;
  tally = { right: 0, wrong: 0 };
  for (const line of all) if (body.marks[key(line)]) tally[body.marks[key(line)]]++;
  card();
}
function buttons() {
  $("languages").replaceChildren(...Object.keys(WORDS).filter((code) => code !== "en").map((code) => {
    const b = choice(code, code === language, () => { language = code; load(); });
    b.textContent = { hi: "Hindi", te: "Telugu", ta: "Tamil" }[code] ?? code;
    return b;
  }));
  $("sets").replaceChildren(...Object.entries(SETS).map(([key, name]) => {
    const b = make("button", name, "language");
    b.setAttribute("aria-pressed", key === set);
    b.onclick = () => { set = key; load(); };
    return b;
  }));
}
function card() {
  const line = queue[0];
  $("card").hidden = !line;
  $("finished").hidden = Boolean(line);
  $("why").hidden = true;
  $("remark").value = $("problem").textContent = "";
  if (!line) { $("finished").textContent = `All ${total} checked: ${tally.right} right, ${tally.wrong} wrong. Your answers are saved.`; return; }
  $("place").textContent = `${total - queue.length + 1} of ${total}`;
  $("meaning").textContent = line.english;
  $("text").textContent = line.text;
  $("text").lang = language;
}
async function play() {
  const line = queue[0], mine = turn;
  $("problem").textContent = "";
  $("play").disabled = true;
  $("play").textContent = "Getting the voice…";
  try {
    line.clips ??= (await (await post("/api/listening/say", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language, text: line.text }) })).json()).clips;
    if (line !== queue[0] || mine !== turn) return;
    for (const clip of line.clips) {
      player.src = `data:audio/mpeg;base64,${clip}`;
      await new Promise((over) => { player.onended = player.onpause = player.onerror = over; player.play().catch(over); });
      if (line !== queue[0]) return;
    }
  } catch (error) { $("problem").textContent = explainFailure(error); }
  finally { $("play").disabled = false; $("play").textContent = line === queue[0] ? "Play again" : "Play"; }
}
async function mark(verdict, note = "") {
  const { english, text } = queue[0];
  try { await post("/api/listening/mark", { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language, english, text, verdict, note }) }); }
  catch (error) { return void ($("problem").textContent = explainFailure(error)); }
  tally[verdict]++;
  queue.shift();
  next();
}
function next() { player.pause(); card(); $("play").textContent = "Play"; if (queue[0]) play(); }
$("play").onclick = play;
$("right").onclick = () => mark("right");
$("wrong").onclick = () => { $("why").hidden = false; $("remark").focus(); };
$("why").onsubmit = (event) => { event.preventDefault(); mark("wrong", $("remark").value.trim()); };
$("skip").onclick = () => { queue.push(queue.shift()); next(); };
load();
