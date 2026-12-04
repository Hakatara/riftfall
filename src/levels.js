// Level definitions plus the Director, which runs each level's goal, hazards and boss.
export const LEVELS = [
  {
    id: 1, key: 'reef', name: 'The Sunken Reef', goal: 15, g0: 0.9, g1: 1.5, scoreMult: 1,
    difficulty: 'Gentle',
    tagline: 'Warm currents. Slow water. Learn the rhythm of the deep.',
    hazardName: 'Calm waters', hazardInfo: 'No hazards. Clear 15 lines.',
    clearWord: 'TIDAL WAVE',
  },
  {
    id: 2, key: 'grove', name: 'The Hollow Grove', goal: 18, g0: 1.2, g1: 2.0, scoreMult: 2,
    difficulty: 'Easy',
    tagline: 'The old forest breathes. Something in it is still growing.',
    hazard: {
      type: 'vines', every: [16, 22], warn: 4, count: [2, 3], cutPerLine: 2,
      title: 'VINES CREEPING IN', weakened: 'VINES CUT BACK', unit: 'vine', verb: 'about to land',
    },
    hazardName: 'Creeping vines', hazardInfo: 'Vine blocks drop onto your stack. Clear a line during the warning to cut them back.',
    clearWord: 'OVERGROWTH',
  },
  {
    id: 3, key: 'dunes', name: 'The Glass Dunes', goal: 20, g0: 1.6, g1: 2.5, scoreMult: 3,
    difficulty: 'Warm',
    tagline: 'A sea of sand, melted to glass by a sun that never sets.',
    hazard: {
      type: 'sandstorm', every: [14, 20], warn: 2.2, duration: 7,
      title: 'SANDSTORM', hint: 'Your Next queue is about to vanish. Plan ahead!', badge: 'SANDSTORM',
    },
    hazardName: 'Sandstorms', hazardInfo: 'Storms bury your Next queue for a few seconds. Remember what was coming.',
    clearWord: 'GLASSFALL',
  },
  {
    id: 4, key: 'forge', name: 'The Ember Forge', goal: 20, g0: 1.9, g1: 3.0, scoreMult: 4,
    difficulty: 'Moderate',
    tagline: 'The mountain is awake. Lava pushes up from below.',
    hazard: {
      type: 'eruption', every: [15, 20], warn: 4, rows: [1, 2],
      title: 'ERUPTION INCOMING', weakened: 'ERUPTION WEAKENED', unit: 'row', verb: 'rising', flash: '#ff5a12',
    },
    hazardName: 'Eruptions', hazardInfo: 'Lava pushes rows up from below. Clear a line during the warning to block it.',
    clearWord: 'MOLTEN CORE',
  },
  {
    id: 5, key: 'frost', name: 'Frostbound Peaks', goal: 22, g0: 2.4, g1: 3.8, scoreMult: 5,
    difficulty: 'Tough',
    tagline: 'A killing wind crosses the glacier. Hold your line.',
    hazard: { type: 'gust', every: [8, 12], warn: 1.6, push: [1, 3] },
    hazardName: 'Gale winds', hazardInfo: 'Gusts shove the falling piece sideways. Watch the arrows.',
    clearWord: 'AVALANCHE',
  },
  {
    id: 6, key: 'storm', name: 'Stormcrown Isles', goal: 24, g0: 2.8, g1: 4.4, scoreMult: 6,
    difficulty: 'Hard',
    tagline: 'Islands adrift above the clouds, and a long way to fall.',
    hazard: {
      type: 'downdraft', every: [13, 18], warn: 1.8, duration: 6, gravity: 1.8,
      title: 'DOWNDRAFT', hint: 'Pieces are about to fall much faster.', badge: 'DOWNDRAFT',
    },
    hazardName: 'Downdrafts', hazardInfo: 'Falling air drags every piece down much faster for a few seconds.',
    clearWord: 'THUNDERCLAP',
  },
  {
    id: 7, key: 'prism', name: 'The Prism Caverns', goal: 25, g0: 3.2, g1: 5.0, scoreMult: 7,
    difficulty: 'Very hard',
    tagline: 'Every crystal holds a reflection. Some of them move first.',
    hazard: {
      type: 'mirror', every: [15, 21], warn: 2, duration: 5.5,
      title: 'REFLECTION SHIFT', hint: 'Left and right are about to swap!', badge: 'CONTROLS MIRRORED',
    },
    hazardName: 'Reflection shifts', hazardInfo: 'The crystals flip your world. Left and right swap while the shift lasts.',
    clearWord: 'REFRACTION',
  },
  {
    id: 8, key: 'neon', name: 'Neon Overdrive', goal: 28, g0: 3.8, g1: 6.4, scoreMult: 8,
    difficulty: 'Brutal',
    tagline: 'The city never sleeps. Until the grid goes down.',
    hazard: {
      type: 'blackout', every: [13, 18], warn: 1.6, duration: 5,
      title: 'GRID FAILURE', hint: 'Memorize your stack!',
    },
    hazardName: 'Grid failures', hazardInfo: 'Power cuts hide your stack and ghost piece. Keep placing from memory.',
    clearWord: 'OVERDRIVE',
  },
  {
    id: 9, key: 'crypt', name: 'The Bloodmoon Crypts', goal: 30, g0: 4.2, g1: 7.5, scoreMult: 9,
    difficulty: 'Merciless',
    tagline: 'The last gate before the rift. The dead do not stay down here.',
    // A mixed hazard takes turns between its entries, so the two threats keep alternating.
    hazard: {
      every: [13, 18],
      mix: [
        {
          type: 'eruption', warn: 3.4, rows: [1, 2],
          title: 'THE DEAD ARE RISING', weakened: 'THE DEAD FALTER', unit: 'row', verb: 'rising', flash: '#ff1f2e',
        },
        { type: 'blackout', warn: 1.6, duration: 4, title: 'ECLIPSE', hint: 'The moon is going dark. Memorize your stack!' },
      ],
    },
    hazardName: 'Rising dead, eclipses', hazardInfo: 'Rows claw up from below and eclipses hide your stack, one after the other.',
    clearWord: 'LAST RITES',
  },
  {
    id: 10, key: 'void', name: 'The Rift Warden', boss: true, hp: 2100, scoreMult: 10,
    difficulty: 'Boss',
    tagline: 'It swallowed nine realms. It is looking at you now.',
    hazardName: 'Boss battle', hazardInfo: 'Line clears damage the Warden. Clear during a charge to block or stagger its attack.',
    clearWord: 'RIFT BREAK',
  },
];

