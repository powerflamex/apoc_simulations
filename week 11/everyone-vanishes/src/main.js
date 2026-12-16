import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky, skyColors } from './sky.js';
import { makeGround, GU } from './ground.js';
import { makeCity, CU, hazed, LAMP_HEADS, SIG_LAMPS } from './city.js';
import { makeTraffic } from './traffic.js';
import { makeFolk } from './folk.js';
import { makePlane } from './plane.js';
import { makeBurn, fuelFrontAt } from './burn.js';
import { camAt as camPath } from './campath.js';
import { makeTrain } from './train.js';
import { makeProps } from './props.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeFire } from './fire.js';
import { makeOverlay } from './overlay.js';
import { makeYou } from './you.js';
import { poseYou } from './youpose.js';
import { youPathAt } from './youpath.js';
import { CRASHES, planeAt, bodyAt, TANK } from './sim.js';
import { CAM0, EYE, YOU, SIG_FALL } from './layout.js';
import { state, VIDEO_DURATION, LOOP, captionAt, HITS, V_EVENT, V_SIGNAL, V_FIRE, T_TD, T_HIT } from './timeline.js';
import { lerp, smooth, wobble, clamp } from './util.js';

const W = 1080, H_PX = 1920, DEG = Math.PI / 180;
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
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
// a plain depth buffer: a street-scale scene (near plane 0.3 m; the jet starts 2.3 km off)
const camera = new THREE.PerspectiveCamera(64, W / H_PX, 0.3, 7000);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- the world ----------
const plainMat = (color, rough = 0.9, extra = {}) => hazed(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }));
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });
const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
const ctx = { plainMat, glowMat, shadowy };
const sky = makeSky();
scene.add(sky.mesh);
makeGround(scene);
const city = makeCity(scene, ctx);
makeProps(scene, ctx);
const traffic = makeTraffic(scene, ctx);
const folk = makeFolk(scene, ctx);
const plane = makePlane(scene, ctx);
const burn = makeBurn();
const train = makeTrain(scene, ctx);
const you = makeYou(scene);
const glows = makeGlows(scene, 7000);
glows.cam = camera.position;
const smoke = makeSmoke(scene, 2600);
const fire = makeFire(scene, 1200);

// the Sun: low (golden hour), almost straight down the avenue behind you, so the street ahead is lit end to end
// (straight down the street from behind you: the buildings' shadows run along the kerbs and the road and the cars on it stay
// in the low sun; from one side, the whole crossing sat in shade and near cars read as black blobs)
const SUN_EL = 11, SUN_AZX = 0.0;
const SUN = new THREE.Vector3(SUN_AZX, Math.sin(SUN_EL * DEG), Math.cos(SUN_EL * DEG)).normalize();
const sunL = new THREE.DirectionalLight(0xfff3e2, 3.0);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.04;
Object.assign(sunL.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, near: 10, far: 1200 });
scene.add(sunL, sunL.target);
const hemi = new THREE.HemisphereLight(0x9cc0ff, 0x9a8a78, 1.2);
scene.add(hemi);
// a warm fill from behind the camera (the lit shop fronts and street lamps behind you): nothing near the lens goes black
const fillL = new THREE.DirectionalLight(0xffd9b0, 0.9);
scene.add(fillL, fillL.target);
// the fires light the street round them
const fireL = new THREE.PointLight(0xff8a3a, 0, 80, 1.6);
scene.add(fireL);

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
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.3, 0.45, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uTitle: { value: 0 }, uTop: { value: 0 }, uCap: { value: 0 }, uWhite: { value: 0 }, uAb: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uTitle; uniform float uTop; uniform float uCap; uniform float uWhite; uniform float uAb;
    varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // (soft darkening behind the title, the counter and the captions, so the text reads)
      col *= 1.0 - uTitle * 0.42 * exp(-pow((vUv.y - 0.6) / 0.14, 2.0));
      col *= 1.0 - uTop * 0.3 * exp(-pow((vUv.y - 0.8) / 0.08, 2.0));
      col *= 1.0 - uCap * 0.4 * exp(-pow((vUv.y - 0.6) / 0.05, 2.0));
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera (campath.js): wide behind your left shoulder at 0:00, moving in and tightening 0:03-0:06; a hand's sway ----------
// (debug: ?feetcam=<t> puts a still camera low at your left side, aimed at your feet where you are at time t, to check steps)
const FEETCAM = params.has('feetcam') ? Number(params.get('feetcam')) : null;
function camAt(v, s) {
  if (FEETCAM !== null) {
    const y = youPathAt(FEETCAM), lx = Math.cos(y.yaw), lz = -Math.sin(y.yaw);
    const pos = new THREE.Vector3(y.x + lx * 5.5, 0.7, y.z + lz * 5.5);
    const aim = Math.atan2(-(y.x - pos.x), -(y.z - pos.z));
    return { pos, yaw: aim, pitch: -0.03, fov: 40, roll: 0 };
  }
  const c = camPath(v);
  const pos = new THREE.Vector3(c.x, c.y, c.z);
  let yaw = c.yaw, pitch = c.pitch;
  // (the sway is smaller on the long lens: the same hand shake moves a tight frame more)
  const zk = c.fov / 64;
  pos.x += wobble(v * 0.5, 2) * 0.015; pos.y += wobble(v * 0.7, 5) * 0.012;
  yaw += wobble(v * 0.45, 4) * 0.25 * DEG * zk; pitch += wobble(v * 0.55, 3) * 0.2 * DEG * zk;
  return { pos, yaw, pitch, fov: c.fov, roll: wobble(v * 0.3, 7) * 0.25 * DEG };
}

