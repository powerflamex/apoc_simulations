// Where everything is (metres). The street runs along z; you look down it toward -z. x: + is right (the road side).
// Cross-section: shop fronts on your side at x = -2 (a 3.6 m pavement, awnings out over it); kerb at 1.6; the road
// 1.6..12.4 (parking lane 1.6-3.8 with the taxi, lane 1 3.8-7.0 coming toward you with the bus and its queue, lane 2
// 7.0-10.2 going away, far parking 10.2-12.4); the far pavement 12.4-16; the far shop fronts at x = 16.
// Fix pass (Dec 16): the camera stands at the front of the shelter by the kerb, turned 4 degrees toward the road and a
// little down, so the close things (three people coming at you, the cart, the taxi) fill the band between the text and
// the captions; the tower stands in the middle of the frame at the end of the street.
import { rng } from './util.js';

export const CAM = { x: 1.4, y: 1.6, z: -0.6, yaw: 4, pitch: 3, fov: 62 };   // yaw: degrees to the right of -z
export const KERB = 1.6, ROAD1 = 12.4, FRONT_L = -2.0, FRONT_R = 16;
export const LANE = { park: 2.7, l1: 5.4, l2: 8.6, farPark: 11.3 };

// your shelter: a cantilevered glass roof (posts at the back, out of the picture); its front edge is a strip along the top
export const SHELTER = { x0: 0.0, x1: 2.45, z0: 0.9, z1: -2.75, y: 2.6, posts: [[0.06, 0.84], [2.39, 0.84], [0.06, -0.9], [2.39, -0.9]] };
// the two people in the shelter with you: a head and shoulder in each lower corner, hunched under the roof
export const NEAR = [
  { x: 0.86, z: -2.45, yaw: 0.35, s: 0.88, hoodie: 0xe6b422, jeans: 0x2a2f3a, skin: 0xe3b08a, hair: 0x3a2414 },   // yellow raincoat
  { x: 2.26, z: -2.4, yaw: -0.45, s: 0.9, hoodie: 0x2f5d8a, jeans: 0x1c1c22, skin: 0x8a5a3c, hair: 0x141010 },   // blue jacket
];
// the three people coming at you along the pavement with umbrellas (jointed figures, facing you)
export const HEROES = [
  { x: 1.0, z: -3.6, hoodie: 0xc8262a, jeans: 0x24365a, skin: 0xd59b72, hair: 0x2a1a10, umb: 0xe8c020, s: 0.97 },   // red jacket, yellow umbrella (frame 0)
  { x: 0.15, z: -4.6, hoodie: 0x2e7a4a, jeans: 0x3a3a3a, skin: 0x9a6440, hair: 0x151515, umb: 0x2a9ac8, s: 0.95 },  // green, blue umbrella
  { x: 0.75, z: -5.4, hoodie: 0xf0f0ea, jeans: 0x5a5048, skin: 0xf1c8a6, hair: 0x6b4a2a, umb: 0xc8202a, s: 0.92 },  // white, red umbrella
];

export const CART = { x: 0.6, z: -7.1, yaw: 0.25 };          // the food cart, its gas flame and cloth awning
export const TAXI = { x: 3.0, z: -7.7, len: 4.5, yaw: Math.PI - 0.42 };   // at the kerb, nose out toward you: three-quarter view
export const BUS = { x: 5.4, z: -26.2 };                      // stopped in lane 1, facing you, 20 m back
export const TOWER = { x: 22, z: -268, w: 30, d: 30, h: 70 };

const R = rng(20261216);
const pick = (a) => a[Math.floor(R() * a.length)];

// cars: a queue behind the bus in lane 1 (facing you, lights on), a line going away in lane 2, parked cars
export const CARS = [];
{
  const COLS = [0xd8d8d4, 0x1c1c1e, 0x8a9096, 0xb3201c, 0x1f3f78, 0xe8e6df, 0x2d4a2a, 0x5a5f66, 0xc9a24a, 0x7a1a20, 0xf2f2ee, 0x26292e];
  for (let z = -35.5; z > -200; z -= 5.6 + R() * 2.5) CARS.push({ x: LANE.l1 + (R() - 0.5) * 0.3, z, yaw: Math.PI, kind: R() < 0.6 ? 0 : R() < 0.5 ? 1 : 2, col: pick(COLS) });
  for (let z = -16; z > -200; z -= 6 + R() * 5) CARS.push({ x: LANE.l2 + (R() - 0.5) * 0.3, z, yaw: 0, kind: R() < 0.55 ? 0 : R() < 0.5 ? 1 : 3, col: pick(COLS) });
  for (let z = -22; z > -200; z -= 5.4 + R() * 4) if (R() < 0.8) CARS.push({ x: LANE.farPark, z, yaw: 0, kind: R() < 0.6 ? 0 : 1, col: pick(COLS) });
  for (let z = -13; z > -200; z -= 5.4 + R() * 6) if (R() < 0.6) CARS.push({ x: LANE.park, z, yaw: Math.PI, kind: R() < 0.6 ? 0 : 2, col: pick(COLS) });
}

