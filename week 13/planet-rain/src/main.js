import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeWorld } from './world.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, LOOP } from './timeline.js';
import { CAM } from './layout.js';
import { DEG, wobble, smooth } from './util.js';
import { makeCompositor } from './compose.js';

const W = 1080, H_ = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');
window.__norain = params.has('norain');   // (checking: the same frames with the rain switched off)
const RES = Math.min(1, Math.max(0.25, Number(params.get('res') || 1)));
const RW = Math.round(W * RES), RH = Math.round(H_ * RES);

const stage = document.getElementById('stage');
// plain depth buffer: street scale (near plane 0.12 m: the people beside you are 1.1 m from the lens)
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAM.fov, W / H_, 0.12, 6000);
camera.rotation.order = 'YXZ';
scene.add(camera);
const world = makeWorld(scene);
const overlay = makeOverlay();

const mkRT = () => new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 });
const rtA = mkRT(), rtB = mkRT();
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType }));
composer.setPixelRatio(1);
composer.setSize(RW, RH);
const mix = new ShaderPass({
  uniforms: { tA: { value: null }, tB: { value: null }, uW: { value: 0 }, uExpA: { value: 1 }, uExpB: { value: 1 }, uT: { value: 0 }, uAspect: { value: W / H_ },
    uVeilA: { value: new THREE.Vector4(1, 1, 1, 0) }, uVeilB: { value: new THREE.Vector4(1, 1, 1, 0) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tA, tB; uniform float uW, uExpA, uExpB, uT, uAspect; uniform vec4 uVeilA, uVeilB;
    varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      // the wipe's edge sweeps right to left, leaning a little; the new world comes in on the right
      float s = vUv.x + (vUv.y - 0.5) * 0.22 / uAspect;
      float E = mix(1.16, -0.16, uW);
      vec3 col;
      float vg = 0.8 + 0.4 * length(vUv - vec2(0.5, 0.5)) + 0.2 * (n(vUv * vec2(6.0, 11.0) + vec2(uT * 2.0, 0.0)) - 0.5);
      if (uW <= 0.0 || s < E) { col = texture2D(tA, vUv).rgb * uExpA; col = mix(col, uVeilA.rgb, clamp(uVeilA.a * vg, 0.0, 1.0)); }
      else { col = texture2D(tB, vUv).rgb * uExpB; col = mix(col, uVeilB.rgb, clamp(uVeilB.a * vg, 0.0, 1.0)); }
      if (uW > 0.0 && uW < 1.0) {
        float d = abs(s - E);
        col += vec3(1.4, 1.25, 1.0) * (exp(-d * 260.0) * 3.0 + exp(-d * 40.0) * 0.5);
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
});
mix.needsSwap = true;
mix.uniforms.tA.value = rtA.texture; mix.uniforms.tB.value = rtB.texture;
composer.addPass(mix);
const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), 0.4, 0.45, 1.3);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uTitle: { value: 0 }, uPick: { value: 0 }, uPickY: { value: 0.72 }, uAb: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uTitle; uniform float uPick; uniform float uPickY; uniform float uAb;
    varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      vec2 off = c * uAb * 0.012;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // a soft darkening behind the title and behind the bar + counter, so the words read on any sky
      col *= 1.0 - uTitle * 0.38 * exp(-pow((vUv.y - 0.855) / 0.06, 2.0));
      col *= 1.0 - uPick * 0.3 * exp(-pow((vUv.y - uPickY) / 0.085, 2.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// the camera: under the shelter at 1.6 m, looking down the street and a little toward the road; it looks up at the roof
// at the roof's beats, and shakes
function placeCamera(v, cf, snap) {
  const sh = window.__cover ? 0 : (cf ? cf.shake : 0) + snap * 0.5;
  let x = CAM.x + wobble(v * 0.4, 2) * 0.01, y = CAM.y + wobble(v * 0.33, 3) * 0.008, z = CAM.z;
  let pitch = (CAM.pitch + (cf ? cf.look : 0) + wobble(v * 0.3, 7) * 0.2) * DEG, yaw = (-CAM.yaw + wobble(v * 0.27, 5) * 0.2) * DEG, roll = wobble(v * 0.21, 9) * 0.22 * DEG;
  let fov = CAM.fov;
  // a push-in: turn toward the beat and zoom (a longer lens), then come back
  if (cf && cf.aim && !window.__cover) {
    const [ax, ay, az] = cf.aim.p, w = cf.aim.w;
    const dx = ax - x, dy = ay - y, dz = az - z;
    const yawA = -Math.atan2(dx, -dz), pitA = Math.atan2(dy, Math.hypot(dx, dz));
    // (lean out and up a little, so the two beside you drop out of the shot)
    // (only for low beats: looking up at something high, rising would put the roof in the way)
    const low = Math.atan2(ay - y, Math.hypot(ax - x, az - z)) < 0.14 ? 1 : 0;   // (the tower is ~0.16 rad up; the awnings ~0.11)
    y += 0.4 * w * low; z -= 0.35 * w;
    const pitB = Math.atan2(ay - y, Math.hypot(ax - x, az - z));
    yaw += (yawA - yaw) * w; pitch += (pitB - pitch) * w;
    fov = CAM.fov / (1 + 1.6 * cf.zoom);
  }
  if (sh > 0) {
    x += wobble(v * 13, 1) * 0.012 * sh; y += wobble(v * 11, 4) * 0.012 * sh;
    pitch += wobble(v * 17, 6) * 0.45 * DEG * sh; roll += wobble(v * 9, 8) * 0.6 * DEG * sh; yaw += wobble(v * 15, 2) * 0.3 * DEG * sh;
  }
  pitch -= snap * 0.8 * DEG;
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, roll);
  camera.fov = fov * (1 - 0.025 * snap);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function drawSide(i, v, target, snap) {
  const cf = world.camFx(i, v);
  placeCamera(v, cf, snap);
  const o = world.setStop(i, v, camera);
  world.sky.mesh.position.copy(camera.position);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  return o;
}

function update(v, cover = -1) {
  const s = state(v);
  if (cover >= 0) s.flash = Math.max(s.flash, cover);
  let oa;
  if (s.w <= 0 || s.a === s.b) { oa = drawSide(s.a, v, rtA, s.snap); mix.uniforms.uW.value = 0; }
  else {
    oa = drawSide(s.a, v, rtA, 0);
    const ob = drawSide(s.b, v, rtB, s.snap);
    mix.uniforms.uW.value = s.w; mix.uniforms.uExpB.value = ob.exp;
    mix.uniforms.uVeilB.value.set(...ob.veil);
  }
  mix.uniforms.uExpA.value = oa.exp; mix.uniforms.uT.value = v;
  mix.uniforms.uVeilA.value.set(...oa.veil);
  finish.uniforms.uAb.value = s.snap * 0.7;
  finish.uniforms.uTitle.value = window.__cover ? 1.15 : s.title;
  finish.uniforms.uPick.value = window.__cover ? 0 : (1 - s.flash);
  finish.uniforms.uPickY.value = 0.7 + (0.872 - 0.7) * (1 - s.title);
  overlay(v, s);
  return s;
}

let comp = null;
// t is video time. The last LOOP seconds replay the moments just before the first frame while the white clears.
function renderFrame(t) {
  const tail = t - (VIDEO_DURATION - LOOP);
  if (tail >= 0) update(t - VIDEO_DURATION, 1 - smooth(0, LOOP * 0.9, tail));
  else update(t);
  composer.render();
  if (comp) comp.paint();
}

async function boot() {
  await document.fonts.load('500 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  if (!params.has('dom')) comp = await makeCompositor(renderer.domElement, stage);
  for (const t of [44, 40, 36, 34.9, 33, 31, 30, 27, 26.1, 23.5, 21, 17.3, 15, 12, 8.5, 6.8, 3, 0]) renderFrame(t);
  window.__check = (t) => { renderFrame(t); return world.people.check(); };   // compile everything once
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
    if (e.code === 'ArrowRight') t = Math.min(VIDEO_DURATION, t + 5);
    if (e.code === 'ArrowLeft') t = Math.max(0, t - 5);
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
