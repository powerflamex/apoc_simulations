// The sky over the seafront on a clear morning (the low Sun behind you, in the east; you look west over the sea), and Mars in
// it at its true size and place: a ball of radius 3,389.5 km whose centre is uMarsC (km, you at the origin, the same frame as
// the world: y up, -z down the avenue), traced per pixel, lit by the Sun, seen through the air (low down it is dimmer and
// redder, with the sky's light over it). Its face (lat/lon in its own frame, uMarsRot): the bright dusty plains, the dark ones
// at their real places (Acidalia, Erythraeum, Aurorae, Solis "the eye", Meridiani, Syrtis), the north cap, the four Tharsis
// volcanoes and Olympus Mons as raised domes with calderas, Valles Marineris (a canyon 4,000 km long, 7 km deep, its walls
// shaded by the Sun) and the Argyre basin, and craters at every scale down to what one pixel covers (one crater per cell,
// each layer on its own rotated grid). After the touch: the zone where the planets meet glows white-hot on Mars's lower face
// (uHotA: how far round from the first touch, radians on Mars), cracks open round it, and a band of fire rises over the sea's
// horizon (uBand: its top in degrees) and lights Mars's underside from below.
import * as THREE from 'three';

const vert = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const frag = /* glsl */ `
precision highp float;
varying vec3 vDir;
uniform vec3 uSun; uniform float uT; uniform float uPx; uniform float uLapse;
uniform vec3 uMarsC; uniform float uMarsR; uniform mat3 uMarsRot; uniform float uSpin; uniform float uMarsI;
uniform vec3 uTouch; uniform float uHotA; uniform float uHotI; uniform float uBand; uniform float uBandI; uniform float uFlash;
uniform float uRed; uniform float uSmoke; uniform vec3 uSunCol;
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float n3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
// fbm with as many octaves as the pixel can show (fp: the pixel's footprint in the same units as p)
float fbmA(vec3 p, float fp) { float a = 0.5, s = 0.0, f = 1.0;
  for (int i = 0; i < 9; i++) { float k = 1.0 - smoothstep(0.25, 0.6, fp * f); if (k <= 0.0) break; s += a * (n3(p * f + float(i) * 1.7) - 0.5) * k; f *= 2.07; a *= 0.52; }
  return s; }
const float PI = 3.14159265;
vec3 sph(float latD, float lonD) { float la = radians(latD), lo = radians(lonD); return vec3(cos(la) * cos(lo), sin(la), cos(la) * sin(lo)); }
// ---- fire colour: soot, deep red, orange, yellow, white ----
vec3 ramp(float T) {
  vec3 c = mix(vec3(0.03, 0.02, 0.018), vec3(0.6, 0.08, 0.01), smoothstep(0.08, 0.34, T));
  c = mix(c, vec3(2.2, 0.6, 0.06), smoothstep(0.3, 0.58, T));
  c = mix(c, vec3(3.6, 2.2, 0.6), smoothstep(0.54, 0.8, T));
  return mix(c, vec3(4.6, 4.3, 3.9), smoothstep(0.78, 1.08, T));
}
// a raised dome (volcano): returns its height (0..1) and adds its slope to g (tangent-plane gradient, in the body frame)
float dome(vec3 nb, vec3 c, float r, float cald, inout vec3 g, float k) {
  float d = length(nb - c);
  if (d > r) return 0.0;
  float u = d / r;
  float h = pow(1.0 - u, 1.25);
  float dh = -1.25 * pow(max(1.0 - u, 1e-3), 0.25) / r;       // dh/dd
  // the caldera: a pit at the top
  float cu = d / (r * cald);
  if (cu < 1.0) { h -= 0.25 * (1.0 - cu * cu); dh += 0.5 * cu / (r * cald); }
  vec3 rad = normalize((nb - c) - nb * dot(nb - c, nb) + 1e-6);
  g += rad * dh * k;
  return h;
}
// craters: one per cell of a jittered grid (centre in the middle half of its cell, radius <= 0.19 cell, so only the point's own
// cell can reach it). Returns albedo change; adds the bowl's slope to g. s: cells per radian; fp: pixel footprint (rad)
float craters(vec3 nb, float s, float seed, float fp, inout vec3 g, inout float rimB, vec3 Lt, float dens) {
  float k = 1.0 - smoothstep(0.08, 0.3, fp * s);
  if (k <= 0.0) return 0.0;
  // each layer on its own turned grid (or the craters line up in rows)
  float a1 = seed * 1.37, a2 = seed * 2.11, a3 = seed * 0.73;
  mat3 Rz = mat3(cos(a1), sin(a1), 0.0, -sin(a1), cos(a1), 0.0, 0.0, 0.0, 1.0);
  mat3 Rx = mat3(1.0, 0.0, 0.0, 0.0, cos(a2), sin(a2), 0.0, -sin(a2), cos(a2));
  mat3 Ry = mat3(cos(a3), 0.0, -sin(a3), 0.0, 1.0, 0.0, sin(a3), 0.0, cos(a3));
  mat3 Rm = Rz * Rx * Ry;
  nb = Rm * nb; Lt = Rm * Lt;
  vec3 p = nb * s + seed * 17.13;
  vec3 i = floor(p);
  vec3 r3 = h33(i + seed);
  if (r3.x > dens) return 0.0;
  vec3 c = i + 0.25 + 0.5 * h33(i * 1.31 + 7.0 + seed);
  // the crater sits where the sphere passes nearest its centre
  vec3 cc = normalize(c - seed * 17.13) * s + seed * 17.13;
  float R = 0.05 + 0.14 * r3.y * r3.y * r3.y;
  vec3 dv = p - cc; float d = length(dv) / R;
  if (d > 1.4) return 0.0;
  vec3 rad = dv / max(length(dv), 1e-5);
  float side = dot(rad, Lt);                                        // + : this part of the rim faces the light
  float fresh = step(0.7, r3.z), old = 1.0 - step(0.3, r3.z);
  float dh, alb;
  if (d < 1.0) { dh = 1.4 * d; alb = -0.2 * (1.0 - d * d) * (1.0 - 0.6 * old) - 0.3 * side * smoothstep(0.2, 0.9, d) * (1.0 - 0.5 * old); }
  else { dh = -1.6 * (1.0 - smoothstep(1.0, 1.4, d)); alb = (0.12 + 0.3 * side) * (1.0 - smoothstep(1.0, 1.4, d)) * (1.0 - 0.6 * old) + 0.08 * fresh * (1.0 - smoothstep(1.0, 1.4, d)); }
  g += transpose(Rm) * (rad * dh * k * (0.55 + 0.4 * fresh) * 0.35);
  rimB += alb * k * (0.7 + 0.6 * fresh);
  return alb * k;
}

// distance (radians, ~) from nb to the canyon's centre line, and how wide it is there; the side of the line (for the walls)
vec3 canyon(vec3 nb) {
  // Noctis Labyrinthus -> Ius -> Melas / Candor -> Coprates -> Capri / Eos
  vec3 P[7];
  P[0] = sph(-6.5, 257.0); P[1] = sph(-7.2, 270.0); P[2] = sph(-8.8, 283.0); P[3] = sph(-10.5, 291.5); P[4] = sph(-13.2, 301.0); P[5] = sph(-12.4, 312.0); P[6] = sph(-10.0, 322.0);
  float W[7]; W[0] = 0.02; W[1] = 0.03; W[2] = 0.07; W[3] = 0.058; W[4] = 0.04; W[5] = 0.05; W[6] = 0.034;
  float best = 9.0, bw = 0.0, bs = 0.0;
  for (int i = 0; i < 6; i++) {
    vec3 a = P[i], b = P[i + 1], ab = b - a;
    float u = clamp(dot(nb - a, ab) / dot(ab, ab), 0.0, 1.0);
    vec3 q = a + ab * u;
    float d = length(nb - q);
    if (d < best) { best = d; bw = mix(W[i], W[i + 1], u); bs = sign(dot(cross(ab, q), nb - q)); }
  }
  return vec3(best, bw, bs);
}

void main() {
  vec3 v = normalize(vDir);
  float h = v.y, hh = clamp(h, 0.0, 1.0);
  float az = degrees(atan(v.x, -v.z)), el = degrees(asin(clamp(v.y, -1.0, 1.0)));
  // ---------- the morning sky (looking away from the Sun: deep blue up high, pale and a little pink low down) ----------
  vec3 zen = vec3(0.075, 0.2, 0.55), hor = vec3(0.68, 0.7, 0.82);
  vec3 c = mix(hor, zen, pow(smoothstep(0.0, 0.8, hh), 0.55));
  c = mix(c, vec3(0.86, 0.68, 0.7), 0.35 * exp(-max(el, 0.0) / 6.0) * smoothstep(0.0, 0.6, -v.z));     // the pink band opposite the Sun
  float sd = max(dot(v, uSun), 0.0);
  c += vec3(1.0, 0.7, 0.4) * (pow(sd, 8.0) * 0.35 + pow(sd, 400.0) * 3.0);
  vec3 skyC = c;
  // ---------- Mars ----------
  float tc = dot(uMarsC, v);
  vec3 cl = v * tc - uMarsC;
  float miss = length(cl);
  float aw = uPx * max(tc, 1.0) * 1.2;
  float cov = (tc > 0.0) ? 1.0 - smoothstep(uMarsR - aw, uMarsR + aw, miss) : 0.0;
  // the band of fire on the horizon (after the touch): its top, ragged and boiling
  float bandTop = uBand * (0.82 + 0.3 * fbm(vec3(az * 0.06, uT * 0.4, 1.0)) + 0.12 * (n3(vec3(az * 0.4, uT * 1.3, 4.0)) - 0.5));
  if (cov > 0.0) {
    float hit = tc - sqrt(max(uMarsR * uMarsR - min(miss, uMarsR) * min(miss, uMarsR), 0.0));
    vec3 p = v * hit;
    vec3 N = (p - uMarsC) / uMarsR;
    vec3 nb = uMarsRot * N;
    // its spin (it turns 7 degrees in the last half hour)
    { float cs = cos(uSpin), sn = sin(uSpin); nb = vec3(cs * nb.x - sn * nb.z, nb.y, sn * nb.x + cs * nb.z); }
    float mu = max(dot(N, -v), 0.0);
    float fp = uPx * hit / max(mu, 0.08) / uMarsR;                 // how much of Mars (radians) one pixel covers
    vec3 g = vec3(0.0);
    float rimB = 0.0;
    // the Sun's direction in Mars's own frame (for the art-directed relief: the Sun is behind you, so true shading is flat)
    vec3 Lb = uMarsRot * uSun;
    { float cs = cos(uSpin), sn = sin(uSpin); Lb = vec3(cs * Lb.x - sn * Lb.z, Lb.y, sn * Lb.x + cs * Lb.z); }
    vec3 Lt = normalize(Lb - nb * dot(Lb, nb) + vec3(0.0, 0.35, 0.0) - nb * dot(vec3(0.0, 0.35, 0.0), nb) + 1e-4);
    // --- the big plains: bright rust-orange dust; the dark plains at their places, with ragged edges ---
    vec3 wq = nb * 2.6;
    vec3 nw = normalize(nb + 0.16 * vec3(fbm(wq + 11.0) - 0.5, fbm(wq + 21.0) - 0.5, fbm(wq + 31.0) - 0.5));
    float dark = 0.0;
    dark = max(dark, 1.0 * smoothstep(0.5, 0.14, length(nw - sph(47.0, 330.0))));            // Acidalia
    dark = max(dark, 0.95 * smoothstep(0.44, 0.12, length(nw - sph(-24.0, 322.0))));         // Erythraeum
    dark = max(dark, 0.85 * smoothstep(0.24, 0.05, length(nw - sph(-14.0, 309.0))));         // Aurorae Sinus
    dark = max(dark, 0.9 * smoothstep(0.15, 0.03, length(nw - sph(-26.0, 272.0))));          // Solis Lacus, "the eye"
    dark = max(dark, 0.8 * smoothstep(0.3, 0.08, length(nw - sph(-3.0, 357.0))));            // Meridiani
    dark = max(dark, 1.0 * smoothstep(0.38, 0.1, length(nw - sph(9.0, 70.0))));              // Syrtis Major
    dark = max(dark, 0.9 * smoothstep(0.46, 0.12, length(nw - sph(-30.0, 205.0))));          // Sirenum
    dark = max(dark, 0.85 * smoothstep(0.44, 0.1, length(nw - sph(-22.0, 150.0))));          // Cimmerium
    dark = max(dark, 0.6 * smoothstep(0.3, 0.06, length(nw - sph(-45.0, 290.0))));           // the dusky south (Bosporos)
    dark += 0.3 * smoothstep(0.55, 0.78, fbm(nb * 5.0 + 2.0));                                 // scattered dusky patches
    dark *= 0.6 + 0.8 * smoothstep(0.25, 0.75, fbm(nb * 11.0 + 5.0));
    float m1 = fbm(nb * 7.0 + 13.0), m2 = fbm(nb * 19.0 + 3.0);
    vec3 alb = mix(vec3(0.9, 0.32, 0.1), vec3(0.7, 0.27, 0.1), smoothstep(0.35, 0.7, m1));
    alb = mix(alb, vec3(0.98, 0.5, 0.22), 0.35 * smoothstep(0.55, 0.8, m2));
    alb = mix(alb, vec3(0.24, 0.11, 0.065), clamp(dark, 0.0, 1.0));
    float tharsis = smoothstep(0.75, 0.2, length(nb - sph(3.0, 248.0)));
    alb = mix(alb, vec3(0.95, 0.42, 0.16), 0.3 * tharsis);
    alb *= 0.88 + 0.22 * (fbm(nb * 45.0) - 0.5) + 0.5 * fbmA(nb * 120.0, fp * 120.0);
    // --- Argyre: a light basin ringed by broken mountains ---
    {
      float d = length(nb - sph(-49.7, 316.0)) / 0.27;
      float ring = exp(-pow((d - 1.0) / 0.12, 2.0)) * (0.6 + 0.6 * fbm(nb * 40.0));
      alb = mix(alb, vec3(0.82, 0.5, 0.3), 0.45 * smoothstep(0.95, 0.5, d));
      alb *= 1.0 - 0.25 * ring + 0.25 * ring * dot(normalize(nb - sph(-49.7, 316.0) + 1e-5), Lt) * sign(1.0 - d);
    }
    // --- the polar caps ---
    float lat = asin(clamp(nb.y, -1.0, 1.0));
    float capN = smoothstep(radians(76.0), radians(82.0), lat + 0.04 * (fbm(nb * 18.0) - 0.5));
    float capS = smoothstep(radians(-82.0), radians(-86.0), lat + 0.03 * (fbm(nb * 18.0 + 9.0) - 0.5));
    // --- the volcanoes: Olympus Mons and the three Tharsis Montes, and Alba's low dome (lit on the Sun's side) ---
    {
      vec3 gv = vec3(0.0);
      float vol = 0.0;
      vol += dome(nb, sph(18.65, 226.2), 0.088, 0.14, gv, 0.018);
      vol += dome(nb, sph(11.8, 255.5), 0.056, 0.22, gv, 0.012);
      vol += dome(nb, sph(1.5, 247.0), 0.055, 0.22, gv, 0.012);
      vol += dome(nb, sph(-8.35, 239.0), 0.065, 0.24, gv, 0.012);
      dome(nb, sph(40.0, 250.0), 0.2, 0.05, gv, 0.004);
      // Olympus Mons's cliff all round its foot (6 km high)
      { float d = length(nb - sph(18.65, 226.2)) / 0.088; float sc = exp(-pow((d - 1.0) / 0.035, 2.0)); gv += normalize(nb - sph(18.65, 226.2) + 1e-5) * (-sc * 0.6); }
      g += gv;
      alb = mix(alb, vec3(0.95, 0.52, 0.28), 0.3 * clamp(vol, 0.0, 1.0));
      alb *= 1.0 - 9.0 * dot(gv, Lt);
    }
    // --- Valles Marineris (and the parallel chasms north of its middle) ---
    {
      vec3 cy = canyon(nb);
      float wid = cy.y * (0.75 + 0.5 * fbm(nb * 60.0) + 0.3 * fbmA(nb * 260.0, fp * 260.0));
      float u = cy.x / wid;
      // Ophir / Candor: a second chasm alongside
      {
        vec3 a2 = sph(-4.2, 276.0), b2 = sph(-5.8, 293.0), ab2 = b2 - a2;
        float uu = clamp(dot(nb - a2, ab2) / dot(ab2, ab2), 0.0, 1.0);
        float d2 = length(nb - a2 - ab2 * uu) / (0.026 * (0.6 + 0.8 * sin(uu * 3.14159)) * (0.75 + 0.5 * fbm(nb * 70.0)));
        if (d2 < u) { u = d2; cy.z = sign(dot(cross(ab2, a2 + ab2 * uu), nb - a2 - ab2 * uu)); }
      }
      if (u < 1.8) {
        float floorK = smoothstep(0.62, 0.38, u);
        float wall = smoothstep(1.02, 0.85, u) * (1.0 - floorK);
        float layers = 0.8 + 0.2 * sin(u * 70.0 + fbm(nb * 300.0) * 6.0);
        vec3 a = sph(-9.0, 280.0), b = sph(-12.0, 305.0);
        vec3 across = normalize(cross(b - a, nb));
        float lit = dot(across * cy.z, Lt);                      // > 0: this wall faces the light
        vec3 wc = vec3(0.55, 0.23, 0.1) * layers * (0.55 + 0.9 * clamp(0.5 - 0.8 * lit, 0.0, 1.0));
        alb = mix(alb, wc, wall);
        alb = mix(alb, vec3(0.34, 0.14, 0.07) * (0.75 + 0.5 * fbm(nb * 150.0)), floorK);
        // a bright lip along the rim on the lit side, a dark one on the other
        float lip = smoothstep(1.35, 1.02, u) * (1.0 - smoothstep(1.02, 0.95, u));
        alb *= 1.0 + 0.35 * lip * clamp(-lit * 2.0, -1.0, 1.0);
        float slope = (smoothstep(1.02, 0.55, u) - smoothstep(0.6, 0.3, u)) * 7.0;
        g += across * cy.z * slope * 0.07;
      }
    }
    // --- craters at every scale (their rims lit on the Sun's side, their bowls on the other) ---
    float cr = 0.0;
    cr += craters(nb, 9.0, 0.37, fp, g, rimB, Lt, 0.32);
    cr += craters(nb, 26.0, 1.71, fp, g, rimB, Lt, 0.4);
    cr += craters(nb, 71.0, 2.93, fp, g, rimB, Lt, 0.5);
    cr += craters(nb, 190.0, 4.17, fp, g, rimB, Lt, 0.5);
    cr += craters(nb, 520.0, 5.53, fp, g, rimB, Lt, 0.55);
    cr += craters(nb, 1450.0, 6.91, fp, g, rimB, Lt, 0.55);
    cr += craters(nb, 4000.0, 8.29, fp, g, rimB, Lt, 0.55);
    cr += craters(nb, 11000.0, 9.71, fp, g, rimB, Lt, 0.55);
    cr += craters(nb, 30000.0, 11.3, fp, g, rimB, Lt, 0.55);
    alb *= max(1.0 + rimB, 0.25);
    alb = mix(alb, vec3(0.82, 0.78, 0.74), max(capN, capS));
    // --- the shading normal (body frame -> world) ---
    vec3 nbS = normalize(nb - (g - nb * dot(g, nb)));
    { float cs = cos(-uSpin), sn = sin(-uSpin); nbS = vec3(cs * nbS.x - sn * nbS.z, nbS.y, sn * nbS.x + cs * nbS.z); }
    vec3 NS = normalize(transpose(uMarsRot) * nbS);
    // light: a dusty surface (half Lambert, half Lommel-Seeliger: flat near full, not darkened at the limb)
    float m0 = dot(NS, uSun), m0g = dot(N, uSun);
    float lam = max(m0, 0.0), ls = max(m0, 0.0) / (max(m0, 0.0) + max(mu, 0.05)) * 2.0;
    float lit = mix(lam, ls, 0.45) * smoothstep(-0.06, 0.08, m0g);
    vec3 mc = alb * uSunCol * lit * 1.55 * uMarsI;
    // a whisper of earthshine on the night side
    mc += alb * vec3(0.05, 0.06, 0.08) * 0.25;
    // its thin air at the limb: a pale haze
    mc += vec3(0.7, 0.55, 0.45) * 0.12 * pow(1.0 - mu, 6.0) * smoothstep(-0.1, 0.2, m0g);
    // --- after the touch: the zone where the planets meet, white-hot, and cracks round it; the fire's light from below ---
    if (uHotI > 0.0) {
      // how high this bit of Mars is over the Earth's surface (km): where it is about to touch, the jets of white-hot rock
      // vapour between the two planets blast it; cracks run through it a little further off
      float hE = length(p + vec3(0.0, 6371.0, 0.0)) - 6371.0;
      float core = exp(-max(hE, 0.0) / 18.0);
      float crackZone = exp(-max(hE, 0.0) / 90.0);
      vec3 cp = nb * 160.0;
      float cn = abs(fbm(cp) - 0.5) + 0.5 * abs(fbm(cp * 2.7 + 4.0) - 0.5);
      float crack = (1.0 - smoothstep(0.02, 0.06 + fp * 100.0, cn)) * crackZone;
      float T = 0.55 * core + 0.35 * crack + 0.2 * core * fbm(nb * 90.0 + uT);
      mc = mix(mc, ramp(min(T + 0.2 * core, 0.9)) * 0.55, clamp(core + crack * 0.8, 0.0, 1.0) * uHotI);
      mc += vec3(0.8, 0.25, 0.05) * crackZone * 0.12 * uHotI;
    }
    if (uBandI > 0.0) {
      // lit from the band of fire low ahead: strongest just above it
      vec3 Ld = normalize(vec3(0.0, -0.25, -1.0));
      float k = max(dot(NS, -Ld) * 0.5 + 0.5, 0.0);
      float near = exp(-max(el - bandTop, 0.0) / (4.0 + 0.3 * uBand));
      mc += alb * vec3(1.0, 0.34, 0.08) * uBandI * k * (0.15 + 0.75 * near);
    }
    // --- seen through the air: dimmer and redder low down, with the sky's own light laid over it ---
    float am = 1.0 / (max(sin(radians(max(el, 0.0))), 0.0) + 0.12);
    vec3 tr = exp(-vec3(0.03, 0.045, 0.08) * am);
    mc = mc * tr + skyC * (1.0 - tr) * 0.3 * (1.0 - 0.6 * uBandI);
    c = mix(c, mc, cov);
  }
  // ---------- the flash of the touch, the band of fire on the horizon ----------
  if (uFlash > 0.0) {
    float f = exp(-max(el, 0.0) / 6.0) * smoothstep(-2.0, 0.5, el);
    c += vec3(1.0, 0.92, 0.8) * uFlash * (2.2 * f + 0.3);
  }
  if (uBand > 0.0) {
    float y = el / max(bandTop, 0.01);
    if (y < 1.0) {
      // the fire boiling up out of the seam: white-hot at its foot, orange and red higher, dark smoke curling at its top
      vec3 q = vec3(az * 0.1, el * 0.16 - uT * 1.4, uT * 0.3);
      float n = fbm(q) * 0.6 + fbm(q * 2.6 + 3.0) * 0.4;
      // yellow-white at its foot, orange and red higher, black smoke boiling off its top
      float T = 0.92 - 0.5 * y + 0.4 * (n - 0.5);
      vec3 fc = ramp(clamp(T, 0.0, 0.95)) * 0.5;
      fc = mix(fc, vec3(0.08, 0.04, 0.03), smoothstep(0.78, 1.0, y + 0.3 * (n - 0.5)) * 0.55 * smoothstep(0.35, 0.65, n));
      float a = smoothstep(1.0, 0.9 - 0.15 * n, y);
      c = mix(c, fc, a * clamp(uBand / 1.5, 0.0, 1.0));
    }
    // its glow just above it
    c += vec3(1.2, 0.42, 0.1) * 0.12 * exp(-max(el - bandTop, 0.0) / 5.0) * clamp(uBand / 3.0, 0.0, 1.0);
  }
  // ---------- smoke and the fires' red ----------
  if (uRed > 0.0) {
    float n = fbm(vec3(v.xz / (abs(h) + 0.25) * 2.0, uT * 0.05));
    c = mix(c, c * vec3(1.15, 0.72, 0.5) + vec3(0.06, 0.015, 0.0), uRed * (0.6 + 0.4 * n));
  }
  if (uSmoke > 0.0) {
    float n = fbm(vec3(az * 0.05 + uT * 0.05, el * 0.12, 7.0));
    c = mix(c, vec3(0.12, 0.08, 0.06), uSmoke * smoothstep(0.45, 0.75, n) * exp(-max(el, 0.0) / 12.0));
  }
  // below the horizon (the sea and the land cover it)
  c = mix(c, hor * 0.6, smoothstep(0.0, -0.05, h) * (1.0 - cov));
  gl_FragColor = vec4(clamp(c, 0.0, 40.0), 1.0);
}`;

