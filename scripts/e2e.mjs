// End-to-end check using real mouse and keyboard input, the way a player would.
import { chromium } from 'playwright-core';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] ?? resolve(root, 'shots');
mkdirSync(outDir, { recursive: true });
const profile = mkdtempSync(resolve(tmpdir(), 'riftfall-e2e-'));
const ctx = await chromium.launchPersistentContext(profile, {
  channel: 'chrome',
  headless: true,
  viewport: { width: 1600, height: 900 },
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = ctx.pages()[0] ?? await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|GL Driver/i.test(m.text())) problems.push(m.text().slice(0, 800)); });
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}`));

let passed = 0; let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`);
  if (ok) passed++; else failed++;
};
const url = `${pathToFileURL(resolve(root, 'Riftfall.html')).href}#debug`;
const rf = (fn, arg) => page.evaluate(fn, arg);
const open = async () => { await page.goto(url); await page.waitForFunction(() => window.riftfall); };
const waitState = (s, timeout = 15000) => page.waitForFunction((x) => window.riftfall.state === x, s, { timeout });
const visible = (id) => page.evaluate((i) => {
  const e = document.getElementById(i);
  const st = getComputedStyle(e);
  return st.display !== 'none' && st.visibility !== 'hidden' && e.getClientRects().length > 0;
}, id);

await open();
await page.waitForTimeout(800);

// Locked cards do nothing
check('Menu shows all ten realms', (await page.locator('#cards .card').count()) === 10);
check('Boss card starts locked', await page.locator('.card-void').isDisabled());
check('Help lists all ten realms', (await page.locator('#realmList li').count()) === 10);

// Mouse: start from the menu
await page.click('#btnPlay');
await waitState('intro');
check('Start button begins realm 1', await rf(() => window.riftfall.game.scoreMult === 1));
const audioState = await rf(() => window.riftfall.audio.ctx?.state);
check('audio context is running after click', audioState === 'running', audioState);
await rf(() => window.riftfall.skipIntro());
await waitState('play');
await page.waitForTimeout(300);

// Keyboard controls
const piece = () => rf(() => { const p = window.riftfall.game.piece; return p ? { x: p.x, y: p.y, rot: p.rot, type: p.type } : null; });
let a = await piece();
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(60);
let b = await piece();
check('Left arrow moves left', b.x === a.x - 1, `${a.x} -> ${b.x}`);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(60);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(60);
let c = await piece();
check('Right arrow moves right', c.x === b.x + 2, `${b.x} -> ${c.x}`);

// Holding a direction auto-repeats up to the wall
await page.keyboard.down('ArrowLeft');
await page.waitForTimeout(600);
await page.keyboard.up('ArrowLeft');
const wall = await rf(() => Math.min(...window.riftfall.game.cellsOf().map((q) => q[0])));
check('Holding left slides to the wall', wall === 0, `leftmost x=${wall}`);

// Rotation needs a shape that visibly rotates
await rf(() => { const g = window.riftfall.game; g.piece = { type: 'T', rot: 0, x: 3, y: 15 }; });
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(40);
check('Up arrow rotates clockwise', (await piece()).rot === 1);
await page.keyboard.press('KeyZ');
await page.waitForTimeout(40);
check('Z rotates counter-clockwise', (await piece()).rot === 0);

// Soft drop
const y0 = (await piece()).y;
await page.keyboard.down('ArrowDown');
await page.waitForTimeout(160);
await page.keyboard.up('ArrowDown');
const y1 = (await piece()).y;
check('Down arrow soft-drops faster than gravity', y0 - y1 >= 2, `fell ${y0 - y1} rows in 160ms`);

// Hold and hard drop
await rf(() => { const g = window.riftfall.game; g.canHold = true; });
const before = await piece();
await page.keyboard.press('KeyC');
await page.waitForTimeout(40);
check('C holds the piece', (await rf(() => window.riftfall.game.holdType)) === before.type);
const pieces = await rf(() => window.riftfall.game.pieces);
await page.keyboard.press('Space');
await page.waitForTimeout(150);
check('Space hard-drops and locks', (await rf(() => window.riftfall.game.pieces)) === pieces + 1);

