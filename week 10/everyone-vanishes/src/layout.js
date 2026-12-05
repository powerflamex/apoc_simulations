// Where everything stands (metres; x east, y up, z south: the camera looks north, -z, up the avenue). A made-up downtown
// crossing at evening rush hour: a north-south avenue (two lanes each way and a kerb lane) crosses an east-west street.
// You stand on the south crosswalk, in the west half of the avenue. Up the avenue: the intersection, a bus stop on the left,
// an elevated railway crossing the avenue on a steel bridge ~60 m from you, and the avenue running on north to the
// river and the airport beyond it (the jet comes in to land along the avenue's line).
import { rng } from './util.js';

export const AV = 10, WALK = 8, FX = AV + WALK;             // avenue road half-width, sidewalk width, building fronts (36 m apart)
// north of the crossing the avenue is a boulevard: the same road with wide plazas, the building fronts 80 m apart (the jet's
// ~65 m wings fit between them)
export const FXN = 40;
export const frontX = (z) => (z < -36 ? FXN : FX);
export const CZ = -22, CR = 8, FZ = CR + 6;                 // the cross street's centre line, road half-width, its building fronts
export const YOU = { x: -0.6, z: -11.0 };                   // you, on the south crosswalk, in the middle of the avenue
export const CAM0 = { x: -1.55, z: -5.9 };                  // behind your left shoulder
export const EYE = 2.05;
export const LANES_NB = [1.9, 5.6], LANES_SB = [-1.9, -5.6];
export const LANES_EB = [CZ + 2.0, CZ + 5.6], LANES_WB = [CZ - 2.0, CZ - 5.6];
export const XWALK_S = [CZ + CR + 1.0, CZ + CR + 5.0];      // [-13, -9]
export const XWALK_N = [CZ - CR - 5.0, CZ - CR - 1.0];      // [-35, -31]
export const STOP_NB = XWALK_S[1] + 1.2, STOP_SB = XWALK_N[0] - 1.2;
// the elevated railway: a steel deck on piers, crossing the avenue (along x) at VZ; the underside 12.5 m up
export const RAIL = { z: -186, y: 18.5, t: 2.0, w: 9.0, tracks: [-2.1, 2.1] };    // (175 m from you: the train on it is in the tight frame)
// the cafe in the east plaza (140 m from you, before the bridge): a one-storey glass pavilion, its front facing you (the bus goes into it)
export const CAFE = { x0: 19.5, x1: 28.5, z0: -159, z1: -150, h: 4.2 };

// ---- buildings: { x, y, z, w (along x), d (along z), h, kind, col } ----
// kind 0: stone/concrete offices, 1: glass tower, 2: older brick block (cornices), 3: far city, 4: tall glass towers
export const BLD = [];
{
  const R = rng(9137);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const COLS = [0xd8c4a0, 0xb07a5c, 0xe4dccb, 0x9a6650, 0xd2b48c, 0xece4d4, 0x8e5a44, 0xc4b8a6, 0xdcc296, 0xa89480, 0xc06a4c, 0x94a8b8, 0x7c7268, 0xe8d0b0];
  const TOWER = [0x5f7fa0, 0x7896b4, 0x50709a, 0x8aa4bc, 0x6888a8, 0x4a6680];
  const add = (x, z, w, d, h, kind, col) => BLD.push({ x, y: -0.3, z, w, d, h: h + 0.3, kind, col: col ?? (kind === 1 || kind === 4 ? pick(TOWER) : pick(COLS)) });
  const kindOf = () => (R() < 0.25 ? 1 : R() < 0.45 ? 2 : 0);
  for (const side of [-1, 1]) {
    // along the avenue: south of the cross street, between it and the railway, and north of the railway to the river
    for (const [zA, zB] of [[300, CZ + FZ], [CZ - FZ, RAIL.z + RAIL.w / 2 + 3], [RAIL.z - RAIL.w / 2 - 3, -900]]) {
      let z = zA;
      while (z > zB + 4) {
        const d = Math.min(14 + R() * 18, z - zB);
        if (d < 4) break;
        let w = 24 + R() * 16; const zc = z - d / 2;
        if (Math.abs(zc - CZ) < FZ + 24) w = 40;
        let h = 24 + R() * 30;
        if (Math.abs(zc - CZ) < 70) h = 30 + R() * 36;
        if (zc < -400) h = 18 + R() * 26;          // (lower toward the river, so the far end of the avenue stays open sky)
        add(side * (frontX(zc) + w / 2), zc, w, d - 0.6, h, kindOf());
        z -= d;
      }
    }
    // along the cross street, east and west of the avenue
    for (const zs of [-1, 1]) {
      let x = (zs < 0 ? FXN : FX) + 40;
      while (x < 520) {
        const w = 14 + R() * 20, d = 26 + R() * 14;
        add(side * (x + w / 2), CZ + zs * (FZ + d / 2), w - 0.6, d, 26 + R() * 40 + (R() < 0.15 ? 40 + R() * 60 : 0), kindOf());
        x += w;
      }
    }
  }
  // the blocks behind the street walls (no tall ones near the avenue's far end: the jet's sky)
  for (let i = 0; i < 700; i++) {
    const x = (R() < 0.5 ? -1 : 1) * (60 + R() * 560), z = 300 - R() * 1100;
    if (Math.abs(z - CZ) < FZ + 40) continue;
    if (Math.abs(z - RAIL.z) < 12) continue;
    const far = Math.abs(x) > 180 || z < -300;
    const bw = 24 + R() * 30;
    if (z < -36 && Math.abs(x) - bw / 2 < FXN + 30) continue;
    add(x, z, bw, 24 + R() * 30, (far ? 36 : 30) + R() * (far ? 80 : 50) + (R() < 0.15 ? 60 + R() * 110 : 0), R() < 0.35 ? 4 : 3);
  }
}

