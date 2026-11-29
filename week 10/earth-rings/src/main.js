import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky } from './sky.js';
import { makeGround, GU } from './ground.js';
import { makeCity, CU } from './city.js';
import { makePeople, CAMS } from './people.js';
import { makeTraffic } from './traffic.js';
import { makeFountain } from './fountain.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeWeather } from './weather.js';
import { makeStreaks } from './streaks.js';
import { makeFireballs, boulderAt, SPLASH } from './fireballs.js';
import { makeSplash } from './splash.js';
import { makeRock } from './rock.js';
import { makeBigHead } from './bighead.js';
import { makeOverlay } from './overlay.js';
import { H } from './heat.js';
import { EYE, LAMPS, groundY, SEA_Y } from './layout.js';
import { sunENU, sunThrough, ringLight } from './rings.js';
import {
  state, VIDEO_DURATION, LOOP, popupAt, captionAt, POP, HITS, A_END, B0, B_END, C0, T2_FLY0, T2_FLY1, V_GAP, V_OUT, V_BURST, V_SPLASH, V_BOULDER,
} from './timeline.js';
import { lerp, smooth, wobble, clamp, keys } from './util.js';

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
const camera = new THREE.PerspectiveCamera(60, W / H_PX, 0.4, 9000);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- scene <-> east-north-up ----------
// the scene's -z points toward azimuth az (the avenue: 240, a little south of west, so the arch crosses the view and
// comes down to the horizon; the harbour: 270, due west along the rings' line); +x is 90° clockwise from it
const mapFor = (az) => { const ca = Math.cos(az * DEG), sa = Math.sin(az * DEG); return new THREE.Matrix3().set(ca, 0, -sa, -sa, 0, -ca, 0, 1, 0); };
const toScene = (M, e, out) => out.copy(e).applyMatrix3(M.clone().transpose());
const toENU = (M, d) => d.clone().applyMatrix3(M);
// the sky shader's air() in JS (for what the water mirrors)
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixV = (a, b, t) => a.clone().lerp(b, t);
function airJS(d, s) {
  const hh = clamp(d.z, 0, 1), se = s.z;
  const dh = new THREE.Vector2(d.x, d.y).normalize(), sh = new THREE.Vector2(s.x, s.y).normalize();
  const az = 0.5 + 0.5 * dh.dot(sh);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const day = mixV(V(0.52, 0.7, 0.92), V(0.07, 0.24, 0.7), Math.pow(sm(0, 0.85, hh), 0.55));
  const sunset = mixV(mixV(V(0.42, 0.45, 0.62), V(1.15, 0.55, 0.22), Math.pow(az, 2.5)), V(0.06, 0.14, 0.42), Math.pow(sm(0, 0.55, hh), 0.6));
  const tw = mixV(mixV(V(0.05, 0.07, 0.16), V(0.7, 0.28, 0.1), Math.pow(az, 3)), V(0.012, 0.025, 0.08), Math.pow(sm(0, 0.35, hh), 0.5));
  const night = mixV(V(0.01, 0.014, 0.03), V(0.002, 0.004, 0.012), sm(0, 0.5, hh));
  let c = night.clone();
  c.lerp(tw.clone().multiplyScalar(0.55), sm(-0.3, -0.1, se)); c.lerp(tw, sm(-0.12, -0.03, se)); c.lerp(sunset, sm(-0.04, 0.02, se)); c.lerp(day, sm(0.06, 0.32, se));
  return new THREE.Color(c.x, c.y, c.z);
}

// ---------- the world ----------
let matN = 0;
const plainMat = (color, rough = 0.9, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  // (snow on whatever faces up)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, H);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnN;')
      .replace('#include <defaultnormal_vertex>', `#include <defaultnormal_vertex>
        #ifdef USE_INSTANCING
          vSnN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
        #else
          vSnN = normalize(mat3(modelMatrix) * objectNormal);
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFrost; varying vec3 vSnN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.9, 0.95), uFrost * smoothstep(0.35, 0.8, normalize(vSnN).y));`);
  };
  const key = `snow-${matN++}`;
  m.customProgramCacheKey = () => key;
  return m;
};
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });
const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
const ctx = { plainMat, glowMat, shadowy };
const sky = makeSky();
scene.add(sky.mesh);
makeGround(scene);
const city = makeCity(scene, ctx);
const people = makePeople(scene);
const traffic = makeTraffic(scene, ctx);
const fountain = makeFountain(scene, ctx);
const glows = makeGlows(scene, 6000);
glows.cam = camera.position;
const smoke = makeSmoke(scene, 1200);
const weather = makeWeather(scene, { x: CAMS[1].x, z: CAMS[1].z });
const streaks = makeStreaks(scene, 400);
const fireballs = makeFireballs(scene, streaks, glows);
const splash = makeSplash(scene);
const rock = makeRock(scene);
const bigHead = makeBigHead(scene);
H.uTK.value = 280; H.uAmbK.value = 280; H.uTKP.value = 280; H.uAmbKP.value = 280; H.uCharK.value = 0; H.uGlowGain.value = 0;

