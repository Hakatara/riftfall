import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

const AIR = new THREE.Color().setRGB(0.42, 0.56, 0.74);

const tinted = (geo, hex) => {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
};

// One floating island: rocky underside, grassy top and a few pines, all one mesh.
function islandGeometry(rnd) {
  const rock = new THREE.ConeGeometry(1, 1.7, 10, 4);
  rock.rotateX(Math.PI);
  rock.translate(0, -0.85, 0);
  const rp = rock.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const y = rp.getY(i);
    if (y < -0.02 && y > -1.6) {
      const k = 0.82 + rnd() * 0.36;
      rp.setXYZ(i, rp.getX(i) * k, y + (rnd() - 0.5) * 0.12, rp.getZ(i) * k);
    }
  }
  rock.computeVertexNormals();
  tinted(rock, '#4d4a52');
  const top = tinted(new THREE.CylinderGeometry(1.04, 1, 0.16, 10), '#4f9a4a');
  const parts = [rock, top];
  for (let i = 0; i < 6; i++) {
    const a = rnd() * 6.28; const r = 0.2 + rnd() * 0.62;
    const h = 0.34 + rnd() * 0.3;
    const pine = new THREE.ConeGeometry(0.1 + h * 0.1, h, 6);
    pine.translate(Math.cos(a) * r, 0.08 + h / 2, Math.sin(a) * r);
    parts.push(tinted(pine, '#24613a'));
  }
  return mergeGeometries(parts);
}

