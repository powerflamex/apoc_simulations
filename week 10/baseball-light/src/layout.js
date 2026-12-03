// The ballpark, in metres. Home plate is the origin, the pitcher's rubber is at z = -18.44, centre field is -z.
// You (a left-handed batter) stand at x = +0.95; the camera is behind you at CAM (5.6 m behind the plate, a tight lens so the pitcher reads).
// Polar helpers: r from the plate, th (radians) from centre field toward +x; P(r, th, h) -> [x, y, z].
import { rng, lerp } from './util.js';

export const MOUND_Z = -18.44;
export const CAM = { x: 0.5, y: 1.62, z: 5.6, pitch: 0.8, fov: 33 };
export const BAT_X = 0.95;
export const FENCE_CF = 100, FENCE_LN = 84;
export const fenceR = (th) => FENCE_LN + (FENCE_CF - FENCE_LN) * Math.pow(Math.cos(2 * th), 2);
export const P = (r, th, h) => [r * Math.sin(th), h, -r * Math.cos(th)];
export const TH_MAX = 0.44;                      // the bowl is built out to +-25 degrees (the frame sees +-18)
export const FENCE_H = 3.0;

// the bowl: rows of seats, each a tread (flat) and a riser (the face of the next row up)
export const LOWER = { rows: 22, d0: 3.5, run: 0.78, h0: 3.6, rise: 0.5 };
export const CLUB = { d: 21.2, h0: LOWER.h0 + LOWER.rows * LOWER.rise, h1: 25.5 };       // the glass suites
export const UPPER = { rows: 20, d0: 23.5, run: 0.72, h0: 26.0, rise: 0.62 };
export const BACK = { d: 38.4, h0: UPPER.h0 + UPPER.rows * UPPER.rise, h1: 43.5 };       // the tall back facade
export const SEAT_W = 0.56;
export const AISLE = 0.05;                       // an aisle every 0.05 rad (about every 6 m)

// a row's tread height / front distance
export const rowOf = (deck, k) => ({ d: deck.d0 + deck.run * k, h: deck.h0 + deck.rise * k });

// seats: [x, y(seat height), z, th, deck, row, facing yaw] for every filled seat in the bowl
export const SEATS = [];
export const GLASS = [];                         // suite windows: [x, y, z, th, nx, nz, w, h]
{
  const R = rng(2026);
  for (const [deckName, deck] of [['lower', LOWER], ['upper', UPPER]]) {
    for (let k = 0; k < deck.rows; k++) {
      const { d, h } = rowOf(deck, k);
      const dd = d + deck.run * 0.62;
      let th = -TH_MAX;
      while (th < TH_MAX) {
        const r = fenceR(th) + dd;
        th += SEAT_W / r;
        const a = (th + TH_MAX) / AISLE, fr = a - Math.round(a);
        if (Math.abs(fr) * AISLE * r < 0.7) continue;               // the aisle (the stand shader draws the same ones)
        if (R() < (deckName === 'lower' ? 0.03 : 0.08)) continue;   // a few empty seats
        const [x, , z] = P(r, th, 0);
        SEATS.push({ x, y: h + 0.02, z, th, deck: deckName === 'lower' ? 0 : 1, row: k, seed: R(), r, d: dd });
      }
    }
  }
  // the suite windows: three floors of glass along the club level
  for (let f = 0; f < 3; f++) {
    const hh = CLUB.h0 + 0.9 + f * 3.8;
    let th = -TH_MAX;
    while (th < TH_MAX) {
      const w = 4.2;
      const thc = th + (w / 2) / (fenceR(th) + CLUB.d);
      const r = fenceR(thc) + CLUB.d;
      const [x, , z] = P(r, thc, 0);
      GLASS.push({ x, y: hh + 1.4, z, th: thc, w: w - 0.3, h: 2.6, floor: f, r });
      th += w / r;
    }
  }
}

// the four light towers and the skyline behind the bowl
export const TOWERS = [
  { th: -0.50, r: 190, h: 92 }, { th: -0.16, r: 215, h: 100 }, { th: 0.17, r: 205, h: 96 }, { th: 0.52, r: 185, h: 90 },
];
export const SKY_BUILDINGS = [];
{
  const R = rng(77);
  for (let i = 0; i < 70; i++) {
    const th = -0.62 + 1.24 * (i + R() * 0.8) / 70;
    const r = 420 + R() * 700;
    const hgt = 110 + Math.pow(R(), 1.4) * 300;
    const w = 30 + R() * 40;
    const [x, , z] = P(r, th, 0);
    SKY_BUILDINGS.push({ x, z, w, d: 24 + R() * 36, h: hgt, seed: R(), th });
  }
}

// the height of the stands at a distance d beyond the fence line (the blast wall and the smoke climb them)
export function standH(d) {
  if (d <= 0) return 0;
  if (d < LOWER.d0) return FENCE_H;
  const lo = LOWER.d0 + LOWER.rows * LOWER.run;
  if (d < lo) return LOWER.h0 + (d - LOWER.d0) / LOWER.run * LOWER.rise;
  if (d < UPPER.d0) return lerp(CLUB.h0, UPPER.h0, (d - lo) / (UPPER.d0 - lo));
  const hi = UPPER.d0 + UPPER.rows * UPPER.run;
  if (d < hi) return UPPER.h0 + (d - UPPER.d0) / UPPER.run * UPPER.rise;
  return BACK.h1;
}
