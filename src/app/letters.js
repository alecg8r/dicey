// Dice letters: Retro Slab (Alfa Slab One, SIL Open Font License), baked to
// paths in a 100x100 die-face box so they look the same everywhere and never
// wait on a web font. Drawn as: ink block shadow, then the colored letter with
// an ink outline.

import { COLORS, INK, SHADE } from './theme.js';

export const LETTER_PATHS = {
  "$": "M45.4 83.3L45.4 75.3Q40.2 75 35.7 73.9Q31.2 72.9 28.8 71.8L28.8 58.6L43.5 58.6Q43.5 60.7 44.4 61.6Q45.3 62.5 47.7 62.5Q49.8 62.5 50.8 61.9Q51.7 61.2 51.7 59.9Q51.7 58.9 50.9 58.2Q50.1 57.4 47.9 56.6Q40.4 53.8 36.4 51.5Q32.4 49.2 30.3 46Q28.2 42.8 28.2 37.7Q28.2 30.8 32.2 26.8Q36.2 22.8 45.4 21.8L45.4 14.1L54.1 14.1L54.1 21.7Q59.6 22 64 23.3Q68.4 24.5 70.5 25.8L70.5 37.8L56.5 37.8Q56.5 34.5 52.8 34.5Q50.6 34.5 49.6 35Q48.7 35.6 48.7 37Q48.7 38.1 49.5 38.6Q50.4 39.1 52.8 39.9Q59.1 41.9 63 43.9Q66.9 46 69.3 49.4Q71.8 52.8 71.8 58.3Q71.8 65.9 67.3 70.2Q62.8 74.4 54.1 75.2L54.1 83.3",
  "D": "M24.3 74.5L24.3 63.5L27.6 63.5L27.6 33.5L24.3 33.5L24.3 22.5L51.4 22.5Q62.6 22.5 69.1 28.6Q75.7 34.7 75.7 48.5Q75.7 62.3 69.1 68.4Q62.6 74.5 51.4 74.5L24.3 74.5M46.3 63.5L50.2 63.5Q52.5 63.5 53.6 62.3Q54.7 61.1 54.7 58.6L54.7 38.4Q54.7 33.5 50.2 33.5L46.3 33.5",
  "I": "M62.7 74.5L37.3 74.5L37.3 63.5L40.6 63.5L40.6 33.5L37.3 33.5L37.3 22.5L62.7 22.5L62.7 33.5L59.4 33.5L59.4 63.5L62.7 63.5",
  "C": "M53.3 75.4Q40.6 75.4 33.8 69Q26.9 62.6 26.9 48.5Q26.9 21.6 53.1 21.6Q59.5 21.6 64.9 23.1Q70.4 24.6 73.1 26.5L73.1 43.2L57 43.2L57 38.4Q57 35.9 55.9 34.7Q54.7 33.5 52.5 33.5Q50.2 33.5 49.1 34.7Q47.9 35.9 47.9 38.4L47.9 58.6Q47.9 61.1 49.1 62.3Q50.2 63.5 52.5 63.5Q54.7 63.5 55.9 62.3Q57 61.1 57 58.6L57 53.2L73.1 53.2L73.1 70.5Q70.3 72.4 64.9 73.9Q59.6 75.4 53.3 75.4",
  "E": "M72.6 74.5L27.4 74.5L27.4 63.5L30.8 63.5L30.8 33.5L27.4 33.5L27.4 22.5L72.6 22.5L72.6 42.7L57.6 42.7L57.6 33.5L49.5 33.5L49.5 44L55.4 44L55.4 51.6L49.5 51.6L49.5 63.5L57.6 63.5L57.6 53L72.6 53",
  "Y": "M54.6 33.5L54.6 22.5L75.1 22.5L75.1 33.5L72.5 33.5L59.6 56.6L59.6 63.5L62.9 63.5L62.9 74.5L37.5 74.5L37.5 63.5L40.8 63.5L40.8 56.6L27.5 33.5L24.9 33.5L24.9 22.5L50.7 22.5L50.7 33.5L48.4 33.5L52.3 43.8L53 43.8L57 33.5"
};

const SHADOW = 3; // block shadow offset, in face units
const LINE = 2.6; // ink outline width, in face units

// SVG markup for one letter, in face units (0..100). Wrap with a transform to place it.
export function letterMarkup(ch, color = COLORS[ch]) {
  const d = LETTER_PATHS[ch];
  if (!d) return '';
  return `<path d="${d}" transform="translate(${SHADOW} ${SHADOW})" fill="${SHADE}" stroke="${SHADE}" stroke-width="${LINE}" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="${color}" stroke="${INK}" stroke-width="${LINE}" stroke-linejoin="round" paint-order="stroke fill"/>`;
}

// A letter centered at (x, y), `size` units wide for the whole die face, turned `rot` degrees.
export function letterAt(ch, x, y, size, rot = 0, color) {
  const k = size / 100;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k}) translate(-50 -50)">${letterMarkup(ch, color)}</g>`;
}

// Inline <svg> for HTML. Full face box by default; `tight` crops to the letter for use in text.
export function letterSvg(ch, cls = 'lt', tight = false) {
  const vb = tight ? '17 15 70 70' : '0 0 100 100';
  return `<svg class="${cls}" viewBox="${vb}" aria-hidden="true">${letterMarkup(ch)}</svg>`;
}

// Canvas: the letter filling a face of `size` pixels with its top-left at (x, y).
export function drawLetter(ctx, ch, x, y, size) {
  const d = LETTER_PATHS[ch];
  if (!d) return;
  const p = new Path2D(d);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  ctx.lineJoin = 'round';
  ctx.lineWidth = LINE;
  ctx.fillStyle = ctx.strokeStyle = SHADE;
  ctx.save();
  ctx.translate(SHADOW, SHADOW);
  ctx.fill(p);
  ctx.stroke(p);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.stroke(p);
  ctx.fillStyle = COLORS[ch];
  ctx.fill(p);
  ctx.restore();
}
