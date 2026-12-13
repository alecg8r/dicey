// Hand-drawn portraits: the 8 ladder opponents, the My Table art and you.
// Flat color under a wobbly pencil outline, drawn by sketch.js. Coordinates are
// 0-100; each portrait is a head and shoulders bust framed by faceSvg.
import { pen, darken } from './sketch.js';
import { letterAt } from './letters.js';

const INK = '#2A2723';
const PEN = '#5A544C';
const PAPER = '#FFFDF7';
const C = { $: '#3FA34D', D: '#4FA8E0', I: '#8E6BD1', R: '#C81E3A', E: '#FF7A00', Y: '#FFD400' };

const body = (p, col) =>
  p.shape(p.smooth([[9, 97], [11, 89], [26, 82], [50, 79], [74, 82], [89, 89], [91, 97], [70, 98], [50, 98.5], [30, 98]]), { fill: col, line: darken(col, 0.4) });

// Head with a soft flat shadow down the right cheek.
function head(p, cx, cy, rx, ry, skin, pts) {
  const outline = pts || p.ell(cx, cy, rx, ry, 30);
  p.shape(outline, { fill: skin, line: false });
  const outer = [], inner = [];
  for (let a = -0.85; a <= 1.35; a += 0.15) outer.push([cx + rx * 0.97 * Math.cos(a), cy + ry * 0.97 * Math.sin(a)]);
  for (let a = 1.35; a >= -0.85; a -= 0.15) inner.push([cx - rx * 0.28 + rx * 0.98 * Math.cos(a), cy + ry * 0.98 * Math.sin(a)]);
  p.shape(outer.concat(inner), { fill: darken(skin, 0.1), line: false });
  p.shape(outline, { line: PEN, w: 2.4 });
}
const ears = (p, y, skin, l = 28, r = 72) => {
  p.shape(p.ell(l, y, 4, 6), { fill: skin, line: PEN, w: 2, amp: 0.3 });
  p.shape(p.ell(r, y, 4, 6), { fill: skin, line: PEN, w: 2, amp: 0.3 });
};
const V = (p, col = PAPER, a = 40, b = 60, low = 92) => p.shape([[a, 79], [50, low], [b, 79]], { fill: col, line: PEN, w: 1.8 });

function tony() {
  const p = pen(11), skin = '#F3D9B8';
  body(p, '#B9B3A8');
  p.line([[42, 81], [41, 90]], PEN, 1.6); p.line([[58, 81], [59, 90]], PEN, 1.6);
  ears(p, 54, skin);
  head(p, 50, 52, 22, 25, skin);
  // backwards cap: brim pokes out behind on the left
  p.shape(p.smooth([[30, 37], [18, 37], [14, 41], [18, 44], [30, 43]]), { fill: C.D, line: darken(C.D, 0.45), w: 2.2 });
  p.shape(p.smooth([[27, 44], [28, 32], [37, 24], [50, 21], [63, 24], [72, 32], [73, 44], [62, 40], [50, 39], [38, 40]]), { fill: C.D, line: darken(C.D, 0.45), w: 2.4 });
  p.dot(50, 21.5, 2, darken(C.D, 0.45));
  p.line([[36, 49], [44, 46]], INK, 2.4); p.line([[56, 46], [64, 49]], INK, 2.4);
  p.dot(41, 54, 2.4); p.dot(59, 54, 2.4);
  p.line([[41, 67], [45, 65], [50, 67], [55, 65], [59, 67]], INK, 2.2);
  p.shape(p.smooth([[76, 40], [79, 47], [76, 50], [73, 47]]), { fill: C.D, line: darken(C.D, 0.4), w: 1.6 });
  return p.done();
}

