import * as THREE from 'three';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const AURORA = /* glsl */`
vec3 aurora(vec3 dir, float t, float power) {
  vec3 acc = vec3(0.0);
  if (dir.y < 0.01) return acc;
  float az = atan(dir.x, -dir.z);
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float base = 0.11 + fi * 0.055 + 0.045 * sin(az * 2.3 + fi * 1.9 + t * 0.09) + 0.03 * vnoise(vec2(az * 4.0 + fi * 5.0, t * 0.12));
    float h = dir.y - base;
    float curtain = smoothstep(0.0, 0.012, h) * exp(-max(h, 0.0) * 8.5);
    float rays = 0.3 + 0.7 * vnoise(vec2(az * 42.0 + fi * 9.0, t * 0.28));
    rays *= 0.55 + 0.45 * vnoise(vec2(az * 9.0 - fi, t * 0.1));
    vec3 tint = mix(vec3(0.12, 1.0, 0.5), vec3(0.45, 0.18, 1.0), smoothstep(0.0, 0.2, h) + fi * 0.08);
    acc += tint * curtain * rays;
  }
  return acc * 0.55 * power;
}`;

function ridge(width, baseY, height, seed, z, colBase, colSnow, snowLine, rough = 1) {
  const SEG = 240;
  const geo = new THREE.PlaneGeometry(width, 1, SEG, 12);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const r = seededRandom(seed);
  const a1 = r() * 6; const a2 = r() * 6; const a3 = r() * 6;
  const base = new THREE.Color(colBase); const snow = new THREE.Color(colSnow);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const v = pos.getY(i) + 0.5;
    const nx = x / width;
    let h = Math.abs(Math.sin(nx * 8 * rough + a1)) * 0.6 + Math.abs(Math.sin(nx * 21 * rough + a2)) * 0.26 + Math.abs(Math.sin(nx * 55 * rough + a3)) * 0.1;
    h += (Math.sin(nx * 130 + a2) * 0.5 + 0.5) * 0.05;
    const top = baseY + h * height;
    const y = baseY - 30 + v * (top - baseY + 30);
    pos.setXYZ(i, x, y, z);
    const jag = Math.sin(x * 0.9 + a1) * 0.03 + Math.sin(x * 2.3) * 0.02;
    const snowK = THREE.MathUtils.smoothstep(y, baseY + height * (snowLine + jag), baseY + height * (snowLine + 0.1 + jag));
    const facet = 0.74 + 0.26 * Math.sin(x * 0.7 + y * 0.45);
    tmp.copy(base).lerp(snow, snowK).multiplyScalar(facet);
    cols.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
}

