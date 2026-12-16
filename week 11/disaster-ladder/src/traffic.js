// Cars on the avenue, two lanes each side of the neutral ground: coming toward you on one side, going away on the other, lights on.
// Every stop starts from the same street (the white between stops puts it back): the cars at their places, moving at ~9.5 m/s
// until the stop's own moment (hail, wind, the first shake...) and then braking. Every car's path is worked out once at load
// (1/120 s steps, per stop), so a car never jumps. Per stop:
//   0 storm: already stopped, hazards on; hail cracks the windscreens of the nearest three
//   1 tornado: the cars near the funnel are thrown (hero flights are hand-placed ballistic arcs, tumbling)
//   2 quake: they rock on their springs, the ones by the crack slide in
//   3 volcano: glowing rocks dent them and set the nearest alight
//   4 tsunami: the water lifts them and carries them up the street
//   5 asteroid: the heat sets them alight, nearest first
import * as THREE from 'three';
import { makeFleet } from './cars.js';
import { rng, smooth, clamp } from './util.js';
import { LANES, QUAY, CAM0, groundY } from './layout.js';
import { DUR, tornadoD } from './timeline.js';

const TAXI = [0xf0c030, 0xf0c030];
const PAINT = [0xe8e8e8, 0xd02a2a, 0x2a5ab0, 0x9aa0a8, 0x1c2e4a, 0x111111, 0xf0f0f0, 0xc9c2b0, 0x30a06e, 0xe87a2a, 0x5a2a6a, 0x80c0e0];
const DT = 1 / 120, V0 = -1.5, SP0 = 9.5;
const T_STOP = [-9, 0.5, 0.15, 0.7, 0.3, 1.4];              // when the traffic brakes, per stop (s)

export const CARS = [];
{
  const R = rng(4242);
  const add = (x, z, dir) => {
    const taxi = R() < 0.2;
    CARS.push({ x, z, dir, yaw: dir > 0 ? Math.PI : 0, taxi, col: taxi ? TAXI[0] : PAINT[Math.floor(R() * PAINT.length)], kind: taxi ? 0 : [0, 1, 2, 2, 3][Math.floor(R() * 5)] });
  };
  for (const x of LANES) {
    for (let z = 260 - R() * 8; z > -330; z -= 12 + R() * 8) add(-x, z, 1);
    for (let z = 260 - R() * 8; z > -330; z -= 12 + R() * 8) add(x, z, -1);
  }
  CARS.forEach((c, i) => {
    c.i = i; c.ph = R() * 10;
    c.zs = []; c.sps = []; c.tStop = [];
    for (let k = 0; k < 6; k++) {
      const n = Math.ceil((DUR[k] + 0.2 - V0) / DT);
      const zs = new Float32Array(n + 1), sps = new Float32Array(n + 1);
      const ts = T_STOP[k] + 0.9 * (c.ph % 1) * (k === 0 ? 0 : 1);
      let z = c.z - c.dir * SP0 * (0 - V0) * (ts <= V0 ? 0 : 1), sp = ts <= V0 ? 0 : SP0;
      for (let q = 0; q <= n; q++) {
        const v = V0 + q * DT;
        const target = v > ts ? 0 : sp > 0 || ts > V0 ? SP0 : 0;
        const tgt = v > ts ? 0 : target;
        sp += (tgt - sp) * (1 - Math.exp(-DT / (tgt === 0 ? 0.55 : 0.9)));
        if (tgt === 0 && sp < 0.05) sp = 0;
        zs[q] = z; sps[q] = sp;
        z += c.dir * sp * DT;
      }
      c.zs.push(zs); c.sps.push(sps); c.tStop.push(ts);
    }
    // the cars that catch fire (volcano rocks, asteroid heat): nearest first
    const dist = Math.hypot(c.x - CAM0.x, c.z - CAM0.z);
    c.tFire = [1e9, 1e9, 1e9, 4.0 + Math.min(2.5, Math.max(0, (dist - 8) / 25)) + 0.3 * R(), 1e9, 3.6 + Math.min(2.6, Math.max(0, (dist - 8) / 30)) + 0.3 * R()];
    c.fireSeed = R();
    c.windscreen = R() < 0.5;
  });
}
const sample = (a, v) => { const f = clamp((v - V0) / DT, 0, a.length - 1.001), k = Math.floor(f), u = f - k; return a[k] * (1 - u) + a[k + 1] * u; };
export const carZ = (c, k, lv) => sample(c.zs[k], lv);
export const carSp = (c, k, lv) => sample(c.sps[k], lv);

