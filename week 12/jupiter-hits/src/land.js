// The ground you can stand on: the upper promenade (big pale stone slabs), the wide steps down to the lower quay, the lower
// quay (granite setts, a quay wall of dark stone down to the seabed), the quays along the harbour's sides and the land of the
// shores. Lamp pools (the lamps on the quay and the promenade, until the power goes), the crack across the steps (0:17) and
// the lower quay's front edge splitting off (0:28).
import * as THREE from 'three';
import { STEP_TOP, STEP_N, STEP_RISE, STEP_RUN, LOW_Y, QUAY, HARB_X, HARB_END, SIDE_Y, FAR_Z, MOUTH_X, LAMPS } from './layout.js';
// (note: the far shore shares vertices between its top and its face, so computeVertexNormals blends them at the edge only)
import { farShoreZ } from './bay.js';
import { B } from './timeline.js';
import { smooth, clamp } from './util.js';

// 0:17: the steps crack down the middle (just left of the handrail) and their left side drops
export const CRACK_X = -0.6;
export const stepDrop = (v) => 0.55 * smooth(B.quake2, B.quake2 + 0.3, v);
export const dropAt = (x, z, v) => (x < CRACK_X && z < STEP_TOP + 0.01 && z > STEP_TOP - STEP_N * STEP_RUN - 0.01 ? -stepDrop(v) : 0);
// 0:28: the lower quay's front 8 m tears off (with the railing, the lamps and the piled furniture) and slides out over the mud
export function tearAt(v) {
  const t = v - B.split;
  if (t <= 0) return { dz: 0, dy: 0, rx: 0 };
  const dz = -Math.min(0.5 * 3.2 * t * t, 60);
  const off = clamp((-dz - 2) / 7);
  const dy = -0.8 * smooth(0, 0.6, t) - 6.6 * smooth(0, 1, off);
  const rx = -0.28 * smooth(0, 0.6, t) * (1 - off) - 0.06 * off;
  return { dz, dy, rx };
}
const PIV = { y: LOW_Y, z: QUAY + 8.0 };
// where a point that was on the front strip is now
export function onStrip(x, y, z, v, out) {
  const T = tearAt(v);
  const py = y - PIV.y, pz = z - PIV.z, c = Math.cos(T.rx), sn = Math.sin(T.rx);
  out.x = x; out.y = PIV.y + py * c - pz * sn + T.dy; out.z = PIV.z + py * sn + pz * c + T.dz;
  return T;
}

export const LU = {
  uTime: { value: 0 }, uLampK: { value: new Float32Array(LAMPS.length + 1) }, uLamps: { value: LAMPS.map((l) => new THREE.Vector3(l.x, l.y + l.h, l.z)).concat([new THREE.Vector3(0, -99, 0)]) },
  uCrack: { value: 0 }, uSplit: { value: 0 }, uHaze: { value: new THREE.Color(0.2, 0.2, 0.3) }, uHazeD: { value: 20000 }, uFireL: { value: 0 },
  uCafeK: { value: 1 },
};
const NL = LAMPS.length + 1;

