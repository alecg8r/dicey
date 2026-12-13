// Bet slider looks. Each draws into a 262 x 44 box (overflow visible) for a
// fill f from 0 to 1; the real <input type=range> sits on top, invisible.
import { letterAt } from './letters.js';

const INK = '#2A2723', PAPER = '#FFFDF7', RED = '#C81E3A';
export const NOTCHES = [0.1, 0.25, 0.5, 1];
const W = 262, Y = 22;

const wob = (x0, x1, y, amp, n, seed) => {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const r = Math.sin(seed * 97 + i * 12.9898) * 43758.5453;
    d += (i ? ' L' : 'M') + (x0 + ((x1 - x0) * i) / n).toFixed(1) + ' ' + (y + (r - Math.floor(r) - 0.5) * 2 * amp).toFixed(1);
  }
  return d;
};
const at = (f) => Math.max(0, Math.min(W, W * f));

// A chip lying flat, seen at an angle: the thumb for the chalk slider.
const flatChip = (x, col = RED) =>
  `<g transform="translate(${x.toFixed(1)} ${Y})">` +
  `<ellipse cx="1.5" cy="6" rx="27" ry="10" fill="${INK}" opacity=".18"/>` +
  `<path d="M-26 0 v5 a26 9.5 0 0 0 52 0 v-5" fill="#9A1730" stroke="${INK}" stroke-width="2.4"/>` +
  `<ellipse rx="26" ry="9.5" fill="${col}" stroke="${INK}" stroke-width="2.4"/>` +
  `<ellipse rx="15.5" ry="5.5" fill="none" stroke="${PAPER}" stroke-width="2.2"/></g>`;

// 1. Chalk line with notches and a red chip you slide along it.
function chalk(f, line = PAPER) {
  const x = at(f);
  return `<path d="${wob(0, W, Y, 1.2, 16, 1)}" stroke="${line}" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9"/>` +
    NOTCHES.map((v) => `<path d="M${W * v} ${Y - 8} L${W * v} ${Y + 8}" stroke="${line}" stroke-width="2.4" stroke-linecap="round"/>`).join('') +
    `<path d="${wob(0, Math.max(0.5, x), Y, 0.8, Math.max(1, Math.round(x / 20)), 2)}" stroke="${INK}" stroke-width="6" stroke-linecap="round" fill="none"/>` +
    flatChip(x);
}

// 2. Highlighter: a pencil capsule that fills with yellow marker; a $ die is the handle.
function marker(f) {
  const x = at(f);
  const cap = (x1) => `M12 ${Y - 11} L${x1 - 12} ${Y - 11} A11 11 0 0 1 ${x1 - 12} ${Y + 11} L12 ${Y + 11} A11 11 0 0 1 12 ${Y - 11} Z`;
  const die = `<g transform="translate(${x.toFixed(1)} ${Y}) rotate(-6)">` +
    `<rect x="-17" y="-13" width="34" height="34" rx="8" fill="${INK}" opacity=".18"/>` +
    `<rect x="-17" y="-17" width="34" height="38" rx="8" fill="#E4DED2" stroke="${INK}" stroke-width="2.4"/>` +
    `<rect x="-17" y="-17" width="34" height="34" rx="8" fill="${PAPER}" stroke="${INK}" stroke-width="2.4"/></g>` +
    letterAt('$', x, Y, 30, -6);
  return `<path d="${cap(W)}" fill="${PAPER}" stroke="${INK}" stroke-width="2.6"/>` +
    (x > 14 ? `<path d="${cap(Math.max(24, x + 6))}" fill="#FFD400" opacity=".85"/>` : '') +
    `<path d="${cap(W)}" fill="none" stroke="${INK}" stroke-width="2.6"/>` + die;
}

// 3. Chip row: ten chips; the ones you bet stand up in color, the rest are pencil rings.
function chips(f) {
  const n = 10, cols = ['#C81E3A', '#3FA34D', '#4FA8E0', '#8E6BD1', '#FF7A00'];
  const on = Math.max(1, Math.round(f * n));
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = 13 + (i * (W - 26)) / (n - 1);
    if (i < on) {
      const c = cols[Math.min(4, Math.floor((i / n) * 5))];
      s += `<g transform="translate(${x.toFixed(1)} ${Y - 3})"><ellipse cy="9" rx="13" ry="5" fill="${INK}" opacity=".16"/>` +
        `<path d="M-12 0 v5 a12 4.6 0 0 0 24 0 v-5" fill="${c}" stroke="${INK}" stroke-width="2"/>` +
        `<ellipse rx="12" ry="4.6" fill="${c}" stroke="${INK}" stroke-width="2"/><ellipse rx="6.5" ry="2.3" fill="none" stroke="${PAPER}" stroke-width="1.6"/></g>`;
    } else {
      s += `<ellipse cx="${x.toFixed(1)}" cy="${Y + 2}" rx="12" ry="4.6" fill="none" stroke="#5A544C" stroke-width="1.8" stroke-dasharray="0" opacity=".55"/>`;
    }
  }
  return s;
}

// 4. Ruler: a pencil line with ticks, filled in ink to your bet, with a pointer above.
function ruler(f, line = INK) {
  const x = at(f);
  let s = `<path d="${wob(0, W, Y + 6, 0.7, 14, 4)}" stroke="${line}" stroke-width="2.4" stroke-linecap="round" fill="none" opacity=".55"/>`;
  for (let i = 0; i <= 20; i++) {
    const v = i / 20, big = NOTCHES.includes(v) || v === 0;
    s += `<path d="M${(W * v).toFixed(1)} ${Y + 6} L${(W * v).toFixed(1)} ${Y + 6 - (big ? 12 : 6)}" stroke="${line}" stroke-width="${big ? 2.4 : 1.6}" stroke-linecap="round" opacity="${W * v <= x + 0.5 ? 1 : 0.45}"/>`;
  }
  s += `<path d="${wob(0, Math.max(0.5, x), Y + 6, 0.5, Math.max(1, Math.round(x / 18)), 5)}" stroke="${line}" stroke-width="5" stroke-linecap="round" fill="none"/>`;
  s += `<path d="M${(x - 9).toFixed(1)} ${Y - 16} L${(x + 9).toFixed(1)} ${Y - 16} L${x.toFixed(1)} ${Y - 3} Z" fill="${RED}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
  return s;
}

export const SLIDERS = {
  chalk: { name: 'Chalk + chip', draw: chalk },
  marker: { name: 'Marker', draw: marker },
  chips: { name: 'Chip row', draw: chips },
  ruler: { name: 'Ruler', draw: ruler },
};