// ---------- update ----------
const tmpC = new THREE.Color();
const C = (a) => tmpC.setRGB(a[0], a[1], a[2]);
const NEAR_CRASH = CRASHES.filter((c) => c.rel > 4 && Math.hypot(c.x - YOU.x, c.z - YOU.z) < 60);
const KICKS = [...HITS.map((t) => [t, 1]), ...NEAR_CRASH.map((c) => [c.t, clamp(c.rel / 10) * clamp(30 / Math.hypot(c.x - YOU.x, c.z - YOU.z), 0, 1)])];
function update(v, cover = -1) {
  const s = state(v);
  const white = Math.max(s.white, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  // a kick on each hit
  s.kick = 0;
  for (const [t, k] of KICKS) { const dt = v - t; if (dt > -0.05 && dt < 1.0) s.kick = Math.max(s.kick, k * smooth(-0.05, 0.03, dt) * Math.exp(-Math.max(dt, 0) / 0.25) * 0.6); }
  // the jet's rumble once it's on the ground
  const shake = smooth(T_TD, T_HIT, v) * (v > T_TD ? 1 : 0);
  const cam = camAt(v, s);
  const sh = FEETCAM !== null ? 0 : (s.kick * 0.7 + 0.02 + 1.4 * shake) * 0.012 * (0.4 + 0.6 * cam.fov / 64);
  if (FEETCAM !== null) s.kick = 0;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch + wobble(v * 43, 3) * sh - s.kick * 0.3 * DEG, cam.yaw + wobble(v * 47, 4) * sh, cam.roll + wobble(v * 31, 6) * sh * 0.5);
  camera.fov = cam.fov * (1 - 0.02 * s.kick);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---------- light and sky ----------
  const sc = skyColors(SUN_EL);
  const u = sky.uniforms;
  sky.mesh.position.copy(camera.position);
  u.uSun.value.copy(SUN); u.uZen.value.copy(C(sc.zen)); u.uHor.value.copy(C(sc.hor)); u.uGlow.value.copy(C(sc.glow)); u.uSunCol.value.copy(C(sc.sun));
  u.uSunI.value = 1; u.uStars.value = 0; u.uT.value = v; u.uPx.value = (camera.fov * DEG) / H_PX; u.uCloud.value = 0.85; u.uCity.value = 0;
  const hi = C(sc.zen).clone(), lo = C(sc.hor).clone();
  CU.uSkyHi.value.copy(hi); CU.uSkyLo.value.copy(lo); GU.uSkyHi.value.copy(hi); GU.uSkyLo.value.copy(lo);
  CU.uHaze.value.copy(lo); GU.uHaze.value.copy(lo);
  CU.uHazeD.value = GU.uHazeD.value = 4200;
  CU.uSun.value.copy(SUN); CU.uSunCol.value.copy(C(sc.sun));
  CU.uTime.value = v; GU.uTime.value = v;
  CU.uNight.value = 0.28; GU.uNight.value = 0;
  CU.uPowerP.value = 1; CU.uFlick.value = 1; CU.uDecay.value = 0; GU.uDecay.value = 0;
  const lc = new THREE.Vector3(CAM0.x, 0, CAM0.z - 45);
  sunL.position.copy(SUN).multiplyScalar(600).add(lc);
  sunL.target.position.copy(lc); sunL.target.updateMatrixWorld();
  sunL.intensity = 3.4;
  sunL.color.copy(C(sc.sun)).lerp(new THREE.Color(1, 1, 1), 0.25);
  hemi.intensity = 1.6;
  hemi.color.copy(C(sc.zen)).multiplyScalar(2.2).lerp(new THREE.Color(0.75, 0.8, 0.95), 0.4);
  hemi.groundColor.setRGB(0.55, 0.48, 0.42);
  fillL.position.copy(camera.position).add(new THREE.Vector3(1.5, 4, 8)); fillL.target.position.copy(camera.position).add(new THREE.Vector3(0, 0, -20)); fillL.target.updateMatrixWorld();
  renderer.toneMappingExposure = 1.12;

  glows.begin(camera);
  // the street lamps (just on) and the traffic signals (still cycling: the power is on)
  for (const l of LAMP_HEADS) glows.add(l.x, l.y - 0.1, l.z, 1.0, 1.6, 1.2, 0.7);
  for (const L of SIG_LAMPS) {
    // (only the lamps that face you show; the fallen one's go dark as its cables tear)
    if (L.group === 'av' && L.face < 0) continue;
    if (L.sig === SIG_FALL && v > V_SIGNAL + 0.4) continue;
    const red = L.group === 'av', side = L.group === 'cr' ? 0.35 : 1;
    glows.add(L.x, L.y + (red ? 0.33 : -0.33), L.z, 0.55, (red ? 4 : 0.2) * side, (red ? 0.25 : 3.2) * side, (red ? 0.1 : 1.4) * side);
  }
  smoke.begin(); fire.begin();
  city.frame(v, s);
  traffic.frame(v, s, glows, smoke);
  folk.frame(v, s, glows);
  plane.frame(v, s, glows, fire, smoke);
  burn.frame(v, glows, fire, smoke);
  train.frame(v, glows);
  poseYou(you, v);
  // the light of the tanker fire on the street
  {
    const fk = smooth(V_FIRE, V_FIRE + 1.4, v), tk = bodyAt(TANK, v, {}), ff = fuelFrontAt(v);
    // (between the tanker and the running fuel's front, so the fire lights the street and you)
    fireL.intensity = 380 * fk * (0.85 + 0.15 * Math.sin(v * 17) * Math.sin(v * 7.3));
    fireL.position.set((tk.x + ff.x) / 2, 3.5, (tk.z + ff.z) / 2);
  }
  smoke.end(); fire.end(); glows.end();
  fire.mat.uniforms.uTime.value = v; fire.mat.uniforms.uOcc.value = 0.6; fire.mat.uniforms.uGain.value = 1.0;
  smoke.mat.uniforms.uTime.value = v;
  smoke.mat.uniforms.uLight.value.copy(C(sc.sun)).multiplyScalar(1.4).add(new THREE.Color(0.25, 0.27, 0.32));
  smoke.mat.uniforms.uSun.value.copy(SUN);
  bloom.strength = 0.3 + 0.2 * s.kick;

  // ---------- post ----------
  finish.uniforms.uAb.value = s.kick * 0.5 + 0.6 * shake;
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uTitle.value = window.__cover ? 0.3 : s.title;          // (the cover's text has its own halo: a light band, so the jet under it stays bright)
  finish.uniforms.uTop.value = window.__cover ? 0 : (1 - s.title) * (1 - smooth(0.6, 1, white));
  { const c = window.__cover ? null : captionAt(v); finish.uniforms.uCap.value = c ? c.alpha * (1 - smooth(0.6, 1, white)) : 0; }
  s.hide = smooth(0.6, 1.0, white);
  overlay(v, s);
  return s;
}

let comp = null;
function renderFrame(t) {
  const tail = t - (VIDEO_DURATION - LOOP);
  if (tail >= 0) update(t - VIDEO_DURATION, 1 - smooth(0, LOOP * 0.92, tail));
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
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 38, 30, 22, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, CU, GU, you, comp: () => comp };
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
    hud.textContent = `${t.toFixed(2)}s ${playing ? '▶' : '❚❚'}  ${(1 / Math.max(dt, 1e-3)).toFixed(0)}fps`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  console.error(e);
  window.__error = String((e && e.stack) || e);
});
