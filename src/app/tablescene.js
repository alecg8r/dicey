// My Table: a felt card table with the house's chips and two dice on the far edge,
// drawn in the same wobbly pencil hand as the faces (viewBox 0 100 390 550).
// The bet number, chalk line and length cards sit on top of the felt, so its
// footprint (x 30-360, y 212-624) must stay put.
import { pen, darken } from './sketch.js';

const INK = '#2A2723', PEN = '#5A544C', PAPER = '#FFFDF7';
const C = { $: '#3FA34D', D: '#4FA8E0', I: '#8E6BD1', R: '#C81E3A', Y: '#FFD400' };

function roundRect(p, x0, y0, x1, y1, r) {
  const k = r * 0.3;
  return p.smooth([
    [x0 + r, y0], [(x0 + x1) / 2, y0], [x1 - r, y0], [x1 - k, y0 + k], [x1, y0 + r], [x1, (y0 + y1) / 2], [x1, y1 - r],
    [x1 - k, y1 - k], [x1 - r, y1], [(x0 + x1) / 2, y1], [x0 + r, y1], [x0 + k, y1 - k], [x0, y1 - r], [x0, (y0 + y1) / 2],
    [x0, y0 + r], [x0 + k, y0 + k],
  ], true, 8);
}

function scene() {
  const p = pen(97), wood = '#A97C55', felt = '#DCE6D2';
  // table: soft shadow, wood rim, then flat felt
  p.shape(roundRect(p, 14, 196, 376, 640, 48).map(([x, y]) => [x + 4, y + 7]), { fill: '#6B655D', line: false, op: 0.16 });
  p.shape(roundRect(p, 14, 196, 376, 640, 48), { fill: wood, line: INK, w: 3, amp: 1.4 });
  p.shape(roundRect(p, 30, 212, 360, 624, 34), { fill: felt, line: darken(wood, 0.45), w: 2.4, amp: 1.2 });
  // chalk arc above the bet
  p.raw('<path d="M74 300 C124 285 266 285 316 300" stroke="#FFFDF7" stroke-width="2.4" stroke-dasharray="2 8" stroke-linecap="round" fill="none" opacity=".9"/>');

  // the house's chips, stacked on the far rim
  const chip = (x, y, col) => {
    p.shape(p.smooth([[x - 17, y], [x - 17, y + 7], [x, y + 12], [x + 17, y + 7], [x + 17, y]], false, 5),
      { fill: darken(col, 0.18), line: darken(col, 0.5), w: 2, amp: 0.5 });
    p.shape(p.ell(x, y, 17, 6.5, 22), { fill: col, line: darken(col, 0.5), w: 2, amp: 0.5 });
    p.shape(p.ell(x, y, 10, 3.6, 16), { line: PAPER, w: 1.8, amp: 0.4 });
  };
  [[134, C.R, 6], [172, C.$, 9], [210, C.D, 7], [248, C.I, 4]].forEach(([x, col, n]) => {
    p.shape(p.ell(x + 3, 208, 19, 6, 18), { fill: '#3E2A1A', line: false, op: 0.25 });
    for (let i = 0; i < n; i++) chip(x, 200 - i * 8.5, col);
  });

  // two dice resting on the rim corners
  const die = (x, y, rot, letter, col) => {
    const r = (rot * Math.PI) / 180, k = Math.cos(r), s = Math.sin(r), h = 24;
    const sq = roundRect(p, -h, -h, h, h, 11).map(([a, b]) => [x + a * k - b * s, y + a * s + b * k]);
    p.shape(sq.map(([a, b]) => [a + 3, b + 5]), { fill: '#3E2A1A', line: false, op: 0.22 });
    p.shape(sq, { fill: PAPER, line: PEN, w: 2.8, amp: 0.9 });
    p.raw(`<text x="${x}" y="${y + 13}" transform="rotate(${rot} ${x} ${y})" text-anchor="middle" font-family="'Cabin Sketch', cursive" font-weight="700" font-size="40" fill="${col}" stroke="${INK}" stroke-width="1.6" paint-order="stroke fill">${letter}</text>`);
  };
  die(74, 176, -12, '$', C.$);
  die(316, 180, 10, 'D', C.D);
  return p.done();
}

export const TABLE_SCENE = scene();
