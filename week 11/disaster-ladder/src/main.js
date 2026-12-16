import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky } from './sky.js';
import { makeSky2 } from './sky2.js';
import { makeGround, GU } from './ground.js';
import { makeCity, CU } from './city.js';
import { makePeople } from './people.js';
import { makeTraffic } from './traffic.js';
import { makeStreetcar } from './streetcar.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeFire } from './fire.js';
import { makeStreaks } from './streaks.js';
import { makeOverlay } from './overlay.js';
import { makeYou } from './you.js';
import { poseYou } from './youpose.js';
import { H, patchHeat } from './heat.js';
import { makeStorm } from './storm.js';
import { makeTornado } from './tornado.js';
import { makeQuake } from './quake.js';
import { makeVolcano } from './volcano.js';
import { makeTsunami } from './tsunami.js';
import { makeAsteroid } from './asteroid.js';
import { CAM0, EYE, YOU, groundY, TREES, AWNINGS, LAMPS } from './layout.js';
import { state, VIDEO_DURATION, popupAt, captionAt, STOPS } from './timeline.js';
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
// (a plain depth buffer: the street is a metre off, the sky 1 km, the island 4 km)
const camera = new THREE.PerspectiveCamera(66, W / H_PX, 0.4, 60000);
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
const sky2 = makeSky2();
scene.add(sky.mesh, sky2.mesh);
const ground = makeGround(scene);
const city = makeCity(scene, ctx);
const people = makePeople(scene);
const traffic = makeTraffic(scene, ctx);
const streetcar = makeStreetcar(scene, ctx);
const you = makeYou(scene);
const glows = makeGlows(scene, 7000);
glows.cam = camera.position;
const smoke = makeSmoke(scene, 2600);
const fire = makeFire(scene, 1800);
const streaks = makeStreaks(scene, 2400);
const sh = { scene, ctx, plainMat, glowMat, shadowy, glows, smoke, fire, streaks, city, ground, GU, CU, H, camera, sky, sky2, you, people, traffic, streetcar, dirAE };
const STOP_MODS = [makeStorm(scene, sh), makeTornado(scene, sh), makeQuake(scene, sh), makeVolcano(scene, sh), makeTsunami(scene, sh), makeAsteroid(scene, sh)];

