// keis-earth: the plaza, your phone (one spot on the top step; it turns and zooms), the light, the post effects, the
// roster portraits. Everything is a pure function of video time (renderFrame(t)); after T_END the scene is drawn at the
// moments just before frame 0 while the white clears (the loop).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makePlaza } from './plaza.js';
import { makePuffs, makeFX } from './fx.js';
import { makePod } from './pod.js';
import { makePeople } from './people.js';
import { makeCaseOh } from './caseoh.js';
import { makeSwarm, buildKei, makeKeiMaterial } from './keis.js';
import { makeVehicles, busAt } from './vehicles.js';
import { makeFigure, FIG } from './crew.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, T_END, B, CAMK, CAM0, SHOTS, LENS_SHOT, sceneT, POD_REST, podPos, LS } from './timeline.js';
import { lerp, smooth, wobble, clamp, keys, DEG } from './util.js';

const W = 1080, H_PX = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
const DBG = (k) => params.get('dbg')?.split(',').includes(k);
window.__cover = params.has('cover');

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H_PX, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.className = 'gl';
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, W / H_PX, 0.1, 6000);
scene.add(camera);
const pmrem = new THREE.PMREMGenerator(renderer);
// the night city as a reflection: dark, with warm lamps and bright coloured screens all round (the gold picks them up)
function nightEnv() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0x11131c, side: THREE.BackSide })));
  const add = (c, k, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  add(0xffd9a8, 6, 0, 30, 0, 30, 30);                 // the sky glow / lamps above
  add(0xff2a6d, 4, -30, 8, -20, 16, 9); add(0x00c2ff, 4, 30, 10, -10, 16, 9); add(0xffd400, 4, 10, 6, -35, 18, 10); add(0x9adfb8, 1.5, -20, 6, 30, 16, 9);
  add(0xffb070, 5, 25, 4, 25, 20, 6); add(0xfff0e0, 4, -35, 3, 10, 20, 5);
  add(0x4a3a30, 1.5, 0, -30, 0, 60, 60);              // the lit paving
  return pmrem.fromScene(s, 0.04).texture;
}
const envNight = nightEnv();
const envRoom = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environment = envNight;
scene.environmentIntensity = 0.5;

const plainMat = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });

const plaza = makePlaza(scene);
const puffs = makePuffs(scene, 2600, false);
const puffsAdd = makePuffs(scene, 1600, true);
const pod = makePod(scene, puffs, puffsAdd);
const vehicles = makeVehicles(scene, plainMat, glowMat);
const caseoh = makeCaseOh(scene, pod);
const swarm = makeSwarm(scene, { pod, busAt, caseoh });
swarm.mat.envMap = envNight; swarm.mat.envMapIntensity = 1.0;
caseoh.aimTarget = (j, out) => swarm.shotPos(Math.min(j, SHOTS.length - 1), out);
const fx = makeFX(scene, { hitP: new THREE.Vector3(POD_REST.x, 0, POD_REST.z + 1), hitT: B.hit, shots: SHOTS, lensShot: LENS_SHOT, cam: CAM0, shotPos: (j, out) => swarm.shotPos(j, out), muzzle: () => caseoh.muzzle });
const people = makePeople(scene, { busAt, fxPhones: fx.phones });
// the steam and smoke from the coins' bursts would be too much; the shots get a small gold puff each
for (let j = 0; j < SHOTS.length; j++) { const p = swarm.shotPos(j, new THREE.Vector3());
  for (let k = 0; k < 6; k++) puffsAdd.add({ t0: SHOTS[j], life: 0.35, p: p.clone(), v: new THREE.Vector3(Math.sin(k * 1.1) * 2, Math.cos(k * 1.7) * 2, Math.sin(k * 2.3) * 2), drag: 4, r0: 0.25, r1: 0.7, k: 6, col: new THREE.Color(2.6, 1.9, 0.6), a: 0.6, fin: 0.01, fo: 0.8 }); }

