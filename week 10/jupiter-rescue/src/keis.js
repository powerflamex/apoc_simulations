// The Keis: a shiny gold house key as tall as a person, floating upright (the round head with its ring at the top, the toothed
// blade hanging down), with a bored face sculpted into the gold of the head: heavy half-closed eyes, a broad nose, big closed
// lips. The face is a height field FACE(x, y) over the head's front: the mesh is pushed out by it (the outline), and the
// fragment shader takes its normal and its dark creases from the same function per pixel (so the eye slits and the line of
// the lips stay crisp at any distance). One InstancedMesh holds them all; frame() places every one from the timeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth, clamp, lerp, keys, rng, wobble } from './util.js';
import { B, CAM0, AIRLOCK_Z, LOCKERS, BOOTH, JOE_DOOR, HATCH, SPEED0, KREEK_IN, JOE_WALK, MATEO_RUN, DRAG, frontZ, mateoZ, mateoX, path, joeXAtZ, SHOTS, CREW } from './timeline.js';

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
// RING: 11 round Speed (shot one by one, nearest first). BOOTH: 16 packed in Kreek's booth, faces on the glass. GUARD: the one
// staring at Joe's locker door. LOIT: ~190 idle ones spread down the corridor (they snap their faces to you at the turn, drift
// nearer and rise under the roof; the low ones by the lockers part round Joe; any in Mateo's way step aside). SWARM: the main
// body, pouring out of the far airlock behind Mateo from 0:00; its front presses on the pod's door at the end.
const N_RING = 11, N_BOOTH = 16, N_LOIT = 190, N_SWARM = 380;
const I_RING = 0, I_BOOTH = I_RING + N_RING, I_GUARD = I_BOOTH + N_BOOTH, I_LOIT = I_GUARD + 1, I_SWARM = I_LOIT + N_LOIT;
export const N_KEIS = I_SWARM + N_SWARM;
const roofY = (x) => 3.2 + 2.3 * Math.sqrt(Math.max(0, 1 - (x / 4) ** 2));

// the ring: angles from the side facing you (0 = toward you); a gap in front so Speed shows
const RING_A = Array.from({ length: N_RING }, (_, k) => (40 + k * (280 / (N_RING - 1))) * Math.PI / 180);
const RING_ORDER = RING_A.map((a, k) => [Math.cos(a), k]).sort((p, q) => q[0] - p[0]).map((p) => p[1]);   // nearest first