// Saves from the five-realm release stored progress by position in this older order.
const LEGACY_ORDER = ['reef', 'forge', 'frost', 'neon', 'void'];

// Moves a five-realm save onto the current level order, keeping each realm's score.
// The furthest realm the player reached stays open, along with everything before it.
export function migrateLegacySave(old, levels = LEVELS) {
  const indexOf = (key) => levels.findIndex((l) => l.key === key);
  const best = levels.map(() => 0);
  (old.best ?? []).forEach((score, i) => {
    const to = indexOf(LEGACY_ORDER[i]);
    if (to >= 0 && score) best[to] = score;
  });
  const reached = LEGACY_ORDER[Math.min(old.unlocked ?? 0, LEGACY_ORDER.length - 1)];
  return { ...old, best, unlocked: Math.max(0, indexOf(reached)) };
}

export const BOSS_DAMAGE = [0, 70, 160, 260, 420];
const PHASE_GRAVITY = [3.2, 4.6, 6.4];
const PHASE_COOLDOWN = [8.5, 7.5, 6.2];
const PHASE_ATTACKS = [
  ['barrage', 'shards', 'barrage', 'shards'],
  ['barrage', 'shards', 'surge', 'shroud'],
  ['barrage', 'mirror', 'roll', 'surge', 'shards', 'shroud'],
];
const BARRAGE_ROWS = [[1, 2], [2, 2], [2, 3]];
const SHARD_COUNT = [3, 4, 5];
const LAUNCH_LEAD = 0.45;