function deb() {
  const p = pen(17), skin = '#E8C39E', hair = '#E0502F';
  // big curly hair behind the head
  for (const [x, y, r] of [[28, 34, 9], [24, 48, 9], [26, 62, 8], [36, 24, 9], [50, 20, 10], [64, 24, 9], [72, 34, 9], [76, 48, 9], [74, 62, 8], [30, 72, 6], [70, 72, 6]])
    p.shape(p.ell(x, y, r, r * 0.92, 16), { fill: hair, line: darken(hair, 0.4), w: 2, amp: 0.4 });
  body(p, '#5B83B8');
  V(p, PAPER, 42, 58, 88);
  p.line([[34, 82], [40, 92]], darken('#5B83B8', 0.4), 1.6); p.line([[66, 82], [60, 92]], darken('#5B83B8', 0.4), 1.6);
  head(p, 50, 52, 21, 24, skin);
  // bangs over the forehead
  for (const [x, y] of [[38, 33], [47, 30], [56, 31], [64, 35]]) p.shape(p.ell(x, y, 7, 6, 14), { fill: hair, line: darken(hair, 0.4), w: 2, amp: 0.35 });
  p.shape(p.ell(29, 62, 3.2, 4, 14), { line: darken(C.Y, 0.25), w: 2, amp: 0.2 });
  p.shape(p.ell(71, 62, 3.2, 4, 14), { line: darken(C.Y, 0.25), w: 2, amp: 0.2 });
  p.line([[36, 44], [41, 41], [46, 43]], INK, 2.3); p.line([[54, 43], [59, 41], [64, 44]], INK, 2.3);
  p.dot(41, 50, 2.3); p.dot(59, 50, 2.3);
  // wide open grin
  p.shape(p.smooth([[38, 60], [50, 61], [62, 60], [58, 69], [50, 72], [42, 69]]), { fill: PAPER, line: INK, w: 2.2, amp: 0.3 });
  p.line([[39, 62], [61, 62]], PEN, 1.2);
  return p.done();
}

function prof() {
  const p = pen(23), skin = '#F1D3C2';
  body(p, '#9B6B45');
  V(p);
  p.shape(p.smooth([[50, 81], [40, 76], [39, 85], [50, 81], [61, 76], [61, 85]]), { fill: C.R, line: darken(C.R, 0.35), w: 2 });
  for (const [x, y] of [[29, 46], [27, 54], [31, 39], [71, 46], [73, 54], [69, 39]]) p.shape(p.ell(x, y, 6, 5, 14), { fill: '#E6E1D8', line: PEN, w: 1.8 });
  head(p, 50, 50, 20, 26, skin);
  p.line([[37, 24], [43, 22]], PEN, 1.2);
  p.shape(p.ell(41, 52, 7, 7, 24), { line: INK, w: 2.2, amp: 0.25 });
  p.shape(p.ell(59, 52, 7, 7, 24), { line: INK, w: 2.2, amp: 0.25 });
  p.line([[48, 51], [52, 51]], INK, 1.8);
  p.dot(41, 52, 1.8); p.dot(59, 52, 1.8);
  p.line([[34, 42], [46, 42]], '#8E897F', 3.2); p.line([[54, 42], [66, 42]], '#8E897F', 3.2);
  p.line([[44, 67], [56, 67]], INK, 2.2);
  return p.done();
}

function lou() {
  const p = pen(31), skin = '#D9A77E', hat = '#2F7A3A';
  body(p, C.$);
  p.shape([[38, 79], [50, 88], [42, 92], [34, 82]], { fill: darken(C.$, 0.15), line: darken(C.$, 0.4), w: 1.8 });
  p.shape([[62, 79], [50, 88], [58, 92], [66, 82]], { fill: darken(C.$, 0.15), line: darken(C.$, 0.4), w: 1.8 });
  ears(p, 54, skin);
  head(p, 50, 53, 21, 24, skin);
  // fedora with a band and a clover tucked in
  p.shape(p.smooth([[18, 39], [30, 35], [50, 34], [70, 35], [82, 39], [70, 42], [50, 42], [30, 42]]), { fill: hat, line: darken(hat, 0.45), w: 2.3 });
  p.shape(p.smooth([[31, 37], [32, 24], [42, 18], [50, 21], [58, 18], [68, 24], [69, 37], [50, 36]]), { fill: hat, line: darken(hat, 0.45), w: 2.4 });
  p.shape([[31, 31], [69, 31], [69.5, 36.5], [30.5, 36.5]], { fill: INK, line: false });
  for (const [x, y] of [[61, 30], [65, 30], [63, 28], [63, 32]]) p.shape(p.ell(x, y, 2, 2, 10), { fill: '#7CD36B', line: darken(C.$, 0.4), w: 1.2, amp: 0.15 });
  // wink and a sly grin
  p.line([[36, 49], [45, 48]], INK, 2.4); p.line([[55, 47], [64, 50]], INK, 2.4);
  p.dot(41, 55, 2.3); p.line([[55, 56], [59, 54], [63, 56]], INK, 2.2);
  p.line([[42, 66], [50, 68], [59, 64]], INK, 2.3);
  for (const [x, y] of [[40, 71], [45, 73], [50, 74], [55, 73], [60, 71], [43, 70], [57, 70]]) p.dot(x, y, 0.6, darken(skin, 0.45));
  return p.done();
}

