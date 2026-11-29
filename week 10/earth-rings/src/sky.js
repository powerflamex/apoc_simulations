// The sky, with Earth's rings in it. Every pixel's ray (turned into the local east-north-up frame by uToENU) is crossed
// with the ring plane (Earth's equator plane, through Earth's centre, you at (0,0,1) in Earth radii):
//   - the radius it meets gives the optical depth (rings.js RING_GLSL: Saturn's profile scaled to Earth, with ringlets
//     faded once they're under a pixel; each pixel is sampled 6 times across the band so thin edges stay smooth);
//   - the face the Sun lights shines (rock and dust, Moon-bright); the dark face only glows faintly with the light that
//     filters through the thin rings (strongest close to the Sun, where dust scatters forward) and with earthshine;
//   - Earth's own shadow (a cylinder of radius 1 behind Earth) blacks out the rings behind it, with a red fringe (sunlight
//     bent through Earth's air, as in a lunar eclipse);
//   - what's behind (the Sun, the stars) is dimmed by exp(-tau/mu).
// The air in front of it all: day blue, sunset, twilight and night colours from the Sun's height; uAir dims it when the
// rings' shadow falls on you.
import * as THREE from 'three';
import { RING_GLSL } from './rings.js';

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
uniform mat3 uToENU; uniform vec3 uSunE; uniform float uLat; uniform float uPx; uniform float uT;
uniform float uAir; uniform float uRingK; uniform float uSunT; uniform float uStars; uniform float uMinW; uniform float uRingAir;
${RING_GLSL}
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }

// the air's own glow along d (ENU), for the Sun at s
vec3 air(vec3 d, vec3 s) {
  float hh = clamp(d.z, 0.0, 1.0);
  float se = s.z;
  vec2 dh = normalize(d.xy + 1e-5), sh = normalize(s.xy + 1e-5);
  float az = 0.5 + 0.5 * dot(dh, sh);                     // 1 toward the Sun's side of the sky
  float cs = max(dot(d, s), 0.0);
  // day
  vec3 zen = vec3(0.07, 0.24, 0.70), hor = vec3(0.52, 0.70, 0.92);
  vec3 day = mix(hor, zen, pow(smoothstep(0.0, 0.85, hh), 0.55));
  // golden hour / sunset: a warm band low on the Sun's side, deep blue above
  vec3 sunsetHor = mix(vec3(0.42, 0.45, 0.62), vec3(1.15, 0.55, 0.22), pow(az, 2.5));
  vec3 sunset = mix(sunsetHor, vec3(0.06, 0.14, 0.42), pow(smoothstep(0.0, 0.55, hh), 0.6));
  // twilight: the glow sinks and reddens, the rest goes deep blue
  vec3 twHor = mix(vec3(0.05, 0.07, 0.16), vec3(0.7, 0.28, 0.1), pow(az, 3.0));
  vec3 tw = mix(twHor, vec3(0.012, 0.025, 0.08), pow(smoothstep(0.0, 0.35, hh), 0.5));
  vec3 night = mix(vec3(0.010, 0.014, 0.03), vec3(0.002, 0.004, 0.012), smoothstep(0.0, 0.5, hh));
  vec3 c = night;
  c = mix(c, tw * 0.55, smoothstep(-0.30, -0.10, se));
  c = mix(c, tw, smoothstep(-0.12, -0.03, se));
  c = mix(c, sunset, smoothstep(-0.04, 0.02, se));
  c = mix(c, day, smoothstep(0.06, 0.32, se));
  // the glow round the Sun (only while it's up)
  float up = smoothstep(-0.03, 0.02, se);
  c += vec3(1.0, 0.8, 0.55) * (pow(cs, 8.0) * 0.35 + pow(cs, 60.0) * 0.6) * up * mix(1.4, 0.7, smoothstep(0.0, 0.3, se));
  return c;
}

