// Matches, the ladder, My Table and the bankroll.
//
// Ladder: 8 stages, best of 3. Pay the buy-in up front.
//   Win  -> buy-in back + 2x buy-in + 3x first-win bonus, move to next stage.
//   Lose -> half the buy-in back; rechallenge when ready.
// My Table: any bet up to the whole bankroll, held until the match ends;
//   lose the bet, or win 1x / 1.25x / 1.5x of it for 1 game / best of 3 / best of 5
//   (longer matches pay more because they take longer and luck evens out).
// The ladder and My Table each keep their own match in progress, so either
// can be left mid-game and resumed while the other is played. One bankroll.
// Risk: double or nothing against the dealer, one roll at a time (see below).
// Seat 0 is always the player, seat 1 the CPU.

import { rollDice, type Face, type Rng } from './dice';
import { isBust, keepOptions } from './scoring';
import { OPPONENTS, randomStyle, type Style } from './ai';
import { newGame, type GameState, type Seat } from './game';
import type { SpellHand } from './spell';

export const SAVE_VERSION = 2;
export const START_BANKROLL = 10_000;
export const BUY_INS = [1_000, 5_000, 20_000, 75_000, 250_000, 1_000_000, 3_000_000, 10_000_000];
export const WIN_MULT = 2;
export const FIRST_WIN_BONUS = 3;
export const LOSS_REFUND = 0.5;
/** Hit $0 with nothing in play and the bankroll is topped back up to this. */
export const REFILL = 1_000;
export type Format = 1 | 3 | 5;
/** My Table: what a win pays on top of the bet back. A loss costs the bet. */
export const TABLE_MULT: Record<Format, number> = { 1: 1, 3: 1.25, 5: 1.5 };

export interface Match {
  format: Format;
  wins: [number, number];
  gamesPlayed: number;
  game: GameState;
  cpuStyle: Style; // this game's style (house AI rerolls it every game)
  winner: Seat | null;
}

export type Mode = 'ladder' | 'table';
export type ActiveMatch =
  | { kind: 'ladder'; stage: number; buyIn: number; match: Match }
  | { kind: 'table'; bet: number; match: Match };

export interface Profile {
  version: number;
  bankroll: number;
  stage: number; // next ladder stage to beat, 0..7; 8 = ladder done
  stageStyles: Style[]; // fixed random style per stage
  ladder: ActiveMatch | null; // ladder match in progress (paused if you leave)
  table: ActiveMatch | null; // My Table match in progress (paused if you leave)
  stats: Record<string, number>;
  history?: number[]; // what you're worth after each match, for the stats chart
  historyT?: number[]; // when each of the last history points was logged (ms); older points have none
  nets?: number[][]; // [time ms, net] for each finished climb (win minus bet), for Today/Week profit
  rev?: number; // bumps on every save, so the newest copy wins when syncing
  risk?: RiskPot | null; // Risk: a pot still riding (cash out or roll again)
  poker?: { bet: number } | null; // retired DICEY Poker hand (refunded on load)
  spell?: SpellHand | null; // DICEY Spell: a climb in progress
  pokerBet?: number; // last bet size picked (name kept so old saves keep it)
  level?: number; // player level, 1..100
  xp?: number; // XP into the current level
  skins?: string[]; // dice skins owned (classic is always owned)
  skin?: string; // dice skin in use
}

/** Risk: double or nothing against the dealer. */
export interface RiskPot {
  stake: number; // what you put in
  pot: number; // what cashing out pays now
  wins: number; // wins in a row on this pot
}

/** Bankroll plus any stake held in a paused match. */
export function worth(p: Profile): number {
  return p.bankroll + (p.ladder?.kind === 'ladder' ? p.ladder.buyIn : 0) + (p.table?.kind === 'table' ? p.table.bet : 0) + (p.risk?.pot ?? 0) + (p.poker?.bet ?? 0) + (p.spell?.bet ?? 0);
}
export function logWorth(p: Profile, v = worth(p)): void {
  p.history = [...(p.history ?? []), v].slice(-300);
  p.historyT = [...(p.historyT ?? []), Date.now()].slice(-300);
}
export function logNet(p: Profile, net: number): void {
  p.nets = [...(p.nets ?? []), [Date.now(), net]].slice(-1000);
}

/** Smallest bet the game takes; anything under it can't play. */
export const MIN_BET = 10;

/** Broke (under the smallest bet) with nothing in play? Refill to REFILL so a save never dead-ends. */
export function refillIfBroke(p: Profile): Profile {
  if (p.ladder || p.table || p.risk || p.poker || p.spell || p.bankroll >= MIN_BET) return p;
  return { ...p, bankroll: REFILL, stats: { ...p.stats, refills: (p.stats.refills ?? 0) + 1 } };
}

export class CareerError extends Error {}

export function newProfile(rng: Rng): Profile {
  return {
    version: SAVE_VERSION,
    bankroll: START_BANKROLL,
    stage: 0,
    stageStyles: OPPONENTS.map((o) => o.style),
    ladder: null,
    table: null,
    stats: {},
    level: 1,
    xp: 0,
    skins: [],
    skin: 'classic',
  };
}

