// Where everything stands (metres; x to your right, y up, z toward you: the camera looks along -z, due east, across the harbour
// and the bay). A made-up harbour city at dusk. You stand on the upper promenade at the top of wide stone steps that go down
// 3.6 m to the lower quay (a glass cafe pavilion on the right, a fountain on the left, cafe tables, lamps along the railing).
// Then the inner harbour (260 m wide, 620 m long: yachts at pontoons along both sides, a tour boat, buoys; a tower crane on the
// left quay) between two rows of lit waterfront buildings; then the outer bay and, ~3.3 km across it, a downtown skyline on a
// peninsula with one supertall tower (the ruler). Left of the skyline the bay opens to the sea and the horizon.
import { rng } from './util.js';

export const EYE = 1.9;                                  // your phone, held up a little
export const CAM0 = { x: 0.0, z: 0.0 };
export const STEP_TOP = -3.0, STEP_N = 8, STEP_RISE = 0.45, STEP_RUN = 1.25;
export const STEP_BOT = STEP_TOP - STEP_N * STEP_RUN;   // -13
export const LOW_Y = -STEP_N * STEP_RISE;                // -3.6: the lower quay
export const QUAY = -30;                                 // the lower quay's edge (the harbour beyond)
export const WATER_Y = -5.0;                             // the harbour at dusk, before
export const HARB_X = 130;                               // the inner harbour's half width
export const HARB_END = -650;                            // it opens into the outer bay here
export const SIDE_Y = -3.0;                              // the quays along the harbour's sides
export const FAR_Z = -3300;                              // the far shore (the skyline)
export const MOUTH_X = -760;                             // left of this, the bay opens to the sea
// the ground under you (the promenade, the steps, the lower quay)
export const groundY = (x, z) => {
  if (z >= STEP_TOP) return 0;
  if (z >= STEP_BOT) return -Math.ceil((STEP_TOP - z) / STEP_RUN - 1e-6) * STEP_RISE;
  return LOW_Y;
};
// is (x, z) land (the near quay, the harbour's side quays, the shores) or water / seabed?
export const isLand = (x, z) => {
  if (z > QUAY) return true;
  if (z > HARB_END) return Math.abs(x) > HARB_X;
  // the outer bay's near shores (they turn away to both sides) and the far shore
  if (z > HARB_END - 400 && Math.abs(x) > HARB_X + 170 + (HARB_END - z) * 2.2) return true;
  if (z < FAR_Z + farShoreWiggle(x) && x > MOUTH_X) return true;
  return false;
};
export const farShoreWiggle = (x) => 60 * Math.sin(x * 0.0021 + 0.7) + 40 * Math.sin(x * 0.0057 + 2.0);

