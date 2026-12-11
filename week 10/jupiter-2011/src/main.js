// jupiter-2011: the scene, your phone (one spot at the near end of the corridor; it zooms and turns), the light, the post
// effects, the black-and-white roster portraits. Everything is a pure function of video time (renderFrame(t)).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeSky, JUP } from './sky.js';
import { makeBase } from './base.js';
import { makeKeis } from './keis.js';
import { makeCrew, makeFigure, FIG } from './crew.js';
import { makeFX } from './fx.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, T_END, B, CAMK, CAM0, HATCH, SHOTS } from './timeline.js';
import { lerp, smooth, wobble, clamp, keys, DEG } from './util.js';

const W = 1080, H_PX = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H_PX, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.className = 'gl';
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H_PX, 0.08, 6000);
scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.03);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.45;

const sky = makeSky(); scene.add(sky.mesh);
const base = makeBase(scene);
const keis = makeKeis(scene);
keis.mat.envMapIntensity = 0.75;
const crew = makeCrew(scene);
const fx = makeFX(scene, keis);

// ---------- the light ----------
const hemi = new THREE.HemisphereLight(0x8a96b4, 0x2e2a28, 0.55); scene.add(hemi);
const SUN = new THREE.Vector3(0.55, 0.45, 0.7).normalize();
const sunL = new THREE.DirectionalLight(0xfff0dc, 1.6);
sunL.castShadow = true; sunL.shadow.mapSize.set(4096, 4096); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.03; sunL.shadow.radius = 3;
Object.assign(sunL.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
const lcen = new THREE.Vector3(0, 0, -30);
sunL.position.copy(SUN).multiplyScalar(90).add(lcen); sunL.target.position.copy(lcen);
scene.add(sunL, sunL.target);
const jupL = new THREE.DirectionalLight(0xffd6a8, 0.45); jupL.position.copy(JUP.dir).multiplyScalar(80).add(lcen); jupL.target.position.copy(lcen); scene.add(jupL, jupL.target);
const youL = new THREE.PointLight(0xfff2e6, 2.0, 9, 1.4); youL.position.set(CAM0.x + 0.6, 2.6, CAM0.z - 0.6); scene.add(youL);   // (the near lamp: CaseOh and the wall of faces read)
const flashL = new THREE.PointLight(0xffd8a0, 0, 30, 1.2); flashL.position.set(HATCH.x - 1, 4.5, HATCH.z); scene.add(flashL);
// shadows only from the things that stand in the light
scene.traverse((o) => { if (o.isMesh && o.castShadow === undefined) o.castShadow = false; });

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H_PX, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H_PX);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv);
    if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(clamp(c.rgb, 0.0, 16.0), 1.0); }`,
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.2, 0.3, 1.3);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uWhite: { value: 0 }, uRed: { value: 0 }, uAb: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uVig; uniform float uWhite; uniform float uRed; uniform float uAb; varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      vec2 c = vUv - 0.5; float vg = dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col *= 1.0 - uVig * vg;
      col += vec3(0.5, 0.0, 0.0) * uRed * vg;
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera ----------
const CK = [1, 2, 3, 4].map((c) => CAMK.map((k) => [k[0], k[c]]));
const aimV = new THREE.Vector3(), hatchAim = new THREE.Vector3(HATCH.x + 0.3, 1.72, HATCH.z + 0.15);
const IMP = [[B.burst, 0.5], [B.surge, 0.45], [B.slam, 0.7], [B.launch, 1.0], [B.flip + 0.85, 0.18], [B.mateoGone - 0.6, 0.15], ...SHOTS.map((t) => [t, 0.13])];
function shakeAt(v) { let s = 0; for (const [t, a] of IMP) if (v > t && v < t + 1.2) s += a * Math.exp(-(v - t) * 6); return s; }
function camAt(v) {
  aimV.set(keys(CK[0], v), keys(CK[1], v), keys(CK[2], v));
  let fov = keys(CK[3], v, true);
  const pk = smooth(B.pod, B.pod + 0.4, v) * (1 - smooth(B.turnBack, B.turnBack + 0.32, v));
  aimV.lerp(hatchAim, pk); fov = lerp(fov, 46, pk);
  // the very end: a touch closer on the wall of faces
  fov = lerp(fov, 54, smooth(B.turnBack + 0.2, T_END, v));
  return { aim: aimV, fov };
}

const tmpV = new THREE.Vector3();
let lastS = null;
function update(v) {
  const s = state(v);
  lastS = s;
  const c = camAt(v);
  const sk = shakeAt(v);
  camera.position.set(CAM0.x + wobble(v * 0.5, 2) * 0.01 + wobble(v * 31, 3) * sk * 0.02, CAM0.y + wobble(v * 0.7, 5) * 0.008 + wobble(v * 37, 6) * sk * 0.02, CAM0.z);
  camera.fov = c.fov; camera.updateProjectionMatrix();
  camera.lookAt(c.aim);
  // hand-held: a slow drift, scaled with the zoom (a long lens shakes more)
  const zk = 50 / c.fov;
  camera.rotateY(wobble(v * 0.45, 4) * 0.12 * DEG * zk * 0.35 + wobble(v * 43, 4) * sk * 0.012);
  camera.rotateX(wobble(v * 0.55, 3) * 0.1 * DEG * zk * 0.35 + wobble(v * 47, 3) * sk * 0.012);
  camera.rotateZ(wobble(v * 29, 5) * sk * 0.01);
  camera.updateMatrixWorld();
  sky.mesh.position.copy(camera.position);

  crew.frame(v, s);
  keis.frame(v, s, crew);
  fx.frame(v, crew);
  base.frame(v, s);

  // light: red with the alarm; the shots light the front; the launch floods through the roof
  const al = s.alarm;
  hemi.color.setRGB(0.54, 0.59, 0.7).lerp(new THREE.Color(0.75, 0.35, 0.33), 0.45 * al);
  hemi.intensity = 0.55 + 0.1 * al;
  sunL.intensity = 1.6;
  youL.intensity = 2.0 + 2.5 * smooth(35, 37, v);
  const fl = smooth(B.launch - 0.05, B.launch + 0.05, v) * (1 - smooth(B.launch + 0.2, B.launch + 0.7, v));
  flashL.intensity = 120 * fl;
  sky.uniforms.uT.value = v;
  sky.uniforms.uPx.value = (camera.fov * DEG) / H_PX;
  sky.uniforms.uFlash.value = 0.35 * fl;
  keis.mat.userData.uGlow.value = 0.04;
  bloom.strength = 0.18 + 0.3 * fl;
  finish.uniforms.uWhite.value = window.__cover ? 0 : s.white;
  finish.uniforms.uRed.value = al * (0.3 + 0.2 * Math.sin(v * 5));
  finish.uniforms.uAb.value = 0.3 * sk;
  s.hide = smooth(0.5, 0.95, s.white);
  overlay(v, s, project);
  return s;
}
// screen position of a crew member's tag anchor (null if behind you or hidden)
function project(id) {
  const P = crew.P[id];
  if (!P.root.visible) return null;
  tmpV.copy(crew.headPos[id]).project(camera);
  if (tmpV.z > 1 || tmpV.x < -1.1 || tmpV.x > 1.1 || tmpV.y < -1.1 || tmpV.y > 1.1) return null;
  return { x: (tmpV.x * 0.5 + 0.5) * W, y: (1 - (tmpV.y * 0.5 + 0.5)) * H_PX };
}

// ---------- the roster portraits: our own heads, rendered black and white ----------
function makePortraits() {
  const out = {};
  const ps = new THREE.Scene();
  ps.environment = envRT.texture; ps.environmentIntensity = 0.5;
  ps.background = new THREE.Color(0x5c5c5c);
  ps.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 3.2); key.position.set(1.5, 2.5, 3); ps.add(key);
  const pc = new THREE.PerspectiveCamera(26, 276 / 256, 0.05, 20);
  const prt = new THREE.WebGLRenderTarget(276, 256, { samples: 4 });
  const buf = new Uint8Array(276 * 256 * 4);
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  for (const id in FIG) {
    const F = makeFigure(id, FIG[id]);
    F.pose({}); ps.add(F.root); F.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); F.head.getWorldPosition(hp); hp.y += 0.1 * F.h;
    pc.position.set(hp.x + 0.12, hp.y + 0.03, hp.z + 1.25 * (id === 'caseoh' ? 1.12 : 1)); pc.lookAt(hp.x, hp.y - 0.08, hp.z);
    renderer.setRenderTarget(prt); renderer.render(ps, pc); renderer.readRenderTargetPixels(prt, 0, 0, 276, 256, buf); renderer.setRenderTarget(null);
    ps.remove(F.root);
    const cv = document.createElement('canvas'); cv.width = 276; cv.height = 256;
    const g = cv.getContext('2d'); const img = g.createImageData(276, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 276; x++) {
      const i = ((255 - y) * 276 + x) * 4, o = (y * 276 + x) * 4;
      let l = (0.3 * buf[i] + 0.59 * buf[i + 1] + 0.11 * buf[i + 2]) / 255;
      l = Math.pow(clamp((l - 0.04) * (id === 'speed' ? 1.9 : 1.25)), id === 'speed' ? 0.7 : 0.85);
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(l * 255); img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(3, 3, 270, 250);
    out[id] = cv;
  }
  renderer.toneMapping = tm;
  return out;
}
let overlay = null;

let comp = null;
function renderFrame(t) {
  update(Math.min(t, VIDEO_DURATION - 1 / 120));
  composer.render();
  if (comp) comp.paint();
}

async function boot() {
  await document.fonts.load('500 40px Cormorant');
  await document.fonts.load('italic 500 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  overlay = makeOverlay(makePortraits());
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 36, 28, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, crew, keis, base, fx, comp: () => comp, s: () => lastS };
  window.DURATION = VIDEO_DURATION;
  // debug close-ups in colour (not used by the video): window.__look('kei' | crew id, distance, yaw) -> PNG data URL of the canvas
  window.__look = (id, dist = 0.9, yaw = 0) => {
    const ps = new THREE.Scene();
    ps.environment = envRT.texture; ps.environmentIntensity = 0.45;
    ps.background = new THREE.Color(0x2a2c30);
    ps.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.0));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.6); key.position.set(1.2, 2.5, 3); ps.add(key);
    const pc = new THREE.PerspectiveCamera(30, 1080 / 1920, 0.05, 30);
    let c = new THREE.Vector3();
    if (id === 'kei') { const m = new THREE.Mesh(keis.mesh.geometry, keis.mat); m.position.set(0, 1.5, 0); ps.add(m); c.set(0, 1.35, 0); }
    else { const F = makeFigure(id, FIG[id]); F.pose({}); ps.add(F.root); F.root.updateMatrixWorld(true); F.head.getWorldPosition(c); c.y += 0.1 * F.h; }
    pc.position.set(c.x + dist * Math.sin(yaw), c.y + 0.03, c.z + dist * Math.cos(yaw)); pc.lookAt(c);
    renderer.setRenderTarget(null); renderer.render(ps, pc);
    return renderer.domElement.toDataURL('image/png');
  };
  window.__glInfo = (() => { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })();
  window.__ready = true;
  if (!RENDER_MODE) startPreview();
}

function startPreview() {
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H_PX)})`; };
  fit(); addEventListener('resize', fit);
  const hud = document.createElement('div'); hud.id = 'hud'; document.body.appendChild(hud);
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
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (playing) t = (t + dt) % VIDEO_DURATION;
    renderFrame(t);
    hud.textContent = `${t.toFixed(2)}s ${playing ? '▶' : '❚❚'}  ${(1 / Math.max(dt, 1e-3)).toFixed(0)}fps`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => { console.error(e); window.__error = String((e && e.stack) || e); });
