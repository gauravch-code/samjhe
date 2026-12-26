// Front page only. It is morning. A patient sits at her window and asks. A bright dot carries her question to her
// doctor's window, his answer back, and what she understood to him again: first by itself, in time with the three
// steps under the headline, and then line by line as the page scrolls. At the end, what happens if he is busy.
// Nothing here is needed to use the app.
"use strict";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
// Scattered numbers that come out the same on every visit.
const scatter = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// A small town on the horizon: flat roofs, water tanks and trees.
function town(seed, tallest, windows) {
  const random = scatter(seed);
  const g = draw("g", {}), lit = draw("g", { class: "lit" });
  let shape = "";
  const box = (x, y, w, h) => { shape += `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`; };
  for (let x = -1400; x < 1500; ) {
    if (random() < 0.24) {  // a tree
      const r = 9 + random() * 9, top = -r * 1.9;
      for (const [dx, dy, k] of [[0, 0, 1], [-0.8, 0.35, 0.7], [0.8, 0.3, 0.75]]) {
        const cx = x + r + dx * r, cy = top + dy * r, q = r * k;
        shape += `M${(cx - q).toFixed(1)} ${cy.toFixed(1)}a${q} ${q} 0 1 1 ${2 * q} 0a${q} ${q} 0 1 1 ${-2 * q} 0z`;
      }
      box(x + r - 1.5, top, 3, -top);
      x += r * 2.4;
      continue;
    }
    const w = 34 + random() * 46, h = tallest * (0.45 + random() * 0.55);
    box(x, -h, w, h + 1);
    if (random() < 0.6) box(x + w * 0.1, -h - 7, w * 0.3, 8);      // the room over the stairs
    if (random() < 0.55) {                                         // a water tank on legs
      const tx = x + w * 0.62;
      box(tx, -h - 14, 13, 9);
      box(tx + 1.5, -h - 6, 1.5, 7);
      box(tx + 10, -h - 6, 1.5, 7);
    }
    if (windows) for (let wx = x + 8; wx < x + w - 9; wx += 13) {
      if (h > 22 && random() < 0.3) lit.append(draw("rect", { x: wx, y: -h + 9, width: 5, height: 7 }));
    }
    x += w + (random() < 0.3 ? 14 : 1);
  }
  g.append(draw("path", { d: shape }), lit);
  return g;
}

