import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky } from './sky.js';
import { makeLand, LU } from './land.js';
import { makeBay, BU } from './bay.js';
import { makeCity, CU, powerOff } from './city.js';
import { makeProps } from './props.js';
import { makePeople } from './people.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeFire } from './fire.js';
import { makeStreaks } from './streaks.js';
import { makeEvents } from './events.js';
import { makeOverlay } from './overlay.js';
import { CAM0, EYE, LAMPS } from './layout.js';
import { state, VIDEO_DURATION, V_SLOW, T_END, B, storyT, R_J, R_JP, jupAt, seaSlope, centreAt } from './timeline.js';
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
// (a plain depth buffer: the steps are a metre off, the sea's hill 100 km; Jupiter is drawn in the sky shader)
const camera = new THREE.PerspectiveCamera(72, W / H_PX, 0.3, 160000);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- the world ----------
let matN = 0;
const plainMat = (color, rough = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
const ctx = { plainMat };
const sky = makeSky();
scene.add(sky.mesh);
const land = makeLand(scene);
const bay = makeBay(scene, ctx);
const city = makeCity(scene);
const glows = makeGlows(scene, 9000);
const smoke = makeSmoke(scene, 2600);
const fire = makeFire(scene, 2400);
const streaks = makeStreaks(scene, 5000);
const props = makeProps(scene, ctx);
const people = makePeople(scene);
const sh = { scene, ctx, glows, smoke, fire, streaks, city, land, bay, props, people, camera, sky };
const events = makeEvents(scene, sh);
// every shader that mirrors the sky reads the same sky uniforms
const SKYU = [sky.uniforms, bay.U];

// ---------- the lights ----------
// Jupiter's light: sunlight off a huge cream ball ahead and high; it grows with it (soft: it is a source tens of degrees wide)
const jupL = new THREE.DirectionalLight(0xffe2c0, 1);
jupL.castShadow = true;
jupL.shadow.mapSize.set(4096, 4096);
jupL.shadow.bias = -0.0005; jupL.shadow.normalBias = 0.05; jupL.shadow.radius = 6;
Object.assign(jupL.shadow.camera, { left: -45, right: 45, top: 60, bottom: -20, near: 10, far: 700 });
scene.add(jupL, jupL.target);
// the dusk: the sky's light from above, the afterglow from behind you (west)
const hemi = new THREE.HemisphereLight(0x5a6a9a, 0x2a2420, 0.9);
scene.add(hemi);
const westL = new THREE.DirectionalLight(0xff9a60, 0.35);
scene.add(westL, westL.target);
// the fire at the end, ahead and high
const fireL = new THREE.DirectionalLight(0xff8a3a, 0);
scene.add(fireL, fireL.target);
// the flashes of the burst and the hits
const flashL = new THREE.DirectionalLight(0xffd8a8, 0);
scene.add(flashL, flashL.target);
// the aurora's green from above
const aurL = new THREE.DirectionalLight(0x40ff90, 0);
scene.add(aurL, aurL.target);
// lamps near you (until the power goes): point lights over the quay and the promenade, the cafe's glow
const lampL = [];
for (const l of LAMPS) {
  const p = new THREE.PointLight(0xffb070, 0, 26, 1.6);
  p.position.set(l.x, l.y + l.h - 0.3, l.z);
  scene.add(p); lampL.push(p);
}
const cafeL = new THREE.PointLight(0xffc080, 0, 22, 1.4);
cafeL.position.set(9.5, -1.2, -17);
scene.add(cafeL);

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
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.35, 0.5, 0.95);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uAb: { value: 0 }, uWhite: { value: 0 }, uFill: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uAb; uniform float uWhite; uniform float uFill;
    varying vec2 vUv;
    float lh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.1);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // the last instant: the burning air reaches the lens, from the top of the frame down
      if (uFill > 0.0) {
        vec2 q2 = vec2(vUv.x * 4.0 + 0.6 * ln(vec2(vUv.y * 3.0 + uTime * 2.0, 3.0)), vUv.y * 2.0 + uTime * 2.4);
        float n = ln(q2) * 0.5 + ln(q2 * 2.3 + 7.0) * 0.3 + ln(q2 * 5.1 + 3.0) * 0.2;
        vec3 dc = mix(vec3(0.9, 0.35, 0.06), vec3(1.1, 0.8, 0.45), smoothstep(0.35, 0.75, n));
        float front = uFill * 1.4 - (1.0 - vUv.y) * 0.6 + 0.25 * (n - 0.5);
        col = mix(col, dc, smoothstep(0.0, 0.3, front));
      }
      col = mix(col, vec3(1.0, 0.985, 0.96), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);
