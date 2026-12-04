import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { COLS, VISIBLE_ROWS, shapeCells, shapeSize, TYPES } from './core.js';
import { SHAPE } from './particles.js';

const cellX = (x) => x - (COLS - 1) / 2;
const cellY = (y) => y - (VISIBLE_ROWS - 1) / 2;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

// ---------- procedural block surface masks, one per realm ----------
function makeMask(kind) {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.lineCap = 'round';
  const r = (n) => Math.random() * n;
  if (kind === 'pearl') {
    for (let i = 0; i < 7; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.25 + i * 0.05})`;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(10, S - 10, 22 + i * 19, -1.5, 0);
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.beginPath(); g.arc(90, 36, 9, 0, 7); g.fill();
  } else if (kind === 'cracks') {
    g.shadowColor = '#fff'; g.shadowBlur = 5;
    g.strokeStyle = '#fff';
    for (let i = 0; i < 6; i++) {
      let x = r(S); let y = r(S);
      g.lineWidth = 1.5 + r(3);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += r(44) - 22; y += r(44) - 22; g.lineTo(x, y); }
      g.stroke();
    }
    g.shadowBlur = 0;
  } else if (kind === 'frost') {
    g.strokeStyle = 'rgba(255,255,255,.75)';
    const fern = (x, y, a, len, d) => {
      if (d === 0 || len < 4) return;
      const nx = x + Math.cos(a) * len; const ny = y + Math.sin(a) * len;
      g.lineWidth = d * 0.55;
      g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      fern(nx, ny, a + 0.7, len * 0.6, d - 1);
      fern(nx, ny, a - 0.7, len * 0.6, d - 1);
      fern(nx, ny, a, len * 0.72, d - 1);
    };
    fern(4, 4, 0.78, 34, 5);
    fern(S - 4, S - 4, 3.9, 30, 5);
    g.strokeStyle = 'rgba(255,255,255,.95)';
    g.lineWidth = 5;
    g.strokeRect(4, 4, S - 8, S - 8);
  } else if (kind === 'circuit') {
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.strokeRect(5, 5, S - 10, S - 10);
    g.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const y = 26 + i * 19;
      g.beginPath(); g.moveTo(10, y); g.lineTo(44 + r(30), y); g.lineTo(60 + r(28), y + 12); g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(92 + r(20), y - 3, 7, 7);
    }
  } else if (kind === 'leaf') {
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 3.5;
    g.beginPath(); g.moveTo(14, S - 14); g.lineTo(S - 16, 16); g.stroke();
    g.lineWidth = 2;
    for (let i = 1; i < 6; i++) {
      const k = i / 6;
      const x = 14 + (S - 30) * k; const y = S - 14 - (S - 30) * k;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 6, y - 16, x - 22, y - 22); g.stroke();
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 16, y + 6, x + 22, y + 22); g.stroke();
    }
  } else if (kind === 'sand') {
    g.strokeStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 6; i++) {
      const y0 = 12 + i * 21;
      g.lineWidth = 1.5 + (i % 3);
      g.beginPath();
      for (let x = 0; x <= S; x += 4) {
        const y = y0 + Math.sin(x * 0.075 + i * 0.9) * 6;
        if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  } else if (kind === 'cloud') {
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.lineWidth = 3;
    for (const [x, y, rad] of [[34, 40, 22], [86, 34, 18], [64, 88, 26]]) {
      g.beginPath(); g.arc(x, y, rad, 0.4, 5.2); g.stroke();
      g.beginPath(); g.arc(x, y, rad * 0.5, 2.2, 7); g.stroke();
    }
    g.shadowColor = '#fff'; g.shadowBlur = 6;
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(78, 8); g.lineTo(58, 58); g.lineTo(76, 58); g.lineTo(50, 120); g.stroke();
    g.shadowBlur = 0;
  } else if (kind === 'prism') {
    g.strokeStyle = 'rgba(255,255,255,.9)';
    g.lineWidth = 3;
    const m = S / 2;
    g.beginPath();
    g.moveTo(m, 6); g.lineTo(S - 6, m); g.lineTo(m, S - 6); g.lineTo(6, m); g.closePath();
    g.moveTo(m, 6); g.lineTo(m, S - 6);
    g.moveTo(6, m); g.lineTo(S - 6, m);
    g.moveTo(m, 6); g.lineTo(m - 22, m); g.lineTo(m, S - 6); g.lineTo(m + 22, m); g.closePath();
    g.stroke();
    g.fillStyle = 'rgba(255,255,255,.45)';
    g.beginPath(); g.moveTo(m, 6); g.lineTo(S - 6, m); g.lineTo(m + 22, m); g.closePath(); g.fill();
  } else if (kind === 'bone') {
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 4;
    g.strokeRect(6, 6, S - 12, S - 12);
    const arch = (x, w) => {
      g.beginPath(); g.moveTo(x, S - 12); g.lineTo(x, 58);
      g.quadraticCurveTo(x, 26, x + w / 2, 14);
      g.quadraticCurveTo(x + w, 26, x + w, 58);
      g.lineTo(x + w, S - 12);
      g.stroke();
    };
    g.lineWidth = 3;
    arch(18, 42); arch(68, 42);
    g.fillStyle = 'rgba(255,255,255,.8)';
    g.beginPath(); g.arc(S / 2, 34, 6, 0, 7); g.fill();
  } else {
    g.shadowColor = '#fff'; g.shadowBlur = 8;
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(S / 2, 8); g.lineTo(S - 24, S / 2); g.lineTo(S / 2, S - 8); g.lineTo(24, S / 2); g.closePath(); g.stroke();
    g.lineWidth = 2;
    g.beginPath(); g.arc(S / 2, S / 2, 14, 0, 7); g.stroke();
    g.shadowBlur = 0;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function textPlane(text, height = 0.8, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 40px Bahnschrift, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.letterSpacing = '6px';
  g.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(height * 4, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }),
  );
  return m;
}

// Standard material patched for per-instance tint, glow, rim light and an animated glowing pattern.
function makeBlockMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.2, roughness: 0.3, fog: false });
  const uniforms = {
    uMask: { value: null },
    uGlow: { value: 0.6 },
    uRim: { value: 0.6 },
    uPulseSpeed: { value: 1 },
    uTime: { value: 0 },
    uFlow: { value: 0 },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aTint;
        varying vec4 vTint;
        varying vec2 vBlockUv;
        varying vec3 vWorldP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vTint = aTint;
        vBlockUv = uv;
        #ifdef USE_INSTANCING
          vWorldP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        #else
          vWorldP = (modelMatrix * vec4(position, 1.0)).xyz;
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vTint;
        varying vec2 vBlockUv;
        varying vec3 vWorldP;
        uniform sampler2D uMask;
        uniform float uGlow, uRim, uPulseSpeed, uTime, uFlow;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vTint.rgb;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rimF = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0);
        vec2 maskUv = vBlockUv + vec2(0.0, uTime * uFlow);
        float maskV = texture2D(uMask, maskUv).r;
        float wave = 0.72 + 0.28 * sin(uTime * uPulseSpeed + vWorldP.y * 0.7 + vWorldP.x * 0.4);
        vec3 glowCol = vTint.rgb * 1.35;
        totalEmissiveRadiance += glowCol * (maskV * uGlow * wave + rimF * uRim);
        totalEmissiveRadiance += mix(vTint.rgb, vec3(1.0), 0.45) * vTint.a;`);
  };
  return mat;
}

