// The sea round the pier and out to the horizon: a polar grid round the camera (fine near, coarse far), small
// travelling waves (each faded once it is finer than a pixel), the sky and the thing in it mirrored, a glitter path
// under it. What the pull does to it:
//   uDrain: the sea runs out from the shore toward the thing (the level near the pier falls by uDrain m; it comes back
//     to normal ~1.5 km out), showing the sea floor and the pier's legs;
//   uHill: the sea piled up toward it: the surface tilts up toward the thing's direction (its slope uHill, a few
//     degrees), a broad mound under it whose crest is the new horizon;
//   uBoil: the Sun: the whole sea churning white.
// The sea floor (bed) is its own mesh: wet sand and mud, dark weed on the pier's legs is in props.js.
import * as THREE from 'three';
import { WATER, bedDepth, CAM0, TOWARD } from './layout.js';

const COMMON = /* glsl */ `
uniform float uTime; uniform float uDrain; uniform float uHill; uniform vec2 uCam; uniform vec2 uTow; uniform float uHillW; uniform float uHillD;
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
// the bay's floor: metres below the sea's level (negative = above it: the beach)
float bedD(vec2 p) { float off = 22.0 - p.y; if (off <= 0.0) return -1.0 + 0.05 * off; return min(4.0 + off * 0.045, 18.0) + max(0.0, off - 600.0) * 0.02; }
// the water's level (m, relative to the normal sea level) at p
float level(vec2 p) {
  vec2 d = p - uCam;
  float t = dot(d, uTow);
  float lat = dot(d, vec2(-uTow.y, uTow.x));
  float drain = -uDrain * (1.0 - smoothstep(250.0, 1600.0, t)) * (1.0 - smoothstep(900.0, 2600.0, abs(lat)));
  // the mound: rising toward the thing from ~1 km out, its crest uHillD away, about uHillW wide (rad either side)
  float tt = max(t, 1.0);
  float side = exp(-pow(lat / (tt * uHillW), 2.0));
  float hill = uHill * tt * pow(clamp(t / uHillD, 0.0, 1.0), 1.6) * (1.0 - smoothstep(uHillD, uHillD * 1.12, t)) * side;
  return drain + hill;
}
// how much of the mound is at p (0 flat sea .. 1 on its face), and how close to its crest
vec2 hillAt(vec2 p) {
  vec2 d = p - uCam;
  float t = dot(d, uTow), lat = dot(d, vec2(-uTow.y, uTow.x));
  float tt = max(t, 1.0);
  float side = exp(-pow(lat / (tt * uHillW), 2.0));
  float face = step(0.0005, uHill) * smoothstep(0.08 * uHillD, 0.4 * uHillD, t) * side;
  return vec2(face, exp(-max(uHillD - t, 0.0) / 500.0) * face);
}
`;

