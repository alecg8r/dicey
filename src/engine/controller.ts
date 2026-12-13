// The one object the game screens talk to. Every action saves immediately,
// so closing the app mid-match just pauses it.

import { cryptoRng, type Rng } from './dice';
import { bank, keep, roll, type GameState } from './game';
import { OPPONENTS, chooseKeep, shouldBank } from './ai';
import {
  afterGame,
  forfeitTable,
  logWorth,
  newProfile,
  refillIfBroke,
  startLadderMatch,
  startTableMatch,
  riskRoll,
  riskCashOut,
  type RiskHand,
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
  /** Set when the bankroll was just refilled from $0; the screens show it once. */
  refilled = false;

  constructor(
    private store: Storage,
    private rng: Rng = cryptoRng,
  ) {
    this.profile = load(store) ?? newProfile(rng);
    this.profile.stageStyles = OPPONENTS.map((o) => o.style); // personalities may be retuned in updates
    const ready = this.refill(this.profile);
    this.commit(ready, ready !== this.profile);
  }

  /** Switch to a newer copy of the save (e.g. from another device). */
  adopt(p: Profile): void {
    if ((p.rev ?? 0) <= (this.profile.rev ?? 0)) return;
    p.stageStyles = OPPONENTS.map((o) => o.style);
    this.profile = p;
    this.commit(this.refill(p), false);
  }

  /** Was the bankroll just refilled? Answers true once. */
  takeRefill(): boolean {
    const r = this.refilled;
    this.refilled = false;
    return r;
  }

  private refill(p: Profile): Profile {
    const q = refillIfBroke(p);
    if (q !== p) {
      this.refilled = true;
      q.history = [...(q.history ?? []), q.bankroll].slice(-300);
    }
    return q;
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

  /** Risk: roll a hand (puts the bet in if no pot is riding). */
  riskRoll(bet: number): RiskHand {
    const { profile, hand } = riskRoll(this.profile, bet, this.rng);
    const st = { ...profile.stats };
    st.riskHands = (st.riskHands ?? 0) + 1;
    if (hand.result === 'win') st.riskBest = Math.max(st.riskBest ?? 0, profile.risk!.pot);
    if (hand.result === 'lose') {
      st.moneyLost = (st.moneyLost ?? 0) + (this.profile.risk?.stake ?? bet);
      logWorth(profile);
    }
    const ready = this.refill({ ...profile, stats: st });
    this.commit(ready);
    return hand;
  }
  /** Risk: take the pot. */
  riskCashOut(): void {
    const r = this.profile.risk;
    if (!r) return;
    const after = riskCashOut(this.profile);
    const st = { ...after.stats };
    st.moneyWon = (st.moneyWon ?? 0) + (r.pot - r.stake);
    after.stats = st;
    logWorth(after);
    this.commit(after);
  }

  /** New game at My Table: the paused match is forfeited as a loss. */
  forfeitTable(): void {
    const a = this.profile.table;
    if (a?.kind !== 'table') return;
    const after = forfeitTable(this.profile);
    const st = { ...after.stats };
    st.matches = (st.matches ?? 0) + 1;
    st.moneyLost = (st.moneyLost ?? 0) + a.bet;
    st.streak = 0;
    after.stats = st;
    logWorth(after);
    this.commit(this.refill(after));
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
    const before = this.profile;
    const after = afterGame(before, this.mode, this.rng);
    if (before[this.mode] && !after[this.mode]) {
      const st = { ...after.stats };
      const add = (k: string, n = 1) => (st[k] = (st[k] ?? 0) + n);
      const won = before[this.mode]!.match.wins[0] + (before[this.mode]!.match.game.winner === 0 ? 1 : 0) > before[this.mode]!.match.wins[1] + (before[this.mode]!.match.game.winner === 1 ? 1 : 0);
      add('matches');
      if (won) add('matchesWon');
      // Net result of the whole match: the stake was taken out when it started.
      const a = before[this.mode]!;
      const stake = a.kind === 'ladder' ? a.buyIn : a.bet;
      const delta = after.bankroll - before.bankroll - stake;
      if (delta > 0) {
        add('moneyWon', delta);
        st.biggestWin = Math.max(st.biggestWin ?? 0, delta);
      } else add('moneyLost', -delta);
      after.stats = st;
      logWorth(after);
    }
    this.commit(this.refill(after));
  }

  /** Count what just happened for the player (seat 0) into stats. */
  private track(before: GameState, after: GameState): void {
    const st = { ...this.profile.stats };
    const add = (k: string, n = 1) => (st[k] = (st[k] ?? 0) + n);
    for (const e of after.log.slice(before.log.length)) {
      if (e.seat !== 0) continue;
      if (e.t === 'bust') add('busts');
      if (e.t === 'keep' && e.hotDice) add('hotDice');
      if (e.t === 'keep' && e.dice.length === 6 && new Set(e.dice).size === 6) add('dicey');
      if (e.t === 'bank') st.bestTurn = Math.max(st.bestTurn ?? 0, e.points);
    }
    if (before.phase !== 'over' && after.phase === 'over') {
      add('games');
      if (after.winner === 0) {
        add('gamesWon');
        add('streak');
        st.bestStreak = Math.max(st.bestStreak ?? 0, st.streak);
      } else st.streak = 0;
    }
    this.profile = { ...this.profile, stats: st };
  }

  private setGame(g: GameState): void {
    this.track(this.game!, g);
    const a = this.active!;
    this.commit({ ...this.profile, [this.mode]: { ...a, match: { ...a.match, game: g } } });
  }

  private commit(p: Profile, bump = true): void {
    if (bump) p = { ...p, rev: (p.rev ?? 0) + 1 };
    this.profile = p;
    save(this.store, p);
  }

  private requirePlayer(): void {
    if (!this.isPlayerTurn) throw new Error("not the player's turn");
  }
}
