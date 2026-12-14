// Saving. The whole profile, including a match paused mid-turn, is one JSON
// blob written after every change. The storage backend is swappable
// (localStorage now; cloud sync later).

import { BUY_INS, SAVE_VERSION, START_BANKROLL, type Profile } from './career';
import { skinById, RETIRED_SKINS } from './shop';

export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

const KEY = 'dicey.save.v2'; // new key: earlier test progress is cleared

export const SAVE_KEY = KEY;
const BACKUP = KEY + '.backup';

export function save(store: Storage, p: Profile): void {
  const json = JSON.stringify(p);
  const prev = store.get(KEY);
  if (prev && prev !== json) store.set(BACKUP, prev); // last good copy, one step back
  store.set(KEY, json);
}

/** Loads the save; a damaged copy falls back to the backup, never to a crash. */
export function load(store: Storage): Profile | null {
  for (const key of [KEY, BACKUP]) {
    const p = parseSave(store.get(key));
    if (p) return p;
  }
  return null;
}

/** A save string to a usable profile, or null if it is unreadable. */
export function parseSave(raw: string | null | undefined): Profile | null {
  if (!raw) return null;
  try {
    return migrate(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Upgrades any older save so progress survives app updates. It never throws
 * a save away: missing or broken fields are filled in, and a match that can't
 * be read is cancelled with its stake given back.
 */
function migrate(raw: unknown): Profile | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Profile;
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d);
  const out: Profile = {
    ...p,
    version: SAVE_VERSION,
    bankroll: Math.floor(num(p.bankroll, START_BANKROLL)),
    stage: Math.min(BUY_INS.length, Math.floor(num(p.stage, 0))),
    stageStyles: Array.isArray(p.stageStyles) ? p.stageStyles : [],
    ladder: null,
    table: null,
    stats: p.stats && typeof p.stats === 'object' ? p.stats : {},
    history: Array.isArray(p.history) ? p.history.filter((n) => Number.isFinite(n)) : undefined,
    historyT: Array.isArray(p.historyT) ? p.historyT.filter((n) => Number.isFinite(n)) : undefined,
    nets: Array.isArray(p.nets) ? p.nets.filter((e) => Array.isArray(e) && e.length === 2 && e.every((n) => Number.isFinite(n))) : undefined,
    rev: Math.floor(num(p.rev, 0)),
    level: Math.min(100, Math.max(1, Math.floor(num(p.level, 1)))),
    xp: Math.floor(num(p.xp, 0)),
    skins: Array.isArray(p.skins) ? p.skins.filter((id) => typeof id === 'string' && !!skinById(id)) : [],
  };
  out.skin = out.skins!.includes(p.skin as string) ? p.skin : 'classic';
  if (Array.isArray(p.skins)) for (const id of p.skins) if (typeof id === 'string' && RETIRED_SKINS[id]) out.bankroll += RETIRED_SKINS[id];
  if (!out.history) delete out.history;
  if (!out.historyT) delete out.historyT;
  if (!out.nets) delete out.nets;
  const r = p.risk as any;
  if (r && num(r.pot, 0) >= 1 && num(r.stake, 0) >= 1) out.risk = { stake: Math.floor(r.stake), pot: Math.floor(r.pot), wins: Math.floor(num(r.wins, 0)) };
  else delete out.risk;
  const old = p.poker as any; // DICEY Poker is gone: a hand left in it gives its bet back
  if (old && num(old.bet, 0) >= 1) out.bankroll += Math.floor(old.bet);
  delete out.poker;
  const h = p.spell as any;
  const okClimb = h && num(h.bet, 0) >= 1 && Array.isArray(h.kept) && h.kept.length <= 4 && h.kept.every((f: unknown) => typeof f === 'string' && f.length === 1 && '$DICEY'.includes(f));
  if (okClimb) {
    out.spell = { bet: Math.floor(h.bet), kept: [...h.kept] };
    const hot = Math.floor(num(h.hot, 0));
    if (hot >= 1) out.spell.hot = Math.min(hot, 20);
  }
  else {
    if (h && num(h.bet, 0) >= 1) out.bankroll += Math.floor(h.bet); // unreadable climb: give the bet back
    delete out.spell;
  }
  if (p.pokerBet !== undefined) out.pokerBet = Math.floor(num(p.pokerBet, 100)) || 100;
  for (const mode of ['ladder', 'table'] as const) {
    const a = p[mode] as any;
    if (!a) continue;
    const stake = num(a.kind === 'ladder' ? a.buyIn : a.bet, 0);
    const g = a.match?.game;
    const ok = a.kind === mode && g && Array.isArray(g.scores) && Array.isArray(g.log) && typeof g.phase === 'string' && a.match.cpuStyle;
    if (ok) out[mode] = a;
    else out.bankroll += stake; // unreadable match: cancel it, refund the stake
  }
  return out;
}

export function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
}

export function browserStorage(): Storage {
  return {
    get: (k) => {
      try {
        return globalThis.localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        globalThis.localStorage.setItem(k, v);
      } catch {
        /* storage full or blocked: keep playing */
      }
    },
  };
}
