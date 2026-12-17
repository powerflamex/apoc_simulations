// The night sky over the stadium and the Moon in it at its true size and place, traced per pixel: a ball 1,737.4 km in radius whose
// centre is uMC (km, you at the origin, y up, -z ahead). Its face is NASA's: the LRO colour mosaic (LROC WAC, NASA/GSFC/ASU, public
// domain, NASA SVS 4720 "CGI Moon Kit", 8k) for the colour and the LOLA heights (16 px per degree) as slopes for the relief, both in
// textures/. It shows us its near side, north up (we are under the Earth-Moon line, 40 degrees round the Earth from the point under
// it). Lit by the Sun 36 degrees below the horizon behind you: on frame 0 it is exactly full (no shadows, as a real full Moon); as it
// comes down the sky toward the horizon the Sun lights it a little from below and long shadows appear along its top edge.
// Below ~2 km a pixel the map runs out and a crater field fades in, so it sharpens as it nears.
// Also here: the stars, the city's glow low down, the Moon's own light in the air round it (the sky turns twilight blue as it grows),
// the cracks (from 0:12; they open into a chasm at 0:15), the rock that lifts off its lower face (0:33), and the white-hot glow on the
// horizon at contact (0:39).
// SKY_GLSL is shared with the big screen (the broadcast close-up of the Moon).
import * as THREE from 'three';

export const SKY_UNIFORMS = (tex) => ({
  uSun: { value: new THREE.Vector3(0, -0.588, 0.809) }, uT: { value: 0 }, uPx: { value: 0.0007 },
  uMC: { value: new THREE.Vector3(0, 10000, -15000) }, uMRot: { value: new THREE.Matrix3() }, uMI: { value: 1 },
  uColorMap: { value: tex.color }, uRelief: { value: tex.relief },
  uCrack: { value: 0 }, uSplit: { value: 0 }, uDust: { value: 0 }, uRubble: { value: 0 }, uTouch: { value: 0 }, uGlow: { value: 0 }, uGlowW: { value: 10 },
  uSkyL: { value: 0 }, uCityGlow: { value: 1 }, uMoonAz: { value: 0 }, uMoonEl: { value: 30 }, uMoonA: { value: 6 }, uFlash: { value: 0 }, uRubT: { value: -1 }, uMoonDrop: { value: 0 }, uDropAt: { value: [0, 0, 0, 0, 0, 0, 0, 0] }, uHit: { value: 0 }, uLineEl: { value: 0.6 },
});

export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun; uniform float uT; uniform float uPx;
uniform vec3 uMC; uniform mat3 uMRot; uniform float uMI;
uniform sampler2D uColorMap; uniform sampler2D uRelief;
uniform float uCrack; uniform float uSplit; uniform float uDust; uniform float uRubble; uniform float uTouch; uniform float uGlow; uniform float uGlowW;
uniform float uSkyL; uniform float uCityGlow; uniform float uMoonAz; uniform float uMoonEl; uniform float uMoonA; uniform float uFlash; uniform float uRubT; uniform float uMoonDrop; uniform float uDropAt[8]; uniform float uHit; uniform float uLineEl;
const float RM = 1737.4, RE = 6371.0, PI = 3.14159265;
// integer hashes (no float-hash stripes at large coordinates)
uvec2 pcg2(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
float hi2(vec2 c, int sd) { ivec2 i = ivec2(floor(c)) + ivec2(sd * 7919, sd * 104729); return float(pcg2(uvec2(i)).x) / 4294967295.0; }
float vn(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hi2(i, sd), hi2(i + vec2(1, 0), sd), u.x), mix(hi2(i + vec2(0, 1), sd), hi2(i + vec2(1, 1), sd), u.x), u.y); }
mat2 rot2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float fbmF(vec2 p, int sd) { float s = 0.0, a = 0.5, w = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(rot2(float(i) * 1.7 + 0.4) * p + float(i) * 7.1, sd + i); w += a; p *= 2.03; a *= 0.5; } return s / w; }

