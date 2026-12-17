// jupiter-fight: the scene, your phone (at the pod end of the corridor until you run up to join the line; it zooms and turns),
// your blaster (its own pass, always in the lower right), the crew's blasters and bolts, the thrown and slid blasters, the giant
// face, the light, the post effects, the roster portraits. Everything is a pure function of video time (renderFrame(t)); the last
// LOOP seconds show story time -LOOP..0, so the white clears onto frame 0.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { makeSky, JUP } from './sky.js';
import { makeBase } from './base.js';
import { makeKeis, makeKeiMaterial, buildKeiHeadFull } from './keis.js';
import { makeCrew, makeFigure, FIG } from './crew.js';
import { makeFX } from './fx.js';
import { makeGun, buildBlaster, MUZZLE } from './gun.js';
import { makeOverlay } from './overlay.js';
import { plan } from './plan.js';
import { state, storyV, VIDEO_DURATION, T_SWITCH, B, CAM0, SHOTS, THROW, SLOT, LOCKERS, camAim, camPos, throwPos, slidePos, faceZ } from './timeline.js';
import { lerp, smooth, wobble, clamp, DEG } from './util.js';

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

const PL = plan();
const sky = makeSky(); scene.add(sky.mesh);
const base = makeBase(scene);
const keis = makeKeis(scene);
keis.mat.envMapIntensity = 0.75;
const crew = makeCrew(scene, buildBlaster);
const fx = makeFX(scene);
const gun = makeGun(envRT.texture);

// ---------- the blasters that fly: the one CaseOh throws, the one that slides to Speed, Joe's barrel in the slot ----------
const mkB = (s = 0.55) => { const g = buildBlaster(); g.scale.setScalar(s); scene.add(g); g.visible = false; return g; };
const thrown = mkB(0.66), slid = mkB(0.66), slotGun = mkB(0.66);
// where CaseOh's hand really is when he lets go (the flight starts exactly there)
crew.frame(B.release); const HAND_REL = crew.hand.caseoh.clone();
// ---------- the giant face ----------
const giantMat = makeKeiMaterial(); giantMat.envMapIntensity = 0.8;
const giant = new THREE.Mesh(buildKeiHeadFull(72), giantMat);
giant.scale.set(8.4, 5.3, 6.5); giant.visible = false; giant.frustumCulled = false; scene.add(giant);
const giantL = new THREE.PointLight(0xffe0b0, 0, 30, 1.2); scene.add(giantL);

// ---------- the crew's bolts and muzzle flashes ----------
const boltM = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const BOLTS = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), boltM.clone()); m.frustumCulled = false; m.visible = false; scene.add(m); return m; });
const flashM = new THREE.MeshBasicMaterial({ color: 0xffa848, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const FLASH = Array.from({ length: 10 }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), flashM.clone()); m.frustumCulled = false; m.visible = false; scene.add(m); return m; });
const CREW_SHOTS = SHOTS.filter((S) => S.by !== 'you' && S.kind !== 'punch' && S.kind !== 'rush');
const giantHit = (S) => new THREE.Vector3(S.want[0] * 0.8, S.want[1] + 0.3, faceZ(S.t + 0.06) + 1.0);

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
const youL = new THREE.PointLight(0xfff2e6, 2.5, 10, 1.4); scene.add(youL);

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
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uWhite: { value: 0 }, uGold: { value: 0 }, uRed: { value: 0 }, uAb: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uVig; uniform float uWhite; uniform float uGold; uniform float uRed; uniform float uAb; varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      vec2 c = vUv - 0.5; float vg = dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col *= 1.0 - uVig * vg;
      col += vec3(0.5, 0.0, 0.0) * uRed * vg;
      col = mix(col, vec3(1.0, 0.8, 0.34) * (0.8 + 0.4 * dot(col, vec3(0.33))), uGold);
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera ----------
const IMP = [[B.kickDoor, 0.22], [B.guardShot, 0.06], [B.burst, 0.45], [B.faceIn, 0.5], [40.3, 0.35], ...B.punch.map((t) => [t, 0.1]), ...B.rushK.map((t) => [t, 0.1]),
  ...SHOTS.filter((S) => S.kind === 'erupt').map((S) => [S.t, 0.06]), ...SHOTS.filter((S) => S.by === 'you').map((S) => [S.t, 0.035])];
