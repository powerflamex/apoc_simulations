// jupiter-rescue: the scene, your phone (one spot at the near end of the corridor until you step back into the pod; it
// zooms and turns), CaseOh's gun (its own pass, always in the lower right), the light, the post effects, the roster
// portraits. Everything is a pure function of video time (renderFrame(t)).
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
import { makeCrew, makeFigure, addKeiFace, FIG } from './crew.js';
import { makeFX } from './fx.js';
import { makeGun } from './gun.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, T_END, B, CAM0, HATCH, POD, SHOTS, camAim, camPos, podAim, launchOff, gunUp, mateoX, mateoZ } from './timeline.js';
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
const crew = makeCrew(scene, keis.mat);
const fx = makeFX(scene, keis);
const gun = makeGun(envRT.texture);
const SHOT_P = SHOTS.map((_, j) => keis.shotPos(j, new THREE.Vector3()));

// ---------- the light ----------
const hemi = new THREE.HemisphereLight(0x8a96b4, 0x2e2a28, 0.55); scene.add(hemi);
const SUN = new THREE.Vector3(0.55, 0.45, 0.7).normalize();
const sunL = new THREE.DirectionalLight(0xfff0dc, 1.6);
sunL.castShadow = true; sunL.shadow.mapSize.set(4096, 4096); sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.03; sunL.shadow.radius = 3;
Object.assign(sunL.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 220 });
const lcen = new THREE.Vector3(0, 0, -28);
sunL.position.copy(SUN).multiplyScalar(90).add(lcen); sunL.target.position.copy(lcen);
scene.add(sunL, sunL.target);
const jupL = new THREE.DirectionalLight(0xffd6a8, 0.45); jupL.position.copy(JUP.dir).multiplyScalar(80).add(lcen); jupL.target.position.copy(lcen); scene.add(jupL, jupL.target);
const youL = new THREE.PointLight(0xfff2e6, 2.5, 10, 1.4); youL.position.set(CAM0.x + 0.6, 2.7, CAM0.z - 0.8); scene.add(youL);

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H_PX, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1); composer.setSize(W, H_PX);
composer.addPass(new RenderPass(scene, camera));
const gunPass = new RenderPass(gun.scene, gun.cam); gunPass.clear = false; gunPass.clearDepth = true;
composer.addPass(gunPass);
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
const IMP = [[B.burst, 0.45], [B.guardShot, 0.15], [B.slam, 0.8], [B.flip + 0.75, 0.12], [B.stumble + 0.4, 0.12], [B.lunge + 0.6, 0.35],
  ...SHOTS.map((S) => [S.t, S.kind === 'ring' ? 0.08 : 0.1])];
function shakeAt(v) {
  let s = 0; for (const [t, a] of IMP) if (v > t && v < t + 1.2) s += a * Math.exp(-(v - t) * 6);
  // the launch: a long rumble
  s += 0.9 * smooth(B.launch - 0.05, B.launch + 0.1, v) * (1 - 0.7 * smooth(B.launch + 0.4, B.quiet, v)) * (1 - smooth(B.quiet - 0.1, B.quiet + 0.2, v));
  return s;
}
const aimV = new THREE.Vector3();
function camAt(v) {
  const p = camPos(v), lo = launchOff(v);
  let a;
  if (v < B.step + 0.35) a = camAim(v);
  else {
    const jh = crew.joeHead.clone().sub(new THREE.Vector3(lo.x, lo.y, lo.z));
    a = podAim(v, jh);
  }
  aimV.set(a.x + lo.x, a.y + lo.y, a.z + lo.z);
  return { pos: new THREE.Vector3(p.x + lo.x, p.y + lo.y, p.z + lo.z), aim: aimV, fov: a.fov };
}

