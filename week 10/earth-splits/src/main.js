import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky } from './sky.js';
import { makeGround, GU } from './ground.js';
import { makeProps, NU, PU } from './props.js';
import { makeFar, FU, WU } from './far.js';
import { makeGap } from './gap.js';
import { makePeople } from './people.js';
import { makeTraffic } from './traffic.js';
import { makeDrops } from './drops.js';
import { makeGlows } from './glows.js';
import { makeSmoke } from './smoke.js';
import { makeFire } from './fire.js';
import { makeStreaks } from './streaks.js';
import { makeOverlay } from './overlay.js';
import { makeYou } from './you.js';
import { poseYou } from './youpose.js';
import { CAM0, EYE, groundY } from './layout.js';
import { state, VIDEO_DURATION, T_END, B, SLABS, CUT_Z, BOMBS, edgeSmooth } from './timeline.js';
import { smooth, wobble, clamp, DEG } from './util.js';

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
// (a plain depth buffer: the far half is never drawn further than 2.5 km off; see far.js)
const camera = new THREE.PerspectiveCamera(66, W / H_PX, 0.4, 12000);
camera.rotation.order = 'YXZ';
scene.add(camera);

// ---------- the world ----------
const dirAE = (az, el, out = new THREE.Vector3()) => out.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));
const plainMat = (color, rough = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });
const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
const ctx = { plainMat, glowMat, shadowy };
const sky = makeSky();
scene.add(sky.mesh);
const ground = makeGround(scene);
const props = makeProps(scene, ctx, ground);
const far = makeFar(scene, { plainMat, glowMat, shadowy: (m) => { m.frustumCulled = false; return m; } });
const people = makePeople(scene);
const traffic = makeTraffic(scene, ctx, ground);
const drops = makeDrops(scene, ground);
const you = makeYou(scene);
const glows = makeGlows(scene, 3000);
const smoke = makeSmoke(scene, 1600);
const fire = makeFire(scene, 400);
const streaks = makeStreaks(scene, 2400);
const gap = makeGap(scene, { glows, smoke, fire, streaks });

