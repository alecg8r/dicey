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
import { FACES, HOUSE, faceSvg } from './faces.js';
import { TABLE_SCENE } from './tablescene.js';
import { startIntro } from './intro.js';
import { storage, connect } from './cloud.js';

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
function drawFace(svg, fill) {
  svg.innerHTML = `<path d="${blobPath(44, 44, 1.6)}" transform="translate(4 4)" fill="${fill}" stroke="#5A544C" stroke-width="2.4"/><path d="M17 22 l3 0 M32 22 l3 0" stroke="#2A2723" stroke-width="3" stroke-linecap="round"/><path d="M18 33 Q26 37 34 32" fill="none" stroke="#2A2723" stroke-width="2.4" stroke-linecap="round"/>`;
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
const NOTCHES = [0, 100, 250, 500, 1000];
const wob = (x0, x1, y, amp, n, seed) => {
  let d = '';
  for (let i = 0; i <= n; i++) {
    const r = Math.sin(seed * 97 + i * 12.9898) * 43758.5453;
    d += (i ? ' L' : 'M') + (x0 + ((x1 - x0) * i) / n).toFixed(1) + ' ' + (y + (r - Math.floor(r) - 0.5) * 2 * amp).toFixed(1);
  }
  return d;
};
const CHALK_BASE =
  `<path d="${wob(0, 262, 22, 1.4, 16, 1)}" stroke="#FFFDF7" stroke-width="4" stroke-linecap="round" fill="none" opacity=".9"/>` +
  NOTCHES.map((v) => `<path d="M${(262 * v) / 1000} 13 L${(262 * v) / 1000} 31" stroke="#FFFDF7" stroke-width="2.4" stroke-linecap="round"/>`).join('');
function drawChalk(f) {
  const x = Math.max(0.5, 262 * f);
  $('chalk-art').innerHTML = CHALK_BASE + `<path d="${wob(0, x, 22, 1, Math.max(1, Math.round(x / 20)), 2)}" stroke="#2A2723" stroke-width="6" stroke-linecap="round" fill="none"/>`;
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
  const swing = Math.floor(bet * TABLE_MULT[format]);
  $('win-amt').textContent = '+' + money(swing);
  $('lose-amt').textContent = '−' + money(swing);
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
  $('forfeit-amt').textContent = '−' + money(swing);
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
  if (location.hash==='#lt' && g.finalTurnBy===null && g.current===0){g.scores[0]=1000;g.scores[1]=5200;g.finalTurnBy=1;g.onBoard=[true,true];}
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
  $('turn-points').textContent = g.phase === 'keep' || g.phase === 'decide' ? pts(g.turnPoints) : '';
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
  const mine = g && g.phase !== 'over' && g.current === 0 && !busy;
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

// ---------- big moments ----------
function fxLayer() {
  const el = document.createElement('div');
  el.className = 'fx';
  $('dice').append(el);
  return el;
}
async function bustFx() {
  const el = fxLayer();
  let p = '';
  for (let i = 0; i < 14; i++) p += `M${8 + i * 6.6 + jit(1.5)} ${18 + jit(3)} L${i * 6.6 + jit(1.5)} ${86 + jit(3)} `;
  el.innerHTML = `<svg class="scrib" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${p}" stroke="#C81E3A" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".75" fill="none"/></svg><div class="word" style="color:#C81E3A">BUST</div>`;
  await wait(1400);
  el.remove();
}
async function hotFx() {
  const el = fxLayer();
  let rays = '';
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    rays += `M${50 + 22 * Math.cos(a)} ${50 + 22 * Math.sin(a)} L${50 + 40 * Math.cos(a)} ${50 + 40 * Math.sin(a)} `;
  }
  el.innerHTML = `<svg class="scrib" viewBox="0 0 100 100" aria-hidden="true"><path d="${rays}" stroke="#FF7A00" stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke" fill="none"/></svg><div class="word hot" style="color:#FF7A00">HOT DICE!</div>`;
  await wait(1100);
  el.remove();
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
  await new Promise((done) => {
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 450);
      sc.textContent = pts(Math.round((start + points * k) / 50) * 50);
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
    selected = selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i];
    view.setSelected(selected);
    renderHud();
  });
  renderHud();
}

async function commitKeep() {
  const g = d.game;
  if (g.phase !== 'keep') return;
  const picks = selected;
  selected = [];
  view.setSelectable(false, null);
  d.playerKeep(picks);
  await view.keep(picks);
  if (d.game.log.at(-1).hotDice) {
    await hotFx();
    view.clearTray();
  }
}

