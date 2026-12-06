// Where everything stands (metres; x right, y up, z toward the camera: the camera looks down the avenue, -z). y = 0 is the
// street. A made-up northern harbour city: you are on the roof terrace of a 20-floor tower (the roof 65.8 m = 216 ft up)
// that closes the head of a 56 m wide avenue. The avenue runs 440 m straight to the quay; across the harbour basin are the
// container terminal's cranes with a cargo ship at the dock, and beyond them the harbour bridge and the open sea. Left of
// the avenue, across a plaza, stands the 30-floor tower with the floor numbers painted on it (the ruler).
import { rng } from './util.js';
import { FH, Y_T } from './timeline.js';

export const AV = 28;                                         // the avenue's half width (building fronts at x = +-28)
export const OWN = { x0: -50, x1: 30, z0: 0, z1: 46 };        // our tower (its front, the rail, at z = 0)
export const RAIL_Z = 0.22;
export const YOU = { x: 5.65, z: 1.32 };
export const CAM0 = { x: 5.0, y: Y_T + 4.6, z: 7.6 };
export const NUM = { x0: -58, x1: -28, z0: -217, z1: -182, floors: 30 };
export const QUAY_Z = -440;
export const TERMINAL_Z = -900;                               // the far quay (container terminal)
export const BRIDGE = { z: -2300, deck: 50, pylons: [-250, 105], top: 165 };
export const STATUE = { x: 0, z: -330, h: 34 };               // a column with a statue in the avenue's roundabout
export const FOOTBR = { z: -262, y: 7.4 };                    // a footbridge over the avenue
export const CLOCK = { x: -33, z: -465, h: 41 };              // the ferry terminal's clock tower
export const TRAM = { x: -4.2, z: -204, len: 30, yaw: 0.05 }; // a tram stopped at the crossing: the floating cars pile up against it

