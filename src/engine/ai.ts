// CPU brain. Every opponent plays the same fair dice by the same rules; only
// its decisions differ, set by a handful of style dials on sliding scales.

import { rand01, type Rng } from './dice';
import { keepOptions, type KeepOption } from './scoring';
import { canBank, OPENER, TARGET, type GameState, type Seat } from './game';
import { EV_CAP, EV_STEP, ROLL_EV } from './evtable';

export interface Style {
  risk: number; // 0.5 cautious .. 2.0 reckless: how far it pushes before banking
  pressure: number; // 0..1 how much the scoreboard changes its play
  hotNerve: number; // 0..1 willingness to keep rolling a big hot-dice turn
  openingPush: number; // 0..1 how far past the 500 opener it pushes
  endgame: number; // 0..1 how desperate it gets when the other side nears 5,000
  tilt: number; // -1..1 after busting: negative plays safer, positive angrier
  keepGreed: number; // 0..1 keeps every scoring die vs. saves dice to reroll
  mistakes: number; // 0..0.12 chance of a sloppy call (house AI is a bit beatable)
  skill?: number; // 0..1 gut feel (0) .. exact odds (1) for keeps and when to bank
}

/** Expected points from rolling n dice with t already in the turn (exact odds). */
function rollEV(n: number, t: number): number {
  if (t >= EV_CAP) return 0; // a monster turn: always worth banking
  const row = ROLL_EV[n - 1];
  const i = t / EV_STEP;
  const a = Math.floor(i);
  return row[a] + (row[Math.min(a + 1, row.length - 1)] - row[a]) * (i - a);
}
/** Turn value with t points and n dice to roll, banking or rolling, whichever is better. */
const turnValue = (n: number, t: number) => Math.max(t, rollEV(n, t));
/** Points at which banking beats rolling n dice, by the exact odds. */
const ODDS_BANK: Record<number, number> = {};
for (let n = 1; n <= 5; n++) {
  let t = 0;
  while (t < EV_CAP && t < rollEV(n, t)) t += EV_STEP;
  ODDS_BANK[n] = t;
}

/** Points banked at each number of dice left, for a neutral player. */
const BASE: Record<number, number> = { 6: Infinity, 5: 2000, 4: 600, 3: 350, 2: 250, 1: 200 };
/** Rough value of continuing with n dice (from the sim). */
const CONT: Record<number, number> = { 6: 400, 5: 290, 4: 210, 3: 150, 2: 110, 1: 70 };

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A fresh random style within sensible bounds (never braindead). */
export function randomStyle(rng: Rng, opts: { beatable?: boolean } = {}): Style {
  const r = () => rand01(rng);
  return {
    risk: lerp(0.55, 1.9, r()),
    pressure: r(),
    hotNerve: r(),
    openingPush: r(),
    endgame: r(),
    tilt: lerp(-1, 1, r()),
    keepGreed: r(),
    mistakes: opts.beatable ? lerp(0.03, 0.1, r()) : lerp(0, 0.03, r()),
  };
}

/** The 8 ladder opponents: fixed personalities, toughest last. Tuned by sim
 *  (sim/ladder-sim.ts) so each stage is harder than the one before. */
