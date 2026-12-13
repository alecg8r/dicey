// My Table: how often a player wins a 1-game / best-of-3 / best-of-5 match
// against the house, to set fair payouts. Run: bun run sim/table-sim.ts
import { Dicey, seededRng, NEUTRAL, chooseKeep, shouldBank, canBank, type Style } from '../src/engine';
const PLAYERS: Record<string, Style> = { casual: { ...NEUTRAL, pressure: 0.2, mistakes: 0.08 }, sharp: { ...NEUTRAL, pressure: 0.8 } };
const NO_SAVE = { get: () => null, set: () => {} };
for (const [name, me] of Object.entries(PLAYERS)) {
  const out: string[] = [];
  for (const format of [1, 3, 5] as const) {
    let won = 0; const N = 400;
    for (let i = 0; i < N; i++) {
      const rng = seededRng(7000 + i * 13 + format);
      const d = new Dicey(NO_SAVE, rng);
      d.startTable(100, format);
      while (d.profile.table) {
        const g = d.game!;
        if (g.phase === 'over') { const before = d.profile.bankroll; d.continueAfterGame(); if (!d.profile.table && d.profile.bankroll > before + 100) won++; continue; }
        if (g.current === 1) d.cpuStep();
        else if (g.phase === 'roll') d.playerRoll();
        else if (g.phase === 'keep') d.playerKeep(chooseKeep(g, me, rng).indices);
        else if (canBank(g) && shouldBank(g, me, rng)) d.playerBank();
        else d.playerRoll();
      }
    }
    out.push(`${format}: ${((100 * won) / N).toFixed(0)}%`);
  }
  console.log(name.padEnd(6), out.join('  '));
}
