import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const WATER = new THREE.Color('#0b4f6e');

const fadeGlsl = /* glsl */`
  vec3 waterFade(vec3 col, float dist, vec3 water) { return mix(col, water, 1.0 - exp(-dist * 0.012)); }`;

export function createReef({ stage, particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(11);
  const uni = { uTime: { value: 0 } };

  const sky = dome(/* glsl */`
    void main() {
      float h = vDir.y;
      vec3 deep = vec3(0.004, 0.035, 0.08);
      vec3 mid = vec3(0.01, 0.18, 0.28);
      vec3 top = vec3(0.1, 0.62, 0.72);
      vec3 col = mix(deep, mid, smoothstep(-0.35, 0.2, h));
      col = mix(col, top, smoothstep(0.15, 0.85, h));
      float ang = atan(vDir.x, vDir.z);
      float rays = fbm(vec2(ang * 7.0 + uTime * 0.05, uTime * 0.09));
      rays = smoothstep(0.42, 0.8, rays) * smoothstep(-0.1, 0.8, h);
      col += vec3(0.25, 0.65, 0.68) * rays * 0.55;
      float sun = pow(max(0.0, dot(vDir, normalize(vec3(0.1, 1.0, -0.25)))), 16.0);
      float ripple = 0.75 + 0.25 * sin(vDir.x * 70.0 + uTime) * sin(vDir.z * 70.0 - uTime * 1.2);
      col += vec3(0.75, 1.0, 0.95) * sun * 1.8 * ripple;
      gl_FragColor = vec4(col, 1.0);
    }`);
  group.add(sky);

  // Sand floor with animated caustics
  const floorGeo = new THREE.PlaneGeometry(520, 520, 120, 120);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = new THREE.ShaderMaterial({
    uniforms: { ...uni, uWater: { value: WATER.clone() } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      ${NOISE}
      void main() {
        vec3 p = position;
        p.y += (fbm(p.xz * 0.035) - 0.5) * 9.0;
        p.y += sin(p.x * 0.5) * cos(p.z * 0.45) * 0.14;
        vW = (modelMatrix * vec4(p, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime;
      uniform vec3 uWater;
      ${NOISE}
      ${fadeGlsl}
      float caustic(vec2 uv, float t) {
        vec2 p = mod(uv * 6.28318, 6.28318) - 250.0;
        vec2 i = p;
        float c = 1.0, inten = 0.005;
        for (int n = 0; n < 4; n++) {
          float tt = t * (1.0 - 3.5 / float(n + 1));
          i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
          c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
        }
        c /= 4.0;
        c = 1.17 - pow(c, 1.4);
        return pow(abs(c), 8.0);
      }
      void main() {
        float n = fbm(vW.xz * 0.1);
        vec3 sand = mix(vec3(0.16, 0.14, 0.1), vec3(0.42, 0.37, 0.25), n);
        float ca = caustic(vW.xz * 0.045, uTime * 0.55);
        vec3 col = sand * 0.42 + vec3(0.5, 0.95, 0.9) * ca * 0.8;
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(waterFade(col, d, uWater), 1.0);
      }`,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.position.y = -16;
  floor.position.z = -110;
  group.add(floor);

  // Kelp
  const kelpGeo = new THREE.PlaneGeometry(1.8, 44, 3, 26);
  kelpGeo.translate(0, 22, 0);
  const kelpMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...uni, uWater: { value: WATER.clone() } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying float vDist;
      varying float vSeed;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 p = position;
        float seed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
        vSeed = fract(seed);
        float h = p.y / 44.0;
        p.x *= 0.55 + 0.45 * sin(p.y * 1.5 + seed) ;
        p.x += sin(uTime * 0.7 + p.y * 0.16 + seed) * h * h * 7.0;
        p.z += cos(uTime * 0.5 + p.y * 0.11 + seed) * h * 2.5;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vDist = length(w.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vDist;
      varying float vSeed;
      uniform vec3 uWater;
      ${fadeGlsl}
      void main() {
        float vein = smoothstep(0.1, 0.0, abs(vUv.x - 0.5));
        vec3 c = mix(vec3(0.03, 0.2, 0.07), vec3(0.22, 0.5, 0.1), vUv.y + vSeed * 0.2);
        c += vec3(0.2, 0.42, 0.1) * vein * 0.5;
        gl_FragColor = vec4(waterFade(c, vDist, uWater), 1.0);
      }`,
  });
  const KELP = 70;
  const kelp = new THREE.InstancedMesh(kelpGeo, kelpMat, KELP);
  const m = new THREE.Matrix4();
  const dummy = new THREE.Object3D();
  for (let i = 0; i < KELP; i++) {
    const side = i % 2 ? 1 : -1;
    dummy.position.set(side * (13 + rnd() * 68), -19, -8 - rnd() * 90);
    dummy.rotation.y = rnd() * 3;
    const s = 0.7 + rnd() * 0.9;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    kelp.setMatrixAt(i, dummy.matrix);
  }
  kelp.frustumCulled = false;
  group.add(kelp);

  // Glowing tube coral
  const coralGeo = new THREE.CylinderGeometry(0.42, 0.24, 1, 8, 4, true);
  coralGeo.translate(0, 0.5, 0);
  const coralMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...uni, uPulse: { value: 0 }, uWater: { value: WATER.clone() } },
    vertexShader: /* glsl */`
      attribute vec3 aCol;
      varying vec3 vCol;
      varying float vH;
      varying float vDist;
      varying float vP;
      uniform float uTime;
      void main() {
        vec3 p = position;
        vH = uv.y;
        vCol = aCol;
        vP = instanceMatrix[3].x * 0.4;
        p.x += sin(uTime * 1.2 + vP) * vH * 0.1;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vDist = length(w.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vCol;
      varying float vH;
      varying float vDist;
      varying float vP;
      uniform float uTime, uPulse;
      uniform vec3 uWater;
      ${fadeGlsl}
      void main() {
        float g = pow(vH, 3.0) * (1.1 + 0.5 * sin(uTime * 1.4 + vP) + uPulse * 2.5);
        vec3 c = vCol * (0.14 + 0.2 * vH) + vCol * g * 2.2;
        gl_FragColor = vec4(mix(c, waterFade(c, vDist, uWater), 0.82), 1.0);
      }`,
  });
  const CORAL = 220;
  const coralCols = new Float32Array(CORAL * 3);
  const corals = ['#ff5a8f', '#ff9f43', '#c86bff', '#42ffd1', '#ffe066'].map((c) => new THREE.Color(c));
  const coralInst = new THREE.InstancedMesh(coralGeo, coralMat, CORAL);
  let ci = 0;
  for (let cluster = 0; cluster < 32; cluster++) {
    const cx = (cluster % 2 ? 1 : -1) * (10 + rnd() * 54);
    const cz = -4 - rnd() * 64;
    const col = corals[Math.floor(rnd() * corals.length)];
    const members = 5 + Math.floor(rnd() * 6);
    for (let k = 0; k < members && ci < CORAL; k++) {
      dummy.position.set(cx + (rnd() - 0.5) * 5, -16 + rnd() * 0.5, cz + (rnd() - 0.5) * 5);
      dummy.rotation.set((rnd() - 0.5) * 0.7, rnd() * 6, (rnd() - 0.5) * 0.7);
      const w = 0.6 + rnd() * 1.2;
      dummy.scale.set(w, 1.5 + rnd() * 3.5, w);
      dummy.updateMatrix();
      coralInst.setMatrixAt(ci, dummy.matrix);
      coralCols.set([col.r, col.g, col.b], ci * 3);
      ci++;
    }
  }
  coralGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(coralCols, 3));
  coralInst.count = ci;
  coralInst.frustumCulled = false;
  group.add(coralInst);

  // Rocks
  const rockGeo = new THREE.IcosahedronGeometry(1, 1);
  const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x24404a, roughness: 0.95, flatShading: true }), 46);
  for (let i = 0; i < 46; i++) {
    dummy.position.set((i % 2 ? 1 : -1) * (9 + rnd() * 75), -15.5, -6 - rnd() * 80);
    dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    const s = 1 + rnd() * 4;
    dummy.scale.set(s * (0.8 + rnd()), s * 0.7, s);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  group.add(rocks);

  // Fish schools
  const body = new THREE.SphereGeometry(0.34, 8, 6);
  body.scale(1.9, 0.72, 0.42);
  const tail = new THREE.ConeGeometry(0.28, 0.5, 4);
  tail.rotateZ(Math.PI / 2);
  tail.scale(1, 1, 0.25);
  tail.translate(-0.75, 0, 0);
  const fishGeo = mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()]);
  fishGeo.computeVertexNormals();
  const FISH = 150;
  const fish = new THREE.InstancedMesh(fishGeo, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.5, emissive: 0x114455, emissiveIntensity: 0.6 }), FISH);
  fish.frustumCulled = false;
  const fishData = [];
  const fishCols = ['#ffd166', '#ff8fab', '#7be0ff', '#b8f2e6'].map((c) => new THREE.Color(c));
  for (let i = 0; i < FISH; i++) {
    const school = i % 3;
    fishData.push({
      school,
      ox: (rnd() - 0.5) * 9, oy: (rnd() - 0.5) * 5, oz: (rnd() - 0.5) * 9,
      ph: rnd() * 6.28, sp: 0.8 + rnd() * 0.5,
    });
    fish.setColorAt(i, fishCols[school]);
  }
  group.add(fish);

  // Jellyfish
  const JELLY = 9;
  const jellyGlow = ['#ff7ad9', '#7ad7ff', '#b78cff', '#6bffd8'].map((c) => new THREE.Color(c));
  const bellGeo = new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const jellyCol = new Float32Array(JELLY * 4);
  const jelly = [];
  for (let i = 0; i < JELLY; i++) {
    const c = jellyGlow[i % 4];
    jellyCol.set([c.r, c.g, c.b, rnd() * 6.28], i * 4);
    jelly.push({
      x: (i % 2 ? 1 : -1) * (10 + rnd() * 24), y: -12 + rnd() * 26, z: -10 - rnd() * 38,
      s: 1.1 + rnd() * 1.5, speed: 0.5 + rnd() * 0.6, ph: rnd() * 6.28, boost: 0,
    });
  }
  bellGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(jellyCol, 4));
  const jellyMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { ...uni, uGlow: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 aInfo;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vC;
      varying float vH;
      uniform float uTime;
      void main() {
        vec3 p = position;
        float pulse = sin(uTime * 2.1 + aInfo.w);
        float xz = 1.0 + pulse * 0.2 * (1.0 - p.y);
        p.xz *= xz;
        p.y *= 1.0 - pulse * 0.12;
        vH = position.y;
        vC = aInfo.rgb;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vC;
      varying float vH;
      uniform float uGlow;
      void main() {
        float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        float rings = 0.8 + 0.2 * sin(vH * 30.0);
        vec3 c = vC * (f * 1.4 * rings + 0.08 + uGlow * 0.5);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const bells = new THREE.InstancedMesh(bellGeo, jellyMat, JELLY);
  bells.frustumCulled = false;
  bells.renderOrder = 2;
  group.add(bells);

  // Tentacles
  const strips = [];
  for (let k = 0; k < 8; k++) {
    const g = new THREE.PlaneGeometry(0.1, 5, 1, 16);
    g.translate(0, -2.5, 0);
    const a = (k / 8) * Math.PI * 2;
    g.translate(Math.cos(a) * 0.55, 0.05, Math.sin(a) * 0.55);
    strips.push(g);
  }
  const tentGeo = mergeGeometries(strips);
  tentGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(jellyCol, 4));
  const tentMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { ...uni },
    vertexShader: /* glsl */`
      attribute vec4 aInfo;
      varying vec3 vC;
      varying float vK;
      uniform float uTime;
      void main() {
        vec3 p = position;
        vK = -p.y / 5.0;
        p.x += sin(uTime * 1.6 + p.y * 1.4 + aInfo.w + position.z * 3.0) * vK * 0.65;
        p.z += cos(uTime * 1.3 + p.y * 1.1 + aInfo.w) * vK * 0.5;
        vC = aInfo.rgb;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      varying float vK;
      void main() { gl_FragColor = vec4(vC * (1.0 - vK) * 0.8, 1.0); }`,
  });
  const tentacles = new THREE.InstancedMesh(tentGeo, tentMat, JELLY);
  tentacles.frustumCulled = false;
  tentacles.renderOrder = 2;
  group.add(tentacles);

  // Manta ray gliding behind the well
  const mantaGeo = new THREE.PlaneGeometry(22, 15, 44, 22);
  mantaGeo.rotateX(-Math.PI / 2);
  const mantaMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...uni, uWater: { value: WATER.clone() } },
    vertexShader: /* glsl */`
      varying vec2 vP;
      varying float vDist;
      uniform float uTime;
      void main() {
        vec3 p = position;
        vP = p.xz;
        float w = abs(p.x);
        p.y += sin(uTime * 1.5 - w * 0.2) * w * w * 0.035;
        p.y += sin(uTime * 1.0 + p.z * 0.35) * 0.3;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vDist = length(wp.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vP;
      varying float vDist;
      uniform vec3 uWater;
      ${fadeGlsl}
      void main() {
        vec2 p = vP;
        float wing = pow(abs(p.x) / 11.0, 1.35) + abs(p.y + 1.5 * abs(p.x) * 0.1 - 0.4) / 5.2;
        float tail = step(p.y, 7.5) * step(0.0, p.y) * smoothstep(0.26, 0.1, abs(p.x));
        if (wing > 1.0 && tail < 0.5) discard;
        vec3 c = mix(vec3(0.02, 0.07, 0.12), vec3(0.08, 0.2, 0.28), abs(p.x) / 11.0);
        c += vec3(0.12, 0.5, 0.55) * smoothstep(0.86, 1.0, wing) * 0.6;
        gl_FragColor = vec4(waterFade(c, vDist, uWater), 1.0);
      }`,
  });
  const manta = new THREE.Mesh(mantaGeo, mantaMat);
  manta.frustumCulled = false;
  group.add(manta);
  let mantaBoost = 0;
  let mantaAngle = 2.1;

  // Light shafts
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { ...uni },
    vertexShader: 'varying vec2 vUv; varying float vI; void main(){ vUv = uv; vI = instanceMatrix[3].x; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying float vI; uniform float uTime;
      ${NOISE}
      void main() {
        float n = fbm(vec2(vUv.x * 6.0 + vI, vUv.y * 0.7 - uTime * 0.04));
        float a = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x) * smoothstep(0.0, 0.9, vUv.y);
        a *= n * (0.55 + 0.45 * sin(uTime * 0.4 + vI));
        gl_FragColor = vec4(vec3(0.42, 0.85, 0.85) * a * 0.34, 1.0);
      }`,
  });
  const rays = new THREE.InstancedMesh(new THREE.PlaneGeometry(10, 90), rayMat, 9);
  for (let i = 0; i < 9; i++) {
    dummy.position.set(-40 + i * 10 + rnd() * 5, 22, -22 - rnd() * 30);
    dummy.rotation.set(0, 0, -0.2 + rnd() * 0.15);
    dummy.scale.set(0.8 + rnd() * 1.1, 1, 1);
    dummy.updateMatrix();
    rays.setMatrixAt(i, dummy.matrix);
  }
  rays.frustumCulled = false;
  rays.renderOrder = 1;
  group.add(rays);

  // Rising bubbles and drifting plankton
  const bubbles = driftField({ count: 260, box: [110, 60, 80], center: [0, 8, -22], velocity: [0, 3.2, 0], size: 0.58, color: '#bff5ff', shape: SHAPE.BUBBLE, sway: 1.1, opacity: 0.55 });
  const plankton = driftField({ count: 900, box: [140, 70, 110], center: [0, 4, -28], velocity: [0.3, 0.2, 0.1], size: 0.14, color: '#a8fff0', shape: SHAPE.GLOW, sway: 1.6, opacity: 0.8 });
  group.add(bubbles, plankton);

  let excite = 0;
  let glow = 0;
  const schools = [{ a: 0 }, { a: 2.1 }, { a: 4.2 }];

  return {
    key: 'reef',
    group,
    introCam: { yaw: -0.95, pitch: 0.36, dist: 74 },
    env: ['#39b9c9', '#06283a', '#d8ffff'],
    envIntensity: 0.55,
    bloom: { strength: 0.42, radius: 0.72, threshold: 0.82 },
    exposure: 1.06,
    vignette: 0.42,
    fog: new THREE.FogExp2(WATER.clone(), 0.0065),
    lights: {
      hemi: ['#b5f0ff', '#274a60', 0.7],
      key: ['#ffffff', 2.1, [6, 20, 16]],
      rim: ['#49ffe0', 1.3, [-14, 6, -6]],
    },
    palette: {
      pieces: { I: '#35e8d4', J: '#4f8dff', L: '#ff9a4d', O: '#ffd95e', S: '#74e36a', T: '#d77bff', Z: '#ff5f8a' },
      garbage: '#47606b',
      accent: '#66fff0',
      frame: '#6ffff0',
      frameBoost: 1.15,
      back: '#04222d',
      backOpacity: 0.66,
    },
    block: { mask: 'pearl', metalness: 0.32, roughness: 0.22, glow: 0.3, rim: 0.26, pulse: 1.1 },
    dust: { shape: SHAPE.BUBBLE, count: 3, speed: 2.2, up: 2.2, g: -2.2, drag: 1.2, life: 1, size: 0.32, wobble: 1.6 },
    burst: { shape: SHAPE.BUBBLE, count: 5, speed: 7, up: 3.5, g: -5, drag: 1.7, life: 1.6, size: 0.48, wobble: 2.4, zv: 2 },
    debris: { g: -7, drag: 1.5, spread: 8, up: 4, zv: 9, spin: 5, life: 1.25 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      excite = Math.max(0, excite - dt * 0.8);
      glow = Math.max(0, glow - dt * 1.4);
      coralMat.uniforms.uPulse.value = glow + (ctx.bass ?? 0) * 0.3;
      jellyMat.uniforms.uGlow.value = glow;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(bubbles, t, vs);
      tickDrift(plankton, t, vs);

      // Schools swim along drifting loops, and scatter when you clear lines.
      for (let i = 0; i < 3; i++) schools[i].a += dt * (0.1 + 0.03 * i + excite * 0.6);
      for (let i = 0; i < FISH; i++) {
        const f = fishData[i];
        const a = schools[f.school].a;
        const cx = Math.cos(a + f.school) * (25 + f.school * 7);
        const cy = Math.sin(a * 1.7 + f.school) * 6 + (f.school - 1) * 7 + 2;
        const cz = -24 + Math.sin(a + f.school) * 16 - f.school * 7;
        const spread = 1 + excite * 2.6;
        dummy.position.set(cx + f.ox * spread + Math.sin(t * f.sp + f.ph) * 0.6, cy + f.oy * spread, cz + f.oz * spread);
        const dirA = a + f.school;
        const heading = Math.atan2(Math.cos(dirA) * 16, -Math.sin(dirA) * (25 + f.school * 7));
        dummy.rotation.set(0, heading - Math.PI / 2 + Math.sin(t * 9 * f.sp + f.ph) * 0.22, 0);
        dummy.scale.setScalar(0.75 + (i % 5) * 0.08);
        dummy.updateMatrix();
        fish.setMatrixAt(i, dummy.matrix);
      }
      fish.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < JELLY; i++) {
        const j = jelly[i];
        const pulse = Math.max(0, Math.sin(t * 2.1 + jellyCol[i * 4 + 3]));
        j.y += (j.speed * (0.2 + pulse * 1.4) + excite * 2) * dt;
        j.x += Math.sin(t * 0.3 + j.ph) * dt * 0.5;
        if (j.y > 24) j.y = -24;
        dummy.position.set(j.x, j.y, j.z);
        dummy.rotation.set(Math.sin(t * 0.5 + j.ph) * 0.14, 0, Math.cos(t * 0.4 + j.ph) * 0.14);
        dummy.scale.setScalar(j.s);
        dummy.updateMatrix();
        bells.setMatrixAt(i, dummy.matrix);
        tentacles.setMatrixAt(i, dummy.matrix);
      }
      bells.instanceMatrix.needsUpdate = true;
      tentacles.instanceMatrix.needsUpdate = true;

      mantaBoost = Math.max(0, mantaBoost - dt * 0.35);
      mantaAngle += dt * (0.07 + mantaBoost * 0.9);
      const R = 44;
      manta.position.set(Math.cos(mantaAngle) * R, 6 + Math.sin(mantaAngle * 2) * 4.5, -36 + Math.sin(mantaAngle) * 18);
      manta.rotation.set(0.14, -mantaAngle + Math.PI, Math.sin(mantaAngle) * 0.22);
    },
    on(e) {
      if (e.type === 'clear') {
        excite = Math.min(1, excite + 0.25 * e.count);
        glow = 1;
        if (e.count >= 4) {
          mantaBoost = 1;
          for (let i = 0; i < 70; i++) {
            particles.emit({
              x: (Math.random() - 0.5) * 34, y: -16, z: -4 - Math.random() * 16,
              vy: 8 + Math.random() * 14, g: -3, drag: 0.4, life: 2.4,
              size: 0.45 + Math.random() * 0.8, shape: SHAPE.BUBBLE, wobble: 2.5, alpha: 0.85,
              color: new THREE.Color('#bff5ff'),
            });
          }
        }
      }
    },
    onShow() { excite = 0; glow = 0; stage.fx.uDanger.value = 0; },
  };
}
