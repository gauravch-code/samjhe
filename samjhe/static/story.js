// Front page only. Scrolling moves the sun through one day while one conversation unfolds: the patient asks
// about a neighbour's painkiller, her doctor says no, and the capsule is gone again. Nothing here is needed to use the app.
"use strict";
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const SKIES = [[205, 225, 210], [243, 205, 104], [238, 174, 141], [24, 58, 51]]; // morning, noon, evening, night

// Each capsule is worked out exactly per pixel, so no 3D library or model file is needed.
const VERTEX = "attribute vec2 p;varying vec2 v;void main(){v=p*1.25;gl_Position=vec4(p,0.,1.);}";
const FRAGMENT = `precision highp float;
varying vec2 v; uniform vec3 axis, sky; uniform float pixel, ghost, alpha;
float hit(vec3 ro, vec3 rd, vec3 a, vec3 b, float r) {
  vec3 ba = b - a, oa = ro - a;
  float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = B * B - A * C;
  if (h >= 0. && A > 1e-5) {
    float t = (-B - sqrt(h)) / A, y = baoa + t * bard;
    if (y > 0. && y < baba) return t;
    vec3 oc = y <= 0. ? oa : ro - b;
    B = dot(rd, oc); h = B * B - dot(oc, oc) + r * r;
    if (h > 0.) return -B - sqrt(h);
  } else if (A <= 1e-5) {
    vec3 oc = ro - (a.z > b.z ? a : b);
    B = dot(rd, oc); h = B * B - dot(oc, oc) + r * r;
    if (h > 0.) return -B - sqrt(h);
  }
  return 99.;
}
vec3 normalOn(vec3 p, vec3 a, vec3 b) { vec3 ba = b - a, pa = p - a; return normalize(pa - clamp(dot(pa, ba) / dot(ba, ba), 0., 1.) * ba); }
vec4 shade(vec2 q) {
  vec3 ro = vec3(q, 4.), rd = vec3(0., 0., -1.), a = axis * -.62, m = axis * -.06, c = axis * .02, b = axis * .615;
  float white = hit(ro, rd, c, b, .355), red = hit(ro, rd, a, m, .385), t = min(white, red);
  if (t > 90.) return vec4(0.);
  vec3 p = ro + rd * t, n = red < white ? normalOn(p, a, m) : normalOn(p, c, b);
  vec3 base = red < white ? vec3(.74, .03, .07) : vec3(.97, .95, .90);
  vec3 light = normalize(vec3(-.45, .8, .6)), r = reflect(rd, n);
  float day = max(dot(n, light), 0.), edge = pow(1. - max(n.z, 0.), 3.);
  float lamp = smoothstep(.52, .62, r.y) * (1. - smoothstep(.86, .93, r.y)) * (1. - smoothstep(.5, .75, abs(dot(r, axis))));
  float shine = pow(max(dot(r, light), 0.), 60.);
  vec3 color = base * (.42 + .72 * day) + base * sky * .22 * (.5 - .5 * n.y) + vec3(1.) * (lamp * .38 + shine * .55) + sky * edge * .3;
  float solid = mix(1., .16 + .84 * smoothstep(0., .75, edge * 2.), ghost);
  color = mix(color, vec3(.72, .05, .10), ghost * .75);
  return vec4(color, 1.) * solid;
}
void main() {
  vec4 sum = vec4(0.);
  for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) sum += shade(v + (vec2(float(i), float(j)) - .5) * .5 * pixel);
  sum = sum / 4. * alpha;
  if (sum.a < .003) discard;
  gl_FragColor = sum;
}`;

function capsulePainter(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, "p");
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const at = (name) => gl.getUniformLocation(program, name);
  const [axis, sky, pixel, ghost, alpha] = ["axis", "sky", "pixel", "ghost", "alpha"].map(at);
  return (capsules, width, height, color) => {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform3f(sky, ...color.map((c) => c / 255));
    for (const c of capsules) {
      if (c.alpha <= 0.01) continue;
      const half = c.size * 1.25 * ratio;
      gl.viewport(Math.round(c.x * ratio - half), Math.round(h - c.y * ratio - half), Math.round(half * 2), Math.round(half * 2));
      gl.uniform3f(axis, Math.cos(c.lean) * Math.cos(c.turn), Math.sin(c.lean) * Math.cos(c.turn), Math.sin(c.turn));
      gl.uniform1f(pixel, 1.25 / half);
      gl.uniform1f(ghost, c.ghost);
      gl.uniform1f(alpha, c.alpha);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  };
}

