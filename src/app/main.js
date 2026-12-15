// DICEY Spell (Dec 14): one screen, one press-your-luck loop. Bet, hold to roll
// 5 dice; each roll needs the next letter of DICEY ($ is wild). A hit locks that
// die in green and climbs the ladder; roll the dice left or cash out. A miss busts.
// All rules and money live in the engine; this file only shows state and forwards taps.

import { Dicey, BETS, WORD, LADDER, payout, stakeMult, hitChance, START_BANKROLL, xpNeed, MAX_LEVEL, levelCash, SKINS, skinById } from '../engine/index.ts';
import { skinDie, skinImages, look } from './skins.js';
import { create2D } from './view2d.js';
import { create3D } from './view3d.js';
import { letterSvg, LETTER_PATHS } from './letters.js';
import { loadLooks, tableArt, FEEL_K } from './looks.js';
import { startIntro } from './intro.js';
import { storage, connect } from './cloud.js';
import { sfx, buzz, unlock, settings, setSetting } from './feel.js';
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
const pct = (k) => Math.round(hitChance(k) * 100) + '%';

const d = new Dicey(storage);
d.retireOldModes(); // Ladder, My Table, Risk and Poker are gone: anything riding there comes back
let view = null;
let busy = false; // dice are moving or money is counting
let holding = false; // finger on the roll button
let armWait = false; // bet just locked: Hold to roll waits for the finger to lift
let bet = d.betSize;
let mark = null; // stamped word on the table
let ended = null; // how the last climb ended: { rung, cashed }

const ICON_BACK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.2 2.8 L5.1 10.2 L12.8 17.3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// ---------- screens ----------
const TABBED = ['home', 'shop', 'stats'];
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  $('tabs').hidden = !TABBED.includes(id);
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t.dataset.to === id);
}
// Money in the corner: a $ die, then the number without its $.
const cashText = (n) => money(n).replace('$', '');
function setBank(n = d.profile.bankroll) {
  for (const id of ['bank-h', 'bank-g', 'bank-s', 'bank-sh']) $(id).textContent = cashText(n);
  renderLevel();
}

// ---------- level + XP ----------
function renderLevel(level = d.profile.level ?? 1, xp = d.profile.xp ?? 0) {
  const k = level >= MAX_LEVEL ? 1 : Math.min(1, xp / xpNeed(level));
  for (const id of ['lvl-h', 'lvl-g']) {
    const el = $(id);
    el.querySelector('span').textContent = level;
    el.querySelector('s').style.width = (k * 100).toFixed(1) + '%';
    el.setAttribute('aria-label', `Level ${level}, ${Math.round(k * 100)}% to next`);
  }
}

// ---------- shop: dice skins ----------
const FACES6 = ['D', 'C', '$', 'Y', 'I', 'E'];
async function applySkin() {
  const id = d.profile.skin ?? 'classic';
  view?.skin2d?.(id);
  if (view?.skin) {
    if (id === 'classic') view.skin(null);
    else {
      const imgs = await skinImages(id, FACES6);
      view.skin(Object.fromEntries(FACES6.map((f, i) => [f, imgs[i]])));
    }
  }
}
let confirmId = null;
let confirmT = 0;
function renderShop() {
  setBank();
  const p = d.profile;
  const own = d.skinsOwned;
  const cur = p.skin ?? 'classic';
  $('inuse-dice').innerHTML = WORD.map((l) => skinDie(cur, l)).join('');
  $('inuse-name').textContent = skinById(cur)?.name ?? 'Classic';
  $('shop-grid').innerHTML = SKINS.map((s) => {
    const has = own.includes(s.id);
    const lock = !has && (p.level ?? 1) < s.level;
    const poor = !has && !lock && s.price >= p.bankroll;
    let btn;
    if (cur === s.id) btn = '<button class="buy used" disabled>In use</button>';
    else if (has) btn = `<button class="buy" data-eq="${s.id}">Use</button>`;
    else if (lock) btn = `<button class="buy locked" disabled>Level ${s.level}</button>`;
    else if (confirmId === s.id) btn = `<button class="buy ask" data-buy="${s.id}">Buy for ${shortMoney(s.price)}?</button>`;
    else btn = `<button class="buy ${poor ? 'poor' : 'gold'}" data-buy="${s.id}"${poor ? ' disabled' : ''}>${shortMoney(s.price)}</button>`;
    return `<div class="sk${cur === s.id ? ' on' : ''}${lock ? ' lock' : ''}"><div class="pv">${skinDie(s.id, 'D')}${skinDie(s.id, '$', true)}</div><h2>${s.name}</h2><span class="t">${look(s.id).note}</span>${btn}</div>`;
  }).join('');
  show('shop');
}
function onShopTap(e) {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.eq) {
    d.equipSkin(b.dataset.eq);
    sfx.chips();
    buzz(14);
    applySkin();
    return renderShop();
  }
  const id = b.dataset.buy;
  if (!id) return;
  if (confirmId !== id || performance.now() - confirmT > 4000) {
    confirmId = id;
    confirmT = performance.now();
    buzz(10);
    return renderShop();
  }
  confirmId = null;
  const before = d.profile.bankroll;
  try {
    d.buySkin(id);
  } catch {
    return renderShop();
  }
  sfx.win();
  buzz([20, 30, 40]);
  rain();
  applySkin();
  renderShop();
  bumpBank(before, d.profile.bankroll, 'bank-sh');
}