// ---------- the light ----------
const hemi = new THREE.HemisphereLight(0x6a78a8, 0x3a3028, 0.7); scene.add(hemi);
const moon = new THREE.DirectionalLight(0xb8c4ff, 0.5);
moon.castShadow = true; moon.shadow.mapSize.set(4096, 4096); moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.03; moon.shadow.radius = 3;
Object.assign(moon.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
const lcen = new THREE.Vector3(0, 0, -30);
moon.position.set(-40, 90, 30).add(lcen); moon.target.position.copy(lcen); scene.add(moon, moon.target);
// lamps: the ones that light the faces you see
for (const [x, z] of [[-8.5, -6], [8.5, -6], [-11, -20], [11, -20], [-11, -36], [11, -36], [-13, -60], [12, -60]]) {
  const l = new THREE.PointLight(0xffc98a, DBG('nolamps') ? 0 : 55, 30, 1.6); l.position.set(x, 5.2, z); scene.add(l);
}
const stallL = new THREE.PointLight(0xffb060, 60, 18, 1.5); stallL.position.set(-11.5, 3.2, -52.5); scene.add(stallL);
const screenL = new THREE.PointLight(0xff5ab0, 90, 60, 1.4); screenL.position.set(0, 14, -76); scene.add(screenL);
const towerL = new THREE.PointLight(0x60b0ff, 140, 80, 1.4); towerL.position.set(19, 30, -78); scene.add(towerL);
const youL = new THREE.PointLight(0xfff0e0, 2, 12, 1.4); youL.position.set(0.8, 3.6, -0.8); scene.add(youL);
const flashL = new THREE.PointLight(0xffd0a0, 0, 200, 1.1); flashL.position.set(POD_REST.x, 4, POD_REST.z + 3); scene.add(flashL);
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
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.3, 0.25, 1.25);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uWhite: { value: 0 }, uAb: { value: 0 }, uFlash: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uVig; uniform float uWhite; uniform float uAb; uniform float uFlash; varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.1);
      vec2 c = vUv - 0.5; float vg = dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col *= 1.0 - uVig * vg;
      col = mix(col, vec3(1.0, 0.93, 0.82), uFlash);
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera ----------
const CK = [1, 2, 3, 4].map((c) => CAMK.map((k) => [k[0], k[c]]));
const aimV = new THREE.Vector3(), folV = new THREE.Vector3(), wallAim = new THREE.Vector3(0, 2.35, -4);
const IMP = [[B.hit, 1.3], [B.hatch, 0.25], [B.slam, 0.35], [B.busStop - 0.1, 0.1], [B.swoop + 0.25, 0.35], [B.burstLens, 0.45], ...SHOTS.map((t) => [t, 0.12])];
function shakeAt(t) { let s = 0; for (const [t0, a] of IMP) if (t > t0 && t < t0 + 1.5) s += a * Math.exp(-(t - t0) * 4.5); return s; }
function camAt(t) {
  aimV.set(keys(CK[0], t), keys(CK[1], t), keys(CK[2], t));
  let fov = keys(CK[3], t, true);
  // before the hit: the phone follows the pod down (it sits just below the middle, under the title)
  if (t < B.hit + 0.4) {
    const pp = podPos(Math.min(t, B.hit)), k = 1 - smooth(B.hit - 0.35, B.hit + 0.35, t);
    folV.set(pp.x, pp.y, pp.z);
    const d = folV.distanceTo(camera.position);
    folV.y += d * Math.tan(0.07 * fov * DEG);
    aimV.lerp(folV, k);
  }
  // the run back to the pod: the phone follows CaseOh and zooms after him
  const f = smooth(B.run3 - 0.1, B.run3 + 0.45, t) * (1 - smooth(B.pull - 0.05, B.pull + 0.4, t));
  if (f > 0) {
    if (caseoh.visible) folV.copy(caseoh.head); else folV.copy(pod.hatchP);
    folV.y -= 0.25;
    const d = folV.distanceTo(camera.position);
    aimV.lerp(folV, f);
    fov = Math.exp(lerp(Math.log(fov), Math.log(clamp(2 * Math.atan2(2.3, d) / DEG, 8.5, 58)), f));
  }
  // the pull back: the wall of faces
  const g = smooth(B.pull - 0.05, B.pull + 0.4, t);
  aimV.lerp(wallAim, g); fov = Math.exp(lerp(Math.log(fov), Math.log(62), g));
  return { aim: aimV, fov };
}

