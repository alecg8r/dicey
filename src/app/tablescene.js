// My Table: a card table with the house's chips and two dice on the far edge,
// drawn in the same wobbly pencil hand as the faces (viewBox 0 100 390 550).
// The bet number, slider and length cards sit on top of the felt, so its
// footprint (x 30-360, y 212-624) must stay put. Several looks share it.
import { pen, darken } from './sketch.js';
import { letterAt } from './letters.js';

const INK = '#2A2723', PEN = '#5A544C', PAPER = '#FFFDF7';
const C = { $: '#3FA34D', D: '#4FA8E0', I: '#8E6BD1', R: '#C81E3A', Y: '#FFD400' };

// Colors the HTML on top of the felt should use for each look.
export const LOOKS = {
  felt: { name: 'Felt', text: INK, sub: PEN },
  round: { name: 'Poker', text: INK, sub: PEN },
  paper: { name: 'Paper', text: INK, sub: PEN },
  night: { name: 'Night', text: PAPER, sub: '#CFE3D3' },
};

function roundRect(p, x0, y0, x1, y1, r, per = 8) {
  const k = r * 0.3;
  return p.smooth([
    [x0 + r, y0], [(x0 + x1) / 2, y0], [x1 - r, y0], [x1 - k, y0 + k], [x1, y0 + r], [x1, (y0 + y1) / 2], [x1, y1 - r],
    [x1 - k, y1 - k], [x1 - r, y1], [(x0 + x1) / 2, y1], [x0 + r, y1], [x0 + k, y1 - k], [x0, y1 - r], [x0, (y0 + y1) / 2],
    [x0, y0 + r], [x0 + k, y0 + k],
  ], true, per);
}

// One chip seen from the side: rim band, top face, inner ring.
function chip(p, x, y, col) {
  p.shape(p.smooth([[x - 17, y], [x - 17, y + 7], [x, y + 12], [x + 17, y + 7], [x + 17, y]], false, 5),
    { fill: darken(col, 0.18), line: darken(col, 0.5), w: 2, amp: 0.5 });
  p.shape(p.ell(x, y, 17, 6.5, 22), { fill: col, line: darken(col, 0.5), w: 2, amp: 0.5 });
  p.shape(p.ell(x, y, 10, 3.6, 16), { line: PAPER, w: 1.8, amp: 0.4 });
}
function stacks(p, y0, shadow) {
  [[134, C.R, 6], [172, C.$, 9], [210, C.D, 7], [248, C.I, 4]].forEach(([x, col, n]) => {
    p.shape(p.ell(x + 3, y0 + 8, 19, 6, 18), { fill: shadow, line: false, op: 0.25 });
    for (let i = 0; i < n; i++) chip(p, x, y0 - i * 8.5, col);
  });
}

// A die like the ones in the game: white face, a thin side showing below,
// a clean ink outline and the slab letter sized to sit inside the face.
function die(p, x, y, rot, letter, col, shadow = '#3E2A1A') {
  const r = (rot * Math.PI) / 180, k = Math.cos(r), s = Math.sin(r), h = 22;
  const place = (pts, dx = 0, dy = 0) => pts.map(([a, b]) => [x + a * k - b * s + dx, y + a * s + b * k + dy]);
  const sq = roundRect(p, -h, -h, h, h, 9, 6);
  p.shape(place(sq, 4, 9), { fill: shadow, line: false, op: 0.2 });
  p.shape(place(sq, 0, 5), { fill: '#E4DED2', line: INK, w: 2.6, amp: 0.25 });
  p.shape(place(sq), { fill: PAPER, line: INK, w: 2.6, amp: 0.25 });
  p.raw(letterAt(letter, x, y, 40, rot, col));
}

function felt() {
  const p = pen(97), wood = '#A97C55', cloth = '#DCE6D2';
  p.shape(roundRect(p, 14, 196, 376, 640, 48).map(([x, y]) => [x + 4, y + 7]), { fill: '#6B655D', line: false, op: 0.16 });
  p.shape(roundRect(p, 14, 196, 376, 640, 48), { fill: wood, line: INK, w: 3, amp: 1.4 });
  p.shape(roundRect(p, 30, 212, 360, 624, 34), { fill: cloth, line: darken(wood, 0.45), w: 2.4, amp: 1.2 });
  stacks(p, 200, '#3E2A1A');
  die(p, 76, 186, -8, '$', C.$);
  die(p, 314, 188, 7, 'D', C.D);
  return p.done();
}

// Poker table: thick padded rail around brighter felt, with a thin inner line.
function round() {
  const p = pen(41), rail = '#3B3029', cloth = '#BFD9B5';
  p.shape(roundRect(p, 8, 190, 382, 646, 96).map(([x, y]) => [x + 4, y + 8]), { fill: '#6B655D', line: false, op: 0.18 });
  p.shape(roundRect(p, 8, 190, 382, 646, 96), { fill: rail, line: INK, w: 3, amp: 1 });
  p.shape(roundRect(p, 30, 212, 360, 624, 78), { fill: cloth, line: INK, w: 2.4, amp: 0.8 });
  p.shape(roundRect(p, 46, 228, 344, 608, 64), { line: PAPER, w: 2, amp: 0.6 });
  stacks(p, 200, '#000000');
  die(p, 58, 222, -10, '$', C.$, '#000000');
  die(p, 332, 224, 9, 'D', C.D, '#000000');
  return p.done();
}

// Paper: no table, just a pencil board like the game screen.
function paper() {
  const p = pen(13);
  p.shape(roundRect(p, 30, 212, 360, 624, 30).map(([x, y]) => [x + 4, y + 6]), { fill: '#6B655D', line: false, op: 0.12 });
  p.shape(roundRect(p, 30, 212, 360, 624, 30), { fill: '#FBF6EA', line: INK, w: 2.8, amp: 1 });
  stacks(p, 200, '#6B655D');
  die(p, 76, 194, -8, '$', C.$, '#6B655D');
  die(p, 314, 196, 7, 'D', C.D, '#6B655D');
  return p.done();
}

// Night: a dark casino felt with a darker wood rail.
function night() {
  const p = pen(97), wood = '#6E4A2E', cloth = '#2F5D46';
  p.shape(roundRect(p, 14, 196, 376, 640, 48).map(([x, y]) => [x + 4, y + 7]), { fill: '#2A2723', line: false, op: 0.22 });
  p.shape(roundRect(p, 14, 196, 376, 640, 48), { fill: wood, line: INK, w: 3, amp: 1.4 });
  p.shape(roundRect(p, 30, 212, 360, 624, 34), { fill: cloth, line: INK, w: 2.4, amp: 1.2 });
  stacks(p, 200, '#000000');
  die(p, 76, 186, -8, '$', C.$, '#000000');
  die(p, 314, 188, 7, 'D', C.D, '#000000');
  return p.done();
}

const MAKERS = { felt, round, paper, night };
export const tableScene = (look = 'felt') => (MAKERS[look] || felt)();
export const TABLE_SCENE = tableScene('round');
