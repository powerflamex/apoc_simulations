// The crowd: a few people at the boardwalk railing right by you, the beach below packed out to the old waterline.
// Positions are planned up front (nobody between you and the middle of the frame close up, nobody closer than ~4.5 m).
// Everyone starts each stop standing where they were placed (the beach is whole again after every flash), then:
//   3 FT: they point, film, laugh at the little white line; it knocks every one of them flat and carries them a few
//     metres, arms flailing (they're fine)
//   30 FT: they turn and run for the seawall
//   100 FT: they run sooner and faster; some trip
//   1,720 FT: they freeze: arms down, staring up at it
//   1 MILE: down on their knees, arms over their heads
//   30,000 FT: heads tipped right back; some film it, some hold on to each other
// A big wave takes them into its foam the moment its toe reaches them (no bodies: they're simply gone in the white).
import { rng, smooth, clamp, lerp } from './util.js';
import { SKIN, HAIR } from './crowd.js';
import { groundY, DECK, WALL_Z, VEHICLES, LIFEGUARD, UMBRELLAS, BOATS } from './layout.js';

const TOPS = [0xffffff, 0x222222, 0xe94f37, 0x3b8ed0, 0xf6c445, 0x6dbf73, 0xff9ec4, 0x8e44ad, 0xd5d5d5, 0x16a085, 0xf2f2f2, 0xe8e2d0, 0xc0392b, 0x2e86c1, 0xff8c1a, 0x1abc9c];
const PANTS = [0x1b2631, 0x2c3e50, 0x5d6d7e, 0xd5c4a1, 0x4a6fa5, 0x212121, 0x7f8c8d, 0xe8e2d0, 0xc0392b, 0x2e86c1];
export const PEOPLE = [];
const SEAWARD = Math.PI;                 // yaw of someone facing the sea (-z)
{
  const R = rng(1720);
  const OBS = [...UMBRELLAS.map((u) => [u.x, u.z, 0.45]), ...LIFEGUARD.map((l) => [l.x, l.z, 2.6]), ...VEHICLES.map((v) => [v.x, v.z, 3.0])];
  const add = (x, z, o = {}) => {
    const p = { x, z, yaw: SEAWARD + (R() - 0.5) * 0.7, s: 0.92 + R() * 0.14, seed: R(), g1: R(), g2: R(), g3: R(), ph: R() * 6.28,
      col: [TOPS[Math.floor(R() * TOPS.length)], PANTS[Math.floor(R() * PANTS.length)], SKIN[Math.floor(R() * SKIN.length)], HAIR[Math.floor(R() * HAIR.length)]], ...o };
    p.y0 = groundY(x, z);
    PEOPLE.push(p);
    return p;
  };
  // at the railing beside you (big in the frame's bottom corners)
  // the beach below: packed near, thinning out toward the water
  for (let k = 0; k < 20000 && PEOPLE.length < 520; k++) {
    const z = -11 - Math.pow(R(), 1.1) * 28;
    const hw = 0.37 * -z + 3;
    const x = (R() * 2 - 1) * hw;
    const gap = 0.92 + 0.01 * -z;
    if (PEOPLE.some((q) => Math.abs(q.z - z) < gap && Math.hypot(q.x - x, q.z - z) < gap)) continue;
    if (OBS.some(([ox, oz, r]) => Math.hypot(ox - x, oz - z) < r + 0.4)) continue;
    const p = add(x, z);
    if (R() < 0.1) { p.s = 0.6 + R() * 0.12; p.kid = true; }
  }
  // a few dozen who walked out onto the bare sea floor to look (the first ones the water reaches)
  for (let k = 0; k < 4000 && PEOPLE.length < 575; k++) {
    const z = -42 - Math.pow(R(), 1.3) * 120, x = (R() * 2 - 1) * (0.3 * -z);
    if (PEOPLE.some((q) => Math.hypot(q.x - x, q.z - z) < 1.7)) continue;
    if (BOATS.some((b) => Math.hypot(b.x - x, b.z - z) < b.len * 0.6)) continue;
    add(x, z, { flats: true });
  }
  // neighbours (for holding on to each other)
  for (const p of PEOPLE) {
    let best = null, bd = 1e9;
    for (const q of PEOPLE) { if (q === p) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } }
    p.nb = best; p.nbD = bd;
  }
}

