// The whole scene at video time v: world.frame(v, camera) poses everything for the stop on screen and returns what the
// camera and the post pass need. Every stop has its own place (PLACES in layout.js): the beach, the pier, an 8th-floor
// balcony, the roof of the tallest tower, the top of the mountain, a plane; the wave always reaches you there.
import * as THREE from 'three';
import { makeSky } from './sky.js';
import { makeLand, makeMountain } from './land.js';
import { makeWave, makeSea, makeWaterMaterial } from './wave.js';
import { makeTown, facadeMat } from './town.js';
import { makePlaces } from './places.js';
import { makeCrowd } from './crowd.js';
import { makeParts } from './parts.js';
import { makeSmoke } from './smoke.js';
import { PEOPLE, personPose } from './people.js';
import { STOPS, stopAt, frontD } from './timeline.js';
import { BUILDINGS, DECO, PIER, WHEEL, HOTEL, STALLS, BUS, PALMS, groundY, SEA, WALL_Z, DECK, FLOOR, PLACES } from './layout.js';
import { smooth, clamp, lerp } from './util.js';

const hash = (i, s) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
// the Sun: behind you and to the right, well up, so the wave's face and the people are lit
export const SUN_DIR = new THREE.Vector3(0.42, 0.68, 0.6).normalize();
// fair-weather clouds far out over the sea, 6-7.5 km up (seen from the ground)
const CLOUDS = Array.from({ length: 30 }, (_, k) => {
  const d = 12000 + hash(k, 1.1) * 28000, b = (hash(k, 2.3) * 2 - 1) * 0.5;
  return { x: Math.sin(b) * d, z: -Math.cos(b) * d, y: 6000 + hash(k, 3.7) * 1500, r: 900 + hash(k, 4.9) * 1300, seed: hash(k, 5.3) };
});
// cumulus 1.5-2.5 km up, far below the plane
const LOW_CLOUDS = Array.from({ length: 150 }, (_, k) => {
  const z = -27500 - Math.pow(hash(k, 7.1), 0.8) * 60000, half = 0.5 * (-26000 - z) + 3000;
  return { x: 1000 + (hash(k, 7.7) * 2 - 1) * half, z, y: 1600 + hash(k, 8.3) * 900, r: 500 + hash(k, 8.9) * 900, seed: hash(k, 9.7) };
});

