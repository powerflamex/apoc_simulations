// Cars on the avenue, two lanes each side of the plaza: coming up from the harbour on one side, going down to it on the other.
// The traffic is already stopping on frame 0 (everyone is looking at Mars) and stands still from ~1.5 s, hazards blinking.
//   0:06  the ground jolts: they rock on their springs
//   0:09  the street down to the harbour is steep (22 m in 95 m): the shaking and Mars's pull (out to sea) set the cars on the
//         slope sliding down it, nose or tail first, piling up at the bottom by the quay
//   0:21 / 0:24  the pieces of Phobos that land on the right-hand road throw the nearest car (a tumbling arc toward you) and set
//         the ones round them alight
//   0:33.4 on  the heat: paint blisters, then they catch fire, the far ones (nearer the fire) first
// Every car's path is worked out once at load (1/120 s steps), so a car never jumps.
import * as THREE from 'three';
import { makeFleet } from './cars.js';
import { rng, smooth, clamp } from './util.js';
import { LANES, QUAY, CAM0, SLOPE_A, groundY } from './layout.js';
import { VIDEO_DURATION, B, HITS } from './timeline.js';

const TAXI = [0xf0c030, 0xf0c030];
const PAINT = [0xe8e8e8, 0xd02a2a, 0x2a5ab0, 0x9aa0a8, 0x1c2e4a, 0x111111, 0xf0f0f0, 0xc9c2b0, 0x30a06e, 0xe87a2a, 0x5a2a6a, 0x80c0e0];
const DT = 1 / 120, V0 = -1.5, SP0 = 7.5;
const Z_END = QUAY + 15;               // the bottom of the street (the quay's paving starts at QUAY + 12)

export const CARS = [];
{
  const R = rng(4242);
  const add = (x, z, dir) => {
    const taxi = R() < 0.2;
    CARS.push({ x, z, dir, yaw: dir > 0 ? Math.PI : 0, taxi, col: taxi ? TAXI[0] : PAINT[Math.floor(R() * PAINT.length)], kind: taxi ? 0 : [0, 1, 2, 2, 3][Math.floor(R() * 5)] });
  };
  for (const x of LANES) {
    for (let z = 260 - R() * 8; z > Z_END + 2; z -= 11 + R() * 8) add(-x, z, 1);
    for (let z = 260 - R() * 8; z > Z_END + 2; z -= 11 + R() * 8) add(x, z, -1);
  }
  CARS.forEach((c, i) => {
    c.i = i; c.ph = R() * 10;
    const n = Math.ceil((VIDEO_DURATION + 0.3 - V0) / DT);
    const zs = new Float32Array(n + 1), sps = new Float32Array(n + 1);
    const ts = -0.4 + 1.4 * (c.ph % 1);
    let z = c.z - c.dir * SP0 * 1.2, sp = SP0;
    for (let q = 0; q <= n; q++) {
      const v = V0 + q * DT;
      const tgt = v > ts ? 0 : SP0;
      sp += (tgt - sp) * (1 - Math.exp(-DT / (tgt === 0 ? 0.5 : 0.9)));
      if (tgt === 0 && sp < 0.05) sp = 0;
      zs[q] = z; sps[q] = sp;
      z += c.dir * sp * DT;
    }
    c.zs = zs; c.sps = sps; c.tStop = ts;
    c.zPark = zs[n];
    c.fireSeed = R();
  });
  // ---- the slide (0:09): the cars on the slope, lane by lane, lowest first, each stops a car length above the one below ----
  for (const x of [-LANES[1], -LANES[0], LANES[0], LANES[1]]) {
    const lane = CARS.filter((c) => c.x === x && c.zPark < SLOPE_A - 3).sort((a, b) => a.zPark - b.zPark);
    let floor = Z_END;
    for (const c of lane) {
      c.slide = { t: B.slide + 0.25 * ((c.ph * 3.7) % 1) + 0.03 * (SLOPE_A - c.zPark) * 0.08, zEnd: Math.max(floor, -1e9), a: 1.6 + 0.8 * ((c.ph * 1.3) % 1), spin: (((c.ph * 5.1) % 1) - 0.5) * 0.9 };
      c.slide.zEnd = floor;
      if (c.slide.zEnd > c.zPark - 0.5) { c.slide = null; floor = c.zPark + 5.0; }   // (it is already at the pile)
      else floor += 5.0;
    }
  }
  // ---- the fires: from the hits on the road, then the heat (far ones first) ----
  CARS.forEach((c) => {
    c.tFire = 1e9;
    for (const h of HITS) { const d = Math.hypot(c.x - h.x, c.zPark - h.z); if (d < 13 * h.big) c.tFire = Math.min(c.tFire, h.t + 0.3 + 0.08 * d); }
    const dist = Math.hypot(c.x - CAM0.x, c.zPark - CAM0.z);
    c.tFire = Math.min(c.tFire, B.heat + 2.6 + clamp((140 - dist) / 140) * 6 + 0.5 * ((c.ph * 2.3) % 1));
  });
}
const sample = (a, v) => { const f = clamp((v - V0) / DT, 0, a.length - 1.001), k = Math.floor(f), u = f - k; return a[k] * (1 - u) + a[k + 1] * u; };
export function carZ(c, v) {
  let z = sample(c.zs, v);
  if (c.slide && v > c.slide.t) { const t = v - c.slide.t; z = Math.max(c.slide.zEnd, z - 0.5 * c.slide.a * t * t); }
  return z;
}
export const carSp = (c, v) => sample(c.sps, v);

