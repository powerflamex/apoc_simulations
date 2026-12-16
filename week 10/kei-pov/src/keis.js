// The Keis: a shiny gold house key as tall as a person, floating upright (the round head with its ring at the top, the toothed
// blade hanging down), with a bored face sculpted into the gold of the head: heavy half-closed eyes, a broad nose, big closed
// lips. The face is a height field FACE(x, y) over the head's front: the mesh is pushed out by it (the outline), and the
// fragment shader takes its normal and its dark creases from the same function per pixel (so the eye slits and the line of
// the lips stay crisp at any distance). One InstancedMesh holds them all; frame() places every one from the timeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth, clamp, lerp, keys, rng, wobble } from './util.js';
import { B, AIRLOCK_Z, LOCKERS, BOOTH, JOE_DOOR, SPEED0, KREEK_WIN, JOE0, SLOT_Y, CASEOH0, mateoZ, mateoX, SHOT_T, camPose, camZ } from './timeline.js';

const HX = 0.46, HY = 0.52, HZ = 0.17;          // the head's half-width, half-height, front depth (m, before the Kei's scale)
const G = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));
const sst = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// x, y in units of the head's half-size (y up); returns the height in units of HZ
function FACE(x, y) {
  const ax = Math.abs(x);
  let h = 0;
  h += 0.18 * G(x, y, 0, 0.38, 0.6, 0.12);
  h -= 0.22 * G(ax, y, 0.34, 0.15, 0.17, 0.12);
  h += 0.20 * G(ax, y, 0.34, 0.14, 0.13, 0.08);
  h += 0.16 * G(ax, y, 0.34, 0.2, 0.17, 0.08);
  h += 0.06 * G(ax, y, 0.34, 0.02, 0.16, 0.06);
  h += 0.20 * G(x, y, 0, 0.12, 0.08, 0.18);
  h += 0.55 * G(x, y, 0, -0.12, 0.14, 0.11);
  h += 0.35 * G(ax, y, 0.17, -0.17, 0.1, 0.08);
  h -= 0.15 * G(ax, y, 0.09, -0.21, 0.04, 0.03);
  h += 0.30 * G(ax, y, 0.5, -0.2, 0.24, 0.28);
  h += 0.22 * G(x, y, 0, -0.42, 0.38, 0.2);
  h += 0.62 * G(x, y, 0, -0.34, 0.31, 0.085);
  h += 0.80 * G(x, y, 0, -0.51, 0.29, 0.10);
  h -= 0.30 * G(x, y, 0, -0.42, 0.31, 0.028);
  h += 0.20 * G(x, y, 0, -0.75, 0.24, 0.1);
  return h;
}
const FACE_GLSL = /* glsl */ `
float G2(float x, float y, float cx, float cy, float sx, float sy) { float a = (x - cx) / sx, b = (y - cy) / sy; return exp(-(a * a + b * b)); }
float faceH(float x, float y) {
  float ax = abs(x), h = 0.0;
  h += 0.1800 * G2(x, y, 0.0000, 0.3800, 0.6000, 0.1200);
  h += -0.2200 * G2(ax, y, 0.3400, 0.1500, 0.1700, 0.1200);
  h += 0.2000 * G2(ax, y, 0.3400, 0.1400, 0.1300, 0.0800);
  h += 0.1600 * G2(ax, y, 0.3400, 0.2000, 0.1700, 0.0800);
  h += 0.0600 * G2(ax, y, 0.3400, 0.0200, 0.1600, 0.0600);
  h += 0.2000 * G2(x, y, 0.0000, 0.1200, 0.0800, 0.1800);
  h += 0.5500 * G2(x, y, 0.0000, -0.1200, 0.1400, 0.1100);
  h += 0.3500 * G2(ax, y, 0.1700, -0.1700, 0.1000, 0.0800);
  h += -0.1500 * G2(ax, y, 0.0900, -0.2100, 0.0400, 0.0300);
  h += 0.3000 * G2(ax, y, 0.5000, -0.2000, 0.2400, 0.2800);
  h += 0.2200 * G2(x, y, 0.0000, -0.4200, 0.3800, 0.2000);
  h += 0.6200 * G2(x, y, 0.0000, -0.3400, 0.3100, 0.0850);
  h += 0.8000 * G2(x, y, 0.0000, -0.5100, 0.2900, 0.1000);
  h += -0.3000 * G2(x, y, 0.0000, -0.4200, 0.3100, 0.0280);
  h += 0.2000 * G2(x, y, 0.0000, -0.7500, 0.2400, 0.1000);
  return h;
}
// the dark creases: the slit under the heavy lids, the irises showing under them, the nostrils, the line of the lips
float faceDark(float x, float y) {
  float ax = abs(x), d = 0.0;
  d += 0.5500 * G2(ax, y, 0.3400, 0.1300, 0.1200, 0.0350);
  d += 0.9000 * G2(ax, y, 0.3400, 0.1650, 0.1400, 0.0120);
  d += 0.5000 * G2(ax, y, 0.3300, 0.1250, 0.0500, 0.0350);
  d += 0.8000 * G2(ax, y, 0.0900, -0.2100, 0.0350, 0.0280);
  d += 0.9000 * G2(x, y, 0.0000, -0.4200, 0.2800, 0.0140);
  d += 0.3000 * G2(x, y, 0.0000, -0.6200, 0.2000, 0.0350);
  d += 0.2000 * G2(ax, y, 0.3200, -0.3000, 0.0400, 0.1100);
  return clamp(d, 0.0, 0.92);
}
// the head's front surface height (m, object space) at object (x, y)
float headZ(vec2 p) {
  float ux = p.x / ${HX.toFixed(3)}, uy = p.y / ${HY.toFixed(3)};
  float r2 = ux * ux + uy * uy;
  float zs = sqrt(max(1.0 - r2, 0.0));
  return ${HZ.toFixed(3)} * (zs + faceH(ux * 1.08, uy) * smoothstep(0.05, 0.45, zs));
}
`;

