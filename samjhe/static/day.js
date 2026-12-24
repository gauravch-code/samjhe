// Draws one day as the sun's path: sunrise, noon, sunset, night. Pills sit where they are taken.
"use strict";
const SVG = "http://www.w3.org/2000/svg", INK = "#0d2621", RED = "#b80d19";
const POINTS = { morning: [75, 114, 132], afternoon: [225, 225, 42], evening: [375, 336, 132], night: [525, 525, 238] };
const height = (x) => 180 - 100 * Math.cos(((x - 225) / 300) * Math.PI);

function draw(tag, attributes, text) {
  const el = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
  if (text) el.textContent = text;
  return el;
}

function pill(m, language) {
  const g = draw("g", {}), edge = { stroke: INK, "stroke-width": 2.5 };
  const solid = m.unit === "tablet" || m.unit === "capsule";
  if (solid && m.amount > 0 && m.amount <= 3) {
    const count = Math.ceil(m.amount);
    for (let n = 0; n < count; n++) {
      const left = n * 50 - (count * 50 - 6) / 2;
      if (n + 1 <= m.amount) g.append(draw("rect", { x: left, y: -12, width: 44, height: 24, rx: 12, fill: "#fbfaf5", ...edge }));
      g.append(draw("path", { d: `M${left + 22} -12h-10a12 12 0 0 0 0 24h10z`, fill: RED, ...edge }));
    }
  } else {
    const words = m.amount > 0 ? `${m.amount} ${WORDS[language].units[m.unit][m.amount > 1 ? 1 : 0]}` : "?";
    const width = 34 + words.length * 10;
    g.append(draw("rect", { x: -width / 2, y: -18, width, height: 36, rx: 18, fill: "#fbfaf5", ...edge }));
    g.append(draw("text", { y: 7, class: "dose" }, words));
  }
  return g;
}

// Pictures of the four times, for people who find them quicker than words.
const LIGHTS = {
  morning: [["path", { d: "M41 180a34 34 0 0 1 68 0z", fill: "#f2a900" }]],
  afternoon: [["circle", { cx: 225, cy: 80, r: 34, fill: "#f2a900" }]],
  evening: [["path", { d: "M341 180a34 34 0 0 1 68 0z", fill: "#dd6b31" }]],
  night: [["path", { d: "M574 194a17 17 0 1 0 17 25a14 14 0 0 1-17-25z", fill: "#f6e3a1" }], ...[[466, 214, 2], [496, 203, 1.5], [456, 246, 1.5]].map(([cx, cy, r]) => ["circle", { cx, cy, r, fill: "#f6e3a1" }])],
};

// The same times as small pictures: the sky, the ground, and where the sun is.
const TILES = { morning: ["#bcdcc4", "30 134 90 90"], afternoon: ["#f6d680", "180 35 90 90"], evening: ["#f0b592", "330 134 90 90"], night: [INK, "544 181 60 60"] };
function timePicture(slot) {
  const [sky, viewBox] = TILES[slot], [x, y, size] = viewBox.split(" "), svg = draw("svg", { viewBox, "aria-hidden": "true" });
  svg.append(draw("rect", { x, y, width: size, height: size, fill: sky }));
  for (const [tag, attributes] of LIGHTS[slot].slice(0, 1)) svg.append(draw(tag, attributes));
  if (slot === "morning" || slot === "evening") svg.append(draw("rect", { x, y: 180, width: size, height: size, fill: INK }));
  return svg;
}

function drawDay(box, m, language, { move = false, lights = true } = {}) {
  const svg = draw("svg", { viewBox: "0 0 600 320" });
  let path = "";
  for (let x = -900; x <= 1500; x += 6) path += `${path ? "L" : "M"}${x} ${height(x).toFixed(1)}`;
  if (lights) for (const [slot, shapes] of Object.entries(LIGHTS)) {
    const g = draw("g", { class: m.times.includes(slot) ? "light" : "light dim" });
    g.append(...shapes.map(([tag, attributes]) => draw(tag, attributes)));
    svg.append(g);
  }
  svg.append(draw("path", { d: path, class: "path" }));
  for (const [slot, [x, labelX, labelY]] of Object.entries(POINTS)) {
    const on = m.times.includes(slot);
    svg.append(draw("text", { x: labelX, y: labelY, class: `${slot} ${slot === "night" ? "low" : ""} ${on ? "" : "off"}` }, WORDS[language].slots[slot]));
    const mark = on ? pill(m, language) : draw("circle", { r: 9, class: "dot" });
    mark.setAttribute("transform", `translate(${x} ${height(x)})`);
    if (on && move) {  // it drops straight onto its own time, never passing another one
      const drop = draw("g", { class: "arrive" });
      drop.append(...mark.childNodes);
      mark.append(drop);
    }
    svg.append(mark);
  }
  box.replaceChildren(svg);
  return svg;
}
