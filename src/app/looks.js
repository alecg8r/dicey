// In-game looks the player can try: table, where kept dice go, the bust, and
// how big every moment feels. Saved on this device and applied instantly.
import { pen, darken } from './sketch.js';

const KEY = 'dicey-looks';
export const LOOK_OPTIONS = [
  { key: 'table', label: 'Table', opts: [['paper', 'Paper'], ['felt', 'Felt'], ['poker', 'Poker'], ['night', 'Night']] },
  { key: 'kept', label: 'Kept dice', opts: [['row', 'Row'], ['sets', 'Sets'], ['mini', 'Corner']] },
  { key: 'bust', label: 'Bust', opts: [['stamp', 'Stamp'], ['sweep', 'Sweep'], ['sink', 'Sink']] },
  { key: 'feel', label: 'Feel', opts: [['calm', 'Calm'], ['lively', 'Lively'], ['big', 'Big']] },
];
const DEFAULT = { table: 'paper', kept: 'row', bust: 'stamp', feel: 'lively' };
export const FEEL_K = { calm: 0.55, lively: 1, big: 1.6 };

export function loadLooks() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    const out = { ...DEFAULT };
    for (const o of LOOK_OPTIONS) if (o.opts.some(([v]) => v === s[o.key])) out[o.key] = s[o.key];
    return out;
  } catch {
    return { ...DEFAULT };
  }
}
export function saveLooks(l) {
  try {
    localStorage.setItem(KEY, JSON.stringify(l));
  } catch {}
}

// The table drawn behind the 3D dice, stretched to the dice area (400 x 600 box).
function box(p, x0, y0, x1, y1, r) {
  const k = r * 0.3;
  return p.smooth([
    [x0 + r, y0], [(x0 + x1) / 2, y0], [x1 - r, y0], [x1 - k, y0 + k], [x1, y0 + r], [x1, (y0 + y1) / 2], [x1, y1 - r],
    [x1 - k, y1 - k], [x1 - r, y1], [(x0 + x1) / 2, y1], [x0 + r, y1], [x0 + k, y1 - k], [x0, y1 - r], [x0, (y0 + y1) / 2],
    [x0, y0 + r], [x0 + k, y0 + k],
  ], true, 8);
}
const TABLES = {
  felt: { rail: '#A97C55', cloth: '#DCE6D2', w: 14, r: 40, line: null },
  poker: { rail: '#3B3029', cloth: '#BFD9B5', w: 22, r: 70, line: '#FFFDF7' },
  night: { rail: '#6E4A2E', cloth: '#2F5D46', w: 14, r: 40, line: null },
};
export function tableArt(name) {
  const t = TABLES[name];
  if (!t) return '';
  const p = pen(31);
  p.shape(box(p, 6, 6, 394, 594, t.r).map(([x, y]) => [x + 3, y + 6]), { fill: '#6B655D', line: false, op: 0.16 });
  p.shape(box(p, 6, 6, 394, 594, t.r), { fill: t.rail, line: '#2A2723', w: 3, amp: 1.2 });
  p.shape(box(p, 6 + t.w, 6 + t.w, 394 - t.w, 594 - t.w, t.r - t.w * 0.6), { fill: t.cloth, line: darken(t.rail, 0.4), w: 2.4, amp: 1 });
  if (t.line) p.shape(box(p, 6 + t.w + 14, 6 + t.w + 14, 394 - t.w - 14, 594 - t.w - 14, t.r - t.w - 8), { line: t.line, w: 2, amp: 0.6 });
  return `<svg class="tbg" viewBox="0 0 400 600" preserveAspectRatio="none" aria-hidden="true">${p.done()}</svg>`;
}
