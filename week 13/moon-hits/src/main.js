import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky, loadMoonTextures } from './sky.js';
import { makeStadium, SU } from './stadium.js';
import { makeCrowdFar, CU } from './crowdfar.js';
import { makeWater, WU, levelAt } from './water.js';
import { makePeople } from './people.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeStreaks } from './streaks.js';
import { makeEvents } from './events.js';
import { makeOverlay } from './overlay.js';
import { CAM0, MASTS, ROOF, farOut, SCREEN, TOWERS, YAW, EAST } from './layout.js';
import { state, VIDEO_DURATION, V_C, T_END, B, R_E, R_M, NJ, moonAt, popupAt, captionAt, drawScale, drawDrop, sceneV, whiteAt } from './timeline.js';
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
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
// (a plain depth buffer: the nearest heads are a metre off, the blast wall up to 3,000 km; the Moon is drawn in the sky shader)
const camera = new THREE.PerspectiveCamera(76, W / H_PX, 0.25, 3.2e6);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- the world ----------
const tex = loadMoonTextures();
const sky = makeSky(tex);
scene.add(sky.mesh);
const ctx = { skyU: sky.uniforms };
const stadium = makeStadium(scene, ctx);
makeCrowdFar(scene);
const water = makeWater(scene, sky.uniforms);
const glows = makeGlows(scene, 6000);
const smoke = makeSmoke(scene, 2000);
const streaks = makeStreaks(scene, 600);
const people = makePeople(scene);
const sh = { scene, glows, smoke, streaks, stadium, people, camera, sky };
const events = makeEvents(scene, sh);
glows.setOrigin(CAM0.x, CAM0.y, CAM0.z);

// ---------- the lights ----------
// the floodlights: from the masts behind you (key, with shadows) and from behind the far stand
const floodN = new THREE.DirectionalLight(0xfff4e6, 2.2);
floodN.castShadow = true;
floodN.shadow.mapSize.set(4096, 4096);
floodN.shadow.bias = -0.0004; floodN.shadow.normalBias = 0.04; floodN.shadow.radius = 3;
Object.assign(floodN.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 10, far: 400 });
floodN.position.set(-10, 75, 40); floodN.target.position.set(0, 0, -70);
scene.add(floodN, floodN.target);
const floodF = new THREE.DirectionalLight(0xfff0e0, 1.1);
floodF.position.set(0, 80, -190); floodF.target.position.set(0, 0, -60);
scene.add(floodF, floodF.target);
// the floodlights on your left (the near left corner's mast and the quay's): that side goes dark when the mast falls (0:09)
const floodL = new THREE.DirectionalLight(0xfff2e2, 1.3);
floodL.position.set(-140, 70, -30); floodL.target.position.set(0, 0, -70);
scene.add(floodL, floodL.target);
// the Moon's light (from it, growing; shadows toward you)
const moonL = new THREE.DirectionalLight(0xdde6ff, 0);
moonL.castShadow = true;
moonL.shadow.mapSize.set(2048, 2048);
moonL.shadow.bias = -0.0005; moonL.shadow.normalBias = 0.05; moonL.shadow.radius = 4;
Object.assign(moonL.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 600 });
scene.add(moonL, moonL.target);
const hemi = new THREE.HemisphereLight(0x2a3450, 0x141210, 0.5);
scene.add(hemi);
const fireL = new THREE.DirectionalLight(0xff8a3a, 0);
fireL.position.set(0, 30, -300); fireL.target.position.set(0, 0, -40);
scene.add(fireL, fireL.target);
const flashL = new THREE.DirectionalLight(0xfff0dd, 0);
flashL.position.set(0, 20, -300); flashL.target.position.set(0, 0, -40);
scene.add(flashL, flashL.target);

