// DICEY Spell (Dec 14, 2026): one press-your-luck loop.
// Bet, then roll 5 dice. Each roll needs the NEXT letter of D-I-C-E-Y ($ is wild).
// Hit it and that die locks and the multiplier climbs a rung; you roll only the
// dice left. Miss and you bust (the bet is lost). Cash out any time after a hit.
// Fewer dice each rung, so every step is riskier: the last letter is 1 in 3.
//
// HOT DICE: a lap's first roll that shows all of D I C E Y at once ($ wild for
// any) is hot dice, about 1 in 5. The stake grows 1.5x, every die frees up and the
// climb starts again from D on the bigger stake. Cash it, or roll on and still bust.
// Hot dice can chain (1.5x, 2.25x, ...).
//
// LADDER[k-1] is what cashing out after k letters pays, x stake, bet included.
// Tuned (Dec 14) so cashing at any letter returns about the same: D 96.8%,
// I 97.0%, C 97.9%, E 97.0%, Y 97.0%; best play 97.9% (sim/spell-sim.ts).

import { rollDice, type Face, type Rng } from './dice';

export const WORD: Face[] = ['D', 'I', 'C', 'E', 'Y'];
export const LADDER = [1, 1.25, 1.8, 3.2, 9.6];
export const HOT = 1.5;

/** A climb in progress: the bet is already off the bankroll. */
export interface SpellHand {
  bet: number;
  kept: Face[]; // the die that locked each letter so far ($ when the wild filled it)
  hot?: number; // hot dice so far this climb: the stake is bet x 1.5^hot
}

export interface SpellRoll {
  faces: Face[]; // the dice just rolled (5 - letters already locked)
  hit: number; // index in faces of the die that locked, or -1 on a bust
  kept: Face[]; // locked dice after this roll
  rung: number; // letters locked after this roll
  bust: boolean;
  done: boolean; // spelled the whole word
  hot: boolean; // this roll was hot dice: all dice free, stake x1.5
  hots: number; // hot dice so far this climb
}

/** The stake multiplier after `hots` hot dice. */
export const stakeMult = (hots = 0) => HOT ** hots;

/** What cashing out after `rung` letters (and `hots` hot dice) pays (whole dollars). */
export const payout = (bet: number, rung: number, hots = 0) =>
  rung >= 1 || hots > 0 ? Math.floor(bet * stakeMult(hots) * (rung >= 1 ? LADDER[rung - 1] : 1) + 1e-9) : 0;

/** True when the dice show every letter of DICEY, $ filling any gap. */
export function spellsAll(faces: Face[]): boolean {
  const missing = WORD.filter((l) => !faces.includes(l)).length;
  return faces.filter((f) => f === '$').length >= missing;
}

export function rollSpell(h: SpellHand, rng: Rng): SpellRoll {
  const need = WORD[h.kept.length];
  const faces = rollDice(WORD.length - h.kept.length, rng);
  const hots = h.hot ?? 0;
  if (!h.kept.length && spellsAll(faces))
    return { faces, hit: -1, kept: [], rung: 0, bust: false, done: false, hot: true, hots: hots + 1 };
  let hit = faces.indexOf(need); // a real letter first, the wild only if needed
  if (hit < 0) hit = faces.indexOf('$');
  const kept = hit < 0 ? h.kept : [...h.kept, faces[hit]];
  return { faces, hit, kept, rung: kept.length, bust: hit < 0, done: kept.length === WORD.length, hot: false, hots };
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
