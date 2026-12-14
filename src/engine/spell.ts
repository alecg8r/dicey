// DICEY Spell (Dec 14, 2026): one press-your-luck loop.
// Bet, then roll 5 dice. Each roll needs the NEXT letter of D-I-C-E-Y ($ is wild).
// Hit it and that die locks and the multiplier climbs a rung; you roll only the
// dice left. Miss and you bust (the bet is lost). Cash out any time after a hit.
// Fewer dice each rung, so every step is riskier: the last letter is 1 in 3.
//
// HOT DICE: spell the whole word and the climb doesn't end. Your stake becomes
// the full DICEY payout (x9.3), every die frees up and a new series starts from D
// at those bigger multipliers. Cash it, or roll on and still bust. It chains.
// Two ways in: spell D-I-C-E-Y one letter at a time ($ wild), or roll a CLEAN
// D I C E Y (all five real letters, no $) on a series' first roll, about 1 in 65.
//
// LADDER[k-1] is what cashing out after k letters pays, x stake, bet included.
// Tuned (Dec 14): best play 97.3%; cashing at D/I/C/E/Y returns
// 95.4/96.5/96.2/97.3/97.3% (sim/spell-sim.ts). Rolling on after hot dice is
// worth 97.3% of the new stake, so it's a fair gamble, never free money.

import { rollDice, type Face, type Rng } from './dice';

export const WORD: Face[] = ['D', 'I', 'C', 'E', 'Y'];
export const LADDER = [0.95, 1.2, 1.7, 3.1, 9.3];
/** Each hot dice multiplies the stake by the full DICEY payout. */
export const HOT = LADDER[4];

/** A climb in progress: the bet is already off the bankroll. */
export interface SpellHand {
  bet: number;
  kept: Face[]; // the die that locked each letter so far ($ when the wild filled it)
  hot?: number; // hot dice so far this climb: the stake is bet x 9.3^hot
}

export interface SpellRoll {
  faces: Face[]; // the dice just rolled (5 - letters already locked)
  hit: number; // index in faces of the die that locked, or -1 on a bust
  kept: Face[]; // locked dice after this roll ([] after hot dice: all free again)
  rung: number; // letters spelled after this roll (5 on hot dice)
  bust: boolean;
  done: boolean; // spelled the whole word: hot dice, a new series on a bigger stake
  clean: boolean; // ...in one roll: a clean D I C E Y with no $
  hots: number; // hot dice so far this climb
}

/** The stake multiplier after `hots` hot dice. */
export const stakeMult = (hots = 0) => HOT ** hots;

/** What cashing out after `rung` letters (and `hots` hot dice) pays (whole dollars). */
export const payout = (bet: number, rung: number, hots = 0) =>
  rung >= 1 || hots > 0 ? Math.floor(bet * stakeMult(hots) * (rung >= 1 ? LADDER[rung - 1] : 1) + 1e-9) : 0;

/** A clean DICEY: all five real letters, no $. */
export const isClean = (faces: Face[]) => faces.length === 5 && WORD.every((l) => faces.includes(l));

export function rollSpell(h: SpellHand, rng: Rng): SpellRoll {
  const k = h.kept.length;
  const need = WORD[k];
  const faces = rollDice(WORD.length - k, rng);
  const hots = h.hot ?? 0;
  if (!k && isClean(faces)) return { faces, hit: -1, kept: [], rung: 5, bust: false, done: true, clean: true, hots: hots + 1 };
  let hit = faces.indexOf(need); // a real letter first, the wild only if needed
  if (hit < 0) hit = faces.indexOf('$');
  if (hit < 0) return { faces, hit, kept: h.kept, rung: k, bust: true, done: false, clean: false, hots };
  const kept = [...h.kept, faces[hit]];
  if (kept.length === WORD.length) return { faces, hit, kept: [], rung: 5, bust: false, done: true, clean: false, hots: hots + 1 };
  return { faces, hit, kept, rung: kept.length, bust: false, done: false, clean: false, hots };
}

/** Chance the next roll hits, with `rung` letters locked. */
export const hitChance = (rung: number) => 1 - (4 / 6) ** (WORD.length - rung);

/** Bet sizes the -/+ buttons step through. */
export const BETS = [10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000];

/** The biggest step that fits the bankroll, or all of it when it's under $10. */
export function fitBet(bet: number, bankroll: number): number {
  if (bankroll < BETS[0]) return Math.max(0, Math.floor(bankroll));
  if (bet <= bankroll && BETS.includes(bet)) return bet;
  return BETS.filter((b) => b <= Math.min(bet, bankroll)).at(-1) ?? BETS[0];
}
