// Where everything is (metres). The street runs along z; you look down it toward -z. x: + is right (the road side).
// Cross-section: shop fronts on your side at x = -5; your pavement -5..1.6 (kerb at 1.6); the road 1.6..12.4 (parking lane
// 1.6-3.8 with the taxi, lane 1 3.8-7.0 going away from you with the bus and its queue, lane 2 7.0-10.2 coming toward you,
// far parking 10.2-12.4); the far pavement 12.4-16; the far shop fronts at x = 16. The tower closes the street 265 m away.
import { rng } from './util.js';

export const CAM = { x: 0.55, y: 1.6, z: 0.4, yaw: 5, pitch: 3, fov: 62 };   // yaw: degrees to the right of -z
export const KERB = 1.6, ROAD1 = 12.4, FRONT_L = -5, FRONT_R = 16;
export const LANE = { park: 2.7, l1: 5.4, l2: 8.6, farPark: 11.3 };

// your shelter: glass roof (underside ROOF.y), posts at its corners; the front-right post stands at the right of the frame
export const SHELTER = { x0: -0.85, x1: 1.35, z0: 0.9, z1: -1.95, y: 2.6, post: { x: 1.3, z: -1.9 } };
// the two people in the shelter just in front of you (lower left, lower right)
export const NEAR = [
  { x: 0.24, z: -1.3, yaw: 0.25, s: 0.9, hoodie: 0xe6b422, jeans: 0x2a2f3a, skin: 0xe3b08a, hair: 0x3a2414 },   // yellow raincoat
  { x: 1.35, z: -1.5, yaw: -0.3, s: 0.94, hoodie: 0x2f5d8a, jeans: 0x1c1c22, skin: 0x8a5a3c, hair: 0x141010 },   // blue jacket
];

export const CART = { x: -0.35, z: -7.6, yaw: 0.0 };          // the food cart; its gas flame on the grill
export const TAXI = { x: 2.6, z: -9.4, len: 4.5 };          // parked at the kerb, facing away from you
export const BUS = { x: 5.4, z: -20.2 };                      // stopped in lane 1 (12.2 m long)

const R = rng(20261215);
const pick = (a) => a[Math.floor(R() * a.length)];

// cars: a queue behind the bus in lane 1, a line coming toward you in lane 2, parked cars on the far side
export const CARS = [];
{
  const COLS = [0xd8d8d4, 0x1c1c1e, 0x8a9096, 0xb3201c, 0x1f3f78, 0xe8e6df, 0x2d4a2a, 0x5a5f66, 0xc9a24a, 0x7a1a20, 0xf2f2ee, 0x26292e];
  for (let z = -29.5; z > -200; z -= 5.6 + R() * 2.5) CARS.push({ x: LANE.l1 + (R() - 0.5) * 0.3, z, yaw: 0, kind: R() < 0.6 ? 0 : R() < 0.5 ? 1 : 2, col: pick(COLS) });
  for (let z = -14; z > -200; z -= 6 + R() * 5) CARS.push({ x: LANE.l2 + (R() - 0.5) * 0.3, z, yaw: Math.PI, kind: R() < 0.55 ? 0 : R() < 0.5 ? 1 : 3, col: pick(COLS) });
  for (let z = -22; z > -200; z -= 5.4 + R() * 4) if (R() < 0.8) CARS.push({ x: LANE.farPark, z, yaw: 0, kind: R() < 0.6 ? 0 : 1, col: pick(COLS) });
  for (let z = -16; z > -200; z -= 5.4 + R() * 6) if (R() < 0.6) CARS.push({ x: LANE.park, z, yaw: 0, kind: R() < 0.6 ? 0 : 2, col: pick(COLS) });
}

// shop buildings along both sides: [side, z-centre, width, height, depth, colour, sign colour]
export const SHOPS = [];
{
  const WALL = [0xd9c9a8, 0xb85a3c, 0xe8e0d0, 0x8a6a50, 0xc8b08a, 0x6f7f8a, 0xe0b080, 0xa04030, 0xf0e8d8, 0x5a6a5a];
  const SIGN = [0xff3b30, 0x30c0ff, 0xffd030, 0x40ff80, 0xff60c0, 0xffffff, 0xff8a20];
  const AWN = [[0xc8202a, 0xf4efe6], [0x1f6a3a, 0xf4efe6], [0x1f3f88, 0xf4efe6], [0xe8a020, 0x3a2a1a], [0x7a1a40, 0xf0d8c0], [0x2a2a2a, 0xe8c040], [0xd04a20, 0xf8e8c8]];
  for (const side of [-1, 1]) {
    let z = 12;
    while (z > -245) {
      const w = 7 + R() * 7;
      const zc = z - w / 2;
      const h = 11 + Math.floor(R() * 4) * 3.4 + (R() < 0.15 ? 10 : 0);
      SHOPS.push({ side, z: zc, w: w - 0.25, h, d: 18 + R() * 8, x: side < 0 ? FRONT_L : FRONT_R, wall: pick(WALL), sign: pick(SIGN), awn: pick(AWN),
        hasAwn: R() < 0.82, seed: R() });
      z -= w;
      if (R() < 0.08 && z < -40) z -= 9;       // a side street now and then
    }
  }
}
export const TOWER = { x: 6, z: -268, w: 42, d: 40, h: 172 };

