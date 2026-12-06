// One game of $DICEY between two players. Plain serializable state plus
// pure-ish actions, so a game can be saved mid-turn and resumed exactly.

import { rollDice, type Face, type Rng } from './dice';
import { isBust, scoreKeep } from './scoring';

export const TARGET = 5000;
export const OPENER = 500;

export type Seat = 0 | 1;
export type Phase = 'roll' | 'keep' | 'decide' | 'over';

export type GameEvent =
  | { t: 'roll'; seat: Seat; dice: Face[] }
  | { t: 'keep'; seat: Seat; dice: Face[]; points: number; hotDice: boolean }
  | { t: 'bust'; seat: Seat; lost: number }
  | { t: 'bank'; seat: Seat; points: number; total: number }
  | { t: 'finalTurn'; seat: Seat }
  | { t: 'win'; seat: Seat };

export interface GameState {
  scores: [number, number];
  onBoard: [boolean, boolean];
  busts: [number, number];
  current: Seat;
  phase: Phase;
  turnPoints: number;
  diceLeft: number; // dice available for the next roll
  roll: Face[] | null; // the roll waiting for a keep
  finalTurnBy: Seat | null; // who reached the target first
  winner: Seat | null;
  log: GameEvent[];
}

export function newGame(starter: Seat = 0): GameState {
  return {
    scores: [0, 0],
    onBoard: [false, false],
    busts: [0, 0],
    current: starter,
    phase: 'roll',
    turnPoints: 0,
    diceLeft: 6,
    roll: null,
    finalTurnBy: null,
    winner: null,
    log: [],
  };
}

const other = (s: Seat): Seat => (s === 0 ? 1 : 0);

export class IllegalMove extends Error {}

/** May the current player bank right now? */
export function canBank(g: GameState): boolean {
  if (g.phase !== 'decide') return false;
  if (!g.onBoard[g.current] && g.turnPoints < OPENER) return false;
  return true;
}

/** Roll the available dice. Busting ends the turn. */
export function roll(g: GameState, rng: Rng): GameState {
  if (g.phase !== 'roll' && g.phase !== 'decide') throw new IllegalMove('not time to roll');
  const dice = rollDice(g.diceLeft, rng);
  const s = clone(g);
  s.log.push({ t: 'roll', seat: s.current, dice });
  if (isBust(dice)) {
    s.log.push({ t: 'bust', seat: s.current, lost: s.turnPoints });
    s.busts[s.current]++;
    s.roll = dice;
    return endTurn(s, false);
  }
  s.roll = dice;
  s.phase = 'keep';
  return s;
}

/** Set aside scoring dice (positions in the current roll). */
export function keep(g: GameState, indices: number[]): GameState {
  if (g.phase !== 'keep' || !g.roll) throw new IllegalMove('nothing to keep');
  const uniq = [...new Set(indices)];
  if (uniq.length !== indices.length || uniq.some((i) => i < 0 || i >= g.roll!.length))
    throw new IllegalMove('bad dice');
  const dice = uniq.map((i) => g.roll![i]);
  const points = scoreKeep(dice);
  if (points === null) throw new IllegalMove('every kept die must score');
  const s = clone(g);
  s.turnPoints += points;
  s.diceLeft -= dice.length;
  const hotDice = s.diceLeft === 0;
  if (hotDice) s.diceLeft = 6;
  s.log.push({ t: 'keep', seat: s.current, dice, points, hotDice });
  s.roll = null;
  s.phase = 'decide';
  return s;
}

/** Bank this turn's points and pass the dice. */
export function bank(g: GameState): GameState {
  if (!canBank(g)) throw new IllegalMove('cannot bank now');
  const s = clone(g);
  s.scores[s.current] += s.turnPoints;
  s.onBoard[s.current] = true;
  s.log.push({ t: 'bank', seat: s.current, points: s.turnPoints, total: s.scores[s.current] });
  return endTurn(s, true);
}

function endTurn(s: GameState, banked: boolean): GameState {
  const seat = s.current;
  s.turnPoints = 0;
  s.diceLeft = 6;
  if (banked) s.roll = null;

  if (s.finalTurnBy !== null && seat !== s.finalTurnBy) {
    // The last turn is done: the challenger must have passed the leader.
    const leader = s.finalTurnBy;
    s.winner = s.scores[seat] > s.scores[leader] ? seat : leader;
    s.phase = 'over';
    s.log.push({ t: 'win', seat: s.winner });
    return s;
  }
  if (s.finalTurnBy === null && s.scores[seat] >= TARGET) {
    s.finalTurnBy = seat;
    s.log.push({ t: 'finalTurn', seat: other(seat) });
  }
  s.current = other(seat);
  s.phase = 'roll';
  return s;
}

function clone(g: GameState): GameState {
  return {
    ...g,
    scores: [...g.scores],
    onBoard: [...g.onBoard],
    busts: [...g.busts],
    roll: g.roll ? [...g.roll] : null,
    log: [...g.log],
  };
}