// ---- shop signs over the shop fronts (avenue and cross street, near you) ----
export const SIGNS = [];
{
  const R = rng(78);
  for (const side of [-1, 1]) for (let z = 120; z > -260; z -= 7 + R() * 7) {
    if (Math.abs(z - CZ) < FZ + 2 || Math.abs(z - RAIL.z) < 9) continue;
    if (R() < 0.2) continue;
    SIGNS.push({ x: side * (frontX(z) - 0.06), y: 4.3, z, w: 4.5 + R() * 3, h: 1.1, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, cell: Math.floor(R() * 8) });
  }
  for (const side of [-1, 1]) for (const zs of [-1, 1]) for (let x = (zs < 0 ? FXN : FX) + 3; x < 140; x += 7 + R() * 7) {
    if (R() < 0.25) continue;
    SIGNS.push({ x: side * x, y: 4.3, z: CZ + zs * (FZ - 0.06), w: 4.5 + R() * 3, h: 1.1, yaw: zs > 0 ? Math.PI : 0, cell: Math.floor(R() * 8) });
  }
}
// ---- big lit screens on the corner buildings facing the avenue ----
export const SCREENS = [
  { x: -FXN + 0.25, y: 14, z: -142, w: 14, h: 9, yaw: Math.PI / 2, seed: 2 },
  { x: FXN - 0.25, y: 16, z: -160, w: 16, h: 10, yaw: -Math.PI / 2, seed: 5 },
  { x: -FXN + 0.25, y: 22, z: -205, w: 12, h: 16, yaw: Math.PI / 2, seed: 8 },
];

// ---- street furniture: lamps, signals, trees ----
export const LAMPS = [], TREES = [], SIGNALS = [];
for (const side of [-1, 1]) for (let z = 140; z > -700; z -= 26) {
  if (Math.abs(z - CZ) < FZ + 3 || Math.abs(z - RAIL.z) < 8) continue;
  // (north of the crossing: on the plazas' outer edge, clear of the jet's wings)
  LAMPS.push({ x: side * (z < -36 ? FXN - 4.5 : AV + 0.7), z, dir: -side, axis: 'x' });
}
for (const side of [-1, 1]) for (const zs of [-1, 1]) for (let x = FX + 12; x < 300; x += 28) LAMPS.push({ x: side * x, z: CZ + zs * (CR + 0.7), dir: -zs, axis: 'z' });
{
  const R = rng(92);
  for (const side of [-1, 1]) for (let z = 110; z > -420; z -= 11 + R() * 3) {
    if (Math.abs(z - CZ) < FZ + 5 || Math.abs(z - RAIL.z) < 10) continue;
    const tx = z < -36 ? FXN - 5.5 : AV + 1.4;
    if (LAMPS.some((l) => Math.abs(Math.abs(l.x) - tx) < 2 && Math.sign(l.x) === side && Math.abs(l.z - z) < 3)) continue;
    if (side > 0 && z < CAFE.z1 + 4 && z > CAFE.z0 - 4) continue;
    TREES.push({ x: side * tx, z, h: 4.5 + R() * 2, r: 1.8 + R() * 0.7, seed: R() });
  }
  for (const side of [-1, 1]) for (const zs of [-1, 1]) for (let x = (zs < 0 ? FXN : FX) + 5; x < 200; x += 12 + R() * 4) {
    if (LAMPS.some((l) => Math.abs(l.x - side * x) < 3 && Math.abs(l.z - (CZ + zs * (CR + 0.7))) < 1)) continue;
    TREES.push({ x: side * x, z: CZ + zs * (CR + 1.3), h: 4.5 + R() * 2, r: 1.9 + R() * 0.8, seed: R() });
  }
}
// the four corners' signal poles, each with a mast arm over the road it faces. The south-west one (index 2, its arm over the
// south-bound lanes right in front of you) is shoved by a wreck at V_SIGNAL and its arm swings down onto the jam.
SIGNALS.push(
  // (face: which way the lamps look, +z / -z for the avenue's, +x / -x for the cross street's)
  { x: AV + 0.6, z: CZ - CR - 0.6, arm: 'x', dir: -1, group: 'av', face: 1 },
  { x: -AV - 0.6, z: CZ - CR - 0.6, arm: 'z', dir: 1, group: 'cr', face: 1 },
  { x: -AV - 0.6, z: CZ + CR + 0.6, arm: 'x', dir: 1, group: 'av', face: 1 },     // (two-faced heads: lit toward you too)
  { x: AV + 0.6, z: CZ + CR + 0.6, arm: 'z', dir: -1, group: 'cr', face: -1 },
);
export const SIG_FALL = 2;
export const BIN = { x: -AV - 0.75, z: CZ + CR + 7.5 };

// ---- awnings over shop doors (yaw points them out over the sidewalk) ----
export const AWNINGS = [];
{
  const R = rng(305);
  const AW = [0xc8302a, 0x2a6a4a, 0x2a3a7a, 0xe0a020, 0x6a2a5a, 0x1d1d1d];
  for (const side of [-1, 1]) for (let z = 40; z > -200; z -= 6 + R() * 8) {
    if (Math.abs(z - CZ) < FZ + 3 || Math.abs(z - RAIL.z) < 8 || R() < 0.35) continue;
    AWNINGS.push({ x: side * (frontX(z) - 0.02), z, w: 2.8 + R() * 2, yaw: side > 0 ? Math.PI : 0, col: AW[Math.floor(R() * AW.length)] });
  }
}
