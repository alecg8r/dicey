// Big in-game moments drawn in the game's own hand: Retro Slab words stamped
// onto the table (ink block shadow, ink outline, like the dice letters) and
// pencil strokes. No boxes, no glows.

import { GLYPHS } from './glyphs.js';
import { INK } from './theme.js';

const SHADOW = 3;
const LINE = 2.6;
const jit = (a) => (Math.random() * 2 - 1) * a;

// An <svg> of a word in Retro Slab, each letter set by hand: a little tilt, a little bounce.
export function stampSvg(text, color, cls = 'stampw') {
  let x = 0;
  let back = '';
  let front = '';
  for (const ch of text.toUpperCase()) {
    const g = GLYPHS[ch];
    if (!g) continue;
    const [d, adv] = g;
    if (d) {
      const t = `translate(${(x + jit(0.8)).toFixed(1)} ${jit(1.8).toFixed(1)}) rotate(${jit(4).toFixed(1)} ${adv / 2} -26)`;
      back += `<path d="${d}" transform="${t} translate(${SHADOW} ${SHADOW})"/>`;
      front += `<path d="${d}" transform="${t}"/>`;
    }
    x += adv + 1.5;
  }
  const w = x + 10;
  return `<svg class="${cls}" viewBox="-5 -62 ${w.toFixed(0)} 74" style="aspect-ratio:${(w / 74).toFixed(3)}" aria-hidden="true">` +
    `<g fill="${INK}" stroke="${INK}" stroke-width="${LINE}" stroke-linejoin="round">${back}</g>` +
    `<g fill="${color}" stroke="${INK}" stroke-width="${LINE}" stroke-linejoin="round" paint-order="stroke fill">${front}</g></svg>`;
}

// A pencil stroke from (x0,y0) to (x1,y1) in a 0..100 box: two wobbly passes.
export function pencilLine(x0, y0, x1, y1, color, w = 5) {
  let out = '';
  for (let pass = 0; pass < 2; pass++) {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const k = i / 6;
      pts.push(`${(x0 + (x1 - x0) * k + jit(0.6)).toFixed(1)} ${(y0 + (y1 - y0) * k + jit(1.6)).toFixed(1)}`);
    }
    out += `<path class="pl${pass}" d="M${pts.join(' L')}" stroke="${color}" stroke-width="${pass ? w * 0.55 : w}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${pass ? 0.75 : 1}" pathLength="1"/>`;
  }
  return out;
}

// A wobbly underline, for money won or lost.
export function underline(color) {
  return `<svg class="uline" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true">${pencilLine(3, 6, 97, 7, color, 4)}</svg>`;
}

// Stamp a word onto an element: it slams down, holds, then lifts away.
export function stamp(host, text, color, rot = -6) {
  const el = document.createElement('div');
  el.className = 'stampfx';
  el.style.setProperty('--r', `${rot}deg`);
  el.innerHTML = stampSvg(text, color);
  host.append(el);
  return el;
}
export function unstamp(el) {
  el.classList.add('lift');
  return new Promise((r) => setTimeout(() => (el.remove(), r()), 260));
}
