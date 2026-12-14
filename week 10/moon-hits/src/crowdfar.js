// The far stand's crowd: ~9,600 people, drawn per row on one upright sheet standing on each tread (they are 110-145 m off: 4-8 px
// across), each person a hashed figure: torso in a shirt colour, head, hair, often an arm up holding a phone whose screen glows.
// They sway, jump in the quakes, wave; their lights go out with the stand's (0:18), then phone torches come on; the rows the
// water reaches are left (the people climb higher; the sheets are packed tighter above). Lit by the floodlights from the front,
// the Moon from behind (a rim on heads and shoulders), the sky's light, and at the end the fire.
import * as THREE from 'three';
import { ROWS, rowY, farRowZ, FAR, farOut, EAST, CAM0 } from './layout.js';

export const CU = {
  uT: { value: 0 }, uV: { value: 0 }, uShake: { value: 0 }, uJump: { value: 0 }, uWaterY: { value: -5 }, uFlood: { value: 1 },
  uMoonL: { value: 0 }, uSkyL: { value: 0 }, uFire: { value: 0 }, uTorch: { value: 0 }, uWall: { value: 1e9 }, uAgit: { value: 0 },
  uRoofGone: { value: new THREE.Vector4(0, 0, 0, 0) }, uEmpty: { value: 0 }, uEastC: { value: new THREE.Vector2(EAST[0], EAST[2]) }, uCamC: { value: new THREE.Vector2(CAM0.x, CAM0.z) },
};