// the key light (the Sun, or after dark the rings), the sky's fill, the boulder's flash
const keyL = new THREE.DirectionalLight(0xfff3e2, 3.0);
keyL.castShadow = true;
keyL.shadow.mapSize.set(4096, 4096);
keyL.shadow.bias = -0.0004; keyL.shadow.normalBias = 0.04;
Object.assign(keyL.shadow.camera, { left: -70, right: 70, top: 110, bottom: -110, near: 20, far: 900 });
scene.add(keyL, keyL.target);
const hemi = new THREE.HemisphereLight(0x9cc0ff, 0x9a8a78, 1.3);
scene.add(hemi);
const flashL = new THREE.DirectionalLight(0xffe2c0, 0);
scene.add(flashL, flashL.target);

const overlay = makeOverlay();
const stampEl = document.getElementById('stamp');
const stampW = document.getElementById('stampw');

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
    tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uTitle: { value: 0 }, uCounter: { value: 0 },
    uAb: { value: 0 }, uCap: { value: 0 }, uPop: { value: 0 }, uBlur: { value: 0 }, uWhite: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uTitle; uniform float uCounter;
    uniform float uAb; uniform float uCap; uniform float uPop; uniform float uBlur; uniform float uWhite;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 d = vUv - 0.5;
      vec3 col = vec3(0.0);
      float jit = h(vUv * 1920.0 + uTime) - 0.5;
      vec2 off = d * uAb * 0.01;
      for (int i = 0; i < 6; i++) {
        float k = (float(i) + jit) / 6.0;
        vec2 uv = 0.5 + (vUv - 0.5) * (1.0 - uBlur * k);
        col += vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      }
      col /= 6.0;
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // (text bands: the title, the counter, the caption/popup line at ~1130-1250 px)
      col *= 1.0 - uTitle * 0.45 * exp(-pow((vUv.y - 0.38) / 0.09, 2.0));
      col *= 1.0 - uCounter * 0.4 * exp(-pow((vUv.y - 0.52) / 0.07, 2.0)) * smoothstep(0.75, 0.1, vUv.x);
      col *= 1.0 - uCap * 0.45 * exp(-pow((vUv.y - 0.385) / 0.04, 2.0));
      col *= 1.0 - uPop * 0.45 * exp(-pow((vUv.y - 0.39) / 0.05, 2.0));
      col = mix(col, vec3(1.0), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera: one continuous path (no hard cuts) ----------
// A: on the avenue's slope (the square opens onto the bay ahead), panning along the arch to where it meets the horizon.
// T1: swings left toward where the winter Sun will be. B: follows the Sun along the band. T2: flies down the avenue to
// the quay, looking up at the arch as it climbs and narrows. C: low in the crowd at the rail, facing west along the line.
const P_A0 = new THREE.Vector3(4, 0, -53), P_A1 = new THREE.Vector3(4.2, 0, -56.5), P_B = new THREE.Vector3(4.4, 0, -58), P_C = new THREE.Vector3(0, 0, CAMS[2].z);
const EYE_C = 1.45;
function camAt(v, s) {
  const pos = new THREE.Vector3();
  let yaw, pitch, fov, eye = EYE;
  if (v < A_END) {
    const k = smooth(-1, A_END, v);
    pos.lerpVectors(P_A0, P_A1, k);
    yaw = lerp(7, -3, smooth(-0.5, A_END + 0.5, v)); pitch = lerp(9.5, 8, smooth(-0.5, A_END + 0.5, v)); fov = 72;
  } else if (v < B0) {
    const k = smooth(A_END, B0, v);
    pos.lerpVectors(P_A1, P_B, k);
    yaw = lerp(lerp(7, -3, smooth(-0.5, A_END + 0.5, A_END)), 30, k); pitch = lerp(lerp(9.5, 8, smooth(-0.5, A_END + 0.5, A_END)), 18, k); fov = lerp(72, 78, k);
  } else if (v < T2_FLY0) {
    pos.copy(P_B); pos.x -= 0.4 * smooth(B0, T2_FLY0, v); pos.z -= 3.0 * smooth(B0, T2_FLY0, v);
    yaw = keys([[B0, 30], [V_GAP, 26], [V_OUT, 21], [T2_FLY0, 16]], v); pitch = keys([[B0, 18], [V_OUT, 15], [B_END, 12], [T2_FLY0, 12]], v); fov = 78;
  } else if (v < T2_FLY1) {
    const k = smooth(T2_FLY0, T2_FLY1, v);
    pos.lerpVectors(new THREE.Vector3(P_B.x - 0.4, 0, P_B.z - 3.0), P_C, k);
    eye = lerp(EYE, EYE_C, k) + 6 * Math.sin(Math.PI * k);
    yaw = lerp(16, 4, k); pitch = lerp(12, 12, k) + 20 * Math.sin(Math.PI * k) ** 1.5; fov = lerp(78, 68, k);
  } else {
    pos.copy(P_C); eye = EYE_C;
    yaw = keys([[T2_FLY1, 4], [V_SPLASH, 4], [V_BOULDER, 5], [V_BURST, 3]], v);
    pitch = keys([[T2_FLY1, 12], [V_BOULDER, 12.5], [V_BURST, 16]], v); fov = 68;
  }
  pos.y = groundY(pos.z) + eye;
  let roll = wobble(v * 0.3, 7) * 0.35 * DEG;
  pos.x += wobble(v * 0.5, 2) * 0.02; pos.y += wobble(v * 0.7, 5) * 0.015;
  yaw = yaw * DEG + wobble(v * 0.45, 4) * 0.3 * DEG; pitch = pitch * DEG + wobble(v * 0.55, 3) * 0.25 * DEG;
  return { pos, yaw, pitch, roll, fov };
}

const tmpC = new THREE.Color(), tmpV = new THREE.Vector3(), sunS = new THREE.Vector3(), ringS = new THREE.Vector3(), keyD = new THREE.Vector3();
let lastRL = { key: '', val: null };
function update(v, cover = -1) {
  const s = state(v);
  const white = Math.max(s.flash, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  // ---------- the beats: a kick on each ----------
  s.kick = 0;
  for (const t of HITS) { const dt = v - t; if (dt > -0.05 && dt < 1.2) s.kick = Math.max(s.kick, smooth(-0.05, 0.04, dt) * Math.exp(-Math.max(dt, 0) / 0.3) * 0.45); }
  // ---------- the sky's geometry ----------
  const M = mapFor(s.az);
  const sunE = sunENU(s.lat, s.dec, s.H);
  toScene(M, sunE, sunS);
  const T = sunThrough(s.lat, s.dec, s.H);
  const rkey = `${s.lat.toFixed(3)}|${s.dec.toFixed(3)}|${s.H.toFixed(3)}`;
  if (lastRL.key !== rkey) lastRL = { key: rkey, val: ringLight(s.lat, s.dec, s.H) };
  const RL = lastRL.val;
  toScene(M, RL.dir, ringS);
  const se = sunE.z;
  const dayL = smooth(-0.015, 0.12, se);
  const nightK = 1 - smooth(-0.13, 0.03, se) * smooth(0.0, 0.15, T);
  s.nightK = nightK;
  const nV = new THREE.Vector3(0, Math.cos(s.lat * DEG), Math.sin(s.lat * DEG));
  const litFace = Math.sign(sunE.dot(nV)) === Math.sign(Math.sin(s.lat * DEG));

  // ---------- the camera ----------
  const cam = camAt(v, s);
  const sh = (s.kick * 0.7 + 0.02) * 0.012 * cam.fov / 60;
  cam.pitch += wobble(v * 43, 3) * sh - s.kick * 0.3 * DEG;
  cam.yaw += wobble(v * 47, 4) * sh;
  // the boulder shakes everything as it comes
  const B = v >= C0 ? boulderAt(v) : null;
  const shake = B && B.u > 0 ? Math.pow(B.k, 4) * 0.012 : 0;
  cam.pitch += wobble(v * 37, 8) * shake; cam.yaw += wobble(v * 41, 9) * shake; cam.roll += wobble(v * 33, 6) * shake * 0.6;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = cam.fov * (1 - 0.03 * s.kick);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  const pxPerRad = (H_PX / 2) / Math.tan(cam.fov * DEG / 2);

  // ---------- light ----------
  const sunI = 3.0 * dayL * T;
  const ringI = 3.0 * RL.E * 4.0;                               // (the rings' light, kept ~4x real so the night reads)
  const kI = sunI + ringI;
  keyD.copy(sunS).multiplyScalar(sunI + 1e-4).addScaledVector(ringS, ringI);
  if (keyD.lengthSq() < 1e-8) keyD.set(0, 1, 0);
  keyD.normalize();
  if (keyD.y < 0.08) { keyD.y = 0.08; keyD.normalize(); }
  const lc = new THREE.Vector3(cam.pos.x, 0, cam.pos.z - 40);
  keyL.position.copy(keyD).multiplyScalar(500).add(lc);
  keyL.target.position.copy(lc); keyL.target.updateMatrixWorld();
  keyL.intensity = kI;
  const sunCol = tmpC.setRGB(1.0, 0.5, 0.25).lerp(new THREE.Color(1, 0.96, 0.9), smooth(0.02, 0.35, se));
  keyL.color.setRGB(sunCol.r * sunI + 0.92 * ringI, sunCol.g * sunI + 0.9 * ringI, sunCol.b * sunI + 0.88 * ringI).multiplyScalar(1 / Math.max(kI, 1e-4));
  keyL.shadow.radius = 1 + 6 * (ringI / Math.max(kI, 1e-4));
  const airK = 0.05 + 0.95 * T;
  const airB = smooth(-0.22, 0.3, se) * airK;
  hemi.intensity = 1.35 * airB + ringI * 1.7;
  hemi.color.setRGB(0.61, 0.75, 1.0).lerp(tmpC.setRGB(0.75, 0.62, 0.6), smooth(0.25, 0.0, se) * (1 - nightK)).lerp(tmpC.setRGB(0.62, 0.68, 0.85), nightK);
  hemi.groundColor.setRGB(0.6, 0.54, 0.47).lerp(tmpC.setRGB(0.8, 0.82, 0.86), s.snow);
  renderer.toneMappingExposure = lerp(1.0, 7.5, nightK) * (B && B.u > 0 ? lerp(1, 0.28, Math.pow(B.k, 2)) : 1);
  // the boulder's (and the falling piece's) light: orange, growing until it lights the whole harbour
  const fb = fireballs.frame(v, camera, pxPerRad);
  if (fb.lights.length) {
    const L0 = fb.lights.reduce((a, b) => (b.I > a.I ? b : a));
    flashL.position.copy(L0.dir).multiplyScalar(500).add(lc); flashL.target.position.copy(lc); flashL.target.updateMatrixWorld();
    flashL.intensity = Math.min(L0.I, 16) * 0.5;
    flashL.color.setRGB(1.0, 0.55, 0.22);
  } else flashL.intensity = 0;

  // ---------- the sky ----------
  const u = sky.uniforms;
  sky.mesh.position.copy(camera.position);
  u.uToENU.value.copy(M);
  u.uSunE.value.copy(sunE);
  u.uLat.value = s.lat * DEG;
  u.uPx.value = (cam.fov * DEG) / H_PX;
  u.uT.value = v;
  u.uAir.value = airK;
  u.uRingK.value = lerp(1.15, 0.12, nightK) * (litFace ? 1 : 1.0);
  u.uSunT.value = T * dayL;
  u.uSunI.value = 5.0;
  u.uStars.value = nightK * 0.8;
  u.uRingAir.value = RL.E * 9.0;
  u.uDarkK.value = litFace ? 0 : 0.62 * (1 - 0.6 * nightK);
  u.uLineW.value = 14;
  // what everything mirrors (the sky's own colours, low toward the view and high up)
  const fwd = toENU(M, tmpV.set(-Math.sin(cam.yaw), 0.03, -Math.cos(cam.yaw)).normalize());
  const skyLoC = airJS(fwd, sunE).multiplyScalar(airK);
  const skyHiC = airJS(new THREE.Vector3(fwd.x * 0.3, fwd.y * 0.3, 0.95).normalize(), sunE).multiplyScalar(airK);
  const ra = new THREE.Color(0.16, 0.24, 0.45).multiplyScalar(RL.E * 2.0);
  skyLoC.add(ra); skyHiC.add(ra);
  for (const U of [GU, CU, fountain.PU]) { U.uSkyHi.value.copy(skyHiC); U.uSkyLo.value.copy(skyLoC); U.uSun.value.copy(sunS); }
  GU.uHaze.value.copy(skyLoC); CU.uHaze.value.copy(skyLoC);
  GU.uHazeD.value = 5000; CU.uHazeD.value = 5000;
  GU.uSunA.value = 0.006 * dayL;
  GU.uSunCol.value.copy(sunCol).multiplyScalar(dayL * T);
  GU.uTime.value = v; CU.uTime.value = v;
  GU.uMirage.value = 0; GU.uTar.value = 0; GU.uSteam.value = 0; GU.uBoil.value = 0; GU.uEnd.value = 0;
  GU.uSnow.value = s.snow; CU.uSnow.value = s.snow;
  GU.uDeepK.value = 1.2 / renderer.toneMappingExposure;
  GU.uLine.value = 0.35 * smooth(0.5, 1, s.k || 0) * (v > T2_FLY0 ? 1 : 0); GU.uLineCol.value.setRGB(1, 0.95, 0.88);
  const lightsOn = v < B0 ? smooth(4.0, 4.6, v) * (1 - smooth(8.2, 8.6, v)) : v < T2_FLY0 ? smooth(V_OUT + 0.15, V_OUT + 0.6, v) : 1;
  CU.uNight.value = lightsOn * (0.6 + 0.4 * nightK);
  CU.uCrack.value = 0; CU.uPower.value = 1; CU.uFall.value = 0;
  H.uFrost.value = s.snow * 0.85;
  fountain.PU.uNight.value = nightK * 0.7;

  // ---------- things ----------
  glows.begin(camera);
  smoke.begin();
  streaks.begin();
  fireballs.frame(v, camera, pxPerRad);
  people.frame(v);
  traffic.frame(v, s, glows, lightsOn);
  fountain.frame(v, s, s.sc === 0 ? 1e9 : -1e9, 0);
  city.frame(v, { sag: 0, brown: 0, treeBurnt: 0 });
  if (lightsOn > 0.01) for (const l of LAMPS) {
    const d = l.x < 0 ? 1 : -1, gy = groundY(l.z);
    glows.add(l.x + d * 2.4, gy + 9.05, l.z, 1.3, 2.6 * lightsOn, 2.0 * lightsOn, 1.3 * lightsOn);
    glows.add(l.x + d * 2.4, gy + 9.0, l.z, 4.5, 0.35 * lightsOn, 0.26 * lightsOn, 0.15 * lightsOn);
  }
  // the burst: a white glow swelling from the rock into the full white (so the frame only gets brighter)
  if (B && v > V_BURST - 0.15) {
    const k = smooth(V_BURST - 0.15, V_BURST + 0.25, v);
    const bp = tmpV.copy(B.dir).multiplyScalar(900).add(camera.position);
    glows.add(bp.x, bp.y, bp.z, 900 * Math.tan((B.rad * (1 + 3 * k)) * DEG) * 2.5, 9 * k, 8.5 * k, 7.5 * k);
  }
  smoke.end();
  glows.end();
  streaks.end();
  streaks.mat.uniforms.uTime.value = v;
  smoke.mat.uniforms.uTime.value = v;
  smoke.mat.uniforms.uLight.value.setRGB(0.95, 0.95, 1.0).multiplyScalar(0.3 + 0.6 * dayL + ringI * 0.5);
  smoke.mat.uniforms.uSun.value.copy(keyD);
  // the splash
  splash.mesh.visible = v > V_SPLASH - 0.05 && v < V_SPLASH + 7;
  splash.mesh.position.set(SPLASH.x, SEA_Y + 0.6, SPLASH.z);
  splash.uniforms.uT.value = v - V_SPLASH;
  splash.uniforms.uLight.value.setRGB(0.55, 0.55, 0.62).multiplyScalar(0.25 + ringI * 0.9 + 0.5 * airB);
  splash.uniforms.uGlow.value = 0.25 * (1 - smooth(0, 1.2, v - V_SPLASH));
  // the boulder: the rock (in front) and its flames (just behind it)
  rock.mesh.visible = bigHead.mesh.visible = !!(B && B.u > 0 && v < V_BURST + 0.3);
  if (rock.mesh.visible) {
    const R0 = 1200, rw = Math.tan(B.rad * DEG) * R0;
    rock.mesh.position.copy(B.dir).multiplyScalar(R0).add(camera.position);
    rock.mesh.scale.setScalar(rw * 0.85);
    rock.mesh.rotation.set(0.4 + v * 0.5, 1.1 + v * 0.31, 0.3 - v * 0.23);
    rock.mesh.updateMatrixWorld();
    const Bp = boulderAt(v - 0.3);
    const back = (Bp ? Bp.dir : B.dir).clone();
    rock.uniforms.uFront.value.copy(B.dir).sub(back).normalize().addScaledVector(B.dir, -0.3).normalize();
    rock.uniforms.uHot.value = 0.8 + 0.2 * B.k;
    rock.uniforms.uTime.value = v;
    rock.uniforms.uSky.value.setRGB(0.1 + 0.3 * B.k, 0.07 + 0.15 * B.k, 0.05 + 0.05 * B.k);
    const hd = tmpV.copy(B.dir).multiplyScalar(R0 * 1.03).add(camera.position);
    bigHead.mesh.position.copy(hd);
    const S = rw * 3.4;
    bigHead.mesh.scale.setScalar(S);
    bigHead.mesh.updateMatrixWorld();
    bigHead.uniforms.uR.value = rw * 0.7 / S;
    const p1 = hd.clone().project(camera), p2 = back.multiplyScalar(R0).add(camera.position).project(camera);
    const tx = (p2.x - p1.x) * W, ty = (p2.y - p1.y) * H_PX, tl = Math.hypot(tx, ty) || 1;
    bigHead.uniforms.uTail.value.set(tx / tl, ty / tl);
    bigHead.uniforms.uLen.value = 1.4;
    bigHead.uniforms.uI.value = 0.85;
    bigHead.uniforms.uTime.value = v;
  }
  // snow falling
  weather.uniforms.uTime.value = v;
  weather.uniforms.uSnow.value = s.snowing;
  weather.uniforms.uC.value.set(cam.pos.x, cam.pos.y - 18, cam.pos.z);
  weather.uniforms.uYaw.value = cam.yaw;
  weather.uniforms.uLight.value = 0.35 + 0.65 * T;

  // ---------- post ----------
  const fly = v > T2_FLY0 && v < T2_FLY1 ? Math.sin(Math.PI * smooth(T2_FLY0, T2_FLY1, v)) : 0;
  bloom.strength = 0.28 + 0.25 * s.kick + 0.12 * nightK + 0.15 * (B && B.u > 0 ? Math.pow(B.k, 3) : 0);
  finish.uniforms.uTime.value = v;
  finish.uniforms.uAb.value = s.kick * 0.6 + fly * 0.4;
  finish.uniforms.uBlur.value = window.__cover ? 0 : s.kick * 0.02 + fly * 0.05;
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uTitle.value = window.__cover ? 1.15 : s.title;
  finish.uniforms.uCounter.value = window.__cover ? 0 : 1 - smooth(0.6, 1, white);
  finish.uniforms.uVig.value = 0.2;

  s.hide = smooth(0.6, 1.0, white);
  overlay(v, s);
  {
    const p = window.__cover ? null : popupAt(v);
    const a = p ? smooth(0, 0.06, p.dt) * (1 - smooth(POP - 0.35, POP, p.dt)) * (1 - s.hide) : 0;
    stampEl.style.opacity = a.toFixed(3);
    finish.uniforms.uPop.value = a;
    { const c = window.__cover ? null : captionAt(v); finish.uniforms.uCap.value = c ? c.alpha * (1 - s.hide) : 0; }
    stampW.style.opacity = '0';
    if (a > 0) {
      if (stampEl.textContent !== p.say) stampEl.textContent = p.say;
      const fit = Math.max(56, Math.min(118, 1560 / p.say.length));
      stampEl.style.fontSize = `${fit.toFixed(1)}px`;
      stampEl.style.transform = `translateY(${(22 * (1 - smooth(0, 0.18, p.dt))).toFixed(1)}px)`;
    }
  }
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
  await document.fonts.ready;
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [46, 40, 34, 28, 20, 16, 10, 4, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, CU, GU, H, comp: () => comp };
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
    if (e.code === 'ArrowRight') t = Math.min(VIDEO_DURATION, t + 5);
    if (e.code === 'ArrowLeft') t = Math.max(0, t - 5);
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
