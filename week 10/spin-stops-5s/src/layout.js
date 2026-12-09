// Where everything is. The avenue runs east (-z); D is the distance down it from where you stand at the moment the ground
// stops (things fixed to the ground sit at world z = -D). Moving things (people, cars, the bus, the train, stalls,
// scooters) are given in your frame at that moment: x, and z (- = ahead of you).
// Cross-section (x, + = right on screen):
//   promenade |x| < 7 (paved, 0.15 up): palms and lamp posts on its centre line (x = 0) every 15 m; you and the crowd slide
//     in two streams either side (x 1.2..5.6 and -4.2..-1.2); the market stalls on its left edge (x -6.8..-4.6)
//   bike lanes 7..8.8 each side; three car lanes 8.8..18 (centres 10.35, 13.45, 16.55): right = eastbound, left = westbound
//   right verge 18..20 with the elevated metro's piers (x 19); sidewalks to 24 (left: -18..-24); building fronts at |x| 24
import { rng, clamp } from './util.js';
import { S, SLOW, drift, D_TOWER, DEC } from './timeline.js';

export const PROM = 7, BIKE = 8.8, ROAD = 18, FRONT = 24;
export const LANES = [10.35, 13.45, 16.55];
export const CENTRE_CLEAR = 1.0;
export const VIA = { x: 19, w: 9, y0: 7.0, y1: 8.2 };          // the metro viaduct's deck (bottom, top)
export const CROSS = [125, 290, 455, 620, 950, 1115, 1280, 1445, 1610];  // cross streets (centre D), 18 m wide
export const CROSS_W = 18;

// ---------------- the moving things (your frame at s = 0) ----------------
const R = rng(20261208);
const pick = (a) => a[Math.floor(R() * a.length)];

// you: right stream, facing the tower
export const YOU = { x: 2.4, z: 0 };

// the bus: lane 2 (x 13.2), 42 m ahead, pulling away from its stop at 4 m/s and edging right (4 m/s): the station's stair
// tower clips its front right corner at B.bus. It slides on its rims and belly (mu 0.5).
export const BUS = { x: 13.2, z: -42, u0: 4, vx: 4.0, a: 0.5 * 9.81, L: 12.2, W: 2.55 };
const sBus = 7.0 / SLOW;
const busFront = (s) => BUS.z + drift(s, BUS.a, BUS.u0) - BUS.L / 2;
export const D_STAIR = S(sBus) - busFront(sBus);                // the stair tower's west face
// after the clip the bus spins and slides on, slowly; the statue at the end of the right roadway takes it at B.end (36.0)
export const BUS_HIT = sBus;

// the train: six cars on the viaduct (floor 8.6 m up), front 55 m ahead, running east at 14 m/s; its wheels skid on the
// rails (mu 0.15). The track curves away right at D_CURVE; the front car leaves it at B.train (14.0) and flies on.
export const TRAIN = { x: VIA.x - 2.1, y: VIA.y1 + 0.4, z: -72, u0: 14, a: 0.15 * 9.81, cars: 4, carL: 19.5 };
const sTrain = 14.0 / SLOW;
export const trainFront = (s) => TRAIN.z + drift(s, TRAIN.a, TRAIN.u0);
export const D_CURVE = S(sTrain) - trainFront(sTrain);
export const CURVE_R = 110;

// cars: right lanes eastbound (facing -z) at 8-14 m/s, left lanes westbound (facing +z) at 9-13 m/s. Rims on asphalt, mu 0.5.
export const CARS = [];
const COLORS = [0xd8d8d4, 0x1c1c1e, 0x8a9096, 0xb3201c, 0x1f3f78, 0xe8e6df, 0x2d4a2a, 0x5a5f66, 0xc9a24a, 0x7a1a20, 0xf2f2ee, 0x26292e];
{
  for (const [side, dir] of [[1, -1], [-1, 1]]) {
    for (let li = 0; li < 3; li++) {
      let z = side > 0 ? (li === 2 ? -48 : -6 - R() * 6) : -14 - R() * 8;
      while (z > (side > 0 ? -170 : -330)) {
        const kind = R() < 0.55 ? 0 : R() < 0.5 ? 1 : R() < 0.6 ? 2 : 3;
        const len = [4.5, 4.0, 4.6, 4.9][kind];
        // (the right-hand lanes near you are the bus's: its cars are all further ahead)
        const busClear = (side > 0 && z > -66) || (side > 0 && li === 2);    // (lane 3 is where the train comes down)
        if (!busClear) CARS.push({ x: side * LANES[li] + (R() - 0.5) * 0.4, z, dir, u0: dir === -1 ? 8 + R() * 6 : -(9 + R() * 4), kind, col: pick(COLORS), len, a: (0.46 + R() * 0.08) * 9.81, yawRate: (R() - 0.5) * 0.25, seed: R() });
        z -= len + 5 + R() * 14;
      }
    }
  }
}
// the car that flips: the left lane-1 car nearest ahead of z -30; it slides (backwards for it) into a traffic island at B.flip
export const FLIP = (() => {
  const c = CARS.filter((k) => k.dir === 1 && Math.abs(Math.abs(k.x) - LANES[0]) < 0.5 && k.z < -44).sort((a, b) => b.z - a.z)[0];
  c.flip = true;
  const s = 4.0 / SLOW;
  const rear = c.z + drift(s, c.a, c.u0) - c.len / 2;           // its rear faces east, the way everything slides
  return { car: c, D: S(s) - rear, x: c.x };
})();

