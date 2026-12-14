// DICEY Spell (Dec 14, 2026): one press-your-luck loop.
// Bet, then roll 5 dice. Each roll needs the NEXT letter of D-I-C-E-Y ($ is wild).
// Hit it and that die locks and the multiplier climbs a rung; you roll only the
// dice left. Miss and you bust (the bet is lost). Cash out any time after a hit.
// Fewer dice each rung, so every step is riskier: the last letter is 1 in 3.
//
// LADDER[k-1] is what cashing out after k letters pays, x bet, bet included.
// Tuned (Dec 14) so cashing at any letter returns about the same, rising a little
// with depth: D 95.5%, I 97.6%, C/E/Y 98.1% (sim/spell-sim.ts). Pushing on is
// never a bad bet, so going for Y is a real option, not a trap.

import { rollDice, type Face, type Rng } from './dice';

export const WORD: Face[] = ['D', 'I', 'C', 'E', 'Y'];
export const LADDER = [1.1, 1.4, 2, 3.6, 10.8];

/** A climb in progress: the bet is already off the bankroll. */
export interface SpellHand {
  bet: number;
  kept: Face[]; // the die that locked each letter so far ($ when the wild filled it)
}

export interface SpellRoll {
  faces: Face[]; // the dice just rolled (5 - letters already locked)
  hit: number; // index in faces of the die that locked, or -1 on a bust
  kept: Face[]; // locked dice after this roll
  rung: number; // letters locked after this roll
  bust: boolean;
  done: boolean; // spelled the whole word
}

/** What cashing out after `rung` letters pays (whole dollars). */
export const payout = (bet: number, rung: number) => (rung >= 1 ? Math.floor(bet * LADDER[rung - 1] + 1e-9) : 0);

export function rollSpell(h: SpellHand, rng: Rng): SpellRoll {
  const need = WORD[h.kept.length];
  const faces = rollDice(WORD.length - h.kept.length, rng);
  let hit = faces.indexOf(need); // a real letter first, the wild only if needed
  if (hit < 0) hit = faces.indexOf('$');
  const kept = hit < 0 ? h.kept : [...h.kept, faces[hit]];
  return { faces, hit, kept, rung: kept.length, bust: hit < 0, done: kept.length === WORD.length };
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
