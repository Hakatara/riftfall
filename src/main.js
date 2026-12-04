import * as THREE from 'three';
import { Game } from './core.js';
import { Director, LEVELS, BOSS_DAMAGE, migrateLegacySave } from './levels.js';
import { AudioEngine } from './audio.js';
import { Stage } from './stage.js';
import { BoardView, cellX, cellY } from './blocks.js';
import { BossView } from './boss.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { SHAPE } from './particles.js';

const SAVE_KEY = 'riftfall.save.v2';
const LEGACY_SAVE_KEY = 'riftfall.save.v1';
const DEFAULT_SAVE = { unlocked: 0, best: LEVELS.map(() => 0), runBest: 0, music: 0.7, sfx: 0.8, reduceMotion: false, lowQuality: false };

// The old save key is only read, never changed.
function loadSave() {
  try {
    const current = localStorage.getItem(SAVE_KEY);
    if (current) return { ...DEFAULT_SAVE, ...JSON.parse(current) };
    const legacy = localStorage.getItem(LEGACY_SAVE_KEY);
    if (legacy) return { ...DEFAULT_SAVE, ...migrateLegacySave(JSON.parse(legacy)) };
  } catch { /* unreadable save: start fresh */ }
  return { ...DEFAULT_SAVE };
}
const save = loadSave();
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };

