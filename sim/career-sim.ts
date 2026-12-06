// Plays whole careers through the real engine (a CPU stands in for the
// player) to check the economy: how many games to beat the $10M stage.
// Run: bun run sim/career-sim.ts

import {
  Dicey,
  seededRng,
  BUY_INS,
  NEUTRAL,
  chooseKeep,
  shouldBank,
  canBank,
  type Style,
} from '../src/engine';

const PLAYERS: Record<string, Style> = {
  casual: { ...NEUTRAL, pressure: 0.2, mistakes: 0.08 },
  sharp: { ...NEUTRAL, pressure: 0.8 },
};

const NO_SAVE = { get: () => null, set: () => {} }; // skip save writes for speed

function career(seed: number, me: Style, cap = 800) {
  const rng = seededRng(seed);
  const d = new Dicey(NO_SAVE, rng);
  let games = 0;
  while (d.profile.stage < BUY_INS.length && games < cap) {
    const p = d.profile;
    if (!p.ladder && !p.table) {
      if (p.bankroll <= 0) return { done: false, games, broke: true };
      if (p.bankroll >= BUY_INS[p.stage]) d.startLadder();
      else d.startTable(Math.max(1, Math.floor(p.bankroll * 0.25)), 5);
    }
    const g = d.game!;
    if (g.phase === 'over') {
      games++;
      d.continueAfterGame();
      continue;
    }
    if (g.current === 1) d.cpuStep();
    else if (g.phase === 'roll') d.playerRoll();
    else if (g.phase === 'keep') d.playerKeep(chooseKeep(g, me, rng).indices);
    else if (canBank(g) && shouldBank(g, me, rng)) d.playerBank();
    else d.playerRoll();
  }
  return { done: d.profile.stage >= BUY_INS.length, games, broke: false, bank: d.profile.bankroll };
}

for (const [name, style] of Object.entries(PLAYERS)) {
  const runs = Array.from({ length: 40 }, (_, i) => career(1000 + i, style));
  const done = runs.filter((r) => r.done).map((r) => r.games).sort((a, b) => a - b);
  const pct = (q: number) => done[Math.floor(q * (done.length - 1))];
  const broke = runs.filter((r) => r.broke).length;
  console.log(
    `${name.padEnd(6)} beat $10M stage: ${((100 * done.length) / runs.length).toFixed(0)}% | games median ${pct(0.5)}, ` +
      `lucky ${pct(0.25)}, unlucky ${pct(0.9)} | went broke ${broke}`,
  );
}