export function createFrost({ stage, particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(37);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uAurora: { value: 1 } };

  const sky = dome(/* glsl */`
    uniform float uAurora;
    ${AURORA}
    float star(vec3 d, float scale, float th) {
      vec3 g = floor(d * scale);
      float h = hash31(g);
      if (h < th) return 0.0;
      vec3 f = fract(d * scale) - 0.5;
      return smoothstep(0.32, 0.0, length(f)) * (h - th) / (1.0 - th);
    }
    void main() {
      vec3 d = normalize(vDir);
      vec3 col = mix(vec3(0.05, 0.08, 0.17), vec3(0.003, 0.008, 0.03), smoothstep(-0.05, 0.6, d.y));
      float twinkle = 0.7 + 0.3 * sin(uTime * 2.0 + d.x * 90.0);
      col += vec3(0.85, 0.95, 1.2) * star(d, 150.0, 0.982) * 3.0 * twinkle;
      col += vec3(0.8, 0.9, 1.1) * star(d, 300.0, 0.985) * 1.6;
      float moon = length(d - normalize(vec3(0.42, 0.42, -0.8)));
      col += vec3(1.0, 1.02, 1.1) * smoothstep(0.066, 0.06, moon) * (2.4 - fbm(d.xy * 40.0) * 1.1);
      col += vec3(0.32, 0.48, 0.72) * exp(-moon * 7.0) * 0.5;
      col += aurora(d, uTime, uAurora);
      gl_FragColor = vec4(col, 1.0);
    }`, { uAurora: uni.uAurora });
  group.add(sky);

  group.add(ridge(1200, -10, 118, 3, -420, '#1c2d4d', '#a7c0e6', 0.38, 1));
  group.add(ridge(1000, -14, 72, 8, -290, '#14213c', '#7f9ccc', 0.42, 1.4));
  group.add(ridge(860, -18, 40, 15, -185, '#0c172c', '#5f7daf', 0.5, 2.2));

  // Frozen lake with a fake reflection of the aurora
  const lakeGeo = new THREE.PlaneGeometry(1000, 600, 1, 1);
  lakeGeo.rotateX(-Math.PI / 2);
  const lakeMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uAurora;
      ${NOISE}
      ${AURORA}
      float cells(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          vec2 o = vec2(hash21(i + g), hash21(i + g + 3.1));
          float d = length(g + o - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        return d2 - d1;
      }
      void main() {
        vec3 V = normalize(vW - cameraPosition);
        vec2 warp = (vec2(fbm(vW.xz * 0.05), fbm(vW.xz * 0.05 + 9.0)) - 0.5) * 0.12;
        vec3 N = normalize(vec3(warp.x, 1.0, warp.y));
        vec3 R = reflect(V, N);
        float fres = 0.25 + 0.75 * pow(1.0 - max(0.0, -V.y), 3.0);
        vec3 sky = mix(vec3(0.05, 0.08, 0.17), vec3(0.003, 0.008, 0.03), smoothstep(-0.05, 0.6, R.y));
        vec3 col = (sky + aurora(R, uTime, uAurora) * 0.45) * fres;
        float crack = smoothstep(0.035, 0.0, cells(vW.xz * 0.075)) + smoothstep(0.018, 0.0, cells(vW.xz * 0.21)) * 0.45;
        col += vec3(0.32, 0.6, 0.85) * crack * 0.16;
        col += vec3(0.03, 0.05, 0.08) * fbm(vW.xz * 0.15);
        float d = length(vW - cameraPosition);
        col = mix(col, vec3(0.05, 0.08, 0.17), 1.0 - exp(-d * 0.0035));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const lake = new THREE.Mesh(lakeGeo, lakeMat);
  lake.position.set(0, -15, -200);
  group.add(lake);

  // Ice crystal spires
  const crystalGeo = new THREE.CylinderGeometry(0.62, 1, 1, 6, 1);
  crystalGeo.translate(0, 0.5, 0);
  const tipGeo = new THREE.ConeGeometry(0.62, 0.34, 6);
  tipGeo.translate(0, 1.17, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x6fb8ea, metalness: 0.3, roughness: 0.28, transparent: true, opacity: 0.72,
    emissive: 0x1a6ba8, emissiveIntensity: 0.3, flatShading: true,
  });
  const CRYSTALS = 120;
  const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, CRYSTALS);
  const tips = new THREE.InstancedMesh(tipGeo, crystalMat, CRYSTALS);
  let n = 0;
  for (let c = 0; c < 24; c++) {
    const cx = (c % 2 ? 1 : -1) * (11 + rnd() * 62);
    const cz = -14 - rnd() * 74;
    const members = 3 + Math.floor(rnd() * 5);
    for (let k = 0; k < members && n < CRYSTALS; k++) {
      dummy.position.set(cx + (rnd() - 0.5) * 7, -15.3, cz + (rnd() - 0.5) * 7);
      dummy.rotation.set((rnd() - 0.5) * 0.85, rnd() * 6, (rnd() - 0.5) * 0.85);
      const w = 0.7 + rnd() * 1.8;
      dummy.scale.set(w, 3 + rnd() * 13, w);
      dummy.updateMatrix();
      crystals.setMatrixAt(n, dummy.matrix);
      tips.setMatrixAt(n, dummy.matrix);
      n++;
    }
  }
  crystals.count = tips.count = n;
  group.add(crystals, tips);

  // Wind streaks shown during a gust
  const STREAKS = 90;
  const streakGeo = new THREE.PlaneGeometry(1, 0.05);
  const streakInfo = new Float32Array(STREAKS * 4);
  for (let i = 0; i < STREAKS; i++) streakInfo.set([rnd(), -14 + rnd() * 40, -30 + rnd() * 40, 0.5 + rnd()], i * 4);
  streakGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(streakInfo, 4));
  const streakMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: uni.uTime, uDir: { value: 1 }, uGust: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 aInfo;
      uniform float uTime, uDir;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float x = mod(aInfo.x * 120.0 + uTime * 80.0 * aInfo.w * uDir, 120.0) - 60.0;
        vec3 p = vec3(position.x * 16.0 * aInfo.w + x, position.y * (0.6 + aInfo.w) + aInfo.y, aInfo.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uGust;
      void main() {
        float a = sin(vUv.x * 3.14159) * uGust;
        gl_FragColor = vec4(vec3(0.7, 0.88, 1.0) * a, a);
      }`,
  });
  const streaks = new THREE.InstancedMesh(streakGeo, streakMat, STREAKS);
  streaks.frustumCulled = false;
  streaks.renderOrder = 4;
  group.add(streaks);

  const snowNear = driftField({ count: 1000, box: [100, 56, 60], center: [0, 6, -4], velocity: [0, -3.8, 0], size: 0.26, color: '#eff7ff', shape: SHAPE.FLAKE, sway: 1.6, opacity: 0.6 });
  const snowFar = driftField({ count: 1100, box: [200, 90, 120], center: [0, 12, -80], velocity: [0, -3, 0], size: 0.55, color: '#c6dcff', shape: SHAPE.GLOW, sway: 2.5, opacity: 0.5 });
  group.add(snowNear, snowFar);

  let wind = 0;
  let windOffset = 0;
  let gustTimer = 0;
  let gustDir = 1;
  let aurora = 1;
  let shimmer = 0;
  const white = new THREE.Color(2.5, 2.8, 3);

  const shootingStar = () => {
    const x = (Math.random() - 0.5) * 120;
    const y = 30 + Math.random() * 24;
    const dir = Math.random() < 0.5 ? -1 : 1;
    for (let i = 0; i < 18; i++) {
      particles.emit({
        x: x + dir * i * -1.1, y: y + i * 0.5, z: -70,
        vx: dir * 62, vy: -28, life: 1.1 + i * 0.012, size: 1.8 - i * 0.07, color: white, shape: SHAPE.GLOW,
      });
    }
  };

  return {
    key: 'frost',
    group,
    introCam: { yaw: 0.2, pitch: 0.42, dist: 86 },
    env: ['#22345c', '#a8d4ff', '#ffffff'],
    envIntensity: 0.5,
    bloom: { strength: 0.46, radius: 0.74, threshold: 0.86 },
    exposure: 1.05,
    vignette: 0.42,
    fog: new THREE.FogExp2(0x0b1830, 0.0052),
    lights: {
      hemi: ['#cfe6ff', '#223a66', 0.62],
      key: ['#f4f9ff', 2, [-6, 18, 18]],
      rim: ['#7affc6', 0.9, [12, 8, -8]],
    },
    palette: {
      pieces: { I: '#22d3ff', J: '#2f62ff', L: '#ff9248', O: '#ffe066', S: '#22e39b', T: '#a463ff', Z: '#ff4f8b' },
      garbage: '#4a5a75',
      accent: '#9df0ff',
      frame: '#a6ecff',
      frameBoost: 1.05,
      back: '#050d1e',
      backOpacity: 0.7,
    },
    block: { mask: 'frost', metalness: 0.25, roughness: 0.2, glow: 0.32, rim: 0.28, pulse: 1.2 },
    dust: { shape: SHAPE.FLAKE, count: 4, speed: 4, up: 1.4, g: 4, drag: 1.2, life: 0.9, size: 0.34 },
    hazardBurst: { shape: SHAPE.FLAKE, count: 6, speed: 6, up: 5, g: 8, life: 1, size: 0.5 },
    burst: { shape: SHAPE.SHARD, count: 8, speed: 15, up: 3, g: 13, drag: 0.8, life: 1.15, size: 0.62, zv: 3 },
    debris: { g: 18, drag: 0.6, spread: 12, up: 4.5, zv: 13, spin: 18, life: 1 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      aurora = Math.max(1, aurora - dt * 0.5);
      uni.uAurora.value = aurora + (ctx.mid ?? 0) * 0.6;
      gustTimer = Math.max(0, gustTimer - dt);
      const target = gustTimer > 0 ? gustDir * 42 : Math.sin(t * 0.15) * 1.8 + 1.2;
      wind += (target - wind) * (1 - Math.exp(-dt * 3));
      windOffset += wind * dt;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(snowNear, t, vs);
      tickDrift(snowFar, t, vs);
      snowNear.material.uniforms.uOffset.value.x = windOffset;
      snowFar.material.uniforms.uOffset.value.x = windOffset * 0.65;
      streakMat.uniforms.uDir.value = gustDir;
      const g = streakMat.uniforms.uGust;
      g.value += ((gustTimer > 0 ? 0.32 : 0) - g.value) * (1 - Math.exp(-dt * 6));
      streaks.visible = g.value > 0.01;
      shimmer = Math.max(0, shimmer - dt * 1.3);
      crystalMat.emissiveIntensity = 0.28 + shimmer * 1.1 + Math.sin(t * 0.8) * 0.06 + (ctx.high ?? 0) * 0.2;
    },
    on(e) {
      if (e.type === 'hazardFire') {
        gustTimer = 1.4;
        gustDir = e.dir;
      }
      if (e.type === 'hazardWarn') {
        gustDir = e.dir;
        gustTimer = Math.max(gustTimer, 0.5);
      }
      if (e.type === 'clear') {
        shimmer = 1;
        aurora = Math.min(2.4, aurora + e.count * 0.25);
        if (e.count >= 2) shootingStar();
        if (e.count >= 4) { aurora = 2.8; for (let i = 0; i < 4; i++) setTimeout(shootingStar, i * 180); }
      }
    },
    onShow() { wind = 0; gustTimer = 0; aurora = 1; },
  };
}
