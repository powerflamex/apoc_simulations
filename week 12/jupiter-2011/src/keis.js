// The Keis: a shiny gold house key as tall as a person, floating upright (the round head with its ring at the top, the toothed
// blade hanging down), with a bored face sculpted into the gold of the head: heavy half-closed eyes, a broad nose, big closed
// lips. The face is a height field FACE(x, y) over the head's front: the mesh is pushed out by it (the outline), and the
// fragment shader takes its normal and its dark creases from the same function per pixel (so the eye slits and the line of
// the lips stay crisp at any distance). One InstancedMesh holds them all; frame() places every one from the timeline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smooth, clamp, lerp, keys, rng, wobble } from './util.js';
import { B, CAM0, AIRLOCK_Z, LOCKERS, BULK, frontZ, SHOTS } from './timeline.js';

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

function buildKei(seg) {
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
export const N_MAIN = 340;
const I_JOE = N_MAIN, I_WIN = N_MAIN + 1, N_WIN = 20, N = N_MAIN + 1 + N_WIN;
// roles taken by members of the front layer
const RING = [0, 14], CHARGER = 14, WALL = [15, 39], ENGULF = [39, 56];
export const SHOT_IDX = SHOTS.map((_, j) => 60 + j * 2);

export function makeKeis(scene) {
  const geo = buildKei(56);
  const mat = makeKeiMaterial();
  const mesh = new THREE.InstancedMesh(geo, mat, N);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  scene.add(mesh);
  // one more, full detail, for the close-ups is not needed: the per-pixel face holds up
  const r = rng(2011);
  const M = [];
  for (let i = 0; i < N_MAIN; i++) {
    const front = i < 130;
    M.push({
      x: (r() * 2 - 1) * 3.2,
      y: 1.2 + r() * (front ? 2.4 : 3.2),
      d: front ? Math.pow(r(), 1.2) * 2.6 : 2.6 + Math.pow(r(), 1.5) * 16,
      ph: r() * 6.28, sc: 0.82 + r() * 0.14, sw: r() * 10, lagk: 0.04 + r() * 0.05,
    });
  }
  const WIN = [];
  for (let k = 0; k < N_WIN; k++) {
    const col = k % 4, row = Math.floor(k / 4);
    WIN.push({ x: BULK.x0 + 0.5 + col * 0.55 + (row % 2) * 0.2, y: 1.45 + row * 0.48, ph: r() * 6.28, t: B.faces + (k === 0 ? 0 : k < 3 ? 1.0 + k * 0.25 : 1.9 + k * 0.09) });
  }
  const dummy = new THREE.Object3D();
  const tgt = new THREE.Vector3(), pos = new THREE.Vector3();
  const cam = new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z);
  const hidden = new Set();

  // where main member i is at v (without its role)
  function mainPos(i, v, out) {
    const m = M[i];
    const lag = m.d * m.lagk;
    let z = frontZ(v - lag) - m.d;
    let x = m.x + 0.25 * wobble(v * 0.35 + m.sw, 2), y = m.y + 0.13 * Math.sin(v * 1.7 + m.ph);
    // still coming out of the airlock: squeezed into the door
    const inDoor = 1 - sst(AIRLOCK_Z - 2.0, AIRLOCK_Z + 2.5, z);
    if (inDoor > 0) { x = lerp(x, x * 0.3, inDoor); y = lerp(y, Math.min(y, 2.0), inDoor); z = Math.max(z, AIRLOCK_Z - 3.5 - m.d * 0.05); }
    // behind Joe's lockers while the front waits there: keep to the far side of them
    if (x > LOCKERS.x0 - 0.3 && z > LOCKERS.z - 0.9 && v < B.joeFold + 0.3 && y < 2.9) z = Math.min(z, LOCKERS.z - 0.9);
    // behind the bulkhead until the window bursts
    if (x < BULK.x1 + 0.3 && z > BULK.z - 0.7 && v < B.burst && y < 3.9) z = Math.min(z, BULK.z - 0.7);
    // nothing comes nearer than ~1.2 m to you
    z = Math.min(z, -1.9);
    return out.set(x, y, z);
  }
  const ringP = new THREE.Vector3();

  return {
    mesh, mat, M,
    mainPos,
    // crew: { speed: Vector3 (his centre), kreek, mateo, joeHead }
    frame(v, s, crew) {
      hidden.clear();
      for (let j = 0; j < SHOTS.length; j++) if (v >= SHOTS[j] + 0.03) hidden.add(SHOT_IDX[j]);
      for (let i = 0; i < N; i++) {
        let sc = 1, look = cam, faceTravel = false;
        if (i < N_MAIN) {
          const m = M[i];
          mainPos(i, v, pos);
          sc = m.sc;
          // Mateo: the nearest ones close over him (7.2-8.6), then flow on
          if (i >= ENGULF[0] && i < ENGULF[1]) {
            const k = sst(7.0, 7.9, v) * (1 - sst(8.6, 9.6, v));
            if (k > 0) {
              const a = (i - ENGULF[0]) / (ENGULF[1] - ENGULF[0]) * 6.28;
              tgt.set(crew.mateo.x + 0.55 * Math.cos(a), 0.9 + 0.5 * Math.sin(a * 2) + 0.3 * ((i * 7) % 3), crew.mateo.z + 0.45 * Math.sin(a));
              pos.lerp(tgt, k);
              look = crew.mateoHead;
            }
          }
          // Speed: the charger (28.0-30.6)
          if (i === CHARGER && v > 27.9 && v < 31.0) {
            const sp = crew.speed;
            const u = (v - B.charge) / 0.75;
            const a0 = new THREE.Vector3(sp.x - 0.2, 1.05, frontZ(27.9) - 0.4), a1 = new THREE.Vector3(sp.x + 0.1, 1.0, sp.z + 4.0);
            if (v < B.charge) pos.lerp(a0, sst(27.9, B.charge, v));
            else if (u < 1) pos.copy(a0).lerp(a1, u * u * (3 - 2 * u));
            else { tgt.copy(a1); tgt.y += 1.8 * sst(0, 1, u - 1); tgt.z = lerp(a1.z, sp.z - 2.6, sst(1.0, 2.6, u)); pos.lerp(tgt, 1 - sst(2.6, 3.4, u)); }
            look = cam; faceTravel = u > 0 && u < 1.1;
          }
          // Speed: the ring (30.4-35.4), faces turned to him the whole time
          if (i >= RING[0] && i < RING[1] && v > B.ring - 0.8) {
            const n = RING[1] - RING[0], k = sst(B.ring - 0.8, B.ring + 0.6, v) * (1 - sst(B.speedTile, B.speedTile + 0.9, v));
            const sp = crew.speed;
            const R = lerp(2.25, 0.55, sst(B.close - 0.6, B.close + 0.25, v));
            // (spread round the far side of him: the side toward you stays open until they close)
            const open = 1.0 * (1 - sst(B.close - 0.7, B.close, v));
            const a = open + (i - RING[0] + 0.5) / n * (6.283 - 2 * open) + 0.3 * Math.sin((v - B.ring) * 0.9) + 0.12 * Math.sin(v * 1.3 + i);
            ringP.set(sp.x + R * Math.sin(a), 1.15 + 0.35 * ((i % 3) / 2) + 0.1 * Math.sin(v * 2 + i), sp.z + R * Math.cos(a));
            pos.lerp(ringP, k);
            if (k > 0.3) look = crew.speedHead;
          }
          // the wall of faces at the very end (from the surge): a staggered grid right in front of you
          if (i >= WALL[0] && i < WALL[1] && v > B.surge - 0.3) {
            const q = i - WALL[0], col = q % 6, row = Math.floor(q / 6);
            tgt.set(CAM0.x - 2.1 + col * 0.78 + (row % 2) * 0.39, 0.55 + row * 0.86, -2.25 - 0.18 * ((q * 5) % 3) + 0.05 * Math.sin(v * 2 + q));
            pos.lerp(tgt, sst(B.surge - 0.3, B.surge + 0.6, v));
            tgt.y += 0.04 * Math.sin(v * 1.9 + q * 1.7);
            sc = 0.86;
          }
          if (hidden.has(i)) sc = 0;
        } else if (i === I_JOE) {
          // the one that finds Joe: up from behind the lockers' end, round to his face (a hand's width), then its stare turns to you
          const jh = crew.joeHead;
          const p0 = new THREE.Vector3(LOCKERS.x0 - 0.5, 1.2, LOCKERS.z - 1.4), p1 = new THREE.Vector3(LOCKERS.x0 - 0.55, 1.55, LOCKERS.z + 0.6);
          const p2 = new THREE.Vector3(jh.x - 0.42, jh.y + 0.08, jh.z + 0.22);
          if (v < B.kei1) pos.copy(p0);
          else if (v < B.kei1 + 0.8) pos.copy(p0).lerp(p1, sst(B.kei1, B.kei1 + 0.8, v));
          else pos.copy(p1).lerp(p2, sst(B.kei1 + 0.8, B.kei1 + 1.6, v));
          pos.y += 0.05 * Math.sin(v * 1.8);
          look = v < 15.3 ? jh : cam;
          if (v > 14.6 && v < 15.6) { tgt.copy(jh).lerp(cam, sst(14.9, 15.5, v)); look = tgt.clone(); }
          sc = 0.84 * (v < B.kei1 - 0.5 || v > B.joeFold + 0.9 ? 0 : 1);
        } else {
          // the faces in Kreek's window: up into the window one by one, then in through it at the burst
          const w = WIN[i - I_WIN];
          const up = sst(w.t, w.t + 0.9, v);
          pos.set(w.x, lerp(w.y - 1.6, w.y, up) + 0.05 * Math.sin(v * 1.6 + w.ph), BULK.z - 0.55);
          if (v > B.burst) {
            const u = sst(B.burst, B.burst + 0.7, v);
            tgt.set(crew.kreek.x + (w.x - (BULK.x0 + BULK.x1) / 2) * 0.35, 0.9 + (w.y - 1.0) * 0.5, crew.kreek.z + 0.2);
            pos.lerp(tgt, u);
            // then on with the swarm
            pos.z = lerp(pos.z, frontZ(v) - 0.5 - (i % 4) * 0.4, sst(B.burst + 1.2, B.burst + 2.4, v));
          }
          look = v < B.burst ? cam : crew.kreekHead;
          sc = 0.8 * (v < w.t - 0.1 ? 0 : 1);
        }
        dummy.position.copy(pos);
        // face whoever it is after: yaw toward them, a little pitch, a slow wobble
        const dx = look.x - pos.x, dz = look.z - pos.z, dy = look.y - pos.y;
        let yaw = Math.atan2(dx, dz);
        const pitch = -Math.atan2(dy, Math.hypot(dx, dz)) * 0.6;
        if (faceTravel) yaw = Math.atan2(0, 1);
        dummy.rotation.set(pitch + 0.04 * Math.sin(v * 1.3 + i), yaw + 0.05 * Math.sin(v * 0.9 + i * 2.1), 0.07 * Math.sin(v * 1.1 + i * 0.7), 'YXZ');
        dummy.scale.setScalar(Math.max(sc, 1e-4));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    // where shot j's Kei is when it is hit (for the bolt and the coins)
    shotPos(j, out) { return mainPos(SHOT_IDX[j], SHOTS[j], out); },
  };
}
