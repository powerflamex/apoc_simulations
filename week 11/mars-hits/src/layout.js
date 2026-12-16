// Where everything stands (metres; x to the right of the avenue's line, y up, z toward you: the camera looks down the avenue,
// -z, due west, out to sea, where Mars comes from). A waterfront avenue in a sunny coastal city: you stand on the wide paved
// plaza down the middle (palms, benches), in the crowd, at the top of a steep street (a 30% grade, like the steepest in San
// Francisco) that runs down 34.5 m to a harbour (a quay, a long pier, boats) and the open sea to the horizon. You stand on the
// flat top with your phone held high; just past you the street drops away, so the bay fills the middle of the picture. (The engine is disaster-ladder's avenue, re-dressed: white and terracotta fronts, no streetcar.)
import { rng, smooth } from './util.js';
import { CAM_Z, YOU_AHEAD } from './timeline.js';

export const PROM = 7, ROAD_X = 15, WALK = 6, FX = ROAD_X + WALK;     // plaza half-width, road edge, sidewalk, building fronts
export const CAM0 = { x: -1.2, z: CAM_Z };
export const EYE = 2.9;                                              // (your phone held up over the crowd)
export const YOU = { x: CAM0.x, z: CAM0.z - YOU_AHEAD };             // you, seen from behind, in the lower middle of the frame
export const ROW_END = -76;                                          // the avenue's buildings end here: a square opens onto the quay
export const QUAY = -124;                                            // the quay's edge: the sea beyond
// the avenue runs steeply downhill to the harbour (flat round you, 30 m lower at the quay), so you see over the crowd to the sea
export const DROP = 34.5, SLOPE_A = 2, SLOPE_B = -118, RND = 0.05;
const ramp = (t) => (Math.sqrt(t * t + RND * RND) - Math.sqrt((t - 1) ** 2 + RND * RND) + 1) / 2;
export const groundY = (z) => -DROP * ramp((z - SLOPE_A) / (SLOPE_B - SLOPE_A));
export const groundGLSL = (z) => {
  const t = `((${z} - (${SLOPE_A.toFixed(1)})) / (${(SLOPE_B - SLOPE_A).toFixed(1)}))`;
  return `(${(-DROP).toFixed(1)} * ((sqrt(${t} * ${t} + ${(RND * RND).toFixed(5)}) - sqrt((${t} - 1.0) * (${t} - 1.0) + ${(RND * RND).toFixed(5)}) + 1.0) * 0.5))`;
};
export const SEA_Y = -DROP - 1.2;
export const FOUNT = { x: 999, z: 999, r: 0 };                        // (no fountain here)
export const SIGN = { x: 999, z: 999, h: 0, w: 0, ph: 0 };
export const FAR_BANK = -60000;                                        // (open sea to the horizon: the volcano's island is in volcano.js)
export const TRACK_X = [-999, 999];                                    // (no streetcar tracks on this avenue)
export const STREETCAR = { x: 999, z: 999, len: 0 };                  // (no streetcar)
export const LANES = [9.0, 13.0];
// the pier: a long timber jetty out into the bay from the quay, on piles, lamps along it (a ruler for the boats and the water)
export const PIER = { x: 26, z0: QUAY, len: 340, w: 5 };

