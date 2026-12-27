// The voice helper: it asks what the doctor will want to know. The patient then checks one message and sends it.
"use strict";
const RATE = 16000;
// When somebody talks while the helper does. The sound comes in pieces of a tenth of a second.
const EARLY = { learn: 15, least: 0.03, times: 3, sure: 3, keep: 6 };
// The offer, under the microphone. Whoever knows what to ask never needs it.
function helperOffer() {
  if (!doctor.helper || !window.WebSocket || !window.AudioWorkletNode) return [];
  // One line until it is wanted. What it does, and who keeps the recording, stands right above and under its button.
  const box = make("details", "", "helperOffer");
  box.append(make("summary", p("helperAsk")), make("p", p("helperWhy")), button(p("helperStart"), "second", startHelper), make("p", p("helperKept"), "note"));
  return [box];
}
// The microphone's sound as the 16 000 numbers a second that the helper understands.
function smaller(sound, from) {
  const step = from / RATE, out = new Int16Array(Math.floor(sound.length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let k = a; k < b; k++) sum += sound[k];
    out[i] = Math.max(-1, Math.min(1, sum / (b - a))) * 32767;
  }
  return out;
}

async function startHelper() {
  wakePlayer();
  askVoice?.abort();
  dropRecording();
  const context = new AudioContext();  // phones allow sound only from a context made right after a tap
  context.resume();
  const title = make("h2", p("helperTitle")), orb = make("div", "", "orb"), status = make("p", p("helperWait"), "helperNow"), talk = make("ol", "", "helperTalk");
  const error = make("p", "", "error"), stop = button(p("helperStop"), "solid big", () => finish());
  error.id = "askError";
  error.setAttribute("role", "alert");
  title.tabIndex = -1;
  status.setAttribute("role", "status");
  orb.setAttribute("aria-hidden", "true");
  orb.innerHTML = MIC;
  stop.disabled = true;
  askBox.replaceChildren(title, error, orb, status, talk, stop, make("p", p("askUrgent"), "urgent"), ...calls(false));
  title.focus({ preventScroll: true });
  bring(title);

  let line = null, stream = null, clock = null, ends = 0, playing = [], playedUntil = 0, phase = "wait", over = false, story = null, muteUntil = 0;
  const speaking = () => context.currentTime < playedUntil + 0.25;
  const hush = () => { for (const sound of playing) sound.stop(); playedUntil = 0; };
  const say = (words) => { if (status.textContent !== words) status.textContent = words; };
  const quiet = () => { clearInterval(clock); stream?.getTracks().forEach((track) => track.stop()); stream = null; };
  const close = () => { over = true; quiet(); line?.close(); if (context.state !== "closed") context.close(); };
  // While this is set, the language cannot change, and leaving this screen ends the conversation.
  const me = (askRecorder = { drop: close, stop: close });
  const failed = (problem) => {
    if (over) return;
    close();
    if (askRecorder === me) askRecorder = null;
    drawAsk();
    $("askError").textContent = problem instanceof DOMException ? p("mic")[problem.name] ?? p("mic").other : explainFailure(problem);
    bring($("askError"));
  };
  function finish() {
    if (phase !== "talk") return;
    phase = "write";
    quiet();
    hush();
    if (line.readyState === 1) line.send("done");
    writing();
  }
  function writing() {
    phase = "write";
    quiet();
    orb.dataset.now = "write";
    orb.style.setProperty("--level", 0);
    stop.hidden = true;
    say(p("helperWrites"));
  }
  function play(bytes) {
    if (Date.now() < muteUntil) return;  // the rest of a sentence that the patient has cut short
    const numbers = new Int16Array(bytes), buffer = context.createBuffer(1, numbers.length, RATE), wave = buffer.getChannelData(0), sound = context.createBufferSource();
    numbers.forEach((n, i) => { wave[i] = n / 32768; });
    sound.buffer = buffer;
    sound.connect(context.destination);
    playedUntil = Math.max(playedUntil, context.currentTime + 0.12);
    sound.start(playedUntil);
    playedUntil += buffer.duration;
    playing.push(sound);
    sound.onended = () => { playing = playing.filter((other) => other !== sound); };
  }
  function add({ who, words, again }) {
    const last = talk.lastElementChild;
    // While somebody speaks, the same sentence comes again and again, each time longer.
    if (again) last.lastElementChild.textContent = words;
    else if (last?.dataset.who === who) last.append(" ", make("span", words));
    else {
      const li = make("li");
      li.dataset.who = who;
      li.lang = patient;
      li.append(make("b", p(who === "patient" ? "helperYou" : "helperIt")), make("span", words));
      talk.append(li);
    }
    talk.scrollTop = talk.scrollHeight;
  }
  try {
    if (!navigator.mediaDevices) throw new DOMException("", "NotSupportedError");
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (over) return quiet();
    await context.audioWorklet.addModule("/static/capture.js");
    if (over) return quiet();
  } catch (problem) { return failed(problem); }
  line = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/ask/helper`);
  line.binaryType = "arraybuffer";
  line.onopen = () => line.send(JSON.stringify({ to: doctor.to, language: patient }));
  line.onclose = () => { story ? story.done() : failed(new TypeError("the line broke")); };
  line.onmessage = ({ data }) => {
    if (over) return;
    if (typeof data !== "string") return void (phase === "talk" && play(data));
    const news = JSON.parse(data);
    if (news.code !== undefined) failed(Object.assign(new Error(news.error), { code: news.code }));
    else if (news.words) { if (news.who === "patient") muteUntil = 0; add(news); }
    else if (news.hush) { hush(); muteUntil = 0; }
    else if (news.writing) { if (phase === "talk") setTimeout(() => { if (phase === "talk") writing(); }, Math.max(0, playedUntil - context.currentTime) * 1000); }
    else if (news.clip) story?.clip(Uint8Array.from(atob(news.clip), (c) => c.charCodeAt(0)));
    else if (news.story) {
      story = toHear();
      // The helper finishes its last sentence before the page goes on.
      setTimeout(() => {
        if (over) return;
        quiet();
        if (askRecorder === me) askRecorder = { drop: close, stop: close };
        drawStory(news, story);
      }, phase === "talk" ? Math.max(0, playedUntil - context.currentTime) * 1000 : 0);
    } else if (news.ready) {
      phase = "talk";
      ends = Date.now() + news.seconds * 1000;
      stop.disabled = false;
      listen();
    }
  };
  function listen() {
    const ear = new AudioWorkletNode(context, "capture", { numberOfOutputs: 0 });
    context.createMediaStreamSource(stream).connect(ear);
    let echo = 0, turns = 0, early = 0, kept = [];
    ear.port.onmessage = ({ data }) => {
      if (over || phase !== "talk" || line.readyState !== 1) return;
      const sound = smaller(data, context.sampleRate), loud = Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
      let busy = speaking();
      // The helper must not hear itself from the loudspeaker, so its own turn reaches it as silence. But many people
      // answer before it has finished. They are much louder than what the phone lets through of the helper's voice,
      // which is measured while it says hello. Then it stops talking, and gets what they said from their first word.
      if (busy) {
        early = ++turns > EARLY.learn && loud > Math.max(EARLY.least, echo * EARLY.times) ? early + 1 : 0;
        if (!early) echo = Math.max(echo * 0.995, loud);
        kept = [...kept.slice(-EARLY.keep), sound];
        if (early >= EARLY.sure) { hush(); muteUntil = Date.now() + 4000; busy = false; }
      } else if (early) kept.push(sound);
      if (busy) line.send(new Int16Array(sound.length));
      else {
        for (const piece of early ? kept : [sound]) line.send(piece);
        [early, kept] = [0, []];
      }
      const level = Math.min(1, loud * 8);
      orb.style.setProperty("--level", busy ? 0 : level.toFixed(2));
    };
    clock = setInterval(() => {
      const left = Math.ceil((ends - Date.now()) / 1000), busy = speaking();
      orb.dataset.now = busy ? "speak" : "listen";
      say(left <= 15 && !busy ? p("secondsLeft", Math.max(0, left)) : p(busy ? "helperSpeaks" : "helperHears"));
      if (left <= 0) finish();
    }, 120);
  }
}
// The sound of the message, in pieces that may still be on their way.
function toHear() {
  const clips = [];
  let tell = () => {}, end;
  const all = new Promise((done) => { end = done; });
  return { clip(sound) { clips.push(sound); tell(sound); }, done: () => end(), async read(onClip) { clips.forEach(onClip); tell = onClip; await all; tell = () => {}; } };
}
// "Is this right?" Nothing has gone to the doctor yet.
function drawStory({ story, urgent, missed }, sound) {
  const title = make("h2", p("helperCheck"), "shown"), error = make("p", "", "error"), row = make("div", "", "speak told"), now = make("div", "", "now");
  error.id = "askError";
  error.setAttribute("role", "alert");
  title.tabIndex = -1;
  now.append(make("span"));
  row.append(now);
  const [typing] = speakOrType((fields) => { dropRecording(); return askSend("/api/ask", { to: doctor.to, language: patient, medicines: JSON.stringify(askAbout()), talked: true, ...(urgent && { urgent: true }), ...fields }); }, story);
  const text = typing.querySelector("textarea"), hear = button(p("listen"), "second hear", async () => {
    if (askVoice) return askVoice.abort();
    const mine = (askVoice = new AbortController());
    hear.textContent = p("gettingVoice");
    await playAsTheyCome(askPlayer, sound.read, mine.signal, () => { hear.textContent = p("stopVoice"); });
    if (askVoice === mine) askVoice = null;
    hear.textContent = p("listen");
  });
  typing.classList.add("story");
  typing.querySelector(".note").textContent = p("helperCheckWhy");
  typing.querySelector(".solid").className = urgent ? "second big" : "solid big";
  text.lang = patient;
  text.addEventListener("input", () => { askVoice?.abort(); hear.hidden = true; });  // the voice would still say the old words
  const [row112, called] = calls(false);
  if (urgent) row112.firstChild.className = "solid big";  // the one thing to do now
  // The helper asked something and heard no answer. Without this line, the patient would think that the doctor knows it.
  const open = missed ? [make("p", p("helperMissed", missed), "missed")] : [];
  const danger = urgent ? [make("p", p("helperUrgent"), "error danger"), row112, called] : [];
  askBox.replaceChildren(...danger, title, error, ...open, typing, row, hear, button(p("helperAgain"), "plain", startHelper), ...(urgent ? [] : [make("p", p("askUrgent"), "urgent"), row112, called]));
  grow(text);
  title.focus({ preventScroll: true });
  bring(danger[0] ?? title);
  hear.click();
}
