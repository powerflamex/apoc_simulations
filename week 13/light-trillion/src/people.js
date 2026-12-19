// The market crowd (crowd.js, instanced): shoppers at the stalls, people walking the lane, all of them turning to you as
// you're blown past, stepping out of your way, reaching for you, then looking up and pointing as you float off.
// A clear lane is kept for you and the camera (x -1.0 .. 2.1 from z +3 down to z -12). Pure functions of v.
import { rng, smooth, clamp, lerp } from './util.js';
import { SKIN, HAIR } from './crowd.js';
import { W2, STALL } from './layout.js';
import { gust } from './wind.js';

const SHIRTS = [0x2f6fd0, 0xd23a3a, 0xf2f2ee, 0x1d1d1f, 0x3e8a4e, 0xe8c547, 0x7a4fb0, 0xf08a5d, 0x4bb3c8, 0xb0b8c0, 0xe46aa0, 0x2a3f6e, 0xf4d6a0];
const PANTS = [0x23262e, 0x34425e, 0x5a4a3a, 0xc8bfa8, 0x1d1d1f, 0x4a4f58, 0x6a3a5a];

export function makePeople() {
  const R = rng(9191);
  const list = [];
  const clear = (x, z) => (z < 4 && z > -13.5 && x > -1.15 && x < 2.2) || (z < 6.5 && z > -10.5 && x > -2.1 && x < 2.2) || (z < 3 && z > -4 && x > -2.4 && x < -1.0);
  const add = (x, z, o) => {
    if (clear(x, z)) return;
    if (list.some((p) => Math.hypot(p.x0 - x, p.z0 - z) < 0.62)) return;
    list.push({
      i: list.length, x0: x, z0: z, shirt: SHIRTS[Math.floor(R() * SHIRTS.length)], pants: PANTS[Math.floor(R() * PANTS.length)],
      skin: SKIN[Math.floor(R() * SKIN.length)], hair: HAIR[Math.floor(R() * HAIR.length)], sleeves: R() < 0.5,
      s: 0.9 + 0.16 * R(), seed: R() * 100, react: 0.15 + 0.35 * R(), ...o,
    });
  };
  // shoppers at the stalls (facing the stall), both sides
  for (let k = 0; k < 260; k++) {
    const side = R() < 0.5 ? -1 : 1;
    const z = -60 + 125 * R();
    const x = side * (STALL.x0 - 0.35 - 0.5 * R());
    add(x, z, { kind: 'shop', yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }
  // walkers in the lane, both ways
  for (let k = 0; k < 230; k++) {
    const x = -1.7 + 3.4 * R(), z = -60 + 125 * R();
    add(x, z, { kind: 'walk', dir: R() < 0.5 ? 1 : -1, sp: 0.9 + 0.5 * R() });
  }
  // vendors behind their tables
  for (let k = 0; k < 70; k++) {
    const side = R() < 0.5 ? -1 : 1;
    add(side * (STALL.x0 + 1.45), -60 + 125 * R(), { kind: 'vendor', yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 });
  }
  return list;
}

// where you are on the street (rough, for the reactions): x, z of your pelvis and how high
export function poseCrowd(crowd, list, v, you) {
  for (const p of list) {
    let x = p.x0, z = p.z0, yaw = p.yaw ?? (p.dir > 0 ? 0 : Math.PI), walk = 0, stride = 0, armL = 0, armR = 0, look = 0;
    if (p.kind === 'walk') {
      // walking until you come past, then stopping to stare
      const stop = clamp((v + 1) / 3);
      const t = Math.min(v, -0.5 + p.react * 2) + 2;
      z = p.z0 + p.dir * p.sp * t;
      walk = t * 5.2 * p.sp + p.seed; stride = 1 - smooth(-0.3 + p.react, 0.4 + p.react, v);
      void stop;
    }
    // turn to you, step out of your way if you come close, reach for you, then look up and point as you rise
    const dx = you.x - x, dz = you.z - z, d = Math.hypot(dx, dz);
    const see = smooth(0.0 + p.react, 0.5 + p.react, v);
    const toYou = Math.atan2(dx, dz);
    let dy = toYou - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    yaw += dy * see * (p.kind === 'vendor' ? 0.7 : 1);
    const close = smooth(3.5, 1.4, d) * (1 - smooth(5.5, 7, v));
    if (close > 0 && v < 6) {
      // step back from your line
      const ax = x - you.x, az = z - you.z, al = Math.max(Math.hypot(ax, az), 1e-3);
      x += (ax / al) * 0.5 * close; z += (az / al) * 0.3 * close;
      armR = Math.max(armR, close * 0.9); armL = Math.max(armL, close * 0.5 * ((p.seed | 0) % 2));
    }
    const up = smooth(5.8 + p.react, 7.0 + p.react, v);
    look = Math.max(look, up * clamp((you.y - 1.2) / Math.max(d, 1.5), 0, 1.2));
    const pointer = (p.seed * 7) % 1 < 0.35;
    if (pointer) armR = Math.max(armR, up * 1.55);
    else if ((p.seed * 3) % 1 < 0.3) { armL = Math.max(armL, up * 1.6); armR = Math.max(armR, up * 1.6); }
    // phones out (arm forward) for some
    if ((p.seed * 11) % 1 < 0.25) armL = Math.max(armL, smooth(3 + p.react * 3, 4.5 + p.react * 3, v) * 1.0);
    // a gust passing them: they lean into it and throw an arm up (to their face, or to hold their hat)
    const gw = smooth(0.3, 0.9, gust(z, v));
    let pitch = 0;
    if (gw > 0 && v < 7) {
      pitch = 0.12 * gw * Math.cos(yaw);
      if (p.hat || (p.seed * 13) % 1 < 0.45) armL = Math.max(armL, gw * 1.65);
    }
    crowd.pose(p.i, { x, y: 0, z, yaw, s: p.s, walk, stride, armL, armR, look, pitch });
  }
  crowd.commit();
}
