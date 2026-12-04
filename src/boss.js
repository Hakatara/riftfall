import * as THREE from 'three';
import { NOISE } from './themes/common.js';
import { SHAPE } from './particles.js';

const BODY_VERT = /* glsl */`
uniform float uTime, uSpike, uHurt, uCollapse;
uniform vec3 uGaze;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vV;
varying float vSpikeH;
${NOISE}
void main() {
  vec3 n = normalize(position);
  float eyeMask = smoothstep(0.62, 0.86, dot(n, vec3(0.0, 0.0, 1.0)));
  float ridge = 1.0 - abs(vnoise3(n * 5.2 + vec3(0.0, uTime * 0.05, 0.0)) * 2.0 - 1.0);
  float spikes = pow(ridge, 5.0) * 1.5;
  float ripple = vnoise3(n * 7.0 + uTime * 0.28) * 0.07;
  float h = (spikes * uSpike + ripple) * (1.0 - eyeMask);
  h += sin(uTime * 34.0 + position.y * 2.0) * uHurt * 0.018;
  vSpikeH = spikes * (1.0 - eyeMask);
  vec3 p = n * (1.0 + h) * (1.0 - uCollapse);
  vObj = n;
  vN = normalize(normalMatrix * n);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const BODY_FRAG = /* glsl */`
