// Where everything is. The avenue runs east (-z); D is the distance down it from where you stand at the moment the ground
// stops (things fixed to the ground sit at world z = -D). Moving things (people, cars, buses, the train, stalls, scooters)
// are given in your frame at that moment: x, and z (- = ahead of you).
// Cross-section (x, + = right on screen):
//   promenade |x| < 7: lamp posts and palms on its centre line (x = 0); you and the crowd in streams at x 1.25..5.5 (you at
//     2.4), -2.45..-1.25 and -6.5..-5.0; the market stalls slide between them at x -3.7
//   bike lanes 7..8.8 each side; three car lanes 8.8..18 (centres 10.35, 13.45, 16.55): right = eastbound, left = westbound
//   right verge 18..20 with the elevated metro's piers (x 19); sidewalks to 24 (left: -18..-24); building fronts at |x| 24
// Four stretches (rework, Dec 9): A market street (D < 230), B the metro station (230-830), C the glass towers with a road
// bridge across (830-1700), D the plaza (1700 to the tower).
// Every hit is placed so it happens at its beat (timeline.js B) on the new clock (sOf: video -> story seconds).
import { rng, clamp } from './util.js';
import { S, sOf, drift, D_TOWER, DEC, B } from './timeline.js';

export const PROM = 7, BIKE = 8.8, ROAD = 18, FRONT = 24;
export const LANES = [10.35, 13.45, 16.55];
export const VIA = { x: 19, w: 9, y0: 7.0, y1: 8.2 };          // the metro viaduct's deck (bottom, top)
export const CROSS = [125, 290, 470, 650, 1030, 1220, 1420, 1600];  // cross streets (centre D), 18 m wide
export const CROSS_W = 18;
export const STRETCH = { B: 230, C: 830, D: 1700 };
export const D_PLAZA = STRETCH.D;
export const TOWER = { D: D_TOWER, w: 64, d: 64, h: 300, lobby: 11 };
const solve = (f) => { let lo = 0, hi = 5.5; if (f(0) >= 0) return 0; if (f(hi) < 0) return 99; for (let k = 0; k < 44; k++) { const m = (lo + hi) / 2; if (f(m) < 0) lo = m; else hi = m; } return (lo + hi) / 2; };

// ---------------- the moving things (your frame at s = 0) ----------------
const R = rng(20261209);
const pick = (a) => a[Math.floor(R() * a.length)];

export const YOU = { x: 2.4, z: 0 };

// the red bus: lane 3, 32 m ahead, pulling away from its stop at 4 m/s and edging right: at B.bus the station's concrete stair
// tower takes its front off. It slides on its rims and belly (mu 0.5).
export const BUS = { x: 15.3, z: -32, u0: 4, vx: 2.2, a: 0.5 * 9.81, L: 12.2, W: 2.55 };
export const BUS_HIT = sOf(B.bus);
const busFront = (s) => BUS.z + drift(s, BUS.a, BUS.u0) - BUS.L / 2;
export const D_STAIR = S(BUS_HIT) - busFront(BUS_HIT);           // the stair tower's west face
// after the hit: its front is gone and it has lost most of its lead (34 m/s): its nose swings left and it slides back past
// you on the right, shedding sparks; kept inside the right roadway
export function busPath(s) {
  const sb = BUS_HIT;
  if (s <= sb) return { x: BUS.x + BUS.vx * Math.max(0, s), z: BUS.z + drift(s, BUS.a, BUS.u0), yaw: 0, hit: 0 };
  const t = s - sb;
  const zb = BUS.z + drift(sb, BUS.a, BUS.u0);
  const z = zb + drift(s, BUS.a, BUS.u0) - drift(sb, BUS.a, BUS.u0) + 34 * t;
  const x = BUS.x + BUS.vx * sb - 1.6 * (1 - Math.exp(-t / 0.1)) - 0.6 * t;
  const yaw = Math.min(0.5, 0.25 * t + 0.25 * (1 - Math.exp(-t / 0.12)));      // its nose swings left, away from the tower
  return { x, z, yaw, hit: t };
}
// the blue coach: lane 2, 110 m ahead, cruising at 10 m/s: it slides the whole way and reaches the tower just before you
export const COACH = { x: 13.45, z: -110, u0: 10, a: 0.5 * 9.81, L: 12.2, W: 2.55 };
export const coachZ = (s) => COACH.z + drift(s, COACH.a, COACH.u0);
export const COACH_HIT = solve((s) => S(s) - (coachZ(s) - COACH.L / 2) - D_TOWER);

