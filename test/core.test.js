import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, COLS, shapeCells } from '../src/core.js';
import { Director, LEVELS, migrateLegacySave } from '../src/levels.js';

const seeded = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const levelByKey = (key) => LEVELS.find((l) => l.key === key);
const BOSS = LEVELS.find((l) => l.boss);

// Runs a hazard level until its next hazard is in the warning phase.
function warnHazard(key, { seed = 20 } = {}) {
  const g = new Game({ random: seeded(seed) });
  const seen = [];
  const d = new Director(g, levelByKey(key), { random: seeded(seed + 1), listener: (e) => seen.push(e) });
  d.running = true;
  g.start();
  d.hazard.timer = 0;
  d.update(0.01);
  return { g, d, seen };
}

// Moves the current hazard on to its next phase.
const advance = (d) => { d.hazard.timer = 0; d.update(0.01); };

test('there are ten levels with unique themes, ending on the boss', () => {
  assert.equal(LEVELS.length, 10);
  assert.equal(new Set(LEVELS.map((l) => l.key)).size, 10);
  assert.equal(new Set(LEVELS.map((l) => l.name)).size, 10);
  assert.deepEqual(LEVELS.map((l) => l.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(LEVELS.filter((l) => l.boss).length, 1);
  assert.ok(LEVELS[9].boss);
});

test('speed and goals rise steadily from realm to realm', () => {
  const realms = LEVELS.filter((l) => !l.boss);
  for (let i = 1; i < realms.length; i++) {
    assert.ok(realms[i].g0 > realms[i - 1].g0, `${realms[i].name} starts faster`);
    assert.ok(realms[i].g1 > realms[i - 1].g1, `${realms[i].name} ends faster`);
    assert.ok(realms[i].goal >= realms[i - 1].goal, `${realms[i].name} has at least as many lines`);
    assert.ok(realms[i].scoreMult > realms[i - 1].scoreMult, `${realms[i].name} scores higher`);
  }
});

test('every level has the text the interface needs', () => {
  for (const l of LEVELS) {
    for (const field of ['name', 'difficulty', 'tagline', 'hazardName', 'hazardInfo', 'clearWord']) {
      assert.ok(l[field], `${l.key} is missing ${field}`);
    }
  }
});

test('vines land on the stack unless a line is cleared during the warning', () => {
  const { g, d, seen } = warnHazard('grove');
  assert.equal(d.hazard.phase, 'warn');
  const count = d.hazard.data.rows;
  assert.ok(count >= 2 && count <= 3);
  advance(d);
  const blocks = g.board.flat().filter(Boolean);
  assert.equal(blocks.length, count);
  assert.ok(blocks.every((c) => c.garbage));
  assert.ok(seen.some((e) => e.type === 'hazardFire' && e.hazardType === 'vines'));

  const second = warnHazard('grove');
  second.d.hazard.data.rows = 2;
  second.g.emit('clear', { count: 1, combo: 0, rows: [0] });
  assert.ok(second.seen.some((e) => e.type === 'hazardBlocked' && e.hazardType === 'vines'));
  assert.equal(second.g.board.flat().filter(Boolean).length, 0);
});

test('a partly cut vine warning reports how many remain', () => {
  const { d, g, seen } = warnHazard('grove');
  d.hazard.data.rows = 3;
  g.emit('clear', { count: 1, combo: 0, rows: [0] });
  const reduced = seen.find((e) => e.type === 'hazardReduced');
  assert.equal(reduced.rows, 1);
  assert.equal(reduced.cfg.unit, 'vine');
});

test('sandstorm hides the queue only while it lasts', () => {
  const { d, seen } = warnHazard('dunes');
  assert.equal(d.hideQueue, false);
  advance(d);
  assert.equal(d.hideQueue, true);
  assert.equal(d.hazard.phase, 'active');
  advance(d);
  assert.equal(d.hideQueue, false);
  assert.ok(seen.some((e) => e.type === 'hazardEnd' && e.hazardType === 'sandstorm'));
});

test('downdraft multiplies gravity only while it lasts', () => {
  const { d, g } = warnHazard('storm');
  const level = levelByKey('storm');
  assert.ok(Math.abs(g.gravity - level.g0) < 1e-9);
  advance(d);
  assert.ok(Math.abs(g.gravity - level.g0 * level.hazard.gravity) < 1e-9);
  advance(d);
  assert.ok(Math.abs(g.gravity - level.g0) < 1e-9);
});

test('reflection shift mirrors controls only while it lasts', () => {
  const { d } = warnHazard('prism');
  advance(d);
  assert.equal(d.mirror, true);
  advance(d);
  assert.equal(d.mirror, false);
});

test('finishing a level clears any hazard still running', () => {
  for (const key of ['dunes', 'storm', 'prism', 'neon']) {
    const { d, g } = warnHazard(key);
    advance(d);
    d.finish();
    assert.equal(d.blackout, false, key);
    assert.equal(d.mirror, false, key);
    assert.equal(d.hideQueue, false, key);
    assert.equal(d.gravityMul, 1, key);
    assert.equal(g.frozen, true, key);
  }
});

test('game over clears any hazard still running', () => {
  const { d, g } = warnHazard('prism');
  advance(d);
  assert.equal(d.mirror, true);
  g.gameOver('test');
  assert.equal(d.mirror, false);
});

test('the crypts alternate rising rows and eclipses', () => {
  const g = new Game({ random: seeded(30) });
  const seen = [];
  const d = new Director(g, levelByKey('crypt'), { random: seeded(31), listener: (e) => { if (e.type === 'hazardWarn') seen.push(e.hazardType); } });
  d.running = true;
  g.start();
  for (let i = 0; i < 12; i++) {
    d.hazard.timer = 0; d.update(0.01); // idle to warn
    d.hazard.timer = 0; d.update(0.01); // warn to fire
    if (d.hazard.phase === 'active') { d.hazard.timer = 0; d.update(0.01); }
    g.board.forEach((row) => row.fill(null));
  }
  assert.equal(seen.length, 12);
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1], 'the same hazard came twice in a row');
  assert.equal(seen.filter((t) => t === 'eruption').length, 6);
  assert.equal(seen.filter((t) => t === 'blackout').length, 6);
});

