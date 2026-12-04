import * as THREE from 'three';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

function gearGeometry(radius, teeth, depth) {
  const s = new THREE.Shape();
  const inner = radius * 0.86;
  const outer = radius;
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const pts = [[inner, 0], [inner, 0.25], [outer, 0.35], [outer, 0.65], [inner, 0.75]];
    pts.forEach(([r, k], idx) => {
      const a = a0 + k * step;
      const x = Math.cos(a) * r; const y = Math.sin(a) * r;
      if (i === 0 && idx === 0) s.moveTo(x, y); else s.lineTo(x, y);
    });
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, radius * 0.22, 0, Math.PI * 2, true);
  s.holes.push(hole);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * radius * 0.55, Math.sin(a) * radius * 0.55, radius * 0.14, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 1, curveSegments: 16 });
}

export function createForge({ stage, particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(23);
  const uni = { uTime: { value: 0 }, uHeat: { value: 0 } };
  const dummy = new THREE.Object3D();

  const sky = dome(/* glsl */`
    uniform float uHeat;
    void main() {
      float h = vDir.y;
      vec2 p = vDir.xz / (abs(h) + 0.25);
      float s = fbm(p * 1.3 + vec2(uTime * 0.03, -uTime * 0.05));
      s = mix(s, fbm(p * 2.7 - vec2(uTime * 0.04, 0.0) + s * 2.0), 0.5);
      vec3 base = mix(vec3(0.11, 0.015, 0.006), vec3(0.008, 0.005, 0.006), smoothstep(-0.03, 0.55, h));
      vec3 smoke = mix(vec3(0.03, 0.012, 0.01), vec3(0.38, 0.075, 0.015), smoothstep(0.42, 0.78, s) * smoothstep(0.65, -0.05, h));
      vec3 col = base + smoke * (0.42 + uHeat * 0.9);
      col += vec3(1.0, 0.24, 0.03) * pow(max(0.0, dot(vDir, normalize(vec3(0.0, 0.14, -1.0)))), 18.0) * (0.16 + uHeat * 1.1);
      gl_FragColor = vec4(col, 1.0);
    }`, { uHeat: uni.uHeat });
  group.add(sky);

  // Flowing lava sea
  const lavaGeo = new THREE.PlaneGeometry(700, 500, 1, 1);
  lavaGeo.rotateX(-Math.PI / 2);
  const lavaMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uHeat;
      ${NOISE}
      void main() {
        vec2 p = vW.xz * 0.05;
        vec2 flow = vec2(fbm(p + uTime * 0.04), fbm(p + 7.0 - uTime * 0.03));
        float n = fbm(p * 1.5 + flow * 2.6 + vec2(0.0, uTime * 0.06));
        float crack = smoothstep(0.4, 0.62, n);
        vec3 crust = vec3(0.024, 0.013, 0.012) * (0.6 + fbm(p * 7.0));
        vec3 hot = mix(vec3(1.0, 0.1, 0.006), vec3(2.3, 0.75, 0.05), smoothstep(0.55, 0.85, n));
        vec3 col = mix(crust, hot, crack) * (1.0 + uHeat * 0.8);
        float d = length(vW - cameraPosition);
        col = mix(col, vec3(0.13, 0.024, 0.008), 1.0 - exp(-d * 0.0052));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const lava = new THREE.Mesh(lavaGeo, lavaMat);
  lava.position.set(0, -17, -180);
  group.add(lava);

  // Volcano
  const volGeo = new THREE.ConeGeometry(95, 72, 96, 22, true);
  const vp = volGeo.attributes.position;
  for (let i = 0; i < vp.count; i++) {
    const x = vp.getX(i); const y = vp.getY(i); const z = vp.getZ(i);
    const k = 1 + (Math.sin(x * 0.2 + y * 0.3) * Math.cos(z * 0.25) * 0.09) + (rnd() - 0.5) * 0.04;
    const flare = y > 28 ? 1 + ((y - 28) * 0.42) / 8 : 1;
    vp.setXYZ(i, x * k * flare, Math.min(y, 26 + (y - 26) * 0.14), z * k * flare);
  }
  volGeo.computeVertexNormals();
  const volMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vP;
      varying vec3 vN;
      uniform float uTime, uHeat;
      ${NOISE}
      void main() {
        float ang = atan(vP.x, vP.z);
        float h = (vP.y + 36.0) / 64.0;
        float streams = fbm(vec2(ang * 7.0, vP.y * 0.02));
        float flow = fbm(vec2(ang * 18.0, vP.y * 0.09 + uTime * 0.35));
        float lava = smoothstep(0.54, 0.7, streams + flow * 0.3 - (1.0 - h) * 0.16);
        vec3 rock = vec3(0.012, 0.009, 0.01) * (0.6 + fbm(vP.xy * 0.4) * 1.2);
        rock += vec3(0.22, 0.03, 0.006) * smoothstep(0.42, 0.04, h) * 0.3;
        vec3 hot = mix(vec3(1.25, 0.12, 0.006), vec3(2.6, 0.72, 0.05), flow);
        vec3 col = mix(rock, hot, lava);
        col += vec3(2.8, 0.55, 0.05) * smoothstep(0.82, 1.0, h) * (0.8 + uHeat * 3.0);
        col = mix(col, vec3(0.13, 0.024, 0.008), 0.28);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const volcano = new THREE.Mesh(volGeo, volMat);
  volcano.position.set(0, 13, -210);
  group.add(volcano);
  const CRATER = new THREE.Vector3(0, 40, -210);

  // Smoke plume rising from the crater
  const plumeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime, uHeat;
      ${NOISE}
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * (2.8 - vUv.y * 1.5), vUv.y);
        float n = fbm(vec2(p.x * 3.5 + sin(vUv.y * 3.0 + uTime * 0.2) * 0.3, vUv.y * 3.0 - uTime * 0.17));
        float shape = smoothstep(0.75, 0.05, abs(p.x) * 2.1 + (1.0 - n) * 0.5) * smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        vec3 c = mix(vec3(1.8, 0.4, 0.05) * (1.0 + uHeat), vec3(0.06, 0.03, 0.03), smoothstep(0.0, 0.28, vUv.y));
        gl_FragColor = vec4(c, shape * 0.85);
      }`,
  });
  const plume = new THREE.Mesh(new THREE.PlaneGeometry(190, 210), plumeMat);
  plume.position.set(0, 148, -212);
  group.add(plume);

  // Basalt spires, lit from below by the sea
  const spireGeo = new THREE.ConeGeometry(1, 1, 7, 4);
  const sp = spireGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const y = sp.getY(i);
    if (y < 0.49) sp.setXYZ(i, sp.getX(i) * (0.85 + rnd() * 0.3), y, sp.getZ(i) * (0.85 + rnd() * 0.3));
  }
  spireGeo.computeVertexNormals();
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x1a1414, roughness: 0.92, metalness: 0.06, flatShading: true });
  const SPIRES = 46;
  const spires = new THREE.InstancedMesh(spireGeo, spireMat, SPIRES);
  for (let i = 0; i < SPIRES; i++) {
    const side = i % 2 ? 1 : -1;
    const dist = 13 + rnd() * 90;
    const h = 14 + rnd() * 44;
    dummy.position.set(side * dist, -17 + h * 0.42, -12 - rnd() * 110);
    dummy.rotation.set((rnd() - 0.5) * 0.2, rnd() * 6, (rnd() - 0.5) * 0.2);
    const w = 3 + rnd() * 6.4;
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    spires.setMatrixAt(i, dummy.matrix);
  }
  group.add(spires);

  // Giant machinery
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x4a3d33, metalness: 0.92, roughness: 0.38, emissive: 0x2a0800, emissiveIntensity: 0.55 });
  const gears = [
    { r: 13, teeth: 22, x: -31, y: 14, z: -26, speed: 0.13 },
    { r: 8.2, teeth: 14, x: -18.4, y: 19.5, z: -26, speed: -0.2 },
    { r: 15, teeth: 26, x: 32, y: 13, z: -34, speed: -0.095 },
    { r: 7, teeth: 12, x: 21, y: 22, z: -34, speed: 0.203 },
  ].map((g) => {
    const mesh = new THREE.Mesh(gearGeometry(g.r, g.teeth, 1.7), gearMat);
    mesh.position.set(g.x, g.y, g.z);
    group.add(mesh);
    return { ...g, mesh };
  });

  // Hammer and anvil strike in time with the music
  const metal = new THREE.MeshStandardMaterial({ color: 0x3c3a3a, metalness: 0.9, roughness: 0.42, emissive: 0x220500, emissiveIntensity: 0.7 });
  const anvil = new THREE.Group();
  const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(11, 2.2, 5), metal);
  anvilTop.position.y = 4.7;
  const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(1.1, 5.5, 8), metal);
  anvilHorn.rotation.z = Math.PI / 2;
  anvilHorn.position.set(8, 4.9, 0);
  const anvilBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4, 7, 6), metal);
  anvilBase.position.y = 0.4;
  anvil.add(anvilTop, anvilHorn, anvilBase);
  anvil.position.set(-22, -11.5, -14);
  group.add(anvil);
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(-37, -3, -14);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 19, 8), metal);
  handle.rotation.z = Math.PI / 2;
  handle.position.x = 9;
  const head = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.6, 4.4), metal);
  head.position.x = 17.2;
  hammerPivot.add(handle, head);
  group.add(hammerPivot);
  const strikePoint = new THREE.Vector3(-20, -5.6, -14);
  let lastStrike = -1;

  // Molten cascades on either side
  const cascadeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime;
      ${NOISE}
      void main() {
        float x = (vUv.x - 0.5) * 2.0;
        float n = fbm(vec2(vUv.x * 6.0, vUv.y * 3.0 + uTime * 1.3));
        float core = smoothstep(1.0, 0.25, abs(x) + (n - 0.5) * 0.9);
        vec3 c = mix(vec3(2.0, 0.22, 0.01), vec3(5.0, 2.4, 0.3), smoothstep(0.42, 0.75, n));
        gl_FragColor = vec4(c, core);
      }`,
  });
  const cascades = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.5, 80), cascadeMat, 2);
  [[-54, 20, -62], [58, 20, -74]].forEach((p, i) => {
    dummy.position.set(...p);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    cascades.setMatrixAt(i, dummy.matrix);
  });
  cascades.frustumCulled = false;
  group.add(cascades);

  const embers = driftField({ count: 700, box: [130, 70, 90], center: [0, 12, -24], velocity: [0.8, 5.8, 0.3], size: 0.25, colors: ['#ff8a2a', '#ffd071', '#ff4d12'], shape: SHAPE.GLOW, sway: 2.2, opacity: 1.5 });
  const ash = driftField({ count: 380, box: [120, 60, 80], center: [0, 8, -20], velocity: [1.1, -1.2, 0.2], size: 0.2, color: '#655b57', shape: SHAPE.FLAKE, sway: 2, opacity: 0.45 });
  group.add(embers, ash);

  let heat = 0;
  let quake = 0;
  const lavaOrange = new THREE.Color(4, 1.1, 0.08);
  const lavaYellow = new THREE.Color(5, 2.8, 0.4);

  const launchBombs = (n) => {
    for (let i = 0; i < n; i++) {
      const dirX = (Math.random() - 0.5) * 70;
      particles.emit({
        x: CRATER.x + (Math.random() - 0.5) * 16, y: CRATER.y, z: CRATER.z,
        vx: dirX, vy: 42 + Math.random() * 46, vz: Math.random() * 60,
        g: 34, life: 3.8 + Math.random(), size: 2.3 + Math.random() * 3.6,
        color: Math.random() < 0.5 ? lavaOrange : lavaYellow, shape: SHAPE.GLOW, shrink: 0.3,
      });
    }
  };

  return {
    key: 'forge',
    group,
    introCam: { yaw: 0.72, pitch: 0.12, dist: 76 },
    env: ['#401108', '#ff5a18', '#ffbd6e'],
    envIntensity: 0.4,
    bloom: { strength: 0.56, radius: 0.72, threshold: 0.9 },
    exposure: 1.0,
    vignette: 0.48,
    fog: new THREE.FogExp2(0x220805, 0.0048),
    lights: {
      hemi: ['#6a3a26', '#ff6a20', 0.95],
      key: ['#ffe9d6', 1.8, [8, 16, 18]],
      rim: ['#ff5a18', 1.6, [-10, -12, -8]],
    },
    palette: {
      pieces: { I: '#ffd23f', J: '#3f9bff', L: '#ff7a1a', O: '#fff1b8', S: '#2fd98a', T: '#c55bff', Z: '#f0281e' },
      garbage: '#4a3a36',
      accent: '#ff8c2b',
      frame: '#ff7a24',
      frameBoost: 1.3,
      back: '#160604',
      backOpacity: 0.74,
    },
    block: { mask: 'cracks', metalness: 0.35, roughness: 0.46, glow: 0.85, rim: 0.14, pulse: 3.2 },
    dust: { shape: SHAPE.SPARK, count: 4, speed: 9, up: 3, g: 26, drag: 0.5, life: 0.7, size: 0.5, colors: [new THREE.Color(4, 1.4, 0.2), new THREE.Color(5, 3, 0.8)] },
    hazardBurst: { shape: SHAPE.GLOW, count: 7, speed: 7, up: 8, g: 20, life: 1, size: 0.7, colors: [lavaOrange, lavaYellow] },
    burst: { shape: SHAPE.SPARK, count: 7, speed: 16, up: 5, g: 27, drag: 0.5, life: 1.1, size: 0.7, zv: 3, colors: [new THREE.Color(5, 1.6, 0.2), new THREE.Color(5, 3.2, 0.9), new THREE.Color(3, 0.5, 0.05)] },
    debris: { g: 26, drag: 0.35, spread: 11, up: 9, zv: 10, spin: 9, life: 1.3 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      heat = Math.max(0, heat - dt * 0.45);
      const h = heat + (ctx.bass ?? 0) * 0.12;
      uni.uHeat.value = h;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(embers, t, vs);
      tickDrift(ash, t, vs);
      for (const g of gears) g.mesh.rotation.z = t * g.speed;

      // Beat 0 of each two-bar cycle is the strike, matching the anvil in the music.
      const beat = ctx.beat ?? t * 1.8;
      const cycle = 8;
      const phase = ((beat % cycle) + cycle) % cycle;
      let angle;
      if (phase < 0.5) angle = -0.02 + phase * 0.2;
      else if (phase < 6.8) {
        const k = (phase - 0.5) / 6.3;
        angle = 0.08 + (1 - (1 - k) ** 2) * 0.95;
      } else {
        const k = (phase - 6.8) / 1.2;
        angle = 1.03 + 0.1 * Math.sin(k * 1.5) - k * k * k * 1.05;
      }
      hammerPivot.rotation.z = angle;
      const strikeIdx = Math.floor(beat / cycle);
      if (strikeIdx !== lastStrike && phase < 0.4) {
        lastStrike = strikeIdx;
        for (let i = 0; i < 26; i++) {
          particles.emit({
            x: strikePoint.x + (Math.random() - 0.5) * 3, y: strikePoint.y, z: strikePoint.z,
            vx: (Math.random() - 0.5) * 34, vy: 6 + Math.random() * 22, vz: (Math.random() - 0.3) * 18,
            g: 34, life: 0.7 + Math.random() * 0.8, size: 0.75 + Math.random() * 0.7,
            shape: SHAPE.SPARK, color: lavaYellow,
          });
        }
      }
      if (quake > 0) {
        quake -= dt;
        stage.addTrauma(dt * 0.3);
        if (Math.random() < dt * 26) launchBombs(1);
      }
      if (Math.random() < dt * 0.22) launchBombs(2);
    },
    on(e) {
      if (e.type === 'hazardWarn') { quake = e.time ?? 3; heat = 0.5; }
      if (e.type === 'hazardFire') { heat = 1.4; launchBombs(30); }
      if (e.type === 'hazardBlocked') quake = 0;
      if (e.type === 'clear') {
        heat = Math.min(1.5, heat + 0.1 * e.count);
        if (e.count >= 4) { heat = 1.5; launchBombs(40); }
      }
    },
    onShow() { heat = 0; quake = 0; },
  };
}
