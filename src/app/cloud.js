// Keeps the save in the player's claude.ai account as well as on the phone,
// so progress survives a cleared browser, a new device and every update.
// Local storage is the instant copy and works with no signal (plane mode);
// the account copy follows behind whenever there is a connection. Whichever
// copy is newer (higher rev) wins, so playing offline never loses progress.

import { browserStorage, parseSave, SAVE_KEY } from '../engine/index.ts';

const local = browserStorage();
let doc = null; // the player's private save document, once connected
let pending = null;
let writing = false;
let game = null;
let connecting = false;
let retry = null;

const timeout = (ms) => new Promise((r) => setTimeout(() => r(null), ms));
const SET_MS = 8000;

function later(ms) {
  if (retry) return;
  retry = setTimeout(() => {
    retry = null;
    if (!doc) connect(game);
    else flush();
  }, ms);
}

async function flush() {
  if (!doc || writing || pending === null) return;
  if (globalThis.navigator?.onLine === false) return later(15000);
  writing = true;
  const json = pending;
  pending = null;
  let ok = false;
  try {
    const p = JSON.parse(json);
    // A write with no signal can hang; give up after a while and try again later.
    ok = (await Promise.race([doc.set({ json, rev: p.rev ?? 0, at: Date.now() }).then(() => true), timeout(SET_MS)])) === true;
  } catch {
    ok = false;
  }
  writing = false;
  if (!ok && pending === null) pending = json; // keep the newest unsent copy
  if (pending !== null) ok ? setTimeout(flush, 400) : later(15000);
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

/** Connect to the account copy and pick up a newer save from it. Retries on its own when offline. */
export async function connect(g, ms = 6000) {
  game = g;
  watch();
  if (doc || connecting) return;
  connecting = true;
  try {
    const use = globalThis.claude?.use;
    if (!use) return;
    const [db, user] = (await Promise.race([Promise.all([use('db'), use('user')]), timeout(ms)])) ?? [];
    if (!db || !user) return later(20000);
    const id = await Promise.race([user.id(), timeout(ms)]);
    if (!id) return later(20000);
    const ref = db.doc(`data/users/${id}/save`);
    const snap = await Promise.race([ref.get(), timeout(ms)]);
    // Couldn't really hear from the account: keep playing locally, never overwrite it blind.
    if (!snap || (!snap.exists && snap.metadata?.fromCache)) return later(20000);
    const remote = snap.exists ? parseSave(snap.data().json) : null;
    if (remote) g.adopt(remote); // only takes it if it is newer than this phone's copy
    doc = ref;
    if (!remote || (remote.rev ?? 0) < (g.profile.rev ?? 0)) pending = JSON.stringify(g.profile);
    flush();
  } catch {
    later(20000); // no account copy this time: the local save still works
  } finally {
    connecting = false;
  }
}

let watching = false;
function watch() {
  if (watching || typeof addEventListener !== 'function') return;
  watching = true;
  const kick = () => {
    if (retry) clearTimeout(retry), (retry = null);
    if (!doc) connect(game);
    else flush();
  };
  addEventListener('online', kick);
  document.addEventListener?.('visibilitychange', () => document.visibilityState === 'visible' && kick());
}
