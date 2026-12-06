// Screens and game flow. All rules live in the engine; this file only shows
// state and forwards taps.

import {
  Dicey,
  browserStorage,
  keepOptions,
  scoreKeep,
  canBank,
  BUY_INS,
  TABLE_MULT,
  OPENER,
  TARGET,
  WIN_MULT,
  FIRST_WIN_BONUS,
  LOSS_REFUND,
} from '../engine/index.ts';
import { create2D } from './view2d.js';
import { create3D } from './view3d.js';
import { COLORS } from './theme.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pts = (n) => n.toLocaleString('en-US');
const imp = (u) => import(u); // CDN modules, resolved at run time

const d = new Dicey(browserStorage());
let view = null;
let busy = false;
let selected = [];
let format = 3;

// ---------- small helpers over the engine state ----------
const lastRoll = (g) => g.log.findLast((e) => e.t === 'roll').dice;
function bustedLastRoll(g) {
  const i = g.log.findLastIndex((e) => e.t === 'roll');
  return g.log.slice(i).some((e) => e.t === 'bust');
}
/** Dice set aside so far this turn (for restoring a paused game). */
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
const cpuName = () => (d.profile.active?.kind === 'ladder' ? `Stage ${d.profile.active.stage + 1}` : 'The House');

// ---------- screens ----------
function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
}
function say(text, tone = '') {
  const m = $('msg');
  m.textContent = text;
  m.dataset.tone = tone;
}

function renderHome() {
  const p = d.profile;
  $('bank-home').textContent = money(p.bankroll);
  const done = p.stage >= BUY_INS.length;
  $('ladder-steps').innerHTML = BUY_INS.map(
    (b, i) => `<li class="${i < p.stage ? 'beat' : i === p.stage ? 'next' : ''}"><span>Stage ${i + 1}</span><b>${money(b)}</b></li>`,
  ).join('');
  const buy = BUY_INS[p.stage];
  $('ladder-title').textContent = done ? 'Ladder complete' : `Stage ${p.stage + 1} of ${BUY_INS.length}`;
  $('ladder-info').textContent = done
    ? 'You beat every stage.'
    : `Best of 3. Buy-in ${money(buy)}. Win ${money(buy * (WIN_MULT + FIRST_WIN_BONUS))}, lose ${money(buy * (1 - LOSS_REFUND))}.`;
  $('ladder-play').disabled = done || p.bankroll < buy;
  $('ladder-play').textContent = done ? 'Done' : p.bankroll < buy ? `Need ${money(buy)}` : 'Play';
  const bet = $('bet');
  bet.max = String(p.bankroll);
  if (!bet.value || Number(bet.value) > p.bankroll) bet.value = String(Math.max(0, Math.min(p.bankroll, Math.floor(p.bankroll * 0.25))));
  renderBet();
  show('home');
}
function renderBet() {
  const p = d.profile;
  const bet = Math.floor(Number($('bet').value) || 0);
  const ok = bet >= 1 && bet <= p.bankroll;
  const swing = Math.floor(bet * TABLE_MULT[format]);
  $('bet-info').textContent =
    p.bankroll <= 0 ? "You're out of money." : ok ? `Win or lose ${money(swing)}.` : `Bet $1 to ${money(p.bankroll)}.`;
  $('table-play').disabled = !ok;
  for (const b of document.querySelectorAll('[data-format]')) b.setAttribute('aria-pressed', String(Number(b.dataset.format) === format));
}

function renderHud() {
  const g = d.game;
  const a = d.profile.active;
  if (!g || !a) return;
  const m = a.match;
  $('cpu-name').textContent = cpuName();
  $('cpu-score').textContent = pts(g.scores[1]);
  $('you-score').textContent = pts(g.scores[0]);
  $('cpu-row').classList.toggle('turn', g.phase !== 'over' && g.current === 1);
  $('you-row').classList.toggle('turn', g.phase !== 'over' && g.current === 0);
  const need = (m.format + 1) / 2;
  const pips = (w) => (m.format === 1 ? '' : Array.from({ length: need }, (_, i) => `<i class="${i < w ? 'won' : ''}"></i>`).join(''));
  $('cpu-pips').innerHTML = pips(m.wins[1]);
  $('you-pips').innerHTML = pips(m.wins[0]);
  $('stake').textContent = a.kind === 'ladder' ? `Buy-in ${money(a.buyIn)}` : `Bet ${money(a.bet)}`;
  $('turn-points').textContent = pts(g.turnPoints + (g.current === 0 ? selPoints() ?? 0 : 0));
  $('last-turn').hidden = g.finalTurnBy === null || g.phase === 'over';
  if (g.finalTurnBy !== null) $('last-turn').textContent = `Last turn: beat ${pts(g.scores[g.finalTurnBy])}`;
  renderButtons();
}