test('a five-realm save keeps its scores and progress on the new map', () => {
  const m = migrateLegacySave({ unlocked: 2, best: [100, 200, 300, 0, 0], runBest: 77, music: 0.4 });
  assert.equal(m.unlocked, LEVELS.findIndex((l) => l.key === 'frost'));
  assert.equal(m.best.length, 10);
  assert.equal(m.best[LEVELS.findIndex((l) => l.key === 'reef')], 100);
  assert.equal(m.best[LEVELS.findIndex((l) => l.key === 'forge')], 200);
  assert.equal(m.best[LEVELS.findIndex((l) => l.key === 'frost')], 300);
  assert.equal(m.best[LEVELS.findIndex((l) => l.key === 'grove')], 0);
  assert.equal(m.runBest, 77);
  assert.equal(m.music, 0.4);
});

test('a five-realm save with the boss open keeps the boss open and its score', () => {
  const m = migrateLegacySave({ unlocked: 4, best: [1, 2, 3, 4, 5000] });
  assert.equal(m.unlocked, LEVELS.length - 1);
  assert.equal(m.best[LEVELS.length - 1], 5000);
  assert.equal(m.best[LEVELS.findIndex((l) => l.key === 'frost')], 3);
  assert.equal(m.best[LEVELS.findIndex((l) => l.key === 'neon')], 4);
});

test('a new or damaged legacy save starts at the first realm', () => {
  assert.equal(migrateLegacySave({}).unlocked, 0);
  assert.deepEqual(migrateLegacySave({}).best, LEVELS.map(() => 0));
  assert.equal(migrateLegacySave({ unlocked: 99 }).unlocked, LEVELS.length - 1);
});

test('bag gives each piece type once per seven pieces', () => {
  const g = new Game({ random: seeded(1) });
  assert.equal(g.queue.slice(0, 7).sort().join(''), 'IJLOSTZ');
});

