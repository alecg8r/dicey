# $DICEY

Push-your-luck dice game: six dice ($ D I C E Y), you vs. a CPU, first to 5,000.

- `src/engine/` — rules, scoring, CPU styles, ladder and My Table economy, saving
- `test/` — engine tests (`bun test`)
- `sim/` — career economy sim (`bun run sim/career-sim.ts`)
- `src/app/` — playable phone page: sketch UI, 3D dice (three.js + Rapier physics), flat-dice fallback
- `bun run build.ts` — builds `dist/index.html`