const selPoints = () => {
  const g = d.game;
  if (!g || g.phase !== 'keep' || !selected.length) return null;
  return scoreKeep(selected.map((i) => g.roll[i]));
};

function renderButtons() {
  const g = d.game;
  const roll = $('btn-roll');
  const bank = $('btn-bank');
  const all = $('btn-all');
  const mine = g && g.phase !== 'over' && g.current === 0 && !busy;
  roll.hidden = bank.hidden = false;
  all.hidden = true;
  if (!mine) {
    roll.disabled = bank.disabled = true;
    roll.textContent = 'Roll';
    bank.textContent = 'Bank';
    return;
  }
  if (g.phase === 'roll') {
    roll.disabled = false;
    roll.textContent = 'Hold to roll';
    bank.disabled = true;
    bank.textContent = 'Bank';
    return;
  }
  const sp = g.phase === 'keep' ? selPoints() : 0;
  const valid = g.phase === 'decide' || sp !== null;
  const total = g.turnPoints + (sp ?? 0);
  const left = g.phase === 'keep' ? g.diceLeft - selected.length : g.diceLeft;
  all.hidden = g.phase !== 'keep';
  roll.disabled = !valid;
  roll.textContent = !valid ? 'Pick scoring dice' : left === 0 || left === 6 ? 'Hot dice! Hold, roll 6' : `Hold, roll ${left}`;
  const opened = g.onBoard[0] || total >= OPENER;
  bank.disabled = !valid || !opened;
  bank.textContent = valid && !opened ? `Need ${OPENER} to open` : `Bank ${pts(total)}`;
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
  say('Tap the dice you want to keep.');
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
    say('Hot dice! All six come back.', 'good');
    await wait(900);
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
  say('');
  renderHud();
  await view.throw(lastRoll(g), 'player');
  if (bustedLastRoll(g)) {
    const lost = g.log.findLast((e) => e.t === 'bust').lost;
    say(lost ? `Bust! You lose ${pts(lost)}.` : 'Bust!', 'bad');
    await wait(1400);
    view.clearAll();
    busy = false;
    return afterTurn();
  }
  busy = false;
  startPicking();
}

async function onBank() {
  if (busy || !d.isPlayerTurn) return;
  busy = true;
  renderButtons();
  await commitKeep();
  const banked = d.game.turnPoints;
  d.playerBank();
  say(`You bank ${pts(banked)}.`, 'good');
  renderHud();
  await wait(900);
  view.clearAll();
  busy = false;
  afterTurn();
}

function onSelectAll() {
  const g = d.game;
  if (busy || !g || g.phase !== 'keep') return;
  const best = keepOptions(g.roll).reduce((a, b) => (b.indices.length > a.indices.length || (b.indices.length === a.indices.length && b.points > a.points) ? b : a));
  selected = [...best.indices];
  view.setSelected(selected);
  renderHud();
}

