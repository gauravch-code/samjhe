// Draws one day as the sun's path: sunrise, noon, sunset, night. Pills sit where they are taken.
"use strict";
const SVG = "http://www.w3.org/2000/svg", INK = "#111318", RED = "#d4111f";
const SLOTS = { morning: ["सुबह", "Morning"], afternoon: ["दोपहर", "Afternoon"], evening: ["शाम", "Evening"], night: ["रात", "Night"] };
const POINTS = { morning: [75, 106, 132], afternoon: [225, 225, 42], evening: [375, 344, 132], night: [525, 525, 238] };
const height = (x) => 180 - 100 * Math.cos(((x - 225) / 300) * Math.PI);

function draw(tag, attributes, text) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  if (text) el.textContent = text;
  return el;
}

function pill(m) {
  const g = draw("g", {}), edge = { stroke: INK, "stroke-width": 2.5 };
  const solid = m.unit === "tablet" || m.unit === "capsule";
  if (solid && m.amount > 0 && m.amount <= 3) {
    const count = Math.ceil(m.amount);
    for (let n = 0; n < count; n++) {
      const left = n * 50 - (count * 50 - 6) / 2;
      if (n + 1 <= m.amount) g.append(draw("rect", { x: left, y: -12, width: 44, height: 24, rx: 12, fill: "#fff", ...edge }));
      g.append(draw("path", { d: `M${left + 22} -12h-10a12 12 0 0 0 0 24h10z`, fill: RED, ...edge }));
    }
  } else {
    const words = m.amount > 0 ? `${m.amount} ${m.unit}` : "?";
    const width = 34 + words.length * 10;
    g.append(draw("rect", { x: -width / 2, y: -18, width, height: 36, rx: 18, fill: "#fff", ...edge }));
    g.append(draw("text", { y: 7, class: "dose" }, words));
  }
  return g;
}

// A pill arrives along the path, so the eye follows it to its time of day.
function arrive(g, x) {
  const begin = performance.now();
  const step = (now) => {
    const t = Math.min((now - begin) / 650, 1), at = x - 150 * (1 - t) ** 3;
    g.setAttribute("transform", `translate(${at} ${height(at)})`);
    if (t < 1 && g.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function drawDay(box, m, language, { move = false } = {}) {
  const svg = draw("svg", { viewBox: "0 0 600 320" });
  let path = "";
  for (let x = -900; x <= 1500; x += 6) path += `${path ? "L" : "M"}${x} ${height(x).toFixed(1)}`;
  svg.append(draw("path", { d: path, class: "path" }));
  for (const [slot, [x, labelX, labelY]] of Object.entries(POINTS)) {
    const on = m.times.includes(slot);
    svg.append(draw("text", { x: labelX, y: labelY, class: `${slot} ${slot === "night" ? "low" : ""} ${on ? "" : "off"}` }, SLOTS[slot][language]));
    const mark = on ? pill(m) : draw("circle", { r: 9, class: "dot" });
    mark.setAttribute("transform", `translate(${x} ${height(x)})`);
    svg.append(mark);
    if (on && move && !matchMedia("(prefers-reduced-motion: reduce)").matches) arrive(mark, x);
  }
  box.replaceChildren(svg);
  return svg;
}

// First screen: the mistake this app exists to catch.
function drawCover(box) {
  const svg = drawDay(box, { times: ["night"], unit: "capsule", amount: 1 }, 1);
  svg.append(draw("rect", { x: 53, y: 168, width: 44, height: 24, rx: 12, fill: "#fff", stroke: RED, "stroke-width": 3, "stroke-dasharray": "5 4" }));
  svg.append(draw("text", { x: 104, y: 222, class: "low start off" }, "Patient: morning and night"));
  svg.append(draw("text", { x: 104, y: 254, class: "low start" }, "Paper: night only"));
}