// Pause via keyboard, resume via mouse
await page.keyboard.press('Escape');
await page.waitForTimeout(80);
check('Esc pauses', (await rf(() => window.riftfall.state)) === 'pause' && await visible('pausePanel'));
const timeA = await rf(() => window.riftfall.game.time);
await page.waitForTimeout(350);
check('Game clock stops while paused', (await rf(() => window.riftfall.game.time)) === timeA);
await page.click('#btnResume');
await page.waitForTimeout(80);
check('Resume button unpauses', (await rf(() => window.riftfall.state)) === 'play');

// A key still works after resuming (focus must not trap Space on a hidden button)
const p2 = await rf(() => window.riftfall.game.pieces);
await page.keyboard.press('Space');
await page.waitForTimeout(120);
check('Space still drops after resume', (await rf(() => window.riftfall.game.pieces)) === p2 + 1);

// Mute
await page.keyboard.press('KeyM');
check('M mutes', await rf(() => window.riftfall.audio.muted));
await page.keyboard.press('KeyM');

// Audio is actually producing signal
await page.waitForTimeout(600);
const sig = await rf(() => { const l = window.riftfall.audio.levels(); return l.bass + l.mid + l.high; });
check('Reef music produces signal', sig > 0.01, sig.toFixed(3));

// Game over path, then retry
await rf(() => { const { game } = window.riftfall; game.addGarbage(23, 0); });
await waitState('over');
check('Overflow shows the game-over panel', await visible('overPanel'));
await page.screenshot({ path: resolve(outDir, 'e2e-gameover.png') });
await page.click('#btnRetry');
await waitState('intro');
check('Retry restarts the realm', await rf(() => window.riftfall.game.lines === 0 && !window.riftfall.game.over));
await rf(() => window.riftfall.skipIntro());
await waitState('play');

// Winning unlocks the next realm, and it survives a reload
await rf(() => {
  const { game } = window.riftfall;
  game.lines = 14;
  for (let x = 0; x < 9; x++) game.board[0][x] = { id: 70000 + x, type: 'T', flash: 0 };
  for (let y = 0; y < 24; y++) game.board[y][9] = null;
  game.piece = { type: 'I', rot: 1, x: 7, y: 12 };
});
await page.keyboard.press('Space');
await waitState('results');
await page.waitForTimeout(250);
check('Finishing the goal shows results', await visible('resultPanel'));
await page.click('#btnNext');
await waitState('intro');
check('Next realm loads The Hollow Grove', await rf(() => window.riftfall.stage.theme.key === 'grove'));
const sig2 = await page.evaluate(() => new Promise((res) => setTimeout(() => { const l = window.riftfall.audio.levels(); res(l.bass + l.mid + l.high); }, 1500)));
check('Grove music produces signal', sig2 > 0.01, sig2.toFixed(3));

// The new hazards reach the player through real input and the real renderer.
await rf(() => window.riftfall.skipIntro());
await waitState('play');
await page.waitForTimeout(200);
await rf(() => { const d = window.riftfall.director; d.hazard.timer = 0; });
await page.waitForTimeout(100);
await rf(() => { const d = window.riftfall.director; d.hazard.timer = 0; });
await page.waitForTimeout(150);
check('Vines land on the stack', await rf(() => window.riftfall.game.board.flat().some((c) => c?.garbage)));

await page.reload();
await page.waitForFunction(() => window.riftfall);
await page.waitForTimeout(500);
check('Progress survives a reload', !(await page.locator('.card-grove').isDisabled()));
check('Realm 3 stays locked', await page.locator('.card-dunes').isDisabled());

// Hovering a realm previews it
await page.hover('.card-grove');
await page.waitForFunction(() => window.riftfall.stage.theme.key === 'grove', null, { timeout: 4000 });
check('Hovering a realm card previews its theme', true);

// A mirrored control really does reverse the left and right keys.
await rf(() => window.riftfall.startLevel(6));
await page.waitForTimeout(1200);
await waitState('intro');
await rf(() => window.riftfall.skipIntro());
await waitState('play');
await page.waitForTimeout(200);
check('Realm 7 loads The Prism Caverns', await rf(() => window.riftfall.stage.theme.key === 'prism'));
await rf(() => { window.riftfall.director.mirror = true; const g = window.riftfall.game; g.piece = { type: 'T', rot: 0, x: 3, y: 15 }; });
const beforeMirror = (await piece()).x;
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(60);
check('Left arrow moves right while mirrored', (await piece()).x === beforeMirror + 1);
await rf(() => { window.riftfall.director.mirror = false; });