// the train: three bright yellow cars on the viaduct (floor 8.6 m up), running east at 14 m/s; after the stop its wheels skid
// on the rails (mu 0.15), so it pulls ahead of you. The line ends at a terminus wall at D_END: the front car bursts through it
// at B.train and the cars fly on over the right lanes, falling, and land ahead in plain view.
export const TRAIN = { x: VIA.x - 2.1, y: VIA.y1 + 0.4, z: -58, u0: 14, a: 0.15 * 9.81, cars: 3, carL: 19.5 };
export const trainFront = (s) => TRAIN.z + drift(s, TRAIN.a, TRAIN.u0);
const sTrain = sOf(B.train);
export const D_END = S(sTrain) - trainFront(sTrain);

// cars: right lanes eastbound (facing -z) at 8-14 m/s, left lanes westbound (facing +z) at 9-13 m/s. Rims on asphalt, mu 0.5.
// (Right: lane 3 is the bus's and then where the train comes down, so no cars; lanes 1-2 only well ahead, clear of the coach.)
export const CARS = [];
const COLORS = [0xd8d8d4, 0x1c1c1e, 0x8a9096, 0xb3201c, 0x1f3f78, 0xe8e6df, 0x2d4a2a, 0x5a5f66, 0xc9a24a, 0x7a1a20, 0xf2f2ee, 0x26292e];
{
  for (const [side, dir] of [[1, -1], [-1, 1]]) {
    for (let li = 0; li < 3; li++) {
      let z = side > 0 ? -60 - R() * 8 : -14 - R() * 8;
      while (z > (side > 0 ? -230 : -330)) {
        const kind = R() < 0.55 ? 0 : R() < 0.5 ? 1 : R() < 0.6 ? 2 : 3;
        const len = [4.5, 4.0, 4.6, 4.9][kind];
        const skip = side > 0 && (li === 2 || (li === 1 && z > -145 && z < -80));
        if (!skip) CARS.push({ x: side * LANES[li] + (R() - 0.5) * 0.4, z, dir, u0: dir === -1 ? 8 + R() * 6 : -(9 + R() * 4), kind, col: pick(COLORS), len, a: (0.46 + R() * 0.08) * 9.81, yawRate: (R() - 0.5) * 0.25, seed: R() });
        z -= len + 5 + R() * 14;
      }
    }
  }
}

// the market: six stalls sliding between the left streams (x -3.7); a row of concrete planters stops them at B.market
export const STALLS = [];
for (let i = 0; i < 6; i++) STALLS.push({ x: -3.7 + (R() - 0.5) * 0.2, z: -9 - i * 5.2 - R() * 1.0, yaw: (R() - 0.5) * 0.2, seed: R(), canopy: i % 3 });
export const D_PLANT = (() => { const s = sOf(B.market); const lead = Math.min(...STALLS.map((k) => k.z)); return S(s) - (lead + drift(s, 0.55 * 9.81) - 1.2); })();

// rental scooters and bikes in the right bike lane; a bike rack at its kerb stops them at B.scoot
export const SCOOT = [];
for (let i = 0; i < 7; i++) SCOOT.push({ x: 7.6 + R() * 0.8, z: -12 - i * 3.4 - R() * 1.5, bike: i % 3 === 1, yaw: (R() - 0.5) * 0.3, seed: R() });
export const D_RACK = (() => { const s = sOf(B.scoot); const lead = Math.min(...SCOOT.map((k) => k.z)); return S(s) - (lead + drift(s, 0.5 * 9.81) - 0.9); })();

