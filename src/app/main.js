// Screens and game flow. All rules live in the engine; this file only shows
// state and forwards taps.

import {
  Dicey,
  browserStorage,
  keepOptions,
  scoreKeep,
  BUY_INS,
  OPPONENTS,
  TABLE_MULT,
  OPENER,
  TARGET,
  WIN_MULT,
  FIRST_WIN_BONUS,
  LOSS_REFUND,
  START_BANKROLL,
} from '../engine/index.ts';
import { create2D } from './view2d.js';
import { create3D } from './view3d.js';
import { COLORS } from './theme.js';
import { letterSvg } from './letters.js';
import { FACES, HOUSE, RISK, YOU, faceSvg } from './faces.js';
import { TABLE_SCENE } from './tablescene.js';
import { SLIDERS } from './sliders.js';
import { loadLooks, tableArt, FEEL_K } from './looks.js';
import { startIntro } from './intro.js';
import { storage, connect } from './cloud.js';
import { sfx, buzz, unlock } from './feel.js';
import { stamp, unstamp, stampSvg, pencilLine, underline } from './moments.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const short = (n) => (n >= 1e6 ? `$${n / 1e6}M` : n >= 1e3 ? `$${n / 1e3}K` : `$${n}`);
const pts = (n) => n.toLocaleString('en-US');
const imp = (u) => import(u);

const d = new Dicey(storage);
let view = null;
let busy = false;
let selected = [];
let format = 3;
let bet = 0;
let armedAt = null; // turn total the player armed a losing bank at
let armTimer = 0;
let holding = false; // finger on the roll button
let finalSeen = false; // the last-turn moment has played this game

// ---------- hand-drawn bits ----------
const jit = (a) => (Math.random() * 2 - 1) * a;
function blobPath(w, h, amp = 2) {
  const r = h / 2;
  const pts = [];
  const side = (x0, y0, x1, y1, n = 5) => {
    for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n + jit(amp), y0 + ((y1 - y0) * i) / n + jit(amp)]);
  };
  const arc = (cx, cy, a0) => {
    for (let k = 0; k < 5; k++) {
      const a = ((a0 + k * 36) * Math.PI) / 180;
      pts.push([cx + r * Math.cos(a) + jit(amp * 0.6), cy + r * Math.sin(a) + jit(amp * 0.6)]);
    }
  };
  side(r, 0, w - r, 0);
  arc(w - r, r, -90);
  side(w - r, h, r, h);
  arc(r, r, 90);
  return 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L') + ' Z';
}
function inkify(btn) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-4 -3 228 70');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path d="${blobPath(220, 64)}" fill="#2A2723"/>`;
  btn.prepend(svg);
}
function wline(x0, x1, n = 8, amp = 0.9) {
  const p = [];
  for (let i = 0; i <= n; i++) p.push(`${(x0 + ((x1 - x0) * i) / n).toFixed(1)} ${jit(amp).toFixed(2)}`);
  return 'M' + p.join(' L');
}
function drawBar(svg, score, ghost = 0) {
  const a = Math.min(100, (score / TARGET) * 100);
  const g = Math.min(100 - a, (ghost / TARGET) * 100);
  svg.innerHTML =
    `<path d="${wline(0, 100)}" fill="none" stroke="#CFC7B8" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linecap="round"/>` +
    (a > 0 ? `<path d="${wline(0, a, 6, 0.6)}" fill="none" stroke="#2A2723" stroke-width="5" vector-effect="non-scaling-stroke" stroke-linecap="round"/>` : '') +
    (g > 0.5 ? `<path d="${wline(a + 0.8, a + g, 3, 0.4)}" fill="none" stroke="#2F8A3D" stroke-width="5" stroke-dasharray="3 5" vector-effect="non-scaling-stroke" stroke-linecap="round"/>` : '') +
    `<path d="M100 -6 L100 6" stroke="#2A2723" stroke-width="2.5" vector-effect="non-scaling-stroke"/>`;
}
// ---------- engine helpers ----------
const lastRoll = (g) => g.log.findLast((e) => e.t === 'roll').dice;
function bustedLastRoll(g) {
  const i = g.log.findLastIndex((e) => e.t === 'roll');
  return g.log.slice(i).some((e) => e.t === 'bust');
}
function trayFaces(g) {
  const out = [];
  for (let i = g.log.length - 1; i >= 0; i--) {
    const e = g.log[i];
    if (e.t === 'roll') continue;
    if (e.t !== 'keep' || e.hotDice) break;
    out.unshift(...e.dice);
  }
  return out;
}
const cpuName = () => (d.active?.kind === 'ladder' ? OPPONENTS[d.active.stage].name : 'The House');

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}
let tipTimer = 0;
function tip(text, ms = 1600) {
  const t = $('tip');
  t.textContent = text;
  t.style.opacity = '1';
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => (t.style.opacity = '0'), ms);
}

