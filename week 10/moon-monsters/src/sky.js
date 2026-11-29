// The sky, and whatever hangs where the Moon was. Everything is drawn round one direction uObj (low over the sea), in
// that direction's tangent plane (E1 right, E2 up), sizes as angular radii in radians.
//   night: a dark gradient, stars (three layers, kept sparse) and the Milky Way, which runs right through the Moon's
//     spot (so a black hole there bends it into a glowing ring);
//   the Moon (uMoonK): a full Moon, its grey seas;
//   a disc (uDiscK): the white dwarf (flat blue-white, a little darker at the edge) or the Sun (granulation boiling,
//     dark at the limb, flames off the edge); uInside: you are inside the Sun, the whole sky boils;
//   a point (uPtK): the neutron star / magnetar: a hard core a few pixels wide, spikes, a tight glare;
//   the light of each one in the sky: uDay (a blinding blue-white day sky), uTwi (a deep blue twilight round a point);
//   uAur: the magnetar's X-rays making the air glow: curtains spreading out from round it until the whole sky glows;
//   uLens: the black hole's Einstein ring (angular radius): every star and the Milky Way are drawn where the lens moves
//     them (beta = theta - thetaE² / theta; inside the ring, the flipped second images), with a dark middle;
//   uBurst: the flare as the Moon turns into the next thing: a flash and a ring racing out from the spot.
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
uniform vec3 uObj; uniform float uPx; uniform float uT;
uniform vec3 uTop; uniform vec3 uLow; uniform vec3 uGlow; uniform float uStars; uniform float uMilky;
uniform float uMoonK; uniform float uMoonR;
uniform float uDiscK; uniform float uDiscR; uniform vec3 uDiscCol; uniform float uLimb; uniform float uGran; uniform float uInside;
uniform float uPtK; uniform vec3 uPtCol; uniform float uPtCore; uniform float uSpike;
uniform vec3 uGlareCol; uniform float uGlareW;
uniform float uDay; uniform vec3 uDayTop; uniform vec3 uDayLow; uniform float uTwi; uniform vec3 uTwiCol;
uniform float uAur; uniform float uAurI; uniform float uAurGlow;
uniform float uLens; uniform float uShadow;
uniform float uBurst; uniform vec3 uBurstCol; uniform float uBurstR;
uniform float uHeat;

float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise3(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float fbm3(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 3; i++) { s += a * noise3(p); p = p * 2.11 + 3.3; a *= 0.5; } return s; }