// ---------------- people ----------------
export const HEROES = [
  { x: 4.3, z: -3.4, yaw: 0.25, cloth: [0x2a6cc8, 0x2b2b30, 0xc68a62, 0x1d1612] },     // blue shirt, ahead right
  { x: 1.6, z: -6.0, yaw: 2.9, cloth: [0xf2d24a, 0x3a3f4a, 0x9a6440, 0x151515] },      // yellow, facing you (falls backward)
  { x: 5.1, z: -8.6, yaw: -1.4, cloth: [0x2e9a5a, 0xd9d2c0, 0xe0ac86, 0x6b4a2a] },     // green, crossing (falls sideways)
  { x: -1.8, z: -4.6, yaw: 0.1, cloth: [0xe86a2a, 0x24365a, 0xf1c8a6, 0x4a3020] },     // orange, left stream
  { x: 3.1, z: -12.5, yaw: 0.4, cloth: [0xeeeeea, 0x1c2a44, 0x6e4528, 0x1d1612] },     // white, further ahead
];
export const STREAMS = [[1.25, 5.5], [-2.45, -1.25], [-6.5, -5.0]];
// (rework 4, owner: not enough destruction in the middle of the frame) delivery vans and a food truck parked along the
// promenade ahead of you (x ~3.6: centre-right of the frame 15-40 m ahead). Each one slides with you (rims and belly, mu 0.5)
// until a steel pole in its line (POLES) stops its front dead: it folds round it and goes up and over, end over end, thrown back
// toward you and out to the right (clear of you), and comes down in the bike lane. [x, z, video s of the hit]
export const VANS = [[-16, 0, 9.0], [-23, -2, 15.6], [-30, -3, 22.0], [-37, -4, 28.0], [-44, -4.6, 33.6]].map(([z, u0, v], i) => ({
  x: 4.3, z, u0, v, kind: i === 2 ? 2 : 3, len: i === 2 ? 4.6 : 4.9, col: [0xf2f2ee, 0xd8d8d4, 0xc9a24a, 0x1f3f78, 0xb3201c][i], seed: [0.31, 0.77, 0.52, 0.12, 0.9][i] }));
// (u0: the later ones were creeping west toward you, so each is 18-37 m ahead when it hits: in the middle of the frame)
export const PEOPLE = [];
{
  const SHIRT = [0xe8e4dc, 0x2a4a8a, 0xb02a2a, 0x2e7a4a, 0xf0c030, 0x6a3a8a, 0x1c1c1c, 0xd87a2a, 0x4a9ac8, 0xc84a7a, 0x8a8a8a, 0xf6f6f0, 0x3a5a3a, 0xa0522d];
  const PANTS = [0x24365a, 0x1c1c1e, 0x5a5048, 0x8a7a60, 0x2a2a3a, 0xd8d0c0, 0x3a3a3a];
  const SKIN = [0xf1c8a6, 0xe0ac86, 0xc68a62, 0x9a6440, 0x6e4528, 0xd59b72];
  const HAIR = [0x1d1612, 0x2e2018, 0x4a3020, 0x151515, 0x6b4a2a, 0xa07a48];
  const taken = [YOU, ...HEROES].map((h) => ({ x: h.x, z: h.z }));
  // (the vans' lane is kept clear of people from 10 to 52 m ahead: they would slide through each other)
  for (let z = -10; z > -52; z -= 0.8) for (const x of [3.3, 4.3, 5.3]) taken.push({ x, z });
  const free = (x, z, r) => taken.every((p) => Math.hypot(p.x - x, p.z - z) > r);
  const add = (x, z, xr, far = false) => {
    taken.push({ x, z });
    const r = R();
    // facing: most walk along the promenade (east or west), some cross
    const yaw = r < 0.5 ? (R() - 0.5) * 0.5 : r < 0.88 ? Math.PI + (R() - 0.5) * 0.5 : (R() < 0.5 ? 1 : -1) * (1.2 + R() * 0.5);
    PEOPLE.push({
      x, z, yaw, far, xr, walk: R() * 6.28, kid: R() < 0.08,
      shirt: pick(SHIRT), pants: pick(PANTS), skin: pick(SKIN), hair: pick(HAIR),
      // (rework 3: friction spread 0.42-0.78 so the crowd shifts round you: some slide ahead, some fall back past you)
      mu: 0.42 + R() * 0.36, bounce: R(), seed: R(),
    });
  };
  for (const xr of STREAMS) {
    const [x0, x1] = xr;
    for (let z = 5; z > -100; ) {
      const dens = z > -25 ? 1.0 : z > -60 ? 0.75 : 0.5;
      for (let k = 0; k < 3; k++) {
        const x = x0 + R() * (x1 - x0), zz = z - R() * 1.6;
        // (nobody between you and the camera)
        if (R() < dens * (x1 - x0 > 2 ? 1 : 0.55) && free(x, zz, 1.15) && zz < (x > 0 ? -1.8 : 0.5) && !(zz > -5.5 && x > 0.6 && x < 3.4)) add(x, zz, xr);
      }
      z -= 1.25 + (z < -40 ? 1.2 : 0);
    }
  }
  for (const side of [-1, 1]) for (let z = -30; z > -160; z -= 3 + R() * 4) {
    const x = side * (21.5 + R() * 1.8);
    if (free(x, z, 1.2)) add(x, z, [Math.min(side * 20.8, side * 23.6), Math.max(side * 20.8, side * 23.6)], true);
  }
  // nobody in your own line may slide through you or the camera: ahead of you they slide on (mu <= yours), behind they fall back
  for (const p of PEOPLE) if (Math.abs(p.x - YOU.x) < 1.4) p.mu = p.z < 0 ? Math.min(p.mu, 0.58) : Math.max(p.mu, 0.62);
}

