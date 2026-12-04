import * as THREE from 'three';
import { SHAPE } from '../particles.js';

export const NOISE = /* glsl */`
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
float fbm(vec2 p) {
  float a = 0.5, v = 0.0;
  for (int i = 0; i < 5; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(13.1, 7.7); a *= 0.5; }
  return v;
}
float fbm3(vec3 p) {
  float a = 0.5, v = 0.0;
  for (int i = 0; i < 4; i++) { v += a * vnoise3(p); p = p * 2.03 + vec3(13.1, 7.7, 3.3); a *= 0.5; }
  return v;
}`;

export function dome(fragmentBody, uniforms = {}) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, ...uniforms },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      ${NOISE}
      ${fragmentBody}`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return mesh;
}

// GPU particle field: wraps inside a box, so it needs no CPU update.
// Pass a vec3 uWind offset to move the whole field.
export function driftField({
  count, box, center = [0, 0, 0], velocity = [0, -1, 0], size = 0.3, color = '#ffffff', shape = SHAPE.GLOW,
  sway = 0.5, opacity = 1, sizeJitter = 0.6, colors = null,
}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  const col = new Float32Array(count * 3);
  const palette = (colors ?? [color]).map((c) => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random();
    pos[i * 3 + 1] = Math.random();
    pos[i * 3 + 2] = Math.random();
    seed[i * 4] = Math.random() * 6.28;
    seed[i * 4 + 1] = 1 - sizeJitter + Math.random() * sizeJitter * 2;
    seed[i * 4 + 2] = 0.7 + Math.random() * 0.6;
    seed[i * 4 + 3] = Math.random() * 6.28;
    const c = palette[Math.floor(Math.random() * palette.length)];
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    uniforms: {
      uTime: { value: 0 },
      uBox: { value: new THREE.Vector3(...box) },
      uCenter: { value: new THREE.Vector3(...center) },
      uVel: { value: new THREE.Vector3(...velocity) },
      uOffset: { value: new THREE.Vector3() },
      uSize: { value: size },
      uSway: { value: sway },
      uOpacity: { value: opacity },
      uShape: { value: shape },
      uScale: { value: 500 },
    },
    vertexShader: /* glsl */`
      attribute vec4 aSeed;
      attribute vec3 aCol;
      uniform float uTime, uSize, uSway, uScale;
      uniform vec3 uBox, uCenter, uVel, uOffset;
      varying vec3 vCol;
      varying float vSpin;
      varying float vFade;
      void main() {
        vec3 p = position * uBox + uVel * aSeed.z * uTime + uOffset;
        p = mod(p, uBox);
        vFade = smoothstep(0.0, 0.08, p.y / uBox.y) * smoothstep(1.0, 0.92, p.y / uBox.y);
        p += uCenter - uBox * 0.5;
        p.x += sin(uTime * 0.6 + aSeed.x) * uSway;
        p.z += cos(uTime * 0.5 + aSeed.x * 1.7) * uSway;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * aSeed.y * uScale / max(0.5, -mv.z);
        vCol = aCol;
        vSpin = aSeed.w + uTime * 0.3;
      }`,
    fragmentShader: /* glsl */`
      uniform float uOpacity, uShape;
      varying vec3 vCol;
      varying float vSpin, vFade;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float c = cos(vSpin), s = sin(vSpin);
        q = mat2(c, -s, s, c) * q;
        float r = length(q);
        float a;
        if (uShape < 0.5) a = pow(max(0.0, 1.0 - r * 2.0), 2.0);
        else if (uShape < 1.5) {
          a = smoothstep(0.5, 0.42, r) * (0.1 + smoothstep(0.28, 0.44, r) * 0.9);
          a += smoothstep(0.1, 0.0, length(gl_PointCoord - vec2(0.34, 0.34))) * 0.9;
        }
        else if (uShape < 3.5) {
          float star = 0.3 + 0.17 * cos(atan(q.y, q.x) * 6.0);
          a = smoothstep(star, star - 0.1, r);
        }
        else a = step(max(abs(q.x), abs(q.y)), 0.3);
        a *= uOpacity * vFade;
        if (a < 0.004) discard;
        gl_FragColor = vec4(vCol * a, a);
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  return pts;
}

export function tickDrift(pts, t, viewportScale) {
  pts.material.uniforms.uTime.value = t;
  if (viewportScale) pts.material.uniforms.uScale.value = viewportScale;
}

export const seededRandom = (seed) => {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
};

export const palette = (o) => o;
