// Riftfall core rules. No rendering or DOM in this file, so it can run under Node for tests.
export const COLS = 10;
export const VISIBLE_ROWS = 20;
export const TOTAL_ROWS = 24;
export const TOPOUT_ROW = 22;
export const LOCK_DELAY = 0.5;
export const MAX_LOCK_RESETS = 14;
export const CLEAR_DELAY = 0.3;
export const SPAWN_DELAY = 0.04;
export const SOFT_DROP_SPEED = 26;

const SHAPES = {
  I: { n: 4, c: [[0, 2], [1, 2], [2, 2], [3, 2]], spawnY: 17 },
  J: { n: 3, c: [[0, 2], [0, 1], [1, 1], [2, 1]], spawnY: 18 },
  L: { n: 3, c: [[2, 2], [0, 1], [1, 1], [2, 1]], spawnY: 18 },
  O: { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]], spawnY: 19 },
  S: { n: 3, c: [[1, 2], [2, 2], [0, 1], [1, 1]], spawnY: 18 },
  T: { n: 3, c: [[1, 2], [0, 1], [1, 1], [2, 1]], spawnY: 18 },
  Z: { n: 3, c: [[0, 2], [1, 2], [1, 1], [2, 1]], spawnY: 18 },
};
export const TYPES = Object.keys(SHAPES);

// Rotation table: ROT[type][rotation] = list of [x, y], y pointing up.
const ROT = {};
for (const t of TYPES) {
  const { n, c } = SHAPES[t];
  ROT[t] = [c];
  for (let r = 1; r < 4; r++) ROT[t].push(ROT[t][r - 1].map(([x, y]) => [y, n - 1 - x]));
}
export const shapeCells = (type, rot = 0) => ROT[type][rot];
export const shapeSize = (type) => SHAPES[type].n;

