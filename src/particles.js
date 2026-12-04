import * as THREE from 'three';

// Shape ids for the particle fragment shader.
export const SHAPE = { GLOW: 0, BUBBLE: 1, SPARK: 2, FLAKE: 3, PIXEL: 4, SHARD: 5 };

const VERT = /* glsl */`
attribute float aSize;
attribute vec4 aColor;
attribute float aShape;
attribute float aSpin;
varying vec4 vColor;
varying float vShape;
varying float vSpin;
uniform float uScale;
void main() {
  vColor = aColor;
  vShape = aShape;
  vSpin = aSpin;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
}`;

const FRAG = /* glsl */`
varying vec4 vColor;
varying float vShape;
varying float vSpin;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vSpin), s = sin(vSpin);
  p = mat2(c, -s, s, c) * p;
  float r = length(p);
  float a = 0.0;
  if (vShape < 0.5) { a = pow(max(0.0, 1.0 - r * 2.0), 2.0); }
  else if (vShape < 1.5) {
    a = smoothstep(0.5, 0.42, r) * (0.12 + smoothstep(0.3, 0.44, r) * 0.9);
    a += smoothstep(0.1, 0.0, length(p - vec2(-0.16, 0.16))) * 0.9;
  }
  else if (vShape < 2.5) {
    float d = abs(p.x) * 9.0 + abs(p.y) * 1.9;
    a = pow(max(0.0, 1.0 - d), 1.4);
  }
  else if (vShape < 3.5) {
    float ang = atan(p.y, p.x);
    float star = 0.32 + 0.16 * cos(ang * 6.0);
    a = smoothstep(star, star - 0.1, r) * 0.9;
  }
  else if (vShape < 4.5) {
    a = step(max(abs(p.x), abs(p.y)), 0.34);
  }
  else {
    float d = abs(p.x) * 2.6 + abs(p.y) * 1.25;
    a = smoothstep(0.62, 0.55, d);
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor.rgb * a * vColor.a, a * vColor.a);
}`;

// A single pooled point cloud for every burst, spark and bubble.
export class Particles {
  constructor(scene, max = 3200) {
    this.max = max;
    this.count = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.shape = new Float32Array(max);
    this.spin = new Float32Array(max);
    this.items = [];
    const g = new THREE.BufferGeometry();
    const dyn = (arr, n) => new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', dyn(this.pos, 3));
    g.setAttribute('aColor', dyn(this.col, 4));
    g.setAttribute('aSize', dyn(this.size, 1));
    g.setAttribute('aShape', dyn(this.shape, 1));
    g.setAttribute('aSpin', dyn(this.spin, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 500 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    scene.add(this.points);
  }

  setViewport(h, fov) {
    this.mat.uniforms.uScale.value = h / (2 * Math.tan((fov * Math.PI) / 360));
  }

  emit(p) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({
      x: p.x, y: p.y, z: p.z ?? 0,
      vx: p.vx ?? 0, vy: p.vy ?? 0, vz: p.vz ?? 0,
      ax: p.ax ?? 0, ay: p.ay ?? 0, az: p.az ?? 0,
      g: p.g ?? 0, drag: p.drag ?? 0,
      life: p.life ?? 1, age: 0,
      size: p.size ?? 0.4, shrink: p.shrink ?? 1,
      r: p.color?.r ?? 1, gg: p.color?.g ?? 1, b: p.color?.b ?? 1,
      a: p.alpha ?? 1,
      shape: p.shape ?? SHAPE.GLOW,
      spin: p.spin ?? 0, spinV: p.spinV ?? 0,
      wobble: p.wobble ?? 0, phase: Math.random() * 6.28,
      alignVel: p.alignVel ?? false,
    });
  }

  // style: {shape, count, speed, spread, up, g, drag, life, size, colors, z}
  burst(x, y, z, style, color, mult = 1) {
    const n = Math.round((style.count ?? 6) * mult);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const el = (Math.random() - 0.5) * Math.PI;
      const sp = (style.speed ?? 6) * (0.3 + Math.random() * 0.9);
      const c = style.colors ? style.colors[Math.floor(Math.random() * style.colors.length)] : color;
      this.emit({
        x: x + (Math.random() - 0.5) * 0.7,
        y: y + (Math.random() - 0.5) * 0.7,
        z: z + (Math.random() - 0.5) * 0.7,
        vx: Math.cos(ang) * Math.cos(el) * sp,
        vy: Math.sin(el) * sp + (style.up ?? 0),
        vz: Math.sin(ang) * Math.cos(el) * sp + (style.zv ?? 0),
        g: style.g ?? 0,
        drag: style.drag ?? 0,
        life: (style.life ?? 1) * (0.6 + Math.random() * 0.7),
        size: (style.size ?? 0.4) * (0.6 + Math.random() * 0.8),
        color: c,
        shape: style.shape ?? SHAPE.GLOW,
        spin: Math.random() * 6.28,
        spinV: (Math.random() - 0.5) * 6,
        wobble: style.wobble ?? 0,
        alignVel: style.shape === SHAPE.SPARK,
      });
    }
  }

  update(dt) {
    const it = this.items;
    let w = 0;
    for (let i = 0; i < it.length; i++) {
      const p = it[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= p.g * dt;
      p.vx += p.ax * dt; p.vy += p.ay * dt; p.vz += p.az * dt;
      if (p.drag) {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d; p.vy *= d; p.vz *= d;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.wobble) p.x += Math.sin(p.age * 5 + p.phase) * p.wobble * dt;
      p.spin += p.spinV * dt;
      it[w++] = p;
    }
    it.length = w;
    for (let i = 0; i < w; i++) {
      const p = it[i];
      const k = p.age / p.life;
      const fade = k < 0.1 ? k / 0.1 : 1 - (k - 0.1) / 0.9;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r; this.col[i * 4 + 1] = p.gg; this.col[i * 4 + 2] = p.b;
      this.col[i * 4 + 3] = p.a * fade;
      this.size[i] = p.size * (1 - k * p.shrink * 0.6);
      this.shape[i] = p.shape;
      this.spin[i] = p.alignVel ? Math.atan2(-p.vx, p.vy) : p.spin;
    }
    this.geo.setDrawRange(0, w);
    for (const key of ['position', 'aColor', 'aSize', 'aShape', 'aSpin']) this.geo.attributes[key].needsUpdate = true;
  }

  clear() { this.items.length = 0; }
}