export function makeSky() {
  const uniforms = {
    uSun: { value: new THREE.Vector3(0, 0.3, 0.95).normalize() }, uT: { value: 0 }, uPx: { value: 0.0006 }, uLapse: { value: 0 },
    uSunCol: { value: new THREE.Color(1, 0.9, 0.75) },
    uMarsC: { value: new THREE.Vector3(0, 7000, -30000) }, uMarsR: { value: 3389.5 }, uMarsRot: { value: new THREE.Matrix3() }, uSpin: { value: 0 }, uMarsI: { value: 1 },
    uTouch: { value: new THREE.Vector3(0, -1, 0) }, uHotA: { value: 0 }, uHotI: { value: 0 }, uBand: { value: 0 }, uBandI: { value: 0 }, uFlash: { value: 0 },
    uRed: { value: 0 }, uSmoke: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

// Mars's own frame: at video time ~20 s the point it shows you (its sub-observer point) is (lat -6, lon 268 E: Valles Marineris
// and the Tharsis volcanoes across the middle of its face), north tilted 18 degrees to the left. obsWorld: the unit vector from Mars's centre to you then.
export function marsFrame(obsWorld) {
  const sph = (la, lo) => new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
  const D = Math.PI / 180;
  const bObs = sph(-6 * D, 268 * D);
  const wObs = obsWorld.clone().normalize();
  const wUp0 = new THREE.Vector3(0, 1, 0).applyAxisAngle(wObs, 18 * D);
  const wUp = wUp0.sub(wObs.clone().multiplyScalar(wUp0.dot(wObs))).normalize();
  const bUp0 = new THREE.Vector3(0, 1, 0);
  const bUp = bUp0.sub(bObs.clone().multiplyScalar(bUp0.dot(bObs))).normalize();
  const Fw = new THREE.Matrix3().set(...[wObs, wUp, new THREE.Vector3().crossVectors(wObs, wUp)].flatMap((a) => [a.x, a.y, a.z]));   // rows
  const Fb = new THREE.Matrix3().set(...[bObs, bUp, new THREE.Vector3().crossVectors(bObs, bUp)].flatMap((a) => [a.x, a.y, a.z]));
  // M * w = b: M = Fb^T * Fw (Fw, Fb have the frames as rows)
  return Fb.clone().transpose().multiply(Fw);
}