export function buildKei(seg) {
  const parts = [];
  // the head: an ellipsoid, the front pushed out by the face
  const head = new THREE.SphereGeometry(1, Math.round(seg * 1.33), seg);
  const P = head.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (z > 0) z += FACE(x * 1.08, y) * sst(0.05, 0.45, z);
    else z *= 0.75;
    P.setXYZ(i, x * HX, y * HY, z * HZ);
  }
  head.computeVertexNormals();
  head.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(P.count).fill(0), 1));
  parts.push(head);
  const add = (g) => { g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); parts.push(g.toNonIndexed ? g : g); };
  // the ring at the top (its hole)
  const ring = new THREE.TorusGeometry(0.1, 0.038, 10, 24); ring.translate(0, HY + 0.085, 0); add(ring);
  // the shoulder, the blade, its teeth and tip
  const sh = new THREE.CylinderGeometry(0.17, 0.12, 0.12, 16, 1); sh.scale(1, 1, 0.45); sh.translate(0, -HY - 0.03, 0); add(sh);
  const blade = new THREE.BoxGeometry(0.2, 0.95, 0.07); blade.translate(-0.01, -HY - 0.08 - 0.475, 0); add(blade);
  const ridge = new THREE.BoxGeometry(0.05, 0.85, 0.095); ridge.translate(-0.05, -HY - 0.12 - 0.42, 0); add(ridge);
  const teeth = [[0.18, 0.11, 0.07], [0.33, 0.07, 0.09], [0.46, 0.1, 0.06], [0.6, 0.06, 0.1], [0.74, 0.09, 0.07]];
  for (const [y, w, h] of teeth) { const t = new THREE.BoxGeometry(w, h, 0.07); t.translate(0.09 + w / 2, -HY - 0.08 - y, 0); add(t); }
  const tip = new THREE.BoxGeometry(0.15, 0.15, 0.07); tip.rotateZ(Math.PI / 4); tip.scale(1, 0.8, 1); tip.translate(-0.01, -HY - 1.02, 0); add(tip);
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }), false);
  return g;
}

