// The sky over the seafront on a clear morning (the low Sun behind you, in the east; you look west over the sea), and Mars in it
// at its true size and place: a ball of radius 3,389.5 km whose centre is uMarsC (km, you at the origin, y up, -z down the
// avenue), traced per pixel. Its face is NASA's: the Viking colour mosaic (MDIM 2.1, USGS / NASA Ames, public domain) for the
// colour, and the MOLA heights (NASA PDS, 16 pixels per degree) as slopes for the relief, both in textures/. Lit by the Sun behind
// you, and by the Earth below it (sunlit ground and cloud: its underside is never black); a thin dusty haze at its edge.
// Close up, a detail layer carries on below what the map can show (2.6 km per texel): dust tones, rough ground, ridges and
// dune fields, shaded by the light coming in low from under its edge. When it is near (uNear) the surface is traced as the
// paraboloid under its lowest point (uLow, km) so the last kilometres stay precise. As it ploughs into the air, the air under it
// glows (uGlow: where its surface is within ~100 km of the ground, brightest lowest).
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
uniform vec3 uSun; uniform float uT; uniform float uPx; uniform vec3 uSunCol; uniform float uSunVis;
uniform vec3 uMarsC; uniform float uMarsR; uniform mat3 uMarsRot; uniform float uSpin; uniform float uMarsI;
uniform sampler2D uColorMap; uniform sampler2D uRelief;
uniform vec3 uLow; uniform float uNear; uniform float uGlow; uniform float uFlash; uniform float uSmoke;
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
float h12(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), u.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), u.x), u.y); }
// value noise with its gradient (for the relief of the detail layer)
vec3 n2d(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f), du = 6.0 * f * (1.0 - f);
  float a = h12(i), b = h12(i + vec2(1, 0)), c = h12(i + vec2(0, 1)), d = h12(i + vec2(1, 1));
  return vec3(a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y, du * (vec2(b - a, c - a) + (a - b - c + d) * u.yx)); }
const float PI = 3.14159265;

// the detail layer: X is a point on Mars's surface in km (fixed to Mars), fp the pixel's footprint (km).
// Returns an albedo change in .x and the ground's slope (in X.x / X.z) in .yz
vec3 detail(vec3 X, float fp) {
  // returns: albedo factor (x), the ground's slope (yz)
  vec2 q = X.xz;
  q += vec2(n2(q * 0.07 + 3.1), n2(q * 0.07 + 7.7)) * 6.0;           // a slow warp, so nothing lines up
  float albF = 1.0; vec2 sl = vec2(0.0);
  float f = 1.0 / 2.6, a = 0.22;
  for (int i = 0; i < 14; i++) {
    float k = 1.0 - smoothstep(0.3, 0.9, fp * f);
    if (k <= 0.0) break;
    float ang = float(i) * 0.83 + 0.4;
    mat2 rot = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
    vec3 n = n2d(rot * q * f + float(i) * 13.7);
    n.yz = n.yz * rot;
    // patches of dark rock in bright dust, with hard-ish edges, at every scale (outcrops, then boulders, then stones)
    float rockP = smoothstep(0.58, 0.66, n.x);
    albF *= mix(1.0, mix(1.15, 0.42, rockP), k * (i < 3 ? 0.55 : 0.8));
    // gentle relief (rock stands up out of the dust)
    sl += n.yz * f * a * k * (0.5 + 1.2 * rockP);
    f *= 2.2; a *= 0.62;
  }
  // dune fields in the low ground: long ridges across one direction, bent by a slow warp
  float df = smoothstep(0.55, 0.75, n2(q * 0.11 + 9.0));
  float dk = 1.0 - smoothstep(0.03, 0.12, fp);
  if (df * dk > 0.001) {
    float w = q.x * 0.6 + q.y * 0.8 + 2.0 * n2(q * 0.3);
    float ph = w * 18.0;
    float sp = sin(ph);
    albF *= 1.0 - 0.15 * pow(abs(sp), 3.0) * df * dk;
    sl += vec2(0.6, 0.8) * cos(ph) * sign(sp) * 0.6 * df * dk;
  }
  return vec3(albF, sl);
}

