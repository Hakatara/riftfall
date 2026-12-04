import * as THREE from 'three';
import { SHAPE } from '../particles.js';
import { NOISE, dome, driftField, tickDrift, seededRandom } from './common.js';

export function createVoid({ stage, particles }) {
  const group = new THREE.Group();
  const rnd = seededRandom(71);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uRage: { value: 0 }, uPurity: { value: 0 } };

  const sky = dome(/* glsl */`
    uniform float uRage;
    uniform float uPurity;
    void main() {
      vec3 d = normalize(vDir);
      float ang = atan(d.x, -d.z);
      float r = acos(clamp(-d.z, -1.0, 1.0));
      float swirl = ang * 2.0 + r * 5.0 - uTime * 0.05;
      vec2 sp = vec2(cos(swirl), sin(swirl)) * (0.5 + r * 2.0);
      float n = fbm(sp * 1.5 + vec2(0.0, -uTime * 0.03));
      float n2 = fbm(sp * 3.2 + n * 2.5);
      vec3 neb = mix(vec3(0.004, 0.0, 0.014), vec3(0.075, 0.005, 0.13), smoothstep(0.35, 0.75, n));
      neb += mix(vec3(0.0, 0.1, 0.35), vec3(0.9, 0.05, 0.3), uRage) * smoothstep(0.55, 0.85, n2) * 0.2;
      vec3 g = floor(d * 160.0);
      float s = hash31(g);
      float starDot = smoothstep(0.34, 0.05, length(fract(d * 160.0) - 0.5));
      vec3 stars = vec3(0.95, 0.9, 1.2) * step(0.985, s) * starDot * 1.3 * (0.5 + 0.5 * sin(uTime + s * 60.0));
      vec3 col = neb + stars;
      vec3 pure = mix(vec3(0.03, 0.09, 0.24), vec3(0.34, 0.2, 0.46), smoothstep(0.3, 0.8, n)) + stars * 1.5;
      col = mix(col, pure, uPurity);
      gl_FragColor = vec4(col, 1.0);
    }`, { uRage: uni.uRage, uPurity: uni.uPurity });
  group.add(sky);

  // Accretion disk
  const diskMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: uni,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vP;
      uniform float uTime, uRage, uPurity;
      ${NOISE}
      void main() {
        float r = length(vP) / 95.0;
        float a = atan(vP.y, vP.x);
        float spiral = a * 3.0 + log(max(r, 0.02)) * 9.0 + uTime * 0.5;
        float n = fbm(vec2(cos(spiral), sin(spiral)) * 2.0 + r * 5.0);
        float band = smoothstep(0.2, 0.32, r) * smoothstep(1.0, 0.42, r);
        vec3 hot = mix(vec3(0.16, 0.06, 0.8), vec3(1.0, 0.09, 0.2), uRage);
        vec3 c = mix(hot * 0.25, hot, smoothstep(0.4, 0.75, n)) * band * smoothstep(0.32, 0.75, n);
        c *= 1.0 - uPurity * 0.72;
        gl_FragColor = vec4(c * 0.8, 1.0);
      }`,
  });
  const disk = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), diskMat);
  disk.position.set(0, 3, -62);
  disk.rotation.set(-0.72, 0.1, 0);
  disk.renderOrder = -5;
  group.add(disk);

  // Stolen pieces of the earlier realms orbit the Warden
  const debrisMat = new THREE.MeshStandardMaterial({ roughness: 0.52, metalness: 0.45, flatShading: true });
  const makeKind = (geo, count, col, emissive) => {
    const mat = debrisMat.clone();
    mat.color.set(col);
    mat.emissive.set(emissive);
    mat.emissiveIntensity = 0.16;
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    group.add(mesh);
    const items = [];
    for (let i = 0; i < count; i++) {
      items.push({
        r: 30 + rnd() * 66, a: rnd() * 6.28, y: (rnd() - 0.5) * 48,
        s: 0.8 + rnd() * 3, sp: 0.018 + rnd() * 0.04, rx: rnd() * 3, ry: rnd() * 3, spin: 0.15 + rnd() * 0.5,
      });
    }
    return { mesh, items };
  };
  const kinds = [
    makeKind(new THREE.IcosahedronGeometry(1, 0), 36, '#2a2636', '#2b1450'),
    makeKind(new THREE.ConeGeometry(0.7, 2.3, 7), 14, '#26485a', '#ff4f8d'),
    makeKind(new THREE.DodecahedronGeometry(1, 0), 14, '#231412', '#ff5a12'),
    makeKind(new THREE.CylinderGeometry(0.2, 0.7, 2.6, 6), 14, '#7fb6dc', '#2d9ce6'),
    makeKind(new THREE.BoxGeometry(1.1, 2.6, 1.1), 14, '#161427', '#ff3bd0'),
  ];

  const inflow = driftField({ count: 1100, box: [170, 90, 110], center: [0, 3, -28], velocity: [0, 0, -6.5], size: 0.2, colors: ['#b18cff', '#6bd7ff', '#ff5ec4'], shape: SHAPE.GLOW, sway: 2.4, opacity: 0.55 });
  const motes = driftField({ count: 240, box: [90, 50, 50], center: [0, 2, -6], velocity: [0.2, 0.7, 0], size: 0.36, colors: ['#8d7bff', '#ff74d6'], shape: SHAPE.FLAKE, sway: 1.5, opacity: 0.25 });
  group.add(inflow, motes);

  // Lightning arcs pool
  const ARCS = 5;
  const arcs = [];
  for (let i = 0; i < ARCS; i++) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(26 * 3), 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.visible = false;
    group.add(line);
    arcs.push({ line, t: 0, dur: 0.2 });
  }
  const arcColor = new THREE.Color(1, 0.5, 1.8);
  const zap = (from, to, color = arcColor) => {
    const a = arcs.find((k) => !k.line.visible) ?? arcs[0];
    const pos = a.line.geometry.attributes.position;
    for (let i = 0; i < 26; i++) {
      const k = i / 25;
      const jitter = Math.sin(k * Math.PI) * 5;
      pos.setXYZ(i,
        from.x + (to.x - from.x) * k + (Math.random() - 0.5) * jitter,
        from.y + (to.y - from.y) * k + (Math.random() - 0.5) * jitter,
        from.z + (to.z - from.z) * k + (Math.random() - 0.5) * jitter);
    }
    pos.needsUpdate = true;
    a.line.material.color.copy(color);
    a.line.material.opacity = 1;
    a.line.visible = true;
    a.t = 0;
    a.dur = 0.16 + Math.random() * 0.14;
  };

  let rage = 0;
  let rageTarget = 0;
  let purity = 0;
  let purityTarget = 0;

  const theme = {
    key: 'void',
    group,
    introCam: { yaw: 0, pitch: -0.1, dist: 24 },
    env: ['#25124a', '#08030f', '#b18cff'],
    envIntensity: 0.42,
    bloom: { strength: 0.42, radius: 0.72, threshold: 0.92 },
    exposure: 1.02,
    vignette: 0.55,
    fog: new THREE.FogExp2(0x07020f, 0.0034),
    lights: {
      hemi: ['#a58cff', '#2a1050', 0.6],
      key: ['#ffffff', 2.1, [6, 16, 18]],
      rim: ['#ff4fb0', 1.2, [-10, 6, -10]],
    },
    palette: {
      pieces: { I: '#7ee8ff', J: '#6c7bff', L: '#ff9d6b', O: '#f8e27a', S: '#7bffb0', T: '#c27bff', Z: '#ff5c9c' },
      garbage: '#2d2147',
      accent: '#b78cff',
      frame: '#b78cff',
      frameBoost: 1.2,
      back: '#04010a',
      backOpacity: 0.72,
    },
    block: { mask: 'rune', metalness: 0.4, roughness: 0.3, glow: 0.55, rim: 0.2, pulse: 2.2 },
    dust: { shape: SHAPE.SHARD, count: 3, speed: 5, up: 1, g: 2, drag: 1.2, life: 0.75, size: 0.32, colors: [new THREE.Color(1.4, 0.8, 3)] },
    hazardBurst: { shape: SHAPE.SHARD, count: 6, speed: 8, up: 3, g: 6, life: 1, size: 0.5, colors: [new THREE.Color(2.4, 0.6, 3)] },
    burst: { shape: SHAPE.SHARD, count: 6, speed: 11, up: 0, g: 0, drag: 0.6, life: 1.15, size: 0.58, zv: -5 },
    // Cleared blocks get pulled toward the Warden's eye.
    debris: { g: 0, drag: 0.9, spread: 9, up: 2, zv: 10, spin: 8, life: 1.25, attract: [0, 3, -36], attractPull: 2.1 },
    zap,
    setRage(v) { rageTarget = v; },
    setPurity(v) { purityTarget = v; },
    update(dt, t) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      rage += (rageTarget - rage) * (1 - Math.exp(-dt * 1.4));
      purity += (purityTarget - purity) * (1 - Math.exp(-dt * 0.9));
      uni.uRage.value = rage;
      uni.uPurity.value = purity;
      disk.rotation.z = t * 0.03;
      const vs = particles.mat.uniforms.uScale.value;
      tickDrift(inflow, t, vs);
      tickDrift(motes, t, vs);
      for (const kind of kinds) {
        kind.items.forEach((it, i) => {
          const a = it.a + t * it.sp * (1 + rage * 0.7);
          dummy.position.set(Math.cos(a) * it.r, it.y + Math.sin(a * 2) * 3, -52 + Math.sin(a) * it.r * 0.34);
          dummy.rotation.set(it.rx + t * it.spin, it.ry + t * it.spin * 0.7, 0);
          dummy.scale.setScalar(it.s);
          dummy.updateMatrix();
          kind.mesh.setMatrixAt(i, dummy.matrix);
        });
        kind.mesh.instanceMatrix.needsUpdate = true;
      }
      for (const a of arcs) {
        if (!a.line.visible) continue;
        a.t += dt;
        a.line.material.opacity = 1 - a.t / a.dur;
        if (a.t >= a.dur) a.line.visible = false;
      }
    },
    on() {},
    onShow() { rage = 0; rageTarget = 0; purity = 0; purityTarget = 0; },
  };
  return theme;
}
