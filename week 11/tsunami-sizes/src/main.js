import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeWorld } from './world.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, LOOP, WHITE_CLEAR, stopAt, STOPS } from './timeline.js';
import { PLACES } from './layout.js';
import { DEG, wobble, smooth, clamp } from './util.js';
import { makeCompositor } from './compose.js';

const W = 1080, H_ = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');
const RES = Math.min(1, Math.max(0.25, Number(params.get('res') || 1)));
const RW = Math.round(W * RES), RH = Math.round(H_ * RES);

const stage = document.getElementById('stage');
// plain depth buffer (near 0.35 m, far 160 km: the Everest-size wall starts 34 km out)
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(RW, RH, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(new THREE.Color(0.82, 0.87, 0.92), 0.000034);
const FOV = 62;
const camera = new THREE.PerspectiveCamera(FOV, W / H_, 0.08, 220000);
camera.rotation.order = 'YXZ';
scene.add(camera);
const world = makeWorld(scene);
const overlay = makeOverlay();

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(1);
composer.setSize(RW, RH);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), 0.22, 0.4, 1.15);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// the finish: a light grade, a vignette, a shade behind the title; the foam closing over the lens as the wall hits
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uTitle: { value: 0 }, uFoam: { value: 0 }, uT: { value: 0 }, uAb: { value: 0 }, uAspect: { value: W / H_ } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig, uTitle, uFoam, uT, uAb, uAspect;
    varying vec2 vUv;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    float fb(vec2 p) { return n(p) * 0.5 + n(p * 2.1 + 3.0) * 0.3 + n(p * 4.3 + 7.0) * 0.2; }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 off = c * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col *= 1.0 - uTitle * 0.38 * exp(-pow((vUv.y - 0.83) / 0.09, 2.0));
      // the foam: tumbling white water sweeping up over the lens from the bottom, then everywhere
      if (uFoam > 0.0) {
        vec2 q = vec2(vUv.x * uAspect * 3.0, vUv.y * 3.0);
        float t1 = fb(q * 1.3 + vec2(uT * 0.7, -uT * 2.4)), t2 = fb(q * 3.1 + vec2(-uT * 1.1, -uT * 3.3) + 5.0);
        float edge = uFoam * 1.6 - 0.25 + 0.25 * (t1 - 0.5);
        float cover = smoothstep(edge + 0.06, edge - 0.08, vUv.y * 0.7 + 0.15 * (1.0 - vUv.y));
        cover = max(cover, smoothstep(0.75, 1.0, uFoam));
        vec3 fc = vec3(0.86, 0.9, 0.92) * (0.82 + 0.3 * t2) + vec3(0.06, 0.08, 0.06) * smoothstep(0.55, 0.8, t1);
        fc = mix(fc, vec3(0.2, 0.36, 0.38), smoothstep(0.62, 0.85, t2) * 0.35 * (1.0 - uFoam));
        col = mix(col, fc, clamp(cover, 0.0, 1.0));
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// the camera: where you stand at this stop (PLACES), looking out to sea. Each stop opens on its own fixed framing; as
// the wall comes it tips up to follow the crest, but only so far (cap) that the thing you stand on stays in the frame.
function placeCamera(v, o, snap) {
  const cov = window.__cover;
  const i = stopAt(v), P = PLACES[i], st = STOPS[i];
  let pitch = P.pitch;
  if (o && !cov) {
    const ramp = smooth(st.t0 + 0.4, st.t0 + 2.4, v);
    const half = P.fov / 2;
    pitch = Math.min(P.pitch + P.cap, Math.max(P.pitch + Math.max(0, o.crestAng - 12 - P.pitch) * ramp, o.crestAng - (half - 5)));
    pitch = Math.min(pitch, P.pitch + P.cap);
  }
  if (window.__coverPitch !== undefined) pitch = window.__coverPitch;
  const sh = cov ? 0 : (o ? o.shake : 0) + snap * 0.5;
  let x = P.x + (P.speed ? P.speed * (v - st.t0) : 0) + wobble(v * 0.4, 2) * 0.012, y = P.y + wobble(v * 0.33, 3) * 0.01, z = P.z;
  let p = (pitch + wobble(v * 0.3, 7) * 0.2) * DEG, yaw = (-P.yaw + wobble(v * 0.27, 5) * 0.2) * DEG, roll = wobble(v * 0.21, 9) * 0.25 * DEG;
  if (P.speed) { p += wobble(v * 2.1, 3) * 0.35 * DEG; roll += wobble(v * 1.7, 4) * 0.6 * DEG; y += wobble(v * 1.9, 6) * 0.25; }   // (turbulence)
  if (sh > 0) {
    x += wobble(v * 13, 1) * 0.02 * sh; y += wobble(v * 11, 4) * 0.02 * sh;
    p += wobble(v * 17, 6) * 0.5 * DEG * sh; roll += wobble(v * 9, 8) * 0.7 * DEG * sh; yaw += wobble(v * 15, 2) * 0.35 * DEG * sh;
  }
  // the 3 ft stop: the spray off the wall knocks you back a step as it hits
  if (o && o.near > 0 && !cov) { y -= 0.12 * o.near; p -= 2.5 * DEG * o.near; z += 0.25 * o.near; }
  camera.position.set(x, y, z);
  camera.rotation.set(p, yaw, roll);
  // (the near plane per place: 8 cm in the plane, for the window; further out up high, for depth precision far off)
  camera.near = P.speed ? 0.08 : i >= 3 ? 1.0 : 0.3;
  camera.fov = P.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function update(v, cover = -1) {
  const s = state(v);
  if (cover >= 0) s.white = Math.max(s.white, cover);
  placeCamera(v, null, 0);
  const o = world.frame(v, camera);
  placeCamera(v, o, s.snap);
  world.sky.mesh.position.copy(camera.position);
  finish.uniforms.uFoam.value = window.__cover ? 0 : s.foam;
  finish.uniforms.uT.value = v;
  finish.uniforms.uAb.value = s.snap * 0.6 + (o.shake > 0.5 ? (o.shake - 0.5) * 0.6 : 0);
  finish.uniforms.uTitle.value = window.__cover ? 1.1 : s.title;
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
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  if (!params.has('dom')) comp = await makeCompositor(renderer.domElement, stage);
  for (const t of [44, 40, 34, 30, 25, 21, 17, 13, 9, 6, 3, 0]) renderFrame(t);   // compile everything once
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