function rosa() {
  const p = pen(37), skin = '#C98E62', hair = '#2E2A28';
  p.shape(p.ell(50, 22, 9, 8, 18), { fill: hair, line: INK, w: 2.2, amp: 0.35 }); // bun
  body(p, '#8E2F45');
  V(p, PAPER, 41, 59, 90);
  p.dot(50, 85, 1.4, PEN);
  p.shape(p.smooth([[27, 56], [27, 36], [38, 28], [50, 26], [62, 28], [73, 36], [73, 56], [66, 40], [50, 36], [34, 40]]), { fill: hair, line: INK, w: 2.2 });
  head(p, 50, 53, 20, 24, skin);
  p.shape(p.smooth([[30, 46], [33, 34], [42, 30], [50, 31], [58, 30], [67, 34], [70, 46], [62, 38], [50, 36], [38, 38]]), { fill: hair, line: INK, w: 2.2 });
  p.dot(30, 62, 2.2, darken(C.Y, 0.15)); p.dot(70, 62, 2.2, darken(C.Y, 0.15));
  // calm, eyes closed, small smile
  p.line([[37, 53], [41, 55], [45, 53]], INK, 2.3); p.line([[55, 53], [59, 55], [63, 53]], INK, 2.3);
  p.line([[38, 47], [45, 46]], INK, 1.8); p.line([[55, 46], [62, 47]], INK, 1.8);
  p.line([[44, 66], [50, 68], [56, 66]], INK, 2.2);
  return p.done();
}

function victor() {
  const p = pen(53), skin = '#B97A50', hair = '#1F1B1A';
  body(p, C.I);
  V(p, '#1F1B1A', 40, 60, 92);
  p.shape([[40, 79], [34, 82], [44, 92]], { fill: darken(C.I, 0.2), line: darken(C.I, 0.45), w: 1.8 });
  p.shape([[60, 79], [66, 82], [56, 92]], { fill: darken(C.I, 0.2), line: darken(C.I, 0.45), w: 1.8 });
  p.line([[41, 80], [45, 87], [50, 89], [55, 87], [59, 80]], darken(C.Y, 0.1), 2.6); // gold chain
  ears(p, 55, skin);
  head(p, 50, 54, 21, 24, skin);
  // tall slick pompadour
  p.shape(p.smooth([[28, 50], [27, 36], [34, 22], [48, 15], [64, 17], [74, 28], [73, 48], [68, 36], [58, 31], [44, 32], [34, 38]]), { fill: hair, line: INK, w: 2.3 });
  p.line([[40, 22], [52, 18], [62, 21]], PEN, 1.4);
  p.line([[36, 47], [44, 45]], INK, 2.4); p.line([[55, 44], [60, 41], [65, 44]], INK, 2.4);
  p.dot(41, 52, 2.3); p.dot(59, 51, 2.3);
  // big curled mustache over a grin
  p.shape(p.smooth([[50, 61], [42, 59], [34, 62], [30, 58], [32, 64], [40, 65], [50, 63], [60, 65], [68, 64], [70, 58], [66, 62], [58, 59]]), { fill: hair, line: INK, w: 1.8, amp: 0.3 });
  p.shape(p.smooth([[42, 66], [50, 67], [58, 66], [54, 71], [46, 71]]), { fill: PAPER, line: INK, w: 2, amp: 0.25 });
  // sparkle
  p.shape([[80, 26], [82, 31], [87, 33], [82, 35], [80, 40], [78, 35], [73, 33], [78, 31]], { fill: C.Y, line: darken(C.Y, 0.35), w: 1.6, amp: 0.2 });
  return p.done();
}

function ice() {
  const p = pen(61), skin = '#7A4B2E';
  body(p, '#262B33');
  p.shape(p.smooth([[36, 82], [38, 74], [50, 72], [62, 74], [64, 82], [50, 84]]), { fill: '#262B33', line: '#11151A', w: 2.2 }); // turtleneck
  ears(p, 54, skin);
  head(p, 50, 52, 21, 25, skin);
  p.shape(p.smooth([[29.5, 44], [31, 32], [40, 27], [50, 26], [60, 27], [69, 32], [70.5, 44], [64, 35], [50, 32], [36, 35]]), { fill: '#1A1716', line: INK, w: 2 });
  // wide black shades with an icy glint
  p.shape(p.smooth([[30, 47], [49, 47], [47, 56], [34, 56]]), { fill: '#16181C', line: INK, w: 2.2, amp: 0.25 });
  p.shape(p.smooth([[51, 47], [70, 47], [66, 56], [53, 56]]), { fill: '#16181C', line: INK, w: 2.2, amp: 0.25 });
  p.line([[47, 48], [53, 48]], INK, 2.2);
  p.line([[35, 50], [39, 49]], C.D, 1.8); p.line([[56, 50], [60, 49]], C.D, 1.8);
  p.line([[43, 66], [57, 66]], INK, 2.3);
  p.line([[78, 30], [78, 42]], C.D, 1.6); p.line([[73, 33], [83, 39]], C.D, 1.6); p.line([[73, 39], [83, 33]], C.D, 1.6); // snowflake
  return p.done();
}

