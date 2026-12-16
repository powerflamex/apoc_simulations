// Earth with Saturn's rings, scaled to Earth (radii in Earth radii, R = 6,371 km). The same numbers drive the sky shader
// (RING_GLSL), the sunlight that reaches the ground, the light the rings throw at night and the counters.
//   - Saturn's rings scaled by Earth's radius: D 1.11-1.24 (faint dust), C 1.24-1.53 (thin), B 1.53-1.95 (opaque),
//     the Cassini division 1.95-2.03 (thin), A 2.03-2.27 with the Encke gap at 2.21. Optical depths are rough averages of
//     Cassini's measurements (C ~0.1, B 1-3, Cassini division ~0.12, A ~0.4-0.6). The rings lie in Earth's equator plane.
//   - Made of rock and dust, not ice: at Earth's distance from the Sun ice would boil away into space within years, so we
//     give them the Moon's colour and brightness (albedo ~0.12).
//   - The Sun lights the face of the rings on its own side: in June the north face (the one a northern city sees), in
//     December the south face. So a northern city sees the rings blaze in summer and sees their dark side in winter, when
//     their shadow falls on it instead.
//   - Earth's own shadow on the rings: a cylinder of radius 1 behind Earth.
// Directions: ENU (x east, y north, z up) at the observer, who stands at (0, 0, 1) from Earth's centre in a frame whose
// polar axis is (0, cos lat, sin lat).
import * as THREE from 'three';

const DEG = Math.PI / 180;
// [inner, outer, optical depth]
export const PROFILE = [
  [1.110, 1.239, 0.002], [1.239, 1.527, 0.1], [1.527, 1.640, 1.0], [1.640, 1.850, 3.0], [1.850, 1.951, 2.0],
  [1.951, 2.027, 0.12], [2.027, 2.211, 0.55], [2.211, 2.217, 0.0], [2.217, 2.265, 0.55],
];
export const tauAt = (r) => { for (const [a, b, t] of PROFILE) if (r >= a && r < b) return t; return 0; };

// the Sun's direction (ENU) for latitude lat (deg), declination dec (deg), hour angle H (hours from local noon)
export function sunENU(lat, dec, H, out = new THREE.Vector3()) {
  const p = lat * DEG, d = dec * DEG, h = H * 15 * DEG;
  return out.set(-Math.cos(d) * Math.sin(h), Math.sin(d) * Math.cos(p) - Math.cos(d) * Math.cos(h) * Math.sin(p), Math.sin(d) * Math.sin(p) + Math.cos(d) * Math.cos(h) * Math.cos(p));
}
export const axisENU = (lat) => new THREE.Vector3(0, Math.cos(lat * DEG), Math.sin(lat * DEG));
// solar declination on day-of-year n (Jun 21 = 172)
export const decOf = (doy) => -23.44 * Math.cos(2 * Math.PI * (doy + 10) / 365);

// where the ray from you along d (ENU) crosses the ring plane: its radius (Earth radii), or -1
const tmpP = new THREE.Vector3();
export function ringHit(lat, d) {
  const n = axisENU(lat);
  const O = new THREE.Vector3(0, 0, 1);
  const dn = d.dot(n);
  const t = -O.dot(n) / dn;
  if (!(t > 0)) return -1;
  return tmpP.copy(O).addScaledVector(d, t).length();
}
// how much of the Sun's light gets through the rings to you (averaged over the Sun's disc: ~40 km across in the rings)
export function sunThrough(lat, dec, H) {
  const s = sunENU(lat, dec, H);
  if (s.z < -0.02) return 1;
  const n = axisENU(lat), mu = Math.abs(s.dot(n));
  const r = ringHit(lat, s);
  if (r < 0 || mu < 1e-4) return 1;
  let T = 0;
  for (let k = -4; k <= 4; k++) T += Math.exp(-tauAt(r + k * 0.0009) / mu);
  return T / 9;
}

