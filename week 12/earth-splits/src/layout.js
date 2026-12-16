// Where everything stands (metres; x to the right, y up, z toward you: the camera looks down the avenue, -z).
// YOUR HALF: a paved terrace (y = 0) where you and the crowd stand, a wide flight of 16 steps down (z -3 .. -7), then the
// avenue running gently downhill (8%) to the cut at z = -37: a cascade of long pools down its middle, a walk with trees each
// side of them, one lane of road each side, sidewalks, building fronts at x = +-9.5.
// THE FAR HALF (its own frame, same axes; far.js carries it away along -z): the same avenue carrying on from the cut straight
// up the hill opposite (13%) to a domed hall on the skyline 620 m off, the city on the slope either side of it.
import { rng } from './util.js';
import { CAM_Z, CUT_Z, YOU_X } from './timeline.js';

export const POOL_X = 2.2, WALK_X = 4.4, LANE_X = 7.8, FX = 9.5;        // pool half-width, walk, lane's outer edge, building fronts
export const LANE_C = (WALK_X + LANE_X) / 2;
export const CAM0 = { x: 0.05, z: CAM_Z };
export const EYE = 3.4;                                                 // your phone held up over the crowd
export const YOU = { x: YOU_X, z: 3.0 };
export const STEP_A = 0, STEP_B = -12, STEP_N = 16, STEP_H = 2.5;
export const GRADE = 0.08, FAR_GRADE = 0.13, FAR_RUN = 620;
export const CUT_Y = -STEP_H - GRADE * (STEP_B - CUT_Z);                // the street's height at the cut (-4.9)
export function groundY(z) {
  if (z >= STEP_A) return 0;
  if (z >= STEP_B) return -(Math.floor((STEP_A - z) / ((STEP_A - STEP_B) / STEP_N)) + 1) * STEP_H / STEP_N;
  return -STEP_H - GRADE * (STEP_B - z);
}
// the far half's ground in its own frame (z < CUT_Z): the avenue rises 4.8 m in its first 39 m (the stretch its own edge will
// lose), runs level for 66 m (the tower stands astride it there), then climbs the hill to the domed hall
export const FAR_FLAT_Y = 0.3, FAR_RISE = 39, FAR_FLAT = 105;
export function farY(z) {
  const d = CUT_Z - z;
  if (d < FAR_RISE) return CUT_Y + (FAR_FLAT_Y - CUT_Y) * Math.max(d, 0) / FAR_RISE;
  if (d < FAR_FLAT) return FAR_FLAT_Y;
  if (d < FAR_RUN) return FAR_FLAT_Y + FAR_GRADE * (d - FAR_FLAT);
  return FAR_FLAT_Y + FAR_GRADE * (FAR_RUN - FAR_FLAT) + 0.015 * (d - FAR_RUN);
}
export const worldY = (z) => (z >= CUT_Z ? groundY(z) : farY(z));

// ---- the ragged line everything breaks along: a table of offsets (m), one per metre, read the same way here and in the shaders ----
export const JAG_N = 128;
export const JAG = new Float32Array(JAG_N);
{ const R = rng(9917); let a = 0; for (let i = 0; i < JAG_N; i++) { a = a * 0.55 + (R() - 0.5) * 1.5; JAG[i] = Math.max(-0.9, Math.min(0.9, a)); } }
export function jag(t) { const f = ((t % JAG_N) + JAG_N) % JAG_N, i = Math.floor(f), k = f - i; return JAG[i] * (1 - k) + JAG[(i + 1) % JAG_N] * k; }
export const JAG_GLSL = /* glsl */ `
uniform float uJag[${JAG_N}];
float jag(float t) { float f = mod(t, ${JAG_N}.0); float i = floor(f); float k = f - i; int a = int(i); int b = a + 1; if (b >= ${JAG_N}) b = 0; return uJag[a] * (1.0 - k) + uJag[b] * k; }
`;