// ---------------- fixed things (D = metres down the avenue) ----------------
// the road bridge across the avenue in the glass-tower stretch: its middle pier passes between the streams at B.pier
export const BRIDGE = { D: S(sOf(B.pier)) - 2.5, len: 11, y0: 7.2, y1: 8.8, piers: [0, -7.6, 7.6, -19.2, 19.2] };
const nearBridge = (D) => Math.abs(D - BRIDGE.D - BRIDGE.len / 2) < 14;
// the centre line: lamp posts and palms, alternating every 15 m, out to the plaza (none under the bridge)
export const CENTRE = [];
for (let D = -60; D < D_PLAZA; D += 15) if (!nearBridge(D)) CENTRE.push({ D, kind: Math.round(D / 15) % 2 === 0 ? 'post' : 'palm', seed: R() });
// palms along both kerbsides, and street lights there
export const KERB = [];
for (const side of [-1, 1]) for (let D = -40; D < D_PLAZA - 10; D += 12 + R() * 2) {
  if (CROSS.some((c) => Math.abs(c - D) < CROSS_W / 2 + 2) || nearBridge(D)) continue;
  KERB.push({ x: side * (side > 0 ? 20.6 : 18.6), D, kind: R() < (D < STRETCH.B ? 0.8 : 0.45) ? 'palm' : 'post', seed: R() });
}
// the row of concrete planters that stops the market (x -3.7)
export const PLANTERS = [0, 3.6, 7.2].map((d) => ({ x: -3.7, D: D_PLANT + d, w: 2.3, l: 2.8 }));
// benches along the right edge (x 6.35), past where the right stream ends (x 5.5)
export const BENCHES = [];
for (let D = 20; D < D_PLAZA - 20; D += 22 + R() * 18) if (!nearBridge(D)) BENCHES.push({ x: 6.35, D, seed: R() });
export const RACK = { x: 7.9, D: D_RACK };
// the viaduct's piers along the right verge to the terminus, the station (platforms) round the stair tower
export const PIERS = [];
for (let D = -300; D < D_END; D += 30) if (Math.abs(D - D_STAIR - 3) > 8) PIERS.push({ D, x: VIA.x });
export const STATION = { D0: D_STAIR - 50, D1: D_STAIR + 70, stair: { D: D_STAIR, x0: 17.4, x1: 20.6, l: 7 } };

// ---------------- poles: crash-rated steel posts (they stand in the wind: physics.mjs) in the crowd's streams ----------------
// placed so the person nearest in line (the near ones are the five round you) slams into one at each of these moments; everyone
// further along the same line meets it earlier. [x, video s, how far ahead it is met then (m)]. Never in your line or the camera's.
const VAN_A = 0.5 * 9.81;
const vanEast = (vn, s) => vn.z + drift(s, VAN_A, vn.u0) - vn.len / 2;
// (the people's poles: placed so a row of people 10-30 m ahead, near the middle of the frame, slam into each in turn)
export const PPOLES = [[-1.9, 5.4, 8]];
export const POLES = [
  ...VANS.map((vn) => ({ x: vn.x, D: S(sOf(vn.v)) - vanEast(vn, sOf(vn.v)), van: true })),
  ...PPOLES.map(([x, v, ahead]) => ({ x, D: S(sOf(v)) + ahead })),
];