export function makeKeiMaterial(extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.58, 0.40, 0.14), metalness: 1.0, roughness: 0.42, envMapIntensity: 0.8, ...extra });
  m.userData.uGlow = { value: 0.0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uGlow = m.userData.uGlow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPart; varying float vPart; varying vec3 vLoc; varying vec3 vBX; varying vec3 vBY; varying vec3 vBZ;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPart = aPart; vLoc = position;
        mat4 MI = modelViewMatrix;
        #ifdef USE_INSTANCING
          MI = modelViewMatrix * instanceMatrix;
        #endif
        vBX = normalize((MI * vec4(1.0, 0.0, 0.0, 0.0)).xyz); vBY = normalize((MI * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vBZ = normalize((MI * vec4(0.0, 0.0, 1.0, 0.0)).xyz);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vPart; varying vec3 vLoc; varying vec3 vBX; varying vec3 vBY; varying vec3 vBZ; uniform float uGlow;\n${FACE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fDark = 0.0, fMask = 0.0;
        if (vPart < 0.5 && vLoc.z > 0.0) {
          float ux = vLoc.x / ${HX.toFixed(3)}, uy = vLoc.y / ${HY.toFixed(3)};
          fMask = 1.0 - smoothstep(0.7, 0.95, ux * ux + uy * uy);
          fDark = faceDark(ux * 1.08, uy) * fMask;
          float fx = ux * 1.08, dd = 0.05, h0 = faceH(fx, uy);
          float lap = (faceH(fx + dd, uy) + faceH(fx - dd, uy) + faceH(fx, uy + dd) + faceH(fx, uy - dd) - 4.0 * h0) / (dd * dd);
          float ao = clamp(lap * 0.008, 0.0, 0.45) * fMask;
          fDark = max(fDark, ao * 0.6);
          diffuseColor.rgb *= (1.0 - min(fDark * 1.25, 0.96)) * (1.0 - ao);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + fDark * 0.4, 0.0, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (fMask > 0.0) {
          const float e = 0.004;
          vec2 p = vLoc.xy;
          float zx = (headZ(p + vec2(e, 0.0)) - headZ(p - vec2(e, 0.0))) / (2.0 * e);
          float zy = (headZ(p + vec2(0.0, e)) - headZ(p - vec2(0.0, e))) / (2.0 * e);
          vec3 no = normalize(vec3(-zx, -zy, 1.0));
          vec3 nv = normalize(no.x * vBX + no.y * vBY + no.z * vBZ);
          normal = normalize(mix(normal, nv, fMask));
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow * (1.0 - fDark);');
  };
  return m;
}

// ---------------- who is where ----------------
// SWARM: the main body, pouring out of the far airlock behind Mateo at the start (you never look back after the whip).
// PACK: the Keis flying down the corridor with you (around you, above you, ahead of you; out of your line to whoever you are
// after). Some have jobs: RING round Speed, GLASS pressed on Kreek's window (then in through it), LOCK round Joe's locker,
// MATEO round Mateo at the end. CaseOh's shots burst them one by one. COMP: your companions, the gold faces riding at the
// edges of the frame (camera space slots; when one is shot, the next slides in).
const N_SW = 240, N_PK = 72, N_CP = 8;
const I_SW = 0, I_PK = N_SW, I_CP = N_SW + N_PK;
export const N_KEIS = I_CP + N_CP;
const roofY = (x) => 3.2 + 2.3 * Math.sqrt(Math.max(0, 1 - (x / 4) ** 2));
const JOB = { ring: [0, 10], glass: [10, 18], lock: [18, 28], mateo: [28, 34] };
const inJob = (k, j) => k >= JOB[j][0] && k < JOB[j][1];

// the edge slots: NDC x, y and depth (m)
const SLOTS = { L: [-1.0, -0.4, 1.9], R: [1.0, 0.06, 2.2], T: [0.97, 0.72, 2.7] };
// who rides in each slot: [comp, slot, in, out, how it leaves]
const COMP = [
  [0, 'L', -9, B.shot1, 'shot'], [1, 'R', -9, B.hit, 'spin'], [2, 'T', -9, 26.4, 'shot'],
  [3, 'L', 15.2, 29.6, 'shot'], [4, 'R', 5.85, 23.0, 'shot'], [5, 'T', 27.0, 99, null],
  [6, 'L', 30.3, 99, null], [7, 'R', 23.7, 32.5, 'shot'],
];
// (a companion's shot lands on the nearest shot time)
for (const c of COMP) if (c[4] === 'shot') { let bj = 0; SHOT_T.forEach((t, j) => { if (Math.abs(t - c[3]) < Math.abs(SHOT_T[bj] - c[3])) bj = j; }); c[3] = SHOT_T[bj]; c.push(bj); }

const segD = (p, a, b) => { const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-6)); const q = a.clone().addScaledVector(ab, t); return { d: p.distanceTo(q), q, t }; };
const V3 = (o) => new THREE.Vector3(o.x, o.y, o.z);

// the point you are after at v (your line to it is kept clear)
function focusAt(v) {
  if (v < B.whipEnd) return new THREE.Vector3(mateoX(v), 1.7, mateoZ(v));
  if (v < 7.45) return new THREE.Vector3(SPEED0.x, 1.65, SPEED0.z);
  if (v < 8.3) return new THREE.Vector3(1.1, 1.4, -41.4);
  if (v < 13.0) return new THREE.Vector3(KREEK_WIN.x, 1.75, KREEK_WIN.z);
  if (v < 15.5) return new THREE.Vector3(0, 1.5, 1.5);
  if (v < 20.6) return new THREE.Vector3(JOE0.x, SLOT_Y, LOCKERS.front);
  if (v < B.stumble) return new THREE.Vector3(mateoX(v), 1.4, mateoZ(v));
  if (v < 36.3) return new THREE.Vector3(-0.7, 1.2, -1.6);
  return new THREE.Vector3(CASEOH0.x, 1.4, CASEOH0.z);
}

export function makeKeis(scene) {
  const geoHi = buildKei(56), geoLo = buildKei(22);
  const mat = makeKeiMaterial();
  const meshHi = new THREE.InstancedMesh(geoHi, mat, N_KEIS), meshLo = new THREE.InstancedMesh(geoLo, mat, N_KEIS);
  for (const m of [meshHi, meshLo]) { m.frustumCulled = false; m.castShadow = false; m.count = 0; scene.add(m); }
  const r = rng(2015);

  // ---- the swarm (front layer + deep layers, as in the first video) ----
  const SW = [];
  for (let i = 0; i < N_SW; i++) {
    const fr = i < 110;
    SW.push({ x: (r() * 2 - 1) * 3.25, y: 1.25 + r() * (fr ? 2.4 : 3.1), d: fr ? Math.pow(r(), 1.2) * 2.6 : 2.6 + Math.pow(r(), 1.5) * 9,
      ph: r() * 6.28, sc: 0.82 + r() * 0.14, sw: r() * 10, lagk: 0.04 + r() * 0.05 });
  }
  // ---- the pack ----
  const PK = [];
  for (let k = 0; k < N_PK; k++) {
    const high = r() < 0.42;
    let x = (r() * 2 - 1) * 3.25, y;
    if (high) y = 2.7 + r() * 1.9;
    else { x = Math.sign(x || 1) * (1.25 + r() * 2.05); y = 1.05 + r() * 1.6; }
    PK.push({ x, y, oz: 0.7 + Math.pow(r(), 1.1) * 9.0, lag: 0.08 + r() * 0.45, ph: r() * 6.28, sc: 0.8 + r() * 0.14,
      yo: (r() - 0.5) * 1.1, fwd: r() < 0.3 });
  }
  // job spots
  const RING_A = Array.from({ length: 10 }, (_, k) => (48 + k * (264 / 9)) * Math.PI / 180);
  const GLASS = [[1.72, 1.45], [3.3, 1.55], [1.66, 2.45], [3.36, 2.5], [2.05, 2.95], [2.95, 2.98], [1.95, 1.05], [3.05, 1.1]];
  const INSIDE = [[1.6, 1.4, -41.2], [3.55, 1.5, -41.1], [1.75, 2.6, -40.6], [3.4, 2.7, -40.4], [2.0, 1.9, -39.9], [3.1, 1.95, -39.8], [2.5, 2.95, -40.2], [2.6, 1.2, -40.0]];
  // (the first ones press round the slot, beside your face: slivers of gold profiles at both edges of the close-up)
  const LOCK = [[-2.6, 1.5, -38.0], [-0.85, 1.55, -38.05], [-1.68, 2.12, -37.64], [-2.25, 2.25, -37.75], [-1.1, 2.3, -37.8], [-2.9, 1.5, -38.1], [-0.55, 1.45, -38.2], [-3.3, 2.4, -38.3], [-0.5, 2.6, -38.4], [-1.7, 3.3, -38.3]];
  const MAT = Array.from({ length: 6 }, (_, k) => { const a = (-70 + k * 28) * Math.PI / 180; return [-0.7 + 1.05 * Math.sin(a), 1.25 + 0.35 * (k % 3), -1.6 + 1.05 * Math.cos(a) + 0.2]; });

  // the pack member's free position at v (round you, out of your line to whoever you are after)
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function packFree(k, v, out) {
    const m = PK[k];
    const az = camZ(Math.max(0, v - m.lag));
    let x = m.x + 0.18 * Math.sin(v * 0.6 + m.ph), y = m.y + 0.1 * Math.sin(v * 1.5 + m.ph), z = az + m.oz;
    // (on the run they spread down the corridor between you and the hatch, thinner ahead)
    z = Math.min(z, 0.6);
    y = Math.min(y, roofY(x) - 0.72);
    out.set(x, y, z);
    // clear of the booth, the lockers and the walls
    if (x > BOOTH.x0 - 0.55 && z > BOOTH.z - 0.6 && z < BOOTH.back + 0.5 && y < BOOTH.h + 1.2) out.x = Math.min(out.x, BOOTH.x0 - 0.55);
    if (x < LOCKERS.x1 + 0.55 && z > LOCKERS.front - 0.55 && z < LOCKERS.z + 0.6 && y < LOCKERS.h + 1.25) out.x = Math.max(out.x, LOCKERS.x1 + 0.55);
    // out of your line to the one you are after (only the high ones may hang over it: their blades end above it)
    const cp = camPose(v), cam = tmpA.set(cp.p.x, cp.p.y, cp.p.z), f = focusAt(v);
    const q = segD(out, cam, f);
    const rad = lerp(0.55, 1.15, q.t);
    if (q.d < rad && !(out.y - q.q.y > 1.95 + 0.6 * (1 - q.t))) {
      const dx = out.x - q.q.x; out.x = q.q.x + Math.sign(dx || (k % 2 ? 1 : -1)) * rad;
    }
    // and out of the middle of the frame close to you, wherever you look (a hanging blade there hides everything)
    { const e = tmpB.set(cp.p.x + cp.d.x * 6, cp.p.y + cp.d.y * 6, cp.p.z + cp.d.z * 6), q2 = segD(out, cam, e), r2 = lerp(0.75, 1.1, q2.t);
      if (q2.d < r2 && !(out.y - q2.q.y > 2.45)) { const dx = out.x - q2.q.x; out.x = q2.q.x + Math.sign(dx || (k % 2 ? 1 : -1)) * r2; } }
    // not on top of you
    const dc = Math.hypot(out.x - cam.x, out.z - cam.z);
    if (dc < 1.2 && Math.abs(out.y - cam.y) < 1.4) { const s = 1.2 / Math.max(dc, 1e-3); out.x = cam.x + (out.x - cam.x) * s; out.z = cam.z + (out.z - cam.z) * s; }
    // round the people (low ones step aside)
    for (const P of PEOPLE(v)) { const dd = Math.hypot(out.x - P[0], out.z - P[1]); if (dd < 1.0 && out.y < 2.7) { const s = 1.0 / Math.max(dd, 1e-3); out.x = P[0] + (out.x - P[0]) * s; out.z = P[1] + (out.z - P[1]) * s; } }
    out.x = clamp(out.x, -3.35, 3.35);
    return out;
  }
  // where the people are (x, z) at v, for the pack to keep off them
  function PEOPLE(v) {
    const o = [[mateoX(v), mateoZ(v)]];
    if (v < 7.4) o.push([SPEED0.x, SPEED0.z]);
    o.push([CASEOH0.x, CASEOH0.z]);
    return o;
  }

  // ---- the shots: which Kei each one hits (positions are pure functions of time, so this is fixed) ----
  const shotIdx = new Array(SHOT_T.length).fill(-1);
  const shotAt = new Map();
  const cam = new THREE.PerspectiveCamera(50, 1080 / 1920, 0.05, 500);
  function poseCam(v) { const p = camPose(v); cam.position.set(p.p.x, p.p.y, p.p.z); cam.fov = p.fov; cam.up.set(0, 1, 0); cam.lookAt(p.p.x + p.d.x, p.p.y + p.d.y, p.p.z + p.d.z); cam.rotateZ(p.roll); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); return p; }
  for (const c of COMP) if (c[4] === 'shot') { shotIdx[c[5]] = I_CP + c[0]; shotAt.set(I_CP + c[0], SHOT_T[c[5]]); }
  {
    const used = new Set();
    const ndc = new THREE.Vector3();
    for (let j = 0; j < SHOT_T.length; j++) {
      if (shotIdx[j] >= 0) continue;
      const t = SHOT_T[j];
      const p = poseCam(t);
      const want = t < B.volley0 ? 6.5 : lerp(9.5, 2.2, clamp((t - B.volley0) / (B.volley1 - B.volley0)));
      const sector = j % 3;
      let best = -1, bs = 1e9;
      for (let k = 0; k < N_PK; k++) {
        if (used.has(k) || inJob(k, 'mateo')) continue;
        if ((inJob(k, 'ring') && t < 7.9) || (inJob(k, 'glass') && t > 8.2 && t < 13.9) || (inJob(k, 'lock') && t > 15.3 && t < 21.3)) continue;
        packFree(k, t, tmpB);
        const dist = tmpB.distanceTo(V3(p.p));
        ndc.copy(tmpB).project(cam);
        if (ndc.z > 1 || Math.abs(ndc.x) > 0.88 || ndc.y > 0.62 || ndc.y < -0.8 || dist < 1.3 || dist > 16) continue;
        if (Math.abs(ndc.x) < 0.28 && ndc.y < 0.3 && ndc.y > -0.55) continue;      // (not in front of Mateo)
        let sc = Math.abs(dist - want);
        if (sector === 0 && ndc.x > -0.15) sc += 3; if (sector === 1 && ndc.x < 0.15) sc += 3; if (sector === 2 && ndc.y < 0.2) sc += 3;
        if (sc < bs) { bs = sc; best = k; }
      }
      if (best >= 0) { used.add(best); shotIdx[j] = I_PK + best; shotAt.set(I_PK + best, t); }
    }
  }

  const dummy = new THREE.Object3D();
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), lk = new THREE.Vector3(), cpv = new THREE.Vector3();
  const R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3();
  // where instance i is at v; returns its scale (0 = gone). Sets dummy's position, rotation and scale.
  function place(i, v, crew) {
    const cp = camPose(v);
    cpv.set(cp.p.x, cp.p.y, cp.p.z);
    let sc = 1, look = cpv, spin = 0, faceOff = 0;
    if (i < I_PK) {
      // ---- the swarm pouring out of the airlock behind Mateo ----
      const m = SW[i - I_SW];
      if (v > 3.9) return 0;
      const lag = m.d * m.lagk, front = mateoZ(Math.max(0, v - lag)) - 2.6;
      let z = front - m.d, x = m.x + 0.25 * wobble(v * 0.35 + m.sw, 2), y = m.y + 0.13 * Math.sin(v * 1.7 + m.ph);
      const inDoor = 1 - sst(AIRLOCK_Z - 2.0, AIRLOCK_Z + 2.5, z);
      if (inDoor > 0) { x = lerp(x, x * 0.3, inDoor); y = lerp(y, Math.min(y, 2.0), inDoor); z = Math.max(z, AIRLOCK_Z - 3.5 - m.d * 0.05); }
      const mz = mateoZ(v), dz2 = mz - z; if (dz2 < 2.2 && dz2 > -1.0 && Math.abs(x - mateoX(v)) < 1.2 && y < 2.4) z = mz - 2.2;
      pos.set(x, y, z); sc = m.sc;
    } else if (i < I_CP) {
      // ---- the pack ----
      const k = i - I_PK, m = PK[k];
      packFree(k, v, pos); sc = m.sc;
      faceOff = m.yo;
      if (m.fwd && v > B.whipEnd) { look = lk.set(pos.x * 0.3, 1.6, pos.z + 6); }
      // jobs
      let w = 0;
      if (inJob(k, 'ring') && v > B.ring0 - 0.1 && v < B.ring1 + 0.7) {
        const q = k - JOB.ring[0], a = RING_A[q] + 0.08 * Math.sin(v * 1.1 + q) + 0.35 * smooth(5.5, 7.0, v);
        const R0 = 1.12 + 0.06 * Math.sin(v * 1.3 + q * 2);
        tgt.set(SPEED0.x + R0 * Math.sin(a), 1.5 + 0.3 * ((q % 3) / 2) + 0.07 * Math.sin(v * 1.8 + q), SPEED0.z - R0 * Math.cos(a));
        w = sst(B.ring0 + q * 0.04, B.ring0 + 0.5 + q * 0.04, v) * (1 - sst(B.ring1, B.ring1 + 0.6, v));
        if (w > 0) { pos.lerp(tgt, w); if (w > 0.5) look = crew && crew.speedHead ? crew.speedHead : lk.set(SPEED0.x, 1.6, SPEED0.z); faceOff = 0; }
      } else if (inJob(k, 'glass') && v > 8.2 && v < 13.9) {
        const q = k - JOB.glass[0], g = GLASS[q], ins = INSIDE[q];
        tgt.set(g[0] + 0.02 * Math.sin(v * 1.6 + q), g[1] + 0.03 * Math.sin(v * 2.1 + q), BOOTH.z - 0.2 * m.sc);
        const pour = sst(B.burst + 0.02 + q * 0.035, B.burst + 0.4 + q * 0.035, v);
        if (pour > 0) tgt.lerp(lk.set(ins[0], ins[1], ins[2]), pour);
        w = sst(8.3 + q * 0.05, 8.95 + q * 0.05, v) * (1 - sst(12.95, 13.7, v));
        if (w > 0) { pos.lerp(tgt, w); look = pour > 0.5 && crew ? crew.kreekHead : lk.set(lerp(g[0], cpv.x, 0.6), g[1], cpv.z); faceOff = 0; }
      } else if (inJob(k, 'lock') && v > 15.3 && v < 21.3) {
        const q = k - JOB.lock[0], g = LOCK[q];
        tgt.set(g[0] + 0.03 * Math.sin(v * 1.2 + q), g[1] + 0.04 * Math.sin(v * 1.7 + q), g[2]);
        // (the door swings open: they draw back to the sides to stare at him)
        const op = sst(B.door - 0.1, B.door + 0.25, v); tgt.x += Math.sign(g[0] - JOE_DOOR.cx || 1) * 0.75 * op; tgt.z -= 0.35 * op; if (q === 2) tgt.y += 0.6 * op;
        w = sst(15.4 + q * 0.06, 16.1 + q * 0.06, v) * (1 - sst(20.5, 21.2, v));
        if (w > 0) { pos.lerp(tgt, w); look = lk.set(JOE_DOOR.cx, SLOT_Y, LOCKERS.front); if (v > B.door + 0.2) look = crew ? crew.joeHead : look; faceOff = 0; }
      } else if (inJob(k, 'mateo') && v > 34.2 && v < 37.6) {
        const q = k - JOB.mateo[0], g = MAT[q];
        tgt.set(g[0], g[1] + 0.05 * Math.sin(v * 2 + q), g[2]);
        w = sst(34.4 + q * 0.07, 35.3 + q * 0.07, v) * (1 - sst(36.6, 37.5, v));
        if (w > 0) { pos.lerp(tgt, w); if (w > 0.5) look = crew ? crew.mateoHead : look; faceOff = 0.2 * Math.sin(q); }
      }
    } else {
      // ---- the companions at the edges of the frame ----
      const c = COMP[i - I_CP];
      const [, slot, tIn, tOut, how] = c;
      if (v < tIn || (how === 'shot' && v >= tOut + 0.03)) return 0;
      const [x0, y0, d0] = SLOTS[slot];
      // (in a close-up they move out to the sides, off the frame, rather than fill it)
      const dEff = Math.max(0.3, Math.min(d0, 0.78 * cp.f));
      // (how far out of the frame: none at its own depth, all the way out once it would be closer than half of it)
      const out1 = 1 - clamp((dEff / d0 - 0.5) / 0.4);
      let xn = x0, yn = y0, d = dEff;
      // sliding in from off the frame
      const inK = tIn < 0 ? 1 : sst(tIn, tIn + 0.6, v);
      xn += Math.sign(x0) * 0.9 * (1 - inK);
      // knocked away, spinning
      if (how === 'spin' && v > tOut) { const u = v - tOut; xn += 1.4 * u; yn += 0.5 * u; d += 4.0 * u; spin = 16 * u; if (u > 1.0) return 0; }
      // a slow float
      xn += 0.025 * Math.sin(v * 0.9 + i); yn += 0.03 * Math.sin(v * 1.3 + i * 2);
      F.set(cp.d.x, cp.d.y, cp.d.z).normalize();
      R.crossVectors(F, U.set(0, 1, 0)).normalize(); U.crossVectors(R, F);
      // (the roll)
      if (cp.roll) { const cr = Math.cos(cp.roll), sr = Math.sin(cp.roll); const r2 = R.clone().multiplyScalar(cr).addScaledVector(U, sr); U.multiplyScalar(cr).addScaledVector(R, -sr); R.copy(r2); }
      const tanV = Math.tan(cp.fov * Math.PI / 360), tanH = tanV * 1080 / 1920;
      sc = 0.86;
      const lat = lerp(xn * d * tanH, Math.sign(x0) * (d * tanH + 0.45 * sc + 0.08), out1);
      pos.copy(cpv).addScaledVector(F, d).addScaledVector(R, lat).addScaledVector(U, yn * d * tanV);
      // (each one's face turned three-quarters to the lens)
      look = lk.copy(cpv).addScaledVector(R, -Math.sign(x0) * 0.9 * d);
    }
    // shot?
    const tShot = shotAt.get(i);
    if (tShot !== undefined && v >= tShot + 0.03) return 0;
    dummy.position.copy(pos);
    const dx = look.x - pos.x, dz = look.z - pos.z, dy = look.y - pos.y;
    const yaw = Math.atan2(dx, dz) + faceOff;
    const pitch = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.6;
    dummy.rotation.set(pitch + 0.04 * Math.sin(v * 1.3 + i), yaw + 0.05 * Math.sin(v * 0.9 + i * 2.1) + spin, 0.07 * Math.sin(v * 1.1 + i * 0.7) + spin * 0.3, 'YXZ');
    dummy.scale.setScalar(Math.max(sc, 1e-4));
    return sc;
  }

  return {
    meshHi, meshLo, mat, shotIdx,
    // where instance i is at v
    posAt(i, v, out) { place(i, v, null); return out.copy(dummy.position); },
    frame(v, s, crew, camera) {
      const camP = camera.position;
      const kpx = 1920 / (2 * Math.tan(camera.fov * Math.PI / 360));
      let nh = 0, nl = 0;
      const DBG = typeof location !== 'undefined' ? (new URLSearchParams(location.search).get('dbg') || '') : '';
      for (let i = 0; i < N_KEIS; i++) {
        if ((DBG.includes('nocomp') && i >= I_CP) || (DBG.includes('nopack') && i >= I_PK && i < I_CP)) continue;
        const sc = place(i, v, crew);
        if (sc <= 0.001) continue;
        dummy.updateMatrix();
        const d = dummy.position.distanceTo(camP);
        const px = 0.92 * sc * kpx / Math.max(d, 0.1);
        if (px > 110) meshHi.setMatrixAt(nh++, dummy.matrix); else meshLo.setMatrixAt(nl++, dummy.matrix);
      }
      meshHi.count = nh; meshLo.count = nl;
      meshHi.instanceMatrix.needsUpdate = true; meshLo.instanceMatrix.needsUpdate = true;
    },
    // where shot j's Kei is when it is hit (for the bolt and the coins)
    shotPos(j, out) {
      if (shotIdx[j] < 0) return out.set(0, 3, camZ(SHOT_T[j]) + 6);
      place(shotIdx[j], SHOT_T[j] - 0.001, null); return out.copy(dummy.position);
    },
  };
}
export { FACE, HX, HY, HZ };
// the head alone (for Joe's face in the pod): the same ellipsoid with the face pushed out, aPart = 0 so the face shader runs
export function buildKeiHead(seg) {
  const head = new THREE.SphereGeometry(1, Math.round(seg * 1.33), seg);
  const P = head.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (z > 0) z += FACE(x * 1.08, y) * sst(0.05, 0.45, z); else z = 0.0;     // (a mask: no back, his own hair shows behind)
    P.setXYZ(i, x * HX, y * HY, z * HZ);
  }
  head.computeVertexNormals();
  head.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(P.count).fill(0), 1));
  head.deleteAttribute('uv');
  return head;
}
