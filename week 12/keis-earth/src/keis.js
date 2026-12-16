// The Keis: a shiny gold house key as tall as a person, floating upright (the round head with its ring at the top, the toothed
// blade hanging down), with a bored face sculpted into the gold of the head: heavy half-closed eyes, a broad nose, big closed
// lips. The face is a height field FACE(x, y) over the head's front: the mesh is pushed out by it (the outline), and the
// fragment shader takes its normal and its dark creases from the same function per pixel (so the eye slits and the line of
// the lips stay crisp at any distance). One InstancedMesh holds them all; frame() places every one from the timeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth, clamp, lerp, keys, rng, wobble } from './util.js';
import { B, CAM0, frontZ, SHOTS, LENS_SHOT, STALLS, BUSSTOP, POD_REST, groundY, T_END, OFF, LS } from './timeline.js';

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

// ---------------- the swarm ----------------
// roles by index: 0 the first face out of the hatch; 1 the one that comes to your lens; WALL the wall of faces at the end;
// STALL the ones that sweep the food stalls; BUS the ones that flow over the bus; the rest. Every Kei's place is a pure
// function of scene time: inside the pod -> up out of the hatch in a gold fountain -> the cloud over the plaza (with its
// group's errand) -> the wave toward you -> (the lane that opens for CaseOh) -> the wall.
export const N = 520;
const FIRST = 0, LENS = 1, WALL = [2, 36], STALLG = [36, 156], BUSG = [156, 246];
// (Dec 12) the dozen already rising behind the pod on frame 0; the one that dives at your lens (~0:07); the second face at
// the lens; the one CaseOh blasts right in front of you
const EARLY = [246, 258], SWOOP = 258, LENS2 = 259, BURSTK = 260, REST0 = 261;
const FIRST_SC = 1.65;
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const bez = (a, b, c, u, out) => out.set(
  (1 - u) * (1 - u) * a.x + 2 * u * (1 - u) * b.x + u * u * c.x,
  (1 - u) * (1 - u) * a.y + 2 * u * (1 - u) * b.y + u * u * c.y,
  (1 - u) * (1 - u) * a.z + 2 * u * (1 - u) * b.z + u * u * c.z);
const cloudC = (t) => v3(keys([[11, 0.6], [14, -2], [17, 2], [22, 3]], t), keys([[11, 6.5], [14, 8.5], [17, 9.5], [22, 8.5]], t), keys([[11, -44], [14, -46], [17, -47.5], [22, -45]], t));
const cloudS = (t) => v3(keys([[11.5, 3], [14, 13], [18, 17]], t), keys([[11.5, 2.5], [14, 4.5], [18, 5.2]], t), keys([[11.5, 3], [14, 8], [18, 10]], t));