export function makeKeis(scene) {
  const geoHi = buildKei(56), geoLo = buildKei(22);
  const mat = makeKeiMaterial();
  const meshHi = new THREE.InstancedMesh(geoHi, mat, N_KEIS), meshLo = new THREE.InstancedMesh(geoLo, mat, N_KEIS);
  for (const m of [meshHi, meshLo]) { m.frustumCulled = false; m.castShadow = false; m.count = 0; scene.add(m); }
  const r = rng(2013);

  // ---- the booth: a front layer with faces on the glass round Kreek, a second layer behind ----
  const BO = [];
  const front = [[-3.12, 1.42], [-1.84, 1.38], [-3.1, 2.48], [-2.3, 2.62], [-1.7, 2.42], [-2.72, 2.06], [-1.95, 2.0]];
  for (const [x, y] of front) BO.push({ x, y, z: BOOTH.z - 0.42 - r() * 0.05, sc: 0.84 + r() * 0.05, ph: r() * 6.3 });
  while (BO.length < N_BOOTH) BO.push({ x: lerp(BOOTH.x0 + 0.5, BOOTH.x1 - 0.5, r()), y: 1.3 + r() * 1.5, z: lerp(BOOTH.z - 1.0, BOOTH.back + 0.5, r()), sc: 0.8 + r() * 0.08, ph: r() * 6.3 });
  // they pop in a chain after the window shot (front ones first)
  BO.forEach((b, k) => { b.pop = B.burst + 0.02 + k * 0.032; });

  // ---- the idle ones down the corridor ----
  const lanes = [
    // [a, b, radius]: sightlines kept clear (camera -> booth window, camera -> Joe's door)
    [new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z), new THREE.Vector3(-2.5, 1.9, BOOTH.z), 1.45],
    [new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z), new THREE.Vector3(1.4, 1.7, LOCKERS.z + 0.4), 1.4],
  ];
  // camera -> Mateo at 0:00-0:03: a cone (just wider than his body with his arms up at his end; one Kei wide at yours)
  const mLane = [new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z), new THREE.Vector3(mateoX(1.5), 1.75, mateoZ(1.5)), 0.5, 1.35];
  const segD = (p, a, b) => { const ab = b.clone().sub(a), t = clamp(p.clone().sub(a).dot(ab) / ab.lengthSq()); return { d: p.distanceTo(a.clone().addScaledVector(ab, t)), q: a.clone().addScaledVector(ab, t), t }; };
  const LO = [];
  let guard = 0;
  while (LO.length < N_LOIT && guard++ < 20000) {
    const z = lerp(-14.5, -58.5, Math.pow(r(), 0.9)); let x = (r() * 2 - 1) * 3.2;
    const high = r() < 0.3;
    const lowBand = !high && z < -18 && z > -47.5;
    let y = high ? Math.min(3.7 + r() * 0.9, roofY(x) - 0.75) : lowBand ? 1.45 + r() * 0.55 : 1.35 + r() * 1.65;
    const p = new THREE.Vector3(x, y, z);
    if (x < BOOTH.x1 + 0.6 && z > BOOTH.back - 0.7 && z < BOOTH.z + 0.8) continue;                // the booth
    if (x > LOCKERS.x0 - 1.1 && z > LOCKERS.z - 1.2 && z < LOCKERS.z + 1.6) continue;              // the lockers and the guard
    if (Math.abs(x - SPEED0.x) < 2.2 && z > -16) continue;
    // (in a sightline only the high ones may hang: their blades end above it)
    let bad = false;
    for (const [a, b, rad] of lanes) { const q = segD(p, a, b); if (q.d < rad && !(y - q.q.y > 1.95)) {
      // a low one by the lockers' line: moved sideways out of it (it closes in on Joe's way out later)
      if (b.z < -35 && z < -18 && z > -47.5) { const dx = p.x - q.q.x; p.x = q.q.x + Math.sign(dx || 1) * (rad + 0.1); if (Math.abs(p.x) > 3.3 || segD(p, lanes[0][0], lanes[0][1]).d < lanes[0][2]) bad = true; }
      else bad = true; } }
    // (in the cone to Mateo: the low ones moved sideways out of it)
    { const [a, b, r0, r1] = mLane, q = segD(p, a, b), rad = lerp(r0, r1, q.t);
      if (q.d < rad && !(y - q.q.y > 2.1)) { const dx = p.x - q.q.x; p.x = q.q.x + Math.sign(dx || 1) * (rad + 0.15); if (Math.abs(p.x) > 3.3) bad = true;
        for (const [a2, b2, rad2] of lanes) if (segD(p, a2, b2).d < rad2 && !(y - segD(p, a2, b2).q.y > 1.95)) bad = true; } }
    if (bad) continue;
    x = p.x;
    const low = !high && z < -18 && z > -47.5;                    // stays low by the lockers (parts round Joe), rises after he passes
    LO.push({ x, y, z, low, sc: 0.8 + r() * 0.14, ph: r() * 6.3, yaw0: (r() * 2 - 1) * Math.PI, yawS: (r() - 0.5) * 0.5,
      hy: Math.max(y, Math.min(3.65 + r() * 1.1, roofY(x) - 0.75)), rise0: low ? 0 : B.turn + 0.4 + r() * 1.2, drift: 0.42 + r() * 0.2 });
  }
  // the low ones rise once Joe has walked 3 m past them (or by 23.4 at the latest)
  LO.forEach((m, k) => { if (!m.low) return; let t = B.joeOut; while (t < 23.5 && path(JOE_WALK, t).z < m.z + 6.0) t += 0.05; m.rise0 = Math.min(t, 23.5 + (k % 5) * 0.1); });
  // ---- the swarm (front layer + deep layers, as in the first video) ----
  const SW = [];
  for (let i = 0; i < N_SWARM; i++) {
    const fr = i < 150;
    SW.push({ x: (r() * 2 - 1) * 3.25, y: 1.25 + r() * (fr ? 2.4 : 3.1), d: fr ? Math.pow(r(), 1.2) * 2.6 : 2.6 + Math.pow(r(), 1.5) * 17,
      ph: r() * 6.28, sc: 0.82 + r() * 0.14, sw: r() * 10, lagk: 0.04 + r() * 0.05 });
  }
  // the ones that end up pressed on the pod's door (a staggered grid round the porthole, the middle one in it)
  const WALL = [];
  { const cx = HATCH.x, cy = HATCH.y + 0.46; let q = 0;
    const spots = [[0, 0]]; for (let row = -2; row <= 2; row++) for (let col = -3; col <= 3; col++) if (row || col) spots.push([col * 0.74 + (row & 1) * 0.37, row * 0.82]);
    for (const [dx, dy] of spots) { if (q >= 26) break; SW[q].wall = { x: cx + dx, y: cy + dy - 0.05, z: HATCH.z - 0.55 - (q === 0 ? 0 : 0.1 + 0.15 * ((q * 7) % 3)) }; q++; } }

  const tmpP = new THREE.Vector3();
  function joeAt(v) { const p = path(JOE_WALK, v); return p; }
  // the idle ones: where loiterer k is at v
  function loitPos(k, v, out) {
    const m = LO[k];
    let x = m.x + 0.12 * Math.sin(v * 0.3 + m.ph), y = m.y + 0.1 * Math.sin(v * 1.4 + m.ph), z = m.z;
    // after the turn they drift nearer
    const dz = v > B.turn ? m.drift * (v - B.turn) * (v - B.turn) / (v - B.turn + 2.0) : 0;
    z = Math.min(z + dz, -3.6 - (k % 7) * 0.4);
    // they rise under the roof (the near ones soon after the turn; the low ones by the lockers once Joe is past them)
    const rise0 = m.rise0;
    const ry = sst(rise0, rise0 + 1.5, v);
    y = lerp(y, m.hy + 0.08 * Math.sin(v * 1.2 + m.ph), ry);
    // when his door opens the low ones close in on his way out; as he walks they stand aside ~1 m from him (an aisle)
    // and close up again behind him; the ones still ahead of him keep out of your line to him
    if (m.low && v > 19.2) {
      const px = joeXAtZ(z), j = joeAt(Math.max(v, B.joeOut));
      const side = m.x > px ? 1 : -1;
      const open = sst(j.z - 3.2, j.z - 1.2, z) * (1 - sst(j.z + 1.5, j.z + 3.0, z));
      const hw = lerp(0.32 + 0.3 * ((k * 0.37) % 1), 1.0 + 0.55 * ((k * 0.618) % 1), open);
      const c = sst(19.3, 20.6, v) * (1 - ry);
      x = lerp(x, px + side * hw, c);
      if (v > B.joeOut && v < 25.0 && z > j.z + 0.3) {
        const lx = lerp(CAM0.x, j.x, (z - CAM0.z) / (j.z - CAM0.z)), off = x - lx;
        if (Math.abs(off) < 1.6) x = lerp(x, lx + Math.sign(off || 1) * 1.6, sst(j.z + 0.3, j.z + 1.6, z) * (1 - ry));
      }
    }
    // Mateo coming through: the idle ones in his way (low enough to touch him) step aside as he nears
    if (v < B.stumble && y < 3.3) {
      const ahead = z - mateoZ(v);
      if (ahead > -1.2 && ahead < 4.5) {
        const mx = mateoX(v), off = x - mx, w = sst(-1.2, -0.3, ahead) * (1 - sst(2.6, 4.5, ahead));
        if (Math.abs(off) < 1.05) x = lerp(x, mx + Math.sign(off || 1) * 1.05, w);
      }
    }
    // once the phone is back on him (tele), nothing low stays in your line to him
    if (v > B.mateoBack - 0.1 && v < B.podIn && y < 3.4 && z > mateoZ(v) + 0.8) {
      const lx = lerp(CAM0.x, mateoX(v), (z - CAM0.z) / (mateoZ(v) - CAM0.z)), off = x - lx;
      if (Math.abs(off) < 1.7) x = lerp(x, lx + Math.sign(off || 1) * 1.7, sst(B.mateoBack - 0.1, B.mateoBack + 0.2, v));
    }
    x = clamp(x, -3.4, 3.4);
    return out.set(x, y, z);
  }
  // the swarm member i at v (without its end role)
  function swarmPos(i, v, out) {
    const m = SW[i];
    const lag = m.d * m.lagk;
    let z = frontZ(v - lag) - m.d;
    let x = m.x + 0.25 * wobble(v * 0.35 + m.sw, 2), y = m.y + 0.13 * Math.sin(v * 1.7 + m.ph);
    const inDoor = 1 - sst(AIRLOCK_Z - 2.0, AIRLOCK_Z + 2.5, z);
    if (inDoor > 0) { x = lerp(x, x * 0.3, inDoor); y = lerp(y, Math.min(y, 2.0), inDoor); z = Math.max(z, AIRLOCK_Z - 3.5 - m.d * 0.05); }
    // round Mateo: the front never closes on him (a gap round his body)
    const mz = mateoZ(v);
    if (v > B.mateoOut && v < B.podIn + 0.3) { const dz2 = mz - z; if (dz2 < 2.2 && dz2 > -1.0 && Math.abs(x - mateoX(v)) < 1.2 && y < 2.4) z = mz - 2.2; }
    z = Math.min(z, 0.95);
    return out.set(x, y, z);
  }
  function ringPos(k, v, out) {
    const a = RING_A[k] + 0.06 * Math.sin(v * 0.8 + k);
    const R = 1.32 + 0.05 * Math.sin(v * 1.1 + k * 2);
    return out.set(SPEED0.x + R * Math.sin(a), 1.52 + 0.22 * ((k % 3) / 2) + 0.06 * Math.sin(v * 1.6 + k), SPEED0.z + R * Math.cos(a));
  }
  const GUARD = { x: 0.98, y: 1.7, z: LOCKERS.z + 0.6 };

  // ---- the shots: which Kei each one hits (positions are pure functions of time, so this is fixed) ----
  const shotIdx = new Array(SHOTS.length).fill(-1);
  const shotAt = new Map();      // instance -> time it pops
  {
    const used = new Set();
    for (let j = 0; j < SHOTS.length; j++) {
      const S = SHOTS[j];
      if (S.kind === 'ring') { shotIdx[j] = I_RING + RING_ORDER[S.k]; }
      else if (S.kind === 'guard') shotIdx[j] = I_GUARD;
      else if (S.kind === 'volley' || S.kind === 'cover') {
        // over Mateo's head: the nearest hanging one 2-6 m behind and above him; later the swarm's front
        const mz = mateoZ(S.t);
        let best = -1, bd = 1e9;
        const want = S.kind === 'volley' ? new THREE.Vector3(0.2 + 1.6 * Math.sin(j * 2.1), 3.9, mz - 3.0 - (j % 3)) : new THREE.Vector3(1.4 * Math.sin(j * 1.7), 2.2, frontZ(S.t) - 0.3);
        if (S.kind === 'volley' && j % 3 !== 2) {
          for (let k = 0; k < N_LOIT; k++) { if (used.has(I_LOIT + k)) continue; loitPos(k, S.t, tmpP); if (tmpP.y < 3.0) continue; const d = tmpP.distanceTo(want); if (d < bd) { bd = d; best = I_LOIT + k; } }
        }
        if (best < 0 || bd > 5) {
          best = -1; bd = 1e9;
          for (let i = 0; i < N_SWARM; i++) { if (used.has(I_SWARM + i) || SW[i].wall) continue; swarmPos(i, S.t, tmpP); const d = tmpP.distanceTo(want) + Math.max(0, SW[i].d - 1.5) * 2; if (d < bd) { bd = d; best = I_SWARM + i; } }
        }
        shotIdx[j] = best;
      }
      if (shotIdx[j] >= 0) { used.add(shotIdx[j]); shotAt.set(shotIdx[j], S.t); }
    }
  }

  const dummy = new THREE.Object3D();
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), look = new THREE.Vector3();
  const sp = new THREE.Vector3();
  // where instance i is at v (and where it looks, its scale)
  function place(i, v, camPos, crew) {
    let sc = 1, lk = camPos, yawOverride = null;
    if (i < I_BOOTH) {
      const k = i - I_RING;
      ringPos(k, v, pos); sc = 0.96 + 0.04 * ((k * 7) % 3) / 2;
      lk = crew && crew.speedHead ? crew.speedHead : sp.set(SPEED0.x, 1.6, SPEED0.z);
    } else if (i < I_GUARD) {
      const b = BO[i - I_BOOTH];
      pos.set(b.x + 0.03 * Math.sin(v * 1.3 + b.ph), b.y + 0.04 * Math.sin(v * 1.7 + b.ph), b.z);
      sc = b.sc; if (v >= b.pop) sc = 0;
    } else if (i === I_GUARD) {
      pos.set(GUARD.x + 0.015 * Math.sin(v * 0.9), GUARD.y + 0.03 * Math.sin(v * 1.4), GUARD.z);
      sc = 1.02; yawOverride = 1.32;      // (staring at the door, in profile)
    } else if (i < I_SWARM) {
      const k = i - I_LOIT, m = LO[k];
      loitPos(k, v, pos); sc = m.sc;
      // idle: each faces its own way, slowly turning; at 0:14 they all snap to you at once
      const snap = sst(B.turn, B.turn + 0.12, v);
      if (snap < 1) {
        const idleYaw = m.yaw0 + m.yawS * Math.sin(v * 0.4 + m.ph);
        const toCam = Math.atan2(camPos.x - pos.x, camPos.z - pos.z);
        let d = toCam - idleYaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        yawOverride = idleYaw + d * snap;
      }
    } else {
      const k = i - I_SWARM, m = SW[k];
      swarmPos(k, v, pos); sc = m.sc;
      if (v < B.airlock + 0.05 && pos.z < AIRLOCK_Z + 0.3) sc = 0;
      if (m.wall && v > B.drag + 0.6) {
        const w = m.wall, kk = sst(B.drag + 0.6, B.slam + 0.1, v);
        tgt.set(w.x + 0.02 * Math.sin(v * 2 + k), w.y + 0.03 * Math.sin(v * 1.9 + k * 1.7), w.z);
        pos.lerp(tgt, kk); sc = lerp(sc, 0.86, kk);
      }
    }
    const tShot = shotAt.get(i);
    if (tShot !== undefined && v >= tShot + 0.03) sc = 0;
    dummy.position.copy(pos);
    const dx = lk.x - pos.x, dz = lk.z - pos.z, dy = lk.y - pos.y;
    let yaw = yawOverride !== null ? yawOverride : Math.atan2(dx, dz);
    const pitch = yawOverride !== null && i !== I_GUARD ? 0 : -Math.atan2(dy, Math.hypot(dx, dz)) * 0.6;
    dummy.rotation.set(pitch + 0.04 * Math.sin(v * 1.3 + i), yaw + 0.05 * Math.sin(v * 0.9 + i * 2.1), 0.07 * Math.sin(v * 1.1 + i * 0.7), 'YXZ');
    dummy.scale.setScalar(Math.max(sc, 1e-4));
    return sc;
  }

  return {
    meshHi, meshLo, mat, LO, SW, shotIdx,
    // where instance i is at v
    posAt(i, v, out, camPos = new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z)) { place(i, v, camPos, null); return out.copy(dummy.position); },
    frame(v, s, crew, camera) {
      const camPos = camera.position;
      const kpx = 1920 / (2 * Math.tan(camera.fov * Math.PI / 360));
      let nh = 0, nl = 0;
      for (let i = 0; i < N_KEIS; i++) {
        const sc = place(i, v, camPos, crew);
        if (sc <= 0.001) continue;
        dummy.updateMatrix();
        // the detailed mesh only where a head is big on screen
        const d = dummy.position.distanceTo(camPos);
        const px = 0.92 * sc * kpx / Math.max(d, 0.1);
        if (px > 110) meshHi.setMatrixAt(nh++, dummy.matrix); else meshLo.setMatrixAt(nl++, dummy.matrix);
      }
      meshHi.count = nh; meshLo.count = nl;
      meshHi.instanceMatrix.needsUpdate = true; meshLo.instanceMatrix.needsUpdate = true;
    },
    // where shot j's Kei is when it is hit (for the bolt and the coins); window shots hit the glass
    shotPos(j, out) {
      const S = SHOTS[j];
      if (S.kind === 'window') return out.set(lerp(BOOTH.wx0 + 0.4, BOOTH.wx1 - 0.4, [0.3, 0.7, 0.15, 0.55][S.k]), [1.9, 2.3, 1.6, 2.0][S.k], BOOTH.z + 0.1);
      if (shotIdx[j] < 0) return out.set(0, 3, -30);
      place(shotIdx[j], S.t, new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z), null); return out.copy(dummy.position);
    },
    // the booth's Keis and when each pops (for the jackpot)
    booth: BO,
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
