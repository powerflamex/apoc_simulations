// The overcast sky for the storm, the tornado and the volcano (the clear stops and the asteroid use sky.js). One shader, driven by
// uniforms from main.js:
//   storm / tornado: a low cloud deck, boiling, darker overhead and with a lit band of rain at the horizon; lightning lights the clouds
//   from inside (uFlash); the tornado's stop tints it green-grey with a bright yellowish gap along the horizon (uGreen)
//   volcano: an ash column going up from the island across the bay (uVolc, at az uVolcAz), spreading overhead into a black roof with
//   a red-orange glow under it and from the vent; lightning in the ash (uFlash too)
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
uniform float uT, uFlash, uGreen, uCov, uDark, uAsh, uVolc, uGlow, uRainBand, uAshDrift;
uniform vec3 uTop, uHor, uSun;
uniform vec2 uBolt;      // direction of the bolt (az, el degrees) when it is lighting the sky locally (x = 99: none)
uniform float uBoltK;
uniform float uVolcAz, uVolcEl;
float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
float puffs(vec3 p) { float s = 0.0, a = 1.0; for (int i = 0; i < 4; i++) { float n = abs(2.0 * n3(p) - 1.0); n = 1.0 - (1.0 - n) * (1.0 - n); s += a * n; p = p * 2.1 + 3.7; a *= 0.45; } return s / 1.7; }
void main() {
  vec3 v = normalize(vDir);
  float h = v.y, hh = clamp(h, 0.0, 1.0);
  float az = degrees(atan(v.x, -v.z)), el = degrees(asin(clamp(h, -1.0, 1.0)));
  // ---------- the cloud deck ----------
  vec3 c = mix(uHor, uTop, pow(smoothstep(0.0, 0.9, hh), 0.5));
  vec2 q = v.xz / (hh + 0.12);
  float t = uT;
  float big = fbm(vec3(q * 0.55 + vec2(t * 0.05, 0.0), t * 0.03));
  float mid = fbm(vec3(q * 1.5 - vec2(t * 0.11, t * 0.03), 4.0 + t * 0.05));
  float fine = fbm(vec3(q * 4.0 + vec2(t * 0.2, 0.0), 9.0));
  float body = clamp(big * 0.6 + mid * 0.3 + fine * 0.1, 0.0, 1.0);
  // darker overhead and in the thick of it, lighter where it thins; the underside is lit from the horizon
  vec3 cDark = uHor * 0.35 * (1.0 - 0.5 * uDark) + vec3(0.0, 0.004, 0.008), cLight = uHor * 0.95 + uTop * 0.2;
  vec3 cl = mix(cDark, cLight, smoothstep(0.25, 0.8, body * 0.85 + 0.25 * (1.0 - hh) + 0.3 * (fine - 0.5)));
  cl *= 0.55 + 0.7 * smoothstep(0.15, 0.7, mid);
  c = mix(c, cl, uCov * smoothstep(-0.02, 0.07, h));
  // the rain band along the horizon: a pale, hazy curtain
  c = mix(c, uHor * 1.15, uRainBand * exp(-pow(max(h, 0.0) / 0.12, 1.4)));
  // the tornado stop: a yellow-green light under the cloud, a hard bright gap near the horizon
  vec3 gh = vec3(0.62, 0.7, 0.28);
  c = mix(c, c * vec3(0.8, 1.0, 0.72) + gh * 0.05, uGreen);
  c += gh * uGreen * 0.55 * exp(-pow((h - 0.04) / 0.045, 2.0)) * smoothstep(0.05, 0.5, 1.0 - body);
  // ---------- lightning: the clouds light up from inside (and brighter near the bolt) ----------
  {
    float lit = smoothstep(0.2, 0.8, body);
    c += vec3(0.62, 0.7, 1.0) * uFlash * (0.05 + 0.4 * lit + 0.2 * fine) * uCov;
    float d = length(vec2((az - uBolt.x) * cos(radians(el)), el - uBolt.y));
    c += vec3(0.8, 0.85, 1.0) * uBoltK * exp(-d / 7.0) * (0.4 + 0.6 * body) * uCov;
  }
  // ---------- the volcano: the column, the roof, the glow ----------
  if (uAsh > 0.0 || uVolc > 0.0) {
    float dAz = (az - uVolcAz) * cos(radians(min(el, 80.0)));
    float up = max(el - uVolcEl, 0.0);
    // the column: narrow at the vent, billowing wider as it climbs, boiling upward
    float w = 4.5 + 0.34 * up;
    float cn = puffs(vec3(dAz * 0.16, el * 0.11 - t * 0.55, 2.0)) * 0.55 + fbm(vec3(dAz * 0.4, el * 0.3 - t * 0.9, 6.0)) * 0.45;
    float col = exp(-pow(dAz / (w * (0.7 + 0.6 * cn)), 2.0)) * smoothstep(uVolcEl - 1.5, uVolcEl + 4.0, el) * uVolc;
    // the roof: it spreads over the whole sky, thickest above the vent, with a ragged lower edge that sinks as time goes on
    float edge = uVolcEl + 6.0 + 28.0 * (1.0 - uAsh * 0.85) + 12.0 * (cn - 0.5) - 0.18 * abs(dAz);
    float roof = smoothstep(edge - 5.0, edge + 7.0, el) * uAsh;
    float ash = clamp(max(col, roof), 0.0, 1.0);
    // black-brown, lit orange from under by the vent and the fires, a lit rim where it boils
    vec3 ac = mix(vec3(0.02, 0.016, 0.014), vec3(0.2, 0.15, 0.12), smoothstep(0.35, 0.8, cn));
    float under = exp(-max(el - uVolcEl, 0.0) / 16.0) * exp(-abs(dAz) / 55.0);
    ac += vec3(1.1, 0.34, 0.07) * under * (0.35 + 0.9 * puffs(vec3(dAz * 0.2, el * 0.2 - t * 0.4, 8.0))) * uGlow;
    ac += vec3(0.95, 0.9, 0.8) * uFlash * (0.2 + 0.6 * cn) * 0.5;
    c = mix(c, ac, ash * 0.97);
    // the glow of the vent and the red band along the horizon under the roof
    c += vec3(1.5, 0.45, 0.1) * uGlow * exp(-pow(dAz / 11.0, 2.0)) * exp(-pow((el - uVolcEl) / 4.5, 2.0)) * 0.9;
    c += vec3(0.7, 0.2, 0.05) * uGlow * exp(-pow(max(el, 0.0) / 6.0, 1.0)) * (0.35 + 0.5 * fbm(vec3(az * 0.05, 3.0, t * 0.2))) * (1.0 - uAsh * 0.2);
  }
  // below the horizon (the sea and the land cover it)
  c = mix(c, uHor * 0.5, smoothstep(0.0, -0.05, h));
  gl_FragColor = vec4(clamp(c, 0.0, 30.0), 1.0);
}`;

export function makeSky2() {
  const uniforms = {
    uT: { value: 0 }, uFlash: { value: 0 }, uGreen: { value: 0 }, uCov: { value: 1 }, uDark: { value: 0.7 }, uAsh: { value: 0 }, uVolc: { value: 0 }, uGlow: { value: 0 }, uRainBand: { value: 0 }, uAshDrift: { value: 0 },
    uTop: { value: new THREE.Color(0.05, 0.07, 0.1) }, uHor: { value: new THREE.Color(0.3, 0.34, 0.4) }, uSun: { value: new THREE.Vector3(0, 1, 0) },
    uBolt: { value: new THREE.Vector2(99, 0) }, uBoltK: { value: 0 }, uVolcAz: { value: 4 }, uVolcEl: { value: 12 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), new THREE.ShaderMaterial({ uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.BackSide, depthWrite: false, depthTest: false }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