// one layer of stars: one candidate per cell of a K-grid on the sphere, sparse (dens), each a soft dot ~1 px
vec3 starLayer(vec3 d, float K, float dens, float px) {
  vec3 p = d * K, c = floor(p);
  if (hash13(c) > dens) return vec3(0.0);
  vec3 sp = c + 0.5 + 0.5 * (vec3(hash13(c + 1.7), hash13(c + 3.1), hash13(c + 5.3)) - 0.5);
  vec3 sd = normalize(sp);
  float a = length(cross(d, sd));
  float b = pow(hash13(c + 9.1), 5.0) * 1.6 + 0.04;
  float r = px * 0.85;
  float tw = 0.85 + 0.15 * sin(uT * (3.0 + 5.0 * hash13(c + 2.2)) + hash13(c) * 40.0);
  float hue = hash13(c + 4.4);
  vec3 col = hue < 0.2 ? vec3(1.0, 0.82, 0.62) : hue < 0.45 ? vec3(0.78, 0.86, 1.0) : vec3(1.0);
  return col * b * tw * exp(-a * a / (r * r));
}
// the Milky Way: a band along a great circle through the Moon's spot, mottled, with dark lanes along its middle
uniform vec3 uGP;
vec3 milky(vec3 d) {
  float g = dot(d, uGP);
  float band = exp(-pow(g / 0.17, 2.0));
  float m = fbm3(d * 5.0) * 0.7 + fbm3(d * 13.0) * 0.3;
  float lane = 1.0 - 0.75 * smoothstep(0.5, 0.72, fbm3(d * 9.0 + 3.0)) * exp(-pow(g / 0.06, 2.0));
  float core = exp(-pow(g / 0.07, 2.0)) * smoothstep(0.35, 0.8, m);
  return (vec3(0.62, 0.66, 0.8) * band * (0.35 + 0.9 * m) + vec3(1.0, 0.9, 0.76) * core * 0.8) * lane;
}
vec3 field(vec3 d, float px) {
  vec3 c = starLayer(d, 70.0, 0.55, px) + starLayer(d, 150.0, 0.35, px) * 0.8 + starLayer(d, 300.0, 0.22, px) * 0.6;
  return c * uStars + milky(d) * uMilky;
}
// the full Moon: n is the point on its face (x right, y up, z toward you)
vec3 moonFace(vec3 n) {
  float m = fbm(n * 2.3 + 1.0), m2 = fbm3(n * 9.0);
  vec3 c = mix(vec3(0.74, 0.73, 0.7), vec3(0.36, 0.36, 0.38), smoothstep(0.46, 0.6, m));
  // bright rayed craters (Tycho low on the face)
  c += vec3(0.25) * exp(-pow(length(n.xy - vec2(-0.12, -0.62)) / 0.06, 2.0));
  return c * (0.88 + 0.24 * m2);
}
// the Sun's face: granulation (cells that boil), darker toward the limb, a few spots
vec3 sunFace(vec3 n, float mu) {
  vec3 q = n * 34.0 + vec3(0.0, 0.0, uT * 0.35);
  float cell = noise3(q) * 0.55 + noise3(q * 2.1 + 5.0) * 0.3 + noise3(q * 4.3 + 9.0) * 0.15;
  float gran = smoothstep(0.25, 0.75, cell);
  float spots = smoothstep(0.72, 0.8, fbm3(n * 3.0 + 11.0));
  vec3 c = mix(vec3(1.0, 0.55, 0.16), vec3(1.0, 0.86, 0.5), gran);
  c *= 1.0 - 0.75 * spots;
  float limb = 0.35 + 0.65 * pow(mu, 0.55);
  return c * mix(1.0, limb, uLimb);
}
// the inside of the Sun: boiling plasma in every direction (big cells, flowing), bright orange-yellow
vec3 inside(vec3 d) {
  // turbulent fire: the pattern is pulled up and out from the horizon, folded on itself (a domain warp), with dark
  // red-brown lanes between white-yellow cells, and it races (fast time)
  vec3 q = d * 6.0 + vec3(0.0, -uT * 1.4, 0.0);
  vec3 w = vec3(fbm(q + vec3(0.0, uT * 0.5, 0.0)), fbm(q + vec3(5.2, 1.3, -uT * 0.4)), fbm(q + vec3(-3.1, 7.7, 2.2)));
  float a = fbm(q * 1.4 + 3.0 * w);
  float b = fbm(q * 3.3 + 2.0 * w + 9.0);
  float f = a * 0.7 + b * 0.3;
  vec3 c = mix(vec3(0.35, 0.04, 0.0), vec3(1.0, 0.32, 0.03), smoothstep(0.3, 0.5, f));
  c = mix(c, vec3(1.0, 0.78, 0.3), smoothstep(0.5, 0.65, f));
  c = mix(c, vec3(1.0, 0.97, 0.85), smoothstep(0.66, 0.78, f));
  return c * 4.5;
}
// the magnetar's X-ray aurora: curtains hanging over the whole sky (green, red tops, violet hems), rays
vec3 aurora(vec3 d, float h, vec2 tp) {
  if (h < -0.02) return vec3(0.0);
  float az = atan(d.x, -d.z);
  vec3 col = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    // each curtain: a folded line across the sky whose lower edge sits at elevation e0(az)
    float fold = az * (2.0 + fk * 1.3) + 1.6 * sin(az * (3.1 + fk) + uT * (0.35 + 0.1 * fk) + fk * 2.0) + 0.7 * fbm3(vec3(az * 3.0, fk, uT * 0.2));
    float e0 = 0.06 + 0.1 * fk + 0.05 * sin(fold);
    float el = asin(clamp(h, 0.0, 1.0));
    float above = el - e0;
    if (above < -0.03) continue;
    float prof = exp(-max(above, 0.0) / (0.12 + 0.05 * fk)) * smoothstep(-0.03, 0.0, above);
    float rays = 0.45 + 0.55 * pow(noise3(vec3(az * 90.0 + fk * 13.0, 0.0, uT * 0.8)), 2.0);
    float sheet = 0.55 + 0.45 * sin(fold * 2.0 + uT * 0.7);
    vec3 c = mix(vec3(0.25, 1.0, 0.45), vec3(1.0, 0.25, 0.45), smoothstep(0.08, 0.32, above));
    c = mix(vec3(0.55, 0.3, 1.0), c, smoothstep(-0.02, 0.03, above));
    col += c * prof * rays * sheet;
  }
  return col;
}