function newMatch(format: Format, style: Style, rng: Rng): Match {
  return { format, wins: [0, 0], gamesPlayed: 0, game: newGame(rng.int(2) as Seat), cpuStyle: style, winner: null };
}

export function startLadderMatch(p: Profile, rng: Rng): Profile {
  if (p.ladder) throw new CareerError('a ladder match is already in progress');
  if (p.stage >= BUY_INS.length) throw new CareerError('ladder complete');
  const buyIn = BUY_INS[p.stage];
  if (p.bankroll < buyIn) throw new CareerError('not enough for the buy-in');
  const s = structuredClone(p);
  s.bankroll -= buyIn;
  s.ladder = { kind: 'ladder', stage: p.stage, buyIn, match: newMatch(3, p.stageStyles[p.stage], rng) };
  return s;
}

export function startTableMatch(p: Profile, bet: number, format: Format, rng: Rng): Profile {
  if (p.table) throw new CareerError('a table match is already in progress');
  if (!Number.isInteger(bet) || bet <= 0 || bet > p.bankroll) throw new CareerError('bet must be 1 to your bankroll');
  const s = structuredClone(p);
  s.bankroll -= bet; // held until the match ends
  s.table = { kind: 'table', bet, match: newMatch(format, randomStyle(rng, { beatable: true }), rng) };
  return s;
}

/** Walk away from the paused table match: it settles as a loss. */
export function forfeitTable(p: Profile): Profile {
  if (p.table?.kind !== 'table') return p;
  const s = structuredClone(p);
  const a = p.table;
  s.table = null;
  return s;
}

/**
 * Call after each finished game. Starts the next game of the match, or
 * settles the match and pays out.
 */
export function afterGame(p: Profile, mode: Mode, rng: Rng): Profile {
  const cur = p[mode];
  if (!cur || cur.match.game.phase !== 'over') return p;
  const s = structuredClone(p);
  const a = s[mode]!;
  const m = a.match;
  const w = m.game.winner!;
  m.wins[w]++;
  m.gamesPlayed++;
  const need = (m.format + 1) / 2;
  if (m.wins[0] < need && m.wins[1] < need) {
    const loserOfLast: Seat = w === 0 ? 1 : 0;
    m.game = newGame(loserOfLast); // loser of the last game starts the next
    if (a.kind === 'table') m.cpuStyle = randomStyle(rng, { beatable: true });
    return s;
  }
  m.winner = m.wins[0] >= need ? 0 : 1;
  const won = m.winner === 0;
  if (a.kind === 'ladder') {
    if (won) {
      s.bankroll += a.buyIn + a.buyIn * WIN_MULT + a.buyIn * FIRST_WIN_BONUS;
      s.stage = a.stage + 1;
    } else {
      s.bankroll += Math.floor(a.buyIn * LOSS_REFUND);
    }
  } else {
    if (won) s.bankroll += a.bet + Math.floor(a.bet * TABLE_MULT[m.format]);
  }
  s[mode] = null;
  return s;
}

// ---- Risk: you and the dealer each roll 6 dice once; the better score wins. ----
// Ties push (roll again for the same pot), so every hand is a fair coin flip:
// a win doubles the pot, a loss loses it all, cash out any time.
export type RiskResult = 'win' | 'lose' | 'push';
export interface RiskHand { you: Face[]; dealer: Face[]; youPts: number; dealerPts: number; result: RiskResult }

/** Best score one roll of 6 dice is worth (0 for a bust). */
export function bestScore(roll: Face[]): number {
  if (isBust(roll)) return 0;
  return Math.max(0, ...keepOptions(roll).map((o) => o.points));
}

export function riskHand(rng: Rng): RiskHand {
  const you = rollDice(6, rng);
  const dealer = rollDice(6, rng);
  const youPts = bestScore(you);
  const dealerPts = bestScore(dealer);
  return { you, dealer, youPts, dealerPts, result: youPts > dealerPts ? 'win' : youPts < dealerPts ? 'lose' : 'push' };
}

/** Roll a hand: puts the bet in first if no pot is riding. */
export function riskRoll(p: Profile, bet: number, rng: Rng): { profile: Profile; hand: RiskHand } {
  let q = p;
  if (!q.risk) {
    bet = Math.floor(bet);
    if (bet < 1 || bet > q.bankroll) throw new CareerError('bad bet');
    q = { ...q, bankroll: q.bankroll - bet, risk: { stake: bet, pot: bet, wins: 0 } };
  }
  const hand = riskHand(rng);
  const r = q.risk!;
  if (hand.result === 'win') q = { ...q, risk: { ...r, pot: r.pot * 2, wins: r.wins + 1 } };
  else if (hand.result === 'lose') q = { ...q, risk: null };
  return { profile: q, hand };
}

/** Take the pot. */
export function riskCashOut(p: Profile): Profile {
  if (!p.risk) return p;
  return { ...p, bankroll: p.bankroll + p.risk.pot, risk: null };
}