const vert = /* glsl */ `
${COMMON}
varying vec3 vWP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y = ${WATER.toFixed(2)} + level(wp.xz);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const frag = /* glsl */ `
precision highp float;
${COMMON}
varying vec3 vWP;
uniform vec3 uObj; uniform float uGlint; uniform vec3 uObjCol; uniform float uObjR;
uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform float uPx;
uniform vec3 uAmb; uniform vec3 uBody; uniform vec3 uFogC; uniform float uFogD; uniform float uBoil; uniform vec3 uLights;
vec3 waveN(vec2 p, float dist, float t) {
  float px = uPx * dist;
  vec2 g = vec2(0.0);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float L = 24.0 * pow(0.76, fi);
    float a = 0.004 * L * (1.0 + 0.3 * sin(fi * 7.1)) * (1.0 + 2.5 * uBoil);
    vec2 dir = normalize(vec2(0.2, -1.0) + (h2(vec2(fi, 9.1)) - 0.5) * vec2(1.8, 0.6));
    float k = 6.2832 / L;
    float w = sqrt(9.81 * k);
    float fade = 1.0 - smoothstep(L * 0.25, L * 0.6, px * 2.0);
    float ph = dot(p, dir) * k - w * t + fi * 1.7;
    g += dir * cos(ph) * a * k * fade;
  }
  return normalize(vec3(-g.x, 1.0, -g.y));
}
void main() {
  vec2 p = vWP.xz;
  float lev = level(p);
  if (lev < -bedD(p) + 0.03) discard;            // dry: the floor shows
  vec3 V = normalize(vWP - cameraPosition);
  float dist = length(vWP - cameraPosition);
  vec3 N = waveN(p, dist, uTime);
  // the mound's slope tilts the surface
  float e = max(4.0, dist * 0.01);
  float gx = (level(p + vec2(e, 0.0)) - level(p - vec2(e, 0.0))) / (2.0 * e);
  float gz = (level(p + vec2(0.0, e)) - level(p - vec2(0.0, e))) / (2.0 * e);
  N = normalize(N + vec3(-gx, 0.0, -gz));
  vec3 R = reflect(V, N);
  R.y = abs(R.y);
  float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 sky = mix(uSkyLo, uSkyHi, pow(clamp(R.y, 0.0, 1.0), 0.5));
  // the thing's reflection: a glitter path under it
  float ca = max(dot(R, uObj), 0.0);
  float spec = pow(ca, 1.0 / max(uObjR * uObjR * 6.0, 1e-6) ) * 0.0 + exp(-(1.0 - ca) / max(uObjR * uObjR * 0.5 + 0.00012, 1e-6));
  vec3 col = sky * fres + uObjCol * uGlint * (spec * 1.2 + 0.25 * pow(ca, 600.0));
  // the water's own colour, lit by the sky
  col += uBody * uAmb * (1.0 - fres) * 0.6;
  // the fair's lights on the water near the pier: warm wobbling streaks
  float near = exp(-dist / 60.0);
  col += uLights * near * smoothstep(0.55, 0.9, n2(vec2(p.x * 0.8, p.y * 0.12 + uTime * 0.3))) * 0.35;
  // the mound of water piling up toward it: a dark teal face with wave crests rolling up it (white-capped), foam
  // streaks, the needle's light glinting on the ridges, and a white breaking crest along its top
  vec2 hk = hillAt(p);
  if (hk.x > 0.01) {
    vec2 d = p - uCam;
    float t = dot(d, uTow), lat = dot(d, vec2(-uTow.y, uTow.x));
    float rows = sin(t * 0.012 - uTime * 2.2 + 2.0 * n2(vec2(lat * 0.004, t * 0.002)));
    float crestL = smoothstep(0.7, 0.98, rows);
    float foam = smoothstep(0.55, 0.85, n2(vec2(lat * 0.003, t * 0.03 - uTime * 0.9)) * 0.6 + n2(vec2(lat * 0.01, t * 0.08)) * 0.4);
    vec3 water = vec3(0.008, 0.05, 0.1) + uSkyLo * 0.2;
    col = mix(col, water + uObjCol * 0.04 * crestL, clamp(hk.x * 1.5, 0.0, 1.0));
    // (wave rows finer than a pixel on this steep, far face are faded out: they alias into streaks)
    float fw = fwidth(t);
    float sharp = 1.0 - smoothstep(60.0, 220.0, fw);
    col += vec3(0.7, 0.82, 0.95) * (uAmb.b * 0.5 + 0.06) * (crestL * (0.3 + 0.7 * foam) * 0.45 + foam * 0.12) * hk.x * sharp;
    float lip = exp(-abs(uHillD - t) / 120.0) * hk.x * 0.6;
    col += (vec3(0.8, 0.88, 0.95) * 0.35 + uObjCol * 0.12) * lip * (0.5 + 0.5 * n2(vec2(lat * 0.03, uTime * 2.0)));
  }
  // the Sun: boiling white water and foam
  if (uBoil > 0.0) {
    float b = smoothstep(0.45, 0.8, n2(p * 0.35 + vec2(uTime * 1.3, 0.0)) * 0.6 + n2(p * 1.1 - uTime * 2.0) * 0.4);
    col = mix(col, uAmb * 1.3 + vec3(0.2), uBoil * b * (1.0 - smoothstep(300.0, 3000.0, dist)));
  }
  float fog = 1.0 - exp(-uFogD * dist);
  col = mix(col, uFogC, fog);
  gl_FragColor = vec4(col, 1.0);
}`;

// the floor: wet sand near the shore, mud and weed further out, shining wet once the water has gone
const bedVert = /* glsl */ `
${COMMON}
varying vec3 vWP;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y = ${WATER.toFixed(2)} - bedD(wp.xz);
  vWP = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const bedFrag = /* glsl */ `
precision highp float;
${COMMON}
varying vec3 vWP;
uniform vec3 uAmb; uniform vec3 uKey; uniform vec3 uKeyDir; uniform vec3 uFogC; uniform float uFogD; uniform vec3 uObjCol; uniform float uWet;
void main() {
  vec2 p = vWP.xz;
  float n = n2(p * 0.4) * 0.5 + n2(p * 1.7) * 0.3 + n2(p * 6.0) * 0.2;
  vec3 c = mix(vec3(0.42, 0.37, 0.28), vec3(0.2, 0.2, 0.16), smoothstep(0.35, 0.7, n));
  c = mix(c, vec3(0.08, 0.12, 0.06), smoothstep(0.62, 0.75, n2(p * 0.25 + 3.0)) * 0.7);     // weed
  // ripples left in the sand
  c *= 0.85 + 0.15 * sin(p.y * 2.2 + 1.5 * n2(p * 0.3));
  float dx = n2(p * 0.4 + vec2(0.05, 0.0)) - n2(p * 0.4 - vec2(0.05, 0.0));
  float dz = n2(p * 0.4 + vec2(0.0, 0.05)) - n2(p * 0.4 - vec2(0.0, 0.05));
  vec3 N = normalize(vec3(-dx * 3.0, 1.0, -dz * 3.0));
  vec3 col = c * (uAmb + uKey * max(dot(N, uKeyDir), 0.0));
  // wet: a sheen of the thing in the sky
  vec3 V = normalize(vWP - cameraPosition);
  vec3 R = reflect(V, N);
  col += uObjCol * uWet * 0.15 * pow(max(dot(R, uKeyDir), 0.0), 40.0);
  float dist = length(vWP - cameraPosition);
  col = mix(col, uFogC, 1.0 - exp(-uFogD * dist));
  gl_FragColor = vec4(col, 1.0);
}`;