// ---- small craters where the map runs out: Q in km on its surface (a local tangent frame), fp km per pixel.
// Returns (albedo factor, slope east, slope north). One crater per cell, each layer on its own rotated grid.
vec3 craters(vec2 Q, float fp) {
  float alb = 1.0; vec2 sl = vec2(0.0);
  float S = 9.0;
  for (int i = 0; i < 5; i++) {
    float k = smoothstep(4.0, 9.0, S / fp) * (1.0 - smoothstep(400.0, 900.0, S / fp));
    if (k > 0.001) {
      mat2 Rm = rot2(float(i) * 1.37 + 0.6);
      vec2 P = Rm * Q / S;
      vec2 c0 = floor(P);
      for (int j = 0; j < 4; j++) {
        vec2 ci = c0 + vec2(float(j & 1), float(j >> 1)) - 0.5;
        ci = floor(ci + 0.5);
        if (hi2(ci, 50 + i) > 0.55) continue;
        vec2 cc = ci + 0.15 + 0.7 * vec2(hi2(ci, 60 + i), hi2(ci, 70 + i));
        float rr = 0.18 + 0.3 * pow(hi2(ci, 80 + i), 2.0);
        vec2 d = (P - cc) / rr;
        float r = length(d);
        if (r > 1.6) continue;
        // bowl (down to r = 1), raised rim (r ~ 1), apron falling off outside
        float dh = r < 1.0 ? 2.0 * r * 0.55 : -2.2 * (r - 1.0) * exp(-(r - 1.0) * 3.0) * 0.6;
        vec2 g = r > 1e-3 ? d / r * dh : vec2(0.0);
        sl += transpose(Rm) * g * k * 0.32;
        alb *= mix(1.0, (r < 1.0 ? 0.9 + 0.08 * r : 1.0 + 0.12 * exp(-(r - 1.0) * 4.0)), k);
      }
    }
    S *= 0.45;
  }
  return vec3(alb, sl);
}

// ---- the cracks: paths across the near side in (lon, lat) degrees, warped so they wander; returns the signed distance (degrees)
// to the nearest crack and which crack (0 = the main one)
float segD(vec2 p, vec2 a, vec2 b, out float side) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
  vec2 q = pa - ba * h; side = sign(ba.x * pa.y - ba.y * pa.x); return length(q); }
float crackD(vec2 ll, out float side, out float which) {
  vec2 w = ll + 3.0 * vec2(vn(ll * 0.09 + 3.0, 31) - 0.5, vn(ll * 0.09 + 9.0, 32) - 0.5) + 0.8 * vec2(vn(ll * 0.5, 33) - 0.5, vn(ll * 0.5 + 4.0, 34) - 0.5);
  float d = 1e9, sd; side = 1.0; which = 9.0;
  // the main crack: from the upper left limb down across Mare Imbrium and Serenitatis to the lower right
  vec2 P[6]; P[0] = vec2(-75.0, 52.0); P[1] = vec2(-40.0, 38.0); P[2] = vec2(-12.0, 26.0); P[3] = vec2(14.0, 8.0); P[4] = vec2(38.0, -14.0); P[5] = vec2(70.0, -38.0);
  for (int i = 0; i < 5; i++) { float dd = segD(w, P[i], P[i + 1], sd); if (dd < d) { d = dd; side = sd; which = 0.0; } }
  // branches (they open later and less)
  vec2 Q[8]; Q[0] = vec2(-12.0, 26.0); Q[1] = vec2(-28.0, 4.0); Q[2] = vec2(-46.0, -20.0); Q[3] = vec2(-60.0, -46.0);
  Q[4] = vec2(14.0, 8.0); Q[5] = vec2(30.0, 30.0); Q[6] = vec2(46.0, 48.0); Q[7] = vec2(60.0, 66.0);
  for (int i = 0; i < 3; i++) { float dd = segD(w, Q[i], Q[i + 1], sd) * 1.6; if (dd < d) { d = dd; side = sd; which = 1.0; } }
  for (int i = 4; i < 7; i++) { float dd = segD(w, Q[i], Q[i + 1], sd) * 1.9; if (dd < d) { d = dd; side = sd; which = 2.0; } }
  return d;
}