sh.finish = finish; sh.bloom = bloom;

// ---------- the camera: your phone at the top of the steps, looking across the harbour at Jupiter ----------
const FOV = 72, PITCH = 12.0 * DEG;
function camAt(v) {
  // (from 0:16.2 the phone goes up over the heads, so the steps' lane and the quay show)
  const pos = new THREE.Vector3(CAM0.x, EYE + 0.25 * smooth(16.2, 17.0, v), CAM0.z);
  // (at 0:38 the phone tips down to the people running up the steps at you, the wall behind them)
  let pitch = PITCH - 9 * DEG * smooth(38.0, 39.4, v), yaw = 0, roll = 0;
  pos.x += wobble(v * 0.5, 2) * 0.02; pos.y += wobble(v * 0.7, 5) * 0.015;
  yaw += wobble(v * 0.45, 4) * 0.25 * DEG; pitch += wobble(v * 0.55, 3) * 0.22 * DEG;
  return { pos, yaw, pitch, roll, fov: FOV };
}

// ---------- the light through the half hour ----------
const tmpC = new THREE.Color(), JD = new THREE.Vector3(), lcen = new THREE.Vector3(0, -2, -24), SUN = new THREE.Vector3(0, -0.07, 1).normalize();
// Jupiter's axis: square to your line of sight and to your left-right, so its bands run level (you are in its ring plane)
const J0 = new THREE.Vector3(...centreAt(1800)).normalize();
const JA = new THREE.Vector3().crossVectors(new THREE.Vector3(1, 0, 0), J0).normalize();
for (const u of SKYU) u.uJA.value.copy(JA);

