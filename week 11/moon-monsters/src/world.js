// The whole scene for one stop at one moment: setStop(i, v, camera) poses everything for stop i at video time v.
// Every stop starts from the same calm night with the full Moon (the white flash resets it), then the Moon flares into
// that stop's thing and the world ends its way (see timeline.js and sched.js for what and when).
import * as THREE from 'three';
import { makeSea } from './sea.js';
import { makeProps, liftPose } from './props.js';
import { makeCrowd } from './crowd.js';
import { makeFire } from './fire.js';
import { makeSmoke } from './smoke.js';
import { makeGlows } from './glows.js';
import { makeParts } from './parts.js';
import { makeSky } from './sky.js';
import { makeYou } from './you.js';
import { makeBH } from './bh.js';
import { makeBodies } from './bodies.js';
import { FX } from './fx.js';
import { PEOPLE, personPose } from './people.js';
import { CAM0, YOU, FACE_YAW, OBJ_DIR, TOWARD, WATER, STALL, STALLS, LAMPS, RAIL_X, CANOPIES, frameOf, bedDepth } from './layout.js';
import { STOPS, MOON_R, DRAW } from './timeline.js';
import * as S from './sched.js';
import { smooth, clamp, lerp, DEG } from './util.js';

const hash = (i, s) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
const OBJ = new THREE.Vector3(OBJ_DIR.x, OBJ_DIR.y, OBJ_DIR.z);
// the light from it falls from the same side but higher, so the tops are lit; a warm fill from behind-left (the fair)
const KEY_DIR = new THREE.Vector3(OBJ_DIR.x, 0.32, OBJ_DIR.z).normalize();
const FILL_DIR = new THREE.Vector3(-0.45, 0.75, 0.5).normalize();
const THETA_E = 0.012386 * DRAW;          // the black hole's Einstein ring (rad, drawn)
const SH = 0.4;                           // its dark middle, as a share of the ring (drawn: really ~1/30)
const C = (r, g, b) => new THREE.Color(r, g, b);
const NIGHT = { top: [0.003, 0.006, 0.02], low: [0.018, 0.026, 0.05], glow: [0.05, 0.035, 0.025] };