export const ATTACK_INFO = {
  barrage: { label: 'VOID BARRAGE', hint: 'Clear lines now to block the rows!', charge: 3.4 },
  shards: { label: 'RIFT SHARDS', hint: 'Shards are about to land on your stack.', charge: 2.2 },
  surge: { label: 'GRAVITY SURGE', hint: 'Pieces will fall much faster.', charge: 1.8, duration: 6 },
  shroud: { label: 'THE SHROUD', hint: 'Your stack is about to vanish.', charge: 1.8, duration: 5 },
  mirror: { label: 'MIRROR CURSE', hint: 'Left and right will swap!', charge: 1.8, duration: 5.5 },
  roll: { label: 'WORLD ROLL', hint: 'The well is going to turn.', charge: 1.8, duration: 6 },
};

// Hazards the player can cancel by clearing lines during the warning.
const BLOCKABLE = new Set(['eruption', 'vines']);

const randRange = (r, [a, b]) => a + r() * (b - a);
const randInt = (r, [a, b]) => a + Math.floor(r() * (b - a + 1));

export class Director {
  constructor(game, level, { random = Math.random, listener = null } = {}) {
    this.game = game;
    this.level = level;
    this.random = random;
    this.listener = listener;
    this.complete = false;
    this.running = false;
    this.blackout = false;
    this.mirror = false;
    this.hideQueue = false;
    this.roll = 0;
    this.gravityMul = 1;
    this.hazard = level.hazard ? { phase: 'idle', timer: randRange(random, level.hazard.every) * 0.7, data: null, cfg: null, bag: [] } : null;
    this.gustQueue = 0;
    this.gustTimer = 0;
    this.gustDir = 1;
    if (level.boss) {
      this.boss = {
        hp: level.hp, maxHp: level.hp, phase: 0, state: 'idle', timer: 5,
        attack: null, bag: [], last: null, surgeT: 0, shroudT: 0, mirrorT: 0, rollT: 0, parries: 0,
      };
    }
    game.on((e) => this.onGame(e));
    this.applyGravity();
  }

  emit(type, data = {}) { this.listener?.({ type, ...data }); }

  get progress() {
    if (this.boss) return 1 - this.boss.hp / this.boss.maxHp;
    return Math.min(1, this.game.lines / this.level.goal);
  }

  applyGravity() {
    const { game, level, boss } = this;
    if (boss) game.gravity = PHASE_GRAVITY[boss.phase] * this.gravityMul;
    else game.gravity = (level.g0 + (level.g1 - level.g0) * this.progress) * this.gravityMul;
  }

  onGame(e) {
    if (e.type === 'gameover') { this.clearHazardFlags(); return; }
    if (e.type !== 'clear' || this.complete) return;
    const { hazard, boss } = this;
    if (boss) { this.bossClear(e); return; }
    if (hazard?.phase === 'warn' && BLOCKABLE.has(hazard.cfg.type)) {
      const { cfg } = hazard;
      hazard.data.rows -= e.count * (cfg.cutPerLine ?? 1);
      if (hazard.data.rows <= 0) {
        hazard.phase = 'idle';
        hazard.timer = randRange(this.random, this.level.hazard.every);
        this.emit('hazardBlocked', { hazardType: cfg.type });
      } else this.emit('hazardReduced', { hazardType: cfg.type, rows: hazard.data.rows, cfg });
    }
    this.applyGravity();
    if (this.game.lines >= this.level.goal) this.finish();
  }

  clearHazardFlags() {
    this.blackout = false;
    this.mirror = false;
    this.hideQueue = false;
    this.roll = 0;
    this.gravityMul = 1;
  }

  finish() {
    if (this.complete) return;
    this.complete = true;
    this.clearHazardFlags();
    this.game.frozen = true;
    this.emit('levelComplete');
  }

  update(dt) {
    if (this.complete || this.game.over || !this.running) return;
    if (this.boss) this.updateBoss(dt);
    else if (this.hazard) this.updateHazard(dt);
    this.applyGravity();
  }

  // Picks the next hazard. A mixed level shuffles its entries so each one comes up in turn.
  nextHazard() {
    const h = this.hazard;
    const { mix } = this.level.hazard;
    if (!mix) return this.level.hazard;
    if (!h.bag.length) {
      h.bag = [...mix];
      for (let i = h.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [h.bag[i], h.bag[j]] = [h.bag[j], h.bag[i]];
      }
      if (h.bag[h.bag.length - 1] === h.cfg && h.bag.length > 1) {
        [h.bag[0], h.bag[h.bag.length - 1]] = [h.bag[h.bag.length - 1], h.bag[0]];
      }
    }
    return h.bag.pop();
  }