// ---------- CPU turn ----------
async function runCpu() {
  busy = true;
  renderHud();
  const who = cpuName();
  while (d.game && d.game.phase !== 'over' && d.game.current === 1) {
    const before = d.game;
    if (before.phase === 'roll') {
      say(`${who} is rolling…`);
      await wait(650);
    }
    const act = d.cpuStep();
    const g = d.game;
    if (act.t === 'roll') {
      renderHud();
      await view.throw(lastRoll(g), 'cpu');
      if (bustedLastRoll(g)) {
        say(`${who} busts!`, 'good');
        await wait(1400);
        view.clearAll();
      } else await wait(500);
    } else if (act.t === 'keep') {
      const e = g.log.at(-1);
      view.setSelected(act.indices);
      say(`${who} keeps ${e.dice.join(' ')} for ${pts(e.points)}.`);
      renderHud();
      await wait(900);
      await view.keep(act.indices);
      if (e.hotDice) {
        say(`${who} has hot dice!`, 'bad');
        await wait(800);
        view.clearTray();
      }
      await wait(350);
    } else if (act.t === 'bank') {
      const e = g.log.findLast((x) => x.t === 'bank');
      say(`${who} banks ${pts(e.points)}.`, 'bad');
      renderHud();
      await wait(1100);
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
  if (g.phase === 'roll') say(g.finalTurnBy === 1 ? 'Your last turn. Roll!' : 'Your turn. Roll!');
  else if (g.phase === 'decide') say('Roll again or bank?');
}

// ---------- end of game / match ----------
function gameOver() {
  const g = d.game;
  const a = d.profile.active;
  const m = a.match;
  const won = g.winner === 0;
  const wins = [m.wins[0] + (won ? 1 : 0), m.wins[1] + (won ? 0 : 1)];
  const need = (m.format + 1) / 2;
  const matchDone = wins[0] >= need || wins[1] >= need;
  let detail = `${pts(g.scores[0])} to ${pts(g.scores[1])}.`;
  let title = won ? 'You win the game' : `${cpuName()} wins the game`;
  if (matchDone) {
    const net = a.kind === 'ladder' ? (won ? a.buyIn * (WIN_MULT + FIRST_WIN_BONUS) : -a.buyIn * (1 - LOSS_REFUND)) : (won ? 1 : -1) * Math.floor(a.bet * TABLE_MULT[m.format]);
    title = won ? 'You win!' : 'You lose';
    if (m.format > 1) detail += ` Match ${wins[0]}-${wins[1]}.`;
    detail += ` ${net >= 0 ? '+' : '-'}${money(Math.abs(net))}`;
    if (won && a.kind === 'ladder') detail += a.stage + 1 < BUY_INS.length ? `. Stage ${a.stage + 2} unlocked.` : '. Ladder complete!';
  } else detail += ` Match ${wins[0]}-${wins[1]}, first to ${need}.`;
  $('over-title').textContent = title;
  $('over-title').dataset.tone = won ? 'good' : 'bad';
  $('over-detail').textContent = detail;
  $('over-next').textContent = matchDone ? 'Back to menu' : 'Next game';
  $('over').hidden = false;
  $('over-next').focus();
}

function onOverNext() {
  $('over').hidden = true;
  d.continueAfterGame();
  view.clearAll();
  if (d.profile.active) enterGame();
  else renderHome();
}

function enterGame() {
  show('game');
  selected = [];
  say('');
  renderHud();
  const g = d.game;
  if (g.phase === 'over') return gameOver();
  // Restore a paused turn exactly where it stopped.
  view.clearAll();
  view.placeTray(trayFaces(g));
  if (g.phase === 'keep') view.throw(g.roll, g.current === 0 ? 'player' : 'cpu', true);
  if (g.current === 1) return void runCpu();
  if (g.phase === 'keep') startPicking();
  else afterTurn();
}

// ---------- boot ----------
async function boot() {
  const table = $('table');
  show('game'); // the table needs a size before 3D starts
  try {
    view = await Promise.race([create3D(table, imp), new Promise((_, no) => setTimeout(() => no(new Error('3D timed out')), 15000))]);
  } catch (err) {
    console.warn('3D dice unavailable, using flat dice:', err);
    table.querySelector('canvas')?.remove();
    view = create2D(table);
    $('mode-note').hidden = false;
  }
  $('loading').hidden = true;

  // Hold to roll: press and hold to shake, let go to throw. The hold is pure
  // feel; the fair roll decides the faces either way.
  const rb = $('btn-roll');
  let held = 0;
  const release = (ev) => {
    if (!held) return;
    const long = performance.now() - held >= 280;
    held = 0;
    rb.classList.remove('holding');
    if (ev.type === 'pointerup' && long) onRoll();
    else if (ev.type === 'pointerup') say('Hold the button, then let go to roll.');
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
  rb.addEventListener('click', (ev) => ev.detail === 0 && onRoll()); // keyboard Enter/Space
  $('btn-bank').onclick = onBank;
  $('btn-all').onclick = onSelectAll;
  $('over-next').onclick = onOverNext;
  $('ladder-play').onclick = () => {
    d.startLadder();
    enterGame();
  };
  $('table-play').onclick = () => {
    d.startTable(Math.floor(Number($('bet').value)), format);
    enterGame();
  };
  $('bet').oninput = renderBet;
  for (const b of document.querySelectorAll('[data-format]'))
    b.onclick = () => {
      format = Number(b.dataset.format);
      renderBet();
    };
  for (const b of document.querySelectorAll('[data-frac]'))
    b.onclick = () => {
      $('bet').value = String(Math.max(1, Math.floor(d.profile.bankroll * Number(b.dataset.frac))));
      renderBet();
    };
  for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => ($(b.dataset.open).hidden = false);
  for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => ($(b.dataset.close).hidden = true);

  if (d.profile.active) enterGame();
  else renderHome();
}

// Color the letters of every $DICEY wordmark.
for (const el of document.querySelectorAll('.wordmark'))
  el.innerHTML = [...'$DICEY'].map((c) => `<span style="color:${COLORS[c]}">${c}</span>`).join('');

boot();
