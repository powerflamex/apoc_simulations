import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky, marsFrame } from './sky.js';
import { makeGround, GU } from './ground.js';
import { makeCity, CU } from './city.js';
import { makePeople } from './people.js';
import { makeTraffic } from './traffic.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeFire } from './fire.js';
import { makeStreaks } from './streaks.js';
import { makeOverlay } from './overlay.js';
import { makeYou } from './you.js';
import { poseYou } from './youpose.js';
import { H, patchHeat } from './heat.js';
import { makeHarbour, bedY } from './harbour.js';
import { makeEvents } from './events.js';
import { makeClouds } from './clouds.js';
import { CAM0, EYE, groundY, LAMPS, SEA_Y } from './layout.js';
import { state, VIDEO_DURATION, marsAt, V_SLOW, T_END, B, storyT, seaSlope } from './timeline.js';
import { keys } from './util.js';
import { lerp, smooth, wobble, clamp, DEG } from './util.js';

const W = 1080, H_PX = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H_PX, false);
renderer.toneMapping = THREE.NeutralToneMapping;     // (ACES turns fire orange into tan)
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
// (a plain depth buffer: the street is a metre off, the far sea 60 km; Mars is drawn in the sky shader)
const camera = new THREE.PerspectiveCamera(66, W / H_PX, 0.4, 70000);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- the world ----------
const dirAE = (az, el, out = new THREE.Vector3()) => out.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));
let matN = 0;
const plainMat = (color, rough = 0.9, extra = {}, heat = {}) => patchHeat(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }), `m${matN++}`, heat);
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });
const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
const ctx = { plainMat, glowMat, shadowy };
const sky = makeSky();
scene.add(sky.mesh);
const ground = makeGround(scene);
const city = makeCity(scene, ctx);
const people = makePeople(scene);
const traffic = makeTraffic(scene, ctx);
const you = makeYou(scene);
const harbour = makeHarbour(scene, ctx);
const glows = makeGlows(scene, 7000);
glows.cam = camera.position;
const smoke = makeSmoke(scene, 2600);
const fire = makeFire(scene, 1800);
const streaks = makeStreaks(scene, 2400);
const sh = { scene, ctx, plainMat, glowMat, shadowy, glows, smoke, fire, streaks, city, ground, GU, CU, H, camera, sky, you, people, traffic, dirAE, bedAt: bedY };
const events = makeEvents(scene, sh);
const clouds = makeClouds(scene);

// Mars's own frame (its face as it shows it to you), set once from where it is at 0:20
const MROT = marsFrame(new THREE.Vector3(...marsAt(20).P).multiplyScalar(-1));
sky.uniforms.uMarsRot.value.copy(MROT);