  setTimedHazard(cfg, on) {
    if (cfg.type === 'blackout') this.blackout = on;
    else if (cfg.type === 'sandstorm') this.hideQueue = on;
    else if (cfg.type === 'mirror') this.mirror = on;
    else if (cfg.type === 'downdraft') this.gravityMul = on ? cfg.gravity : 1;
  }

  updateHazard(dt) {
    const h = this.hazard;
    if (this.gustQueue > 0) {
      this.gustTimer -= dt;
      if (this.gustTimer <= 0) {
        this.game.shove(this.gustDir);
        this.gustQueue--;
        this.gustTimer = 0.11;
      }
    }
    h.timer -= dt;
    if (h.timer > 0) return;
    if (h.phase === 'idle') {
      const cfg = this.nextHazard();
      h.cfg = cfg;
      h.phase = 'warn';
      h.timer = cfg.warn;
      h.data = {};
      if (cfg.type === 'eruption') h.data.rows = randInt(this.random, cfg.rows);
      if (cfg.type === 'vines') h.data.rows = randInt(this.random, cfg.count);
      if (cfg.type === 'gust') {
        h.data.dir = this.random() < 0.5 ? -1 : 1;
        h.data.push = randInt(this.random, cfg.push);
      }
      this.emit('hazardWarn', { hazardType: cfg.type, time: cfg.warn, cfg, ...h.data });
    } else if (h.phase === 'warn') {
      const { cfg } = h;
      this.emit('hazardFire', { hazardType: cfg.type, cfg, ...h.data });
      if (cfg.type === 'eruption') {
        this.game.addGarbage(h.data.rows);
        this.toIdle();
      } else if (cfg.type === 'vines') {
        const cols = new Set();
        while (cols.size < h.data.rows) cols.add(Math.floor(this.random() * 10));
        this.game.dropShards([...cols]);
        this.toIdle();
      } else if (cfg.type === 'gust') {
        this.gustDir = h.data.dir;
        this.gustQueue = h.data.push;
        this.gustTimer = 0;
        this.toIdle();
      } else {
        this.setTimedHazard(cfg, true);
        h.phase = 'active';
        h.timer = cfg.duration;
      }
    } else if (h.phase === 'active') {
      this.setTimedHazard(h.cfg, false);
      this.emit('hazardEnd', { hazardType: h.cfg.type, cfg: h.cfg });
      this.toIdle();
    }
  }

  toIdle() {
    this.hazard.phase = 'idle';
    this.hazard.timer = randRange(this.random, this.level.hazard.every);
  }

  nextAttack() {
    const b = this.boss;
    if (!b.bag.length) {
      b.bag = [...PHASE_ATTACKS[b.phase]];
      for (let i = b.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [b.bag[i], b.bag[j]] = [b.bag[j], b.bag[i]];
      }
      if (b.bag[b.bag.length - 1] === b.last && b.bag.length > 1) {
        [b.bag[0], b.bag[b.bag.length - 1]] = [b.bag[b.bag.length - 1], b.bag[0]];
      }
    }
    return b.bag.pop();
  }