// Scattered numbers that come out the same on every visit.
const scatter = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// A small town on the horizon: flat roofs, water tanks and trees.
function town(seed, tallest, windows) {
  const random = scatter(seed);
  const g = draw("g", {}), lit = draw("g", { class: "lit" });
  let shape = "";
  const box = (x, y, w, h) => { shape += `M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`; };
  for (let x = -820; x < 1420; ) {
    if (random() < 0.24) {  // a tree
      const r = 9 + random() * 9, top = 180 - r * 1.9;
      for (const [dx, dy, k] of [[0, 0, 1], [-0.8, 0.35, 0.7], [0.8, 0.3, 0.75]]) {
        const cx = x + r + dx * r, cy = top + dy * r, q = r * k;
        shape += `M${(cx - q).toFixed(1)} ${cy.toFixed(1)}a${q} ${q} 0 1 1 ${2 * q} 0a${q} ${q} 0 1 1 ${-2 * q} 0z`;
      }
      box(x + r - 1.5, top, 3, 180 - top);
      x += r * 2.4;
      continue;
    }
    const w = 34 + random() * 46, h = tallest * (0.45 + random() * 0.55);
    box(x, 180 - h, w, h + 1);
    if (random() < 0.6) box(x + w * 0.1, 180 - h - 7, w * 0.3, 8);      // the room over the stairs
    if (random() < 0.55) {                                             // a water tank on legs
      const tx = x + w * 0.62;
      box(tx, 180 - h - 14, 13, 9);
      box(tx + 1.5, 180 - h - 6, 1.5, 7);
      box(tx + 10, 180 - h - 6, 1.5, 7);
    }
    if (windows) for (let wx = x + 8; wx < x + w - 9; wx += 13) {
      if (h > 22 && random() < 0.45) lit.append(draw("rect", { x: wx, y: 180 - h + 9, width: 5, height: 7 }));
    }
    x += w + (random() < 0.3 ? 14 : 1);
  }
  g.append(draw("path", { d: shape }), lit);
  return g;
}

