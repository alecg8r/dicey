import { describe, expect, test } from 'bun:test';
import {
  FACES,
  rollDice,
  seededRng,
  cryptoRng,
  scoreKeep,
  keepOptions,
  isBust,
  newGame,
  roll,
  keep,
  bank,
  canBank,
  IllegalMove,
  NEUTRAL,
  OPPONENTS,
  randomStyle,
  chooseKeep,
  shouldBank,
  newProfile,
  startLadderMatch,
  startTableMatch,
  afterGame,
  BUY_INS,
  Dicey,
  memoryStorage,
  type Face,
  type GameState,
  type Rng,
} from '../src/engine';

const F = (s: string) => s.split('') as Face[];

/** An Rng that plays back fixed faces, for scripting rolls. */
function scripted(faces: string): Rng {
  const seq = F(faces).map((f) => FACES.indexOf(f));
  let i = 0;
  return { int: () => seq[i++ % seq.length] };
}

describe('scoring', () => {
  const cases: [string, number | null][] = [
    ['$DICEY', 1000],
    ['CCCCCC', 5000],
    ['DDDDDD', 5000],
    ['DDDD', 1000],
    ['DDDDD', 1100],
    ['DDD', 300],
    ['$$$', 600],
    ['YYY', 500],
    ['YYYY', 550],
    ['CCC', 400],
    ['III', 300],
    ['EEE', 300],
    ['D', 100],
    ['Y', 50],
    ['DY', 150],
    ['CCCEEE', 700],
    ['DDDDYY', 1100],
    ['$', null],
    ['CC', null],
    ['CCCC', null],
    ['DC', null],
  ];
  for (const [dice, pts] of cases) test(`${dice} = ${pts}`, () => expect(scoreKeep(F(dice))).toBe(pts));

  test('bust detection', () => {
    expect(isBust(F('$$CCIE'))).toBe(true);
    expect(isBust(F('$$CCID'))).toBe(false);
    expect(isBust(F('III'))).toBe(false);
    expect(isBust(F('C'))).toBe(true);
  });

  test('keep options cover the best play', () => {
    const opts = keepOptions(F('DDYCC$'));
    expect(Math.max(...opts.map((o) => o.points))).toBe(250);
    expect(opts.some((o) => o.indices.length === 1 && o.points === 100)).toBe(true);
  });
});

describe('fair dice', () => {
  test('each face lands about 1 in 6 (crypto RNG)', () => {
    const n = 120_000;
    const c: Record<string, number> = {};
    for (const f of rollDice(n, cryptoRng)) c[f] = (c[f] ?? 0) + 1;
    for (const f of FACES) expect(Math.abs(c[f] / n - 1 / 6)).toBeLessThan(0.006);
  });
});

describe('turn rules', () => {
  test('bust wipes the turn and passes the dice', () => {
    let g = newGame(0);
    g = roll(g, scripted('DDYCC$'));
    g = keep(g, [0]);
    expect(g.turnPoints).toBe(100);
    g = roll(g, scripted('$$CCI')); // 5 dice, nothing scores
    expect(g.current).toBe(1);
    expect(g.scores).toEqual([0, 0]);
    expect(g.busts[0]).toBe(1);
  });

  test('cannot bank under 500 before opening', () => {
    let g = roll(newGame(0), scripted('DDYCC$'));
    g = keep(g, [0, 1, 2]);
    expect(g.turnPoints).toBe(250);
    expect(canBank(g)).toBe(false);
    expect(() => bank(g)).toThrow(IllegalMove);
  });

  test('hot dice gives all six back', () => {
    let g = roll(newGame(0), scripted('$DICEY'));
    g = keep(g, [0, 1, 2, 3, 4, 5]);
    expect(g.turnPoints).toBe(1000);
    expect(g.diceLeft).toBe(6);
    g = bank(g);
    expect(g.scores[0]).toBe(1000);
    expect(g.onBoard[0]).toBe(true);
  });

  test('illegal keeps are refused', () => {
    const g = roll(newGame(0), scripted('DDYCC$'));
    expect(() => keep(g, [3])).toThrow(IllegalMove); // lone C
    expect(() => keep(g, [0, 0])).toThrow(IllegalMove);
  });

  test('reaching 5,000 gives the other player one last turn', () => {
    let g: GameState = { ...newGame(0), scores: [4500, 3000], onBoard: [true, true] };
    g = roll(g, scripted('$DICEY'));
    g = bank(keep(g, [0, 1, 2, 3, 4, 5]));
    expect(g.scores[0]).toBe(5500);
    expect(g.finalTurnBy).toBe(0);
    expect(g.phase).toBe('roll');
    g = roll(g, scripted('CCCCCC')); // CPU's last turn: 5,000
    g = bank(keep(g, [0, 1, 2, 3, 4, 5]));
    expect(g.phase).toBe('over');
    expect(g.winner).toBe(1); // 8,000 beats 5,500
  });
});

