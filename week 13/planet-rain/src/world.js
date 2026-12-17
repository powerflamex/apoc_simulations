// The world: builds everything once; setStop(i, v, camera) poses it for world i at video time v (the street afresh, your
// shelter with all its damage so far) and adds that world's effects. camFx(i, v) says where the camera looks: a 1 s tilt up
// at the roof at the end of each world, and a 1.5-2 s push-in whenever a beat happens to something small or far.
import * as THREE from 'three';
import { LU, setLook } from './look.js';
import { makeSky } from './sky.js';
import { makeStreet, SU } from './street.js';
import { makeShelter, CRACK_C, BURN_C } from './shelter.js';
import { makePeople, groundY } from './people.js';
import { makeProps } from './props.js';
import { makeRain } from './rain.js';
import { makeDrops } from './drops.js';
import { makeParts } from './parts.js';
import { STOPS, LAND, B, stormD } from './timeline.js';
import { CART, TAXI, SHELTER, SHOPS, TOWER, CAM, BUS, CARS, FRONT_L, FRONT_R, LAMPS, STREET } from './layout.js';
import { smooth, clamp, lerp } from './util.js';

const KIND = { venus: 0, titan: 1, neptune: 2, iron: 3, glass: 4 };
const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const Lk = (key, b) => b - LAND[key];

// push-ins: [world, from, to (local s), aim point, zoom 0..1]
const PUSH = [
  ['venus', 5.9, 7.7, [-1.3, 2.7, -10.5], 0.55],                 // the awnings in rags, the sign letters running
  ['titan', 0.55, 2.2, [2.1, 1.15, -4.4], 0.45],                 // the first drop frosts the taxi's windscreen
  ['neptune', 3.4, 5.0, [-1.9, 1.9, -15], 0.6],                  // the shop windows burst one after another
  ['neptune', 5.1, 6.5, [4.6, 0.7, -20.5], 0.62],                // they dive under the bus
  ['iron', 3.6, 5.2, [5.4, 1.8, -20.5], 0.6],                    // the bus's windows blow out
  ['glass', 1.0, 2.9, [TOWER.x, TOWER.h * 0.62, TOWER.z], 0.72], // the tower's glass peels off (the front just behind it)
  ['glass', 5.0, 6.7, [6.5, 1.6, -24], 0.5],                     // the bus is shoved over (the gusts ahead of the front)
];
// the roof look at the end of each world: [world, from, to (local s)]
const TILT = [['venus', 8.2, 9.45], ['titan', 7.3, 8.6], ['neptune', 6.75, 8.6], ['iron', 6.75, 8.6], ['glass', 8.9, 12]];

