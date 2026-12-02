// Where everything is. A packed beach at the back of a sunny bay. World: you (the camera) stand on the boardwalk at the
// top of a low seawall at x = 0, z = 0, looking out to sea along -z; +x is to your right, +y up, sea level y = 0.
// The bay: your beach runs left and right below the boardwalk and slopes down to the waterline 38 m out. On the left
// the shore curves out to sea into a headland: a row of beach shops, then hotels, then the downtown towers 1.5-3 km
// out (the tallest as tall as the Empire State Building), hills behind. On the right the pier runs out to sea with its
// arcade and Ferris wheel. The sea has pulled back (the drawback before a tsunami): wet sand and stranded boats out to
// ~300 m from the shore, the water's edge at y = -2.5.
// The portrait frame is narrow (about 18.6 degrees either side of straight ahead), so everything in it sits within
// |x| < 0.33 |z|.
import { rng, lerp, smooth, clamp } from './util.js';

export const SEA = -2.5;                       // the drawn-back sea's level (m)
export const DECK = 6.0;                       // the boardwalk on top of the seawall (m above sea level)
export const WALL_Z = -6;                      // the seawall's face
export const EYE = DECK + 1.7;                 // your eye
export const CAM_Z = -5.3;                     // you stand at the railing
export const HALF = 18.6 * Math.PI / 180;      // half the frame's width

// the left shore: x of the waterline at z (z < 0), curving out to sea
export const shoreX = (z) => -(28 + 0.165 * Math.max(0, -z));
// how far inland a point is from the nearest waterline (m; < 0 out at sea)
export function landD(x, z) {
  const a = z + 38;                                 // your beach (its waterline 38 m out)
  const b = (shoreX(z) - x) * 0.987;                // the headland
  return Math.max(a, b);
}
// the ground (sand, sea floor, the town's streets)
export function groundY(x, z) {
  const d = landD(x, z);
  if (d >= 0) {
    if (z > 0 && x > -1600) return DECK + mountain(x, z);                     // the town behind the boardwalk, the mountain
    if (z > WALL_Z && x > shoreX(z) - 40) return DECK;                       // the boardwalk
    let y = 2.0 * Math.pow(Math.min(d / 32, 1), 0.9) + (d > 32 ? 0.6 * smooth(32, 100, d) : 0);
    // the hills behind the town (3.5 km+ out, on the left)
    const r = Math.hypot(x, z);
    if (r > 3000 && d > 300) y += smooth(3000, 6500, r) * smooth(300, 1200, d) * (380 + 260 * Math.sin(x / 900 + 1.3) * Math.sin(z / 1300 + 0.4));
    return y;
  }
  // the sea floor: gently down across the flats, then steeper
  const o = -d;
  return o < 600 ? -o / 160 : -3.75 - (o - 600) / 45;
}

// the mountain behind the town: its top 1,006 m (3,300 ft) up, 3.4 km behind the beach, a ridge either side
export const PEAK = { x: -150, z: 3400, h: 1000 };
export function mountain(x, z) {
  const rr = Math.hypot((x - PEAK.x) / 1.35, z - PEAK.z);
  const g = PEAK.h * Math.exp(-Math.max(rr - 14, 0) / 950) * smooth(250, 1500, z);
  const ridge = 620 * Math.exp(-(((z - 3900) / 700) ** 2)) * (0.85 + 0.15 * Math.sin(x / 700)) * smooth(250, 1500, z);
  const near = Math.hypot(x - PEAK.x, z - PEAK.z);
  const rocks = near < 260 ? (1 - near / 260) * (1.6 * Math.sin(x * 0.37 + 1) * Math.sin(z * 0.29) + 0.9 * Math.sin(x * 1.1) * Math.sin(z * 0.9 + 2)) : 0;
  return Math.max(g, ridge) + rocks;
}