// the market: six stalls along the promenade's left edge, sliding with you; a row of planters stops them at B.market
export const STALLS = [];
for (let i = 0; i < 6; i++) STALLS.push({ x: -5.7 + (R() - 0.5) * 0.4, z: -6 - i * 5.2 - R() * 1.2, yaw: (R() - 0.5) * 0.2, seed: R(), canopy: i % 3 });
{
  const s = 12.0 / SLOW;
  // the first stall (nearest the planters) hits at B.market; planters in a row at D_PLANT
  const lead = Math.min(...STALLS.map((k) => k.z));
  STALLS.D = S(s) - (lead + drift(s, 0.55 * 9.81) - 1.2);
}
export const D_PLANT = STALLS.D;

// rental scooters and bikes in the right bike lane; a bike rack at its kerb stops them at B.scoot
export const SCOOT = [];
for (let i = 0; i < 7; i++) SCOOT.push({ x: 7.6 + R() * 0.8, z: -9 - i * 3.4 - R() * 1.5, bike: i % 3 === 1, yaw: (R() - 0.5) * 0.3, seed: R() });
export const D_RACK = (() => { const s = 17.5 / SLOW; const lead = Math.min(...SCOOT.map((k) => k.z)); return S(s) - (lead + drift(s, 0.5 * 9.81) - 0.9); })();

// ---------------- people ----------------
// streams: right x 1.2..5.6 (you at 2.4), left -4.2..-1.2; from 6 m behind you to 110 m ahead, thinning with distance;
// plus a few on the sidewalks. Each: facing (yaw: 0 = east/-z, PI = west), walking speed, how they fall and tumble.
export const HEROES = [
  { x: 4.3, z: -3.2, yaw: 0.25, cloth: [0x2a6cc8, 0x2b2b30, 0xc68a62, 0x1d1612] },     // blue shirt, ahead right
  { x: 1.6, z: -6.0, yaw: 2.9, cloth: [0xf2d24a, 0x3a3f4a, 0x9a6440, 0x151515] },      // yellow, facing you (falls backward)
  { x: 5.2, z: -8.6, yaw: -1.4, cloth: [0x2e9a5a, 0xd9d2c0, 0xe0ac86, 0x6b4a2a] },     // green, crossing (falls sideways)
  { x: -2.6, z: -4.4, yaw: 0.1, cloth: [0xe86a2a, 0x24365a, 0xf1c8a6, 0x4a3020] },     // orange, left stream
  { x: 3.1, z: -12.5, yaw: 0.4, cloth: [0xeeeeea, 0x1c2a44, 0x6e4528, 0x1d1612] },     // white, further ahead
];
export const PEOPLE = [];
{
  const SHIRT = [0xe8e4dc, 0x2a4a8a, 0xb02a2a, 0x2e7a4a, 0xf0c030, 0x6a3a8a, 0x1c1c1c, 0xd87a2a, 0x4a9ac8, 0xc84a7a, 0x8a8a8a, 0xf6f6f0, 0x3a5a3a, 0xa0522d];
  const PANTS = [0x24365a, 0x1c1c1e, 0x5a5048, 0x8a7a60, 0x2a2a3a, 0xd8d0c0, 0x3a3a3a];
  const SKIN = [0xf1c8a6, 0xe0ac86, 0xc68a62, 0x9a6440, 0x6e4528, 0xd59b72];
  const HAIR = [0x1d1612, 0x2e2018, 0x4a3020, 0x151515, 0x6b4a2a, 0xa07a48];
  const taken = [YOU, ...HEROES].map((h) => ({ x: h.x, z: h.z }));
  const free = (x, z, r) => taken.every((p) => Math.hypot(p.x - x, p.z - z) > r);
  const add = (x, z, far = false) => {
    taken.push({ x, z });
    const r = R();
    // facing: most walk along the promenade (east or west), some cross
    const yaw = r < 0.45 ? (R() - 0.5) * 0.5 : r < 0.85 ? Math.PI + (R() - 0.5) * 0.5 : (R() < 0.5 ? 1 : -1) * (1.2 + R() * 0.5);
    PEOPLE.push({
      x, z, yaw, far, walk: R() * 6.28, kid: R() < 0.08,
      shirt: pick(SHIRT), pants: pick(PANTS), skin: pick(SKIN), hair: pick(HAIR),
      mu: 0.55 + R() * 0.1, roll: (R() - 0.5) * 2, spin: (R() - 0.5) * 1.2, bounce: R(), seed: R(),
    });
  };
  for (const [x0, x1] of [[1.25, 5.5], [-4.15, -1.25]]) {
    for (let z = 5; z > -115; ) {
      const dens = z > -25 ? 1.0 : z > -60 ? 0.75 : 0.5;
      for (let k = 0; k < 3; k++) {
        const x = x0 + R() * (x1 - x0), zz = z - R() * 1.6;
        // (nobody between you and the camera: the right stream starts 1.8 m ahead of you, the left one level with you)
        if (R() < dens && free(x, zz, 1.15) && zz < (x > 0 ? -1.8 : 0.5) && !(zz > -5.5 && x > 0.6 && x < 3.4)) add(x, zz);
      }
      z -= 1.25 + (z < -40 ? 1.2 : 0);
    }
  }
  // sidewalks (far: no market, no planters there)
  for (const side of [-1, 1]) for (let z = -30; z > -160; z -= 3 + R() * 4) {
    const x = side * (21.5 + R() * 1.8);
    if (free(x, z, 1.2)) add(x, z, true);
  }
}