// ---- buildings: { x, z (centre), w (along x), d (along z), h, fl (floors), kind, col, tag } ----
// kind 0: stone / concrete offices, 1: glass tower, 2: brick block, 3: far city, 5: the numbered tower, 6: glass pavilion
export const BLD = [];
const COLS = [0xd8c4a0, 0xb07a5c, 0xe4dccb, 0x9a6650, 0xd2b48c, 0xece4d4, 0x8e5a44, 0xc4b8a6, 0xdcc296, 0xa89480, 0xc06a4c, 0x94a8b8, 0xe8d0b0, 0xcfd3d6];
const TOWER = [0x5f7fa0, 0x7896b4, 0x50709a, 0x8aa4bc, 0x6888a8, 0x4a6680];
{
  const R = rng(4417);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const blk = (x0, x1, z0, z1, fl, kind, col, tag) => {
    const k = kind ?? (fl > 18 ? 1 : R() < 0.3 ? 2 : 0);
    const b = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: fl * FH + (k === 6 ? 0 : 1.0), fl, kind: k, col: col ?? (k === 1 ? pick(TOWER) : pick(COLS)), tag };
    BLD.push(b);
    return b;
  };
  // our tower (its roof is the terrace; drawn in terrace.js) and the numbered tower
  blk(OWN.x0, OWN.x1, OWN.z0, OWN.z1, 20, 1, 0x6a7f96, 'own').h = Y_T - 0.02;
  blk(NUM.x0, NUM.x1, NUM.z0, NUM.z1, NUM.floors, 5, 0x1c2a3c, 'num');
  // the plaza's glass market hall
  blk(-104, -66, -152, -120, 2.3, 6, 0x9fb8c4, 'hall');
  // left of the plaza and behind it (the strip you see left of the numbered tower)
  blk(-100, -64, -232, -188, 5, 2, 0xb07a5c, 'L1');
  blk(-150, -106, -236, -190, 7, 0, 0xe4dccb);
  blk(-100, -64, -292, -244, 8, 0, 0xd8c4a0, 'L3');
  blk(-150, -106, -292, -248, 6, 2, 0x9a6650);
  blk(-104, -64, -356, -304, 13, 0, 0xcfd3d6, 'L5');
  blk(-150, -110, -356, -306, 10, 2);
  blk(-100, -64, -432, -370, 22, 1);
  blk(-168, -124, -180, -110, 9, 0);
  blk(-168, -124, -100, -40, 12, 2);
  // the avenue's left row beyond the numbered tower
  blk(-62, -28, -268, -229, 13, 0, 0xd8c4a0, 'A13');
  blk(-62, -28, -330, -280, 5, 2, 0xb07a5c, 'A5');
  blk(-62, -28, -392, -342, 8, 0, 0xe4dccb, 'A8');
  blk(-62, -28, -436, -402, 34, 1, 0x50709a, 'TL');
  // the avenue's right row (the near ones are outside the frame; from ~200 m on you see them)
  blk(28, 70, -78, -30, 9, 0);
  blk(28, 70, -132, -90, 12, 2);
  blk(28, 72, -186, -144, 7, 0);
  blk(28, 70, -250, -198, 6, 2, 0xc06a4c, 'R1');
  blk(28, 74, -310, -262, 9, 0, 0xece4d4, 'R2');
  blk(28, 70, -372, -322, 12, 0, 0xd2b48c, 'R3');
  blk(28, 62, -436, -386, 31, 1, 0x6888a8, 'R4');
  // the second row on the right
  for (let z = -40; z > -430; ) {
    const d = 36 + R() * 20;
    blk(88, 128 + R() * 10, z - d, z, 5 + Math.floor(R() * 12));
    z -= d + 10;
  }
  // the ferry terminal across the end of the avenue, on the quay, with its clock tower
  blk(-44, 40, -480, -454, 4, 0, 0xe8d0b0, 'ferryhall');
  blk(CLOCK.x - 4, CLOCK.x + 4, CLOCK.z - 4, CLOCK.z + 4, CLOCK.h / FH, 2, 0xc06a4c, 'clock');
  // the city either side of all this (seen only at the frame's edges and in reflections)
  for (let i = 0; i < 260; i++) {
    const side = R() < 0.5 ? -1 : 1;
    const x = side * (150 + R() * 520), z = 20 - R() * 450;
    const w = 26 + R() * 26, d = 26 + R() * 30;
    blk(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 4 + Math.floor(R() * 12) + (R() < 0.12 ? 14 + Math.floor(R() * 14) : 0), R() < 0.3 ? 1 : 3);
  }
  // the far side of the harbour: warehouses behind the container terminal, then the town on the hill
  for (let i = 0; i < 46; i++) {
    const x = -640 + R() * 1180, z = TERMINAL_Z - 110 - R() * 300;
    const w = 40 + R() * 60, d = 30 + R() * 40;
    blk(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 2 + Math.floor(R() * 4) + (R() < 0.2 ? 6 + Math.floor(R() * 12) : 0), 3, pick([0xb9b4aa, 0x8f9aa3, 0xc8c2b4, 0xa3856e, 0xd6d2c8]));
  }
}
export const byTag = (t) => BLD.find((b) => b.tag === t);
// the stair head on a tagged roof (people come out of it), set back from the avenue-side edge
export const hutOf = (b) => ({ x: b.x - Math.sign(b.x) * (b.w / 2 - 9), z: b.z - b.d / 4, w: 5, d: 5, h: 3 });