// ---------- the lights ----------
const sunL = new THREE.DirectionalLight(0xffe8c8, 2.8);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.04;
Object.assign(sunL.shadow.camera, { left: -70, right: 70, top: 110, bottom: -110, near: 20, far: 900 });
scene.add(sunL, sunL.target);
const hemi = new THREE.HemisphereLight(0xa8c4ff, 0x9a8a78, 1.25);
scene.add(hemi);
// a second light for the flashes (lightning, fireballs, the first flash of the rocks): a bright directional light from a chosen side
const flashL = new THREE.DirectionalLight(0xdfe8ff, 0);
scene.add(flashL, flashL.target);
sh.sunL = sunL; sh.hemi = hemi; sh.flashL = flashL;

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
    tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uAb: { value: 0 }, uBlur: { value: 0 }, uShim: { value: 0 }, uHor: { value: 0.5 }, uWhite: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uFill: { value: 0 }, uFillCol: { value: new THREE.Color(0.35, 0.3, 0.26) }, uRain: { value: 0 }, uRainCol: { value: new THREE.Color(0.7, 0.76, 0.88) },
    uFlashW: { value: 0 }, uFlashCol: { value: new THREE.Color(0.6, 0.68, 1.0) }, uSlant: { value: 0.35 }, uDim: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uAb; uniform float uBlur; uniform float uShim; uniform float uHor; uniform float uWhite;
    uniform vec2 uCenter; uniform float uFill; uniform vec3 uFillCol; uniform float uRain; uniform vec3 uRainCol; uniform float uFlashW; uniform vec3 uFlashCol; uniform float uSlant; uniform float uDim; uniform vec3 uTint;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float lh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
    // a layer of rain: slanted streaks on a grid, scale = columns across the frame, len = streak length (frame heights)
    float rainLayer(vec2 uv, float scale, float speed, float len, float seed) {
      vec2 p = vec2(uv.x * scale + uv.y * ${(0).toFixed(1)}, uv.y * scale * 0.18);
      p.x += uv.y * scale * 0.18 * uSlant * 0.0;
      p.x -= (uv.y * 1.0) * uSlant * scale * 0.5;
      p.y += uTime * speed;
      vec2 id = floor(p), f = fract(p);
      float r = lh(id + seed), r2 = lh(id * 1.7 + seed + 3.0);
      float on = step(0.45, r);
      float x = abs(f.x - (0.25 + 0.5 * r2));
      float w = 0.05 * (1.0 + 0.3 * r);
      float y = f.y;
      float line = smoothstep(w, 0.0, x) * smoothstep(0.0, 0.1, y) * smoothstep(len, 0.4 * len, y);
      return on * line;
    }
    void main() {
      vec2 d = vUv - uCenter;
      // the heat shimmer: hot air rising off the street ripples everything seen through it, most along the horizon
      vec2 q = vec2(vUv.x * 46.0, vUv.y * 70.0 - uTime * 3.2);
      vec2 sh = vec2(ln(q) - 0.5, ln(q * 1.7 + 13.0) - 0.5);
      float band = exp(-pow((vUv.y - uHor) / 0.16, 2.0)) * 0.85 + 0.15 * smoothstep(uHor + 0.15, uHor - 0.2, vUv.y);
      vec2 suv = vUv + sh * vec2(0.0022, 0.0035) * uShim * band;
      vec3 col = vec3(0.0);
      float jit = h(vUv * 1920.0 + uTime) - 0.5;
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      for (int i = 0; i < 6; i++) {
        float k = (float(i) + jit) / 6.0;
        vec2 uv = uCenter + (suv - uCenter) * (1.0 - uBlur * k);
        col += vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      }
      col /= 6.0;
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.12);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col *= uTint;
      col *= 1.0 - uDim;
      // rain: three layers, near ones long and bright, far ones short and faint
      if (uRain > 0.001) {
        float rr = rainLayer(vUv, 34.0, 5.2, 0.5, 1.0) * 0.4 + rainLayer(vUv, 62.0, 4.2, 0.45, 7.0) * 0.32 + rainLayer(vUv, 120.0, 3.4, 0.4, 13.0) * 0.24;
        col += uRainCol * rr * uRain * (0.35 + 1.0 * uFlashW);
        col = mix(col, uRainCol * 0.5, uRain * 0.06);
      }
      col += uFlashCol * uFlashW * 0.09;
      if (uFill > 0.0) {
        vec2 q2 = vec2(vUv.x * 3.0 + uTime * 0.8, vUv.y * 5.0 + uTime * 2.6);
        float n = ln(q2) * 0.55 + ln(q2 * 2.3 + 7.0) * 0.3 + ln(q2 * 5.1 + 3.0) * 0.15;
        vec3 dc = uFillCol * (0.45 + 1.1 * smoothstep(0.3, 0.75, n));
        float k = clamp(uFill * (0.75 + 0.5 * n) * (0.6 + 0.4 * smoothstep(1.0, 0.2, vUv.y)), 0.0, 1.0);
        col = mix(col, dc, k);
      }
      col = mix(col, vec3(1.0, 0.985, 0.96), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);
sh.finish = finish; sh.bloom = bloom;

// ---------- the camera: your phone, held up over the crowd, looking down the avenue to the sea ----------
const FOV = 66, PITCH = 5.0 * DEG;
function camAt(v, s) {
  const pos = new THREE.Vector3(CAM0.x, groundY(CAM0.z) + EYE, CAM0.z);
  let pitch = PITCH, yaw = 0, roll = 0;
  // a little hand shake, always
  pos.x += wobble(v * 0.5, 2) * 0.02; pos.y += wobble(v * 0.7, 5) * 0.015;
  yaw += wobble(v * 0.45, 4) * 0.3 * DEG; pitch += wobble(v * 0.55, 3) * 0.25 * DEG;
  return { pos, yaw, pitch, roll, fov: FOV };
}

