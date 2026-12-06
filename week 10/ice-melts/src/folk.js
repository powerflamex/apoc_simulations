// The small people of the city (low-poly, instanced): at 0:00 the ones wading across the avenue for the doors and a crowd
// up on the footbridge (they leave into the buildings before the deck goes under); from 0:09 the groups on the low roofs,
// waving lights, each taken off by a rescue boat just before its roof goes under and carried to a higher building (they
// climb in at the water line and come out of the next roof's stair head); the watchers on the tall towers; the boat crews.
// Nobody is ever left on a roof that goes under, and nobody pops: they walk in and out of doors.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { AV, FOOTBR, byTag, hutOf } from './layout.js';
import { boatAt, BOATS, BOAT_STOPS, edgeOf } from './floaters.js';
import { levelAt, boreT } from './timeline.js';
import { rng, smooth, clamp, lerp } from './util.js';

const SHIRTS = [0xd8352a, 0xf2c21a, 0x2a7fd8, 0xffffff, 0x2aa86a, 0xe86a1c, 0x9a4ad8, 0xf06a9a, 0x1fb8c8, 0xe8e2d0, 0x30343c];
const PANTS = [0x24365a, 0x1b1b1f, 0x4a4a52, 0x6b5a40, 0x2f3f2f];

export function makeFolk(scene, ctx) {
  const R = rng(5150);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const list = [];           // { kind, ... } one per instance
  // ---- waders: across the avenue to the nearest building line ----
  for (let i = 0; i < 150; i++) {
    const sx = R() < 0.5 ? -1 : 1;
    const x0 = sx * (4 + R() * 21), z = -105 - R() * 245;
    // each reaches a doorway before the front reaches that stretch of the avenue
    const ta = Math.max(0.25, Math.min(0.4 + R() * 1.6, boreT(z) - 0.2));
    list.push({ kind: 'wade', sx, x0, z, ta, T: 2.2 + R() * 1.2, ph: R() * 6.28, dz: (R() - 0.5) * 3 });
  }
  // ---- on the footbridge: watching, then off into the buildings at either end ----
  for (let i = 0; i < 30; i++) {
    const x0 = -21 + R() * 42;
    list.push({ kind: 'bridge', x0, dz: (R() - 0.5) * 2.4, tGo: 3.0 + R() * 1.6, sx: x0 < 0 ? -1 : 1, sp: 5 + R() * 2.5, ph: R() * 6.28, arm: R() < 0.5 });
  }
  // ---- the roof groups: [chain of buildings], taken along by boat b ----
  const GROUPS = [
    { boat: 0, chain: ['A5', 'A13', 'num'], n: 10 },
    { boat: 1, chain: ['R1', 'R3', 'R4'], n: 12 },
    { boat: 2, chain: ['A13', 'num'], n: 10, dz: -10 },
    { boat: 5, chain: ['A8', 'TL'], n: 10 },
    { boat: 6, chain: ['R2', 'R4'], n: 10 },
  ];
  // a standing spot on building b's roof for person i of n: a loose bunch near the avenue-side edge
  const spotOn = (b, i, n, seed, dz = 0) => {
    const sgn = Math.sign(b.x), col = i % 4, row = Math.floor(i / 4);
    return { x: b.x - sgn * (b.w / 2 - 2.2 - row * 1.5) + Math.sin(seed * 9 + i) * 0.4, z: b.z + 3 + dz + (col - 1.5) * 1.7 + Math.cos(seed * 7 + i * 2) * 0.5 };
  };
  GROUPS.forEach((g, gi) => {
    g.b = g.chain.map(byTag);
    g.stops = BOAT_STOPS[g.boat];
    for (let i = 0; i < g.n; i++) list.push({ kind: 'roof', g, i, o: i / g.n, ph: R() * 6.28, light: i % 2 === 0, seed: gi * 3.1 });
  });
  // ---- watchers on the towers that never go under ----
  for (const tag of ['num', 'R4']) {
    const b = byTag(tag);
    for (let i = 0; i < 9; i++) list.push({ kind: 'watch', x: b.x - Math.sign(b.x) * (b.w / 2 - 1.6) + (R() - 0.5), y: b.h, z: b.z + b.d / 2 - 2 - R() * (b.d - 6), yaw: -Math.sign(b.x) * 1.2, ph: R() * 6.28, light: i % 3 === 0 });
  }
  // ---- boat crews: two each ----
  BOATS.forEach((K, bi) => { for (let k = 0; k < 2; k++) list.push({ kind: 'crew', bi, k }); });

  const crowd = makeCrowd(scene, list.length, ctx.plainMat(0xffffff, 0.85), { castShadow: false });
  list.forEach((p, i) => {
    const crew = p.kind === 'crew';
    crowd.color(i, crew ? 0xf2731c : pick(SHIRTS), crew ? 0x1b1b1f : pick(PANTS), pick(SKIN), pick(HAIR));
  });
  for (const m of crowd.meshes) m.frustumCulled = false;
  const HIDE = { x: 0, y: 0, z: 0, visible: false };

  // where a boat's seat is in the world (two columns of seats along the hull)
  const seatOf = (bi, v, i) => {
    const b = boatAt(bi, v), col = i % 2, row = Math.floor(i / 2);
    const lx = b.hz, lz = -b.hx;                                  // the boat's left
    const fx = -0.4 + row * 0.82 - 2.0, sx = (col - 0.5) * 0.85;
    return { x: b.x + b.hx * fx + lx * sx, y: levelAt(v) + 0.55, z: b.z + b.hz * fx + lz * sx, yaw: Math.atan2(b.hx, b.hz) };
  };

  function roofPerson(p, v) {
    const { g, i, o } = p;
    // which leg of the chain: before stop k's boarding, on roof k
    for (let k = 0; k < g.stops.length; k++) {
      const st = g.stops[k], b = g.b[k], nb = g.b[k + 1];
      const tBoard = st.leave - 1.25 + 0.7 * o;                    // walks to the edge and hops into the boat
      const tOff = st.land + 0.1 + 0.5 * o;                         // out of the boat, in through a window at the water line
      const tOut = st.land + 1.7 + 0.8 * o;                         // out of the next roof's stair head
      const S = spotOn(b, i, g.n, p.seed, g.dz || 0);
      if (v < tBoard) {
        // (after arriving from the last hop: out of the stair head and over to a spot)
        if (k > 0) {
          const pst = g.stops[k - 1], tArr = pst.land + 1.7 + 0.8 * o, h = hutOf(b);
          const door = { x: h.x - Math.sign(b.x) * (h.w / 2 + 0.4), z: h.z + (o - 0.5) * 2 };
          if (v < tArr) return null;
          const u = smooth(tArr, tArr + 1.1, v);
          return { x: lerp(door.x, S.x, u), y: b.h, z: lerp(door.z, S.z, u), yaw: Math.atan2(S.x - door.x, S.z - door.z), stride: u < 0.98 ? 1 : 0, s: smooth(tArr, tArr + 0.25, v), wave: u >= 0.98 };
        }
        // gathering at the edge once the boat is alongside
        const gz = smooth(st.arrive + 0.2 + 0.5 * o, st.arrive + 0.9 + 0.5 * o, v);
        const ex = b.x - Math.sign(b.x) * (b.w / 2 - 0.9 - (i % 3) * 0.7), ez = st.ez + (i - g.n / 2) * 0.55;
        return { x: lerp(S.x, ex, gz), y: b.h, z: lerp(S.z, ez, gz), yaw: Math.sign(b.x) > 0 ? -1.57 : 1.57, stride: gz > 0.02 && gz < 0.98 ? 1 : 0, wave: gz < 0.02 };
      }
      if (v < tOff) {
        // the hop down into the boat, then riding
        const ex = b.x - Math.sign(b.x) * (b.w / 2 - 0.9 - (i % 3) * 0.7), ez = st.ez + (i - g.n / 2) * 0.55;
        const seat = seatOf(g.boat, v, i);
        const u = smooth(tBoard, tBoard + 0.45, v);
        return { x: lerp(ex, seat.x, u), y: lerp(b.h, seat.y, u) + 0.7 * Math.sin(Math.PI * u), z: lerp(ez, seat.z, u), yaw: seat.yaw, sit: 0.75 * smooth(0.7, 1, u), stride: 0 };
      }
      if (v < tOff + 0.5) {
        // in through a window of the next building, at the water line
        const seat = seatOf(g.boat, v, i), u = smooth(tOff, tOff + 0.45, v);
        const wx = Math.sign(nb.x) * (AV + 0.6), wz = st.nz + (i - g.n / 2) * 0.3;
        return { x: lerp(seat.x, wx, u), y: seat.y + 0.5 * Math.sin(Math.PI * u), z: lerp(seat.z, wz, u), yaw: Math.sign(nb.x) > 0 ? 1.57 : -1.57, s: 1 - smooth(0.6, 1, u), stride: 1 };
      }
      if (k === g.stops.length - 1) return null;                    // inside the tower for good
      if (v < tOut) return null;                                    // on the stairs
    }
    return null;
  }

  return {
    frame(v, s, fx) {
      const level = s.level, low = fx.low;
      list.forEach((p, i) => {
        let q = null;
        if (p.kind === 'wade') {
          const u = clamp(1 - (p.ta - v) / p.T), dist = AV - 0.6 - Math.abs(p.x0);
          const x = p.sx * (AV - 0.6 - dist * (1 - u)), inn = smooth(0.92, 1, u);
          q = u >= 1 ? null : { x, y: 0, z: p.z + p.dz * u, yaw: p.sx * 1.57, walk: v * 6 + p.ph, stride: 0.8, armL: 0.5 + 0.2 * Math.sin(v * 4 + p.ph), armR: 0.5 + 0.2 * Math.cos(v * 4 + p.ph), s: 1 - inn };
        } else if (p.kind === 'bridge') {
          const t = v - p.tGo, endX = p.sx * (AV - 0.8), d = Math.max(0, t) * p.sp, dist = Math.abs(endX - p.x0), u = clamp(d / dist);
          q = u >= 1 ? null : { x: lerp(p.x0, endX, u), y: FOOTBR.y, z: FOOTBR.z + p.dz * (1 - u * 0.6), yaw: t > 0 ? p.sx * 1.57 : (p.dz > 0 ? 0 : Math.PI), walk: v * 9 + p.ph, stride: t > 0 ? 1.4 : 0,
            armL: t > 0 ? 0 : (p.arm ? 1.0 + 0.3 * Math.sin(v * 5 + p.ph) : 0), armR: t > 0 || p.arm ? 0 : 0.9, s: 1 - smooth(0.92, 1, u) };
        } else if (p.kind === 'roof') {
          q = roofPerson(p, v);
          if (q) {
            const wv = q.wave ? 1 : 0;
            q.walk = v * 9 + p.ph; q.armL = wv && p.light ? 1.45 + 0.25 * Math.sin(v * 6 + p.ph) : 0; q.armR = wv && !p.light && i % 3 === 0 ? 0.9 : 0;
            if (p.light && wv) fx.glows.add(q.x, q.y + 2.0, q.z, 1.5, (2.2 + 4 * low) * (0.7 + 0.3 * Math.sin(v * 9 + p.ph)), (2.0 + 3.6 * low) * (0.7 + 0.3 * Math.sin(v * 9 + p.ph)), 1.5 + 2.6 * low);
          }
        } else if (p.kind === 'watch') {
          q = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, armL: p.light ? 1.4 + 0.2 * Math.sin(v * 5 + p.ph) : 0 };
          if (p.light && v > 8) fx.glows.add(p.x, p.y + 2.0, p.z, 1.4, 2 + 3 * low, 1.9 + 2.7 * low, 1.4 + 2 * low);
        } else if (p.kind === 'crew') {
          const b = boatAt(p.bi, v);
          if (b.on) { const fwd = p.k ? -1.9 : 1.9; q = { x: b.x + b.hx * fwd, y: level + 0.55, z: b.z + b.hz * fwd, yaw: Math.atan2(b.hx, b.hz), sit: p.k ? 0 : 0.5, armR: p.k ? 0.6 : 0 }; }
        }
        crowd.pose(i, q || HIDE);
      });
      crowd.commit();
    },
  };
}
void edgeOf; void THREE;
