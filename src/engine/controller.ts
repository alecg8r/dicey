// The one object the game screens talk to. Every action saves immediately,
// so closing the app mid-match just pauses it.

import { cryptoRng, type Rng } from './dice';
import { bank, keep, roll, type GameState } from './game';
import { OPPONENTS, chooseKeep, shouldBank } from './ai';
import {
  afterGame,
  newProfile,
  startLadderMatch,
  startTableMatch,
  type Format,
  type Mode,
  type ActiveMatch,
  type Profile,
} from './career';
import { load, save, type Storage } from './save';

export type CpuAction = { t: 'roll' } | { t: 'keep'; indices: number[] } | { t: 'bank' } | { t: 'none' };

export class Dicey {
  profile: Profile;
  /** Which mode's match the game screen is showing. */
  mode: Mode = 'ladder';

  constructor(
    private store: Storage,
    private rng: Rng = cryptoRng,
  ) {
    this.profile = load(store) ?? newProfile(rng);
    this.profile.stageStyles = OPPONENTS.map((o) => o.style); // personalities may be retuned in updates
    this.commit(this.profile);
  }

  get active(): ActiveMatch | null {
    return this.profile[this.mode];
  }

  get game(): GameState | null {
    return this.active?.match.game ?? null;
  }

  get isPlayerTurn(): boolean {
    const g = this.game;
    return !!g && g.phase !== 'over' && g.current === 0;
  }

  // ---- menus ----
  /** Open a mode: resumes its paused match if there is one. */
  setMode(mode: Mode): void {
    this.mode = mode;
  }
  startLadder(): void {
    this.mode = 'ladder';
    this.commit(startLadderMatch(this.profile, this.rng));
  }
  startTable(bet: number, format: Format): void {
    this.mode = 'table';
    this.commit(startTableMatch(this.profile, bet, format, this.rng));
  }

  // ---- player moves (seat 0) ----
  playerRoll(): void {
    this.requirePlayer();
    this.setGame(roll(this.game!, this.rng));
  }
  playerKeep(indices: number[]): void {
    this.requirePlayer();
    this.setGame(keep(this.game!, indices));
  }
  playerBank(): void {
    this.requirePlayer();
    this.setGame(bank(this.game!));
  }

  // ---- CPU (seat 1): call repeatedly, pacing it for the animations ----
  cpuStep(): CpuAction {
    const g = this.game;
    if (!g || g.phase === 'over' || g.current !== 1) return { t: 'none' };
    const style = this.active!.match.cpuStyle;
    if (g.phase === 'roll') {
      this.setGame(roll(g, this.rng));
      return { t: 'roll' };
    }
    if (g.phase === 'keep') {
      const k = chooseKeep(g, style, this.rng);
      this.setGame(keep(g, k.indices));
      return { t: 'keep', indices: k.indices };
    }
    if (shouldBank(g, style, this.rng)) {
      this.setGame(bank(g));
      return { t: 'bank' };
    }
    this.setGame(roll(g, this.rng));
    return { t: 'roll' };
  }

  /** Call when the game-over screen is dismissed: next game or payout. */
  continueAfterGame(): void {
    this.commit(afterGame(this.profile, this.mode, this.rng));
  }

  private setGame(g: GameState): void {
    const a = this.active!;
    this.commit({ ...this.profile, [this.mode]: { ...a, match: { ...a.match, game: g } } });
  }

  private commit(p: Profile): void {
    this.profile = p;
    save(this.store, p);
  }

  private requirePlayer(): void {
    if (!this.isPlayerTurn) throw new Error("not the player's turn");
  }
}
