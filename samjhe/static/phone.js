// This device: whose page it opens, and the alerts it gets.
"use strict";
const canAlert = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isApp = document.documentElement.classList.contains("app");  // opened from its icon. See look.js.
const kept = (key) => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
function keep(key, pass) {
  try { if (pass) localStorage.setItem(key, pass); else localStorage.removeItem(key); } catch { /* storage can be blocked */ }
  dispatchEvent(new Event("kept"));
}

// The language a patient chose to speak and hear. Two patients can share one phone, so it is kept for each link,
// under the link's last letters only: those open nothing.
const voiceKey = (pass) => `voice-${pass.slice(-8)}`;
const speakerKey = (pass) => `speaker-${pass.slice(-8)}`;  // a woman's or a man's voice, if they chose one

// The private link this page was opened with, or the one kept on this device. A tapped alert gives only the
// question's number, never the link.
let wanted = location.hash.startsWith("#q=") ? location.hash.slice(3) : "";
function ownLink(key) {
  // Two patients can share one phone. Then the alert opens the page of the one who asked.
  const pass = location.hash.includes(".") ? location.hash.slice(1) : (wanted && kept(`question-${wanted}`)) || kept(key);
  if (pass) history.replaceState(null, "", `#${pass}`);
  return pass;
}

// Forgets whose page this is, and stops the alerts for it.
async function forgetPage(key, pass) {
  const alerted = canAlert && kept(`alerts-${key}`) === pass;
  keep(voiceKey(pass), "");
  keep(speakerKey(pass), "");
  try { for (const name of Object.keys(localStorage)) if (localStorage.getItem(name) === pass) keep(name, ""); } catch { /* storage can be blocked */ }
  if (!alerted) return;
  try {
    const address = await (await navigator.serviceWorker.getRegistration(`/${key}`))?.pushManager.getSubscription();
    if (!address) return;
    await address.unsubscribe();
    await post("/api/alerts/off", json({ link: pass, endpoint: address.endpoint }));
  } catch { /* the phone no longer listens, and that is what counts */ }
}

const lettersOf = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

// Alerts for one page. Each page has its own, so that one device can get them for more than one.
// `key` is the page's name: doctor, clinic or ask. `words` are for: ask, why, on.
function alertsFor(key, pass, words, say = t) {
  let address = null;  // where alerts for this page reach this device, once they are on
  const b = $("alertsButton"), text = $("alertsText");
  function draw(problem = "") {
    b.hidden = !canAlert;
    b.disabled = false;
    b.textContent = say(address ? "alertsOff" : words.ask);
    b.className = address ? "second" : words.cls ?? "solid";
    const state = !canAlert ? (isApple && !isApp ? "alertsIphone" : "alertsNo") : address ? words.on : words.why;
    text.textContent = problem || (state ? say(state) : "");
    text.className = problem ? "error" : "";
    // Until alerts are on, they are offered on the page itself. After that they are one of the settings.
    const block = $("alerts"), home = $(address ? "alertsSettled" : "alertsFirst");
    if (home && block.parentElement !== home) { const had = block.contains(document.activeElement); home.append(block); if (had && !address) b.focus(); }
  }
  async function find() {
    if (canAlert && kept(`alerts-${key}`) === pass) address = await (await navigator.serviceWorker.getRegistration(`/${key}`))?.pushManager.getSubscription() ?? null;
    draw();
  }
  b.onclick = async () => {
    b.disabled = true;
    let problem = "";
    try {
      if (address) {
        await post("/api/alerts/off", json({ link: pass, endpoint: address.endpoint }));
        await address.unsubscribe();
        address = null;
        keep(`alerts-${key}`, "");
        return draw();
      }
      if ((await Notification.requestPermission()) !== "granted") return draw(say("alertsBlocked"));
      const { key: known } = await (await fetch("/api/alerts/key")).json(), worker = await navigator.serviceWorker.register("/alerts.js", { scope: `/${key}` });
      await new Promise((ready) => { const now = worker.installing ?? worker.waiting; if (worker.active || !now) ready(); else now.addEventListener("statechange", () => { if (worker.active) ready(); }); });
      let made = await worker.pushManager.getSubscription();
      if (made && lettersOf(made.options.applicationServerKey) !== known) { await made.unsubscribe(); made = null; }  // made with an older key
      made ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: known });
      const turnOn = () => post("/api/alerts/on", json({ link: pass, language: helper, phone: made.toJSON() }));
      // A new address sometimes works only after some seconds, so try the same one again.
      for (let tries = 0; ; tries++) {
        try { await turnOn(); break; }
        catch (error) { if (error.code !== "alerts_failed" || tries === 2) throw error; }
        await new Promise((go) => setTimeout(go, 3000));
      }
      keep(key, pass);  // so that a tapped alert opens the right page
      keep(`alerts-${key}`, pass);
      address = made;
    } catch (error) { problem = error instanceof DOMException ? say("alertsNo") : explainFailure(error); }
    draw(problem);
  };
  return { find, draw };
}