void main() {
  vec3 v = normalize(vDir);
  float h = v.y;
  vec3 E1 = normalize(cross(uObj, vec3(0.0, 1.0, 0.0)));
  vec3 E2 = cross(E1, uObj);
  float cs = dot(v, uObj);
  vec2 tp = vec2(dot(v, E1), dot(v, E2)) / max(cs, 1e-4);       // tangent-plane offset from the spot (rad)
  float ang = atan(length(cross(v, uObj)), cs);                   // angle from the spot
  float hh = clamp(h, 0.0, 1.0);

  // ---------- the sky's colour ----------
  vec3 col = mix(uLow, uTop, pow(hh, 0.45));
  col += uGlow * exp(-hh * 14.0);                                  // the town's and the fair's glow along the horizon
  // ---------- stars and the Milky Way (moved by the lens) ----------
  vec3 src = v;
  float dark = 1.0;
  if (uLens > 0.0) {
    vec3 pr = normalize(v - uObj * cs + 1e-6);
    float beta = ang - uLens * uLens / max(ang, 1e-5);
    src = normalize(uObj * cos(beta) + pr * sin(beta));
    // the dark middle (drawn wider than its true size so it reads), a hairline of light round it
    dark = smoothstep(uShadow * 0.92, uShadow * 1.08, ang);
  }
  vec3 sky = field(src, uPx) * dark;
  if (uLens > 0.0) sky += vec3(1.0, 0.9, 0.75) * 0.9 * exp(-pow((ang - uShadow * 1.12) / (uPx * 1.6), 2.0));
  float above = smoothstep(-0.004, 0.01, h);
  col += sky * above * (1.0 - uDay) * (1.0 - 0.7 * uTwi) * (1.0 - uInside);
  // ---------- the light of whatever is up there ----------
  // a blinding day: the whole sky white-blue, brightest round it
  vec3 day = mix(uDayLow, uDayTop, pow(hh, 0.6)) + uGlareCol * (0.9 * exp(-ang / 0.25) + 0.5 * exp(-ang / 0.7));
  col = mix(col, day, uDay);
  // twilight round a point of light: deep blue, brighter round it and near the horizon
  col += uTwi * uTwiCol * (0.55 + 0.9 * exp(-ang / 0.5) + 0.35 * exp(-hh * 6.0));
  // aurora: curtains spreading out from round the magnetar (uAur: how far, in rad), then a glow over everything
  if (uAur > 0.0) {
    float reach = smoothstep(uAur, uAur * 0.6, ang) ;
    col += aurora(v, h, tp) * uAurI * reach * above;
    col += vec3(0.25, 0.75, 0.42) * uAurGlow * (0.45 + 0.55 * exp(-hh * 2.0)) * reach;
  }
  // the glare round it (tight: so the thing reads at its own size)
  col += uGlareCol * (1.4 * exp(-ang / (0.012 * uGlareW)) + 0.5 * exp(-ang / (0.045 * uGlareW)) + 0.18 * exp(-ang / (0.18 * uGlareW)));
  // ---------- the Moon ----------
  if (uMoonK > 0.0) {
    float r = length(tp) / uMoonR;
    if (r < 1.02) {
      vec3 n = vec3(tp / uMoonR, sqrt(max(0.0, 1.0 - r * r)));
      vec3 mc = moonFace(n) * (0.9 + 0.1 * n.z) * 1.15;
      float edge = smoothstep(1.0 + uPx / uMoonR, 1.0 - uPx / uMoonR, r);
      col = mix(col, mc + col * 0.15, edge * uMoonK);
    }
    col += vec3(0.75, 0.8, 0.9) * uMoonK * 0.05 * exp(-max(ang - uMoonR, 0.0) / 0.05);
  }
  // ---------- a disc: the white dwarf, the Sun ----------
  if (uDiscK > 0.0) {
    float r = length(tp) / uDiscR;
    if (r < 1.06) {
      vec3 n = vec3(tp / uDiscR, sqrt(max(0.0, 1.0 - r * r)));
      float mu = n.z;
      vec3 dc = uGran > 0.0 ? mix(uDiscCol * (0.62 + 0.38 * pow(mu, 0.4)), uDiscCol * sunFace(n, mu), uGran) : uDiscCol * (1.0 - uLimb * 0.35 * (1.0 - pow(mu, 0.5)));
      float edge = smoothstep(1.0 + 1.5 * uPx / uDiscR, 1.0 - 1.5 * uPx / uDiscR, r);
      col = mix(col, dc, edge * uDiscK);
    }
    // the Sun's flames licking off the edge
    if (uGran > 0.0) {
      float rr = length(tp) / uDiscR;
      float a2 = atan(tp.y, tp.x);
      float fl = fbm3(vec3(a2 * 6.0, rr * 8.0 - uT * 0.8, uT * 0.2));
      float lick = smoothstep(1.0, 1.0 + 0.12 * fl, rr) * (1.0 - smoothstep(1.0, 1.0 + 0.22 * fl, rr));
      col += uDiscCol * vec3(1.0, 0.45, 0.15) * (1.0 - smoothstep(1.0, 1.25, rr)) * step(1.0, rr) * (0.35 + 1.4 * fl * fl) * uGran * uDiscK;
    }
  }
  if (uInside > 0.0) col = mix(col, inside(v), uInside);
  // ---------- a point: the neutron star, the magnetar ----------
  if (uPtK > 0.0) {
    float core = exp(-pow(ang / (uPx * uPtCore), 2.0));
    vec2 q = tp / uPx;
    float sp = 0.0;
    for (int k = 0; k < 3; k++) {
      float th = 0.5236 * float(k) * 2.0 + 0.26;
      vec2 dir = vec2(cos(th), sin(th));
      float al = abs(dot(q, dir)), ac = abs(dot(q, vec2(-dir.y, dir.x)));
      sp += exp(-ac / 0.9) * exp(-al / 90.0);
    }
    col += uPtCol * uPtK * (6.0 * core + 0.9 * exp(-ang / (uPx * 9.0)) + uSpike * 0.5 * sp);
  }
  // ---------- the flare ----------
  if (uBurst > 0.0) {
    float ring = exp(-pow((ang - uBurstR) / (0.004 + 0.1 * uBurstR), 2.0));
    col += uBurstCol * uBurst * (3.0 * exp(-ang / 0.02) + 1.2 * ring + 0.4 * exp(-ang / 0.2));
  }
  // heat haze over everything as it burns: the sky goes orange low down
  col = mix(col, col * vec3(1.15, 0.85, 0.6) + vec3(0.08, 0.03, 0.0), uHeat * exp(-hh * 4.0));
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeSky() {
  const u = {
    uObj: { value: new THREE.Vector3(0, 0.12, -1).normalize() }, uPx: { value: 0.0005 }, uT: { value: 0 },
    uTop: { value: new THREE.Color(0.004, 0.008, 0.025) }, uLow: { value: new THREE.Color(0.03, 0.04, 0.07) }, uGlow: { value: new THREE.Color(0.06, 0.04, 0.03) },
    uStars: { value: 1 }, uMilky: { value: 0.05 }, uGP: { value: new THREE.Vector3(0.6, 0.5, 0.6).normalize() },
    uMoonK: { value: 1 }, uMoonR: { value: 0.018 },
    uDiscK: { value: 0 }, uDiscR: { value: 0.09 }, uDiscCol: { value: new THREE.Color(1, 1, 1) }, uLimb: { value: 1 }, uGran: { value: 0 }, uInside: { value: 0 },
    uPtK: { value: 0 }, uPtCol: { value: new THREE.Color(1, 1, 1) }, uPtCore: { value: 2.2 }, uSpike: { value: 1 },
    uGlareCol: { value: new THREE.Color(0, 0, 0) }, uGlareW: { value: 1 },
    uDay: { value: 0 }, uDayTop: { value: new THREE.Color(0.4, 0.6, 1.0) }, uDayLow: { value: new THREE.Color(0.85, 0.9, 1.0) },
    uTwi: { value: 0 }, uTwiCol: { value: new THREE.Color(0.02, 0.05, 0.16) },
    uAur: { value: 0 }, uAurI: { value: 0 }, uAurGlow: { value: 0 },
    uLens: { value: 0 }, uShadow: { value: 0 },
    uBurst: { value: 0 }, uBurstCol: { value: new THREE.Color(1, 1, 1) }, uBurstR: { value: 0 },
    uHeat: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(20000, 64, 32), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, u };
}