// ---------------- the train after it leaves the line: flying on, falling; the road bridge is in its way ----------------
export const trainCarFree = (k, s) => {
  const sl = TRAIN_LEAVE_[k];
  const zOn = (ss) => trainFront(ss) + k * TRAIN.carL;
  if (s <= sl) return { z: zOn(s) + (TRAIN.carL - 0.6) / 2, y: TRAIN.y, t: 0 };
  const t = s - sl, uRel = TRAIN.u0 + (DEC - TRAIN.a) * sl;
  return { z: zOn(sl) - uRel * t - 0.5 * DEC * t * t + (TRAIN.carL - 0.6) / 2, y: Math.max(0, TRAIN.y - 4.905 * t * t), t };
};
// (computed here before the hit list below needs it)
const TRAIN_LEAVE_ = Array.from({ length: TRAIN.cars }, (_, k) => solve((s) => S(s) - (trainFront(s) + k * TRAIN.carL) - D_END));

// ---------------- buildings: each stretch its own look ----------------
// kinds: 0 glass office, 1 concrete office (window grid), 2 old stucco (punched windows, tropical colours), 3 hotel / flats
export const BUILDINGS = [];
{
  const STUCCO = [0xf0c060, 0xe0785a, 0x7ac0b0, 0xf2e2c0, 0xe8a0b0, 0x8ab0e0, 0xf09a40, 0xc0d870];
  const CONC = [0xbcb8b0, 0xa8a49c, 0xc8c4bc, 0x9a968e];
  const GLASS = [0x2f6f95, 0x2a7a7a, 0x3a5a9a, 0x4a8aa0];
  for (const side of [-1, 1]) {
    let D = -120;
    while (D < D_PLAZA - 10) {
      const nextCross = CROSS.find((c) => c - CROSS_W / 2 > D - 1);
      const blockEnd = Math.min(nextCross !== undefined ? nextCross - CROSS_W / 2 : 1e9, D_PLAZA);
      const st = D < STRETCH.B ? 'A' : D < STRETCH.C ? 'B' : 'C';
      let w = st === 'A' ? 9 + R() * 8 : st === 'B' ? 18 + R() * 20 : 26 + R() * 18;
      if (blockEnd - D < w + 6) w = blockEnd - D;
      if (w < 6) { D = (nextCross ?? D) + CROSS_W / 2; if (nextCross === undefined) break; continue; }
      let kind, h, col, set = 0;
      if (st === 'A') { kind = 2; h = (3 + Math.floor(R() * 3)) * 3.9 + 1.5; col = pick(STUCCO); }
      else if (st === 'B') { kind = R() < 0.75 ? 1 : 3; h = (6 + Math.floor(R() * 6)) * 3.6 + 1.5; col = pick(CONC); }
      else { kind = 0; h = (16 + Math.floor(R() * 22)) * 3.6 + 1.5; col = pick(GLASS); set = 2 + R() * 3; }
      BUILDINGS.push({ side, D: D + w / 2, w: w - (st === 'A' ? 0.4 : 1.5), dep: 22 + R() * 20, h, x: side * (FRONT + set), kind, col, seed: R(), stretch: st });
      D += w;
      if (D >= blockEnd - 0.5 && nextCross !== undefined && blockEnd < D_PLAZA) D = nextCross + CROSS_W / 2;
    }
  }
  // a second row behind, seen over the first between gaps (taller toward the glass stretch)
  for (const side of [-1, 1]) for (let D = -100; D < D_PLAZA + 300; D += 30 + R() * 30) {
    const tall = D > STRETCH.C - 100;
    BUILDINGS.push({ side, D, w: 22 + R() * 20, dep: 30, h: tall ? 70 + R() * 70 : 22 + R() * 20, x: side * (FRONT + 46 + R() * 20), kind: tall ? 0 : R() < 0.5 ? 1 : 2, col: tall ? pick(GLASS) : R() < 0.5 ? 0xc8c4bc : 0xd9c9a8, seed: R(), back: true });
  }
  // the plaza's flanks: lower blocks with colonnades, set back
  for (const side of [-1, 1]) for (let D = D_PLAZA + 10; D < D_TOWER - 20; D += 34 + R() * 10) {
    BUILDINGS.push({ side, D: D + 15, w: 30, dep: 30, h: 22 + R() * 14, x: side * (52 + R() * 6), kind: 2, col: pick([0xe9dcc0, 0xd9b98a, 0xe6c7a0, 0xf0e6d2]), seed: R() });
  }
}