function don() {
  const p = pen(42), skin = '#EBCFAE';
  body(p, '#3B3B45');
  p.shape([[42, 79], [50, 92], [58, 79]], { fill: PAPER, line: PEN, w: 1.8 });
  p.shape([[48, 82], [52, 82], [53, 94], [50, 97], [47, 94]], { fill: C.R, line: darken(C.R, 0.3), w: 1.6 });
  p.shape(p.smooth([[66, 88], [74, 86], [75, 90], [67, 92]]), { fill: C.R, line: darken(C.R, 0.3), w: 1.6 });
  const jowl = p.smooth([[50, 24], [67, 27], [76, 40], [79, 56], [75, 70], [63, 78], [50, 79], [37, 78], [25, 70], [21, 56], [24, 40], [33, 27]]);
  head(p, 50, 51, 28, 27, skin, jowl);
  p.shape(p.smooth([[23, 44], [25, 30], [36, 20], [50, 17], [64, 20], [75, 30], [77, 44], [70, 34], [58, 30], [44, 30], [32, 34]]), { fill: '#A8A39B', line: '#55524D', w: 2.3 });
  p.line([[33, 44], [46, 47]], INK, 4.2); p.line([[54, 47], [67, 44]], INK, 4.2);
  p.line([[37, 52], [44, 53]], INK, 2.4); p.line([[56, 53], [63, 52]], INK, 2.4);
  p.shape(p.ell(50, 60, 4.5, 4, 16), { fill: '#E3B892', line: PEN, w: 1.8, amp: 0.25 });
  p.line([[31, 61], [35, 71]], PEN, 1.6); p.line([[69, 61], [65, 71]], PEN, 1.6);
  p.line([[42, 70], [50, 71], [56, 69]], INK, 2.2);
  p.shape([[55, 69], [74, 73], [73, 77], [54, 73]], { fill: '#8A5A3B', line: '#5A3A22', w: 1.8 });
  p.shape([[72.5, 72.6], [76, 73.4], [75, 77.4], [71.5, 76.6]], { fill: C.E, line: darken(C.E, 0.3), w: 1.4 });
  p.line([[77, 70], [80, 64], [77, 59], [81, 53]], '#A39E94', 1.6);
  return p.done();
}

// My Table: your own felt with a chip stack and two dice.
function table() {
  const p = pen(71);
  p.shape(p.ell(50, 70, 44, 20, 36), { fill: '#7A4E2E', line: darken('#7A4E2E', 0.4), w: 2.4 });
  p.shape(p.ell(50, 67, 38, 15, 36), { fill: '#6FA266', line: darken('#6FA266', 0.4), w: 2 });
  p.shape(p.ell(50, 67, 30, 10, 30), { line: '#E9F1DF', w: 1.4, amp: 0.4 }); // chalk line
  const chip = (x, y, col) => {
    p.shape(p.smooth([[x - 9, y], [x - 9, y + 4], [x, y + 7], [x + 9, y + 4], [x + 9, y]]), { fill: darken(col, 0.2), line: darken(col, 0.45), w: 1.6, amp: 0.2 });
    p.shape(p.ell(x, y, 9, 3.6, 18), { fill: col, line: darken(col, 0.45), w: 1.6, amp: 0.2 });
    p.shape(p.ell(x, y, 5, 2, 14), { line: PAPER, w: 1.2, amp: 0.15 });
  };
  [C.R, C.D, C.R, C.$, C.R].forEach((c, i) => chip(30, 62 - i * 5.2, c));
  chip(44, 70, C.D);
  const die = (x, y, rot, letter, col) => {
    const r = (rot * Math.PI) / 180, k = Math.cos(r), s = Math.sin(r);
    const sq = [[-9, -9], [9, -9], [9, 9], [-9, 9]].map(([a, b]) => [x + a * k - b * s, y + a * s + b * k]);
    p.shape(sq.map(([a, b]) => [a + 1.5, b + 2]), { fill: '#3E5E3A', line: false, op: 0.35 });
    p.shape(sq, { fill: PAPER, line: PEN, w: 2.2, amp: 0.3 });
    p.raw(letterAt(letter, x, y, 20, rot, col));
  };
  die(60, 56, -10, '$', C.$);
  die(77, 64, 12, 'D', C.D);
  return p.done();
}