  updateBoss(dt) {
    const b = this.boss;
    if (b.state === 'dying') return;
    if (b.surgeT > 0) {
      b.surgeT -= dt;
      this.gravityMul = b.surgeT > 0 ? 1.9 : 1;
      if (b.surgeT <= 0) this.emit('bossEffectEnd', { effect: 'surge' });
    }
    if (b.shroudT > 0) {
      b.shroudT -= dt;
      this.blackout = b.shroudT > 0;
      if (b.shroudT <= 0) this.emit('bossEffectEnd', { effect: 'shroud' });
    }
    if (b.mirrorT > 0) {
      b.mirrorT -= dt;
      this.mirror = b.mirrorT > 0;
      if (b.mirrorT <= 0) this.emit('bossEffectEnd', { effect: 'mirror' });
    }
    if (b.rollT > 0) {
      b.rollT -= dt;
      if (b.rollT <= 0) { this.roll = 0; this.emit('bossEffectEnd', { effect: 'roll' }); }
    }
    b.timer -= dt;
    if (b.state === 'charging' && b.attack && !b.attack.launched && b.timer <= LAUNCH_LEAD) {
      b.attack.launched = true;
      this.emit('bossLaunch', { attack: b.attack.type, rows: b.attack.rows });
    }
    if (b.timer > 0) return;
    if (b.state === 'idle' || b.state === 'stunned') {
      const type = this.nextAttack();
      const info = ATTACK_INFO[type];
      b.last = type;
      b.state = 'charging';
      b.timer = info.charge;
      b.attack = { type, charge: info.charge };
      if (type === 'barrage') b.attack.rows = randInt(this.random, BARRAGE_ROWS[b.phase]);
      this.emit('bossCharge', { attack: type, time: info.charge, rows: b.attack.rows, label: info.label, hint: info.hint });
    } else if (b.state === 'charging') {
      this.fireAttack(b.attack);
      b.attack = null;
      b.state = 'idle';
      b.timer = PHASE_COOLDOWN[b.phase];
    }
  }

  fireAttack(a) {
    const b = this.boss;
    const { game } = this;
    this.emit('bossFire', { attack: a.type, rows: a.rows });
    if (a.type === 'barrage') game.addGarbage(a.rows);
    else if (a.type === 'shards') {
      const cols = new Set();
      while (cols.size < SHARD_COUNT[b.phase]) cols.add(Math.floor(this.random() * 10));
      game.dropShards([...cols]);
    } else if (a.type === 'surge') b.surgeT = ATTACK_INFO.surge.duration;
    else if (a.type === 'shroud') b.shroudT = ATTACK_INFO.shroud.duration;
    else if (a.type === 'mirror') b.mirrorT = ATTACK_INFO.mirror.duration;
    else if (a.type === 'roll') {
      b.rollT = ATTACK_INFO.roll.duration;
      this.roll = this.random() < 0.5 ? -1 : 1;
    }
  }

  damage(amount, data = {}) {
    const b = this.boss;
    if (b.state === 'dying') return;
    b.hp = Math.max(0, b.hp - amount);
    this.emit('bossHit', { amount, hp: b.hp, maxHp: b.maxHp, ...data });
    if (b.hp <= 0) {
      b.state = 'dying';
      b.attack = null;
      this.clearEffects();
      this.emit('bossDefeated');
      this.finish();
      return;
    }
    const frac = b.hp / b.maxHp;
    const target = frac <= 1 / 3 ? 2 : frac <= 2 / 3 ? 1 : 0;
    if (target > b.phase) {
      b.phase = target;
      b.state = 'stunned';
      b.timer = 3.5;
      b.attack = null;
      b.bag = [];
      this.clearEffects();
      const purged = this.game.purgeGarbage(2);
      this.emit('bossPhase', { phase: b.phase, purged });
    }
  }

  clearEffects() {
    const b = this.boss;
    b.surgeT = b.shroudT = b.mirrorT = b.rollT = 0;
    this.blackout = false;
    this.mirror = false;
    this.roll = 0;
    this.gravityMul = 1;
  }

  bossClear(e) {
    const b = this.boss;
    let amount = BOSS_DAMAGE[Math.min(e.count, 4)] + Math.max(0, e.combo) * 30;
    if (e.perfect) amount += 250;
    if (b.state === 'charging' && b.attack) {
      const a = b.attack;
      if (a.type === 'barrage') {
        a.rows -= e.count;
        if (a.rows <= 0) {
          b.parries++;
          amount += 80;
          b.attack = null;
          b.state = 'stunned';
          b.timer = 2.2;
          this.emit('bossParried');
        } else this.emit('bossBlocked', { rows: a.rows });
      } else if (e.count >= 3) {
        b.parries++;
        b.attack = null;
        b.state = 'stunned';
        b.timer = 2.2;
        this.emit('bossParried');
      }
    }
    this.damage(amount, { count: e.count, rows: e.rows, combo: e.combo });
  }
}
