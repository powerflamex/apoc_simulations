// The wind on the street: gusts and lulls. Each gust is a front that rolls down the street (toward -z) at C m/s, so you see
// it coming: the canopies, bunting, leaves, dust and hats up the street move first, then it reaches you. In between, a lull
// (a faint breeze). Shared by the picture (market.js shaders, people.js, debris.js), your moves (choreo.js) and the sound.
// gust(z, v): 0 still .. ~1.5 the strongest (gust 3). Each gust: at (when it reaches z = zr), rise, hold, fall (s), k.
import { smooth, clamp } from './util.js';

export const C = 9.0;            // how fast a gust front rolls down the street (m/s)
export const GUSTS = [
  { at: -0.35, zr: 1.4, rise: 0.4, hold: 1.0, fall: 0.55, k: 1.0 },    // gust 1: frame 0, it has just hit you
  { at: 2.45, zr: -1.0, rise: 0.35, hold: 1.45, fall: 0.35, k: 1.1 },  // gust 2: lifts you, drags your friend
  { at: 4.95, zr: -4.6, rise: 0.25, hold: 0.6, fall: 0.65, k: 1.45 },  // gust 3: the strongest, tears you away
  { at: 11.25, zr: -5.5, rise: 0.25, hold: 0.35, fall: 0.55, k: 0.4 }, // a puff along the house front
];
// when gust g's front reaches street position z (it comes from +z)
export const arrival = (g, z) => g.at - (z - g.zr) / C;
export function gustOne(g, z, v) {
  const t = v - arrival(g, z);
  if (t < 0 || t > g.rise + g.hold + g.fall) return 0;
  const up = t < g.rise ? Math.pow(t / g.rise, 1.6) : 1;                 // it arrives fast...
  const down = t > g.rise + g.hold ? 1 - smooth(0, 1, (t - g.rise - g.hold) / g.fall) : 1;   // ...and settles
  // a gust is not flat: it flutters inside
  const flutter = 0.85 + 0.15 * Math.sin(t * 17 + g.at * 3) * Math.sin(t * 6.3 + 1);
  return g.k * up * down * flutter;
}
export function gust(z, v) {
  let w = 0.06 + 0.03 * Math.sin(v * 1.7 + z * 0.3);       // a faint breeze between gusts
  for (const g of GUSTS) w = Math.max(w, gustOne(g, z, v));
  return w;
}
// the gusts for the shaders: vec4(arrival at z = 0, rise, hold, fall) and k
export function gustUniforms() {
  return GUSTS.map((g) => [arrival(g, 0), g.rise, g.hold, g.fall, g.k]);
}
export const GUST_GLSL = /* glsl */ `
uniform vec4 uG[${GUSTS.length}]; uniform float uGk[${GUSTS.length}]; uniform float uGT;
float gustAt(float z) {
  float w = 0.06;
  for (int i = 0; i < ${GUSTS.length}; i++) {
    vec4 g = uG[i];
    float t = uGT - (g.x - z / ${C.toFixed(2)});
    if (t < 0.0 || t > g.y + g.z + g.w) continue;
    float up = t < g.y ? pow(t / g.y, 1.6) : 1.0;
    float dn = t > g.y + g.z ? 1.0 - smoothstep(0.0, 1.0, (t - g.y - g.z) / g.w) : 1.0;
    w = max(w, uGk[i] * up * dn);
  }
  return w;
}`;
// the wind above the roofs at the aerial: it comes across the roof tiles from +z (seen at roofSeen), hits at roofWind
export function roofGust(v, z, B) {
  const at = B.roofWind - (z - (-7.05)) / 7.5;
  const t = v - at;
  if (t < 0) return 0;
  return clamp(Math.pow(Math.min(t / 0.35, 1), 1.5)) * (0.9 + 0.1 * Math.sin(t * 13)) * (1 - 0.6 * smooth(2.2, 3.2, t));
}
