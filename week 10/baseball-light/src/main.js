import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeWorld } from './world.js';
import { makeOverlay } from './overlay.js';
import { state, stopAt, STOPS, VIDEO_DURATION, LOOP, WHITE_CLEAR } from './timeline.js';
import { CAM } from './layout.js';
import { DEG, wobble, smooth } from './util.js';
import { makeCompositor } from './compose.js';

const W = 1080, H_ = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');
const RES = Math.min(1, Math.max(0.25, Number(params.get('res') || 1)));
const RW = Math.round(W * RES), RH = Math.round(H_ * RES);

const stage = document.getElementById('stage');
// a plain depth buffer: near 0.1 m (the bat is a metre from the lens), far 6 km (the skyline)
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAM.fov, W / H_, 0.1, 6000);
camera.rotation.order = 'YXZ';
scene.add(camera);
const world = makeWorld(scene);
const overlay = makeOverlay();

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(1);
composer.setSize(RW, RH);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), 0.32, 0.55, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// the finish: a light grade, a vignette, a shade behind the title, a little colour fringing on the big shocks
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.28 }, uTitle: { value: 0 }, uAb: { value: 0 }, uAspect: { value: W / H_ }, uBlind: { value: 0 }, uHaze: { value: 0 }, uT: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig, uTitle, uAb, uAspect, uBlind, uHaze, uT;
    varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 off = c * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // under the title: the crowd is dimmed, desaturated and softened so the letters read
      if (uTitle > 0.001) {
        float band = exp(-pow((vUv.y - 0.80) / 0.095, 2.0)) * uTitle;
        vec3 bl = vec3(0.0);
        for (int k = -3; k <= 3; k++) for (int j = -3; j <= 3; j++) bl += texture2D(tDiffuse, vUv + vec2(float(k) * 0.0065, float(j) * 0.0037)).rgb;
        bl /= 49.0;
        col = mix(col, bl, band * 0.85);
        float lum = dot(col, vec3(0.3, 0.55, 0.15));
        col = mix(col, vec3(lum), band * 0.45) * (1.0 - 0.58 * band);
      }
      // inside the fireball: a hot, churning veil over everything
      if (uHaze > 0.0) {
        vec2 q = vec2(vUv.x * uAspect * 2.2, vUv.y * 2.2);
        float t1 = n(q * 1.4 + vec2(uT * 0.5, -uT * 1.6)) * 0.6 + n(q * 3.1 + vec2(-uT * 0.8, -uT * 2.6)) * 0.4;
        vec3 veil = mix(vec3(0.7, 0.14, 0.02), vec3(1.5, 0.7, 0.22), t1) * (0.55 + 0.5 * (1.0 - length(vUv - vec2(0.5, 0.42))));
        col = mix(col, col * 0.6 + veil * 0.5, uHaze * (0.3 + 0.7 * t1));
      }
      col = mix(col, vec3(1.0, 0.97, 0.93) * (1.0 + 0.5 * (1.0 - length(vUv - 0.5))), clamp(uBlind, 0.0, 1.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

const hv = new THREE.Vector3();
function placeCamera(v, o) {
  const cov = window.__cover;
  let x = CAM.x + wobble(v * 0.4, 2) * 0.006, y = CAM.y + wobble(v * 0.33, 3) * 0.005, z = CAM.z;
  let p = (CAM.pitch + wobble(v * 0.3, 7) * 0.12) * DEG, yaw = wobble(v * 0.27, 5) * 0.12 * DEG, roll = wobble(v * 0.21, 9) * 0.15 * DEG;
  const sh = cov ? 0 : (o ? o.shake : 0);
  if (sh > 0) {
    x += wobble(v * 31, 1) * 0.035 * sh; y += wobble(v * 27, 4) * 0.035 * sh; z += wobble(v * 23, 9) * 0.03 * sh;
    p += wobble(v * 29, 6) * 1.1 * DEG * sh; roll += wobble(v * 19, 8) * 1.4 * DEG * sh; yaw += wobble(v * 25, 2) * 0.8 * DEG * sh;
  }
  if (o && o.kick) { p += o.kick.p * DEG; yaw += o.kick.y * DEG; roll += (o.kick.r || 0) * DEG; }
  // a slow push-in through the aftermath, so no shot is ever held still (it resets inside the white between pitches)
  const si = stopAt(v), sst = STOPS[si];
  const push = si < STOPS.length - 1 && !cov ? smooth(sst.hit, sst.hit + 2.0, v) : 0;
  const fov = CAM.fov * (1 - 0.06 * push) * (1 - (o && o.kick && !cov ? o.kick.f || 0 : 0));   // (the kick on the hit frame also punches the zoom in)
  if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
  camera.position.set(x, y, z);
  camera.rotation.set(p, yaw, roll);
  camera.updateMatrixWorld();
}

function update(v, cover = -1) {
  const s = state(v);
  if (cover >= 0) s.white = Math.max(s.white, cover);
  placeCamera(v, null);
  const o = world.frame(v, camera);
  placeCamera(v, o);
  world.sky.mesh.position.copy(camera.position);
  finish.uniforms.uAb.value = o.ab || 0;
  finish.uniforms.uBlind.value = window.__cover ? 0 : o.blind || 0;
  finish.uniforms.uHaze.value = o.haze || 0;
  finish.uniforms.uT.value = v;
  finish.uniforms.uTitle.value = window.__cover ? 1.1 : s.title;
  bloom.strength = o.bloom ?? 0.32;
  if (o.youAt) {
    hv.copy(o.youAt).project(camera);
    s.you = { x: (hv.x * 0.5 + 0.5) * W, y: (0.5 - hv.y * 0.5) * H_ };
  }
  s.o = o;
  overlay(v, s);
  return s;
}

let comp = null;
// t is video time. The last LOOP seconds replay the moments just before the first frame while the white clears.
function renderFrame(t) {
  const tail = t - (VIDEO_DURATION - LOOP);
  if (tail >= 0) update(t - VIDEO_DURATION, WHITE_CLEAR(tail));
  else update(t);
  composer.render();
  if (comp) comp.paint();
}

async function boot() {
  await document.fonts.load('500 40px Cormorant');
  await document.fonts.load('italic 500 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.load('italic 600 40px Cormorant');
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  if (!params.has('dom')) comp = await makeCompositor(renderer.domElement, stage);
  for (const t of [44, 40, 36, 30, 26, 22, 18, 14, 10, 6, 3, 0]) renderFrame(t);   // compile everything once
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, world, state, comp: () => comp };
  window.DURATION = VIDEO_DURATION;
  window.__glInfo = (() => {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  })();
  window.__ready = true;
  if (!RENDER_MODE) startPreview();
}

function startPreview() {
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H_)})`; };
  fit();
  addEventListener('resize', fit);
  const hud = document.createElement('div');
  hud.id = 'hud';
  document.body.appendChild(hud);
  const still = params.has('still');
  let t = Number(params.get('still') ?? params.get('t') ?? 0);
  let playing = !still;
  let last = performance.now();
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') playing = !playing;
    if (e.code === 'ArrowRight') t = Math.min(VIDEO_DURATION, t + 1);
    if (e.code === 'ArrowLeft') t = Math.max(0, t - 1);
  });
  window.__seek = (x) => { t = x; playing = false; renderFrame(t); };
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (playing) t = (t + dt) % VIDEO_DURATION;
    renderFrame(t);
    hud.textContent = `${t.toFixed(2)}s ${playing ? '▶' : '❚❚'}  ${(1 / Math.max(dt, 1e-3)).toFixed(0)}fps`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  window.__error = String((e && e.stack) || e);
});