// ---------- the lights ----------
const sunL = new THREE.DirectionalLight(0xffe8c8, 2.8);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.04;
Object.assign(sunL.shadow.camera, { left: -70, right: 70, top: 110, bottom: -110, near: 20, far: 900 });
scene.add(sunL, sunL.target);
const hemi = new THREE.HemisphereLight(0xa8c4ff, 0x9a8a78, 1.25);
scene.add(hemi);
// Mars's own light: sunlight off a red ball that covers more and more of the sky in front of you
const marsL = new THREE.DirectionalLight(0xff8a50, 0);
scene.add(marsL, marsL.target);
// the flashes of the hits, and the fire's light from ahead and low
const flashL = new THREE.DirectionalLight(0xffd8a8, 0);
scene.add(flashL, flashL.target);
const fireL = new THREE.DirectionalLight(0xff8a3a, 0);
scene.add(fireL, fireL.target);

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
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uAb: { value: 0 }, uBlur: { value: 0 }, uWhite: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uFill: { value: 0 }, uFillCol: { value: new THREE.Color(0.35, 0.3, 0.26) }, uDim: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uAb; uniform float uBlur; uniform float uWhite;
    uniform vec2 uCenter; uniform float uFill; uniform vec3 uFillCol; uniform float uDim; uniform vec3 uTint;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float lh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec3 col = vec3(0.0);
      float jit = h(vUv * 1920.0 + uTime) - 0.5;
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      for (int i = 0; i < 6; i++) {
        float k = (float(i) + jit) / 6.0;
        vec2 uv = uCenter + (vUv - uCenter) * (1.0 - uBlur * k);
        col += vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      }
      col /= 6.0;
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col *= uTint;
      col *= 1.0 - uDim;
      // the fire on you: boiling flame over the whole frame, from the bottom up
      if (uFill > 0.0) {
        // tongues of flame rising past the lens: bright crests, dark red between, the front climbing up the frame
        vec2 q2 = vec2(vUv.x * 4.5 + 0.6 * ln(vec2(vUv.y * 3.0 - uTime * 2.0, 3.0)), vUv.y * 2.2 - uTime * 2.8);
        float n = ln(q2) * 0.5 + ln(q2 * 2.3 + 7.0) * 0.3 + ln(q2 * 5.1 + 3.0) * 0.2;
        vec3 dc = mix(vec3(0.35, 0.05, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.25, 0.55, n));
        dc = mix(dc, vec3(1.15, 0.95, 0.55), smoothstep(0.62, 0.85, n));
        float front = uFill * 1.35 - (vUv.y * 0.55) + 0.25 * (n - 0.5);
        float k = smoothstep(0.0, 0.25, front);
        col = mix(col, dc, k);
      }
      col = mix(col, vec3(1.0, 0.985, 0.96), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);
sh.finish = finish; sh.bloom = bloom;

// ---------- the camera: your phone, held up over the crowd, looking down the avenue to the sea and Mars ----------
const FOV = 66, PITCH = 10.0 * DEG;
function camAt(v) {
  const pos = new THREE.Vector3(CAM0.x, groundY(CAM0.z) + EYE, CAM0.z);
  let pitch = PITCH, yaw = 0, roll = 0;
  pos.x += wobble(v * 0.5, 2) * 0.02; pos.y += wobble(v * 0.7, 5) * 0.015;
  yaw += wobble(v * 0.45, 4) * 0.3 * DEG; pitch += wobble(v * 0.55, 3) * 0.25 * DEG;
  return { pos, yaw, pitch, roll, fov: FOV };
}

