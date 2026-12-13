// How hard is each ladder stage? Plays single games of each opponent against
// a steady reference player and prints the CPU's win rate (should climb).
// Run: bun run sim/ladder-sim.ts
import { seededRng, newGame, roll, keep, bank, chooseKeep, shouldBank, NEUTRAL, OPPONENTS, type Style, type Rng } from '../src/engine';
const ref: Style = { ...NEUTRAL, pressure: 0.8 };
function game(cpu: Style, rng: Rng, starter: 0 | 1) {
  let g = newGame(starter);
  while (g.phase !== 'over') {
    const st = g.current === 0 ? ref : cpu;
    if (g.phase === 'roll') g = roll(g, rng);
    else if (g.phase === 'keep') g = keep(g, chooseKeep(g, st, rng).indices);
    else g = shouldBank(g, st, rng) ? bank(g) : roll(g, rng);
  }
  return g.winner;
}
const N = 2000;
for (const o of OPPONENTS) {
  const rng = seededRng(42);
  let w = 0;
  for (let i = 0; i < N; i++) if (game(o.style, rng, (i % 2) as 0 | 1) === 1) w++;
  console.log(o.name.padEnd(14), `wins ${((w / N) * 100).toFixed(0)}% of games`);
}