function shakeAt(v) {
  let s = 0; for (const [t, a] of IMP) if (v > t && v < t + 1.2) s += a * Math.exp(-(v - t) * 6);
  s += 0.25 * smooth(B.backAway, B.fill, v) * (v < T_SWITCH ? 1 : 0);      // the face coming: a growing rumble
  return s;
}
function camAt(sv) { const p = camPos(sv), a = camAim(sv); return { pos: new THREE.Vector3(p.x, p.y, p.z), aim: new THREE.Vector3(a.x, a.y, a.z), fov: a.fov }; }

const tmpV = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const YOU = SHOTS.filter((S) => S.by === 'you');
// what your gun points at: your current shot's Kei, else where the phone is pointing
function yourTarget(sv, aim) {
  for (const S of YOU) if (sv > S.t - 0.35 && sv < S.t + 0.12) { if (S.kind === 'giant') return giantHit(S); const t = PL.shotTarget[S.j]; if (t) return tmpV.set(t.x, t.y, t.z); }
  return aim;
}
let lastS = null;
function update(v) {
  const s = state(v), sv = s.sv;
  lastS = s;
  crew.frame(sv);
  const c = camAt(sv);
  const sk = shakeAt(sv);
  camera.position.copy(c.pos);
  camera.position.x += wobble(sv * 0.5, 2) * 0.01 + wobble(sv * 31, 3) * sk * 0.02;
  camera.position.y += wobble(sv * 0.7, 5) * 0.008 + wobble(sv * 37, 6) * sk * 0.02;
  camera.fov = c.fov; camera.updateProjectionMatrix();
  camera.lookAt(c.aim);
  const zk = 50 / c.fov;
  camera.rotateY(wobble(sv * 0.45, 4) * 0.12 * DEG * zk * 0.35 + wobble(sv * 43, 4) * sk * 0.012);
  camera.rotateX(wobble(sv * 0.55, 3) * 0.1 * DEG * zk * 0.35 + wobble(sv * 47, 3) * sk * 0.012);
  camera.rotateZ(wobble(sv * 29, 5) * sk * 0.01);
  camera.updateMatrixWorld();
  sky.mesh.position.copy(camera.position);
  youL.position.set(camera.position.x + 0.6, 2.7, camera.position.z - 0.8);

  keis.frame(sv, s, crew, camera);
  fx.frame(sv);
  base.frame(sv, s);

  // ---- the blaster CaseOh throws: in his hand, then spinning end over end down the corridor, then in Mateo's hand ----
  thrown.visible = false;
  if (sv >= B.release && sv < B.catch + 0.3) {
    thrown.visible = true;
    if (sv < B.catch) {
      const tp = throwPos(sv), u = tp.u;
      thrown.position.set(tp.x + (HAND_REL.x - THROW.p0.x) * (1 - u), tp.y + (HAND_REL.y - THROW.p0.y) * (1 - u), tp.z + (HAND_REL.z - THROW.p0.z) * (1 - u));
      const nx = throwPos(Math.min(sv + 0.02, B.catch));
      thrown.lookAt(nx.x, nx.y, nx.z); thrown.rotateX(tp.spin);
    } else { thrown.position.copy(crew.hand.mateo); thrown.position.y += 0.05; thrown.rotation.set(-1.2, 0, 0); }
  }
  // ---- the one that slides across the floor to Speed, and that he kicks up into his hand ----
  slid.visible = sv >= B.slide0 && sv < B.kickUp + 0.02;
  if (slid.visible) {
    if (sv < B.kick) { const sp = slidePos(sv); slid.position.set(sp.x, 0.09, sp.z); slid.rotation.set(0, Math.PI + 0.5 - sp.spin * 0.15 * (1 - sp.u), Math.PI / 2 * 0); }
    else {
      const u = clamp((sv - B.kick) / (B.kickUp - B.kick)), sp = slidePos(B.slide1), h = crew.hand.speed;
      slid.position.set(lerp(sp.x, h.x, u), lerp(0.09, h.y, u) + 1.0 * Math.sin(Math.PI * u), lerp(sp.z, h.z, u));
      slid.rotation.set(-4 * Math.PI * u, Math.PI + 0.5, 0);
    }
  }
  // ---- Joe's barrel slides out of the slot (pointing at the Kei staring in) and fires ----
  slotGun.visible = sv >= B.barrel - 0.05 && sv < B.door + 0.05;
  const slotD = tmpA.set(-0.82, 0.02, 0.57).normalize();
  if (slotGun.visible) {
    const s0 = lerp(-0.12, 0.3, smooth(B.barrel, B.barrel + 0.25, sv)) - 0.713 - 0.05 * Math.exp(-Math.max(0, sv - B.guardShot) * 18) * (sv > B.guardShot ? 1 : 0);
    slotGun.position.set(SLOT.x, SLOT.y, LOCKERS.z + LOCKERS.d / 2 + 0.02).addScaledVector(slotD, s0);
    tmpB.copy(slotGun.position).add(slotD); slotGun.lookAt(tmpB);
  }
  slotGun.updateMatrixWorld();

  // ---- the crew's bolts: from the muzzle to the Kei it bursts (or to the giant face, where it splashes off) ----
  let nb = 0, nf = 0;
  for (const S of CREW_SHOTS) {
    const u = sv - S.t;
    if (u < 0 || u > 0.2) continue;
    let M;
    if (S.by === 'joe' && S.kind === 'guard') M = slotGun.localToWorld(tmpA.copy(MUZZLE));
    else if (S.by === 'line') continue;
    else M = tmpA.copy(crew.muzzle[S.by]);
    if (nf < FLASH.length) { const f = FLASH[nf++]; f.visible = true; f.position.copy(M); f.material.opacity = 0.9 * Math.exp(-u * 24); f.scale.setScalar(0.7 + 1.3 * Math.exp(-u * 24)); }
    if (u > 0.09 || nb >= BOLTS.length) continue;
    const T = S.kind === 'giant' ? giantHit(S) : PL.shotTarget[S.j] ? tmpB.set(PL.shotTarget[S.j].x, PL.shotTarget[S.j].y, PL.shotTarget[S.j].z) : null;
    if (!T) continue;
    const d = T.clone().sub(M), len = d.length(), k = clamp(u / 0.05);
    const head = Math.min(1, k + 0.12), tail = Math.max(0, head - Math.min(1, 3.5 / len));
    const b = BOLTS[nb++]; b.visible = true;
    b.position.copy(M).addScaledVector(d, (head + tail) / 2);
    b.scale.set(0.028, len * (head - tail), 0.028);
    b.quaternion.setFromUnitVectors(Y, d.normalize());
    b.material.opacity = 0.95 * (1 - smooth(0.05, 0.09, u));
  }
  for (let k = nb; k < BOLTS.length; k++) BOLTS[k].visible = false;
  for (let k = nf; k < FLASH.length; k++) FLASH[k].visible = false;

  // ---- the giant face: pushes through the airlock and comes down the corridor ----
  giant.visible = sv > 38.85 && sv < T_SWITCH;
  if (giant.visible) {
    giant.position.set(0.05 * Math.sin(sv * 0.7), 2.72 + 0.04 * Math.sin(sv * 1.3), faceZ(sv));
    giant.rotation.set(-0.02 + 0.02 * Math.sin(sv * 0.9), 0.025 * Math.sin(sv * 0.6), 0.02 * Math.sin(sv * 0.8));
    giantL.position.set(0, 3.2, faceZ(sv) + 4.5); giantL.intensity = 4.0 * smooth(B.faceIn, 40.2, sv);
  } else giantL.intensity = 0;

  // ---- your blaster ----
  const reload = smooth(B.reload, B.reload + 0.2, sv) * (1 - smooth(B.reload + 1.2, B.reload + 1.4, sv));
  gun.frame(sv, camera, yourTarget(sv, c.aim), s.alarm, reload, smooth(0.5, 0.95, s.white));

  // ---- light: red with the alarm ----
  const al = s.alarm;
  hemi.color.setRGB(0.54, 0.59, 0.7).lerp(new THREE.Color(0.75, 0.35, 0.33), 0.45 * al);
  hemi.intensity = 0.55 + 0.1 * al;
  sky.uniforms.uT.value = sv;
  sky.uniforms.uPx.value = (camera.fov * DEG) / H_PX;
  sky.uniforms.uFlash.value = 0;
  keis.mat.userData.uGlow.value = 0.04;
  giantMat.userData.uGlow.value = 0.05;
  bloom.strength = 0.18;
  finish.uniforms.uWhite.value = window.__cover ? 0 : s.white;
  finish.uniforms.uGold.value = window.__cover ? 0 : s.gold * 0.55;
  finish.uniforms.uRed.value = al * (0.3 + 0.2 * Math.sin(sv * 5));
  finish.uniforms.uAb.value = 0.3 * sk;
  s.hide = smooth(0.5, 0.95, s.white);
  overlay(v, s, project);
  return s;
}
// screen position of a crew member's tag anchor (null if behind you or off screen)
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
  ps.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 3.2); key.position.set(1.5, 2.5, 3); ps.add(key);
  const pc = new THREE.PerspectiveCamera(26, 276 / 256, 0.05, 20);
  const prt = new THREE.WebGLRenderTarget(276, 256, { samples: 4 });
  const buf = new Uint8Array(276 * 256 * 4);
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  const shoot = (id) => {
    const F = makeFigure(id, FIG[id]);
    F.pose({}); ps.add(F.root); F.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); F.head.getWorldPosition(hp); hp.y += 0.1 * F.h;
    pc.position.set(hp.x + 0.12, hp.y + 0.03, hp.z + 1.25 * (id === 'caseoh' ? 1.12 : 1)); pc.lookAt(hp.x, hp.y - 0.08, hp.z);
    ps.background = new THREE.Color(0x5c5c5c);
    renderer.setRenderTarget(prt); renderer.render(ps, pc); renderer.readRenderTargetPixels(prt, 0, 0, 276, 256, buf); renderer.setRenderTarget(null);
    ps.remove(F.root);
    const cv = document.createElement('canvas'); cv.width = 276; cv.height = 256;
    const g = cv.getContext('2d'); const img = g.createImageData(276, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 276; x++) {
      const i = ((255 - y) * 276 + x) * 4, o = (y * 276 + x) * 4;
      let l = (0.3 * buf[i] + 0.59 * buf[i + 1] + 0.11 * buf[i + 2]) / 255;
      l = Math.pow(clamp((l - 0.04) * (id === 'speed' ? 1.9 : 1.25)), id === 'speed' ? 0.7 : 0.85);
      img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(l * 255);
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#ffffff'; g.lineWidth = 6; g.strokeRect(3, 3, 270, 250);
    return cv;
  };
  for (const id in FIG) out[id] = shoot(id);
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
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, crew, keis, base, fx, gun, giant, plan: PL, comp: () => comp, s: () => lastS };
  window.DURATION = VIDEO_DURATION;
  window.__look = (id, dist = 0.9, yaw = 0, pose = null) => {
    const ps = new THREE.Scene();
    ps.environment = envRT.texture; ps.environmentIntensity = 0.45;
    ps.background = new THREE.Color(0x2a2c30);
    ps.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 1.0));
    const key = new THREE.DirectionalLight(0xfff2e0, 2.6); key.position.set(1.2, 2.5, 3); ps.add(key);
    const pc = new THREE.PerspectiveCamera(30, 1080 / 1920, 0.05, 30);
    const c = new THREE.Vector3();
    const F = makeFigure(id, FIG[id]);
    F.pose(pose || {}); ps.add(F.root); F.root.updateMatrixWorld(true); F.head.getWorldPosition(c); c.y += 0.1 * F.h;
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