void main() {
  vec3 v = normalize(vDir);
  float h = v.y, hh = clamp(h, 0.0, 1.0);
  float az = degrees(atan(v.x, -v.z)), el = degrees(asin(clamp(v.y, -1.0, 1.0)));
  // ---------- the morning sky (looking away from the Sun: deep blue up high, pale and a little pink low down) ----------
  vec3 zen = vec3(0.075, 0.2, 0.55), hor = vec3(0.7, 0.72, 0.84);
  vec3 c = mix(hor, zen, pow(smoothstep(0.0, 0.8, hh), 0.55));
  c = mix(c, vec3(0.9, 0.72, 0.72), 0.35 * exp(-max(el, 0.0) / 6.0) * smoothstep(0.0, 0.6, -v.z));
  float sd = max(dot(v, uSun), 0.0);
  c += vec3(1.0, 0.7, 0.4) * (pow(sd, 8.0) * 0.35 + pow(sd, 400.0) * 3.0) * uSunVis;
  vec3 skyC = c;
  // ---------- Mars ----------
  float tc = dot(uMarsC, v);
  vec3 cl = v * tc - uMarsC;
  float miss = length(cl);
  float aw = uPx * max(tc, 1.0) * 1.2;
  float cov = (tc > 0.0) ? 1.0 - smoothstep(uMarsR - aw, uMarsR + aw, miss) : 0.0;
  if (uNear > 0.5) cov = v.y > 0.0 ? 1.0 : 0.0;
  // its thin dusty air: a pale haze just outside its edge
  if (tc > 0.0 && miss > uMarsR - aw && uNear < 0.5) {
    float hz = exp(-(miss - uMarsR) / 35.0) * smoothstep(-0.2, 0.3, dot(normalize(cl), uSun) + 0.6);
    c += vec3(0.85, 0.62, 0.45) * 0.22 * hz * uMarsI;
  }
  float hitD = 1e9;
  if (cov > 0.0) {
    float hit;
    if (uNear > 0.5) {
      // the paraboloid under its lowest point uLow: y = L.y + ((x - L.x)^2 + (z - L.z)^2) / 2R (precise to the last metre)
      float a2 = (v.x * v.x + v.z * v.z) / (2.0 * uMarsR);
      float b2 = -v.y - (v.x * uLow.x + v.z * uLow.z) / uMarsR;
      float c2 = uLow.y + (uLow.x * uLow.x + uLow.z * uLow.z) / (2.0 * uMarsR);
      float disc = b2 * b2 - 4.0 * a2 * c2;
      if (disc < 0.0) { cov = 0.0; hit = 1e9; }
      else hit = (2.0 * c2) / (-b2 + sqrt(disc));
    } else {
      hit = tc - sqrt(max(uMarsR * uMarsR - min(miss, uMarsR) * min(miss, uMarsR), 0.0));
    }
    hitD = hit;
    vec3 p = v * hit;
    vec3 N = uNear > 0.5 ? normalize(vec3(p.x - uLow.x, -uMarsR, p.z - uLow.z)) * vec3(-1.0) : (p - uMarsC) / uMarsR;
    if (uNear > 0.5) N = -normalize(vec3(uLow.x - p.x, uMarsR, uLow.z - p.z));
    vec3 nb = uMarsRot * N;
    { float cs = cos(uSpin), sn = sin(uSpin); nb = vec3(cs * nb.x - sn * nb.z, nb.y, sn * nb.x + cs * nb.z); }
    float mu = max(dot(N, -v), 0.0);
    float fpKm = uPx * hit / max(mu, 0.06);                          // how much of Mars one pixel covers (km)
    // --- NASA's map (seam-safe: the derivatives taken on whichever side of the date line is continuous) ---
    float lat = asin(clamp(nb.y, -1.0, 1.0)), lon = atan(nb.z, nb.x);
    vec2 uv = vec2(lon / (2.0 * PI) + 0.5, lat / PI + 0.5);
    vec2 uv2 = vec2(fract(uv.x + 0.5), uv.y);
    vec2 gx = dFdx(uv), gy = dFdy(uv), gx2 = dFdx(uv2), gy2 = dFdy(uv2);
    if (abs(gx2.x) < abs(gx.x)) gx.x = gx2.x;
    if (abs(gy2.x) < abs(gy.x)) gy.x = gy2.x;
    vec3 alb = textureGrad(uColorMap, uv, gx, gy).rgb;
    alb = pow(alb, vec3(2.2)) * 1.3;                                  // (an sRGB photo -> linear albedo)
    vec2 rel = textureGrad(uRelief, uv, gx, gy).rg * 2.0 - 1.0;
    rel = clamp(rel, -0.98, 0.98);
    vec2 slope = 0.5 * log((1.0 + rel) / (1.0 - rel)) / 4.0;          // (atanh: the map stores tanh(4 * slope))
    vec3 east = vec3(-sin(lon), 0.0, cos(lon)), north = vec3(-sin(lat) * cos(lon), cos(lat), -sin(lat) * sin(lon));
    vec3 nbS = normalize(nb - (east * slope.x + north * slope.y) * 4.0);   // (the relief drawn 4x steeper than real)
    // --- the detail layer, where the map runs out ---
    vec3 X = p - uLow;
    float dK = 1.0 - smoothstep(1.3, 4.0, fpKm);
    vec2 dsl = vec2(0.0);
    if (dK > 0.0) {
      vec3 dt = detail(X, fpKm);
      alb *= mix(1.0, dt.x, dK);
      dsl = dt.yz * dK;
    }
    { float cs = cos(-uSpin), sn = sin(-uSpin); nbS = vec3(cs * nbS.x - sn * nbS.z, nbS.y, sn * nbS.x + cs * nbS.z); }
    vec3 NS = normalize(transpose(uMarsRot) * nbS + vec3(-dsl.x, 0.0, -dsl.y) * 0.55);
    // --- light: the Sun behind you (a dusty surface: half Lambert, half Lommel-Seeliger) ---
    float m0 = dot(NS, uSun), m0g = dot(N, uSun);
    float lam = max(m0, 0.0), ls = max(m0, 0.0) / (max(m0, 0.0) + max(mu, 0.05)) * 2.0;
    float lit = mix(lam, ls, 0.45) * smoothstep(-0.08, 0.1, m0g) * uSunVis;
    vec3 mc = alb * uSunCol * lit * 1.45 * uMarsI;
    // earthlight: from the Earth's direction, as strong as the Earth is big in its sky (~40% of the Sun's when close)
    vec3 eC = vec3(0.0, -6371.0, 0.0) - p;
    vec3 toE = normalize(eC);
    float eBig = clamp(6371.0 / length(eC), 0.0, 1.0);
    mc += alb * vec3(0.8, 0.74, 0.7) * 0.85 * eBig * eBig * (0.3 + 0.7 * max(dot(NS, toE), 0.0)) * uMarsI;
    // --- the air it ploughs into glows under it: brightest where it is lowest; it lights the ground's relief from below ---
    if (uGlow > 0.0) {
      float hE = length(p + vec3(0.0, 6371.0, 0.0)) - 6371.0;       // km over the ground
      float g = uGlow * smoothstep(110.0, 4.0, hE);
      vec3 Lg = normalize(vec3(0.0, -0.35, -1.0));                     // (strongest low ahead, under its edge)
      float shd = max(dot(NS, -Lg), 0.0) * 0.7 + max(-NS.y, 0.0) * 0.3;
      float shd2 = pow(max(dot(NS, -Lg), 0.0), 1.5);
      mc += alb * vec3(1.5, 0.66, 0.26) * g * (0.12 + 1.9 * shd2);
      mc += vec3(0.5, 0.2, 0.06) * g * 0.04;
    }
    // --- seen through the air: dimmer and redder low down, with the sky's light laid over it (not when it is near) ---
    float am = 1.0 / (max(sin(radians(max(el, 0.0))), 0.0) + 0.12);
    float farK = smoothstep(30.0, 600.0, hit);
    vec3 tr = exp(-vec3(0.03, 0.045, 0.08) * am * farK);
    mc = mc * tr + skyC * (1.0 - tr) * 0.3;
    c = mix(c, mc, cov);
  }
  // ---------- the strip of daylight under its edge: the air there glows as it closes ----------
  if (uGlow > 0.0 && cov < 1.0) {
    float e2 = max(el, 0.0);
    c += vec3(1.6, 0.75, 0.3) * uGlow * 0.4 * exp(-e2 / 2.0) * smoothstep(-0.5, 0.2, el);
  }
  if (uFlash > 0.0) c += vec3(1.0, 0.92, 0.8) * uFlash;
  if (uSmoke > 0.0) {
    float n = fbm(vec3(az * 0.05 + uT * 0.05, el * 0.12, 7.0));
    c = mix(c, vec3(0.14, 0.1, 0.08), uSmoke * smoothstep(0.45, 0.75, n) * exp(-max(el, 0.0) / 12.0));
  }
  // below the horizon (the sea and the land cover it)
  c = mix(c, hor * 0.6, smoothstep(0.0, -0.05, h) * (1.0 - cov));
  gl_FragColor = vec4(clamp(c, 0.0, 40.0), 1.0);
}`;

export function makeSky() {
  const loader = new THREE.TextureLoader();
  window.__texPending = (window.__texPending || 0) + 2;
  const tex = (f) => {
    const t = loader.load(f, () => { window.__texPending -= 1; }, undefined, () => { window.__texPending -= 1; console.error('texture failed', f); });
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  };
  const uniforms = {
    uSun: { value: new THREE.Vector3(0, 0.1, 0.99).normalize() }, uT: { value: 0 }, uPx: { value: 0.0006 }, uSunVis: { value: 1 },
    uSunCol: { value: new THREE.Color(1, 0.9, 0.75) },
    uMarsC: { value: new THREE.Vector3(0, 7000, -30000) }, uMarsR: { value: 3389.5 }, uMarsRot: { value: new THREE.Matrix3() }, uSpin: { value: 0 }, uMarsI: { value: 1 },
    uColorMap: { value: tex('textures/mars_color.jpg') }, uRelief: { value: tex('textures/mars_relief.png') },
    uLow: { value: new THREE.Vector3(0, 0, 0) }, uNear: { value: 0 }, uGlow: { value: 0 }, uFlash: { value: 0 }, uSmoke: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

// Mars's own frame: at video time ~20 s the point it shows you (its sub-observer point) is (lat -6, lon 268 E: Valles Marineris
// and the Tharsis volcanoes across the middle of its face), north tilted 18 degrees to the left. obsWorld: the unit vector from
// Mars's centre to you then.
export function marsFrame(obsWorld) {
  const sph = (la, lo) => new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo));
  const D = Math.PI / 180;
  const bObs = sph(-6 * D, 268 * D);
  const wObs = obsWorld.clone().normalize();
  const wUp0 = new THREE.Vector3(0, 1, 0).applyAxisAngle(wObs, 18 * D);
  const wUp = wUp0.sub(wObs.clone().multiplyScalar(wUp0.dot(wObs))).normalize();
  const bUp0 = new THREE.Vector3(0, 1, 0);
  const bUp = bUp0.sub(bObs.clone().multiplyScalar(bUp0.dot(bObs))).normalize();
  const Fw = new THREE.Matrix3().set(...[wObs, wUp, new THREE.Vector3().crossVectors(wObs, wUp)].flatMap((a) => [a.x, a.y, a.z]));
  const Fb = new THREE.Matrix3().set(...[bObs, bUp, new THREE.Vector3().crossVectors(bObs, bUp)].flatMap((a) => [a.x, a.y, a.z]));
  return Fb.clone().transpose().multiply(Fw);
}