export function makeWorld(scene) {
  const plainMat = (color, rough = 0.9, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  const glowMat = (color) => new THREE.MeshBasicMaterial({ color });
  const shadowy = (m) => { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; return m; };

  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 48, bottom: -48, near: 10, far: 900 });
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0xa9c6ee, 0xc9b28c, 1.15);
  scene.add(hemi);

  const sky = makeSky();
  scene.add(sky.mesh);
  const s = sky.u;
  s.uSunD.value.copy(SUN_DIR); s.uSunR.value = 0.0047 * 2; s.uSunI.value = 3; s.uAur.value = 0.1; s.uGlare.value = 0.3;
  s.uCloudLit.value.setRGB(1.02, 1.02, 1.0); s.uCloudDark.value.setRGB(0.72, 0.77, 0.84); s.uCloudH.value = 2200; s.uStreak.value = 0.6;
  s.uDeck.value = 0; s.uNight.value = 0;

  makeLand(scene, { plainMat, shadowy });
  makeMountain(scene);
  const wave = makeWave(scene);
  const seaW = makeWaterMaterial();
  seaW.u.uSea.value = 1;
  makeSea(scene, seaW.mat);
  const town = makeTown(scene, { plainMat, shadowy, glowMat });
  const places = makePlaces(scene, { plainMat, shadowy, glowMat, facadeMat: () => facadeMat(plainMat) });
  const crowd = makeCrowd(scene, PEOPLE.length, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
  PEOPLE.forEach((p, i) => crowd.color(i, ...p.col));
  const parts = makeParts(scene, 12000);
  const smoke = makeSmoke(scene, 3200);
  smoke.mat.uniforms.uLight.value.setRGB(1.55, 1.6, 1.68);
  smoke.mat.uniforms.uSun.value.copy(SUN_DIR);
  for (const u of [wave.u, seaW.u]) {
    u.uSun.value.copy(SUN_DIR); u.uSunC.value.setRGB(1.0, 0.95, 0.86); u.uAmb.value.setRGB(0.5, 0.6, 0.75);
    u.uTop.value.setRGB(0.16, 0.36, 0.72); u.uHor.value.setRGB(0.46, 0.6, 0.76); u.uHaze.value.setRGB(0.82, 0.87, 0.92); u.uHazeK.value = 0.000034;
  }
  // how far the toe runs ahead of the water at your height, per stop (m)
  const LEAD = STOPS.map((st, i) => {
    if (i === 0 || i === 4) return 0;          // (stop 1 keeps its own; on the mountain the hit is the water reaching your feet)
    const P = PLACES[i];
    const base = i === 4 ? SEA : Math.max(groundY(P.x, P.z - 30), SEA);
    const hRel = clamp((P.y - base) / (st.H * (i === 4 ? 1.05 : 1)), 0.02, 0.97);
    return wave.lead(st.curl, hRel) * st.H;
  });
  let lastStop = -1;

  return {
    sky, wave, town, crowd, parts, smoke, LEAD,
    // returns { st, D, H, crestY, crestD, crestAng, shake, near, P }
    frame(v, camera) {
      const i = stopAt(v), st = STOPS[i], H = st.H, P = PLACES[i];
      const small = i === 0;
      // the reference point the wave's distance is measured from (stop 1 keeps its own: z = 0 on the boardwalk)
      const refZ = small ? 0 : P.z, refX = small ? 0 : camera.position.x;
      const toeD = (t) => frontD(st, t) - LEAD[i];
      const D = toeD(v);
      const reachT = (z) => {
        // when the toe got to z (video time), or null if it hasn't yet
        const need = refZ - z;
        if (D > need) return null;
        let a = st.t0 - 1.2, b = v;
        if (toeD(a) <= need) return a;
        for (let k = 0; k < 28; k++) { const m = (a + b) / 2; if (toeD(m) > need) a = m; else b = m; }
        return b;
      };
      if (i !== lastStop) { places.setVisible(i); lastStop = i; }
      parts.begin(); smoke.begin();
      parts.mat.uniforms.uT.value = v; smoke.mat.uniforms.uTime.value = v;
      // ---- sky and light (a deeper sky up at the plane's height) ----
      const hiK = i === 5 ? 1 : 0;
      s.uTop.value.setRGB(lerp(0.13, 0.05, hiK), lerp(0.34, 0.2, hiK), lerp(0.74, 0.62, hiK));
      s.uLow.value.setRGB(lerp(0.58, 0.55, hiK), lerp(0.74, 0.7, hiK), lerp(0.92, 0.9, hiK));
      s.uHaze.value.setRGB(0.84, 0.88, 0.92); s.uHazeK.value = 0.55;
      s.uCloud.value = i === 5 ? 0 : 0.32;
      s.uT.value = v; s.uDrift.value.set(v * 3, -v * 2);
      s.uPx.value = (2 * Math.tan((camera.fov * Math.PI / 180) / 2)) / 1920;
      const cp = camera.position;
      // the shadow map follows you (30 m in front of where you stand, at your level)
      const fwd = new THREE.Vector3(Math.sin(P.yaw * Math.PI / 180), 0, -Math.cos(P.yaw * Math.PI / 180));
      sun.target.position.set(cp.x + fwd.x * 30, i === 5 ? cp.y : Math.max(groundY(cp.x + fwd.x * 30, cp.z + fwd.z * 30), cp.y - 30), cp.z + fwd.z * 30);
      sun.position.copy(sun.target.position).addScaledVector(SUN_DIR, 400);
      // ---- the wave ----
      const seed = 1.3 + i * 2.17;
      wave.set(H, Math.max(D, -1.2 - LEAD[i]), st.curl, v, seed, { stopAtWall: small, cam: { x: refX, z: refZ }, cap: i === 4 });
      wave.u.uMud.value = small ? 0.75 : i === 1 ? 0.35 : 0.08;
      wave.u.uFoamK.value = small ? 1.25 : i === 5 ? 0.3 : 1;
      seaW.u.uT.value = v; seaW.u.uH.value = 1;
      // the crest straight ahead of you (for the camera and the people)
      const mid = wave.crest[Math.floor(wave.NL / 2)];
      const crestY = mid.y, crestD = Math.max(1, cp.z - mid.z);
      const crestAng = Math.atan2(crestY - cp.y, crestD) * 180 / Math.PI;
      // ---- spray blowing off the crest, white water churning along the toe ----
      const sz0 = (i === 5 ? 0.035 : 0.1) * H + 0.25;
      const yawR = P.yaw * Math.PI / 180;
      const inView = (x, z, m) => Math.abs(Math.atan2(x - cp.x, cp.z - z) - yawR) < 0.33 + m;
      for (let r = 2; r < wave.NL - 2; r += 4) {
        const c = wave.crest[r], t = wave.toe[r];
        if (!inView(c.x, c.z, 0.15)) continue;
        if (!small) for (let k = 0; k < 3; k++) {
          const ph = (v * (0.5 + 0.3 * hash(r, k)) + hash(r, k + 7)) % 1;
          const rr = sz0 * (0.8 + 1.8 * ph);
          smoke.puff(c.x + (hash(r, k + 3) - 0.5) * sz0 * 2, c.y + rr * 0.2 + ph * H * 0.22, c.z - ph * H * 0.25, rr, 0.55 * Math.sin(Math.PI * ph) * (st.curl > 0.5 ? 1 : 0.6), 1.0, 0, hash(r, k + 11));
        }
        // (never thinner than a few pixels: far out it is the white line on the horizon)
        const tdist = Math.hypot(t.x - cp.x, t.z - cp.z), minS = tdist * (small ? 0.0065 : 0.0042);
        for (let k = 0; k < (small ? 5 : 3); k++) {
          const ph = (v * (1.2 + 0.6 * hash(r, k + 20)) + hash(r, k + 21)) % 1;
          const sz = Math.max((small ? 0.7 : Math.min(0.07 * H + 0.5, 14)) * (0.6 + 0.8 * ph), i < 2 ? minS * (0.8 + 0.5 * ph) : 0);
          parts.add(t.x + (hash(r, k + 22) - 0.5) * sz * 2, t.y + Math.min(sz * (0.25 + 0.6 * ph), (small ? 1.6 : 0.6 * H) + 0.2), t.z + sz * 0.3, sz, 0, 0.5, 0, 0, 1.15, 1.15, 1.15, (i < 2 ? 0.85 : 0.6) * Math.sin(Math.PI * (0.15 + 0.7 * ph)), hash(r, k + 23));
        }
      }
      // ---- white water bursting up the fronts of what the wall hits ----
      const burst = (x, y0, z, w, top, tp, seedB, n = 7) => {
        if (tp === null) return;
        const dt = v - tp;
        if (dt < 0 || dt > 2.6) return;
        for (let k = 0; k < n; k++) {
          const ph = clamp(dt / 2.4 + hash(seedB, k) * 0.15);
          const h = top * Math.pow(smooth(0, 0.55, dt), 0.6);
          const rr = (0.12 * top + 0.5) * (0.7 + 1.4 * ph);
          smoke.puff(x + (hash(seedB, k + 1) - 0.5) * w, y0 + h * (0.45 + 0.55 * hash(seedB, k + 2)) - ph * top * 0.25, z + rr * 0.3, rr, 0.75 * (1 - smooth(0.6, 1, ph)), 1.0, 0, hash(seedB, k + 3));
        }
      };
      if (i === 1) {
        // the pier: up the stalls, the bus, the arcade, the wheel's base
        for (const stl of STALLS) burst(stl.x, PIER.deck, stl.z - 1.2, 3, 7, reachT(stl.z - 1.2), 300 + stl.i, 5);
        burst(BUS.x, PIER.deck, BUS.z - BUS.len / 2, 4, 9, reachT(BUS.z - BUS.len / 2), 333, 6);
        for (const z of [-205, -240, -268, -400]) burst((PIER.x0 + PIER.x1) / 2, PIER.deck, z - 12, 14, 14, reachT(z - 12), 500 + z);
      } else if (i === 2) {
        // the balcony: up the wing below you, the hotel's front, the pier and the wheel
        const wz = HOTEL.wing.z0;
        burst((HOTEL.wing.x0 + HOTEL.wing.x1) / 2, DECK, wz, 12, 26, reachT(wz), 401, 9);
        burst(HOTEL.wing.x0 - 2, DECK, wz + 6, 4, 24, reachT(wz + 6), 402, 6);
        for (const z of [-205, -240, -268, -400]) burst((PIER.x0 + PIER.x1) / 2, PIER.deck, z - 12, 14, 40, reachT(z - 12), 500 + z);
        burst(WHEEL.x, PIER.deck, WHEEL.z, 26, 45, reachT(WHEEL.z - 2), 777);
      } else if (i === 3) {
        // the roof: white water up every tower it hits, and up the face of yours
        BUILDINGS.forEach((b, k) => { if (b.kind === 2 && inView(b.x, b.z, 0.1)) burst(b.x, b.y, b.z - b.d / 2, b.w, Math.min(H * 1.1, b.h + 0.4 * H), reachT(b.z - b.d / 2), k, 6); });
        burst(DECO.x, 0, DECO.z - 26, 50, 520, reachT(DECO.z - 26), 999, 9);
      }
      // ---- the 3 ft bore hits the seawall under you: a sheet of spray shoots up into your face ----
      let near = 0;
      if (small) {
        const tw = reachT(WALL_Z - 0.4);
        if (tw !== null) {
          const dt = v - tw;
          near = smooth(0.1, 0.6, dt);
          for (let k = 0; k < 900; k++) {
            const a = hash(k, 31.1), b = hash(k, 32.2), c = hash(k, 33.3);
            const t0 = c * 0.55, u = dt - t0;
            if (u < 0 || u > 1.7) continue;
            const vy = 8.5 + 6 * b, vz = 0.6 + 2.2 * a;
            const y = 2.4 + vy * u - 4.9 * u * u, z = WALL_Z - 0.6 - 2.5 * hash(k, 34.4) + vz * u;
            if (y < 1.8) continue;
            const x = (a * 2 - 1) * (1.2 + 3.5 * hash(k, 35.5) + 2 * u);
            parts.add(x, y, z, 0.1 + 0.45 * u + 0.25 * b, 0, vy - 9.8 * u, vz, b < 0.5 ? 1 : 0, 1.0, 1.0, 1.0, 0.9 * (1 - smooth(1.1, 1.7, u)), c);
          }
          for (let k = 0; k < 40; k++) {
            const ph = clamp((dt - hash(k, 41) * 0.35) / 1.3);
            if (ph <= 0) continue;
            const x = (hash(k, 42) * 2 - 1) * 6;
            smoke.puff(x, 3 + ph * 8 * (0.6 + 0.4 * hash(k, 44)), WALL_Z - 1.5 - 2 * hash(k, 45) + ph * 2.5, 0.7 + 2.4 * ph, 0.85 * (1 - smooth(0.75, 1, ph)), 1.0, 0, hash(k, 43));
          }
        }
      }
      // ---- clouds ----
      if (i === 5) {
        for (const c of LOW_CLOUDS) for (let k = 0; k < 4; k++) smoke.puff(c.x + (hash(k, c.seed) - 0.5) * c.r * 2.2, c.y + hash(k, c.seed + 1) * c.r * 0.3, c.z + (hash(k, c.seed + 2) - 0.5) * c.r, c.r * (0.6 + 0.5 * hash(k, c.seed + 3)), 0.9, 1.0, 0, c.seed + k, 0.45);
      } else {
        for (const c of CLOUDS) for (let k = 0; k < 6; k++) smoke.puff(c.x + (hash(k, c.seed) - 0.5) * c.r * 3, c.y + hash(k, c.seed + 1) * c.r * 0.15, c.z + (hash(k, c.seed + 2) - 0.5) * c.r, c.r * (0.6 + 0.5 * hash(k, c.seed + 3)), 0.8, 1.0, 0, c.seed + k, 0.22);
      }
      // ---- what stands in the bay; the places' own things ----
      const W = { i, H, D, c: st.c, v, small, reachT, hit: st.hit };
      town.frame(W);
      places.frame(W, camera);
      // ---- the people ----
      const PW = { i, v, t0: Math.max(st.t0, i === 0 ? -5 : st.t0), H, small, reachT, crestAng, hit: st.hit };
      PEOPLE.forEach((p, j) => crowd.pose(j, personPose(p, PW)));
      crowd.commit();
      parts.end(); smoke.end();
      const prox = clamp(1 - Math.max(1, frontD(st, v)) / (2.2 * H + 30));
      return { st, D, H, crestY, crestD, crestAng, near, P, shake: small ? 0.25 * near : 0.15 + 0.85 * prox * prox };
    },
  };
}