// ---------- the look of each stop (the baseline; the stop's module adjusts it every frame) ----------
const C = (r, g, b) => new THREE.Color(r, g, b);
const LOOKS = [
  // 0 thunderstorm: black-blue, rain, the street shining wet
  { sky2: true, sunAz: 70, sunEl: 30, sunI: 0.35, sunCol: C(0.7, 0.78, 1), hemiI: 0.95, hemiSky: C(0.42, 0.5, 0.64), hemiGnd: C(0.2, 0.22, 0.27), hi: C(0.035, 0.045, 0.07), lo: C(0.19, 0.22, 0.29), hazeD: 1300, haze: C(0.2, 0.23, 0.29), exposure: 1.1, wet: 0.95, rain: 0.9 },
  // 1 tornado: green-grey, the rain thinning
  { sky2: true, sunAz: 80, sunEl: 25, sunI: 0.4, sunCol: C(0.9, 1, 0.75), hemiI: 0.95, hemiSky: C(0.5, 0.58, 0.42), hemiGnd: C(0.22, 0.24, 0.17), hi: C(0.1, 0.13, 0.09), lo: C(0.5, 0.56, 0.34), hazeD: 1700, haze: C(0.4, 0.45, 0.3), exposure: 1.15, wet: 0.6, rain: 0.35 },
  // 2 earthquake: a bright afternoon
  { sky2: false, sunAz: 128, sunEl: 44, sunI: 2.9, sunCol: C(1, 0.92, 0.78), hemiI: 1.25, hemiSky: C(0.66, 0.77, 1), hemiGnd: C(0.6, 0.54, 0.47), hi: C(0.09, 0.26, 0.66), lo: C(0.62, 0.72, 0.86), hazeD: 12000, haze: C(0.7, 0.8, 0.92), exposure: 1.0, wet: 0, rain: 0 },
  // 3 volcano: the day goes dark
  { sky2: true, sunAz: 128, sunEl: 40, sunI: 0.15, sunCol: C(1, 0.55, 0.3), hemiI: 0.6, hemiSky: C(0.4, 0.25, 0.2), hemiGnd: C(0.25, 0.14, 0.1), hi: C(0.03, 0.025, 0.025), lo: C(0.5, 0.2, 0.08), hazeD: 4000, haze: C(0.3, 0.13, 0.07), exposure: 1.2, wet: 0, rain: 0 },
  // 4 tsunami: bright and clear again
  { sky2: false, sunAz: 128, sunEl: 46, sunI: 3.0, sunCol: C(1, 0.94, 0.82), hemiI: 1.3, hemiSky: C(0.66, 0.77, 1), hemiGnd: C(0.6, 0.54, 0.47), hi: C(0.08, 0.24, 0.66), lo: C(0.62, 0.74, 0.9), hazeD: 14000, haze: C(0.72, 0.82, 0.94), exposure: 1.0, wet: 0, rain: 0 },
  // 5 asteroid: the evening, the rock coming down the avenue
  { sky2: false, sunAz: 100, sunEl: 20, sunI: 2.8, sunCol: C(1, 0.9, 0.76), hemiI: 1.2, hemiSky: C(0.66, 0.77, 1), hemiGnd: C(0.6, 0.54, 0.47), hi: C(0.09, 0.26, 0.66), lo: C(0.62, 0.72, 0.86), hazeD: 16000, haze: C(0.7, 0.8, 0.92), exposure: 1.0, wet: 0, rain: 0 },
];
sh.LOOKS = LOOKS;