let drawStory = () => {}, labelStory = () => {};
let spin = 0, spinning = 0, capsuleAt = [0, 0, 0];
function startStory() {
  const find = (selector) => document.querySelector(selector);
  const start = find("#start"), stage = find(".stage"), track = find(".track"), sun = find(".sunny"), ground = find(".ground");
  const demo = find("#demo"), thread = find(".thread"), steps = [...thread.children], how = find(".how"), hello = find("#hello"), moon = find(".moon");
  const still = matchMedia("(prefers-reduced-motion: reduce)"), canvas = find("#capsule");
  const mixed = (a, b, amount) => a.map((c, i) => Math.round(lerp(c, b[i], amount)));
  let paint = capsulePainter(canvas), svg, flat, flatExtra;

  const roofs = draw("svg", { viewBox: "0 0 600 320" }), far = town(11, 58, false), near = town(29, 36, true);
  far.setAttribute("class", "far");
  near.setAttribute("class", "near");
  roofs.append(far, near);
  find(".town").append(roofs);
  const stars = draw("svg", { width: "100%", height: "100%" });
  const random = scatter(5);
  for (let i = 0; i < 46; i++) stars.append(draw("circle", { cx: `${(random() * 100).toFixed(1)}%`, cy: `${(random() * 62).toFixed(1)}%`, r: i % 5 ? 0.9 : 1.6 }));
  find(".stars").append(stars);

  labelStory = () => {
    svg = drawDay(track, { times: [], unit: "capsule", amount: 1 }, helper, { lights: false });
    // Flat capsules tell the same story where 3D is missing or stops working.
    [flat, flatExtra] = ["night", "morning"].map((slot) => {
      const g = pill({ unit: "capsule", amount: 1 }, helper), x = POINTS[slot][0];
      g.setAttribute("transform", `translate(${x} ${height(x)}) scale(1.6)`);
      svg.append(g);
      return g;
    });
    drawStory();
  };
  canvas.addEventListener("webglcontextlost", (event) => { event.preventDefault(); paint = null; drawStory(); });
  canvas.addEventListener("webglcontextrestored", () => { paint = capsulePainter(canvas); drawStory(); });

  drawStory = () => {
    if (start.hidden) return;
    const W = stage.clientWidth, H = stage.clientHeight, lead = hello.hidden ? find("#explain") : hello, top = demo.hidden ? Infinity : demo.offsetTop;
    const y = scrollY - start.offsetTop, stageTop = stage.getBoundingClientRect().top;
    const enter = smooth(0.1, 0.95, (y - top + H) / H);  // 0 on the first screen, 1 once the conversation begins
    let s = clamp((y - top) / (H * 0.6), 0, 3.6);        // how far the conversation has come, in lines
    if (still.matches) s = 0;                           // no movement: just the capsule where it belongs
    const q = clamp(s * 1.08, 0, 3);                    // 0 morning, 1 noon, 2 evening, 3 night
    const size = Math.min(W, H * 0.8, 820), scale = size / 600;
    // The ground rises with the page until it reaches its place, then holds still.
    const link = lead.querySelector(".foot").getBoundingClientRect().top - stageTop - 14, rest = H - 140 * scale, horizon = Math.max(link, rest);
    const trackTop = horizon - 180 * scale;
    for (const [box, picture] of [[track, svg], [find(".town"), roofs]]) { picture.setAttribute("width", size); box.style.top = `${trackTop}px`; }
    track.style.opacity = smooth(0.45, 0.9, enter);
    demo.style.setProperty("--below", `${H - rest + 170 * scale}px`);
    const route = svg.querySelector(".path");  // the day's line draws itself, left to right
    route.setAttribute("pathLength", 1);
    route.style.strokeDasharray = 1;
    route.style.strokeDashoffset = still.matches ? 0 : 1 - lerp(0.18, 1, smooth(0.45, 1, enter));
    // Each line slides in. When there is no more room above the picture, the older ones move up.
    if (!still.matches) {
      let bottom = 0;
      steps.forEach((el, i) => {
        const [from, to] = [[0, 0.01], [0, 0.01], [0.2, 0.6], [1.2, 1.6], [2.2, 2.6], [2.9, 3.25]][i];
        const seen = i < 2 ? smooth(0.55, 0.95, enter) : smooth(from, to, s), side = el.classList.contains("app") ? 1 : -1;
        el.style.opacity = seen;
        el.style.transform = `translate(${i < 2 ? 0 : side * (1 - seen) * 40}px,${(1 - seen) * 46}px)`;
        el.style.pointerEvents = seen < 0.5 ? "none" : "";  // still there for screen readers
        bottom = Math.max(bottom, lerp(bottom, el.offsetTop + el.offsetHeight, seen));
      });
      thread.style.transform = `translateY(${-Math.max(0, bottom - (rest - 180 * scale + 6 * scale))}px)`;
    }
    ground.style.top = `${horizon}px`;
    how.style.opacity = clamp((link - rest + 20) / 20);  // gone before it would leave the ground
    const on = (x) => [(W - size) / 2 + x * scale, trackTop + height(x) * scale];

    const from = Math.min(Math.floor(q), 2), mix = smooth(0.3, 0.72, q - from), night = smooth(2.35, 2.75, q);
    const sky = mixed(SKIES[from], SKIES[from + 1], mix), haze = mixed(sky, night > 0.5 ? [70, 112, 98] : [255, 247, 219], 0.42);
    const colors = { sky, haze, far: mixed(haze, [13, 38, 33], 0.2 + night * 0.25), near: mixed(haze, [13, 38, 33], 0.36 + night * 0.3) };
    for (const [name, color] of Object.entries(colors)) stage.style.setProperty(`--${name}`, `rgb(${color})`);
    stage.style.setProperty("--night", night);
    start.classList.toggle("dark", sky[1] < 130);
    // Near things move more than far things, so the town has depth.
    const drift = still.matches ? 0 : enter + q;
    far.setAttribute("transform", `translate(${-drift * 9} 0)`);
    near.setAttribute("transform", `translate(${-drift * 26} 0)`);

    const [sunX, sunY] = on(lerp(75, 525, q / 3)), disc = 84 * scale, lift = 36 * scale * Math.cos(Math.PI * q / 2) ** 2;  // low suns still clear the roofs
    sun.style.setProperty("--sun", `${disc}px`);
    sun.style.background = `rgb(${mixed([242, 169, 0], [217, 98, 43], smooth(1.2, 2, q))})`;
    sun.style.transform = `translate(${sunX - disc / 2}px,${sunY - disc / 2 - lift}px)`;
    const wide = W > 900;
    moon.style.transform = `translate(${W * (wide ? 0.2 : 0.79)}px,${(wide ? H * 0.42 : rest - 116 * scale) + (1 - night) * 90}px)`;  // clear of the conversation
    const extra = smooth(0.3, 0.65, s) * (1 - smooth(1.4, 1.8, s));  // the capsule nobody prescribed
    canvas.hidden = !paint;
    flat.style.opacity = paint ? 0 : 1;
    flatExtra.style.opacity = paint ? 0 : extra;
    if (!paint) return;
    // On the first screen the capsule keeps clear of the words: beside them, or below them on a phone.
    const below = lead.querySelector(".fine").getBoundingClientRect().bottom - stageTop;
    const big = wide ? Math.min(W * 0.2, H * 0.34) : clamp((link - below) * 0.66, 40, Math.min(W * 0.25, 130));
    const home = wide ? [W * 0.77, H * 0.46] : [W - Math.max(big * 1.05, W * 0.24), (below + link) / 2];
    const [nightX, nightY] = on(525), [morningX, morningY] = on(75), small = 58 * scale, swing = still.matches ? 0 : 1 - enter;
    capsuleAt = [lerp(home[0], nightX, enter), lerp(home[1], nightY, enter), Math.max(lerp(big, small, enter), 36)];
    paint([
      { x: lerp(home[0], nightX, enter), y: lerp(home[1], nightY, enter), size: lerp(big, small, enter), lean: 0.62 * (1 - enter), turn: 0.42 * (1 - enter) + swing * enter * 7 + spin * 6.283, ghost: 0, alpha: 1 },
      { x: morningX, y: morningY - (1 - extra) * 90 * scale, size: small, lean: 0, turn: 0, ghost: smooth(1.1, 1.35, s), alpha: extra },
    ], W, H, sky);
  };
  // It tumbles in once when the page opens, and again for anyone who taps it.
  function tumble() {
    if (still.matches || !paint) return;
    cancelAnimationFrame(spinning);
    const began = performance.now();
    const step = (now) => {
      spin = (1 - clamp((now - began) / 1700)) ** 3;
      drawStory();
      if (spin) spinning = requestAnimationFrame(step);
    };
    step(began);
  }
  start.addEventListener("click", (event) => {
    if (event.target.closest("a,button,label")) return;
    const box = canvas.getBoundingClientRect(), [x, y, size] = capsuleAt;
    if (Math.hypot(event.clientX - box.left - x, event.clientY - box.top - y) < size) tumble();
  });
  requestAnimationFrame(tumble);  // after the first drawing
  let waiting = false;
  const soon = () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; drawStory(); }); } };
  addEventListener("scroll", soon, { passive: true });
  addEventListener("resize", soon);
  still.addEventListener("change", soon);
  document.fonts?.ready.then(soon);
  const goTo = (s, behavior) => scrollTo({ top: start.offsetTop + demo.offsetTop + s * stage.clientHeight * 0.6, behavior });
  how.onclick = (event) => { event.preventDefault(); goTo(0.05, still.matches ? "auto" : "smooth"); find("#demoTitle").focus({ preventScroll: true }); };
  // Moving through the page with the keyboard brings each line into sight.
  thread.addEventListener("focusin", (event) => { const i = steps.findIndex((el) => el.contains(event.target)); if (i > 1 && steps[i].style.opacity < 1) goTo([0, 0, 0.7, 1.7, 2.7, 3.4][i], "auto"); });
}