// ---------- the look: a clear morning, the low Sun behind you; Mars's red light grows; the fire's light at the end ----------
const C = (r, g, b) => new THREE.Color(r, g, b);
const BASE = { sunAz: 168, sunEl: 7, sunI: 2.6, sunCol: C(1, 0.86, 0.68), hemiI: 1.15, hemiSky: C(0.62, 0.72, 0.95), hemiGnd: C(0.55, 0.48, 0.42), hi: C(0.08, 0.22, 0.58), lo: C(0.66, 0.7, 0.84), hazeD: 14000, haze: C(0.7, 0.74, 0.86), exposure: 1.0 };
// Mars's ground over you really slides in from the sea at 17.6 km/s as it comes down (8x faster than it falls): even in the slow
// motion that would whip the rock overhead past in a blur, so from 0:41.6 the rock is drawn drifting in at a fifth of its
// height per second (honest note in BEATS.md)
const ROCK0 = (() => { const m0 = marsAt(41.6); return [m0.P[0], m0.P[1] - 3389.5, m0.P[2]]; })();
const rockDrift = (v) => { let d = 0; for (let t = 41.6; t < v; t += 0.02) d += 0.2 * marsAt(t).ceil * 1000 * Math.min(0.02, v - t); return d; };
const tmpC = new THREE.Color(), SUN = new THREE.Vector3(), lcen = new THREE.Vector3(CAM0.x, 0, CAM0.z - 40), MD = new THREE.Vector3();
function update(v, cover = -1) {
  const s = state(v);
  const white = Math.max(s.white, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  const m = s.m;
  // the clock everything that moves on its own runs on: the video's in the time-lapse (people do not race), real time in the slow motion
  s.av = v < V_SLOW ? v : V_SLOW + (1 - storyT(v));
  const av = s.av;
  s.hz = { shake: 0, crackX: -4.4, camShake: 0, kick: 0 };
  s.L = { ...BASE, hemiSky: BASE.hemiSky.clone(), hemiGnd: BASE.hemiGnd.clone(), hi: BASE.hi.clone(), lo: BASE.lo.clone(), haze: BASE.haze.clone(), fill: 0, fillCol: new THREE.Color(1, 0.55, 0.2), dim: 0, ab: 0, blur: 0, bloom: 0.26, hitFlash: 0, hitDir: null, fireI: 0 };
  const L = s.L;
  // Mars: where it is, how much sky it covers (its light, the red in everything)
  MD.set(...m.P).normalize();
  const covK = clamp((1 - Math.cos(m.diam * 0.5 * DEG)) / (1 - Math.cos(60 * DEG)));       // share of the sky it covers (1 at 120 degrees)
  const warm = smooth(0.02, 0.9, covK);
  L.hemiSky.lerp(tmpC.setRGB(1.0, 0.55, 0.35), 0.6 * warm);
  L.hi.lerp(tmpC.setRGB(0.55, 0.22, 0.1), 0.7 * warm); L.lo.lerp(tmpC.setRGB(0.95, 0.5, 0.3), 0.6 * warm);
  L.haze.lerp(tmpC.setRGB(0.8, 0.5, 0.36), 0.5 * warm);
  // ---------- the events (they write s.L / s.hz) ----------
  city.treeBurn.fill(0); city.treeBend.fill(0); city.treeMove.fill(0); city.lampBend.fill(0);
  events.frame(s);

  // ---------- the camera ----------
  const cam = camAt(av);
  // the end: the one filming drops down with everyone and looks up at it (the phone from 2.9 m to 1.3 m, tilted up)
  { const dr = smooth(39.6, 41.8, v); cam.pos.y -= (EYE - 1.6) * dr; cam.pitch += 15 * DEG * dr; }
  cam.fov += 6 * smooth(41.8, 42.3, v);                  // (a touch wider as it plunges: the 109 m tower at the left edge, the fronts)
  const sk = s.hz.camShake || 0;
  cam.pos.x += wobble(av * 31, 3) * sk * 0.3; cam.pos.y += wobble(av * 37, 6) * sk * 0.25;
  cam.pitch += wobble(av * 43, 3) * sk * 0.018 - (s.hz.kick || 0) * 0.35 * DEG;
  cam.yaw += wobble(av * 47, 4) * sk * 0.02;
  cam.roll += wobble(av * 29, 5) * sk * 0.018;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---------- the light ----------
  dirAE(L.sunAz, L.sunEl, SUN);
  sunL.position.copy(SUN).multiplyScalar(500).add(lcen);
  sunL.target.position.copy(lcen); sunL.target.updateMatrixWorld();
  // Mars covers the Sun (behind you) at 0:40.7
  const sunVis = 1 - smooth(B.sun - 0.15, B.sun + 0.35, v);
  sunL.intensity = L.sunI * sunVis;
  sunL.color.copy(L.sunCol);
  hemi.intensity = L.hemiI * (1 - 0.2 * warm) * (0.45 + 0.55 * sunVis) + 0.6 * smooth(38.5, 41.5, v);
  if (v > 38) L.hemiSky.lerp(tmpC.setRGB(1.0, 0.5, 0.22), smooth(38.5, 41.5, v));
  hemi.color.copy(L.hemiSky); hemi.groundColor.copy(L.hemiGnd);
  marsL.position.copy(MD).multiplyScalar(400).add(lcen);
  marsL.target.position.copy(lcen); marsL.target.updateMatrixWorld();
  marsL.intensity = 0.15 + 1.5 * covK;
  marsL.color.setRGB(1.0, 0.5, 0.28);
  flashL.intensity = 0;
  if (L.hitFlash > 0 && L.hitDir) {
    flashL.position.copy(L.hitDir).multiplyScalar(300).add(lcen);
    flashL.target.position.copy(lcen); flashL.target.updateMatrixWorld();
    flashL.intensity = 2.8 * L.hitFlash; flashL.color.setRGB(1.0, 0.82, 0.6);
  }
  fireL.position.set(0, 0.8, -0.6).multiplyScalar(400).add(lcen);
  fireL.target.position.copy(lcen); fireL.target.updateMatrixWorld();
  fireL.intensity = L.fireI; fireL.color.setRGB(1.0, 0.5, 0.18);
  renderer.toneMappingExposure = (L.exposure || 1);

  // the sky's colours, for everything that mirrors it
  GU.uSkyHi.value.copy(L.hi); CU.uSkyHi.value.copy(L.hi);
  GU.uSkyLo.value.copy(L.lo); CU.uSkyLo.value.copy(L.lo);
  // the last seconds: the air squeezed out from under it blasts out over the sea, glowing: by 0:45 the strip of sea under its
  // edge is shut (everything past a few hundred metres goes the colour of its glowing ground); then the near street too
  { const g1 = smooth(43.2, 45.0, v), g2 = smooth(45.6, T_END - 0.2, v);
    if (g1 > 0) { L.hazeD = lerp(L.hazeD, 380, g1); L.haze.lerp(tmpC.setRGB(0.32, 0.13, 0.055), g1); }
    if (g2 > 0) { L.hazeD = lerp(L.hazeD, 160, g2); L.haze.lerp(tmpC.setRGB(0.5, 0.21, 0.09), g2); } }
  GU.uHazeD.value = L.hazeD; CU.uHazeD.value = L.hazeD;
  GU.uHaze.value.copy(L.haze); CU.uHaze.value.copy(L.haze);
  GU.uSun.value.copy(SUN); CU.uSun.value.copy(SUN);
  GU.uSunCol.value.copy(L.sunCol);
  GU.uSunA.value = 0.004;
  GU.uTime.value = av; CU.uTime.value = av;
  GU.uWet.value = 0; GU.uAsh.value = 0; GU.uFlash.value = 0; GU.uMirage.value = 0;
  // the bay: drawn out toward Mars, the sea tilted up toward it
  // the harbour drains (0:00.5-0:03.5), the shoreline races out (to 0:10 and on), the far sea heaps up toward Mars
  // in stages: the water slides down the quay steps and the pier's legs (0:00.4-0:01.8), the harbour empties (by 0:05), the edge
  // races out toward the horizon (to ~0:12) and creeps on; the level is the seabed's height at the edge
  const shore = v < 1.8 ? 0 : keys([[1.8, 0], [3.0, 90], [5.0, 300], [7.0, 900], [9.5, 2200], [12.0, 4300], [25.0, 4800], [42, 5200]], v);
  const bedAt0 = (d) => Math.max(SEA_Y - 2.0 - 0.012 * Math.min(d, 300) - 0.02 * Math.max(d - 300, 0), -125);
  const level = shore > 0 ? bedAt0(shore) : SEA_Y - 2.0 * smooth(0.4, 1.8, v);
  const tilt = seaSlope(v);
  // the heaped sea rises into a wall of water under Mars: it stands up at 0:21 (160 m) and climbs to 650 m by 0:33.5
  const wall = 650 * (0.25 * smooth(20.4, 21.0, v) + 0.75 * Math.pow(clamp((v - 21.0) / 12.5, 0, 1), 0.75));
  GU.uLevel.value = level; GU.uTilt.value = tilt; GU.uShore.value = shore; GU.uWall.value = wall;
  GU.uCeilV.value.set(s.ceil ? s.ceil.x : 0, s.ceil ? s.ceil.y : 1e9, s.ceil ? s.ceil.z : 0, 3389500);
  GU.uSteam.value = smooth(38.5, 41.5, v);
  // the sea mirrors Mars, then the fire
  GU.uFbDir.value.copy(MD); GU.uFbCol.value.setRGB(0.9, 0.42, 0.2).multiplyScalar(0.3 * covK);
  if (v > 38) { GU.uFbDir.value.set(0, 0.04, -1).normalize(); GU.uFbCol.value.setRGB(1.6, 0.7, 0.2).multiplyScalar(smooth(38.5, 41.5, v)); }

  // ---------- the sky ----------
  sky.mesh.position.copy(camera.position);
  const u = sky.uniforms;
  u.uT.value = v; u.uSun.value.copy(SUN); u.uPx.value = (camera.fov * DEG) / H_PX;
  u.uMarsC.value.set(m.P[0], m.P[1], m.P[2]);
  u.uSpin.value = (1800 - m.T) / 88642 * Math.PI * 2;
  u.uSunCol.value.setRGB(1.0, 0.9, 0.76);
  u.uSunVis.value = sunVis;
  // near the end the surface is traced from its lowest point (precise to the metre)
  u.uNear.value = m.P[1] - 3389.5 < 300 ? 1 : 0;
  u.uLow.value.set(m.P[0], m.P[1] - 3389.5, m.P[2]);
  // the last seconds: its ground drawn as rock (sky.js), drifting in from the sea at a pace you can follow
  u.uRock.value = smooth(41.95, 42.3, v);
  u.uHzD.value = L.hazeD; u.uHzC.value.copy(L.haze);
  { const d = rockDrift(v); u.uRockO.value.set(ROCK0[0], ROCK0[1], ROCK0[2] + d / 1000); }
  // the clouds
  clouds.U.uT.value = av; clouds.U.uSun.value.copy(SUN); clouds.U.uWarm.value = 0.5 * warm; clouds.U.uGlow.value = u.uGlow.value; clouds.U.uSunVis.value = sunVis;
  clouds.U.uCeil.value = s.ceil ? events.ceilAt(0, -2000) : 1e9;

  // ---------- things ----------
  glows.begin(camera);
  smoke.begin();
  fire.begin();
  streaks.begin();
  poseYou(you, s, sh);
  people.frame(av, s);
  traffic.frame(av, s, glows, smoke, fire);
  city.frame(v, s);
  harbour.frame(v, s, level, tilt, events.gone, shore, wall, s.ceil ? events.ceilAt : null);
  events.late(s);
  smoke.end(); glows.end(); fire.end(); streaks.end();
  fire.mat.uniforms.uTime.value = av; fire.mat.uniforms.uOcc.value = 0.75; fire.mat.uniforms.uGain.value = 1.05;
  smoke.mat.uniforms.uTime.value = av;
  smoke.mat.uniforms.uLight.value.copy(tmpC.setRGB(1.5, 1.4, 1.3).lerp(new THREE.Color(1.8, 0.9, 0.5), warm * 0.7));
  smoke.mat.uniforms.uSun.value.copy(SUN);
  streaks.mat.uniforms.uTime.value = av;

  // ---------- post ----------
  bloom.strength = L.bloom + 0.06 * smooth(38.5, T_END, v);
  finish.uniforms.uTime.value = av;
  finish.uniforms.uAb.value = 0.25 * (s.hz.shake || 0);
  finish.uniforms.uBlur.value = window.__cover ? 0 : L.blur;
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uVig.value = 0.22;
  finish.uniforms.uFill.value = window.__cover ? 0 : L.fill;
  finish.uniforms.uFillCol.value.copy(L.fillCol);
  finish.uniforms.uDim.value = L.dim;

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
  // NASA's maps must be in before the first frame
  await new Promise((res) => { const t0 = performance.now(); const c = () => ((window.__texPending || 0) <= 0 || performance.now() - t0 > 60000 ? res() : setTimeout(c, 100)); c(); });
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 36, 28, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, CU, GU, H, sh, comp: () => comp };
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