test('four rotations return to the starting shape', () => {
  for (const t of 'IJLOSTZ') {
    assert.equal(shapeCells(t, 0).length, 4);
    const g = new Game({ random: seeded(2) });
    g.spawn(t);
    g.piece.y = 10;
    const before = JSON.stringify(g.cellsOf());
    for (let i = 0; i < 4; i++) g.rotate(1);
    assert.equal(JSON.stringify(g.cellsOf()), before, t);
  }
});

test('walls block movement and kicks rescue a rotation at the wall', () => {
  const g = new Game({ random: seeded(3) });
  g.spawn('T');
  g.piece.y = 10;
  while (g.move(-1));
  assert.equal(Math.min(...g.cellsOf().map((c) => c[0])), 0);
  g.rotate(-1);
  while (g.move(-1));
  assert.ok(g.rotate(1), 'kick should allow rotating back');
  assert.ok(g.cellsOf().every(([x]) => x >= 0 && x < COLS));
});

test('filling a row clears it, moves rows down and scores', () => {
  const g = new Game({ random: seeded(4) });
  const events = [];
  g.on((e) => events.push(e));
  for (let x = 0; x < 6; x++) g.board[0][x] = { id: 1000 + x, type: 'G' };
  g.board[1][0] = { id: 2000, type: 'G', marker: true };
  g.spawn('I');
  g.piece.x = 6;
  g.hardDrop();
  const clear = events.find((e) => e.type === 'clear');
  assert.equal(clear.count, 1);
  assert.equal(g.board[0][0].marker, true);
  assert.equal(g.lines, 1);
});

test('lock delay locks a grounded piece, and resets are capped', () => {
  const g = new Game({ random: seeded(5) });
  g.spawn('O');
  g.piece.y = 0;
  let t = 0;
  while (g.pieces === 0 && t < 10) {
    g.update(0.05);
    t += 0.05;
    if (g.piece) g.move(Math.round(t * 20) % 2 ? 1 : -1);
  }
  assert.equal(g.pieces, 1);
  assert.ok(t < 10, 'endless move-resets must not stall forever');
});

test('hold swaps once per piece', () => {
  const g = new Game({ random: seeded(6) });
  g.start();
  const a = g.piece.type;
  assert.ok(g.hold());
  assert.equal(g.holdType, a);
  assert.equal(g.hold(), false);
  g.hardDrop();
  g.update(1);
  assert.ok(g.hold());
  assert.equal(g.piece.type, a);
});

test('garbage lifts the stack and overflow ends the game', () => {
  const g = new Game({ random: seeded(7) });
  g.start();
  g.addGarbage(2, 3);
  assert.equal(g.board[0][3], null);
  assert.ok(g.board[0][0].garbage);
  assert.equal(g.over, false);
  g.addGarbage(21, 3);
  assert.equal(g.over, true);
});

test('blocked spawn ends the game', () => {
  const g = new Game({ random: seeded(8) });
  for (let y = 16; y < 24; y++) for (let x = 2; x < 8; x++) g.board[y][x] = { id: 1, type: 'G' };
  g.start();
  assert.equal(g.over, true);
});

test('eruption is blocked by clearing lines during the warning', () => {
  const g = new Game({ random: seeded(9) });
  const seen = [];
  const d = new Director(g, levelByKey('forge'), { random: seeded(10), listener: (e) => seen.push(e.type) });
  d.running = true;
  g.start();
  d.hazard.timer = 0;
  d.update(0.01);
  assert.equal(d.hazard.phase, 'warn');
  d.hazard.data.rows = 1;
  g.emit('clear', { count: 1, combo: 0, rows: [0] });
  assert.ok(seen.includes('hazardBlocked'));
  assert.equal(d.hazard.phase, 'idle');
});

test('boss phases advance on damage, and the boss can be killed', () => {
  const g = new Game({ random: seeded(11) });
  const seen = [];
  const d = new Director(g, BOSS, { random: seeded(12), listener: (e) => seen.push(e.type) });
  d.running = true;
  g.start();
  d.damage(800);
  assert.equal(d.boss.phase, 1);
  d.damage(700);
  assert.equal(d.boss.phase, 2);
  d.damage(700);
  assert.ok(seen.includes('bossDefeated'));
  assert.ok(d.complete);
});

