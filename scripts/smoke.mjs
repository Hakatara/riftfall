// Drives the built game in Chrome: reports console/shader errors and saves screenshots.
// Usage: node scripts/smoke.mjs <outDir> [level indexes, e.g. 0,1,9; default all] [nomenu]
import { chromium } from 'playwright-core';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] ?? resolve(root, 'shots');
const levelArg = process.argv[3] && process.argv[3] !== 'all' ? process.argv[3] : null;
const wantMenu = process.argv[4] !== 'nomenu';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const problems = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) {
    const t = m.text();
    if (!/GPU stall|GL Driver Message|swiftshader/i.test(t)) problems.push(`[${m.type()}] ${t.slice(0, 1400)}`);
  }
});
page.on('pageerror', (e) => problems.push(`[pageerror] ${e.message}\n${(e.stack ?? '').slice(0, 800)}`));

await page.goto(`${pathToFileURL(resolve(root, 'Riftfall.html')).href}#debug`);
await page.waitForFunction(() => window.riftfall, null, { timeout: 30000 });
const gl = await page.evaluate(() => {
  const r = window.riftfall.stage.renderer;
  const g = r.getContext();
  const ext = g.getExtension('WEBGL_debug_renderer_info');
  return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log('GPU:', gl);
const levelCount = await page.evaluate(() => window.riftfall.LEVELS.length);
const levels = levelArg ? levelArg.split(',').filter(Boolean).map(Number) : Array.from({ length: levelCount }, (_, i) => i);
const num = (i) => String(i + 1).padStart(2, '0');

const shot = async (name) => { await page.screenshot({ path: resolve(outDir, `${name}.png`) }); console.log('shot', name); };
const fps = async (ms = 1500) => page.evaluate((dur) => new Promise((res) => {
  let n = 0; const t0 = performance.now();
  const f = () => { n++; if (performance.now() - t0 < dur) requestAnimationFrame(f); else res(Math.round((n * 1000) / (performance.now() - t0))); };
  requestAnimationFrame(f);
}), ms);

if (wantMenu) {
  await page.waitForTimeout(2500);
  await shot('00-menu');
  console.log('menu fps', await fps());
}

// Builds a tall messy stack with holes, so screenshots show a game in progress.
const seedStack = () => {
  const { game } = window.riftfall;
  const types = 'IJLOSTZ';
  for (let y = 0; y < 9; y++) {
    const hole = (y * 7 + 3) % 10;
    for (let x = 0; x < 10; x++) {
      if (x === hole || (y > 5 && (x + y) % 4 === 0)) continue;
      game.board[y][x] = { id: 90000 + y * 10 + x, type: types[(x * 3 + y) % 7], garbage: false, flash: 0 };
    }
  }
};
// Fills the listed rows except one column and drops an I piece in to clear them.
const forceClear = (n) => {
  const { game } = window.riftfall;
  const types = 'IJLOSTZ';
  for (let y = 0; y < n; y++) for (let x = 0; x < 10; x++) if (x !== 9) game.board[y][x] = game.board[y][x] ?? { id: 80000 + y * 10 + x, type: types[(x + y) % 7], garbage: false, flash: 0 };
  for (let y = 0; y < 24; y++) game.board[y][9] = null;
  game.piece = { type: 'I', rot: 1, x: 7, y: Math.max(game.piece?.y ?? 15, n + 2) };
  game.hardDrop();
};

for (const i of levels) {
  const info = await page.evaluate((l) => {
    const lv = window.riftfall.LEVELS[l];
    return { key: lv.key, boss: !!lv.boss, goal: lv.goal, hazards: lv.hazard ? (lv.hazard.mix ?? [lv.hazard]).length : 0 };
  }, i);
  const tag = `${num(i)}-${info.key}`;
  await page.evaluate((l) => window.riftfall.startLevel(l), i);
  await page.waitForTimeout(1900);
  await shot(`${tag}-a-intro`);
  await page.evaluate(() => window.riftfall.skipIntro());
  await page.waitForFunction(() => window.riftfall.state === 'play', null, { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.evaluate(seedStack);
  await page.waitForTimeout(900);
  await shot(`${tag}-b-play`);
  console.log(`level ${i + 1} (${info.key}) fps`, await fps());
  await page.evaluate(forceClear, 4);
  await page.waitForTimeout(140);
  await shot(`${tag}-c-clear`);
  await page.waitForTimeout(800);

  // Steps through every hazard this level can throw: warning, firing, then ending.
  for (let h = 0; h < info.hazards; h++) {
    await page.evaluate(() => { window.riftfall.director.hazard.timer = 0; });
    await page.waitForTimeout(800);
    await shot(`${tag}-d${h}-hazard-warn`);
    await page.evaluate(() => { window.riftfall.director.hazard.timer = 0; });
    await page.waitForTimeout(1100);
    await shot(`${tag}-e${h}-hazard-on`);
    const active = await page.evaluate(() => {
      const { director, game } = window.riftfall;
      for (let y = 10; y < 24; y++) game.board[y].fill(null);
      if (director.hazard.phase === 'active') director.hazard.timer = 0;
      return director.hazard.phase;
    });
    await page.waitForTimeout(active === 'active' ? 500 : 100);
  }

  if (info.boss) {
    await page.evaluate(() => { const b = window.riftfall.director.boss; b.timer = 0; b.bag = ['barrage']; });
    await page.waitForTimeout(1800);
    await shot(`${tag}-d-boss-charge`);
    await page.waitForTimeout(1900);
    await shot(`${tag}-e-boss-after`);
    await page.evaluate(() => window.riftfall.director.damage(760));
    await page.waitForTimeout(700);
    await shot(`${tag}-f-phase2`);
    await page.evaluate(() => { window.riftfall.game.purgeGarbage(10); });
    await page.waitForTimeout(3200);
    await page.evaluate(() => window.riftfall.director.damage(700));
    await page.waitForTimeout(600);
    await page.evaluate(() => { const b = window.riftfall.director.boss; b.state = 'charging'; b.timer = 0.01; b.attack = { type: 'roll', launched: true }; });
    await page.waitForTimeout(1800);
    await shot(`${tag}-g-phase3-roll`);
    await page.evaluate(() => window.riftfall.director.damage(5000));
    await page.waitForTimeout(2600);
    await shot(`${tag}-h-boss-dying`);
    await page.waitForTimeout(3300);
    await shot(`${tag}-i-boss-explode`);
    await page.waitForTimeout(3600);
    await shot(`${tag}-j-victory`);
    console.log('state after boss:', await page.evaluate(() => window.riftfall.state));
  } else {
    // Finish the level and check the results flow.
    await page.evaluate((goal) => { const { game } = window.riftfall; game.lines = goal - 1; game.board[0].fill(null); }, info.goal);
    await page.evaluate(forceClear, 1);
    await page.waitForTimeout(1000);
    await shot(`${tag}-f-restored`);
    await page.waitForFunction(() => window.riftfall.state === 'results', null, { timeout: 8000 });
    await page.waitForTimeout(350);
    await shot(`${tag}-g-results`);
    console.log('results ok');
  }
}

console.log(problems.length ? `\nPROBLEMS (${problems.length}):\n${[...new Set(problems)].join('\n---\n')}` : '\nNo console errors or warnings.');
await browser.close();