export function makeWorld(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, Math.PI);
  const sun = new THREE.DirectionalLight(0xffffff, 0.55 * Math.PI);
  scene.add(hemi, sun, sun.target);
  const lights = { hemi, sun };
  const sky = makeSky(scene);
  const parts = makeParts(scene);
  const street = makeStreet(scene);
  const shelter = makeShelter(scene);
  const people = makePeople(scene, parts);
  const props = makeProps(scene, parts);
  const rain = makeRain(scene);
  const drops = makeDrops(scene);

  const yawR = CAM.yaw * Math.PI / 180, tanX = Math.tan(CAM.fov * Math.PI / 360) * (1080 / 1920);
  const groundPt = (d, sx, out) => {
    out.set(CAM.x + Math.sin(yawR) * d + Math.cos(yawR) * sx * d * tanX * 1.05, 0, CAM.z - Math.cos(yawR) * d + Math.sin(yawR) * sx * d * tanX * 1.05);
    out.y = groundY(out.x);
    return out;
  };
  const P = new THREE.Vector3(), P2 = new THREE.Vector3();
  const inShelter = (x, z) => x > SHELTER.x0 - 0.1 && x < SHELTER.x1 + 0.1 && z < SHELTER.z0 && z > SHELTER.z1 - 0.1;
  function impacts(t, rate, life, seed, fn, dmax = 30, dmin = 2.4) {
    const k0 = Math.floor(Math.max(0, t - life) * rate), k1 = Math.floor(t * rate);
    for (let k = k0; k <= k1; k++) {
      const born = k / rate + hash(k, seed) / rate, age = t - born;
      if (age < 0 || age > life) continue;
      groundPt(dmin + Math.pow(hash(k, seed + 1), 1.6) * dmax, hash(k, seed + 2) * 2 - 1, P);
      if (inShelter(P.x, P.z)) continue;
      fn(k, age, P.x, P.y, P.z, (j) => hash(k, seed + 10 + j));
    }
  }
  // a fire of flame tongues over a patch: centre, size, count, strength k, local time
  const fire = (x, y, z, w, d, n, k, t, seed, h = 1) => {
    if (k <= 0.01) return;
    for (let j = 0; j < n; j++) {
      const ph = (t * (1.6 + hash(j, seed) * 0.8) + hash(j, seed + 1)) % 1;
      const sz = (0.14 + 0.2 * hash(j, seed + 2)) * h * (1 - 0.5 * ph) * k;
      parts.puff(x + (hash(j, seed + 3) - 0.5) * w, y + ph * 0.25 * h, z + (hash(j, seed + 4) - 0.5) * d, sz, 1, 0.9, 0.8, 0.95 * k, 5, hash(j, seed + 5) + Math.floor(t * 1.7 + hash(j, seed)));
      if (j % 3 === 0) parts.puff(x + (hash(j, seed + 6) - 0.5) * w, y + 0.6 * h + ph * 2.5 * h, z + (hash(j, seed + 7) - 0.5) * d, (0.3 + ph * 1.2) * h, 0.14, 0.12, 0.11, 0.42 * k * (1 - ph), 0, j * 0.3 + seed);
    }
    parts.puff(x, y + 0.3 * h, z, Math.max(w, d) * 0.6, 1.0, 0.45, 0.12, 0.12 * k, 1, seed);
  };
  const LIGHTS = [];
  const SHADOWS = [];

  function fxVenus(t, v, o) {
    SU.uAcid.value = 0.7 * smooth(-0.6, 6.0, v);
    street.setAwningDelay((s) => 0.08 * s.seed + Math.max(0, -s.z - 8) * 0.004);
    SU.uAcidN.value = 0.12 + 0.8 * smooth(-1.2, 7.5, v);
    SU.uDrip.value = smooth(1.2, 7.0, v);
    SU.uFaces.value = smooth(4.0, 6.0, v);
    for (const s of street.awnings) {
      if (s.side > 0 || s.z > -6 || s.z < -60) continue;
      const a = clamp(SU.uAcid.value - (0.08 * s.seed + Math.max(0, -s.z - 8) * 0.004));
      if (a <= 0.02 || a > 0.98) continue;
      const f = street.awnFront(s);
      for (let k = 0; k < 4; k++) {
        const ph = (v * 0.7 + k / 4 + s.seed) % 1;
        parts.puff(f.x - 0.8 * hash(k, s.seed), f.y + 0.2 + ph * 1.8, f.z + (hash(k + 4, s.seed) - 0.5) * s.w * 0.8, 0.35 + ph * 0.9, 0.95, 0.92, 0.75, 0.28 * (1 - ph) * Math.sin(a * Math.PI), 0, k * 0.3 + s.seed);
      }
    }
    props.taxi.group.updateMatrixWorld(true);
    for (let k = 0; k < 10; k++) {
      const ph = (v * 0.8 + k / 10) % 1;
      P.set((hash(k, 9) - 0.5) * 1.6, 1.0 + ph * 1.2, (hash(k, 3) - 0.5) * 3.8).applyMatrix4(props.taxi.group.matrixWorld);
      parts.puff(P.x, P.y, P.z, 0.15 + ph * 0.45, 0.95, 0.93, 0.8, 0.3 * (1 - ph) * smooth(0, 2, v) * (1 - smooth(6.5, 8.5, v)), 0, k * 0.2);
    }
    impacts(t, 26, 0.9, 11, (k, age, x, y, z) => {
      parts.puff(x, y + 0.04 + age * 0.35, z, 0.04 + age * 0.22, 1.0, 0.96, 0.7, 0.4 * (1 - age / 0.9), 0, k * 0.13);
      if (age < 0.08) parts.puff(x, y + 0.02, z, 0.05, 1.4, 1.3, 0.5, 0.8, 3, k * 0.2);
    }, 16, 2.6);
    const pk = smooth(B.venusPits - 0.5, B.venusPits + 1.0, v);
    if (pk > 0) for (let k = 0; k < 16; k++) {
      const ph = (v * 0.6 + k / 16) % 1;
      const x = lerp(SHELTER.x0 + 0.2, SHELTER.x1 - 0.2, hash(k, 7)), z = lerp(SHELTER.z1 + 0.1, -1.4, hash(k, 8));
      parts.puff(x, SHELTER.y + 0.08 + ph * 0.8, z, 0.08 + ph * 0.3, 0.95, 0.92, 0.75, 0.35 * (1 - ph) * pk, 0, k * 0.21);
    }
  }

  function fxTitan(t, v, o) {
    SU.uFrostN.value = 0.12 + 0.6 * smooth(0.3, 5.0, t);
    const fogT = Lk('titan', B.titanFog), fireT = Lk('titan', B.titanFire);
    const fogK = smooth(fogT - 1.0, fogT + 1.6, t) * (1 - smooth(fireT, fireT + 0.5, t));
    if (fogK > 0) for (let k = 0; k < 420; k++) {
      const z = -3.4 - Math.pow(hash(k, 21), 1.5) * 40;
      const x = -1.7 + hash(k, 22) * 12.5;
      const drift = (t * 0.22 + hash(k, 23)) % 1;
      const y = groundY(x) + 0.12 + 0.3 * hash(k, 24);
      const reach = smooth(-z - 4, -z + 5, (t - fogT + 0.8) * 7);
      parts.puff(x + drift * 0.5, y, z + drift * 0.7, 0.55 + 1.2 * hash(k, 25), 1.25, 1.28, 1.35, 0.42 * fogK * reach, 2, k * 0.37);
    }
    const ft = t - fireT;
    if (ft > -0.05) {
      const zn = Math.min(-3.5, CART.z + 8 * Math.max(0, ft)), zf = CART.z - 26 * Math.max(0, ft);
      for (let k = 0; k < 150; k++) {
        const z = -3.5 - Math.pow(hash(k, 31), 1.3) * 42;
        if (z > zn + 0.2 || z < zf) continue;
        const since = ft - (z > CART.z ? (z - CART.z) / 8 : (CART.z - z) / 26);
        if (since < 0 || since > 1.8) continue;
        const x = -1.6 + hash(k, 32) * 12;
        const life = Math.sin(Math.min(1, since / 0.2) * Math.PI * 0.5) * (1 - smooth(0.9, 1.8, since));
        const y0 = groundY(x);
        const h = 0.45 + 0.6 * hash(k, 33);
        parts.puff(x, y0 + h * 0.3, z, h * (0.7 + 0.25 * Math.sin(t * 9 + k)) * Math.min(1, (-z - 2.5) / 4), 0.9, 0.8, 0.7, 0.5 * life, 5, hash(k, 34) + Math.floor(t * 2));
        if (since > 0.7 && k % 2 === 0) parts.puff(x, y0 + 1.2 + since * 1.6, z, 0.5 + since, 0.22, 0.2, 0.19, 0.3 * (1 - since / 1.8), 0, k * 0.17);
        if (k % 9 === 0 && life > 0.3) LIGHTS.push([x, y0 + 0.6, z, 1.2 * life, 1.0, 0.5, 0.15]);
      }
      // the front itself: a wall of tall tongues across the street where the fire is now, running at you
      if (ft < 2.2) for (const zf0 of [zn, zf]) {
        if (zf0 < -48) continue;
        for (let k = 0; k < 34; k++) {
          const x = -1.6 + (k + 0.5) / 34 * 12 + (hash(k, 36) - 0.5) * 0.3;
          const dz = -zf0 - CAM.z * -1;
          const h = (0.5 + 0.5 * hash(k, 37) + 0.15 * Math.sin(t * 11 + k)) * Math.min(1, (-zf0 - 2.5) / 4);
          const fade = zf0 === zn ? 1 - smooth(0.6, 1.3, ft) : 1 - smooth(0.8, 1.8, ft);
          parts.puff(x, groundY(x) + h * 0.3, zf0 - 0.4 * hash(k, 38), h, 1, 0.95, 0.85, 0.55 * fade, 5, hash(k, 39) + Math.floor(t * 3));
        }
      }
      SU.uFireRoad.value.set(smooth(0, 0.5, ft), -zf, 0, 0);
      const flash = smooth(-0.05, 0.15, ft) * (1 - smooth(0.4, 2.2, ft));
      o.exp += 0.08 * flash;
      LU.uHemiGnd.value.lerp(new THREE.Color(1.2, 0.6, 0.2), 0.45 * flash);
      const tk = ft - 0.45;
      if (tk > 0) { props.taxi.group.updateMatrixWorld(true); P.set(0, 1.0, -0.8).applyMatrix4(props.taxi.group.matrixWorld); fire(P.x, P.y, P.z, 1.6, 1.6, 14, smooth(0, 0.6, tk), t, 61, 1.1); LIGHTS.push([P.x, P.y + 0.5, P.z, 1.6, 1.0, 0.5, 0.15]); }
    } else SU.uFireRoad.value.set(0, 0, 0, 0);
    const tc = Lk('titan', B.titanCatch);
    if (t > tc && t < tc + 1.6) {
      const f = people.heroes[1].f;
      f.arms[0].hand.updateMatrixWorld(true);
      P.setFromMatrixPosition(f.arms[0].hand.matrixWorld);
      for (let k = 0; k < 5; k++) { const ph = ((t - tc) * 1.2 + k / 5) % 1; parts.puff(P.x, P.y + ph * 0.3, P.z, 0.03 + ph * 0.1, 1, 1, 1, 0.55 * (1 - ph) * (1 - smooth(tc + 0.9, tc + 1.6, t)), 2, k * 0.3); }
    }
    impacts(t, 9, 1.2, 41, (k, age, x, y, z) => parts.puff(x, y + 0.05 + age * 0.1, z, 0.08 + age * 0.35, 1, 1, 1, 0.35 * (1 - age / 1.2), 2, k * 0.1), 18);
  }

  function fxNeptune(t, v, o) {
    SU.uChipN.value = 0.12 + 0.3 * smooth(0, 3, t) + 0.45 * smooth(3, 4.5, t);
    const tv = Lk('neptune', B.nepVolley);
    SU.uBurst.value = tv;
    const dr = drops.update('neptune', t, v, { volley: tv });
    for (const d of dr.landings) {
      parts.puff(d.x, d.y, d.z, 0.08, 3, 3, 3.2, 0.9, 3, d.rot);
      for (let j = 0; j < 4; j++) {
        const a = hash(j, d.rot) * 6.28;
        parts.streak(d.x, d.y, d.z, d.x + Math.cos(a) * 0.15, d.y + 0.12 + 0.1 * hash(j + 3, d.rot), d.z + Math.sin(a) * 0.15, 0.004, 2.8, 2.5, 2, 0.9);
      }
    }
    props.taxi.group.updateMatrixWorld(true);
    impacts(t, 5 + 9 * smooth(tv - 0.2, tv + 0.4, t), 0.4, 61, (k, age, x, y, z, r) => {
      P2.set((r(1) - 0.5) * 1.5, 1.45, (r(2) - 0.5) * 3.4).applyMatrix4(props.taxi.group.matrixWorld);
      if (age < 0.07) parts.puff(P2.x, P2.y, P2.z, 0.15, 3, 3, 3, 1, 3, r(0));
      for (let j = 0; j < 6; j++) {
        const a = r(j + 3) * 6.28, sp = 2.5 + 3 * r(j + 7), up = 2 + 2 * r(j + 11), q = age, q2 = Math.max(0, age - 0.03);
        parts.streak(P2.x + Math.cos(a) * sp * q2, P2.y + up * q2 - 4.9 * q2 * q2, P2.z + Math.sin(a) * sp * q2, P2.x + Math.cos(a) * sp * q, P2.y + up * q - 4.9 * q * q, P2.z + Math.sin(a) * sp * q, 0.006, 3, 2.6, 2, 1 - age / 0.4);
      }
    }, 2);
    const tw = t - (tv + 0.35);
    if (tw > 0 && tw < 1.2) {
      for (let k = 0; k < 40; k++) {
        P2.set((hash(k, 91) - 0.5) * 1.4, 1.2 + 0.2 * hash(k, 92), -0.7 - 0.3 * hash(k, 93)).applyMatrix4(props.taxi.group.matrixWorld);
        const y = P2.y + 1.2 * tw - 4.9 * tw * tw;
        if (y > 0.02) parts.piece(P2.x + (hash(k, 94) - 0.5) * 2 * tw, y, P2.z + 1.5 * tw * hash(k, 95), tw * 9 + k, k, tw * 7, 0.05, 0.005, 0.04, [0.8, 0.86, 0.92]);
      }
    }
    for (const s of SHOPS) {
      if (s.z > -6 || s.z < -70 || (s.side > 0 && s.z > -30)) continue;
      const bt = tv + 0.25 * s.seed + Math.max(0, 70 + s.z) * 0.015;
      const age = t - bt;
      if (age < 0 || age > 1.4) continue;
      for (let k = 0; k < 22; k++) {
        const h0 = 0.5 + 2.4 * hash(k, s.seed), zz = s.z + (hash(k + 30, s.seed) - 0.5) * s.w * 0.85;
        const out = 1.5 + 2.5 * hash(k + 60, s.seed);
        const y = h0 + 0.8 * age - 4.9 * age * age;
        if (y < 0.13) continue;
        parts.piece(s.x - s.side * (0.1 + out * age), y, zz, age * 8 + k, k, age * 5, 0.2, 0.012, 0.14, [0.78, 0.85, 0.92]);
      }
      if (age < 0.1) parts.puff(s.x - s.side * 0.5, 1.8, s.z, 1.2, 1.6, 1.7, 1.9, 0.5, 3, s.seed);
    }
    const tc = Lk('neptune', B.nepCrack), ca = t - tc;
    if (ca > -0.25 && ca < 0) {
      const q = (ca + 0.25) / 0.25;
      parts.streak(CRACK_C.x + 0.6 * (1 - q), lerp(14, SHELTER.y + 0.1, q), CRACK_C.y - 3 * (1 - q), CRACK_C.x + 0.6 * (1 - q) + 0.1, lerp(14, SHELTER.y + 0.1, q) + 1.5, CRACK_C.y - 3 * (1 - q) - 0.3, 0.05, 3, 3, 3.3, 1);
    }
    if (ca >= 0 && ca < 1.8) {
      if (ca < 0.12) { parts.puff(CRACK_C.x, SHELTER.y + 0.1, CRACK_C.y, 0.6 * (1 - ca / 0.12) + 0.1, 3, 3, 3.2, 1, 3, 0.2); o.exp += 0.3 * (1 - ca / 0.12); }
      for (let k = 0; k < 24; k++) {
        const a = hash(k, 81) * 6.28, sp = 2 + 4 * hash(k, 82), q = ca, q2 = Math.max(0, ca - 0.03);
        if (q < 0.5) parts.streak(CRACK_C.x + Math.cos(a) * sp * q2, SHELTER.y + 0.1 + 2 * q2, CRACK_C.y + Math.sin(a) * sp * q2, CRACK_C.x + Math.cos(a) * sp * q, SHELTER.y + 0.1 + 2 * q, CRACK_C.y + Math.sin(a) * sp * q, 0.004, 3, 2.7, 2.2, 1 - q / 0.5);
        const y = SHELTER.y - 0.05 - (0.6 + 0.8 * hash(k, 83)) * q - 2 * q * q;
        if (y > 0.2) parts.piece(CRACK_C.x + (hash(k, 84) - 0.5) * 0.9, y, CRACK_C.y + (hash(k, 85) - 0.5) * 0.7, q * 6, k, q * 4, 0.012, 0.004, 0.01, [0.9, 0.93, 0.97]);
      }
      parts.puff(CRACK_C.x, SHELTER.y + 0.08, CRACK_C.y, 0.06, 2.6, 2.5, 2.4, 1, 3, 0.4);
    }
  }

  function fxIron(t, v, o) {
    SU.uIronN.value = 0.25 + 0.6 * smooth(0, 5, t);
    SU.uBurn.value = 1.3 * smooth(0.3, 5.5, t);
    const delay = (s) => 0.08 * s.seed + Math.max(0, 60 + s.z) * 0.012;
    street.setAwningDelay(delay);
    SU.uFaces.value = 1;
    street.lampHead.emissiveIntensity = 2.5;
    for (const s of street.awnings) {
      if (s.z > -5 || s.z < -110 || (s.side > 0 && s.z > -28)) continue;
      const b = SU.uBurn.value - delay(s);
      if (b <= 0.02 || b > 1.25) continue;
      const f = street.awnFront(s);
      const live = Math.min(1, b * 2) * (1 - smooth(1.0, 1.25, b));
      fire(f.x - s.side * 0.5, f.y - 0.1, f.z, 1.2, s.w * 0.85, Math.max(4, Math.round(s.w * 1.6)), live, t, s.seed * 100, 1.1);
      if (-s.z < 40) LIGHTS.push([f.x, f.y, f.z, 1.6 * live, 1.0, 0.5, 0.15]);
      const fk = Math.floor(t * 1.3 + s.seed * 5), fa = (t * 1.3 + s.seed * 5) - fk;
      if (b > 0.3 && b < 1.2) { const y = f.y - 2.6 * fa * fa; if (y > 0.15) parts.piece(f.x - s.side * 0.2, y, f.z + (hash(fk, s.seed) - 0.5) * s.w * 0.7, fa * 4, fk, fa * 3, 0.35, 0.02, 0.25, [2.2, 0.7, 0.15], true); }
    }
    impacts(t, 26 + 26 * smooth(0, 3, t), 1.6, 91, (k, age, x, y, z, r) => {
      if (age < 0.06) parts.puff(x, y + 0.05, z, 0.12, 3, 1.4, 0.3, 1, 3, r(0));
      for (let j = 0; j < 5; j++) {
        const a = r(j) * 6.28, sp = 1 + 2 * r(j + 4), up = 1 + 1.5 * r(j + 8), q = age, q2 = Math.max(0, age - 0.04);
        if (age < 0.4 && up * q - 4.9 * q * q > 0) parts.streak(x + Math.cos(a) * sp * q2, y + up * q2 - 4.9 * q2 * q2, z + Math.sin(a) * sp * q2, x + Math.cos(a) * sp * q, y + up * q - 4.9 * q * q, z + Math.sin(a) * sp * q, 0.008, 3, 1.1, 0.2, 1 - age / 0.4);
      }
      if (r(20) < 0.35 && age > 0.1) parts.puff(x, y + 0.1, z, 0.1 * (1 - age / 1.6), 1, 0.9, 0.8, 0.9 * (1 - age / 1.6), 5, r(21) + Math.floor(age * 3));
    }, 26);
    const tt = t - Lk('iron', B.ironTaxi);
    if (tt > 0) {
      props.taxi.group.updateMatrixWorld(true);
      P.set(0, 1.0, -0.4).applyMatrix4(props.taxi.group.matrixWorld);
      const k0 = smooth(0, 1.2, tt);
      fire(P.x, P.y, P.z, 1.8, 2.6, 22, k0, t, 71, 1.3);
      for (const zz of [-1.4, 1.4]) { P2.set(0.95, 0.2, zz).applyMatrix4(props.taxi.group.matrixWorld); fire(P2.x, P2.y, P2.z, 0.3, 0.5, 4, smooth(1, 2, tt), t, 72 + zz, 0.5); }
      LIGHTS.push([P.x, P.y + 0.6, P.z, 2.2 * k0, 1.0, 0.5, 0.15]);
    }
    const tb = t - Lk('iron', B.ironBus);
    if (tb > 0) {
      props.bus.group.updateMatrixWorld(true);
      for (let k = 0; k < 60 && tb < 1.4; k++) {
        const side = k % 2 ? 1 : -1;
        P2.set(side * 1.3, -1.25 + (hash(k, 41) - 0.5) * 0.9, (hash(k, 42) - 0.5) * 11).applyMatrix4(props.bus.group.matrixWorld);
        const y = P2.y + 1.5 * tb - 4.9 * tb * tb;
        if (y > 0.02) parts.piece(P2.x + side * (1 + 2 * hash(k, 43)) * tb, y, P2.z + (hash(k, 44) - 0.5) * tb, tb * 8 + k, k, tb * 6, 0.1, 0.008, 0.08, [1.2, 0.8, 0.5]);
      }
      if (tb < 0.15) { P2.set(0, -1.3, 0).applyMatrix4(props.bus.group.matrixWorld); parts.puff(P2.x, P2.y, P2.z, 4 * (1 - tb / 0.15) + 1, 3, 1.6, 0.4, 0.9, 1, 0.5); }
      for (const zz of [-4, 0, 4]) { P2.set(0, -1.2, zz).applyMatrix4(props.bus.group.matrixWorld); fire(P2.x, P2.y, P2.z, 2.2, 2.5, 8, smooth(0, 0.8, tb), t, 80 + zz, 1.4); }
    }
    const tg = t - Lk('iron', B.ironGas);
    if (tg > 0) {
      const C = props.cart.group.position;
      const r = 0.6 + 3.2 * (1 - Math.exp(-tg / 0.25));
      const fade = 1 - smooth(0.4, 1.6, tg);
      for (let k = 0; k < 40; k++) {
        const a = hash(k, 51) * 6.28, e = hash(k, 52) * 1.2, rr = r * (0.4 + 0.6 * hash(k, 53));
        if (k < 24) parts.puff(C.x + Math.cos(a) * Math.cos(e) * rr, 1.0 + Math.sin(e) * rr + tg * 1.5, C.z + Math.sin(a) * Math.cos(e) * rr * 0.6, 0.5 + 0.7 * hash(k, 54), 0.9, 0.4, 0.08, 0.32 * fade, 1, k * 0.1);
        parts.puff(C.x + Math.cos(a) * rr * 1.1, 1.5 + rr * 0.8 + tg * 2, C.z + Math.sin(a) * rr * 0.5, 1.0 + tg * 1.5, 0.12, 0.1, 0.09, 0.5 * smooth(0.2, 0.6, tg) * (1 - smooth(2.5, 3.5, tg)), 0, k * 0.2);
      }
      for (let k = 0; k < 30 && tg < 1.6; k++) {
        const a = hash(k, 55) * 6.28, sp = 3 + 6 * hash(k, 56), up = 3 + 5 * hash(k, 57);
        const y = 1.0 + up * tg - 4.9 * tg * tg;
        if (y > 0.13) parts.piece(C.x + Math.cos(a) * sp * tg, y, C.z + Math.sin(a) * sp * tg * 0.7, tg * 7 + k, k, tg * 5, 0.12, 0.03, 0.09, [1.5, 0.6, 0.2], true);
      }
      fire(C.x, 0.9, C.z, 1.4, 1.8, 14, smooth(0.6, 1.2, tg), t, 58, 1.2);
      o.exp += 0.12 * Math.exp(-tg / 0.25);
      LIGHTS.push([C.x, 1.5, C.z, 2.5 * fade + 1.0, 1.0, 0.5, 0.15]);
    }
    const tr = t - Lk('iron', B.ironRoof);
    if (tr > -0.4) {
      const bp = shelter.roofPoint(BURN_C.x, BURN_C.y, P2);
      if (tr > -0.3 && tr < 0) parts.puff(bp.x, bp.y + 0.05, bp.z, 0.25, 3, 1.3, 0.25, 1, 3, 0.4);
      for (let k = 0; k < 7; k++) {
        const per = 0.5 + 0.3 * hash(k, 111), age = ((tr + hash(k, 112) * per) % per + per) % per;
        if (tr < 0.2) continue;
        const x = bp.x + (hash(k, 113) - 0.5) * 0.5, z = bp.z + (hash(k, 114) - 0.5) * 0.4;
        const y = bp.y - 4.9 * age * age;
        if (y > 0.15) parts.streak(x, y + 0.1, z, x, y, z, 0.012, 3, 1.2, 0.2, 1);
        else parts.puff(x, 0.14, z, 0.14, 2.6, 1.0, 0.2, 0.9, 1, k * 0.2);
      }
      for (let k = 0; k < 8; k++) { const ph = (t * 1.1 + k / 8) % 1; parts.puff(bp.x, bp.y + 0.1 + ph * 1.5, bp.z, 0.1 + ph * 0.5, 0.15, 0.13, 0.12, 0.45 * (1 - ph) * smooth(0, 0.6, tr), 0, k * 0.3); }
    }
  }

  function fxGlass(t, v, o) {
    const D = stormD(v);
    SU.uStormD.value = D;
    SU.uTowerStrip.value = smooth(Lk('glass', B.glassTower) - 0.6, Lk('glass', B.glassTower) + 1.4, t);
    SU.uGlitN.value = smooth(0, 9, t);
    drops.update('glass', t, v, { stormD: D });
    const H = 26 + 0.22 * Math.max(D, 0);
    for (let k = 0; k < 700; k++) {
      const x = -14 + hash(k, 131) * 40, u = hash(k, 132);
      const y = Math.pow(u, 0.8) * H * (0.75 + 0.3 * hash(k, 133)) + 0.2;
      const depth = Math.pow(hash(k, 134), 0.7) * 30;
      const z = -D - depth + 2.5 * Math.sin(t * 1.5 + k);
      if (-z < 0.8) continue;
      const roll = (t * 0.6 + hash(k, 135)) % 1;
      const sz = 2.5 + 5 * hash(k, 136) + depth * 0.15;
      const br = 0.75 + 0.35 * hash(k, 137), lt = Math.pow(y / H, 1.5);
      parts.puff(x, y + roll * 3, z, sz * (1 + D / 120), (0.1 + 1.25 * lt) * br, (0.14 + 1.35 * lt) * br, (0.24 + 1.5 * lt) * br, 0.9 * (1 - 0.5 * depth / 30), 4, k * 0.07);
    }
    for (let k = 0; k < 500; k++) {
      const x = -10 + hash(k, 141) * 32, y = Math.pow(hash(k, 142), 1.5) * H, z = -D - hash(k, 143) * 25 + 1;
      if (-z < 0.8) continue;
      parts.puff(x, y, z, 0.25 + 0.002 * -z, 2.5, 2.8, 3.2, Math.pow(0.5 + 0.5 * Math.sin(t * 25 + k * 7.1), 4), 3, k * 0.1);
    }
    const ts = t - (Lk('glass', B.glassTower) - 0.7);
    if (ts > 0 && ts < 5) for (let k = 0; k < 260; k++) {
      const born = hash(k, 151) * 2.2, age = ts - born;
      if (age < 0 || age > 2.8) continue;
      const x0 = TOWER.x + (hash(k, 152) - 0.5) * TOWER.w, y0 = TOWER.h * (1 - 0.85 * born / 2.2) * (0.9 + 0.1 * hash(k, 153)), z0 = TOWER.z + TOWER.d / 2;
      const flash = Math.pow(Math.abs(Math.sin(age * 6 + k)), 8);
      parts.piece(x0 + 5 * age * (hash(k, 154) - 0.5), y0 - 2 * age * age + 4 * age, z0 + 38 * age, age * 4, k, age * 6, 1.6, 0.05, 1.1, [0.5 + 2 * flash, 0.65 + 2 * flash, 0.9 + 2 * flash], flash > 0.5);
    }
    for (const s of SHOPS) {
      const zf = -s.z;
      if (zf < 6 || zf > 140) continue;
      const age = D < zf ? (zf - D) / 12 : -1;
      if (age < 0 || age > 1.6) continue;
      for (let k = 0; k < 8; k++) {
        const y0 = 2.6 + 2 * hash(k, s.seed), q = age;
        const x = s.x - s.side * (1.5 + 3 * q * hash(k + 9, s.seed)), y = y0 + 4 * q - 2 * q * q, z = s.z + (hash(k + 5, s.seed) - 0.5) * s.w + 26 * q * q + 8 * q;
        if (z > -2.5) continue;
        parts.piece(x, y, z, q * 6 + k, k, q * 9, k < 4 ? 0.9 : 0.4, 0.03, k < 4 ? 0.7 : 0.3, k < 4 ? s.awn[0] : s.sign);
      }
    }
    const lens = smooth(3, -0.5, D);
    for (let k = 0; k < 40 * lens; k++) {
      const ph = (t * 3 + hash(k, 161)) % 1;
      const x = CAM.x + (hash(k, 162) - 0.5) * 1.6, y = CAM.y + (hash(k, 163) - 0.5) * 1.2, z = CAM.z - 1.2 + ph * 0.9;
      parts.streak(x - 0.4, y + 0.1, z - 0.3, x + 0.2, y, z, 0.004, 2.5, 2.8, 3.2, 0.8);
    }
    o.veil = [0.82, 0.9, 1.0, 0.85 * smooth(4, -0.5, D)];
    o.ahead = 0.2 + 0.8 * smooth(30, 4, D);
    o.stormD = D;
  }

  // the wet street's reflections and the shadows, gathered each frame
  const dist = (L) => Math.hypot(L[0] - CAM.x, L[2] - CAM.z);
  function gather(key, t, v) {
    for (const s of SHOPS) {
      const d = -s.z;
      if (d < 4 || d > 70) continue;
      if (key === 'glass' && d > stormD(v)) continue;
      LIGHTS.push([s.side < 0 ? FRONT_L + 0.1 : FRONT_R - 0.1, 1.7, s.z, 0.35, 1.0, 0.78, 0.5]);
    }
    for (const c of CARS) {
      if (-c.z > 90) continue;
      if (c.yaw > 3 && key !== 'glass') LIGHTS.push([c.x, 0.7, c.z + 2.3, 0.9, 1.0, 0.95, 0.85]);
      else if (c.yaw < 0.1 && -c.z < 70) LIGHTS.push([c.x, 0.75, c.z + 2.3, 0.5, 1.0, 0.12, 0.08]);
    }
    for (const p of props.lights()) LIGHTS.push([p.x, p.y, p.z, key === 'glass' && t > Lk('glass', B.glassCarry) ? 0 : 1.2, 1.0, 0.95, 0.85]);
    if (key === 'iron' || key === 'titan') for (const Lp of LAMPS) if (-Lp.z < 80) LIGHTS.push([Lp.x + (Lp.x < 6 ? 1.3 : -1.3), 7.3, Lp.z, 0.8, 1.0, 0.82, 0.55]);
    LIGHTS.sort((a, b) => b[3] / (1 + dist(b) * 0.05) - a[3] / (1 + dist(a) * 0.05));
    for (let i = 0; i < 24; i++) {
      const L = LIGHTS[i];
      if (L && L[3] > 0) { SU.uLights.value[i].set(L[0], L[1], L[2], L[3]); SU.uLightCol.value[i].setRGB(L[4], L[5], L[6]); } else SU.uLights.value[i].set(0, -100, 0, 0);
    }
    for (const h of people.heroes) if (h.f.root.visible) SHADOWS.push([h.f.root.position.x + 0.1, h.f.root.position.z, 0.55, 0.7]);
    for (const n of people.near) SHADOWS.push([n.f.root.position.x + 0.1, n.f.root.position.z, 0.5, 0.5]);
    const C = props.cart.group.position; SHADOWS.push([C.x, C.z, 1.4, C.y < 0.5 ? 0.75 : 0.2]);
    props.taxi.group.updateMatrixWorld(true);
    for (const zz of [-1.4, 0, 1.4]) { P.set(0, 0, zz).applyMatrix4(props.taxi.group.matrixWorld); SHADOWS.push([P.x, P.z, 1.35, P.y < 0.6 ? 0.85 : 0.1]); }
    props.bus.group.updateMatrixWorld(true);
    for (const zz of [-4.5, -1.5, 1.5, 4.5]) { P.set(0, -3, zz).applyMatrix4(props.bus.group.matrixWorld); SHADOWS.push([P.x, P.z, 1.9, 0.75]); }
    for (const c of CARS) if (-c.z < 45) SHADOWS.push([c.x, c.z, 1.7, 0.6]);
    for (let i = 0; i < STREET.length && SHADOWS.length < 48; i++) { const p = STREET[i]; if (-p.z <= 25) SHADOWS.push([p.x, p.z, 0.45, 0.45]); }
    for (let i = 0; i < 48; i++) { const S = SHADOWS[i]; if (S) SU.uShadows.value[i].set(S[0], S[1], S[2], S[3]); else SU.uShadows.value[i].set(0, 0, 0, 0); }
  }

  function setStop(i, v, camera) {
    const st = STOPS[i], key = st.key, t = v - st.land;
    LU.uT.value = t; LU.uV.value = v;
    const L = setLook(key, t, lights);
    SU.uKind.value = KIND[key]; SU.uLT.value = t;
    SU.uAcid.value = 0; SU.uBurn.value = 0; SU.uStormD.value = 1e4; SU.uBurst.value = -1; SU.uTowerStrip.value = 0; SU.uFaces.value = 0;
    SU.uFrostN.value = 0; SU.uChipN.value = 0; SU.uIronN.value = 0; SU.uGlitN.value = 0; SU.uFireRoad.value.set(0, 0, 0, 0); SU.uAcidN.value = 0; SU.uDrip.value = 0;
    street.lampHead.emissiveIntensity = key === 'titan' ? 1.2 : 0.4;
    LIGHTS.length = 0; SHADOWS.length = 0;
    const o = { exp: L.exp, veil: [1, 1, 1, 0], ahead: 1, stormD: 1e4 };
    parts.begin();
    shelter.update(v, KIND[key], t);
    props.update(key, t, v);
    people.update(key, t, v);
    if (key !== 'neptune' && key !== 'glass') drops.update(key, t, v, {});
    if (key === 'venus') fxVenus(t, v, o);
    else if (key === 'titan') fxTitan(t, v, o);
    else if (key === 'neptune') fxNeptune(t, v, o);
    else if (key === 'iron') fxIron(t, v, o);
    else fxGlass(t, v, o);
    gather(key, t, v);
    rain.update(key, t, camera, { stormD: o.stormD, ahead: o.ahead, visible: !window.__norain });
    if (window.__norain) drops.hide();
    parts.end();
    return o;
  }

  function camFx(i, v) {
    const key = STOPS[i].key, t = v - STOPS[i].land;
    let look = 0, shake = 0, aim = null, zoom = 0;
    for (const [k, a, b] of TILT) if (k === key) look = Math.max(look, 16 * smooth(a, a + 0.4, t) * (1 - smooth(b - 0.45, b, t)));
    for (const [k, a, b, p, z] of PUSH) if (k === key && t > a - 0.05 && t < b + 0.05) { const w = smooth(a, a + 0.45, t) * (1 - smooth(b - 0.45, b, t)); if (w * z > zoom) { zoom = w * z; aim = { p, w }; } }
    if (key === 'titan') { const ft = t - Lk('titan', B.titanFire); shake = 0.6 * smooth(-0.05, 0.15, ft) * (1 - smooth(0.4, 2.2, ft)); }
    else if (key === 'neptune') {
      const ca = t - Lk('neptune', B.nepCrack), tv = Lk('neptune', B.nepVolley);
      shake = 1.4 * Math.exp(-Math.max(0, ca) / 0.25) * (ca > 0 ? 1 : 0) + 0.25 * smooth(tv - 0.1, tv + 0.2, t) * Math.exp(-Math.max(0, t - tv) / 0.6);
    } else if (key === 'iron') {
      const tg = t - Lk('iron', B.ironGas), tr = t - Lk('iron', B.ironRoof);
      shake = 1.2 * Math.exp(-Math.max(0, tg) / 0.3) * (tg > 0 ? 1 : 0) + 0.5 * smooth(1.05, 1.15, tr) * Math.exp(-Math.max(0, tr - 1.1) / 0.4);
    } else if (key === 'glass') { const D = stormD(v); shake = 0.25 * smooth(3, 9, t) + 0.8 * smooth(4, -0.5, D); }
    return { look, shake, aim, zoom };
  }
  return { setStop, camFx, sky, rain, parts, shelter, people, props, drops };
}