void main() {
  vec3 dW = normalize(vDir);
  vec3 d = normalize(uToENU * dW);
  vec3 s = uSunE;
  vec3 n = vec3(0.0, cos(uLat), sin(uLat));
  float h = sin(uLat);
  vec3 O = vec3(0.0, 0.0, 1.0);
  float hh = d.z;
  float extK = max(hh, 0.0) + 0.035;
  vec3 ext = exp(-vec3(0.07, 0.11, 0.2) / extK);

  // ---------- the rings ----------
  vec3 Lr = vec3(0.0); float trans = 1.0;
  vec3 cross1 = n - d * dot(n, d);
  float cl = length(cross1);
  if (cl > 1e-5 && hh > -0.02) {
    cross1 /= cl;
    float spread = max(uPx, uMinW);
    // the radius change across the pixel (for fading ringlets)
    float ra = -1.0, rb = -1.0;
    { vec3 da = normalize(d - cross1 * spread * 0.5), db = normalize(d + cross1 * spread * 0.5);
      float ta = -h / dot(da, n), tb = -h / dot(db, n);
      if (ta > 0.0) ra = length(O + da * ta); if (tb > 0.0) rb = length(O + db * tb); }
    float w = (ra > 0.0 && rb > 0.0) ? min(abs(ra - rb), 0.05) : 0.05;
    float mu0 = abs(dot(s, n));
    bool litFace = sign(dot(s, n)) == sign(h);
    float th = acos(clamp(dot(d, s), -1.0, 1.0));
    float acc = 0.0;
    for (int k = 0; k < 6; k++) {
      float o = (float(k) + 0.5) / 6.0 - 0.5;
      vec3 dk = normalize(d + cross1 * o * spread);
      float dn = dot(dk, n);
      float t = -h / dn;
      if (!(t > 0.0)) { acc += 1.0; continue; }
      vec3 P = O + dk * t;
      float r = length(P);
      if (r > 2.4) { acc += 1.0; continue; }
      float tau = ringTau(r, w);
      if (tau <= 0.0) { acc += 1.0; continue; }
      float mu = max(abs(dn), 1e-3);
      vec3 col = ringCol(r);
      // Earth's shadow
      float ps = dot(P, s);
      float perp = length(P - ps * s);
      float lit = ps < 0.0 ? smoothstep(0.985, 1.02, perp) : 1.0;
      float fringe = ps < 0.0 ? exp(-pow((perp - 0.992) / 0.006, 2.0)) : 0.0;
      vec3 L;
      if (litFace && mu0 > 1e-3) {
        L = col * 2.0 * mu0 / (mu0 + mu) * (1.0 - exp(-tau * (1.0 / mu0 + 1.0 / mu)));
      } else {
        float m0 = max(mu0, 0.02);
        float tr = abs(exp(-tau / m0) - exp(-tau / mu)) * m0 / (abs(m0 - mu) + 0.03);
        float fwd = 0.25 + 2.8 * exp(-th / 0.16) + 0.8 * exp(-th / 0.5);
        L = col * (0.55 * tr * fwd + 0.05 * (1.0 - exp(-tau / mu)));
      }
      Lr += L * lit + vec3(1.0, 0.35, 0.12) * fringe * 0.12 * (1.0 - exp(-tau / mu));
      acc += exp(-tau / mu);
    }
    Lr /= 6.0; trans = acc / 6.0;
  }

  // ---------- what's behind: stars, the Sun ----------
  vec3 bg = vec3(0.0);
  if (uStars > 0.0 && hh > 0.0) {
    for (int i = 0; i < 3; i++) {
      float K = i == 0 ? 90.0 : i == 1 ? 180.0 : 360.0;
      vec3 p = d * K;
      vec3 c0 = floor(p);
      float hs = hash13(c0 + float(i) * 17.0);
      vec3 sp = c0 + 0.5 + (vec3(hash13(c0 + 3.1), hash13(c0 + 5.7), hash13(c0 + 9.3)) - 0.5) * 0.7;
      float dd = length(p - sp);
      float th0 = i == 0 ? 0.985 : i == 1 ? 0.975 : 0.965;
      float st = step(th0, hs) * exp(-dd * dd * 30.0) * (0.6 + 2.4 * pow((hs - th0) / (1.0 - th0), 3.0));
      bg += vec3(0.9, 0.95, 1.0) * st * (i == 0 ? 1.6 : i == 1 ? 1.0 : 0.6);
    }
    bg *= uStars;
  }
  {
    float sa = acos(clamp(dot(d, s), -1.0, 1.0));
    float A = 0.0047;
    float disc = 1.0 - smoothstep(A - uPx, A + uPx, sa);
    bg += vec3(1.0, 0.92, 0.8) * disc * 60.0 * smoothstep(-0.01, 0.01, hh);
  }

  vec3 c = air(d, s) * uAir;
  // the rings' own light scattered in our air (a moonlit sky, many times over): pale blue, brightest low down
  c += vec3(0.16, 0.24, 0.45) * uRingAir * (0.45 + 0.55 * (1.0 - clamp(hh, 0.0, 1.0)));
  c += uRingK * Lr * ext;
  c += bg * trans * ext;
  // the Sun's glare in our own air (the light that gets through the rings)
  {
    float cs = max(dot(d, s), 0.0);
    c += vec3(1.0, 0.9, 0.75) * uSunT * (pow(cs, 400.0) * 1.5 + pow(cs, 2500.0) * 3.0) * smoothstep(-0.02, 0.02, s.z);
  }
  // below the horizon (hidden by the sea and the ground anyway)
  c = mix(c, air(vec3(d.xy, 0.01), s) * uAir * 0.7, smoothstep(0.0, -0.05, hh));
  gl_FragColor = vec4(clamp(c, 0.0, 60.0), 1.0);
}`;

export function makeSky() {
  const uniforms = {
    uToENU: { value: new THREE.Matrix3() }, uSunE: { value: new THREE.Vector3(0, -0.5, 0.5) }, uLat: { value: 0.5 },
    uPx: { value: 0.0006 }, uT: { value: 0 }, uAir: { value: 1 }, uRingK: { value: 1 }, uSunT: { value: 1 }, uStars: { value: 0 }, uMinW: { value: 0 }, uRingAir: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
