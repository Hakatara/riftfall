import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const MURK = new THREE.Color('#1f050c');

// Recursive branches, baked into a single dead-tree mesh.
function deadTreeGeometry(rnd) {
  const parts = [];
  const m = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  const branch = (from, dir, len, rad, depth) => {
    const geo = new THREE.CylinderGeometry(rad * 0.62, rad, len, 5);
    geo.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    m.compose(from, q, new THREE.Vector3(1, 1, 1));
    geo.applyMatrix4(m);
    parts.push(geo);
    if (depth === 0) return;
    const tip = from.clone().addScaledVector(dir, len);
    const kids = depth > 2 ? 2 : 2 + Math.floor(rnd() * 2);
    for (let i = 0; i < kids; i++) {
      const nd = dir.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.5, (rnd() - 0.2) * 0.8, (rnd() - 0.5) * 1.5)).normalize();
      branch(tip, nd, len * (0.62 + rnd() * 0.16), rad * 0.62, depth - 1);
    }
  };
  branch(new THREE.Vector3(0, 0, 0), up.clone(), 1, 0.13, 4);
  return mergeGeometries(parts);
}

// A cathedral graveyard under a blood moon. The moon goes dark during eclipses.
export function createCrypt({ particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(83);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uEclipse: { value: 0 }, uRise: { value: 0 }, uPulse: { value: 0 }, uFog: { value: MURK.clone() } };

  const sky = dome(/* glsl */`
    uniform float uEclipse, uPulse;
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(vec3(0.3, 0.035, 0.05), vec3(0.075, 0.008, 0.024), smoothstep(-0.02, 0.34, h));
      col = mix(col, vec3(0.008, 0.002, 0.012), smoothstep(0.28, 0.85, h));
      vec3 g = floor(d * 170.0);
      float s = hash31(g);
      col += vec3(1.0, 0.8, 0.8) * step(0.99, s) * smoothstep(0.34, 0.05, length(fract(d * 170.0) - 0.5)) * smoothstep(0.1, 0.5, h) * 0.7;
      vec3 M = normalize(vec3(-0.24, 0.3, -0.92));
      float a = acos(clamp(dot(d, M), -1.0, 1.0));
      float R = 0.17;
      float disc = smoothstep(R, R - 0.004, a);
      vec2 q = vec2(dot(d, normalize(cross(M, vec3(0.0, 1.0, 0.0)))), d.y - M.y);
      float maria = fbm(q * 15.0 + 4.0);
      vec3 moon = mix(vec3(1.05, 0.12, 0.06), vec3(1.9, 0.42, 0.18), smoothstep(0.32, 0.68, maria)) * (0.92 + uPulse * 0.25);
      vec3 halo = vec3(0.85, 0.08, 0.06) * exp(-max(a - R, 0.0) * 6.0) * 0.55;
      vec3 corona = vec3(1.6, 0.42, 0.22) * exp(-abs(a - R) * 52.0);
      vec3 lit = col + halo;
      col = mix(lit, col * 0.32 + corona * 0.9, uEclipse);
      col = mix(col, mix(moon, vec3(0.012, 0.0, 0.004), uEclipse), disc);
      vec2 p = d.xz / (max(h, 0.0) + 0.24);
      float c = fbm(p * vec2(0.9, 2.2) + vec2(uTime * 0.018, 0.0));
      col = mix(col, vec3(0.03, 0.006, 0.012), smoothstep(0.5, 0.74, c) * smoothstep(0.02, 0.26, h) * 0.86);
      gl_FragColor = vec4(col, 1.0);
    }`, { uEclipse: uni.uEclipse, uPulse: uni.uPulse });
  group.add(sky);

  // Grave soil. Red cracks open up when the dead are about to rise.
  const groundGeo = new THREE.PlaneGeometry(900, 640, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uRise, uEclipse;
      uniform vec3 uFog;
      ${NOISE}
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
        vec2 p = vW.xz;
        vec3 col = mix(vec3(0.01, 0.005, 0.007), vec3(0.04, 0.018, 0.02), fbm(p * 0.14));
        float crack = smoothstep(0.05, 0.0, cells(p * 0.075));
        float fall = exp(-length(p + vec2(0.0, 8.0)) * 0.014);
        col += vec3(1.9, 0.14, 0.06) * crack * (uRise * (0.8 + 0.2 * sin(uTime * 9.0)) * fall + 0.03);
        float d = length(vW - cameraPosition);
        col = mix(col, uFog * (1.0 - uEclipse * 0.72), 1.0 - exp(-d * 0.0062));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  ground.position.set(0, -16, -240);
  group.add(ground);

  // Cathedral silhouette, with towers wide enough to frame the well
  const silhouette = new THREE.MeshStandardMaterial({ color: 0x120810, roughness: 1, flatShading: true });
  const cathedral = [];
  const box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); cathedral.push(g); };
  const spire = (r, h, x, y, z) => { const g = new THREE.ConeGeometry(r, h, 4); g.rotateY(Math.PI / 4); g.translate(x, y + h / 2, z); cathedral.push(g); };
  box(250, 96, 60, 0, -18, 0);
  spire(112, 58, 0, 78, 0);
  for (const side of [-1, 1]) {
    box(44, 150, 44, side * 88, -18, 8);
    spire(38, 92, side * 88, 132, 8);
    box(20, 104, 24, side * 50, -18, 26);
    spire(17, 54, side * 50, 86, 26);
    box(26, 74, 30, side * 142, -18, 4);
    spire(23, 46, side * 142, 56, 4);
    for (let i = 0; i < 5; i++) box(5, 66 - i * 9, 9, side * (118 + i * 11), -18, 22);
  }
  // Set off to the right, so the blood moon has open sky on the left.
  const cath = new THREE.Group();
  cath.add(new THREE.Mesh(mergeGeometries(cathedral), silhouette));
  cath.position.set(72, -5, -250);
  cath.scale.setScalar(0.62);
  group.add(cath);

  // Stained glass: rose windows on each tower, lancets along the nave
  const glassMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uPulse, uEclipse;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float petals = abs(cos(a * 4.0));
        float rim = 0.52 + 0.3 * petals;
        float tracery = smoothstep(0.02, 0.06, abs(r - rim)) * smoothstep(0.86, 0.8, r) * smoothstep(0.1, 0.14, r);
        float lead = tracery * smoothstep(0.02, 0.07, abs(fract(a * 1.273) - 0.5));
        vec3 c = mix(vec3(0.34, 0.02, 0.03), vec3(0.62, 0.2, 0.04), 1.0 - r);
        c *= lead * (0.55 + uPulse * 0.9 + 0.06 * sin(uTime * 2.6));
        gl_FragColor = vec4(c * (1.0 - uEclipse * 0.6), smoothstep(0.9, 0.86, r));
      }`,
  });
  for (const [x, y, z, s] of [[8, 56, 30.5, 11], [88, 58, 30.5, 11], [50, 56, 38.5, 5]]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(s * 2, s * 2), glassMat);
    w.position.set(x, y, z);
    cath.add(w);
  }
  // Pointed lancet windows, shaped in the shader so the arch and leading stay crisp
  const lancetMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uPulse, uEclipse;
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);
        float top = 1.0 - pow(max(0.0, (vUv.y - 0.72) / 0.28), 1.6);
        float inside = step(abs(p.x), top) * step(vUv.y, 1.0);
        float lead = step(0.14, abs(fract(vUv.y * 6.0) - 0.5)) * step(0.12, abs(p.x));
        vec3 c = mix(vec3(0.62, 0.05, 0.05), vec3(0.8, 0.3, 0.07), vUv.y) * lead;
        gl_FragColor = vec4(c * (0.5 + uPulse * 0.8) * (1.0 - uEclipse * 0.7), inside);
      }`,
  });
  const LANCETS = 10;
  const lancets = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 30), lancetMat, LANCETS);
  for (let i = 0; i < LANCETS; i++) {
    dummy.position.set(-26 + i * 14, 18, 30.4);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lancets.setMatrixAt(i, dummy.matrix);
  }
  cath.add(lancets);

  // Graves
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4a4348, roughness: 0.94, flatShading: true });
  const slab = new THREE.Shape();
  slab.moveTo(-0.5, 0); slab.lineTo(0.5, 0); slab.lineTo(0.5, 0.9);
  slab.absarc(0, 0.9, 0.5, 0, Math.PI, false);
  slab.lineTo(-0.5, 0);
  const slabGeo = new THREE.ExtrudeGeometry(slab, { depth: 0.2, bevelEnabled: false, curveSegments: 6 });
  slabGeo.deleteAttribute('uv');
  const crossA = new THREE.BoxGeometry(0.2, 1.7, 0.2);
  crossA.translate(0, 0.85, 0);
  const crossB = new THREE.BoxGeometry(0.9, 0.2, 0.2);
  crossB.translate(0, 1.2, 0);
  const crossGeo = mergeGeometries([crossA, crossB]);
  crossGeo.deleteAttribute('uv');
  const graveSpots = [];
  const makeGraves = (geo, count, scale) => {
    const mesh = new THREE.InstancedMesh(geo, stoneMat, count);
    for (let i = 0; i < count; i++) {
      const s = scale * (1.2 + rnd() * 1.5);
      const pos = [(i % 2 ? 1 : -1) * (7 + rnd() * 90), -16, -6 - rnd() * 130];
      dummy.position.set(...pos);
      dummy.rotation.set((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 0.3);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      graveSpots.push(pos);
    }
    group.add(mesh);
  };
  makeGraves(slabGeo, 76, 1);
  makeGraves(crossGeo, 44, 1.2);

  // Candles on some of the graves
  const CANDLES = 34;
  const flames = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 6, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.1, 0.6), fog: false }), CANDLES);
  for (let i = 0; i < CANDLES; i++) {
    const [x, , z] = graveSpots[Math.floor(rnd() * graveSpots.length)];
    dummy.position.set(x + (rnd() - 0.5) * 2, -15.3, z + 1.2);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1.5, 1);
    dummy.updateMatrix();
    flames.setMatrixAt(i, dummy.matrix);
  }
  group.add(flames);

  // Iron fence
  const PICKETS = 150;
  const pickets = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 5.4, 0.16), new THREE.MeshStandardMaterial({ color: 0x17141a, metalness: 0.8, roughness: 0.5 }), PICKETS);
  for (let i = 0; i < PICKETS; i++) {
    const side = i % 2 ? 1 : -1;
    dummy.position.set(side * (12 + Math.floor(i / 2) * 1.5), -13.3, -30 - (i % 7 === 0 ? 0.3 : 0));
    dummy.rotation.set(0, 0, (rnd() - 0.5) * 0.08);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pickets.setMatrixAt(i, dummy.matrix);
  }
  group.add(pickets);

  // Dead trees
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x140c0e, roughness: 1, flatShading: true });
  [deadTreeGeometry(rnd), deadTreeGeometry(rnd)].forEach((geo) => {
    const COUNT = 9;
    const trees = new THREE.InstancedMesh(geo, treeMat, COUNT);
    for (let i = 0; i < COUNT; i++) {
      const s = 12 + rnd() * 13;
      dummy.position.set((i % 2 ? 1 : -1) * (40 + rnd() * 90), -16, -44 - rnd() * 100);
      dummy.rotation.set(0, rnd() * 6, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trees.setMatrixAt(i, dummy.matrix);
    }
    group.add(trees);
  });

  // Rolling ground mist
  const mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(300, 20), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; varying float vI; void main(){ vUv = uv; vI = instanceMatrix[3].z; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vI;
      uniform float uTime, uEclipse;
      ${NOISE}
      void main() {
        float n = fbm(vec2(vUv.x * 9.0 + uTime * 0.05 + vI * 0.1, vUv.y * 2.2 - uTime * 0.03));
        float a = smoothstep(0.32, 0.72, n) * smoothstep(1.0, 0.25, vUv.y) * smoothstep(0.0, 0.14, vUv.y);
        gl_FragColor = vec4(mix(vec3(0.2, 0.035, 0.05), vec3(0.05, 0.03, 0.05), uEclipse), a * 0.42);
      }`,
  }), 7);
  for (let i = 0; i < 7; i++) {
    dummy.position.set((rnd() - 0.5) * 30, -9.5, -9 - i * 17);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mist.setMatrixAt(i, dummy.matrix);
  }
  mist.frustumCulled = false;
  mist.renderOrder = 1;
  group.add(mist);

  // Bats circling the moon, with wings flapped in the vertex shader
  const BATS = 42;
  const batGeo = new THREE.BufferGeometry();
  batGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0.12, 0.4, -0.2, 0, 0, 0.2, 0, 0,
    0, 0.12, -0.3, 0.2, 0, 0, -0.2, 0, 0,
    -0.2, 0, 0, -1.3, 0.1, 0.1, -0.2, 0, 0.3,
    -0.2, 0, 0, -1.3, 0.1, 0.1, -0.8, -0.1, -0.35,
    0.2, 0, 0, 1.3, 0.1, 0.1, 0.2, 0, 0.3,
    0.2, 0, 0, 1.3, 0.1, 0.1, 0.8, -0.1, -0.35,
  ]), 3));
  const bats = new THREE.InstancedMesh(batGeo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: uni,
    vertexShader: /* glsl */`
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.y += sin(uTime * 15.0 + instanceMatrix[3].x * 3.0) * abs(p.x) * 0.55;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.006, 0.002, 0.004, 1.0); }',
  }), BATS);
  bats.frustumCulled = false;
  const batData = [];
  for (let i = 0; i < BATS; i++) batData.push({ r: 12 + rnd() * 44, a: rnd() * 6.28, y: (rnd() - 0.5) * 30, sp: 0.2 + rnd() * 0.42, s: 1.1 + rnd() * 1.4, tilt: rnd() * 6.28 });
  group.add(bats);

  const souls = driftField({ count: 300, box: [130, 46, 90], center: [0, 3, -28], velocity: [0.1, 1.5, 0], size: 0.34, colors: ['#ff4a4a', '#ff8a6a', '#ffd0c0'], shape: SHAPE.GLOW, sway: 2.6, opacity: 0.8 });
  const ash = driftField({ count: 360, box: [120, 60, 70], center: [0, 8, -20], velocity: [0.6, -1, 0.1], size: 0.2, color: '#5a4247', shape: SHAPE.FLAKE, sway: 1.8, opacity: 0.42 });
  group.add(souls, ash);

  let eclipse = 0;
  let eclipseTarget = 0;
  let rise = 0;
  let riseTarget = 0;
  let pulse = 0;
  let scatter = 0;
  const soulCol = new THREE.Color(3.6, 0.5, 0.4);
  const paleCol = new THREE.Color(3.2, 2.2, 2.2);

  const raiseSouls = (n) => {
    for (let i = 0; i < n; i++) {
      const [x, , z] = graveSpots[Math.floor(Math.random() * graveSpots.length)];
      particles.emit({
        x, y: -15, z: Math.max(z, -60),
        vx: (Math.random() - 0.5) * 4, vy: 12 + Math.random() * 20, vz: Math.random() * 3,
        drag: 0.45, life: 1.6 + Math.random() * 1.4, size: 0.6 + Math.random() * 1, shape: SHAPE.GLOW,
        wobble: 3, color: Math.random() < 0.7 ? soulCol : paleCol,
      });
    }
  };

  return {
    key: 'crypt',
    group,
    introCam: { yaw: 0.46, pitch: 0.08, dist: 84 },
    env: ['#4a0c16', '#0a0206', '#ff6a50'],
    envIntensity: 0.42,
    bloom: { strength: 0.5, radius: 0.72, threshold: 0.88 },
    exposure: 1.03,
    vignette: 0.54,
    fog: new THREE.FogExp2(MURK.clone(), 0.0058),
    lights: {
      hemi: ['#ffb8b0', '#30101a', 0.62],
      key: ['#fff0ea', 2, [-8, 16, 18]],
      rim: ['#ff3a2a', 1.7, [12, 3, -8]],
    },
    palette: {
      pieces: { I: '#7fe3e0', J: '#6f7cff', L: '#ff9a3d', O: '#f5e08a', S: '#74d67d', T: '#c56bff', Z: '#ff3344' },
      garbage: '#66505a',
      accent: '#ff5a50',
      frame: '#ff5a4f',
      frameBoost: 1.15,
      back: '#0e0306',
      backOpacity: 0.76,
    },
    block: { mask: 'bone', metalness: 0.36, roughness: 0.42, glow: 0.48, rim: 0.2, pulse: 2.8 },
    dust: { shape: SHAPE.GLOW, count: 3, speed: 3, up: 2, g: -1, drag: 1.4, life: 0.8, size: 0.36, colors: [soulCol] },
    hazardBurst: { shape: SHAPE.GLOW, count: 7, speed: 7, up: 9, g: 12, life: 1, size: 0.65, colors: [soulCol, paleCol] },
    burst: { shape: SHAPE.GLOW, count: 6, speed: 11, up: 6, g: -4, drag: 1.2, life: 1.4, size: 0.6, wobble: 2.6, zv: 2, colors: [soulCol, paleCol] },
    debris: { g: 14, drag: 0.6, spread: 10, up: 5, zv: 9, spin: 8, life: 1.15 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      eclipse += (eclipseTarget - eclipse) * (1 - Math.exp(-dt * (eclipseTarget > 0 ? 5 : 2.2)));
      rise += (riseTarget - rise) * (1 - Math.exp(-dt * 3));
      pulse = Math.max(0, pulse - dt * 1.2);
      scatter = Math.max(0, scatter - dt * 0.5);
      uni.uEclipse.value = eclipse;
      uni.uRise.value = rise;
      uni.uPulse.value = pulse + (ctx.bass ?? 0) * 0.35;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(souls, t, vs);
      tickDrift(ash, t, vs);
      for (let i = 0; i < BATS; i++) {
        const b = batData[i];
        const a = b.a + t * b.sp * (1 + scatter * 2.4);
        const r = b.r * (1 + scatter * 0.9);
        dummy.position.set(-35 + Math.cos(a) * r, 44 + b.y * 0.6 + Math.sin(a * 2.1 + b.tilt) * 8, -135 + Math.sin(a) * r * 0.6);
        dummy.rotation.set(0.2, -a, Math.sin(a * 1.4) * 0.4);
        dummy.scale.setScalar(b.s);
        dummy.updateMatrix();
        bats.setMatrixAt(i, dummy.matrix);
      }
      bats.instanceMatrix.needsUpdate = true;
      if (rise > 0.3 && Math.random() < dt * 22) raiseSouls(1);
    },
    on(e) {
      if (e.type === 'hazardWarn') {
        if (e.hazardType === 'eruption') riseTarget = 1;
        scatter = 1;
      }
      if (e.type === 'hazardFire') {
        if (e.hazardType === 'eruption') { riseTarget = 0; raiseSouls(70); }
        if (e.hazardType === 'blackout') eclipseTarget = 1;
      }
      if (e.type === 'hazardBlocked') riseTarget = 0;
      if (e.type === 'hazardEnd') eclipseTarget = 0;
      if (e.type === 'clear') {
        pulse = Math.min(1.4, pulse + 0.3 + e.count * 0.16);
        if (e.count >= 2) raiseSouls(e.count * 8);
        if (e.count >= 4) { raiseSouls(60); scatter = 1; }
      }
    },
    onShow() { eclipse = 0; eclipseTarget = 0; rise = 0; riseTarget = 0; pulse = 0; scatter = 0; },
  };
}