async function onRoll() {
  if (busy || !d.isPlayerTurn) return;
  busy = true;
  renderButtons();
  await commitKeep();
  d.playerRoll();
  const g = d.game;
  renderHud();
  await view.throw(lastRoll(g), 'player');
  if (bustedLastRoll(g)) {
    await bustFx();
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
    if (d.game.phase === 'roll') await wait(600);
    const act = d.cpuStep();
    const g = d.game;
    if (act.t === 'roll') {
      renderHud();
      await view.throw(lastRoll(g), 'cpu');
      if (bustedLastRoll(g)) {
        await bustFx();
        view.clearAll();
      } else await wait(450);
    } else if (act.t === 'keep') {
      const e = g.log.at(-1);
      view.setSelected(act.indices);
      renderHud();
      await wait(850);
      await view.keep(act.indices);
      if (e.hotDice) {
        await hotFx();
        view.clearTray();
      }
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

function afterTurn() {
  const g = d.game;
  renderHud();
  if (!g) return;
  if (g.phase === 'over') return gameOver();
  if (g.current === 1) return void runCpu();
}

// ---------- end of game / match ----------
function gameOver() {
  const g = d.game;
  const a = d.active;
  const m = a.match;
  const won = g.winner === 0;
  const wins = [m.wins[0] + (won ? 1 : 0), m.wins[1] + (won ? 0 : 1)];
  const need = (m.format + 1) / 2;
  const matchDone = wins[0] >= need || wins[1] >= need;
  $('over-title').textContent = won ? 'You win!' : 'You lose';
  $('over-title').style.color = won ? 'var(--good)' : 'var(--bad)';
  $('over-score').textContent = `${pts(g.scores[0])} – ${pts(g.scores[1])}` + (m.format > 1 ? ` · ${wins[0]}–${wins[1]}` : '');
  const stamp = $('over-stamp');
  stamp.hidden = !matchDone;
  if (matchDone) {
    const net =
      a.kind === 'ladder'
        ? won
          ? a.buyIn * (WIN_MULT + FIRST_WIN_BONUS)
          : -a.buyIn * (1 - LOSS_REFUND)
        : (won ? 1 : -1) * Math.floor(a.bet * TABLE_MULT[m.format]);
    stamp.textContent = `${net >= 0 ? '+' : '−'}${money(Math.abs(net))}`;
    stamp.style.color = net >= 0 ? 'var(--good)' : 'var(--bad)';
  }
  $('over').hidden = false;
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
  if (g.phase === 'over') return gameOver();
  view.clearAll();
  view.placeTray(trayFaces(g));
  if (g.phase === 'keep') view.throw(g.roll, g.current === 0 ? 'player' : 'cpu', true);
  if (g.current === 1) return void runCpu();
  if (g.phase === 'keep') startPicking();
  else afterTurn();
}

// ---------- boot ----------
function wireHoldToRoll() {
  const rb = $('btn-roll');
  let held = 0;
  const release = (ev) => {
    if (!held) return;
    const long = performance.now() - held >= 280;
    held = 0;
    rb.classList.remove('holding');
    if (ev.type === 'pointerup' && long) onRoll();
    else if (ev.type === 'pointerup') tip('Hold, then let go');
  };
  rb.addEventListener('pointerdown', (ev) => {
    if (rb.disabled || busy) return;
    ev.preventDefault();
    rb.setPointerCapture?.(ev.pointerId);
    held = performance.now();
    rb.classList.add('holding');
    navigator.vibrate?.(15);
  });
  rb.addEventListener('pointerup', release);
  rb.addEventListener('pointercancel', release);
  rb.addEventListener('contextmenu', (ev) => ev.preventDefault());
  rb.addEventListener('click', (ev) => ev.detail === 0 && onRoll());
}

async function boot() {
  const intro = startIntro($('loading'), [...document.querySelectorAll('#logo-dice i')]);
  for (const b of document.querySelectorAll('.ink')) inkify(b);
  for (const b of document.querySelectorAll('.back')) b.innerHTML = ICON_BACK;
  for (const b of document.querySelectorAll('.x')) b.innerHTML = ICON_X;
  for (const b of document.querySelectorAll('.pcard')) b.insertAdjacentHTML('afterbegin', cardArt(b.dataset.card));
  for (const f of document.querySelectorAll('.rules .f'))
    f.innerHTML = [...f.textContent].map((c) => (COLORS[c] ? `<span style="color:${COLORS[c]}">${c}</span>` : c)).join('');
  $('scene-art').innerHTML = TABLE_SCENE;
  for (const sv of document.querySelectorAll('.len svg'))
    sv.innerHTML = `<path d="${roughRect(78, 96, 10, 1.2)}" transform="translate(2 3)" fill="#6B655D" fill-opacity=".18"/><path d="${roughRect(78, 96, 10, 1.4)}" fill="#FFFDF7" stroke="#5A544C" stroke-width="2.2"/>`;
  drawFace(document.querySelector('#you-row .face'), '#FFE98A');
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
  $('pick-chips').innerHTML = CHIPS;
  $('ladder-play').onclick = () => {
    d.setMode('ladder');
    if (!d.active) d.startLadder();
    enterGame();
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
    b.onclick = () => ({ home: renderHome, pick: renderPick, ladder: renderLadder, table: renderTable, stats: renderStats })[b.dataset.go]();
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
}

boot();