const GHOST_VERT = /* glsl */`
attribute vec4 aTint;
varying vec4 vTint;
varying vec2 vUv2;
void main() {
  vTint = aTint;
  vUv2 = uv;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const GHOST_FRAG = /* glsl */`
varying vec4 vTint;
varying vec2 vUv2;
uniform float uTime;
void main() {
  vec2 d = abs(vUv2 - 0.5);
  float e = max(d.x, d.y);
  float edge = smoothstep(0.38, 0.47, e);
  float fill = 0.1 + 0.05 * sin(uTime * 5.0);
  float a = (edge * 0.95 + fill) * vTint.a;
  gl_FragColor = vec4(vTint.rgb * a * 1.6, a);
}`;

const BACK_FRAG = /* glsl */`
varying vec2 vUv;
uniform vec3 uColor;
uniform float uOpacity, uPieceL, uPieceR, uTime, uDanger, uPulse, uLitAll;
uniform vec3 uBase;
void main() {
  vec2 cell = vUv * vec2(10.0, 20.0);
  vec2 g = abs(fract(cell) - 0.5);
  float grid = smoothstep(0.47, 0.5, max(g.x, g.y));
  float col = step(uPieceL, cell.x) * step(cell.x, uPieceR);
  float guide = col * (0.32 + 0.1 * sin(uTime * 4.0 + cell.y));
  vec3 c = uBase + uColor * (grid * 0.42 + guide * 0.32 + uPulse * 0.5 + uLitAll * 0.1);
  c = mix(c, vec3(1.0, 0.08, 0.05), uDanger * (0.2 + 0.2 * sin(uTime * 7.0)) * smoothstep(0.55, 1.0, vUv.y));
  float a = uOpacity + grid * 0.28 + guide * 0.18;
  gl_FragColor = vec4(c * a, a);
}`;

const MAX_CELLS = 340;
const MAX_DEBRIS = 400;
const NEXT_SHOWN = 5;

export class BoardView {
  constructor(stage) {
    this.stage = stage;
    this.particles = stage.particles;
    this.root = new THREE.Group();
    stage.scene.add(this.root);
    stage.board = this;
    this.game = null;
    this.director = null;
    this.mode = 'menu';
    this.t = 0;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.e = new THREE.Euler();
    this.v = new THREE.Vector3();
    this.sv = new THREE.Vector3();
    this.colors = {};
    this.garbageColor = new THREE.Color(0x555555);
    this.accent = new THREE.Color(0xffffff);
    this.tmpC = new THREE.Color();
    this.masks = {};

    this.blockMat = makeBlockMaterial();
    const blockGeo = new RoundedBoxGeometry(0.96, 0.96, 0.96, 2, 0.1);
    this.blocks = this.makeInstanced(blockGeo.clone(), this.blockMat, MAX_CELLS);
    this.root.add(this.blocks);

    this.debris = this.makeInstanced(new THREE.BoxGeometry(0.72, 0.72, 0.72), this.blockMat, MAX_DEBRIS);
    this.root.add(this.debris);
    this.debrisItems = [];

    this.ghostMat = new THREE.ShaderMaterial({
      vertexShader: GHOST_VERT,
      fragmentShader: GHOST_FRAG,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    });
    this.ghost = this.makeInstanced(new THREE.BoxGeometry(0.98, 0.98, 0.98), this.ghostMat, 4);
    this.ghost.renderOrder = 5;
    this.root.add(this.ghost);

    this.buildFrame();
    this.buildFxPools();

    this.piece = { vx: 0, vy: 0, rot: 0, tiltX: 0, tiltY: 0, scale: 1, ref: null, spawnT: 1, type: null };
    this.ripples = [];
    this.nextOffset = 0;
    this.holdPop = 0;
    this.fallHold = 0;
    this.sway = { x: 0, z: 0, yaw: 0, pitch: 0, rollY: 0 };
    this.deathWave = -1;
    this.dim = 0;
    this.scanY = 0;
    this.gustArrow = 0;
    this.gustDir = 1;
    this.visibleFrame = 1;
    this.frameTarget = 1;
    this.menuPieces = [];
    for (let i = 0; i < 26; i++) {
      this.menuPieces.push({
        type: TYPES[i % 7],
        rot: Math.floor(Math.random() * 4),
        x: (Math.random() - 0.5) * 44,
        y: (Math.random() - 0.5) * 26,
        z: -6 - Math.random() * 18,
        sx: Math.random() * 6.28, sy: Math.random() * 6.28,
        rx: (Math.random() - 0.5) * 0.6, ry: (Math.random() - 0.5) * 0.6,
        fall: 0.25 + Math.random() * 0.6,
      });
    }
  }

  makeInstanced(geo, mat, n) {
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  }

  buildFrame() {
    const H = VISIBLE_ROWS; const W = COLS;
    this.frameMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    const frame = new THREE.Group();
    const bar = (sx, sy, sz, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), this.frameMat);
      m.position.set(x, y, z);
      frame.add(m);
    };
    const d = 0.62; const th = 0.09;
    const hw = W / 2 + 0.1; const hh = H / 2 + 0.1;
    for (const z of [-d, d]) {
      bar(th, H + 0.3, th, -hw, 0, z);
      bar(th, H + 0.3, th, hw, 0, z);
      bar(W + 0.3, th * 1.4, th, 0, -hh, z);
    }
    bar(W + 0.3, th, th, 0, hh, -d);
    for (const x of [-hw, hw]) {
      bar(th, th, d * 2, x, -hh, 0);
      bar(th, th, d * 2, x, hh, 0);
    }
    this.frame = frame;
    this.root.add(frame);

    this.backU = {
      uColor: { value: new THREE.Color(1, 1, 1) },
      uBase: { value: new THREE.Color(0, 0, 0) },
      uOpacity: { value: 0.5 },
      uPieceL: { value: -1 }, uPieceR: { value: -1 },
      uTime: { value: 0 }, uDanger: { value: 0 }, uPulse: { value: 0 }, uLitAll: { value: 0 },
    };
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.ShaderMaterial({
      uniforms: this.backU,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: BACK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    back.position.z = -0.6;
    back.renderOrder = -1;
    this.root.add(back);

    // Side panels hold the hold slot and the upcoming pieces.
    const panel = (w, h, x, y) => {
      const g = new THREE.Group();
      g.position.set(x, y, 0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
        color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false, fog: false,
      }));
      m.position.z = -0.8;
      m.renderOrder = -2;
      g.add(m);
      const b = 0.05;
      for (const [sx, sy, px, py] of [[w, b, 0, h / 2], [w, b, 0, -h / 2], [b, h, -w / 2, 0], [b, h, w / 2, 0]]) {
        const e = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, b), this.frameMat);
        e.position.set(px, py, -0.6);
        g.add(e);
      }
      this.root.add(g);
      return g;
    };
    this.holdX = -8.1; this.holdY = 6.6;
    this.nextX = 8.1; this.nextY = 7.6; this.nextGap = 3.3;
    this.holdPanel = panel(4.2, 4.2, this.holdX, this.holdY);
    this.nextPanel = panel(4.2, 16.8, this.nextX, 2 - 0.3 + 0.0);
    const holdLabel = textPlane('HOLD', 0.72);
    holdLabel.position.set(this.holdX, this.holdY + 2.62, -0.5);
    const nextLabel = textPlane('NEXT', 0.72);
    nextLabel.position.set(this.nextX, 10.65, -0.5);
    this.root.add(holdLabel, nextLabel);
    this.labels = [holdLabel, nextLabel];

    // Goal meter runs up the left side of the well.
    const meterBack = new THREE.Mesh(new THREE.BoxGeometry(0.28, H, 0.28), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, fog: false }));
    meterBack.position.set(-W / 2 - 0.62, 0, 0);
    this.root.add(meterBack);
    this.meterMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
    this.meter = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1, 0.3), this.meterMat);
    this.meter.position.set(-W / 2 - 0.62, -H / 2, 0);
    this.root.add(this.meter);
    this.meterV = 0;
    this.chrome = [frame, back, this.holdPanel, this.nextPanel, holdLabel, nextLabel, meterBack, this.meter];
  }

  buildFxPools() {
    this.trails = [];
    const tc = document.createElement('canvas');
    tc.width = 8; tc.height = 128;
    const g = tc.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 8, 128);
    const trailTex = new THREE.CanvasTexture(tc);
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: trailTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0, color: 0xffffff,
      }));
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.root.add(mesh);
      this.trails.push({ mesh, t: 0, dur: 0 });
    }
    this.rings = [];
    const ringGeo = new THREE.RingGeometry(0.86, 1, 64);
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, opacity: 0, color: 0xffffff,
      }));
      mesh.visible = false;
      mesh.renderOrder = 7;
      this.root.add(mesh);
      this.rings.push({ mesh, t: 0, dur: 1, size: 8, vs: 0 });
    }
    this.bands = [];
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(COLS + 0.3, 1), new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0,
      }));
      mesh.visible = false;
      mesh.position.z = 0.7;
      mesh.renderOrder = 8;
      this.root.add(mesh);
      this.bands.push({ mesh, t: 0, dur: 0.3 });
    }
    // Directional arrows used for gale warnings.
    this.arrowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.7); shape.lineTo(0.9, 0); shape.lineTo(0, -0.7); shape.lineTo(0, -0.28); shape.lineTo(-1.1, -0.28); shape.lineTo(-1.1, 0.28); shape.lineTo(0, 0.28); shape.closePath();
    const arrowGeo = new THREE.ShapeGeometry(shape);
    this.arrows = [];
    for (let i = 0; i < 3; i++) {
      const a = new THREE.Mesh(arrowGeo, this.arrowMat);
      a.position.set(0, 7 - i * 7, 0.9);
      a.visible = false;
      a.renderOrder = 9;
      this.root.add(a);
      this.arrows.push(a);
    }
  }

  applyTheme(theme) {
    const pal = theme.palette;
    for (const t of TYPES) {
      this.colors[t] = (this.colors[t] ?? new THREE.Color()).set(pal.pieces[t]);
    }
    this.colors.G = this.garbageColor.set(pal.garbage);
    this.accent.set(pal.accent);
    const b = theme.block;
    if (!this.masks[b.mask]) this.masks[b.mask] = makeMask(b.mask);
    const u = this.blockMat.userData.uniforms;
    u.uMask.value = this.masks[b.mask];
    u.uGlow.value = b.glow;
    u.uRim.value = b.rim;
    u.uPulseSpeed.value = b.pulse ?? 1.5;
    u.uFlow.value = b.flow ?? 0;
    this.blockMat.metalness = b.metalness;
    this.blockMat.roughness = b.roughness;
    this.frameMat.color.set(pal.frame).multiplyScalar(pal.frameBoost ?? 1.8);
    this.meterMat.color.set(pal.accent).multiplyScalar(1.5);
    this.arrowMat.color.set(pal.accent);
    this.backU.uColor.value.set(pal.frame);
    this.backU.uBase.value.set(pal.back ?? '#000000');
    this.backU.uOpacity.value = pal.backOpacity ?? 0.5;
    this.theme = theme;
  }

  bind(game, director) {
    this.game = game;
    this.director = director;
    this.mode = 'play';
    this.deathWave = -1;
    this.dim = 0;
    this.piece.ref = null;
    this.debrisItems.length = 0;
    this.ripples.length = 0;
    this.meterV = 0;
    this.sway.rollY = 0;
    this.gustArrow = false;
    this.frameTarget = 1;
    this.root.position.set(0, 0, 0);
    this.root.scale.setScalar(1);
  }

  setMenu() {
    this.mode = 'menu';
    this.game = null;
    this.director = null;
    this.debrisItems.length = 0;
    this.piece.ref = null;
    this.gustArrow = false;
    this.stage.pieceLight.intensity = 0;
  }

  // ---------- reactions to game events ----------
  ripple(x, y, strength = 1) { this.ripples.push({ x, y, t: 0, strength }); if (this.ripples.length > 4) this.ripples.shift(); }

  trail(x, y0, y1, color) {
    const tr = this.trails.find((k) => !k.mesh.visible) ?? this.trails[0];
    const h = Math.max(0.01, y0 - y1);
    tr.mesh.visible = true;
    tr.mesh.position.set(cellX(x), cellY(y1) + h / 2, 0.15);
    tr.mesh.scale.set(0.92, h, 1);
    tr.mesh.material.color.copy(color).multiplyScalar(1.5);
    tr.mesh.material.opacity = 0.8;
    tr.t = 0;
    tr.dur = 0.3;
  }

  ring(wx, wy, color, size, dur = 0.8, z = 0.7) {
    const r = this.rings.find((k) => !k.mesh.visible) ?? this.rings[0];
    r.mesh.visible = true;
    r.mesh.position.set(wx, wy, z);
    r.mesh.scale.setScalar(0.1);
    r.mesh.material.color.copy(color).multiplyScalar(1.3);
    r.mesh.material.opacity = 1;
    r.t = 0; r.dur = dur; r.size = size;
  }

  band(y, color, dur = 0.34) {
    const b = this.bands.find((k) => !k.mesh.visible) ?? this.bands[0];
    b.mesh.visible = true;
    b.mesh.position.y = cellY(y);
    b.mesh.scale.set(1, 1.1, 1);
    b.mesh.material.color.copy(color).lerp(new THREE.Color(1, 1, 1), 0.4).multiplyScalar(1.1);
    b.mesh.material.opacity = 1;
    b.t = 0; b.dur = dur;
  }

  onEvent(e) {
    const theme = this.theme;
    switch (e.type) {
      case 'spawn':
        this.piece.ref = null;
        break;
      case 'move': this.piece.tiltY += e.dx * 0.32; break;
      case 'shove': this.piece.tiltY += e.dx * 0.6; break;
      case 'rotate': this.piece.rot += e.dir * (Math.PI / 2); this.piece.tiltX += 0.08; break;
      case 'hold': this.holdPop = 1; break;
      case 'lock': {
        for (const c of e.cells) {
          c.cell.flash = 1;
          c.cell.pop = 1;
          c.cell.vy = c.y;
        }
        const col = this.colors[e.pieceType];
        for (const c of e.cells) {
          this.particles.burst(cellX(c.x), cellY(c.y) - 0.4, 0.2, { ...theme.dust, count: theme.dust.count * 0.5 }, col);
        }
        break;
      }
      case 'harddrop': {
        const col = this.colors[e.pieceType];
        const seen = new Set();
        let minY = 99; let sumX = 0;
        for (const [x, y] of e.cells) {
          minY = Math.min(minY, y);
          sumX += x;
          if (!seen.has(x) && e.dist > 0) {
            seen.add(x);
            this.trail(x, y + e.dist, y, col);
          }
          this.particles.burst(cellX(x), cellY(y) - 0.45, 0.2, theme.dust, col);
        }
        this.ripple(sumX / 4, minY, 0.5 + Math.min(e.dist, 16) * 0.03);
        const power = 0.3 + Math.min(e.dist, 18) / 18;
        this.stage.kick(0, -7 * power, 0);
        this.stage.addTrauma(0.08 + power * 0.12);
        this.sway.pitch -= 0.03 * power;
        break;
      }
      case 'clear': this.onClear(e); break;
      case 'garbage': {
        for (let x = 0; x < COLS; x++) {
          if (x !== e.holeX) this.particles.burst(cellX(x), cellY(0) - 0.6, 0.4, theme.hazardBurst ?? theme.dust, this.accent, 1.1);
        }
        this.ripple(e.holeX, 0, 0.9);
        this.backU.uPulse.value = 0.9;
        this.stage.kick(0, 10 + e.count * 3, 0);
        this.stage.addTrauma(0.32 + e.count * 0.1);
        break;
      }
      case 'shards':
        for (const c of e.cells) this.trail(c.x, 23, c.y, this.accent);
        break;
      case 'purge':
        for (const c of e.removed) this.spawnDebris(c, this.colors.G, 0.7);
        break;
      default:
    }
  }

  spawnDebris(c, col, power = 1) {
    if (this.debrisItems.length >= MAX_DEBRIS) this.debrisItems.shift();
    const d = this.theme.debris;
    const dir = cellX(c.x) / 5;
    this.debrisItems.push({
      x: cellX(c.x), y: cellY(c.y), z: 0,
      vx: (dir * d.spread + (Math.random() - 0.5) * d.spread * 0.6) * power,
      vy: (d.up + (Math.random() - 0.3) * d.spread * 0.7) * power,
      vz: (d.zv * (0.6 + Math.random() * 0.8)) * power,
      rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      sx: (Math.random() - 0.5) * d.spin, sy: (Math.random() - 0.5) * d.spin, sz: (Math.random() - 0.5) * d.spin,
      age: 0, life: d.life * (0.7 + Math.random() * 0.5),
      col, scale: 1, delay: Math.abs(cellX(c.x)) * 0.012,
    });
  }

  onClear(e) {
    const theme = this.theme;
    this.fallHold = 0.16;
    const removed = e.removed;
    for (const c of removed) {
      const col = c.cell.garbage ? this.accent : (this.colors[c.cell.type] ?? this.accent);
      this.spawnDebris(c, col, 1 + e.count * 0.08);
      this.particles.burst(cellX(c.x), cellY(c.y), 0.2, theme.burst, col, 0.7 + e.count * 0.08);
    }
    let sumY = 0;
    for (const y of e.rows) {
      sumY += y;
      this.band(y, this.accent);
    }
    const avgY = sumY / e.rows.length;
    this.ripple(4.5, avgY, 0.8 + e.count * 0.35);
    this.backU.uPulse.value = 0.4 + e.count * 0.15;
    if (e.count >= 2) this.ring(0, cellY(avgY), this.accent, 7 + e.count * 3.2, 0.7);
    if (e.count >= 4) this.ring(0, cellY(avgY), new THREE.Color(1, 1, 1), 22, 1);
    this.stage.kick(0, 3 + e.count * 3, 3 * e.count);
    this.stage.addTrauma(0.1 + e.count * 0.11);
    this.stage.shock(0, cellY(avgY), 0, 0.012 + e.count * 0.012, 0.55 + e.count * 0.07);
    this.stage.aberr(0.004 * e.count);
    this.stage.bloom.strength = (this.stage.baseBloom ?? 0.6) * (1 + e.count * 0.1);
    this.stage.flash(this.accent, 0.008 + e.count * 0.008);
    if (e.perfect) {
      for (let i = 0; i < 3; i++) this.ring(0, 0, this.accent, 12 + i * 8, 0.8 + i * 0.2);
    }
  }

  gustWarning(dir, active) {
    this.gustDir = dir;
    this.gustArrow = active;
  }

  burstAll() {
    if (!this.game) return;
    const b = this.game.board;
    for (let y = 0; y < b.length; y++) {
      for (let x = 0; x < COLS; x++) {
        const cell = b[y][x];
        if (!cell) continue;
        const col = cell.garbage ? this.accent : this.colors[cell.type];
        this.spawnDebris({ x, y, cell }, col, 1.5);
        this.particles.burst(cellX(x), cellY(y), 0.2, this.theme.burst, col, 0.9);
        b[y][x] = null;
      }
    }
    if (this.game.piece) this.game.piece = null;
    this.ring(0, 0, this.accent, 26, 1.2);
    this.ring(0, 0, new THREE.Color(1, 1, 1), 18, 0.8);
  }

  startDeath() { this.deathWave = 0; }

  // ---------- per-frame ----------
  put(mesh, i, mat, r, g, b, a) {
    mesh.setMatrixAt(i, mat);
    mesh.geometry.attributes.aTint.setXYZW(i, r, g, b, a);
  }

  compose(px, py, pz, rx, ry, rz, sx, sy = sx, sz = sx) {
    this.e.set(rx, ry, rz);
    this.q.setFromEuler(this.e);
    this.v.set(px, py, pz);
    this.sv.set(sx, sy, sz);
    return this.m.compose(this.v, this.q, this.sv);
  }

  update(dt, t) {
    this.t = t;
    this.blockMat.userData.uniforms.uTime.value = t;
    this.ghostMat.uniforms.uTime.value = t;
    this.backU.uTime.value = t;
    this.backU.uPulse.value = damp(this.backU.uPulse.value, 0, 5, dt);
    let idx = 0;
    let ghostN = 0;
    const blocks = this.blocks;

    if (this.mode === 'menu') {
      idx = this.drawMenu(dt, idx);
      this.frameTarget = 0;
      this.ghost.count = 0;
    } else if (this.game) {
      const r = this.drawPlay(dt, idx);
      idx = r.idx;
      ghostN = r.ghostN;
      this.frameTarget = 1;
    }
    blocks.count = idx;
    blocks.instanceMatrix.needsUpdate = true;
    blocks.geometry.attributes.aTint.needsUpdate = true;
    this.ghost.count = ghostN;
    this.ghost.instanceMatrix.needsUpdate = true;
    this.ghost.geometry.attributes.aTint.needsUpdate = true;

    this.visibleFrame = damp(this.visibleFrame, this.frameTarget, 4, dt);
    const showChrome = this.visibleFrame > 0.04;
    for (const c of this.chrome) c.visible = showChrome;
    this.labels.forEach((l) => { l.material.opacity = this.visibleFrame; });

    this.updateDebris(dt);
    this.updateFx(dt);
    this.updateSway(dt);
  }

  updateSway(dt) {
    const s = this.sway;
    const g = this.game;
    let targetZ = 0;
    if (g?.piece) targetZ = -(this.piece.vx - 4.5) * 0.0035;
    s.z = damp(s.z, targetZ, 5, dt);
    s.pitch = damp(s.pitch, 0, 6, dt);
    const roll = this.director?.roll ?? 0;
    const reduced = this.stage.settings.reduceMotion ? 0.35 : 1;
    s.rollY = damp(s.rollY, roll * 0.72 * reduced, 1.9, dt);
    const idle = this.stage.settings.reduceMotion ? 0 : 1;
    this.root.rotation.set(
      s.pitch + Math.sin(this.t * 0.42) * 0.006 * idle,
      s.rollY + Math.sin(this.t * 0.31) * 0.012 * idle,
      s.z,
    );
    const kp = this.stage.kickP;
    this.root.position.set(kp.x * 0.05, kp.y * 0.05 + Math.sin(this.t * 0.6) * 0.05 * idle, kp.z * 0.05);
  }

  drawMenu(dt, start) {
    let i = start;
    for (const p of this.menuPieces) {
      p.y -= p.fall * dt;
      if (p.y < -17) p.y = 17 + Math.random() * 4;
      p.sx += p.rx * dt;
      p.sy += p.ry * dt;
      const cos = Math.cos; const sin = Math.sin;
      const n = shapeSize(p.type);
      const col = this.colors[p.type] ?? this.accent;
      for (const [cx, cy] of shapeCells(p.type, p.rot)) {
        const lx = cx - (n - 1) / 2; const ly = cy - (n - 1) / 2;
        const cy2 = cos(p.sx); const sy2 = sin(p.sx);
        const cz2 = cos(p.sy); const sz2 = sin(p.sy);
        // Rotate the cell around the piece centre on two axes.
        const rx = lx * cz2 - ly * sz2;
        const ry1 = lx * sz2 + ly * cz2;
        const ry = ry1 * cy2;
        const rz = ry1 * sy2;
        this.compose(p.x + rx, p.y + ry, p.z + rz, p.sx, 0, p.sy, 1);
        this.put(this.blocks, i++, this.m, col.r, col.g, col.b, 0.1);
        if (i >= MAX_CELLS) return i;
      }
    }
    return i;
  }

  drawPlay(dt, start) {
    let idx = start;
    const g = this.game;
    const d = this.director;
    const blocks = this.blocks;
    this.fallHold = Math.max(0, this.fallHold - dt);

    const targetDim = d?.blackout ? 1 : 0;
    this.dim = damp(this.dim, targetDim, targetDim ? 7 : 3.5, dt);
    this.scanY = (this.scanY + dt * 12) % 34;
    const scan = this.scanY - 7;

    if (this.deathWave >= 0) this.deathWave += dt * 24;

    const ripples = this.ripples;
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].t += dt;
      if (ripples[i].t > 1.1) ripples.splice(i, 1);
    }

    for (let y = 0; y < g.board.length; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = g.board[y][x];
        if (!c) continue;
        if (c.vy === undefined) { c.vy = y; c.vv = 0; }
        if (this.fallHold <= 0 || c.vy < y) {
          if (c.vy > y) {
            c.vv = (c.vv ?? 0) - 74 * dt;
            c.vy += c.vv * dt;
            if (c.vy <= y) {
              c.vy = y;
              const impact = -c.vv;
              c.vv = impact > 4 ? impact * 0.14 : 0;
              if (impact > 6) c.pop = Math.max(c.pop ?? 0, 0.55);
            }
          } else if (c.vy < y) {
            c.vy = damp(c.vy, y, 11, dt);
            if (y - c.vy < 0.004) c.vy = y;
          } else if (c.vv > 0) {
            c.vv -= 74 * dt;
            c.vy += c.vv * dt;
            if (c.vy < y) { c.vy = y; c.vv = 0; }
          }
        }
        c.flash = Math.max(0, (c.flash ?? 0) - dt * 3.2);
        c.pop = Math.max(0, (c.pop ?? 0) - dt * 6);

        let z = 0;
        for (const r of ripples) {
          const dx = x - r.x; const dy = y - r.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const front = r.t * 26;
          const off = dist - front;
          z += Math.exp(-off * off * 0.22) * Math.exp(-r.t * 2.6) * r.strength * 0.85;
        }
        const pop = c.pop;
        const sxy = 1 + pop * 0.18;
        const sq = 1 - pop * 0.22;
        const wx = cellX(x); const wy = cellY(c.vy);
        this.compose(wx, wy - pop * 0.06, z, z * 0.22 * (y % 2 ? 1 : -1), z * 0.22 * (x % 2 ? 1 : -1), 0, sxy, sq, sxy);
        const col = this.colors[c.type] ?? this.accent;
        let r = col.r; let gg = col.g; let b = col.b;
        let glow = c.flash * 0.9 + z * 0.25;

        // Stack dims during blackouts, except where the scanner sweeps by.
        if (this.dim > 0.01) {
          const near = Math.exp(-((y - scan) ** 2) * 0.35);
          const vis = 1 - this.dim * (1 - near * 0.7);
          r *= vis * vis; gg *= vis * vis; b *= vis * vis;
          glow = glow * vis + near * this.dim * 0.18;
        }
        // Game over: desaturates from the floor upward.
        if (this.deathWave >= 0 && y < this.deathWave) {
          const l = (r + gg + b) / 3 * 0.45;
          r = gg = b = l;
          glow = 0;
        }
        this.put(blocks, idx++, this.m, r, gg, b, glow);
      }
    }

    // Falling piece
    const p = g.piece;
    const ps = this.piece;
    let ghostN = 0;
    if (p) {
      const n = shapeSize(p.type);
      const yNow = p.y - (g.grounded() ? 0 : Math.min(g.fall, 0.999));
      if (ps.ref !== p) {
        ps.ref = p;
        ps.vx = p.x; ps.vy = yNow; ps.rot = 0; ps.tiltX = -0.5; ps.tiltY = 0; ps.spawnT = 0;
        ps.type = p.type;
      }
      ps.vx = damp(ps.vx, p.x, 34, dt);
      ps.vy = g.softDrop ? damp(ps.vy, yNow, 40, dt) : damp(ps.vy, yNow, 30, dt);
      ps.rot = damp(ps.rot, 0, 22, dt);
      const softTilt = g.softDrop ? 0.22 : 0;
      ps.tiltX = damp(ps.tiltX, softTilt, 11, dt);
      ps.tiltY = damp(ps.tiltY, 0, 11, dt);
      ps.spawnT = Math.min(1, ps.spawnT + dt * 7);
      const s = 0.4 + 0.6 * (1 - (1 - ps.spawnT) ** 3);
      const center = (n - 1) / 2;
      const col = this.colors[p.type] ?? this.accent;
      const lockK = g.grounded() ? g.lockTimer / 0.5 : 0;
      const glow = 0.16 + Math.sin(this.t * 9) * 0.03 + lockK * lockK * 0.75;
      this.e.set(ps.tiltX, ps.tiltY, ps.rot);
      this.q.setFromEuler(this.e);
      const pq = this.q.clone();
      const pcx = cellX(ps.vx + center);
      const pcy = cellY(ps.vy + center);
      let cMinX = 99; let cMaxX = -99;
      for (const [cx, cy] of shapeCells(p.type, p.rot)) {
        const off = this.v.set((cx - center) * s, (cy - center) * s, 0).applyQuaternion(pq);
        const px = pcx + off.x; const py = pcy + off.y; const pz = off.z + 0.12;
        this.m.compose(this.sv.set(px, py, pz), pq, new THREE.Vector3(s, s, s));
        this.put(blocks, idx++, this.m, col.r, col.g, col.b, glow);
        cMinX = Math.min(cMinX, p.x + cx);
        cMaxX = Math.max(cMaxX, p.x + cx + 1);
      }
      this.backU.uPieceL.value = cMinX;
      this.backU.uPieceR.value = cMaxX;
      this.stage.pieceLight.position.set(pcx, pcy, 3);
      this.stage.pieceLight.color.copy(col);
      this.stage.pieceLight.intensity = 11 * (1 - this.dim * 0.8);

      if (!d?.blackout) {
        const gy = g.ghostY();
        const pulse = 0.72 + 0.14 * Math.sin(this.t * 6);
        for (const [cx, cy] of shapeCells(p.type, p.rot)) {
          this.compose(cellX(p.x + cx), cellY(gy + cy), 0, 0, 0, 0, 1);
          this.put(this.ghost, ghostN++, this.m, col.r, col.g, col.b, pulse * (gy === p.y ? 0.2 : 1));
        }
      }
    } else {
      this.backU.uPieceL.value = -1;
      this.backU.uPieceR.value = -1;
      this.stage.pieceLight.intensity = 0;
    }

    // Next queue
    const shown = d?.hideQueue ? [] : g.queue.slice(0, NEXT_SHOWN);
    for (let i = 0; i < shown.length; i++) {
      const type = shown[i];
      const n = shapeSize(type);
      const cx0 = (n - 1) / 2;
      const scale = i === 0 ? 0.82 : 0.66;
      const py = this.nextY - i * this.nextGap - (i === 0 ? 0 : 0.2);
      const spin = Math.sin(this.t * 0.9 + i) * 0.34;
      const col = this.colors[type] ?? this.accent;
      const yc = type === 'I' ? 2 : type === 'O' ? 0.5 : 1.5;
      for (const [cx, cy] of shapeCells(type, 0)) {
        const ox = (cx - cx0) * scale; const oy = (cy - yc) * scale;
        this.compose(this.nextX + ox * Math.cos(spin), py + oy, -ox * Math.sin(spin), 0, spin, 0, scale);
        this.put(blocks, idx++, this.m, col.r, col.g, col.b, 0.1);
      }
    }

    // Hold slot
    this.holdPop = Math.max(0, this.holdPop - dt * 4);
    if (g.holdType) {
      const type = g.holdType;
      const n = shapeSize(type);
      const cx0 = (n - 1) / 2;
      const scale = 0.82 * (1 + this.holdPop * 0.35);
      const spin = Math.sin(this.t * 0.8) * 0.3 + this.holdPop * 3;
      const col = this.colors[type] ?? this.accent;
      const dimHold = g.canHold ? 1 : 0.35;
      const yc = type === 'I' ? 2 : type === 'O' ? 0.5 : 1.5;
      for (const [cx, cy] of shapeCells(type, 0)) {
        const ox = (cx - cx0) * scale; const oy = (cy - yc) * scale;
        this.compose(this.holdX + ox * Math.cos(spin), this.holdY + oy, -ox * Math.sin(spin), 0, spin, 0, scale);
        this.put(blocks, idx++, this.m, col.r * dimHold, col.g * dimHold, col.b * dimHold, 0.1 * dimHold);
      }
    }

    // Goal meter
    if (d) {
      this.meterV = damp(this.meterV, d.progress, 6, dt);
      const h = Math.max(0.001, this.meterV * VISIBLE_ROWS);
      this.meter.scale.y = h;
      this.meter.position.y = -VISIBLE_ROWS / 2 + h / 2;
    }
    const height = g.stackHeight();
    const danger = THREE.MathUtils.clamp((height - 13) / 5, 0, 1);
    this.danger = danger;
    this.backU.uDanger.value = damp(this.backU.uDanger.value, danger, 4, dt);
    this.stage.dangerTarget = g.over ? 0 : danger * 0.8;

    // Gale warning arrows
    const on = this.gustArrow;
    this.arrowMat.opacity = damp(this.arrowMat.opacity, on ? 0.45 + Math.sin(this.t * 14) * 0.25 : 0, 12, dt);
    const showArrows = this.arrowMat.opacity > 0.02;
    this.arrows.forEach((a, i) => {
      a.visible = showArrows;
      a.scale.set(this.gustDir * 1.4, 1.4, 1);
      a.position.x = ((this.t * 9 * this.gustDir + i * 3.5) % 10 + 10) % 10 - 5;
    });
    return { idx, ghostN };
  }

  updateDebris(dt) {
    const items = this.debrisItems;
    const d = this.theme?.debris;
    if (!d) { this.debris.count = 0; return; }
    let w = 0;
    let i = 0;
    for (const it of items) {
      if (it.delay > 0) { it.delay -= dt; } else {
        it.age += dt;
        if (it.age >= it.life) continue;
        it.vy -= d.g * dt;
        const dr = Math.exp(-d.drag * dt);
        it.vx *= dr; it.vy *= dr; it.vz *= dr;
        if (d.attract) {
          it.vx += (d.attract[0] - it.x) * d.attractPull * dt;
          it.vy += (d.attract[1] - it.y) * d.attractPull * dt;
          it.vz += (d.attract[2] - it.z) * d.attractPull * dt;
        }
        it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
        it.rx += it.sx * dt; it.ry += it.sy * dt; it.rz += it.sz * dt;
      }
      const k = it.age / it.life;
      const s = (1 - k * k) * 1;
      this.compose(it.x, it.y, it.z, it.rx, it.ry, it.rz, s);
      const glow = 0.22 * (1 - k) + (k < 0.08 ? 0.45 : 0);
      this.put(this.debris, i++, this.m, it.col.r, it.col.g, it.col.b, glow);
      items[w++] = it;
    }
    items.length = w;
    this.debris.count = i;
    this.debris.instanceMatrix.needsUpdate = true;
    this.debris.geometry.attributes.aTint.needsUpdate = true;
  }

  updateFx(dt) {
    for (const tr of this.trails) {
      if (!tr.mesh.visible) continue;
      tr.t += dt;
      const k = tr.t / tr.dur;
      tr.mesh.material.opacity = 0.8 * (1 - k);
      tr.mesh.scale.x = 0.92 * (1 - k * 0.8);
      if (k >= 1) tr.mesh.visible = false;
    }
    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const k = Math.min(1, r.t / r.dur);
      const s = (1 - (1 - k) ** 3) * r.size;
      r.mesh.scale.setScalar(Math.max(0.01, s));
      r.mesh.material.opacity = 1 - k;
      if (k >= 1) r.mesh.visible = false;
    }
    for (const b of this.bands) {
      if (!b.mesh.visible) continue;
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      b.mesh.scale.y = 1.15 * (1 - k * k);
      b.mesh.material.opacity = 1 - k;
      if (k >= 1) b.mesh.visible = false;
    }
  }
}

export { SHAPE, cellX, cellY };
