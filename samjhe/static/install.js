// "Get the app" on the front page. The website itself goes on the phone or computer, there is no file to download.
"use strict";
(() => {
const isApp = matchMedia("(display-mode: standalone)").matches || Boolean(navigator.standalone);
// Somebody with a private page of their own wants the app to open that one, not the front page.
const mine = ["ask", "doctor", "clinic"].filter((key) => kept(key));
if (isApp && location.search === "?app" && mine.length === 1) return void location.replace(`/${mine[0]}`);

const button = $("getApp"), box = $("app");
let install = null;  // only some browsers can ask by themselves
addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); install = event; });
addEventListener("appinstalled", () => { button.hidden = true; if (box.open) box.close(); });
button.hidden = isApp;

function drawApp() {
  const way = isApple ? "iphone" : matchMedia("(pointer:coarse)").matches ? "android" : "computer";
  $("appSteps").replaceChildren(...t("appSteps")[way].map(([icon, text]) => {
    const step = make("li");
    step.append(lineIcon(icon), make("span", text));
    return step;
  }));
  // An app on an iPhone cannot see what the browser keeps, so a private page has to be added from that page itself.
  $("appOwn").hidden = !isApple;
}
button.onclick = async () => {
  const ask = install;
  install = null;  // a browser lets a page ask once
  if (ask) return void ask.prompt();
  drawApp();
  box.showModal();
};
$("appClose").onclick = () => box.close();
})();