/** Play a whole game CPU vs CPU. */
function playOut(g: GameState, styles: [typeof NEUTRAL, typeof NEUTRAL], rng: Rng): GameState {
  let steps = 0;
  while (g.phase !== 'over') {
    if (++steps > 10_000) throw new Error('game did not finish');
    const st = styles[g.current];
    if (g.phase === 'roll') g = roll(g, rng);
    else if (g.phase === 'keep') g = keep(g, chooseKeep(g, st, rng).indices);
    else g = shouldBank(g, st, rng) ? bank(g) : roll(g, rng);
  }
  return g;
}

describe('CPU', () => {
  test('5,000 games with random styles: always legal, always finish', { timeout: 60_000 }, () => {
    const rng = seededRng(42);
    let wins0 = 0;
    for (let i = 0; i < 5000; i++) {
      const g = playOut(newGame((i % 2) as 0 | 1), [randomStyle(rng), randomStyle(rng, { beatable: true })], rng);
      expect(g.winner === 0 || g.winner === 1).toBe(true);
      expect(Math.max(...g.scores)).toBeGreaterThanOrEqual(5000);
      if (g.winner === 0) wins0++;
    }
    expect(wins0 / 5000).toBeGreaterThan(0.4);
  });
});

describe('career', () => {
  test('ladder win pays buy-in back + 2x + 3x bonus and moves on', () => {
    const rng = seededRng(1);
    let p = startLadderMatch(newProfile(rng), rng);
    expect(p.bankroll).toBe(9_000);
    for (let i = 0; i < 2; i++) {
      p.ladder!.match.game = { ...p.ladder!.match.game, phase: 'over', winner: 0 };
      p = afterGame(p, 'ladder', rng);
    }
    expect(p.ladder).toBeNull();
    expect(p.bankroll).toBe(9_000 + 6 * 1_000);
    expect(p.stage).toBe(1);
  });

  test('ladder loss refunds half the buy-in and keeps the stage', () => {
    const rng = seededRng(2);
    let p = startLadderMatch(newProfile(rng), rng);
    for (let i = 0; i < 2; i++) {
      p.ladder!.match.game = { ...p.ladder!.match.game, phase: 'over', winner: 1 };
      p = afterGame(p, 'ladder', rng);
    }
    expect(p.bankroll).toBe(9_500);
    expect(p.stage).toBe(0);
  });

  test('cannot afford a buy-in', () => {
    const rng = seededRng(3);
    const p = { ...newProfile(rng), bankroll: 500 };
    expect(() => startLadderMatch(p, rng)).toThrow();
  });

  test('My Table payouts scale by format', () => {
    for (const [format, mult] of [[1, 1], [3, 1.25], [5, 1.5]] as const) {
      const rng = seededRng(format);
      let p = startTableMatch(newProfile(rng), 10_000, format, rng);
      const need = (format + 1) / 2;
      for (let i = 0; i < need; i++) {
        p.table!.match.game = { ...p.table!.match.game, phase: 'over', winner: 0 };
        p = afterGame(p, 'table', rng);
      }
      expect(p.bankroll).toBe(10_000 + 10_000 * mult);
    }
  });

  test('all-in loss at best of 5 leaves zero, never negative', () => {
    const rng = seededRng(9);
    let p = startTableMatch(newProfile(rng), 10_000, 5, rng);
    for (let i = 0; i < 3; i++) {
      p.table!.match.game = { ...p.table!.match.game, phase: 'over', winner: 1 };
      p = afterGame(p, 'table', rng);
    }
    expect(p.bankroll).toBe(0);
  });

  test('every stage has a named opponent with a fixed style', () => {
    const p = newProfile(seededRng(5));
    expect(p.stageStyles.length).toBe(BUY_INS.length);
    expect(p.stageStyles[1].risk).toBeGreaterThan(1.4); // Deb is reckless
  });
});

