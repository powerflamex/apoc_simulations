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

// ---- you: seated in row 8 of the near stand (~5 m above the pitch), filming diagonally across the pitch toward the far stand's
// left end and the open end beside it: the far stand fills the right of the frame, the open end, the quay and the harbour the left,
// the city's towers behind both. The Moon (due "east" in the physics) is straight ahead: the physics frame is turned by YAW. ----
export const AISLE = { x0: 26.9, x1: 28.1 };                       // the aisle just left of you (the climbers come up it)
export const CAM_ROW = 8;
export const CAM0 = { x: 30, y: rowY(CAM_ROW) + 1.15, z: nearRowZ(CAM_ROW) + 0.15 };
export const YAW = 50 * Math.PI / 180;                             // the camera's heading, left of -z
export const EAST = [-Math.sin(YAW), 0, -Math.cos(YAW)];           // toward the Moon (the physics' -z)
export const RIGHT = [Math.cos(YAW), 0, -Math.sin(YAW)];
// a point d m toward the Moon and w m to the right of you
export const ahead = (d, w) => [CAM0.x + EAST[0] * d + RIGHT[0] * w, CAM0.z + EAST[2] * d + RIGHT[2] * w];
export const eastDist = (x, z) => (x - CAM0.x) * EAST[0] + (z - CAM0.z) * EAST[2];

// ---- the floodlight masts: lattice towers with a bank of lamps facing the pitch ----
export const MASTS = [
  { x: -95, z: -75, h: 60 },                                       // on the quay at the open end (frame left)
  { x: -40, z: -150, h: 62 },                                      // behind the far stand (frame right)
  { x: -68, z: -30, h: 62, falls: 'mast1', dir: [0.55, -0.83] },   // the near left corner: buckles and falls across the pitch at 0:09
  { x: 40, z: 12, h: 52, falls: 'mast2', dir: [-0.506, -0.862] },  // over your section: falls past the lens onto the pitch at 0:36
  { x: 62, z: -150, h: 62 },
];
// ---- the big screen: on two legs at the open end, beside the far stand's left end, facing the pitch ----
export const SCREEN = { x: -73, z: -99, w: 24, h: 13.5, legH: 8 };
// ---- the dugouts in front of the far stand, and the LED ad boards along its touchline ----
export const DUGOUTS = [{ x: -44, z: -106.6, w: 7 }, { x: -26, z: -106.6, w: 7 }];
export const BOARD_Z = -105.6;
// ---- the harbour beyond the open end (left) and the city behind the far stand ----
export const QUAY_X = -88;                                         // the quay's edge; water beyond (x < QUAY_X)
export const SEA_Y = -2.5;
export const TOWERS = [];
{
  const R = rng(1201);
  // downtown across the harbour, toward the Moon: 1.4-3 km off, spread across the frame (and beyond it)
  for (let i = 0; i < 70; i++) {
    const d = 1400 + R() * 1600, w = (R() - 0.5) * 2.0 * d * 0.55;
    const core = Math.exp(-((w / 600) ** 2));
    const h = 70 + R() * 110 + core * (80 + R() * 220);
    const [x, z] = ahead(d, w);
    TOWERS.push({ x, z, w: 28 + R() * 30, d: 28 + R() * 30, h, ph: R(), kind: R() < 0.6 ? 1 : 0, out: 0 });
  }
  for (const [d, w, h] of [[1500, -240, 330], [1900, -90, 420], [1700, 60, 300], [2100, 200, 440], [1650, 330, 290], [2200, -420, 360], [2400, 520, 340], [1800, -620, 280]]) {
    const [x, z] = ahead(d, w);
    TOWERS.push({ x, z, w: 40 + R() * 16, d: 40, h, ph: R(), kind: 1, out: 0 });
  }
  // when the power fails (0:19.2) the city goes dark in a wave from the left of the frame
  for (const t of TOWERS) { const wr = (t.x - CAM0.x) * RIGHT[0] + (t.z - CAM0.z) * RIGHT[2]; t.out = 19.35 + 1.0 * ((wr + 1200) / 2400) + 0.25 * t.ph; }
}
// the far stand's lights (the roof's floodlight strip and the concourse) go out in a wave at 0:19.2, left to right
export const farOut = (x) => 19.25 + 0.75 * (x - FAR.x0) / (FAR.x1 - FAR.x0);