// the roof height at (x, z): 0 on open ground
export function roofAt(x, z) {
  let h = 0;
  for (const b of BLD) if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2 && b.h > h) h = b.h;
  return h;
}
// a height map of the roofs for the water's foam, shadows and reflections: 1 m cells
export const HM = { x0: -512, z0: -1000, n: 1024 };
export function makeHeightMap() {
  const a = new Float32Array(HM.n * HM.n);
  for (const b of BLD) {
    const i0 = Math.max(0, Math.round(b.x - b.w / 2 - HM.x0)), i1 = Math.min(HM.n - 1, Math.round(b.x + b.w / 2 - HM.x0) - 1);
    const j0 = Math.max(0, Math.round(b.z - b.d / 2 - HM.z0)), j1 = Math.min(HM.n - 1, Math.round(b.z + b.d / 2 - HM.z0) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (b.h > a[j * HM.n + i]) a[j * HM.n + i] = b.h;
  }
  // the tree crowns, the tram, the statue's column and the footbridge also stand in the water
  const disc = (x, z, r, h) => {
    for (let j = Math.floor(z - r - HM.z0); j <= Math.ceil(z + r - HM.z0); j++) for (let i = Math.floor(x - r - HM.x0); i <= Math.ceil(x + r - HM.x0); i++) {
      if (i < 0 || j < 0 || i >= HM.n || j >= HM.n) continue;
      if (Math.hypot(i + 0.5 + HM.x0 - x, j + 0.5 + HM.z0 - z) <= r && h > a[j * HM.n + i]) a[j * HM.n + i] = h;
    }
  };
  for (const t of TREES) disc(t.x, t.z, t.r * 0.9, t.h);
  for (let k = -14; k <= 14; k += 2) disc(TRAM.x + Math.sin(TRAM.yaw) * k, TRAM.z + Math.cos(TRAM.yaw) * k, 1.6, 3.3);
  disc(STATUE.x, STATUE.z, 2.4, STATUE.h); disc(STATUE.x, STATUE.z, 7, 1.6);
  for (let x = -AV; x <= AV; x += 2) disc(x, FOOTBR.z, 2, FOOTBR.y + 0.3);
  return a;
}

// ---- street trees (plaza and the avenue's kerbs), lamps, the far quay's cranes and container stacks ----
export const TREES = [], LAMPS = [], CRANES = [], STACKS = [], MASTS = [];
{
  const R = rng(771);
  for (const sx of [-1, 1]) for (let z = -44; z > -430; z -= 13 + R() * 3) {
    if (Math.abs(z - TRAM.z) < 14 || Math.abs(z - FOOTBR.z) < 5) continue;
    TREES.push({ x: sx * (AV - 5.5) + (R() - 0.5), z, h: 6.5 + R() * 3, r: 2.4 + R() * 0.9, seed: R() });
  }
  for (let i = 0; i < 46; i++) {
    const x = -116 + R() * 82, z = -160 + R() * 126;
    if (x > -108 && x < -62 && z > -156 && z < -116) continue;
    TREES.push({ x, z, h: 6 + R() * 4, r: 2.4 + R() * 1.2, seed: R() });
  }
  for (const sx of [-1, 1]) for (let z = -36; z > -436; z -= 24) LAMPS.push({ x: sx * (AV - 2.2), z, h: 9.4 });
  for (let x = -100; x > -116; x -= 30) for (let z = -40; z > -170; z -= 26) LAMPS.push({ x, z, h: 7 });
  for (const x of [-190, -110, -30, 50, 130]) CRANES.push({ x, z: TERMINAL_Z - 22, h: 62, boom: 86 });
  // container stacks on the far quay (they float off, a few drift up the avenue later)
  for (let x = -300; x < 330; x += 15) for (let z = TERMINAL_Z - 60; z > TERMINAL_Z - 100; z -= 14) {
    if (R() < 0.25) continue;
    STACKS.push({ x, z, n: 2 + Math.floor(R() * 4), col: Math.floor(R() * 6), yaw: 0 });
  }
  // sailing boats in the marina along the near quay (they ride up with the water on their moorings, then drift)
  for (let i = 0; i < 26; i++) {
    const sx = i % 2 ? 1 : -1;
    MASTS.push({ x: sx * (60 + R() * 150), z: QUAY_Z - 16 - R() * 70, h: 11 + R() * 7, yaw: R() * 6.28, seed: R() });
  }
}
