// An address without a page: says so, and shows the way back.
"use strict";
function setLanguage(code) {
  helper = reads = code;
  $("languages").replaceChildren(...OFFERED.map((other) => choice(other, other === code, () => { rememberLanguage(other); setLanguage(other); $("languages").querySelector("[aria-pressed=true]").focus(); })));
  fillWords();
  document.title = `${t("missTitle")}. Samjhe?`;
}
setLanguage(firstLanguage());