// ---------- the lights ----------
const sunL = new THREE.DirectionalLight(0xfff0d8, 2.9);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.04;
Object.assign(sunL.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 20, far: 500 });
scene.add(sunL, sunL.target);
const hemi = new THREE.HemisphereLight(0xa8c4ff, 0x9a8a78, 1.2);
scene.add(hemi);
// the gap's light, from ahead and below, and the flash of each landing
const gapL = new THREE.DirectionalLight(0xff8a3a, 0);
scene.add(gapL, gapL.target);
const flashL = new THREE.DirectionalLight(0xffd8a8, 0);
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
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.3, 0.45, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uAb: { value: 0 }, uBlur: { value: 0 }, uWhite: { value: 0 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uAb; uniform float uBlur; uniform float uWhite; uniform vec2 uCenter;
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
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
      col = mix(col, vec3(1.0, 0.985, 0.96), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera: your phone, held up over the crowd at the top of the steps, looking down the avenue ----------
const FOV = 66, PITCH = -6.0 * DEG;
function camAt(v, av) {
  const pos = new THREE.Vector3(CAM0.x, groundY(CAM0.z) + EYE, CAM0.z);
  let pitch = PITCH, yaw = 0, roll = 0;
  pos.x += wobble(av * 0.5, 2) * 0.02; pos.y += wobble(av * 0.7, 5) * 0.015;
  yaw += wobble(av * 0.45, 4) * 0.3 * DEG; pitch += wobble(av * 0.55, 3) * 0.25 * DEG;
  // the phone follows what happens: right to the stone block going over, up at the fire, left to the tower, level for the return
  yaw -= 5.0 * DEG * smooth(7.9, 8.7, v) * (1 - smooth(9.7, 10.6, v));
  pitch += 5.5 * DEG * smooth(9.0, 10.0, v) * (1 - smooth(11.2, 12.4, v));
  yaw += 7.5 * DEG * smooth(14.6, 15.6, v) * (1 - smooth(17.6, 18.6, v));
  pitch -= 1.2 * DEG * smooth(24, 28, v);
  // the slam: the phone comes down to eye level behind you, looking straight along the avenue as the other half comes in level
  { const e = smooth(43.2, 45.4, v); pos.y -= (EYE - 1.72) * e; pos.x += (-0.12 - CAM0.x) * e; pitch += (-1.5 * DEG - pitch) * e; }
  return { pos, yaw, pitch, roll, fov: FOV };
}

// ---------- the look ----------
const SUN = new THREE.Vector3(), lcen = new THREE.Vector3(0, 0, -12);
const SKY_HI = new THREE.Color(0.1, 0.27, 0.62), SKY_LO = new THREE.Color(0.62, 0.74, 0.9), HAZE = new THREE.Color(0.7, 0.78, 0.9);
function update(v, cover = -1) {
  const s = state(v);
  const av = s.av;
  const white = Math.max(s.white, cover);

  // ---------- the ground and what stands on it ----------
  ground.frame(av);
  // the shaking: each slab going, each landing, the wind buffeting the phone
  let shake = 0;
  for (const sl of ground.slabs) { const u = sl.u; if (sl.s.t < 1e8 && u > -0.4 && u < 2.4) shake = Math.max(shake, (u < 0 ? 0.35 * smooth(-0.4, 0, u) : Math.exp(-u / 0.9)) * clamp(26 / (CAM0.z - sl.s.z1 + 8), 0.25, 1)); }
  const pr = props.frame(v, s);
  const wind = pr.wind;

  // ---------- the camera ----------
  const cam = camAt(v, av);
  for (const b of BOMBS) { const u = av - b.t; if (u > 0 && u < 2) shake = Math.max(shake, Math.exp(-u / 0.35) * clamp(14 / Math.hypot(b.x, b.z - CAM0.z), 0.25, 1.4)); }
  shake += 0.05 * wind + 0.5 * smooth(T_END - 2.5, T_END, v);
  cam.pos.x += wobble(av * 31, 3) * shake * 0.1; cam.pos.y += wobble(av * 37, 6) * shake * 0.09;
  cam.pitch += wobble(av * 43, 3) * shake * 0.012; cam.yaw += wobble(av * 47, 4) * shake * 0.012; cam.roll += wobble(av * 29, 5) * shake * 0.012;
  camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, cam.roll); camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  glows.begin(camera);
  smoke.begin(); fire.begin(); streaks.begin();
  far.frame(v, s, camera, glows);
  gap.frame(v, s, camera, ground, wind);

  // ---------- the light ----------
  dirAE(158, 42, SUN);
  sunL.position.copy(SUN).multiplyScalar(300).add(lcen);
  sunL.target.position.copy(lcen); sunL.target.updateMatrixWorld();
  const glow = (0.25 * smooth(1.2, 3.5, v) + 0.75 * smooth(B.glow - 2, B.glow + 5, v)) * (1 - 0.75 * smooth(36, 44, v));
  const blade = v < 20 ? (s.bladeI || 0) : Math.min(s.bladeI || 0, 0.4) * 0.6;
  sunL.intensity = 2.9; hemi.intensity = 1.2;
  gapL.position.set(0, -0.25, -1).multiplyScalar(300).add(lcen); gapL.target.position.copy(lcen); gapL.target.updateMatrixWorld();
  gapL.intensity = 0.8 * glow + 0.7 * blade; gapL.color.setRGB(1.0, 0.5 + 0.2 * blade, 0.2 + 0.25 * blade);
  flashL.intensity = 0;
  if (s.bombFlash > 0 && s.bombDir) { flashL.position.copy(s.bombDir).multiplyScalar(200).add(lcen); flashL.target.position.copy(lcen); flashL.target.updateMatrixWorld(); flashL.intensity = 2.4 * s.bombFlash; }
  renderer.toneMappingExposure = 1.0;

  for (const U of [NU, FU]) { U.uSkyHi.value.copy(SKY_HI); U.uSkyLo.value.copy(SKY_LO); U.uSun.value.copy(SUN); U.uHaze.value.copy(HAZE); U.uHazeD.value = 16000; U.uTime.value = av; }
  NU.uGlow.value = 0.3 * glow + 0.12 * blade; FU.uGlow.value = 0;
  PU.uT.value = av; PU.uSkyHi.value.copy(SKY_HI); PU.uSkyLo.value.copy(SKY_LO); PU.uSun.value.copy(SUN); PU.uGlow.value = glow;
  GU.uTime.value = av; GU.uSun.value.copy(SUN); GU.uGlow.value = 0.5 * glow + 0.35 * blade; GU.uEdge.value = s.edge; GU.uRim.value = 1.6 * blade; GU.uAge.value = smooth(6, 34, v);
  { const u = av - B.pool; GU.uWet.value.set(-21.2, -13.2, 0, smooth(1.0, 3.6, u)); }
  // the far half's cut face: one picture whose size follows the gap; paler and bluer the further off it is
  {
    WU.uS.value = Math.max(5, 0.25 * s.lip);
    WU.uM.value = Math.max(1, Math.sqrt(Math.max(s.lip, 0) / 150));
    { const ez = edgeSmooth(v), eyeH = Math.max(0.6, camera.position.y - groundY(Math.max(ez, CUT_Z) + 0.01)), dE = Math.max(2, camera.position.z - ez);
      WU.uG.value = Math.max(4, (eyeH / dE) * s.lip); }
    WU.uHazeK.value = 0.1 * (1 - Math.exp(-s.lip / 260e3));
    WU.uGlow.value = 0.0;
    WU.uPour.value = smooth(0.0, 0.12, av) * (1 - smooth(1.2, 2.2, av));
    WU.uBlade.value = (v < 20 ? 1.5 : 0.25) * blade;
    WU.uSunK.value = Math.max(0, SUN.z);
    WU.uVeil.value = 0.0; FU.uVeil.value = 0.0;
    WU.uHaze.value.setRGB(0.62, 0.72, 0.9); WU.uHazeD.value = 520e3;
    FU.uHaze.value.setRGB(0.62, 0.72, 0.9); FU.uHazeD.value = 520e3;
  }
  gap.veilU.uSun.value.copy(SUN);

  // ---------- the sky ----------
  sky.mesh.position.copy(camera.position);
  sky.uniforms.uT.value = av; sky.uniforms.uSun.value.copy(SUN); sky.uniforms.uGlow.value = glow; sky.uniforms.uWind.value = wind;
  sky.uniforms.uHi.value.copy(SKY_HI); sky.uniforms.uLo.value.copy(SKY_LO);

  // ---------- things ----------
  poseYou(you, av);
  people.frame(av, s, wind);
  traffic.frame(av, s, glows, smoke, fire);
  drops.frame(av);
  smoke.end(); glows.end(); fire.end(); streaks.end();
  fire.mat.uniforms.uTime.value = av; fire.mat.uniforms.uOcc.value = 0.75; fire.mat.uniforms.uGain.value = 1.05;
  smoke.mat.uniforms.uTime.value = av; smoke.mat.uniforms.uLight.value.setRGB(1.5, 1.42, 1.34); smoke.mat.uniforms.uSun.value.copy(SUN);
  streaks.mat.uniforms.uTime.value = av;

  // ---------- post ----------
  bloom.strength = 0.22;
  finish.uniforms.uTime.value = av;
  finish.uniforms.uAb.value = 0.25 * Math.min(1, shake);
  finish.uniforms.uBlur.value = window.__cover ? 0 : 0.03 * smooth(T_END - 0.35, T_END, v);
  finish.uniforms.uWhite.value = window.__cover ? 0 : white;
  finish.uniforms.uVig.value = 0.22;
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
  for (const t of [44, 30, 20, 12, 6, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, GU, WU, FU, NU, ground, far, gap, SLABS, comp: () => comp };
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