const out = { x: 0, y: 0, z: 0, yaw: 0, s: 1, walk: 0, stride: 0, sit: 0, pitch: 0, roll: 0, armL: 0, armR: 0, look: 0, visible: true };
// W: { i (stop), v, t0 (stop start), H, small, reachT(z) (video time the toe got to z, or null), crestAng (deg, how high
// its top looks from you) }
export function personPose(p, W) {
  const o = out;
  const tt = W.v - W.t0;
  o.x = p.x; o.z = p.z; o.y = p.y0; o.yaw = p.yaw; o.s = p.s; o.walk = 0; o.stride = 0; o.sit = 0; o.pitch = 0; o.roll = 0;
  o.armL = 0; o.armR = 0; o.look = 0.05; o.visible = true;
  const tp = W.reachT(p.z);
  const idle = Math.sin(W.v * 1.3 + p.ph) * 0.03;
  o.yaw += idle;
  const up = clamp(W.crestAng / 55);            // how far they tip their heads back
  if (W.i === 0) {
    // ---- 3 FT: laughing at it, then knocked flat ----
    const g = p.g1;
    if (g < 0.3) { o.armR = 1.0; o.look = 0.05; }                                    // filming
    else if (g < 0.55) { o.armR = 0.95 + 0.05 * Math.sin(W.v * 3 + p.ph); o.yaw -= 0.1; }   // pointing
    else { o.pitch = 0.22 + 0.12 * Math.sin(W.v * 15 + p.ph); o.armL = 0.25; o.armR = 0.2 + 0.15 * Math.sin(W.v * 15 + p.ph); }   // bent over laughing
    if (p.deck) { o.armR = p.g1 < 0.5 ? 1.0 : 0.1; o.pitch = p.g1 >= 0.5 ? 0.18 + 0.1 * Math.sin(W.v * 14 + p.ph) : 0.05; }
    if (tp !== null && !p.deck) {
      const dt = W.v - tp;
      // the water takes their feet: they go over backwards and are carried toward the wall, arms thrashing
      const k = smooth(0, 0.42, dt);
      o.pitch = lerp(o.pitch, -1.42, k); o.roll = 0.3 * k * (p.g2 - 0.5);
      o.z = p.z + Math.min(5, 2.6 * (1 - Math.exp(-dt / 0.7)) + 0.9 * dt) * k;
      o.x += (p.g3 - 0.5) * 1.2 * k;
      o.y = Math.max(groundY(o.x, o.z), -2.5) + 0.12 * k;
      o.armL = lerp(o.armL, 1.4 + 0.3 * Math.sin(W.v * 9 + p.ph), k); o.armR = lerp(o.armR, 1.5 + 0.3 * Math.sin(W.v * 8 + p.ph * 2), k);
      o.yaw = p.yaw + 0.6 * k * (p.g1 - 0.5);
      o.look = 0;
    }
    if (p.deck && W.v > W.hit - 0.9) { o.armL = 1.1; o.armR = 1.15; o.pitch = -0.1; }       // the spray in their faces
    return o;
  }
  if (W.i === 1 || W.i === 2) {
    // ---- 30 / 100 FT: run for the seawall ----
    const start = (W.i === 1 ? 1.1 : 0.55) + 0.5 * p.g1 + Math.max(0, (-p.z - 10)) * 0.004;
    const turn = smooth(start, start + 0.35, tt);
    const speed = (W.i === 1 ? 4.6 : 5.6) * (0.85 + 0.3 * p.g2) * (p.kid ? 0.7 : 1);
    const run = Math.max(0, tt - start - 0.15);
    const cap = p.deck ? 0 : Math.min(-p.z - 7.0, (p.flats ? 14 : 6) + 8 * p.g3);
    const dist = Math.min(run * speed, cap);
    o.yaw = lerp(p.yaw, (p.x > 0 ? 0.25 : -0.25) + 0.3 * (p.g3 - 0.5), turn);
    o.z = p.z + dist;
    o.x = p.x + dist * 0.18 * (p.x > 0 ? 1 : -1) * p.g2;
    o.y = groundY(o.x, o.z);
    const moving = run > 0 && dist < cap - 0.05;
    o.stride = (moving ? 1.6 : 0) * turn; o.walk = W.v * 11 + p.ph;
    o.armL = 0.2; o.armR = 0.2;
    if (!moving && run > 0) { o.armL = 1.5; o.armR = 1.55; o.look = 0.5; o.yaw = lerp(o.yaw, SEAWARD, smooth(0, 0.5, run - cap / speed)); }   // at the wall: hands up, looking back at it
    if (W.i === 2 && p.g2 < 0.12 && run > 0.8) { const k = smooth(0.8, 1.2, run); o.pitch = 1.3 * k; o.stride *= 1 - k; o.y += 0.1 * k; }   // tripped
    if (p.deck) { o.yaw = lerp(p.yaw, p.x > 0 ? -Math.PI / 2 : Math.PI / 2, turn); o.x = p.x + Math.sign(p.x) * Math.min(run * speed, 4); o.z = p.z; o.y = DECK; o.stride = 1.6 * turn; }
  } else if (W.i === 3) {
    // ---- 1,720 FT: frozen, staring up ----
    const k = smooth(0.3, 1.0 + p.g1 * 0.6, tt);
    o.look = lerp(0.05, 0.35 + 0.65 * up, k);
    if (p.g1 < 0.2) o.armR = 1.0 * k;                       // a few still filming
    o.armL = 0.05; o.yaw = p.yaw * (1 - 0.6 * k) + SEAWARD * 0.6 * k;
  } else if (W.i === 4) {
    // ---- 1 MILE: on their knees, arms over their heads ----
    const k = smooth(0.8 + p.g1 * 1.2, 1.6 + p.g1 * 1.2, tt);
    if (p.g2 < 0.7) { o.sit = 0.7 * k; o.pitch = 0.45 * k; o.armL = 1.65 * k; o.armR = 1.6 * k; o.look = 0.2 * (1 - k); }
    else { o.look = 0.4 + 0.6 * up; o.armR = 1.0 * smooth(0.5, 1.2, tt); }
  } else {
    // ---- 30,000 FT: heads right back; filming; holding on to each other ----
    const k = smooth(0.4, 1.4 + p.g1, tt);
    o.look = lerp(0.05, 1.0, k);
    if (p.g1 < 0.3) o.armR = 1.0 * k;
    else if (p.g1 < 0.62 && p.nbD < 1.6) {
      const dx = p.nb.x - p.x, dz = p.nb.z - p.z;
      o.yaw = lerp(p.yaw, Math.atan2(dx, dz), k * 0.7); o.armL = 0.9 * k; o.armR = 0.9 * k; o.look = lerp(0.05, 0.7, k);
    }
  }
  // a big wave: gone into the foam as its toe reaches them
  const tq = W.reachT(o.z);
  if (tq !== null && W.v > tq + 0.06) o.visible = false;
  return o;
}