test('a parry cancels a barrage and staggers the boss', () => {
  const g = new Game({ random: seeded(13) });
  const seen = [];
  const d = new Director(g, BOSS, { random: seeded(14), listener: (e) => seen.push(e.type) });
  d.running = true;
  g.start();
  d.boss.state = 'charging';
  d.boss.timer = 2;
  d.boss.attack = { type: 'barrage', rows: 1 };
  g.emit('clear', { count: 1, combo: 0, rows: [0] });
  assert.ok(seen.includes('bossParried'));
  assert.equal(d.boss.state, 'stunned');
  assert.equal(d.boss.hp, BOSS.hp - 70 - 80);
});

// Bot playthrough: checks every level can actually be finished at human-like speed.
function evaluate(g, type, rot, x) {
  let y = 21;
  while (y > -3 && !g.fits(type, rot, x, y)) y--;
  if (!g.fits(type, rot, x, y)) return null;
  while (g.fits(type, rot, x, y - 1)) y--;
  const grid = g.board.map((r) => r.map(Boolean));
  for (const [cx, cy] of shapeCells(type, rot)) {
    if (y + cy >= 24) return null;
    grid[y + cy][x + cx] = true;
  }
  let lines = 0;
  const kept = grid.filter((r) => { const f = r.every(Boolean); if (f) lines++; return !f; });
  while (kept.length < 24) kept.push(new Array(10).fill(false));
  const heights = [];
  let holes = 0;
  for (let cx = 0; cx < 10; cx++) {
    let h = 0;
    for (let cy = 23; cy >= 0; cy--) if (kept[cy][cx]) { h = cy + 1; break; }
    heights.push(h);
    for (let cy = 0; cy < h; cy++) if (!kept[cy][cx]) holes++;
  }
  let bump = 0;
  for (let i = 0; i < 9; i++) bump += Math.abs(heights[i] - heights[i + 1]);
  const agg = heights.reduce((a, b) => a + b, 0);
  return -0.51 * agg + 0.76 * lines - 0.72 * holes - 0.18 * bump;
}

function botChoice(g) {
  const p = g.piece;
  let best = null;
  for (let rot = 0; rot < 4; rot++) {
    for (let x = -3; x < 10; x++) {
      const v = evaluate(g, p.type, rot, x);
      if (v !== null && (!best || v > best.v)) best = { v, rot, x };
    }
  }
  return best;
}

function playLevel(level, seed, thinkTime) {
  const rand = seeded(seed);
  const g = new Game({ random: rand, scoreMult: level.scoreMult });
  const d = new Director(g, level, { random: rand });
  d.running = true;
  g.start();
  const dt = 1 / 60;
  let t = 0;
  let think = thinkTime;
  let current = null;
  while (!g.over && !d.complete && t < 1200) {
    g.update(dt);
    d.update(dt);
    t += dt;
    if (g.piece && g.piece !== current) { current = g.piece; think = thinkTime; }
    if (g.piece && !g.frozen) {
      think -= dt;
      if (think <= 0) {
        const c = botChoice(g);
        if (c) {
          let guard = 0;
          while (g.piece.rot !== c.rot && guard++ < 4) if (!g.rotate(1)) break;
          guard = 0;
          while (g.piece.x !== c.x && guard++ < 12) if (!g.move(Math.sign(c.x - g.piece.x))) break;
        }
        g.hardDrop();
      }
    }
  }
  return { won: d.complete, t, lines: g.lines };
}

for (const level of LEVELS) {
  test(`bot beats level ${level.id} (${level.name}) most of the time`, () => {
    const report = (think) => {
      const runs = [];
      for (let s = 1; s <= 6; s++) runs.push(playLevel(level, s * 101, think));
      const wins = runs.filter((r) => r.won).length;
      const avg = runs.reduce((a, r) => a + r.t, 0) / runs.length;
      console.log(`  level ${level.id} @ ${think}s/piece: ${wins}/6 wins, avg ${avg.toFixed(0)}s`);
      return wins;
    };
    const wins = report(0.9);
    report(1.6);
    assert.ok(wins >= 4, `only ${wins}/6 wins`);
  });
}