// ---------------- fixed things (D = metres down the avenue) ----------------
// the centre line: lamp posts and palms, alternating every 15 m, out to the plaza
export const D_BOLL = (() => {
  // the right roadway ends at a line of steel bollards with the statue's plinth in it; the bus reaches the plinth at B.end
  return null;
})();
export const CENTRE = [];
for (let D = -60; D < 1800; D += 15) CENTRE.push({ D, kind: Math.round(D / 15) % 2 === 0 ? 'post' : 'palm', seed: R() });
// palms along both kerbsides of the sidewalks, and street lights there
export const KERB = [];
for (const side of [-1, 1]) for (let D = -40; D < 1790; D += 12 + R() * 2) {
  if (CROSS.some((c) => Math.abs(c - D) < CROSS_W / 2 + 2)) continue;
  KERB.push({ x: side * (side > 0 ? 20.6 : 18.6), D, kind: R() < 0.7 ? 'palm' : 'post', seed: R() });
}
// the planters that stop the market, and others along the promenade's left edge further on (x -6.8..-4.6)
export const PLANTERS = [{ x: -5.7, D: D_PLANT, w: 2.3, l: 3.2 }];
for (let D = D_PLANT + 60; D < 1780; D += 55 + R() * 40) PLANTERS.push({ x: -5.8, D, w: 2.0, l: 2.6 });
// benches along the right edge (x 6.3), past where the people's right stream ends (x 5.6)
export const BENCHES = [];
for (let D = 20; D < 1780; D += 22 + R() * 18) BENCHES.push({ x: 6.35, D, seed: R() });
// the bike rack (right bike lane) and the traffic island (left lane 1)
export const RACK = { x: 7.9, D: D_RACK };
export const ISLAND = { x: FLIP.x - 0.6, D: FLIP.D, w: 1.3, l: 7 };
// the viaduct's piers along the right verge, the station (platform widening) and its stair tower that clips the bus
export const PIERS = [];
for (let D = -300; D < D_CURVE; D += 30) if (Math.abs(D - D_STAIR - 3) > 8) PIERS.push({ D, x: VIA.x });
export const STATION = { D0: D_STAIR - 40, D1: D_STAIR + 45, stair: { D: D_STAIR, x0: 16.9, x1: 20.2, l: 7 } };

// ---------------- the plaza and the tower ----------------
export const D_PLAZA = 1790;                       // the avenue opens into the plaza
export const TOWER = { D: D_TOWER, w: 60, d: 60, h: 290, lobby: 11 };

