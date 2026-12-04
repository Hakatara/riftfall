import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const MIST = new THREE.Color('#0d2e26');

// A dusk forest around one colossal hollow tree, whose glowing opening frames the well.
export function createGrove({ particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(17);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uGlow: { value: 0 }, uGrow: { value: 0 }, uFog: { value: MIST.clone() }, uThreat: { value: 0 } };

  const sky = dome(/* glsl */`
    uniform float uGlow;
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(vec3(0.03, 0.12, 0.09), vec3(0.005, 0.028, 0.04), smoothstep(-0.05, 0.6, h));
      float moon = max(0.0, dot(d, normalize(vec3(-0.34, 0.42, -0.84))));
      col += vec3(0.42, 0.62, 0.4) * pow(moon, 24.0) * 0.8;
      col += vec3(0.95, 1.05, 0.8) * smoothstep(0.9985, 0.999, moon) * 1.4;
      float canopy = fbm(vec2(atan(d.x, -d.z) * 6.0, h * 9.0) + uTime * 0.006);
      col *= mix(1.0, 0.2, smoothstep(0.34, 0.6, canopy) * smoothstep(0.12, 0.55, h));
      gl_FragColor = vec4(col + vec3(0.02, 0.07, 0.03) * uGlow, 1.0);
    }`, { uGlow: uni.uGlow });
  group.add(sky);

  // Forest floor with patches of glowing moss
  const groundGeo = new THREE.PlaneGeometry(800, 620, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uGlow;
      uniform vec3 uFog;
      ${NOISE}
      void main() {
        vec2 p = vW.xz;
        float n = fbm(p * 0.06);
        float m = fbm(p * 0.2 + 7.0);
        vec3 col = mix(vec3(0.012, 0.03, 0.018), vec3(0.035, 0.09, 0.045), n);
        col += vec3(0.03, 0.2, 0.13) * smoothstep(0.55, 0.72, m) * (0.2 + uGlow * 0.8 + sin(uTime * 0.5 + p.x * 0.1) * 0.05);
        col += vec3(0.1, 0.22, 0.06) * exp(-length(p - vec2(0.0, -105.0)) * 0.018) * (0.4 + uGlow);
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(mix(col, uFog, 1.0 - exp(-d * 0.0062)), 1.0);
      }`,
  }));
  ground.position.set(0, -16, -220);
  group.add(ground);

  // The Hollow: its opening is wide enough to stay visible around the well.
  const hollowMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vP; varying vec3 vW; void main(){ vP = position; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vP;
      varying vec3 vW;
      uniform float uTime, uGlow, uThreat;
      uniform vec3 uFog;
      ${NOISE}
      void main() {
        float ang = atan(vP.x, vP.z);
        vec2 q = vec2(ang * 88.0, vP.y + 104.0);
        float wob = (fbm(vec2(ang * 9.0, vP.y * 0.03)) - 0.5) * 0.3;
        float e = length(q / vec2(34.0, 58.0)) + wob;
        float grooves = fbm(vec2(ang * 30.0, vP.y * 0.016));
        vec3 bark = mix(vec3(0.016, 0.012, 0.009), vec3(0.085, 0.06, 0.038), grooves);
        bark += vec3(0.02, 0.07, 0.03) * smoothstep(0.55, 0.75, fbm(vec2(ang * 13.0, vP.y * 0.05)));
        float swirl = fbm(q * 0.05 + vec2(sin(uTime * 0.12), uTime * 0.1) + e * 2.0);
        vec3 calm = mix(vec3(0.015, 0.09, 0.06), vec3(0.3, 0.5, 0.17), swirl * swirl * (1.5 - e * 0.8));
        vec3 angry = mix(vec3(0.07, 0.015, 0.005), vec3(0.5, 0.17, 0.03), swirl * swirl);
        vec3 inner = mix(calm, angry, uThreat) * (0.8 + uGlow * 1.8);
        vec3 col = mix(bark, inner, smoothstep(1.0, 0.92, e));
        col += vec3(0.3, 0.55, 0.16) * smoothstep(1.3, 1.0, e) * smoothstep(0.92, 1.0, e) * (0.28 + uGlow * 0.7);
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(mix(col, uFog, (1.0 - exp(-d * 0.0036)) * 0.35), 1.0);
      }`,
  });
  const hollow = new THREE.Mesh(new THREE.CylinderGeometry(78, 102, 300, 72, 1, true), hollowMat);
  hollow.position.set(0, 114, -192);
  group.add(hollow);

  // Trees around the clearing
  const trunkGeo = new THREE.CylinderGeometry(0.42, 1, 1, 9, 6);
  trunkGeo.translate(0, 0.5, 0);
  const tp = trunkGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    const flare = 1 + (1 - y) ** 4 * 0.7;
    const bend = Math.sin(y * 3) * 0.12;
    tp.setXYZ(i, tp.getX(i) * flare * (0.9 + rnd() * 0.2) + bend, y, tp.getZ(i) * flare * (0.9 + rnd() * 0.2));
  }
  trunkGeo.computeVertexNormals();
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  const cp = crownGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const k = 0.88 + Math.sin(cp.getX(i) * 5 + cp.getY(i) * 3) * Math.cos(cp.getZ(i) * 4) * 0.16;
    cp.setXYZ(i, cp.getX(i) * k, cp.getY(i) * k * 0.62, cp.getZ(i) * k);
  }
  crownGeo.computeVertexNormals();
  const TREES = 64;
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x2f2319, roughness: 0.95, flatShading: true }), TREES);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: 0x1d4d2d, roughness: 0.9, flatShading: true, emissive: 0x06170c, emissiveIntensity: 0.8 }), TREES * 2);
  for (let i = 0; i < TREES; i++) {
    const x = (i % 2 ? 1 : -1) * (15 + rnd() * 120);
    const z = -14 - rnd() * 160;
    const h = 42 + rnd() * 46;
    const w = 1.5 + rnd() * 2.8;
    dummy.position.set(x, -16, z);
    dummy.rotation.set(0, rnd() * 6, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    for (let k = 0; k < 2; k++) {
      const s = 9 + rnd() * 13;
      dummy.position.set(x + (rnd() - 0.5) * 8, -16 + h * (0.82 + k * 0.14), z + (rnd() - 0.5) * 8);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      crowns.setMatrixAt(i * 2 + k, dummy.matrix);
    }
  }
  group.add(trunks, crowns);

  // Glowing mushrooms
  const stem = new THREE.CylinderGeometry(0.12, 0.2, 1, 7);
  stem.translate(0, 0.5, 0);
  const cap = new THREE.SphereGeometry(0.58, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.translate(0, 0.92, 0);
  const shroomMat = new THREE.ShaderMaterial({
    uniforms: { ...uni, uPulse: { value: 0 } },
    vertexShader: /* glsl */`
      varying float vY;
      varying float vH;
      void main() {
        vY = position.y;
        vH = fract(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vY;
      varying float vH;
      uniform float uPulse;
      void main() {
        vec3 tint = mix(vec3(0.12, 0.95, 0.8), vec3(0.55, 0.35, 1.0), step(0.6, vH));
        tint = mix(tint, vec3(0.9, 0.85, 0.25), step(0.88, vH));
        vec3 col = mix(tint * 0.16, tint * (1.0 + uPulse * 1.5), smoothstep(0.88, 0.96, vY));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const SHROOMS = 90;
  const shrooms = new THREE.InstancedMesh(mergeGeometries([stem, cap]), shroomMat, SHROOMS);
  for (let i = 0; i < SHROOMS; i++) {
    const s = 0.7 + rnd() * rnd() * 3.4;
    dummy.position.set((i % 2 ? 1 : -1) * (7 + rnd() * 66), -16, -5 - rnd() * 72);
    dummy.rotation.set((rnd() - 0.5) * 0.3, rnd() * 6, (rnd() - 0.5) * 0.3);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    shrooms.setMatrixAt(i, dummy.matrix);
  }
  group.add(shrooms);

  // Hanging vines sway overhead and reach down during the hazard warning
  const VINES = 54;
  const vineGeo = new THREE.PlaneGeometry(0.3, 1, 1, 10);
  vineGeo.translate(0, -0.5, 0);
  const vineInfo = new Float32Array(VINES * 4);
  for (let i = 0; i < VINES; i++) vineInfo.set([(i % 2 ? 1 : -1) * (7 + rnd() * 60), -8 - rnd() * 50, 18 + rnd() * 26, rnd() * 6.28], i * 4);
  vineGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(vineInfo, 4));
  const vines = new THREE.InstancedMesh(vineGeo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: uni,
    vertexShader: /* glsl */`
      attribute vec4 aInfo;
      uniform float uTime, uGrow;
      varying float vK;
      void main() {
        float k = -position.y;
        vK = k;
        float len = aInfo.z * (0.6 + uGrow * 0.75);
        vec3 p = vec3(aInfo.x + position.x + sin(uTime * 0.7 + aInfo.w + k * 3.0) * k * 1.2, 42.0 - k * len, aInfo.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vK;
      uniform float uThreat;
      void main() {
        vec3 c = mix(vec3(0.015, 0.05, 0.025), vec3(0.08, 0.34, 0.14), vK);
        c += mix(vec3(0.2, 0.7, 0.3), vec3(0.8, 0.36, 0.08), uThreat) * smoothstep(0.97, 1.0, vK) * 0.8;
        gl_FragColor = vec4(c, 1.0);
      }`,
  }), VINES);
  vines.frustumCulled = false;
  group.add(vines);

  // Moonlight through the canopy
  const rays = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 92), new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; varying float vI; void main(){ vUv = uv; vI = instanceMatrix[3].x; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      varying float vI;
      uniform float uTime;
      ${NOISE}
      void main() {
        float n = fbm(vec2(vUv.x * 5.0 + vI, vUv.y * 0.7 - uTime * 0.03));
        float a = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x) * smoothstep(0.0, 0.9, vUv.y) * n;
        gl_FragColor = vec4(vec3(0.5, 0.8, 0.5) * a * 0.17, 1.0);
      }`,
  }), 8);
  for (let i = 0; i < 8; i++) {
    dummy.position.set(-52 + i * 15 + rnd() * 6, 20, -24 - rnd() * 36);
    dummy.rotation.set(0, 0, 0.14 + rnd() * 0.12);
    dummy.scale.set(0.8 + rnd(), 1, 1);
    dummy.updateMatrix();
    rays.setMatrixAt(i, dummy.matrix);
  }
  rays.frustumCulled = false;
  rays.renderOrder = 1;
  group.add(rays);

  const fireflies = driftField({ count: 320, box: [130, 44, 86], center: [0, 2, -24], velocity: [0.2, 0.35, 0.1], size: 0.32, colors: ['#d8ff6a', '#9dff7a', '#ffe98a'], shape: SHAPE.GLOW, sway: 3.2, opacity: 1.5 });
  const leaves = driftField({ count: 340, box: [120, 60, 70], center: [0, 8, -18], velocity: [0.5, -1.2, 0.1], size: 0.26, colors: ['#3f7a35', '#6d8f2c', '#2f6a44'], shape: SHAPE.FLAKE, sway: 2.2, opacity: 0.5 });
  group.add(fireflies, leaves);

  let glow = 0;
  let grow = 0;
  let growTarget = 0;
  let threat = 0;
  let threatTarget = 0;
  const leafCol = new THREE.Color(0.5, 1.5, 0.45);
  const lightCol = new THREE.Color(2.4, 3.2, 0.9);

  const swarm = (n) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28; const sp = 6 + Math.random() * 26;
      particles.emit({
        x: (Math.random() - 0.5) * 26, y: -6 + Math.random() * 20, z: -46,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6 + 4, vz: 10 + Math.random() * 18,
        drag: 0.7, life: 1.8 + Math.random() * 1.4, size: 0.5 + Math.random() * 0.8, color: lightCol, shape: SHAPE.GLOW,
      });
    }
  };

  return {
    key: 'grove',
    group,
    introCam: { yaw: 0.34, pitch: 0.2, dist: 80 },
    env: ['#1f5d3e', '#0a1f14', '#d8ff9a'],
    envIntensity: 0.5,
    bloom: { strength: 0.46, radius: 0.72, threshold: 0.86 },
    exposure: 1.06,
    vignette: 0.46,
    fog: new THREE.FogExp2(MIST.clone(), 0.0062),
    lights: {
      hemi: ['#c9ffcf', '#1c3a22', 0.72],
      key: ['#fbffe8', 2, [-6, 18, 18]],
      rim: ['#9dff7a', 1.2, [12, 5, -8]],
    },
    palette: {
      pieces: { I: '#4fe6c4', J: '#4a9dff', L: '#ffab4a', O: '#f3e36b', S: '#86e34a', T: '#c88bff', Z: '#ff6a6a' },
      garbage: '#51503a',
      accent: '#a6ff7a',
      frame: '#9dff8a',
      frameBoost: 1.1,
      back: '#04170f',
      backOpacity: 0.84,
    },
    block: { mask: 'leaf', metalness: 0.18, roughness: 0.38, glow: 0.42, rim: 0.22, pulse: 1.4 },
    dust: { shape: SHAPE.FLAKE, count: 3, speed: 3, up: 1.5, g: 3, drag: 1.2, life: 0.9, size: 0.3, colors: [leafCol] },
    hazardBurst: { shape: SHAPE.FLAKE, count: 6, speed: 6, up: 5, g: 8, life: 1, size: 0.5, colors: [leafCol] },
    burst: { shape: SHAPE.FLAKE, count: 6, speed: 10, up: 3, g: 6, drag: 1.2, life: 1.4, size: 0.5, wobble: 2, zv: 2 },
    debris: { g: 9, drag: 1, spread: 8, up: 4, zv: 8, spin: 6, life: 1.2 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      glow = Math.max(0, glow - dt * 1.1);
      uni.uGlow.value = glow + (ctx.mid ?? 0) * 0.25;
      shroomMat.uniforms.uPulse.value = glow + (ctx.bass ?? 0) * 0.45 + Math.sin(t * 0.7) * 0.06;
      grow += (growTarget - grow) * (1 - Math.exp(-dt * 2.2));
      uni.uGrow.value = grow;
      threat += (threatTarget - threat) * (1 - Math.exp(-dt * 3));
      uni.uThreat.value = threat;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(fireflies, t, vs);
      tickDrift(leaves, t, vs);
    },
    on(e) {
      if (e.type === 'hazardWarn') { growTarget = 1; threatTarget = 1; }
      if (e.type === 'hazardFire' || e.type === 'hazardBlocked') { growTarget = 0; threatTarget = 0; }
      if (e.type === 'clear') {
        glow = Math.min(1.4, glow + 0.4 + e.count * 0.15);
        if (e.count >= 2) swarm(e.count * 12);
        if (e.count >= 4) swarm(70);
      }
    },
    onShow() { glow = 0; grow = 0; growTarget = 0; threat = 0; threatTarget = 0; },
  };
}