// ---------------- when things hit (story s), shared by the picture (vehicles.js) and the sound (audio.mjs) ----------------
// kerb islands (concrete refuges bolted to the ground) in the oncoming (left) lanes 1 and 2, and a bollard line across the
// left roadway where the avenue opens into the plaza. Every car in a lane meets its island in turn (the farthest first) and
// flips over it; lane 1's is placed so the car ~50 m ahead flips at B.flip, lane 2's so the one ~60 m ahead flips at B.flip2.
const carEast = (c, s) => c.z + drift(s, c.a, c.u0) - c.len / 2;
const laneCars = (li) => CARS.filter((k) => k.dir === 1 && Math.abs(Math.abs(k.x) - LANES[li]) < 0.5);
const islandFor = (li, v, ahead) => {
  const s = sOf(v);
  const c = laneCars(li).map((k) => ({ k, d: Math.abs(-carEast(k, s) - ahead) })).sort((a, b) => a.d - b.d)[0].k;
  return { x: -LANES[li] - 0.6, D: S(s) - carEast(c, s), w: 1.3, l: 7 };
};
export const ISLANDS = [islandFor(0, B.flip, 50), islandFor(1, B.flip2, 60)];
export const D_BOLLARDS = D_PLAZA + 2;          // across the left roadway only (x -8.8 .. -18)
export const carHitS = (c) => {
  if (c.dir === -1) return solve((s) => S(s) - carEast(c, s) - D_TOWER);   // eastbound: the tower
  let best = solve((s) => S(s) - carEast(c, s) - D_BOLLARDS);
  for (const is of ISLANDS) {
    if (Math.abs(c.x - is.x) > (is.w + 1.8) / 2) continue;
    if (-carEast(c, 0) > is.D - 0.5) continue;          // (already past it when the ground stopped)
    best = Math.min(best, solve((s) => S(s) - carEast(c, s) - is.D));
  }
  return best;
};
for (const c of CARS) { c.hitS = carHitS(c); c.tower = c.dir === -1; c.island = !c.tower && c.hitS < solve((s) => S(s) - carEast(c, s) - D_BOLLARDS) - 1e-4; }
for (const vn of VANS) CARS.push({ x: vn.x, z: vn.z, dir: 1, u0: vn.u0, kind: vn.kind, col: vn.col, len: vn.len, a: VAN_A, yawRate: (vn.seed - 0.5) * 0.06, seed: vn.seed,
  prom: true, tower: false, island: false, hitS: sOf(vn.v), poleD: S(sOf(vn.v)) - vanEast(vn, sOf(vn.v)) });
// the train's cars: when each one's front reaches the terminus wall
export const TRAIN_LEAVE = Array.from({ length: TRAIN.cars }, (_, k) => solve((s) => S(s) - (trainFront(s) + k * TRAIN.carL) - D_END));
export const TRAIN_FALL = Math.sqrt(TRAIN.y / 4.905);
// each flying car meets the road bridge's west face (the cars behind meet the wreck of the one before, crushed to 55%)
export const TRAIN_BRIDGE = [];
for (let k = 0; k < TRAIN.cars; k++) {
  const face = BRIDGE.D - k * TRAIN.carL * 0.55;
  TRAIN_BRIDGE.push(solve((s) => S(s) - (trainCarFree(k, s).z - (TRAIN.carL - 0.6) / 2) - face));
}
export const STALL_HIT = STALLS.map((st) => solve((s) => S(s) - (st.z + drift(s, 0.55 * 9.81) - 0.6) - D_PLANT));
export const SCOOT_HIT = SCOOT.map((sc) => solve((s) => S(s) - (sc.z + drift(s, 0.5 * 9.81) - 0.5) - D_RACK));
// people reach the tower (they go into the dust there)
export const personHitS = (z, mu) => solve((s) => S(s) - (z + drift(s, mu * 9.81) - 0.5) - D_TOWER);
export const DEBUG = { TB: TRAIN_BRIDGE, D_STAIR, D_END, D_PLANT, D_RACK, BRIDGE: BRIDGE.D, ISL: ISLANDS.map((i) => i.D.toFixed(0)), COACH_HIT, nPeople: PEOPLE.length, nCars: CARS.length, nB: BUILDINGS.length };