describe('two modes', () => {
  test('ladder and My Table keep separate paused matches', () => {
    const store = memoryStorage();
    const rng = seededRng(11);
    const a = new Dicey(store, rng);
    a.startLadder();
    const ladderGame = JSON.stringify(a.game);
    a.startTable(2_000, 3);
    expect(a.mode).toBe('table');
    expect(a.profile.bankroll).toBe(10_000 - 1_000 - 2_000);
    a.setMode('ladder');
    expect(JSON.stringify(a.game)).toBe(ladderGame);
    const b = new Dicey(store, rng);
    expect(b.profile.ladder).not.toBeNull();
    expect(b.profile.table).not.toBeNull();
  });
});

describe('saving and pause', () => {
  test('closing mid-turn resumes at the exact same spot', () => {
    const store = memoryStorage();
    const rng = seededRng(7);
    const a = new Dicey(store, rng);
    a.startLadder();
    // play until it's the player's turn with dice to keep
    while (!(a.isPlayerTurn && a.game!.phase === 'keep')) {
      if (a.isPlayerTurn) a.playerRoll();
      else a.cpuStep();
      if (a.game?.phase === 'over') a.continueAfterGame();
    }
    const snapshot = JSON.stringify(a.profile);
    const b = new Dicey(store, rng); // "reopen the app"
    expect(JSON.stringify(b.profile)).toBe(snapshot);
    expect(b.game!.phase).toBe('keep');
  });
});

import { forfeitTable as _forfeit } from '../src/engine/career';
test('forfeiting a paused table match settles it as a loss', async () => {
  const { Dicey } = await import('../src/engine/controller');
  const { memoryStorage } = await import('../src/engine/save');
  const d = new Dicey(memoryStorage());
  const start = d.profile.bankroll;
  d.startTable(1000, 3);
  expect(d.profile.bankroll).toBe(start - 1000);
  d.forfeitTable();
  expect(d.profile.table).toBeNull();
  expect(d.profile.bankroll).toBe(start - 1000);
  expect(d.profile.stats.moneyLost).toBe(1000);
  expect(_forfeit(d.profile)).toBe(d.profile);
});

test('each settled match logs what you are worth', async () => {
  const { Dicey } = await import('../src/engine/controller');
  const { memoryStorage } = await import('../src/engine/save');
  const d = new Dicey(memoryStorage());
  d.startTable(1000, 1);
  d.forfeitTable();
  expect(d.profile.history).toEqual([10000 - 1000]);
});

describe('fixes (Dec 13 audit)', () => {
  test('hitting $0 with nothing in play refills to $1,000, and the screens hear about it once', () => {
    const store = memoryStorage();
    const d = new Dicey(store, seededRng(3));
    d.profile = { ...d.profile, bankroll: 500 };
    d.startTable(500, 5);
    const g = d.game!;
    d.profile.table!.match.game = { ...g, phase: 'over', winner: 1 };
    d.profile.table!.match.wins = [0, 2];
    d.continueAfterGame();
    expect(d.profile.bankroll).toBe(1000);
    expect(d.takeRefill()).toBe(true);
    expect(d.takeRefill()).toBe(false);
  });

  test('a stake held in a paused match is not broke', () => {
    const d = new Dicey(memoryStorage(), seededRng(4));
    d.profile = { ...d.profile, bankroll: 1000 };
    d.startTable(1000, 1);
    expect(d.profile.bankroll).toBe(0);
    expect(d.takeRefill()).toBe(false);
  });

  test('a damaged save falls back to the backup instead of crashing', () => {
    const store = memoryStorage();
    const a = new Dicey(store, seededRng(5));
    a.startLadder();
    const good = JSON.stringify(a.profile);
    store.set('dicey.save.v2.backup', good);
    store.set('dicey.save.v2', '{not json');
    const b = new Dicey(store, seededRng(5));
    expect(b.profile.ladder?.kind).toBe('ladder');
  });

  test('an older or odd save is upgraded, never wiped', () => {
    const store = memoryStorage();
    store.set('dicey.save.v2', JSON.stringify({ version: 1, bankroll: 123456, stage: 4, stats: { games: 9 } }));
    const d = new Dicey(store, seededRng(6));
    expect(d.profile.bankroll).toBe(123456);
    expect(d.profile.stage).toBe(4);
    expect(d.profile.stats.games).toBe(9);
  });

  test('a match that cannot be read is cancelled with its stake refunded', () => {
    const store = memoryStorage();
    store.set('dicey.save.v2', JSON.stringify({ version: 2, bankroll: 100, stage: 1, stats: {}, ladder: { kind: 'ladder', buyIn: 5000, match: {} } }));
    const d = new Dicey(store, seededRng(7));
    expect(d.profile.ladder).toBeNull();
    expect(d.profile.bankroll).toBe(5100);
  });

  test('a newer copy from another device is adopted, an older one ignored', () => {
    const d = new Dicey(memoryStorage(), seededRng(8));
    const newer = { ...structuredClone(d.profile), bankroll: 77777, rev: (d.profile.rev ?? 0) + 5 };
    const older = { ...structuredClone(d.profile), bankroll: 1, rev: 0 };
    d.adopt(older);
    expect(d.profile.bankroll).not.toBe(1);
    d.adopt(newer);
    expect(d.profile.bankroll).toBe(77777);
  });

  test('each ladder stage is harder than the last', () => {
    // CPU single-game win rate against a steady reference player.
    const rng = seededRng(99);
    const ref = { ...NEUTRAL, pressure: 0.8 };
    const rate = (st: any) => {
      let w = 0;
      for (let i = 0; i < 700; i++) {
        let g = newGame((i % 2) as 0 | 1);
        while (g.phase !== 'over') {
          const s = g.current === 0 ? ref : st;
          if (g.phase === 'roll') g = roll(g, rng);
          else if (g.phase === 'keep') g = keep(g, chooseKeep(g, s, rng).indices);
          else g = shouldBank(g, s, rng) ? bank(g) : roll(g, rng);
        }
        if (g.winner === 1) w++;
      }
      return w / 700;
    };
    const tony = rate(OPPONENTS[0].style);
    const don = rate(OPPONENTS[7].style);
    expect(don - tony).toBeGreaterThan(0.15);
  }, 60000);
});

