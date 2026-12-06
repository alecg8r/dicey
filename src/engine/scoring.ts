// Scoring rules for $DICEY (locked Dec 5, 2026).
//
//  $DICEY (all six different) 1,000   six of a kind 5,000
//  4 D's 1,000 (+100 each extra D)    $$$ 600   YYY 500 (+50 each extra Y)
//  CCC 400   III 300   EEE 300        single D 100   single Y 50
//
// Combos only count within one roll. Every die you keep must score.

import { FACES, type Face } from './dice';

export const TRIPLE: Record<Face, number> = { $: 600, D: 300, I: 300, C: 400, E: 300, Y: 500 };

function counts(dice: Face[]): Record<Face, number> {
  const c = { $: 0, D: 0, I: 0, C: 0, E: 0, Y: 0 } as Record<Face, number>;
  for (const f of dice) c[f]++;
  return c;
}

/**
 * Points for keeping exactly these dice from one roll, or null if any kept
 * die would not score (an illegal keep).
 */
export function scoreKeep(dice: Face[]): number | null {
  if (dice.length === 0) return null;
  const c = counts(dice);
  if (dice.length === 6) {
    if (FACES.every((f) => c[f] === 1)) return 1000;
    if (FACES.some((f) => c[f] === 6)) return 5000;
  }
  let total = 0;
  for (const f of FACES) {
    const k = c[f];
    if (k === 0) continue;
    if (f === 'D') total += k >= 4 ? 1000 + 100 * (k - 4) : 100 * k;
    else if (f === 'Y') total += k >= 3 ? 500 + 50 * (k - 3) : 50 * k;
    else if (k === 3) total += TRIPLE[f];
    else return null; // 1, 2, 4 or 5 of a non-single face can't all score
  }
  return total;
}

export interface KeepOption {
  indices: number[]; // positions in the roll
  points: number;
}

/** Every legal keep for a roll, one per distinct set of faces. */
export function keepOptions(roll: Face[]): KeepOption[] {
  const seen = new Map<string, KeepOption>();
  const n = roll.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const indices: number[] = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) indices.push(i);
    const faces = indices.map((i) => roll[i]);
    const points = scoreKeep(faces);
    if (points === null) continue;
    const key = [...faces].sort().join('');
    if (!seen.has(key)) seen.set(key, { indices, points });
  }
  return [...seen.values()];
}

/** True when a roll has nothing that scores. */
export function isBust(roll: Face[]): boolean {
  const c = counts(roll);
  if (c.D > 0 || c.Y > 0) return false;
  if (FACES.some((f) => c[f] >= 3)) return false;
  if (roll.length === 6 && FACES.every((f) => c[f] === 1)) return false;
  return true;
}
