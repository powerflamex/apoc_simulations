// The dusk sky over the bay (the Sun just set behind you, in the west; you look east) and Jupiter in it at its true size and
// place: an oblate ball (71,492 km at the equator, 66,854 km pole to pole) whose centre is uJC (km, you at the origin, y up,
// -z ahead), traced per pixel. Its face is drawn here (no texture): zones and belts at their real latitudes with wavy edges, and
// one swirling cloud field (each octave warps the next, so streaks curl into eddies) from 6,000 km down to ~200 m as it comes
// near; festoons off the north belt, white ovals, the Great Red Spot at 22.5 S in its hollow with its wake. The cloud field is
// in km on its turning surface, measured from the point nearest you (precise to metres at the end).
// Lit by the Sun from behind you (it is high up, still in sunlight), darker toward its limb, reddened through our air near
// the horizon. Our air in front of it: the aurora (uAur), and at the end the shock-heated air under its clouds (burning
// where the gap between its clouds and the ground is under ~170 km: it starts at the horizon ahead and climbs).
// SKY_GLSL is shared with the water and the mud (bay.js) for the reflection (lo = 1: a cheaper face).
import * as THREE from 'three';

export const SKY_UNIFORMS = () => ({
  uSun: { value: new THREE.Vector3(0, -0.07, 1).normalize() }, uSunCol: { value: new THREE.Color(1, 0.92, 0.8) },
  uT: { value: 0 }, uPx: { value: 0.0007 }, uDusk: { value: 0 },
  uJC: { value: new THREE.Vector3(0, 100000, -100000) }, uJA: { value: new THREE.Vector3(0, 0.67, 0.74) }, uJRot: { value: 0 },
  uJI: { value: 1 }, uNearP: { value: new THREE.Vector3() }, uNear: { value: 0 }, uH: { value: 1e5 },
  uAur: { value: 0 }, uFire: { value: 0 }, uMet: { value: 0 }, uLit: { value: new THREE.Vector4(0, 0, -1, 0) }, uRedSky: { value: 0 },
  uBlack: { value: 0 },
});

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun; uniform vec3 uSunCol; uniform float uT; uniform float uPx; uniform float uDusk;
uniform vec3 uJC; uniform vec3 uJA; uniform float uJRot; uniform float uJI; uniform vec3 uNearP; uniform float uNear; uniform float uH;
uniform float uAur; uniform float uFire; uniform float uMet; uniform vec4 uLit; uniform float uRedSky; uniform float uBlack;
const float RJ = 71492.0, RJP = 66854.0, RE = 6371.0;
// integer hashes (no float-hash stripes at large coordinates)
uvec2 pcg2(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
float hi2(vec2 c, int sd) { ivec2 i = ivec2(floor(c)) + ivec2(sd * 7919, sd * 104729); return float(pcg2(uvec2(i)).x) / 4294967295.0; }
float vn(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hi2(i, sd), hi2(i + vec2(1, 0), sd), u.x), mix(hi2(i + vec2(0, 1), sd), hi2(i + vec2(1, 1), sd), u.x), u.y); }
vec3 vnd(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = hi2(i, sd), b = hi2(i + vec2(1, 0), sd), c = hi2(i + vec2(0, 1), sd), d = hi2(i + vec2(1, 1), sd);
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
mat2 rot2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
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
    float hs = smoothstep(0.62, 0.78, T.x) * smoothstep(0.35, 0.6, F.x);
    float pl = smoothstep(0.3, 0.16, T.x);
    c = mix(c, vec3(0.8, 0.5, 0.26), ezk * smoothstep(0.4, 0.6, F.x) * 0.45);
    c = mix(c, vec3(0.28, 0.3, 0.38), ezk * hs * 0.75);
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

// ---- the dusk sky (no Jupiter), toward v ----
vec3 duskSky(vec3 v) {
  float h = v.y, hh = clamp(h, 0.0, 1.0);
  float el = degrees(asin(clamp(h, -1.0, 1.0)));
  float back = clamp(v.z, 0.0, 1.0);                                   // toward the west, where the Sun went down
  float dk = mix(1.0, 0.35, uDusk);                                    // it gets darker through the half hour
  vec3 zen = vec3(0.03, 0.06, 0.18), hor = vec3(0.17, 0.19, 0.33);
  vec3 c = mix(hor, zen, pow(smoothstep(0.0, 0.7, hh), 0.6));
  // looking east: the Earth's shadow (a dark blue band on the horizon) under a pink band (the Belt of Venus)
  float east = clamp(-v.z, 0.0, 1.0);
  c = mix(c, vec3(0.42, 0.27, 0.36), east * exp(-pow((el - 7.0) / 5.0, 2.0)) * 0.7 * (1.0 - uDusk * 0.7));
  c = mix(c, vec3(0.11, 0.13, 0.26), east * smoothstep(5.0, 0.0, el) * 0.6);
  // looking west: the afterglow over where the Sun set
  c += vec3(0.9, 0.42, 0.16) * back * back * exp(-max(el, 0.0) / 7.0) * 0.8 * (1.0 - 0.6 * uDusk);
  return c * dk;
}

// ---- the aurora: curtains between 100 and 280 km up (green low, red and pink at the top), rays along them ----
vec3 aurora(vec3 v) {
  if (uAur <= 0.0 || v.y < 0.01) return vec3(0.0);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 7; i++) {
    float hk = float(i) / 6.0;
    float H = mix(100.0, 280.0, hk * hk);
    float b = v.y * RE, t = -b + sqrt(b * b + 2.0 * RE * H + H * H);
    vec2 P = v.xz * t;                                                  // km
    vec2 w = P + 60.0 * vec2(vn(P / 300.0 + uT * 0.05, 61), vn(P / 300.0 + 7.0 - uT * 0.04, 62));
    float line1 = abs(fract(w.x / 160.0 + 0.25 * sin(w.y / 90.0 + uT * 0.3)) - 0.5);
    float line2 = abs(fract(w.x / 97.0 + 0.4 + 0.3 * sin(w.y / 70.0 - uT * 0.25)) - 0.5);
    float cur = exp(-line1 * line1 / 0.002) + 0.6 * exp(-line2 * line2 / 0.0016);
    float rays = 0.55 + 0.45 * vn(vec2(w.y / 6.0 + uT * 0.6, w.x / 400.0), 63);
    vec3 col = mix(vec3(0.15, 1.0, 0.35), vec3(0.85, 0.2, 0.55), smoothstep(0.35, 0.95, hk));
    col = mix(vec3(0.6, 0.2, 0.9), col, smoothstep(0.0, 0.12, hk));
    acc += col * cur * rays * (1.0 - hk * 0.4);
  }
  return acc * uAur * 0.2;
}