// A chain of islands drifting above an endless sea of cloud, ringed by the Stormcrown citadel.
export function createStorm({ stage, particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(43);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uStorm: { value: 0 }, uBolt: { value: 0 }, uScroll: { value: 0 }, uFog: { value: AIR.clone() } };

  const sky = dome(/* glsl */`
    uniform float uStorm, uBolt;
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(vec3(0.42, 0.56, 0.74), vec3(0.08, 0.2, 0.48), smoothstep(-0.02, 0.42, h));
      col = mix(col, vec3(0.018, 0.05, 0.17), smoothstep(0.38, 0.95, h));
      float a = max(0.0, dot(d, normalize(vec3(-0.46, 0.5, -0.74))));
      col += vec3(1.0, 0.85, 0.6) * pow(a, 60.0) * 0.55;
      col += vec3(1.5, 1.3, 1.0) * smoothstep(0.9975, 0.9985, a);
      vec2 p = d.xz / (max(h, 0.0) + 0.3);
      float c = fbm(p * 1.2 + vec2(uTime * 0.016, uTime * 0.005));
      float c2 = fbm(p * 2.8 - vec2(uTime * 0.02, 0.0) + c * 2.0);
      float cover = smoothstep(0.46 - uStorm * 0.16, 0.74 - uStorm * 0.1, c * 0.7 + c2 * 0.35) * smoothstep(0.0, 0.1, h);
      vec3 cloud = mix(vec3(0.72, 0.76, 0.84), vec3(0.2, 0.23, 0.32), uStorm * 0.72 + c2 * 0.3);
      col = mix(col, cloud, cover * 0.86);
      col = mix(col, col * vec3(0.32, 0.36, 0.48), uStorm * 0.75);
      col += vec3(0.62, 0.72, 1.1) * uBolt * (0.2 + cover * 0.9);
      gl_FragColor = vec4(col, 1.0);
    }`, { uStorm: uni.uStorm, uBolt: uni.uBolt });
  group.add(sky);

  // Sea of cloud below, scrolling past
  const seaGeo = new THREE.PlaneGeometry(1100, 800, 1, 1);
  seaGeo.rotateX(-Math.PI / 2);
  const sea = new THREE.Mesh(seaGeo, new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uStorm, uBolt, uScroll;
      uniform vec3 uFog;
      ${NOISE}
      void main() {
        vec2 p = vW.xz * 0.018 + vec2(uTime * 0.012, uScroll * 0.018);
        float n = fbm(p + fbm(p * 1.7) * 1.2);
        float crest = smoothstep(0.34, 0.72, n);
        vec3 col = mix(vec3(0.2, 0.3, 0.46), vec3(0.8, 0.84, 0.9), crest);
        col = mix(col, col * vec3(0.3, 0.33, 0.42), uStorm * 0.78);
        col += vec3(0.5, 0.6, 1.0) * uBolt * crest * 0.65;
        float d = length(vW - cameraPosition);
        gl_FragColor = vec4(mix(col, uFog * (1.0 - uStorm * 0.6), 1.0 - exp(-d * 0.0042)), 1.0);
      }`,
  }));
  sea.position.set(0, -27, -300);
  group.add(sea);

  // Floating islands with waterfalls
  const islandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  const fallMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: uni,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform float uTime;
      ${NOISE}
      void main() {
        float x = (vUv.x - 0.5) * 2.0;
        float n = fbm(vec2(vUv.x * 7.0, vUv.y * 5.0 + uTime * 1.1));
        float a = smoothstep(1.0, 0.2, abs(x) * (0.8 + (1.0 - vUv.y) * 0.8) + (n - 0.5) * 0.9) * smoothstep(0.0, 0.7, vUv.y);
        gl_FragColor = vec4(vec3(0.5, 0.64, 0.78) * a * (0.3 + n * 0.5), 1.0);
      }`,
  });
  const LAYOUT = [
    [-27, 3, -32, 8, 1], [31, 7, -44, 11, 1], [-52, 14, -74, 16, 1], [62, -3, -92, 19, 1], [-92, -2, -126, 24, 0],
    [104, 20, -150, 26, 1], [-34, 26, -112, 11, 0], [38, 30, -128, 10, 0], [-146, 24, -190, 30, 0], [160, 2, -210, 32, 0],
    [-16, -13, -58, 5, 0], [22, -15, -66, 6, 0], [-70, -13, -48, 7, 0], [78, 22, -66, 6, 0],
  ];
  const geoPool = [islandGeometry(rnd), islandGeometry(rnd), islandGeometry(rnd)];
  const islands = LAYOUT.map(([x, y, z, s, fall], i) => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(geoPool[i % 3], islandMat);
    mesh.scale.setScalar(s);
    g.add(mesh);
    if (fall) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.2, 56), fallMat);
      pane.position.set(s * 0.72, -28, s * 0.4);
      g.add(pane);
    }
    g.position.set(x, y, z);
    g.rotation.y = rnd() * 6;
    group.add(g);
    return { g, y, ph: rnd() * 6.28, sp: 0.2 + rnd() * 0.25 };
  });

  // The citadel: towers on a great rock, under a slowly turning crown of light.
  const citadel = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x8e96ad, roughness: 0.82, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: 0xf0c060, metalness: 0.9, roughness: 0.3, emissive: 0x5a3400, emissiveIntensity: 0.8 });
  const base = new THREE.Mesh(geoPool[0], islandMat);
  base.scale.setScalar(48);
  citadel.add(base);
  [[0, 0, 13, 94], [-27, 8, 7, 58], [26, -6, 8, 66], [-12, -24, 5, 44], [14, 22, 5, 40], [-40, -14, 4, 30], [40, 14, 4, 32]].forEach(([x, z, r, h]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r, h, 12), stone);
    tower.position.set(x, h / 2, z);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.18, r * 2.6, 12), gold);
    roof.position.set(x, h + r * 1.3, z);
    citadel.add(tower, roof);
  });
  const crownMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 2.5, 1), fog: false });
  const crown = new THREE.Mesh(new THREE.TorusGeometry(62, 1.1, 8, 96), crownMat);
  crown.position.y = 92;
  crown.rotation.x = Math.PI / 2 - 0.16;
  citadel.add(crown);
  const SPIKES = 12;
  const spikes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(3.4, 0), crownMat, SPIKES);
  for (let i = 0; i < SPIKES; i++) {
    const a = (i / SPIKES) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 62, Math.sin(a) * 62, 0);
    dummy.rotation.set(0, 0, a);
    dummy.scale.set(1, 2.4, 1);
    dummy.updateMatrix();
    spikes.setMatrixAt(i, dummy.matrix);
  }
  crown.add(spikes);
  citadel.position.set(0, 4, -300);
  group.add(citadel);

  // Lightning bolts
  const BOLTS = 6;
  const SEGS = 30;
  const bolts = [];
  for (let i = 0; i < BOLTS; i++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SEGS * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(3, 3.4, 5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    line.frustumCulled = false;
    line.visible = false;
    group.add(line);
    bolts.push({ line, t: 0, dur: 0.2 });
  }
  let boltFlash = 0;
  const strike = (power = 1) => {
    const b = bolts.find((k) => !k.line.visible) ?? bolts[0];
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = side * (14 + Math.random() * 90);
    const z = -30 - Math.random() * 130;
    const pos = b.line.geometry.attributes.position;
    let px = x + (Math.random() - 0.5) * 30;
    for (let i = 0; i < SEGS; i++) {
      const k = i / (SEGS - 1);
      px += (x - px) * 0.08 + (Math.random() - 0.5) * 7;
      pos.setXYZ(i, px, 86 - k * 112, z + (Math.random() - 0.5) * 4);
    }
    pos.needsUpdate = true;
    b.line.material.opacity = 1;
    b.line.visible = true;
    b.t = 0;
    b.dur = 0.14 + Math.random() * 0.16;
    boltFlash = Math.max(boltFlash, 0.5 * power);
    stage.flash('#cfe0ff', 0.035 * power);
  };

  const wind = driftField({ count: 480, box: [190, 70, 120], center: [0, 8, -40], velocity: [20, -0.4, 0], size: 0.14, color: '#e4f0ff', shape: SHAPE.GLOW, sway: 1.6, opacity: 0.45 });
  const motes = driftField({ count: 280, box: [130, 60, 60], center: [0, 4, -18], velocity: [3.4, 0.3, 0], size: 0.28, color: '#ffffff', shape: SHAPE.GLOW, sway: 2, opacity: 0.18 });
  const rain = driftField({ count: 1100, box: [110, 70, 44], center: [0, 8, -14], velocity: [4, -46, 0], size: 0.11, color: '#c6dcff', shape: SHAPE.GLOW, sway: 0.2, opacity: 0 });
  group.add(wind, motes, rain);

  let storm = 0;
  let stormTarget = 0;
  let down = 0;
  let downTarget = 0;
  let scroll = 0;
  let nextBolt = 5;
  const sparkA = new THREE.Color(3, 3.6, 5);
  const sparkB = new THREE.Color(5, 4, 1.6);

  return {
    key: 'storm',
    group,
    introCam: { yaw: 0.5, pitch: 0.3, dist: 98 },
    env: ['#8fb4e0', '#39485f', '#ffffff'],
    envIntensity: 0.6,
    bloom: { strength: 0.38, radius: 0.7, threshold: 1.05 },
    exposure: 0.96,
    vignette: 0.4,
    fog: new THREE.FogExp2(AIR.clone(), 0.0034),
    lights: {
      hemi: ['#ffffff', '#51627f', 0.9],
      key: ['#fff4e0', 2.4, [-10, 20, 14]],
      rim: ['#9ad0ff', 1, [12, 4, -8]],
    },
    palette: {
      pieces: { I: '#2fd4ff', J: '#3f62ff', L: '#ff962e', O: '#ffd83d', S: '#3fdc6e', T: '#b35cff', Z: '#ff4158' },
      garbage: '#5c6678',
      accent: '#ffe08a',
      frame: '#e8f2ff',
      frameBoost: 1,
      back: '#071226',
      backOpacity: 0.86,
    },
    block: { mask: 'cloud', metalness: 0.3, roughness: 0.26, glow: 0.4, rim: 0.2, pulse: 2.2 },
    dust: { shape: SHAPE.GLOW, count: 4, speed: 4, up: 1.4, g: 1, drag: 1.6, life: 0.8, size: 0.4, colors: [new THREE.Color(1.6, 1.8, 2.2)] },
    hazardBurst: { shape: SHAPE.SPARK, count: 6, speed: 9, up: 3, g: 10, life: 0.7, size: 0.5, colors: [sparkA] },
    burst: { shape: SHAPE.SPARK, count: 7, speed: 17, up: 3, g: 10, drag: 0.6, life: 0.95, size: 0.68, zv: 3, colors: [sparkA, sparkB] },
    debris: { g: 5, drag: 0.9, spread: 12, up: 7, zv: 12, spin: 9, life: 1.2 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      storm += (stormTarget - storm) * (1 - Math.exp(-dt * 2));
      down += (downTarget - down) * (1 - Math.exp(-dt * 3));
      uni.uStorm.value = storm;
      scroll += dt * (5 + down * 22);
      uni.uScroll.value = scroll;
      boltFlash = Math.max(0, boltFlash - dt * 3.2);
      uni.uBolt.value = boltFlash;

      // During a downdraft the islands lift away, as if the well were dropping past them.
      for (const it of islands) {
        const bob = Math.sin(t * it.sp + it.ph) * 1.6;
        it.g.position.y = it.y + bob + down * (10 + (it.ph % 1) * 12);
        it.g.rotation.y += dt * 0.012;
      }
      citadel.rotation.y = t * 0.012;
      crown.rotation.z = t * 0.11;
      crownMat.color.setRGB(3.4, 2.5, 1).multiplyScalar(0.72 + (ctx.bass ?? 0) * 0.5);

      for (const b of bolts) {
        if (!b.line.visible) continue;
        b.t += dt;
        b.line.material.opacity = 1 - b.t / b.dur;
        if (b.t >= b.dur) b.line.visible = false;
      }
      nextBolt -= dt;
      if (nextBolt <= 0) {
        strike(0.6);
        stage.audio?.sfx('thunder');
        nextBolt = (stormTarget > 0.5 ? 2 : 9) + Math.random() * 7;
      }

      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(wind, t, vs);
      tickDrift(motes, t, vs);
      tickDrift(rain, t, vs);
      wind.material.uniforms.uOffset.value.y += dt * down * 70;
      rain.material.uniforms.uOpacity.value = 0.34 * storm;
      rain.visible = storm > 0.02;
    },
    on(e) {
      if (e.type === 'hazardWarn') { stormTarget = 1; strike(1); stage.audio?.sfx('thunder'); nextBolt = 1 + Math.random(); }
      if (e.type === 'hazardFire') { downTarget = 1; strike(1); }
      if (e.type === 'hazardEnd') { downTarget = 0; stormTarget = 0; }
      if (e.type === 'clear') {
        if (e.count >= 2) strike(0.7);
        if (e.count >= 4) {
          for (let i = 0; i < 5; i++) setTimeout(() => strike(1), i * 90);
          stage.audio?.sfx('thunder');
        }
      }
    },
    onShow() { storm = 0; stormTarget = 0; down = 0; downTarget = 0; boltFlash = 0; nextBolt = 5; },
  };
}
