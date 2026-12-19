// "What if you were 1 trillion times lighter?" — two scenes, one camera that never leaves you:
//   the street (0 .. 17.75 s, market.js): blown down a market street, floating up past the windows, off a TV aerial, the
//     town shrinking under you in the time-lapse;
//   the sky and space (17.75 s ..; high.js): above the clouds, the airliner, 30 miles, 60 miles, sunlight pushing you out
//     past the Space Station and the Moon.
// The change of scene sits inside the cloud (17.55-17.95). Post: bloom, a soft vignette, darkening behind the text, the
// white at the end; the last LOOP seconds replay the lead-in to frame 0 while the white clears.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky, skyColors } from './sky.js';
import { makeMarket, MU } from './market.js';
import { makeCrowd } from './crowd.js';
import { makePeople, poseCrowd } from './people.js';
import { makeFigure, FLAP, FILL, blend, alive } from './figure.js';
import { POSE, runPose } from './poses.js';
import { youStreet, friendAt, windowAt, gripAt, ankleHoldAt, youLag, quatUF } from './choreo.js';
import { gust, roofGust } from './wind.js';
import { makeDebris } from './debris.js';
import { streetCam } from './camera.js';
import { makeOverlay, SLIDE } from './overlay.js';
import { makePuffs } from './puffs.js';
import { makeHigh } from './high.js';
import { state, VIDEO_DURATION, LOOP, T_SWITCH, B, SCENE_SWITCH, altAt } from './timeline.js';
import { smooth, clamp, lerp, wobble } from './util.js';
import { W2, WINDOWS, SILL, AERIAL, SUN_EL, SUN_AZ, ROOF_Y, WIN_W } from './layout.js';

const W = 1080, H_PX = 1920, DEG = Math.PI / 180;
const params = new URLSearchParams(location.search);
const RENDER_MODE = params.has('render');
window.__cover = params.has('cover');

const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H_PX, false);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, W / H_PX, 0.08, 80000);
scene.add(camera);
const shadowy = (m) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; return m; };
const sky = makeSky();
sky.mesh.scale.setScalar(14);
scene.add(sky.mesh);
const market = makeMarket(scene, shadowy);

// ---- the crowd ----
const plist = makePeople();
const crowd = makeCrowd(scene, plist.length, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }), { castShadow: true });
plist.forEach((p) => crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves));

