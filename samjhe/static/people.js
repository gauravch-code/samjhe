// The people in the windows of the front page: Lakshmi Amma, her doctor, and the two doctors who help when he is busy.
// Each is drawn around the middle of the face, in a window 260 wide and 300 high.
"use strict";
const { patientFigure, doctorFigure, colleagueFigure, outsideFigure } = (() => {
const person = (...parts) => { const g = draw("g", {}); g.innerHTML = parts.join(""); return [g]; };
const body = (...parts) => `<g transform="translate(0 -17)">${parts.join("")}</g>`;  // up, so the neck is not too long
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, color) => `<path d="${d}" fill="${color}"/>`;
const spot = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const GOLD = "#dda436";

// Neck, ears and face, with the side away from the light a little darker.
const head = ({ skin, shade }, jaw) => shape("M-17 46L-25 74L0 116L25 74L17 46Z", shade)
  + `<g fill="${skin}"><ellipse cx="-36" cy="18" rx="7" ry="11"/><ellipse cx="36" cy="18" rx="7" ry="11"/></g>`
  + shape(jaw, skin) + `<g opacity=".3">${shape("M12-40C30-34 36-18 36 6C36 30 28 54 6 67C20 48 25 26 22 2C20-14 18-28 12-40Z", shade)}</g>`;
const ROUND_JAW = "M-36 6C-36-24-20-40 0-40S36-24 36 6C36 34 22 62 0 67C-22 62-36 34-36 6Z", SQUARE_JAW = "M-36 6C-36-24-20-40 0-40S36-24 36 6C36 32 30 52 15 63Q0 71-15 63C-30 52-36 32-36 6Z";
const both = (markup) => markup + `<g transform="scale(-1 1)">${markup}</g>`;
// Round, soft eyes under level brows. Narrow eyes and slanted brows look unkind.
const eyes = ({ shade }, brow, thick) => both(`<ellipse cx="15" cy="12.500" rx="7.500" ry="6" fill="#fffaf4"/>` + spot(14.6, 12.6, 4.900, "#46291c") + line("M7 11.500Q15 3 23 11.500", "#35201a", 2.200) + line("M7 0Q15-5 24-.500", brow, thick))
  + spot(-13, 10.8, 1.500, "#ffffff") + spot(16.2, 10.8, 1.500, "#ffffff") + line("M-5 28Q0 33 5 28", shade, 2.400);
const smile = (lip) => shape("M-13 42Q0 46 13 42Q9 52.500 0 52.500Q-9 52.500-13 42Z", lip) + shape("M-10.500 43.200Q0 46.500 10.500 43.200Q8.500 47.500 0 47.500Q-8.500 47.500-10.500 43.200Z", "#fffaf2");
// A phone in a hand, on the right. The other side is the same, mirrored.
const phone = ({ skin, shade }, sleeve, screen) => shape("M54 214C58 184 66 160 74 138L102 142C102 168 100 192 98 214Z", sleeve)
  + shape("M72 142C68 128 68 116 74 108L102 112C108 122 106 134 101 146Z", skin)
  + `<g transform="rotate(10 90 86)"><rect x="70" y="48" width="38" height="70" rx="7" fill="#20302c"/><rect class="phone" x="73.500" y="53" width="31" height="60" rx="4" fill="${screen}"/></g>`
  + [96, 106, 116].map((y) => `<rect x="94" y="${y}" width="17" height="8.500" rx="4.200" fill="${skin}" stroke="${shade}" stroke-width="1"/>`).join("") + shape("M70 128C64 118 66 104 72 98C78 98 79 104 77 110L80 122Z", skin);
const mirrored = (markup) => `<g transform="scale(-1 1)">${markup}</g>`;

// A white coat over a shirt, with a stethoscope, a name badge and pens in the pocket.
const coat = (shirt, collar, tie) => shape("M-104 236C-104 136-74 108-30 94L0 124L30 94C74 108 104 136 104 236Z", "#ffffff")
  + shape("M-26 90L0 120L26 90L34 100L12 236H-12L-34 100Z", shirt)
  + (tie ? shape("M-7 106H7L5 118L11 188L0 204L-11 188L-5 118Z", tie) : "")
  + shape("M-21 86L-32 99L-10 120L0 106ZM21 86L32 99L10 120L0 106Z", collar)
  + `<g fill="#ffffff" stroke="#b9cbc8" stroke-width="2" stroke-linejoin="round"><path d="M-31 95L-54 128L-37 137L-45 147L-10 236L-15 150Z"/><path d="M31 95L54 128L37 137L45 147L10 236L15 150Z"/></g>`
  + line("M-84 236C-84 188-82 172-78 160M84 236C84 188 82 172 78 160", "#cbd9d6", 2)
  + line("M-25 90C-38 118-38 146-24 160M25 90C38 116 38 138 32 154", "#2f4550", 5) + spot(-23, 165, 8.500, "#8fa3ab") + spot(-23, 165, 4.500, "#dfe8ea") + line("M32 154l-7 16M32 154l7 16", "#8fa3ab", 3.500);
const badge = `<g><rect x="42" y="172" width="34" height="22" rx="3" fill="#ffffff" stroke="#8fa3ab" stroke-width="1.500"/><rect x="46" y="177" width="9" height="12" fill="#e3a57e"/>${line("M60 180h11M60 186h8", "#1d5c43", 2.500)}</g>`;

const patientFigure = () => {
  const her = { skin: "#c68a5e", shade: "#a4683f" }, hair = "#a3a5a8", grey = "#7f8286", silver = "#cdcfd1", sari = "#b3202c", fold = "#8a1520";
  const flowers = Array.from({ length: 9 }, (_, i) => spot((-40 + 20 * Math.cos(i * 0.5 + 1.9)).toFixed(1), (44 + 20 * Math.sin(i * 0.5 + 1.9)).toFixed(1), 5, "#fffdf6")).join("");
  return person(
    spot(-39, 42, 18, hair), line("M-52 36Q-42 28-31 38M-54 46Q-42 38-29 48", silver, 2), line("M-50 53Q-40 46-31 55", grey, 2), flowers,
    shape("M-16 46L-24 76L0 114L24 76L16 46Z", "#a86d45"), `<g fill="${her.skin}"><ellipse cx="-39" cy="17" rx="6.500" ry="10"/><ellipse cx="39" cy="17" rx="6.500" ry="10"/></g>`,
    shape("M-39 6C-39-24-22-40 0-40S39-24 39 6C41 26 37 44 25 55Q13 65 0 65T-25 55C-37 44-41 26-39 6Z", her.skin),
    `<g transform="translate(0 -17)">`, shape("M-96 236C-96 146-78 114-34 100L-19 92Q0 126 19 92L34 100C78 114 96 146 96 236Z", "#2f7a68"),
    line("M-18 95Q0 124 18 95", GOLD, 3), spot(0, 111, 4.500, GOLD),
    shape("M20 93C52 100 80 112 90 146L98 236H-98C-98 192-86 176-62 162C-26 142 10 124 20 93Z", sari),
    line("M40 104C38 142 22 180 -2 236M56 110C60 148 50 184 34 236M72 120C80 154 78 186 72 236", fold, 2.500),
    line("M20 95C10 126-26 144-62 164C-84 176-94 192-95 236", GOLD, 8), line("M20 95C10 126-26 144-62 164C-84 176-94 192-95 236", fold, 1.500), "</g>",
    // White hair, parted in the middle and pulled back.
    shape("M0-47C-29-48-46-28-42 5Q-41 11-37 8C-36-8-27-22 0-32C27-22 36-8 37 8Q41 11 42 5C46-28 29-48 0-47Z", hair), line("M0-46V-33M-9-44C-24-37-33-24-37-6M9-44C24-37 33-24 37-6", grey, 1.600),
    // Silver strands, whitest at the temples.
    line("M-15-43C-29-36-37-24-40-8M15-43C29-36 37-24 40-8M-4-44C-17-38-26-30-31-20M4-44C17-38 26-30 31-20", silver, 1.800),
    `<g fill="#e2705a" opacity=".3"><ellipse cx="-24" cy="31" rx="9" ry="6.500"/><ellipse cx="24" cy="31" rx="9" ry="6.500"/></g>`,
    both(`<ellipse cx="15" cy="13" rx="7" ry="5.500" fill="#fffaf4"/>` + spot(14.6, 13, 4.900, "#4a2c1e") + line("M7.500 12Q15 4.500 22.500 12", "#3a241c", 2.200) + line("M8-5Q15-9.500 23.500-5.500", "#8f8d8c", 2.800)),
    spot(-13, 11.2, 1.600, "#ffffff"), spot(16.2, 11.2, 1.600, "#ffffff"),
    both(`<circle cx="15.500" cy="12.500" r="12.500" fill="#ffffff1c" stroke="#7a5636" stroke-width="2.200"/>` + line("M28 11L38 9", "#7a5636", 2.200)), line("M-3 11.500Q0 9 3 11.500", "#7a5636", 2.200),
    line("M-5 28Q0 33 5 28", her.shade, 2.400), line("M-14 40Q0 52.500 14 40", "#8f4036", 3.200),
    // The soft lines of a long life of smiling.
    both(line("M20 35Q24 40 21 46M31.500 21l3 2.500M32.500 16.500l3.500 .800", her.shade, 1.300)),
    spot(0, -11, 4, "#a3121f"), spot(-39, 30, 4, GOLD), spot(39, 30, 4, GOLD),
    phone(her, her.skin, "#bfe8d8"), line("M71 146L102 150", GOLD, 4), line("M69 153L102 157", "#2f7a68", 3.500));
};
const doctorFigure = () => {
  const him = { skin: "#b9804f", shade: "#8d5731" }, hair = "#2a2523";
  return person(
    head(him, SQUARE_JAW), body(coat("#bcd7ee", "#dcebf7", "#27497a"), badge),
    shape("M-40 14C-46-26-28-52 4-51C34-51 46-26 40 14C38 2 36-8 30-16C12-14-8-18-18-28C-22-18-34-10-36 0Z", hair), line("M-39 2V15M39 2V15", "#9a948e", 4.500), line("M-14-40C2-46 20-42 30-28", "#4a423e", 2),
    eyes(him, hair, 4), smile("#96503f"), shape("M-16 42C-11 35-4 35 0 38C4 35 11 35 16 42C9 44 4 42.500 0 42.500C-4 42.500-9 44-16 42Z", "#4a423e"),
    `<g fill="#ffffff26" stroke="#23211f" stroke-width="2.800"><rect x="-28" y="3" width="24" height="19" rx="7"/><rect x="4" y="3" width="24" height="19" rx="7"/></g>`, line("M-4 10Q0 7 4 10M-28 9L-36 12M28 9L36 12", "#23211f", 2.800),
    mirrored(phone(him, "#ffffff", "#ffd27a") + line("M54 214C58 184 66 160 74 138", "#b9cbc8", 2)));
};
const colleagueFigure = () => {
  const her = { skin: "#c98f63", shade: "#9b6340" }, hair = "#241c1b";
  return person(
    shape("M-42 10C-48-34-26-54 0-54S48-34 42 10C46 34 42 50 34 58H-34C-42 50-46 34-42 10Z", hair),
    head(her, ROUND_JAW), body(coat("#d98a4e", "#e9a56d"), badge),
    // A long plait over one shoulder.
    shape("M-34 50C-50 74-54 110-50 150C-49 164-42 170-38 160C-32 130-30 90-22 66Z", hair), line("M-46 84L-32 92M-49 102L-34 110M-50 120L-36 128M-49 138L-38 145", "#4b3a36", 2.500), line("M-49 152L-39 155", "#c8323c", 5),
    shape("M0-47C-30-48-46-26-39 18C-36-2-26-18-4-30C20-22 35-6 39 18C46-26 30-48 0-47Z", hair),
    eyes(her, hair, 3), smile("#a63f3d"), spot(0, -4, 2.800, "#7d1424"), spot(-37, 31, 3.500, GOLD), spot(37, 31, 3.500, GOLD));
};
const outsideFigure = () => {
  const him = { skin: "#94603c", shade: "#6d4226" }, hair = "#1f1a19";
  return person(
    head(him, SQUARE_JAW), body(coat("#cfe3d2", "#e4f0e4"), badge),
    shape("M-37 10C-36 40-28 62-12 70Q0 75 12 70C28 62 36 40 37 10C32 28 26 34 14 35Q0 31-14 35C-26 34-32 28-37 10Z", hair),
    shape("M-39 10C-46-28-28-52 0-52S46-28 39 10C37-4 34-14 28-20C10-26-10-26-28-20C-34-14-37-4-39 10Z", hair),
    eyes(him, hair, 4), smile("#a25a4a"));
};
return { patientFigure, doctorFigure, colleagueFigure, outsideFigure };
})();