// lamp posts along both kerbs
export const LAMPS = [];
for (let z = -34; z > -240; z -= 24) { LAMPS.push({ x: KERB + 0.35, z }); LAMPS.push({ x: ROAD1 - 0.35, z: z - 12 }); }

// people on the street (reset at every world). Each: a spot, which way they face, colours, and a doorway to run to.
export const STREET = [];
{
  const SHIRT = [0xe8e4dc, 0x2a4a8a, 0xb02a2a, 0x2e7a4a, 0xf0c030, 0x6a3a8a, 0x1c1c1c, 0xd87a2a, 0x4a9ac8, 0xc84a7a, 0x8a8a8a, 0x3a5a3a, 0xa0522d];
  const PANTS = [0x24365a, 0x1c1c1e, 0x5a5048, 0x8a7a60, 0x2a2a3a, 0xd8d0c0, 0x3a3a3a];
  const SKIN = [0xf1c8a6, 0xe0ac86, 0xc68a62, 0x9a6440, 0x6e4528, 0xd59b72];
  const HAIR = [0x1d1612, 0x2e2018, 0x4a3020, 0x151515, 0x6b4a2a, 0xa07a48];
  const UMB = [0x1a1a1e, 0xc8202a, 0x1f3f88, 0xe8c020, 0x2a7a4a, 0x8a2a8a, 0xf2f2ee, 0xe86a20, 0x2a9ac8];
  const add = (x, z, opts = {}) => STREET.push({
    x, z, yaw: opts.yaw ?? (R() < 0.55 ? (R() - 0.5) * 0.6 : Math.PI + (R() - 0.5) * 0.6), umb: opts.umb ?? (R() < 0.8),
    umbCol: opts.umbCol ?? pick(UMB), shirt: pick(SHIRT), pants: pick(PANTS), skin: pick(SKIN), hair: pick(HAIR), seed: R(),
    near: !!opts.near, walk: opts.walk ?? (R() < 0.6), dir: R() < 0.5 ? 1 : -1, hero: opts.hero ?? -1,
  });
  // the near ones, placed by hand: the first umbrella is hero 0 (3.3 m, in the middle of the frame)
  add(0.78, -3.3, { yaw: Math.PI - 0.25, umb: true, umbCol: 0xe8c020, near: true, walk: false, hero: 0 });
  add(-0.15, -4.6, { yaw: 0.3, umb: true, umbCol: 0xc8202a, near: true, walk: false, hero: 1 });
  add(1.3, -5.4, { yaw: Math.PI + 0.5, umb: true, umbCol: 0x2a9ac8, near: true, walk: false, hero: 2 });
  add(0.35, -6.3, { yaw: 0.1, umb: true, umbCol: 0x2a7a4a, near: true, hero: 3 });
  add(-1.3, -9.4, { yaw: 2.8, umb: true, umbCol: 0xf2f2ee, near: true, hero: 4 });
  add(1.05, -8.6, { yaw: -0.4, umb: false, near: true, hero: 5 });
  add(0.6, -12.0, { umb: true, near: true });
  add(-0.9, -13.2, { umb: true, near: true });
  // the rest: along both pavements, thinning with distance
  const taken = STREET.map((p) => ({ x: p.x, z: p.z }));
  const free = (x, z, r) => taken.every((p) => Math.hypot(p.x - x, p.z - z) > r);
  for (let z = -10; z > -120; z -= 0.9 + (z < -50 ? 1.6 : 0)) {
    for (const [x0, x1] of [[-4.4, 1.2], [12.8, 15.4]]) {
      if (R() > (x0 > 0 ? 0.55 : 0.8)) continue;
      const x = x0 + R() * (x1 - x0), zz = z - R() * 0.8;
      if (x0 < 0 && Math.abs(zz - CART.z) < 1.4 && x > -1.4 && x < 0.7) continue;
      if (free(x, zz, 0.9)) { taken.push({ x, z: zz }); add(x, zz); }
    }
  }
}
// the shop doorway nearest a person (where they run for cover): on their own pavement, at the shop fronts
export function doorFor(p) {
  const left = p.x < 6;
  const fx = left ? FRONT_L + 0.5 : FRONT_R - 0.5;
  return { x: fx, z: p.z - 1.5 - (p.seed * 3) };
}
