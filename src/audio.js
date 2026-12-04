// All Riftfall audio is synthesized at runtime with Web Audio: no sample files.
// Each realm has its own song, ambience and sound effects.
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

const SCALES = {
  reef: [0, 2, 4, 7, 9],
  forge: [0, 1, 3, 5, 7, 8, 10],
  frost: [0, 2, 3, 5, 7, 9, 10],
  neon: [0, 2, 3, 5, 7, 8, 10],
  void: [0, 1, 3, 4, 6, 8, 9],
  grove: [0, 2, 3, 5, 7, 9, 10],
  dunes: [0, 1, 4, 5, 7, 8, 10],
  storm: [0, 2, 4, 5, 7, 9, 10],
  prism: [0, 2, 4, 6, 7, 9, 11],
  crypt: [0, 2, 3, 5, 7, 8, 11],
};

// Pattern strings: one character per step. 0-9 and a-f are scale degrees, '.' is a rest.
const degreeOf = (ch) => (ch === '.' ? null : parseInt(ch, 16));

const SONGS = {
  reef: {
    bpm: 84, root: 50, stepsPerBeat: 2, stepsPerBar: 8, reverb: 3.6, lowpass: 3400, bright: 0.12,
    chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-5, -1, 2, 7], [-3, 2, 4, 9]],
    melody: ['0.2.4...', '5.4.2...', '0.2.4.5.', '7.5.4.2.', '4...5.7.', '9.7.5...', '4.5.2.4.', '0.......'],
    step(a, t, s, bar, i) {
      const ch = this.chords[Math.floor(bar / 2) % 4];
      if (s === 0 && bar % 2 === 0) a.pad(t, ch.map((n) => this.root + 12 + n), a.barDur * 2, 0.11);
      const d = degreeOf(this.melody[bar % 8][s]);
      if (d !== null) a.marimba(t, a.degree(this.root + 12, d), 0.34);
      if (s % 2 === 1) a.marimba(t, mtof(this.root + 12 + ch[(s >> 1) % 4]), 0.1);
      if (s === 0) a.subBass(t, mtof(this.root + ch[0] - 12), a.beatDur * 2, 0.26);
      if (i > 0.35 && s % 2 === 1) a.shaker(t, 0.05 + i * 0.05);
      if (i > 0.6 && s === 4) a.softDrum(t, 0.2);
    },
  },
  forge: {
    bpm: 108, root: 40, stepsPerBeat: 4, stepsPerBar: 16, reverb: 1.3, lowpass: 7000, bright: 0.5, wet: 0.14,
    chords: [0, 0, 1, -2],
    riff: '0.0.1.0...3.1.0.',
    lead: ['................', '7...8...7.5.3...', '................', '5...7...8.a.8.7.'],
    step(a, t, s, bar, i) {
      const r = this.root + this.chords[bar % 4];
      const d = degreeOf(this.riff[s]);
      if (d !== null) a.growl(t, a.degree(r, d), a.stepDur * 1.6, 0.26);
      if (s === 0 || s === 6 || s === 10) a.taiko(t, s === 0 ? 0.75 : 0.5);
      if (s === 4 || s === 12) a.snare(t, 0.2 + i * 0.1);
      if (s === 0 && bar % 2 === 0) a.anvil(t, 0.2);
      if (i > 0.3 && s % 2 === 0) a.hat(t, 0.05);
      const l = degreeOf(this.lead[bar % 4][s]);
      if (l !== null && (i > 0.15 || bar % 8 > 3)) a.brass(t, a.degree(r + 24, l), a.stepDur * 3.5, 0.13);
      if (i > 0.6 && s % 4 === 2) a.taiko(t, 0.3);
    },
  },
  frost: {
    bpm: 66, root: 45, stepsPerBeat: 2, stepsPerBar: 6, reverb: 5.5, lowpass: 9000,
    chords: [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, -2, 2, 5]],
    melody: ['4...2.', '0...2.', '3.4.5.', '4.....', '7...5.', '4...3.', '2.3.4.', '0.....'],
    step(a, t, s, bar, i) {
      const ch = this.chords[bar % 4];
      if (s === 0) a.pad(t, ch.map((n) => this.root + 12 + n), a.barDur * 1.1, 0.1, 900);
      if (s === 0) a.subBass(t, mtof(this.root + ch[0] - 12), a.barDur, 0.2);
      const d = degreeOf(this.melody[bar % 8][s]);
      if (d !== null) a.bell(t, a.degree(this.root + 24, d), 0.2);
      a.glass(t, mtof(this.root + 36 + ch[(s + bar) % 4]), s % 2 ? 0.035 : 0.06);
      if (i > 0.3 && s === 3) a.softDrum(t, 0.25);
      if (i > 0.6 && s % 2 === 1) a.shaker(t, 0.08);
    },
  },
  neon: {
    bpm: 126, root: 42, stepsPerBeat: 4, stepsPerBar: 16, reverb: 1.6, lowpass: 14000, wet: 0.16,
    chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
    arp: [0, 1, 2, 1, 0, 2, 1, 2],
    lead: ['0...2...3.....2.', '0.......-.......', '4...3...2.....0.', '2...3...5...4...'],
    step(a, t, s, bar, i) {
      const ch = this.chords[bar % 4];
      if (s % 4 === 0) a.kick(t, 0.85);
      if (s === 4 || s === 12) a.clap(t, 0.28);
      if (s % 4 === 2) a.hat(t, 0.12);
      else if (i > 0.3 && s % 2 === 1) a.hat(t, 0.05);
      const bn = this.root + ch[0] - 12 + (s % 4 === 2 ? 12 : 0);
      if (s % 2 === 0) a.acidBass(t, mtof(bn), a.stepDur * 1.7, 0.27, 300 + 1800 * (0.2 + i * 0.8));
      a.sawPluck(t, mtof(this.root + 24 + ch[this.arp[s % 8] % 3] + (s % 8 > 4 ? 12 : 0)), a.stepDur * 0.9, 0.08);
      if (s === 0) a.pad(t, ch.map((n) => this.root + 24 + n), a.barDur, 0.06, 1400);
      const c = this.lead[bar % 4][s];
      if (c !== '.' && c !== '-' && bar % 8 >= 4) a.lead(t, a.degree(this.root + 36, degreeOf(c)), a.stepDur * 3, 0.1);
    },
  },
  void: {
    bpm: 132, root: 36, stepsPerBeat: 4, stepsPerBar: 16, reverb: 4.6, lowpass: 9000,
    chords: [0, 0, 1, 6],
    riffs: ['0..0..0.0..3..1.', '0.0.3.0.1.0.6.3.', '0606030601060306'],
    lead: ['6.....5.3.....1.', '0.....1.3.4.6...', '8.....6.5.....3.', '4.3.1.0.........'],
    step(a, t, s, bar, i) {
      const phase = a.phase;
      const r = this.root + this.chords[bar % 4];
      if (s === 0) a.choir(t, [r + 24, r + 27, r + 30 + (phase === 2 ? 1 : 0)], a.barDur * 1.02, 0.1 + phase * 0.03);
      const d = degreeOf(this.riffs[phase][s]);
      if (d !== null) a.growl(t, a.degree(r, d), a.stepDur * 1.3, 0.25 + phase * 0.03);
      if (phase === 0) {
        if (s === 0 || s === 10) a.kick(t, 0.95);
      } else if (s % 4 === 0 || (phase === 2 && s % 8 === 6)) a.kick(t, 1);
      if (s === 8) a.snare(t, 0.34);
      if (phase === 2 && s === 4) a.snare(t, 0.2);
      if (s % 2 === 0) a.hat(t, phase === 0 ? 0.03 : 0.06);
      if (phase >= 1) {
        const l = degreeOf(this.lead[bar % 4][s]);
        if (l !== null) a.lead(t, a.degree(r + 36, l), a.stepDur * 3.2, 0.09 + phase * 0.02);
      }
      if (s === 0 && bar % 4 === 0) a.anvil(t, 0.09);
    },
  },
  grove: {
    bpm: 88, root: 52, stepsPerBeat: 2, stepsPerBar: 8, reverb: 3.2, lowpass: 4200, bright: 0.25, wet: 0.28,
    chords: [[0, 3, 7, 10], [-2, 2, 5, 9], [-4, 0, 3, 7], [-5, -2, 2, 5]],
    melody: ['4.5.7...', '5.4.2...', '0.2.4.5.', '4.......', '7.9.a.9.', '7.5.4...', '2.4.5.4.', '2.......'],
    step(a, t, s, bar, i) {
      const ch = this.chords[Math.floor(bar / 2) % 4];
      if (s === 0 && bar % 2 === 0) a.pad(t, ch.map((n) => this.root + n), a.barDur * 2, 0.08, 900);
      const d = degreeOf(this.melody[bar % 8][s]);
      if (d !== null) a.flute(t, a.degree(this.root + 24, d), a.stepDur * 2.4, 0.15);
      if (s % 2 === 1) a.pluck(t, mtof(this.root + 12 + ch[(s >> 1) % 4]), 0.1);
      if (s === 0) a.subBass(t, mtof(this.root + ch[0] - 12), a.beatDur * 2, 0.22);
      if (i > 0.3 && s % 2 === 1) a.shaker(t, 0.05 + i * 0.04);
      if (i > 0.5 && (s === 0 || s === 5)) a.softDrum(t, 0.22);
    },
  },
  dunes: {
    bpm: 104, root: 50, stepsPerBeat: 4, stepsPerBar: 16, reverb: 2.4, lowpass: 6500, bright: 0.4, wet: 0.24,
    riff: '0.1.2.1.0..2.1..',
    lead: ['7...8...7.5.4...', '................', '4.5.7.8.a...8.7.', '................'],
    step(a, t, s, bar, i) {
      const r = this.root + [0, 0, 1, 0][bar % 4];
      if (s === 0) a.subBass(t, mtof(r - 12), a.barDur, 0.2);
      const d = degreeOf(this.riff[s]);
      if (d !== null) a.pluck(t, a.degree(r + 12, d), 0.2);
      if (s === 0 || s === 6 || s === 10) a.taiko(t, s === 0 ? 0.42 : 0.26);
      if (s === 3 || s === 7 || s === 11 || s === 14) a.softDrum(t, 0.14 + i * 0.08);
      if (s % 2 === 1 && i > 0.2) a.shaker(t, 0.05);
      const l = degreeOf(this.lead[bar % 4][s]);
      if (l !== null && (i > 0.12 || bar % 8 > 3)) a.flute(t, a.degree(r + 24, l), a.stepDur * 3.6, 0.13);
      if (i > 0.55 && s % 4 === 2) a.taiko(t, 0.2);
    },
  },
  storm: {
    bpm: 120, root: 45, stepsPerBeat: 4, stepsPerBar: 16, reverb: 3, lowpass: 9000, bright: 0.7, wet: 0.26,
    chords: [[0, 4, 7], [-2, 2, 5], [-5, -1, 2], [-3, 0, 4]],
    arp: [0, 1, 2, 1, 0, 2, 1, 2],
    lead: ['0...2...4.....5.', '4...2...0.......', '0...2...4...7...', '9...7...5...4...'],
    step(a, t, s, bar, i) {
      const ch = this.chords[bar % 4];
      if (s === 0) a.pad(t, ch.map((n) => this.root + 12 + n), a.barDur, 0.08, 1500);
      if (s === 0 || s === 8 || (i > 0.4 && s === 10)) a.kick(t, 0.72);
      if (s === 4 || s === 12) a.snare(t, 0.22 + i * 0.08);
      if (s % 2 === 0) a.hat(t, 0.05);
      if (s % 4 === 0) a.subBass(t, mtof(this.root + ch[0] - 12), a.beatDur * 0.9, 0.24);
      if (s % 2 === 0) a.sawPluck(t, mtof(this.root + 24 + ch[this.arp[(s >> 1) % 8] % 3]), a.stepDur * 1.5, 0.06);
      const l = degreeOf(this.lead[bar % 4][s]);
      if (l !== null && (i > 0.12 || bar % 8 >= 4)) a.brass(t, a.degree(this.root + 24, l), a.stepDur * 3.8, 0.13);
      if (s === 0 && bar % 2 === 0) a.bell(t, mtof(this.root + 36 + ch[2]), 0.09);
      if (i > 0.55 && s % 4 === 3) a.taiko(t, 0.2);
    },
  },
  prism: {
    bpm: 98, root: 49, stepsPerBeat: 4, stepsPerBar: 16, reverb: 4.8, lowpass: 11000, bright: 0.9, wet: 0.32,
    chords: [[0, 4, 7, 11], [2, 6, 9, 13], [-1, 2, 6, 9], [-3, 0, 4, 7]],
    arp: [0, 2, 1, 3, 2, 1, 3, 2],
    melody: ['7.......9...b...', 'a.......7.......', '4.......6...7...', '9...7...6.......'],
    step(a, t, s, bar, i) {
      const ch = this.chords[bar % 4];
      if (s === 0) a.pad(t, ch.map((n) => this.root + 12 + n), a.barDur * 1.05, 0.08, 1300);
      if (s === 0) a.subBass(t, mtof(this.root + ch[0] - 12), a.barDur * 0.9, 0.2);
      if (s % 2 === 0) a.glass(t, mtof(this.root + 24 + ch[this.arp[(s >> 1) % 8]] + (s % 8 === 6 ? 12 : 0)), 0.06);
      const d = degreeOf(this.melody[bar % 4][s]);
      if (d !== null) a.bell(t, a.degree(this.root + 24, d), 0.13);
      if (i > 0.25 && (s === 0 || s === 10)) a.softDrum(t, 0.3);
      if (i > 0.45 && s % 4 === 2) a.hat(t, 0.05);
      if (i > 0.45 && s % 2 === 1) a.sawPluck(t, mtof(this.root + 36 + ch[(s >> 1) % 4]), a.stepDur, 0.03);
    },
  },
  crypt: {
    bpm: 126, root: 38, stepsPerBeat: 4, stepsPerBar: 16, reverb: 5, lowpass: 8000, bright: 0.6, wet: 0.3,
    chords: [0, 0, -4, -5],
    riff: '0.0.2.0.1.0.4.2.',
    lead: ['7.....8.7.....4.', '5.....4.2.......', '7.....8.a.....8.', '7.6.5.4.........'],
    step(a, t, s, bar, i) {
      const r = this.root + this.chords[bar % 4];
      if (s === 0) a.organ(t, [r + 24, r + 27, r + 31], a.barDur, 0.09);
      if (s === 0 && bar % 2 === 1) a.choir(t, [r + 24, r + 27, r + 31], a.barDur * 1.02, 0.09);
      const d = degreeOf(this.riff[s]);
      if (d !== null) a.growl(t, a.degree(r, d), a.stepDur * 1.4, 0.24);
      if (s === 0 || s === 6 || s === 8 || s === 14) a.kick(t, 0.85);
      if (s === 4 || s === 12) a.snare(t, 0.28);
      if (s % 2 === 0) a.hat(t, 0.04);
      if (s === 0 && bar % 4 === 0) a.bell(t, mtof(r + 24), 0.16);
      const l = degreeOf(this.lead[bar % 4][s]);
      if (l !== null && (i > 0.12 || bar % 8 >= 4)) a.lead(t, a.degree(r + 24, l), a.stepDur * 3.2, 0.09);
      if (i > 0.6 && s % 4 === 2) a.taiko(t, 0.22);
    },
  },
  menu: {
    bpm: 72, root: 45, stepsPerBeat: 2, stepsPerBar: 8, reverb: 4.2, lowpass: 5000,
    chords: [[0, 3, 7, 12], [-4, 0, 3, 7], [-7, -4, 0, 5], [-2, 2, 5, 9]],
    step(a, t, s, bar) {
      const ch = this.chords[bar % 4];
      if (s === 0) a.pad(t, ch.map((n) => this.root + 12 + n), a.barDur * 1.05, 0.11, 1000);
      if (s % 2 === 0) a.glass(t, mtof(this.root + 24 + ch[(s / 2 + bar) % 4]), 0.05);
      if (s === 0) a.subBass(t, mtof(this.root + ch[0] - 12), a.barDur * 0.9, 0.2);
    },
  },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.theme = null;
    this.intensity = 0;
    this.phase = 0;
    this.playing = false;
    this.muted = false;
    this.musicVol = 0.7;
    this.sfxVol = 0.8;
    this.startTime = 0;
    this.bpmNow = 100;
    this.nextStep = 0;
    this.stepIdx = 0;
    this.lastSfx = {};
    this.fallbackStart = performance.now();
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.72;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.master.connect(comp); comp.connect(this.analyser); this.analyser.connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVol;
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 8000;
    this.musicBus.connect(this.musicFilter);
    this.musicFilter.connect(this.master);

    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVol;
    this.sfxBus.connect(this.master);

    this.ambBus = ctx.createGain();
    this.ambBus.gain.value = 0;
    this.ambBus.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.3;
    this.reverb.connect(this.reverbGain);
    this.reverbGain.connect(this.master);

    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = 0.3;
    const fb = ctx.createGain(); fb.gain.value = 0.3;
    this.delay.connect(fb); fb.connect(this.delay);
    this.delayGain = ctx.createGain(); this.delayGain.gain.value = 0.18;
    this.delay.connect(this.delayGain); this.delayGain.connect(this.master);

    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.brownBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const bd = this.brownBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      bd[i] = last * 3.5;
    }
    this.timer = setInterval(() => this.schedule(), 25);
    if (this.pendingTheme) { const p = this.pendingTheme; this.pendingTheme = null; this.setTheme(p.key, p.play); }
  }

  impulse(sec, bright = 1) {
    const { ctx } = this;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const env = (1 - i / len) ** 3;
        lp += (Math.random() * 2 - 1 - lp) * bright;
        d[i] = lp * env;
      }
    }
    return buf;
  }

  setTheme(key, play = true) {
    if (!this.ctx) { this.pendingTheme = { key, play }; this.theme = key; return; }
    const changed = this.theme !== key || !this.playing;
    this.theme = key;
    this.phase = 0;
    this.intensity = 0;
    const song = SONGS[key] ?? SONGS.menu;
    const t = this.ctx.currentTime;
    this.reverb.buffer = this.impulse(song.reverb, song.bright ?? 0.8);
    this.reverbGain.gain.setTargetAtTime(song.wet ?? 0.3, t, 0.3);
    this.delay.delayTime.setTargetAtTime((60 / song.bpm) * 0.75, t, 0.1);
    this.startAmbience(key);
    if (changed && play) this.startSong(song);
    else if (!play) this.playing = false;
    else this.bpmChange(song.bpm);
  }

  startSong(song) {
    const { ctx } = this;
    this.song = song;
    this.bpmNow = song.bpm;
    this.beatDur = 60 / song.bpm;
    this.stepDur = this.beatDur / song.stepsPerBeat;
    this.barDur = this.stepDur * song.stepsPerBar;
    this.startTime = ctx.currentTime + 0.12;
    this.nextStep = this.startTime;
    this.stepIdx = 0;
    this.playing = true;
    this.musicFilter.frequency.setTargetAtTime(song.lowpass, ctx.currentTime, 0.2);
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setValueAtTime(0, ctx.currentTime);
    this.musicBus.gain.linearRampToValueAtTime(this.musicVol, ctx.currentTime + 0.5);
  }

  stopMusic(fade = 0.4) {
    if (!this.ctx) return;
    this.playing = false;
    this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
  }

  resumeMusic() {
    if (!this.ctx || !this.song) return;
    this.startSong(this.song);
  }

  pauseDuck(on) {
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(this.muted ? 0 : on ? 0.35 : 1, this.ctx.currentTime, 0.08);
  }

  setIntensity(x) {
    this.intensity = x;
    if (!this.ctx || !this.song) return;
    const open = this.song.lowpass * (1 + x * 1.5);
    this.musicFilter.frequency.setTargetAtTime(Math.min(open, 18000), this.ctx.currentTime, 0.3);
  }

  setPhase(p) {
    this.phase = p;
    if (!this.ctx || !this.song) return;
    this.bpmChange(this.song.bpm + p * 12);
  }

  bpmChange(bpm) {
    this.bpmNow = bpm;
    this.beatDur = 60 / bpm;
    this.stepDur = this.beatDur / this.song.stepsPerBeat;
    this.barDur = this.stepDur * this.song.stepsPerBar;
  }

  setMusicVol(v) {
    this.musicVol = v;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(this.playing ? v : 0, this.ctx.currentTime, 0.05);
  }

  setSfxVol(v) {
    this.sfxVol = v;
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.03);
  }

  schedule() {
    const { ctx } = this;
    if (!ctx || !this.playing || ctx.state !== 'running') return;
    while (this.nextStep < ctx.currentTime + 0.14) {
      const song = this.song;
      const s = this.stepIdx % song.stepsPerBar;
      const bar = Math.floor(this.stepIdx / song.stepsPerBar);
      try { song.step(this, this.nextStep, s, bar, this.intensity); } catch (err) { console.warn(err); }
      this.stepIdx++;
      this.nextStep += this.stepDur;
    }
  }

  // Song position in beats, also used by the visuals. Runs on a clock even without audio.
  beatPos() {
    if (this.ctx && this.playing && this.ctx.state === 'running') {
      const elapsedSteps = this.stepIdx - (this.nextStep - this.ctx.currentTime) / this.stepDur;
      return elapsedSteps / this.song.stepsPerBeat;
    }
    return ((performance.now() - this.fallbackStart) / 1000) * (this.bpmNow / 60);
  }

  levels() {
    if (!this.ctx) return { bass: 0, mid: 0, high: 0, bins: null };
    this.analyser.getByteFrequencyData(this.freq);
    const f = this.freq;
    let b = 0; let m = 0; let h = 0;
    for (let i = 1; i < 6; i++) b += f[i];
    for (let i = 6; i < 30; i++) m += f[i];
    for (let i = 30; i < 90; i++) h += f[i];
    return { bass: b / (5 * 255), mid: m / (24 * 255), high: h / (60 * 255), bins: f };
  }

  // ---------- plumbing ----------
  env(g, t, attack, peak, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  out(node, bus, wet = 0.2, delay = 0) {
    node.connect(bus);
    if (wet > 0) {
      const w = this.ctx.createGain();
      w.gain.value = wet;
      node.connect(w); w.connect(this.reverb);
    }
    if (delay > 0) {
      const w = this.ctx.createGain();
      w.gain.value = delay;
      node.connect(w); w.connect(this.delay);
    }
  }

  osc(type, freq, t, dur) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  noise(t, dur, buf = this.noiseBuf) {
    const n = this.ctx.createBufferSource();
    n.buffer = buf;
    n.loop = true;
    n.start(t, Math.random() * 1.5, dur + 0.1);
    return n;
  }

  degree(root, d) {
    const scale = SCALES[this.theme] ?? SCALES.reef;
    const oct = Math.floor(d / scale.length);
    const idx = ((d % scale.length) + scale.length) % scale.length;
    return mtof(root + oct * 12 + scale[idx]);
  }

  // ---------- musical instruments ----------
  marimba(t, f, v) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.003, v, 0.55);
    const o = this.osc('sine', f, t, 0.7);
    const g2 = this.ctx.createGain();
    this.env(g2, t, 0.002, v * 0.35, 0.1);
    const o2 = this.osc('sine', f * 4, t, 0.2);
    o.connect(g); o2.connect(g2); g2.connect(g);
    this.out(g, this.musicBus, 0.3);
  }

  pad(t, notes, dur, v, cutoff = 1200) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff * 0.5, t);
    f.frequency.linearRampToValueAtTime(cutoff, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(cutoff * 0.5, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + dur * 0.25);
    g.gain.linearRampToValueAtTime(v * 0.8, t + dur * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const m of notes) {
      for (const det of [-7, 7]) {
        const o = this.osc('sawtooth', mtof(m), t, dur);
        o.detune.value = det;
        const ng = this.ctx.createGain();
        ng.gain.value = 0.28;
        o.connect(ng); ng.connect(f);
      }
    }
    f.connect(g);
    this.out(g, this.musicBus, 0.45);
  }

  subBass(t, f, dur, v) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.04);
    g.gain.setValueAtTime(v, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    this.osc('sine', f, t, dur).connect(g);
    g.connect(this.musicBus);
  }

  bell(t, f, v) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, v, 1.8);
    const mod = this.osc('sine', f * 3.5, t, 2);
    const mg = this.ctx.createGain();
    mg.gain.setValueAtTime(f * 1.6, t);
    mg.gain.exponentialRampToValueAtTime(1, t + 1.2);
    const car = this.osc('sine', f, t, 2);
    mod.connect(mg); mg.connect(car.frequency);
    car.connect(g);
    this.out(g, this.musicBus, 0.5, 0.15);
  }

  glass(t, f, v) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, v, 0.4);
    this.osc('sine', f, t, 0.5).connect(g);
    this.osc('sine', f * 2.76, t, 0.2).connect(g);
    this.out(g, this.musicBus, 0.6, 0.25);
  }

  growl(t, f, dur, v) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.value = 5;
    flt.frequency.setValueAtTime(900, t);
    flt.frequency.exponentialRampToValueAtTime(180, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, 0.005, v, dur);
    this.osc('sawtooth', f, t, dur).connect(flt);
    this.osc('square', f * 0.5, t, dur).connect(flt);
    flt.connect(g);
    this.out(g, this.musicBus, 0.05);
  }

  brass(t, f, dur, v) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(500, t);
    flt.frequency.linearRampToValueAtTime(2800, t + 0.08);
    flt.frequency.linearRampToValueAtTime(900, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.04);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const det of [-9, 9]) {
      const o = this.osc('sawtooth', f, t, dur);
      o.detune.value = det;
      o.connect(flt);
    }
    flt.connect(g);
    this.out(g, this.musicBus, 0.25);
  }

  taiko(t, v) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, v, 0.4);
    const o = this.osc('sine', 110, t, 0.5);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.14);
    o.connect(g);
    const ng = this.ctx.createGain();
    this.env(ng, t, 0.001, v * 0.3, 0.05);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 1400;
    this.noise(t, 0.08).connect(f); f.connect(ng); ng.connect(g);
    this.out(g, this.musicBus, 0.18);
  }

  anvil(t, v, bus = this.musicBus) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.001, v, 0.9);
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 800;
    for (const r of [1, 1.47, 2.09, 2.76, 3.71]) this.osc('square', 610 * r, t, 1).connect(hp);
    hp.connect(g);
    this.out(g, bus, 0.4);
  }

  kick(t, v) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, v, 0.24);
    const o = this.osc('sine', 160, t, 0.3);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.09);
    o.connect(g);
    g.connect(this.musicBus);
  }

  snare(t, v) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.7;
    const g = this.ctx.createGain();
    this.env(g, t, 0.001, v, 0.17);
    this.noise(t, 0.2).connect(f); f.connect(g);
    const tg = this.ctx.createGain();
    this.env(tg, t, 0.001, v * 0.5, 0.09);
    this.osc('triangle', 196, t, 0.12).connect(tg); tg.connect(g);
    this.out(g, this.musicBus, 0.2);
  }

  clap(t, v) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (const off of [0, 0.012, 0.024]) {
      g.gain.setValueAtTime(v, t + off);
      g.gain.exponentialRampToValueAtTime(v * 0.2, t + off + 0.01);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    this.noise(t, 0.2).connect(f); f.connect(g);
    this.out(g, this.musicBus, 0.3);
  }

  hat(t, v) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7500;
    const g = this.ctx.createGain();
    this.env(g, t, 0.001, v, 0.045);
    this.noise(t, 0.06).connect(f); f.connect(g);
    g.connect(this.musicBus);
  }

  shaker(t, v) {
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 5000; f.Q.value = 1.2;
    const g = this.ctx.createGain();
    this.env(g, t, 0.012, v, 0.07);
    this.noise(t, 0.1).connect(f); f.connect(g);
    this.out(g, this.musicBus, 0.2);
  }

  softDrum(t, v) {
    const g = this.ctx.createGain();
    this.env(g, t, 0.003, v, 0.3);
    const o = this.osc('sine', 130, t, 0.35);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.1);
    o.connect(g);
    this.out(g, this.musicBus, 0.4);
  }

  acidBass(t, f, dur, v, cutoff) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass'; flt.Q.value = 9;
    flt.frequency.setValueAtTime(cutoff, t);
    flt.frequency.exponentialRampToValueAtTime(140, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, 0.004, v, dur);
    this.osc('sawtooth', f, t, dur).connect(flt);
    flt.connect(g);
    g.connect(this.musicBus);
  }

  sawPluck(t, f, dur, v) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass'; flt.Q.value = 3;
    flt.frequency.setValueAtTime(3500, t);
    flt.frequency.exponentialRampToValueAtTime(600, t + dur);
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, v, dur);
    this.osc('sawtooth', f, t, dur).connect(flt);
    flt.connect(g);
    this.out(g, this.musicBus, 0.15, 0.3);
  }

  lead(t, f, dur, v) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.015);
    g.gain.linearRampToValueAtTime(v * 0.6, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lfo = this.osc('sine', 5.5, t, dur);
    const lg = this.ctx.createGain(); lg.gain.value = 10;
    lfo.connect(lg);
    for (const [type, det] of [['square', -6], ['sawtooth', 6]]) {
      const o = this.osc(type, f, t, dur);
      o.detune.value = det;
      lg.connect(o.detune);
      o.connect(g);
    }
    this.out(g, this.musicBus, 0.3, 0.3);
  }

  choir(t, notes, dur, v) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + dur * 0.3);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const formant of [620, 1150]) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = formant; f.Q.value = 6;
      for (const m of notes) {
        const o = this.osc('sawtooth', mtof(m), t, dur);
        o.detune.value = (Math.random() - 0.5) * 18;
        o.connect(f);
      }
      f.connect(g);
    }
    this.out(g, this.musicBus, 0.7);
  }

  flute(t, f, dur, v) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.05);
    g.gain.linearRampToValueAtTime(v * 0.7, t + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const lfo = this.osc('sine', 4.8, t, dur);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(11, t + dur * 0.6);
    lfo.connect(lg);
    const o = this.osc('triangle', f, t, dur);
    lg.connect(o.detune);
    o.connect(g);
    const air = this.ctx.createBiquadFilter();
    air.type = 'bandpass'; air.frequency.value = f * 2; air.Q.value = 2;
    const ag = this.ctx.createGain();
    ag.gain.value = 0.16;
    this.noise(t, dur).connect(air); air.connect(ag); ag.connect(g);
    this.out(g, this.musicBus, 0.4, 0.14);
  }

  pluck(t, f, v) {
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass'; flt.Q.value = 2;
    flt.frequency.setValueAtTime(Math.min(f * 7, 6000), t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(f * 1.2, 200), t + 0.26);
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, v, 0.42);
    this.osc('sawtooth', f, t, 0.46).connect(flt);
    this.osc('triangle', f * 2, t, 0.3).connect(flt);
    flt.connect(g);
    this.out(g, this.musicBus, 0.26, 0.12);
  }

  organ(t, notes, dur, v) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + 0.05);
    g.gain.setValueAtTime(v, t + dur * 0.88);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const m of notes) {
      for (const [mult, level] of [[1, 0.55], [2, 0.3], [3, 0.14]]) {
        const ng = this.ctx.createGain();
        ng.gain.value = level;
        this.osc('sine', mtof(m) * mult, t, dur).connect(ng);
        ng.connect(g);
      }
    }
    this.out(g, this.musicBus, 0.65);
  }

  // ---------- ambience ----------
  startAmbience(key) {
    const { ctx } = this;
    const t = ctx.currentTime;
    if (this.ambNodes) {
      const old = this.ambNodes;
      old.gain.gain.setTargetAtTime(0, t, 0.3);
      setTimeout(() => { for (const n of old.sources) { try { n.stop(); } catch { /* already stopped */ } } old.gain.disconnect(); }, 1800);
    }
    clearInterval(this.ambTimer);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(1, t + 1.5);
    gain.connect(this.ambBus);
    this.ambBus.gain.setTargetAtTime(0.9, t, 0.5);
    const sources = [];
    const loop = (buf, type, freq, q, v, lfoRate = 0, lfoDepth = 0) => {
      const n = ctx.createBufferSource();
      n.buffer = buf; n.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = v;
      n.connect(f); f.connect(g); g.connect(gain);
      n.start();
      sources.push(n);
      if (lfoRate) {
        const l = ctx.createOscillator();
        l.frequency.value = lfoRate;
        const lg = ctx.createGain(); lg.gain.value = lfoDepth;
        l.connect(lg); lg.connect(f.frequency);
        l.start();
        sources.push(l);
      }
    };
    if (key === 'reef') {
      loop(this.brownBuf, 'lowpass', 420, 0.5, 0.5, 0.11, 160);
      this.ambTimer = setInterval(() => { if (Math.random() < 0.5) this.bubble(0.05 + Math.random() * 0.05, this.ambBus); }, 420);
    } else if (key === 'forge') {
      loop(this.brownBuf, 'lowpass', 160, 0.8, 1, 0.07, 60);
      loop(this.noiseBuf, 'bandpass', 2500, 0.6, 0.012, 0.3, 900);
      this.ambTimer = setInterval(() => { if (Math.random() < 0.7) this.crackle(); }, 180);
    } else if (key === 'frost') {
      loop(this.noiseBuf, 'bandpass', 700, 2.5, 0.09, 0.09, 420);
      loop(this.noiseBuf, 'bandpass', 1900, 4, 0.03, 0.15, 800);
    } else if (key === 'neon') {
      loop(this.noiseBuf, 'highpass', 4200, 0.3, 0.018, 0.2, 800);
      const h = ctx.createOscillator();
      h.type = 'sawtooth'; h.frequency.value = 60;
      const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 180;
      const hg = ctx.createGain(); hg.gain.value = 0.018;
      h.connect(hf); hf.connect(hg); hg.connect(gain);
      h.start(); sources.push(h);
    } else if (key === 'grove') {
      loop(this.noiseBuf, 'bandpass', 900, 1.5, 0.03, 0.08, 400);
      loop(this.brownBuf, 'lowpass', 240, 0.5, 0.35, 0.05, 80);
      this.ambTimer = setInterval(() => { if (Math.random() < 0.55) this.cricket(); }, 650);
    } else if (key === 'dunes') {
      loop(this.noiseBuf, 'bandpass', 620, 1.8, 0.1, 0.07, 340);
      loop(this.noiseBuf, 'highpass', 5200, 0.4, 0.008, 0.21, 1400);
    } else if (key === 'storm') {
      loop(this.noiseBuf, 'bandpass', 520, 1.2, 0.11, 0.11, 300);
      loop(this.brownBuf, 'lowpass', 150, 0.7, 0.55, 0.06, 50);
    } else if (key === 'prism') {
      loop(this.brownBuf, 'lowpass', 180, 2, 0.28, 0.04, 60);
      this.ambTimer = setInterval(() => { if (Math.random() < 0.5) this.drip(); }, 620);
    } else if (key === 'crypt') {
      loop(this.noiseBuf, 'bandpass', 440, 6, 0.09, 0.06, 170);
      loop(this.brownBuf, 'lowpass', 90, 1.4, 0.7, 0.05, 30);
    } else if (key === 'void' || key === 'menu') {
      loop(this.brownBuf, 'lowpass', 110, 1.5, key === 'void' ? 0.9 : 0.4, 0.05, 40);
      const d = ctx.createOscillator();
      d.type = 'sine'; d.frequency.value = 36;
      const dg = ctx.createGain(); dg.gain.value = key === 'void' ? 0.14 : 0.05;
      d.connect(dg); dg.connect(gain);
      d.start(); sources.push(d);
    }
    this.ambNodes = { gain, sources };
  }

  bubble(v, bus = this.sfxBus) {
    const t = this.ctx.currentTime;
    const f = 300 + Math.random() * 700;
    const g = this.ctx.createGain();
    this.env(g, t, 0.003, v, 0.08);
    const o = this.osc('sine', f, t, 0.1);
    o.frequency.exponentialRampToValueAtTime(f * 2.3, t + 0.08);
    o.connect(g);
    this.out(g, bus, 0.3);
  }

  cricket() {
    const f = 3800 + Math.random() * 900;
    for (let i = 0; i < 3; i++) {
      const t = this.ctx.currentTime + i * 0.06;
      const g = this.ctx.createGain();
      this.env(g, t, 0.004, 0.012, 0.03);
      this.osc('sine', f, t, 0.05).connect(g);
      g.connect(this.ambBus);
    }
  }

  drip() {
    const t = this.ctx.currentTime;
    const f = 900 + Math.random() * 1400;
    const g = this.ctx.createGain();
    this.env(g, t, 0.002, 0.05, 0.12);
    const o = this.osc('sine', f, t, 0.15);
    o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.09);
    o.connect(g);
    this.out(g, this.ambBus, 0.8, 0.3);
  }

  crackle() {
    const t = this.ctx.currentTime + Math.random() * 0.1;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 1800;
    const g = this.ctx.createGain();
    this.env(g, t, 0.001, 0.02 + Math.random() * 0.05, 0.015);
    this.noise(t, 0.03).connect(f); f.connect(g); g.connect(this.ambBus);
  }

  // ---------- sound effects ----------
  tone(o) {
    const { ctx } = this;
    const t = ctx.currentTime + (o.at ?? 0);
    const g = ctx.createGain();
    this.env(g, t, o.a ?? 0.003, o.v ?? 0.2, o.d ?? 0.12);
    const n = this.osc(o.type ?? 'sine', o.f, t, (o.a ?? 0.003) + (o.d ?? 0.12));
    if (o.to) n.frequency.exponentialRampToValueAtTime(Math.max(o.to, 1), t + (o.d ?? 0.12));
    let tail = n;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = o.lp;
      n.connect(f); tail = f;
    }
    tail.connect(g);
    this.out(g, this.sfxBus, o.wet ?? 0.15, o.echo ?? 0);
  }

  burst(o) {
    const { ctx } = this;
    const t = ctx.currentTime + (o.at ?? 0);
    const f = ctx.createBiquadFilter();
    f.type = o.ft ?? 'bandpass';
    f.frequency.setValueAtTime(o.f ?? 1000, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.d ?? 0.2));
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    this.env(g, t, o.a ?? 0.002, o.v ?? 0.2, o.d ?? 0.2);
    this.noise(t, (o.a ?? 0.002) + (o.d ?? 0.2), o.brown ? this.brownBuf : this.noiseBuf).connect(f);
    f.connect(g);
    this.out(g, this.sfxBus, o.wet ?? 0.2);
  }

  sfx(name, arg) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (name === 'move' || name === 'rotate') {
      if (now - (this.lastSfx[name] ?? 0) < 0.03) return;
      this.lastSfx[name] = now;
    }
    const patch = SFX[this.theme] ?? SFX.reef;
    const fn = patch[name] ?? COMMON[name];
    fn?.(this, arg);
  }

  scaleF(root, d) {
    return this.degree(root, d);
  }
}

