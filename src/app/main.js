// DICEY Poker (Dec 13): one screen, one loop. Bet, hold to roll 6 dice, tap the
// ones to keep, hold to roll the rest once, and the paytable pays. All rules and
// money live in the engine; this file only shows state and forwards taps.

import { Dicey, PAYTABLE, BETS, handOf, START_BANKROLL } from '../engine/index.ts';
import { create2D } from './view2d.js';
import { create3D } from './view3d.js';
import { letterSvg } from './letters.js';
import { loadLooks, tableArt, FEEL_K } from './looks.js';
import { startIntro } from './intro.js';
import { storage, connect } from './cloud.js';
import { sfx, buzz, unlock } from './feel.js';
import { stamp, unstamp } from './moments.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const shortMoney = (n) => {
  const a = Math.abs(n);
  const v = a >= 1e6 ? +(a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? +(a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'K' : String(Math.round(a));
  return (n < 0 ? '−$' : '$') + v;
};
const imp = (u) => import(u);
const NONE = [false, false, false, false, false, false];

const d = new Dicey(storage);
d.retireOldModes(); // Ladder, My Table and Risk are gone: anything riding there comes back
let view = null;
let busy = false; // dice are moving or money is counting
let holding = false; // finger on the roll button
let held = [...NONE]; // dice kept from the first roll (by position)
let bet = d.pokerBet;
let mark = null; // stamped hand name on the table
let lastHit = null; // paytable row lit by the last hand

const ICON_BACK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.2 2.8 L5.1 10.2 L12.8 17.3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}
function setBank(n = d.profile.bankroll) {
  for (const id of ['bank-h', 'bank-g', 'bank-s']) $(id).textContent = money(n);
}

function renderHome() {
  setBank();
  show('home');
}

// ---------- paytable ----------
function buildPaytable() {
  $('pay').innerHTML = PAYTABLE.map((r) => {
    const md = r.id === 'jackpot' || r.id === 'dicey' ? `<span class="md">${[...r.show].map((c) => `<i>${letterSvg(c)}</i>`).join('')}</span>` : '';
    const name = r.id === 'jackpot' ? '<b>JACKPOT</b>' : r.id === 'dicey' ? '' : r.name;
    return `<li data-id="${r.id}"><span class="pn">${name}${md}</span><span class="px num">${r.pays}x</span><b class="pv num"></b></li>`;
  }).join('');
}
function renderPaytable(now = null, hit = null) {
  const b = d.hand?.bet ?? bet;
  for (const li of $('pay').children) {
    const r = PAYTABLE.find((x) => x.id === li.dataset.id);
    li.querySelector('.pv').textContent = money(r.pays * b);
    li.classList.toggle('now', !hit && r.id === now);
    li.classList.toggle('hit', r.id === hit);
  }
  $('pay').classList.toggle('dim', !!hit);
}

// ---------- the game screen ----------
const heldCount = () => held.filter(Boolean).length;
const heldIdx = () => held.flatMap((h, i) => (h ? [i] : []));

function renderControls() {
  const h = d.hand;
  setBank();
  $('bet').textContent = money(h?.bet ?? bet);
  const i = BETS.indexOf(bet);
  $('bet-dn').disabled = !!h || busy || i <= 0;
  $('bet-up').disabled = !!h || busy || i < 0 || i >= BETS.length - 1 || BETS[i + 1] > d.profile.bankroll;
  const label = h && heldCount() === 6 ? 'Stand' : 'Hold to roll';
  $('btn-roll').querySelector('span').textContent = label;
  $('btn-roll').disabled = busy && !holding;
}

function status(html) {
  $('status').innerHTML = html;
}

function renderGame() {
  bet = d.hand ? d.hand.bet : d.pokerBet;
  renderControls();
  if (d.hand) {
    renderPaytable(handOf(d.hand.roll)?.id);
    status('Tap dice to keep them, then roll the rest');
  } else if (!lastHit) {
    renderPaytable();
    status('Pick a bet and hold to roll');
  }
}