// ---- the night sky (no Moon), toward v ----
vec3 nightSky(vec3 v) {
  float el = degrees(asin(clamp(v.y, -1.0, 1.0)));
  float hh = clamp(v.y, 0.0, 1.0);
  vec3 c = mix(vec3(0.012, 0.016, 0.034), vec3(0.003, 0.005, 0.014), pow(hh, 0.5));
  // the city's orange glow low down all round
  c += vec3(0.11, 0.06, 0.03) * uCityGlow * exp(-max(el, 0.0) / 5.0);
  // stars (fade as the Moon's light fills the air)
  {
    vec2 sp = vec2(atan(v.x, -v.z), asin(clamp(v.y, -1.0, 1.0))) * 380.0;
    vec2 ci = floor(sp); vec2 f = fract(sp) - 0.5;
    float h = hi2(ci, 7);
    float st = step(0.985, h) * smoothstep(0.35, 0.0, length(f + (vec2(hi2(ci, 8), hi2(ci, 9)) - 0.5) * 0.5));
    c += vec3(0.8, 0.85, 1.0) * st * (0.4 + 2.0 * (h - 0.985) / 0.015) * 0.5 * (1.0 - smoothstep(0.0, 0.5, uSkyL)) * smoothstep(2.0, 12.0, el);
  }
  // the Moon's light in our air: a halo round it, and as it grows the whole sky turns twilight blue (it is 500-5,000x a full Moon)
  {
    vec3 md = normalize(uMC);
    float a = degrees(acos(clamp(dot(v, md), -1.0, 1.0)));
    float halo = exp(-max(a - uMoonA, 0.0) / 9.0) * 0.12 + exp(-max(a - uMoonA, 0.0) / 30.0) * 0.06;
    vec3 tw = mix(vec3(0.16, 0.24, 0.42), vec3(0.08, 0.12, 0.26), pow(hh, 0.6));
    c += vec3(0.55, 0.62, 0.75) * halo * (0.25 + uSkyL) + tw * uSkyL;
  }
  return c;
}

