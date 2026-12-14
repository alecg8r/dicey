// Exact return of DICEY Spell (src/engine/spell.ts) with best cash-out play,
// hot dice included, plus a 1M-hand Monte Carlo of the real engine as a check.
//   bun sim/spell-sim.ts
import { LADDER, WORD, hitChance, rollSpell, payout, seededRng } from '../src/engine';

const n = WORD.length;
const c = 120 / 6 ** 5; // clean D I C E Y on a series' first roll
const q = hitChance(0) - c; // first roll hits D the normal way
// V[k]: value (x stake) with k letters locked, best play. Spelling the word is
// hot dice worth L5 x (cash 1 or roll on W); W < 1 so best play cashes it.
const V = new Array(n + 1).fill(0);
const push = new Array(n + 1).fill(0);
V[n] = LADDER[n - 1];
for (let k = n - 1; k >= 1; k--) {
  push[k] = hitChance(k) * V[k + 1];
  V[k] = Math.max(LADDER[k - 1], push[k]);
}
const W = c * LADDER[n - 1] + q * V[1];
console.log('ladder', LADDER.map((x, i) => `${WORD[i]} ${x}x`).join(' · '));
console.log(`clean DICEY first roll 1 in ${(1 / c).toFixed(0)}; letter-by-letter DICEY 1 in ${(1 / (q * hitChance(1) * hitChance(2) * hitChance(3) * hitChance(4))).toFixed(1)}`);
for (let k = 1; k < n; k++) console.log(`after ${WORD[k - 1]}: cash ${LADDER[k - 1]} vs push ${push[k].toFixed(3)} -> ${LADDER[k - 1] >= push[k] ? 'cash' : 'push'}`);
console.log(`after hot dice: cash 1 vs roll on ${W.toFixed(3)}`);
console.log('best-play return', (W * 100).toFixed(2) + '%');
let reach = q;
console.log('cash at letter', WORD.map((l, k) => { const r = c * LADDER[n - 1] + reach * LADDER[k]; reach *= hitChance(k + 1) || 0; return `${l} ${(r * 100).toFixed(1)}%`; }).join(' · '));

// Monte Carlo with the real engine, best play (cash hot dice).
const rng = seededRng(Number(process.env.SEED ?? 7));
let bet = 0, back = 0, hots = 0;
for (let i = 0; i < 1_000_000; i++) {
  let hand: any = { bet: 100, kept: [] };
  bet += 100;
  for (;;) {
    const r = rollSpell(hand, rng);
    if (r.bust) break;
    if (r.done) { hots++; back += payout(100, 0, r.hots); break; }
    if (LADDER[r.rung - 1] >= push[r.rung]) { back += payout(100, r.rung, r.hots); break; }
    hand = { ...hand, kept: r.kept };
  }
}
console.log('engine Monte Carlo (bet 100)', ((back / bet) * 100).toFixed(2) + '%', ' hot dice', ((hots / 1e6) * 100).toFixed(2) + '%');