describe('risk', () => {
  test('bet goes in, a win doubles the pot, a loss clears it, cash out pays the pot', () => {
    const { riskRoll, riskCashOut, newProfile } = require('../src/engine/career');
    const rng = seededRng(3);
    let p = newProfile(rng);
    const start = p.bankroll;
    let seen = { win: 0, lose: 0, push: 0 } as Record<string, number>;
    for (let i = 0; i < 400; i++) {
      const before = p.risk?.pot ?? 100;
      const r = riskRoll(p, 100, rng);
      seen[r.hand.result]++;
      if (r.hand.result === 'win') expect(r.profile.risk.pot).toBe(before * 2);
      if (r.hand.result === 'lose') expect(r.profile.risk).toBeNull();
      if (r.hand.result === 'push') expect(r.profile.risk.pot).toBe(before);
      p = r.profile;
      if (p.risk && p.risk.pot >= 800) p = riskCashOut(p);
    }
    expect(seen.win).toBeGreaterThan(100);
    expect(seen.lose).toBeGreaterThan(100);
    expect(typeof start).toBe('number');
  });
});

describe('DICEY Spell', () => {
  const { rollSpell, payout, BETS, fitBet, LADDER, hitChance } = require('../src/engine/spell');
  const { Dicey, memoryStorage, seededRng } = require('../src/engine');
  const fixed = (faces: string) => { let i = 0; const idx = '$DICEY'; return { int: (n: number) => idx.indexOf(faces[i++ % faces.length]) % n } as any; };

  test('needs the next letter; $ is wild; real letter beats the wild', () => {
    expect(rollSpell({ bet: 10, kept: [] }, seededRng(1)).faces.length).toBe(5);
    const r = rollSpell({ bet: 10, kept: ['D', 'I'] }, seededRng(3));
    expect(r.faces.length).toBe(3);
    if (!r.bust) expect(['C', '$']).toContain(r.faces[r.hit]);
    else expect(r.faces.every((f: string) => f !== 'C' && f !== '$')).toBe(true);
  });

  test('payout ladder and hit chances', () => {
    expect(LADDER).toEqual([0.95, 1.2, 1.7, 3.1, 9.3]);
    expect(payout(100, 0)).toBe(0);
    expect(payout(100, 1)).toBe(95);
    expect(payout(25, 2)).toBe(30);
    expect(payout(100, 5)).toBe(930);
    expect(payout(100, 0, 1)).toBe(930);
    expect(payout(100, 2, 1)).toBe(1116);
    expect(hitChance(4)).toBeCloseTo(1 / 3);
  });

  test('climbs, busts and cashes keep the money right, and resume works', () => {
    const store = memoryStorage();
    const d = new Dicey(store, seededRng(11));
    let total = d.profile.bankroll;
    for (let i = 0; i < 400; i++) {
      const bet = d.betSize;
      let r = d.spellRoll(bet);
      const lvl = () => d.takeLevelUps().reduce((a, u) => a + u.cash, 0);
      total += lvl();
      expect(d.profile.bankroll + (d.climb?.bet ?? 0)).toBe(total - bet + r.win + (d.climb ? bet : 0));
      while (d.climb && d.climb.kept.length < 3) {
        const again = new Dicey(store, seededRng(i)); // reload mid-climb
        expect(again.climb).toEqual(d.climb);
        r = d.spellRoll();
      }
      const c = d.climb;
      const win = c ? d.spellCash() : r.win;
      if (c) expect(win).toBe(payout(bet, c.kept.length, c.hot ?? 0));
      else expect(r.bust && win === 0).toBe(true);
      d.takeLevelUps();
      total = d.profile.bankroll;
      expect(d.climb).toBeNull();
    }
    expect(d.profile.stats.hands).toBe(400);
    expect(d.profile.stats.paid + d.profile.stats.busts).toBe(400);
  });

  test('locking a bet takes it off the bankroll and survives a reload', () => {
    const store = memoryStorage();
    const d = new Dicey(store, seededRng(5));
    const start = d.profile.bankroll;
    d.spellLock(250);
    expect(d.profile.bankroll).toBe(start - 250);
    expect(d.climb).toEqual({ bet: 250, kept: [] });
    expect(() => d.spellLock(10)).toThrow();
    const again = new Dicey(store, seededRng(6));
    expect(again.climb).toEqual({ bet: 250, kept: [] });
    const r = again.spellRoll();
    expect(r.faces.length).toBe(5);
    expect(again.profile.stats.hands).toBe(1);
  });

  test('hot dice: a clean first-roll DICEY, or spelling it letter by letter', () => {
    const { isClean } = require('../src/engine/spell');
    expect(isClean(['Y', 'C', 'D', 'E', 'I'])).toBe(true);
    expect(isClean(['$', 'I', 'C', 'E', 'Y'])).toBe(false);
    const r = rollSpell({ bet: 100, kept: [] }, fixed('YCDEI'));
    expect([r.done, r.clean, r.hots, r.kept]).toEqual([true, true, 1, []]);
    // $ on a first roll is only a D, not hot dice
    expect(rollSpell({ bet: 100, kept: [] }, fixed('$ICEY'))).toMatchObject({ done: false, rung: 1, kept: ['$'] });
    // the last letter by the wild finishes the word: hot dice, all dice free
    expect(rollSpell({ bet: 100, kept: ['D', 'I', 'C', 'E'] }, fixed('$'))).toMatchObject({ done: true, clean: false, kept: [], hots: 1 });
    const store = memoryStorage();
    const d = new Dicey(store, fixed('DICEY'));
    const start = d.profile.bankroll;
    d.spellLock(100);
    expect(d.spellRoll().clean).toBe(true);
    expect(d.climb).toEqual({ bet: 100, kept: [], hot: 1 });
    expect(new Dicey(store, seededRng(1)).climb).toEqual({ bet: 100, kept: [], hot: 1 });
    expect(d.spellRoll().hots).toBe(2); // chains
    expect(d.spellCash()).toBe(Math.floor(100 * 9.3 * 9.3 + 1e-9));
    const lv = d.takeLevelUps().reduce((a, u) => a + u.cash, 0);
    expect(d.profile.bankroll).toBe(start - 100 + Math.floor(100 * 9.3 * 9.3 + 1e-9) + lv);
    expect(d.profile.stats.hot).toBe(2);
  });

  test('fitBet clamps to the bankroll', () => {
    expect(fitBet(100, 5000)).toBe(100);
    expect(fitBet(5000, 300)).toBe(250);
    expect(fitBet(100, 7)).toBe(7);
    expect(BETS[0]).toBe(10);
  });

  test('old modes and a Poker hand give their money back once', () => {
    const store = memoryStorage();
    const d = new Dicey(store);
    const start = d.profile.bankroll;
    (d as any).profile = { ...d.profile, risk: { stake: 100, pot: 400, wins: 2 }, poker: { bet: 50 } };
    d.retireOldModes();
    expect(d.profile.bankroll).toBe(start + 450);
    d.retireOldModes();
    expect(d.profile.bankroll).toBe(start + 450);
    expect(d.profile.poker).toBeNull();
  });
});