// the light the lit face of the rings throws on the ground, relative to full sunlight (albedo ~0.12, like the Moon),
// and the brightness-weighted direction it comes from (ENU). A coarse sum over the sky.
const GRID = (() => {
  const g = [], NE = 18, NA = 72;
  for (let i = 0; i < NE; i++) for (let j = 0; j < NA; j++) {
    const el = (i + 0.5) / NE * Math.PI / 2, az = (j + 0.5) / NA * 2 * Math.PI;
    g.push({ d: new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.cos(el) * Math.cos(az), Math.sin(el)), w: Math.cos(el) * (Math.PI / 2 / NE) * (2 * Math.PI / NA) * Math.sin(el) });
  }
  return g;
})();
export function ringLight(lat, dec, H) {
  const s = sunENU(lat, dec, H), n = axisENU(lat);
  const O = new THREE.Vector3(0, 0, 1);
  const h = O.dot(n), sn = s.dot(n);
  const dir = new THREE.Vector3();
  if (Math.sign(sn) !== Math.sign(h) || Math.abs(sn) < 1e-3) return { E: 0, dir: dir.set(0, 0, 1) };   // (we see the dark face)
  const mu0 = Math.abs(sn);
  let E = 0;
  const P = new THREE.Vector3();
  for (const { d, w } of GRID) {
    const dn = d.dot(n);
    const t = -h / dn;
    if (!(t > 0)) continue;
    P.copy(O).addScaledVector(d, t);
    const r = P.length(), tau = tauAt(r);
    if (tau <= 0) continue;
    const ps = P.dot(s);
    if (ps < 0 && P.clone().addScaledVector(s, -ps).length() < 1) continue;     // in Earth's shadow
    const mu = Math.abs(dn);
    const L = 0.12 * 2 * mu0 / (mu0 + mu) * (1 - Math.exp(-tau * (1 / mu0 + 1 / mu)));
    E += L / Math.PI * w;
    dir.addScaledVector(d, L * w);
  }
  return { E, dir: dir.lengthSq() > 0 ? dir.normalize() : dir.set(0, 0, 1) };
}
export const FULL_MOON = 0.25 / 110000;      // the full Moon's light relative to sunlight

// ---- the GLSL side: the same profile, plus fine ringlets (faded once they're under a pixel) ----
export const RING_GLSL = /* glsl */ `
float rh1(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float rn1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(rh1(i), rh1(i + 1.0), f); }
float band(float r, float a, float b, float w) { return smoothstep(a - w, a + w, r) * (1.0 - smoothstep(b - w, b + w, r)); }
// crisp ringlets: a value per band of width 1/f, faded out once the bands get under ~1.5 pixels (w: radius per pixel)
float rl(float r, float f, float w) { float k = 1.0 - smoothstep(0.6 / f, 1.6 / f, w); return mix(1.0, 0.45 + 1.1 * rh1(floor(r * f) + f), k); }
// optical depth at radius r (Earth radii); w: how much r changes across a pixel
float ringTau(float r, float w) {
  float e = max(w * 0.6, 0.0008);
  float t = 0.0;
  t += 0.002 * band(r, 1.110, 1.239, e);
  t += 0.1 * band(r, 1.239, 1.527, e);
  t += 1.0 * band(r, 1.527, 1.640, e);
  t += 3.0 * band(r, 1.640, 1.850, e);
  t += 2.0 * band(r, 1.850, 1.951, e);
  t += 0.12 * band(r, 1.951, 2.027, e);
  t += 0.55 * band(r, 2.027, 2.211, e);
  t += 0.55 * band(r, 2.217, 2.265, e);
  // the C ring's plateaus (bright narrow bands), Cassini-division ringlets
  for (int i = 0; i < 5; i++) { float c = 1.30 + 0.045 * float(i) + 0.012 * rh1(float(i)); t += 0.3 * band(r, c, c + 0.006 + 0.006 * rh1(float(i) + 4.0), e); }
  t += 0.25 * band(r, 1.985, 1.992, e);
  // hundreds of ringlets: three sizes
  t *= rl(r, 900.0, w) * rl(r, 240.0, w) * (0.75 + 0.5 * rh1(floor(r * 60.0)));
  return t;
}
// the colour of the ring material (rock and dust): cream in the B ring, grey-tan A ring, darker grey-brown C ring,
// each ringlet a little different
vec3 ringCol(float r, float w) {
  vec3 c = vec3(0.50, 0.46, 0.42);
  c = mix(c, vec3(0.97, 0.89, 0.74), smoothstep(1.50, 1.56, r) * (1.0 - smoothstep(1.93, 1.97, r)));
  c = mix(c, vec3(0.80, 0.77, 0.72), smoothstep(2.0, 2.05, r));
  float k = 1.0 - smoothstep(0.6 / 240.0, 1.6 / 240.0, w);
  float v = rh1(floor(r * 240.0) + 7.0);
  c *= mix(1.0, 0.86 + 0.28 * v, k);
  c = mix(c, c * vec3(1.05, 0.97, 0.88), k * step(0.7, rh1(floor(r * 240.0) + 3.0)));
  return c * (0.9 + 0.2 * rn1(r * 40.0));
}
`;