export function makeLand(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, LU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLW; varying vec3 vLN;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vLW = (modelMatrix * vec4(transformed, 1.0)).xyz; vLN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vLW; varying vec3 vLN;
        uniform float uTime; uniform float uLampK[${NL}]; uniform vec3 uLamps[${NL}]; uniform float uCrack; uniform float uSplit;
        uniform vec3 uHaze; uniform float uHazeD; uniform float uFireL; uniform float uCafeK;
        float lh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 P = vLW;
        float aw = max(fwidth(P.x), fwidth(P.z));
        bool top = vLN.y > 0.5;
        vec3 c;
        if (P.z > ${STEP_TOP.toFixed(2)} - 0.01 && top) {
          // the upper promenade: big pale limestone slabs, a darker band every 6 m
          vec2 t = fract(P.xz / vec2(1.5, 0.75));
          float j = min(min(t.x, 1.0 - t.x) * 1.5, min(t.y, 1.0 - t.y) * 0.75);
          c = vec3(0.66, 0.62, 0.56) * (0.88 + 0.2 * lh(floor(P.xz / vec2(1.5, 0.75))));
          c *= 0.82 + 0.18 * smoothstep(0.0, 0.03 + aw, j);
          c = mix(c, vec3(0.42, 0.4, 0.38), step(abs(fract(P.x / 6.0) - 0.5), 0.04) * 0.6);
        } else if (P.z > ${(STEP_TOP - STEP_N * STEP_RUN).toFixed(2)} - 0.01 && P.y > ${LOW_Y.toFixed(2)} + 0.02) {
          // the steps: pale stone, the treads' front edges worn lighter, the risers darker
          c = vec3(0.64, 0.6, 0.55) * (0.9 + 0.16 * ln(P.xz * vec2(0.8, 3.0)));
          if (!top) c *= 0.72;
          else c = mix(c, vec3(0.78, 0.75, 0.7), smoothstep(0.15, 0.0, fract((${STEP_TOP.toFixed(2)} - P.z) / ${STEP_RUN.toFixed(2)})) * 0.5);
        } else if (P.z > ${QUAY.toFixed(1)} - 0.01 && P.y > ${(LOW_Y - 0.05).toFixed(2)}) {
          // the lower quay: grey granite setts in a fan
          vec2 t = fract(P.xz / vec2(0.5, 0.5));
          float j = min(min(t.x, 1.0 - t.x), min(t.y, 1.0 - t.y));
          c = vec3(0.46, 0.45, 0.44) * (0.82 + 0.3 * lh(floor(P.xz / 0.5)));
          c *= 0.75 + 0.25 * smoothstep(0.0, 0.05 + aw * 2.0, j);
          // the granite kerb along the water
          c = mix(c, vec3(0.6, 0.58, 0.55), step(P.z, ${(QUAY + 0.9).toFixed(2)}));
        } else if (!top) {
          // quay walls: dark wet stone, weed low down
          c = vec3(0.22, 0.21, 0.2) * (0.8 + 0.4 * ln(vec2(P.x + P.z, P.y) * vec2(0.7, 1.4)));
          c = mix(c, vec3(0.1, 0.13, 0.07), smoothstep(-4.6, -6.0, P.y) * 0.8);
          c *= 0.9 + 0.1 * step(0.5, fract(P.y / 0.6 + step(0.5, fract((P.x + P.z) / 2.4)) * 0.5));
        } else {
          // far land: paving and roads (only seen far off)
          c = vec3(0.36, 0.35, 0.34) * (0.85 + 0.3 * ln(P.xz * 0.05));
        }
        #ifdef STRIP
        if (top) { vec2 t = fract(P.xz / vec2(0.5, 0.5)); float j = min(min(t.x, 1.0 - t.x), min(t.y, 1.0 - t.y));
          c = vec3(0.46, 0.45, 0.44) * (0.82 + 0.3 * lh(floor(P.xz / 0.5))) * (0.75 + 0.25 * smoothstep(0.0, 0.05 + aw * 2.0, j)); }
        #endif
        diffuseColor.rgb = c;
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // the lamps' warm pools of light on the stone
        {
          vec3 acc = vec3(0.0);
          for (int i = 0; i < ${NL}; i++) {
            vec3 d = uLamps[i] - vLW; float L2 = dot(d, d);
            acc += vec3(1.0, 0.72, 0.42) * uLampK[i] * 14.0 * max(dot(vLN, normalize(d)), 0.0) / (L2 + 4.0);
          }
          // the cafe's glow spilling onto the quay in front of it
          { vec2 cd = vLW.xz - vec2(10.0, -20.5); float r = length(max(abs(cd) - vec2(5.0, 5.2), 0.0));
            acc += vec3(1.0, 0.78, 0.5) * uCafeK * 0.5 * exp(-r * 0.45) * step(vLW.y, ${(LOW_Y + 0.1).toFixed(2)}); }
          totalEmissiveRadiance += diffuseColor.rgb * acc;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.5, 0.18) * uFireL * max(vLN.y, 0.3);
        }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        { float dd = length(vLW - cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-dd / uHazeD)); }`);
  };
  const add = (geo, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  // the upper promenade
  add(new THREE.BoxGeometry(260, 4, 80), 0, -2, STEP_TOP + 40);
  // the steps (a block each, down to the lower quay's level)
  const steps = [], stepsL = [];
  for (let i = 1; i <= STEP_N; i++) {
    const top = -i * STEP_RISE, z0 = STEP_TOP - (i - 1) * STEP_RUN, z1 = STEP_TOP - i * STEP_RUN;
    const hh = top - LOW_Y + 4;
    // (two halves: the left one drops at 0:17)
    const wl = CRACK_X + 35, wr = 35 - CRACK_X;
    stepsL.push(add(new THREE.BoxGeometry(wl, hh, STEP_RUN + 0.002), -35 + wl / 2, (top + LOW_Y - 4) / 2, (z0 + z1) / 2));
    steps.push(add(new THREE.BoxGeometry(wr, hh, STEP_RUN + 0.002), 35 - wr / 2, (top + LOW_Y - 4) / 2, (z0 + z1) / 2));
  }
  stepsL.forEach((m) => { m.userData.y0 = m.position.y; });
  // the handrail down the middle of the steps (a lane runs down beside it)
  {
    const railM = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.35, metalness: 0.6 });
    const a = new THREE.Vector3(0, 0.95, STEP_TOP - 0.2), b2 = new THREE.Vector3(0, LOW_Y + 0.95, STEP_TOP - STEP_N * STEP_RUN + 0.2);
    const L = a.distanceTo(b2);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, L, 8), railM);
    tube.position.copy(a).add(b2).multiplyScalar(0.5);
    tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b2.clone().sub(a).normalize());
    tube.castShadow = true; scene.add(tube);
    for (let i = 0; i <= 4; i++) {
      const z = STEP_TOP - 0.2 - i * (STEP_N * STEP_RUN - 0.4) / 4, y0 = -Math.ceil((STEP_TOP - z) / STEP_RUN - 1e-6) * STEP_RISE;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6).translate(0, 0.475, 0), railM);
      post.position.set(0, y0, z); post.castShadow = true; scene.add(post);
    }
  }
  // planter walls either side of the steps (the promenade's edge drops to the quay)
  add(new THREE.BoxGeometry(100, 4, 12), -85, -2 - 1.8, STEP_TOP - 5);
  add(new THREE.BoxGeometry(100, 4, 12), 85, -2 - 1.8, STEP_TOP - 5);
  // the lower quay: the near part (to the crack line, -9.6) is the steps; from -13 to the edge, and the strip that splits off
  const quayMain = add(new THREE.BoxGeometry(300, 12, QUAY + 8.0 - (STEP_TOP - STEP_N * STEP_RUN) + 0.001), 0, LOW_Y - 6, 0);
  quayMain.position.z = ((STEP_TOP - STEP_N * STEP_RUN) + (QUAY + 8.0)) / 2;
  // the front strip (8 m deep): it splits along the railing's line at 0:28 and its front edge drops toward the harbour
  const stripMat = mat.clone(); stripMat.defines = { STRIP: 1 }; stripMat.onBeforeCompile = mat.onBeforeCompile;
  const strip = add(new THREE.BoxGeometry(300, 3, 8.0), 0, LOW_Y - 1.5, QUAY + 4.0);
  strip.material = stripMat;
  // the harbour's side quays and the shores (big slabs; the far land beyond the mouth)
  for (const side of [-1, 1]) {
    add(new THREE.BoxGeometry(1400, 14, -HARB_END + 50), side * (HARB_X + 700), SIDE_Y - 7, (HARB_END - 20) / 2 + QUAY / 2);
    // the outer bay's near shore, turning away
    const g = new THREE.BoxGeometry(3000, 14, 900);
    const m = add(g, side * (HARB_X + 1700), SIDE_Y - 7, HARB_END - 300);
    m.rotation.y = -side * 0.42;
  }
  // the far shore: the peninsula the skyline stands on, 1.6 km deep, its west edge following farShoreZ
  {
    const W = 12000, x0 = MOUTH_X, nx = 240;
    const pos = [], idx = [];
    for (let i = 0; i <= nx; i++) {
      const x = x0 + W * i / nx, z = farShoreZ(x);
      pos.push(x, 0, z, x, 0, FAR_Z - 1600, x, -30, z);
    }
    for (let i = 0; i < nx; i++) {
      const a = i * 3, b = a + 3;
      idx.push(a, b, a + 1, a + 1, b, b + 1);               // the top (facing up)
      idx.push(a, a + 2, b, b, a + 2, b + 2);               // the shore's face (facing the bay)
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    add(g, 0, 2, 0);
  }
  return {
    mat, steps, stepsL, strip,
    frame(v, s) {
      // the lower quay's front strip: at 0:28 it cracks off along the railing's line and drops, tipping toward the harbour
      const P = { x: 0, y: 0, z: 0 };
      const T = onStrip(0, LOW_Y - 1.5, QUAY + 4.0, v, P);
      strip.position.set(0, P.y, P.z); strip.rotation.x = T.rx;
      const d = stepDrop(v);
      stepsL.forEach((m) => { m.position.y = m.userData.y0 - d; });
    },
  };
}