describe('levels', () => {
  const { gainXp, xpNeed, levelCash, xpMult } = require('../src/engine/levels');
  test('curve and cash match the approved table', () => {
    expect(xpNeed(1)).toBe(100);
    expect(levelCash(2)).toBe(100);
    expect(levelCash(7)).toBe(350);
    expect(levelCash(5)).toBe(1000);
    expect(levelCash(15)).toBe(3000);
    expect(levelCash(10)).toBe(5000);
    expect(levelCash(25)).toBe(25000);
    expect(levelCash(50)).toBe(50000);
    expect(levelCash(100)).toBe(100000);
    expect(xpMult(10)).toBe(1);
    expect(xpMult(100)).toBe(4);
    expect(xpMult(1_000_000)).toBe(16);
  });
  test('xp carries over and can jump levels', () => {
    const g = gainXp(1, 0, 450);
    expect(g.level).toBe(3);
    expect(g.xp).toBe(50);
    expect(g.ups.map((u: any) => u.cash)).toEqual([100, 150]);
  });
  test('locking bets earns XP and pays level cash', () => {
    const d = new Dicey(memoryStorage(), seededRng(3));
    d.profile = { ...d.profile, bankroll: 1000, level: 1, xp: 95 };
    d.spellLock(10); // +10 XP -> level 2, +$100
    expect(d.profile.level).toBe(2);
    expect(d.profile.xp).toBe(5);
    expect(d.profile.bankroll).toBe(1000 - 10 + 100);
    expect(d.takeLevelUps().map((u: any) => u.level)).toEqual([2]);
  });
});