// the funnel's foot on the road: a point moving down the avenue toward you (x a little left of the middle)
export const FUNNEL_X = -4.0;
export const funnelAt = (lv) => ({ x: FUNNEL_X + 0.8 * Math.sin(lv * 0.5), z: CAM0.z - tornadoD(lv) });

// ---- the tornado's throws: hero flights (hand placed so each one reads) and the rest sucked up in turn ----
// [stop-local time it leaves the road, which lane/side search, velocity (m/s), spin]
const HERO = [
  { t: 1.3, lane: 9, z: -40, v: [-2, 17, 7], w: [1.6, 3.2, 1.1] },       // the first car off the road, up into the funnel
  { t: 2.5, lane: -9, z: -30, v: [5, 15, 15], w: [2.4, 1.2, 2.8] },      // flung toward you, over the neutral ground
  { t: 4.0, lane: 9, z: -17, v: [-8, 14, 20], w: [1.3, 0.8, 2.2] },      // sails over the camera
  { t: 5.5, lane: -9, z: -10, v: [9, 12, 17], w: [2.8, 1.6, 1.1] },      // cartwheels across the street to the right
];
export const FLIGHTS = [];
{
  const used = new Set();
  for (const h of HERO) {
    // the car whose road position at the throw time is nearest to the spot asked for
    let best = null, bd = 1e9;
    for (const c of CARS) {
      if (used.has(c.i) || Math.abs(c.x) < 7) continue;
      const d = Math.abs(c.x - h.lane) * 3 + Math.abs(carZ(c, 1, h.t) - h.z);
      if (d < bd) { bd = d; best = c; }
    }
    if (best) {
      used.add(best.i);
      const z0 = carZ(best, 1, h.t), y0 = groundY(z0);
      const tL = (h.v[1] + Math.sqrt(h.v[1] * h.v[1] + 19.6 * 0.5)) / 9.8;      // when it comes down again
      FLIGHTS.push({ c: best, ...h, x0: best.x, z0, y0, tL });
    }
  }
}
const FLIGHT_OF = new Map(FLIGHTS.map((f) => [f.c.i, f]));