function enterGame() {
  show('game');
  if (d.hand && view) {
    // Back to a hand in progress: the dice drop back in, with the kept ones lifted.
    held = [...d.hand.held];
    clearMark();
    view.dim?.(false);
    view.clearAll();
    view.throw(d.hand.roll, 'player', true).then(startPicking);
  }
  renderGame();
}

let pickDie = null;
function startPicking() {
  view.setSelected(heldIdx());
  view.setSelectable(true, pickDie = (i) => {
    if (busy || !d.hand) return;
    held[i] = !held[i];
    sfx.tick(heldCount() + 3);
    buzz(8);
    view.setSelected(heldIdx());
    d.pokerHold(held);
    renderControls();
  });
}

function clearMark() {
  if (mark) unstamp(mark);
  mark = null;
  $('result').className = '';
  $('result').textContent = '';
}

// ---------- the roll ----------
// Pressing roll: on a deal all six are picked up; on the draw the kept dice
// slide to the far edge and the rest are picked up. They rattle while held.
function prepHold() {
  view.setSelectable(false, null);
  if (!d.hand) {
    clearMark();
    lastHit = null;
    renderPaytable();
    view.dim?.(false);
    view.recallTray();
    view.grab(6, 'player');
    return Promise.resolve();
  }
  const moving = view.keep(heldIdx());
  view.grab(6 - heldCount(), 'player');
  return moving;
}

async function onRoll(power) {
  busy = true;
  renderControls();
  if (!d.hand) {
    let h;
    try {
      h = d.pokerDeal(bet);
    } catch {
      busy = false;
      view.clearAll();
      return renderGame();
    }
    held = [...NONE];
    setBank();
    renderGame();
    await view.throw(h.roll, 'player', false, power);
    busy = false;
    startPicking();
    renderGame();
    return;
  }
  const r = d.pokerDraw(held);
  if (r.fresh.length) await view.throw(r.fresh, 'player', false, power);
  else await view.keep(heldIdx());
  await reveal(r);
}

// The hand lands: name it, pay it, light its row.
async function reveal(r) {
  held = [...NONE];
  const stake = r.win && r.hand ? r.win / r.hand.pays : 0;
  if (!r.hand) {
    view.dim?.(true);
    renderPaytable();
    status('No hand');
    sfx.lose?.();
  } else {
    lastHit = r.hand.id;
    renderPaytable(null, r.hand.id);
    const big = r.hand.pays >= 30;
    await wait(180);
    mark = stamp($('dice'), r.hand.id === 'jackpot' ? 'JACKPOT' : r.hand.name, '#FFFFFF', -5 + Math.random() * 6);
    sfx.stamp?.(big ? 1.3 : 0.8);
    view.kick(big ? 0.3 : 0.12);
    buzz(big ? [30, 40, 60] : 18);
    if (big) rain();
    await wait(380);
    if (r.hand.pays === 1) {
      $('result').textContent = 'Bet back';
      $('result').className = 'on';
      sfx.pop(2);
      status(`<b>${r.hand.name}</b> · your ${money(stake)} back`);
    } else {
      sfx.win();
      await countResult(r.win, big ? 1400 : 700);
      status(`<b>${r.hand.name}</b> pays ${r.hand.pays}x`);
    }
    await bumpBank(d.profile.bankroll - r.win, d.profile.bankroll);
  }
  bet = d.pokerBet;
  busy = false;
  renderControls();
  await refillMoment();
  renderControls();
}

