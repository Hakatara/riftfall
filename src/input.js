const BINDINGS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'soft', KeyS: 'soft',
  ArrowUp: 'cw', KeyX: 'cw', KeyW: 'cw',
  KeyZ: 'ccw', KeyQ: 'ccw', ControlLeft: 'ccw', ControlRight: 'ccw',
  Space: 'hard',
  KeyC: 'hold', ShiftLeft: 'hold', ShiftRight: 'hold',
  KeyP: 'pause', Escape: 'pause',
  KeyM: 'mute',
};

const DAS = 0.14;
const ARR = 0.036;

export class Input {
  constructor({ onAction, isPlaying }) {
    this.onAction = onAction;
    this.isPlaying = isPlaying;
    this.held = {};
    this.dir = 0;
    this.dasT = 0;
    this.arrT = 0;
    this.soft = false;
    window.addEventListener('keydown', (e) => {
      const act = BINDINGS[e.code];
      if (!act) return;
      if (this.isPlaying()) e.preventDefault();
      if (e.repeat) return;
      this.press(act);
    });
    window.addEventListener('keyup', (e) => {
      const act = BINDINGS[e.code];
      if (act) this.release(act);
    });
    window.addEventListener('blur', () => this.releaseAll());
    for (const btn of document.querySelectorAll('[data-act]')) {
      const act = btn.dataset.act;
      btn.addEventListener('pointerdown', (e) => { e.preventDefault(); this.press(act); });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, () => this.release(act));
    }
  }

  press(act) {
    this.held[act] = true;
    if (act === 'left' || act === 'right') {
      this.dir = act === 'left' ? -1 : 1;
      this.dasT = 0;
      this.arrT = 0;
      this.pendingStep = this.dir;
    } else if (act === 'soft') this.soft = true;
    else this.onAction(act);
  }

  release(act) {
    this.held[act] = false;
    if (act === 'left' && this.dir === -1) this.dir = this.held.right ? 1 : 0;
    if (act === 'right' && this.dir === 1) this.dir = this.held.left ? -1 : 0;
    if (act === 'soft') this.soft = false;
  }

  releaseAll() {
    this.held = {};
    this.dir = 0;
    this.soft = false;
  }

  update(dt, game, mirrored) {
    game.softDrop = this.soft;
    const flip = mirrored ? -1 : 1;
    if (this.pendingStep) {
      game.move(this.pendingStep * flip);
      this.pendingStep = 0;
    }
    if (!this.dir) return;
    this.dasT += dt;
    if (this.dasT < DAS) return;
    this.arrT += dt;
    while (this.arrT >= ARR) {
      this.arrT -= ARR;
      if (!game.move(this.dir * flip)) { this.arrT = 0; break; }
    }
  }
}
