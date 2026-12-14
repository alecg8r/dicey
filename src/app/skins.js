// Dice skins (Dec 14): drawn in code, same Retro Slab letters. Used by the Shop
// previews, the 2D dice and the 3D dice textures. Prices/levels: engine/shop.ts.

import { LETTER_PATHS } from './letters.js';

const GREEN = '#2BD46A';
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
function veins(col, op, s = 3) {
  seed = s * 97 + 11;
  let o = '';
  for (let k = 0; k < 3; k++) {
    let x = rnd() * 100, y = -5, d = `M${x} ${y}`;
    for (let i = 0; i < 6; i++) { x += rnd() * 26 - 13; y += 20; d += ` Q${x + rnd() * 20 - 10} ${y - 10} ${x} ${y}`; }
    o += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${(0.6 + rnd() * 1.4).toFixed(1)}" opacity="${op}"/>`;
  }
  return o;
}
function facets() {
  const pts = [[0, 0], [50, 0], [100, 0], [100, 50], [100, 100], [50, 100], [0, 100], [0, 50]];
  const sh = ['#ffffff', '#cfe9fb', '#b6d9f0', '#f2fbff', '#dbeffd', '#a9d0ea', '#e8f6ff', '#c4e2f6'];
  let o = '';
  for (let i = 0; i < 8; i++) o += `<polygon points="${pts[i]} ${pts[(i + 1) % 8]} 50,50" fill="${sh[i]}" opacity=".85"/>`;
  return o + '<polygon points="30,30 70,30 70,70 30,70" fill="#f7fcff" opacity=".6"/>';
}

export const SKIN_LOOK = {
  classic: { body: '#fff', edge: '#3A3A3A', letter: '#141414', line: '#141414', shade: '#A3A3A3', note: 'The house dice.' },
  jet: { body: '#151515', edge: '#000', letter: '#fff', line: '#fff', shade: '#4a4a4a', rim: '#3a3a3a', note: 'Black die, white letters.' },
  marble: { body: '#f4f3f0', edge: '#6d6b67', letter: '#141414', line: '#141414', shade: '#b9b6b0', over: () => veins('#9b9891', 0.55), note: 'White stone, grey veins.' },
  carbon: {
    body: '#1d1d1d', edge: '#000', letter: '#fff', line: '#fff', shade: '#000', rim: '#3c3c3c', note: 'Woven carbon fiber.',
    defs: (id) => `<pattern id="${id}c" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#1b1b1b"/><rect width="4" height="4" fill="#2c2c2c"/><rect x="4" y="4" width="4" height="4" fill="#2c2c2c"/><rect width="4" height="1" fill="#3a3a3a"/><rect x="4" y="4" width="1" height="4" fill="#3a3a3a"/></pattern>`,
    fill: (id) => `url(#${id}c)`,
  },
  bmarble: { body: '#121212', edge: '#000', letter: '#fff', line: '#fff', shade: '#3c3c3c', rim: '#333', over: () => veins('#cfcfcf', 0.5) + veins('#d4af37', 0.6, 7), note: 'Black stone, gold veins.' },
  gold: {
    body: '#d4af37', edge: '#6b4f12', letter: '#141414', line: '#141414', shade: '#8a6a1c', note: 'Solid gold.',
    defs: (id) => `<linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b0"/><stop offset=".3" stop-color="#d9b13c"/><stop offset=".55" stop-color="#ffe58a"/><stop offset=".8" stop-color="#a87b1d"/><stop offset="1" stop-color="#e2c05a"/></linearGradient>`,
    fill: (id) => `url(#${id}g)`,
  },
  diamond: { body: '#eaf6ff', edge: '#6f8796', letter: '#141414', line: '#141414', shade: '#9db4c2', over: facets, note: 'Cut crystal. The top prize.' },
};
export const look = (id) => SKIN_LOOK[id] || SKIN_LOOK.classic;

let uid = 0;
const ROUND = 'M14 0 H86 Q100 0 100 14 V86 Q100 100 86 100 H14 Q0 100 0 86 V14 Q0 0 14 0Z';
const SQUARE = 'M0 0 H100 V100 H0Z';

// Body, pattern and letter for one face, in a 0..100 box.
function face(s, ch, shape) {
  const id = 'sk' + uid++;
  const d = LETTER_PATHS[ch] || '';
  const fill = s.fill ? s.fill(id) : s.body;
  return {
    defs: `${s.defs ? s.defs(id) : ''}<clipPath id="${id}x"><path d="${shape}"/></clipPath>`,
    body: `<path d="${shape}" fill="${fill}"/>` + (s.over ? `<g clip-path="url(#${id}x)">${s.over()}</g>` : '') +
      `<g transform="translate(50 49) scale(.92) translate(-50 -48.5)"><path d="${d}" transform="translate(3 3)" fill="${s.shade}" stroke="${s.shade}" stroke-width="2.6" stroke-linejoin="round"/>` +
      `<path d="${d}" fill="${s.letter}" stroke="${s.line}" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke fill"/></g>`,
  };
}

/** A die for the UI: rounded, with a thick bottom edge. `locked` adds the green rim. */
export function skinDie(id, ch, locked = false, cls = 'skd') {
  const s = look(id);
  const f = face(s, ch, ROUND);
  const rim = locked ? GREEN : s.rim;
  return `<svg class="${cls}" viewBox="-6 -6 112 120" aria-hidden="true"><defs>${f.defs}</defs><path d="${ROUND}" transform="translate(0 7)" fill="${s.edge}"/>${f.body}` +
    (rim ? `<path d="${ROUND}" fill="none" stroke="${rim}" stroke-width="${locked ? 6 : 2}"/>` : '') + '</svg>';
}

/** A flat die face (no edge) for the 2D dice. */
export function skinFace(id, ch, cls = 'lt') {
  const s = look(id);
  const f = face(s, ch, ROUND);
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true"><defs>${f.defs}</defs>${f.body}</svg>`;
}

/** Face textures for the 3D dice: a full square image per letter. */
export function skinImages(id, faces) {
  const s = look(id);
  return Promise.all(faces.map((ch) => new Promise((res) => {
    const f = face(s, ch, SQUARE);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 100 100"><defs>${f.defs}</defs>${f.body}</svg>`;
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  })));
}