const tmpV = new THREE.Vector3(), tmpG = new THREE.Vector3();
let lastS = null;
function gunTarget(v) {
  if (gunUp(v) < 0.01) return null;
  let j = 0; while (j < SHOTS.length - 1 && SHOTS[j].t + 0.1 < v) j++;
  // (between firing beats it holds on the next target; at the start it is on the swarm behind Mateo, then swings to the ring)
  if (v < B.whip + 0.5) { const m = tmpG.set(mateoX(v) + 0.3, 2.3, mateoZ(v) - 3.5); return m.lerp(SHOT_P[j], smooth(B.whip, B.whip + 0.5, v)); }
  return SHOT_P[j];
}
function update(v) {
  const s = state(v);
  lastS = s;
  crew.frame(v, s);
  const c = camAt(v);
  const sk = shakeAt(v);
  camera.position.copy(c.pos);
  camera.position.x += wobble(v * 0.5, 2) * 0.01 + wobble(v * 31, 3) * sk * 0.02;
  camera.position.y += wobble(v * 0.7, 5) * 0.008 + wobble(v * 37, 6) * sk * 0.02;
  camera.fov = c.fov; camera.updateProjectionMatrix();
  camera.lookAt(c.aim);
  const zk = 50 / c.fov;
  camera.rotateY(wobble(v * 0.45, 4) * 0.12 * DEG * zk * 0.35 + wobble(v * 43, 4) * sk * 0.012);
  camera.rotateX(wobble(v * 0.55, 3) * 0.1 * DEG * zk * 0.35 + wobble(v * 47, 3) * sk * 0.012);
  camera.rotateZ(wobble(v * 29, 5) * sk * 0.01);
  camera.updateMatrixWorld();
  sky.mesh.position.copy(camera.position);

  keis.frame(v, s, crew, camera);
  fx.frame(v);
  base.frame(v, s);
  gun.frame(v, camera, gunTarget(v), s.alarm);

  // light: red with the alarm; inside the pod the sun is off (the cabin's own lights)
  const al = s.alarm;
  const inPod = smooth(B.step + 0.2, B.step + 0.6, v);
  hemi.color.setRGB(0.54, 0.59, 0.7).lerp(new THREE.Color(0.75, 0.35, 0.33), 0.45 * al);
  hemi.intensity = lerp(0.55 + 0.1 * al, 0.32, inPod);
  sunL.intensity = lerp(1.6, 0.0, inPod);
  jupL.intensity = lerp(0.45, 0.0, inPod);
  youL.intensity = lerp(2.5, 0, inPod);
  sky.uniforms.uT.value = v;
  sky.uniforms.uPx.value = (camera.fov * DEG) / H_PX;
  const fl = smooth(B.launch - 0.05, B.launch + 0.05, v) * (1 - smooth(B.launch + 0.2, B.launch + 0.9, v));
  sky.uniforms.uFlash.value = 0.25 * fl;
  keis.mat.userData.uGlow.value = 0.04;
  bloom.strength = 0.18 + 0.25 * fl;
  finish.uniforms.uWhite.value = window.__cover ? 0 : s.white;
  finish.uniforms.uRed.value = al * (0.3 + 0.2 * Math.sin(v * 5)) * (1 - 0.6 * inPod);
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

// ---------- the roster portraits: our own heads, rendered black and white (and Joe's gold one) ----------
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
  const shoot = (id, gold) => {
    const F = makeFigure(id, FIG[id]);
    if (gold) { const jf = addKeiFace(F, keis.mat); jf.face.visible = true; for (const h of jf.human) h.visible = false; }
    F.pose({}); ps.add(F.root); F.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); F.head.getWorldPosition(hp); hp.y += 0.1 * F.h;
    pc.position.set(hp.x + 0.12, hp.y + 0.03, hp.z + 1.25 * (id === 'caseoh' ? 1.12 : 1)); pc.lookAt(hp.x, hp.y - 0.08, hp.z);
    ps.background = new THREE.Color(gold ? 0x6a5420 : 0x5c5c5c);
    renderer.setRenderTarget(prt); renderer.render(ps, pc); renderer.readRenderTargetPixels(prt, 0, 0, 276, 256, buf); renderer.setRenderTarget(null);
    ps.remove(F.root);
    const cv = document.createElement('canvas'); cv.width = 276; cv.height = 256;
    const g = cv.getContext('2d'); const img = g.createImageData(276, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 276; x++) {
      const i = ((255 - y) * 276 + x) * 4, o = (y * 276 + x) * 4;
      if (gold) {
        for (let c = 0; c < 3; c++) img.data[o + c] = Math.min(255, Math.round(Math.pow(buf[i + c] / 255, 0.8) * 255 * 1.15));
      } else {
        let l = (0.3 * buf[i] + 0.59 * buf[i + 1] + 0.11 * buf[i + 2]) / 255;
        l = Math.pow(clamp((l - 0.04) * (id === 'speed' ? 1.9 : 1.25)), id === 'speed' ? 0.7 : 0.85);
        img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(l * 255);
      }
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = gold ? '#ffd24a' : '#ffffff'; g.lineWidth = 6; g.strokeRect(3, 3, 270, 250);
    return cv;
  };
  for (const id in FIG) out[id] = shoot(id, false);
  out.joeGold = shoot('joe', true);
  renderer.toneMapping = tm;
  return out;
}
let overlay = null;

let comp = null;
function renderFrame(t) {
  update(Math.min(t, VIDEO_DURATION - 1 / 120));
  renderer.autoClear = true;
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
  for (const t of [44, 40, 36, 28, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, crew, keis, base, fx, gun, comp: () => comp, s: () => lastS };
  window.DURATION = VIDEO_DURATION;
  window.__look = (id, dist = 0.9, yaw = 0) => {
    const ps = new THREE.Scene();
    ps.environment = envRT.texture; ps.environmentIntensity = 0.45;
    ps.background = new THREE.Color(0x2a2c30);
    ps.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.0));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.6); key.position.set(1.2, 2.5, 3); ps.add(key);
    const pc = new THREE.PerspectiveCamera(30, 1080 / 1920, 0.05, 30);
    const c = new THREE.Vector3();
    const F = makeFigure(id, FIG[id]); if (id === 'joe' && dist < 0) { const jf = addKeiFace(F, keis.mat); jf.face.visible = true; for (const h of jf.human) h.visible = false; dist = -dist; }
    F.pose({}); ps.add(F.root); F.root.updateMatrixWorld(true); F.head.getWorldPosition(c); c.y += 0.1 * F.h;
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
