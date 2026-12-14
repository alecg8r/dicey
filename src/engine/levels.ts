// Levels + XP (Dec 14, Alec approved). Every hand earns XP; bigger bets earn
// more of it. Each level pays cash; every 5th, 10th and 25th level pays more,
// and every 10th unlocks a Shop skin (skins come later).

import { BETS } from './spell';
import { SKINS } from './shop';

export const XP_HAND = 10; // locking a bet
export const XP_LETTER = 5; // each letter spelled
export const XP_DICEY = 50; // spelling the whole word (hot dice)
export const MAX_LEVEL = 100;

/** XP multiplier for a bet: x1 at $10 up to x16 at $1M. */
export function xpMult(bet: number): number {
  let i = 0;
  while (i + 1 < BETS.length && BETS[i + 1] <= bet) i++;
  return i + 1;
}

/** XP needed to go from `level` to the next one. */
export const xpNeed = (level: number) => Math.round((100 * level ** 1.5) / 50) * 50;

/** Cash paid on reaching `level`. */
export function levelCash(level: number): number {
  const base = 50 * level;
  if (level % 25 === 0) return 1000 * level; // 25K / 50K / 75K / 100K
  if (level % 10 === 0) return base * 10;
  if (level % 5 === 0) return base * 4;
  return base;
}

export type Milestone = 'level' | 'five' | 'ten' | 'big';
export const milestone = (level: number): Milestone =>
  level % 25 === 0 ? 'big' : level % 10 === 0 ? 'ten' : level % 5 === 0 ? 'five' : 'level';

export interface LevelUp {
  level: number;
  cash: number;
  kind: Milestone;
  skin: boolean; // a Shop skin opens at this level
}

/** Adds XP; returns the new level/xp and any level-ups reached. */
export function gainXp(level: number, xp: number, gain: number): { level: number; xp: number; ups: LevelUp[] } {
  const ups: LevelUp[] = [];
  xp += Math.max(0, Math.floor(gain));
  while (level < MAX_LEVEL && xp >= xpNeed(level)) {
    xp -= xpNeed(level);
    level++;
    const kind = milestone(level);
    ups.push({ level, cash: levelCash(level), kind, skin: SKINS.some((s) => s.level === level) });
  }
  if (level >= MAX_LEVEL) xp = 0;
  return { level, xp, ups };
}
