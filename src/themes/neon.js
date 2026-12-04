import * as THREE from 'three';
import { SHAPE } from '../particles.js';
import { NOISE, dome, seededRandom } from './common.js';

function sign(text, w, h, color) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = color;
  g.lineWidth = 10;
  g.shadowColor = color; g.shadowBlur = 24;
  g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.fillStyle = '#fff';
  g.font = `700 ${Math.round(c.height * 0.46)}px Bahnschrift, "Segoe UI", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, c.width / 2, c.height / 2);
  return new THREE.CanvasTexture(c);
}

export function createNeon({ stage, particles, renderer }) {
  const group = new THREE.Group();
  const rnd = seededRandom(51);
  const dummy = new THREE.Object3D();
  const uni = { uTime: { value: 0 }, uPower: { value: 1 }, uBeat: { value: 0 }, uScroll: { value: 0 } };

  const sky = dome(/* glsl */`
    uniform float uPower;
    uniform float uBeat;
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(vec3(0.18, 0.018, 0.15), vec3(0.03, 0.008, 0.1), smoothstep(-0.02, 0.32, h));
      col = mix(col, vec3(0.006, 0.003, 0.03), smoothstep(0.25, 0.8, h));
      vec3 g = floor(d * 170.0);
      float s = hash31(g);
      col += vec3(0.8, 0.85, 1.2) * step(0.988, s) * smoothstep(0.34, 0.05, length(fract(d * 170.0) - 0.5)) * smoothstep(0.04, 0.3, h) * (0.6 + 0.4 * sin(uTime * 2.5 + s * 80.0)) * 1.3;
      vec2 sunP = vec2(atan(d.x, -d.z), h - 0.12);
      float r = length(sunP);
      float sunR = 0.145 + uBeat * 0.006;
      if (r < sunR) {
        float k = (sunP.y + sunR) / (2.0 * sunR);
        vec3 sunC = mix(vec3(1.1, 0.03, 0.42), vec3(1.5, 0.85, 0.06), k);
        float bands = 1.0;
        if (k < 0.62) {
          float bandW = mix(0.55, 0.08, k / 0.62);
          bands = step(bandW, fract(k * 14.0 - uTime * 0.25));
        }
        col = mix(col, sunC, bands * smoothstep(sunR, sunR - 0.005, r));
      }
      col += vec3(1.0, 0.1, 0.5) * exp(-r * 5.0) * (0.2 + uBeat * 0.05);
      gl_FragColor = vec4(col * mix(0.25, 1.0, uPower), 1.0);
    }`, { uPower: uni.uPower, uBeat: uni.uBeat });
  group.add(sky);

  // Road grid scrolling toward the camera
  const gridGeo = new THREE.PlaneGeometry(1400, 800, 1, 1);
  gridGeo.rotateX(-Math.PI / 2);
  const gridMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vW;
      uniform float uTime, uPower, uBeat, uScroll;
      float line(float x, float w) {
        float fw = fwidth(x);
        float d = abs(fract(x - 0.5) - 0.5);
        return 1.0 - smoothstep(w, w + fw * 1.5, d);
      }
      void main() {
        vec2 p = vec2(vW.x / 8.0, (vW.z + uScroll) / 8.0);
        float g = max(line(p.x, 0.022), line(p.y, 0.022));
        float dist = length(vW - cameraPosition);
        float fade = exp(-dist * 0.0035);
        vec3 lineCol = mix(vec3(0.05, 0.62, 1.3), vec3(1.2, 0.08, 0.8), smoothstep(40.0, 260.0, dist));
        vec3 col = vec3(0.012, 0.004, 0.03) + lineCol * g * fade * (0.85 + uBeat * 0.4);
        float road = smoothstep(11.0, 10.2, abs(vW.x));
        col += vec3(0.06, 0.0, 0.08) * road * fade;
        float center = smoothstep(0.26, 0.1, abs(vW.x)) * step(0.5, fract(p.y * 0.25));
        col += vec3(1.2, 0.95, 0.15) * center * fade * 0.6;
        // Wet-road reflection of the sun
        col += vec3(1.0, 0.1, 0.5) * exp(-abs(vW.x) * 0.03) * smoothstep(0.0, 1.0, 1.0 - fade) * 0.1;
        col = mix(col, vec3(0.12, 0.012, 0.1), 1.0 - exp(-dist * 0.0045));
        gl_FragColor = vec4(col * mix(0.16, 1.0, uPower), 1.0);
      }`,
  });
  gridMat.extensions = { derivatives: true };
  const grid = new THREE.Mesh(gridGeo, gridMat);
  grid.position.set(0, -15, -250);
  group.add(grid);

  // Skyline, wrapped in the vertex shader so the drive never ends
  const BUILD = 190;
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  bGeo.translate(0, 0.5, 0);
  const bMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: /* glsl */`
      uniform float uScroll;
      varying vec3 vL;
      varying vec3 vSize;
      varying float vId;
      varying float vDist;
      varying vec3 vN;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 base = instanceMatrix[3].xyz;
        float L = 520.0;
        base.z = mod(base.z + uScroll, L) - L + 40.0;
        vec3 world = base + position * size;
        vL = position * size;
        vSize = size;
        vId = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.07;
        vN = normal;
        vec4 w = modelMatrix * vec4(world, 1.0);
        vDist = length(w.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vL;
      varying vec3 vSize;
      varying float vId;
      varying float vDist;
      varying vec3 vN;
      uniform float uTime, uPower;
      float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      void main() {
        vec3 col = vec3(0.006, 0.006, 0.02);
        float hx = abs(vN.x) > 0.5 ? vL.z : vL.x;
        vec2 uv = vec2(hx / 1.7, vL.y / 2.2);
        vec2 cell = floor(uv);
        vec2 f = fract(uv);
        float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.22, f.y) * step(f.y, 0.78);
        float r = h1(cell + vId);
        float on = step(0.6, r);
        float flick = step(0.04, fract(r * 13.0 + uTime * (r > 0.97 ? 3.0 : 0.05)));
        vec3 tint = mix(vec3(0.03, 0.42, 0.85), vec3(0.9, 0.08, 0.48), step(0.5, fract(vId * 3.7)));
        tint = mix(tint, vec3(0.9, 0.6, 0.2), step(0.8, fract(vId * 7.1)));
        if (abs(vN.y) < 0.5) col += tint * win * on * flick * (0.46 + r * 0.45);
        float top = smoothstep(vSize.y - 0.8, vSize.y, vL.y);
        col += tint * top * 1.2;
        col *= mix(0.05, 1.0, uPower);
        col = mix(col, vec3(0.12, 0.012, 0.1) * mix(0.25, 1.0, uPower), 1.0 - exp(-vDist * 0.0042));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const buildings = new THREE.InstancedMesh(bGeo, bMat, BUILD);
  for (let i = 0; i < BUILD; i++) {
    const side = i % 2 ? 1 : -1;
    const near = rnd() < 0.55;
    const x = side * (near ? 21 + rnd() * 24 : 50 + rnd() * 100);
    const h = near ? 14 + rnd() * 36 : 30 + rnd() * 100;
    const w = 7 + rnd() * 10;
    dummy.position.set(x, -15, rnd() * 520);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, w);
    dummy.updateMatrix();
    buildings.setMatrixAt(i, dummy.matrix);
  }
  buildings.frustumCulled = false;
  group.add(buildings);

  // Hovercar light trails
  const CARS = 50;
  const carGeo = new THREE.PlaneGeometry(0.35, 11);
  carGeo.rotateX(-Math.PI / 2);
  const carInfo = new Float32Array(CARS * 4);
  for (let i = 0; i < CARS; i++) {
    const lane = rnd() < 0.5;
    carInfo.set([(lane ? 1 : -1) * (2 + rnd() * 7.5), 2 + rnd() * 26, rnd() * 400, lane ? 1 : 0], i * 4);
  }
  carGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(carInfo, 4));
  const carMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: uni,
    vertexShader: /* glsl */`
      attribute vec4 aInfo;
      uniform float uTime, uScroll;
      varying vec3 vC;
      varying float vK;
      void main() {
        float speed = aInfo.w > 0.5 ? 2.2 : -0.5;
        float z = mod(aInfo.z + uScroll * speed, 400.0) - 380.0;
        vec3 p = position + vec3(aInfo.x * 1.2, aInfo.y - 15.0, z);
        vK = uv.y;
        vC = aInfo.w > 0.5 ? vec3(1.6, 0.1, 0.12) : vec3(0.25, 1.0, 1.6);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      varying float vK;
      uniform float uPower;
      void main() { gl_FragColor = vec4(vC * vK * vK * mix(0.5, 1.0, uPower), 1.0); }`,
  });
  const cars = new THREE.InstancedMesh(carGeo, carMat, CARS);
  cars.frustumCulled = false;
  cars.renderOrder = 4;
  group.add(cars);

  // Rain
  const RAIN = 800;
  const rainGeo = new THREE.PlaneGeometry(0.035, 1.5);
  const rainInfo = new Float32Array(RAIN * 4);
  for (let i = 0; i < RAIN; i++) rainInfo.set([rnd() * 110 - 55, rnd() * 70, -rnd() * 80 + 14, 0.7 + rnd() * 0.6], i * 4);
  rainGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(rainInfo, 4));
  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: uni,
    vertexShader: /* glsl */`
      attribute vec4 aInfo;
      uniform float uTime;
      varying float vK;
      void main() {
        float y = mod(aInfo.y - uTime * 48.0 * aInfo.w, 70.0) - 26.0;
        vec3 p = position + vec3(aInfo.x + y * 0.06, y, aInfo.z);
        vK = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vK;
      void main() { gl_FragColor = vec4(vec3(0.42, 0.72, 1.0) * vK * 0.55, 1.0); }`,
  });
  const rain = new THREE.InstancedMesh(rainGeo, rainMat, RAIN);
  rain.frustumCulled = false;
  rain.renderOrder = 5;
  group.add(rain);

  // Stage equalizer driven by the actual audio
  const BARS = 44;
  const barGeo = new THREE.BoxGeometry(1, 1, 1);
  barGeo.translate(0, 0.5, 0);
  const barMat = new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: /* glsl */`
      varying float vH;
      varying float vT;
      uniform float uPower;
      void main() {
        vH = position.y;
        vT = instanceMatrix[3].x;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vH;
      varying float vT;
      uniform float uPower;
      void main() {
        vec3 c = mix(vec3(0.03, 0.42, 0.8), vec3(0.95, 0.08, 0.55), vH);
        c = mix(c, vec3(0.95, 0.28, 0.32), abs(vT) / 50.0);
        gl_FragColor = vec4(c * (0.5 + vH * 0.6) * mix(0.07, 1.0, uPower), 1.0);
      }`,
  });
  const bars = new THREE.InstancedMesh(barGeo, barMat, BARS);
  bars.frustumCulled = false;
  bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(bars);
  const barLevels = new Float32Array(BARS);

  // Holographic signs
  const signs = [
    ['RIFT//FM', 22, 7, -26, 19, -32, '#ff3bd0', 0.35],
    ['OVERDRIVE', 26, 6.5, 30, 22, -40, '#2bf0ff', -0.3],
    ['NO SIGNAL', 15, 4.5, -46, 34, -74, '#ffd23f', 0.42],
    ['24H GRID', 15, 4.5, 50, 38, -88, '#7cff62', -0.38],
  ].map(([text, w, h, x, y, z, color, ry], i) => {
    const mat = new THREE.MeshBasicMaterial({
      map: sign(text, w, h, color), transparent: true, opacity: 0.95, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    group.add(m);
    return { mesh: m, mat, seed: i * 3.1 };
  });

  let scroll = 0;
  let boost = 0;
  let powerTarget = 1;
  let power = 1;
  let scannerGlitch = 0;
  const cyan = new THREE.Color(0.4, 3, 4);
  const magenta = new THREE.Color(4, 0.5, 3);

  return {
    key: 'neon',
    group,
    introCam: { yaw: 0, pitch: 0.06, dist: 118 },
    env: ['#25084d', '#ff3bd0', '#2bf0ff'],
    envIntensity: 0.42,
    bloom: { strength: 0.5, radius: 0.7, threshold: 0.9 },
    exposure: 1.02,
    vignette: 0.42,
    fog: new THREE.FogExp2(0x180428, 0.0044),
    lights: {
      hemi: ['#ff9fec', '#7ff0ff', 0.5],
      key: ['#ffffff', 1.9, [8, 14, 18]],
      rim: ['#2bf0ff', 1.3, [-14, 4, -6]],
    },
    palette: {
      pieces: { I: '#2bf0ff', J: '#5a6bff', L: '#ff9e2c', O: '#ffe93b', S: '#4dff88', T: '#ff3bd0', Z: '#ff3355' },
      garbage: '#3a3456',
      accent: '#ff3bd0',
      frame: '#2bf0ff',
      frameBoost: 1.3,
      back: '#05010f',
      backOpacity: 0.76,
    },
    block: { mask: 'circuit', metalness: 0.45, roughness: 0.28, glow: 0.62, rim: 0.2, pulse: 4.2 },
    dust: { shape: SHAPE.PIXEL, count: 3, speed: 6, up: 1, g: 6, drag: 1, life: 0.55, size: 0.3 },
    hazardBurst: { shape: SHAPE.PIXEL, count: 6, speed: 8, g: 6, life: 0.8, size: 0.4 },
    burst: { shape: SHAPE.PIXEL, count: 7, speed: 13, up: 0, g: 0, drag: 2, life: 0.95, size: 0.44, zv: 6, colors: [cyan, magenta, new THREE.Color(4, 4, 1)] },
    debris: { g: 0, drag: 1.2, spread: 8, up: 0, zv: 28, spin: 3, life: 0.85 },
    update(dt, t, ctx) {
      uni.uTime.value = t;
      sky.material.uniforms.uTime.value = t;
      boost = Math.max(0, boost - dt * 0.6);
      power += (powerTarget - power) * (1 - Math.exp(-dt * (powerTarget < 0.5 ? 16 : 4)));
      uni.uPower.value = power;
      scroll += dt * (26 + boost * 60) * (0.28 + power * 0.72);
      uni.uScroll.value = scroll;

      const beatPhase = ((ctx.beat ?? t * 2) % 1 + 1) % 1;
      uni.uBeat.value = Math.exp(-beatPhase * 6) * (0.55 + (ctx.bass ?? 0.5));

      // Equalizer bars follow the live spectrum, with a fallback sway when audio is silent.
      const bins = ctx.bins;
      for (let i = 0; i < BARS; i++) {
        const mirror = Math.abs(i - (BARS - 1) / 2) / ((BARS - 1) / 2);
        const bi = Math.floor(2 + mirror * 56);
        const v = bins ? bins[bi] / 255 : 0.25 + 0.2 * Math.sin(t * 2.2 + i * 0.5);
        barLevels[i] += (v - barLevels[i]) * (1 - Math.exp(-dt * 16));
        const x = (i - (BARS - 1) / 2) * 2.5;
        const skip = Math.abs(x) < 6.5 ? 0.0001 : 1;
        dummy.position.set(x, -15, -13 - Math.abs(x) * 0.2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1.5, Math.max(0.1, barLevels[i] ** 1.6 * 13) * skip, 1.5);
        dummy.updateMatrix();
        bars.setMatrixAt(i, dummy.matrix);
      }
      bars.instanceMatrix.needsUpdate = true;

      for (const s of signs) {
        const flick = Math.sin(t * 13 + s.seed) * Math.sin(t * 29 + s.seed * 2.3) > 0.82 ? 0.25 : 1;
        s.mat.opacity = flick * (0.03 + power * 0.42);
      }
      if (scannerGlitch > 0) {
        scannerGlitch -= dt;
        stage.glitch(0.25);
      }
    },
    on(e) {
      if (e.type === 'hazardWarn') { scannerGlitch = e.time ?? 1.5; }
      if (e.type === 'hazardFire') { powerTarget = 0.05; stage.glitch(1); stage.flash('#000000', 0); }
      if (e.type === 'hazardEnd') { powerTarget = 1; stage.flash('#2bf0ff', 0.05); }
      if (e.type === 'clear') {
        boost = Math.min(1, boost + e.count * 0.22);
        if (e.count >= 2) stage.glitch(0.25 * e.count);
      }
    },
    onShow() { powerTarget = 1; power = 1; boost = 0; scannerGlitch = 0; },
  };
}
