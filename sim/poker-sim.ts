// DICEY Poker: exact return with perfect holds, and how often each hand lands.
// Run: bun sim/poker-sim.ts
import { FACES, handOf, PAYTABLE, type Face } from '../src/engine';

const fact = (k: number) => (k < 2 ? 1 : k * fact(k - 1));
function dist(n: number): [number[], number][] {
  const out: [number[], number][] = [];
  const rec = (i: number, left: number, c: number[]) => {
    if (i === 5) {
      const cc = [...c, left];
      out.push([cc, fact(n) / cc.reduce((a, x) => a * fact(x), 1) / 6 ** n]);
      return;
    }
    for (let k = 0; k <= left; k++) rec(i + 1, left - k, [...c, k]);
  };
  rec(0, n, []);
  return out;
}
const toDice = (c: number[]) => c.flatMap((k, i) => Array<Face>(k).fill(FACES[i]));
const pay = (c: number[]) => handOf(toDice(c))?.pays ?? 0;
const D = [0, 1, 2, 3, 4, 5, 6].map(dist);
const memo = new Map<string, number>();
function ev(h: number[]): number {
  const k = h.join();
  if (memo.has(k)) return memo.get(k)!;
  const n = 6 - h.reduce((a, b) => a + b, 0);
  let v = 0;
  for (const [c, p] of D[n]) v += p * pay(h.map((x, i) => x + c[i]));
  memo.set(k, v);
  return v;
}
function subs(c: number[]): number[][] {
  let r: number[][] = [[]];
  for (const x of c) r = r.flatMap((s) => Array.from({ length: x + 1 }, (_, k) => [...s, k]));
  return r;
}
export function pokerOdds() {
  let rtp = 0;
  const freq: Record<string, number> = {};
  for (const [c, p] of D[6]) {
    let best = -1, bh: number[] = [];
    for (const h of subs(c)) {
      const v = ev(h);
      if (v > best + 1e-12) [best, bh] = [v, h];
    }
    rtp += p * best;
    const n = 6 - bh.reduce((a, b) => a + b, 0);
    for (const [c2, p2] of D[n]) {
      const id = handOf(toDice(bh.map((x, i) => x + c2[i])))?.id ?? 'none';
      freq[id] = (freq[id] ?? 0) + p * p2;
    }
  }
  return { rtp, freq };
}
if (import.meta.main) {
  const { rtp, freq } = pokerOdds();
  console.log(`return ${(rtp * 100).toFixed(2)}%   any pay ${((1 - freq.none) * 100).toFixed(1)}%`);
  for (const r of PAYTABLE) console.log(`${r.name.padEnd(15)} ${String(r.pays).padStart(4)}x   1 in ${(1 / freq[r.id]).toFixed(0)}`);
}