describe('shop', () => {
  test('buy needs level and money, equips, and survives a reload', () => {
    const store = memoryStorage();
    const d = new Dicey(store, seededRng(5));
    d.profile = { ...d.profile, bankroll: 20_000, level: 9 };
    expect(() => d.buySkin('gold')).toThrow();
    d.buySkin('jet');
    expect(d.profile.bankroll).toBe(15_000);
    expect(d.profile.skin).toBe('jet');
    expect(() => d.buySkin('jet')).toThrow();
    d.equipSkin('classic');
    const again = new Dicey(store, seededRng(5));
    expect(again.skinsOwned).toEqual(['classic', 'jet']);
    expect(again.profile.skin).toBe('classic');
  });
});

test('cut skins are refunded and taken off', () => {
  const store = memoryStorage();
  store.set('dicey.save.v2', JSON.stringify({ version: 2, bankroll: 100, stage: 0, stageStyles: [], ladder: null, table: null, stats: {}, skins: ['jet', 'marble', 'carbon'], skin: 'marble' }));
  const d = new Dicey(store, seededRng(1));
  expect(d.profile.bankroll).toBe(100 + 10_000 + 25_000);
  expect(d.skinsOwned).toEqual(['classic', 'jet']);
  expect(d.profile.skin).toBe('classic');
});

test('stats: profit timeline, best multiplier and biggest bet', () => {
  const store = memoryStorage();
  const d = new Dicey(store, seededRng(7));
  let cashed = false;
  for (let i = 0; i < 60 && !cashed; i++) {
    d.spellLock(200);
    const r = d.spellRoll();
    if (!r.bust) { d.spellCash(); cashed = true; }
  }
  const p = d.profile;
  expect(p.stats.bigBet).toBe(200);
  expect(p.nets!.length).toBe(p.stats.hands);
  expect(p.nets!.reduce((a, [, v]) => a + v, 0)).toBe(p.stats.won - p.stats.wagered);
  if (cashed) expect(p.stats.bestMult).toBeGreaterThan(0);
  expect(p.historyT!.length).toBeGreaterThan(0);
  const again = new Dicey(store, seededRng(1)).profile;
  expect(again.nets).toEqual(p.nets);
});

import { refillIfBroke as _refill } from '../src/engine/career.ts';
test('under the smallest bet with nothing in play refills to $1,000', () => {
  const p: any = { bankroll: 5, stats: {} };
  expect(_refill(p).bankroll).toBe(1000);
  expect(_refill({ ...p, bankroll: 10 }).bankroll).toBe(10);
  expect(_refill({ ...p, spell: { bet: 10, kept: [] } }).bankroll).toBe(5);
});