// ---- the pools down the middle (level basins stepping down the slope): [z0 (low end), z1], on which half ----
export const POOLS = [
  { z0: -40.5, z1: -33.5, cut: true },            // the cut goes straight through this one
  { z0: -32.5, z1: -25.5 },
  { z0: -21.2, z1: -13.2 },
];
export const FAR_POOLS = [{ z0: -48.5, z1: -41.5 }, { z0: -56.5, z1: -49.5 }, { z0: -64.5, z1: -57.5 }, { z0: -72.5, z1: -65.5 }, { z0: -86, z1: -78 }, { z0: -95, z1: -87 }, { z0: -104, z1: -96 }, { z0: -113, z1: -105 }];
// the landmark: a red-and-white lattice tower astride the far avenue, its near legs 5.5 m behind the far half's final edge
export const TOWER = { z: CUT_Z - 39 - 14, b: 8.5, h: 380 };
export const COLUMN = { x: -3.4, z: -24.6, h: 12 };                        // the column with a statue, on the block that goes first
export const KIOSK = { x: 3.4, z: -29.5 };

// ---- buildings: { x, y, z (centre), w (along x), d (along z), h, kind, col, cut (its face on the cut shows its rooms) } ----
// kind 0: stone and concrete (punched windows), 1: glass, 2: older block (small windows, cornices), 3: the city behind (simple)
const COLS = [0xe9dfc8, 0xd9a26a, 0xc9694a, 0xf0e6d2, 0xb5533c, 0xe2d2b4, 0x9fb7c4, 0xe8c49a, 0xd8cdbc, 0xa9483a, 0xf2ecde, 0xcfa07a, 0x8a9a6a, 0xd6b25e];
const GLASS = [0x4f7f9a, 0x6a9ab0, 0x3f6f8a, 0x86aebf, 0x5a8aa4, 0x2f5f6a];
export const NEAR_B = [], FAR_B = [];
// what stands along the avenue across the cut: [side, z0 (far end), z1, w, h, kind, colour]
const ROWS = [
  [-1, -49, -21.5, 20, 48, 1, 0x4f86a8],        // the glass tower on the left (cut through)
  [-1, -21, -9.5, 18, 9, 2, 0xc9694a],          // low shops, so the tower behind them shows
  [1, -45, -20.9, 22, 30, 0, 0xe9dfc8],         // the stone block on the right (cut through)
  [1, -20.5, -9.5, 20, 8, 2, 0xd9a26a],
];
for (const [side, z0, z1, w, h, kind, col] of ROWS) {
  const x = side * (FX + w / 2);
  const mk = (za, zb, cut) => { const d = zb - za, zc = (za + zb) / 2; return { x, z: zc, w, d, h, kind, col, cut, side, y: Math.min(worldY(za), worldY(zb)) - 1.5, hh: h + 1.5 }; };
  if (z0 < CUT_Z && z1 > CUT_Z) { NEAR_B.push(mk(CUT_Z, z1, 0)); FAR_B.push(mk(z0, CUT_Z, 1)); }
  else if (z1 <= CUT_Z) FAR_B.push(mk(z0, z1, 0)); else NEAR_B.push(mk(z0, z1, 0));
}
export const DOME = { x: 0, z: CUT_Z - FAR_RUN - 30, r: 26, h: 34 };       // the domed hall at the top of the avenue
{
  const R = rng(4411);
  const pick = (a) => a[Math.floor(R() * a.length)];
  // the far half: rows up both sides of the avenue, then the city on the slope behind them
  for (const side of [-1, 1]) {
    let z = side < 0 ? -49.6 : -45.6;
    while (z > CUT_Z - FAR_RUN + 40) {
      const d = 14 + R() * 16, w = 18 + R() * 12;
      let h = 16 + R() * 26 + (R() < 0.18 ? 30 + R() * 40 : 0);
      const kind = R() < 0.25 ? 1 : R() < 0.55 ? 2 : 0;
      FAR_B.push({ x: side * (FX + w / 2), z: z - d / 2, w, d: d - 0.6, h, hh: h + 4, y: farY(z) - 4, kind, col: kind === 1 ? pick(GLASS) : pick(COLS), side });
      z -= d;
    }
  }
  for (let i = 0; i < 760; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (34 + R() * R() * 900), z = CUT_Z - 4 - R() * (FAR_RUN + 260);
    const w = 20 + R() * 26, d = 18 + R() * 26;
    const tall = R() < 0.1 ? 50 + R() * 90 : 0;
    const zf = z + d / 2;
    FAR_B.push({ x, z, w, d, h: 14 + R() * 30 + tall, hh: 14 + R() * 30 + tall + 6, y: farY(zf) - 6, kind: tall ? 1 : 3, col: tall ? pick(GLASS) : pick(COLS), side: Math.sign(x) });
  }
  // your half: blocks behind the fronts and beside the terrace (seen only when the phone turns)
  for (let i = 0; i < 60; i++) {
    const side = R() < 0.5 ? -1 : 1, x = side * (34 + R() * 160), z = CUT_Z + 6 + R() * 60;
    const w = 20 + R() * 20, d = 16 + R() * 18;
    NEAR_B.push({ x, z, w, d, h: 18 + R() * 30, hh: 18 + R() * 30 + 6, y: Math.min(groundY(z - d / 2), -2.5) - 6, kind: 3, col: pick(COLS), side, back: true });
  }
  for (const side of [-1, 1]) NEAR_B.push({ x: side * 28, z: 8, w: 30, d: 32, h: 30, hh: 36, y: -6, kind: 2, col: 0xe2d2b4, side, back: true });
}