export const OPPONENTS: { name: string; vibe: string; style: Style }[] = [
  { name: 'Tony', vibe: 'Nervous', style: { risk: 0.45, pressure: 0.1, hotNerve: 0.1, openingPush: 0, endgame: 0.2, tilt: -0.5, keepGreed: 0.8, mistakes: 0.32, skill: 0 } },
  { name: 'Deb', vibe: 'Reckless', style: { risk: 1.6, pressure: 0.2, hotNerve: 1, openingPush: 1, endgame: 0.3, tilt: 0.6, keepGreed: 0.2, mistakes: 0.03, skill: 0 } },
  { name: 'The Professor', vibe: 'By the book', style: { risk: 1, pressure: 0.5, hotNerve: 0.6, openingPush: 0.3, endgame: 0.5, tilt: 0, keepGreed: 0.4, mistakes: 0.12, skill: 0.1 } },
  { name: 'Lucky Lou', vibe: 'Streaky', style: { risk: 1.2, pressure: 0.4, hotNerve: 0.9, openingPush: 0.5, endgame: 0.5, tilt: 1, keepGreed: 0.5, mistakes: 0.06, skill: 0.55 } },
  { name: 'Rosa', vibe: 'Patient', style: { risk: 0.9, pressure: 0.6, hotNerve: 0.4, openingPush: 0.2, endgame: 0.5, tilt: -0.6, keepGreed: 0.4, mistakes: 0.05, skill: 0.2 } },
  { name: 'Victor', vibe: 'Showman', style: { risk: 0.85, pressure: 1, hotNerve: 0.8, openingPush: 0.6, endgame: 1, tilt: 0.3, keepGreed: 0.3, mistakes: 0.005, skill: 1 } },
  { name: 'Ice', vibe: 'Cold', style: { risk: 1.05, pressure: 0.7, hotNerve: 0.6, openingPush: 0.3, endgame: 0.6, tilt: 0, keepGreed: 0.4, mistakes: 0.015, skill: 1 } },
  { name: 'Don', vibe: 'Final boss', style: { risk: 0.75, pressure: 0.8, hotNerve: 0.6, openingPush: 0.3, endgame: 0.7, tilt: 0, keepGreed: 0.4, mistakes: 0, skill: 1 } },
];

export const NEUTRAL: Style = {
  risk: 1,
  pressure: 0.6,
  hotNerve: 0.6,
  openingPush: 0.3,
  endgame: 0.6,
  tilt: 0,
  keepGreed: 0.4,
  mistakes: 0,
};

/** Which dice to keep from the current roll. */
export function chooseKeep(g: GameState, style: Style, rng: Rng): KeepOption {
  const opts = keepOptions(g.roll!);
  if (opts.length === 1) return opts[0];
  if (rand01(rng) < style.mistakes) return opts[rng.int(opts.length)];
  const weight = lerp(0.6, 0.15, style.keepGreed); // how much saving dice matters
  const skill = style.skill ?? 0;
  let best = opts[0];
  let bestV = -Infinity;
  for (const o of opts) {
    let left = g.diceLeft - o.indices.length;
    if (left === 0) left = 6; // hot dice
    const gut = o.points + weight * CONT[left];
    const odds = skill > 0 ? turnValue(left, g.turnPoints + o.points) - g.turnPoints : gut;
    const v = lerp(gut, odds, skill);
    if (v > bestV) {
      bestV = v;
      best = o;
    }
  }
  return best;
}

/** After keeping: bank now (true) or roll again (false)? */
export function shouldBank(g: GameState, style: Style, rng: Rng): boolean {
  if (!canBank(g)) return false;
  const me: Seat = g.current;
  const them: Seat = me === 0 ? 1 : 0;
  const mine = g.scores[me] + g.turnPoints;
  const theirs = g.scores[them];

  // Last turn: keep rolling until we pass the leader, then stop.
  if (g.finalTurnBy === them) return mine > theirs;

  // Reaching the target ends the race in our favor: take it.
  if (mine >= TARGET) return true;

  let threshold = g.diceLeft === 6 ? 0 : lerp(BASE[g.diceLeft], ODDS_BANK[g.diceLeft], style.skill ?? 0) * style.risk;
  if (g.diceLeft === 6) {
    // Hot dice: almost always roll on, unless the turn is already huge.
    const cap = lerp(1200, 4000, style.hotNerve);
    threshold = g.turnPoints >= cap ? 0 : Infinity;
  }
  if (!g.onBoard[me]) threshold = Math.max(threshold, OPENER * lerp(1, 1.8, style.openingPush));

  const gap = theirs - g.scores[me];
  if (gap > 1500) threshold *= 1 + style.pressure;
  if (gap < -1500) threshold *= 1 - style.pressure * 0.4;
  if (theirs >= TARGET - 1000 && gap > 0) threshold *= 1 + style.endgame;
  if (g.busts[me] > 0) threshold *= 1 + style.tilt * 0.25;

  let bankIt = g.turnPoints >= threshold;
  if (rand01(rng) < style.mistakes) bankIt = !bankIt;
  return bankIt;
}