// ---- the jointed people: you, your friend, the people at the windows, three near you at the start ----
const you = makeFigure(scene, { top: 0xff7a1a, pants: 0x283246, skin: 0xd8a27c, hair: 0x2a1a10, windK: 1 });
const friend = makeFigure(scene, { top: 0x2f62c8, kind: 'shirt', pants: 0x2e2e34, skin: 0xb57a52, hair: 0x15100c, hairStyle: 'long', shoe: 0x22252a, stripe: 0xf2f2f2, windK: 0.7 });
const WIN_LOOK = {
  woman: { top: 0xd84a6a, kind: 'shirt', skin: 0xe6b490, hair: 0x7a4a22, hairStyle: 'long', shortSleeves: true },
  boy: { top: 0x3aa05a, kind: 'shirt', skin: 0xc78f66, hair: 0x221812, scale: 0.78, shortSleeves: true },
  man: { top: 0xf0f0ea, kind: 'shirt', skin: 0xd6a07a, hair: 0x3a2a1c, shortSleeves: false },
  gran: { top: 0x6a5a9a, kind: 'shirt', skin: 0xeec5a8, hair: 0xd6d2cc, hairStyle: 'bun' },
};
const winFigs = WINDOWS.map((w) => makeFigure(scene, { pants: 0x3a3a40, windK: 0.4, simpleHands: true, ...WIN_LOOK[w.who] }));
// (only their upper bodies show over the sills: their legs would poke out through the wall below)
winFigs.forEach((f) => f.legs.forEach((L) => { L.hip.visible = false; }));
const grabbers = [
  makeFigure(scene, { top: 0x2a2a30, kind: 'shirt', pants: 0x4a4f58, skin: 0x9a6440, hair: 0x111111, windK: 0.6, simpleHands: true }),
  makeFigure(scene, { top: 0xf2c84a, kind: 'shirt', pants: 0x34425e, skin: 0xf1c8a6, hair: 0x9a6a3a, hairStyle: 'long', shortSleeves: true, windK: 0.6, simpleHands: true }),
  makeFigure(scene, { top: 0xb03a3a, kind: 'hoodie', pants: 0x5a4a3a, skin: 0xe0ac86, hair: 0x6b4a2a, hairStyle: 'cap', windK: 0.6, simpleHands: true }),
];
// three more people right round the opening shot (no blocky crowd near the lens)
const BYST = [
  { x: 1.55, z: 2.6, yaw: -2.2, look: { top: 0x3e8a4e, kind: 'shirt', pants: 0x5a4a3a, skin: 0xc68a62, hair: 0x2e2018 }, act: 'back' },
  { x: 1.75, z: 4.3, yaw: -2.6, look: { top: 0xe46aa0, kind: 'shirt', pants: 0x23262e, skin: 0xf6d5bd, hair: 0x4a3020, hairStyle: 'long', shortSleeves: true }, act: 'point' },
  { x: -0.45, z: 5.2, yaw: 2.9, look: { top: 0x4bb3c8, kind: 'hoodie', pants: 0x34425e, skin: 0x6e4528, hair: 0x151515 }, act: 'shock' },
];
const byst = BYST.map((b) => makeFigure(scene, { windK: 0.6, simpleHands: true, ...b.look }));
// the sneaker your friend is left holding
const looseShoe = you.legs[0].shoe.clone(true);
looseShoe.visible = false;
scene.add(looseShoe);

const puffs = makePuffs(scene);
const debris = makeDebris(scene, plist);

// ---- light ----
const SUNDIR = (() => { const el = SUN_EL * DEG, az = SUN_AZ * DEG; return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); })();
const sunL = new THREE.DirectionalLight(0xfff1dc, 3.2);
sunL.castShadow = true;
sunL.shadow.mapSize.set(4096, 4096);
sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = 0.03;
scene.add(sunL, sunL.target);
const hemi = new THREE.HemisphereLight(0xb8d0ff, 0xa08a70, 1.35);
scene.add(hemi);
// a soft light from the camera side (the faces are toward the lens, the Sun behind them)
const fillL = new THREE.DirectionalLight(0xffe8d8, 0.9);
scene.add(fillL, fillL.target);

// ---- the sky / space scene ----
const high = await makeHigh(renderer, { you: null });

const overlay = makeOverlay();