// You: the player, with the most aura at the table.
function you() {
  const p = pen(83), skin = '#F5DCC6', hair = '#3B2A20';
  // glow behind: a soft halo and a spiky burst
  p.shape(p.ell(50, 54, 43, 41, 36), { fill: "#FFF1A8", line: false, op: 0.85 });
  const burst = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2, r = i % 2 ? 31 : 38 + (i % 4 === 0 ? 4 : 0);
    return [50 + r * Math.cos(a), 52 + r * Math.sin(a)];
  });
  p.shape(burst, { fill: C.Y, line: darken(C.Y, 0.25), w: 1.6, amp: 0.3, op: 0.9 });
  body(p, '#1F1D1B');
  p.shape([[40, 79], [33, 82], [42, 90]], { fill: C.E, line: darken(C.E, 0.4), w: 1.8 }); // jacket collar lining
  p.shape([[60, 79], [67, 82], [58, 90]], { fill: C.E, line: darken(C.E, 0.4), w: 1.8 });
  V(p, PAPER, 42, 58, 90);
  p.line([[42, 80], [46, 86], [50, 87.5], [54, 86], [58, 80]], darken(C.Y, 0.1), 2.6);
  ears(p, 54, skin, 29, 71);
  head(p, 50, 53, 21, 24, skin);
  // clean fade with a swept top
  p.shape(p.smooth([[29, 48], [29, 34], [36, 25], [48, 19], [62, 20], [71, 29], [71, 48], [67, 38], [60, 34], [48, 35], [36, 38]]), { fill: hair, line: INK, w: 2.2 });
  p.line([[38, 27], [50, 22], [62, 24]], PEN, 1.4);
  p.dot(71.5, 59, 1.4, '#BFE6FF'); // stud
  // confident: one brow up, half-lidded eyes, smirk
  p.line([[36, 46], [44, 45]], INK, 2.6); p.line([[55, 44], [60, 41], [65, 43]], INK, 2.6);
  p.line([[37, 52], [44, 52]], INK, 2.2); p.dot(41, 53.6, 2); p.line([[56, 51], [63, 51]], INK, 2.2); p.dot(60, 52.6, 2);
  p.line([[43, 66], [52, 67], [58, 63]], INK, 2.4);
  // sparkles
  for (const [x, y, s] of [[17, 30, 4], [83, 25, 5], [85, 64, 3.5]])
    p.shape([[x, y - s * 1.6], [x + s * 0.4, y - s * 0.4], [x + s * 1.6, y], [x + s * 0.4, y + s * 0.4], [x, y + s * 1.6], [x - s * 0.4, y + s * 0.4], [x - s * 1.6, y], [x - s * 0.4, y - s * 0.4]], { fill: PAPER, line: darken(C.Y, 0.3), w: 1.6, amp: 0.15 });
  return p.done();
}

export const FACES = [tony(), deb(), prof(), lou(), rosa(), victor(), ice(), don()];
export const HOUSE = table();
// Risk: two big dice mid-tumble, yours against the dealer's.
function risk() {
  const p = pen(88);
  const die = (x, y, rot, letter, col) => {
    const r = (rot * Math.PI) / 180, k = Math.cos(r), s = Math.sin(r);
    const q = 17, c = 13;
    const sq = [[-c, -q], [c, -q], [q, -c], [q, c], [c, q], [-c, q], [-q, c], [-q, -c]].map(([a, b]) => [x + a * k - b * s, y + a * s + b * k]);
    p.shape(sq.map(([a, b]) => [a + 2.5, b + 3.5]), { fill: '#2A2723', line: false, op: 0.18 });
    p.shape(sq, { fill: PAPER, line: PEN, w: 2.6, amp: 0.35 });
    p.raw(letterAt(letter, x, y, 34, rot, col));
  };
  die(31, 52, -14, '$', C.$);
  die(70, 64, 11, 'D', C.D);
  return p.done();
}
export const RISK = risk();
export const YOU = you();

export const faceSvg = (inner, size, dim = false) =>
  `<svg width="${size}" height="${size}" viewBox="6 13 88 88" aria-hidden="true" style="overflow:visible;opacity:${dim ? 0.45 : 1}">${inner}</svg>`;