let lastS = null;
function update(v) {
  const s = state(v);
  const t = s.t;
  lastS = s;
  camera.position.set(CAM0.x, CAM0.y, CAM0.z);
  const c = camAt(t);
  const sk = shakeAt(t);
  camera.position.set(CAM0.x + wobble(t * 0.5, 2) * 0.01 + wobble(t * 31, 3) * sk * 0.02, CAM0.y + wobble(t * 0.7, 5) * 0.008 + wobble(t * 37, 6) * sk * 0.02, CAM0.z);
  if (params.has('camaim')) { const q = params.get('camaim').split(',').map(Number); c.aim.set(q[0], q[1], q[2]); c.fov = Number(params.get('camfov') || 30); }
  camera.fov = c.fov; camera.updateProjectionMatrix();
  camera.lookAt(c.aim);
  const zk = 50 / c.fov;
  camera.rotateY(wobble(t * 0.45, 4) * 0.12 * DEG * Math.min(zk, 5) * 0.35 + wobble(t * 43, 4) * sk * 0.012);
  camera.rotateX(wobble(t * 0.55, 3) * 0.1 * DEG * Math.min(zk, 5) * 0.35 + wobble(t * 47, 3) * sk * 0.012);
  camera.rotateZ(wobble(t * 29, 5) * sk * 0.01);
  camera.updateMatrixWorld();
  plaza.sky.position.copy(camera.position);

  plaza.frame(t);
  pod.frame(t);
  vehicles.frame(t);
  caseoh.frame(t);
  swarm.frame(t);
  people.frame(t);
  fx.frame(t);
  if (DBG('nofire')) pod.fireL.intensity = 0;
  if (DBG('nopuff')) { puffs.mesh.visible = false; puffsAdd.mesh.visible = false; }
  puffs.frame(t, camera); puffsAdd.frame(t, camera);

  // the hit: a flash, the sky lit orange by the falling pod
  const fl = smooth(B.hit - 0.02, B.hit + 0.02, t) * (1 - smooth(B.hit + 0.06, B.hit + 0.6, t));
  flashL.intensity = 120 * fl;
  const pp = pod.group.position;
  plaza.skyM.uniforms.uGlow.value = t < B.hit ? 0.35 : 0.35 * Math.exp(-(t - B.hit) * 1.5);
  plaza.skyM.uniforms.uGlowDir.value.set(pp.x - camera.position.x, pp.y - camera.position.y, pp.z - camera.position.z);
  youL.intensity = 2 + 14 * smooth(LS(28.5), LS(30), t);
  bloom.strength = 0.3;
  finish.uniforms.uWhite.value = window.__cover ? 0 : s.white;
  finish.uniforms.uFlash.value = 0.2 * smooth(B.hit - 0.01, B.hit + 0.015, t) * (1 - smooth(B.hit + 0.03, B.hit + 0.2, t));
  finish.uniforms.uAb.value = 0.4 * sk;
  s.hide = smooth(0.5, 0.95, s.white);
  overlay(v, s);
  return s;
}

// ---------- the roster portraits (black and white heads) ----------
function makePortraits() {
  const out = {};
  const ps = new THREE.Scene();
  ps.environment = envRoom; ps.environmentIntensity = 0.5;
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
// ---------- the Kei face for the tower screen ----------
function makeFaceTex() {
  const ps = new THREE.Scene();
  ps.background = new THREE.Color(0x2a1a08);
  ps.environment = envRoom; ps.environmentIntensity = 1.0;
  ps.add(new THREE.HemisphereLight(0xfff0d0, 0x302010, 1.4));
  const key = new THREE.DirectionalLight(0xfff2e0, 3.0); key.position.set(1.0, 2.0, 3); ps.add(key);
  const m = new THREE.Mesh(buildKei(64), makeKeiMaterial({ envMapIntensity: 0.9 })); ps.add(m);
  const pc = new THREE.PerspectiveCamera(30, 1, 0.05, 20); pc.position.set(0, -0.02, 2.05); pc.lookAt(0, -0.02, 0);
  const frt = new THREE.WebGLRenderTarget(512, 512, { samples: 4 }); frt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(frt); renderer.render(ps, pc); renderer.setRenderTarget(null);
  return frt.texture;
}
let overlay = null;

let comp = null;
function renderFrame(t) {
  update(Math.min(t, VIDEO_DURATION - 1 / 120));
  if (DBG('nopost')) renderer.render(scene, camera); else composer.render();
  if (comp) comp.paint();
}

async function boot() {
  await document.fonts.load('500 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  plaza.towerScreen.uniforms.uFace.value = makeFaceTex();
  overlay = makeOverlay(makePortraits());
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 36, 28, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, state, update, people, swarm, caseoh, pod, fx, plaza, s: () => lastS };
  window.DURATION = VIDEO_DURATION;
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
