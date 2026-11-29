import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeWorld } from './world.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, LOOP, popupAt, captionAt } from './timeline.js';
import { CAM0, FOV } from './layout.js';
import { DEG, wobble, smooth } from './util.js';
import { flown } from './sched.js';
import { makeCompositor } from './compose.js';

const W = 1080, H_ = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');
const RES = Math.min(1, Math.max(0.25, Number(params.get('res') || 1)));
const RW = Math.round(W * RES), RH = Math.round(H_ * RES);

const stage = document.getElementById('stage');
// plain depth buffer: street scale (near plane 0.15 m); the black hole's parts are drawn 6 km out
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
scene.fog = new THREE.FogExp2(new THREE.Color(0.02, 0.025, 0.045), 0.00012);
const camera = new THREE.PerspectiveCamera(FOV, W / H_, 0.15, 30000);
camera.rotation.order = 'YXZ';
scene.add(camera);
const world = makeWorld(scene);
const overlay = makeOverlay();

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(RW, RH, { type: THREE.HalfFloatType, samples: 4 }));
composer.setPixelRatio(1);
composer.setSize(RW, RH);
composer.addPass(new RenderPass(scene, camera));
const expo = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uExp: { value: 1 }, uVeil: { value: new THREE.Vector4(1, 1, 1, 0) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uExp; uniform vec4 uVeil; varying vec2 vUv;
    void main() { vec3 c = texture2D(tDiffuse, vUv).rgb * uExp; c = mix(c, uVeil.rgb, uVeil.a); gl_FragColor = vec4(c, 1.0); }`,
});
composer.addPass(expo);
const bloom = new UnrealBloomPass(new THREE.Vector2(RW / 2, RH / 2), 0.35, 0.45, 1.25);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.24 }, uTitle: { value: 0 }, uAb: { value: 0 }, uCount: { value: 1 }, uCap: { value: 0 }, uCapY: { value: 0.396 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uTitle; uniform float uAb; uniform float uCount; uniform float uCap; uniform float uCapY;
    float back(vec2 uv, float cy, float w, float h) { vec2 d = vec2((uv.x - 0.5) / w, (uv.y - cy) / h); return exp(-d.x * d.x * d.x * d.x - d.y * d.y); }
    varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      vec2 off = c * uAb * 0.012;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.15);
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // a soft dark band behind the title and the counter so they read over a bright sky
      // soft dark backings only as wide as the text: behind the title, the counter, the popup / caption
      col *= 1.0 - uTitle * 0.42 * back(vUv, 0.849, 0.47, 0.085);
      col *= 1.0 - uCount * 0.32 * back(vUv, 0.69, 0.36, 0.05);
      col *= 1.0 - uCap * 0.5 * back(vUv, uCapY, 0.37, 0.05);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// the camera: just behind you on the deck, a phone held up at 2.4 m, looking out along the pier and up a little at the
// Moon low over the sea. It never moves on its own; it shakes, and it is pushed down when your weight triples.
function placeCamera(v, o, snap) {
  const sh = window.__cover ? 0 : (o ? o.shake : 0) + snap * 0.6;
  const jolt = window.__cover ? 0 : (o ? o.jolt : 0);
  const drop = o ? o.drop : 0, rise = o ? o.rise : 0;
  let x = CAM0.x + wobble(v * 0.4, 2) * 0.012, y = CAM0.y + wobble(v * 0.33, 3) * 0.01 - drop, z = CAM0.z;
  let pitch = CAM0.pitch + (wobble(v * 0.3, 7) * 0.2 + drop * 2.2) * DEG, yaw = -CAM0.yaw + wobble(v * 0.27, 5) * 0.2 * DEG, roll = wobble(v * 0.21, 9) * 0.25 * DEG;
  if (sh > 0) {
    x += wobble(v * 13, 1) * 0.012 * sh; y += wobble(v * 11, 4) * 0.012 * sh;
    pitch += wobble(v * 17, 6) * 0.4 * DEG * sh; roll += wobble(v * 9, 8) * 0.55 * DEG * sh; yaw += wobble(v * 15, 2) * 0.28 * DEG * sh;
  }
  pitch -= (snap * 0.8 + jolt * 0.9) * DEG;
  y -= jolt * 0.05;
  // the black hole's last moment: the ground under you lets go and you rise, tipping toward it
  if (rise > 0) { const d = flown(rise * 0.9); y += 0.55 * d; z -= 0.6 * d; pitch -= 9 * rise * DEG; roll += 4 * rise * DEG; }
  camera.position.set(x, y, z);
  camera.rotation.set(pitch, yaw, roll);
  camera.fov = FOV;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}

function update(v, cover = -1) {
  const s = state(v);
  if (cover >= 0) s.flash = Math.max(s.flash, cover);
  placeCamera(v, null, 0);
  const o = world.setStop(s.i, v, camera);
  placeCamera(v, o, 0);
  world.sky.mesh.position.copy(camera.position);
  expo.uniforms.uExp.value = o.exp;
  bloom.strength = o.bloom;
  finish.uniforms.uAb.value = o.ab || 0;
  finish.uniforms.uTitle.value = window.__cover ? 1.15 : s.title;
  const pu = popupAt(v), cp = captionAt(v), hide = 1 - Math.min(1, s.flash || 0);
  finish.uniforms.uCount.value = window.__cover ? 0 : hide;
  finish.uniforms.uCap.value = window.__cover ? 0 : Math.max(pu ? pu.alpha : 0, cp ? cp.alpha : 0) * hide * (o.capBack ?? 1);
  finish.uniforms.uCapY.value = pu ? 1 - 1150 / 1920 : 1 - 1165 / 1920;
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
  await document.fonts.load('italic 500 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  if (!params.has('dom')) comp = await makeCompositor(renderer.domElement, stage);
  for (const t of [44, 42, 40, 37, 34, 33, 30, 27, 24, 22, 20, 18, 16, 13, 10, 8, 6, 4, 2, 0]) renderFrame(t);   // compile everything once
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
