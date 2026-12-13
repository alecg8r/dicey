// Risk odds: bun sim/risk-sim.ts
import { seededRng } from '../src/engine';
import { riskHand as rh } from '../src/engine/career';
const rng = seededRng(7);
const N = 200_000;
let w = 0, l = 0, p = 0;
for (let i = 0; i < N; i++) { const r = rh(rng).result; r === 'win' ? w++ : r === 'lose' ? l++ : p++; }
console.log(`win ${(w / N * 100).toFixed(1)}%  lose ${(l / N * 100).toFixed(1)}%  push ${(p / N * 100).toFixed(1)}%`);
