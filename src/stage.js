import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Particles } from './particles.js';
import { createReef } from './themes/reef.js';
import { createGrove } from './themes/grove.js';
import { createDunes } from './themes/dunes.js';
import { createForge } from './themes/forge.js';
import { createFrost } from './themes/frost.js';
import { createStorm } from './themes/storm.js';
import { createPrism } from './themes/prism.js';
import { createNeon } from './themes/neon.js';
import { createCrypt } from './themes/crypt.js';
import { createVoid } from './themes/void.js';

const FACTORIES = {
  reef: createReef,
  grove: createGrove,
  dunes: createDunes,
  forge: createForge,
  frost: createFrost,
  storm: createStorm,
  prism: createPrism,
  neon: createNeon,
  crypt: createCrypt,
  void: createVoid,
};

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uAberr: { value: 0 },
    uVignette: { value: 0.35 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uDesat: { value: 0 },
    uGlitch: { value: 0 },
    uFade: { value: 0 },
    uWarp: { value: 0 },
    uShock: { value: new THREE.Vector3(0.5, 0.5, -1) },
    uShockAmp: { value: 0 },
    uAspect: { value: 1.7 },
    uDanger: { value: 0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uAberr, uVignette, uFlash, uDesat, uGlitch, uFade, uWarp, uShockAmp, uAspect, uDanger;
    uniform vec3 uFlashColor, uShock;
    varying vec2 vUv;
    float h(float x) { return fract(sin(x * 127.1) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      if (uShock.z >= 0.0 && uShock.z < 1.0) {
        vec2 d = uv - uShock.xy;
        d.x *= uAspect;
        float r = length(d);
        float front = uShock.z * 1.25;
        float band = smoothstep(0.14, 0.0, abs(r - front));
        uv -= normalize(d + 1e-5) * band * uShockAmp * (1.0 - uShock.z) * vec2(1.0 / uAspect, 1.0);
      }
      if (uGlitch > 0.001) {
        float row = floor(uv.y * 28.0);
        float n = h(row + floor(uTime * 18.0));
        if (n > 0.72) uv.x += (h(row * 3.0 + floor(uTime * 24.0)) - 0.5) * 0.09 * uGlitch;
      }
      vec3 col;
      vec2 c = uv - 0.5;
      float dist = dot(c, c);
      if (uWarp > 0.001) {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 10; i++) {
          float k = 1.0 - float(i) / 10.0 * uWarp * 0.75;
          acc += texture2D(tDiffuse, 0.5 + c * k).rgb;
        }
        col = acc / 10.0;
      } else {
        vec2 off = c * (uAberr + uGlitch * 0.012) * (0.25 + dist * 3.0);
        col.r = texture2D(tDiffuse, uv + off).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - off).b;
      }
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(luma) * vec3(0.92, 0.95, 1.05), uDesat);
      float vig = smoothstep(0.1, 0.72, dist);
      col *= 1.0 - vig * uVignette;
      col += vec3(1.0, 0.06, 0.04) * vig * uDanger * (0.7 + 0.3 * sin(uTime * 7.0)) * 0.55;
      col += uFlashColor * uFlash;
      col *= 1.0 - uFade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

const ease = (k) => 1 - (1 - k) ** 3;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

export class Stage {
  constructor(canvas, audio) {
    this.audio = audio;
    this.settings = { reduceMotion: false, lowQuality: false };
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(this.pixelRatio);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 1400);
    this.time = 0;

    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
    this.keyLight = new THREE.DirectionalLight(0xffffff, 2);
    this.rimLight = new THREE.DirectionalLight(0xffffff, 1);
    this.pieceLight = new THREE.PointLight(0xffffff, 0, 14, 1.6);
    this.scene.add(this.hemi, this.keyLight, this.rimLight, this.pieceLight);

    this.particles = new Particles(this.scene);
    this.themes = {};
    this.theme = null;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.6, 0.9);
    this.finalPass = new ShaderPass(FinalShader);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.finalPass);
    this.composer.addPass(new OutputPass());
    this.fx = this.finalPass.uniforms;

    this.cam = {
      yaw: 0, pitch: 0, dist: 36, roll: 0,
      mouseX: 0, mouseY: 0, smX: 0, smY: 0,
      dragYaw: 0, dragPitch: 0, dragging: false, zoom: 36,
      mode: 'menu', intro: 0, introDur: 0, introFrom: null,
      orbit: 0,
    };
    this.trauma = 0;
    this.kickV = new THREE.Vector3();
    this.kickP = new THREE.Vector3();
    this.shockT = -1;
    this.shockDur = 0.7;
    this.flashV = 0;
    this.aberrKick = 0;
    this.warp = { active: false, t: 0, dur: 0.9, swapped: false, fn: null, resolve: null };
    this.fadeTarget = 0;
    this.desatTarget = 0;
    this.glitchV = 0;
    this.dangerTarget = 0;
    this.frameTimes = [];
    this.adaptiveClock = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.bindPointer(canvas);
  }

  bindPointer(canvas) {
    const c = this.cam;
    let lastX = 0; let lastY = 0;
    window.addEventListener('pointermove', (e) => {
      c.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      c.mouseY = (e.clientY / window.innerHeight) * 2 - 1;
      if (c.dragging) {
        c.dragYaw = THREE.MathUtils.clamp(c.dragYaw - (e.clientX - lastX) * 0.005, -1.05, 1.05);
        c.dragPitch = THREE.MathUtils.clamp(c.dragPitch + (e.clientY - lastY) * 0.004, -0.6, 0.7);
        lastX = e.clientX; lastY = e.clientY;
      }
    });
    canvas.addEventListener('pointerdown', (e) => {
      c.dragging = true;
      lastX = e.clientX; lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => { c.dragging = false; });
    canvas.addEventListener('wheel', (e) => {
      c.zoom = THREE.MathUtils.clamp(c.zoom + e.deltaY * 0.012, 28, 50);
    }, { passive: true });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  resize() {
    const w = window.innerWidth; const h = window.innerHeight;
    this.width = w; this.height = h;
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.uAspect.value = w / h;
    this.particles.setViewport(h * this.pixelRatio, this.camera.fov);
    // Narrow windows pull the camera back so the well and side panels still fit.
    const halfW = Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect;
    this.minDist = Math.max(36, 13.5 / halfW);
  }

  getTheme(key) {
    if (!this.themes[key]) {
      const theme = FACTORIES[key]({ stage: this, particles: this.particles, scene: this.scene, renderer: this.renderer });
      theme.group.visible = false;
      this.scene.add(theme.group);
      this.themes[key] = theme;
    }
    return this.themes[key];
  }

  envFor(theme) {
    if (theme.envTexture) return theme.envTexture;
    const s = new THREE.Scene();
    const [top, bottom, accent] = theme.env;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(bottom) }, c: { value: new THREE.Color(accent) } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 a,b,c; varying vec3 p;
        void main(){ vec3 col = mix(b,a,smoothstep(-0.6,0.7,p.y));
          col += c * pow(max(0.0,dot(normalize(p),normalize(vec3(0.5,0.6,0.7)))),24.0) * 2.4;
          col += c * smoothstep(0.92,1.0,abs(sin(p.x*5.0+p.z*3.0))) * 0.5;
          gl_FragColor = vec4(col,1.0); }`,
    }));
    s.add(dome);
    theme.envTexture = this.pmrem.fromScene(s, 0.02).texture;
    return theme.envTexture;
  }

  setTheme(key) {
    const next = this.getTheme(key);
    if (this.theme === next) return next;
    if (this.theme) this.theme.group.visible = false;
    this.theme = next;
    next.group.visible = true;
    this.scene.environment = this.envFor(next);
    this.scene.environmentIntensity = next.envIntensity ?? 0.8;
    this.scene.fog = next.fog ?? null;
    this.scene.background = null;
    const { hemi, key: k, rim } = next.lights;
    this.hemi.color.set(hemi[0]); this.hemi.groundColor.set(hemi[1]); this.hemi.intensity = hemi[2];
    this.keyLight.color.set(k[0]); this.keyLight.intensity = k[1]; this.keyLight.position.set(...k[2]);
    this.rimLight.color.set(rim[0]); this.rimLight.intensity = rim[1]; this.rimLight.position.set(...rim[2]);
    this.bloom.strength = next.bloom.strength;
    this.bloom.radius = next.bloom.radius;
    this.bloom.threshold = next.bloom.threshold;
    this.baseBloom = next.bloom.strength;
    this.renderer.toneMappingExposure = next.exposure ?? 1;
    this.fx.uVignette.value = next.vignette ?? 0.4;
    this.particles.clear();
    this.board?.applyTheme(next);
    next.onShow?.();
    return next;
  }

  // Radial warp and fade. Runs fn at the peak, when the screen is fully hidden.
  transition(fn) {
    return new Promise((resolve) => {
      const w = this.warp;
      if (w.active) w.resolve?.();
      w.active = true; w.t = 0; w.swapped = false; w.fn = fn; w.resolve = resolve;
    });
  }

  addTrauma(x) { this.trauma = Math.min(1, this.trauma + x * (this.settings.reduceMotion ? 0.35 : 1)); }

  kick(x, y, z = 0) {
    const m = this.settings.reduceMotion ? 0.4 : 1;
    this.kickV.x += x * m; this.kickV.y += y * m; this.kickV.z += z * m;
  }

  shock(wx, wy, wz = 0, amp = 0.04, dur = 0.7) {
    if (this.settings.reduceMotion) amp *= 0.4;
    const p = this.project(wx, wy, wz);
    this.fx.uShock.value.set(p.u, p.v, 0);
    this.fx.uShockAmp.value = amp;
    this.shockT = 0;
    this.shockDur = dur;
  }

  flash(color, amount) {
    this.fx.uFlashColor.value.set(color);
    this.flashV = Math.max(this.flashV, Math.min(amount, this.settings.reduceMotion ? 0.12 : 0.4));
  }

  aberr(x) { this.aberrKick = Math.max(this.aberrKick, x * 0.6); }
  glitch(x) { if (!this.settings.reduceMotion) this.glitchV = Math.max(this.glitchV, x); }

  project(x, y, z = 0) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { u: v.x * 0.5 + 0.5, v: v.y * 0.5 + 0.5, px: (v.x * 0.5 + 0.5) * this.width, py: (-v.y * 0.5 + 0.5) * this.height };
  }

  // Camera modes: menu orbit, intro dolly, and gameplay.
  setCameraMode(mode, introDur = 0) {
    const c = this.cam;
    c.mode = mode;
    if (mode === 'intro') {
      c.introDur = introDur;
      c.intro = 0;
      c.introFrom = this.theme?.introCam ?? { yaw: 0.9, pitch: 0.28, dist: 78 };
    }
  }

  updateCamera(dt) {
    const c = this.cam;
    c.smX = damp(c.smX, c.mouseX, 3, dt);
    c.smY = damp(c.smY, c.mouseY, 3, dt);
    if (!c.dragging) {
      c.dragYaw = damp(c.dragYaw, 0, 2.2, dt);
      c.dragPitch = damp(c.dragPitch, 0, 2.2, dt);
    }
    let yaw; let pitch; let dist;
    const px = this.settings.reduceMotion ? 0.3 : 1;
    if (c.mode === 'menu') {
      c.orbit += dt;
      yaw = Math.sin(c.orbit * 0.13) * 0.42 - c.smX * 0.12;
      pitch = 0.1 + Math.sin(c.orbit * 0.09) * 0.07 + c.smY * 0.05;
      dist = Math.max(this.minDist, 40) + Math.sin(c.orbit * 0.2) * 1.5;
      yaw += c.dragYaw; pitch += c.dragPitch;
    } else if (c.mode === 'intro') {
      c.intro = Math.min(1, c.intro + dt / c.introDur);
      const k = ease(c.intro);
      const f = c.introFrom;
      yaw = f.yaw * (1 - k);
      pitch = 0.04 + (f.pitch - 0.04) * (1 - k);
      dist = f.dist + (Math.max(this.minDist, c.zoom) - f.dist) * k;
    } else {
      yaw = -c.smX * 0.13 * px + c.dragYaw;
      pitch = 0.04 + c.smY * 0.07 * px + c.dragPitch;
      dist = Math.max(this.minDist, c.zoom);
    }
    c.yaw = damp(c.yaw, yaw, 7, dt);
    c.pitch = damp(c.pitch, pitch, 7, dt);
    c.dist = damp(c.dist, dist, 7, dt);

    this.kickV.addScaledVector(this.kickP, -120 * dt);
    this.kickV.multiplyScalar(Math.exp(-11 * dt));
    this.kickP.addScaledVector(this.kickV, dt);

    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const s = this.trauma ** 2;
    const t = this.time;
    const sx = s * 0.9 * Math.sin(t * 41.3 + 1.2);
    const sy = s * 0.9 * Math.sin(t * 47.7 + 4.1);
    const sr = s * 0.022 * Math.sin(t * 37.1);

    const cam = this.camera;
    cam.position.set(
      Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist + sx + this.kickP.x * 0.25,
      Math.sin(c.pitch) * c.dist + sy + this.kickP.y * 0.25,
      Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist + this.kickP.z * 0.25,
    );
    cam.up.set(sr, 1, 0).normalize();
    cam.lookAt(sx * 0.3, sy * 0.3, 0);
  }

  update(dt) {
    this.time += dt;
    const fx = this.fx;
    fx.uTime.value = this.time;

    const w = this.warp;
    if (w.active) {
      w.t += dt;
      const half = w.dur / 2;
      if (w.t < half) {
        const k = w.t / half;
        fx.uWarp.value = k * k;
        fx.uFade.value = k * k;
      } else {
        if (!w.swapped) {
          w.swapped = true;
          w.fn?.();
        }
        const k = Math.min(1, (w.t - half) / half);
        fx.uWarp.value = (1 - k) * (1 - k);
        fx.uFade.value = (1 - k) * (1 - k);
        if (k >= 1) {
          w.active = false;
          w.resolve?.();
          w.resolve = null;
        }
      }
    } else {
      fx.uFade.value = damp(fx.uFade.value, this.fadeTarget, 4, dt);
      fx.uWarp.value = 0;
    }

    if (this.shockT >= 0) {
      this.shockT += dt / this.shockDur;
      fx.uShock.value.z = this.shockT;
      if (this.shockT >= 1) { this.shockT = -1; fx.uShock.value.z = -1; }
    }
    this.flashV = Math.max(0, this.flashV - dt * 2.8);
    fx.uFlash.value = this.flashV;
    this.aberrKick = Math.max(0, this.aberrKick - dt * 0.08);
    fx.uAberr.value = 0.0022 + this.aberrKick;
    this.glitchV = Math.max(0, this.glitchV - dt * 1.4);
    fx.uGlitch.value = this.glitchV;
    fx.uDesat.value = damp(fx.uDesat.value, this.desatTarget, 2.5, dt);
    fx.uDanger.value = damp(fx.uDanger.value, this.dangerTarget, 3, dt);
    this.bloom.strength = damp(this.bloom.strength, this.baseBloom ?? 0.6, 4, dt);

    this.updateCamera(dt);
    this.particles.update(dt);
    if (this.theme) this.theme.update(dt, this.time, this.themeCtx ?? {});
    this.watchFrameRate(dt);
  }

  // Lowers render resolution when the frame rate stays low.
  watchFrameRate(dt) {
    this.frameTimes.push(dt);
    this.adaptiveClock += dt;
    if (this.adaptiveClock < 2.5) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    this.adaptiveClock = 0;
    if (avg > 1 / 42 && this.pixelRatio > 0.75 && !this.lockedQuality) {
      this.pixelRatio = Math.max(0.75, this.pixelRatio - 0.25);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.resize();
    }
  }

  setLowQuality(low) {
    this.settings.lowQuality = low;
    this.bloom.enabled = !low;
    this.pixelRatio = low ? Math.min(window.devicePixelRatio || 1, 1) * 0.8 : Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.resize();
  }

  render() { this.composer.render(); }
}