// ---- the pier (on the right) ----
export const PIER = { x0: 62, x1: 77, z0: 6, z1: -470, deck: 4.5 };            // the deck 15 ft above the sea
export const WHEEL = { x: 69.5, z: -318, r: 13.5, hub: 4.5 + 15.6 };
// on the pier: palms in planters, food stalls, a tour bus parked on the deck
export const PALMS = [[66, -140, 9.5], [73.5, -147, 10.5], [65.6, -163, 9], [73.8, -171, 11], [66.2, -188, 10]].map(([x, z, h], i) => ({ x, z, h, i }));
export const STALLS = [[64.6, -152, 0xf2b134], [64.6, -176, 0x3aa6d8], [74.6, -158, 0xe8574a], [74.6, -184, 0x5cc06b]].map(([x, z, col], i) => ({ x, z, col, i }));
export const BUS = { x: 69.2, z: -168, yaw: 0.06, len: 12, col: 0xf2c230 };
// ---- the beach hotel behind the boardwalk (9 floors) and its wing out over the boardwalk (6 floors) ----
export const FLOOR = 3.2;
// (left of where you stand on the boardwalk, so it is never in the beach shot)
export const HOTEL = { main: { x0: -62, x1: -6, z0: 8, z1: 26, floors: 9 }, wing: { x0: -22, x1: -10, z0: -14, z1: 8, floors: 6 } };

// ---- the town on the left headland: [x, z, width (along x), depth (along z), height, kind] ----
// kind 0 beach shop / cafe (2-3 floors, bright), 1 hotel (white, balconies), 2 tower (glass), 3 the art-deco tower
export const BUILDINGS = [];
{
  const R = rng(1958);
  const row = (z0, z1, step, set, hgt, kind, w0, w1) => {
    for (let z = z0; z > z1; z -= step * (0.8 + 0.4 * R())) {
      const sx = shoreX(z);
      for (let k = 0; k < set.length; k++) {
        const back = set[k];
        const w = lerp(w0, w1, R()), dep = lerp(w0, w1, R()) * 0.9;
        const x = sx - back - w / 2;
        if (Math.atan2(x + w / 2, -z) < -HALF - 0.12 && kind < 2) continue;        // (hidden out to the left)
        BUILDINGS.push({ x, z: z - dep / 2, w, d: dep, h: hgt(k), kind, col: R(), seed: R() });
      }
    }
  };
  // beach shops and cafes right along the sand (2-3 floors), a second row behind
  row(-170, -470, 22, [14, 34], (k) => (k ? 9 + R() * 6 : 6 + R() * 4.5), 0, 12, 18);
  // hotels (8-12 floors) along the shore further out
  row(-470, -1300, 46, [18, 60], (k) => 26 + R() * 14 + k * 6, 1, 26, 40);
  // downtown: towers 120-330 m on the point, 1.5-3 km out
  for (let k = 0; k < 26; k++) {
    const z = -1500 - R() * 1500, sx = shoreX(z);
    const x = sx - 40 - R() * 260;
    const h = 90 + Math.pow(R(), 1.6) * 240;
    BUILDINGS.push({ x, z, w: 30 + R() * 25, d: 30 + R() * 25, h, kind: 2, col: R(), seed: R() });
  }
  // a cluster just seaward of the art-deco tower (you look down on them from its roof)
  // (tall enough, 300-365 m, that their tops show over the roof's parapet; spread across the view from the roof)
  for (const [x, z, h] of [[-700, -3230, 300], [-600, -3330, 262], [-760, -3480, 318], [-560, -3560, 280], [-690, -3700, 340], [-820, -3300, 250], [-640, -3120, 230]]) {
    BUILDINGS.push({ x, z, w: 30 + R() * 16, d: 30 + R() * 16, h, kind: 2, col: R(), seed: R(), near: true });
  }
  // a band of lower blocks behind the hotels (the city going back from the shore)
  for (let k = 0; k < 60; k++) {
    const z = -500 - R() * 2200, sx = shoreX(z);
    BUILDINGS.push({ x: sx - 110 - R() * 380, z, w: 30 + R() * 30, d: 30 + R() * 30, h: 18 + R() * 45, kind: 1, col: R(), seed: R() });
  }
}
// the Empire State-size tower: 1,454 ft (443 m) to the tip of its spire, on the point
export const DECO = { x: -640, z: -2900, h: 443 };

// ---- things on your beach (all in frame) ----
// lifeguard trucks and a beach-patrol SUV parked on the sand: [x, z, yaw, colour, kind (cars.js)]
export const VEHICLES = [[3.2, -19, 0.35, 0xf3c623, 2], [-7.5, -24, -0.4, 0xffffff, 2], [9.5, -30, 2.6, 0x2f5fb0, 2], [-2.5, -34, 1.2, 0xe23a2a, 3]]
  .map(([x, z, yaw, col, kind]) => ({ x, z, yaw, col, kind }));
