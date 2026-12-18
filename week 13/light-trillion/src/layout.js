// Where things are on the market street (metres). The street runs along z; the low Sun is up the street (+z, behind you
// at frame 0); the breeze blows down it (toward -z). y up, ground 0.
export const W2 = 4.6;                       // the house fronts at x = +-W2
export const STALL = { x0: 2.3, x1: 4.3, len: 2.5, gap: 0.45 };   // stalls along both sides, fronts at |x| = x0
export const FLOOR = [0, 4.2, 7.4, 10.6, 13.8];                   // floor levels; first-floor sills ~4.9 m, second ~8.1 m
export const ROOF_Y = 11.2;                  // the 3-storey roof line (parapet top) where you rise
export const SILL = (f) => FLOOR[f] + 0.72;
export const WIN_H = 1.62, WIN_W = 1.04;
// the bay of houses you rise past (right side, x = +W2): its windows' centres along z
export const RISE_BAY = { z0: -10.2, w: 7.8, h: ROOF_Y, cols: [-8.9, -6.3, -3.7] };
// the people at the windows: floor, column z, who
export const WINDOWS = [
  { f: 1, z: -6.3, who: 'woman' },          // catches your hand
  { f: 1, z: -8.9, who: 'boy' },
  { f: 2, z: -6.3, who: 'man' },            // grabs your hood
  { f: 2, z: -3.7, who: 'gran' },
];
export const AERIAL = { x: 4.05, z: -7.05, y0: ROOF_Y + 0.25, h: 2.1 };   // the TV aerial on the roof edge
export const SUN_EL = 31, SUN_AZ = 12;       // degrees: elevation, and azimuth from +z toward +x
