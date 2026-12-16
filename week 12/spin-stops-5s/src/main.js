// "What if Earth stopped spinning for 5 seconds?" One unbroken shot, 9x slow motion, that travels with you: low behind
// your left shoulder, looking east down the palm avenue at the tower 1.40 miles away.
// Render: the ground and everything fixed to it is one group slid past you by S(s). Pass 1 draws that world into a
// multisampled target with a depth texture; a motion blur smears each pixel along where it was half a frame earlier (the
// world slides toward you at your speed). Pass 2 draws everything that travels with you (people, cars, the bus, the
// train, debris, sparks, the plane) sharp on top, hidden where the world's depth is nearer (late.js). Then bloom, tone
// mapping, the finish pass (vignette, the white) and the text overlay.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky } from './sky.js';
import { makeGround, GU } from './ground.js';
import { makeCity, CU, hazed } from './city.js';
import { makeProps } from './props.js';
import { makeOverlay } from './overlay.js';
import { WD, LATE, ghost, lateObj } from './late.js';
import { state, VIDEO_DURATION, V_END, V_STOP, S, storyOf, rateAt, speed, B } from './timeline.js';
import { smooth, wobble, clamp, keys, lerp, DEG } from './util.js';

const W = 1080, H_PX = 1920;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');
const NO = (params.get('no') || '').split(',').filter(Boolean);

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H_PX, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.setClearColor(0x000000, 1);
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const NEAR = 0.3, FAR = 7000;
const camera = new THREE.PerspectiveCamera(58, W / H_PX, NEAR, FAR);
camera.rotation.order = 'YXZ';
scene.add(camera);

const plainMat = (color, rough = 0.9, extra = {}) => hazed(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }));
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: true });
const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };
const ctx = { plainMat, glowMat, shadowy };

// ---------- the world (layer 0): it slides past you ----------
const sky = makeSky();
scene.add(sky.mesh);
const world = new THREE.Group();
scene.add(world);
makeGround(world, ctx);
const city = makeCity(world);
makeProps(world, ctx);

// ---------- what travels with you (layer 1) ----------
const movers = [];
async function addMovers() {
  const mods = [['./people.js', 'makePeople'], ['./vehicles.js', 'makeVehicles'], ['./debris.js', 'makeDebris'], ['./end.js', 'makeEnd']];
  for (const [file, fn] of mods) {
    try {
      const m = await import(file);
      const mod = await m[fn](scene, ctx);
      for (const o of mod.objects || []) lateObj(o);
      movers.push(mod);
    } catch (e) {
      if (!String(e).includes('Failed to fetch') && !String(e).includes('Cannot find')) throw e;
    }
  }
}

// ---------- light: the Sun low behind you (west, a little north), 4 pm on the equator ----------
const SUN = new THREE.Vector3(-0.2, 0.52, 0.83).normalize();
const sunL = new THREE.DirectionalLight(0xfff0dc, 3.1);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0003; sunL.shadow.normalBias = 0.04;
Object.assign(sunL.shadow.camera, { left: -40, right: 40, top: 70, bottom: -70, near: 10, far: 700 });
scene.add(sunL, sunL.target);
const hemi = new THREE.HemisphereLight(0xa8c4ff, 0x9a8a78, 1.25);
scene.add(hemi);
for (const l of [sunL, hemi]) l.layers.enableAll();

const overlay = makeOverlay();