function update(v, cover = -1) {
  const s = state(v);
  const white = Math.max(s.white, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  const j = s.j;
  // the clock everything that moves on its own runs on: the video's in the time-lapse (people do not race), real time (slowed) after
  s.av = v < V_SLOW ? v : V_SLOW + (1 - storyT(v)) * 1.5;
  const av = s.av;
  s.hz = { shake: 0, camShake: 0, kick: 0 };
  s.L = { exposure: 1, bloom: 0.32, hitFlash: 0, hitDir: null, fireI: 0, fill: 0 };
  s.power = (x, z) => (v < powerOff(x, z) ? 1 : 0);
  // ---- the sea ----
  const Sl = seaSlope(v);
  s.sea = {
    // the waterline runs out across the harbour (to its mouth at 650 m by ~8.3 s), then across the outer bay
    S: v < 2.4 ? 0 : keys([[2.4, 0], [3.4, 25], [4.6, 80], [5.8, 170], [7.0, 290], [8.3, 470], [9.6, 700], [11.2, 1400], [13.0, 2300], [15.0, 3000], [22, 3250], [40, 3330]], v),
    Sl,
    Hill: keys([[0, 30], [10, 120], [18, 300], [40, 450]], v),
    Lv: v < B.drain + 2.2 ? lerp(-5.0, -14.5, smooth(B.drain, B.drain + 2.2, v)) : -14.5 - 60 * smooth(B.drain + 2.2, B.drain + 4.0, v),
  };
  s.split = smooth(B.split, B.split + 1.2, v);
  // ---------- the events (they write s.L / s.hz) ----------
  events.frame(s);

  // ---------- the camera ----------
  const cam = camAt(av);
  const sk = s.hz.camShake || 0;
  cam.pos.x += wobble(av * 31, 3) * sk * 0.25; cam.pos.y += wobble(av * 37, 6) * sk * 0.2;
  cam.pitch += wobble(av * 43, 3) * sk * 0.015 - (s.hz.kick || 0) * 0.35 * DEG;
  cam.yaw += wobble(av * 47, 4) * sk * 0.018;
  cam.roll += wobble(av * 29, 5) * sk * 0.016;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---------- Jupiter in the sky ----------
  JD.set(...j.C).normalize();
  const covK = clamp((1 - Math.cos(j.diam * 0.5 * DEG)) / 1.0);                  // share of the half sky it covers
  const dusk = smooth(0, 40, v);
  for (const u of SKYU) {
    u.uJC.value.set(j.C[0], j.C[1] - EYE / 1000, j.C[2]);
    u.uJRot.value = -9 + 18 * (1800 - j.T) / 1800;                               // it turns 18 degrees in the half hour
    u.uSun.value.copy(SUN);
    u.uDusk.value = dusk;
    u.uT.value = av;
    u.uPx.value = (camera.fov * DEG) / H_PX;
    const h = j.cloud;
    u.uNear.value = h < 8 ? 1 : 0;
    u.uH.value = h;
    u.uNearP.value.copy(JD).multiplyScalar(h);
    u.uAur.value = smooth(B.aurora, B.aurora + 1.5, v) * (1 - 0.65 * smooth(B.aurora + 3, B.aurora + 7, v)) * (1 - smooth(18.6, 19.8, v));
    u.uFire.value = smooth(B.touch + 0.3, B.fire, v);
    // the burning layer's depth (km of gap under its clouds): 250 km, shrinking with the line where its deck meets the ground
    // (from 0:36 the burning front is held at a set height in the sky so a dark cloud mass always sits above the wall; it climbs
    //  only in the last half second)
    { const ef = keys([[36, 22], [43.5, 23], [45.5, 26], [46.5, 32], [46.85, 75]], v) * DEG;
      const gEl = Math.SQRT2 * h * Math.sin(ef) / (Math.sin(ef) + Math.cos(ef));
      const g0 = Math.min(420, 0.3 * h * Math.SQRT2 + 0.4);
      u.uGf.value = v < 36 ? g0 : lerp(g0, gEl, smooth(36, 37.5, v)); }
    u.uNearK.value = smooth(14.5, 18.0, v);
    u.uTouch.value = s.L.touch || 0;
    u.uTGlow.value = smooth(B.touch, B.touch + 0.25, v) * (1 - 0.5 * smooth(36, 40, v));
    u.uTGw.value = 7 + 28 * smooth(B.touch + 0.2, B.fire + 2, v);
    u.uMet.value = smooth(B.ring, B.ring + 0.5, v) * (1 - smooth(B.ring + 4, B.ring + 9, v));
    u.uJI.value = 1.0 - 0.12 * smooth(13, 24, v);
  }
  // ---------- the light ----------
  // Jupiter's light, the shadow-caster; at the touch (0:30.1) it snaps to the flash low on the horizon ahead (every shadow swings
  // toward you), then stays low and orange with the glow; in the slow motion it is the burning wall's light, low ahead
  const tf = smooth(B.touch, B.touch + 0.04, v), wallK = smooth(V_SLOW - 0.5, V_SLOW + 0.5, v);
  const LD = JD.clone().lerp(new THREE.Vector3(0, 0.09, -1).normalize(), Math.max(tf * (1 - wallK), 0)).lerp(new THREE.Vector3(0, 0.16, -1).normalize(), wallK).normalize();
  jupL.position.copy(LD).multiplyScalar(300).add(lcen);
  jupL.target.position.copy(lcen); jupL.target.updateMatrixWorld();
  const jupI = (0.3 + 1.1 * Math.min(covK, 0.75)) * (1 + 0.5 * smooth(B.blackout, B.blackout + 3, v));
  jupL.intensity = lerp(lerp(jupI, 1.2, tf), 1.7 + 1.0 * smooth(43.5, T_END, v), wallK) + 7.0 * (s.L.touch || 0);
  jupL.color.setRGB(1.0, 0.86, 0.68).lerp(new THREE.Color(1.0, 0.62, 0.32), tf).lerp(new THREE.Color(1.0, 0.7, 0.4), wallK);
  const dk = lerp(1, 0.45, dusk);
  // after the blackout the bright cream sky that size lights the ground like an overcast day
  const ovc = smooth(B.blackout, B.blackout + 3.5, v) * (1 - 0.55 * wallK);
  hemi.intensity = 0.75 * dk + 0.25 * covK + 1.1 * ovc;
  hemi.color.setRGB(0.36, 0.42, 0.62).lerp(new THREE.Color(0.95, 0.85, 0.7), ovc); hemi.groundColor.setRGB(0.16, 0.13, 0.11).lerp(new THREE.Color(0.32, 0.26, 0.2), ovc);
  westL.position.set(0, 40, 300).add(lcen); westL.target.position.copy(lcen); westL.target.updateMatrixWorld();
  // (and in the last seconds a soft fill from behind you so the runners' faces and shirts read)
  westL.intensity = 0.5 * (1 - 0.6 * dusk) + 0.7 * smooth(B.run - 1, V_SLOW, v);
  const aur = sky.uniforms.uAur.value;
  aurL.position.set(-50, 300, -100).add(lcen); aurL.target.position.copy(lcen); aurL.target.updateMatrixWorld();
  aurL.intensity = 0.18 * aur;
  fireL.position.copy(JD).multiplyScalar(300).add(lcen).setY(120);
  fireL.target.position.copy(lcen); fireL.target.updateMatrixWorld();
  fireL.intensity = s.L.fireI * (1 - wallK);
  if (s.L.hitPos) flashL.position.set(...s.L.hitPos); else flashL.position.set(-40, 300, -200).add(lcen);
  flashL.target.position.copy(lcen); flashL.target.updateMatrixWorld();
  flashL.intensity = 2.5 * s.L.hitFlash;
  LAMPS.forEach((l, i) => { const k = s.power(l.x, l.z); LU.uLampK.value[i] = k * (s.lampSway ? 1 : 1); lampL[i].intensity = 2.2 * k; });
  const cafeK = s.power(10, -20) * (1 - smooth(B.quake2, B.quake2 + 0.6, v) * 0.6);
  LU.uCafeK.value = cafeK; cafeL.intensity = 3.0 * cafeK;
  renderer.toneMappingExposure = s.L.exposure;
  // haze: a thin evening haze far off
  const haze = tmpC.setRGB(0.14, 0.15, 0.24).multiplyScalar(dk).lerp(new THREE.Color(0.55, 0.42, 0.32), 0.25 * covK);
  for (const U of [LU, CU, BU]) { U.uHaze.value.copy(haze); U.uHazeD.value = 26000; }
  CU.uTime.value = av; BU.uTime.value = av; LU.uTime.value = av;
  CU.uFireL.value = s.L.fireI * 0.25; LU.uFireL.value = s.L.fireI * 0.2;
  CU.uAurL.value = aur * 0.08;
  BU.uS.value = s.sea.S; BU.uSl.value = s.sea.Sl; BU.uHill.value = s.sea.Hill; BU.uLv.value = s.sea.Lv;
  BU.uJupL.value.copy(JD); BU.uJupCol.value.setRGB(1, 0.86, 0.68).multiplyScalar(0.3 + covK);
  BU.uAmb.value.setRGB(0.08, 0.1, 0.18).multiplyScalar(dk);

  // ---------- things ----------
  glows.begin(camera);
  smoke.begin(); fire.begin(); streaks.begin();
  city.frame(v, s);
  land.frame(v, s);
  bay.frame(v, s);
  props.frame(v, s);
  people.frame(av, s);
  events.late(s);
  smoke.end(); glows.end(); fire.end(); streaks.end();
  fire.mat.uniforms.uTime.value = av; fire.mat.uniforms.uOcc.value = 0.75; fire.mat.uniforms.uGain.value = 1.05;
  smoke.mat.uniforms.uTime.value = av;
  smoke.mat.uniforms.uLight.value.setRGB(0.5, 0.48, 0.5).lerp(new THREE.Color(1.6, 0.8, 0.4), s.L.fireI * 0.3);
  smoke.mat.uniforms.uSun.value.copy(JD);
  streaks.mat.uniforms.uTime.value = av;

  // ---------- post ----------
  bloom.strength = s.L.bloom;
  finish.uniforms.uTime.value = av;
  finish.uniforms.uAb.value = 0.25 * (s.hz.shake || 0);
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uVig.value = 0.22;
  finish.uniforms.uFill.value = window.__cover ? 0 : s.L.fill;
  s.hide = smooth(0.5, 0.95, white);
  overlay(v, s);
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
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 36, 28, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, CU, BU, LU, sh, comp: () => comp };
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
