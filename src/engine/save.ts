// Saving. The whole profile, including a match paused mid-turn, is one JSON
// blob written after every change. The storage backend is swappable
// (localStorage now; cloud sync later).

import { SAVE_VERSION, type Profile } from './career';

export interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

const KEY = 'dicey.save.v2'; // new key: earlier test progress is cleared

export function save(store: Storage, p: Profile): void {
  store.set(KEY, JSON.stringify(p));
}

export function load(store: Storage): Profile | null {
  const raw = store.get(KEY);
  if (!raw) return null;
  const p = JSON.parse(raw) as Profile;
  return migrate(p);
}

/** Upgrades old saves so progress survives app updates. */
function migrate(p: Profile): Profile | null {
  if (p.version === SAVE_VERSION) return p;
  // Future versions add upgrade steps here, oldest first.
  return null;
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
