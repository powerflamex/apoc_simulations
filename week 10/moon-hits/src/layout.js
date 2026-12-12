// Where everything stands (metres; x to your right, y up from the pitch, z toward you: the camera looks along -z, due east, across
// the pitch at the far stand). A made-up harbour-side football stadium at night, horseshoe-shaped: a stand along each side of the
// pitch, the right end closed, the LEFT end open to the quay and the harbour. You are in the upper rows of the near stand, at the
// top of an aisle, filming across the pitch; the far stand's roof is the ruler the Moon comes down onto. Behind the far stand, the
// city: a few towers poke over its roof.
import { rng } from './util.js';

// ---- the pitch (105 x 68) ----
export const PITCH = { x0: -52.5, x1: 52.5, z0: -104, z1: -36 };
export const APRON = { x0: -64, x1: 64, z0: -109, z1: -32 };      // the hard ground round it (the track, the dugouts, the ad boards)
// ---- the stands: rows of seats rising away from the pitch ----
export const ROWS = 42, RUN = 0.8, RISE = 0.45, ROW1_Y = 1.0;
export const NEAR = { z1: -31, x0: -64, x1: 64 };                 // row 1's front edge; rows go back toward +z
export const FAR = { z1: -110, x0: -64, x1: 64 };                 // rows go back toward -z
export const rowY = (k) => ROW1_Y + (k - 1) * RISE;               // tread height of row k (1..ROWS)
export const nearRowZ = (k) => NEAR.z1 + (k - 0.5) * RUN;         // the middle of row k's tread
export const farRowZ = (k) => FAR.z1 - (k - 0.5) * RUN;
export const FAR_BACK_Z = FAR.z1 - ROWS * RUN;                    // -143.6
export const NEAR_BACK_Z = NEAR.z1 + ROWS * RUN;                  // +2.6
// the far stand's roof: a cantilever from the back wall, its front edge over row 3
export const ROOF = { zf: -108.5, yf: 27.5, zb: -151, yb: 30.2, x0: -66, x1: 66, fascia: 2.4 };
export const roofY = (z) => ROOF.yf + (ROOF.yb - ROOF.yf) * (ROOF.zf - z) / (ROOF.zf - ROOF.zb);
// the near stand's own roof (behind and above you, out of the picture)
export const NROOF = { zf: -7, yf: 31.5, zb: 8, yb: 33 };

// ---- you: at the top of the aisle in row 39, the phone at about head height of the people a few rows down ----
export const AISLE = { x0: -0.6, x1: 0.6 };
export const CAM_ROW = 39;
export const CAM0 = { x: 0.25, y: rowY(CAM_ROW) + 1.15, z: nearRowZ(CAM_ROW) + 0.15 };

// ---- the floodlight masts (base x, z, height); the light bank faces the pitch ----
export const MASTS = [
  { x: -34, z: -160, h: 62, falls: 'mast1' },     // behind the far stand's left part: crashes onto its roof at 0:09
  { x: 44, z: -160, h: 62 },
  { x: -38, z: -40, h: 66, falls: 'mast2' },      // at the near left corner, beside your stand: falls across the picture into the flood at 0:36
  { x: 40, z: 15, h: 66 },
];
// ---- the big screen on the far stand's roof, left of centre ----
export const SCREEN = { x: -22, z: -127, w: 26, h: 14.6 };
SCREEN.y0 = roofY(SCREEN.z) + 1.4;
// ---- the dugouts in front of the far stand, and the LED ad boards along its touchline ----
export const DUGOUTS = [{ x: -13, z: -106.6, w: 7 }, { x: 13, z: -106.6, w: 7 }];
export const BOARD_Z = -105.6;
// ---- the harbour beyond the open end (left) and the city behind the far stand ----
export const QUAY_X = -88;                                         // the quay's edge; water beyond (x < QUAY_X)
export const SEA_Y = -2.5;
export const TOWERS = [];
{
  const R = rng(1201);
  // downtown: tall towers 1.4-2.8 km behind the far stand; the tallest poke over its roof
  for (let i = 0; i < 60; i++) {
    const z = -1400 - R() * 1400, x = (R() - 0.5) * 2600 * (0.5 + 0.5 * (-z / 2800));
    const core = Math.exp(-((x / 700) ** 2));
    const h = 90 + R() * 120 + core * (80 + R() * 200);
    const w = 28 + R() * 30, d = 28 + R() * 30;
    TOWERS.push({ x, z, w, d, h, ph: R(), kind: R() < 0.6 ? 1 : 0, out: 0 });
  }
  // a few landmark towers right behind it, so the frame has a skyline over the roof
  for (const [x, z, h] of [[-300, -1600, 330], [-140, -1900, 380], [60, -1700, 300], [230, -2100, 410], [420, -1650, 290], [-520, -2200, 360], [640, -2400, 340], [-760, -1800, 280]]) {
    TOWERS.push({ x, z, w: 40 + R() * 16, d: 40, h, ph: R(), kind: 1, out: 0 });
  }
  // when the power fails (0:18) the city goes dark in a wave from the left
  for (const t of TOWERS) t.out = 18.15 + 0.9 * ((t.x + 1500) / 3000) + 0.25 * t.ph;
}
// the far stand's lights (the roof's floodlight strip and the concourse) go out in a wave at 0:18, left to right
export const farOut = (x) => 18.05 + 0.75 * (x - FAR.x0) / (FAR.x1 - FAR.x0);