const overlay = makeOverlay();

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H_PX, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1);
composer.setSize(W, H_PX);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv);
    if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(clamp(c.rgb, 0.0, 16.0), 1.0); }`,
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.35, 0.4, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uAb: { value: 0 }, uWhite: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uAb; uniform float uWhite;
    varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.1);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col = mix(col, vec3(1.0, 0.985, 0.96), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the physics frame (the Moon due "east", -z) turned to the world by YAW ----------
const toWorld = (x, y, z) => new THREE.Vector3(x * Math.cos(YAW) + z * Math.sin(YAW), y, -x * Math.sin(YAW) + z * Math.cos(YAW));
// ---------- the Moon's own frame: lon 0 toward the Earth's centre, north up as seen from here, east to your right ----------
{
  const m = new THREE.Vector3(-NJ[0], -NJ[1], -NJ[2]).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const north = up.clone().sub(m.clone().multiplyScalar(up.dot(m))).normalize();
  const mw = toWorld(m.x, m.y, m.z), nw = toWorld(north.x, north.y, north.z), ew = toWorld(1, 0, 0);
  sky.uniforms.uMRot.value.set(mw.x, mw.y, mw.z, nw.x, nw.y, nw.z, ew.x, ew.y, ew.z);
}

// ---------- the camera: seated in row 8, the phone at eye height, across the pitch toward the far stand's left end and the open
// end; it tilts down a little and zooms in as the Moon comes down and grows; the people in front stay in the lower third ----------
const PITCH_K = [[0, 15], [10, 14.2], [20, 13.4], [30, 12.4], [39, 11.5], [41, 12], [46, 14]];
const FOV_K = [[0, 72], [10, 69.5], [20, 66], [30, 63], [39, 61], [41, 62], [46, 66]];
function camAt(v) {
  const pos = new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z);
  let pitch = keys(PITCH_K, v) * DEG;
  const fov = keys(FOV_K, v);
  let yaw = YAW, roll = 0;
  pos.x += wobble(v * 0.5, 2) * 0.012; pos.y += wobble(v * 0.7, 5) * 0.01;
  yaw += wobble(v * 0.45, 4) * 0.2 * DEG; pitch += wobble(v * 0.55, 3) * 0.18 * DEG;
  return { pos, yaw, pitch, roll, fov };
}
// the words sit in a band under the Moon, ending above 1,240 px
const placeText = (h) => 1240 - h;

const MD = new THREE.Vector3(), lcen = new THREE.Vector3(-20, 0, -75);
const SUN = toWorld(0, -Math.sin(36 * DEG), Math.cos(36 * DEG));
const EASTV = new THREE.Vector3(EAST[0], 0, EAST[2]);

// the drawn Moon's height in the sky (degrees) at video time v; the rock that leaves it starts from where its face was then
const drawnEl = (v) => { const mm = moonAt(Math.min(v, V_C)); const D = Math.hypot(mm.C[0], mm.C[1] - CAM0.y / 1000, mm.C[2]); return Math.asin((mm.C[1] - CAM0.y / 1000) / D) / DEG - drawDrop(Math.min(v, V_C)); };
const EL_R = drawnEl(B.rubble);
sky.uniforms.uDropAt.value = Array.from({ length: 8 }, (_, i) => drawnEl(B.rubble + i * 0.5 + 0.25 * ((i * 0.618) % 1)) - EL_R);
function update(v, cover = -1) {
  // (after the white peaks, the picture is frame 0's while the white clears: the loop)
  const vs = sceneV(v);
  const s = state(vs);
  s.white = whiteAt(v);
  const white = Math.max(s.white, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  const m = s.m;
  s.av = vs;
  const av = vs;
  s.hz = { shake: 0, camShake: 0, quake: 0 };
  s.L = { fireI: 0, screen: 0, screenOn: 1, screenGlitch: 0, boards: 1, wallM: 1e9 };
  // (the events add sparks, dust and boulders: start the lists before them)
  glows.beginKeep(); smoke.begin(); streaks.begin();
  events.frame(s);
  scene.updateMatrixWorld();

  // ---------- the camera ----------
  const cam = camAt(av);
  const sk = s.hz.camShake || 0;
  cam.pos.x += wobble(av * 31, 3) * sk * 0.05; cam.pos.y += wobble(av * 37, 6) * sk * 0.04;
  cam.pitch += wobble(av * 43, 3) * sk * 0.012;
  cam.yaw += wobble(av * 47, 4) * sk * 0.014;
  cam.roll += wobble(av * 29, 5) * sk * 0.012;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---------- the Moon as drawn (bigger and lower than true early on: drawScale / drawDrop), turned to the world ----------
  const ey = camera.position.y / 1000;
  const D = Math.hypot(m.C[0], m.C[1] - ey, m.C[2]);
  const el = Math.asin((m.C[1] - ey) / D) - drawDrop(vs) * DEG;
  const half = Math.min(1.45, drawScale(vs) * Math.asin(Math.min(1, R_M / D)));
  const Dd = R_M / Math.sin(half);
  const Cw = toWorld(0, Dd * Math.sin(el), -Dd * Math.cos(el));
  MD.copy(Cw).normalize();
  const bright = (m.diam / 0.518) ** 2;
  const moonK = clamp(Math.log10(bright) - 2.7, 0, 1.2);
  const skyL = 0.04 + 0.55 * smooth(B.day - 4, B.day + 6, vs) + 0.25 * smooth(B.day + 6, V_C, vs);
  const SKU = sky.uniforms;
  SKU.uMC.value.copy(Cw);
  SKU.uSun.value.copy(SUN);
  SKU.uT.value = av;
  SKU.uPx.value = (camera.fov * DEG) / H_PX;
  SKU.uMI.value = 0.82;
  SKU.uCrack.value = s.moon.crack; SKU.uSplit.value = s.moon.split; SKU.uDust.value = s.moon.dust; SKU.uRubble.value = s.moon.rubble;
  SKU.uRubT.value = vs > B.rubble && vs < V_C ? vs - B.rubble : -1; SKU.uMoonDrop.value = drawnEl(vs) - EL_R; SKU.uHit.value = s.moon.hit; SKU.uLineEl.value = 0.7;
  SKU.uTouch.value = s.moon.touch; SKU.uGlow.value = s.moon.glow; SKU.uGlowW.value = s.moon.glowW;
  SKU.uSkyL.value = skyL; SKU.uCityGlow.value = vs < 19.4 ? 1 : 0.35;
  SKU.uMoonAz.value = Math.atan2(MD.x, -MD.z) / DEG; SKU.uMoonEl.value = Math.asin(MD.y) / DEG; SKU.uMoonA.value = half / DEG;
  SKU.uFlash.value = 0;
  { const sm = stadium.screen.mat.uniforms; sm.uCamDir.value.copy(MD); }

  // ---------- the light ----------
  const lt = lcen.clone();
  moonL.position.copy(MD).multiplyScalar(300).add(lt); moonL.target.position.copy(lt); moonL.target.updateMatrixWorld();
  moonL.intensity = 0.12 + 1.5 * moonK * moonK + 0.6 * smooth(B.day, B.day + 4, vs);
  moonL.color.setRGB(0.85, 0.9, 1.0);
  const flick = s.hz.quake > 0.5 ? 0.85 + 0.15 * Math.sin(av * 50) : 1;
  floodN.intensity = 2.0 * (vs < B.mast2 + 0.6 ? 1 : 0.4) * flick;
  floodL.intensity = 1.3 * (vs < B.mast1 + 0.5 ? 1 : 0.35) * (vs < 19.3 ? 1 : 0) * flick;
  floodF.intensity = 1.0 * (vs < 19.65 ? 1 : 0) * flick;
  hemi.intensity = 0.35 + 1.6 * skyL;
  hemi.color.setRGB(0.2, 0.26, 0.42).lerp(new THREE.Color(0.55, 0.65, 0.85), skyL);
  fireL.position.copy(EASTV).multiplyScalar(300).add(lt).setY(25); fireL.target.position.copy(lt); fireL.target.updateMatrixWorld();
  fireL.intensity = s.L.fireI * 0.8;
  flashL.position.copy(EASTV).multiplyScalar(300).add(lt).setY(15); flashL.target.position.copy(lt); flashL.target.updateMatrixWorld();
  flashL.intensity = 2.5 * s.moon.touch + 1.2 * s.moon.hit;
  renderer.toneMappingExposure = 1.0;

  // ---------- shared uniforms ----------
  const wallKm = s.L.wallM < 1e8 ? s.L.wallM / 1000 : 1e9;
  SU.uTime.value = av; SU.uV.value = vs; SU.uMoonL.value = moonK; SU.uSkyL.value = skyL;
  SU.uScreen.value = s.L.screen; SU.uScreenOn.value = s.L.screenOn; SU.uScreenGlitch.value = s.L.screenGlitch; SU.uBoards.value = s.L.boards;
  SU.uCityK.value = 1; SU.uWall.value = wallKm;
  CU.uT.value = av; CU.uV.value = vs; CU.uShake.value = s.hz.quake; CU.uJump.value = 0.2 * smooth(0, 2, vs) * (1 - smooth(3, 4, vs)) + 0.4 * (s.hz.quake > 0.4 ? 1 : 0);
  CU.uWaterY.value = levelAt(vs); CU.uFlood.value = 1; CU.uMoonL.value = moonK; CU.uSkyL.value = skyL; CU.uFire.value = s.L.fireI * 0.6;
  CU.uTorch.value = smooth(B.quake3 + 1.5, B.quake3 + 3, vs); CU.uWall.value = wallKm; CU.uAgit.value = smooth(3, 6, vs);
  CU.uEmpty.value = 7.5 * smooth(23, 26, vs);
  WU.uLightW.value = 0.5 + 0.8 * skyL + 0.3 * moonK - 0.3 * smooth(V_C, V_C + 2, vs); WU.uFireW.value = s.L.fireI * 0.3;
  water.frame(vs, av, s.L.wallM);

  // ---------- things ----------
  glows.setView(camera);
  people.frame(av, s);
  // the floodlight banks: a glow round every lamp still lit
  for (const mt of stadium.masts) for (const l of mt.lamps) {
    if (!l.on || !mt.pivot.visible) continue;
    l.mesh.getWorldPosition(MD);
    const f = mt.flick || 1;
    glows.add(MD.x, MD.y, MD.z, 3.4, 2.4 * f, 2.3 * f, 2.1 * f);
  }
  for (const lp of stadium.lamps) { if (!lp.on) continue; lp.mesh.getWorldPosition(MD); glows.add(MD.x, MD.y - 0.2, MD.z + 0.3, 2.4, 1.8, 1.7, 1.55); }
  // phone screens and torches of the people in front of you
  for (const t of people.torches) glows.add(t[0], t[1], t[2], t[3] ? 0.14 : 0.06, t[3] ? 4 : 1.2, t[3] ? 4 : 1.4, t[3] ? 4 : 1.9);
  // the towers' red warning lights
  // the quake snaps the power lines: a blue-white flash at the foot of each block as it goes dark (0:19.3-0:20.6)
  for (const tw of TOWERS) { const u = vs - (tw.out - 0.12); if (u < 0 || u > 0.28) continue;
    const k = (u < 0.05 ? u / 0.05 : Math.exp(-(u - 0.05) / 0.07)) * (0.6 + 0.4 * Math.sin(u * 90 + tw.ph * 20) ** 2);
    glows.add(tw.x, 15 + tw.h * 0.25 * tw.ph, tw.z, 70 + 60 * tw.ph, 3.0 * k, 3.6 * k, 5.0 * k); }
  for (const tw of TOWERS) if (tw.h > 250 && vs < tw.out && wallKm * 1000 > 0) glows.add(tw.x, tw.h - 3, tw.z, 9, 2.0 * (0.5 + 0.5 * Math.sin(av * 3 + tw.ph * 20) > 0.5 ? 1 : 0.15), 0.1, 0.05);
  smoke.end(); glows.end(); streaks.end();
  smoke.mat.uniforms.uTime.value = av;
  smoke.mat.uniforms.uLight.value.setRGB(0.5, 0.5, 0.55).multiplyScalar(0.6 + skyL + 0.4 * moonK).lerp(new THREE.Color(1.6, 0.8, 0.4), clamp(s.L.fireI * 0.3, 0, 1));
  smoke.mat.uniforms.uSun.value.copy(Cw).normalize();
  streaks.mat.uniforms.uTime.value = av;

  // ---------- post ----------
  bloom.strength = 0.4 + 0.3 * s.moon.touch;
  finish.uniforms.uTime.value = av;
  finish.uniforms.uAb.value = 0.25 * (s.hz.shake || 0);
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  s.hide = v > T_END + 0.12 ? 0 : smooth(0.5, 0.95, white);
  // (the popups and captions sit in a band whose last line ends at 1,248 px: CSS bottom in index.html)
  s.popTop = null; s.capTop = null; void placeText; void popupAt; void captionAt;
  overlay(vs, s);
  return s;
}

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
  // NASA's maps must be in before the first frame
  for (let i = 0; i < 600 && (window.__texPending || 0) > 0; i++) await new Promise((r) => setTimeout(r, 50));
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 36, 28, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, SU, CU, WU, sh, comp: () => comp };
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
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H_PX)})`; };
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
    hud.textContent = `${t.toFixed(2)}s ${playing ? '▶' : '❚❚'}  ${(1 / Math.max(dt, 1e-3)).toFixed(0)}fps  [space] [←/→]`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  window.__error = String((e && e.stack) || e);
});
void R_E; void ROOF; void farOut; void SCREEN; void MASTS; void lerp; void moonAt;