function polarGrid(rings, segs, r0, k) {
  const pos = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const r = i === 0 ? 0 : r0 * Math.pow(k, i - 1);
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = i * segs + j, b = i * segs + ((j + 1) % segs), c = (i + 1) * segs + j, d = (i + 1) * segs + ((j + 1) % segs);
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function makeSea(scene) {
  const u = {
    uTime: { value: 0 }, uDrain: { value: 0 }, uHill: { value: 0 }, uHillW: { value: 0.22 }, uHillD: { value: 9000 },
    uCam: { value: new THREE.Vector2(CAM0.x, CAM0.z) }, uTow: { value: new THREE.Vector2(TOWARD.x, TOWARD.z) },
    uObj: { value: new THREE.Vector3(0, 0.12, -1).normalize() }, uGlint: { value: 1 }, uObjCol: { value: new THREE.Color(1, 1, 1) }, uObjR: { value: 0.02 },
    uSkyHi: { value: new THREE.Color(0.01, 0.015, 0.04) }, uSkyLo: { value: new THREE.Color(0.03, 0.04, 0.07) }, uPx: { value: 0.0005 },
    uAmb: { value: new THREE.Color(0.1, 0.12, 0.16) }, uBody: { value: new THREE.Color(0.02, 0.06, 0.08) },
    uFogC: { value: new THREE.Color(0.03, 0.04, 0.07) }, uFogD: { value: 0.00006 }, uBoil: { value: 0 }, uLights: { value: new THREE.Color(1.0, 0.6, 0.25) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag });
  const mesh = new THREE.Mesh(polarGrid(300, 384, 1.5, 1.032), mat);
  mesh.position.set(CAM0.x, 0, CAM0.z);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const bu = {
    ...u, uKey: { value: new THREE.Color(0.2, 0.2, 0.2) }, uKeyDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() }, uWet: { value: 1 },
  };
  const bmat = new THREE.ShaderMaterial({ uniforms: bu, vertexShader: bedVert, fragmentShader: bedFrag });
  const bed = new THREE.Mesh(polarGrid(150, 256, 1.5, 1.05), bmat);
  bed.position.copy(mesh.position);
  bed.frustumCulled = false;
  scene.add(bed);
  return { mesh, bed, u, bu };
}
