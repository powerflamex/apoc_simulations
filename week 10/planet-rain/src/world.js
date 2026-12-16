// The world: builds everything once; setStop(i, v, camera) poses it for world i at video time v (the street afresh, your
// shelter with all its damage so far) and adds that world's effects. Returns how the frame is shown: exposure, camera
// look-up (deg), shake, and a veil colour over the picture.
import * as THREE from 'three';
import { LU, setLook, LOOKS } from './look.js';
import { makeSky } from './sky.js';
import { makeStreet, SU } from './street.js';
import { makeShelter, CRACK_C, BURN_C } from './shelter.js';
import { makePeople } from './people.js';
import { makeProps } from './props.js';
import { makeRain } from './rain.js';
import { makeParts } from './parts.js';
import { STOPS, LAND, B, stormD, T_END } from './timeline.js';
import { CART, TAXI, SHELTER, SHOPS, TOWER, CAM, BUS } from './layout.js';
import { smooth, clamp, lerp, rng } from './util.js';

const KIND = { venus: 0, titan: 1, neptune: 2, iron: 3, glass: 4 };
const hash = (a, b = 0) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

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

  // a visible ground point in the view at random: depth d (m), sideways fraction sx (-1..1 of the half width)
  const groundPt = (camera, d, sx, out) => {
    const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    camera.matrixWorld.extractBasis(right, up, fwd); fwd.negate();
    fwd.y = 0; fwd.normalize(); right.y = 0; right.normalize();
    const tanX = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
    out.copy(camera.position).addScaledVector(fwd, d).addScaledVector(right, sx * d * tanX * 1.05);
    out.y = out.x < 1.6 || out.x > 12.4 ? 0.12 : 0;
    return out;
  };
  const P = new THREE.Vector3(), P2 = new THREE.Vector3();
  const inShelter = (x, z) => x > SHELTER.x0 - 0.1 && x < SHELTER.x1 + 0.1 && z < SHELTER.z0 && z > SHELTER.z1 - 0.1;

  // impacts on the ground: n per second from t0, each lives `life` s; fn(k, age, x, y, z, rnd)
  function impacts(camera, t, rate, life, seed, fn, dmax = 30) {
    const t0 = Math.max(0, t - life);
    const k0 = Math.floor(t0 * rate), k1 = Math.floor(t * rate);
    for (let k = k0; k <= k1; k++) {
      const born = k / rate + hash(k, seed) / rate;
      const age = t - born;
      if (age < 0 || age > life) continue;
      const d = 1.6 + Math.pow(hash(k, seed + 1), 1.6) * dmax, sx = hash(k, seed + 2) * 2 - 1;
      groundPt(camera, d, sx, P);
      if (inShelter(P.x, P.z)) continue;
      fn(k, age, P.x, P.y, P.z, (j) => hash(k, seed + 10 + j));
    }
  }

  // ---- each world's effects ----
  function fxVenus(t, v, camera, o) {
    SU.uAcid.value = 1.25 * smooth(0.4, 6.8, v);
    street.setAwningDelay((s) => 0.08 * s.seed + Math.max(0, -s.z - 12) * 0.004);
    SU.uFaces.value = smooth(4.0, 6.0, v);
    // smoke off the awnings as they go
    for (const s of street.awnings) {
      if (s.z > -12 || s.z < -90 || (s.side > 0 && s.z > -28)) continue;
      const a = clamp(SU.uAcid.value - (0.08 * s.seed + Math.max(0, -s.z - 12) * 0.004));
      if (a <= 0.02 || a > 0.98) continue;
      const f = street.awnFront(s);
      for (let k = 0; k < 3; k++) {
        const ph = (v * 0.7 + k / 3 + s.seed) % 1;
        parts.puff(f.x + (s.side < 0 ? -0.8 : 0.8) * hash(k, s.seed), f.y + 0.3 + ph * 2.2, f.z + (hash(k + 4, s.seed) - 0.5) * s.w * 0.8, 0.5 + ph * 1.2, 0.95, 0.9, 0.7, 0.3 * (1 - ph) * Math.sin(a * Math.PI), 0, k * 0.3 + s.seed);
      }
    }
    // the taxi smokes as its paint runs
    for (let k = 0; k < 6; k++) {
      const ph = (v * 0.8 + k / 6) % 1;
      parts.puff(TAXI.x + (hash(k, 3) - 0.5) * 1.4, 1.1 + ph * 1.4, TAXI.z + (hash(k, 5) - 0.5) * 3.5, 0.2 + ph * 0.5, 0.95, 0.92, 0.75, 0.22 * (1 - ph) * smooth(0, 2, v) * (1 - smooth(5.5, 7, v)), 0, k * 0.2);
    }
    // fizz where the drops land on the pavement (little puffs of yellow vapour)
    impacts(camera, t, 40, 0.5, 11, (k, age, x, y, z) => parts.puff(x, y + 0.05 + age * 0.3, z, 0.05 + age * 0.25, 0.95, 0.9, 0.6, 0.35 * (1 - age / 0.5), 0, k * 0.13), 14);
    // the pits in your roof smoke
    const pk = smooth(B.venusPits - 0.3, B.venusPits + 1.2, v);
    if (pk > 0) for (let k = 0; k < 14; k++) {
      const ph = (v * 0.6 + k / 14) % 1;
      const x = lerp(SHELTER.x0 + 0.2, SHELTER.x1 - 0.2, hash(k, 7)), z = lerp(SHELTER.z1 + 0.1, SHELTER.z0 - 0.4, hash(k, 8));
      parts.puff(x, SHELTER.y + 0.08 + ph * 0.8, z, 0.08 + ph * 0.3, 0.95, 0.92, 0.75, 0.35 * (1 - ph) * pk, 0, k * 0.21);
    }
    o.look = 14 * smooth(B.venusPits - 0.25, B.venusPits + 0.45, v) * (1 - smooth(LAND.titan - 0.55, LAND.titan + 0.1, v));
  }

  function fxTitan(t, v, camera, o) {
    SU.uFrostN.value = 0.12 + 0.55 * smooth(0.3, 5.0, t);
    const fogT = B.titanFog - LAND.titan, fireT = B.titanFire - LAND.titan;
    // the cold fog pours off the frost and pools low, rolling along the street to the cart
    const fogK = smooth(fogT - 0.6, fogT + 2.0, t) * (1 - smooth(fireT, fireT + 0.4, t));
    if (fogK > 0) {
      for (let k = 0; k < 340; k++) {
        const z = -2.6 - Math.pow(hash(k, 21), 1.6) * 45;
        const x = -2.5 + hash(k, 22) * 10;
        const drift = (t * 0.25 + hash(k, 23)) % 1;
        const y = (x < 1.6 || x > 12.4 ? 0.12 : 0) + 0.1 + 0.25 * hash(k, 24);
        const reach = smooth(-z - 3, -z + 6, (t - fogT + 0.5) * 6);
        parts.puff(x + drift * 0.6, y, z + drift * 0.8, 0.8 + 1.6 * hash(k, 25), 1.15, 1.18, 1.25, 0.5 * fogK * reach, 2, k * 0.37);
      }
    }
    // the flash fire: from the cart's flame it runs along the fog both ways; toward you it stops at the shelter's kerb
    const ft = t - fireT;
    if (ft > -0.05) {
      const zn = Math.min(-2.7, CART.z + 9 * Math.max(0, ft) + 4 * ft * ft), zf = CART.z - 28 * Math.max(0, ft);
      for (let k = 0; k < 320; k++) {
        const z = -2.8 - Math.pow(hash(k, 31), 1.25) * 48;
        if (z > zn + 0.2 || z < zf) continue;
        const passed = z > CART.z ? (zn - z) / 9 : (z - zf) / 28;
        const since = ft - (z > CART.z ? (z - CART.z) / 9 : (CART.z - z) / 28);
        if (since < 0 || since > 1.6) continue;
        const x = -2.8 + hash(k, 32) * 11;
        const life = 1 - since / 1.6;
        const hgt = (0.6 + 1.8 * hash(k, 33)) * Math.sin(Math.min(1, since / 0.25) * Math.PI * 0.5) * life;
        const y0 = x < 1.6 || x > 12.4 ? 0.12 : 0;
        const blue = since < 0.25 ? 1 : 0;
        const nearK = clamp((-z - 2.5) / 6);
        const sz = (0.3 + hgt * 0.35) * (0.7 + 0.3 * nearK);
        for (let j = 0; j < 3; j++) parts.puff(x + (hash(k, 40 + j) - 0.5) * 0.4, y0 + sz * 0.6 + j * sz * 0.9, z, sz * (1 - j * 0.25), blue ? 1.0 : 0.95, blue ? 0.75 : 0.34 + 0.08 * j, blue ? 0.3 : 0.05, 0.75 * life * (1 - j * 0.2), 1, k * 0.11 + passed + j * 0.3);
        if (since > 0.6) parts.puff(x, y0 + hgt + since * 1.5, z, 0.6 + since, 0.25, 0.22, 0.2, 0.35 * life, 0, k * 0.17);
      }
      SU.uFireRoad.value.set(smooth(0, 0.5, ft), -zf, 0, 0);
      const flash = smooth(-0.05, 0.15, ft) * (1 - smooth(0.4, 2.2, ft));
      o.exp += 0.12 * flash;
      LU.uHemiGnd.value.lerp(new THREE.Color(1.6, 0.7, 0.2), 0.6 * flash);
      o.shake += 0.6 * flash;
    } else SU.uFireRoad.value.set(0, 0, 0, 0);
    // the caught drop: a frosted hand (a little puff of cold vapour off it)
    const tc = B.titanCatch - LAND.titan;
    if (t > tc && t < tc + 1.5) {
      const n = people.near[0].f;
      n.arms[0].hand.updateMatrixWorld(true);
      P.setFromMatrixPosition(n.arms[0].hand.matrixWorld);
      for (let k = 0; k < 4; k++) { const ph = ((t - tc) * 1.2 + k / 4) % 1; parts.puff(P.x, P.y + ph * 0.25, P.z, 0.03 + ph * 0.08, 1, 1, 1, 0.5 * (1 - ph) * (1 - smooth(tc + 0.8, tc + 1.5, t)), 2, k * 0.3); }
    }
    people.near[0].f.setRim(...(t > tc && t < tc + 3 ? [0.15, 0.18, 0.22] : [0, 0, 0]));
    // frost-white mist puffs where the big drops land
    impacts(camera, t, 9, 1.2, 41, (k, age, x, y, z) => parts.puff(x, y + 0.05 + age * 0.1, z, 0.1 + age * 0.4, 1, 1, 1, 0.35 * (1 - age / 1.2), 2, k * 0.1), 18);
    o.veil = [0.75, 0.5, 0.3, 0.06];
  }

  function fxNeptune(t, v, camera, o) {
    SU.uChipN.value = 0.15 + 0.35 * smooth(0, 3, t) + 0.4 * smooth(3, 4.5, t);
    const tv = B.nepVolley - LAND.neptune;
    SU.uBurst.value = tv;
    const rate = 14 + 30 * smooth(tv - 0.2, tv + 0.4, t);
    // stones hitting the pavement and road: a white flash, sparks, chips flying
    impacts(camera, t, rate, 0.7, 51, (k, age, x, y, z, r) => {
      if (age < 0.08) parts.puff(x, y + 0.05, z, 0.18 * (1 - age / 0.08) + 0.05, 3, 3, 3.2, 1, 3, r(0));
      for (let j = 0; j < 5; j++) {
        const a = r(j) * 6.28, sp = 2 + 3 * r(j + 5), up = 1.5 + 2.5 * r(j + 9);
        const tt = age, tt2 = Math.max(0, age - 0.03);
        const px = (q) => x + Math.cos(a) * sp * q, py = (q) => y + up * q - 4.9 * q * q, pz = (q) => z + Math.sin(a) * sp * q;
        if (age < 0.45 && py(tt) > y) parts.streak(px(tt2), py(tt2), pz(tt2), px(tt), py(tt), pz(tt), 0.006, 2.8, 2.4, 1.8, 1 - age / 0.45);
      }
      if (age < 0.6) for (let j = 0; j < 2; j++) {
        const a = r(j + 20) * 6.28, q = age;
        const yy = Math.max(y + 0.01, y + 1.6 * q - 4.9 * q * q);
        parts.piece(x + Math.cos(a) * 1.2 * q, yy, z + Math.sin(a) * 1.2 * q, q * 9, j, q * 7, 0.03, 0.02, 0.025, [0.6, 0.6, 0.62]);
      }
    }, 26);
    // stones hitting the taxi: sparks off the roof and bonnet
    impacts(camera, t, 4 + 8 * smooth(tv - 0.2, tv + 0.4, t), 0.4, 61, (k, age, x, y, z, r) => {
      const tx = TAXI.x + (r(1) - 0.5) * 1.5, tz = TAXI.z + (r(2) - 0.5) * 3.6, ty = 1.45;
      if (age < 0.07) parts.puff(tx, ty, tz, 0.15, 3, 3, 3, 1, 3, r(0));
      for (let j = 0; j < 6; j++) {
        const a = r(j + 3) * 6.28, sp = 2.5 + 3 * r(j + 7), up = 2 + 2 * r(j + 11), q = age, q2 = Math.max(0, age - 0.03);
        parts.streak(tx + Math.cos(a) * sp * q2, ty + up * q2 - 4.9 * q2 * q2, tz + Math.sin(a) * sp * q2, tx + Math.cos(a) * sp * q, ty + up * q - 4.9 * q * q, tz + Math.sin(a) * sp * q, 0.006, 3, 2.6, 2, 1 - age / 0.4);
      }
    }, 2);
    // the shop windows burst at the volley: shards rain onto the pavement
    for (const s of SHOPS) {
      if (s.z > -14 || s.z < -70 || (s.side > 0 && s.z > -30)) continue;
      const bt = tv + 0.35 * s.seed + Math.max(0, -s.z - 15) * 0.012;
      const age = t - bt;
      if (age < 0 || age > 1.4) continue;
      for (let k = 0; k < 18; k++) {
        const h0 = 0.5 + 2.4 * hash(k, s.seed), zz = s.z + (hash(k + 30, s.seed) - 0.5) * s.w * 0.85;
        const out = 1.5 + 2.5 * hash(k + 60, s.seed);
        const y = h0 + 0.8 * age - 4.9 * age * age;
        if (y < 0.13) continue;
        const x = s.x - s.side * (0.1 + out * age);
        parts.piece(x, y, zz, age * 8 + k, k, age * 5, 0.18, 0.012, 0.12, [0.75, 0.82, 0.9]);
      }
    }
    // glowing stones lying about, smoking
    for (let k = 0; k < 30; k++) {
      const born = 0.3 + hash(k, 71) * 5;
      if (t < born) continue;
      groundPt(camera, 2.2 + hash(k, 72) * 14, hash(k, 73) * 2 - 1, P);
      if (inShelter(P.x, P.z)) continue;
      const heat = Math.exp(-(t - born) / 3);
      parts.puff(P.x, P.y + 0.03, P.z, 0.035 + 0.03 * hash(k, 74), 2.5 * heat + 0.3, 2.4 * heat + 0.3, 2.3 * heat + 0.35, 1, 3, k * 0.1);
      const ph = (t * 0.8 + hash(k, 75)) % 1;
      parts.puff(P.x, P.y + 0.1 + ph * 0.7, P.z, 0.06 + ph * 0.25, 0.8, 0.82, 0.88, 0.25 * (1 - ph) * heat, 0, k * 0.2);
    }
    // the big one hits your roof
    const tc = B.nepCrack - LAND.neptune;
    const ca = t - tc;
    if (ca > -0.25 && ca < 0) {
      // it streaks in, white-hot, right at the roof
      const q = (ca + 0.25) / 0.25;
      const x = CRACK_C.x, z = CRACK_C.y;
      parts.streak(x + 0.6 * (1 - q), lerp(14, SHELTER.y + 0.1, q), z - 3 * (1 - q), x + 0.6 * (1 - q) + 0.1, lerp(14, SHELTER.y + 0.1, q) + 1.5, z - 3 * (1 - q) - 0.3, 0.05, 3, 3, 3.3, 1);
    }
    if (ca >= 0 && ca < 1.8) {
      if (ca < 0.12) { parts.puff(CRACK_C.x, SHELTER.y + 0.1, CRACK_C.y, 0.6 * (1 - ca / 0.12) + 0.1, 3, 3, 3.2, 1, 3, 0.2); o.exp += 0.5 * (1 - ca / 0.12); }
      for (let k = 0; k < 24; k++) {
        const a = hash(k, 81) * 6.28, sp = 2 + 4 * hash(k, 82), q = ca, q2 = Math.max(0, ca - 0.03);
        if (q < 0.5) parts.streak(CRACK_C.x + Math.cos(a) * sp * q2, SHELTER.y + 0.1 + 2 * q2, CRACK_C.y + Math.sin(a) * sp * q2, CRACK_C.x + Math.cos(a) * sp * q, SHELTER.y + 0.1 + 2 * q, CRACK_C.y + Math.sin(a) * sp * q, 0.004, 3, 2.7, 2.2, 1 - q / 0.5);
        // glass dust sifting down in front of you
        const y = SHELTER.y - 0.05 - (0.6 + 0.8 * hash(k, 83)) * q - 2 * q * q;
        if (y > 0.2) parts.piece(CRACK_C.x + (hash(k, 84) - 0.5) * 0.9, y, CRACK_C.y + (hash(k, 85) - 0.5) * 0.7, q * 6, k, q * 4, 0.012, 0.004, 0.01, [0.9, 0.93, 0.97]);
      }
      // the glowing stone sits on the roof, smoking
      parts.puff(CRACK_C.x, SHELTER.y + 0.08, CRACK_C.y, 0.06, 2.6, 2.5, 2.4, 1, 3, 0.4);
    }
    if (ca >= 0) {
      const ph = (ca * 0.7) % 1;
      for (let k = 0; k < 3; k++) { const p2 = (ph + k / 3) % 1; parts.puff(CRACK_C.x, SHELTER.y + 0.15 + p2 * 1.2, CRACK_C.y, 0.08 + p2 * 0.4, 0.85, 0.87, 0.9, 0.35 * (1 - p2), 0, k * 0.3); }
    }
    o.shake += 1.4 * Math.exp(-Math.max(0, ca) / 0.25) * (ca > 0 ? 1 : 0) + 0.25 * smooth(tv - 0.1, tv + 0.2, t) * Math.exp(-Math.max(0, t - tv) / 0.6);
    o.look = 15 * smooth(tc + 0.25, tc + 0.75, t) * (1 - smooth(8.15, 8.75, t));
  }

  function fxIron(t, v, camera, o) {
    SU.uIronN.value = 0.2 + 0.6 * smooth(0, 5, t);
    SU.uBurn.value = 1.3 * smooth(0.3, 6.0, t);
    street.setAwningDelay((s) => 0.1 * s.seed + Math.max(0, -s.z - 12) * 0.003);
    SU.uFaces.value = 1;
    street.lampHead.emissiveIntensity = 2.5;
    // flames along every burning awning's front, burning rags dropping
    for (const s of street.awnings) {
      if (s.z > -12 || s.z < -110 || (s.side > 0 && s.z > -28)) continue;
      const b = SU.uBurn.value - (0.1 * s.seed + Math.max(0, -s.z - 12) * 0.003);
      if (b <= 0.02) continue;
      const f = street.awnFront(s);
      const n = Math.max(2, Math.round(s.w * 1.2));
      for (let k = 0; k < n; k++) {
        const zz = f.z + ((k + 0.5) / n - 0.5) * s.w * 0.9;
        const ph = (t * 1.6 + hash(k, s.seed)) % 1;
        const live = Math.min(1, b * 2) * (1 - smooth(1.0, 1.3, b));
        parts.puff(f.x - s.side * 0.4 * hash(k + 3, s.seed), f.y + 0.2 + ph * 1.4, zz, 0.35 + 0.5 * (1 - ph), 1, 0.45, 0.1, 0.85 * live * (1 - ph * 0.7), 1, k * 0.21 + s.seed);
        if (k % 2 === 0) parts.puff(f.x, f.y + 1.6 + ph * 3, zz, 0.6 + ph * 1.6, 0.15, 0.12, 0.1, 0.4 * live * (1 - ph), 0, k * 0.3);
      }
      // a burning piece falls now and then
      const fk = Math.floor(t * 1.3 + s.seed * 5);
      const fa = (t * 1.3 + s.seed * 5) - fk;
      if (b > 0.3 && b < 1.2) {
        const y = f.y - 2.2 * fa * fa * 1.2;
        if (y > 0.15) parts.piece(f.x - s.side * 0.2, y, f.z + (hash(fk, s.seed) - 0.5) * s.w * 0.7, fa * 4, fk, fa * 3, 0.35, 0.02, 0.25, [2.2, 0.7, 0.15], true);
      }
    }
    // drops splashing on the road and pavement: orange sparks, little flames that linger
    impacts(camera, t, 30 + 30 * smooth(0, 3, t), 1.6, 91, (k, age, x, y, z, r) => {
      if (age < 0.06) parts.puff(x, y + 0.05, z, 0.12, 3, 1.4, 0.3, 1, 3, r(0));
      for (let j = 0; j < 4; j++) {
        const a = r(j) * 6.28, sp = 1 + 2 * r(j + 4), up = 1 + 1.5 * r(j + 8), q = age, q2 = Math.max(0, age - 0.04);
        if (age < 0.4 && y + up * q - 4.9 * q * q > y) parts.streak(x + Math.cos(a) * sp * q2, y + up * q2 - 4.9 * q2 * q2, z + Math.sin(a) * sp * q2, x + Math.cos(a) * sp * q, y + up * q - 4.9 * q * q, z + Math.sin(a) * sp * q, 0.008, 3, 1.1, 0.2, 1 - age / 0.4);
      }
      if (r(20) < 0.45) { const ph = (age * 2.2) % 1; parts.puff(x, y + 0.12 + ph * 0.35, z, 0.12 + 0.15 * (1 - ph), 1, 0.45, 0.1, 0.8 * (1 - age / 1.6), 1, r(21)); }
    }, 30);
    // the taxi catches fire
    const tt = t - (B.ironTaxi - LAND.iron);
    if (tt > 0) {
      const k0 = smooth(0, 1.5, tt);
      for (let k = 0; k < 26; k++) {
        const ph = (t * 1.4 + hash(k, 101)) % 1;
        const x = TAXI.x + (hash(k, 102) - 0.5) * 1.5, z = TAXI.z + (hash(k, 103) - 0.5) * 3.6;
        parts.puff(x, 1.1 + ph * 1.8 * (0.6 + k0), z, 0.3 + 0.35 * (1 - ph), 0.9, 0.35, 0.06, 0.5 * k0 * (1 - ph * 0.7), 1, k * 0.13);
        if (k % 2 === 0) parts.puff(x, 2.2 + ph * 5, z, 0.7 + ph * 2.5, 0.12, 0.1, 0.09, 0.6 * k0 * (1 - ph), 0, k * 0.27);
      }
    }
    // your roof: the iron burns through, glowing drips fall in front of you, the post burns through
    const tr = t - (B.ironRoof - LAND.iron);
    if (tr > -0.4) {
      const bp = shelter.roofPoint(BURN_C.x, BURN_C.y, P2);
      if (tr > -0.3 && tr < 0) { parts.puff(bp.x, bp.y + 0.05, bp.z, 0.25, 3, 1.3, 0.25, 1, 3, 0.4); }
      for (let k = 0; k < 7; k++) {
        const per = 0.5 + 0.3 * hash(k, 111), age = ((tr + hash(k, 112) * per) % per + per) % per;
        if (tr < 0.2) continue;
        const x = bp.x + (hash(k, 113) - 0.5) * 0.5, z = bp.z + (hash(k, 114) - 0.5) * 0.4;
        const y = bp.y - 4.9 * age * age;
        if (y > 0.15) parts.streak(x, y + 0.1, z, x, y, z, 0.012, 3, 1.2, 0.2, 1);
        else if (age < per) parts.puff(x, 0.14, z, 0.14, 2.6, 1.0, 0.2, 0.9, 1, k * 0.2);
      }
      for (let k = 0; k < 8; k++) { const ph = (t * 1.1 + k / 8) % 1; parts.puff(bp.x, bp.y + 0.1 + ph * 1.5, bp.z, 0.1 + ph * 0.5, 0.15, 0.13, 0.12, 0.45 * (1 - ph) * smooth(0, 0.6, tr), 0, k * 0.3); }
      // sparks off the post as it burns through
      if (tr > 0.2 && tr < 1.2) for (let k = 0; k < 12; k++) {
        const q = ((tr * 2.5 + k / 12) % 1) * 0.4;
        const a = hash(k, 121) * 3.14 + 1.6;
        parts.streak(SHELTER.post.x, 1.35, SHELTER.post.z, SHELTER.post.x + Math.cos(a) * 3 * q, 1.35 + 1.5 * q - 4.9 * q * q, SHELTER.post.z + Math.sin(a) * 3 * q, 0.005, 3, 1.4, 0.3, 1 - q / 0.4);
      }
      o.shake += 0.7 * smooth(1.05, 1.15, tr) * Math.exp(-Math.max(0, tr - 1.1) / 0.4);
      o.look = 15 * smooth(0.1, 0.6, tr) * (1 - smooth(2.4, 3.2, tr));
    }
  }

  function fxGlass(t, v, camera, o) {
    const D = stormD(v);
    SU.uStormD.value = D;
    SU.uTowerStrip.value = smooth(B.glassTower - LAND.glass - 0.7, B.glassTower - LAND.glass + 1.6, t);
    SU.uGlitN.value = smooth(0, 9, t);
    // the storm's front: a glittering wall across the street at D, its top in view, billowing
    const H = 26 + 0.22 * Math.max(D, 0);
    const near = clamp(1 - D / 12);
    for (let k = 0; k < 700; k++) {
      const x = -14 + hash(k, 131) * 40;
      const u = hash(k, 132);
      const y = Math.pow(u, 0.8) * H * (0.75 + 0.3 * hash(k, 133)) + 0.2;
      const depth = Math.pow(hash(k, 134), 0.7) * 30;
      const z = -D - depth + 2.5 * Math.sin(t * 1.5 + k);
      if (-z < 0.8) continue;
      const roll = (t * 0.6 + hash(k, 135)) % 1;
      const sz = 2.5 + 5 * hash(k, 136) + depth * 0.15;
      const br = 0.75 + 0.35 * hash(k, 137);
      const top = y / H;
      const lt = Math.pow(top, 1.5);
      parts.puff(x, y + roll * 3, z, sz * (1 + D / 120), (0.1 + 1.25 * lt) * br, (0.14 + 1.35 * lt) * br, (0.24 + 1.5 * lt) * br, 0.9 * (1 - 0.5 * depth / 30), 4, k * 0.07);
    }
    // glints in the wall
    for (let k = 0; k < 500; k++) {
      const x = -10 + hash(k, 141) * 32, y = Math.pow(hash(k, 142), 1.5) * H, z = -D - hash(k, 143) * 25 + 1;
      if (-z < 0.8) continue;
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 25 + k * 7.1), 4);
      parts.puff(x, y, z, 0.25 + 0.002 * -z, 2.5, 2.8, 3.2, tw, 3, k * 0.1);
    }
    // the tower's panels flying off, and shop fronts' signs and awning rags torn off as the front reaches them
    const ts = t - (B.glassTower - LAND.glass - 0.7);
    if (ts > 0 && ts < 5) for (let k = 0; k < 120; k++) {
      const born = hash(k, 151) * 2.4, age = ts - born;
      if (age < 0 || age > 2.5) continue;
      const x0 = TOWER.x + (hash(k, 152) - 0.5) * TOWER.w, y0 = TOWER.h * (0.25 + 0.75 * hash(k, 153)), z0 = TOWER.z + TOWER.d / 2;
      parts.piece(x0 + 6 * age * (hash(k, 154) - 0.5), y0 - 3 * age * age + 8 * age, z0 + 40 * age, age * 4, k, age * 6, 2.2, 0.08, 1.4, [0.45, 0.6, 0.85]);
    }
    for (const s of SHOPS) {
      const zf = -s.z;
      if (zf < 8 || zf > 140) continue;
      const age = (D < zf ? (zf - D) / 12 : -1);
      if (age < 0 || age > 1.6) continue;
      for (let k = 0; k < 8; k++) {
        const y0 = 2.6 + 2 * hash(k, s.seed), q = age;
        const x = s.x - s.side * (1.5 + 3 * q * hash(k + 9, s.seed)), y = y0 + 4 * q - 2 * q * q, z = s.z + (hash(k + 5, s.seed) - 0.5) * s.w + 26 * q * q + 8 * q;
        if (z > -1.5) continue;
        parts.piece(x, y, z, q * 6 + k, k, q * 9, k < 4 ? 0.9 : 0.4, 0.03, k < 4 ? 0.7 : 0.3, k < 4 ? s.awn[0] : s.sign);
      }
    }
    // the light dims and the sideways rain thickens; at the end the storm fills the frame
    const fill = smooth(4, -0.5, D);
    o.veil = [0.82, 0.9, 1.0, 0.85 * fill];
    o.shake += 0.25 * smooth(3, 9, t) + 0.8 * fill;
    // the roof torn off: look up after it
    const tr = t - (B.glassRoof - LAND.glass);
    o.look = 16 * smooth(0.1, 0.6, tr);
    o.ahead = 0.2 + 0.8 * smooth(30, 4, D);
    o.stormD = D;
  }

  // the boot warm-up and every frame: reset everything a world sets, then pose world i
  function setStop(i, v, camera) {
    const st = STOPS[i], key = st.key, t = v - st.land;
    LU.uT.value = t; LU.uV.value = v;
    const L = setLook(key, t, lights);
    SU.uKind.value = KIND[key]; SU.uLT.value = t;
    SU.uAcid.value = 0; SU.uBurn.value = 0; SU.uStormD.value = 1e4; SU.uBurst.value = -1; SU.uTowerStrip.value = 0; SU.uFaces.value = 0;
    SU.uFrostN.value = 0; SU.uChipN.value = 0; SU.uIronN.value = 0; SU.uGlitN.value = 0; SU.uFireRoad.value.set(0, 0, 0, 0);
    street.lampHead.emissiveIntensity = key === 'titan' ? 1.2 : 0.4;
    people.near.forEach((n) => n.f.setRim(0, 0, 0));
    const o = { exp: L.exp, shake: 0, look: 0, veil: [1, 1, 1, 0], jolt: 0, ahead: 1, stormD: 1e4 };
    parts.begin();
    shelter.update(v, KIND[key], t);
    props.update(key, t, v);
    people.update(key, t, v);
    if (key === 'venus') fxVenus(t, v, camera, o);
    else if (key === 'titan') fxTitan(t, v, camera, o);
    else if (key === 'neptune') fxNeptune(t, v, camera, o);
    else if (key === 'iron') fxIron(t, v, camera, o);
    else fxGlass(t, v, camera, o);
    rain.update(key, t, camera, { stormD: o.stormD, ahead: o.ahead, dens: key === 'glass' ? 1 : 1 });
    parts.end();
    return o;
  }
  // the camera's look-up (deg) and shake for world i at v: pure, so the camera is placed before the world is posed
  function camFx(i, v) {
    const key = STOPS[i].key, t = v - STOPS[i].land;
    let look = 0, shake = 0;
    if (key === 'venus') look = 14 * smooth(B.venusPits - 0.25, B.venusPits + 0.45, v) * (1 - smooth(LAND.titan - 0.55, LAND.titan + 0.1, v));
    else if (key === 'titan') { const ft = t - (B.titanFire - LAND.titan); shake = 0.6 * smooth(-0.05, 0.15, ft) * (1 - smooth(0.4, 2.2, ft)); }
    else if (key === 'neptune') {
      const tc = B.nepCrack - LAND.neptune, ca = t - tc, tv = B.nepVolley - LAND.neptune;
      shake = 1.4 * Math.exp(-Math.max(0, ca) / 0.25) * (ca > 0 ? 1 : 0) + 0.25 * smooth(tv - 0.1, tv + 0.2, t) * Math.exp(-Math.max(0, t - tv) / 0.6);
      look = 15 * smooth(tc + 0.25, tc + 0.75, t) * (1 - smooth(8.15, 8.75, t));
    } else if (key === 'iron') {
      const tr = t - (B.ironRoof - LAND.iron);
      shake = 0.7 * smooth(1.05, 1.15, tr) * Math.exp(-Math.max(0, tr - 1.1) / 0.4);
      look = tr > -0.4 ? 15 * smooth(0.1, 0.6, tr) * (1 - smooth(2.4, 3.2, tr)) : 0;
    } else {
      const D = stormD(v);
      shake = 0.25 * smooth(3, 9, t) + 0.8 * smooth(4, -0.5, D);
      look = 16 * smooth(0.1, 0.6, t - (B.glassRoof - LAND.glass));
    }
    return { look, shake };
  }
  return { setStop, camFx, sky, rain, parts, shelter, people, props };
}
