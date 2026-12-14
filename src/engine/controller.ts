// The one object the game screens talk to. Every action saves immediately,
// so closing the app mid-match just pauses it.

import { cryptoRng, type Rng } from './dice';
import { bank, keep, roll, type GameState } from './game';
import { OPPONENTS, chooseKeep, shouldBank } from './ai';
import {
  afterGame,
  forfeitTable,
  logWorth,
  logNet,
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
import { rollSpell, payout, fitBet, type SpellRoll, type SpellHand } from './spell';
import { skinById } from './shop';
import { gainXp, xpMult, XP_HAND, XP_LETTER, XP_DICEY, type LevelUp } from './levels';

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

  /** Level-ups since the screens last asked (their cash is already paid). */
  levelUps: LevelUp[] = [];
  takeLevelUps(): LevelUp[] {
    const u = this.levelUps;
    this.levelUps = [];
    return u;
  }

  /** Adds XP for a hand at `bet`; pays any level cash into the profile. */
  private xp(p: Profile, base: number, bet: number): Profile {
    const g = gainXp(p.level ?? 1, p.xp ?? 0, base * xpMult(bet));
    const cash = g.ups.reduce((a, u) => a + u.cash, 0);
    this.levelUps.push(...g.ups);
    return { ...p, level: g.level, xp: g.xp, bankroll: p.bankroll + cash };
  }

  /** Skins owned, Classic included. */
  get skinsOwned(): string[] {
    return ['classic', ...(this.profile.skins ?? [])];
  }

  /** Buy a skin with bankroll and put it on. Needs its level, and leaves at least $1. */
  buySkin(id: string): void {
    const s = skinById(id);
    const p = this.profile;
    if (!s || this.skinsOwned.includes(id)) throw new Error('not for sale');
    if ((p.level ?? 1) < s.level) throw new Error('level too low');
    if (s.price >= p.bankroll) throw new Error('not enough money');
    this.commit({ ...p, bankroll: p.bankroll - s.price, skins: [...(p.skins ?? []), id], skin: id, stats: { ...p.stats, spent: (p.stats.spent ?? 0) + s.price } });
  }

  equipSkin(id: string): void {
    if (!this.skinsOwned.includes(id)) throw new Error('not owned');
    this.commit({ ...this.profile, skin: id });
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
      logWorth(q, q.bankroll);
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

  // ---- DICEY Spell ----
  /** The old modes are gone: give back anything still riding in them (once). */
  retireOldModes(): void {
    const p = this.profile;
    if (!p.ladder && !p.table && !p.risk && !p.poker) return;
    let back = 0;
    if (p.ladder?.kind === 'ladder') back += p.ladder.buyIn;
    if (p.table?.kind === 'table') back += p.table.bet;
    back += p.risk?.pot ?? 0;
    back += p.poker?.bet ?? 0;
    this.commit({ ...p, bankroll: p.bankroll + back, ladder: null, table: null, risk: null, poker: null });
  }

  /** The climb in progress, or null. */
  get climb() {
    return this.profile.spell ?? null;
  }

  /** Bet size to show: the last one picked, cut down to what the bankroll covers. */
  get betSize(): number {
    return fitBet(this.profile.pokerBet ?? 100, this.profile.bankroll);
  }
  setBetSize(bet: number): void {
    if (this.climb) return;
    this.commit({ ...this.profile, pokerBet: bet });
  }

  /** Lock a bet in: it comes off the bankroll and a climb starts with no letters yet. */
  spellLock(bet: number) {
    const p = this.profile;
    if (p.spell) throw new Error('bet already locked');
    bet = Math.floor(bet);
    if (!(bet >= 1) || bet > p.bankroll) throw new Error('bad bet');
    const st = { ...p.stats, hands: (p.stats.hands ?? 0) + 1, wagered: (p.stats.wagered ?? 0) + bet, bigBet: Math.max(p.stats.bigBet ?? 0, bet) };
    this.commit(this.xp({ ...p, bankroll: p.bankroll - bet, pokerBet: bet, spell: { bet, kept: [] }, stats: st }, XP_HAND, bet));
    return this.climb!;
  }

  /** Roll. With no bet locked, this locks `bet` first. A bust loses the stake.
   *  Spelling the word is hot dice: the climb goes on, on a bigger stake. */
  spellRoll(bet?: number): SpellRoll & { win: number } {
    if (!this.profile.spell) this.spellLock(bet ?? NaN);
    const p = this.profile;
    const st = { ...p.stats };
    const add = (k: string, n = 1) => (st[k] = (st[k] ?? 0) + n);
    const h = p.spell!;
    const r = rollSpell(h, this.rng);
    if (!r.bust) {
      if (r.done) {
        add('hot');
        add('dicey');
        if (r.clean) add('clean');
        st.bestHot = Math.max(st.bestHot ?? 0, r.hots);
      }
      const next: SpellHand = { bet: h.bet, kept: r.kept };
      if (r.hots) next.hot = r.hots;
      const gain = r.clean ? XP_DICEY + 5 * XP_LETTER : XP_LETTER + (r.done ? XP_DICEY : 0);
      this.commit(this.xp({ ...p, spell: next, stats: st }, gain, h.bet));
      return { ...r, win: 0 };
    }
    add('busts');
    add('bust_' + r.rung);
    if (r.hots) add('bust_hot');
    st.streak = 0;
    const after: Profile = { ...p, spell: null, stats: st };
    logNet(after, -h.bet);
    logWorth(after);
    this.commit(this.refill(after));
    return { ...r, win: 0 };
  }

  /** Take the money for the letters locked so far. */
  spellCash(): number {
    const h = this.climb;
    if (!h || (!h.kept.length && !h.hot)) throw new Error('nothing to cash');
    const win = payout(h.bet, h.kept.length, h.hot ?? 0);
    const st = this.payStats({ ...this.profile.stats }, h.bet, win, h.kept.length);
    const after: Profile = { ...this.profile, bankroll: this.profile.bankroll + win, spell: null, stats: st };
    logNet(after, win - h.bet);
    logWorth(after);
    this.commit(this.refill(after));
    return win;
  }

  private payStats(st: Record<string, number>, bet: number, win: number, rung: number) {
    const add = (k: string, n = 1) => (st[k] = (st[k] ?? 0) + n);
    add('paid');
    add('won', win);
    add('cash_' + rung);
    st.bestWin = Math.max(st.bestWin ?? 0, win);
    st.bestMult = Math.max(st.bestMult ?? 0, Math.round((win / bet) * 100) / 100);
    if (win > bet) {
      add('streak');
      st.bestStreak = Math.max(st.bestStreak ?? 0, st.streak);
    } else st.streak = 0;
    return st;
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