const vert = /* glsl */ `
attribute float aRow; varying vec3 vW; varying float vRow;
void main() { vRow = aRow; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const frag = /* glsl */ `
uniform float uT; uniform float uV; uniform float uShake; uniform float uJump; uniform float uWaterY; uniform float uFlood;
uniform float uMoonL; uniform float uSkyL; uniform float uFire; uniform float uTorch; uniform float uWall; uniform float uAgit; uniform float uEmpty; uniform vec2 uEastC; uniform vec2 uCamC;
varying vec3 vW; varying float vRow;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float box(vec2 p, vec2 c, vec2 hs, float aa) { vec2 d = abs(p - c) - hs; return 1.0 - smoothstep(-aa, aa, max(d.x, d.y)); }
float disc(vec2 p, vec2 c, float r, float aa) { return 1.0 - smoothstep(r - aa, r + aa, length(p - c)); }
void main() {
  float y0 = ${ROWS}.0; // (unused)
  float rowYk = 1.0 + (vRow - 1.0) * 0.45;
  vec2 p = vec2(vW.x, vW.y - rowYk);
  float aa = max(fwidth(p.x), fwidth(p.y)) * 0.8;
  float slotW = 0.6;
  float si = floor((p.x + 64.0) / slotW + h1(vRow) * 0.5);
  float seed = si * 1.37 + vRow * 101.3;
  float a = h1(seed), b = h1(seed + 1.1), c = h1(seed + 2.3), d = h1(seed + 3.7), e = h1(seed + 5.9);
  // nobody in a few seats; nobody where the water has come
  float here = step(0.07, a) * step(uWaterY, rowYk + 0.5);
  // the wall of fire takes them
  if (dot(vW.xz - uCamC, uEastC) > uWall * 1000.0) discard;
  // (the front rows on the left, under the roof, are empty from 0:24: everyone has climbed higher)
  if (vRow < uEmpty && vW.x < -8.0) discard;
  float cx = (si + 0.5 - h1(vRow) * 0.5) * slotW - 64.0 + (b - 0.5) * 0.12;
  float t = uT;
  float H = mix(1.6, 1.86, c) * (e < 0.05 ? 0.72 : 1.0);
  // motion: sway, the quake jolts, jumping up and down when it is wild
  float sw = sin(t * (1.3 + a) + seed) * 0.04 + uShake * 0.09 * sin(t * 17.0 + seed * 3.0);
  float jy = uJump * max(0.0, sin(t * 7.0 + seed * 5.0)) * 0.18 + uAgit * max(0.0, sin(t * 5.0 + seed * 2.0)) * 0.08;
  vec2 q = p - vec2(cx + sw, jy);
  float body = box(q, vec2(0.0, H - 0.5), vec2(0.17, 0.29), aa) + box(q, vec2(0.0, H - 0.95), vec2(0.15, 0.2), aa);
  float head = disc(q, vec2(0.0, H - 0.11), 0.105, aa);
  float hair = disc(q, vec2(0.0, H - 0.085), 0.105, aa) * step(H - 0.11, q.y);
  // an arm up with a phone (more of them as it goes on), or both arms up in the jumping
  float up = step(0.55 - 0.25 * uAgit, d);
  float side = e < 0.5 ? -1.0 : 1.0;
  float armTop = H + 0.28 + 0.06 * sin(t * 2.0 + seed);
  float arm = up * box(q, vec2(side * 0.19, (H - 0.3 + armTop) * 0.5), vec2(0.045, (armTop - H + 0.3) * 0.5), aa);
  float phone = up * box(q, vec2(side * 0.19, armTop + 0.06), vec2(0.04, 0.075), aa);
  float m = max(max(body, head), max(arm, phone)) * here;
  if (m < 0.02) discard;
  // colours: a third in the home blue, white, dark, red, a few bright
  vec3 shirt = b < 0.45 ? vec3(0.05, 0.14, 0.42) * (0.8 + 0.4 * c) : b < 0.6 ? vec3(0.62) : b < 0.8 ? vec3(0.04, 0.04, 0.05) : b < 0.87 ? vec3(0.5, 0.06, 0.06) : vec3(0.2 + 0.3 * c, 0.2 + 0.25 * a, 0.18 + 0.3 * e);
  vec3 skin = mix(vec3(0.85, 0.62, 0.48), vec3(0.3, 0.18, 0.11), d * d);
  vec3 col = shirt;
  if (head > 0.5) col = hair > 0.5 ? mix(vec3(0.05, 0.035, 0.025), vec3(0.45, 0.33, 0.18), e * e) : skin;
  if (arm > 0.5 && body < 0.5) col = b < 0.6 ? shirt : skin;
  // light: the floodlights (until the stand's power fails, wave from the left), the Moon from behind, the sky, the fire
  float flood = mix(0.28, 1.0, uFlood * step(uV, ${'' /* farOut inline */}19.25 + 0.75 * (vW.x + 64.0) / 128.0));
  float rim = smoothstep(H - 0.3, H, q.y + 0.08) * 0.9;
  vec3 L = vec3(1.0, 0.97, 0.9) * flood * 0.8 + vec3(0.55, 0.62, 0.8) * (uSkyL * 1.4 + 0.08) + vec3(0.8, 0.85, 1.0) * uMoonL * rim * 0.9 + vec3(1.2, 0.5, 0.15) * uFire;
  col *= L;
  // phone screens and (after the power fails) torches
  if (phone > 0.5) col = mix(vec3(0.6, 0.75, 1.0) * 1.6, vec3(3.5), uTorch * step(0.5, a));
  gl_FragColor = vec4(col, m);
}`;

export function makeCrowdFar(scene) {
  const geos = [];
  for (let k = 1; k <= ROWS; k++) {
    const g = new THREE.PlaneGeometry(FAR.x1 - FAR.x0, 2.5).translate(0, rowY(k) + 1.25, farRowZ(k) - 0.05);
    const n = g.attributes.position.count;
    g.setAttribute('aRow', new THREE.BufferAttribute(new Float32Array(n).fill(k), 1));
    geos.push(g);
  }
  const merged = mergeAll(geos);
  const mat = new THREE.ShaderMaterial({ uniforms: CU, vertexShader: vert, fragmentShader: frag, extensions: { derivatives: true } });
  mat.alphaToCoverage = true;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  void farOut;
  return { mesh };
}

function mergeAll(geos) {
  let n = 0, ni = 0;
  for (const g of geos) { n += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(n * 3), row = new Float32Array(n), idx = new Uint32Array(ni);
  let o = 0, oi = 0;
  for (const g of geos) {
    pos.set(g.attributes.position.array, o * 3); row.set(g.attributes.aRow.array, o);
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) idx[oi + i] = ix[i] + o;
    o += g.attributes.position.count; oi += ix.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('aRow', new THREE.BufferAttribute(row, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