// shop buildings along both sides
export const SHOPS = [];
{
  const WALL = [0xd9c9a8, 0xb85a3c, 0xe8e0d0, 0x8a6a50, 0xc8b08a, 0x6f7f8a, 0xe0b080, 0xa04030, 0xf0e8d8, 0x5a6a5a];
  const SIGN = [0xff3b30, 0x30c0ff, 0xffd030, 0x40ff80, 0xff60c0, 0xffffff, 0xff8a20];
  const AWN = [[0xc8202a, 0xf4efe6], [0x1f6a3a, 0xf4efe6], [0x1f3f88, 0xf4efe6], [0xe8a020, 0x3a2a1a], [0x7a1a40, 0xf0d8c0], [0x2a2a2a, 0xe8c040], [0xd04a20, 0xf8e8c8]];
  for (const side of [-1, 1]) {
    let z = 6;
    while (z > -245) {
      const w = 6.5 + R() * 6;
      const zc = z - w / 2;
      const h = 11 + Math.floor(R() * 4) * 3.4 + (R() < 0.15 ? 10 : 0);
      SHOPS.push({ side, z: zc, w: w - 0.25, h, d: 18 + R() * 8, x: side < 0 ? FRONT_L : FRONT_R, wall: pick(WALL), sign: pick(SIGN), awn: pick(AWN),
        hasAwn: side < 0 ? R() < 0.92 : R() < 0.75, seed: R() });
      z -= w;
      if (R() < 0.07 && z < -40) z -= 9;
    }
  }
}

// lamp posts along both kerbs (none in the middle of the close picture)
export const LAMPS = [];
for (let z = -30; z > -240; z -= 24) { LAMPS.push({ x: KERB + 0.35, z }); LAMPS.push({ x: ROAD1 - 0.35, z: z - 12 }); }

// the background crowd (low-poly, from ~7 m on): along both pavements and under the awnings
export const STREET = [];
{
  const SHIRT = [0xe8e4dc, 0x2a4a8a, 0xb02a2a, 0x2e7a4a, 0xf0c030, 0x6a3a8a, 0x1c1c1c, 0xd87a2a, 0x4a9ac8, 0xc84a7a, 0x8a8a8a, 0x3a5a3a, 0xa0522d];
  const PANTS = [0x24365a, 0x1c1c1e, 0x5a5048, 0x8a7a60, 0x2a2a3a, 0xd8d0c0, 0x3a3a3a];
  const SKIN = [0xf1c8a6, 0xe0ac86, 0xc68a62, 0x9a6440, 0x6e4528, 0xd59b72];
  const HAIR = [0x1d1612, 0x2e2018, 0x4a3020, 0x151515, 0x6b4a2a, 0xa07a48];
  const UMB = [0x1a1a1e, 0xc8202a, 0x1f3f88, 0xe8c020, 0x2a7a4a, 0x8a2a8a, 0xf2f2ee, 0xe86a20, 0x2a9ac8];
  const taken = [...HEROES.map((h) => ({ x: h.x, z: h.z })), { x: CART.x, z: CART.z }, { x: CART.x, z: CART.z - 1 }, { x: CART.x, z: CART.z + 1 }];
  const free = (x, z, r) => taken.every((p) => Math.hypot(p.x - x, p.z - z) > r);
  const add = (x, z) => {
    taken.push({ x, z });
    STREET.push({ x, z, yaw: R() < 0.6 ? Math.PI + (R() - 0.5) * 0.6 : (R() - 0.5) * 0.6, umb: R() < 0.75, umbCol: pick(UMB),
      shirt: pick(SHIRT), pants: pick(PANTS), skin: pick(SKIN), hair: pick(HAIR), seed: R(), walk: R() < 0.6 });
  };
  for (let z = -7.5; z > -110; z -= 0.8 + (z < -45 ? 1.4 : 0)) {
    for (const [x0, x1, p] of [[-1.6, 1.3, 0.8], [12.8, 15.4, 0.55]]) {
      if (R() > p) continue;
      const x = x0 + R() * (x1 - x0), zz = z - R() * 0.7;
      if (free(x, zz, 0.85)) add(x, zz);
    }
  }
}
// the shop doorway nearest a person (where they run for cover)
export function doorFor(p) {
  const left = p.x < 6;
  return { x: left ? FRONT_L + 0.45 : FRONT_R - 0.45, z: p.z - 1.0 - p.seed * 2.5 };
}