// ---- trees, lamps, umbrellas, benches (z along the avenue; worldY gives the height) ----
export const TREES = [], LAMPS = [], UMBRELLAS = [], BENCHES = [];
{
  const R = rng(733);
  for (const side of [-1, 1]) {
    for (const z of [-18.5, -32.5]) TREES.push({ x: side * 3.4, z: z + (side > 0 ? 1.6 : 0), h: 5.2 + R() * 1.0, r: 0.95 + R() * 0.2, seed: R() });
    for (let z = CUT_Z - 6; z > CUT_Z - 420; z -= 8 + R() * 3) { const t = { x: side * 3.35, z, h: 4.4 + R() * 1.4, r: 1.5 + R() * 0.5, seed: R(), far: true }; if (z > CUT_Z - 39 || z < CUT_Z - 39 - 34) TREES.push(t); }   // (none on the level stretch under the tower: the view up the avenue stays clear when it comes home)
    for (const z of [-14, -24, -34]) LAMPS.push({ x: side * (LANE_X + 0.45), z });
    for (let z = CUT_Z - 4; z > CUT_Z - 500; z -= 12) LAMPS.push({ x: side * (LANE_X + 0.45), z, far: true });
  }
  // cafe tables with umbrellas on the sidewalks near the foot of the steps, and by the kiosk
  for (const [x, z, c] of [[-8.6, -14.2, 0xd8452a], [-8.7, -17.4, 0xf0c040], [8.6, -15.0, 0x2a8a7a], [8.7, -18.4, 0xd8452a], [-3.4, -14.6, 0xf4efe4], [3.4, -15.6, 0x3a5aa8], [-8.6, -24.2, 0x2a8a7a], [8.6, -25.0, 0xf0c040], [-3.4, -28.6, 0xd8452a], [3.4, -22.4, 0xf4efe4]])
    UMBRELLAS.push({ x, z, col: c, seed: R() });
  for (const [x, z] of [[-3.35, -21.4], [3.35, -25.6], [-3.35, -35], [3.35, -34]]) BENCHES.push({ x, z });
}

// ---- the cars: [lane side, z, kind, colour, when the wind takes it (video s; 0 = it stays until its slab goes)] ----
export const CARS = [
  { x: LANE_C, z: -30.5, kind: 0, col: 0xf0c020, go: 3.0 },             // a taxi: the first to go
  { x: -LANE_C, z: -21.6, kind: 1, col: 0xf4f4f0, go: 3.5 },
  { x: LANE_C, z: -23.6, kind: 0, col: 0xb8202a, go: 4.0 },
  { x: -LANE_C, z: -14.8, kind: 2, col: 0x2a4a7a, go: 5.3 },            // the last: it follows the first block over the new edge
  { x: LANE_C, z: -16.4, kind: 2, col: 0x1d1d22, go: 0, burn: true },   // the first piece of molten rock lands at its nose: it burns
];
export const FAR_CARS = [];
{
  const R = rng(1203);
  const C = [0xd8d8d8, 0xb8202a, 0x2a4a7a, 0xf0c020, 0x1d1d22, 0x2f8a5a, 0xf4f4f0, 0x7a2a2a, 0x4a6a9a, 0xc87a2a];
  for (const side of [-1, 1]) for (let z = CUT_Z - 3.2 - R() * 2; z > CUT_Z - 520; z -= 6.5 + R() * 9) FAR_CARS.push({ x: side * LANE_C, z, kind: Math.floor(R() * 4), col: C[Math.floor(R() * C.length)] });
}