uniform float uTime, uCharge, uHurt, uOpen, uCrack, uPhase, uBlink, uCollapse;
uniform vec3 uGaze, uHot;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vV;
varying float vSpikeH;
${NOISE}
void main() {
  vec3 n = normalize(vObj);
  vec3 forward = vec3(0.0, 0.0, 1.0);
  float toFront = dot(n, forward);
  // Body: obsidian, with veins that widen as it takes damage
  float vein = fbm3(n * 5.0 + vec3(0.0, uTime * 0.05, 0.0));
  float crackN = abs(vein - 0.5);
  float crack = smoothstep(0.012 + uCrack * 0.03, 0.0, crackN);
  float fres = pow(1.0 - max(0.0, dot(normalize(vN), normalize(vV))), 6.0);
  vec3 col = vec3(0.012, 0.008, 0.024) + vec3(0.018, 0.012, 0.04) * vSpikeH;
  col += uHot * crack * (0.3 + uCrack * 0.9 + uCharge * 0.5);
  col += uHot * fres * (0.1 + uCharge * 0.22);

  // Eye: drawn on the sphere, tracking the falling piece
  vec3 gazeDir = normalize(uGaze);
  float lid = uOpen * (1.0 - uBlink);
  vec2 eyeP = n.xy / max(0.2, toFront + 0.35);
  float lidH = mix(0.0, 0.46, lid);
  float upper = 0.62 * (1.0 - eyeP.x * eyeP.x / 0.46);
  float eyeShape = smoothstep(0.0, 0.03, min(lidH * upper + 0.0 - abs(eyeP.y), 1.0)) * step(0.0, toFront);
  if (lidH * upper <= 0.0) eyeShape = 0.0;
  vec3 eyeCol = vec3(0.02, 0.005, 0.03);
  vec2 g = gazeDir.xy * 0.26;
  vec2 q = eyeP - g;
  float r = length(q);
  float a = atan(q.y, q.x);
  float iris = smoothstep(0.34, 0.32, r);
  float streak = 0.55 + 0.45 * sin(a * 28.0 + sin(a * 9.0 + uTime) * 2.0 + r * 18.0 - uTime * 1.2);
  vec3 irisCol = mix(uHot * 0.9, vec3(1.25, 1.05, 0.72), smoothstep(0.32, 0.06, r)) * (0.5 + streak * 0.6);
  irisCol *= 1.0 + uCharge * 0.7;
  eyeCol = mix(eyeCol, irisCol, iris);
  float slitW = mix(0.05, 0.016, uCharge);
  float slit = smoothstep(slitW, slitW * 0.4, abs(q.x) * (1.0 + q.y * q.y * 18.0)) * smoothstep(0.26, 0.2, abs(q.y));
  eyeCol = mix(eyeCol, vec3(0.0), slit);
  eyeCol += uHot * 0.12 * smoothstep(0.34, 0.8, r) * (1.0 - iris);
  col = mix(col, eyeCol, eyeShape);
  col += uHot * smoothstep(0.05, 0.0, abs(lidH * upper - abs(eyeP.y))) * step(0.0, toFront) * lid * 0.55;

  col += vec3(0.75, 0.4, 0.55) * uHurt;
  col += (uHot + vec3(1.2)) * uCollapse * uCollapse * 1.6;
  gl_FragColor = vec4(col, 1.0);
}`;

const RING_FRAG = /* glsl */`
uniform float uTime, uCharge, uBreak;
uniform vec3 uHot;
varying vec2 vUv;
${NOISE}
void main() {
  float glyph = step(0.55, vnoise(vec2(floor(vUv.x * 120.0), floor(vUv.y * 3.0) + 3.0)));
  float scroll = sin(vUv.x * 240.0 - uTime * 3.0);
  float edge = smoothstep(0.18, 0.0, abs(vUv.y - 0.5) - 0.32);
  vec3 c = uHot * (0.14 + glyph * scroll * 0.14 + uCharge * 0.32) * edge;
  gl_FragColor = vec4(c * (1.0 - uBreak), 1.0);
}`;

const TENDRIL_VERT = /* glsl */`
attribute vec2 aInfo;
uniform float uTime, uCharge, uCollapse;
varying float vK;
void main() {
  vec3 p = position;
  float k = uv.y;
  vK = k;
  float w = sin(k * 7.0 - uTime * (1.4 + uCharge * 3.0) + aInfo.x) * k * k * 5.0;
  float w2 = cos(k * 5.0 - uTime * 1.1 + aInfo.x * 1.7) * k * k * 3.8;
  vec3 world = p;
  world.x *= 1.0 - k * 0.92;
  world.y += k * 30.0;
  world.x += w;
  world.z += w2;
  world *= 1.0 - uCollapse;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(world, 1.0);
}`;

export class BossView {
  constructor(stage, theme) {
    this.stage = stage;
    this.theme = theme;
    this.particles = stage.particles;
    this.group = new THREE.Group();
    this.position = new THREE.Vector3(0, 3.5, -38);
    this.group.position.copy(this.position);
    this.radius = 16;
    theme.group.add(this.group);

    this.u = {
      uTime: { value: 0 }, uCharge: { value: 0 }, uHurt: { value: 0 }, uOpen: { value: 0 }, uCrack: { value: 0 },
      uPhase: { value: 0 }, uBlink: { value: 0 }, uSpike: { value: 0.34 }, uCollapse: { value: 0 },
      uGaze: { value: new THREE.Vector3(0, 0, 1) }, uHot: { value: new THREE.Color(0.55, 0.26, 1.35) }, uBreak: { value: 0 },
    };
    this.body = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1, 48),
      new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: BODY_VERT, fragmentShader: BODY_FRAG }),
    );
    this.body.scale.setScalar(this.radius);
    this.group.add(this.body);

    const ringMat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: RING_FRAG,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.rings = [
      { r: 24, w: 1.5, tiltX: 1.25, tiltY: 0.2, speed: 0.33 },
      { r: 29, w: 1.1, tiltX: 1.72, tiltY: -0.42, speed: -0.24 },
      { r: 34, w: 0.8, tiltX: 1.12, tiltY: 0.72, speed: 0.17 },
    ].map((cfg) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.w * 0.34, 6, 160), ringMat);
      m.rotation.set(cfg.tiltX, cfg.tiltY, 0);
      this.group.add(m);
      return { ...cfg, mesh: m, spin: 0, velocity: new THREE.Vector3() };
    });

    // Tendrils spread out behind the body
    const T = 14;
    const tGeo = new THREE.PlaneGeometry(2.4, 1, 1, 24);
    tGeo.translate(0, 0.5, 0);
    const info = new Float32Array(T * 2);
    const tendrilMat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: TENDRIL_VERT,
      fragmentShader: /* glsl */`
        varying float vK;
        uniform vec3 uHot;
        uniform float uCharge;
        void main() {
          vec3 c = mix(vec3(0.012, 0.008, 0.024), uHot * (0.3 + uCharge * 0.3), smoothstep(0.35, 1.0, vK));
          gl_FragColor = vec4(c, 1.0);
        }`,
      side: THREE.DoubleSide,
    });
    tGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 2));
    this.tendrils = new THREE.InstancedMesh(tGeo, tendrilMat, T);
    const d = new THREE.Object3D();
    for (let i = 0; i < T; i++) {
      info[i * 2] = i * 2.3;
      const a = (i / T) * Math.PI * 2;
      d.position.set(Math.cos(a) * 12, Math.sin(a) * 12, -7);
      d.rotation.set(0, 0, a - Math.PI / 2);
      d.scale.setScalar(1 + (i % 3) * 0.32);
      d.updateMatrix();
      this.tendrils.setMatrixAt(i, d.matrix);
    }
    this.tendrils.frustumCulled = false;
    this.group.add(this.tendrils);

    // Crystals that orbit and throw attacks
    const CR = 8;
    this.crystalMat = new THREE.MeshStandardMaterial({ color: 0x120820, metalness: 0.7, roughness: 0.2, emissive: 0x9a5cff, emissiveIntensity: 0.75, flatShading: true });
    this.crystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1.5, 0), this.crystalMat, CR);
    this.crystals.frustumCulled = false;
    this.crystalCount = CR;
    this.group.add(this.crystals);
    this.dummy = d;

    this.light = new THREE.PointLight(0xb080ff, 0, 90, 1.4);
    this.light.position.set(0, 3.5, -16);
    theme.group.add(this.light);

    this.bolts = [];
    this.state = 'hidden';
    this.t = 0;
    this.charge = 0;
    this.chargeTarget = 0;
    this.hurt = 0;
    this.open = 0;
    this.openTarget = 0;
    this.blinkT = 3;
    this.crack = 0;
    this.crackTarget = 0;
    this.phase = 0;
    this.collapse = 0;
    this.shake = 0;
    this.deathT = -1;
    this.gaze = new THREE.Vector3(0, 0, 1);
    this.group.visible = false;
    this.hotTarget = new THREE.Color(0.55, 0.26, 1.35);
  }

  reset() {
    this.group.visible = true;
    this.group.scale.setScalar(1);
    this.charge = this.chargeTarget = 0;
    this.hurt = 0;
    this.open = this.openTarget = 0;
    this.crack = this.crackTarget = 0;
    this.phase = 0;
    this.collapse = 0;
    this.deathT = -1;
    this.u.uBreak.value = 0;
    this.hotTarget.setRGB(0.55, 0.26, 1.35);
    this.u.uHot.value.setRGB(0.55, 0.26, 1.35);
    this.theme.setRage(0);
    this.theme.setPurity(0);
    this.u.uSpike.value = 0.34;
    this.bolts.length = 0;
    this.light.intensity = 0;
    this.rings.forEach((r) => {
      r.mesh.visible = true;
      r.mesh.position.set(0, 0, 0);
      r.velocity.set(0, 0, 0);
    });
  }

  hide() { this.group.visible = false; this.light.intensity = 0; this.bolts.length = 0; }

  awaken() { this.openTarget = 1; }

  setPhase(p) {
    this.phase = p;
    this.u.uSpike.value = [0.34, 0.5, 0.68][p];
    if (p === 1) this.hotTarget.setRGB(1.2, 0.2, 0.85);
    if (p === 2) this.hotTarget.setRGB(1.05, 0.15, 0.13);
    this.theme.setRage(p / 2);
    const center = this.position;
    for (let i = 0; i < 120; i++) {
      const a = Math.random() * 6.28; const b = (Math.random() - 0.5) * 3.14;
      this.particles.emit({
        x: center.x + Math.cos(a) * Math.cos(b) * 16, y: center.y + Math.sin(b) * 16, z: center.z + Math.sin(a) * Math.cos(b) * 16,
        vx: Math.cos(a) * Math.cos(b) * 42, vy: Math.sin(b) * 42, vz: Math.sin(a) * Math.cos(b) * 42 + 16,
        drag: 1.1, life: 1.8, size: 1.5 + Math.random() * 2.2, shape: SHAPE.SHARD, color: this.u.uHot.value.clone(),
      });
    }
    this.hurt = 1;
    this.shake = 1;
    for (const r of this.rings) r.spin += 5;
  }

  charging(on) { this.chargeTarget = on ? 1 : 0; }

  // Sends a glowing bolt along a curve and fires onHit when it lands.
  bolt(from, to, color, { dur = 0.5, size = 2, onHit = null, arc = 6, shape = SHAPE.GLOW } = {}) {
    const mid = from.clone().lerp(to, 0.5);
    mid.x += (Math.random() - 0.5) * arc * 2;
    mid.y += Math.random() * arc;
    this.bolts.push({ from: from.clone(), mid, to: to.clone(), color: color.clone().multiplyScalar(color.r + color.g + color.b < 3 ? 2 : 1), t: 0, dur, size, onHit, shape });
  }

  // Line-clear energy flying up to the eye.
  hitFrom(wx, wy, count, onLand) {
    const target = new THREE.Vector3(this.position.x, this.position.y, this.position.z + this.radius * 0.8);
    const color = new THREE.Color(1.5, 2.8, 4);
    const n = Math.max(1, count);
    for (let i = 0; i < n * 3; i++) {
      const from = new THREE.Vector3(wx + (i - n * 1.5) * 1.4, wy, 1);
      this.bolt(from, target, color, {
        dur: 0.42 + i * 0.022, size: 0.9 + count * 0.15, arc: 8,
        onHit: i === 0 ? onLand : null,
      });
    }
  }

  fireAt(targetX, targetY, color, onHit, n = 1) {
    const src = new THREE.Vector3(this.position.x, this.position.y, this.position.z + this.radius * 1.02);
    for (let i = 0; i < n; i++) {
      const to = new THREE.Vector3(targetX + (Math.random() - 0.5) * (n > 1 ? 8 : 0), targetY, 0.5);
      this.bolt(src, to, color ?? this.u.uHot.value, { dur: 0.45 + i * 0.03, size: 2.5, onHit: i === 0 ? onHit : null, arc: 3 });
    }
  }

  takeHit(big) {
    this.hurt = big ? 1 : 0.6;
    this.shake = Math.max(this.shake, big ? 0.9 : 0.42);
    const f = 1 - (this.lastHpFrac ?? 1);
    this.crackTarget = f;
  }

  setHp(frac) { this.lastHpFrac = frac; this.crackTarget = 1 - frac; }

  die() {
    this.deathT = 0;
    this.chargeTarget = 0;
    this.openTarget = 1;
    this.theme.setPurity(1);
    this.theme.setRage(0);
  }

  update(dt, t, focus) {
    if (!this.group.visible) return;
    this.t = t;
    const u = this.u;
    u.uTime.value = t;
    const rate = (a, b, r) => a + (b - a) * (1 - Math.exp(-r * dt));
    this.charge = rate(this.charge, this.chargeTarget, this.chargeTarget ? 2.2 : 6);
    this.hurt = Math.max(0, this.hurt - dt * 3.2);
    this.open = rate(this.open, this.openTarget, 1.5);
    this.crack = rate(this.crack, this.crackTarget, 3);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    u.uCharge.value = this.charge;
    u.uHurt.value = this.hurt;
    u.uOpen.value = this.open;
    u.uCrack.value = this.crack;
    u.uHot.value.lerp(this.hotTarget, 1 - Math.exp(-dt * 2));

    this.blinkT -= dt;
    if (this.blinkT < 0) this.blinkT = 2.6 + Math.random() * 5;
    u.uBlink.value = this.blinkT < 0.16 ? Math.sin((this.blinkT / 0.16) * Math.PI) : 0;

    const gx = focus ? THREE.MathUtils.clamp((focus.x - this.position.x) * 0.075, -0.9, 0.9) : Math.sin(t * 0.5) * 0.4;
    const gy = focus ? THREE.MathUtils.clamp((focus.y - this.position.y) * 0.075, -0.9, 0.9) : Math.cos(t * 0.37) * 0.25;
    this.gaze.x = rate(this.gaze.x, gx, 6);
    this.gaze.y = rate(this.gaze.y, gy, 6);
    u.uGaze.value.set(this.gaze.x, this.gaze.y, 1);

    const sh = this.shake * this.shake;
    this.group.position.set(
      this.position.x + Math.sin(t * 43) * sh * 1.5,
      this.position.y + Math.sin(t * 0.7) * 0.9 + Math.sin(t * 51) * sh * 1.5,
      this.position.z,
    );
    this.body.rotation.y = this.gaze.x * 0.22;
    this.body.rotation.x = -this.gaze.y * 0.14;
    const breathe = 1 + Math.sin(t * 1.1) * 0.012 + this.charge * 0.05;
    this.body.scale.setScalar(this.radius * breathe);

    for (const r of this.rings) {
      r.spin = Math.max(0, r.spin - dt * 3);
      r.mesh.rotation.z += dt * r.speed * (1 + this.charge * 7 + r.spin);
      if (this.deathT >= 0) {
        r.mesh.position.addScaledVector(r.velocity, dt);
        r.mesh.rotation.x += dt * 2;
      }
    }

    const cOrb = 21 + Math.sin(t * 0.6) * 1.6 - this.charge * 5;
    const d = this.dummy;
    for (let i = 0; i < this.crystalCount; i++) {
      const a = (i / this.crystalCount) * Math.PI * 2 + t * (0.38 + this.charge * 3.2);
      d.position.set(Math.cos(a) * cOrb, Math.sin(a) * cOrb, Math.sin(a * 2 + t) * 4 + 4);
      d.rotation.set(t * 1.2, t * 1.7 + i, 0);
      const s = (1 + this.charge * 0.55) * (1 - this.collapse);
      d.scale.setScalar(Math.max(0.001, s));
      d.updateMatrix();
      this.crystals.setMatrixAt(i, d.matrix);
    }
    this.crystals.instanceMatrix.needsUpdate = true;
    this.crystalMat.emissive.copy(u.uHot.value);
    this.crystalMat.emissiveIntensity = 0.75 + this.charge * 0.8;
    this.light.color.copy(u.uHot.value);
    this.light.intensity = (16 + this.charge * 45 + this.hurt * 45) * this.open * (1 - this.collapse);

    // Charging: motes stream into the eye
    if (this.charge > 0.25 && Math.random() < dt * 90 * this.charge) {
      const a = Math.random() * 6.28;
      const R = 22 + Math.random() * 16;
      const sx = this.position.x + Math.cos(a) * R; const sy = this.position.y + Math.sin(a) * R; const sz = this.position.z + 12;
      const ex = this.position.x; const ey = this.position.y; const ez = this.position.z + this.radius;
      this.particles.emit({
        x: sx, y: sy, z: sz, vx: (ex - sx) * 2.3, vy: (ey - sy) * 2.3, vz: (ez - sz) * 2.3,
        life: 0.42, size: 0.9 + Math.random() * 0.8, color: u.uHot.value, shape: SHAPE.GLOW,
      });
    }
    if (this.charge > 0.5 && Math.random() < dt * 7) {
      const from = this.group.position.clone().add(new THREE.Vector3(0, 0, this.radius));
      const a = Math.random() * 6.28;
      this.theme.zap(from, from.clone().add(new THREE.Vector3(Math.cos(a) * 26, Math.sin(a) * 26, -8)), u.uHot.value);
    }

    // Projectile bolts
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      const e = k * k;
      const x = (1 - e) * (1 - e) * b.from.x + 2 * (1 - e) * e * b.mid.x + e * e * b.to.x;
      const y = (1 - e) * (1 - e) * b.from.y + 2 * (1 - e) * e * b.mid.y + e * e * b.to.y;
      const z = (1 - e) * (1 - e) * b.from.z + 2 * (1 - e) * e * b.mid.z + e * e * b.to.z;
      for (let n = 0; n < 2; n++) {
        this.particles.emit({
          x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.3, z,
          vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, life: 0.32,
          size: b.size * (0.5 + Math.random() * 0.8), color: b.color, shape: b.shape,
        });
      }
      if (k >= 1) {
        b.onHit?.();
        this.bolts.splice(i, 1);
      }
    }

    // Death sequence
    if (this.deathT >= 0) {
      this.deathT += dt;
      const T = this.deathT;
      this.hurt = Math.max(this.hurt, 0.4 + 0.3 * Math.sin(T * 30));
      this.shake = Math.max(this.shake, 0.6);
      this.chargeTarget = 0;
      this.crackTarget = 1.6;
      if (Math.random() < dt * 22 && T < 4) {
        const a = Math.random() * 6.28; const b = (Math.random() - 0.5) * 3.14;
        const R = this.radius * 1.02;
        const px = this.position.x + Math.cos(a) * Math.cos(b) * R;
        const py = this.position.y + Math.sin(b) * R;
        const pz = this.position.z + Math.abs(Math.sin(a)) * Math.cos(b) * R;
        for (let i = 0; i < 24; i++) {
          const q = Math.random() * 6.28; const w = (Math.random() - 0.5) * 3.14; const sp = 4 + Math.random() * 18;
          this.particles.emit({
            x: px, y: py, z: pz,
            vx: Math.cos(q) * Math.cos(w) * sp, vy: Math.sin(w) * sp, vz: Math.sin(q) * Math.cos(w) * sp,
            drag: 1.2, life: 0.8 + Math.random() * 0.5, size: 1.2 + Math.random() * 1.8,
            color: Math.random() < 0.5 ? new THREE.Color(4, 3, 3.6) : u.uHot.value.clone(), shape: SHAPE.GLOW,
          });
        }
        if (this.onDeathBlast) this.onDeathBlast();
      }
      if (T > 1 && !this.ringsBroken) {
        this.ringsBroken = true;
        for (const r of this.rings) r.velocity.set((Math.random() - 0.5) * 44, (Math.random() - 0.5) * 44, (Math.random() - 0.5) * 30);
      }
      u.uBreak.value = Math.min(1, Math.max(0, (T - 1) / 2.4));
      if (T > 3.4) {
        this.collapse = Math.min(1, (T - 3.4) / 1);
        u.uCollapse.value = this.collapse * this.collapse;
      }
      if (T > 4.4 && !this.exploded) {
        this.exploded = true;
        this.group.visible = false;
        this.onExplode?.();
      }
    } else {
      this.ringsBroken = false;
      this.exploded = false;
      u.uCollapse.value = 0;
    }
  }
}