export function makeWorld(scene) {
  const key = new THREE.DirectionalLight(0xffffff, 0.3);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.04;
  Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 5, far: 400 });
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xffc890, 0.5);
  scene.add(fill, fill.target);
  const hemi = new THREE.HemisphereLight(0x223355, 0x1a1208, 1);
  scene.add(hemi);
  const sky = makeSky();
  scene.add(sky.mesh);
  sky.u.uObj.value.copy(OBJ);
  // the Milky Way's pole: its band runs through the Moon's spot, rising from lower left to upper right
  sky.u.uGP.value.crossVectors(OBJ, new THREE.Vector3(-0.55, 0.83, 0.1).normalize()).normalize();
  const sea = makeSea(scene);
  sea.u.uObj.value.copy(OBJ);
  const props = makeProps(scene);
  const crowd = makeCrowd(scene, PEOPLE.length, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
  PEOPLE.forEach((p, i) => crowd.color(i, ...p.col));
  const bodies = makeBodies(scene, PEOPLE.length, crowd.meshes[0].material);
  PEOPLE.forEach((p, i) => bodies.color(i, ...p.col));
  // the Sun's surface sweeping in along the pier: a huge wall of boiling fire facing you (only in the last stop)
  const wallU = { uT: { value: 0 }, uK: { value: 0 } };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).translate(0, 400, 0), new THREE.ShaderMaterial({
    uniforms: wallU, fog: false,
    vertexShader: `varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform float uK; varying vec3 vP;
      float h(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      float fb(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        // the pattern follows the direction you look (not the wall's own metres), so it keeps its detail as it reaches you
        vec3 dir = normalize(vP - cameraPosition);
        vec3 q = dir * 7.0 + vec3(0.0, -uT * 1.6, uT * 0.3);
        vec3 w = vec3(fb(q), fb(q + vec3(5.2, 1.3, 0.0)), 0.0);
        float f = fb(q * 1.3 + 2.5 * w) * 0.7 + fb(q * 3.1 + 1.5 * w + 9.0) * 0.3;
        vec3 c = mix(vec3(0.6, 0.08, 0.0), vec3(1.0, 0.38, 0.05), smoothstep(0.3, 0.5, f));
        c = mix(c, vec3(1.0, 0.8, 0.35), smoothstep(0.5, 0.64, f));
        c = mix(c, vec3(1.0, 0.98, 0.9), smoothstep(0.64, 0.76, f));
        gl_FragColor = vec4(c * 3.2 * uK, 1.0);
      }`,
  }));
  wall.frustumCulled = false; wall.visible = false;
  scene.add(wall);
  const fire = makeFire(scene, 900);
  fire.mat.uniforms.uOcc.value = 0.5;
  const smoke = makeSmoke(scene, 900);
  const glows = makeGlows(scene, 3200);
  const parts = makeParts(scene, 6000);
  const you = makeYou(scene);
  FX.uFxTop.value = 1.84;
  const bh = makeBH(scene);

  // ---- you ----
  const HOLD = {
    faceL: [[0.06, 1.71, 0.19], [0.62, 1.5, 0.05]],      // left forearm across your face
    faceR: [[-0.06, 1.62, 0.2], [-0.62, 1.4, 0.02]],
    shade: [[-0.03, 1.69, 0.17], [-0.62, 1.45, 0.02]],    // right hand flat over your eyes
    point: [[-0.12, 1.62, 0.62], [-0.5, 1.2, 0.2]],       // right arm out, pointing at it
    kneeR: [[-0.14, 0.62, 0.36], [-0.5, 1.0, 0.2]],       // hands braced on your knees
    kneeL: [[0.34, 0.62, 0.36], [0.7, 1.0, 0.2]],
    deckR: [[-0.2, 0.52, 0.62], [-0.5, 1.0, 0.2]],         // hands down on the deck
    deckL: [[0.4, 0.52, 0.62], [0.7, 1.0, 0.2]],
    downR: [[-0.24, 0.9, 0.06], [-0.4, 1.2, -0.25]],
    downL: [[0.24, 0.9, 0.06], [0.4, 1.2, -0.25]],
    upR: [[-0.3, 2.05, 0.3], [-0.6, 1.6, 0.0]],           // flung up (lifting away)
    upL: [[0.5, 2.05, 0.3], [0.8, 1.6, 0.0]],
  };
  const mixH = (a, b, k) => [a[0].map((x, j) => lerp(x, b[0][j], k)), a[1].map((x, j) => lerp(x, b[1][j], k))];
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  const youLocal = (x, y, z, out) => { you.root.updateMatrixWorld(true); return out.set(x, y, z).applyMatrix4(you.root.matrixWorld); };
  function youQ(k, tt) {
    const q = { head: [-0.32, 0.08], hunch: 0, sink: 0, lean: 0, roll: 0, twist: 0, R: HOLD.downR, L: HOLD.downL, curlR: 0.4, curlL: 0.4, lift: [0, 0] };
    // the calm night (and each stop's first moment): looking up at the Moon, pointing at it as it changes
    const pt = smooth(-0.35, 0.05, tt) * (1 - smooth(0.9, 1.3, tt));
    q.R = mixH(HOLD.downR, HOLD.point, pt); q.curlR = lerp(0.4, 0.75, pt);
    if (k === 'wd') {
      const fl = smooth(S.WD_FLINCH - 0.05, S.WD_FLINCH + 0.3, tt);
      q.L = mixH(HOLD.downL, HOLD.faceL, fl); q.R = mixH(q.R, HOLD.faceR, fl);
      q.head = [lerp(-0.32, 0.45, fl), lerp(0.08, -0.5, fl)]; q.twist = 0.25 * fl; q.hunch = 0.25 * fl;
      const sg = smooth(S.WD_SAG, S.WD_SAG + 1.4, tt);
      q.sink = 0.2 * sg; q.hunch += 0.15 * sg;
    } else if (k === 'ns' || k === 'mag') {
      // dropped to your knees (3x your weight): on your hands at the neutron star, kneeling up looking at the sky at the magnetar
      const T = k === 'ns' ? S.NS_DOWN : S.MAG_DOWN;
      const d = smooth(T, T + 0.22, tt);
      q.kneel = d; q.sink = 0.43 * d;
      const hands = k === 'ns' ? 1 : 0;
      q.hunch = (hands ? 0.95 : 0.15) * d;
      q.R = mixH(q.R, hands ? HOLD.deckR : HOLD.kneeR, d); q.L = mixH(HOLD.downL, hands ? HOLD.deckL : HOLD.kneeL, d); q.curlR = 0.3; q.curlL = 0.3;
      q.head = [lerp(-0.32, hands ? -0.95 : -0.55, d), 0.08];  // forcing your head up to look at it
      if (k === 'mag') q.head = [lerp(q.head[0], -0.9, smooth(0.9, 1.8, tt)), lerp(0.08, -0.15, smooth(1.0, 2.2, tt))];
      q.roll = 0.02 * Math.sin(tt * 23) * d;                  // shaking with the strain
    } else if (k === 'bh') {
      const d = smooth(S.BH_DOWN, S.BH_DOWN + 0.14, tt);
      q.kneel = d; q.sink = 0.5 * d; q.hunch = 1.15 * d;
      q.R = mixH(q.R, HOLD.deckR, d); q.L = mixH(HOLD.downL, HOLD.deckL, d);
      q.head = [lerp(-0.32, -0.75, d), 0.08];
      q.roll = 0.03 * Math.sin(tt * 29) * d;
      const up = smooth(S.BH_YOU, S.BH_YOU + 0.5, tt);
      if (up > 0) { q.R = mixH(q.R, HOLD.upR, up); q.L = mixH(q.L, HOLD.upL, up); q.sink = lerp(q.sink, 0.1, up); q.hunch = lerp(q.hunch, -0.1, up); q.lift = [0.25 * up, 0.12 * up]; }
    } else if (k === 'sun') {
      const fl = smooth(0.45, 0.8, tt);
      q.L = mixH(HOLD.downL, HOLD.faceL, fl); q.R = mixH(q.R, HOLD.faceR, fl);
      q.head = [lerp(-0.32, 0.35, fl), lerp(0.08, -0.4, fl)]; q.twist = 0.2 * fl; q.hunch = 0.2 * fl;
      const sg = smooth(0.9, 1.8, tt);
      q.sink = 0.3 * sg; q.hunch += 0.2 * sg;
    }
    return q;
  }
  function placeYou(k, tt) {
    you.root.position.set(YOU.x, YOU.y, YOU.z);
    you.root.rotation.set(0, FACE_YAW, 0);
    if (k === 'bh') {
      const lt = tt - S.BH_YOU;
      if (lt > 0) { const lp = liftPose(lt, 4.2, undefined, YOU.x, 0.5, YOU.z); you.root.position.x += lp.dx; you.root.position.y += lp.dy; you.root.position.z += lp.dz; you.root.rotation.set(lp.rx * 0.4, FACE_YAW + lp.ry * 0.5, lp.rz * 0.4); }
    }
    you.root.scale.setScalar(1);
    you.root.updateMatrixWorld(true);
    const q = youQ(k, tt);
    const W = (h) => [youLocal(h[0][0], h[0][1] - 0.95 * q.sink, h[0][2], new THREE.Vector3()), youLocal(h[1][0], h[1][1] - 0.95 * q.sink, h[1][2], new THREE.Vector3())];
    const pq = { head: q.head, hunch: q.hunch, sink: q.sink, lean: q.lean, roll: q.roll, twist: q.twist, curlR: q.curlR, curlL: q.curlL, lift: q.lift };
    if (q.R) { const [t, pole] = W(q.R); pq.holdR = t; pq.poleR = pole; }
    if (q.L) { const [t, pole] = W(q.L); pq.holdL = t; pq.poleL = pole; }
    you.pose(pq);
    // kneeling: the knees fold down onto the deck, the shins back along it
    if (q.kneel > 0) {
      const kk = q.kneel * (q.lift && q.lift[0] > 0 ? 0 : 1);
      for (const L of you.legs) { L.hip.rotation.x = lerp(L.hip.rotation.x, -0.1, kk); L.knee.rotation.x = lerp(L.knee.rotation.x, 1.56, kk); L.ankle.rotation.x = lerp(L.ankle.rotation.x, 0.75, kk); }
    }
    you.root.updateMatrixWorld(true);
    FX.uFrost.value = 0; FX.uDust.value = 0; FX.uScorch.value = 0; FX.uHeat.value = 0; FX.uBurn.value = 0;
  }

  // particles in a box ahead of the camera: f (forward), l (across, widening with f), y (up from the deck)
  const wrapTo = (x, a, b) => a + ((((x - a) % (b - a)) + (b - a)) % (b - a));
  function box(n, seed, tt, fMin, fMax, y0, y1, vf, vl, vy, cb) {
    for (let i = 0; i < n; i++) {
      const a = hash(i, seed), b = hash(i, seed + 1.7), c = hash(i, seed + 3.3), d = hash(i, seed + 5.1);
      const f = wrapTo(fMin + (fMax - fMin) * Math.pow(a, 1.4) + vf * tt * (0.8 + 0.4 * d), fMin, fMax);
      const hw = 0.6 + f * 0.33;
      const l = wrapTo((b * 2 - 1) * hw + vl * tt * (0.8 + 0.4 * d), -hw, hw);
      const y = wrapTo(y0 + c * (y1 - y0) + vy * tt * (0.85 + 0.3 * d), y0, y1);
      cb(CAM0.x + Math.sin(CAM0.yaw) * f + Math.cos(CAM0.yaw) * l, y, CAM0.z - Math.cos(CAM0.yaw) * f + Math.sin(CAM0.yaw) * l, i, f, d);
    }
  }

  return {
    sky, sea, props, crowd, you, fire, smoke, glows, parts, bh, key, fill, hemi,
    setStop(i, v, camera) {
      const st = STOPS[i], k = st.key, tt = v - st.flare;
      const fk = smooth(0, st.dur, tt);
      const out = { exp: 1.55, shake: 0, jolt: 0, drop: 0, rise: 0, veil: [1, 1, 1, 0], bloom: 0.35, ab: 0 };
      fire.begin(); smoke.begin(); glows.begin(); parts.begin();
      parts.mat.uniforms.uT.value = v;
      // ---- the night (every stop starts here) ----
      const s = sky.u;
      s.uT.value = v;
      s.uTop.value.setRGB(...NIGHT.top); s.uLow.value.setRGB(...NIGHT.low); s.uGlow.value.setRGB(...NIGHT.glow);
      s.uStars.value = 1; s.uMilky.value = 0.07;
      s.uMoonK.value = 1; s.uMoonR.value = MOON_R;
      s.uDiscK.value = 0; s.uGran.value = 0; s.uInside.value = 0; s.uLimb.value = 1;
      s.uPtK.value = 0; s.uGlareCol.value.setRGB(0.05, 0.055, 0.07); s.uGlareW.value = 1;
      s.uDay.value = 0; s.uTwi.value = 0; s.uAur.value = 0; s.uAurI.value = 0; s.uAurGlow.value = 0;
      s.uLens.value = 0; s.uShadow.value = 0; s.uBurst.value = 0; s.uHeat.value = 0;
      s.uPx.value = (2 * Math.tan((camera.fov * DEG) / 2)) / 1920;
      // light: the Moon's (faint, cool, from ahead), the fair's warm fill, a dim sky
      key.color.setRGB(0.75, 0.82, 1.0); key.intensity = 0.35;
      fill.color.setRGB(1.0, 0.78, 0.55); fill.intensity = 0.55;
      hemi.color.setRGB(0.13, 0.17, 0.3); hemi.groundColor.setRGB(0.1, 0.07, 0.04); hemi.intensity = 1.0;
      const look = v1.set(CAM0.x, 0, CAM0.z - 20);
      key.target.position.copy(look); key.position.copy(look).addScaledVector(KEY_DIR, 200);
      fill.target.position.copy(look); fill.position.copy(look).addScaledVector(FILL_DIR, 200);
      scene.fog.color.setRGB(0.02, 0.025, 0.045); scene.fog.density = 0.00012;
      // the sea
      const su = sea.u;
      su.uTime.value = v; su.uDrain.value = 0; su.uHill.value = 0; su.uBoil.value = 0; su.uPx.value = s.uPx.value;
      su.uObjCol.value.setRGB(0.85, 0.88, 0.95); su.uGlint.value = 1.0; su.uObjR.value = MOON_R;
      su.uSkyHi.value.setRGB(0.006, 0.01, 0.03); su.uSkyLo.value.setRGB(0.03, 0.035, 0.06);
      su.uAmb.value.setRGB(0.1, 0.12, 0.18); su.uFogC.value.copy(scene.fog.color); su.uFogD.value = 0.00008; su.uLights.value.setRGB(1.0, 0.6, 0.25);
      sea.bu.uKey.value.setRGB(0.1, 0.1, 0.12); sea.bu.uKeyDir.value.copy(KEY_DIR);
      // what the props are asked to do (night: lights on, nothing burning, nothing moving)
      const P = { key: k, tt, v, lightAt: () => 1, awnBurn: null, umbBurn: null, roll: null, crack: 0, crackW: 0, lift: null, seaLevel: null, boatDrift: null };
      let bhOn = false;
      wall.visible = false;
      placeYou(k, tt);
      const flareBurst = (col, peak = 0.3, w = 0.18, amp = 1.0) => {
        const b = Math.exp(-Math.pow((fk - peak) / w, 2));
        s.uBurst.value = amp * b * smooth(-0.01, 0.05, tt); s.uBurstCol.value.setRGB(...col); s.uBurstR.value = 0.01 + 0.12 * fk;
        return b;
      };

      // ============================================================ the stops
      if (k === 'wd') {
        // the Moon swells into a blue-white disc 5x its width; night turns to a blinding day by 0:02
        const g = smooth(0, 1, fk);
        s.uMoonK.value = 1 - smooth(0.0, 0.3, fk);
        s.uDiscK.value = smooth(0.0, 0.25, fk); s.uDiscR.value = MOON_R * lerp(1.0, 5.0, Math.pow(g, 0.8)); s.uLimb.value = 0.5;
        const d = smooth(S.WD_DAY0, S.WD_DAY1, tt);
        const I = lerp(2.2, 6.0, d);
        s.uDiscCol.value.setRGB(0.86 * I, 0.93 * I, 1.0 * I);
        flareBurst([0.8, 0.9, 1.0], 0.1, 0.12, 0.8);
        s.uTwi.value = 0.9 * smooth(0.05, 0.5, fk) * (1 - d); s.uTwiCol.value.setRGB(0.03, 0.06, 0.17);
        // the glare stays tight round the disc (it must not wash over the crowd)
        s.uGlareCol.value.setRGB(0.55, 0.65, 0.85).multiplyScalar(lerp(0.3, 0.9, d) * s.uDiscK.value); s.uGlareW.value = 1.1;
        s.uDay.value = d; s.uDayTop.value.setRGB(0.3, 0.52, 1.0).multiplyScalar(1.15); s.uDayLow.value.setRGB(0.72, 0.84, 1.0).multiplyScalar(1.3);
        key.color.setRGB(0.9, 0.95, 1.0); key.intensity = lerp(0.35, 7.0, smooth(0.0, 1.2, fk) * (0.3 + 0.7 * d));
        hemi.color.setRGB(0.55, 0.7, 1.0); hemi.groundColor.setRGB(0.35, 0.3, 0.25); hemi.intensity = lerp(1.0, 2.0, d);
        fill.intensity = 0.55 + 0.9 * d; fill.color.setRGB(0.85, 0.9, 1.0);
        // the exposure falls as fast as the light rises, so the frame never goes white
        out.exp = 1.55 / (1 + 2.3 * d);
        out.bloom = 0.32;
        scene.fog.color.setRGB(0.45, 0.55, 0.75); scene.fog.density = 0.00012 + 0.00006 * d;
        su.uObjCol.value.setRGB(0.9, 0.95, 1.0).multiplyScalar(lerp(1, 5, d)); su.uObjR.value = s.uDiscR.value; su.uGlint.value = 1.1;
        su.uSkyHi.value.setRGB(0.3, 0.45, 0.8).multiplyScalar(d).addScalar(0.006); su.uSkyLo.value.setRGB(0.7, 0.78, 0.92).multiplyScalar(d).addScalar(0.03);
        su.uAmb.value.setRGB(0.1, 0.12, 0.18).lerp(C(0.8, 0.9, 1.1), d); su.uFogC.value.copy(scene.fog.color); su.uLights.value.setRGB(1, 0.6, 0.25).multiplyScalar(1 - d);
        sea.bu.uKey.value.setRGB(1.5, 1.6, 1.8).multiplyScalar(d);
        su.uDrain.value = S.wdDrain(tt);
        P.roll = (c) => { const t = tt - S.WD_ROLL - c.seed * 0.4; return t > 0 ? 0.5 * 1.6 * t * t : 0; };
        P.seaLevel = () => -su.uDrain.value;
        // 110x the Sun's heat: the canopies beside you go up first, then the awnings all along the stalls, the umbrellas
        // and the carts' tops, then the wooden stall fronts themselves
        P.canBurn = (c) => { const t0 = S.WD_CAN[CANOPIES.indexOf(c)]; return smooth(t0, t0 + 2.6, tt); };
        P.awnBurn = (st) => { const t0 = S.WD_FIRE + 0.035 * st.f + 0.5 * st.seed; return smooth(t0, t0 + 2.4, tt); };
        P.stallFire = (st) => { const t0 = S.WD_STALL + 0.02 * st.f + 0.6 * st.seed; return smooth(t0, t0 + 2.0, tt); };
        P.umbBurn = (t) => smooth(S.WD_FIRE - 0.4 + t.seed, S.WD_FIRE + 1.8 + t.seed, tt);
        // smoke off the canvas before the flames, the heat in the air
        const sm = smooth(S.WD_SMOKE, S.WD_SMOKE + 0.8, tt) * (1 - smooth(S.WD_CAN[0] + 1, S.WD_CAN[0] + 2, tt));
        if (sm > 0) for (const c of CANOPIES) for (let j = 0; j < 5; j++) {
          const ph = (tt * 0.6 + hash(j, c.x)) % 1;
          smoke.puff(c.x + (hash(j, c.z) - 0.5) * 2.4, c.h + 0.6 + 2 * ph, c.z + (hash(j + 9, c.z) - 0.5) * 2.4, 0.3 + 0.7 * ph, 0.3 * sm * Math.sin(Math.PI * ph), 0.85, 0, hash(j, 1));
        }
        s.uHeat.value = 0.2 * smooth(S.WD_FIRE, S.WD_FIRE + 3, tt);
        out.shake = 0.06 + 0.12 * smooth(S.WD_SAG, S.WD_SAG + 0.5, tt) + 0.1 * smooth(S.WD_STALL, S.WD_STALL + 1, tt);
        out.jolt = 0.5 * Math.exp(-Math.abs(tt - 0.45) / 0.12) * smooth(0.2, 0.45, tt) + 0.3 * Math.exp(-Math.abs(tt - S.WD_CAN[0] - 0.1) / 0.12) * smooth(S.WD_CAN[0] - 0.1, S.WD_CAN[0] + 0.05, tt);
        out.drop = 0.1 * smooth(S.WD_SAG, S.WD_SAG + 1.4, tt);
      } else if (k === 'ns' || k === 'mag') {
        const ns = k === 'ns';
        s.uMoonK.value = 1 - smooth(0.0, 0.5, fk);
        s.uMoonR.value = MOON_R * lerp(1, 0.05, smooth(0.1, 0.7, fk));
        const b = flareBurst(ns ? [0.85, 0.92, 1.0] : [0.85, 0.7, 1.0], 0.45, 0.25);
        const pk = smooth(0.35, 0.8, fk);
        s.uPtK.value = pk; s.uPtCol.value.setRGB(...(ns ? [1.0, 1.0, 1.0] : [0.85, 0.78, 1.0])).multiplyScalar(ns ? 2.4 : 3.2); s.uPtCore.value = 2.4; s.uSpike.value = 1.0;
        s.uGlareCol.value.setRGB(...(ns ? [0.25, 0.32, 0.5] : [0.35, 0.25, 0.55])).multiplyScalar(pk * 1.4); s.uGlareW.value = 0.8;
        s.uTwi.value = pk * (ns ? 1.0 : 0.6); s.uTwiCol.value.setRGB(...(ns ? [0.018, 0.045, 0.16] : [0.03, 0.02, 0.09]));
        s.uStars.value = 1 - 0.6 * pk;
        key.color.setRGB(...(ns ? [0.85, 0.9, 1.0] : [0.8, 0.72, 1.0])); key.intensity = lerp(0.35, ns ? 1.8 : 1.4, pk);
        hemi.color.setRGB(0.12, 0.2, 0.45); hemi.intensity = 1.0 + 0.5 * pk;
        out.exp = 1.45 * (1 + 0.9 * b);
        su.uObjCol.value.setRGB(1, 1, 1).multiplyScalar(2.5 * pk); su.uObjR.value = 0.002; su.uGlint.value = 1.5;
        su.uSkyHi.value.setRGB(0.02, 0.05, 0.16).multiplyScalar(pk).addScalar(0.006); su.uSkyLo.value.setRGB(0.04, 0.08, 0.2).multiplyScalar(pk).addScalar(0.03);
        // 3x your weight: everyone drops where they stand, you too (the camera jolts)
        const T = ns ? S.NS_DOWN : S.MAG_DOWN;
        const dn = smooth(T, T + 0.25, tt);
        out.drop = 0.1 * dn;
        out.jolt = 0.9 * Math.exp(-Math.abs(tt - T - 0.12) / 0.12) * smooth(T - 0.05, T + 0.1, tt) + 0.35 * b;
        out.shake = 0.08 + 0.12 * dn;
        P.roll = (c) => { const t = tt - (ns ? S.NS_ROLL : S.MAG_DOWN + 0.2) - c.seed * 0.3; return t > 0 ? 0.5 * 2.4 * t * t : 0; };
        P.boatDrift = (bt) => { const t = tt - 0.8; return t > 0 ? 0.5 * 1.2 * t * t : 0; };
        if (ns) {
          // things give under 3x their weight: umbrellas fold, the bulb strings sag and two lengths snap, the canopies
          // buckle, the stalls' awnings tear down one after another
          P.umbFold = smooth(S.NS_UMB, S.NS_UMB + 0.35, tt);
          P.sag = smooth(S.NS_UMB, S.NS_UMB + 0.5, tt);
          P.snap = (kk) => (kk === 1 ? smooth(S.NS_SNAP, S.NS_SNAP + 0.6, tt) : kk === 3 ? smooth(S.NS_SNAP + 0.9, S.NS_SNAP + 1.5, tt) : 0);
          P.canBuckle = (c) => { const t0 = S.NS_SNAP + 0.25 + 0.5 * CANOPIES.indexOf(c); return smooth(t0, t0 + 0.4, tt); };
          P.awnDroop = (st) => { const t0 = S.NS_AWN + 0.02 * st.f + 0.4 * st.seed; return smooth(t0, t0 + 0.45, tt); };
          // the sea runs out from the bay and piles up toward it (time-lapse after 2.6 s); the deck splits
          su.uDrain.value = S.nsDrain(tt); su.uHill.value = S.nsHill(tt); su.uHillD.value = 9000; su.uHillW.value = 0.3; su.uFogD.value = 0.00003;
          P.hill = { k: su.uHill.value, D: 9000, W: 0.3 };
          P.seaLevel = () => -su.uDrain.value;
          P.crack = smooth(S.NS_CRACK0, S.NS_CRACK1, tt); P.crackW = 0.08 + 0.4 * smooth(S.NS_CRACK0 + 0.4, S.NS_CRACK1 + 0.6, tt);
          out.jolt += 0.5 * Math.exp(-Math.abs(tt - S.NS_CRACK0 - 0.15) / 0.15) * smooth(S.NS_CRACK0 - 0.1, S.NS_CRACK0 + 0.1, tt) + 0.3 * Math.exp(-Math.abs(tt - S.NS_SNAP - 0.1) / 0.12) * smooth(S.NS_SNAP - 0.1, S.NS_SNAP + 0.05, tt);
          out.shake += 0.25 * smooth(S.NS_CRACK0, S.NS_CRACK0 + 0.6, tt);
          if (P.crack > 0) for (const c of props.CRACKS) for (let j = 0; j < 14; j++) {
            const u2 = hash(j, c.seed) * P.crack, pt = c.pts[Math.floor(u2 * (c.pts.length - 1))];
            const ph = (tt * 1.3 + hash(j, c.seed + 2)) % 1;
            smoke.puff(pt[0], 0.2 + ph * 1.6, pt[1], 0.3 + 0.9 * ph, 0.22 * Math.sin(Math.PI * ph), 0.5, 0, hash(j, 3));
          }
        } else {
          su.uDrain.value = S.magDrain(tt);
          // the aurora spreads over the whole sky in seconds; arcs crackle along the wires; then the power dies from the
          // far end of the pier to you: bulbs pop one after another, the wheel goes dark and stops, the box beside you blows
          const a = smooth(S.MAG_AUR0, S.MAG_AUR1, tt);
          s.uAur.value = 0.05 + 3.3 * a; s.uAurI.value = 1.6 * smooth(S.MAG_AUR0, S.MAG_AUR0 + 0.6, tt);
          const gl = smooth(S.MAG_GLOW0, S.MAG_GLOW1, tt);
          s.uAurGlow.value = 0.08 * a + 1.3 * Math.pow(gl, 1.5);
          s.uAurI.value *= 1 + 1.2 * gl;
          hemi.color.setRGB(0.15, 0.5, 0.3).lerp(C(0.45, 0.8, 0.55), gl); hemi.intensity = 1.0 + 1.8 * a + 1.8 * gl;
          su.uSkyHi.value.setRGB(0.05, 0.3, 0.15).multiplyScalar(a + 1.5 * gl).addScalar(0.006); su.uSkyLo.value.setRGB(0.1, 0.35, 0.2).multiplyScalar(a + 1.5 * gl).addScalar(0.03);
          out.exp *= 1 / (1 + 0.6 * gl);
          P.pop = (f) => S.magCut(f + 6 * hash(Math.round(f), 3));
          P.lightAt = (f) => (tt < S.magCut(f) ? 1 : 0);
          P.townK = 1 - smooth(S.MAG_CUT0 - 0.3, S.MAG_CUT0, tt);
          const stopT = S.magCut(130);
          P.wheelSpin = v * 0.05 - (tt > stopT ? 0.05 * (tt - stopT) - 0.05 * Math.min(tt - stopT, 1.6) * Math.min(tt - stopT, 1.6) / 3.2 : 0);
          P.trafo = { arc: smooth(S.MAG_ARC, S.MAG_ARC + 0.6, tt), blow: tt - S.MAG_BOX };
          // the same 3x weight as the neutron star: umbrellas fold, the bulb strings sag, the canopies buckle
          P.umbFold = smooth(S.MAG_DOWN + 0.25, S.MAG_DOWN + 0.6, tt); P.sag = P.umbFold;
          P.canBuckle = (c) => { const t0 = S.MAG_DOWN + 0.9 + 0.4 * CANOPIES.indexOf(c); return smooth(t0, t0 + 0.4, tt); };
          // arcs running along the bulb string by the rail, before it dies
          const arcK = smooth(S.MAG_ARC, S.MAG_ARC + 0.8, tt);
          if (arcK > 0) for (let j = 0; j < 10; j++) {
            const zz = -(6 + ((v * 23 + j * 17) % 60)), on = hash(j, Math.floor(v * 15)) > 0.55;
            if (!on || tt > S.magCut(-zz)) continue;
            glows.add(RAIL_X - 0.15, 3.0, zz, 0.9, 3 * arcK, 4 * arcK, 7 * arcK);
          }
          out.jolt += 0.6 * Math.exp(-Math.abs(tt - S.MAG_BOX - 0.05) / 0.12) * smooth(S.MAG_BOX - 0.05, S.MAG_BOX + 0.03, tt);
          out.shake += 0.2 * smooth(S.MAG_BOX, S.MAG_BOX + 0.3, tt);
          // the box's flash lights everything blue-white for a moment
          const fl = tt > S.MAG_BOX ? Math.exp(-(tt - S.MAG_BOX) / 0.15) : 0;
          out.exp *= 1 + 0.2 * fl;
        }
      } else if (k === 'bh') {
        bhOn = true;
        s.uMoonK.value = 1 - smooth(0.0, 0.5, fk); s.uMoonR.value = MOON_R * lerp(1, 0.2, smooth(0.0, 0.6, fk));
        const b = flareBurst([0.9, 0.85, 1.0], 0.4, 0.22);
        const lk = smooth(0.3, 0.8, fk);
        s.uLens.value = THETA_E * lk; s.uShadow.value = SH * THETA_E * lk * 0.98;
        s.uMilky.value = 0.22; s.uStars.value = 1.25;
        const air = smooth(S.BH_AIR0, S.BH_AIR1, tt), sea2 = smooth(S.BH_SEA0, S.BH_SEA1, tt);
        const diskK = 0.25 * smooth(S.BH_AIR0 + 0.8, S.BH_AIR1, tt) + 1.3 * smooth(S.BH_SEA0, S.BH_SEA1, tt) + 1.2 * smooth(S.BH_GROUND, S.BH_GROUND + 2.5, tt);
        bh.frame(v, { on: lk > 0.01, shadowR: SH * THETA_E * lk, diskK, haloK: 0.15 * lk + 0.6 * diskK, airK: 1.2 * smooth(S.BH_AIR0, S.BH_AIR0 + 0.6, tt), airLen: air, seaK: 1.8 * smooth(S.BH_SEA0, S.BH_SEA0 + 0.6, tt), seaLen: sea2 }, camera.position);
        const L = diskK;
        key.color.setRGB(0.75, 0.82, 1.0); key.intensity = 0.3 + 1.6 * L;
        hemi.color.setRGB(0.12, 0.15, 0.35); hemi.intensity = 1.0 + 0.6 * L;
        s.uGlareCol.value.setRGB(0.25, 0.3, 0.55).multiplyScalar(0.06 * L); s.uGlareW.value = 1.2;
        su.uObjCol.value.setRGB(0.6, 0.7, 1.0).multiplyScalar(0.3 + 2.5 * L); su.uObjR.value = 0.03; su.uGlint.value = 1.2;
        out.exp = 1.5 * (1 + 0.8 * b) / (1 + 0.35 * L);
        out.bloom = 0.12 + 0.6 * b;
        // 16x your weight: everyone slammed flat, then everything is crushed: umbrellas, canopies, carts at once; the
        // lamp posts bend over; the stalls cave in, near ones first; the big wheel folds and comes down
        const dn = smooth(S.BH_DOWN, S.BH_DOWN + 0.14, tt);
        out.drop = 0.2 * dn;
        P.crush = (f) => (f < 0 ? 0 : S.crushAt(tt, f, S.BH_STALLS, 1.6, 0.4));
        const small = smooth(S.BH_CRUSH, S.BH_CRUSH + 0.25, tt);
        P.umbFold = small; P.canBuckle = () => small;
        P.lampBend = (l) => S.crushAt(tt, l.f, S.BH_LAMPS, 1.6, 0.6);
        P.wheelFold = smooth(S.BH_WHEEL, S.BH_WHEEL + 1.8, tt);
        P.sag = small; P.snap = (kk) => S.crushAt(tt, LAMPS[kk].f, S.BH_LAMPS + 0.2, 1.6, 0.5);
        out.jolt = 1.1 * Math.exp(-Math.abs(tt - S.BH_DOWN - 0.08) / 0.1) * smooth(S.BH_DOWN - 0.05, S.BH_DOWN + 0.08, tt) + 0.35 * b
          + 0.35 * Math.exp(-Math.abs(tt - S.BH_STALLS - 0.2) / 0.15) * smooth(S.BH_STALLS, S.BH_STALLS + 0.15, tt)
          + 0.4 * Math.exp(-Math.abs(tt - S.BH_WHEEL - 1.2) / 0.2) * smooth(S.BH_WHEEL + 0.9, S.BH_WHEEL + 1.2, tt);
        out.shake = 0.1 + 0.15 * dn + 0.15 * smooth(S.BH_STALLS, S.BH_STALLS + 1, tt) + 0.2 * smooth(S.BH_GROUND - 0.5, S.BH_GROUND + 1, tt);
        // dust where things cave in
        for (const st of STALLS) {
          const cr = S.crushAt(tt, st.f, S.BH_STALLS, 1.6, 0.4);
          if (cr <= 0.02 || cr >= 0.999 || st.f > 90) continue;
          const ph = cr;
          smoke.puff(STALL.front - 1.5, 0.6 + ph, st.z, 1.4 + 1.6 * ph, 0.35 * Math.sin(Math.PI * ph), 0.5, 0, st.seed);
        }
        const wk = smooth(S.BH_WIND, S.BH_WIND + 0.8, tt) * (1 - 0.6 * smooth(S.BH_GROUND + 2, S.BH_GROUND + 3.5, tt));
        if (wk > 0) box(90, 6.1, tt, 6, 45, 0.0, 0.8, -22, 0.5, 0.3, (x, y, z, j, f, dd) => parts.add(x, y, z, 0.12 + 0.015 * f, 0, 0.3, -22, 0, 0.42, 0.4, 0.38, 0.12 * wk, dd));
        su.uDrain.value = S.bhDrain(tt);
        P.seaLevel = () => -su.uDrain.value;
        P.boatDrift = () => { const t = tt - 1.0; return t > 0 ? 0.5 * 4 * t * t : 0; };
        P.roll = (c) => { const t = tt - 0.5 - c.seed * 0.2; return t > 0 ? 0.5 * 8 * t * t : 0; };
        P.lift = (f) => tt - S.bhLift(f);
        P.crack = smooth(S.BH_GROUND - 1.2, S.BH_GROUND, tt); P.crackW = 0.4 * P.crack;
        P.wheelSpin = v * 0.05 - 0.05 * Math.max(0, tt - S.BH_WHEEL);
        for (const sl of props.SLABS) {
          const lt = tt - S.bhLift(sl.f);
          if (lt < -0.2 || lt > 1.2 || sl.f < 2 || sl.f > 90 || (sl.i + sl.j) % 3) continue;
          const ph = clamp(lt + 0.2);
          smoke.puff(sl.x, 0.2 + ph * 1.2, sl.z, 0.8 + 1.0 * ph, 0.16 * Math.sin(Math.PI * ph), 0.55, 0, sl.seed);
        }
        out.rise = smooth(S.bhLift(0) + 0.1, S.bhLift(0) + 1.0, tt);
      } else if (k === 'sun') {
        // the Moon turns into the Sun, which swells out from its spot; the pier burns; then its surface sweeps in along
        // the pier and everything it reaches is gone into the light, then you
        const R = S.sunR(tt, MOON_R);
        s.uMoonK.value = 1 - smooth(0.0, 0.5, fk);
        s.uDiscK.value = smooth(0.1, 0.5, fk); s.uDiscR.value = R; s.uGran.value = 1; s.uLimb.value = 1;
        const big = smooth(MOON_R, 0.5, R);
        const I = 4.8 + 3.0 * big;
        s.uDiscCol.value.setRGB(1.0 * I, 0.82 * I, 0.5 * I);
        flareBurst([1.0, 0.85, 0.5], 0.4, 0.3);
        const d = smooth(0.1, 1.6, tt);
        s.uDay.value = d; s.uDayTop.value.setRGB(0.22, 0.42, 0.95).lerp(C(1.0, 0.62, 0.3), big).multiplyScalar(1.2 + 1.5 * big); s.uDayLow.value.setRGB(0.8, 0.82, 0.85).lerp(C(1.0, 0.6, 0.25), big).multiplyScalar(1.4 + 1.5 * big);
        s.uGlareCol.value.setRGB(1.0, 0.75, 0.4).multiplyScalar(0.35 * d); s.uGlareW.value = 1.0 + 1.5 * big;
        s.uInside.value = smooth(S.SUN_INSIDE0, S.SUN_INSIDE1, tt);
        s.uHeat.value = 0.3 * smooth(S.SUN_FIRE, S.SUN_FIRE + 3, tt) + 0.5 * big;
        key.color.setRGB(1.0, 0.86, 0.62); key.intensity = lerp(0.35, 6.0, d) * (1 + 0.6 * big);
        hemi.color.setRGB(0.6, 0.65, 0.85).lerp(C(1.0, 0.6, 0.3), big); hemi.groundColor.setRGB(0.4, 0.3, 0.2); hemi.intensity = lerp(1, 3.0, d) * (1 + big);
        fill.intensity = 0.55 + 1.2 * d; fill.color.setRGB(1.0, 0.85, 0.6);
        out.exp = lerp(1.55, 0.45, d) / (1 + 0.8 * big) * (1 + 0.6 * Math.exp(-Math.pow((tt - 0.9) / 0.5, 2)));
        out.bloom = 0.35 + 0.3 * big;
        su.uObjCol.value.setRGB(1.0, 0.85, 0.55).multiplyScalar(lerp(1, 5, d)); su.uObjR.value = Math.min(R, 0.4); su.uGlint.value = 1.2;
        su.uSkyHi.value.copy(s.uDayTop.value).multiplyScalar(0.6 * d).addScalar(0.006); su.uSkyLo.value.copy(s.uDayLow.value).multiplyScalar(0.6 * d).addScalar(0.03);
        su.uAmb.value.setRGB(0.1, 0.12, 0.18).lerp(C(1.0, 0.85, 0.65), d); su.uLights.value.setRGB(1, 0.6, 0.25).multiplyScalar(1 - d);
        su.uBoil.value = smooth(S.SUN_BOIL, S.SUN_BOIL + 1.5, tt);
        sea.bu.uKey.value.setRGB(1.6, 1.4, 1.0).multiplyScalar(d);
        P.canBurn = (c) => { const t0 = S.SUN_FIRE - 0.4 + 0.45 * CANOPIES.indexOf(c); return smooth(t0, t0 + 2.4, tt); };
        P.awnBurn = (st) => { const t0 = S.SUN_FIRE + 0.025 * st.f + 0.5 * st.seed; return smooth(t0, t0 + 2.2, tt); };
        P.stallFire = (st) => { const t0 = S.SUN_FIRE + 1.4 + 0.02 * st.f + 0.6 * st.seed; return smooth(t0, t0 + 2.0, tt); };
        P.umbBurn = (t) => smooth(S.SUN_FIRE - 0.6 + t.seed, S.SUN_FIRE + 1.4 + t.seed, tt);
        P.wheelGlow = smooth(S.SUN_GLOW, S.SUN_GLOW + 2.0, tt);
        // the surface sweeping in: a wall of boiling fire coming along the pier; in front of it everything glows and
        // slumps, the air turns to bright orange light that swallows the far end first, then the crowd, then you
        const wf = S.sunWall(tt);
        const wallOn = tt > S.SUN_WALL0;
        if (wallOn) {
          P.wallF = wf;
          P.melt = (f) => 1 - smooth(4, 45, wf - f);
          wall.visible = true;
          wall.position.set(CAM0.x + Math.sin(CAM0.yaw) * wf, 0, CAM0.z - Math.cos(CAM0.yaw) * wf);
          wall.rotation.set(0, -CAM0.yaw, 0);
          wallU.uT.value = v; wallU.uK.value = smooth(S.SUN_WALL0, S.SUN_WALL0 + 0.4, tt);
        }
        const near = wallOn ? 1 - smooth(2, 120, wf) : 0;
        scene.fog.color.setRGB(1.0, 0.78, 0.45).lerp(C(1.6, 1.4, 1.05), near);
        // the light in front of the wall: things close to it glow away first (fog thickens as it nears you)
        scene.fog.density = 0.00012 + 0.0003 * big + (wallOn ? 0.75 / Math.max(wf, 2.5) * smooth(S.SUN_WALL0, S.SUN_WALL0 + 0.6, tt) : 0);
        // the deck burning away at the foot of the wall: a line of flames across the pier, embers blowing toward you
        if (wallOn && wf > 1.5) for (let j = 0; j < 22; j++) {
          const x = -3.2 + 11.8 * (j / 21) + 0.3 * Math.sin(j * 3.1), z = CAM0.z - Math.cos(CAM0.yaw) * (wf - 0.8) + Math.sin(CAM0.yaw) * x;
          fire.add(x, 0, z, 1.6, 3.5 + 2.5 * hash(j, 41) + 0.03 * wf, 1, hash(j, 42));
        }
        if (wallOn) box(160, 7.3, tt, 1.5, Math.max(2, wf), 0, 6, -14, 1.0, 2.5, (x, y, z, j, f, dd) => parts.add(x, y, z, 0.035, 0, 2.5, 14, 3, 3, 1.2, 0.3, 0.8 * smooth(S.SUN_WALL0, S.SUN_WALL0 + 0.6, tt), dd));
        su.uFogC.value.copy(scene.fog.color); su.uFogD.value = scene.fog.density;
        out.exp *= 1 + 0.5 * near;
        out.capBack = 1 - 0.8 * near;
        const bk = su.uBoil.value;
        if (bk > 0) box(60, 8.8, tt, 25, 160, -6, 2, 0, 0.3, 2.5, (x, y, z, j, f, dd) => { if (x < 10 || f > wf) return; smoke.puff(x, y, z, 1.5 + 2.0 * dd, 0.22 * bk, 1.4, 0, dd); });
        if (tt > S.SUN_FIRE) box(300, 4.4, tt, 2, 60, 0, 10, 0, 1.0, 1.8, (x, y, z, j, f, dd) => parts.add(x, y, z, 0.03, 0.5, 1.8, 0, 3, 2.6, 0.9, 0.25, 0.6 * smooth(S.SUN_FIRE, S.SUN_FIRE + 1.5, tt) * Math.max(0, Math.sin(tt * 5 + dd * 30)), dd));
        out.shake = 0.08 + 0.2 * big + 0.35 * near;
        out.drop = 0.2 * smooth(0.9, 1.8, tt);
        out.jolt = 0.4 * Math.exp(-Math.abs(tt - 0.45) / 0.15) * smooth(0.2, 0.45, tt);
      }
      bh.frame(v, { on: bhOn && k === 'bh' && s.uLens.value > 0.0005, shadowR: s.uShadow.value / 0.98, diskK: bhOn ? bh.u.uDisk.value : 0, haloK: bh.u.uHalo.value, airK: bh.u.uAir.value, airLen: bh.u.uAirLen.value, seaK: bh.u.uSea.value, seaLen: bh.u.uSeaLen.value }, camera.position);

      // ---- props, people ----
      props.frame(P, { fire, smoke, glows, parts, cam: camera });
      const cx = camera.position.x, cz = camera.position.z;
      PEOPLE.forEach((p, j) => {
        const o = personPose(p, k, tt, v);
        if (o.body) { crowd.pose(j, { visible: false }); bodies.pose(j, o); }
        else { bodies.hide(j); crowd.pose(j, o); }
        // a phone held up: its screen glowing toward the one holding it (seen from behind them); phones stay on
        if (o.armR > 0.8 && o.armR < 1.3 && p.phone && o.visible !== false && p.f < 70) {
          const th = o.armR * 1.45, ly = 1.4 - 0.63 * Math.cos(th) - o.sit * 0.42 / o.s, lz = 0.63 * Math.sin(th) - 0.02, lx = 0.215;
          const sy = Math.sin(o.yaw), cy = Math.cos(o.yaw);
          glows.add(o.x + o.s * (lx * cy + lz * sy), o.y + o.s * ly, o.z + o.s * (-lx * sy + lz * cy), 0.22, 1.2, 1.5, 2.0);
        }
      });
      crowd.commit(); bodies.commit();
      fire.mat.uniforms.uTime.value = v; smoke.mat.uniforms.uTime.value = v;
      smoke.mat.uniforms.uLight.value.setRGB(0.4, 0.4, 0.42).lerp(C(1.2, 1.2, 1.25), clamp(key.intensity / 6));
      smoke.mat.uniforms.uSun.value.copy(KEY_DIR);
      fire.end(); smoke.end(); glows.end(); parts.end();
      return out;
    },
  };
}
