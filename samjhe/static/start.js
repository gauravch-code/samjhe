// The first screen of the installed app: who is using it, and their own private link. There is no demo here.
"use strict";
const ROLES = { patient: "ask", doctor: "doctor", clinic: "clinic" };  // who they are, and the page that is theirs
let who = "";

// The app opens straight on the page of whoever uses this phone. The name at the top leads back to this screen.
const PAGES = { ask: "ask", doctor: "doctor", clinic: "clinic", desk: "clinics" };  // where each kept link opens
const known = Object.keys(PAGES).filter((key) => kept(key));
if (location.search === "?start" && known.length === 1) location.replace(`/${PAGES[known[0]]}`);

function drawRoles() {
  $("roles").replaceChildren(...Object.keys(ROLES).map((role) => {
    const b = button("", "role", () => choose(role)), words = make("span");
    words.append(make("b", t(`go${role[0].toUpperCase()}${role.slice(1)}`)), make("small", t("appRoles")[role]));
    b.append(lineIcon(role), words, lineIcon("next"));
    return b;
  }));
}
function drawMine() {
  $("whoIs").hidden = Boolean(who);
  $("mine").hidden = !who;
  document.title = who ? $("mineTitle").textContent = t("appRoles")[who] : t("appWho");
  if (!who) return;
  const key = who === "clinic" && kept("desk") ? "desk" : ROLES[who], mine = Boolean(kept(key));
  $("mineOpen").href = `/${PAGES[key]}`;
  $("mineOpen").hidden = !mine;
  $("mineJoin").hidden = mine || who === "patient";
  $("mineJoin").href = who === "clinic" ? "/clinics" : "/doctor#join";
  $("mineJoin").textContent = t(who === "clinic" ? "deskSignUp" : "joinTitle");
  $("mineHow").textContent = t("appHow")[who];
  $("mineError").textContent = "";
}
function choose(role) {
  who = role;
  $("mineLink").value = "";
  drawMine();
  (role ? $("mineTitle") : $("whoIs").querySelector("h1")).focus({ preventScroll: true });
  scrollTo({ top: 0 });
}
$("mineBack").onclick = () => history.back();
$("roles").addEventListener("click", () => history.pushState({ who }, ""));  // the phone's own "back" works too
addEventListener("popstate", ({ state }) => choose(state?.who ?? ""));

$("mineLink").oninput = () => { $("mineError").textContent = ""; };
$("mineForm").onsubmit = (event) => {
  event.preventDefault();
  // The link itself says whose page it opens. People also copy the words around it, or only its last part.
  const given = $("mineLink").value.trim(), found = /\/(ask|doctor|clinics?)#([\w.~=-]+\.[\w.~=-]+)/.exec(given), alone = /^#?([\w~=-]+\.[\w.~=-]+)$/.exec(given);
  if (found) location.href = `/${found[1]}#${found[2]}`;
  else if (alone && !given.includes("/")) location.href = `/${ROLES[who]}#${alone[1]}`;
  else { $("mineError").textContent = t("appBadLink"); $("mineLink").focus(); }
};

function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  drawRoles();
  drawMine();
}
setLanguage(firstLanguage());
