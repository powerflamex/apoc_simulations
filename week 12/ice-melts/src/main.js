import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky, skyColors } from './sky.js';
import { makeCity, CU, hazed } from './city.js';
import { makeWater } from './water.js';
import { makeTerrace } from './terrace.js';
import { makeFloaters } from './floaters.js';
import { makeFolk } from './folk.js';
import { makePeople } from './people.js';
import { makeEvents } from './events.js';
import { camAt as camPath } from './campath.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeOverlay } from './overlay.js';
import { state, VIDEO_DURATION, LOOP, captionAt, HITS, V_POWER, POWER_RUN, V_LOBBY, V_REAL, V_SURGE, T_HIT, Y_T, boreZ, BORE_H } from './timeline.js';
import { smooth, wobble, clamp, lerp } from './util.js';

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
// a plain depth buffer (near plane 0.5 m; the far hills are ~8 km off)
const camera = new THREE.PerspectiveCamera(58, W / H_PX, 0.5, 14000);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- the world ----------
const plainMat = (color, rough = 0.9, extra = {}) => hazed(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }));
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });
const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
const ctx = { plainMat, glowMat, shadowy };
const sky = makeSky();
scene.add(sky.mesh);
sky.mesh.scale.setScalar(2.6);
const city = makeCity(scene, ctx);
const water = makeWater(scene);
const terrace = makeTerrace(scene, ctx);
const floaters = makeFloaters(scene, ctx);
const folk = makeFolk(scene, ctx);
const people = makePeople(scene, ctx);
const glows = makeGlows(scene, 6000);
const smoke = makeSmoke(scene, 4000);          // spray, splashes, foam thrown up (white puffs)
smoke.mat.uniforms.uColA.value.setRGB(0.5, 0.57, 0.62); smoke.mat.uniforms.uColB.value.setRGB(0.93, 0.96, 0.98);
const events = makeEvents(scene, ctx);

const sunL = new THREE.DirectionalLight(0xfff3e2, 3.0);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0005; sunL.shadow.normalBias = 0.25;
Object.assign(sunL.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, near: 10, far: 5200 });
scene.add(sunL, sunL.target);
// a second, tight shadow light for the terrace (your own and your neighbours' shadows stay sharp)
const sunN = new THREE.DirectionalLight(0xfff3e2, 0);
const hemi = new THREE.HemisphereLight(0x9cc0ff, 0x9a8a78, 1.2);
scene.add(hemi);
const fillL = new THREE.DirectionalLight(0xffe6cc, 0.5);       // a soft fill from behind the camera: nothing near the lens goes black
scene.add(fillL, fillL.target);
void sunN;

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
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.25, 0.45, 1.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.2 }, uTitle: { value: 0 }, uTop: { value: 0 }, uCap: { value: 0 }, uWhite: { value: 0 }, uAb: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uTitle; uniform float uTop; uniform float uCap; uniform float uWhite; uniform float uAb;
    varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.14);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // (soft darkening behind the title, the counter and the captions, so the text reads)
      col *= 1.0 - uTitle * 0.4 * exp(-pow((vUv.y - 0.64) / 0.16, 2.0));
      col *= 1.0 - uTop * 0.3 * exp(-pow((vUv.y - 0.87) / 0.085, 2.0));
      col *= 1.0 - uCap * 0.38 * exp(-pow((vUv.y - 0.445) / 0.05, 2.0)) * exp(-pow((vUv.x - 0.5) / 0.36, 4.0));
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera (campath.js) with a hand's sway ----------
const DBG = params.has('cam') ? params.get('cam').split(',').map(Number) : null;      // ?cam=x,y,z,pitch,yaw,fov (a debug view)
function camAt(v) {
  if (DBG) return { pos: new THREE.Vector3(DBG[0], DBG[1], DBG[2]), pitch: (DBG[3] || 0) * DEG, yaw: (DBG[4] || 0) * DEG, fov: DBG[5] || 58, roll: 0 };
  const c = camPath(v);
  const pos = new THREE.Vector3(c.x, c.y, c.z);
  pos.x += wobble(v * 0.5, 2) * 0.03; pos.y += wobble(v * 0.7, 5) * 0.02;
  const yaw = c.yaw + wobble(v * 0.45, 4) * 0.22 * DEG, pitch = c.pitch + wobble(v * 0.55, 3) * 0.18 * DEG;
  return { pos, yaw, pitch, fov: c.fov, roll: wobble(v * 0.3, 7) * 0.2 * DEG };
}

