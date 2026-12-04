import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const HAZE = new THREE.Color('#b8552a');
const SUN_DIR = 'vec3(0.27, 0.1, -0.96)';

// A desert of sand fused into glass at sunset, with the bones of something enormous half buried.
export function createDunes({ particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(29);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uStorm: { value: 0 }, uPulse: { value: 0 }, uFog: { value: HAZE.clone() } };

  const sky = dome(/* glsl */`
    uniform float uStorm, uPulse;
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(vec3(0.88, 0.34, 0.1), vec3(0.46, 0.09, 0.2), smoothstep(0.0, 0.22, h));
      col = mix(col, vec3(0.05, 0.028, 0.15), smoothstep(0.16, 0.62, h));
      col = mix(col, vec3(0.016, 0.01, 0.05), smoothstep(0.55, 0.95, h));
      vec3 g = floor(d * 170.0);
      float s = hash31(g);
      col += vec3(1.0, 0.9, 0.8) * step(0.99, s) * smoothstep(0.34, 0.05, length(fract(d * 170.0) - 0.5)) * smoothstep(0.4, 0.8, h) * 0.8;
      float a = max(0.0, dot(d, normalize(${SUN_DIR})));
      col += vec3(1.0, 0.48, 0.14) * pow(a, 40.0) * (0.5 + uPulse * 0.5);
      col += vec3(1.0, 0.6, 0.22) * pow(a, 320.0) * 0.8;
      col = mix(col, vec3(2.3, 1.3, 0.5), smoothstep(0.9974, 0.9981, a));
      vec2 p = d.xz / (max(h, 0.0) + 0.22);
      float c = fbm(p * vec2(0.7, 1.9) + vec2(uTime * 0.012, 0.0));
      col += vec3(0.72, 0.26, 0.2) * smoothstep(0.5, 0.78, c) * smoothstep(0.02, 0.2, h) * smoothstep(0.75, 0.25, h) * 0.5;
      vec3 dust = mix(vec3(0.42, 0.21, 0.08), vec3(0.13, 0.065, 0.045), smoothstep(0.0, 0.6, h));
      col = mix(col, dust * (0.75 + fbm(p * 2.0 + uTime * 0.2) * 0.6), uStorm * 0.84);
      gl_FragColor = vec4(col, 1.0);
    }`, { uStorm: uni.uStorm, uPulse: uni.uPulse });
  group.add(sky);

  // Dunes: ridged noise in the vertex shader, flat near the well so nothing clips into it.
  const duneGeo = new THREE.PlaneGeometry(1000, 760, 220, 170);
  duneGeo.rotateX(-Math.PI / 2);
  const dunes = new THREE.Mesh(duneGeo, new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: /* glsl */`
      varying vec3 vW;
      ${NOISE}
      float dune(vec2 p) {
        float w = vnoise(p * vec2(0.008, 0.016) + vec2(p.y * 0.002, 0.0));
        float r = 1.0 - abs(2.0 * w - 1.0);
        return r * r * 36.0 + fbm(p * 0.02) * 6.0;
      }
      void main() {
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        wp.y += dune(wp.xz) * smoothstep(24.0, 135.0, length(wp.xz - vec2(0.0, 10.0)));
        vW = wp;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uStorm, uPulse;
      uniform vec3 uFog;
      ${NOISE}
      void main() {
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        if (N.y < 0.0) N = -N;
        vec3 S = normalize(${SUN_DIR});
        vec3 V = normalize(vW - cameraPosition);
        float diff = max(dot(N, normalize(S + vec3(0.0, 0.34, 0.0))), 0.0);
        float ripple = sin(vW.x * 0.85 + fbm(vW.xz * 0.05) * 9.0) * 0.5 + 0.5;
        vec3 sand = mix(vec3(0.06, 0.026, 0.09), vec3(0.72, 0.33, 0.13), smoothstep(0.02, 0.62, diff));
        sand *= 0.88 + ripple * 0.14;
        float sheen = pow(max(dot(reflect(V, N), S), 0.0), 22.0);
        vec3 col = sand + vec3(1.0, 0.52, 0.22) * sheen * (0.75 + uPulse * 0.9);
        vec2 gp = vW.xz * 6.0;
        vec2 g = floor(gp);
        float tw = 0.5 + 0.5 * sin(uTime * 3.0 + hash21(g + 3.0) * 40.0);
        float glint = smoothstep(0.42, 0.05, length(fract(gp) - 0.5));
        col += vec3(1.3, 1.0, 0.6) * step(0.982, hash21(g)) * glint * tw * (0.3 + sheen * 3.0 + uPulse);
        float d = length(vW - cameraPosition);
        col = mix(col, uFog, 1.0 - exp(-d * 0.0036));
        col = mix(col, vec3(0.3, 0.15, 0.06), uStorm * 0.66);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  dunes.position.set(0, -17, -270);
  group.add(dunes);

  // Far mesas fade into the haze
  const mesaGeo = new THREE.CylinderGeometry(0.72, 1, 1, 11, 5);
  mesaGeo.translate(0, 0.5, 0);
  const mp = mesaGeo.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const k = 0.82 + rnd() * 0.36;
    mp.setXYZ(i, mp.getX(i) * k, mp.getY(i), mp.getZ(i) * k);
  }
  mesaGeo.computeVertexNormals();
  const MESAS = 22;
  const mesas = new THREE.InstancedMesh(mesaGeo, new THREE.MeshStandardMaterial({ color: 0x6a2f1c, roughness: 0.96, flatShading: true }), MESAS);
  for (let i = 0; i < MESAS; i++) {
    const w = 24 + rnd() * 52;
    dummy.position.set((i % 2 ? 1 : -1) * (42 + rnd() * 390), -18, -250 - rnd() * 190);
    dummy.rotation.set(0, rnd() * 6, 0);
    dummy.scale.set(w, 28 + rnd() * 66, w);
    dummy.updateMatrix();
    mesas.setMatrixAt(i, dummy.matrix);
  }
  group.add(mesas);

  // Wind-cut stone arches
  const archMat = new THREE.MeshStandardMaterial({ color: 0x8a4526, roughness: 0.93, flatShading: true });
  [[-60, -66, 26, 0.5], [78, -128, 34, -0.6], [-112, -150, 40, 0.35]].forEach(([x, z, r, ry]) => {
    const geo = new THREE.TorusGeometry(r, r * 0.17, 8, 26, Math.PI);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + (rnd() - 0.5) * r * 0.05, p.getY(i) + (rnd() - 0.5) * r * 0.05, p.getZ(i) + (rnd() - 0.5) * r * 0.05);
    geo.computeVertexNormals();
    const arch = new THREE.Mesh(geo, archMat);
    arch.position.set(x, -18, z);
    arch.rotation.y = ry;
    group.add(arch);
  });

  // Ribcage of something long dead
  const RIBS = 16;
  const ribs = new THREE.InstancedMesh(new THREE.TorusGeometry(15, 0.85, 6, 20, Math.PI * 0.86), new THREE.MeshStandardMaterial({ color: 0xcdb48e, roughness: 0.72, emissive: 0x2a1408, emissiveIntensity: 0.5 }), RIBS);
  for (let i = 0; i < RIBS; i++) {
    const k = i / (RIBS - 1);
    const s = 0.55 + Math.sin(k * Math.PI) * 0.75;
    dummy.position.set(18 + k * 22, -19, -28 - k * 78);
    dummy.rotation.set(0.1, 0.5 + (i % 2) * Math.PI, 0.1);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    ribs.setMatrixAt(i, dummy.matrix);
  }
  group.add(ribs);

  // Obelisks with glowing glyph columns, which brighten as you clear lines
  const shaft = new THREE.CylinderGeometry(0.62, 1, 1, 4, 1);
  shaft.translate(0, 0.5, 0);
  const tip = new THREE.ConeGeometry(0.62, 0.14, 4);
  tip.translate(0, 1.07, 0);
  const obeliskMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: /* glsl */`
      varying vec3 vL;
      varying vec3 vW;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * size;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vL;
      varying vec3 vW;
      uniform float uTime, uPulse;
      uniform vec3 uFog;
      ${NOISE}
      void main() {
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        float lit = 0.25 + 0.75 * max(dot(N, normalize(${SUN_DIR})), 0.0);
        vec3 col = vec3(0.11, 0.055, 0.05) * lit;
        vec2 uv = vec2((vL.x + vL.z) * 0.9 + 0.5, vL.y * 0.42);
        vec2 cell = floor(uv);
        vec2 f = fract(uv);
        float glyph = step(0.5, hash21(cell + 2.0)) * step(0.28, f.x) * step(f.x, 0.72) * step(0.34, f.y) * step(f.y, 0.66);
        float sweep = 0.6 + 0.4 * sin(uTime * 1.4 - vL.y * 0.25);
        col += vec3(1.5, 0.72, 0.18) * glyph * sweep * (0.34 + uPulse * 1.5) * step(vL.y, 30.0) * step(abs(vL.x + vL.z), 0.56);
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(mix(col, uFog, 1.0 - exp(-d * 0.0036)), 1.0);
      }`,
  });
  const OBELISKS = 12;
  const obelisks = new THREE.InstancedMesh(mergeGeometries([shaft, tip]), obeliskMat, OBELISKS);
  for (let i = 0; i < OBELISKS; i++) {
    const w = 2.4 + rnd() * 1.8;
    dummy.position.set((i % 2 ? 1 : -1) * (15 + rnd() * 64), -18, -14 - rnd() * 88);
    dummy.rotation.set((rnd() - 0.5) * 0.08, Math.PI / 4 + (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.08);
    dummy.scale.set(w, 22 + rnd() * 30, w);
    dummy.updateMatrix();
    obelisks.setMatrixAt(i, dummy.matrix);
  }
  group.add(obelisks);

  // Wall of blowing sand behind the well, for the sandstorm hazard
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(320, 130), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uStorm;
      ${NOISE}
      void main() {
        float n = fbm(vUv * vec2(6.0, 3.0) + vec2(-uTime * 0.55, uTime * 0.06));
        float n2 = fbm(vUv * vec2(14.0, 7.0) + vec2(-uTime * 1.1, 0.0) + n * 2.0);
        float a = smoothstep(0.22, 0.72, n * 0.7 + n2 * 0.4) * uStorm * 0.62;
        gl_FragColor = vec4(mix(vec3(0.46, 0.22, 0.07), vec3(0.92, 0.55, 0.23), n2), a);
      }`,
  }));
  wall.position.set(0, 12, -13);
  wall.renderOrder = 1;
  wall.visible = false;
  group.add(wall);

  const streams = driftField({ count: 900, box: [190, 16, 120], center: [0, -11, -34], velocity: [10, 0.3, 0.8], size: 0.13, colors: ['#ffcf8a', '#ffb066'], shape: SHAPE.GLOW, sway: 0.7, opacity: 0.6 });
  const stormSand = driftField({ count: 1100, box: [130, 60, 34], center: [0, 8, -10], velocity: [46, 0.8, 0], size: 0.18, colors: ['#ffd8a0', '#d98a4a'], shape: SHAPE.GLOW, sway: 1.8, opacity: 0 });
  group.add(streams, stormSand);

  let pulse = 0;
  let storm = 0;
  let stormTarget = 0;
  const glassA = new THREE.Color(3.4, 2.1, 0.8);
  const glassB = new THREE.Color(1.6, 2.8, 3);
  const sandCol = new THREE.Color(2.2, 1.3, 0.55);

  const glassBurst = (n) => {
    for (let i = 0; i < n; i++) {
      particles.emit({
        x: (Math.random() - 0.5) * 60, y: -16, z: -6 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 8, vy: 10 + Math.random() * 24, vz: Math.random() * 6,
        g: 18, life: 1.6 + Math.random(), size: 0.4 + Math.random() * 0.7,
        shape: SHAPE.SHARD, spin: Math.random() * 6, spinV: 6, color: Math.random() < 0.6 ? glassA : glassB,
      });
    }
  };

  return {
    key: 'dunes',
    group,
    introCam: { yaw: -0.5, pitch: 0.22, dist: 90 },
    env: ['#7a3a2a', '#2a1020', '#ffcf8a'],
    envIntensity: 0.55,
    bloom: { strength: 0.44, radius: 0.72, threshold: 1.0 },
    exposure: 1,
    vignette: 0.44,
    fog: new THREE.FogExp2(HAZE.clone(), 0.0036),
    lights: {
      hemi: ['#ffd9b0', '#4a2030', 0.75],
      key: ['#fff0d8', 2, [10, 14, 18]],
      rim: ['#ff9a4a', 1.5, [-12, 3, -8]],
    },
    palette: {
      pieces: { I: '#35d7e8', J: '#4a6dff', L: '#ff8a2c', O: '#ffe680', S: '#58d68a', T: '#c46bf0', Z: '#f0443a' },
      garbage: '#6a5240',
      accent: '#ffc266',
      frame: '#ffcf8a',
      frameBoost: 1.05,
      back: '#160a08',
      backOpacity: 0.86,
    },
    block: { mask: 'sand', metalness: 0.5, roughness: 0.2, glow: 0.36, rim: 0.24, pulse: 1.6 },
    dust: { shape: SHAPE.GLOW, count: 4, speed: 5, up: 1, g: 3, drag: 1.6, life: 0.7, size: 0.32, colors: [sandCol] },
    hazardBurst: { shape: SHAPE.GLOW, count: 6, speed: 8, up: 2, g: 5, life: 0.9, size: 0.5, colors: [sandCol] },
    burst: { shape: SHAPE.SHARD, count: 7, speed: 14, up: 4, g: 16, drag: 0.7, life: 1.1, size: 0.56, zv: 3 },
    debris: { g: 16, drag: 0.7, spread: 10, up: 6, zv: 11, spin: 14, life: 1.1 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      pulse = Math.max(0, pulse - dt * 1.2);
      uni.uPulse.value = pulse + (ctx.bass ?? 0) * 0.18;
      storm += (stormTarget - storm) * (1 - Math.exp(-dt * (stormTarget > 0 ? 2.4 : 1.4)));
      uni.uStorm.value = storm;
      wall.visible = storm > 0.01;
      stormSand.visible = storm > 0.01;
      stormSand.material.uniforms.uOpacity.value = storm * 0.8;
      streams.material.uniforms.uOpacity.value = 0.6 + storm * 0.4;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(streams, t, vs);
      tickDrift(stormSand, t, vs);
    },
    on(e) {
      if (e.type === 'hazardWarn') stormTarget = 0.45;
      if (e.type === 'hazardFire') stormTarget = 1;
      if (e.type === 'hazardEnd') stormTarget = 0;
      if (e.type === 'clear') {
        pulse = Math.min(1.4, pulse + 0.35 + e.count * 0.16);
        if (e.count >= 2) glassBurst(e.count * 10);
        if (e.count >= 4) glassBurst(50);
      }
    },
    onShow() { pulse = 0; storm = 0; stormTarget = 0; },
  };
}
