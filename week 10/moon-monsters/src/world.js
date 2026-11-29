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
import { FX } from './fx.js';
import { PEOPLE, personPose } from './people.js';
import { CAM0, YOU, FACE_YAW, OBJ_DIR, TOWARD, WATER, STALL, frameOf, bedDepth } from './layout.js';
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
    deckR: [[-0.2, 0.08, 0.6], [-0.5, 0.6, 0.2]],         // hands down on the deck
    deckL: [[0.4, 0.08, 0.6], [0.7, 0.6, 0.2]],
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
      const T = k === 'ns' ? S.NS_DOWN : S.MAG_DOWN;
      const d = smooth(T, T + 0.2, tt);
      q.sink = 0.42 * d; q.hunch = 0.42 * d;
      q.R = mixH(q.R, HOLD.kneeR, d); q.L = mixH(HOLD.downL, HOLD.kneeL, d); q.curlR = 0.6; q.curlL = 0.6;
      q.head = [lerp(-0.32, -0.55, d), 0.08];                 // forcing your head up to look at it
      if (k === 'mag') q.head = [lerp(q.head[0], -0.9, smooth(0.9, 1.8, tt)), lerp(0.08, -0.15, smooth(1.0, 2.2, tt))];
      q.roll = 0.02 * Math.sin(tt * 23) * d;                  // shaking with the strain
    } else if (k === 'bh') {
      const d = smooth(S.BH_DOWN, S.BH_DOWN + 0.14, tt);
      q.sink = 0.5 * d; q.hunch = 0.9 * d;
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
        // before the day comes: a blue glow round it, the crowd lit blue from ahead
        s.uTwi.value = 0.9 * smooth(0.05, 0.5, fk) * (1 - d); s.uTwiCol.value.setRGB(0.03, 0.06, 0.17);
        s.uGlareCol.value.setRGB(0.55, 0.65, 0.85).multiplyScalar(lerp(0.4, 1.6, d) * s.uDiscK.value); s.uGlareW.value = 1.5;
        s.uDay.value = d; s.uDayTop.value.setRGB(0.42, 0.62, 1.0).multiplyScalar(1.2); s.uDayLow.value.setRGB(0.85, 0.91, 1.0).multiplyScalar(1.5);
        key.color.setRGB(0.9, 0.95, 1.0); key.intensity = lerp(0.35, 7.0, smooth(0.0, 1.2, fk) * (0.3 + 0.7 * d));
        hemi.color.setRGB(0.55, 0.7, 1.0); hemi.groundColor.setRGB(0.35, 0.3, 0.25); hemi.intensity = lerp(1.0, 2.4, d);
        fill.intensity = 0.55 + 1.2 * d; fill.color.setRGB(0.85, 0.9, 1.0);
        // blinded: the exposure overshoots as the light comes, then the eye/phone catches up
        const over = Math.exp(-Math.pow((tt - 1.35) / 0.45, 2));
        out.exp = lerp(1.55, 0.5, d) * (1 + 0.3 * over);
        out.bloom = 0.35 + 0.6 * over;
        scene.fog.color.setRGB(0.6, 0.7, 0.85); scene.fog.density = 0.00012 + 0.0001 * d;
        su.uObjCol.value.setRGB(0.9, 0.95, 1.0).multiplyScalar(lerp(1, 6, d)); su.uObjR.value = s.uDiscR.value; su.uGlint.value = 1.2;
        su.uSkyHi.value.setRGB(0.3, 0.45, 0.8).multiplyScalar(d).addScalar(0.006); su.uSkyLo.value.setRGB(0.7, 0.78, 0.92).multiplyScalar(d).addScalar(0.03);
        su.uAmb.value.setRGB(0.1, 0.12, 0.18).lerp(C(0.8, 0.9, 1.1), d); su.uFogC.value.copy(scene.fog.color); su.uLights.value.setRGB(1, 0.6, 0.25).multiplyScalar(1 - d);
        sea.bu.uKey.value.setRGB(1.5, 1.6, 1.8).multiplyScalar(d);
        // the pull: the sea runs out a little, carts roll seaward
        su.uDrain.value = S.wdDrain(tt);
        P.roll = (c) => { const t = tt - S.WD_ROLL - c.seed * 0.4; return t > 0 ? 0.5 * 1.6 * t * t : 0; };
        P.seaLevel = () => -su.uDrain.value;
        // the fire: awnings in the stalls near you go up one after another; the umbrellas
        P.awnBurn = (st) => smooth(S.WD_FIRE + 1.6 * st.seed + 0.012 * st.f, S.WD_FIRE + 1.6 * st.seed + 0.012 * st.f + 2.8, tt);
        P.umbBurn = (t) => smooth(S.WD_FIRE - 0.6 + t.seed, S.WD_FIRE + 1.8 + t.seed, tt);
        // smoke off the deck and the canvas before the flames; the heat shimmering
        const sm = smooth(S.WD_SMOKE, S.WD_SMOKE + 1.5, tt) * (1 - smooth(S.WD_FIRE + 1, S.WD_FIRE + 2, tt));
        if (sm > 0) box(40, 3.3, tt, 10, 50, 0, 1.5, 0, 0.1, 1.0, (x, y, z, j, f, dd) => {
          if (x > STALL.front + 1.2) return;
          smoke.puff(x, y + 2.5, z, 0.3 + 0.4 * dd, 0.14 * sm, 0.8, 0, dd);
        });
        s.uHeat.value = 0.25 * smooth(S.WD_FIRE, S.WD_FIRE + 3, tt);
        out.shake = 0.06 + 0.12 * smooth(S.WD_SAG, S.WD_SAG + 0.5, tt);
        out.jolt = 0.5 * Math.exp(-Math.abs(tt - 0.45) / 0.12) * smooth(0.2, 0.45, tt);
        out.drop = 0.12 * smooth(S.WD_SAG, S.WD_SAG + 1.4, tt);
        out.ab = 0.35 * over;
      } else if (k === 'ns' || k === 'mag') {
        const ns = k === 'ns';
        // the Moon collapses to a point: a flash, then a needle of light
        s.uMoonK.value = 1 - smooth(0.0, 0.5, fk);
        s.uMoonR.value = MOON_R * lerp(1, 0.05, smooth(0.1, 0.7, fk));
        const b = flareBurst(ns ? [0.85, 0.92, 1.0] : [0.85, 0.7, 1.0], 0.45, 0.25);
        const pk = smooth(0.35, 0.8, fk);
        s.uPtK.value = pk; s.uPtCol.value.setRGB(...(ns ? [1.0, 1.0, 1.0] : [0.85, 0.78, 1.0])).multiplyScalar(ns ? 2.4 : 3.2); s.uPtCore.value = 2.4; s.uSpike.value = 1.0;
        s.uGlareCol.value.setRGB(...(ns ? [0.25, 0.32, 0.5] : [0.35, 0.25, 0.55])).multiplyScalar(pk * 1.4); s.uGlareW.value = 0.8;
        s.uTwi.value = pk * (ns ? 1.0 : 0.6); s.uTwiCol.value.setRGB(...(ns ? [0.018, 0.045, 0.16] : [0.03, 0.02, 0.09]));
        s.uStars.value = 1 - 0.6 * pk;
        // its light: a hard point, sharp shadows, cool
        key.color.setRGB(...(ns ? [0.85, 0.9, 1.0] : [0.8, 0.72, 1.0])); key.intensity = lerp(0.35, ns ? 1.8 : 1.4, pk);
        hemi.color.setRGB(0.12, 0.2, 0.45); hemi.intensity = 1.0 + 0.5 * pk;
        out.exp = 1.45 * (1 + 0.9 * b);
        su.uObjCol.value.setRGB(1, 1, 1).multiplyScalar(2.5 * pk); su.uObjR.value = 0.002; su.uGlint.value = 1.5;
        su.uSkyHi.value.setRGB(0.02, 0.05, 0.16).multiplyScalar(pk).addScalar(0.006); su.uSkyLo.value.setRGB(0.04, 0.08, 0.2).multiplyScalar(pk).addScalar(0.03);
        // 3x your weight: everyone drops (you too: the camera in your hands lurches down)
        const T = ns ? S.NS_DOWN : S.MAG_DOWN;
        const dn = smooth(T, T + 0.2, tt);
        out.drop = 0.08 * dn;
        out.jolt = 0.9 * Math.exp(-Math.abs(tt - T - 0.12) / 0.12) * smooth(T - 0.05, T + 0.1, tt) + 0.35 * b;
        out.shake = 0.08 + 0.12 * dn;
        P.roll = (c) => { const t = tt - (ns ? S.NS_ROLL : S.MAG_DOWN + 0.2) - c.seed * 0.3; return t > 0 ? 0.5 * 2.4 * t * t : 0; };
        P.boatDrift = (bt) => { const t = tt - 0.8; return t > 0 ? 0.5 * 1.2 * t * t : 0; };
        if (ns) {
          // the sea runs out from the bay and piles up toward it (time-lapse after 2.6 s); the deck splits
          su.uDrain.value = S.nsDrain(tt); su.uHill.value = S.nsHill(tt); su.uHillD.value = 9000; su.uHillW.value = 0.3; su.uFogD.value = 0.00003;
          P.crack = smooth(S.NS_CRACK0, S.NS_CRACK1, tt); P.crackW = 0.06 + 0.32 * smooth(S.NS_CRACK0 + 0.5, S.NS_CRACK1 + 0.8, tt);
          out.jolt += 0.5 * Math.exp(-Math.abs(tt - S.NS_CRACK0 - 0.15) / 0.15) * smooth(S.NS_CRACK0 - 0.1, S.NS_CRACK0 + 0.1, tt);
          out.shake += 0.25 * smooth(S.NS_CRACK0, S.NS_CRACK0 + 0.6, tt);
          // dust and splinters kicked up along the cracks
          if (P.crack > 0) for (const c of props.CRACKS) for (let j = 0; j < 14; j++) {
            const u2 = hash(j, c.seed) * P.crack, pt = c.pts[Math.floor(u2 * (c.pts.length - 1))];
            const ph = (tt * 1.3 + hash(j, c.seed + 2)) % 1;
            smoke.puff(pt[0], 0.2 + ph * 1.6, pt[1], 0.3 + 0.9 * ph, 0.28 * Math.sin(Math.PI * ph), 0.5, 0, hash(j, 3));
          }
        } else {
          su.uDrain.value = S.magDrain(tt);
          // the aurora spreads over the whole sky in seconds; the lights die, from the far end of the pier to you
          const a = smooth(S.MAG_AUR0, S.MAG_AUR1, tt);
          s.uAur.value = 0.05 + 3.3 * a; s.uAurI.value = 1.6 * smooth(S.MAG_AUR0, S.MAG_AUR0 + 0.6, tt);
          const gl = smooth(S.MAG_GLOW0, S.MAG_GLOW1, tt);
          s.uAurGlow.value = 0.08 * a + 6.0 * Math.pow(gl, 2.2);
          s.uAurI.value *= 1 + 2.5 * gl;
          hemi.color.setRGB(0.15, 0.5, 0.3).lerp(C(0.8, 1.0, 0.85), gl); hemi.intensity = 1.0 + 1.8 * a + 8 * Math.pow(gl, 2);
          su.uSkyHi.value.setRGB(0.05, 0.3, 0.15).multiplyScalar(a + 6 * gl * gl).addScalar(0.006); su.uSkyLo.value.setRGB(0.1, 0.35, 0.2).multiplyScalar(a + 6 * gl * gl).addScalar(0.03);
          out.exp *= 1 - 0.55 * gl;
          P.lightAt = (f) => 1 - smooth(S.magCut(f), S.magCut(f) + 0.08, tt);
          P.townK = 1 - smooth(S.MAG_CUT0 - 0.3, S.MAG_CUT0, tt);
          // a spark as each lamp blows
          props.carts.length;
          for (let j = 0; j < 14; j++) {
            const zf = 6 + j * 14, ct = S.magCut(zf), dt = tt - ct;
            if (dt < 0 || dt > 0.35) continue;
            const f = 1 - dt / 0.35;
            glows.add(8.6, 4.2, -zf, 4.5 * f, 6 * f, 6 * f, 9 * f);
            for (let q = 0; q < 10; q++) parts.add(8.6, 4.2, -zf, 0.05, (hash(q, j) - 0.5) * 6, 2 + hash(q, j + 1) * 3, (hash(q, j + 2) - 0.5) * 6, 3, 2.5, 2.2, 3, f, hash(q, j));
          }
          out.jolt += 0.25 * Math.exp(-Math.abs(tt - S.MAG_CUT0 - 0.6) / 0.25) * smooth(S.MAG_CUT0, S.MAG_CUT0 + 0.3, tt);
        }
      } else if (k === 'bh') {
        bhOn = true;
        // the Moon falls in on itself: a flash, then a dark dot with the stars bent into a ring round it
        s.uMoonK.value = 1 - smooth(0.0, 0.5, fk); s.uMoonR.value = MOON_R * lerp(1, 0.2, smooth(0.0, 0.6, fk));
        const b = flareBurst([0.9, 0.85, 1.0], 0.4, 0.22);
        const lk = smooth(0.3, 0.8, fk);
        s.uLens.value = THETA_E * lk; s.uShadow.value = SH * THETA_E * lk * 0.98;
        s.uMilky.value = 0.22; s.uStars.value = 1.25;
        // the disc and the streams (time-lapse): the air, then the sea, then the ground
        const air = smooth(S.BH_AIR0, S.BH_AIR1, tt), sea2 = smooth(S.BH_SEA0, S.BH_SEA1, tt);
        const diskK = 0.25 * smooth(S.BH_AIR0 + 0.8, S.BH_AIR1, tt) + 1.3 * smooth(S.BH_SEA0, S.BH_SEA1, tt) + 1.2 * smooth(S.BH_GROUND, S.BH_GROUND + 2.5, tt);
        bh.frame(v, { on: lk > 0.01, shadowR: SH * THETA_E * lk, diskK, haloK: 0.15 * lk + 0.6 * diskK, airK: 1.2 * smooth(S.BH_AIR0, S.BH_AIR0 + 0.6, tt), airLen: air, seaK: 1.8 * smooth(S.BH_SEA0, S.BH_SEA0 + 0.6, tt), seaLen: sea2 }, camera.position);
        // the disc lights everything, cold blue-white, from out over the sea
        const L = diskK;
        key.color.setRGB(0.75, 0.82, 1.0); key.intensity = 0.3 + 1.6 * L;
        hemi.color.setRGB(0.12, 0.15, 0.35); hemi.intensity = 1.0 + 0.6 * L;
        s.uGlareCol.value.setRGB(0.25, 0.3, 0.55).multiplyScalar(0.06 * L); s.uGlareW.value = 1.2;
        su.uObjCol.value.setRGB(0.6, 0.7, 1.0).multiplyScalar(0.3 + 2.5 * L); su.uObjR.value = 0.03; su.uGlint.value = 1.2;
        out.exp = 1.5 * (1 + 0.8 * b) / (1 + 0.35 * L);
        out.bloom = 0.12 + 0.6 * b;
        // 16x your weight: slammed down
        const dn = smooth(S.BH_DOWN, S.BH_DOWN + 0.14, tt);
        out.drop = 0.2 * dn;
        out.jolt = 1.1 * Math.exp(-Math.abs(tt - S.BH_DOWN - 0.08) / 0.1) * smooth(S.BH_DOWN - 0.05, S.BH_DOWN + 0.08, tt) + 0.35 * b;
        out.shake = 0.1 + 0.15 * dn + 0.25 * smooth(S.BH_GROUND - 0.5, S.BH_GROUND + 1, tt);
        // the air pours out to sea: litter, dust and spray streaming away from you toward it
        const wk = smooth(S.BH_WIND, S.BH_WIND + 0.8, tt) * (1 - 0.6 * smooth(S.BH_GROUND + 2, S.BH_GROUND + 3.5, tt));
        if (wk > 0) box(90, 6.1, tt, 6, 45, 0.0, 0.8, -22, 0.5, 0.3, (x, y, z, j, f, dd) => parts.add(x, y, z, 0.12 + 0.015 * f, 0, 0.3, -22, 0, 0.42, 0.4, 0.38, 0.12 * wk, dd));
        // the sea: the bay drains away, out toward it
        su.uDrain.value = S.bhDrain(tt);
        P.seaLevel = () => -su.uDrain.value;
        P.boatDrift = () => { const t = tt - 1.0; return t > 0 ? 0.5 * 4 * t * t : 0; };
        P.roll = (c) => { const t = tt - 0.5 - c.seed * 0.2; return t > 0 ? 0.5 * 8 * t * t : 0; };
        // the ground: pieces let go, far end first, and stream away up into it; you last
        P.lift = (f) => tt - S.bhLift(f);
        P.crack = smooth(S.BH_GROUND - 1.2, S.BH_GROUND, tt); P.crackW = 0.4 * P.crack;
        P.wheelSpin = v * 0.05;
        // dust off every piece as it tears loose
        for (const sl of props.SLABS) {
          const lt = tt - S.bhLift(sl.f);
          if (lt < -0.2 || lt > 1.2 || sl.f < 2 || sl.f > 90 || (sl.i + sl.j) % 3) continue;
          const ph = clamp(lt + 0.2);
          smoke.puff(sl.x, 0.2 + ph * 1.2, sl.z, 0.8 + 1.0 * ph, 0.16 * Math.sin(Math.PI * ph), 0.55, 0, sl.seed);
        }
        // the camera's own ground goes last: it lifts and tips forward
        out.rise = smooth(S.bhLift(0) + 0.1, S.bhLift(0) + 1.0, tt);
      } else if (k === 'sun') {
        // the Moon turns into the Sun, which swells out from its spot until you are inside it
        const R = S.sunR(tt, MOON_R);
        s.uMoonK.value = 1 - smooth(0.0, 0.5, fk);
        s.uDiscK.value = smooth(0.1, 0.5, fk); s.uDiscR.value = R; s.uGran.value = 1; s.uLimb.value = 1;
        const big = smooth(MOON_R, 0.5, R);
        const I = 4.8 + 3.0 * big;
        s.uDiscCol.value.setRGB(1.0 * I, 0.82 * I, 0.5 * I);
        flareBurst([1.0, 0.85, 0.5], 0.4, 0.3);
        const d = smooth(0.1, 1.6, tt);
        s.uDay.value = d; s.uDayTop.value.setRGB(0.22, 0.42, 0.95).lerp(C(1.0, 0.62, 0.3), big).multiplyScalar(1.2 + 1.5 * big); s.uDayLow.value.setRGB(0.8, 0.82, 0.85).lerp(C(1.0, 0.6, 0.25), big).multiplyScalar(1.4 + 1.5 * big);
        s.uGlareCol.value.setRGB(1.0, 0.75, 0.4).multiplyScalar(0.45 * d); s.uGlareW.value = 1.2 + 2.5 * big;
        s.uInside.value = smooth(S.SUN_INSIDE0, S.SUN_INSIDE1, tt);
        s.uHeat.value = 0.3 * smooth(S.SUN_FIRE, S.SUN_FIRE + 3, tt) + 0.5 * big;
        key.color.setRGB(1.0, 0.86, 0.62); key.intensity = lerp(0.35, 6.0, d) * (1 + 0.6 * big);
        hemi.color.setRGB(0.6, 0.65, 0.85).lerp(C(1.0, 0.6, 0.3), big); hemi.groundColor.setRGB(0.4, 0.3, 0.2); hemi.intensity = lerp(1, 3.0, d) * (1 + big);
        fill.intensity = 0.55 + 1.2 * d; fill.color.setRGB(1.0, 0.85, 0.6);
        out.exp = lerp(1.55, 0.45, d) / (1 + 0.8 * big) * (1 + 0.6 * Math.exp(-Math.pow((tt - 0.9) / 0.5, 2)));
        out.bloom = 0.35 + 0.3 * big;
        scene.fog.color.setRGB(0.9, 0.75, 0.55); scene.fog.density = 0.00012 + 0.0003 * big;
        su.uObjCol.value.setRGB(1.0, 0.85, 0.55).multiplyScalar(lerp(1, 5, d)); su.uObjR.value = Math.min(R, 0.4); su.uGlint.value = 1.2;
        su.uSkyHi.value.copy(s.uDayTop.value).multiplyScalar(0.6 * d).addScalar(0.006); su.uSkyLo.value.copy(s.uDayLow.value).multiplyScalar(0.6 * d).addScalar(0.03);
        su.uAmb.value.setRGB(0.1, 0.12, 0.18).lerp(C(1.0, 0.85, 0.65), d); su.uFogC.value.copy(scene.fog.color); su.uLights.value.setRGB(1, 0.6, 0.25).multiplyScalar(1 - d);
        su.uBoil.value = smooth(S.SUN_BOIL, S.SUN_BOIL + 1.5, tt);
        sea.bu.uKey.value.setRGB(1.6, 1.4, 1.0).multiplyScalar(d);
        P.awnBurn = (st) => smooth(S.SUN_FIRE + 1.4 * st.seed, S.SUN_FIRE + 1.4 * st.seed + 2.6, tt);
        P.umbBurn = (t) => smooth(S.SUN_FIRE - 0.8 + t.seed, S.SUN_FIRE + 1.4 + t.seed, tt);
        // steam off the boiling sea in the bay, smoke off everything
        const bk = su.uBoil.value;
        if (bk > 0) box(60, 8.8, tt, 25, 160, -6, 2, 0, 0.3, 2.5, (x, y, z, j, f, dd) => { if (x < 10) return; smoke.puff(x, y, z, 1.5 + 2.0 * dd, 0.22 * bk, 1.4, 0, dd); });
        const sm = smooth(S.SUN_SMOKE, S.SUN_SMOKE + 1.5, tt);
        if (sm > 0) box(30, 3.9, tt, 10, 50, 0, 1.5, 0, 0.1, 1.2, (x, y, z, j, f, dd) => smoke.puff(x, y + 1.0, z, 0.3 + 0.4 * dd, 0.12 * sm, 0.9, 0.15 * sm, dd));
        if (tt > S.SUN_FIRE) box(300, 4.4, tt, 2, 60, 0, 10, 0, 1.0, 1.8, (x, y, z, j, f, dd) => parts.add(x, y, z, 0.03, 0.5, 1.8, 0, 3, 2.6, 0.9, 0.25, 0.6 * smooth(S.SUN_FIRE, S.SUN_FIRE + 1.5, tt) * Math.max(0, Math.sin(tt * 5 + dd * 30)), dd));
        out.shake = 0.08 + 0.2 * big + 0.3 * s.uInside.value;
        out.drop = 0.2 * smooth(0.9, 1.8, tt);
        out.jolt = 0.4 * Math.exp(-Math.abs(tt - 0.45) / 0.15) * smooth(0.2, 0.45, tt);
      }
      bh.frame(v, { on: bhOn && k === 'bh' && s.uLens.value > 0.0005, shadowR: s.uShadow.value / 0.98, diskK: bhOn ? bh.u.uDisk.value : 0, haloK: bh.u.uHalo.value, airK: bh.u.uAir.value, airLen: bh.u.uAirLen.value, seaK: bh.u.uSea.value, seaLen: bh.u.uSeaLen.value }, camera.position);

      // ---- props, people ----
      props.frame(P, { fire, smoke, glows, parts, cam: camera });
      const cx = camera.position.x, cz = camera.position.z;
      PEOPLE.forEach((p, j) => {
        const o = personPose(p, k, tt, v);
        crowd.pose(j, o);
        // a phone held up: its screen glowing toward the one holding it (seen from behind them); phones stay on
        if (o.armR > 0.8 && o.armR < 1.3 && p.phone && o.visible !== false && p.f < 70) {
          const th = o.armR * 1.45, ly = 1.4 - 0.63 * Math.cos(th) - o.sit * 0.42 / o.s, lz = 0.63 * Math.sin(th) - 0.02, lx = 0.215;
          const sy = Math.sin(o.yaw), cy = Math.cos(o.yaw);
          glows.add(o.x + o.s * (lx * cy + lz * sy), o.y + o.s * ly, o.z + o.s * (-lx * sy + lz * cy), 0.22, 1.2, 1.5, 2.0);
        }
      });
      crowd.commit();
      fire.mat.uniforms.uTime.value = v; smoke.mat.uniforms.uTime.value = v;
      smoke.mat.uniforms.uLight.value.setRGB(0.4, 0.4, 0.42).lerp(C(1.2, 1.2, 1.25), clamp(key.intensity / 6));
      smoke.mat.uniforms.uSun.value.copy(KEY_DIR);
      fire.end(); smoke.end(); glows.end(); parts.end();
      return out;
    },
  };
}
