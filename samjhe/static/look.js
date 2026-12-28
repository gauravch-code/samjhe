// Light or dark. Light is the normal look; dark is there for whoever asks for it with the button at the top.
// This runs in the head, before the page is drawn, so that a dark page never flashes white first.
"use strict";
(() => {
const root = document.documentElement, KEY = "look";
// Opened from its icon it is an app for real clinics, doctors and patients: no front page and no demo.
if (window === top && (matchMedia("(display-mode: standalone)").matches || navigator.standalone)) {
  root.classList.add("app");
  const { pathname, search, hash } = location;
  // "Explain a prescription" stands on the front page too, and is a real tool of the clinic.
  if (pathname === "/try" || (pathname === "/" && !/^#(explain|to=)/.test(hash) && !history.state?.explain)) location.replace(`/app${search === "?app" ? "?start" : ""}`);
}
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
function show(dark) {
  if (dark) root.dataset.look = "dark"; else delete root.dataset.look;
  document.querySelector("meta[name=theme-color]")?.setAttribute("content", dark ? "#12160f" : "#f1f5fb");
  document.getElementById("darkSwitch")?.setAttribute("aria-pressed", String(dark));
}
show(saved() === "dark");
// Another tab, and the screens inside the demo, follow at once.
addEventListener("storage", ({ key, newValue }) => { if (key === KEY || key === null) show(newValue === "dark"); });
addEventListener("DOMContentLoaded", () => {
  const button = document.getElementById("darkSwitch");
  show(root.dataset.look === "dark");
  if (root.classList.contains("app")) for (const link of document.querySelectorAll("a[href=\"/\"]")) link.href = "/app";
  if (!button) return;
  button.innerHTML = '<svg class="ic moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/></svg><svg class="ic sunny" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2.200M12 19.300v2.200M2.500 12h2.200M19.300 12h2.200M5.300 5.300l1.500 1.500M17.200 17.200l1.500 1.500M5.300 18.700l1.500-1.500M17.200 6.800l1.500-1.500"/></svg>';
  button.onclick = () => {
    const dark = root.dataset.look !== "dark";
    show(dark);
    try { localStorage.setItem(KEY, dark ? "dark" : "light"); } catch { /* it holds until the page is closed */ }
  };
});
})();
