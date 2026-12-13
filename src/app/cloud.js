// Keeps the save in the player's claude.ai account as well as on the phone,
// so progress survives a cleared browser, a new device and every update.
// Local storage stays the instant copy; the account copy follows a moment
// behind. Whichever copy is newer (higher rev) wins when the game opens.

import { browserStorage, parseSave, SAVE_KEY } from '../engine/index.ts';

const local = browserStorage();
let doc = null; // the player's private save document, once connected
let pending = null;
let writing = false;

async function flush() {
  if (!doc || writing || pending === null) return;
  writing = true;
  const json = pending;
  pending = null;
  try {
    const p = JSON.parse(json);
    await doc.set({ json, rev: p.rev ?? 0, at: Date.now() });
  } catch {
    if (pending === null) pending = json; // try again with the next save
  }
  writing = false;
  if (pending !== null) setTimeout(flush, 400);
}

/** Storage for the engine: local copy now, account copy right after. */
export const storage = {
  get: (k) => local.get(k),
  set(k, v) {
    local.set(k, v);
    if (k !== SAVE_KEY) return;
    pending = v;
    setTimeout(flush, 600); // a burst of moves becomes one write
  },
};

const timeout = (ms) => new Promise((r) => setTimeout(() => r(null), ms));

/** Connect to the account copy and pick up a newer save from it. */
export async function connect(game, ms = 6000) {
  try {
    const use = globalThis.claude?.use;
    if (!use) return;
    const [db, user] = await Promise.race([Promise.all([use('db'), use('user')]), timeout(ms)]) ?? [];
    if (!db || !user) return;
    const id = await Promise.race([user.id(), timeout(ms)]);
    if (!id) return;
    const ref = db.doc(`data/users/${id}/save`);
    const snap = await Promise.race([ref.get(), timeout(ms)]);
    // Couldn't really hear from the account: keep playing locally, never overwrite it blind.
    if (!snap || (!snap.exists && snap.metadata?.fromCache)) return;
    const remote = snap.exists ? parseSave(snap.data().json) : null;
    if (remote) game.adopt(remote);
    doc = ref;
    if (!remote || (remote.rev ?? 0) < (game.profile.rev ?? 0)) {
      pending = JSON.stringify(game.profile);
      flush();
    }
  } catch {
    /* no account copy this time: the local save still works */
  }
}