// A sandstorm hides the Next queue without stopping the game.
await rf(() => window.riftfall.startLevel(2));
await page.waitForTimeout(1200);
await waitState('intro');
await rf(() => window.riftfall.skipIntro());
await waitState('play');
await page.waitForTimeout(200);
await rf(() => { window.riftfall.director.hazard.timer = 0; });
await page.waitForTimeout(100);
await rf(() => { window.riftfall.director.hazard.timer = 0; });
await page.waitForTimeout(100);
check('Sandstorm hides the queue', await rf(() => window.riftfall.director.hideQueue === true));
check('Sandstorm shows its badge', await page.evaluate(() => document.getElementById('badge').textContent === 'SANDSTORM'));
await page.keyboard.press('Escape');
await page.waitForTimeout(80);
await page.click('#btnQuit');
await page.waitForTimeout(1200);

// Settings: unlock all realms
await page.click('#btnSettings');
await page.click('#btnUnlock');
await page.click('#btnSettingsBack');
await page.waitForTimeout(100);
check('Unlock all opens the boss', !(await page.locator('.card-void').isDisabled()));

// Boss: play to the end twice to prove the fight resets cleanly
for (let round = 1; round <= 2; round++) {
  if (round === 1) await page.click('.card-void');
  else await page.click('#btnWinAgain');
  if (round === 2) {
    await waitState('intro');
    await rf(() => window.riftfall.startLevel(window.riftfall.LEVELS.length - 1));
    await page.waitForTimeout(1200);
  }
  await waitState('intro');
  await rf(() => window.riftfall.skipIntro());
  await waitState('play');
  await page.waitForTimeout(200);
  const hp = await rf(() => window.riftfall.director.boss.hp);
  const open_ = await rf(() => window.riftfall.boss.group.visible);
  check(`Boss round ${round}: starts full and visible`, hp === 2100 && open_, `hp=${hp}`);
  // A real line clear damages it
  await rf(() => {
    const { game } = window.riftfall;
    for (let x = 0; x < 9; x++) game.board[0][x] = { id: 60000 + x, type: 'T', flash: 0 };
    for (let y = 0; y < 24; y++) game.board[y][9] = null;
    game.piece = { type: 'I', rot: 1, x: 7, y: 12 };
  });
  await page.keyboard.press('Space');
  await page.waitForTimeout(800);
  check(`Boss round ${round}: a line clear deals damage`, (await rf(() => window.riftfall.director.boss.hp)) === 2100 - 70);
  await page.screenshot({ path: resolve(outDir, `e2e-boss-${round}.png`) });
  await rf(() => window.riftfall.director.damage(99999));
  await page.waitForTimeout(100);
  await waitState('victory', 15000);
  check(`Boss round ${round}: defeat reaches victory`, await visible('winPanel'));
  if (round === 2) await page.screenshot({ path: resolve(outDir, 'e2e-victory.png') });
}

// A save from the five-realm release moves onto the new map with its scores intact.
await page.evaluate(() => {
  localStorage.removeItem('riftfall.save.v2');
  localStorage.setItem('riftfall.save.v1', JSON.stringify({ unlocked: 1, best: [1111, 2222, 0, 0, 0], runBest: 0, music: 0.5, sfx: 0.5 }));
});
await page.reload();
await page.waitForFunction(() => window.riftfall);
await page.waitForTimeout(400);
check('Old save: reached realm stays open', !(await page.locator('.card-forge').isDisabled()));
check('Old save: new realms before it open up', !(await page.locator('.card-dunes').isDisabled()));
check('Old save: later realms stay locked', await page.locator('.card-frost').isDisabled());
check('Old save: boss stays locked', await page.locator('.card-void').isDisabled());
check('Old save: scores follow their realms', (await page.locator('.card-reef .card-best').textContent()).includes('1,111')
  && (await page.locator('.card-forge .card-best').textContent()).includes('2,222'));

console.log(`\n${passed} passed, ${failed} failed`);
console.log(problems.length ? `Console problems:\n${[...new Set(problems)].join('\n')}` : 'No console errors or warnings.');
await ctx.close();
rmSync(profile, { recursive: true, force: true });
process.exit(failed || problems.length ? 1 : 0);