/* ---------- The two houses. Each is drawn around the middle of its window, which is 260 wide and 300 high ---------- */
const HOUSE = 190;  // half the width of a house
const path = (d, fill) => draw("path", { d, fill });
const rect = (x, y, width, height, fill, more = {}) => draw("rect", { x, y, width, height, fill, ...more });
function house(cls, light, curtains, person) {
  const g = draw("g", { class: cls }), inside = draw("g", { class: "light" }), frame = draw("svg", { x: -130, y: -150, width: 260, height: 300, viewBox: "0 0 260 300" });
  const figure = draw("g", { transform: "translate(130 95)" });
  figure.append(...person());
  frame.append(figure);
  inside.append(rect(-130, -150, 260, 300, `url(#${light})`));
  g.append(
    rect(-120, -262, 120, 44, "#f6c4a6"), rect(-HOUSE, -220, HOUSE * 2, 2400, "#f6c4a6"), rect(-HOUSE - 8, -220, HOUSE * 2 + 16, 14, "#df9f80"),
    rect(-130, -150, 260, 300, "#8fae93"), inside, frame,
    path("M-130-150h44c4 120-10 210-44 260z", curtains), path("M130-150H86c-4 120 10 210 44 260z", curtains),
    rect(-142, -162, 284, 16, "#fffcf7"), rect(-148, 146, 296, 20, "#fffcf7"));
  return g;
}
// One window, dark or lit. It lights up when its step comes into sight.
function pane(x, y, size, light, curtains, person, lit) {
  const g = draw("g", { transform: `translate(${x} ${y}) scale(${size})` }), inside = draw("g", { class: lit ? "comes" : "off" }), frame = draw("svg", { x: -130, y: -150, width: 260, height: 300, viewBox: "0 0 260 300" }), figure = draw("g", { transform: "translate(130 95)" });
  figure.append(...person());
  frame.append(figure);
  inside.append(rect(-130, -150, 260, 300, `url(#${light})`), frame);
  g.append(rect(-130, -150, 260, 300, "#8fae93"), inside, path("M-130-150h44c4 120-10 210-44 260z", curtains), path("M130-150H86c-4 120 10 210 44 260z", curtains), rect(-142, -162, 284, 16, "#fffcf7"), rect(-148, 146, 296, 20, "#fffcf7"));
  return g;
}
// The five pictures beside "a question keeps going", each 240 wide and 170 high.
const WALL = "#f6c4a6", ROOF = "#df9f80", ring = (d) => draw("path", { d, fill: "none", stroke: "#d9742f", "stroke-width": 6, "stroke-linecap": "round", class: "comes" });
const PICTURES = [
  () => {  // the link arrives on her phone
    const card = draw("g", { class: "comes" });
    card.append(rect(84, 50, 128, 62, "#fffcf7", { rx: 14 }), rect(100, 66, 70, 8, "#173a2c", { rx: 4 }), rect(100, 86, 94, 10, "#6fae93", { rx: 5 }));
    return [rect(48, 12, 84, 148, "#ffffff", { rx: 14 }), rect(55, 24, 70, 122, "#6fae93", { rx: 5 }), card];
  },
  () => [rect(40, 10, 160, 170, WALL), rect(34, 10, 172, 9, ROOF), pane(120, 96, 0.44, "tube", "#6fae93", doctorFigure, true)],
  () => [rect(6, 10, 228, 170, WALL), rect(0, 10, 240, 9, ROOF), pane(64, 98, 0.35, "tube", "#6fae93", doctorFigure, false), pane(176, 98, 0.35, "tube", "#f0a58e", colleagueFigure, true)],
  () => [rect(0, 62, 74, 120, WALL), rect(0, 62, 80, 7, ROOF), rect(16, 84, 38, 44, "#8fae93"), rect(104, 10, 130, 170, WALL), rect(98, 10, 142, 9, ROOF), pane(169, 98, 0.38, "tube", "#8db4d6", outsideFigure, true)],
  () => [path("M88 34c8-8 18-6 23 2l12 20c4 7 2 14-4 18l-9 6c6 16 18 28 33 35l7-8c5-6 12-7 18-3l19 13c8 5 9 15 2 22-10 11-24 14-38 8C117 134 90 106 80 70c-4-14-2-26 8-36Z", "#1d5c43"), ring("M142 40a46 46 0 0 1 38 40"), ring("M148 14a74 74 0 0 1 60 64")],
];
let seenFlow = null;
function drawFlow() {
  seenFlow ??= new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) if (isIntersecting) { target.classList.add("seen"); seenFlow.unobserve(target); } }, { rootMargin: "0px 0px -28% 0px" });
  [...$("flow").querySelectorAll("li")].forEach((li, i) => {
    const svg = draw("svg", { viewBox: "0 0 240 170", "aria-hidden": "true" });
    svg.append(...PICTURES[i]());
    li.prepend(svg);
    seenFlow.observe(li);
  });
}
function lights() {
  const defs = draw("defs", {});
  for (const [name, top, bottom] of [["lamp", "#fff3cf", "#ffdf9a"], ["tube", "#d7eae5", "#abd3ca"]]) {
    const inside = draw("linearGradient", { id: name, x2: 0, y2: 1 });
    inside.append(draw("stop", { "stop-color": top }), draw("stop", { offset: 1, "stop-color": bottom }));
    defs.append(inside);
  }
  return defs;
}