// ---- buildings: { x, y, z, w (along x), d (along z), h, kind, col, far } ----
// kind 0: stone and concrete (punched windows), 1: glass, 2: older (small windows, cornices), 4: towers (glass curtain walls)
export const BLD = [];
// the near waterfront block on the left that sheds its front into the harbour at 0:26.5 (its harbour face is a separate slab)
export const SHED = { x0: -186, x1: -147.5, z0: -405, z1: -322, h: 104 };
export const RULER = { x: 260, z: FAR_Z - 160, w: 62, h: 420, spire: 95 };   // the supertall (1,700 ft to the spire tip)
{
  const R = rng(5309);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const COLS = [0xd8cfc0, 0xc9b79c, 0xe6dccb, 0xb8a080, 0xcdbfa8, 0x9f8a74, 0xe2d6c2, 0xb39878, 0xd4c4aa, 0x8f8a84, 0xc8a888];
  const TOWER = [0x5f7f9f, 0x7896b4, 0x4f6f94, 0x8ca4bc, 0x6888a8, 0x9aa8b8, 0x587088];
  const add = (x, z, w, d, h, kind, col, y = 0, far = 0) => BLD.push({ x, y, z, w, d, h, kind, col: col ?? pick(COLS), far });
  // the harbour's two waterfront rows (4-14 floors, a few towers), fronts facing the water
  for (const side of [-1, 1]) {
    let z = -40;
    while (z > HARB_END + 10) {
      const d = 22 + R() * 26, w = 20 + R() * 24;
      let h = 16 + R() * 30;
      if (R() < 0.18) h = 50 + R() * 45;
      add(side * (HARB_X + 18 + w / 2), z - d / 2, w, d - 1.5, h, R() < 0.3 ? 1 : R() < 0.55 ? 2 : 0, undefined, SIDE_Y);
      z -= d;
    }
    // a second row behind, taller
    for (let i = 0; i < 26; i++) {
      const z2 = -60 - R() * 600, w = 26 + R() * 30, d = 26 + R() * 30;
      add(side * (HARB_X + 70 + R() * 160 + w / 2), z2, w, d, 30 + R() * 50 + (R() < 0.2 ? 40 + R() * 50 : 0), R() < 0.4 ? 4 : 0, R() < 0.4 ? pick(TOWER) : undefined, SIDE_Y);
    }
  }
  // (clear its plot, then the block itself: a tall slab block, its front facing the harbour)
  for (let i = BLD.length - 1; i >= 0; i--) { const b = BLD[i]; if (b.x + b.w / 2 > SHED.x0 - 12 && b.x - b.w / 2 < SHED.x1 + 2 && b.z + b.d / 2 > SHED.z0 - 6 && b.z - b.d / 2 < SHED.z1 + 6) BLD.splice(i, 1); }
  add((SHED.x0 + SHED.x1) / 2, (SHED.z0 + SHED.z1) / 2, SHED.x1 - SHED.x0, SHED.z1 - SHED.z0, SHED.h, 0, 0xc8c0b4, SIDE_Y);
  // the hotel tower on the left at the harbour's mouth (lit, 26 floors)
  add(-HARB_X - 40, -560, 36, 30, 92, 4, 0x6a88a8, SIDE_Y);
  // the outer bay's near shores (low blocks along the water, both sides)
  for (const side of [-1, 1]) for (let i = 0; i < 26; i++) {
    const t = R(), z = HARB_END - 40 - t * 380, x0 = HARB_X + 190 + (HARB_END - z) * 2.2;
    const w = 24 + R() * 30;
    add(side * (x0 + 20 + R() * 260 + w / 2), z - R() * 60, w, 24 + R() * 30, 14 + R() * 30 + (R() < 0.15 ? 40 : 0), R() < 0.3 ? 1 : 0, undefined, SIDE_Y, 1);
  }
  // the skyline: a dense downtown on the far shore, tallest toward the middle, the ruler among them
  for (let i = 0; i < 230; i++) {
    const x = MOUTH_X + 120 + Math.pow(R(), 0.9) * 2700, z = FAR_Z - 40 - R() * 700;
    const core = Math.exp(-(((x - 300) / 700) ** 2));
    const w = 30 + R() * 34, d = 30 + R() * 34;
    let h = 30 + R() * 60 + core * (60 + R() * 170);
    if (Math.hypot(x - RULER.x, z - RULER.z) < 70) continue;
    const kind = h > 110 ? 4 : R() < 0.4 ? 1 : 0;
    add(x, z, w, d, h, kind, kind === 4 || R() < 0.3 ? pick(TOWER) : undefined, 2, 2);
  }
}

// ---- the near things ----
// the lower quay: the cafe pavilion (glass, two floors) on the right, the fountain on the left, tables and chairs
export const CAFE = { x0: 4.8, x1: 11.8, z0: -26.5, z1: -19.0, h: 4.6 };
export const FOUNT = { x: -7.5, z: -21.5, r: 2.6 };
export const CAR = { x: 0.3, z: -21.6, yaw: Math.PI * 0.5 };   // a police car parked nose to the harbour, mid-quay                    // a small car parked along the railing
export const RAIL_Z = QUAY + 0.4;
// lamps: along the lower quay's railing and up on the promenade
export const LAMPS = [];
for (const x of [-27, -15.5, -4.2, 8.6, 16.5, 27]) LAMPS.push({ x, z: QUAY + 1.0, y: LOW_Y, h: 5.2 });
for (const x of [-9, 9]) LAMPS.push({ x, z: STEP_TOP + 0.6, y: 0, h: 5.6 });
// the cafe tables (and chairs) on the lower quay, in front of the cafe and between it and the fountain
export const TABLES = [];
{
  const R = rng(77);
  for (const [x, z] of [[-3.2, -15.4], [-0.9, -16.4], [1.6, -15.6], [3.4, -17.2], [-4.0, -17.9], [-1.8, -18.6], [2.2, -18.9]]) {
    TABLES.push({ x: x + (R() - 0.5) * 0.4, z: z + (R() - 0.5) * 0.4, yaw: R() * 3, chairs: 2 + Math.floor(R() * 3), ph: R() });
  }
}
// the tower crane on the harbour's left quay (it goes over across the harbour at 0:06.6)
export const CRANE = { x: -HARB_X - 8, z: -270, h: 54, jib: 60, counter: 16 };
// the buoys and moorings in the harbour's middle
export const PONT_X = HARB_X - 20;                       // pontoons along both sides (yachts moored to them)
