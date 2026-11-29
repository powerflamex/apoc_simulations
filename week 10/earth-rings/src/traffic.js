// Cars on the avenue, two lanes each side of the plaza. Summer evening (A): moving at a steady 20 mph, coming toward you on
// the west side, going away on the east, lights on as it gets dark. Winter (B): parked along the curbs under the snow.
// The harbour (C): none (the avenue is behind you).
import * as THREE from 'three';
import { makeFleet } from './cars.js';
import { rng, smooth } from './util.js';
import { sceneOf } from './timeline.js';
import { LANES, QUAY, groundY } from './layout.js';

const TAXI = 0xf0c030;
const PAINT = [0xe8e8e8, 0xd02a2a, 0x2a5ab0, 0x9aa0a8, 0x1c2e4a, 0x111111, 0xf0f0f0, 0xc9c2b0, 0x30a06e, 0xe87a2a, 0x5a2a6a, 0x80c0e0];
const SP = 9.0;

export const CARS = [];
{
  const R = rng(4242);
  const add = (x, z, dir, sc) => {
    const taxi = R() < 0.2;
    CARS.push({ x, z, dir, sc, yaw: dir > 0 ? Math.PI : 0, col: taxi ? TAXI : PAINT[Math.floor(R() * PAINT.length)], kind: taxi ? 0 : [0, 1, 2, 2, 3][Math.floor(R() * 5)], ph: R() * 10 });
  };
  // A: moving (positions at v = 0; spread far enough up the avenue to keep coming for 14 s)
  for (const x of LANES) {
    for (let z = 280 - R() * 8; z > -330; z -= 14 + R() * 10) add(-x, z, 1, 0);
    for (let z = 260 - R() * 8; z > -330; z -= 14 + R() * 10) add(x, z, -1, 0);
  }
  // B: parked at the outer curbs
  for (const sd of [-1, 1]) for (let z = 60 - R() * 4; z > QUAY + 16; z -= 6.2 + R() * 1.5) { if (R() < 0.15) continue; add(sd * LANES[1] + sd * 0.4, z, sd < 0 ? 1 : -1, 1); }
  CARS.forEach((c, i) => { c.i = i; });
}

export function makeTraffic(scene, ctx) {
  const fleet = makeFleet(scene, CARS.length, ctx);
  for (const c of CARS) fleet.color(c.i, c.col, c.kind);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    // lights: 0 day .. 1 night (headlights on)
    frame(v, s, glows, lights) {
      const sc = sceneOf(v);
      for (const c of CARS) {
        if (c.sc !== sc) { fleet.set(c.i, zero, false); continue; }
        const z = sc === 0 ? c.z + c.dir * SP * v : c.z, x = c.x;
        if (z < QUAY + 13 || z > 285) { fleet.set(c.i, zero, false); continue; }
        const gy = groundY(z), slope = (groundY(z - 1) - groundY(z + 1)) / 2;
        const rx = (sc === 0 ? 0.004 * Math.sin(v * 13 + c.ph) : 0) + Math.atan(slope) * (c.dir > 0 ? -1 : 1);
        e.set(rx, c.yaw, 0);
        q.setFromEuler(e);
        m4.compose(p.set(x, gy, z), q, one);
        const lit = sc === 0 ? 0.35 + 0.65 * lights : 0;
        fleet.set(c.i, m4, lit > 0.05);
        if (lit > 0.02) {
          const fx = c.dir, rear = 2.3, w = 0.72;
          for (const sd of [-1, 1]) {
            glows.add(x + sd * w, gy + 0.74, z - fx * rear, 0.32, 2.2 * lit, 0.1 * lit, 0.04 * lit);
            glows.add(x + sd * w, gy + 0.7, z + fx * rear, 0.45 + 0.3 * lights, 2.4 * lit, 2.3 * lit, 2.0 * lit);
          }
        }
      }
      fleet.commit();
    },
  };
}
