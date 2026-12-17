// The Keis: a shiny gold house key as tall as a person, floating upright (the round head with its ring at the top, the toothed
// blade hanging down), with a bored face sculpted into the gold of the head: heavy half-closed eyes, a broad nose, big closed
// lips. The face is a height field FACE(x, y) over the head's front: the mesh is pushed out by it (the outline), and the
// fragment shader takes its normal and its dark creases from the same function per pixel (so the eye slits and the line of
// the lips stay crisp at any distance). One InstancedMesh holds them all; frame() places every one from the timeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from './util.js';
import { plan, N_KEIS } from './plan.js';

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

// ---------------- drawing them: plan.js says where each one is; one InstancedMesh (detailed where a head is big on screen) ----------------
export function makeKeis(scene) {
  const P = plan();
  const geoHi = buildKei(56), geoLo = buildKei(22);
  const mat = makeKeiMaterial();
  const meshHi = new THREE.InstancedMesh(geoHi, mat, N_KEIS), meshLo = new THREE.InstancedMesh(geoLo, mat, N_KEIS);
  for (const m of [meshHi, meshLo]) { m.frustumCulled = false; m.castShadow = false; m.count = 0; scene.add(m); }
  const dummy = new THREE.Object3D();
  const sp = new THREE.Vector3();
  function place(i, v, camPos, crew) {
    const p = P.posAt(i, v);
    if (!p || p.sc <= 0.001) return 0;
    dummy.position.set(p.x, p.y, p.z);
    const lk = p.look === 'speed' ? (crew && crew.speedHead ? crew.speedHead : sp.set(1.7, 1.6, -10)) : camPos;
    const dx = lk.x - p.x, dz = lk.z - p.z, dy = lk.y - p.y;
    let yaw = p.look === 'fixed' ? p.yaw : Math.atan2(dx, dz);
    if (p.yawS) yaw += p.yawS * Math.sin(v * 0.4 + (p.ph || 0));
    const pitch = p.look === 'fixed' && i !== P.groups.I_GUARD ? 0 : -Math.atan2(dy, Math.hypot(dx, dz)) * 0.6;
    dummy.rotation.set(pitch + 0.04 * Math.sin(v * 1.3 + i), yaw + 0.05 * Math.sin(v * 0.9 + i * 2.1), 0.07 * Math.sin(v * 1.1 + i * 0.7), 'YXZ');
    dummy.scale.setScalar(Math.max(p.sc, 1e-4));
    return p.sc;
  }
  return {
    meshHi, meshLo, mat, plan: P,
    frame(v, s, crew, camera) {
      const camPos = camera.position;
      const kpx = 1920 / (2 * Math.tan(camera.fov * Math.PI / 360));
      let nh = 0, nl = 0;
      for (let i = 0; i < N_KEIS; i++) {
        const sc = place(i, v, camPos, crew);
        if (sc <= 0.001) continue;
        dummy.updateMatrix();
        const d = dummy.position.distanceTo(camPos);
        const px = 0.92 * sc * kpx / Math.max(d, 0.1);
        if (px > 110) meshHi.setMatrixAt(nh++, dummy.matrix); else meshLo.setMatrixAt(nl++, dummy.matrix);
      }
      meshHi.count = nh; meshLo.count = nl;
      meshHi.instanceMatrix.needsUpdate = true; meshLo.instanceMatrix.needsUpdate = true;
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
// the whole head (front with the face, a rounded back), for the giant
export function buildKeiHeadFull(seg) {
  const head = new THREE.SphereGeometry(1, Math.round(seg * 1.33), seg);
  const P = head.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (z > 0) z += FACE(x * 1.08, y) * sst(0.05, 0.45, z); else z *= 0.75;
    P.setXYZ(i, x * HX, y * HY, z * HZ);
  }
  head.computeVertexNormals();
  head.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(P.count).fill(0), 1));
  head.deleteAttribute('uv');
  return head;
}