// The first screen goes through the three steps twice, and then rests with both windows lit.
const ROUND = 10.5, PART = ROUND / 3, ROUNDS = 2;  // seconds
const steps3 = () => [...$("three").children];
let drawStory = () => {};
function startStory() {
  const find = (selector) => document.querySelector(selector);
  const start = find("#start"), stage = find(".stage"), demo = find("#demo"), thread = find(".thread"), steps = [...thread.children], hello = find("#hello");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = draw("svg", { width: "100%", height: "100%" });
  const sun = draw("circle", { cx: 20, cy: 19, r: 25, fill: "#ffd27a" }), bar = find("header"), go = find("#go");
  const far = town(11, 150, false), near = town(29, 84, true), hers = house("hers", "lamp", "#fbd589", patientFigure), his = house("his", "tube", "#6fae93", doctorFigure);
  const ground = rect(0, 0, "100%", 400, "#c5dfb9"), trail = draw("g", { class: "trail" }), sparks = Array.from({ length: 9 }, (_, i) => draw("circle", { r: i ? 5 - i * 0.45 : 8, opacity: i ? 0.55 - i * 0.05 : 1 }));
  far.setAttribute("class", "far");
  near.setAttribute("class", "near");
  trail.append(...sparks);
  scene.append(lights(), sun, far, near, his, hers, ground, trail);
  stage.append(scene);

  const began = performance.now();
  drawStory = () => {
    if (start.hidden) return;
    const time = (performance.now() - began) / 1000, resting = still.matches || time >= ROUND * ROUNDS, inPart = time % PART, part = resting ? 2 : Math.floor((time % ROUND) / PART);
    const W = stage.clientWidth, H = stage.clientHeight, lead = hello.hidden ? find("#explain") : hello, top = demo.hidden ? Infinity : demo.offsetTop, wide = W > 900;
    const y = scrollY - start.offsetTop, stageTop = stage.getBoundingClientRect().top, foot = lead.querySelector(".foot");
    const enter = smooth(0.1, 0.95, (y - top + H) / H);  // 0 on the first screen, 1 once the conversation begins
    const s = still.matches ? 0 : clamp((y - top) / (H * 0.6), 0, 3.6);  // how far the conversation has come, in lines
    // First her window beside the words, or below them on a phone. Then both houses at the foot of the screen.
    const below = (lead.querySelector(".actions + .error:not(:empty)") ?? lead.querySelector(".ways") ?? lead.querySelector(".actions")).getBoundingClientRect().bottom - stageTop, floor = foot.getBoundingClientRect().top - stageTop;
    const first = { k: wide ? Math.min(H / 1000, (W * 0.24) / 400) : clamp((floor - below - 28) / 428, 0.2, (W * 0.46) / 380) };
    first.y = wide ? H * 0.68 : Math.max(below + 12 + 262 * first.k, floor - 16 - 166 * first.k);
    const k = Math.min((H * 0.22) / 300, (W * 0.46) / 380), both = { k, y: H - 166 * k - 40 }, roof = both.y - 262 * k;
    const size = lerp(first.k, both.k, enter), level = lerp(first.y, both.y, enter), top3 = level - 262 * size;
    const herX = lerp(W * (wide ? 0.62 : 0.25), W * (wide ? 0.2 : 0.25), enter), hisX = lerp(W * (wide ? 0.86 : 0.75), W * (wide ? 0.8 : 0.75), enter);
    hers.setAttribute("transform", `translate(${herX} ${level}) scale(${size})`);
    his.setAttribute("transform", `translate(${hisX} ${level}) scale(${size})`);
    sun.setAttribute("transform", wide ? `translate(${W * 0.5} ${Math.max(H * 0.1, bar.offsetHeight + 24)}) scale(1.5)` : W > 560 ? `translate(${W * 0.56} 104) scale(1.3)` : `translate(${W - 64} ${top3 - 36}) scale(1)`);  // on a phone it rises behind his roof
    sun.style.opacity = 1 - (wide ? enter : smooth(0, 0.3, enter));  // out of the way of the dot, and never behind the words
    for (const el of [hers, his, sun]) el.style.display = hello.hidden ? "none" : "";  // the page about prescriptions needs the room
    const horizon = H - lerp(56, 26, enter);
    // Near things move more than far things, so the town has depth.
    far.setAttribute("transform", `translate(${W / 2 - (enter + s) * 9} ${horizon}) scale(${wide ? 1.25 : 0.8})`);
    near.setAttribute("transform", `translate(${W / 2 - (enter + s) * 26} ${horizon}) scale(${wide ? 1.25 : 0.8})`);
    ground.setAttribute("y", horizon);
    foot.style.opacity = 1 - smooth(0, 0.3, enter);

    demo.style.setProperty("--below", `${H - roof + 20}px`);
    // Each line appears at its moment, never half see-through. If there is no more room above the houses, the older ones move up,
    // and one that would be cut by the bar at the top leaves. With two columns the papers on the left stay where they are.
    if (!still.matches) {
      const two = getComputedStyle(thread).display === "grid", shown = steps.map((el, i) => {
        const [from, to] = [[0, 0.01], [0.2, 0.6], [1.2, 1.6], [2.2, 2.6], [2.9, 3.25]][i];
        return i ? smooth(from, to, s) : smooth(0.55, 0.95, enter);
      });
      const up = Math.max(0, ...steps.map((el, i) => (shown[i] > 0.1 && !(two && i === 0) ? el.offsetTop + el.offsetHeight - roof + 14 : 0)));
      const place = (el, seen, by) => {
        const cut = el.offsetTop - by < bar.offsetHeight;
        seen &&= !cut;
        el.style.opacity = seen ? 1 : 0;
        el.style.pointerEvents = seen ? "" : "none";  // still there for screen readers
        el.style.transform = `translateY(${(seen || cut ? 0 : 24) - by}px)`;
      };
      for (const el of steps[0].children) place(el, shown[0] > 0.4, two ? 0 : up);
      steps.forEach((el, i) => { if (i) place(el, shown[i] > 0.4, up); });
    }
    go.classList.toggle("on", !hello.hidden && find("#hello .actions").getBoundingClientRect().bottom < bar.offsetHeight);
    // On the first screen: which step it is.
    steps3().forEach((el, i) => el.classList.toggle("now", resting || i === part));
    // The light: her question, his answer, and what she understood.
    const early = enter < 0.35, [from, back] = early ? [resting ? 0 : clamp(part ? (inPart - 1.7) / 1.3 : (inPart - 0.2) / 1.1), part === 2] : [[0.55, 1.1], [1.6, 2.1], [2.5, 2.95]].map(([a, b], i) => [clamp((s - a) / (b - a)), i === 1]).findLast(([t]) => t > 0) ?? [0, false];
    trail.style.opacity = from > 0 && from < 1 ? 1 : 0;
    sparks.forEach((dot, i) => {
      const t = clamp(from - i * 0.022), u = back ? 1 - t : t, arrives = early && part === 0, a = arrives ? -30 : herX + 95 * size, b = arrives ? herX + 80 * size : hisX - 95 * size, up = level - 20 * size;
      dot.setAttribute("cx", lerp(a, b, u));
      dot.setAttribute("cy", up - Math.sin(Math.PI * u) * (level - top3) * 0.95);
    });
    his.style.setProperty("--on", still.matches ? 1 : lerp(resting || time > ROUND ? 1 : smooth(PART + 2.9, PART + 3.4, time), smooth(1, 1.15, s), smooth(0.3, 0.9, enter)));  // his window and his phone light up when the question arrives
  };
  let waiting = false;
  const soon = () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; drawStory(); }); } };
  // It moves by itself only while the first screen is in sight, and only for a short time.
  const play = () => {
    if (!start.hidden && !hello.hidden && !document.hidden && !still.matches && scrollY < stage.clientHeight) drawStory();
    if (performance.now() - began < (ROUND * ROUNDS + 0.3) * 1000) requestAnimationFrame(play);
  };
  requestAnimationFrame(play);
  addEventListener("scroll", soon, { passive: true });
  addEventListener("resize", soon);
  new ResizeObserver(soon).observe(hello);  // another language or font moves the foot of the page
  still.addEventListener("change", soon);
  document.fonts?.ready.then(soon);
  const goTo = (s, behavior) => scrollTo({ top: start.offsetTop + demo.offsetTop + s * stage.clientHeight * 0.6, behavior });
  for (const link of document.querySelectorAll("a[href='#demo']")) link.onclick = (event) => {
    event.preventDefault();
    if (hello.hidden) { history.pushState(null, "", "/"); chooseStart(); show("start"); }  // from the page about prescriptions
    goTo(0.05, still.matches ? "auto" : "smooth");
    find("#demoTitle").focus({ preventScroll: true });
  };
  // Moving through the page with the keyboard brings each line into sight.
  thread.addEventListener("focusin", (event) => { const i = steps.findIndex((el) => el.contains(event.target)); if (i > 0 && steps[i].style.opacity < 1) goTo([0, 0.7, 1.7, 2.7, 3.4][i], "auto"); });
}
