// The Jupiter face GLSL, copied from week 10/jupiter-hits/src/sky.js (lines 29-140): hashes, noise, the swirl field, jupAlb().
export const JUP_GLSL = /* glsl */ `
uniform float uT;
uvec2 pcg2(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
float hi2(vec2 c, int sd) { ivec2 i = ivec2(floor(c)) + ivec2(sd * 7919, sd * 104729); return float(pcg2(uvec2(i)).x) / 4294967295.0; }
float vn(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hi2(i, sd), hi2(i + vec2(1, 0), sd), u.x), mix(hi2(i + vec2(0, 1), sd), hi2(i + vec2(1, 1), sd), u.x), u.y); }
vec3 vnd(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = hi2(i, sd), b = hi2(i + vec2(1, 0), sd), c = hi2(i + vec2(0, 1), sd), d = hi2(i + vec2(1, 1), sd);
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
mat2 rot2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
// isotropic fbm, each octave turned so nothing lines up (for the fire)
float fbmF(vec2 p, int sd) { float s = 0.0, a = 0.5, w = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(rot2(float(i) * 1.7 + 0.4) * p + float(i) * 7.1, sd + i); w += a; p *= 2.03; a *= 0.5; } return s / w; }
float band(float L, float a, float b, float e) { return smoothstep(a - e, a + e, L) * (1.0 - smoothstep(b - e, b + e, L)); }
// smooth anisotropic fbm (stretched east-west), octaves fading out under the pixel footprint fp (same units as p)
float fbmA(vec2 p, float sc, float fp, int sd) {
  float s = 0.0, a = 0.5, w = 0.0;
  for (int i = 0; i < 5; i++) {
    float k = 1.0 - smoothstep(0.3, 0.8, fp / sc);
    if (k <= 0.0) break;
    s += a * k * (vn(p / sc * vec2(0.3, 1.0) + float(i) * 17.3, sd + i) - 0.5);
    w += a * k; sc *= 0.5; a *= 0.55;
  }
  return 0.5 + s / max(w, 0.3) * min(w / 0.5, 1.0);
}
// the swirling cloud field: each octave warps the coordinates for the next (streaks curl into eddies), stretched east-west at
// the big scales, rounder small down. Returns (value 0..1, bright puffs 0..1); stops where a pixel covers the octave
vec2 jfield(vec2 Q, float fp, float turb) {
  vec2 P = Q;
  float S = 7000.0, acc = 0.0, amp = 0.5, wsum = 0.0, puff = 0.0;
  for (int i = 0; i < 15; i++) {
    float k = 1.0 - smoothstep(0.35, 0.9, fp / S);
    if (k <= 0.0) break;
    float an = mix(0.25, 0.8, smoothstep(2000.0, 20.0, S));            // east-west stretch at the big scales
    vec2 sP = P / S * vec2(an, 1.0);
    vec2 wv = vec2(vn(sP + vec2(3.1, 1.7) * float(i), 100 + i), vn(sP + vec2(7.7, 5.3) * float(i) + 50.0, 120 + i)) - 0.5;
    P += wv * S * (0.7 + 0.6 * turb) * k;
    float n = vn(P / S * vec2(an * 0.6, 1.0), 140 + i);
    acc += amp * k * (n - 0.5);
    // white convective puffs at the middle scales
    puff = max(puff, k * smoothstep(0.7, 0.86, vn(P / S * 1.3 + 9.0, 160 + i)) * smoothstep(9000.0, 400.0, S) * smoothstep(1.0, 30.0, S));
    wsum += amp * k; S *= 0.5; amp *= 0.62;
  }
  return vec2(0.5 + acc / max(wsum, 0.25) * min(wsum / 0.5, 1.0), puff);
}

// ---- Jupiter's face: albedo (linear) at planetographic latitude lat, surface longitude lon (degrees); Q: km on its surface ----
vec3 jupAlb(float lat, float lon, vec2 Q, float fp, float lo) {
  // the bands' edges wave and curl
  vec2 F = jfield(Q, max(fp, lo * 900.0), 0.5);
  float wob = (fbmA(Q, 26000.0, fp, 1) - 0.5) * 2.6 + (F.x - 0.5) * 1.6;
  float L = lat + wob;
  vec3 zone = vec3(0.86, 0.78, 0.62), ez = vec3(0.88, 0.64, 0.4), belt = vec3(0.4, 0.21, 0.1), beltD = vec3(0.22, 0.1, 0.05), pole = vec3(0.4, 0.38, 0.4);
  float b = band(L, 7.0, 18.0, 1.0) + 0.95 * band(L, -19.5, -7.5, 1.0) + 0.75 * band(L, 24.0, 30.5, 0.9) + 0.7 * band(L, -33.0, -27.0, 0.9)
    + 0.45 * band(L, 35.0, 39.5, 0.9) + 0.45 * band(L, -44.0, -39.5, 0.9) + 0.3 * band(L, 44.0, 52.0, 1.5) + 0.3 * band(L, -53.0, -47.0, 1.5);
  b = clamp(b, 0.0, 1.0);
  // the belts churn (dark knots, pale rifts); the zones are calmer
  vec2 T = jfield(Q * vec2(1.0, 1.0) + vec2(1300.0, 0.0), max(fp, lo * 900.0), b);
  // up close the field's averaging flattens it: stretch its contrast as a pixel shrinks below ~60 km
  { float ck = 1.0 + 1.6 * smoothstep(70.0, 12.0, fp) * (1.0 - lo); F.x = clamp((F.x - 0.5) * ck + 0.5, 0.0, 1.0); T.x = clamp((T.x - 0.5) * ck + 0.5, 0.0, 1.0); }
  float st = mix(T.x, F.x, 0.4);
  vec3 c = mix(mix(zone, ez, smoothstep(9.0, 3.0, abs(L)) * 0.75), mix(belt, beltD, smoothstep(0.45, 0.72, st)), b);
  c *= mix(0.82 + 0.36 * st, 0.75 + 0.55 * st, b);
  // dark eddies and orange haze patches in the zones too
  c = mix(c, vec3(0.62, 0.4, 0.24), smoothstep(0.32, 0.18, st) * (1.0 - b) * 0.55);
  c = mix(c, zone * 1.04, smoothstep(0.7, 0.86, st) * b * 0.45);
  c = mix(c, vec3(0.96, 0.93, 0.86), max(T.y, F.y) * 0.6);
  // the equatorial zone (orange-tan in recent years): dark blue-grey hot spots and white plumes, strong enough to read when it fills the sky
  {
    float ezk = smoothstep(7.5, 4.0, abs(L));
    float hs = smoothstep(0.74, 0.86, T.x) * smoothstep(0.45, 0.65, F.x);
    float pl = smoothstep(0.3, 0.16, T.x);
    c = mix(c, vec3(0.8, 0.5, 0.26), ezk * smoothstep(0.4, 0.6, F.x) * 0.45);
    c = mix(c, vec3(0.3, 0.3, 0.36), ezk * hs * 0.6);
    c = mix(c, vec3(0.97, 0.94, 0.88), ezk * pl * 0.7);
  }
  // festoons: dark blue-grey plumes trailing off the north belt's south edge into the equatorial zone
  {
    float fx = (lon + L * 2.4) / 11.0;
    float fe = band(L, 3.0, 7.5, 1.0) * smoothstep(0.65, 0.9, 1.0 - abs(fract(fx) - 0.5) * 2.0) * smoothstep(0.4, 0.65, F.x);
    c = mix(c, vec3(0.4, 0.42, 0.48), fe * 0.5);
  }
  // the poles: dull, mottled, bluish grey
  c = mix(c, pole * (0.8 + 0.4 * F.x), smoothstep(50.0, 66.0, abs(L)));
  // white ovals in the far south belt, Oval BA (reddish) in the south temperate belt, brown barges in the north belt
  {
    float ox = lon / 9.0, oi = floor(ox);
    vec2 g = vec2((fract(ox) - 0.5) * 9.0 * 0.75 / 1.6, (lat + 41.5) / 1.2);
    c = mix(c, vec3(0.95, 0.92, 0.86), (1.0 - smoothstep(0.7, 1.0, length(g))) * step(0.35, hi2(vec2(oi, 3.0), 9)) * 0.85);
    vec2 g2 = vec2((lon - 48.0) * 0.84 / 4.6, (lat + 33.0) / 3.0);
    float ba = 1.0 - smoothstep(0.75, 1.05, length(g2));
    c = mix(c, mix(vec3(0.95, 0.9, 0.84), vec3(0.75, 0.42, 0.3), smoothstep(0.65, 0.2, length(g2))), ba * 0.9);
    vec2 g3 = vec2((fract((lon + 20.0) / 24.0) - 0.5) * 24.0 * 0.97 / 2.8, (lat - 14.5) / 1.2);
    c = mix(c, vec3(0.3, 0.14, 0.09), (1.0 - smoothstep(0.6, 1.0, length(g3))) * step(0.4, hi2(vec2(floor((lon + 20.0) / 24.0), 7.0), 11)) * 0.8);
  }
  // the Great Red Spot (16,000 x 11,000 km) at 22.5 S, in a pale hollow notched into the south belt, its turbulent wake to the west
  {
    vec2 g = vec2(lon / 6.9, (lat + 22.5) / 4.4);
    float r = length(g);
    float wk = smoothstep(0.0, -3.0, g.x) * smoothstep(-14.0, -4.0, g.x) * band(lat, -20.0, -11.0, 1.5);
    c = mix(c, mix(vec3(0.92, 0.86, 0.75), beltD, smoothstep(0.4, 0.68, T.x)), wk * 0.85);
    float hollow = 1.0 - smoothstep(1.15, 1.75, r);
    c = mix(c, zone * vec3(1.03, 1.0, 0.96), hollow * 0.85);
    // inside: spiral streaks (no seam: the point is turned by an angle that grows inward, then sampled)
    vec2 gs = rot2(2.6 * (1.0 - r) + 0.4 * uT * 0.0) * g;
    float sw = vn(gs * vec2(1.5, 5.0) + 3.0, 13) * 0.6 + vn(gs * vec2(3.0, 10.0) + 9.0, 14) * 0.4;
    vec3 spot = mix(vec3(0.72, 0.28, 0.13), vec3(0.55, 0.19, 0.1), sw);
    spot = mix(spot, vec3(0.8, 0.46, 0.3), smoothstep(0.45, 0.0, r) * 0.55);
    spot = mix(spot, vec3(0.6, 0.29, 0.19), smoothstep(0.75, 1.0, r) * 0.5);
    c = mix(c, spot, 1.0 - smoothstep(0.9, 1.04, r));
  }
  return c;
}

`;
