// Exact return of DICEY Spell (src/engine/spell.ts) with best cash-out play,
// plus a 1M-hand Monte Carlo of the real engine as a check.
//   bun sim/spell-sim.ts
import { LADDER, WORD, hitChance, rollSpell, payout, seededRng } from '../src/engine';

const n = WORD.length;
const V = new Array(n + 1).fill(0);
const push = new Array(n + 1).fill(0);
V[n] = LADDER[n - 1];
for (let k = n - 1; k >= 0; k--) {
  push[k] = hitChance(k) * V[k + 1];
  V[k] = k === 0 ? push[k] : Math.max(LADDER[k - 1], push[k]);
}
console.log('ladder', LADDER.map((x, i) => `${WORD[i]} ${x}x`).join(' · '));
console.log('hit chance', WORD.map((_, k) => (hitChance(k) * 100).toFixed(1) + '%').join(' '));
for (let k = 1; k < n; k++) console.log(`after ${WORD[k - 1]}: cash ${LADDER[k - 1]} vs push ${push[k].toFixed(3)} -> ${LADDER[k - 1] >= push[k] ? 'cash' : 'push'}`);
console.log('best-play return', (V[0] * 100).toFixed(2) + '%');
let p = 1;
for (let k = 0; k < n; k++) p *= hitChance(k);
console.log('always go for the word', (p * LADDER[n - 1] * 100).toFixed(2) + '%', ' full word 1 in', Math.round(1 / p));

// Monte Carlo with the real engine, best play.
const rng = seededRng(Number(process.env.SEED ?? 7));
let bet = 0, back = 0;
for (let i = 0; i < 1_000_000; i++) {
  let h = { bet: 100, kept: [] as any[] };
  bet += 100;
  for (;;) {
    const r = rollSpell(h, rng);
    if (r.bust) break;
    if (r.done || LADDER[r.rung - 1] >= push[r.rung]) { back += payout(100, r.rung); break; }
    h = { ...h, kept: r.kept };
  }
}
console.log('engine Monte Carlo (bet 100)', ((back / bet) * 100).toFixed(2) + '%');
let reach = 1;
console.log('cash-at-letter return', WORD.map((l, k) => { reach *= hitChance(k); return `${l} ${(reach * LADDER[k] * 100).toFixed(1)}%`; }).join(' · '));
