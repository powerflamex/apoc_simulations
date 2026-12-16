// Where everything is. A fairground pier at night running straight out to sea: the camera stands near its shore end,
// just behind you, looking out along it. World: -z out along the pier (toward the open sea), +x to the right, +y up;
// the pier's deck is y = 0, the sea 6.2 m below it. On the left of the deck a row of stalls with striped awnings and
// bulbs (from 12 m out to the far end), behind them the big wheel; on the right the railing with its lamps and the
// harbour bay below it, and far across the bay the lights of the town. The Moon (and everything that takes its place)
// hangs low over the sea, a little right of straight ahead.
import { rng, DEG } from './util.js';

export const WATER = -6.2;                         // the sea's level (the deck is at 0)
export const DECK = { x0: -8.2, x1: 9.0, z0: 16, z1: -176 };
export const RAIL_X = 8.75;
export const STALL = { front: -3.4, back: -8.2, z0: -11, z1: -150, w: 3.9, h: 2.75 };
export const WHEEL = { x: -31, z: -128, r: 20, hub: 24.5 };
export const END_Z = -176;                         // the pier's end

// ---- the camera and you ----
export const CAM0 = { x: 0.15, y: 2.4, z: 0.0, yaw: 2 * DEG, pitch: 5.4 * DEG };
export const FOV = 56;
export const CAM_FWD = { x: Math.sin(CAM0.yaw), z: -Math.cos(CAM0.yaw) };
export const CAM_RIGHT = { x: Math.cos(CAM0.yaw), z: Math.sin(CAM0.yaw) };
export const YOU = { x: -0.45, y: 0, z: -4.3 };
export const FACE_YAW = Math.PI - 0.06;           // a figure's yaw that faces out along the pier (its +z toward -z, a little right)
// where the Moon is: 3 degrees right of straight out along the pier, 7 degrees up
export const OBJ_AZ = 3 * DEG, OBJ_EL = 7 * DEG;
export const OBJ_DIR = { x: Math.sin(OBJ_AZ) * Math.cos(OBJ_EL), y: Math.sin(OBJ_EL), z: -Math.cos(OBJ_AZ) * Math.cos(OBJ_EL) };
// on the ground, toward it
export const TOWARD = { x: Math.sin(OBJ_AZ), z: -Math.cos(OBJ_AZ) };
export const frameOf = (x, z) => { const dx = x - CAM0.x, dz = z - CAM0.z; return { f: dx * CAM_FWD.x + dz * CAM_FWD.z, l: dx * CAM_RIGHT.x + dz * CAM_RIGHT.z }; };
// is (x, z) inside the frame (with a margin, radians)?
export function inView(x, z, m = 0) {
  const { f, l } = frameOf(x, z);
  return f > 0.5 && Math.abs(Math.atan2(l, f)) < 0.292 + m;
}
// the sea floor's depth below the sea level at (x, z): the bay shelves off from the beach behind the camera
export function bedDepth(x, z) {
  const off = 22 - z;                               // metres out from the shore line (z = 22)
  if (off <= 0) return -1 - 0.05 * (-off);          // the beach (above the water)
  return Math.min(4 + off * 0.045, 18) + Math.max(0, off - 600) * 0.02;
}

// ---- things on the deck ----
// the stalls on the left: [z centre, awning colours, kind of sign]
export const STALLS = [];
{
  const R = rng(511);
  const COLS = [[0xd8342c, 0xf4efe4], [0x2f6fd0, 0xf4efe4], [0x2e9a5a, 0xf2e8c8], [0xe8a321, 0xfaf3e0], [0xc0307a, 0xf6eef0], [0x6a3fb0, 0xf2eef8]];
  for (let z = STALL.z0, k = 0; z > STALL.z1; z -= STALL.w + 0.35, k++) {
    STALLS.push({ z: z - STALL.w / 2, col: COLS[(k * 5 + Math.floor(R() * 2)) % COLS.length], seed: R(), sign: R(), k });
  }
}
// lamp posts along the railing
export const LAMPS = [];
for (let z = -6; z > END_Z + 4; z -= 14) LAMPS.push({ x: RAIL_X - 0.15, z });
// three food carts on wheels in a clear lane along the railing (they roll out along it toward the sea; nobody stands
// in it), three café tables with sun umbrellas on the deck, in view
export const LANE = { x0: 6.1, x1: 8.6, z: -13 };
export const CARTS = [
  { x: 7.3, z: -16, yaw: Math.PI / 2, col: 0xd8342c, kind: 0 },
  { x: 7.3, z: -27, yaw: Math.PI / 2, col: 0xf0c23a, kind: 1 },
  { x: 7.3, z: -38, yaw: Math.PI / 2, col: 0x2f6fd0, kind: 0 },
];
export const TABLES = [
  { x: 3.6, z: -19, col: 0xe94f37 }, { x: 1.6, z: -40, col: 0x2f8fd8 }, { x: 4.6, z: -48, col: 0x29a36a },
];
// striped market canopies (3 x 3 m, on four poles) close to you: the first things to burn, sag and be crushed
export const CANOPIES = [
  { x: 2.45, z: -9.2, col: [0xd8342c, 0xf6f0e6], h: 2.55 },
  { x: -2.4, z: -13.2, col: [0x2f6fd0, 0xf6f0e6], h: 2.6 },
  { x: 4.3, z: -24.5, col: [0x2e9a5a, 0xf2e8c8], h: 2.6 },
];
// a utility pole in the crowd with the pier's transformer on top, wired to the lamps: the magnetar blows it up
export const TRAFO = { x: 3.3, z: -15.5, h: 5.6, can: 4.6 };
// boats moored in the bay to the right
export const BOATS = [
  { x: 24, z: -38, yaw: 0.3, len: 7.5, col: 0xf2f2ee }, { x: 40, z: -70, yaw: -0.4, len: 9, col: 0x2f5fa8 }, { x: 19, z: -92, yaw: 1.2, len: 6.5, col: 0xe9e4d8 },
  { x: 58, z: -40, yaw: 0.9, len: 11, col: 0xf6f6f6 },
];
