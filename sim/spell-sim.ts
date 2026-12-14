// Exact return of DICEY Spell (src/engine/spell.ts) with best cash-out play,
// hot dice included, plus a 1M-hand Monte Carlo of the real engine as a check.
//   bun sim/spell-sim.ts
import { LADDER, HOT, WORD, hitChance, rollSpell, payout, spellsAll, seededRng, type Face } from '../src/engine';

const n = WORD.length;
// Chance a 5-dice first roll is hot dice (all of DICEY, $ wild).
const F: Face[] = ['$', 'D', 'I', 'C', 'E', 'Y'];
let hotN = 0;
for (let i = 0; i < 6 ** 5; i++) {
  const f: Face[] = [];
  for (let j = 0, x = i; j < 5; j++, x = Math.floor(x / 6)) f.push(F[x % 6]);
  if (spellsAll(f)) hotN++;
}
const h = hotN / 6 ** 5;
const q = hitChance(0) - h; // first roll hits D but isn't hot

// V[k]: value (x stake) with k letters locked, playing best.
const V = new Array(n + 1).fill(0);
const push = new Array(n + 1).fill(0);
V[n] = LADDER[n - 1];
for (let k = n - 1; k >= 1; k--) {
  push[k] = hitChance(k) * V[k + 1];
  V[k] = Math.max(LADDER[k - 1], push[k]);
}
// A fresh lap is worth W = h*HOT*max(1, W) + q*V[1]; after hot you cash when W < 1.
const lap = h * HOT + q * V[1];
const W = lap < 1 ? lap : (q * V[1]) / (1 - h * HOT);
console.log('ladder', LADDER.map((x, i) => `${WORD[i]} ${x}x`).join(' · '), ` hot dice x${HOT}`);
console.log(`hot dice ${hotN}/7776 = ${(h * 100).toFixed(1)}% (1 in ${(1 / h).toFixed(1)})`);
console.log('hit chance', WORD.map((_, k) => (hitChance(k) * 100).toFixed(1) + '%').join(' '));
for (let k = 1; k < n; k++) console.log(`after ${WORD[k - 1]}: cash ${LADDER[k - 1]} vs push ${push[k].toFixed(3)} -> ${LADDER[k - 1] >= push[k] ? 'cash' : 'push'}`);
console.log(`after hot: cash 1 vs roll on ${lap.toFixed(3)} -> ${lap <= 1 ? 'cash' : 'roll on'}`);
console.log('best-play return', (W * 100).toFixed(2) + '%');
let reach = q;
console.log('cash at letter (cash any hot)', WORD.map((l, k) => { const r = h * HOT + reach * LADDER[k]; reach *= hitChance(k + 1) || 0; return `${l} ${(r * 100).toFixed(1)}%`; }).join(' · '));

// Monte Carlo with the real engine, best play.
const rng = seededRng(Number(process.env.SEED ?? 7));
let bet = 0, back = 0, hots = 0;
for (let i = 0; i < 1_000_000; i++) {
  let hand: any = { bet: 100, kept: [] };
  bet += 100;
  for (;;) {
    const r = rollSpell(hand, rng);
    if (r.bust) break;
    if (r.hot) { hots++; if (lap <= 1) { back += payout(100, 0, r.hots); break; } hand = { ...hand, hot: r.hots }; continue; }
    if (r.done || LADDER[r.rung - 1] >= push[r.rung]) { back += payout(100, r.rung, r.hots); break; }
    hand = { ...hand, kept: r.kept };
  }
}
console.log('engine Monte Carlo (bet 100)', ((back / bet) * 100).toFixed(2) + '%', ' hot', ((hots / 1e6) * 100).toFixed(1) + '%');