// the statue (a seated granite figure on a big plinth) at the end of the right roadway, in the bollard line: the bus's front
// reaches it at B.end. Placed after the bus's path is known (busPath).
const sEnd = 36.0 / SLOW;
// the bus after the clip: it keeps 96% of its speed, spins (yaw), drifts left to lane 2 and slows like the cars
export function busPath(s) {
  const sb = BUS_HIT;
  if (s <= sb) return { x: BUS.x + BUS.vx * Math.max(0, s), z: BUS.z + drift(s, BUS.a, BUS.u0), yaw: 0, hit: 0 };
  const t = s - sb;
  const zb = BUS.z + drift(sb, BUS.a, BUS.u0);
  // relative to you: it lost ~9 m/s in the clip, then slows a bit less than you (it slides on its side wall)
  const z = zb + drift(s, BUS.a, BUS.u0) - drift(sb, BUS.a, BUS.u0) + 9 * t - 0.5 * 1.0 * t * t * 0;
  // shoved left by the hit, then drifting left, but kept in the roadway (its side-on width stays between the kerb and the piers)
  // (kept only ~25 degrees side-on and left of lane 3, so the train coming down in lane 3 at 0:26 shows past it)
  const x = Math.max(10.8, BUS.x + BUS.vx * sb - 3.5 * (1 - Math.exp(-t / 0.15)) - 1.8 * t);
  const yaw = -Math.min(0.45, 0.06 * t + 0.3 * (1 - Math.exp(-t / 0.25)));   // turning clockwise seen from above (its nose swings right)
  return { x, z, yaw, hit: t };
}
export const STATUE = (() => {
  const b = busPath(sEnd);
  const front = b.z - Math.abs(Math.cos(b.yaw)) * BUS.L / 2 - Math.abs(Math.sin(b.yaw)) * BUS.W / 2;
  return { x: clamp(b.x, 10.5, 15.5), D: S(sEnd) - front };
})();
export const D_BOLLARDS = STATUE.D - 1.5;

// ---------------- buildings ----------------
// kinds: 0 glass office, 1 concrete office (window grid), 2 old stucco (punched windows, tropical colours), 3 hotel / flats
// (balconies). failS: the story time its frame gives way (it then leans away, east), or never.
export const BUILDINGS = [];
{
  const STUCCO = [0xe9dcc0, 0xd9b98a, 0xe6c7a0, 0xc9d6c4, 0xe8cfc4, 0xf0e6d2, 0xd4b48c, 0xb9c9d6];
  const CONC = [0xc8c4bc, 0xb8b4ac, 0xd2cec6, 0xa9a6a0];
  const GLASS = [0x4f7f95, 0x3f6f7a, 0x5a7a9a, 0x6a8a8a];
  const lot = (side, D) => side > 0 && D > D_CURVE - 30 && D < D_CURVE + 170;    // the open lot where the viaduct curves away
  for (const side of [-1, 1]) {
    let D = -120;
    while (D < D_PLAZA - 10) {
      const nextCross = CROSS.find((c) => c - CROSS_W / 2 > D - 1);
      const blockEnd = Math.min(nextCross !== undefined ? nextCross - CROSS_W / 2 : 1e9, D_PLAZA);
      let w = 14 + R() * 22;
      if (blockEnd - D < 26) w = blockEnd - D;
      if (w < 6) { D = (nextCross ?? D) + CROSS_W / 2; if (nextCross === undefined) break; continue; }
      if (!lot(side, D + w / 2)) {
        const r = R();
        const kind = r < 0.22 ? 0 : r < 0.48 ? 1 : r < 0.8 ? 2 : 3;
        const floors = kind === 2 ? 4 + Math.floor(R() * 5) : 6 + Math.floor(R() * 9);
        const h = floors * (kind === 2 ? 3.9 : 3.6) + 1.5;
        const set = R() < 0.25 ? R() * 3 : 0;
        const col = kind === 0 ? pick(GLASS) : kind === 1 ? pick(CONC) : pick(STUCCO);
        BUILDINGS.push({ side, D: D + w / 2, w, dep: 22 + R() * 20, h: Math.min(h, 42), x: side * (FRONT + set), kind, col, seed: R(), failS: 1e9, lean: 0 });
      }
      D += w + (R() < 0.15 ? 2 : 0);
      if (D >= blockEnd - 0.5 && nextCross !== undefined && blockEnd < D_PLAZA) D = nextCross + CROSS_W / 2;
    }
  }
  // a second row behind (taller, seen over the first between gaps)
  for (const side of [-1, 1]) for (let D = -100; D < D_PLAZA + 300; D += 30 + R() * 30) {
    BUILDINGS.push({ side, D, w: 22 + R() * 20, dep: 30, h: 26 + R() * 18, x: side * (FRONT + 46 + R() * 20), kind: R() < 0.4 ? 1 : R() < 0.5 ? 0 : 3, col: R() < 0.5 ? 0xc8c4bc : 0xd9c9a8, seed: R(), failS: 1e9, lean: 0, back: true });
  }
  // the plaza's flanks: lower blocks with colonnades, set back
  for (const side of [-1, 1]) for (let D = D_PLAZA + 10; D < D_TOWER - 20; D += 34 + R() * 10) {
    BUILDINGS.push({ side, D: D + 15, w: 30, dep: 30, h: 22 + R() * 14, x: side * (48 + R() * 6), kind: 2, col: pick(STUCCO), seed: R(), failS: 1e9, lean: 0 });
  }
  // the ones that give way (visible ones on the avenue, nearer each time): failS from physics-ish guesses, art-placed
  const front = BUILDINGS.filter((b) => !b.back && Math.abs(b.x) < 30);
  const failAt = (D, side, s) => {
    const b = front.filter((q) => q.side === side).sort((a, c) => Math.abs(a.D - D) - Math.abs(c.D - D))[0];
    if (b) { b.failS = s; b.lean = 1; }
  };
  // a block ~150 m ahead of you at 0:10, on the left; one you pass at 0:19.5; others on the way to the plaza
  failAt(S(10 / SLOW) + 150, -1, 0.85);
  failAt(S(19.5 / SLOW) + 40, -1, 1.6);
  failAt(S(24 / SLOW) + 140, 1, 1.9);
  failAt(S(29 / SLOW) + 120, -1, 2.4);
  failAt(S(31 / SLOW) + 200, 1, 2.6);
  failAt(S(33 / SLOW) + 160, -1, 3.0);
}
export const DEBUG = { D_STAIR, D_CURVE, D_PLANT, D_RACK, FLIP: FLIP.D, STATUE, nPeople: PEOPLE.length, nCars: CARS.length, nB: BUILDINGS.length, DEC };