const clearRun = (a, root, n, type, v) => {
  for (let i = 0; i < n + 2; i++) {
    a.tone({ type, f: a.scaleF(root, i * 2 + (n >= 4 ? 2 : 0)), d: 0.4, v, at: i * 0.055, wet: 0.5, echo: 0.2 });
  }
};

const COMMON = {
  click: (a) => a.tone({ f: 880, to: 1320, d: 0.06, v: 0.12, type: 'triangle' }),
  hover: (a) => a.tone({ f: 620, d: 0.03, v: 0.05, type: 'triangle' }),
  back: (a) => a.tone({ f: 500, to: 300, d: 0.09, v: 0.12, type: 'triangle' }),
  pause: (a) => a.tone({ f: 440, to: 220, d: 0.2, v: 0.14, type: 'triangle' }),
  count: (a, i) => a.tone({ f: i === 0 ? 1046 : 523, d: i === 0 ? 0.5 : 0.18, v: 0.25, type: 'triangle', wet: 0.4 }),
  warn: (a) => { for (let i = 0; i < 3; i++) a.tone({ f: 740, to: 560, type: 'square', d: 0.13, v: 0.07, at: i * 0.2, lp: 1800, wet: 0.3 }); },
  blocked: (a) => {
    a.tone({ f: 523, type: 'triangle', d: 0.15, v: 0.2 });
    a.tone({ f: 784, type: 'triangle', d: 0.25, v: 0.2, at: 0.08 });
    a.tone({ f: 1046, type: 'triangle', d: 0.45, v: 0.2, at: 0.16, wet: 0.5 });
  },
  gameover: (a) => {
    for (let i = 0; i < 5; i++) a.tone({ type: 'sawtooth', f: 330 / (1 + i * 0.3), d: 0.5, v: 0.13, at: i * 0.2, lp: 900, wet: 0.5 });
    a.burst({ brown: true, ft: 'lowpass', f: 300, d: 1.6, v: 0.7 });
  },
  win: (a) => {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => {
      a.tone({ type: 'triangle', f: mtof(60 + n), d: 0.7, v: 0.16, at: i * 0.09, wet: 0.6, echo: 0.2 });
    });
  },
  garbageHit: (a) => {
    a.burst({ brown: true, ft: 'lowpass', f: 420, d: 0.5, v: 0.8 });
    a.tone({ f: 120, to: 40, d: 0.4, v: 0.5 });
  },
  gust: (a) => a.burst({ f: 500, to: 2600, d: 0.9, a: 0.25, q: 2.5, v: 0.28, wet: 0.5 }),
  gustSoft: (a) => a.burst({ f: 300, to: 1100, d: 1.2, a: 0.6, q: 3, v: 0.12, wet: 0.5 }),
  rumble: (a) => {
    a.burst({ brown: true, ft: 'lowpass', f: 180, to: 400, a: 1.6, d: 2.2, v: 1 });
  },
  eruption: (a) => {
    a.burst({ brown: true, ft: 'lowpass', f: 700, to: 90, d: 1.6, v: 1 });
    a.tone({ f: 90, to: 28, d: 1, v: 0.6 });
    a.burst({ f: 2200, to: 400, d: 1, v: 0.14, wet: 0.3 });
  },
  powerDown: (a) => {
    a.tone({ type: 'sawtooth', f: 440, to: 24, d: 1, v: 0.22, lp: 1600 });
    a.burst({ f: 3000, to: 200, d: 0.6, v: 0.15 });
  },
  powerUp: (a) => {
    a.tone({ type: 'sawtooth', f: 50, to: 880, d: 0.5, v: 0.16, lp: 2400 });
    a.tone({ type: 'square', f: 1760, d: 0.06, v: 0.05, at: 0.5 });
  },
  bossRoar: (a) => {
    for (const r of [1, 1.03, 1.49, 2.01]) a.tone({ type: 'sawtooth', f: 52 * r, to: 28 * r, d: 2.4, a: 0.3, v: 0.2, lp: 720, wet: 0.7 });
    a.burst({ f: 500, to: 180, d: 2.2, a: 0.3, q: 2, v: 0.4, wet: 0.6 });
  },
  bossCharge: (a, time = 2) => {
    a.tone({ type: 'sawtooth', f: 60, to: 620, d: time, a: 0.1, v: 0.13, lp: 2600, wet: 0.4 });
    a.burst({ f: 300, to: 4000, a: time * 0.6, d: time * 0.4, q: 5, v: 0.14, wet: 0.4 });
  },
  bossFire: (a) => {
    a.tone({ type: 'square', f: 900, to: 50, d: 0.42, v: 0.22, lp: 3000, wet: 0.4 });
    a.burst({ f: 3000, to: 200, d: 0.5, v: 0.25, wet: 0.3 });
  },
  bossHurt: (a, big) => {
    a.tone({ type: 'sawtooth', f: big ? 240 : 320, to: big ? 60 : 120, d: big ? 0.6 : 0.3, v: 0.3, lp: 1800, wet: 0.5 });
    a.burst({ f: 1400, to: 300, d: 0.22, v: 0.2, wet: 0.3 });
  },
  bossPhase: (a) => {
    for (let i = 0; i < 4; i++) a.tone({ type: 'sawtooth', f: 110 * 2 ** (i / 4), to: 55, d: 0.9, v: 0.15, at: i * 0.12, lp: 1400, wet: 0.7 });
    a.burst({ brown: true, ft: 'lowpass', f: 1000, to: 100, d: 2, v: 0.9 });
  },
  bossDeath: (a) => {
    a.tone({ type: 'sawtooth', f: 300, to: 22, d: 4, v: 0.3, lp: 1600, wet: 0.8 });
    for (let i = 0; i < 9; i++) a.burst({ brown: i % 2 === 0, ft: 'lowpass', f: 1400, to: 90, d: 0.8, v: 0.8, at: i * 0.42, wet: 0.5 });
    a.burst({ f: 5000, to: 120, d: 3.6, a: 3, v: 0.5, at: 3.4, wet: 0.8 });
    a.tone({ f: 70, to: 24, d: 3, v: 0.9, at: 4.4 });
  },
  thunder: (a) => {
    a.burst({ ft: 'highpass', f: 1800, d: 0.1, v: 0.1, wet: 0.5 });
    a.burst({ brown: true, ft: 'lowpass', f: 800, to: 70, a: 0.03, d: 2.6, v: 0.72, at: 0.08 + Math.random() * 0.25, wet: 0.6 });
  },
  vine: (a) => {
    a.burst({ f: 240, to: 900, a: 0.4, d: 0.8, q: 5, v: 0.2, wet: 0.5 });
    for (let i = 0; i < 5; i++) a.tone({ f: 160 + i * 34, to: 90, d: 0.09, v: 0.1, at: i * 0.13, lp: 900, wet: 0.3 });
  },
  mirror: (a) => {
    for (let i = 0; i < 6; i++) a.tone({ f: 1760 / 1.26 ** i, d: 0.32, v: 0.07, at: i * 0.04, wet: 0.7, echo: 0.2 });
    a.tone({ type: 'sawtooth', f: 900, to: 90, d: 0.42, v: 0.08, lp: 2600, wet: 0.5 });
  },
  whoosh: (a) => a.burst({ f: 240, to: 6000, a: 0.3, d: 0.4, q: 1.5, v: 0.26, wet: 0.5 }),
  impact: (a) => { a.tone({ f: 90, to: 32, d: 0.7, v: 0.7 }); a.burst({ brown: true, ft: 'lowpass', f: 900, to: 100, d: 0.8, v: 0.8 }); },
};

