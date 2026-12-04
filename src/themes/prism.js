import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const GLOOM = new THREE.Color('#150a2c');
const WATER_Y = -15;
const PALETTE = /* glsl */`
  vec3 spectrum(float t) { return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67))); }`;

// A flooded geode. Its black water is a true mirror, because every crystal has a flipped twin below.
export function createPrism({ particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(61);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uHue: { value: 0 }, uFlare: { value: 0 }, uSpread: { value: 0 }, uFog: { value: GLOOM.clone() } };

  const sky = dome(/* glsl */`
    uniform float uHue, uFlare;
    ${PALETTE}
    void main() {
      vec3 d = normalize(vDir);
      float rock = fbm3(d * 5.0);
      float vein = smoothstep(0.009, 0.0, abs(fbm3(d * 9.0 + 3.0) - 0.5));
      vec3 col = mix(vec3(0.006, 0.004, 0.018), vec3(0.04, 0.02, 0.085), rock);
      col += spectrum(rock * 1.6 + uHue + uTime * 0.012) * vein * (0.07 + uFlare * 0.4);
      vec3 g = floor(d * 130.0);
      float s = hash31(g);
      col += spectrum(s * 4.0 + uHue) * step(0.984, s) * smoothstep(0.34, 0.05, length(fract(d * 130.0) - 0.5)) * (0.5 + 0.5 * sin(uTime * 1.8 + s * 70.0));
      gl_FragColor = vec4(col, 1.0);
    }`, { uHue: uni.uHue, uFlare: uni.uFlare });
  group.add(sky);

  // Iridescent crystal: hue shifts with viewing angle like a soap film
  const crystalMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: uni,
    vertexShader: /* glsl */`
      varying vec3 vW;
      varying float vH;
      varying float vY;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vY = position.y;
        vH = fract(instanceMatrix[3].x * 0.17 + instanceMatrix[3].z * 0.11);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vW;
      varying float vH;
      varying float vY;
      uniform float uTime, uHue, uFlare;
      uniform vec3 uFog;
      ${PALETTE}
      void main() {
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        vec3 V = normalize(cameraPosition - vW);
        if (dot(N, V) < 0.0) N = -N;
        float facing = dot(N, V);
        float fres = pow(1.0 - facing, 2.5);
        vec3 film = spectrum(vH * 0.55 + facing * 0.5 + uHue + uTime * 0.018);
        film = mix(film, vec3(0.32, 0.26, 0.72), 0.42);
        float body = 0.022 + fres * fres * 0.42 + smoothstep(0.7, 1.34, vY) * 0.11;
        vec3 col = film * body * (1.0 + uFlare * 2.6);
        col += vec3(0.8, 0.85, 1.0) * pow(max(dot(reflect(-V, N), normalize(vec3(0.3, 0.8, 0.5))), 0.0), 60.0) * 0.28;
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(mix(col, uFog, 1.0 - exp(-d * 0.0052)), 1.0);
      }`,
  });
  const prismBody = new THREE.CylinderGeometry(0.62, 1, 1, 6, 1);
  prismBody.translate(0, 0.5, 0);
  const prismTip = new THREE.ConeGeometry(0.62, 0.36, 6);
  prismTip.translate(0, 1.18, 0);
  const crystalGeo = mergeGeometries([prismBody, prismTip]);

  const MAX = 380;
  const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, MAX);
  let n = 0;
  const place = (x, y, z, rx, rz, w, h) => {
    // Upright crystal, then its reflection below the waterline.
    dummy.position.set(x, y, z);
    dummy.rotation.set(rx, rnd() * 6, rz);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    crystals.setMatrixAt(n++, dummy.matrix);
    dummy.position.y = 2 * WATER_Y - y;
    dummy.rotation.set(-rx, dummy.rotation.y, -rz);
    dummy.scale.set(w, -h, w);
    dummy.updateMatrix();
    crystals.setMatrixAt(n++, dummy.matrix);
  };
  for (let c = 0; c < 34 && n < MAX - 22; c++) {
    const cx = (c % 2 ? 1 : -1) * (12 + rnd() * 90);
    const cz = -22 - rnd() * 120;
    const members = 3 + Math.floor(rnd() * 6);
    const big = 1 + rnd() * 1.7;
    for (let k = 0; k < members && n < MAX - 2; k++) {
      place(cx + (rnd() - 0.5) * 9, WATER_Y - 0.6, cz + (rnd() - 0.5) * 9, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9, (0.7 + rnd() * 1.9) * big, (4 + rnd() * 15) * big);
    }
  }
  crystals.count = n;
  group.add(crystals);

  // Crystals hanging from the roof
  const HANG = 50;
  const stalactites = new THREE.InstancedMesh(crystalGeo, crystalMat, HANG);
  for (let i = 0; i < HANG; i++) {
    const w = 1.2 + rnd() * 3;
    dummy.position.set((rnd() - 0.5) * 240, 46 + rnd() * 22, -24 - rnd() * 130);
    dummy.rotation.set(Math.PI + (rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5);
    dummy.scale.set(w, 10 + rnd() * 28, w);
    dummy.updateMatrix();
    stalactites.setMatrixAt(i, dummy.matrix);
  }
  group.add(stalactites);

  // Slow orbiting shards
  const SHARDS = 44;
  const shards = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), crystalMat, SHARDS);
  shards.frustumCulled = false;
  const shardData = [];
  for (let i = 0; i < SHARDS; i++) {
    shardData.push({ r: 16 + rnd() * 66, a: rnd() * 6.28, y: -8 + rnd() * 34, s: 0.5 + rnd() * 1.6, sp: 0.02 + rnd() * 0.05, spin: 0.2 + rnd() * 0.7 });
  }
  group.add(shards);

  // Black water over the reflected crystals
  const waterGeo = new THREE.PlaneGeometry(900, 640, 1, 1);
  waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uHue, uFlare;
      uniform vec3 uFog;
      ${NOISE}
      ${PALETTE}
      void main() {
        vec2 p = vW.xz;
        float w = fbm(p * 0.09 + vec2(uTime * 0.07, -uTime * 0.05));
        float rings = sin(length(p - vec2(0.0, -8.0)) * 0.62 - uTime * 2.0 - w * 5.0);
        float glint = pow(rings * 0.5 + 0.5, 14.0) * exp(-length(p - vec2(0.0, -8.0)) * 0.02);
        vec3 col = vec3(0.004, 0.003, 0.014) + spectrum(w * 2.0 + uHue) * glint * (0.07 + uFlare * 0.5);
        float d = length(vW - cameraPosition);
        col = mix(col, uFog, 1.0 - exp(-d * 0.0052));
        gl_FragColor = vec4(col, 0.5 + (1.0 - exp(-d * 0.006)) * 0.4);
      }`,
  }));
  water.position.set(0, WATER_Y, -230);
  water.renderOrder = 1;
  group.add(water);

  // Beams splitting from a crack in the roof
  const BEAMS = 9;
  const beamGeo = new THREE.PlaneGeometry(1, 1);
  beamGeo.translate(0, -0.5, 0);
  const beamInfo = new Float32Array(BEAMS * 2);
  for (let i = 0; i < BEAMS; i++) beamInfo.set([(i - (BEAMS - 1) / 2) / ((BEAMS - 1) / 2), i / BEAMS], i * 2);
  beamGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(beamInfo, 2));
  const beams = new THREE.InstancedMesh(beamGeo, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: uni,
    vertexShader: /* glsl */`
      attribute vec2 aInfo;
      uniform float uTime, uSpread;
      varying vec2 vUv;
      varying float vT;
      void main() {
        vUv = uv;
        vT = aInfo.y;
        float a = aInfo.x * (0.72 + uSpread * 0.24) + sin(uTime * 0.14 + aInfo.y * 6.0) * 0.035;
        vec2 q = vec2(position.x * (2.0 + (uv.y < 0.5 ? 16.0 : 0.0)), position.y * 190.0);
        float c = cos(a), s = sin(a);
        vec3 p = vec3(q.x * c - q.y * s, 76.0 + q.x * s + q.y * c, -70.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vT;
      uniform float uHue, uFlare;
      ${PALETTE}
      void main() {
        float a = smoothstep(0.0, 0.42, vUv.x) * smoothstep(1.0, 0.58, vUv.x) * smoothstep(0.0, 0.8, vUv.y);
        gl_FragColor = vec4(spectrum(vT + uHue) * a * (0.05 + uFlare * 0.2), 1.0);
      }`,
  }), BEAMS);
  beams.frustumCulled = false;
  beams.renderOrder = 2;
  group.add(beams);

  const motes = driftField({ count: 520, box: [140, 56, 96], center: [0, 8, -30], velocity: [0.2, 0.5, 0.1], size: 0.24, colors: ['#ff7ae0', '#7af0ff', '#b6ff7a', '#fff07a', '#9a7aff'], shape: SHAPE.GLOW, sway: 2.2, opacity: 0.7 });
  group.add(motes);

  let hue = 0;
  let hueKick = 0;
  let flare = 0;
  let spread = 0;
  let spreadTarget = 0;
  let flip = 0;
  let flipTarget = 0;
  const colors = [new THREE.Color(4, 0.9, 3.2), new THREE.Color(0.8, 3.4, 4), new THREE.Color(2.4, 4, 1), new THREE.Color(4, 3.4, 0.9), new THREE.Color(2, 1, 4.2)];

  const ring = (count) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 6.28;
      const sp = 14 + Math.random() * 22;
      particles.emit({
        x: 0, y: WATER_Y + 0.6, z: -8,
        vx: Math.cos(a) * sp, vy: 3 + Math.random() * 10, vz: Math.sin(a) * sp, g: 9, drag: 0.5,
        life: 1.4 + Math.random() * 0.8, size: 0.5 + Math.random() * 0.6, shape: SHAPE.SHARD, spin: a, spinV: 5,
        color: colors[i % colors.length],
      });
    }
  };

  return {
    key: 'prism',
    group,
    introCam: { yaw: -0.3, pitch: 0.16, dist: 72 },
    env: ['#35206a', '#07030f', '#ff9af0'],
    envIntensity: 0.6,
    bloom: { strength: 0.42, radius: 0.74, threshold: 0.9 },
    exposure: 1.04,
    vignette: 0.5,
    fog: new THREE.FogExp2(GLOOM.clone(), 0.0052),
    lights: {
      hemi: ['#e0c8ff', '#2a1a60', 0.72],
      key: ['#ffffff', 2.1, [4, 18, 18]],
      rim: ['#ff7ae0', 1.4, [-12, 5, -8]],
    },
    palette: {
      pieces: { I: '#5cf0ff', J: '#6d7cff', L: '#ffa64d', O: '#fff07a', S: '#7dff9a', T: '#e07aff', Z: '#ff5c8d' },
      garbage: '#3e3560',
      accent: '#ff9af0',
      frame: '#d9b8ff',
      frameBoost: 1.15,
      back: '#07041a',
      backOpacity: 0.86,
    },
    block: { mask: 'prism', metalness: 0.42, roughness: 0.14, glow: 0.5, rim: 0.34, pulse: 2.4 },
    dust: { shape: SHAPE.SHARD, count: 3, speed: 4, up: 1, g: 3, drag: 1.2, life: 0.7, size: 0.3, colors },
    hazardBurst: { shape: SHAPE.SHARD, count: 6, speed: 8, up: 3, g: 6, life: 0.9, size: 0.45, colors },
    burst: { shape: SHAPE.SHARD, count: 8, speed: 15, up: 2, g: 8, drag: 0.8, life: 1.15, size: 0.6, zv: 3, colors },
    debris: { g: 10, drag: 0.8, spread: 11, up: 5, zv: 12, spin: 15, life: 1.1 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      flare = Math.max(0, flare - dt * 1.2);
      hueKick *= Math.exp(-dt * 1.4);
      flip += (flipTarget - flip) * (1 - Math.exp(-dt * 4));
      hue = hueKick + flip * 0.5;
      uni.uHue.value = hue;
      uni.uFlare.value = flare + (ctx.high ?? 0) * 0.5;
      spread += (spreadTarget - spread) * (1 - Math.exp(-dt * 2.5));
      uni.uSpread.value = spread;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(motes, t, vs);
      for (let i = 0; i < SHARDS; i++) {
        const s = shardData[i];
        const a = s.a + t * s.sp * (1 + flare);
        dummy.position.set(Math.cos(a) * s.r, s.y + Math.sin(a * 2 + s.a) * 2.4, -38 + Math.sin(a) * s.r * 0.5);
        dummy.rotation.set(t * s.spin, s.a + t * s.spin * 0.7, 0);
        dummy.scale.set(s.s, s.s * 1.7, s.s);
        dummy.updateMatrix();
        shards.setMatrixAt(i, dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
    },
    on(e) {
      if (e.type === 'hazardWarn') { spreadTarget = 1; flare = Math.max(flare, 0.6); }
      if (e.type === 'hazardFire') { flipTarget = 1; flare = 1.4; ring(40); }
      if (e.type === 'hazardEnd') { flipTarget = 0; spreadTarget = 0; flare = 0.8; }
      if (e.type === 'clear') {
        flare = Math.min(1.5, flare + 0.3 + e.count * 0.16);
        hueKick += 0.07 * e.count;
        if (e.count >= 4) ring(70);
      }
    },
    onShow() { hue = 0; hueKick = 0; flare = 0; spread = 0; spreadTarget = 0; flip = 0; flipTarget = 0; },
  };
}