const tmpC = new THREE.Color(), SUN = new THREE.Vector3(), lcen = new THREE.Vector3(CAM0.x, 0, CAM0.z - 40);
function update(v, cover = -1) {
  const s = state(v);
  const white = Math.max(s.white, cover);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  const { k, lv } = s;
  const L = LOOKS[k];
  s.hz = { shake: 0, crackX: -4.4, camShake: 0, kick: 0 };
  s.L = { ...L, flash: 0, flashDir: new THREE.Vector3(0, 0.6, 0.8), flashCol: new THREE.Color(0.85, 0.9, 1), fill: 0, fillCol: new THREE.Color(0.35, 0.3, 0.26), dim: 0, boltAz: 99, boltEl: 0, boltK: 0, shim: 0, ab: 0, blur: 0, bloom: 0.26, ash: 0, sunI: L.sunI, hemiI: L.hemiI };
  // ---------- the stop's own world (it writes s.L / s.hz) ----------
  city.treeBurn.fill(0); city.treeBend.fill(0); city.treeMove.fill(0); city.lampBend.fill(0);
  CU.uFall.value = 0; CU.uCrack.value = 0; CU.uWaveH.value = 0; CU.uWaveZ.value = -1e5; CU.uBlast.value = 0; CU.uBlastZ.value = -1e5;
  if (k !== 4) city.stripPast(-1e5); GU.uCrackTip.value = 1e5; GU.uCrackW.value = 0; GU.uLevel.value = 0;
  { const u = sky.uniforms; u.uHot.value = 0; u.uTrail.value = 0; u.uRed.value = 0; u.uFlash.value = 0; u.uFbR.value = 0; u.uUnder.value = 0; u.uDust.value = 0; u.uSmoke.value = 0; }
  { const u = sky2.uniforms; u.uAsh.value = 0; u.uVolc.value = 0; u.uGlow.value = 0; u.uGreen.value = 0; u.uRainBand.value = 0.25; u.uCov.value = 1; u.uDark.value = 0.7; }
  STOP_MODS.forEach((m, i) => m.frame(i === k ? s : null, sh));
  const l = s.L;

  // ---------- the camera ----------
  const cam = camAt(v, s);
  const sk = s.hz.camShake || 0;
  cam.pos.x += wobble(v * 31, 3) * sk * 0.35; cam.pos.y += wobble(v * 37, 6) * sk * 0.3;
  cam.pitch += wobble(v * 43, 3) * sk * 0.02 - (s.hz.kick || 0) * 0.3 * DEG;
  cam.yaw += wobble(v * 47, 4) * sk * 0.022;
  cam.roll += wobble(v * 29, 5) * sk * 0.02;
  camera.position.copy(cam.pos);
  camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  // ---------- the light ----------
  dirAE(l.sunAz, l.sunEl, SUN);
  sunL.position.copy(SUN).multiplyScalar(500).add(lcen);
  sunL.target.position.copy(lcen); sunL.target.updateMatrixWorld();
  sunL.intensity = l.sunI;
  sunL.color.copy(l.sunCol);
  hemi.intensity = l.hemiI + 1.5 * l.flash;
  hemi.color.copy(l.hemiSky); hemi.groundColor.copy(l.hemiGnd);
  flashL.position.copy(l.flashDir).multiplyScalar(400).add(lcen);
  flashL.target.position.copy(lcen); flashL.target.updateMatrixWorld();
  flashL.intensity = 3.2 * l.flash; flashL.color.copy(l.flashCol);
  renderer.toneMappingExposure = (l.exposure || 1);

  // the heat: none (the asteroid's stop turns it on)
  if (k !== 5) { H.uTK.value = 300; H.uAmbK.value = 300; H.uTKP.value = 300; H.uAmbKP.value = 300; H.uGlowGain.value = 2.0; }
  // the sky's colours, for everything that mirrors it
  GU.uSkyHi.value.copy(l.hi); CU.uSkyHi.value.copy(l.hi);
  GU.uSkyLo.value.copy(l.lo); CU.uSkyLo.value.copy(l.lo);
  GU.uHaze.value.copy(l.haze || l.lo); CU.uHaze.value.copy(l.haze || l.lo);
  GU.uHazeD.value = l.hazeD; CU.uHazeD.value = l.hazeD;
  GU.uSun.value.copy(SUN); CU.uSun.value.copy(SUN);
  GU.uSunCol.value.copy(l.sunCol).multiplyScalar(l.sunI > 1.5 ? 1 : 0);
  GU.uSunA.value = 0.004;
  GU.uTime.value = v; CU.uTime.value = v;
  GU.uWet.value = l.wet; GU.uAsh.value = l.ash; GU.uFlash.value = l.flash;
  GU.uMirage.value = 0;     // (no glow of its own along the street: the asteroid lights it only through its light)

  // ---------- the sky ----------
  sky.mesh.visible = !l.sky2; sky2.mesh.visible = !!l.sky2;
  sky.mesh.position.copy(camera.position); sky2.mesh.position.copy(camera.position);
  sky.uniforms.uT.value = v; sky.uniforms.uSun.value.copy(SUN); sky.uniforms.uPx.value = (camera.fov * DEG) / H_PX;
  const u2 = sky2.uniforms;
  u2.uT.value = v; u2.uSun.value.copy(SUN); u2.uTop.value.copy(l.hi); u2.uHor.value.copy(l.lo);
  u2.uFlash.value = l.flash; u2.uBolt.value.set(l.boltAz, l.boltEl); u2.uBoltK.value = l.boltK;

  // ---------- things ----------
  glows.begin(camera);
  smoke.begin();
  fire.begin();
  streaks.begin();
  poseYou(you, s, sh);
  people.frame(v, s);
  traffic.frame(v, s, glows, smoke, fire);
  streetcar.frame(v, s);
  city.frame(v, s);
  STOP_MODS.forEach((m, i) => { if (m.late) m.late(i === k ? s : null, sh); });
  // the street lamps are on in the dark stops
  if (k === 0 || k === 1 || k === 3) for (const lp of LAMPS) {
    const d = lp.x < 0 ? 1 : -1, gy2 = groundY(lp.z), dd = Math.abs(lp.z - CAM0.z);
    if (lp.z > CAM0.z + 6 || lp.z < -112) continue;
    glows.add(lp.x + d * 2.4, gy2 + 9.1, lp.z, 2.6, 3.2, 2.5, 1.5);
    glows.add(lp.x + d * 2.4, gy2 + 8.9, lp.z, 9, 0.5, 0.38, 0.2);
  }
  smoke.end(); glows.end(); fire.end(); streaks.end();
  fire.mat.uniforms.uTime.value = v; fire.mat.uniforms.uOcc.value = 0.75; fire.mat.uniforms.uGain.value = 1.05;
  smoke.mat.uniforms.uTime.value = v;
  smoke.mat.uniforms.uLight.value.copy(l.smokeLight || tmpC.setRGB(1.5, 1.45, 1.4));
  smoke.mat.uniforms.uSun.value.copy(SUN);

  // ---------- post ----------
  bloom.strength = l.bloom + 0.3 * l.flash;
  finish.uniforms.uTime.value = v;
  finish.uniforms.uAb.value = l.ab;
  finish.uniforms.uBlur.value = window.__cover ? 0 : l.blur;
  finish.uniforms.uShim.value = l.shim;
  finish.uniforms.uHor.value = 0.5 - Math.tan(cam.pitch) / Math.tan(cam.fov * DEG / 2) * 0.5;
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uVig.value = 0.22;
  finish.uniforms.uFill.value = window.__cover ? 0 : l.fill;
  finish.uniforms.uFillCol.value.copy(l.fillCol);
  finish.uniforms.uRain.value = window.__cover ? 0 : (l.rain || 0);
  finish.uniforms.uFlashW.value = l.flash;
  finish.uniforms.uDim.value = l.dim;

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
  window.__dbg = { scene, camera, renderer, composer, sky, sky2, state, update, CU, GU, H, sh, comp: () => comp };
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