// ---- the throws: the nearest car to each road hit, flung in a tumbling arc toward you ----
export const FLIGHTS = [];
{
  const used = new Set();
  const SPEC = [{ hit: 2, v: [-3, 13, 12], w: [2.2, 1.4, 1.6] }, { hit: 3, v: [-5, 11, 15], w: [1.6, 2.4, 2.6] }];
  for (const sp of SPEC) {
    const h = HITS[sp.hit];
    let best = null, bd = 1e9;
    for (const c of CARS) { if (used.has(c.i) || Math.sign(c.x) !== Math.sign(h.x)) continue; const d = Math.abs(c.x - h.x) * 2 + Math.abs(carZ(c, h.t) - h.z); if (d < bd) { bd = d; best = c; } }
    if (best) {
      used.add(best.i);
      const z0 = carZ(best, h.t), y0 = groundY(z0);
      const tL = (sp.v[1] + Math.sqrt(sp.v[1] * sp.v[1] + 19.6 * 0.5)) / 9.8;
      FLIGHTS.push({ c: best, t: h.t + 0.03, v: sp.v, w: sp.w, x0: best.x, z0, y0, tL });
    }
  }
}
const FLIGHT_OF = new Map(FLIGHTS.map((f) => [f.c.i, f]));

export function makeTraffic(scene, ctx) {
  const fleet = makeFleet(scene, CARS.length, ctx);
  for (const c of CARS) fleet.color(c.i, c.col, c.kind);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const black = new THREE.Color(0.04, 0.035, 0.03), tc = new THREE.Color();
  return {
    frame(v, s, glows, smoke, fire) {
      const hz = s.hz || {};
      const sh = hz.shake || 0;
      for (const c of CARS) {
        let z = carZ(c, v), sp = carSp(c, v), x = c.x;
        if (z > 285) { fleet.set(c.i, zero, false); continue; }
        const braking = v > c.tStop ? Math.exp(-(v - c.tStop) / 0.6) * (sp > 0.1 ? 1 : 0.3) : 0;
        let gy = groundY(z);
        const slope = (groundY(z - 1) - groundY(z + 1)) / 2;
        let rx = -0.015 * braking + Math.atan(slope) * (c.dir > 0 ? -1 : 1);
        let ry = c.yaw, rz = 0;
        // the shaking: rocking on the springs
        if (sh > 0) {
          rx += sh * 0.035 * Math.sin(v * 17 + c.ph * 3);
          rz += sh * 0.05 * Math.sin(v * 11 + c.ph);
          gy += sh * 0.04 * Math.abs(Math.sin(v * 15 + c.ph * 2));
          x += sh * 0.06 * Math.sin(v * 21 + c.ph * 5);
        }
        // sliding: it slews round a little as it goes, and jolts to a stop on the pile
        if (c.slide && v > c.slide.t) {
          const t = v - c.slide.t, tEnd = Math.sqrt(2 * Math.max(0, c.zPark - c.slide.zEnd) / c.slide.a);
          const u = clamp(t / Math.max(tEnd, 0.1));
          ry += c.slide.spin * smooth(0, 1, u);
          x += c.slide.spin * 0.9 * smooth(0, 1, u);
          if (t > tEnd) { const j = Math.exp(-(t - tEnd) / 0.25); rx += 0.12 * j * Math.sin((t - tEnd) * 18); }
        }
        const fl = FLIGHT_OF.get(c.i);
        let airborne = false;
        if (fl && v > fl.t) {
          const t = Math.min(v - fl.t, fl.tL);
          x = fl.x0 + fl.v[0] * t; z = fl.z0 + fl.v[2] * t;
          gy = Math.max(groundY(z) + 0.1, fl.y0 + fl.v[1] * t - 4.9 * t * t);
          e.set(fl.w[0] * t, c.yaw + fl.w[1] * t, fl.w[2] * t, 'YXZ');
          q.setFromEuler(e);
          m4.compose(p.set(x, gy, z), q, one);
          fleet.set(c.i, m4, false);
          airborne = true;
        }
        // pushed by a hit beside it: a shove and a roll
        for (const h of HITS) {
          const t = v - h.t;
          if (t < 0 || airborne) continue;
          const d = Math.hypot(x - h.x, z - h.z);
          if (d > 16 * h.big) continue;
          const k = smooth(16 * h.big, 3, d) * smooth(0, 0.25, t);
          const dx2 = (x - h.x) / Math.max(d, 1), dz2 = (z - h.z) / Math.max(d, 1);
          x += dx2 * 1.6 * k; z += dz2 * 1.6 * k;
          rz += 0.25 * k * Math.sign(dx2 || 1); gy += 0.15 * k * Math.exp(-t / 0.4);
        }
        if (!airborne) {
          e.set(rx, ry, rz); q.setFromEuler(e);
          m4.compose(p.set(x, gy, z), q, one);
          fleet.set(c.i, m4, false);
        }
        const burn = smooth(c.tFire + 0.8, c.tFire + 5, v);
        fleet.color(c.i, tc.set(c.col).lerp(black, burn), c.kind);
        if (!airborne) {
          // tail lights while braking, then the hazards
          for (const sd of [-1, 1]) {
            const w = 0.72, rear = 2.3, fx = c.dir;
            const blink = v > c.tStop + 0.6 ? (Math.sin(v * 7 + c.ph) > 0 ? 1 : 0.15) : 0.35 + 1.2 * braking;
            const ok = 1 - smooth(c.tFire, c.tFire + 0.8, v);
            glows.add(x + sd * w, gy + 0.74, z - fx * rear, 0.3, 2.6 * blink * ok, 0.5 * blink * ok, 0.06 * blink * ok);
          }
        }
        // fire: flames from the cabin and engine, black smoke
        const ff = smooth(c.tFire, c.tFire + 1.6, v);
        if (ff > 0 && fire) {
          for (let q3 = 0; q3 < 4; q3++) {
            const along = (q3 - 1.5) * 0.95 * c.dir;
            const hh = (2.0 + 2.6 * ff) * (0.75 + 0.35 * Math.sin(v * (2.1 + q3) + c.fireSeed * 20 + q3));
            fire.add(x + (q3 % 2 ? 0.3 : -0.3), gy + 0.6, z + along, 2.0 * (0.6 + 0.4 * ff), hh, ff * (0.9 + 0.2 * (q3 % 2)), c.fireSeed + q3 * 0.13);
          }
          glows.add(x, gy + 1.6, z, 3.5 + 2 * ff, 2.2 * ff, 0.7 * ff, 0.15 * ff);
          const near = Math.hypot(x - CAM0.x, z - CAM0.z);
          if (smoke && near < 160) for (let q3 = 0; q3 < 4; q3++) {
            const T = 3.0, age = ((v - c.tFire) + q3 * T / 4 + c.fireSeed * T) % T;
            if (v - c.tFire < age) continue;
            smoke.puff(x + 0.6 * Math.sin(q3 + c.ph) + 0.4 * age, gy + 2.2 + 2.8 * age, z + 0.2 * age, 0.8 + 1.1 * age, 0.7 * ff * (1 - age / T), 0.12, 0, (c.i * 0.13 + q3 * 0.21) % 1);
          }
        }
      }
      fleet.commit();
    },
  };
}
