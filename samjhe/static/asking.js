// The patient's own page. Their link already says who they are, so there is one thing to do: ask.
"use strict";
const link = location.hash.slice(1);
let remembered = null;
try { remembered = localStorage.getItem("language"); } catch { /* storage can be blocked */ }

function setReads(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => {
    if (askRecorder) return;  // a new language would throw away what is being said
    try { localStorage.setItem("language", other); } catch { /* the choice still works for now */ }
    setReads(other);
    $("languages").querySelector("[aria-pressed=true]").focus();
  })));
  fillWords();
  document.title = p("askTitle");
  $("askTitle").textContent = doctor ? p("askDoctor", inSentence()) : p("askTitle");
  if (!doctor) return;
  $("askFor").textContent = p("forPatient", doctor.patient);
  $("askIs").textContent = doctorIs();
  $("askIs").className = doctor.practice ? "pretend" : "";
  drawAsk();
}
function setVoice(code) {
  if (askRecorder) return;
  patient = code;
  const row = $("speaks");
  row.replaceChildren(row.querySelector("legend"), ...OFFERED.map((other) => choice(other, other === code, () => { setVoice(other); row.querySelector("[aria-pressed=true]").focus(); })));
}
async function begin() {
  setReads(firstLanguage());
  try {
    const { language } = await meetDoctor(link, { about: () => [], quiet: () => {} });
    setVoice(OFFERED.includes(language) ? language : reads);
    $("askHere").hidden = $("speaks").hidden = false;
    askBox.className = "ask patient inline";
    askBox.show();
    // The clinic knows which language this person speaks. A choice made on this phone comes first.
    setReads(OFFERED.includes(remembered) ? remembered : patient);
  } catch (error) { $("askPageError").textContent = explainFailure(error); }
}
begin();
addEventListener("hashchange", () => location.reload());
document.addEventListener("visibilitychange", () => { if (!document.hidden && doctor) askLook(); });
