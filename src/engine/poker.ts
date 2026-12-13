// DICEY Poker (Dec 13, 2026): bet, roll 6 dice, keep any, roll the rest once,
// then the paytable pays on the final 6. Video-poker style, one screen.
//
// Pays are "x bet" and include the bet back (1x = your bet back).
// Exact optimal-play return is 97.0% (sim/poker-sim.ts), so it grinds slowly
// down, with a real chance at the big hands. A hand pays at least 1x about 36%
// of the time.

import { FACES, rollDice, type Face, type Rng } from './dice';

export type HandId = 'jackpot' | 'six' | 'five' | 'dicey' | 'fourpair' | 'twotrips' | 'four' | 'threepairs';
export interface PayRow {
  id: HandId;
  name: string;
  pays: number;
  /** Example dice shown on the paytable. */
  show: string;
}

export const PAYTABLE: PayRow[] = [
  { id: 'jackpot', name: 'Jackpot', pays: 125, show: '$$$$$$' },
  { id: 'six', name: 'Six of a kind', pays: 30, show: 'DDDDDD' },
  { id: 'five', name: 'Five of a kind', pays: 5, show: 'YYYYY' },
  { id: 'dicey', name: '$DICEY', pays: 4, show: '$DICEY' },
  { id: 'fourpair', name: 'Four + pair', pays: 3, show: 'CCCCEE' },
  { id: 'twotrips', name: 'Two triples', pays: 2, show: 'IIIEEE' },
  { id: 'four', name: 'Four of a kind', pays: 1, show: 'EEEE' },
  { id: 'threepairs', name: 'Three pairs', pays: 1, show: 'DDIICC' },
];

/** The paying hand made by 6 dice, or null. */
export function handOf(dice: Face[]): PayRow | null {
  if (dice.length !== 6) return null;
  const c = FACES.map((f) => dice.filter((x) => x === f).length);
  const shape = c.filter((n) => n > 0).sort((a, b) => b - a).join('');
  const id: HandId | null =
    shape === '6' ? (c[0] === 6 ? 'jackpot' : 'six')
    : shape === '51' ? 'five'
    : shape === '111111' ? 'dicey'
    : shape === '42' ? 'fourpair'
    : shape === '33' ? 'twotrips'
    : shape === '411' ? 'four'
    : shape === '222' ? 'threepairs'
    : null;
  return id ? PAYTABLE.find((r) => r.id === id)! : null;
}

/** A hand in progress: the bet is already off the bankroll. */
export interface PokerHand {
  bet: number;
  roll: Face[];
  held: boolean[];
}

export interface PokerResult {
  final: Face[]; // the 6 dice: held ones in place, new ones where the others were
  fresh: Face[]; // just the dice rolled on the draw, in order
  hand: PayRow | null;
  win: number; // paid back to the bankroll (0 on no hand)
}

export function deal(bet: number, rng: Rng): PokerHand {
  return { bet, roll: rollDice(6, rng), held: [false, false, false, false, false, false] };
}

export function draw(h: PokerHand, held: boolean[], rng: Rng): PokerResult {
  const fresh = rollDice(held.filter((x) => !x).length, rng);
  let k = 0;
  const final = h.roll.map((f, i) => (held[i] ? f : fresh[k++]));
  const hand = handOf(final);
  return { final, fresh, hand, win: hand ? h.bet * hand.pays : 0 };
}

/** Bet sizes the -/+ buttons step through. */
export const BETS = [10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000];

/** The biggest step that fits the bankroll, or all of it when it's under $10. */
export function fitBet(bet: number, bankroll: number): number {
  if (bankroll < BETS[0]) return Math.max(0, Math.floor(bankroll));
  if (bet <= bankroll && BETS.includes(bet)) return bet;
  return BETS.filter((b) => b <= Math.min(bet, bankroll)).at(-1) ?? BETS[0];
}