// ---- post ----
const rt = new THREE.WebGLRenderTarget(W, H_PX, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(1);
composer.setSize(W, H_PX);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
composer.addPass(new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv);
    if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(clamp(c.rgb, 0.0, 24.0), 1.0); }`,
}));
const bloom = new UnrealBloomPass(new THREE.Vector2(W / 2, H_PX / 2), 0.22, 0.3, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.22 }, uTitle: { value: 0 }, uUp: { value: 0 }, uWhite: { value: 0 }, uCloud: { value: 0 }, uCloudC: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig; uniform float uTitle; uniform float uUp; uniform float uWhite; uniform float uCloud; uniform vec3 uCloudC;
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      col = mix(col, col * col * (3.0 - 2.0 * clamp(col, 0.0, 1.0)), 0.1);
      vec2 c = vUv - 0.5;
      col *= 1.0 - uVig * dot(c * vec2(1.0, 0.75), c * vec2(1.0, 0.75)) * 2.4;
      // darken softly behind the title (top) and the counter stack (it slides up with the title)
      col *= 1.0 - uTitle * 0.42 * exp(-pow((vUv.y - 0.86) / 0.08, 2.0));
      float cy = 0.69 + uUp * 0.172;
      col *= 1.0 - 0.36 * exp(-pow((vUv.y - cy) / 0.07, 2.0));
      col = mix(col, uCloudC, uCloud);
      col = mix(col, vec3(1.0, 0.99, 0.97), uWhite);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
composer.addPass(finish);

// ---------- update ----------
const tmpC = new THREE.Color();
const C = (a) => tmpC.setRGB(a[0], a[1], a[2]);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const YAXIS = V3(0, 1, 0);
const DBG_CAM = params.get('cam') ? params.get('cam').split(',').map(Number) : null;
function placeStanding(fig, x, z, yaw, P, ground = 0) {
  fig.setPose(P);
  fig.place(V3(x, 1, z), new THREE.Quaternion().setFromAxisAngle(YAXIS, yaw));
  fig.groundFix(ground);
}

function updateStreet(v, s) {
  // ---- you ----
  const Y = youStreet(v);
  you.setPose(Y.P);
  you.place(Y.pos, Y.q);
  if (Y.feet > 0.001) {
    const d = you.groundFix(0.0);
    you.root.position.y -= (1 - Y.feet) * d;
    you.root.updateMatrixWorld(true);
  }
  you.shoeOff(0, v >= B.shoeOff);
  you.root.visible = true;
  // ---- your friend ----
  const F = friendAt(v);
  placeStanding(friend, F.x, F.z, F.yaw, F.P);
  // both their hands round your left wrist (from the first lull until gust 3 tears you away)
  if (v >= B.friendGrab - 0.3 && v < B.tearLoose + 0.25) {
    const w = smooth(B.friendGrab - 0.3, B.friendGrab, v) * (1 - smooth(B.tearLoose, B.tearLoose + 0.25, v));
    const H = gripAt(v);
    you.armTo(1, H, { grip: 0.95, w });
    you.root.updateMatrixWorld(true);
    const wrist = V3(); you.arms[1].wr.getWorldPosition(wrist);
    const along = H.clone().sub(wrist).normalize();
    friend.armTo(0, wrist.clone().addScaledVector(along, 0.06).add(V3(0, 0.02, 0)), { grip: 0.95, w });
    friend.armTo(1, wrist.clone().addScaledVector(along, -0.05).add(V3(0, -0.02, 0)), { grip: 0.95, w });
  }
  // then both their hands round your right ankle
  if (v >= B.ankle - 0.3 && v < B.shoeOff + 0.05) {
    you.root.updateMatrixWorld(true);
    const a = you.footPoint(0, tmpV.set(0, 0, 0));
    const w = smooth(B.ankle - 0.3, B.ankle, v);
    friend.armTo(0, a.clone().add(V3(-0.04, -0.03, 0.03)), { grip: 0.95, w });
    friend.armTo(1, a.clone().add(V3(0.04, -0.1, -0.02)), { grip: 0.95, w });
  }
  // after the slip your friend holds up your sneaker
  looseShoe.visible = v >= B.shoeOff;
  if (looseShoe.visible) {
    const up = smooth(B.shoeOff, B.shoeOff + 0.6, v);
    const hp = ankleHoldAt(B.shoeOff).add(V3(-0.03, -0.1, 0.0)).lerp(V3(F.x + 0.12, 2.0 - 0.15 * up, F.z - 0.25), smooth(B.shoeOff, B.shoeOff + 0.5, v));
    friend.armTo(0, hp, { grip: 0.9 });
    friend.armTo(1, hp.clone().add(V3(0.15, -0.35 * up, 0.1)), { grip: 0.4, w: 1 - up * 0.7 });
    friend.root.updateMatrixWorld(true);
    friend.handPoint(0, looseShoe.position);
    looseShoe.position.y -= 0.02;
    looseShoe.rotation.set(-0.9 + 0.2 * Math.sin(v * 4), 0.4, 0.3);
  }
  // ---- the people at the windows: lean out, reach for you ----
  you.root.updateMatrixWorld(true);
  const myPel = Y.pos;
  winFigs.forEach((f, i) => {
    const { lean, w } = windowAt(i, v);
    const P = blend(POSE.stand, { ...POSE.leanOut, hipY: 0.9 }, lean);
    const yaw = -Math.PI / 2;
    f.setPose(alive({ ...P, mouth: 0.5 + 0.4 * lean, brow: lean, t: v }, v, 0.05, 1.4, i * 3.3));
    const sc = WIN_LOOK[w.who].scale ?? 1;
    // (the woman and the man shift across their window toward you when they grab)
    const toward = (w.who === 'man' ? 0.1 * smooth(B.win2 - 0.6, B.win2 - 0.1, v) : w.who === 'woman' ? 0.1 * smooth(B.win1 - 0.6, B.win1 - 0.1, v) : 0);
    f.place(V3(W2 + 0.55 - 0.38 * lean, SILL(w.f) - 0.12 + (1 - sc) * 0.55, w.z + toward), new THREE.Quaternion().setFromAxisAngle(YAXIS, yaw - 0.5 * toward));
    f.root.visible = v < 21.8;
    const target = myPel.clone().add(V3(0, 0.5, 0));
    const d = target.distanceTo(V3(W2, SILL(w.f) + 0.8, w.z));
    const reachK = lean * smooth(4.5, 2.0, d);
    if (reachK > 0.01) {
      f.root.updateMatrixWorld(true);
      const sh = V3(); f.arms[0].sh.getWorldPosition(sh);
      const dir = target.clone().sub(sh); const L = Math.min(dir.length(), 0.58 * sc);
      const T = sh.clone().addScaledVector(dir.normalize(), L);
      // (hands kept inside the window opening, out past the sill: an arm reaching sideways went through the shutter)
      const half = WIN_W / 2 - 0.13;
      const inOpening = (P) => { P.z = clamp(P.z, w.z - half, w.z + half); P.y = Math.max(P.y, SILL(w.f) + 0.14); P.x = Math.min(P.x, W2 - 0.05); return P; };
      const T2 = T.clone().add(V3(0.02, -0.12, T.z > w.z ? -0.24 : 0.24));
      f.armTo(0, inOpening(T), { grip: 0.3, w: reachK, pole: V3(0.2, -1, 0) });
      f.armTo(1, inOpening(T2), { grip: 0.3, w: reachK * 0.85, pole: V3(0.2, -1, 0) });
    }
  });
  // the woman catches your hand; the man grabs your hood
  if (v > B.win1 - 0.3 && v < B.win1Slip + 0.25) {
    const k = smooth(B.win1 - 0.3, B.win1, v) * (1 - smooth(B.win1Slip, B.win1Slip + 0.25, v));
    const M1 = V3(4.02, 5.75 + 0.3 * smooth(B.win1, B.win1Slip, v), -6.05);
    you.armTo(0, M1, { grip: 0.9, w: k });
    winFigs[0].armTo(0, M1.clone().add(V3(0.05, 0.02, 0.06)), { grip: 0.9, w: k, pole: V3(0.2, -1, 0) });
  }
  if (v > B.win2 - 0.3 && v < B.win2Slip + 0.25) {
    const k = smooth(B.win2 - 0.3, B.win2, v) * (1 - smooth(B.win2Slip, B.win2Slip + 0.25, v));
    you.root.updateMatrixWorld(true);
    const hood = V3(0, 0.56, -0.12).applyMatrix4(you.torso.matrixWorld);
    winFigs[2].armTo(0, hood, { grip: 0.95, w: k, pole: V3(0.2, -1, 0) });
  }
  // the aerial: the roof gust (seen coming across the tiles: the loose tile flips, the weathervane whips round) bends it over
  const rg = roofGust(v, -7.05, B);
  const bendK = smooth(0, 1, rg) * (1 - smooth(B.aerialSlip + 0.2, B.aerialSlip + 1.4, v) * 0.35);
  market.aerial.bend.rotation.set(-1.05 * bendK + 0.06 * Math.sin(v * 13) * rg, 0, 0.1 * bendK);
  if (v > B.aerial - 0.3 && v < B.aerialSlip + 0.25) {
    const k = smooth(B.aerial - 0.3, B.aerial, v) * (1 - smooth(B.aerialSlip, B.aerialSlip + 0.25, v));
    market.aerial.bend.updateMatrixWorld(true);
    const g1 = V3(0, 1.78, 0.05).applyMatrix4(market.aerial.bend.matrixWorld);
    const g2 = V3(0, 1.52, -0.05).applyMatrix4(market.aerial.bend.matrixWorld);
    you.armTo(0, g1, { grip: 1, w: k });
    you.armTo(1, g2, { grip: 1, w: k });
  }
  {
    // the weathervane spins up as the gust reaches it (4 m up-wind of the aerial), the tile lifts and tumbles
    const vg = roofGust(v, -3.0, B);
    const spin = (t) => (t > 0 ? (t < 0.6 ? t * t * 9 : 3.2 + (t - 0.6) * 13) : 0);
    const tv = v - (B.roofWind - (-3.0 + 7.05) / 7.5);
    market.vane.rotation.y = 0.4 + Math.sin(v * 0.7) * 0.1 + spin(tv) + 0.2 * vg * Math.sin(v * 21);
    const tt = v - (B.roofWind - (-4.4 + 7.05) / 7.5);
    const T0 = V3(5.4, ROOF_Y + 0.85, -4.4);
    if (tt < 0) { market.tile.position.copy(T0); market.tile.rotation.set(0.32, 0, 0); }
    else {
      const fly = tt < 0.25 ? tt * tt / 0.5 : tt - 0.125;
      market.tile.position.set(T0.x - 0.4 * fly, T0.y + Math.min(2.2, 2.6 * Math.sin(Math.min(tt, 1.4) * 1.6)) - (tt > 1.4 ? (tt - 1.4) * (tt - 1.4) * 5 : 0), T0.z - 8 * fly);
      market.tile.rotation.set(0.32 + tt * 9, tt * 4, tt * 7);
    }
  }
  // ---- three people right by you at the start: a man lunges and misses, a woman reaches, a man in a cap jumps aside ----
  {
    const g0 = grabbers[0];
    const lunge = smooth(0.35, B.grabMiss, v) * (1 - smooth(1.6, 2.3, v));
    placeStanding(g0, lerp(-1.05, -0.65, lunge), lerp(0.4, -0.2, lunge), Math.PI * 0.72, alive(blend(POSE.stand, { ...runPose0(), torso: [0.55, 0, 0], head: [-0.4, 0, 0], mouth: 0.9, brow: 1 }, lunge), v, 0.05, 1.5, 1));
    if (lunge > 0.02) { g0.armTo(0, V3(0.15, 0.6, -0.1), { grip: 0.2, w: lunge }); g0.armTo(1, V3(0.25, 0.8, 0.1), { grip: 0.2, w: lunge * 0.8 }); }
    const g1 = grabbers[1];
    const reachK = smooth(0.1, 0.6, v) * (1 - smooth(1.4, 2.0, v));
    placeStanding(g1, 1.95, -0.65, -Math.PI * 0.5, alive(blend(POSE.shock, { ...POSE.stand, torso: [0.35, 0, 0], head: [-0.2, 0, 0], mouth: 0.8, brow: 1 }, reachK), v, 0.05, 1.3, 2));
    if (reachK > 0.02) { g1.root.updateMatrixWorld(true); g1.armTo(0, Y.pos.clone().add(V3(0.6, 0.35, 0.2)), { grip: 0.3, w: reachK }); g1.armTo(1, Y.pos.clone().add(V3(0.6, 0.15, -0.15)), { grip: 0.3, w: reachK * 0.8 }); }
    const g2 = grabbers[2];
    const jump = smooth(2.7, 3.2, v);
    placeStanding(g2, lerp(1.0, 1.95, jump), -4.7, Math.PI * 1.1, alive(blend(POSE.stand, POSE.shock, jump), v, 0.06, 1.2, 3));
    for (const g of grabbers) g.root.visible = v < 9;
    BYST.forEach((b, i) => {
      const f = byst[i];
      const k = smooth(0.1 + i * 0.15, 0.6 + i * 0.15, v);
      const up = smooth(5.8, 6.8, v);
      let P = blend(POSE.stand, b.act === 'point' ? POSE.point : b.act === 'shock' ? POSE.shock : { ...POSE.stand, torso: [-0.2, 0, 0], shR: [-1.2, 0, -0.6], shL: [-1.2, 0, 0.6], elR: -1.6, elL: -1.6, mouth: 0.7, brow: 1 }, k);
      P = blend(P, { ...POSE.point, head: [-0.7, 0, 0] }, up * (i === 1 ? 1 : 0.6));
      // (in a gust: an arm up against it)
      const gw = smooth(0.4, 1.0, gust(b.z, v));
      if (gw > 0) P = blend(P, { ...P, shL: [-2.2, 0, 0.6], elL: -1.9 }, gw);
      const yaw = b.yaw + (Math.atan2(Y.pos.x - b.x, Y.pos.z - b.z) - b.yaw) * 0.7 * k;
      placeStanding(f, b.x - (b.act === 'back' ? 0.35 * k : 0), b.z, yaw, alive(P, v, 0.05, 1.3, 7 + i));
      f.root.visible = v < 9;
    });
  }
  // ---- the crowd, the leaves, dust and hats ----
  poseCrowd(crowd, plist, v, { x: Y.pos.x, y: Y.pos.y, z: Y.pos.z });
  debris.update(v, v < 21.8);
  MU.uGT.value = v; MU.uT.value = v;
  FLAP.uFT.value = v; FLAP.uFlap.value = 0.1 + 0.9 * Y.wind;
  return Y;
}
function runPose0() { return { hipR: [-0.8, 0, -0.05], kneeR: 0.6, hipL: [0.35, 0, 0.05], kneeL: 0.3, ankL: 0.3 }; }

function update(v, cover = -1) {
  const s = state(v);
  if (cover >= 0) s.title *= 1 - smooth(0.55, 1, cover);
  const inStreet = v < SCENE_SWITCH;
  let whiteK = Math.max(s.flash, cover >= 0 ? cover : 0);
  if (inStreet) {
    renderPass.scene = scene; renderPass.camera = camera;
    scene.visible = true;
    const Y = updateStreet(v, s);
    const cm = streetCam(v, Y.pos, youLag(v));
    if (DBG_CAM) { camera.position.set(DBG_CAM[0], DBG_CAM[1], DBG_CAM[2]); camera.lookAt(DBG_CAM[3], DBG_CAM[4], DBG_CAM[5]); camera.fov = DBG_CAM[6] || 60; }
    else {
      camera.position.copy(cm.pos);
      camera.lookAt(cm.look);
      camera.fov = cm.fov;
      const shake = (0.0015 + 0.004 * (v < 7 ? gust(camera.position.z, v) : 0) + 0.004 * roofGust(v, -7.05, B)) * camera.fov / 60;
      camera.rotation.x += wobble(v * 3.1, 3) * shake; camera.rotation.y += wobble(v * 2.7, 4) * shake;
    }
    camera.near = camera.position.y > 200 ? 2 : 0.08;
    camera.far = 80000;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    // ---- sky, light, haze ----
    const sc = skyColors(SUN_EL);
    const u = sky.uniforms;
    sky.mesh.position.copy(camera.position);
    u.uSun.value.copy(SUNDIR); u.uZen.value.copy(C(sc.zen)); u.uHor.value.copy(C(sc.hor)); u.uGlow.value.copy(C(sc.glow)); u.uSunCol.value.copy(C(sc.sun));
    u.uSunI.value = 1; u.uStars.value = 0; u.uT.value = v; u.uPx.value = (camera.fov * DEG) / H_PX; u.uCloud.value = 0.55; u.uCity.value = 0;
    const alt = camera.position.y;
    MU.uHaze.value.copy(C(sc.hor)).lerp(new THREE.Color(0.8, 0.86, 0.95), smooth(50, 1200, alt) * 0.5);
    MU.uHazeD.value = 1 / (1400 + 3.5 * alt);
    MU.uSkyRef.value.copy(C(sc.hor)).lerp(C(sc.zen), 0.3);
    const focus = Y.pos.clone(); focus.y = Math.min(focus.y, 20);
    const big = clamp(14 + alt * 1.4, 14, 900);
    sunL.shadow.camera.left = -big; sunL.shadow.camera.right = big; sunL.shadow.camera.top = big; sunL.shadow.camera.bottom = -big;
    sunL.shadow.camera.near = 1; sunL.shadow.camera.far = 600 + big * 2; sunL.shadow.camera.updateProjectionMatrix();
    sunL.position.copy(SUNDIR).multiplyScalar(300 + big).add(focus);
    sunL.target.position.copy(focus); sunL.target.updateMatrixWorld();
    sunL.color.copy(C(sc.sun)).lerp(new THREE.Color(1, 1, 1), 0.35);
    sunL.intensity = 3.1;
    hemi.color.copy(C(sc.zen)).multiplyScalar(2.0).lerp(new THREE.Color(0.75, 0.8, 0.95), 0.45);
    hemi.groundColor.setRGB(0.6, 0.52, 0.42);
    hemi.intensity = 1.35;
    fillL.position.copy(camera.position).sub(Y.pos).normalize().multiplyScalar(10).add(Y.pos);
    fillL.target.position.copy(Y.pos); fillL.target.updateMatrixWorld();
    fillL.intensity = 0.85;
    FILL.uFillCol.value.setRGB(0.05, 0.045, 0.04);
    FILL.uFillDir.value.copy(camera.position).sub(Y.pos).normalize();
    renderer.toneMappingExposure = 1.0;
    // the cloud you shoot up through
    puffs.update(v, camera, Y.pos);
    finish.uniforms.uCloud.value = puffs.white(v);
    bloom.strength = 0.2; bloom.radius = 0.32;
  } else {
    renderPass.scene = high.scene; renderPass.camera = high.camera;
    high.update(v, s);
    finish.uniforms.uCloud.value = puffs.white(v);
    bloom.strength = high.bloom ?? 0.3; bloom.radius = high.bloomR ?? 0.35;
    renderer.toneMappingExposure = high.exposure ?? 1.0;
  }
  // ---------- post ----------
  finish.uniforms.uWhite.value = window.__cover ? 0 : Math.max(whiteK * 0.0, 0);
  finish.uniforms.uTitle.value = window.__cover ? 1.1 : s.title;
  finish.uniforms.uUp.value = window.__cover ? 1 : 1 - s.title;
  s.flash = window.__cover ? 0 : whiteK;
  overlay(v, s);
  return s;
}

let comp = null;
function renderFrame(t) {
  const tail = t - (VIDEO_DURATION - LOOP);
  if (tail >= 0) update(t - VIDEO_DURATION, Math.pow(1 - clamp(tail / (LOOP * 0.85)), 2));
  else update(t);
  composer.render();
  if (comp) comp.paint();
}

async function boot() {
  await document.fonts.load('700 40px Cormorant');
  await document.fonts.load('600 40px Cormorant');
  await document.fonts.ready;
  if (!params.has('dom')) {
    const { makeCompositor } = await import('./compose.js');
    comp = await makeCompositor(renderer.domElement, stage);
  }
  for (const t of [44, 41, 38, 35, 31, 27, 24, 21, 19, 17.9, 17.5, 16.5, 15, 13, 11, 9, 7, 5, 3, 1.5, 0]) renderFrame(t);
  window.renderFrame = renderFrame;
  window.__comp = comp;
  window.__dbg = { scene, camera, renderer, composer, sky, state, update, you, friend, winFigs, grabbers, high, market, youStreet };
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