// Level-ups just reached: a toast drops in, the cash counts into the bankroll.
// Every 5th level is gold; a level that opens a Shop skin also rains dice.
async function levelMoment(ups = d.takeLevelUps()) {
  if (!ups.length) return;
  const cash = ups.reduce((a, u) => a + u.cash, 0);
  const top = ups[ups.length - 1];
  const big = ups.some((u) => u.kind !== 'level');
  const skin = ups.some((u) => u.skin);
  const lv = $('lvl-g');
  renderLevel(top.level, 0);
  lv.classList.add('up');
  const el = document.createElement('div');
  el.className = 'lvup' + (big ? ' gold' : '');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<small>LEVEL UP</small><b>Level ${top.level}</b><em class="num">+${money(cash)}</em>${skin ? '<span class="sk">New dice skin unlocked</span>' : ''}`;
  $('app').append(el);
  void el.offsetWidth;
  el.classList.add('in');
  sfx.win();
  buzz(big ? [30, 40, 60] : [16, 30, 16]);
  if (skin || top.kind === 'big') rain();
  const bank = d.profile.bankroll;
  await bumpBank(bank - cash, bank);
  renderLevel();
  setTimeout(() => {
    el.classList.add('out');
    lv.classList.remove('up');
    setTimeout(() => el.remove(), 450);
  }, big ? 2200 : 1500);
}

function renderSettings() {
  $('set-sound').setAttribute('aria-checked', String(settings.sound));
  $('set-haptics').setAttribute('aria-checked', String(settings.haptics));
  show('settings');
}
function renderHome() {
  setBank();
  show('home');
}

// ---------- the ladder: D I C E Y, what each rung pays ----------
function buildLadder() {
  $('ladder').innerHTML = WORD.map((l, i) => `<li><i>${letterSvg(l)}</i><span class="lx num">${LADDER[i]}x</span><b class="lv num"></b></li>`).join('');
}
const xs = (x) => `${+x.toFixed(2)}x`;
const hotsNow = () => d.climb?.hot ?? ended?.hots ?? 0;
function renderLadder() {
  const c = d.climb;
  const b = c?.bet ?? bet;
  const hots = hotsNow();
  const got = c ? c.kept.length : ended?.rung ?? 0;
  $('ladder').classList.toggle('hot', hots > 0);
  [...$('ladder').children].forEach((li, i) => {
    li.querySelector('.lx').textContent = xs(LADDER[i] * stakeMult(hots));
    li.querySelector('.lv').textContent = shortMoney(payout(b, i + 1, hots));
    li.classList.toggle('got', i < got && !ended?.bust);
    li.classList.toggle('next', !!c && i === got);
    li.classList.toggle('cash', !!ended?.cashed && i === ended.rung - 1);
  });
  $('ladder').classList.toggle('dim', !!ended?.cashed);
  $('ladder').classList.toggle('out', !!ended?.bust);
}

// ---------- the game screen ----------
function renderControls() {
  const c = d.climb;
  setBank();
  $('bet').textContent = money(c?.bet ?? bet);
  const i = BETS.indexOf(bet);
  $('bet-dn').disabled = !!c || busy || i <= 0;
  $('bet-up').disabled = !!c || busy || i < 0 || i >= BETS.length - 1 || BETS[i + 1] > d.profile.bankroll;
  $('bet-box').classList.toggle('locked', !!c);
  $('bet-label').textContent = c ? 'LOCKED' : 'HOLD TO LOCK';
  $('btn-roll').querySelector('span').textContent = armWait === true ? 'Bet locked' : 'Hold to roll';
  $('btn-roll').classList.toggle('armwait', armWait === true);
  $('btn-roll').classList.toggle('off', !c && !armWait);
  const climbing = !!c && (c.kept.length > 0 || !!c.hot);
  document.querySelector('.betrow').hidden = climbing;
  $('btn-cash').hidden = !climbing;
  if (climbing) $('cash-amt').textContent = money(payout(c.bet, c.kept.length, c.hot ?? 0));
  $('btn-cash').disabled = busy;
  $('btn-roll').disabled = (busy && !holding) || !!armWait;
}

function status(html) {
  $('status').innerHTML = html;
}

function renderGame() {
  bet = d.climb ? d.climb.bet : d.betSize;
  renderControls();
  renderLadder();
  const c = d.climb;
  if (c) {
    const k = c.kept.length;
    const lead = c.hot ? `<b class="hotx">HOT ${xs(stakeMult(c.hot))}</b> · ` : k ? '' : 'Bet locked · ';
    status(`${lead}Roll ${5 - k} for <b>${WORD[k]}</b> · ${pct(k)} to hit`);
  } else if (!ended) status('Pick a bet, then hold to lock it');
}

function enterGame() {
  show('game');
  clearMark();
  if (view) {
    view.dim?.(false);
    view.clearAll();
    // Back to a climb in progress: the locked dice are waiting in their row.
    if (d.climb) view.placeTray(d.climb.kept);
  }
  ended = null;
  renderGame();
}

function clearMark() {
  if (mark) unstamp(mark);
  mark = null;
  $('result').className = '';
  $('result').textContent = '';
}

// ---------- the roll ----------
// Pressing roll picks up every die that isn't locked; they rattle while held.
// A new climb clears the table first.
function prepHold() {
  view.setSelectable(false, null);
  clearMark();
  if (!d.climb?.kept.length) {
    ended = null;
    renderLadder();
    view.dim?.(false);
    view.clearAll();
  }
  view.grab(5 - (d.climb?.kept.length ?? 0), 'player');
  return Promise.resolve();
}

async function onRoll(power) {
  busy = true;
  renderControls();
  let r;
  try {
    r = d.spellRoll();
  } catch {
    busy = false;
    view.clearAll();
    return renderGame();
  }
  await view.throw(r.faces, 'player', false, power);
  if (r.bust) return bust(r);
  if (r.clean) return hotDice(r);
  // Hit: the die with the letter lifts out and locks in green.
  sfx.pop(r.rung + 1);
  buzz(14);
  await view.keep([r.hit]);
  if (r.done) return hotDice(r);
  busy = false;
  renderGame();
  levelMoment();
}

async function bust(r) {
  ended = { rung: r.rung, bust: true, hots: r.hots };
  view.bust();
  await wait(220);
  mark = stamp($('dice'), 'BUST', '#FFFFFF', -6 + Math.random() * 5);
  sfx.lose?.();
  buzz([20, 30, 40]);
  renderLadder();
  status(`No <b>${WORD[r.rung]}</b> · bust`);
  await finish();
}

// Hot dice: the whole word is spelled (one letter at a time, or a clean D I C E Y
// in one roll). The stake becomes the full DICEY payout and every die frees up:
// cash it, or roll on into a new series at bigger multipliers.
async function hotDice(r) {
  if (r.clean) {
    const order = WORD.map((l) => r.faces.indexOf(l));
    sfx.pop(6);
    buzz([14, 30, 14]);
    await view.keep(order);
  }
  for (let i = 0; i < 5; i++) setTimeout(() => view.hop(i, 320), i * 70);
  await wait(240);
  mark = stamp($('dice'), r.clean ? 'CLEAN DICEY' : 'HOT DICE', '#2BD46A', -5 + Math.random() * 4);
  sfx.stamp?.(1.3);
  view.kick(0.3);
  buzz([30, 40, 60]);
  rain();
  const lad = $('ladder');
  lad.classList.remove('heat');
  void lad.offsetWidth;
  lad.classList.add('heat');
  await wait(380);
  sfx.win();
  busy = false;
  renderGame();
  levelMoment();
  const c = d.climb;
  status(`<b class="hotx">HOT DICE</b> · stake ${xs(stakeMult(c.hot))} · cash out or roll on`);
}

// Lock the bet in: it leaves the bankroll and the button turns into Hold to roll.
async function lockBet() {
  if (d.climb || busy) return;
  let c;
  try {
    c = d.spellLock(bet);
  } catch {
    return renderGame();
  }
  busy = true;
  ended = null;
  clearMark();
  view.dim?.(false);
  view.clearAll();
  sfx.chips();
  buzz([16, 40, 26]);
  const box = $('bet-box');
  box.classList.remove('lockpop');
  void box.offsetWidth;
  box.classList.add('lockpop');
  const ups = d.takeLevelUps();
  const lc = ups.reduce((a, u) => a + u.cash, 0);
  renderGame();
  renderLevel(d.profile.level - ups.length, ups.length ? xpNeed(d.profile.level - 1) : d.profile.xp);
  await bumpBank(d.profile.bankroll - lc + c.bet, d.profile.bankroll - lc);
  if (ups.length) setBank(d.profile.bankroll - lc), levelMoment(ups);
  else renderLevel();
  busy = false;
  renderGame();
}

async function cashOut() {
  if (busy || !d.climb || (!d.climb.kept.length && !d.climb.hot)) return;
  busy = true;
  const rung = d.climb.kept.length;
  const hots = d.climb.hot ?? 0;
  const win = d.spellCash();
  ended = { rung, cashed: true, hots };
  renderControls();
  renderLadder();
  buzz(18);
  sfx.win();
  await countResult(win, 650);
  status(rung ? `Cashed at <b>${WORD[rung - 1]}</b> · ${xs(LADDER[rung - 1] * stakeMult(hots))}` : `Cashed <b>DICEY</b> · ${xs(stakeMult(hots))}`);
  await bumpBank(d.profile.bankroll - win, d.profile.bankroll);
  await finish();
}

async function finish() {
  bet = d.betSize;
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

async function bumpBank(from, to, id = 'bank-g') {
  const el = $(id);
  el.classList.add('bump');
  const t0 = performance.now();
  await new Promise((done) => {
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 420);
      el.textContent = cashText(from + (to - from) * k);
      if (k < 1) requestAnimationFrame(step);
      else done();
    };
    requestAnimationFrame(step);
  });
  setBank(to);
  setTimeout(() => el.classList.remove('bump'), 400);
}

// The whole word: dice rain down the whole screen.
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
  bet = d.betSize;
  busy = false;
}

// ---------- stats ----------
// ---------- stats ----------
let statsRange = 'all';
const RANGES = { day: 'TODAY’S PROFIT', week: 'THIS WEEK’S PROFIT', all: 'ALL-TIME PROFIT' };
function rangeStart(r) {
  if (r === 'all') return -Infinity;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return r === 'day' ? t.getTime() : Date.now() - 7 * 864e5;
}
const signed = (n) => (n < 0 ? '−' : '+') + money(Math.abs(n));
function niceStep(span) {
  const raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || mag;
}
function drawChart(series, base, baseLabel, leftLabel, up) {
  const box = $('chart'), svg = $('chart-svg');
  const W = Math.max(200, box.clientWidth), H = Math.max(120, box.clientHeight) - 20;
  svg.setAttribute('viewBox', `0 0 ${W} ${H + 20}`);
  let lo = Math.min(base, ...series), hi = Math.max(base, ...series);
  if (hi - lo < 1) { lo -= 100; hi += 100; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  const y = (v) => 8 + (H - 8) * (1 - (v - lo) / (hi - lo));
  const x = (i) => (series.length < 2 ? W : (W * i) / (series.length - 1));
  const col = up ? '#2BD46A' : '#E5484D';
  let o = `<defs><linearGradient id="cg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".32"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>`;
  const step = niceStep(hi - lo);
  const seen = new Set([shortMoney(base)]);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    if (Math.abs(y(v) - y(base)) < 12 || seen.has(shortMoney(v))) continue;
    seen.add(shortMoney(v));
    o += `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#1f1f1f"/><text x="${W}" y="${y(v) - 4}" text-anchor="end">${shortMoney(v)}</text>`;
  }
  o += `<line x1="0" x2="${W}" y1="${y(base)}" y2="${y(base)}" stroke="#8a8a8a" stroke-width="1.5" stroke-dasharray="5 4"/><text class="tl" x="2" y="${y(base) - 6}">${baseLabel}</text>`;
  const pts = series.map((v, i) => [x(i), y(v)]);
  if (series.length < 2) pts.unshift([0, pts[0][1]]);
  const line = pts.map(([a, b], i) => (i ? 'L' : 'M') + a.toFixed(1) + ' ' + b.toFixed(1)).join(' ');
  o += `<path d="${line} L${W} ${H} L0 ${H} Z" fill="url(#cg)"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  const pk = series.indexOf(Math.max(...series));
  if (series.length > 2 && pk < series.length - 1 && series[pk] > base) {
    const [px, py] = [x(pk), y(series[pk])];
    const anchor = px < 40 ? 'start' : px > W - 40 ? 'end' : 'middle';
    o += `<circle cx="${px}" cy="${py}" r="4" fill="#fff"/><text class="tp" x="${px}" y="${py - 9}" text-anchor="${anchor}">peak ${shortMoney(series[pk])}</text>`;
  }
  const [ex, ey] = pts[pts.length - 1];
  o += `<circle cx="${ex}" cy="${ey}" r="5" fill="${col}" stroke="#0B0B0B" stroke-width="2"/>`;
  o += `<text x="0" y="${H + 16}">${leftLabel}</text><text x="${W}" y="${H + 16}" text-anchor="end">now</text>`;
  svg.innerHTML = o;
}
function renderStats() {
  const p = d.profile;
  const n = (k) => p.stats[k] ?? 0;
  setBank();
  show('stats');
  const now = worthNow();
  const from = rangeStart(statsRange);
  let profit, series, base, baseLabel, leftLabel;
  if (statsRange === 'all') {
    profit = n('won') - (n('wagered') - (p.spell?.bet ?? 0));
    series = [START_BANKROLL, ...(p.history ?? [])].slice(-200);
    base = START_BANKROLL;
    baseLabel = `start ${shortMoney(START_BANKROLL)}`;
    leftLabel = 'first climb';
  } else {
    profit = (p.nets ?? []).filter(([t]) => t >= from).reduce((a, [, v]) => a + v, 0);
    const hist = p.history ?? [], ht = p.historyT ?? [], off = hist.length - ht.length;
    let start = null;
    series = [];
    for (let i = off; i < hist.length; i++) {
      if (ht[i - off] >= from) series.push(hist[i]);
      else start = hist[i];
    }
    if (start == null) start = series.length ? series[0] : now;
    series = [start, ...series];
    if (series[series.length - 1] !== now) series.push(now);
    base = start;
    baseLabel = `${statsRange === 'day' ? 'start of today' : 'a week ago'} ${shortMoney(start)}`;
    leftLabel = statsRange === 'day' ? 'this morning' : '7 days ago';
  }
  $('profit-label').textContent = RANGES[statsRange];
  const pe = $('profit');
  pe.textContent = signed(profit);
  pe.className = 'num ' + (profit < 0 ? 'dn' : profit > 0 ? 'up' : '');
  drawChart(series, base, baseLabel, leftLabel, profit >= 0);
  const mult = n('bestMult');
  const rows = [
    [n('hands'), 'climbs'],
    [n('hands') ? `${Math.round((n('paid') / n('hands')) * 100)}%` : '—', 'cashed out'],
    [n('bestWin') ? shortMoney(n('bestWin')) : '—', 'best win', 'up'],
    [shortMoney(n('wagered')), 'wagered'],
    [n('dicey'), 'DICEY spelled'],
    [n('busts'), 'busts', n('busts') ? 'dn' : ''],
    [mult ? 'x' + (Math.round(mult * 10) / 10) : '—', 'top multiplier'],
    [n('bestHot'), 'best DICEY chain'],
    [n('bigBet') ? shortMoney(n('bigBet')) : '—', 'biggest bet'],
  ];
  $('stat-grid').innerHTML = rows.map(([v, l, c]) => `<div class="stat"><b${c ? ` class="${c}"` : ''}>${v}</b><span class="t">${l}</span></div>`).join('');
}
const worthNow = () => d.profile.bankroll + (d.profile.spell?.bet ?? 0);

// ---------- input ----------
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
  // Hold to lock bet: a short hold fills the button green, then the bet locks.
  const LOCK_MS = 520;
  const bb = $('bet-box');
  let lock = null;
  const endLock = () => {
    if (!lock) return;
    cancelAnimationFrame(lock.raf);
    lock = null;
    bb.classList.remove('locking');
    bb.style.setProperty('--p', 0);
  };
  const lockStep = (now) => {
    if (!lock) return;
    const k = Math.min(1, (now - lock.t0) / LOCK_MS);
    bb.style.setProperty('--p', k.toFixed(3));
    const t = Math.floor(k * 5);
    if (t > lock.ticks) {
      lock.ticks = t;
      sfx.tick(t + 2);
      buzz(6);
    }
    if (k >= 1) {
      // Locked. Hold to roll stays off until the finger lifts and a second has passed.
      lock.done = true;
      lock.at = performance.now();
      armWait = true;
      bb.style.setProperty('--p', 1);
      lockBet();
      return;
    }
    lock.raf = requestAnimationFrame(lockStep);
  };
  let lastPointer = 0;
  let armedAt = 0; // when Hold to roll became live after a bet lock
  let pre = null; // a press right after locking must be a real hold before the dice are picked up
  // After the lift, the label slides from "Bet locked" to "Hold to roll", then it arms.
  const arm = () => {
    rb.classList.remove('swap');
    void rb.offsetWidth;
    rb.classList.add('swap');
    // A short pause after the swap, so the hand that just locked can't roll by accident.
    setTimeout(() => {
      armWait = false;
      armedAt = performance.now();
      renderControls();
    }, 600);
    armWait = 'swap';
    renderControls();
    rb.querySelector('span').textContent = 'Hold to roll';
  };
  // With no bet in play and nothing animating, no roll can be under way: drop any stale press.
  const unstick = () => {
    if (busy || d.climb) return;
    if (hold) cancelAnimationFrame(hold.raf), (hold = null);
    if (pre) clearTimeout(pre), (pre = null);
    holding = false;
    rb.classList.remove('holding');
    rb.style.transform = '';
  };
  const canStart = () => {
    unstick();
    if (busy || hold || lock || pre || armWait) return false;
    if (!d.climb && (bet < 1 || bet > d.profile.bankroll)) return false;
    return true;
  };
  bb.addEventListener('pointerdown', (ev) => {
    lastPointer = performance.now();
    if (d.climb || !canStart()) return;
    ev.preventDefault();
    unlock();
    bb.setPointerCapture?.(ev.pointerId);
    buzz(8);
    lock = { t0: performance.now(), ticks: 0, raf: 0 };
    bb.classList.add('locking');
    lock.raf = requestAnimationFrame(lockStep);
  });
  // Lock right now (a tap, or the phone cutting a hold short).
  const lockNow = () => {
    if (d.climb || busy || armWait) return;
    endLock();
    if (!(bet >= 1 && bet <= d.profile.bankroll)) return;
    armWait = true;
    bb.style.setProperty('--p', 0);
    lockBet();
    setTimeout(arm, 1000);
  };
  const lockUp = (ev) => {
    if (!lock) return;
    const { done, at } = lock;
    // The phone took the touch away mid-hold: the player meant to lock, so lock.
    if (!done && ev?.type === 'pointercancel' && ev.currentTarget === bb) return lockNow();
    endLock(); // let go early: no lock (a tap still locks, below)
    if (done) setTimeout(arm, Math.max(0, 1000 - (performance.now() - at)));
  };
  bb.addEventListener('pointerup', lockUp);
  bb.addEventListener('pointercancel', lockUp);
  // A tap on the bet locks it too, so the game never looks stuck.
  bb.addEventListener('click', () => {
    if (lock?.done) return;
    endLock(); // a click only comes after the finger is up, so any hold here is stale
    unstick();
    lockNow();
  });
  addEventListener('pointerup', lockUp); // in case the phone never hands the lift to the bet box
  addEventListener('pointercancel', lockUp);
  // Never let a half-finished press leave the controls stuck.
  setInterval(() => {
    const now = performance.now();
    if (lock && !lock.done && now - lock.t0 > 3000) endLock();
    else if (lock?.done && now - lock.at > 3000) lockUp();
    if (armWait === true && !lock && now - lastPointer > 4000) arm();
    if (pre && now - lastPointer > 3000) clearTimeout(pre), (pre = null);
  }, 1000);
  bb.addEventListener('contextmenu', (ev) => ev.preventDefault());
  rb.addEventListener('pointerdown', (ev) => {
    lastPointer = performance.now();
    if (!d.climb && !lock && !armWait && !busy) {
      // No bet locked yet: point at the bet instead of doing nothing.
      bb.classList.remove('nudge');
      void bb.offsetWidth;
      bb.classList.add('nudge');
      buzz(12);
      status('Hold your bet to lock it first');
      return;
    }
    if (!d.climb || !canStart()) return;
    ev.preventDefault();
    unlock();
    rb.setPointerCapture?.(ev.pointerId);
    const start = () => {
      pre = null;
      buzz(10);
      busy = holding = true;
      hold = { t0: performance.now(), raf: 0 };
      rb.classList.add('holding');
      hold.prep = prepHold();
      hold.raf = requestAnimationFrame(loop);
    };
    // Within a moment of locking the bet, a tap does nothing: only a held press rolls.
    if (performance.now() - armedAt < 1500) pre = setTimeout(start, 220);
    else start();
  });
  const release = async () => {
    lastPointer = performance.now();
    if (pre) {
      clearTimeout(pre); // let go too soon after locking: no roll
      pre = null;
      return;
    }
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
    // Real keyboard only: a touch can fire a click right after the lift.
    if (ev.detail !== 0 || performance.now() - lastPointer < 800 || !canStart()) return;
    if (!d.climb) return;
    busy = true;
    await prepHold();
    onRoll(0.6);
  });
}

function stepBet(dir) {
  if (d.climb || busy) return;
  const i = BETS.indexOf(bet);
  const next = BETS[Math.max(0, Math.min(BETS.length - 1, i + dir))];
  if (next > d.profile.bankroll) return;
  bet = next;
  d.setBetSize(bet);
  sfx.chips();
  buzz(6);
  renderControls();
  renderLadder();
}

// ---------- boot ----------
async function boot() {
  for (const i of document.querySelectorAll('.tdice i')) i.innerHTML = letterSvg(i.textContent.trim());
  const intro = startIntro($('loading'), [...document.querySelectorAll('#logo-dice i')]);
  for (const b of document.querySelectorAll('.back')) b.innerHTML = ICON_BACK;
  buildLadder();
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
  view.setLooks({ kept: 'row', bust: looks.bust, feel: FEEL_K[looks.feel], shadow: looks.shadow, sel: 'green' });
  applySkin();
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
  $('btn-cash').onclick = cashOut;
  $('home-play').onclick = enterGame;
  $('go-home').onclick = renderHome;
  for (const el of document.querySelectorAll('.bdie')) el.innerHTML = `<svg viewBox="24 16 52 72" aria-hidden="true"><path d="${LETTER_PATHS['$']}" fill="currentColor"/></svg>`;
  $('go-settings').onclick = renderSettings;
  $('settings-back').onclick = renderHome;
  $('settings-back').innerHTML = ICON_BACK;
  for (const [id, k] of [['set-sound', 'sound'], ['set-haptics', 'haptics']]) {
    $(id).onclick = () => { setSetting(k, !settings[k]); renderSettings(); if (k === 'haptics' && settings.haptics) buzz(15); };
  }
  $('go-stats').onclick = renderStats;
  $('go-shop').onclick = () => ((confirmId = null), renderShop());
  $('shop-back').onclick = renderHome;
  $('shop-grid').onclick = onShopTap;
  $('shop-back').innerHTML = ICON_BACK;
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
  window.__LAB?.({ d, get view() { return view; }, get busy() { return busy; } });
}

boot();