export function makeSwarm(scene, { pod, busAt, caseoh }) {
  const geo = buildKei(40);
  const mat = makeKeiMaterial();
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const r = rng(2011);
  const M = [];
  for (let i = 0; i < N; i++) {
    let c; do { c = v3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); } while (c.lengthSq() > 1);
    M.push({
      te: 11.0 + 1.9 * Math.pow(r(), 0.85), c, up: 5.5 + r() * 4,
      fx: r() * 2 - 1, fy: r(), fd: Math.pow(r(), 1.3), w: B.wave0 + r() * 0.9,
      ph: r() * 6.28, sw: r() * 10, sc: 0.84 + r() * 0.14,
    });
  }
  M[FIRST].te = B.pour;
  // the dozen behind the pod: each rises slowly from behind it (from ~7 s story time), then joins the pour
  for (let i = EARLY[0]; i < EARLY[1]; i++) {
    const k = i - EARLY[0], m = M[i];
    m.e0 = 6.4 + (k % 6) * 0.3 + r() * 0.2;
    m.ex = -1.7 + ((k * 7) % 12) / 11 * 4.4 + (r() - 0.5) * 0.4;
    m.ez = -47.6 - r() * 3.2;
    m.ey = 3.4 + ((k * 5) % 12) / 11 * 3.6;
    m.te = B.pour + 0.1 + r() * 0.6;
  }
  // the wall of faces: three staggered layers in front of you
  const WALLP = [];
  for (const [z, cols, rows, x0, dx, y0, dy] of [[-2.5, 2, 3, -0.5, 1.0, 1.55, 1.05], [-3.7, 3, 4, -1.15, 1.15, 1.0, 1.05], [-5.1, 4, 4, -2.1, 1.4, 1.2, 1.15]])
    for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) if (WALLP.length < WALL[1] - WALL[0]) WALLP.push(v3(x0 + a * dx + (b % 2) * 0.25, y0 + b * dy, z - 0.15 * ((a + b) % 2)));
  // the ones CaseOh shoots: near the front, in front of him, at chest to head height
  const cand = [];
  for (let i = REST0; i < N; i++) { const m = M[i]; const x = m.fx * 17; if (m.fd < 0.12 && x > -2.6 && x < 3.4 && m.fy > 0.05 && m.fy < 0.45) cand.push(i); }
  const SHOT_IDX = SHOTS.map((_, j) => cand[(j * 7) % cand.length]);
  SHOT_IDX[LENS_SHOT] = BURSTK;
  // (no Kei shot twice)
  const used = new Set([BURSTK]); for (let j = 0; j < SHOT_IDX.length; j++) { if (j === LENS_SHOT) continue; let k = j; while (used.has(SHOT_IDX[j]) && k < j + cand.length) { k++; SHOT_IDX[j] = cand[(k * 7) % cand.length]; } used.add(SHOT_IDX[j]); }
  const shotOf = new Map(SHOT_IDX.map((i, j) => [i, j]));

  const cam = v3(CAM0.x, CAM0.y, CAM0.z);
  const A = v3(0, 0, 0), Bc = v3(0, 0, 0), Cc = v3(0, 0, 0), T = v3(0, 0, 0), L = v3(0, 0, 0);
  // the cloud place of Kei i at t
  const cloudAt = (i, t, out) => {
    const m = M[i], C = cloudC(t), S = cloudS(t);
    return out.set(C.x + m.c.x * S.x + 0.5 * wobble(t * 0.4 + m.sw, 2), C.y + m.c.y * S.y + 0.3 * Math.sin(t * 1.3 + m.ph), C.z + m.c.z * S.z + 0.5 * wobble(t * 0.33 + m.sw, 5));
  };
  const frontAt = (i, t, out) => {
    const m = M[i], fz = frontZ(t);
    const W = fz > -10 ? lerp(5.5, 17, clamp((-fz - 3) / 7)) : 17;
    const x = m.fx * (W + m.fd * 8);
    const z = fz - m.fd * 16;
    return out.set(x + 0.3 * wobble(t * 0.5 + m.sw, 3), groundY(x, z) + 0.95 + m.fy * 5.2 + 0.12 * Math.sin(t * 1.6 + m.ph), z);
  };
  // the first face: u = 0 inside the hatch .. 1 all out (its face a metre above the hatch, leaning out at you)
  const firstAt = (u, t, o) => {
    const hp = pod.hatchP, hn = pod.hatchN;
    o.copy(hp).addScaledVector(hn, lerp(-0.3, 0.55, u)); o.y += lerp(-0.15, 1.2, u); o.x += 0.34;
    o.y += 0.04 * Math.sin(t * 1.5);
    return o;
  };
  // the dozen behind the pod: up from behind it, swaying
  const earlyAt = (m, t, o) => {
    const u = smooth(m.e0, m.e0 + 4.2, t);
    return o.set(m.ex + 0.25 * wobble(t * 0.5 + m.sw, 2), lerp(0.2, m.ey, Math.pow(u, 0.8)) + 0.12 * Math.sin(t * 1.4 + m.ph), m.ez);
  };
  // where Kei i is at t (s = its scale; look: what it faces)
  function place(i, t, out) {
    const m = M[i];
    let sc = m.sc, look = cam;
    const hp = pod.hatchP, hn = pod.hatchN;
    if (i === FIRST && t < m.te) {
      // the first face: up out of the hatch (halfway out on frame 0), all out by ~10.3, stares at the crowd
      const u = 0.5 * smooth(B.face, OFF, t) + 0.5 * smooth(OFF, OFF + 1.3, t);
      firstAt(u, t, out);
      return { sc: FIRST_SC * smooth(B.face - 0.2, B.face, t), look };
    }
    if (i >= EARLY[0] && i < EARLY[1] && t < m.te) { earlyAt(m, t, out); return { sc: sc * smooth(m.e0, m.e0 + 0.3, t), look }; }
    if (t < m.te) { out.copy(hp); return { sc: 0, look }; }
    // the gold fountain
    const tEnd = m.te + 1.7;
    cloudAt(i, tEnd, Cc);
    if (t < tEnd) {
      const u = 1 - Math.pow(1 - (t - m.te) / 1.7, 1.7);
      if (i === FIRST) firstAt(1, m.te, A); else if (m.e0) earlyAt(m, m.te, A); else A.copy(hp);
      if (m.e0) { Bc.copy(A); Bc.y += 3; } else { Bc.copy(hp).addScaledVector(hn, 2.2); Bc.y += m.up; }
      bez(A, Bc, Cc, u, out);
      if (i === FIRST) sc = lerp(FIRST_SC, sc, u);
      else if (!m.e0) sc *= smooth(m.te, m.te + 0.18, t) * 0.7 + 0.3;
    } else cloudAt(i, t, out);
    // errands
    if (i >= STALLG[0] && i < STALLG[1]) {
      const k = smooth(12.65, 13.3, t) * (1 - smooth(15.1, 16.2, t));
      if (k > 0) {
        const xs = lerp(-4.0, -18.5, smooth(13.0, 14.7, t));
        T.set(xs + m.c.x * 3.4 + 0.4 * wobble(t * 0.9 + m.sw, 1), 0.9 + (m.c.y * 0.5 + 0.5) * 3.2, -52.6 + m.c.z * 4.8);
        out.lerp(T, k);
      }
    }
    if (i >= BUSG[0] && i < BUSG[1]) {
      const k = smooth(20.3, 20.95, t) * (1 - smooth(22.3, 23.3, t));
      if (k > 0) {
        const b = busAt(t);
        const ox = m.c.x * 2.2 + (m.c.x < -0.6 ? -1.8 : 0), oz = m.c.z * 7.5, oy = 0.4 + (m.c.y * 0.5 + 0.5) * 4.6;
        const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
        T.set(b.x + ox * c + oz * s, oy, b.z - ox * s + oz * c);
        // a share swept over the bus stop too
        if (m.c.x < -0.6) T.x = lerp(T.x, BUSSTOP.x + m.c.z * 1.2, smooth(20.9, 21.3, t));
        out.lerp(T, k);
      }
    }
    // the wave
    if (t > m.w) { frontAt(i, t, T); out.lerp(T, smooth(m.w, m.w + 1.5, t)); }
    // the one that comes to your lens
    if (i === LENS && t > B.lens - 0.6) {
      const a = smooth(B.lens - 0.6, B.lens + 0.6, t), b = smooth(B.lensOff, B.lensOff + 0.9, t);
      T.set(0.02 - 0.26 * smooth(B.lens2 - 0.4, B.lens2 + 0.4, t) + 0.03 * Math.sin(t * 1.1), CAM0.y - 0.08 - 0.06 * smooth(B.lens2 - 0.4, B.lens2 + 0.4, t) + 0.025 * Math.sin(t * 1.7), -1.75);
      out.lerp(T, a * (1 - b));
      if (b > 0) { L.set(3.2, 3.4, -3.0); out.lerp(L, b * (1 - smooth(B.lensOff + 0.9, B.lensOff + 2.5, t))); }
    }
    // the second face at the lens: slides in beside the first, both stare; off with it
    if (i === LENS2 && t > B.lens2 - 0.7) {
      const a = smooth(B.lens2 - 0.7, B.lens2 + 0.4, t), b = smooth(B.lensOff + 0.1, B.lensOff + 1.0, t);
      T.set(0.42 + 0.03 * Math.sin(t * 1.3), CAM0.y + 0.22 + 0.025 * Math.sin(t * 1.9), -2.55);
      out.lerp(T, a * (1 - b));
      if (b > 0) { L.set(-3.0, 3.6, -3.4); out.lerp(L, b * (1 - smooth(B.lensOff + 1.0, B.lensOff + 2.6, t))); }
    }
    // the dive at your lens (~0:07): out of the cloud, brakes a metre and a half in front of you, stares, whips past on the left
    if (i === SWOOP && t > B.swoop - 0.75 && t < B.swoop + 0.6) {
      const a = smooth(B.swoop - 0.75, B.swoop - 0.15, t);
      const h = smooth(B.swoop + 0.12, B.swoop + 0.42, t);
      T.set(lerp(0.15, -1.25, h), CAM0.y - 0.12 + 0.3 * h, lerp(-1.55, 1.2, h));
      out.lerp(T, Math.pow(a, 1.6));
      look = cam;
    }
    // the one CaseOh blasts right in front of you: drifts out of the front to just past him, face to you
    if (i === BURSTK && t > B.burstLens - 1.4) {
      const a = smooth(B.burstLens - 1.4, B.burstLens - 0.45, t);
      T.set(0.95 + 0.04 * Math.sin(t * 2.1), 2.3 + 0.04 * Math.sin(t * 1.7), -4.75);
      out.lerp(T, a); look = cam;
    }
    // the lane that opens for CaseOh's run back to the pod; their faces follow him
    const lk = smooth(LS(40.1), LS(40.6), t) * (1 - smooth(LS(45.5), LS(46.2), t));
    if (lk > 0) {
      const h = caseoh.visible ? caseoh.head : pod.hatchP;
      // the closest point on the line from your eyes to him
      L.copy(h).sub(cam); const len = L.length(); L.divideScalar(len);
      const s = clamp(T.copy(out).sub(cam).dot(L), 0, len + 2);
      T.copy(cam).addScaledVector(L, s);
      const d = out.distanceTo(T), R = 1.0 + s * 0.045 + (out.y > T.y ? 1.1 : 0);      // (the ones above hang their blades down: more room)
      if (d < R) { const dir = Bc.copy(out).sub(T); if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0); dir.normalize(); out.lerp(T.addScaledVector(dir, R), lk); }
      if (out.distanceTo(h) < 12) look = h;
    }
    // the wall of faces right in front of you
    if (i >= WALL[0] && i < WALL[1] && t > B.pull - 0.3) {
      T.copy(WALLP[i - WALL[0]]); T.y += 0.05 * Math.sin(t * 1.9 + i * 1.7);
      // (then they press in on you until the white)
      T.z += 0.75 * smooth(B.pull + 0.45, T_END + OFF, t); T.x *= 1 - 0.12 * smooth(B.pull + 0.45, T_END + OFF, t);
      out.lerp(T, smooth(B.pull - 0.3, B.pull + 0.35, t));
      sc = 0.86;
    }
    return { sc, look };
  }
  const dummy = new THREE.Object3D(), pos = v3(0, 0, 0);
  return {
    mesh, mat, M, SHOT_IDX, place,
    shotPos(j, out) { place(SHOT_IDX[j], SHOTS[j], out); return out; },
    frame(t) {
      for (let i = 0; i < N; i++) {
        const P = place(i, t, pos);
        let sc = P.sc;
        const j = shotOf.get(i); if (j !== undefined && t >= SHOTS[j] + 0.03) sc = 0;
        dummy.position.copy(pos);
        const look = P.look;
        const dx = look.x - pos.x, dz = look.z - pos.z, dy = look.y - pos.y;
        const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.6;
        dummy.rotation.set(pitch + 0.04 * Math.sin(t * 1.3 + i), yaw + 0.05 * Math.sin(t * 0.9 + i * 2.1), 0.07 * Math.sin(t * 1.1 + i * 0.7), 'YXZ');
        dummy.scale.setScalar(Math.max(sc, 1e-4));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