const LINE_WORDS = { 2: 'DOUBLE', 3: 'TRIPLE' };
const TAUNTS = {
  start: ['YOU STACK SO NEATLY. LIKE A TOMB.', 'NINE REALMS FED ME. YOU ARE DESSERT.'],
  hit: ['A SCRATCH.', 'INTERESTING.', 'AGAIN, THEN.', 'YOU MISTAKE ORDER FOR POWER.'],
  parry: ['...YOU READ ME.', 'CLEVER LITTLE BUILDER.'],
  phase1: ['ENOUGH. SEE WHAT I AM.'],
  phase2: ['I WILL UNMAKE YOUR LEFT AND RIGHT.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

let state = 'menu';
let stateT = 0;
let levelIndex = 0;
let level = LEVELS[0];
let game = null;
let director = null;
let boss = null;
let runScore = 0;
let runTime = 0;
let runParries = 0;
let countdownStep = 0;
let slowT = 0;
let slowScale = 1;
let hoverTimer = 0;
let hardThisLock = false;
let lastTheme = null;
let lastIntensity = -1;
let levelBonus = 0;

const audio = new AudioEngine();
audio.musicVol = save.music;
audio.sfxVol = save.sfx;

let stage; let board; let ui; let input;

function setState(s) {
  state = s;
  stateT = 0;
  document.body.dataset.state = s;
}

function slowmo(scale, dur) {
  slowScale = scale;
  slowT = dur;
}

function getBoss() {
  if (!boss) boss = new BossView(stage, stage.getTheme('void'));
  return boss;
}

function showTheme(key) {
  stage.setTheme(key);
  if (key === 'void') {
    const b = getBoss();
    b.reset();
    b.awaken();
  } else if (boss) boss.hide();
  lastTheme = key;
}

function previewTheme(i, withAudio = true) {
  const key = LEVELS[i].key;
  if (key === lastTheme) return;
  stage.transition(() => {
    showTheme(key);
    if (withAudio && audio.ctx) audio.setTheme(key);
  });
}

function toMenu() {
  ui.hideAll();
  ui.setHud(false);
  ui.refreshCards(save);
  ui.show('menu');
  ui.hideIntro();
  stage.desatTarget = 0;
  stage.dangerTarget = 0;
  setState('menu');
  stage.setCameraMode('menu');
  game = null;
  director = null;
  board.setMenu();
  stage.transition(() => {
    showTheme(LEVELS[Math.min(save.unlocked, LEVELS.length - 1)].key);
    if (audio.ctx) audio.setTheme(lastTheme);
  });
}

function startLevel(i, { fresh = true } = {}) {
  audio.init();
  audio.sfx('whoosh');
  ui.hideAll();
  ui.setHud(false);
  ui.hideIntro();
  setState('loading');
  if (fresh) { runScore = 0; runTime = 0; runParries = 0; }
  const startScore = runScore;
  stage.transition(() => {
    levelIndex = i;
    level = LEVELS[i];
    showTheme(level.key);
    stage.theme.onShow?.();
    audio.setTheme(level.key);
    audio.pauseDuck(false);
    game = new Game({ scoreMult: level.scoreMult, startScore });
    director = new Director(game, level, { listener: onEvent });
    game.on(onEvent);
    board.bind(game, director);
    stage.desatTarget = 0;
    stage.dangerTarget = 0;
    stage.setCameraMode('intro', level.boss ? 4.4 : 3.2);
    ui.setupHud(level, i, LEVELS.length);
    ui.setHud(true);
    ui.intro(level, i);
    if (level.boss) {
      const b = getBoss();
      b.reset();
      b.onExplode = onBossExplode;
      b.onDeathBlast = () => { stage.addTrauma(0.2); };
      ui.bossPhase(0);
      ui.bossHp(level.hp, level.hp);
      setTimeout(() => {
        b.awaken();
        audio.sfx('bossRoar');
        stage.addTrauma(0.6);
        stage.flash('#7a3cff', 0.12);
        ui.taunt(pick(TAUNTS.start));
      }, 1000);
    }
    setState('intro');
  });
}

function beginCountdown() {
  setState('countdown');
  countdownStep = 0;
  stage.setCameraMode('play');
}

function onEvent(e) {
  board.onEvent(e);
  stage.theme?.on?.(e);
  switch (e.type) {
    case 'move': audio.sfx('move'); break;
    case 'rotate': audio.sfx('rotate'); break;
    case 'hold': audio.sfx('hold'); break;
    case 'harddrop': audio.sfx('hard'); hardThisLock = true; break;
    case 'lock':
      if (!hardThisLock) audio.sfx('lock');
      hardThisLock = false;
      break;
    case 'clear': onClear(e); break;
    case 'garbage': audio.sfx('garbageHit'); break;
    case 'shards': audio.sfx('impact'); stage.addTrauma(0.26); stage.kick(0, -6, 0); break;
    case 'purge': audio.sfx('blocked'); calloutCenter('PURGED', 'good'); break;
    case 'gameover': onGameOver(); break;
    case 'hazardWarn': onHazardWarn(e); break;
    case 'hazardFire': onHazardFire(e); break;
    case 'hazardEnd':
      ui.setBadge('');
      audio.sfx(e.hazardType === 'blackout' || e.hazardType === 'mirror' ? 'powerUp' : 'gustSoft');
      break;
    case 'hazardBlocked':
      ui.clearWarn();
      audio.sfx('blocked');
      calloutCenter('BLOCKED!', 'good');
      board.ring(0, 0, new THREE.Color(1, 1, 1), 12, 0.6);
      break;
    case 'hazardReduced':
      ui.warn(e.cfg.weakened, `Only ${e.rows} ${e.cfg.unit}${e.rows > 1 ? 's' : ''} left. Clear again!`, Math.max(0.5, director.hazard.timer), 'danger');
      audio.sfx('blocked');
      break;
    case 'levelComplete': onLevelComplete(); break;
    case 'bossCharge': onBossCharge(e); break;
    case 'bossLaunch': onBossLaunch(e); break;
    case 'bossFire': onBossFire(e); break;
    case 'bossHit': onBossHit(e); break;
    case 'bossPhase': onBossPhase(e); break;
    case 'bossParried':
      runParries++;
      ui.clearWarn();
      boss.charging(false);
      audio.sfx('blocked');
      calloutCenter('PARRIED!', 'good big');
      ui.taunt(pick(TAUNTS.parry));
      stage.flash('#ffffff', 0.1);
      break;
    case 'bossBlocked':
      ui.warn('VOID BARRAGE WEAKENED', `Only ${e.rows} row${e.rows > 1 ? 's' : ''} left. Clear again!`, Math.max(0.4, director.boss.timer), 'danger');
      audio.sfx('blocked');
      break;
    case 'bossEffectEnd':
      ui.setBadge('');
      if (e.effect === 'shroud' || e.effect === 'mirror') audio.sfx('powerUp');
      break;
    case 'bossDefeated': onBossDefeated(); break;
    default:
  }
}

function calloutCenter(text, cls = '', wy = 1) {
  const p = stage.project(0, wy, 1);
  ui.callout(text, p.px, p.py, cls);
}

function onClear(e) {
  audio.sfx('clear', e.count);
  const avg = e.rows.reduce((a, b) => a + b, 0) / e.rows.length;
  const p = stage.project(0, cellY(avg), 1);
  ui.callout(`+${e.points.toLocaleString('en-US')}`, p.px + 150, p.py, 'points');
  if (e.count >= 4) {
    ui.callout(`${level.clearWord}!`, p.px, p.py - 40, 'big');
    slowmo(0.22, 0.42);
  } else if (e.count >= 2) {
    ui.callout(LINE_WORDS[e.count], p.px, p.py - 26, 'mid');
    slowmo(0.45, 0.12);
  }
  if (e.chained) ui.callout('CHAIN!', p.px, p.py + 34, 'mid');
  if (e.combo >= 1) ui.callout(`COMBO x${e.combo + 1}`, p.px - 150, p.py, 'combo');
  if (e.perfect) ui.callout('PERFECT CLEAR!', p.px, p.py - 90, 'big');
}

function onHazardWarn(e) {
  audio.sfx('warn');
  const { cfg } = e;
  if (e.hazardType === 'eruption' || e.hazardType === 'vines') {
    ui.warn(cfg.title, `${e.rows} ${cfg.unit}${e.rows > 1 ? 's' : ''} ${cfg.verb}. Clear a line to block!`, e.time, 'danger');
    audio.sfx(e.hazardType === 'vines' ? 'vine' : 'rumble');
  } else if (e.hazardType === 'gust') {
    ui.warn(`GALE ${e.dir < 0 ? 'FROM THE EAST' : 'FROM THE WEST'}`, `Your piece will slide ${e.push} ${e.dir < 0 ? 'left' : 'right'}.`, e.time, 'cool');
    board.gustWarning(e.dir, true);
    audio.sfx('gustSoft');
  } else if (e.hazardType === 'blackout') {
    ui.warn(cfg.title, cfg.hint, e.time, 'danger');
  } else {
    ui.warn(cfg.title, cfg.hint, e.time, e.hazardType === 'mirror' ? 'danger' : 'cool');
    audio.sfx('gustSoft');
  }
}

function onHazardFire(e) {
  if (e.cfg.badge) ui.setBadge(e.cfg.badge);
  if (e.hazardType === 'eruption') {
    audio.sfx('eruption');
    stage.flash(e.cfg.flash, 0.2);
    stage.shock(0, -10, 0, 0.05, 0.8);
  } else if (e.hazardType === 'gust') {
    board.gustWarning(e.dir, false);
    audio.sfx('gust');
    stage.kick(e.dir * 10, 0, 0);
    stage.addTrauma(0.1);
    calloutCenter(e.dir < 0 ? 'GUST!' : 'GUST!', 'cool', 5);
  } else if (e.hazardType === 'blackout') {
    audio.sfx('powerDown');
  } else if (e.hazardType === 'sandstorm') {
    audio.sfx('gust');
    stage.addTrauma(0.12);
  } else if (e.hazardType === 'downdraft') {
    audio.sfx('whoosh');
    stage.kick(0, -9, 0);
    stage.addTrauma(0.15);
  } else if (e.hazardType === 'mirror') {
    audio.sfx('mirror');
    stage.glitch(0.7);
    stage.flash('#ff7ae0', 0.1);
  }
}

function eyePoint() {
  const b = boss;
  return new THREE.Vector3(b.position.x, b.position.y, b.position.z + b.radius);
}

function onBossCharge(e) {
  boss.charging(true);
  audio.sfx('bossCharge', e.time);
  const rows = e.rows ? `${e.rows} row${e.rows > 1 ? 's' : ''}: ` : '';
  ui.warn(e.label, `${rows}${e.hint}`, e.time, 'danger');
  stage.glitch(0.25);
}

// Fires just before the attack lands, so the bolt arrives as the effect hits.
function onBossLaunch(e) {
  audio.sfx('bossFire');
  boss.charging(false);
  const hot = boss.u.uHot.value;
  if (e.attack === 'barrage') {
    boss.fireAt(0, -10, hot, null, 3 + (e.rows ?? 1) * 2);
  } else if (e.attack === 'shards') {
    boss.fireAt(0, 10.5, hot, null, 6);
  } else {
    boss.fireAt(0, 2, hot, null, 3);
  }
  stage.theme.zap?.(eyePoint(), new THREE.Vector3(0, 0, 0), hot);
}

function onBossFire(e) {
  stage.addTrauma(0.26);
  const labels = {
    surge: ['GRAVITY SURGE', 'surge'],
    shroud: ['SHROUDED', 'shroud'],
    mirror: ['CONTROLS MIRRORED', 'mirror'],
    roll: ['WORLD ROLL', 'roll'],
  }[e.attack];
  if (labels) {
    ui.setBadge(labels[0]);
    if (e.attack === 'shroud') audio.sfx('powerDown');
    if (e.attack === 'mirror') { stage.glitch(0.7); stage.flash('#ff2d7a', 0.1); }
    if (e.attack === 'roll') audio.sfx('whoosh');
  }
}

function onBossHit(e) {
  boss.setHp(e.hp / e.maxHp);
  ui.bossHp(e.hp, e.maxHp);
  const big = (e.count ?? 0) >= 3;
  const avg = e.rows ? e.rows.reduce((a, b) => a + b, 0) / e.rows.length : 10;
  const land = () => {
    boss.takeHit(big);
    audio.sfx('bossHurt', big);
    stage.addTrauma(big ? 0.28 : 0.1);
    const p = stage.project(boss.position.x + (Math.random() - 0.5) * 18, boss.position.y + 10, boss.position.z + 16);
    ui.callout(`-${e.amount}`, p.px, p.py, big ? 'dmg big' : 'dmg');
    if (big || Math.random() < 0.3) ui.taunt(pick(TAUNTS.hit));
  };
  if (e.count) boss.hitFrom(0, cellY(avg), e.count, land);
  else land();
}

function onBossPhase(e) {
  boss.setPhase(e.phase);
  ui.bossPhase(e.phase);
  ui.clearWarn();
  ui.setBadge('');
  audio.setPhase(e.phase);
  audio.sfx('bossPhase');
  audio.sfx('bossRoar');
  stage.addTrauma(0.8);
  stage.flash('#ff2d7a', 0.3);
  stage.shock(0, 3, -30, 0.09, 1.1);
  stage.glitch(1);
  slowmo(0.3, 0.9);
  ui.taunt(TAUNTS[`phase${e.phase}`][0]);
  calloutCenter(e.phase === 1 ? 'IT IS ENRAGED' : 'FINAL FORM', 'big danger', 5);
}

function onBossDefeated() {
  ui.clearWarn();
  ui.setBadge('');
  boss.die();
  audio.stopMusic(1);
  audio.sfx('bossDeath');
  ui.taunt('THE RIFT... CLOSES...');
  stage.setCameraMode('play');
  slowmo(0.35, 2.2);
}

function onBossExplode() {
  const c = boss.position;
  const colors = [new THREE.Color(4, 3.4, 4), new THREE.Color(1, 2.2, 4), new THREE.Color(4, 1, 3), new THREE.Color(4, 3, 1)];
  for (let i = 0; i < 700; i++) {
    const a = Math.random() * 6.28; const b = (Math.random() - 0.5) * 3.14;
    const sp = 12 + Math.random() * 70;
    stage.particles.emit({
      x: c.x, y: c.y, z: c.z,
      vx: Math.cos(a) * Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: Math.sin(a) * Math.cos(b) * sp,
      drag: 0.8, life: 1.6 + Math.random() * 2, size: 1 + Math.random() * 3,
      color: colors[i % 4], shape: i % 3 === 0 ? SHAPE.SHARD : SHAPE.GLOW,
    });
  }
  stage.flash('#ffffff', 0.4);
  stage.shock(c.x, c.y, c.z, 0.12, 1.4);
  stage.addTrauma(1);
  stage.aberr(0.03);
  stage.bloom.strength = 1.8;
  board.burstAll();
  audio.sfx('win');
  setTimeout(showVictory, 2600);
}

function endHazards() {
  board.gustWarning(1, false);
  stage.theme?.on?.({ type: 'hazardBlocked' });
  stage.theme?.on?.({ type: 'hazardEnd' });
}

function onLevelComplete() {
  ui.clearWarn();
  ui.setBadge('');
  stage.dangerTarget = 0;
  endHazards();
  if (level.boss) { setState('bossDeath'); return; }
  setState('outro');
  levelBonus = 1000 * level.id + Math.max(0, 180 - Math.floor(game.time)) * 5 * level.id;
  slowmo(0.4, 0.8);
  audio.sfx('win');
  audio.stopMusic(1.2);
  setTimeout(() => {
    if (state !== 'outro') return;
    board.burstAll();
    stage.shock(0, 0, 0, 0.09, 1);
    stage.flash(board.accent, 0.22);
    stage.addTrauma(0.5);
    stage.bloom.strength = (stage.baseBloom ?? 0.6) * 2.4;
    calloutCenter('REALM RESTORED', 'big', 2);
  }, 500);
}

function onGameOver() {
  setState('dead');
  ui.clearWarn();
  ui.setBadge('');
  endHazards();
  board.startDeath();
  stage.desatTarget = 0.85;
  stage.dangerTarget = 0;
  stage.addTrauma(0.55);
  audio.stopMusic(0.4);
  audio.sfx('gameover');
}

function showResults() {
  game.score += levelBonus;
  const isBest = game.score > (save.best[levelIndex] ?? 0);
  if (isBest) save.best[levelIndex] = game.score;
  save.unlocked = Math.max(save.unlocked, levelIndex + 1);
  persist();
  runScore = game.score;
  runTime += game.time;
  setState('results');
  ui.setHud(false);
  ui.results(level, {
    score: game.score, bonus: levelBonus, lines: game.lines, time: game.time, combo: Math.max(0, game.maxCombo),
    quads: game.quads, isBest, best: save.best[levelIndex],
  }, levelIndex < LEVELS.length - 1);
}

function showVictory() {
  if (state !== 'bossDeath') return;
  game.score += 25000;
  const isBest = game.score > save.runBest;
  if (isBest) save.runBest = game.score;
  if (game.score > (save.best[levelIndex] ?? 0)) save.best[levelIndex] = game.score;
  save.unlocked = LEVELS.length - 1;
  persist();
  runTime += game.time;
  setState('victory');
  board.setMenu();
  ui.setHud(false);
  ui.victory({ score: game.score, time: runTime, parries: runParries, isBest, best: save.runBest });
  audio.setTheme('menu');
}

function togglePause() {
  if (state === 'play' || state === 'countdown') {
    pauseState = state;
    setState('pause');
    ui.show('pausePanel');
    audio.sfx('pause');
    audio.pauseDuck(true);
    document.getElementById('btnResume').focus();
  } else if (state === 'pause') resume();
}
let pauseState = 'play';

function resume() {
  ui.hide('pausePanel');
  ui.hide('settingsPanel');
  audio.pauseDuck(false);
  document.activeElement?.blur?.();
  setState(pauseState);
}

function onAction(act) {
  if (act === 'mute') { toggleMute(); return; }
  if (act === 'pause') { togglePause(); return; }
  if (state !== 'play' || !game) return;
  switch (act) {
    case 'cw': game.rotate(1); break;
    case 'ccw': game.rotate(-1); break;
    case 'hard': game.hardDrop(); break;
    case 'hold': game.hold(); break;
    default:
  }
}

function toggleMute() {
  audio.setMuted(!audio.muted);
  ui.setMuteLabel(audio.muted);
}

function victoryFireworks(dt) {
  if (Math.random() < dt * 2.4) {
    const x = (Math.random() - 0.5) * 50; const y = (Math.random() - 0.1) * 24; const z = -14 - Math.random() * 24;
    const c = new THREE.Color().setHSL(Math.random(), 0.9, 0.62).multiplyScalar(3);
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * 6.28; const b = (Math.random() - 0.5) * 3.14; const sp = 4 + Math.random() * 12;
      stage.particles.emit({
        x, y, z, vx: Math.cos(a) * Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: Math.sin(a) * Math.cos(b) * sp,
        g: 6, drag: 0.9, life: 1.1 + Math.random() * 0.9, size: 0.45 + Math.random() * 0.45, color: c, shape: SHAPE.GLOW,
      });
    }
  }
}

function update(rawDt) {
  stateT += rawDt;
  if (slowT > 0) slowT -= rawDt;
  const dt = rawDt * (slowT > 0 ? slowScale : 1);
  const lv = audio.levels();
  stage.themeCtx = { bass: lv.bass, mid: lv.mid, high: lv.high, bins: lv.bins, beat: audio.beatPos() };

  switch (state) {
    case 'intro':
      if (stateT > (level.boss ? 4.2 : 3)) beginCountdown();
      break;
    case 'countdown': {
      const step = Math.floor(stateT / 0.55);
      if (step >= countdownStep && countdownStep <= 3) {
        if (countdownStep === 0) ui.hideIntro();
        const labels = ['3', '2', '1', 'GO'];
        ui.count(labels[countdownStep]);
        audio.sfx('count', 3 - countdownStep);
        if (countdownStep === 3) {
          game.start();
          director.running = true;
          setState('play');
        }
        countdownStep++;
      }
      break;
    }
    case 'play':
      input.update(rawDt, game, director.mirror);
      game.update(dt);
      director.update(dt);
      break;
    case 'outro':
      if (stateT > 2.6) showResults();
      break;
    case 'dead':
      if (stateT > 2) {
        setState('over');
        ui.setHud(false);
        ui.gameOver(level, { score: game.score, lines: game.lines, bossFrac: director.boss ? director.boss.hp / director.boss.maxHp : 0 });
        const isBest = game.score > (save.best[levelIndex] ?? 0);
        if (isBest) { save.best[levelIndex] = game.score; persist(); }
      }
      break;
    case 'victory':
      victoryFireworks(dt);
      break;
    default:
  }

  if (state !== 'pause') {
    stage.update(dt);
    board.update(dt, stage.time);
    if (boss) {
      let focus = null;
      if (game?.piece) focus = { x: cellX(game.piece.x + 1), y: cellY(game.piece.y + 1) };
      boss.update(dt, stage.time, focus);
    }
  }
  if (game && director && ['play', 'countdown', 'intro', 'outro', 'dead', 'bossDeath'].includes(state)) {
    ui.updateHud(game, level, director, rawDt);
    const intensity = director.boss ? 0.5 + director.boss.phase * 0.25 : Math.max(board.danger ?? 0, director.progress * 0.55);
    if (Math.abs(intensity - lastIntensity) > 0.03) {
      lastIntensity = intensity;
      audio.setIntensity(intensity);
    }
  }
}

function boot() {
  const canvas = document.getElementById('scene');
  try {
    stage = new Stage(canvas, audio);
  } catch (err) {
    document.getElementById('fatal').textContent = 'Riftfall needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.';
    document.getElementById('fatal').classList.add('open');
    console.error(err);
    return;
  }
  board = new BoardView(stage);
  stage.settings.reduceMotion = save.reduceMotion;
  if (save.lowQuality) stage.setLowQuality(true);

  ui = new UI({
    onClick: () => { audio.init(); audio.sfx('click'); },
    onSelectLevel: (i) => {
      clearTimeout(hoverTimer);
      audio.init();
      audio.sfx('click');
      startLevel(i);
    },
    onHoverLevel: (i) => {
      if (state !== 'menu' || i > save.unlocked) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(() => {
        if (state === 'menu') { audio.sfx('hover'); previewTheme(i); }
      }, 320);
    },
    onPlay: () => { clearTimeout(hoverTimer); startLevel(save.unlocked >= LEVELS.length ? 0 : Math.min(save.unlocked, LEVELS.length - 1)); },
    onResume: resume,
    onRestart: () => { ui.hideAll(); audio.pauseDuck(false); startLevel(levelIndex, { fresh: true }); },
    onQuit: () => { audio.pauseDuck(false); toMenu(); },
    onNext: () => startLevel(levelIndex + 1, { fresh: false }),
    onPlayAgain: () => startLevel(0),
    onUnlockAll: () => {
      save.unlocked = LEVELS.length - 1;
      persist();
      ui.refreshCards(save);
    },
    onToggleMute: toggleMute,
    onMusicVol: (v) => { save.music = v; audio.setMusicVol(v); persist(); },
    onSfxVol: (v) => { save.sfx = v; audio.setSfxVol(v); persist(); },
    onReduceMotion: (v) => { save.reduceMotion = v; stage.settings.reduceMotion = v; persist(); },
    onLowQuality: (v) => { save.lowQuality = v; stage.setLowQuality(v); persist(); },
  });
  ui.loadSettings(save);
  ui.refreshCards(save);
  ui.setMuteLabel(false);

  input = new Input({ onAction, isPlaying: () => state === 'play' });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play') togglePause();
  });
  window.addEventListener('blur', () => { if (state === 'play') togglePause(); });

  showTheme(LEVELS[Math.min(save.unlocked, LEVELS.length - 1)].key);
  board.setMenu();
  setState('menu');
  ui.show('menu');
  document.body.classList.add('ready');
  window.addEventListener('pointerdown', () => {
    if (audio.ctx) return;
    audio.init();
    if (state === 'menu') audio.setTheme(lastTheme);
  }, { once: false });
  window.addEventListener('keydown', () => {
    if (audio.ctx) return;
    audio.init();
    if (state === 'menu') audio.setTheme(lastTheme);
  });

  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    stage.render();
  };
  requestAnimationFrame(frame);

  if (location.hash.includes('debug')) {
    window.riftfall = {
      get state() { return state; },
      get game() { return game; },
      get director() { return director; },
      get boss() { return boss; },
      stage,
      board,
      audio,
      LEVELS,
      BOSS_DAMAGE,
      startLevel,
      previewTheme,
      skipIntro() { stateT = 99; },
      manualTick(dt) { update(dt); stage.render(); },
    };
  }
}

boot();