// ---------------- when things hit (story s), shared by the picture (vehicles.js) and the sound (audio.mjs) ----------------
const solve = (f) => { let lo = 0, hi = 5.5; if (f(hi) < 0) return 99; for (let k = 0; k < 44; k++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };
// a car: when its east end reaches the traffic island (the one that flips) or the bollard line
// traffic islands (concrete refuges, bolted to the ground) in each of the oncoming (left) lanes. Every car in that lane meets
// the island in turn (the farthest first) and flips over it. Lane 1's is placed so its nearest car flips at B.flip; lanes 2
// and 3 so that the car in view (~50 m ahead) flips at 0:20.5 and 0:27.5: a flip every few seconds through the middle.
const carEast = (c, s) => c.z + drift(s, c.a, c.u0) - c.len / 2;
const laneCars = (li) => CARS.filter((k) => k.dir === 1 && Math.abs(Math.abs(k.x) - LANES[li]) < 0.5);
const islandFor = (li, v, ahead) => {
  const s = v / SLOW;
  const c = laneCars(li).map((k) => ({ k, d: Math.abs(-carEast(k, s) - ahead) })).sort((a, b) => a.d - b.d)[0].k;
  return { x: -LANES[li] - 0.6, D: S(s) - carEast(c, s), w: 1.3, l: 7 };
};
export const ISLANDS = [ISLAND, islandFor(1, 20.5, 75), islandFor(2, 27.5, 85)];
export const carHitS = (c) => {
  let best = solve((s) => S(s) - carEast(c, s) - D_BOLLARDS);
  for (const is of ISLANDS) {
    if (Math.abs(c.x - is.x) > (is.w + 1.8) / 2) continue;
    if (-carEast(c, 0) > is.D - 0.5) continue;          // (already past it when the ground stopped)
    best = Math.min(best, solve((s) => S(s) - carEast(c, s) - is.D));
  }
  return best;
};
for (const c of CARS) { c.hitS = carHitS(c); c.island = c.hitS < solve((s) => S(s) - carEast(c, s) - D_BOLLARDS) - 1e-4; }
// the train's cars: when each one's front reaches the curve
export const TRAIN_LEAVE = Array.from({ length: TRAIN.cars }, (_, k) => solve((s) => S(s) - (trainFront(s) + k * TRAIN.carL) - D_CURVE));
export const STALL_HIT = STALLS.map((st) => solve((s) => S(s) - (st.z + drift(s, 0.55 * 9.81) - 0.6) - D_PLANT));
export const SCOOT_HIT = SCOOT.map((sc) => solve((s) => S(s) - (sc.z + drift(s, 0.5 * 9.81) - 0.5) - D_RACK));