function countResult(amt, ms) {
  const el = $('result');
  el.className = 'on';
  const t0 = performance.now();
  return new Promise((done) => {
    let lastTick = 0;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = '+' + money(amt * e);
      if (now - lastTick > 60 && k < 1) {
        sfx.tick(Math.floor(k * 8));
        lastTick = now;
      }
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
}

async function bumpBank(from, to) {
  const el = $('bank-g');
  el.classList.add('bump');
  const t0 = performance.now();
  await new Promise((done) => {
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 420);
      el.textContent = money(from + (to - from) * k);
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
  setBank(to);
  setTimeout(() => el.classList.remove('bump'), 400);
}

// Six of a kind or the jackpot: dice rain down the whole screen.
function rain() {
  const r = document.createElement('div');
  r.className = 'rain';
  const L = ['$', 'D', 'I', 'C', 'E', 'Y'];
  r.innerHTML = Array.from({ length: 22 }, (_, i) => `<i style="left:${(i * 4.5 + Math.random() * 3).toFixed(1)}%;--d:${(Math.random() * 1.1).toFixed(2)}s;--t:${(1.4 + Math.random() * 0.9).toFixed(2)}s;--r:${Math.round(Math.random() * 300 - 150)}deg">${letterSvg(L[i % 6])}</i>`).join('');
  $('app').append(r);
  setTimeout(() => r.remove(), 3600);
}

// ---------- broke: a chip stack drops in, +$1,000 flies to the bankroll ----------
const CHIPS = (() => {
  const chip = (x, y, fill, mark) =>
    `<path d="M${x - 30} ${y} v8 a30 10 0 0 0 60 0 v-8" fill="${fill}" stroke="#000" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<ellipse cx="${x}" cy="${y}" rx="30" ry="10" fill="${fill}" stroke="#000" stroke-width="2.4"/>` +
    `<ellipse cx="${x}" cy="${y}" rx="19" ry="6" fill="none" stroke="${mark}" stroke-width="2.4" stroke-dasharray="5 5"/>` +
    [-22, -8, 8, 22].map((dx) => `<path d="M${x + dx} ${y + 8 + (Math.abs(dx) > 15 ? -1 : 1.5)} v6" stroke="${mark}" stroke-width="3"/>`).join('');
  const stack = [[46, 70, '#fff', '#141414'], [49, 58, '#141414', '#fff'], [45, 46, '#fff', '#141414'], [50, 34, '#141414', '#fff']];
  return `<svg viewBox="0 0 96 96" aria-hidden="true">${stack.map(([x, y, f, m]) => chip(x, y, f, m)).join('')}</svg>`;
})();

async function refillMoment() {
  if (!d.takeRefill()) return;
  busy = true;
  renderControls();
  const bank = document.querySelector('.screen:not([hidden]) .bank');
  const amt = d.profile.bankroll;
  if (bank) bank.textContent = money(0);
  const el = document.createElement('div');
  el.className = 'refill';
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `${CHIPS}<b class="num">+${money(amt)}</b>`;
  $('app').append(el);
  sfx.chips();
  await wait(1150);
  if (bank) {
    const a = el.querySelector('b').getBoundingClientRect();
    const b = bank.getBoundingClientRect();
    el.classList.add('go');
    el.style.transform = `translate(${b.left + b.width / 2 - (a.left + a.width / 2)}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(.35)`;
    await wait(650);
    await bumpBank(0, amt);
  }
  el.remove();
  bet = d.pokerBet;
  busy = false;
}

// ---------- stats ----------
function drawChart(series) {
  const W = 340, H = 200, top = 22;
  const lo = Math.min(...series), hi = Math.max(...series);
  const span = hi - lo;
  const y = (v) => (span ? top + (H - top) * (1 - (v - lo) / span) : top + (H - top) / 2);
  const xy = series.map((v, i) => [series.length < 2 ? W : (W * i) / (series.length - 1), y(v)]);
  if (series.length < 2) xy.unshift([0, xy[0][1]]);
  const line = xy.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join(' ');
  $('chart-svg').innerHTML =
    `<path d="${line} L${W} ${H} L0 ${H} Z" fill="#fff" opacity=".08"/>` +
    `<path d="${line}" stroke="#fff" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
  $('chart-lo').textContent = shortMoney(series[0]);
  $('chart-hi').textContent = shortMoney(series[series.length - 1]);
}
function renderStats() {
  const p = d.profile;
  const n = (k) => p.stats[k] ?? 0;
  setBank();
  drawChart([START_BANKROLL, ...(p.history ?? [])].slice(-200));
  const rows = [
    [n('hands'), 'hands'],
    [n('hands') ? `${Math.round((n('paid') / n('hands')) * 100)}%` : '—', 'hands paid'],
    [shortMoney(n('bestWin')), 'best win'],
    [n('h_dicey'), '$DICEY'],
    [n('h_six') + n('h_jackpot'), 'six of a kind'],
    [n('h_jackpot'), 'jackpots'],
  ];
  $('stat-grid').innerHTML = rows.map(([v, l]) => `<div class="stat"><b>${v}</b><span class="t">${l}</span></div>`).join('');
  show('stats');
}

// ---------- input ----------
// Hold to roll: the dice are picked up and rattle harder the longer you hold;
// let go to throw. A quick tap still rolls, just softly. With all six kept it's Stand.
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
  const canStart = () => {
    if (busy || hold) return false;
    if (!d.hand && (bet < 1 || bet > d.profile.bankroll)) return false;
    return true;
  };
  rb.addEventListener('pointerdown', (ev) => {
    if (!canStart()) return;
    ev.preventDefault();
    unlock();
    if (d.hand && heldCount() === 6) {
      buzz(14);
      return onRoll(0.5); // Stand
    }
    rb.setPointerCapture?.(ev.pointerId);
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
    onRoll(power);
  };
  rb.addEventListener('pointerup', release);
  rb.addEventListener('pointercancel', release);
  rb.addEventListener('contextmenu', (ev) => ev.preventDefault());
  // Keyboard (Enter/Space): roll at medium strength.
  rb.addEventListener('click', async (ev) => {
    if (ev.detail !== 0 || !canStart()) return;
    if (!(d.hand && heldCount() === 6)) {
      busy = true;
      await prepHold();
    }
    onRoll(0.6);
  });
}

function stepBet(dir) {
  if (d.hand || busy) return;
  const i = BETS.indexOf(bet);
  const next = BETS[Math.max(0, Math.min(BETS.length - 1, i + dir))];
  if (next > d.profile.bankroll) return;
  bet = next;
  d.setPokerBet(bet);
  sfx.chips();
  buzz(6);
  renderControls();
  renderPaytable(null, lastHit);
}

// ---------- boot ----------
async function boot() {
  for (const i of document.querySelectorAll('.tdice i')) i.innerHTML = letterSvg(i.textContent.trim());
  const intro = startIntro($('loading'), [...document.querySelectorAll('#logo-dice i')]);
  for (const b of document.querySelectorAll('.back')) b.innerHTML = ICON_BACK;
  buildPaytable();
  const table = $('dice');
  table.insertAdjacentHTML('afterbegin', tableArt(loadLooks().table));
  show('game');
  const synced = connect(d); // pick up a newer save from the player's account
  try {
    view = await Promise.race([create3D(table, imp), new Promise((_, no) => setTimeout(() => no(new Error('3D timed out')), 15000))]);
  } catch (err) {
    console.warn('3D dice unavailable, using flat dice:', err);
    table.querySelector('canvas')?.remove();
    view = create2D(table);
  }
  const looks = loadLooks();
  view.setLooks({ kept: looks.kept, bust: looks.bust, feel: FEEL_K[looks.feel], shadow: looks.shadow, sel: looks.sel });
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
  $('bet-dn').onclick = () => stepBet(-1);
  $('bet-up').onclick = () => stepBet(1);
  $('home-play').onclick = enterGame;
  $('go-stats').onclick = renderStats;
  $('stats-back').onclick = renderHome;
  $('btn-home').onclick = () => {
    if (busy) return;
    renderHome();
  };

  await Promise.race([synced, wait(2500)]);
  renderHome();
  await intro.finish();
  refillMoment();
  // Test hook: only a page that set window.__LAB first (the test runner) gets this.
  window.__LAB?.({ d, pick: (i) => pickDie?.(i), get busy() { return busy; } });
}

boot();