// ---------- update ----------
const tmpC = new THREE.Color();
const C = (a) => tmpC.setRGB(a[0], a[1], a[2]);
const SUN = new THREE.Vector3();
function update(v, cover = -1) {
  const s = state(v);
  const white = Math.max(s.white, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  // a kick on each hit, a growing rumble as the ship closes in real time
  s.kick = 0;
  for (const t of HITS) { const dt = v - t; if (dt > -0.05 && dt < 1.0) s.kick = Math.max(s.kick, smooth(-0.05, 0.03, dt) * Math.exp(-Math.max(dt, 0) / 0.25) * (t === V_SURGE ? 0.9 : 0.45)); }
  const shake = smooth(V_REAL, T_HIT, v) * smooth(V_REAL, V_REAL + 0.5, v);
  const cam = camAt(v);
  const sh = DBG ? 0 : (s.kick * 0.7 + 0.02 + 1.3 * shake * shake) * 0.012;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch + wobble(v * 43, 3) * sh - s.kick * 0.3 * DEG, cam.yaw + wobble(v * 47, 4) * sh, cam.roll + wobble(v * 31, 6) * sh * 0.5);
  camera.fov = cam.fov * (1 - 0.015 * s.kick);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---------- light and sky: the Sun goes once round the sky in the day ----------
  const el = s.sun.el;
  SUN.set(s.sun.x, s.sun.y, s.sun.z).normalize();
  const sc = skyColors(el);
  const u = sky.uniforms;
  sky.mesh.position.copy(camera.position);
  u.uSun.value.copy(SUN); u.uZen.value.copy(C(sc.zen)); u.uHor.value.copy(C(sc.hor)); u.uGlow.value.copy(C(sc.glow)); u.uSunCol.value.copy(C(sc.sun));
  u.uStars.value = 0; u.uT.value = v * 6; u.uPx.value = (camera.fov * DEG) / H_PX; u.uCloud.value = 0.9; u.uCity.value = 0;
  const low = 1 - smooth(4, 16, el);                    // 1 around the midnight Sun, 0 in full daylight
  // (the low Sun looks straight up the avenue at you for a few seconds: its disc, its glow and its glitter are kept small,
  // a glint on the water, not a veil over the frame)
  const ahead = low * smooth(0.2, 0.8, -SUN.z);
  u.uSunI.value = 1 - 0.8 * ahead;
  const hi = C(sc.zen).clone(), lo = C(sc.hor).clone();
  CU.uSkyHi.value.copy(hi); CU.uSkyLo.value.copy(lo);
  CU.uHaze.value.copy(lo).lerp(hi, 0.25); CU.uHazeD.value = 5200;
  CU.uSun.value.copy(SUN); CU.uSunCol.value.copy(C(sc.sun));
  CU.uTime.value = v; CU.uLevel.value = s.level;
  CU.uLamp.value = 0.55 + 0.75 * low;
  // the power: the cut runs from the far shore toward you; the lobby fronts burst in from the quay toward you
  CU.uPowerZ.value = v < V_POWER ? -1e5 : lerp(-1300, 80, clamp((v - V_POWER) / POWER_RUN));
  CU.uBurstZ.value = v < 2.2 ? -1e5 : lerp(-470, -160, clamp((v - 2.2) / 1.83)) + (v > V_LOBBY[4] + 0.5 ? 400 : 0);
  city.numMat.emissiveIntensity = 0.22 * s.power;
  city.screenMat.uniforms.uOn.value = v < V_POWER + POWER_RUN * 0.55 ? 1 : 0;
  const lc = new THREE.Vector3(-10, 0, -200);
  sunL.position.copy(SUN).multiplyScalar(2400).add(lc);
  sunL.target.position.copy(lc); sunL.target.updateMatrixWorld();
  const sunK = smooth(-1, 6, el);
  sunL.intensity = 3.6 * sunK;
  sunL.color.copy(C(sc.sun)).lerp(new THREE.Color(1, 1, 1), 0.2);
  hemi.intensity = 1.5 + 0.45 * low;
  hemi.color.copy(C(sc.zen)).multiplyScalar(2.2).lerp(new THREE.Color(0.75, 0.8, 0.95), 0.4);
  hemi.groundColor.setRGB(0.4, 0.4, 0.38);
  fillL.position.copy(camera.position).add(new THREE.Vector3(1.5, 6, 10)); fillL.target.position.copy(camera.position).add(new THREE.Vector3(0, -3, -20)); fillL.target.updateMatrixWorld();
  fillL.intensity = 0.45 + 0.7 * low;
  renderer.toneMappingExposure = 1.05 + 0.3 * low - 0.16 * ahead;

  // ---------- the water ----------
  const wu = water.u;
  wu.uTime.value = v; wu.uLevel.value = s.level;
  wu.uAmp.value = 0.22 * smooth(2, 8, v) + 1.1 * s.waves;       // swell height factor (the waves' heights add up to ~1.4x this)
  wu.uChop.value = 0.25 + 0.75 * s.waves;
  wu.uDeep.value = clamp((v - 11.5) / 11);               // brown street flood to green sea, slowly, over 0:11.5-0:22.5
  wu.uFlowV.value = lerp(3.2, 1.2, wu.uDeep.value);
  wu.uSun.value.copy(SUN); wu.uSunCol.value.copy(C(sc.sun)); wu.uSkyHi.value.copy(hi); wu.uSkyLo.value.copy(lo);
  wu.uHaze.value.copy(CU.uHaze.value); wu.uHazeD.value = CU.uHazeD.value; wu.uSunI.value = sunK; wu.uGlint.value = sunK * (1 - 0.82 * ahead);
  wu.uBore.value = boreZ(v); wu.uBoreH.value = Math.min(BORE_H, Math.max(0, s.level - 0.3)) * (1 - smooth(2.3, 3.0, v));
  water.begin();

  glows.begin(camera);
  smoke.begin();
  const fx = { glows, smoke, water, camera, SUN, low };
  terrace.frame(v);
  terrace.fu.uSkyHi.value.copy(hi); terrace.fu.uSkyLo.value.copy(lo); terrace.fu.uSun.value.copy(SUN); terrace.fu.uSunCol.value.copy(C(sc.sun));
  floaters.frame(v, s, fx);
  folk.frame(v, s, fx, floaters);
  people.frame(v, s, fx, terrace);
  events.frame(v, s, fx, floaters);
  smoke.end(); glows.end();
  smoke.mat.uniforms.uTime.value = v;
  smoke.mat.uniforms.uLight.value.copy(C(sc.sun)).multiplyScalar(0.75 * sunK).add(new THREE.Color(0.5, 0.56, 0.62).multiplyScalar(0.7 + 0.5 * low));
  smoke.mat.uniforms.uSun.value.copy(SUN);
  bloom.strength = 0.25 * (1 - 0.7 * ahead) + 0.2 * s.kick;

  // ---------- post ----------
  finish.uniforms.uAb.value = s.kick * 0.5 + 0.5 * shake * shake;
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uTitle.value = window.__cover ? 0.3 : s.title;
  finish.uniforms.uTop.value = window.__cover ? 0 : (1 - s.title) * (1 - smooth(0.6, 1, white));
  { const c = window.__cover ? null : captionAt(v); finish.uniforms.uCap.value = c ? c.alpha * (1 - smooth(0.6, 1, white)) : 0; }
  s.hide = smooth(0.6, 1.0, white);
  overlay(v, s);
  return s;
}

let comp = null;
function renderFrame(t) {
  const tail = t - (VIDEO_DURATION - LOOP);
  // (the white holds for the first half of the tail and clears only in the last quarter second: the opening is not shown at the end)
  if (tail >= 0) update(t - VIDEO_DURATION, 1 - smooth(LOOP * 0.5, LOOP * 0.98, tail));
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
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [45, 38, 30, 22, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, CU, water, people, floaters, comp: () => comp };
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