// Ladder: a trail of opponent cards winding up the page, first at the bottom.
const LOCK = '<svg width="20" height="22" viewBox="0 0 18 20" aria-hidden="true"><path d="M5 9 V6 a4 4 0 0 1 8 0 V9" fill="none" stroke="#5A544C" stroke-width="2.2" stroke-linecap="round"/><path d="M2.5 9.5 L15.5 9 L15 18 L3 18.5 Z" fill="#5A544C"/></svg>';
// Card tops in % of the trail area; kept to the upper 80% so the first card clears the Play button.
const TRAIL = [[26, 86], [70, 74], [28, 61], [72, 48], [26, 35], [72, 23], [28, 11], [68, 1]].map(([x, y]) => [x, y * 0.8]);
const TILT = [-5, 4, -3, 5, -4, 3, -5, 4];
const SKIN = ['#F3D9B8', '#E8C39E', '#D9A77E', '#F1D3C2', '#C98E62', '#EBCFAE', '#B97A50', '#F0DCC8'];
const HAIR = ['#2A2723', '#8A4B2A', '#C9A15A', '#2A2723', '#555', '#A33', '#2A2723', '#E9E2D3'];
function roughRect(w, h, r = 12, amp = 1.5) {
  const p = [];
  const side = (x0, y0, x1, y1) => { for (let i = 0; i <= 4; i++) p.push([x0 + ((x1 - x0) * i) / 4 + jit(amp), y0 + ((y1 - y0) * i) / 4 + jit(amp)]); };
  const arc = (cx, cy, a0) => { for (let k = 0; k < 4; k++) { const a = ((a0 + k * 30) * Math.PI) / 180; p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  side(r, 0, w - r, 0); arc(w - r, r, -90); side(w, r, w, h - r); arc(w - r, h - r, 0);
  side(w - r, h, r, h); arc(r, h - r, 90); side(0, h - r, 0, r); arc(r, r, 180);
  return 'M' + p.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join(' L') + ' Z';
}
const oppFace = (i, size, dim = false) => faceSvg(FACES[i], size, dim);
// Shared pencil icons for every back and close button.
const ICON_BACK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.2 2.8 L5.1 10.2 L12.8 17.3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_X = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.2 3.8 L16.1 16.3 M15.8 3.9 L3.9 16.1" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
// Drawn card behind a pick-screen button: same pencil card as the ladder, stretched to fit.
function cardArt(fill) {
  const w = 400, h = 150;
  return `<svg class="cardbg" viewBox="-4 -4 ${w + 8} ${h + 8}" preserveAspectRatio="none" aria-hidden="true"><path d="${roughRect(w, h, 18, 2)}" transform="translate(3 5)" fill="#6B655D" fill-opacity=".16"/><path d="${roughRect(w, h, 18, 2)}" fill="${fill}" stroke="#2A2723" stroke-width="2.6" vector-effect="non-scaling-stroke"/></svg>`;
}
function oppCard(i, st) {
  const [w, h] = st === 'next' ? [116, 138] : [80, 98];
  const bg = st === 'next' ? '#FFE98A' : st === 'lock' ? '#EDE6D8' : '#FFFDF7';
  let hatch = '';
  if (st === 'lock') for (let x = 30; x < w + 30; x += 10) hatch += `M${x} 4 L${x - 30} ${h - 4} `;
  const shape = roughRect(w, h);
  const art = `<svg class="cardbg" viewBox="-4 -4 ${w + 8} ${h + 8}" aria-hidden="true"><path d="${roughRect(w, h)}" transform="translate(2 3)" fill="#6B655D" fill-opacity=".16"/><path d="${shape}" fill="${bg}" stroke="#5A544C" stroke-width="2.4"/>${hatch ? `<clipPath id="cl${i}"><path d="${shape}"/></clipPath><path d="${hatch}" stroke="#5A544C" stroke-opacity=".25" stroke-width="1.5" clip-path="url(#cl${i})"/>` : ''}</svg>`;
  const inner =
    st === 'lock'
      ? `${LOCK}<span class="amt">${short(BUY_INS[i])}</span>`
      : `${oppFace(i, Math.round(w * 0.6), st === 'beat')}${st === 'next' ? `<span class="nm">${OPPONENTS[i].name}</span>` : ''}<span class="amt">${short(BUY_INS[i])}</span>`;
  const label = `${st === 'lock' ? `Stage ${i + 1}` : OPPONENTS[i].name}, ${short(BUY_INS[i])}${st === 'beat' ? ', beaten' : st === 'lock' ? ', locked' : ''}`;
  return `<div class="opp ${st}" role="img" aria-label="${label}" style="width:${w}px;height:${h}px">${art}<div class="in">${inner}</div>${st === 'beat' ? '<b class="beatstamp stamp">BEAT</b>' : ''}</div>`;
}
function showOpp(i) {
  const p = d.profile;
  const st = i < p.stage ? 'beat' : i === p.stage ? 'next' : 'lock';
  const o = OPPONENTS[i];
  const buy = BUY_INS[i];
  const w = 260;
  const h = 330;
  const bg = st === 'next' ? '#FFE98A' : st === 'lock' ? '#EDE6D8' : '#FFFDF7';
  let hatch = '';
  if (st === 'lock') for (let x = 30; x < w + 60; x += 12) hatch += `M${x} 4 L${x - 60} ${h - 4} `;
  const shape = roughRect(w, h, 16, 2);
  const art = `<svg class="cardbg" viewBox="-4 -4 ${w + 8} ${h + 8}" aria-hidden="true"><path d="${roughRect(w, h, 16, 2)}" transform="translate(3 4)" fill="#6B655D" fill-opacity=".16"/><path d="${shape}" fill="${bg}" stroke="#5A544C" stroke-width="2.6"/>${hatch ? `<clipPath id="clbig"><path d="${shape}"/></clipPath><path d="${hatch}" stroke="#5A544C" stroke-opacity=".22" stroke-width="1.6" clip-path="url(#clbig)"/>` : ''}</svg>`;
  const inner =
    st === 'lock'
      ? `${LOCK.replace('width="20" height="22"', 'width="54" height="60"')}<span class="big-amt">${short(buy)}</span>`
      : `${faceSvg(FACES[i], 150)}<span class="big-nm">${o.name}</span><span class="t lg">${o.vibe}</span><span class="big-amt">${short(buy)}</span>`;
  $('opp-card').innerHTML = `${art}<div class="in">${inner}</div>${st === 'beat' ? '<b class="beatstamp stamp" style="font-size:26px">BEAT</b>' : ''}`;
  $('opp-card').style.transform = `rotate(${TILT[i] / 2}deg)`;
  const play = $('opp-play');
  const paused = !!p.ladder;
  play.hidden = st !== 'next';
  play.disabled = !paused && p.bankroll < buy;
  play.querySelector('span').textContent = paused ? 'Resume' : p.bankroll < buy ? `Need ${short(buy)}` : 'Play';
  $('opp').hidden = false;
}
function renderHome() {
  $('bank-h').textContent = money(d.profile.bankroll);
  show('home');
}

// A short stack of betting chips, drawn in the same pencil style as the dice.
const CHIPS = (() => {
  const chip = (x, y, fill) =>
    `<path d="M${x - 30} ${y} v8 a30 10 0 0 0 60 0 v-8" fill="${fill}" stroke="#2A2723" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<ellipse cx="${x}" cy="${y}" rx="30" ry="10" fill="${fill}" stroke="#2A2723" stroke-width="2.4"/>` +
    `<ellipse cx="${x}" cy="${y}" rx="19" ry="6" fill="none" stroke="#FFFDF7" stroke-width="2.4" stroke-dasharray="5 5"/>` +
    [-22, -8, 8, 22].map((dx) => `<path d="M${x + dx} ${y + 8 + (Math.abs(dx) > 15 ? -1 : 1.5)} v6" stroke="#FFFDF7" stroke-width="3"/>`).join('');
  const stack = [
    [46, 70, '#C81E3A'],
    [49, 58, '#3FA34D'],
    [45, 46, '#C81E3A'],
    [50, 34, '#4FA8E0'],
  ];
  return `<svg viewBox="0 0 96 96" aria-hidden="true"><ellipse cx="48" cy="84" rx="34" ry="6" fill="#6B655D" fill-opacity=".18"/>${stack.map(([x, y, f]) => chip(x, y, f)).join('')}</svg>`;
})();

function renderPick() {
  const p = d.profile;
  $('bank-p').textContent = money(p.bankroll);
  const done = p.stage >= BUY_INS.length;
  const lad = p.ladder;
  const i = lad ? lad.stage : Math.min(p.stage, OPPONENTS.length - 1);
  $('pick-face').innerHTML = faceSvg(FACES[i], 96);
  $('pick-sub').textContent = done && !lad ? 'all 8 beaten' : `${OPPONENTS[i].name} · ${short(BUY_INS[i])}`;
  $('pick-dots').innerHTML = BUY_INS.map((_, k) => `<i class="${k < p.stage ? 'b' : k === p.stage && !done ? 'n' : ''}"></i>`).join('');
  $('pick-tag').textContent = lad ? `paused ${lad.match.wins[0]}–${lad.match.wins[1]}` : '';
  $('pick-tsub').textContent = `The House · ${p.table ? short(p.table.bet) : 'your bet'}`;
  $('pick-ttag').textContent = p.table ? `paused ${p.table.match.wins[0]}–${p.table.match.wins[1]}` : '';
  show('pick');
}

function renderLadder() {
  const p = d.profile;
  $('bank-l').textContent = money(p.bankroll);
  const line = TRAIL.map(([x, y]) => `${x} ${y + 7}`).join(' L');
  let html = `<svg class="trail" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M${line}" fill="none" stroke="#5A544C" stroke-width="2.5" stroke-dasharray="1 9" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  TRAIL.forEach(([x, y], i) => {
    const st = i < p.stage ? 'beat' : i === p.stage ? 'next' : 'lock';
    html += `<button type="button" class="spot" data-opp="${i}" style="left:${x}%;top:${y}%;transform:translate(-50%,0) rotate(${TILT[i]}deg);z-index:${st === 'next' ? 3 : 1}">${oppCard(i, st)}</button>`;
  });
  $('path').innerHTML = html;
  for (const b of $('path').querySelectorAll('[data-opp]')) b.onclick = () => showOpp(Number(b.dataset.opp));
  const done = p.stage >= BUY_INS.length;
  const buy = BUY_INS[p.stage];
  $('next-label').textContent = !done && !p.ladder && p.bankroll < buy ? `Need ${short(buy)}` : '';
  const paused = !!p.ladder;
  $('ladder-play').disabled = !paused && (done || p.bankroll < buy);
  $('ladder-play').querySelector('span').textContent = paused ? 'Resume' : 'Play';
  show('ladder');
}

// Slider position 0..1000 -> a round bet; the far right is exactly all in.
// Chalk line on the felt: notches at 10 / 25 / 50 / all, and the slider snaps to them.
const NOTCHES = [100, 250, 500, 1000]; // no $0 notch: the slider starts at 5%
const wob = (x0, x1, y, amp, n, seed) => {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const r = Math.sin(seed * 97 + i * 12.9898) * 43758.5453;
    d += (i ? ' L' : 'M') + (x0 + ((x1 - x0) * i) / n).toFixed(1) + ' ' + (y + (r - Math.floor(r) - 0.5) * 2 * amp).toFixed(1);
  }
  return d;
};
function drawChalk(f) {
  $('chalk-art').innerHTML = SLIDERS.marker.draw(f);
}
function snapSlider() {
  const sl = $('bet-slider');
  const v = Number(sl.value);
  for (const n of NOTCHES) if (Math.abs(v - n) <= 18) sl.value = String(n);
}
function betFromSlider(pos, br) {
  if (pos >= 1000) return br;
  const unit = Math.max(1, 10 ** (Math.floor(Math.log10(Math.max(br, 1))) - 2));
  return Math.min(br, Math.round((br * pos) / 1000 / unit) * unit);
}
const shortMoney = (n) => {
  const a = Math.abs(n);
  const v = a >= 1e6 ? +(a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? +(a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K' : String(Math.round(a));
  return (n < 0 ? '−$' : '$') + v;
};
function drawChart(series) {
  const W = 340, H = 200, top = 22;
  const lo = Math.min(...series), hi = Math.max(...series);
  const span = hi - lo;
  const y = (v) => (span ? top + (H - top) * (1 - (v - lo) / span) : top + (H - top) / 2);
  const xy = series.map((v, i) => [series.length < 2 ? W : (W * i) / (series.length - 1), y(v)]);
  if (series.length < 2) xy.unshift([0, xy[0][1]]);
  const line = xy.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  $('chart-svg').innerHTML =
    `<path d="${line} L${W} ${H} L0 ${H} Z" fill="#FFE98A" opacity=".5"/>` +
    `<path d="${line}" stroke="#2A2723" stroke-width="3.5" fill="none" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  $('chart-lo').textContent = shortMoney(series[0]);
  $('chart-hi').textContent = shortMoney(series[series.length - 1]);
}
// ---------- Risk: double or nothing against the dealer (Dec 13, Alec) ----------
// One roll of 6 dice each; the better score wins. A win doubles the pot, a loss loses it,
// a tie pushes. Cash out any time. Every hand is a fair coin flip (sim/risk-sim.ts).
let riskBusy = false;
let riskArmed = false; // after a win, tap Double it, wait a beat, then hold to roll
let riskLast = null; // last hand shown, so coming back keeps the table as it was
function riskBet() {
  return betFromSlider(Number($('r-slider').value), d.profile.bankroll);
}
function riskDice(id, roll, keep) {
  const el = $(id);
  if (!roll) { el.innerHTML = '<i class="rd ghost"></i>'.repeat(6); return; }
  el.innerHTML = roll.map((f, i) => {
    const cls = keep ? (keep.has(i) ? 'on' : 'off') : '';
    const r = (Math.sin((i + 1) * 91.7 + roll.length) * 9).toFixed(1);
    return `<i class="rd ${cls}" style="--r:${r}deg;--d:${(i * 0.07).toFixed(2)}s">${letterSvg(f)}</i>`;
  }).join('');
}
const RISK_FACES = ['$', 'D', 'I', 'C', 'E', 'Y'];
function riskScramble(id) {
  const el = $(id);
  if (!el.querySelector('.rd:not(.ghost)')) riskDice(id, RISK_FACES.map(() => RISK_FACES[0]));
  for (const t of el.querySelectorAll('.rd')) {
    t.classList.remove('on', 'off');
    t.innerHTML = letterSvg(RISK_FACES[Math.floor(Math.random() * 6)]);
  }
}
// Hold to roll: your dice rattle in their squares, harder the longer you hold.
function wireRiskHold() {
  const btn = $('r-roll'), dice = $('r-ydice');
  let t0 = 0, timer = 0, held = false;
  const tickHold = () => {
    const p = Math.min(1, (performance.now() - t0) / 1200);
    dice.style.setProperty('--k', (0.6 + p * 1.1).toFixed(2));
    riskScramble('r-ydice');
    sfx.rattle(0.3 + 0.7 * p);
    buzz(Math.round(5 + 10 * p));
    timer = setTimeout(tickHold, 95 - 35 * p);
  };
  const start = (e) => {
    if (btn.disabled || riskBusy || held) return;
    if (d.profile.risk?.wins && !riskArmed) return; // Double it is a tap; the hold comes after the beat
    e.preventDefault();
    unlock();
    held = true; t0 = performance.now();
    btn.setPointerCapture?.(e.pointerId);
    $('r-word').innerHTML = ''; $('r-center').classList.remove('worded');
    $('r-ypts').classList.remove('on'); $('r-dpts').classList.remove('on');
    dice.classList.add('shake');
    btn.querySelector('span').textContent = 'Let go';
    tickHold();
  };
  const end = async () => {
    if (!held) return;
    held = false;
    clearTimeout(timer);
    let ms = performance.now() - t0;
    while (ms < 350) { riskScramble('r-ydice'); sfx.rattle(0.4); await wait(80); ms += 80; } // a tap still gets a quick shake
    dice.classList.remove('shake');
    riskRoll(Math.min(1, ms / 1200));
  };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', end);
  btn.addEventListener('lostpointercapture', end);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.onclick = (e) => {
    if (riskBusy) return;
    if (d.profile.risk?.wins && !riskArmed) return riskArm();
    if (e.detail === 0) riskRoll(0.5); // keyboard
  };
}
// Double it: clear the table, give it a beat, then the hold-to-roll comes back.
async function riskArm() {
  riskBusy = true;
  riskButtons();
  sfx.chips(); buzz(12);
  riskLast = null;
  riskDice('r-ddice', null); riskDice('r-ydice', null);
  $('r-dpts').classList.remove('on'); $('r-ypts').classList.remove('on');
  $('r-label').textContent = 'double or nothing';
  await riskWord('DOUBLE', '#FFD400', 1000);
  await wait(350);
  riskArmed = true;
  riskBusy = false;
  riskButtons();
  $('r-label').textContent = 'double or nothing';
}
function bestKeep(roll) {
  let best = null;
  for (const o of keepOptions(roll)) if (!best || o.points > best.points) best = o;
  return best ? new Set(best.indices) : new Set();
}
function riskButtons() {
  const r = d.profile.risk;
  const roll = $('r-roll').querySelector('span');
  if (r) {
    roll.textContent = r.wins && !riskArmed ? 'Double it' : 'Hold to roll';
    $('r-cash').hidden = false;
    $('r-cash').querySelector('span').textContent = 'Take ' + shortMoney(r.pot);
  } else {
    roll.textContent = 'Hold to roll';
    $('r-cash').hidden = true;
  }
  $('r-roll').disabled = riskBusy || (!r && riskBet() < 1);
  $('r-cash').disabled = riskBusy;
}
function riskIdle() {
  const p = d.profile, r = p.risk;
  $('bank-r').textContent = money(p.bankroll);
  const sl = $('r-slider');
  sl.disabled = !!r || p.bankroll < 1;
  $('r-chalk').classList.toggle('off', !!r);
  $('r-chalk-art').innerHTML = SLIDERS.marker.draw(Number(sl.value) / 1000);
  $('r-pot').textContent = money(r ? r.pot : riskBet());
  $('r-label').textContent = r ? (riskArmed ? 'double or nothing' : r.wins ? `${r.wins} in a row · take it or double it` : 'riding') : 'your bet';
  riskButtons();
}
function renderRisk() {
  if (!$('r-felt').querySelector('.tbg')) $('r-felt').insertAdjacentHTML('afterbegin', tableArt(looks.table));
  $('r-dface').innerHTML = faceSvg(HOUSE, 40);
  $('r-yface').innerHTML = faceSvg(YOU, 40);
  if (!riskLast) {
    riskDice('r-ddice', null); riskDice('r-ydice', null);
    $('r-dpts').classList.remove('on'); $('r-ypts').classList.remove('on');
  }
  $('r-word').innerHTML = '';
  $('r-center').classList.remove('worded');
  riskIdle();
  show('risk');
}
function riskWord(text, color, ms = 1100) {
  $('r-word').innerHTML = stampSvg(text, color);
  $('r-center').classList.add('worded');
  return wait(ms).then(() => { $('r-word').innerHTML = ''; $('r-center').classList.remove('worded'); });
}
function countPot(from, to, ms = 520) {
  const t0 = performance.now();
  return new Promise((res) => {
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      $('r-pot').textContent = money(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
}
async function riskRoll(power = 0.5) {
  if (riskBusy) return;
  unlock();
  const before = d.profile.risk?.pot ?? riskBet();
  let hand;
  try { hand = d.riskRoll(riskBet()); } catch { riskButtons(); return; }
  if (hand.result !== 'push') riskArmed = false;
  riskBusy = true; riskLast = hand;
  riskButtons();
  $('bank-r').textContent = money(d.profile.bankroll);
  $('r-slider').disabled = true; $('r-chalk').classList.add('off');
  $('r-pot').textContent = money(before);
  $('r-label').textContent = 'on the line';
  $('r-dpts').classList.remove('on'); $('r-ypts').classList.remove('on');
  riskDice('r-ydice', hand.you, hand.youPts ? bestKeep(hand.you) : null);
  for (let i = 0; i < 6; i++) setTimeout(() => sfx.hit(0.3 + power * 0.4, i ? 'die' : 'floor'), i * 55);
  buzz(Math.round(10 + 14 * power));
  await wait(480);
  $('r-ypts').textContent = hand.youPts ? pts(hand.youPts) : 'Bust';
  $('r-ypts').classList.add('on');
  await wait(420);
  $('r-ddice').classList.add('shake');
  for (let i = 0; i < 9; i++) { sfx.rattle(0.35 + i * 0.05); riskScramble('r-ddice'); await wait(70); }
  $('r-ddice').classList.remove('shake');
  riskDice('r-ddice', hand.dealer, hand.dealerPts ? bestKeep(hand.dealer) : null);
  for (let i = 0; i < 6; i++) setTimeout(() => sfx.hit(0.4, i ? 'die' : 'floor'), i * 55);
  await wait(480);
  $('r-dpts').textContent = hand.dealerPts ? pts(hand.dealerPts) : 'Bust';
  $('r-dpts').classList.add('on');
  await wait(300);
  if (hand.result === 'win') {
    sfx.win(); buzz([14, 40, 14]);
    for (let i = 0; i < 5; i++) setTimeout(() => sfx.pop(i + 2), 120 + i * 70);
    await riskWord('WIN', '#FFD400', 900);
    $('r-label').textContent = 'doubled';
    await countPot(before, d.profile.risk.pot);
    sfx.chips();
  } else if (hand.result === 'push') {
    sfx.tick(3);
    await riskWord('PUSH', '#FFFDF7', 900);
  } else {
    sfx.stamp(); buzz(30);
    setTimeout(() => sfx.lose(), 180);
    await riskWord('LOST', '#C81E3A', 1100);
    if (d.takeRefill()) $('bank-r').textContent = money(d.profile.bankroll);
  }
  riskBusy = false;
  riskIdle();
}
async function riskCash() {
  const r = d.profile.risk;
  if (!r || riskBusy) return;
  riskBusy = true;
  const from = d.profile.bankroll;
  d.riskCashOut();
  sfx.chips(); buzz(12);
  $('r-label').textContent = 'cashed out';
  const t0 = performance.now(), to = d.profile.bankroll;
  await new Promise((res) => {
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 600);
      $('bank-r').textContent = money(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(step); else res();
    };
    requestAnimationFrame(step);
  });
  riskBusy = false;
  riskLast = null;
  riskArmed = false;
  riskIdle();
}
// Shop: empty for now (Dec 13, Alec).
function renderShop() {
  $('bank-shop').textContent = money(d.profile.bankroll);
  show('shop');
}
function renderStats() {
  const p = d.profile;
  const st = p.stats;
  const n = (k) => st[k] ?? 0;
  $('bank-s').textContent = money(p.bankroll);
  drawChart([START_BANKROLL, ...(p.history ?? [])]);
  const rows = [
    [n('games') ? `${Math.round((n('gamesWon') / n('games')) * 100)}%` : '—', 'games won'],
    [n('bestStreak'), 'best streak'],
    [pts(n('bestTurn')), 'best turn'],
    [n('busts'), 'busts'],
    [n('hotDice'), 'hot dice'],
    [n('dicey'), '$DICEY'],
  ];
  $('stat-grid').innerHTML = rows.map(([v, l]) => `<div class="stat"><b>${v}</b><span class="t lg">${l}</span></div>`).join('');
  show('stats');
}

function renderTable() {
  const p = d.profile;
  const t = p.table; // paused match: its bet and length are locked
  $('bank-t').textContent = money(p.bankroll);
  const sl = $('bet-slider');
  if (t) format = t.match.format;
  bet = t ? t.bet : betFromSlider(Number(sl.value), p.bankroll);
  if (t) sl.value = String(Math.round((t.bet / Math.max(p.bankroll + t.bet, 1)) * 1000));
  sl.disabled = !!t || p.bankroll < 1;
  drawChalk(Number(sl.value) / 1000);
  $('chalk').classList.toggle('off', !!t);
  $('scene').classList.toggle('locked', !!t);
  $('bet-num').textContent = money(bet);
  $('win-amt').textContent = '+' + money(Math.floor(bet * TABLE_MULT[format]));
  $('lose-amt').textContent = '−' + money(bet);
  for (const b of document.querySelectorAll('[data-format]')) {
    const on = Number(b.dataset.format) === format;
    b.disabled = !!t;
    b.setAttribute('aria-pressed', String(on));
    const p = b.querySelector('path:last-child');
    if (p) {
      p.setAttribute('fill', on ? '#FFE98A' : '#FFFDF7');
      p.setAttribute('stroke', on ? '#2A2723' : '#5A544C');
      p.setAttribute('stroke-width', on ? '3' : '2.2');
    }
  }
  $('table-play').disabled = !t && bet < 1;
  $('table-play').querySelector('span').textContent = t ? 'Resume' : 'Play';
  $('table-new').hidden = !t;
  $('forfeit-amt').textContent = '−' + money(bet);
  show('table');
}

const selPoints = () => {
  const g = d.game;
  if (!g || g.phase !== 'keep' || !selected.length) return null;
  return scoreKeep(selected.map((i) => g.roll[i]));
};

function renderHud() {
  const g = d.game;
  const a = d.active;
  if (!g || !a) return;
  const m = a.match;
  $('cpu-name').textContent = cpuName();
  $('cpu-vibe').textContent = a.kind === 'ladder' ? OPPONENTS[a.stage].vibe : '';
  const faceKey = a.kind === 'ladder' ? a.stage : 'house';
  if ($('cpu-face').dataset.k !== String(faceKey)) {
    $('cpu-face').dataset.k = String(faceKey);
    $('cpu-face').innerHTML = faceSvg(a.kind === 'ladder' ? FACES[a.stage] : HOUSE, 44);
  }
  $('cpu-score').textContent = pts(g.scores[1]);
  $('you-score').textContent = pts(g.scores[0]);
  $('cpu-row').classList.toggle('turn', g.phase !== 'over' && g.current === 1);
  $('you-row').classList.toggle('turn', g.phase !== 'over' && g.current === 0);
  const need = (m.format + 1) / 2;
  const pips = (w) => (m.format === 1 ? '' : Array.from({ length: need }, (_, i) => `<i class="${i < w ? 'won' : ''}"></i>`).join(''));
  $('cpu-pips').innerHTML = pips(m.wins[1]);
  $('you-pips').innerHTML = pips(m.wins[0]);
  $('stake').textContent = a.kind === 'ladder' ? money(a.buyIn) : money(a.bet);
  const sp = g.current === 0 ? selPoints() ?? 0 : 0;
  const tp = $('turn-points');
  tp._tok = (tp._tok || 0) + 1; // stop any count-up in progress
  tp.textContent = g.phase === 'keep' || g.phase === 'decide' ? pts(g.turnPoints) : '';
  $('turn-plus').textContent = sp ? ` +${pts(sp)}` : '';
  drawBar($('cpu-bar'), g.scores[1], g.current === 1 ? g.turnPoints : 0);
  drawBar($('you-bar'), g.scores[0], g.current === 0 ? g.turnPoints + sp : 0);
  $('last').hidden = g.finalTurnBy === null || g.phase === 'over';
  if (g.finalTurnBy !== null) $('last').textContent = `Beat ${pts(g.scores[g.finalTurnBy])}`;
  renderButtons();
}

function renderButtons() {
  const g = d.game;
  const roll = $('btn-roll');
  const bank = $('btn-bank');
  const label = roll.querySelector('span');
  const mine = g && g.phase !== 'over' && g.current === 0 && (!busy || holding);
  $('btn-all').hidden = !(mine && g.phase === 'keep');
  if (!mine || g.phase === 'roll') {
    roll.disabled = !mine;
    bank.disabled = true;
    label.textContent = 'Hold to roll';
    bank.textContent = 'Bank';
    return;
  }
  const sp = g.phase === 'keep' ? selPoints() : 0;
  const valid = g.phase === 'decide' || sp !== null;
  const total = g.turnPoints + (sp ?? 0);
  const left = g.phase === 'keep' ? g.diceLeft - selected.length : g.diceLeft;
  roll.disabled = !valid;
  label.textContent = !valid ? 'Pick dice' : left === 0 || left === 6 ? 'Roll 6' : `Roll ${left}`;
  const opened = g.onBoard[0] || total >= OPENER;
  bank.disabled = !valid || !opened;
  // Last turn: banking at or below the leader ends the match as a loss, so ask twice.
  const short = valid && opened && g.finalTurnBy === 1 && g.scores[0] + total <= g.scores[1];
  if (!short || armedAt !== total) armedAt = null;
  bank.classList.toggle('lose', short);
  bank.textContent = valid && !opened ? `${OPENER} to open` : armedAt !== null ? 'Tap again to lose' : total > 0 ? `Bank ${pts(total)}` : 'Bank';
}

// ---------- table look (fixed) ----------
let looks = loadLooks();
function applyLooks() {
  const g = $('game');
  g.dataset.table = looks.table;
  g.dataset.feel = looks.feel;
  g.dataset.words = looks.words || 'slam';
  $('dice').querySelector('.tbg')?.remove();
  $('dice').insertAdjacentHTML('afterbegin', tableArt(looks.table));
  document.documentElement.style.setProperty('--slam', String({ calm: 1.6, lively: 2.3, big: 3.2 }[looks.feel]));
  view?.setLooks({ kept: looks.kept, bust: looks.bust, feel: FEEL_K[looks.feel], shadow: looks.shadow, sel: looks.sel });
  $('over').dataset.over = looks.over || 'stamp';
  for (const b of document.querySelectorAll('[data-look]')) b.setAttribute('aria-pressed', String(looks[b.dataset.look] === b.dataset.val));
}

// ---------- big moments ----------
// The turn's running total, counted up with a tick per step.
function countTurn(from, to) {
  const el = $('turn-points');
  const tok = (el._tok = (el._tok || 0) + 1);
  if (to <= from) return;
  const t0 = performance.now();
  const dur = Math.min(520, 260 + (to - from) / 4);
  let last = -1;
  el.parentElement.classList.remove('bump');
  void el.offsetWidth;
  el.parentElement.classList.add('bump');
  const step = (now) => {
    if (el._tok !== tok) return;
    const k = Math.min(1, (now - t0) / dur);
    const v = Math.round((from + (to - from) * (1 - Math.pow(1 - k, 2))) / 50) * 50;
    if (v !== last) {
      if (last >= 0) sfx.tick(v / 50);
      last = v;
      el.textContent = pts(v);
    }
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// Keep the turn's total on screen through a throw that busts, so it can be crossed out.
function holdTurnTotal(before) {
  const el = $('turn-points');
  el._tok = (el._tok || 0) + 1;
  el.textContent = before > 0 ? pts(before) : '';
}

// Bust: a beat, the dice shiver and go grey, the turn's points are crossed
// out in red pencil and fall away, and BUST is stamped on the table.
async function bustFx(seat) {
  await wait(280);
  view.bust();
  const turn = $('turn');
  const num = $('turn-points');
  let strike = null;
  if (num.textContent) {
    strike = document.createElement('div');
    strike.className = 'strike';
    strike.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${pencilLine(-6, 62, 106, 40, '#C81E3A', 7)}</svg>`;
    num.append(strike);
  }
  await wait(strike ? 260 : 120);
  sfx.stamp();
  if (seat === 0) buzz([35, 40, 60]);
  view.kick(0.17);
  const el = stamp($('dice'), 'BUST', '#C81E3A', -7);
  if (strike) turn.classList.add('fall');
  await wait(1050);
  await unstamp(el);
  turn.classList.remove('fall');
  strike?.remove();
  num._tok = (num._tok || 0) + 1;
  num.textContent = '';
}

// Hot dice: every kept die hops in turn, rising, then HOT DICE is stamped and
// the six go back to the table to be picked up again.
async function hotFx(seat) {
  const n = view.trayCount;
  if (looks.hot === 'wave') {
    for (let i = 0; i < n; i++) view.hop(i, 380);
    sfx.pop(3);
    if (seat === 0) buzz([10, 30, 10]);
    view.kick(0.12);
    await wait(260);
  } else {
    for (let i = 0; i < n; i++) {
      view.hop(i);
      sfx.pop(i);
      if (seat === 0) buzz(8);
      await wait(80);
    }
    await wait(160);
  }
  sfx.stamp(0.7);
  view.kick(0.08);
  const el = stamp($('dice'), 'HOT DICE', '#FF7A00', 5);
  await wait(820);
  unstamp(el);
  if (looks.hot === 'rain' && view.rainTray) await view.rainTray();
  view.recallTray();
}

// Win or lose screen extras: "rain" drops the letter dice down the screen.
function overFx(won) {
  const over = $('over');
  over.querySelector('.rain')?.remove();
  if ((looks.over || 'stamp') !== 'rain') return;
  const r = document.createElement('div');
  r.className = 'rain';
  const L = ['$', 'D', 'I', 'C', 'E', 'Y'];
  r.innerHTML = Array.from({ length: 16 }, (_, i) => `<i style="left:${(i * 6.2 + Math.random() * 4).toFixed(1)}%;--d:${(Math.random() * 0.9).toFixed(2)}s;--t:${(1.3 + Math.random() * 0.8).toFixed(2)}s;--r:${Math.round(Math.random() * 300 - 150)}deg;${won ? '' : 'filter:grayscale(1);opacity:.6'}">${letterSvg(L[i % 6])}</i>`).join('');
  over.prepend(r);
}

// Last turn: a quick stamp so the moment is felt, then the "Beat" line stays.
async function lastTurnFx() {
  sfx.stamp(0.6);
  view.kick(0.06);
  const el = stamp($('dice'), 'LAST TURN', '#FFD400', -4);
  await wait(1000);
  await unstamp(el);
}

async function bankFx(points, seat) {
  const app = $('app');
  const from = $('turn').getBoundingClientRect();
  const sc = seat === 0 ? $('you-score') : $('cpu-score');
  const to = sc.getBoundingClientRect();
  const base = app.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'fly num';
  f.textContent = `+${pts(points)}`;
  sfx.chips();
  if (seat === 0) buzz(20);
  $('turn-points').textContent = '';
  f.style.left = `${from.left - base.left + from.width / 2 - 40}px`;
  f.style.top = `${from.top - base.top}px`;
  if (seat === 1) f.style.color = 'var(--ink)';
  app.append(f);
  await wait(20);
  f.style.transform = `translate(${to.left - from.left - from.width / 2 + 60}px, ${to.top - from.top}px) scale(.6)`;
  f.style.opacity = '0.2';
  await wait(760);
  f.remove();
  const end = d.game.scores[seat];
  const start = end - points;
  const t0 = performance.now();
  sc.classList.add('bump');
  let lastV = -1;
  await new Promise((done) => {
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 450);
      const val = Math.round((start + points * k) / 50) * 50;
      if (val !== lastV && k > 0) sfx.tick(val / 50);
      lastV = val;
      sc.textContent = pts(val);
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
  sc.textContent = pts(end);
  setTimeout(() => sc.classList.remove('bump'), 300);
}

// Broke: a chip stack drops in, its +$1,000 flies to the bankroll, which counts up.
async function refillMoment() {
  if (!d.takeRefill()) return;
  const bank = document.querySelector('.screen:not([hidden]) .bank');
  const amt = d.profile.bankroll;
  if (bank) bank.textContent = money(0);
  const el = document.createElement('div');
  el.className = 'refill';
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `${CHIPS}<b class="num">+${money(amt)}</b>`;
  $('app').append(el);
  await wait(1150);
  if (bank) {
    const a = el.querySelector('b').getBoundingClientRect();
    const b = bank.getBoundingClientRect();
    el.classList.add('go');
    el.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(.35)`;
    await wait(650);
    const t0 = performance.now();
    bank.classList.add('bump');
    await new Promise((done) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 500);
        bank.textContent = money(Math.round((amt * k) / 10) * 10);
        if (k < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    bank.textContent = money(amt);
    setTimeout(() => bank.classList.remove('bump'), 300);
  }
  el.remove();
}

// ---------- player turn ----------
function startPicking() {
  selected = [];
  view.setSelected([]);
  view.setSelectable(true, (i) => {
    if (busy) return;
    sfx.tick(selected.length + 3);
    selected = selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i];
    view.setSelected(selected);
    renderHud();
  });
  renderHud();
}

// `then` runs as soon as the next dice can be picked up (after hot dice, once they've hopped).
async function commitKeep(then) {
  const g = d.game;
  if (g.phase !== 'keep') return then?.();
  const picks = selected;
  selected = [];
  view.setSelectable(false, null);
  const before = g.turnPoints;
  d.playerKeep(picks);
  $('turn-plus').textContent = '';
  countTurn(before, d.game.turnPoints);
  const moving = view.keep(picks);
  const hot = d.game.log.at(-1).hotDice;
  if (!hot) then?.();
  await moving;
  if (hot) {
    await hotFx(0);
    then?.();
  }
}

// Pressing roll: the picked dice go to the tray, the rest are picked up and rattle in hand.
const prepHold = () => commitKeep(() => view.grab(d.game.diceLeft, 'player'));

async function onRoll(power, held) {
  if (!held && (busy || !d.isPlayerTurn)) return;
  busy = true;
  renderButtons();
  if (!held) await commitKeep();
  const before = d.game.turnPoints;
  d.playerRoll();
  const g = d.game;
  const bust = bustedLastRoll(g);
  renderHud();
  if (bust) holdTurnTotal(before);
  await view.throw(lastRoll(g), 'player', false, power);
  if (bust) {
    await bustFx(0);
    view.clearAll();
    busy = false;
    return afterTurn();
  }
  busy = false;
  startPicking();
}

async function onBank() {
  if (busy || !d.isPlayerTurn) return;
  if ($('btn-bank').classList.contains('lose') && armedAt === null) {
    const g = d.game;
    armedAt = g.turnPoints + ((g.phase === 'keep' ? selPoints() : 0) ?? 0);
    clearTimeout(armTimer);
    armTimer = setTimeout(() => { armedAt = null; renderButtons(); }, 3000);
    renderButtons();
    return;
  }
  clearTimeout(armTimer);
  armedAt = null;
  busy = true;
  renderButtons();
  await commitKeep();
  const banked = d.game.turnPoints;
  d.playerBank();
  renderHud();
  $('you-score').textContent = pts(d.game.scores[0] - banked);
  await bankFx(banked, 0);
  view.clearAll();
  busy = false;
  afterTurn();
}

function onTakeAll() {
  const g = d.game;
  if (busy || !g || g.phase !== 'keep') return;
  const best = keepOptions(g.roll).reduce((a, b) =>
    b.indices.length > a.indices.length || (b.indices.length === a.indices.length && b.points > a.points) ? b : a,
  );
  selected = [...best.indices];
  view.setSelected(selected);
  renderHud();
}

// ---------- CPU turn ----------
async function runCpu() {
  busy = true;
  renderHud();
  while (d.game && d.game.phase !== 'over' && d.game.current === 1) {
    if (d.game.phase === 'roll') await wait(450);
    const before = d.game.turnPoints;
    const act = d.cpuStep();
    const g = d.game;
    if (act.t === 'roll') {
      const bust = bustedLastRoll(g);
      renderHud();
      if (bust) holdTurnTotal(before);
      // The opponent picks the dice up and shakes them for a moment too.
      view.grab(lastRoll(g).length, 'cpu');
      await wait(520 + Math.random() * 380);
      await view.throw(lastRoll(g), 'cpu');
      if (bust) {
        await bustFx(1);
        view.clearAll();
      } else await wait(450);
    } else if (act.t === 'keep') {
      const e = g.log.at(-1);
      view.setSelected(act.indices);
      renderHud();
      $('turn-points').textContent = pts(before);
      await wait(850);
      countTurn(before, g.turnPoints);
      await view.keep(act.indices);
      if (e.hotDice) await hotFx(1);
      await wait(300);
    } else if (act.t === 'bank') {
      const e = g.log.findLast((x) => x.t === 'bank');
      renderHud();
      $('cpu-score').textContent = pts(g.scores[1] - e.points);
      await bankFx(e.points, 1);
      view.clearAll();
    } else break;
  }
  busy = false;
  afterTurn();
}

async function afterTurn() {
  const g = d.game;
  renderHud();
  if (!g) return;
  if (g.phase === 'over') return gameOver();
  if (g.finalTurnBy !== null && !finalSeen) {
    finalSeen = true;
    busy = true;
    renderButtons();
    await wait(250);
    await lastTurnFx();
    busy = false;
    renderHud();
  }
  if (g.current === 1) return void runCpu();
}

// ---------- end of game / match ----------
// End of a game: a beat, then the result is stamped, the score settles in
// and the money counts up over a pencil underline.
async function gameOver() {
  const g = d.game;
  const a = d.active;
  const m = a.match;
  const won = g.winner === 0;
  const wins = [m.wins[0] + (won ? 1 : 0), m.wins[1] + (won ? 0 : 1)];
  const need = (m.format + 1) / 2;
  const matchDone = wins[0] >= need || wins[1] >= need;
  const color = won ? '#2F8A3D' : '#C81E3A';
  busy = true;
  renderButtons();
  await wait(450);
  const over = $('over');
  over.classList.remove('show');
  $('over-title').innerHTML = stampSvg(won ? 'YOU WIN' : 'YOU LOST', color, 'stampw big');
  $('over-title').setAttribute('aria-label', won ? 'You win' : 'You lost');
  $('over-row').innerHTML = won ? ['$', 'D', 'I', 'C', 'E', 'Y'].map((c, i) => `<i style="--i:${i};--r:${(i % 2 ? 6 : -6) + Math.round(Math.random() * 6 - 3)}deg">${letterSvg(c)}</i>`).join('') : '';
  $('over-score').textContent = `${pts(g.scores[0])} – ${pts(g.scores[1])}` + (m.format > 1 ? ` · ${wins[0]}–${wins[1]}` : '');
  const box = $('over-stamp');
  box.hidden = !matchDone;
  let net = 0;
  if (matchDone) {
    net =
      a.kind === 'ladder'
        ? won
          ? a.buyIn * (WIN_MULT + FIRST_WIN_BONUS)
          : -a.buyIn * (1 - LOSS_REFUND)
        : won ? Math.floor(a.bet * TABLE_MULT[m.format]) : -a.bet;
    box.style.color = net >= 0 ? 'var(--good)' : 'var(--bad)';
    box.innerHTML = `<b class="num">${net >= 0 ? '+' : '−'}$0</b>${underline(net >= 0 ? '#2F8A3D' : '#C81E3A')}`;
  }
  over.hidden = false;
  void over.offsetWidth;
  over.classList.add('show');
  overFx(won);
  await wait(140);
  sfx.stamp();
  buzz(won ? [20, 50, 20] : 40);
  setTimeout(() => (won ? sfx.win() : sfx.lose()), 180);
  if (won) for (let i = 0; i < 6; i++) setTimeout(() => sfx.pop(i + 2), 520 + i * 70);
  if (matchDone) {
    await wait(won ? 1000 : 650);
    const b = box.querySelector('b');
    const abs = Math.abs(net);
    const t0 = performance.now();
    let lastV = -1;
    await new Promise((done) => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / 700);
        const val = Math.round((abs * (1 - Math.pow(1 - k, 3))) / 10) * 10;
        if (val !== lastV) {
          if (k > 0 && Math.floor(val / (abs / 12 || 1)) !== Math.floor(lastV / (abs / 12 || 1))) net >= 0 ? sfx.tick(val) : null;
          lastV = val;
          b.textContent = `${net >= 0 ? '+' : '−'}${money(val)}`;
        }
        if (k < 1) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    if (net >= 0) sfx.chips();
  }
  busy = false;
  $('over-next').focus();
}

function onOverNext() {
  $('over').hidden = true;
  d.continueAfterGame();
  view.clearAll();
  if (d.active) enterGame();
  else if (d.mode === 'table') renderTable();
  else renderLadder();
  refillMoment();
}

function enterGame() {
  show('game');
  selected = [];
  renderHud();
  const g = d.game;
  finalSeen = g.finalTurnBy !== null;
  if (g.phase === 'over') return gameOver();
  view.clearAll();
  view.placeTray(trayFaces(g));
  if (g.phase === 'keep') view.throw(g.roll, g.current === 0 ? 'player' : 'cpu', true);
  if (g.current === 1) return void runCpu();
  if (g.phase === 'keep') startPicking();
  else afterTurn();
}

// ---------- boot ----------
// Hold to roll: the dice are picked up and rattle harder the longer you hold;
// let go to throw. A quick tap still rolls, just softly.
function wireHoldToRoll() {
  const rb = $('btn-roll');
  let hold = null;
  const powerAt = (now) => {
    const k = Math.max(0, Math.min(1, (now - hold.t0 - 120) / 1000));
    return 1 - Math.pow(1 - k, 2);
  };
  const loop = (now) => {
    if (!hold) return;
    const p = powerAt(now);
    rb.style.transform = `rotate(${((Math.random() * 2 - 1) * (0.6 + 3 * p)).toFixed(2)}deg) scale(${(1 - 0.06 * p).toFixed(3)})`;
    hold.raf = requestAnimationFrame(loop);
  };
  rb.addEventListener('pointerdown', (ev) => {
    if (rb.disabled || busy || hold || !d.isPlayerTurn) return;
    ev.preventDefault();
    rb.setPointerCapture?.(ev.pointerId);
    unlock();
    buzz(10);
    busy = holding = true;
    hold = { t0: performance.now(), raf: 0 };
    rb.classList.add('holding');
    hold.prep = prepHold();
    hold.raf = requestAnimationFrame(loop);
  });
  const release = async () => {
    if (!hold) return;
    const h = hold;
    const power = powerAt(performance.now());
    hold = null;
    cancelAnimationFrame(h.raf);
    rb.style.transform = '';
    rb.classList.remove('holding');
    buzz(power > 0.6 ? 24 : 14);
    await h.prep;
    holding = false;
    onRoll(power, true);
  };
  rb.addEventListener('pointerup', release);
  rb.addEventListener('pointercancel', release);
  rb.addEventListener('contextmenu', (ev) => ev.preventDefault());
  rb.addEventListener('click', (ev) => ev.detail === 0 && onRoll(0.6));
}

async function boot() {
  for (const i of document.querySelectorAll('.tdice i')) i.innerHTML = letterSvg(i.textContent.trim());
  const intro = startIntro($('loading'), [...document.querySelectorAll('#logo-dice i')]);
  for (const b of document.querySelectorAll('.ink')) inkify(b);
  for (const b of document.querySelectorAll('.back')) b.innerHTML = ICON_BACK;
  for (const b of document.querySelectorAll('.x')) b.innerHTML = ICON_X;
  for (const b of document.querySelectorAll('.pcard')) b.insertAdjacentHTML('afterbegin', cardArt(b.dataset.card));
  for (const f of document.querySelectorAll('.rules .f'))
    f.innerHTML = [...f.textContent].map((c) => (COLORS[c] ? letterSvg(c, 'lf', true) : c === ' ' ? '<i class="gap"></i>' : c)).join('');
  $('scene-art').innerHTML = TABLE_SCENE;
  for (const sv of document.querySelectorAll('.len svg'))
    sv.innerHTML = `<path d="${roughRect(78, 96, 10, 1.2)}" transform="translate(2 3)" fill="#6B655D" fill-opacity=".18"/><path d="${roughRect(78, 96, 10, 1.4)}" fill="#FFFDF7" stroke="#5A544C" stroke-width="2.2"/>`;
  document.querySelector('#you-row .face').outerHTML = faceSvg(YOU, 44).replace('<svg', '<svg class="face"');
  const table = $('dice');
  show('game');
  const synced = connect(d); // pick up a newer save from the player's account
  try {
    view = await Promise.race([create3D(table, imp), new Promise((_, no) => setTimeout(() => no(new Error('3D timed out')), 15000))]);
  } catch (err) {
    console.warn('3D dice unavailable, using flat dice:', err);
    table.querySelector('canvas')?.remove();
    view = create2D(table);
  }
  applyLooks();

  document.addEventListener('pointerdown', unlock, { passive: true });
  view.setFx({
    rattle(p, from) {
      sfx.rattle(p);
      if (from === 'player' && holding) buzz(Math.round(6 + 12 * p));
    },
    hit(k, kind, from) {
      sfx.hit(k, kind);
      if (from === 'player' && kind === 'floor' && k > 0.5) buzz(Math.round(8 + 14 * k));
    },
  });
  wireHoldToRoll();
  $('btn-bank').onclick = onBank;
  $('btn-all').onclick = onTakeAll;
  $('over-next').onclick = onOverNext;
  $('btn-back').onclick = () => {
    if (busy) return;
    view.clearAll();
    d.mode === 'table' ? renderTable() : renderLadder();
  };
  $('opp').onclick = (ev) => {
    if (ev.target === $('opp')) $('opp').hidden = true;
  };
  $('opp-play').onclick = () => {
    $('opp').hidden = true;
    $('ladder-play').click();
  };
  $('home-play').onclick = renderPick;
  $('pick-chips').innerHTML = faceSvg(HOUSE, 96);
  $('pick-risk').innerHTML = faceSvg(RISK, 96);
  $('ladder-play').onclick = () => {
    d.setMode('ladder');
    if (!d.active) d.startLadder();
    enterGame();
  };
  wireRiskHold();
  $('r-cash').onclick = riskCash;
  $('r-slider').oninput = () => {
    const sl = $('r-slider');
    const v = Number(sl.value);
    for (const n of NOTCHES) if (Math.abs(v - n) <= 18) sl.value = String(n);
    riskIdle();
  };
  $('table-play').onclick = () => {
    d.setMode('table');
    if (!d.active) d.startTable(bet, format);
    enterGame();
  };
  $('table-new').onclick = () => ($('forfeit').hidden = false);
  $('forfeit-yes').onclick = () => {
    d.forfeitTable();
    $('forfeit').hidden = true;
    renderTable();
    refillMoment();
  };
  for (const b of document.querySelectorAll('[data-go]'))
    b.onclick = () => ({ home: renderHome, pick: renderPick, ladder: renderLadder, table: renderTable, stats: renderStats, shop: renderShop, risk: renderRisk })[b.dataset.go]();
  $('bet-slider').oninput = () => {
    snapSlider();
    renderTable();
  };
  for (const b of document.querySelectorAll('[data-format]'))
    b.onclick = () => {
      format = Number(b.dataset.format);
      renderTable();
    };
  for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => ($(b.dataset.open).hidden = false);
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => ($(b.dataset.close).hidden = true);

  await Promise.race([synced, wait(2500)]);
  renderHome();
  await intro.finish();
  refillMoment();
  // The animation board (a separate page) drives the moments through this.
  window.__LAB?.({ get view() { return view; }, renderHome, renderPick, renderLadder, renderTable, renderStats, overFx, stampSvg, letterSvg, underline, bustFx, hotFx, lastTurnFx, bankFx, show, wait, sfx,
    setLooks(o) { Object.assign(looks, o); applyLooks(); }, get looks() { return looks; } });
}

boot();