// ---- buildings: { x, y, z, w (along x), d (along z), h, kind, col } ----
// kind 0: stone and concrete offices (punched windows), 1: glass tower, 2: older block (small windows, cornices),
// 3: far city (simple), 4: the tall towers at the waterfront
export const BLD = [], FARB = [];
export const HERO = { x: -30, z: QUAY + 24, w: 30, h: 120, brk: 58 };    // the waterfront tower whose top snaps off (0:12)
{
  const R = rng(5309), RF = rng(777);
  const pick = (a) => a[Math.floor(R() * a.length)];
  // warm, sunny colours: sandstone, brick, cream render, pale concrete, a few painted fronts
  // a white Mediterranean seafront: whitewash, cream, terracotta, a few pastel and sea-blue fronts
  const COLS = [0xf2efe8, 0xe9e2d2, 0xd9734e, 0xf5e6c8, 0xc45a3c, 0xeadfcf, 0x8fb8c8, 0xf0d0a8, 0xdcd6cc, 0xb84c3a, 0xf4f1ea, 0xe6b98a];
  const TOWER = [0x4f7f9a, 0x6a9ab0, 0x3f6f8a, 0x86aebf, 0x5a8aa4];
  const FARC = [0xc9b8a0, 0xd8cbb8, 0xa89880, 0xb8a890, 0xe0d4c0, 0x9a8a78, 0xc0a890];
  const addAt = (y, x, z, w, d, h, kind, col) => { BLD.push({ x, y, z, w, d, h, kind, col: col ?? pick(COLS) }); };
  const add = (x, z, w, d, h, kind, col, hero) => { const y = groundY(z - d / 2) - 0.5; BLD.push({ x, y, z, w, d, h: h + 0.5, kind, col: col ?? pick(COLS), hero }); };
  for (const side of [-1, 1]) {
    let z = 290;
    while (z > ROW_END + 6) {
      const d = 13 + R() * 16, w = 22 + R() * 14, zc = z - d / 2;
      let h = 22 + R() * 26;
      if (zc > -40) h = 30 + R() * 22;
      add(side * (FX + w / 2), zc, w, d - 0.7, h, R() < 0.22 ? 1 : R() < 0.55 ? 2 : 0);
      z -= d;
    }
    // the waterfront: towers on the last block
    if (side < 0) {
      add(HERO.x, HERO.z, HERO.w, 34, HERO.h, 4, pick(TOWER));
      BLD[BLD.length - 1].fall = { amp: 1.0, delay: 0.0, brk: HERO.brk };
      add(-62, QUAY + 30, 26, 24, 140, 4, 0x6a88a8);
    }
  }
  add(44, QUAY + 26, 34, 30, 96, 4, 0x88a6c4);
  // the tower that comes down at 0:34 (the tallest on the right-hand side you can see): it goes over into the street
  { let best = null; for (const b of BLD) if (b.x > 0 && b.x < 60 && b.z < -45 && b.z > -100 && b.h > 35 && (!best || b.h > best.h)) best = b;
    if (best) { best.h = Math.max(best.h, 78); best.fall = { amp: 0.85, delay: 1.0, brk: 0.42 * best.h }; best.second = true; } }
  // blocks behind the fronts, taller further back, so roofs and towers show over the avenue
  for (let i = 0; i < 520; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (64 + R() * 520), z = 290 - R() * (290 - ROW_END);
    const w = 22 + R() * 30, d = 22 + R() * 30;
    const far = Math.abs(x) > 160;
    add(x, z, w, d, (far ? 30 : 24) + R() * (far ? 70 : 40) + (R() < 0.12 ? 60 + R() * 90 : 0), R() < 0.3 ? 4 : 3, R() < 0.3 ? pick(TOWER) : undefined);
  }
}

// ---- big screens on the buildings near you (facing the avenue) ----
export const SCREENS = [
  { x: -FX + 0.3, y: 16 + groundY(-38), z: -38, w: 14, h: 8, yaw: Math.PI / 2, seed: 3 },
  { x: FX - 0.3, y: 19 + groundY(-58), z: -58, w: 16, h: 9, yaw: -Math.PI / 2, seed: 7 },
];

// ---- shop signs over the shop fronts on both sides ----
export const SIGNS = [];
{
  const R = rng(31);
  for (const side of [-1, 1]) for (let z = 270; z > ROW_END + 8; z -= 8 + R() * 8) {
    if (R() < 0.18) continue;
    SIGNS.push({ x: side * (FX - 0.06), y: 4.4 + groundY(z), z, w: 5 + R() * 4, h: 1.3, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, cell: Math.floor(R() * 8) });
  }
}

// ---- lamps along the road edges, trees and benches in the plaza, awnings over the shops ----
export const LAMPS = [], TREES = [], AWNINGS = [], BENCHES = [];
for (const side of [-1, 1]) for (let z = 256; z > QUAY + 6; z -= 30) LAMPS.push({ x: side * (ROAD_X + 0.9), z });
{
  const R = rng(43);
  for (const side of [-1, 1]) for (let z = 200; z > QUAY + 10; z -= 14 + R() * 4) {
    if (z > CAM0.z - 16 || Math.hypot(side * (PROM - 1.1) - FOUNT.x, z - FOUNT.z) < FOUNT.r + 2.5 || Math.hypot(side * (PROM - 1.1) - SIGN.x, z - SIGN.z) < 3) continue;
    TREES.push({ x: side * (PROM - 1.1), z, h: 5.5 + R() * 2.5, r: 2.0 + R() * 0.8, seed: R() });
  }
  const AW = [0xd8452a, 0xf0c040, 0x2a8a7a, 0xf4efe4, 0x3a5aa8, 0xc23a7a, 0x2f6a3a];
  for (const side of [-1, 1]) for (let z = 270; z > ROW_END + 8; z -= 7 + R() * 6) {
    if (R() < 0.35) continue;
    AWNINGS.push({ x: side * (FX - 1.0), z, w: 4 + R() * 2.5, col: AW[Math.floor(R() * AW.length)] });
  }
  for (const z of [-26, -44, 20]) for (const side of [-1, 1]) BENCHES.push({ x: side * (PROM - 2.4), z: z + R() * 2 });
}