const KICKS = {
  '0>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '1>0': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '1>2': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '2>1': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '2>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  '3>2': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '3>0': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '0>3': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICKS_I = {
  '0>1': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '1>0': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '1>2': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  '2>1': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '2>3': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '3>2': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '3>0': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '0>3': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

const LINE_SCORE = [0, 100, 300, 500, 800];
let nextCellId = 1;

export class Game {
  constructor({ scoreMult = 1, random = Math.random, startScore = 0, listener = null } = {}) {
    this.random = random;
    this.scoreMult = scoreMult;
    this.listeners = listener ? [listener] : [];
    this.board = Array.from({ length: TOTAL_ROWS }, () => new Array(COLS).fill(null));
    this.queue = [];
    this.bag = [];
    this.piece = null;
    this.holdType = null;
    this.canHold = true;
    this.gravity = 1;
    this.fall = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lowestY = Infinity;
    this.softDrop = false;
    this.spawnTimer = 0;
    this.combo = -1;
    this.chain = false;
    this.score = startScore;
    this.lines = 0;
    this.pieces = 0;
    this.quads = 0;
    this.maxCombo = 0;
    this.time = 0;
    this.over = false;
    this.frozen = false;
    this.refill();
  }

  on(fn) { this.listeners.push(fn); }
  emit(type, data = {}) { for (const fn of this.listeners) fn({ type, ...data }); }

  refill() {
    while (this.queue.length < 7) {
      if (!this.bag.length) {
        this.bag = [...TYPES];
        for (let i = this.bag.length - 1; i > 0; i--) {
          const j = Math.floor(this.random() * (i + 1));
          [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
        }
      }
      this.queue.push(this.bag.pop());
    }
  }

  start() { this.spawn(); }

  occupied(x, y) {
    if (x < 0 || x >= COLS || y < 0) return true;
    return y < TOTAL_ROWS && this.board[y][x] !== null;
  }

  fits(type, rot, px, py) {
    for (const [cx, cy] of ROT[type][rot]) if (this.occupied(px + cx, py + cy)) return false;
    return true;
  }

  cellsOf(p = this.piece) { return ROT[p.type][p.rot].map(([x, y]) => [p.x + x, p.y + y]); }

  spawn(forcedType = null) {
    const type = forcedType ?? this.queue.shift();
    if (!forcedType) this.refill();
    const { n, spawnY } = SHAPES[type];
    const x = Math.floor((COLS - n) / 2);
    let y = spawnY;
    let tries = 0;
    while (!this.fits(type, 0, x, y) && tries < 3) { y++; tries++; }
    if (!this.fits(type, 0, x, y)) {
      this.piece = null;
      this.gameOver('blocked');
      return;
    }
    this.piece = { type, rot: 0, x, y };
    this.fall = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lowestY = y;
    this.emit('spawn', { pieceType: type });
  }

  gameOver(reason) {
    if (this.over) return;
    this.over = true;
    this.emit('gameover', { reason });
  }

  grounded() { return !!this.piece && !this.fits(this.piece.type, this.piece.rot, this.piece.x, this.piece.y - 1); }

  touchLock() {
    if (this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimer = 0;
      if (this.grounded()) this.lockResets++;
    }
  }

  move(dx) {
    const p = this.piece;
    if (!p || this.over || this.frozen) return false;
    if (!this.fits(p.type, p.rot, p.x + dx, p.y)) return false;
    p.x += dx;
    this.touchLock();
    this.emit('move', { dx });
    return true;
  }

  shove(dx) {
    const p = this.piece;
    if (!p || this.over) return false;
    if (!this.fits(p.type, p.rot, p.x + dx, p.y)) return false;
    p.x += dx;
    this.emit('shove', { dx });
    return true;
  }

  rotate(dir) {
    const p = this.piece;
    if (!p || this.over || this.frozen) return false;
    if (p.type === 'O') {
      this.emit('rotate', { dir, kicked: false });
      return true;
    }
    const to = (p.rot + dir + 4) % 4;
    const table = (p.type === 'I' ? KICKS_I : KICKS)[`${p.rot}>${to}`];
    for (const [kx, ky] of table) {
      if (this.fits(p.type, to, p.x + kx, p.y + ky)) {
        p.x += kx; p.y += ky; p.rot = to;
        this.lowestY = Math.min(this.lowestY, p.y);
        this.touchLock();
        this.emit('rotate', { dir, kicked: kx !== 0 || ky !== 0 });
        return true;
      }
    }
    return false;
  }

  hold() {
    if (!this.piece || !this.canHold || this.over || this.frozen) return false;
    const current = this.piece.type;
    const swap = this.holdType;
    this.holdType = current;
    this.canHold = false;
    this.piece = null;
    this.emit('hold', { pieceType: current });
    if (swap) this.spawn(swap); else this.spawn();
    return true;
  }

  ghostY() {
    const p = this.piece;
    if (!p) return 0;
    let y = p.y;
    while (this.fits(p.type, p.rot, p.x, y - 1)) y--;
    return y;
  }

  hardDrop() {
    const p = this.piece;
    if (!p || this.over || this.frozen) return false;
    const to = this.ghostY();
    const dist = p.y - to;
    const fromY = p.y;
    p.y = to;
    this.score += dist * 2;
    this.emit('harddrop', { dist, fromY, toY: to, cells: this.cellsOf(), pieceType: p.type });
    this.lock();
    return true;
  }

  lock() {
    const p = this.piece;
    const cells = this.cellsOf();
    const placed = [];
    let allAbove = true;
    for (const [x, y] of cells) {
      if (y < VISIBLE_ROWS) allAbove = false;
      if (y >= TOTAL_ROWS) continue;
      const cell = { id: nextCellId++, type: p.type, garbage: false, flash: 1 };
      this.board[y][x] = cell;
      placed.push({ x, y, cell });
    }
    this.piece = null;
    this.pieces++;
    this.canHold = true;
    this.emit('lock', { cells: placed, pieceType: p.type });
    if (allAbove) { this.gameOver('lockout'); return; }

    const rows = [];
    for (let y = 0; y < TOTAL_ROWS; y++) if (this.board[y].every(Boolean)) rows.push(y);
    if (rows.length) this.clearRows(rows);
    else {
      this.combo = -1;
      this.spawnTimer = SPAWN_DELAY;
    }
  }

  clearRows(rows) {
    const removed = [];
    for (const y of rows) this.board[y].forEach((cell, x) => removed.push({ x, y, cell }));
    for (let i = rows.length - 1; i >= 0; i--) {
      this.board.splice(rows[i], 1);
      this.board.push(new Array(COLS).fill(null));
    }
    const count = rows.length;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    const chained = count === 4 && this.chain;
    this.chain = count === 4;
    if (count === 4) this.quads++;
    const perfect = this.board.every((row) => row.every((c) => !c));
    let pts = LINE_SCORE[Math.min(count, 4)];
    if (chained) pts = Math.round(pts * 1.5);
    pts += Math.max(0, this.combo) * 50;
    if (perfect) pts += 2000;
    pts *= this.scoreMult;
    this.score += pts;
    this.lines += count;
    this.spawnTimer = CLEAR_DELAY;
    this.emit('clear', { rows, removed, count, combo: this.combo, chained, perfect, points: pts });
  }

  // Pushes rows in from the bottom. All rows of one call share a hole column.
  addGarbage(count, holeX = Math.floor(this.random() * COLS)) {
    if (this.over || count <= 0) return;
    for (let i = 0; i < count; i++) {
      const row = new Array(COLS).fill(null).map((_, x) => (x === holeX ? null
        : { id: nextCellId++, type: 'G', garbage: true, flash: 0.6, vy: -1 - (count - 1 - i) }));
      this.board.pop();
      this.board.unshift(row);
    }
    this.liftPieceClear();
    this.emit('garbage', { count, holeX });
    this.checkOverflow();
  }

  // Lands one garbage block on top of each listed column.
  dropShards(columns) {
    if (this.over) return;
    const placed = [];
    for (const x of columns) {
      let h = 0;
      for (let y = TOTAL_ROWS - 1; y >= 0; y--) if (this.board[y][x]) { h = y + 1; break; }
      if (h >= TOTAL_ROWS) continue;
      const cell = { id: nextCellId++, type: 'G', garbage: true, flash: 1, vy: Math.max(h + 6, 24) };
      this.board[h][x] = cell;
      placed.push({ x, y: h, cell });
    }
    this.liftPieceClear();
    this.emit('shards', { cells: placed });
    this.checkOverflow();
  }

  // Removes up to n of the lowest rows that contain garbage.
  purgeGarbage(n) {
    const rows = [];
    for (let y = 0; y < TOTAL_ROWS && rows.length < n; y++) if (this.board[y].some((c) => c?.garbage)) rows.push(y);
    if (!rows.length) return 0;
    const removed = [];
    for (const y of rows) this.board[y].forEach((cell, x) => { if (cell) removed.push({ x, y, cell }); });
    for (let i = rows.length - 1; i >= 0; i--) {
      this.board.splice(rows[i], 1);
      this.board.push(new Array(COLS).fill(null));
    }
    this.emit('purge', { rows, removed });
    return rows.length;
  }

  liftPieceClear() {
    const p = this.piece;
    if (!p) return;
    let guard = 0;
    while (!this.fits(p.type, p.rot, p.x, p.y) && guard++ < 6) p.y++;
    this.lowestY = Math.min(this.lowestY, p.y);
  }

  checkOverflow() {
    for (let y = TOPOUT_ROW; y < TOTAL_ROWS; y++) {
      if (this.board[y].some(Boolean)) { this.gameOver('overflow'); return; }
    }
  }

  stackHeight() {
    for (let y = TOTAL_ROWS - 1; y >= 0; y--) if (this.board[y].some(Boolean)) return y + 1;
    return 0;
  }

  update(dt) {
    if (this.over || this.frozen) return;
    this.time += dt;
    if (!this.piece) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) this.spawn();
      return;
    }
    const speed = this.softDrop ? Math.max(SOFT_DROP_SPEED, this.gravity) : this.gravity;
    const p = this.piece;
    if (this.grounded()) {
      this.fall = 0;
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) this.lock();
      return;
    }
    this.fall += speed * dt;
    while (this.fall >= 1) {
      if (!this.fits(p.type, p.rot, p.x, p.y - 1)) { this.fall = 0; break; }
      p.y--;
      this.fall -= 1;
      if (p.y < this.lowestY) {
        this.lowestY = p.y;
        this.lockResets = 0;
        this.lockTimer = 0;
      }
      if (this.softDrop) { this.score += 1; this.emit('softstep'); }
    }
    if (this.grounded()) {
      if (!p.landed) { p.landed = true; this.emit('land'); }
    } else p.landed = false;
  }
}