// ---- the colour of the sky toward v: the Moon where it is in front, the night round it ----
// hitD: km to the Moon's surface along v (1e9 if it misses)
vec3 skyCol(vec3 v, float lo, out float hitD) {
  hitD = 1e9;
  float el = degrees(asin(clamp(v.y, -1.0, 1.0)));
  float az = degrees(atan(v.x, -v.z));
  vec3 c = nightSky(v);
  float tc = dot(uMC, v);
  vec3 cl = v * tc - uMC;
  float miss = length(cl);
  float aw = uPx * max(tc, 1.0) * 1.0;
  float cov = (tc > 0.0) ? 1.0 - smoothstep(RM - aw, RM + aw, miss) : 0.0;
  if (cov > 0.0) {
    float hit = tc - sqrt(max(RM * RM - min(miss, RM) * min(miss, RM), 0.0));
    hitD = hit;
    vec3 p = v * hit;
    vec3 N = (p - uMC) / RM;
    vec3 nb = uMRot * N;                                                   // its own frame: x to lon 0 (toward the Earth), y north
    float mu = max(dot(N, -v), 0.0);
    float fpKm = uPx * hit / max(mu, 0.06);
    float lat = asin(clamp(nb.y, -1.0, 1.0)), lon = atan(nb.z, nb.x);
    vec2 ll = vec2(degrees(lon), degrees(lat));
    // --- the cracks (the far side of the main crack slides as it splits: its map is sampled shifted, so nothing lines up) ---
    float side = 1.0, which = 9.0, cd = 1e9;
    if (uCrack > 0.0) cd = crackD(ll, side, which);
    vec2 shift = uSplit * (side > 0.0 && which < 0.5 ? vec2(4.0, -2.6) : vec2(0.0));
    vec2 uv = vec2((ll.x + shift.x) / 360.0 + 0.5, (ll.y + shift.y) / 180.0 + 0.5);
    vec2 uv2 = vec2(fract(uv.x + 0.5), uv.y);
    vec2 gx = dFdx(uv), gy = dFdy(uv), gx2 = dFdx(uv2), gy2 = dFdy(uv2);
    if (abs(gx2.x) < abs(gx.x)) gx.x = gx2.x;
    if (abs(gy2.x) < abs(gy.x)) gy.x = gy2.x;
    vec3 alb = textureGrad(uColorMap, uv, gx, gy).rgb;
    alb = pow(alb, vec3(2.2));                                              // (an sRGB photo -> linear)
    vec2 rel = texture(uRelief, uv, lo > 0.5 ? 2.0 : 0.0).rg * 2.0 - 1.0;
    rel = clamp(rel, -0.98, 0.98);
    vec2 slope = 0.5 * log((1.0 + rel) / (1.0 - rel)) / 4.0;               // (atanh: the map stores tanh(4 * slope))
    slope *= 1.0 - smoothstep(1.22, 1.45, abs(lat));                        // (the map's slopes streak into a star at the poles)
    vec3 east = vec3(-sin(lon), 0.0, cos(lon)), north = vec3(-sin(lat) * cos(lon), cos(lat), -sin(lat) * sin(lon));
    // --- the crater field where the map runs out ---
    float dK = (1.0 - smoothstep(1.2, 3.0, fpKm)) * (1.0 - lo);
    if (dK > 0.0) {
      vec2 Q = vec2(lon * RM * cos(lat), lat * RM);
      vec3 cr = craters(Q, fpKm);
      // (near a pole the longitude lines bunch up into a star: blend to a flat projection there)
      float pk = smoothstep(1.05, 1.25, abs(lat));
      if (pk > 0.0) { vec3 cp = craters(vec2(nb.x, nb.z) * RM, fpKm); cr = mix(cr, cp, pk); }
      alb *= mix(1.0, cr.x, dK);
      slope += cr.yz * dK;
    }
    vec3 nbS = normalize(nb - (east * slope.x + north * slope.y) * 3.0);    // (the relief drawn 3x steeper than real)
    vec3 NS = transpose(uMRot) * nbS;
    // --- light: the Sun behind you (lunar soil: mostly Lommel-Seeliger, which keeps a full Moon flat, no darker at its edge) ---
    float m0 = dot(NS, uSun), m0g = dot(N, uSun);
    float ls = max(m0, 0.0) / (max(m0, 0.0) + max(mu, 0.05)) * 2.0;
    float lit = mix(max(m0, 0.0), ls, 0.8) * smoothstep(-0.03, 0.06, m0g);
    vec3 mc = alb * lit * 3.2 * uMI;
    // earthlight on its dark top edge (a faint blue-grey)
    mc += alb * vec3(0.06, 0.07, 0.09) * uMI * smoothstep(0.05, -0.1, m0g);
    // --- the cracks drawn: a dark gap with its far wall lit, a dull red glow deep down; dust thrown up along it at the split ---
    if (uCrack > 0.0) {
      float wMain = (0.35 + 4.0 * uSplit) * uCrack, wB = (0.15 + 1.2 * uSplit) * smoothstep(0.3, 1.0, uCrack);
      float w = which < 0.5 ? wMain : (which < 1.5 ? wB : wB * 0.8);
      float pxDeg = degrees(fpKm / RM);
      float wv = max(w, pxDeg * 0.7);
      float gap = 1.0 - smoothstep(wv * 0.55, wv, cd);
      float wall = smoothstep(wv * 0.25, wv * 0.6, cd) * (1.0 - smoothstep(wv * 0.9, wv * 1.35, cd)) * step(0.0, side);
      float deep = exp(-cd * cd / (wv * wv * 0.06));
      vec3 crk = alb * 0.03 + vec3(1.0, 0.3, 0.06) * exp(-cd * cd / (wv * wv * 0.015)) * 0.35 * uSplit;
      mc = mix(mc, crk * uMI, gap * (which < 0.5 ? 1.0 : 0.8));
      mc += alb * 3.2 * uMI * 0.9 * wall * (1.0 - gap * 0.6);
      // dust thrown up along the main crack as it splits: grey veils lit by the Sun, settling back
      if (uDust > 0.0 && which < 0.5) {
        float dn = vn(ll * 0.22 + vec2(uT * 0.15, 0.0), 40) * 0.65 + vn(ll * 0.6 - vec2(0.0, uT * 0.2), 41) * 0.35;
        float dd = exp(-max(cd - wv, 0.0) / (1.5 + 5.0 * uDust)) * smoothstep(0.3, 0.7, dn) * uDust * (1.0 - gap);
        mc = mix(mc, vec3(0.55, 0.52, 0.48) * 1.6 * uMI, dd * 0.7);
      }
    }
    // --- the glow under it after contact (and before: the rock burning into the air) lights its lower face from below ---
    if (uGlow > 0.0) {
      float g = uGlow * exp(-max(el - 2.0, 0.0) / (3.0 + uGlowW * 0.2)) * exp(-pow(az - uMoonAz, 2.0) / (2.0 * uGlowW * uGlowW));
      mc += alb * vec3(1.6, 0.7, 0.25) * g * 3.0 + vec3(0.6, 0.25, 0.08) * g * 0.3;
    }
    // --- seen through our air: a little dimmer and warmer near the horizon ---
    float am = 1.0 / (max(sin(radians(max(el, 0.0))), 0.0) + 0.1);
    vec3 tr = exp(-vec3(0.02, 0.035, 0.07) * am);
    mc = mc * tr + c * (1.0 - tr) * 0.4;
    c = mix(c, mc, cov);
  }
  // ---- pieces of its rock tearing off its lower face (from 0:33.4: its near-side rock lifts off 2.4 min out), each seen leaving:
  //      a bright crack round it, then a solid rock (sunlit from below, its top in shadow, a dark rim) dropping away with a trail of
  //      rocks and dust, its shadow on the face behind it, a pit left behind. They all land 1-3 s ahead of the Moon (0:38.1-0:38.9),
  //      beyond the horizon: a flash and a dome of fire rising over the skyline where each one went down ----
  if (uRubT > 0.0) {
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      float ts = fi * 0.5 + 0.25 * fract(fi * 0.618);
      float tl = 4.75 + 0.75 * fract(fi * 0.37 + 0.1);
      float t = uRubT - ts;
      if (t < -0.6) continue;
      float side = mod(fi, 2.0) < 0.5 ? -1.0 : 1.0;
      // (where it comes from on its face: the face moves down the sky with the Moon; the rock leaves from where the face was)
      vec2 pf = vec2(uMoonAz + side * (2.0 + 12.0 * fract(fi * 0.37 + 0.2)), 15.5 + 6.0 * fract(fi * 0.53 + 0.1));
      vec2 p0 = pf + vec2(0.0, t < 0.0 ? uMoonDrop : uDropAt[i]);
      vec2 pp = pf + vec2(0.0, uMoonDrop);
      float sz = 1.7 + 1.3 * fract(fi * 0.731);
      vec2 asp = vec2(1.0, 1.25);
      vec2 d0 = vec2(az, el) - pp;
      float rp = length(d0 * asp);
      float open = smoothstep(-0.3, 0.4, t);
      float pit = (1.0 - smoothstep(sz * 0.7, sz * 0.85, rp)) * open;
      float rim = smoothstep(sz * 0.6, sz * 0.82, rp) * (1.0 - smoothstep(sz * 0.85, sz * 1.0, rp)) * open * smoothstep(0.0, -sz, d0.y);
      c = mix(c, vec3(0.012, 0.011, 0.01), pit * 0.92 * cov);
      c += vec3(0.5, 0.48, 0.45) * rim * cov;
      if (t < 0.0) {
        float ring = smoothstep(0.14, 0.0, abs(rp - sz * 0.9)) * smoothstep(-0.6, 0.0, t);
        c += vec3(1.6, 0.7, 0.22) * ring;
        continue;
      }
      float s = clamp(t / (tl - ts), 0.0, 1.0);
      vec2 pc = vec2(p0.x + side * 3.0 * s, p0.y * (1.0 - pow(s, 1.5)) - 1.5 * s);
      float grow = 1.0 + 0.25 * s;
      vec2 dq = vec2(az, el) - pc;
      float hot = smoothstep(8.0, 2.5, pc.y);
      float ang = atan(dq.y, dq.x);
      float fa = (ang + t * 0.5 * side) / 6.2832 * 7.0 + 7.0;
      float i0 = floor(fa), fr = fract(fa);
      float rr = sz * grow * mix(0.62 + 0.38 * hi2(vec2(mod(i0, 7.0), fi), 74), 0.62 + 0.38 * hi2(vec2(mod(i0 + 1.0, 7.0), fi), 74), fr);
      float r = length(dq * asp);
      vec2 dsh = dq - vec2(0.0, 0.35 * sz + 1.2 * s * sz);
      float shd = (1.0 - smoothstep(rr * 0.75, rr * 1.05, length(dsh * asp))) * cov;
      c *= 1.0 - 0.75 * shd;
      vec2 dir = normalize(pc - p0 + vec2(0.0, -0.01)), back = -dir;
      float along = dot(dq, back), across = dot(dq, vec2(-back.y, back.x));
      float lenT = length(pc - p0);
      if (along > 0.0 && along < lenT + sz) {
        float dust = exp(-pow(across / (sz * (0.55 + 0.25 * along / max(lenT, 0.1))), 2.0)) * smoothstep(lenT + sz, sz * 0.3, along) * 0.7;
        c = mix(c, vec3(0.42, 0.4, 0.37) * (0.7 + 0.3 * vn(vec2(along, across) / sz * 3.0 - uT, 75)) + vec3(1.4, 0.55, 0.15) * hot, dust);
        vec2 cell = vec2(along / (sz * 0.42), across / (sz * 0.42));
        vec2 ci = floor(cell), f = fract(cell) - 0.5;
        float h = hi2(ci + fi * 13.0, 72);
        float spk = step(0.72, h) * smoothstep(0.3, 0.1, length(f)) * smoothstep(1.6, 0.3, abs(across) / sz);
        c = mix(c, mix(vec3(0.06, 0.055, 0.05), vec3(2.2, 1.0, 0.3), hot), spk);
      }
      float body = 1.0 - smoothstep(rr * 0.92, rr, r);
      float edge = smoothstep(rr * 0.72, rr * 0.96, r) * body;
      float lit = smoothstep(0.55 * rr, -0.45 * rr, dq.y - 0.25 * dq.x * side);
      // grey-brown moon rock, mottled, its sunlit underside bright, its top dark
      float mott = 0.55 + 0.45 * (0.6 * vn(dq / sz * 5.0 + fi * 3.0, 71) + 0.4 * vn(dq / sz * 13.0 - fi, 77));
      vec3 rc = mix(vec3(0.03, 0.028, 0.026), vec3(0.62, 0.58, 0.52), lit) * mott;
      rc *= 1.0 - 0.8 * edge;
      rc = mix(rc, vec3(2.8, 1.35, 0.45), hot * (0.35 + 0.65 * edge));
      c = mix(c, rc, body);
      float u = uRubT - tl;
      if (u > 0.0) {
        vec2 dl = vec2((az - (p0.x + side * 3.0)) * 0.8, el + 1.0);
        float rd = 2.5 + 14.0 * sqrt(u);
        float k = exp(-u / 0.6);
        c += vec3(2.6, 1.5, 0.65) * k * exp(-dot(dl, dl) / (rd * rd)) * 1.3;
        c += vec3(3.0, 2.6, 2.0) * exp(-u / 0.07) * exp(-dot(dl, dl) / 30.0);
      }
    }
  }
  // ---- contact (0:39): the white-hot line along the horizon under it, spreading; the glow climbs the sky ----
  if (uGlow > 0.0 || uTouch > 0.0) {
    float e2 = max(el, -2.0);
    float sideK = exp(-pow(az - uMoonAz, 2.0) / (2.0 * uGlowW * uGlowW));
    float line = exp(-pow((e2 - uLineEl) / 0.9, 2.0)) * sideK;
    c += vec3(2.2, 1.5, 0.9) * line * uGlow * 1.4;
    c += vec3(1.4, 0.55, 0.15) * exp(-max(e2 - 3.0, 0.0) / 4.0) * sideK * uGlow * 0.22;
    c += vec3(1.6, 1.45, 1.25) * uTouch * (0.3 + 1.5 * exp(-max(e2, 0.0) / 8.0));
  }
  c += vec3(1.0, 0.95, 0.9) * uFlash;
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
  float hd;
  vec3 c = skyCol(v, 0.0, hd);
  gl_FragColor = vec4(clamp(c, 0.0, 30.0), 1.0);
}`;

export function loadMoonTextures() {
  const loader = new THREE.TextureLoader();
  window.__texPending = (window.__texPending || 0) + 2;
  const tex = (f, mip = true) => {
    const t = loader.load(f, () => { window.__texPending -= 1; }, undefined, () => { window.__texPending -= 1; console.error('texture failed', f); });
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
  return { color: tex('textures/moon_color.jpg'), relief: tex('textures/moon_relief.png') };
}

export function makeSky(tex) {
  const uniforms = SKY_UNIFORMS(tex);
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