// ---- the burning air's colour (hot: 0..1) ----
vec3 fireCol(float hot) {
  vec3 c = mix(vec3(0.32, 0.04, 0.01), vec3(0.95, 0.3, 0.05), smoothstep(0.05, 0.5, hot));
  c = mix(c, vec3(1.05, 0.62, 0.2), smoothstep(0.5, 0.85, hot));
  return mix(c, vec3(1.15, 0.9, 0.55), smoothstep(0.88, 1.0, hot));
}

// ---- the colour of the sky toward v: Jupiter where it is in front, the dusk sky round it, our air laid over it ----
// hitD: km to Jupiter's clouds along v (1e9 if it misses); burnOut: how much of it is the burning air
vec3 skyCol(vec3 v, float lo, out float hitD, out float burnOut) {
  hitD = 1e9; burnOut = 0.0;
  float el = degrees(asin(clamp(v.y, -1.0, 1.0)));
  vec3 c = duskSky(v);
  // Jupiter: an oblate ball (its axis uJA), traced in a frame where it is round
  vec3 o = -uJC;
  float k = RJ / RJP;
  vec3 o2 = o + uJA * dot(o, uJA) * (k - 1.0), v2 = v + uJA * dot(v, uJA) * (k - 1.0);
  float vv = dot(v2, v2);
  float tc = -dot(o2, v2) / vv;
  vec3 m = o2 + v2 * tc;
  float miss2 = dot(m, m);
  float aw = uPx * max(tc * sqrt(vv), 1.0) * 1.2;
  float cov = tc > 0.0 ? 1.0 - smoothstep(RJ - aw, RJ + aw, sqrt(miss2)) : 0.0;
  float t = tc - sqrt(max(RJ * RJ - min(miss2, RJ * RJ), 0.0) / vv);
  vec3 w = normalize(uJC);
  if (uNear > 0.5) { float vw = dot(v, w); cov = vw > 0.0 ? 1.0 : 0.0; t = uH / max(vw, 1e-4); }
  if (cov > 0.0) {
    hitD = t;
    vec3 p = v * t - uJC;                                               // on its surface, from its centre (km)
    vec3 N = normalize(p + uJA * dot(p, uJA) * (k * k - 1.0));          // the ellipsoid's normal
    if (uNear > 0.5) N = -w;
    // its own frame: latitude from the axis, longitude round it (the point nearest you is lat 0, lon 0 before it turns)
    vec3 E1 = normalize(cross(uJA, w));
    vec3 pr = p + uJA * dot(p, uJA) * (k - 1.0);
    vec3 pn = normalize(pr);
    float latc = asin(clamp(dot(pn, uJA), -1.0, 1.0));
    float lat = degrees(atan(tan(latc) * k * k));                       // planetographic
    float lonV = atan(dot(pn, E1), dot(pn, -w));
    // km on its surface from the point nearest you (precise round it at the end), carried round as it turns
    vec2 Qloc = vec2(lonV * RJ * cos(latc), latc * RJP);
    if (uNear > 0.5) { vec3 Y3 = v * t - uNearP; Qloc = vec2(dot(Y3, E1), dot(Y3, uJA)); }
    vec2 Q = Qloc + vec2(radians(uJRot) * RJ, 0.0);
    float lon = degrees(lonV) + uJRot;
    float mu = max(dot(N, -v), 0.0);
    float fp = uPx * t / max(mu, 0.08);                                 // km per pixel on its face
    vec3 alb = jupAlb(lat, lon, Q, fp, lo);
    // light: the Sun (darker toward the limb), a little light from the Earth below it
    float mu0 = dot(N, uSun);
    float sh = pow(max(mu0, 0.0), 0.85) * pow(max(mu, 0.02), -0.12) * smoothstep(-0.04, 0.08, mu0);
    vec3 jc = alb * uSunCol * sh * 1.3 * uJI;
    jc += alb * vec3(0.12, 0.13, 0.17) * 0.22 * uJI;
    // lightning deep in its clouds (near the end, in the belts low down)
    if (uLit.w > 0.0) { float a = acos(clamp(dot(v, uLit.xyz), -1.0, 1.0)); jc += vec3(0.75, 0.85, 1.0) * uLit.w * (exp(-a * a / 0.00025) * 1.2 + exp(-a * a / 0.003) * 0.3); }
    // through our air: dimmer and redder low down (a moonrise), the sky's light laid over it
    float am = 1.0 / (max(sin(radians(max(el, 0.0))), 0.0) + 0.06);
    vec3 tr = exp(-vec3(0.02, 0.04, 0.085) * am);
    jc = jc * tr + c * (1.0 - tr) * 0.3;
    // the burning air: where its clouds are within ~170 km of the ground, the air between is shock-heated; it streams out from
    // under the deck in tongues (bright) and soot lanes (dark), on the scale of the gap; Jupiter's billows show through, lit red
    if (uFire > 0.0) {
      vec3 hp = v * t + vec3(0.0, RE, 0.0);
      float gap = length(hp) - RE;
      float bn = uFire * smoothstep(170.0, 12.0, gap);
      if (bn > 0.0) {
        vec2 fq = Qloc / max(gap * 0.25, 0.04);
        // (it streams away from the point under Jupiter: the flow runs 'up' the frame toward you)
        vec2 wq = fq + 0.8 * vec2(vn(fq * 0.3 + 11.0, 74), vn(fq * 0.3 + 23.0, 75));
        float t1 = vn(wq * vec2(0.3, 1.0) + vec2(0.0, -uT * 1.2), 71), t2 = vn(wq * vec2(0.9, 2.6) + vec2(3.0, -uT * 2.0), 72), t3 = vn(wq * vec2(2.6, 6.0) + vec2(7.0, -uT * 3.1), 73);
        float tur = t1 * 0.5 + t2 * 0.32 + t3 * 0.18;
        float hot = bn * (0.2 + 1.0 * pow(tur, 1.7));
        vec3 fc = fireCol(clamp(hot, 0.0, 1.0)) * (0.45 + 0.85 * tur);
        vec3 lit = alb * vec3(1.1, 0.42, 0.12) * (0.35 + 0.6 * bn);
        jc = mix(jc, lit, smoothstep(0.0, 0.4, bn) * 0.6);
        jc = mix(jc, fc, smoothstep(0.05, 0.6, bn) * (0.5 + 0.45 * bn) * smoothstep(0.15, 0.45, tur + 0.2 * bn));
        burnOut = bn;
      }
    }
    c = mix(c, jc, cov);
  }
  // the aurora is in our own air, in front of everything up there
  c += aurora(v) * (1.0 - burnOut);
  if (uMet > 0.0) c += vec3(0.5, 0.6, 0.75) * uMet * 0.05 * smoothstep(-0.02, 0.3, v.y);
  c *= 1.0 - uBlack;
  return c;
}
`;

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
${SKY_GLSL}
void main() {
  vec3 v = normalize(vDir);
  float hd, bo;
  vec3 c = skyCol(v, 0.0, hd, bo);
  gl_FragColor = vec4(clamp(c, 0.0, 30.0), 1.0);
}`;

export function makeSky() {
  const uniforms = SKY_UNIFORMS();
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