// ---------- pass 1 target: the world, multisampled, with its depth ----------
const sceneRT = new THREE.WebGLRenderTarget(W, H_PX, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, H_PX, THREE.FloatType) });
const rt = new THREE.WebGLRenderTarget(W, H_PX, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1);
composer.setSize(W, H_PX);
const blur = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, tCol: { value: null }, tDepth: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() },
    uPrevVP: { value: new THREE.Matrix4() }, uDS: { value: 0 }, uMax: { value: 0.2 }, uT: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tCol; uniform sampler2D tDepth; uniform mat4 uInvProj; uniform mat4 uCamW; uniform mat4 uPrevVP;
    uniform float uDS; uniform float uMax; uniform float uT;
    varying vec2 vUv;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      vec4 c0 = texture2D(tCol, vUv);
      float d = texture2D(tDepth, vUv).x;
      vec4 ndc = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
      vec4 vp = uInvProj * ndc; vp /= vp.w;
      vec2 prev;
      if (d > 0.99999) {
        vec3 dir = mat3(uCamW) * normalize(vp.xyz);
        vec4 pc = uPrevVP * vec4(dir, 0.0);
        prev = pc.xy / pc.w * 0.5 + 0.5;
      } else {
        vec3 wp = (uCamW * vec4(vp.xyz, 1.0)).xyz;
        vec4 pc = uPrevVP * vec4(wp - vec3(0.0, 0.0, uDS), 1.0);
        prev = pc.w > 0.01 ? pc.xy / pc.w * 0.5 + 0.5 : vUv + normalize(vUv - 0.5) * uMax;
      }
      vec2 m = prev - vUv;
      float L = length(m * vec2(${(W / H_PX).toFixed(4)}, 1.0));
      if (L > uMax) m *= uMax / L;
      vec3 c = vec3(0.0);
      float j = h(vUv * 1931.0 + fract(uT * 3.17));
      const int NS = 20;
      for (int i = 0; i < NS; i++) {
        float k = (float(i) + j) / float(NS) - 0.5;
        c += texture2D(tCol, clamp(vUv + m * k, vec2(0.0005), vec2(0.9995))).rgb;
      }
      c /= float(NS);
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      gl_FragColor = vec4(clamp(c, 0.0, 40.0), 1.0);
    }`,
});
blur.uniforms.tCol.value = sceneRT.texture;
blur.uniforms.tDepth.value = sceneRT.depthTexture;
composer.addPass(blur);
class MoverPass extends Pass {
  constructor() { super(); this.needsSwap = false; }
  render(r, writeBuffer, readBuffer) {
    const auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(readBuffer);
    r.clearDepth();
    camera.layers.set(1);
    r.shadowMap.autoUpdate = false;
    WD.uWD.value = sceneRT.depthTexture;
    sky.mesh.visible = false;
    r.render(scene, camera);
    sky.mesh.visible = true;
    WD.uWD.value = LATE.dummy;
    r.shadowMap.autoUpdate = true;
    camera.layers.set(0);
    r.autoClear = auto;
  }
}
composer.addPass(new MoverPass());
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.22, 0.3, 1.1);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uWhite: { value: 0 }, uAb: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uWhite; uniform float uAb;
    varying vec2 vUv;
    void main() {
      vec2 off = (vUv - 0.5) * uAb * 0.01;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.1);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- the camera: rides with you, low behind your left shoulder ----------
// keys [v, x, y, z (your frame), look x, look y, look z, fov]: standing at frame 0, dropping with you as you go down
// (0:00.6-0:03), then riding low over your back; it drifts closer to the road and a little left as the end nears.
const CAMK = [
  [0.0, 1.45, 1.8, 3.6, 1.2, 0.9, -60, 58],        // walking with you at normal speed
  [1.2, 1.45, 1.8, 3.6, 1.2, 0.9, -60, 58],        // the stop
  [3.5, 1.5, 1.68, 3.2, 1.3, 0.85, -60, 58],
  [9.0, 1.55, 1.46, 2.5, 1.5, 0.85, -60, 58],      // you are down: low over your back
  [11.0, 1.55, 1.46, 2.5, 1.5, 0.85, -60, 58],
  [12.0, 1.6, 1.48, 2.5, 15.0, 0.9, -60, 58],      // a look right: the stair tower takes the bus's front off
  [13.8, 1.6, 1.48, 2.5, 15.0, 0.9, -60, 58],
  [15.2, 1.55, 1.46, 2.5, 1.5, 0.9, -60, 58],
  [17.4, 1.55, 1.46, 2.5, 1.8, 1.4, -60, 58],
  [18.2, 1.6, 1.48, 2.5, 10.0, 3.0, -60, 58],      // a look right and up: the train through the terminus wall
  [21.0, 1.6, 1.48, 2.5, 10.0, 3.0, -60, 58],
  [22.4, 1.55, 1.46, 2.5, 1.4, 1.6, -60, 58],
  [23.6, 1.55, 1.46, 2.5, 7.0, 2.4, -60, 58],      // the train smashes into the road bridge ahead on the right
  [25.6, 1.55, 1.46, 2.5, 6.0, 2.2, -60, 58],
  [27.0, 1.55, 1.46, 2.5, 1.5, 1.6, -60, 58],
  [31.0, 1.55, 1.46, 2.5, 1.5, 1.8, -60, 58],
  [32.5, 1.5, 1.46, 2.5, 1.4, 2.2, -60, 59],
  [38, 1.45, 1.42, 2.4, 1.3, 4.0, -60, 62],
  [45, 1.4, 1.34, 2.3, 1.2, 6.5, -60, 66],
];
const ck = (v, j) => keys(CAMK.map((k) => [k[0], k[j]]), v);
const tgt = new THREE.Vector3();
function camPose(v, cam, shakeK = 1) {
  cam.position.set(ck(v, 1), ck(v, 2), ck(v, 3));
  tgt.set(ck(v, 4), ck(v, 5), ck(v, 6));
  cam.up.set(0, 1, 0);
  cam.lookAt(tgt);
  cam.fov = ck(v, 7);
  // walking: a gentle step bob; the stop: one hard jolt (the camera is thrown down and forward), then the ride
  if (v < V_STOP) { cam.position.y += 0.025 * Math.abs(Math.sin(v * Math.PI * 1.8)); cam.rotation.z += 0.004 * Math.sin(v * Math.PI * 1.8); }
  { const d = v - V_STOP; if (d >= 0) { const j = Math.exp(-d / 0.35); cam.rotation.x -= 0.06 * j * shakeK; cam.rotation.z += 0.035 * j * Math.sin(d * 9) * shakeK; cam.position.y -= 0.12 * j * shakeK; } }
  // a ride over rough asphalt: small, fast jolts plus a slow sway (rotation in the same YXZ order as the blur's camera)
  const sh = (v < V_STOP ? 0.0005 : 0.0022 + 0.002 * smooth(V_STOP, 4, v) + 0.0015 * smooth(20, 40, v)) * shakeK;
  cam.rotation.x += wobble(v * 9, 1) * sh + wobble(v * 0.5, 2) * 0.004;
  cam.rotation.y += wobble(v * 7, 3) * sh * 0.8 + wobble(v * 0.4, 4) * 0.004;
  cam.rotation.z += wobble(v * 6, 5) * sh * 0.7 + wobble(v * 0.3, 6) * 0.006;
  cam.position.y += wobble(v * 11, 7) * 0.008 * shakeK;
  return cam;
}
const prevCam = new THREE.PerspectiveCamera(58, W / H_PX, NEAR, FAR);
prevCam.rotation.order = 'YXZ';

// ---------- update ----------
const SHUT = 0.85;           // shutter: most of a frame (long streaks: it must feel like 1,000 mph)
function update(v) {
  const st = state(v);
  const s = st.s;
  const Ss = st.S;
  world.position.set(0, 0, Ss);
  CU.uTime.value = v;
  city.frame(s);
  // ---- the sky and its light (a clear tropical afternoon) ----
  const su = sky.uniforms;
  su.uSun.value.copy(SUN); su.uT.value = v * 0.0; su.uWind.value = 0;
  su.uHi.value.setRGB(0.07, 0.22, 0.6); su.uLo.value.setRGB(0.48, 0.64, 0.86);
  CU.uSun.value.copy(SUN); CU.uSkyHi.value.copy(su.uHi.value); CU.uSkyLo.value.copy(su.uLo.value); CU.uSunCol.value.setRGB(1.0, 0.9, 0.75);
  CU.uHaze.value.setRGB(0.6, 0.71, 0.86); CU.uHazeD.value = 6500;
  // the shadow camera sits over the stretch just ahead of you
  sunL.target.position.set(4, 0, -48);
  sunL.position.copy(sunL.target.position).addScaledVector(SUN, 350);
  sunL.target.updateMatrixWorld();
  // how far the ground moves in one frame (the paving's joints fade once they would step past each other)
  GU.uTravel.value = speed(s) * rateAt(v) / 60;
  // ---- what travels with you ----
  for (const m of movers) m.frame(v, s, Ss, { camera, world });
  // ---- the camera ----
  camPose(v, camera);
  camera.near = NEAR; camera.far = FAR;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  // where it was half a frame ago (for the motion blur): the world slid by dS since then
  const vp = v - SHUT / 60;
  camPose(vp, prevCam);
  prevCam.aspect = camera.aspect; prevCam.near = camera.near; prevCam.far = camera.far;
  prevCam.updateProjectionMatrix(); prevCam.updateMatrixWorld();
  prevCam.matrixWorldInverse.copy(prevCam.matrixWorld).invert();
  const Bu = blur.uniforms;
  Bu.uInvProj.value.copy(camera.projectionMatrixInverse);
  Bu.uCamW.value.copy(camera.matrixWorld);
  Bu.uPrevVP.value.multiplyMatrices(prevCam.projectionMatrix, prevCam.matrixWorldInverse);
  Bu.uDS.value = Ss - S(storyOf(vp));
  Bu.uT.value = v;
  // ---- exposure, bloom, finish ----
  renderer.toneMappingExposure = 1.0;
  bloom.strength = 0.2;
  const F = finish.uniforms;
  F.uTime.value = v;
  // the stop: one hard frame (a flash and a colour split), easing over the next few frames
  const hitK = v >= V_STOP ? Math.exp(-(v - V_STOP) / 0.06) : 0;
  F.uWhite.value = window.__cover ? 0 : Math.max(st.white, 0.45 * hitK);
  F.uAb.value = 0.12 + 1.6 * hitK;
  st.hide = smooth(0.4, 0.9, st.white);
  overlay(v, st);
  return st;
}

let comp = null;
function renderFrame(t) {
  update(Math.min(t, VIDEO_DURATION - 1 / 120));
  // pass 1: the world (the movers drawn invisibly, so they still cast their shadows)
  ghost(true);
  WD.uWD.value = LATE.dummy;
  camera.layers.set(0);
  renderer.setRenderTarget(sceneRT);
  renderer.clear();
  renderer.render(scene, camera);
  ghost(false);
  composer.render();
  if (comp) comp.paint();
}

async function boot() {
  await addMovers();
  await document.fonts.load('500 40px Cormorant');
  await document.fonts.load('italic 500 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.ready;
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 36, 26, 14, 7, 3, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, world, city, movers, CU };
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
