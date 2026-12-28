// Front page only: what moves while scrolling. The voice lines breathe, and the question travels from doctor to doctor.
// Without this file, or for people who asked their device for less motion, everything is simply there.
"use strict";
(() => {
if (matchMedia("(prefers-reduced-motion:reduce)").matches || !$("hang")) return;
document.documentElement.classList.add("moves");

/* ---------- Each part comes in once, when it is reached ---------- */
const reached = new IntersectionObserver((parts) => {
  for (const { isIntersecting, target } of parts) if (isIntersecting) { target.classList.add("seen"); reached.unobserve(target); }
}, { rootMargin: "0px 0px -16% 0px" });
for (const part of document.querySelectorAll("#talks>*,#flow>:not(#hang),#ready>*")) reached.observe(part);

/* ---------- The question travels along the rail, as far as the page is scrolled ---------- */
const hang = $("hang"), upright = matchMedia("(max-width:900px)");
let far = 0;  // it never goes back
function travel() {
  const { top, height } = hang.getBoundingClientRect(), tall = innerHeight;
  if (!height) return;
  // On a computer the rail runs across, so the way is measured from low in the window to its upper third.
  const now = upright.matches ? (tall * 0.74 - top) / height : (tall * 0.9 - top) / (tall * 0.52);
  far = Math.max(far, Math.min(1, now));
  hang.style.setProperty("--far", far.toFixed(4));
  const places = [...hang.children];
  places.forEach((place, i) => {
    const from = upright.matches ? place.offsetTop / height : (i + 0.35) / places.length;
    place.classList.toggle("lit-up", far > from);
    if (upright.matches) place.style.setProperty("--down", Math.max(0, Math.min(1, (far * height - place.offsetTop - 104) / (place.offsetHeight - 104))).toFixed(3));
  });
  if (far === 1) setTimeout(() => hang.classList.add("arrived"), 1600);
}
new MutationObserver(travel).observe(hang, { childList: true });  // another language draws the places again

/* ---------- The voice lines: the same drawing, moving like a voice. Scrolling and speaking make it louder ---------- */
const waves = document.querySelector(".waves"), canvas = document.createElement("canvas"), pen = canvas.getContext("2d");
const WIDE = 1280, HIGH = 720, STEP = 24;
let lines = [], loud = 0, last = 0, clock = 0, inView = true, running = false;
async function readLines() {
  const drawing = new DOMParser().parseFromString(await (await fetch("/static/voice.svg")).text(), "image/svg+xml");
  lines = [...drawing.querySelectorAll("path")].map((path) => {
    let y = 0;
    const steps = path.getAttribute("d").match(/-?[\d.]+/g).map(Number), ys = [y = steps[1]];
    for (let i = 3; i < steps.length; i += 2) ys.push(y += steps[i]);
    return { ys, faint: path.getAttribute("stroke-opacity") };
  });
  waves.append(canvas);
  waves.classList.add("alive");
  size();
  start();
}
function size() {
  const sharp = Math.min(2, devicePixelRatio || 1);
  canvas.width = canvas.clientWidth * sharp;
  canvas.height = canvas.clientHeight * sharp;
  if (lines.length) draw();
}
function draw() {
  const { width, height } = canvas, scale = Math.max(width / WIDE, height / HIGH), left = (width - WIDE * scale) / 2, up = (height - HIGH * scale) * 0.6;
  pen.clearRect(0, 0, width, height);
  pen.strokeStyle = document.documentElement.dataset.look === "dark" ? "#8f9b69" : "#59602a";
  pen.lineWidth = 1.5 * scale;
  lines.forEach(({ ys, faint }, row) => {
    pen.globalAlpha = faint;
    pen.beginPath();
    ys.forEach((y, i) => {
      const swell = Math.sin(i * 0.23 - clock * 0.9 + row * 0.09) * (9 + 20 * loud) + Math.sin(i * 0.11 + clock * 0.55 - row * 0.05) * 8;
      const x = left + (i - 1) * STEP * scale, to = up + (y + swell) * scale;
      if (i) pen.lineTo(x, to); else pen.moveTo(x, to);
    });
    pen.stroke();
  });
}
function frame(now) {
  running = inView && !document.hidden;
  if (!running) return;
  const passed = Math.min(0.05, (now - last) / 1000);
  last = now;
  const speaking = $("tour").classList.contains("speaking");
  loud += ((speaking ? 0.9 : 0) - loud) * passed * 1.8;
  clock += passed * (1 + 1.6 * loud);
  draw();
  requestAnimationFrame(frame);
}
function start() { if (!running && lines.length) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
new IntersectionObserver(([{ isIntersecting }]) => { inView = isIntersecting; start(); }).observe(waves);
document.addEventListener("visibilitychange", start);
new ResizeObserver(size).observe(waves);

let before = scrollY, asked = false;
addEventListener("scroll", () => {
  loud = Math.min(1, loud + Math.abs(scrollY - before) / 900);
  before = scrollY;
  if (!asked) { asked = true; requestAnimationFrame(() => { asked = false; travel(); }); }
}, { passive: true });
addEventListener("resize", travel);
travel();
readLines().catch(() => { /* the still drawing stays */ });
})();