export function makeTraffic(scene, ctx) {
  const fleet = makeFleet(scene, CARS.length, ctx);
  for (const c of CARS) fleet.color(c.i, c.col, c.kind);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const black = new THREE.Color(0.04, 0.035, 0.03), tc = new THREE.Color();
  const q2 = new THREE.Quaternion(), qa = new THREE.Quaternion(), ax = new THREE.Vector3();
  return {
    // where each windscreen crack is drawn: the nearest three cars (main.js reads it)
    cracked: [],
    frame(v, s, glows, smoke, fire) {
      const { k, lv } = s;
      const hz = s.hz || {};
      this.cracked.length = 0;
      const f = k === 1 ? funnelAt(lv) : null;
      for (const c of CARS) {
        let z = carZ(c, k, lv), sp = carSp(c, k, lv), x = c.x;
        if (z < QUAY + 13 || z > 285) { fleet.set(c.i, zero, false); continue; }
        const braking = lv > c.tStop[k] ? Math.exp(-(lv - c.tStop[k]) / 0.6) * (sp > 0.1 ? 1 : 0.3) : 0;
        let gy = groundY(z);
        const slope = (groundY(z - 1) - groundY(z + 1)) / 2;
        let rx = -0.015 * braking + 0.004 * Math.sin(lv * 13 + c.ph) * Math.min(sp / 10, 1) + Math.atan(slope) * (c.dir > 0 ? -1 : 1);
        let ry = c.yaw, rz = 0;
        // quake: rocking on the springs, the ones near the crack throw themselves about
        if (k === 2 && hz.shake) {
          const near = Math.exp(-Math.abs(x - (hz.crackX || -4.2)) / 7);
          rx += hz.shake * (0.03 + 0.05 * near) * Math.sin(lv * 17 + c.ph * 3);
          rz += hz.shake * (0.04 + 0.1 * near) * Math.sin(lv * 11 + c.ph);
          gy += hz.shake * 0.05 * Math.abs(Math.sin(lv * 15 + c.ph * 2)) * (1 + 2 * near);
          x += hz.shake * 0.08 * Math.sin(lv * 21 + c.ph * 5);
        }
        const fl = FLIGHT_OF.get(c.i);
        let airborne = false;
        if (k === 1 && fl && lv > fl.t) {
          // thrown: ballistic arc with a tumble; it lands (and stays crumpled) when it comes back down
          const t = Math.min(lv - fl.t, fl.tL);
          const lift = smooth(0, 0.35, t);
          x = fl.x0 + fl.v[0] * t; z = fl.z0 + fl.v[2] * t;
          gy = Math.max(groundY(z) + 0.1, fl.y0 + fl.v[1] * t * lift - 4.9 * t * t);
          const tm = t;
          e.set(fl.w[0] * tm * lift, c.yaw + fl.w[1] * tm, fl.w[2] * tm * lift, 'YXZ');
          q.setFromEuler(e);
          m4.compose(p.set(x, gy, z), q, one);
          fleet.set(c.i, m4, true);
          airborne = true;
        } else if (k === 1 && f && sp < 0.2 && !fl) {
          // the rest near the foot are dragged round and up
          const d = Math.hypot(x - f.x, z - f.z);
          const near = smooth(30, 9, d);
          if (near > 0.01 && lv > 0.8) {
            const sw = near * Math.min(1, (lv - 0.8) / 2);
            rz += sw * 0.5 * Math.sin(lv * 6 + c.ph);
            gy += sw * (0.4 + 2.2 * smooth(16, 6, d)) * (0.5 + 0.5 * Math.sin(lv * 3 + c.ph * 2));
            ry += sw * Math.sin(lv * 2 + c.ph) * 0.6;
            // pulled sideways toward the funnel's foot
            const toF = Math.atan2(f.z - z, f.x - x);
            x += Math.cos(toF) * sw * 1.2 * Math.min(1, (lv - 0.8) / 3); z += Math.sin(toF) * sw * 1.2 * Math.min(1, (lv - 0.8) / 3);
          }
        } else if (k === 4 && hz.wave) {
          // the water: when its front passes the car it lifts, turns and goes up the street with it
          const wf = hz.wave.zFront;                    // world z of the front (it moves toward +z)
          const dZ = z - wf;                            // < 0: the front has passed this car
          if (dZ < 0) {
            // picked up by the toe, carried up the wave's face tumbling end over end (seen in front of the water), then taken in
            const W = hz.wave, rt = (-dZ) / 26;                   // ~seconds since the front reached it
            const up = (0.05 + (0.18 + 0.3 * ((c.ph * 7.3) % 1)) * smooth(0.0, 1.3, rt)) * W.H;
            const y = Math.max(groundY(z), W.sea) + up;
            const zf = W.faceZ(up) + 2.2 - 16 * smooth(1.5, 2.4, rt);
            z = Math.max(z, zf); gy = y;
            const sp2 = 2.2 + 1.6 * ((c.ph * 3.1) % 1);
            rx += sp2 * rt * (c.ph % 2 > 1 ? 1 : -1); rz += 1.4 * rt * Math.sin(c.ph * 5); ry += 0.8 * rt * Math.cos(c.ph * 2);
          }
        }
        if (k === 5 && hz.blastZ != null && z < hz.blastZ) {
          // the asteroid's blast: flung up the street at you, tumbling (gone once past you)
          const t = (hz.blastZ - z) / 100;
          z += 34 * t + 14 * t * t; gy += 13 * t - 4.9 * t * t; x += (x < 0 ? -1 : 1) * 5 * t;
          if (z > CAM0.z - 6) { fleet.set(c.i, zero, false); continue; }
          e.set(rx + 2.6 * t * (c.ph % 2 > 1 ? 1 : -1), ry + 1.2 * t * Math.sin(c.ph * 3), rz + 1.8 * t * Math.cos(c.ph * 5), 'YXZ');
          q.setFromEuler(e);
          m4.compose(p.set(x, gy, z), q, one);
          fleet.set(c.i, m4, true);
          airborne = true;
        }
        if (!airborne) {
          e.set(rx, ry, rz); q.setFromEuler(e);
          m4.compose(p.set(x, gy, z), q, one);
          const lit = k === 0 ? 1 : 1 - smooth(c.tStop[k] + 3.5, c.tStop[k] + 5.5, lv) * (k === 3 || k === 5 ? 0 : 1);
          fleet.set(c.i, m4, lit > 0.05);
        }
        // the colour: burnt black once well alight
        const burn = smooth(c.tFire[k] + 0.8, c.tFire[k] + 5, lv);
        fleet.color(c.i, tc.set(c.col).lerp(black, burn), c.kind);
        if (!airborne) {
          for (const sd of [-1, 1]) {
            const w = 0.72, rear = 2.3, fx = c.dir, br = 0.35 + 1.2 * braking + (k === 0 ? 1.4 : 0);
            const blink = k === 0 ? (Math.sin(lv * 7 + c.ph) > 0 ? 1 : 0.25) : 1;
            glows.add(x + sd * w, gy + 0.74, z - fx * rear, 0.32, 2.6 * br * blink, 0.12 * br * blink, 0.05 * br * blink);
            glows.add(x + sd * w, gy + 0.7, z + fx * rear, 0.45, k === 0 ? 2.8 * blink : 2.4, k === 0 ? 1.6 * blink : 2.3, k === 0 ? 0.4 * blink : 2.0);
          }
        }
        // the fire: flames from the cabin and the engine, growing over 1.5 s; black smoke
        const ff = smooth(c.tFire[k], c.tFire[k] + 1.6, lv);
        if (ff > 0 && fire) {
          const near = Math.hypot(x - CAM0.x, z - CAM0.z);
          for (let q3 = 0; q3 < 4; q3++) {
            const along = (q3 - 1.5) * 0.95 * c.dir;
            const hh = (2.0 + 2.6 * ff) * (0.75 + 0.35 * Math.sin(lv * (2.1 + q3) + c.fireSeed * 20 + q3));
            fire.add(x + (q3 % 2 ? 0.3 : -0.3), gy + 0.6, z + along, 2.0 * (0.6 + 0.4 * ff), hh, ff * (0.9 + 0.2 * (q3 % 2)), c.fireSeed + q3 * 0.13);
          }
          glows.add(x, gy + 1.6, z, 3.5 + 2 * ff, 2.2 * ff, 0.7 * ff, 0.15 * ff);
          if (smoke && near < 160) for (let q3 = 0; q3 < 5; q3++) {
            const T = 3.0, age = ((lv - c.tFire[k]) * 1 + q3 * T / 5 + c.fireSeed * T) % T;
            if (lv - c.tFire[k] < age) continue;
            smoke.puff(x + 0.6 * Math.sin(q3 + c.ph) + 0.4 * age, gy + 2.2 + 2.8 * age, z + 0.2 * age, 0.8 + 1.1 * age, 0.75 * ff * (1 - age / T), 0.12, 0, (c.i * 0.13 + q3 * 0.21) % 1);
          }
        }
        if (k === 0 && c.windscreen && Math.abs(x) < 16 && z < CAM0.z - 2 && z > CAM0.z - 50) this.cracked.push({ c, x, y: gy, z });
      }
      fleet.commit();
    },
  };
}