const SFX = {
  grove: {
    move: (a) => a.tone({ type: 'triangle', f: 420, d: 0.03, v: 0.06, lp: 1400, wet: 0.2 }),
    rotate: (a) => a.tone({ type: 'triangle', f: 340, to: 720, d: 0.06, v: 0.08, wet: 0.3 }),
    lock: (a) => { a.tone({ f: 170, to: 92, d: 0.12, v: 0.36, wet: 0.2 }); a.burst({ ft: 'lowpass', f: 1400, d: 0.05, v: 0.12 }); },
    hard: (a) => {
      a.tone({ f: 130, to: 44, d: 0.28, v: 0.6, wet: 0.2 });
      a.burst({ ft: 'lowpass', f: 2200, to: 300, d: 0.24, v: 0.24, wet: 0.3 });
    },
    hold: (a) => a.tone({ type: 'triangle', f: 660, to: 330, d: 0.13, v: 0.1, wet: 0.5 }),
    clear: (a, n) => {
      clearRun(a, 64, n, 'triangle', 0.15);
      a.burst({ f: 1800, to: 5200, a: 0.1, d: 0.5, q: 1, v: 0.1, wet: 0.5 });
    },
  },
  dunes: {
    move: (a) => a.burst({ f: 3200, q: 2, d: 0.025, v: 0.08, wet: 0.1 }),
    rotate: (a) => { a.tone({ f: 1900, to: 2900, d: 0.05, v: 0.05, wet: 0.35 }); a.burst({ f: 4200, q: 3, d: 0.03, v: 0.05 }); },
    lock: (a) => { a.tone({ f: 150, to: 78, d: 0.11, v: 0.34 }); a.burst({ ft: 'lowpass', f: 2400, d: 0.1, v: 0.16 }); },
    hard: (a) => {
      a.tone({ f: 120, to: 40, d: 0.3, v: 0.62 });
      a.burst({ f: 900, to: 3000, d: 0.4, q: 0.8, v: 0.24, wet: 0.3 });
      for (let i = 0; i < 3; i++) a.tone({ f: 3000 + Math.random() * 3000, d: 0.08, v: 0.03, at: 0.03 + i * 0.03, wet: 0.5 });
    },
    hold: (a) => a.tone({ f: 1200, to: 700, d: 0.16, v: 0.06, wet: 0.6 }),
    clear: (a, n) => {
      clearRun(a, 62, n, 'triangle', 0.13);
      for (let i = 0; i < 6 + n * 3; i++) a.tone({ f: 2200 + Math.random() * 4400, d: 0.1, v: 0.035, at: i * 0.024, wet: 0.6 });
    },
  },
  storm: {
    move: (a) => a.tone({ type: 'triangle', f: 780, d: 0.02, v: 0.05, wet: 0.2 }),
    rotate: (a) => a.tone({ type: 'sawtooth', f: 620, to: 1500, d: 0.05, v: 0.06, lp: 3800, wet: 0.3 }),
    lock: (a) => { a.tone({ f: 160, to: 70, d: 0.1, v: 0.36 }); a.burst({ ft: 'highpass', f: 3600, d: 0.03, v: 0.06 }); },
    hard: (a) => {
      a.tone({ f: 110, to: 34, d: 0.3, v: 0.72 });
      a.burst({ f: 3000, to: 400, d: 0.2, q: 0.8, v: 0.24, wet: 0.4 });
    },
    hold: (a) => a.tone({ type: 'triangle', f: 880, to: 440, d: 0.12, v: 0.09, wet: 0.6 }),
    clear: (a, n) => {
      clearRun(a, 69, n, 'sawtooth', 0.08);
      a.burst({ ft: 'highpass', f: 2400, a: 0.005, d: 0.32 + n * 0.05, v: 0.18, wet: 0.5 });
      a.tone({ f: 90, to: 34, d: 0.5, v: 0.4 + n * 0.08, wet: 0.3 });
    },
  },
  prism: {
    move: (a) => a.tone({ f: 3200, d: 0.018, v: 0.03, wet: 0.5 }),
    rotate: (a) => { a.tone({ f: 1400, to: 2800, d: 0.05, v: 0.05, wet: 0.6, echo: 0.2 }); a.tone({ f: 4200, d: 0.03, v: 0.02, wet: 0.6 }); },
    lock: (a) => { a.tone({ f: 900, d: 0.05, v: 0.08, wet: 0.5 }); a.tone({ f: 180, to: 100, d: 0.09, v: 0.26 }); },
    hard: (a) => {
      a.tone({ f: 120, to: 44, d: 0.28, v: 0.55 });
      for (let i = 0; i < 5; i++) a.tone({ f: 1800 + i * 640, d: 0.14, v: 0.05, at: i * 0.016, wet: 0.7 });
    },
    hold: (a) => a.tone({ f: 1320, to: 2640, d: 0.14, v: 0.05, wet: 0.8, echo: 0.3 }),
    clear: (a, n) => {
      clearRun(a, 73, n, 'sine', 0.15);
      for (let i = 0; i < 4 + n * 2; i++) a.tone({ f: 2000 * 1.122 ** i, d: 0.22, v: 0.03, at: 0.03 + i * 0.03, wet: 0.8, echo: 0.2 });
    },
  },
  crypt: {
    move: (a) => a.tone({ type: 'triangle', f: 240, d: 0.03, v: 0.1, lp: 900, wet: 0.2 }),
    rotate: (a) => a.tone({ type: 'sawtooth', f: 210, to: 460, d: 0.06, v: 0.08, lp: 1300, wet: 0.4 }),
    lock: (a) => { a.tone({ f: 96, to: 44, d: 0.14, v: 0.5, wet: 0.3 }); a.burst({ ft: 'lowpass', f: 900, d: 0.06, v: 0.2 }); },
    hard: (a) => {
      a.tone({ f: 84, to: 28, d: 0.4, v: 0.86, wet: 0.3 });
      a.anvil(a.ctx.currentTime, 0.05, a.sfxBus);
      a.burst({ brown: true, ft: 'lowpass', f: 700, to: 80, d: 0.34, v: 0.6 });
    },
    hold: (a) => a.tone({ f: 494, to: 247, d: 0.2, v: 0.12, wet: 0.8 }),
    clear: (a, n) => {
      clearRun(a, 62, n, 'sawtooth', 0.08);
      a.bell(a.ctx.currentTime, mtof(50 + n * 3), 0.16);
      a.burst({ f: 500, to: 1500, a: 0.1, d: 0.7, q: 5, v: 0.14, wet: 0.7 });
    },
  },
  reef: {
    move: (a) => a.tone({ f: 340, to: 430, d: 0.05, v: 0.07, wet: 0.25 }),
    rotate: (a) => { a.tone({ f: 460, to: 900, d: 0.07, v: 0.1, wet: 0.3 }); },
    lock: (a) => { a.tone({ f: 170, to: 80, d: 0.14, v: 0.32, wet: 0.3 }); a.bubble(0.06); },
    hard: (a) => {
      a.tone({ f: 130, to: 42, d: 0.3, v: 0.55, wet: 0.3 });
      a.burst({ ft: 'lowpass', f: 900, to: 200, d: 0.4, v: 0.3, wet: 0.5 });
      for (let i = 0; i < 4; i++) setTimeout(() => a.bubble(0.06), i * 60);
    },
    hold: (a) => { a.tone({ f: 680, to: 340, d: 0.14, v: 0.12, wet: 0.5 }); a.bubble(0.06); },
    clear: (a, n) => {
      clearRun(a, 62, n, 'sine', 0.22);
      a.burst({ ft: 'lowpass', f: 300, to: 2400, a: 0.18, d: 0.5, v: 0.26, wet: 0.6 });
      for (let i = 0; i < 6; i++) setTimeout(() => a.bubble(0.07), i * 45);
    },
  },
  forge: {
    move: (a) => a.tone({ type: 'square', f: 1400, d: 0.015, v: 0.035, lp: 3000, wet: 0.08 }),
    rotate: (a) => { a.tone({ type: 'square', f: 900, to: 1700, d: 0.03, v: 0.05, lp: 3200 }); a.burst({ ft: 'highpass', f: 5000, d: 0.02, v: 0.05 }); },
    lock: (a) => { a.tone({ f: 120, to: 60, d: 0.12, v: 0.42 }); a.anvil(a.ctx.currentTime, 0.04, a.sfxBus); },
    hard: (a) => {
      a.anvil(a.ctx.currentTime, 0.14, a.sfxBus);
      a.tone({ f: 110, to: 34, d: 0.34, v: 0.8 });
      a.burst({ ft: 'highpass', f: 2600, d: 0.28, v: 0.12 });
    },
    hold: (a) => a.tone({ type: 'square', f: 330, to: 660, d: 0.08, v: 0.07, lp: 1800 }),
    clear: (a, n) => {
      a.burst({ ft: 'highpass', f: 2800, a: 0.01, d: 0.6 + n * 0.12, v: 0.2, wet: 0.2 });
      a.burst({ brown: true, ft: 'lowpass', f: 800, to: 100, d: 0.6 + n * 0.1, v: 0.6 });
      for (let i = 0; i < n; i++) setTimeout(() => a.anvil(a.ctx.currentTime, 0.1, a.sfxBus), i * 80);
    },
  },
  frost: {
    move: (a) => a.tone({ f: 2600, d: 0.02, v: 0.035, wet: 0.45 }),
    rotate: (a) => { a.tone({ f: 2200, to: 3600, d: 0.05, v: 0.05, wet: 0.5 }); a.tone({ f: 4400, d: 0.03, v: 0.02, wet: 0.5 }); },
    lock: (a) => { a.burst({ f: 3000, q: 3, d: 0.05, v: 0.2, wet: 0.4 }); a.tone({ f: 190, to: 110, d: 0.09, v: 0.22 }); },
    hard: (a) => {
      a.burst({ f: 4200, to: 800, q: 2, d: 0.22, v: 0.3, wet: 0.5 });
      a.tone({ f: 120, to: 44, d: 0.28, v: 0.55 });
      for (let i = 0; i < 4; i++) a.tone({ f: 2500 + Math.random() * 3000, d: 0.09, v: 0.04, at: 0.02 + i * 0.03, wet: 0.6 });
    },
    hold: (a) => a.tone({ f: 1760, to: 880, d: 0.18, v: 0.06, wet: 0.7 }),
    clear: (a, n) => {
      clearRun(a, 69, n, 'triangle', 0.13);
      for (let i = 0; i < 8 + n * 3; i++) a.burst({ f: 2500 + Math.random() * 5000, q: 6, d: 0.05, v: 0.14, at: i * 0.02, wet: 0.5 });
    },
  },
  neon: {
    move: (a) => a.tone({ type: 'square', f: 660, d: 0.02, v: 0.04, lp: 3000 }),
    rotate: (a) => a.tone({ type: 'sawtooth', f: 520, to: 1380, d: 0.05, v: 0.07, lp: 4200, echo: 0.1 }),
    lock: (a) => { a.tone({ type: 'square', f: 180, to: 60, d: 0.08, v: 0.2, lp: 1000 }); },
    hard: (a) => {
      a.tone({ type: 'sawtooth', f: 1800, to: 50, d: 0.2, v: 0.22, lp: 5000, echo: 0.15 });
      a.tone({ f: 100, to: 34, d: 0.26, v: 0.8 });
    },
    hold: (a) => { a.tone({ type: 'square', f: 880, d: 0.04, v: 0.06, lp: 3000 }); a.tone({ type: 'square', f: 1320, d: 0.06, v: 0.06, at: 0.05, lp: 3000 }); },
    clear: (a, n) => {
      clearRun(a, 66, n, 'sawtooth', 0.09);
      a.tone({ type: 'sawtooth', f: 200, to: 3600, d: 0.3 + n * 0.05, v: 0.13, lp: 6000, echo: 0.2 });
      a.burst({ ft: 'highpass', f: 5000, d: 0.3, v: 0.1 });
    },
  },
  void: {
    move: (a) => a.tone({ type: 'triangle', f: 200, d: 0.03, v: 0.1, lp: 800, wet: 0.2 }),
    rotate: (a) => a.tone({ type: 'sawtooth', f: 160, to: 420, d: 0.07, v: 0.09, lp: 1300, wet: 0.3 }),
    lock: (a) => a.tone({ f: 90, to: 40, d: 0.16, v: 0.5, wet: 0.2 }),
    hard: (a) => {
      a.tone({ f: 80, to: 26, d: 0.42, v: 0.9, wet: 0.2 });
      a.burst({ brown: true, ft: 'lowpass', f: 600, to: 80, d: 0.4, v: 0.7 });
    },
    hold: (a) => a.tone({ type: 'sine', f: 520, to: 200, d: 0.18, v: 0.13, wet: 0.7 }),
    clear: (a, n) => {
      for (let i = 0; i < n + 2; i++) a.tone({ type: 'sawtooth', f: a.scaleF(48, i * 2 + 7), d: 0.5, v: 0.1, at: i * 0.05, lp: 2400, wet: 0.7 });
      a.tone({ type: 'sawtooth', f: 90, to: 900, d: 0.28, v: 0.18, lp: 3200, wet: 0.4 });
    },
  },
};