export const LIFEGUARD = [{ x: -9.5, z: -31, yaw: 0.25, col: 0x6fb7e0 }, { x: 13, z: -36, yaw: -0.3, col: 0xf6c445 }];
// boats left on the wet sand by the drawback: [x, z, length, yaw, roll, kind (0 motorboat, 1 sailboat, 2 fishing boat)]
export const BOATS = [[-9, -72, 8, 0.5, 0.32, 0], [14, -95, 11, -0.8, -0.28, 1], [-26, -130, 13, 1.3, 0.3, 2], [3, -160, 9, 2.2, -0.35, 0],
  [33, -200, 12, 0.2, 0.25, 1], [-20, -230, 10, -1.2, 0.3, 0], [24, -290, 14, 0.9, -0.3, 2], [-44, -330, 9, 0.4, 0.33, 1], [40, -120, 8, -1.9, 0.3, 0], [-5, -380, 12, 1.0, 0.3, 2]]
  .map(([x, z, len, yaw, roll, kind], i) => ({ x, z, len, yaw, roll, kind, i }));
export const UMBRELLAS = [];
{
  const R = rng(77);
  const COLS = [0xe8483a, 0xf3c52f, 0x2f8fd8, 0x29a36a, 0xff7f2a, 0xf2f2f2, 0x1f4fa8, 0xd93c8c, 0x8e44ad, 0x16a085];
  for (let k = 0; k < 4000 && UMBRELLAS.length < 40; k++) {
    const z = -18 - Math.pow(R(), 1.1) * 18, x = (R() * 2 - 1) * (0.36 * -z + 4);
    if (UMBRELLAS.some((u) => Math.hypot(u.x - x, u.z - z) < 4.6)) continue;
    if (VEHICLES.some((v) => Math.hypot(v.x - x, v.z - z) < 4.5) || LIFEGUARD.some((v) => Math.hypot(v.x - x, v.z - z) < 4)) continue;
    if (z > -14 && Math.abs(x) < 3) continue;
    UMBRELLAS.push({ x, z, col: COLS[Math.floor(R() * COLS.length)], h: 2.1 + R() * 0.35, tilt: (R() - 0.5) * 0.3, seed: R() });
  }
}
// the front of a wave reaches z when its distance from you is -z: does it cover the point (x, z) at front distance D?
export const reached = (z, D) => -z >= D;
export { clamp };

// ---- where you stand at each stop (every one higher; the wave still reaches you) ----
// x, z: where; y: your eye; yaw: degrees right of straight out to sea; pitch: degrees up; cap: how far the camera may
// tip up to follow the crest (never so far that the thing you stand on leaves the frame)
export const PLACES = [
  { key: 'beach', x: 0, y: EYE, z: CAM_Z, yaw: 0, pitch: -1.5, cap: 10 },
  // the pier deck, by its right-hand railing, looking out along the pier past the palms, the stalls and the bus
  { key: 'pier', x: 75.2, y: PIER.deck + 1.7, z: -127, yaw: -5, pitch: 3, cap: 16 },
  // an 8th-floor balcony of the beach hotel (7 floors x 3.2 m over the boardwalk), its wing below you on the right
  { key: 'balcony', x: -26.5, y: DECK + 7 * FLOOR + 1.7, z: 7.5, yaw: 7, pitch: -9, cap: 14 },
  // the roof terrace of the art-deco tower, 1,250 ft (381 m) up, the other towers below you
  { key: 'roof', x: -640, y: 381 + 1.7, z: -2904.5, yaw: -6, pitch: -9, cap: 10, fov: 72 },
  // the top of the mountain behind the town, 3,300 ft (1,006 m) up
  { key: 'summit', x: PEAK.x, y: 0, z: PEAK.z - 13, yaw: 0, pitch: -14, cap: 2, fov: 80 },
  // a window seat in a plane at 26,000 ft (7,925 m), 26 km out over the sea, flying along the coast (-x) at 250 m/s
  { key: 'plane', x: 1000, y: 7925, z: -26000, yaw: 0, pitch: 1, cap: 6, speed: -250 },
];
PLACES[4].y = groundY(PEAK.x, PEAK.z - 13) + 1.7;
PLACES[3].y = groundY(DECO.x, DECO.z) + 381 + 1.7;
for (const P of PLACES) P.fov = P.fov || 62;
