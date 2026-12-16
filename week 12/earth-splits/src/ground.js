// Your half of the avenue, in the slabs it breaks into (timeline.js SLABS). Each slab is its own mesh: its top follows the
// terrace, the steps and the sloping street; its sides show the soil and rock under the paving. The slabs tile along ragged
// lines (layout.js jag, the same table in the shader), except along the cut itself, which is dead straight. A slab cracks
// along its landward edge, tips toward the gap and slides in, with everything standing on it (slabM[i] is its motion).
import * as THREE from 'three';
import { SLABS, TILT_LEAD, CUT_Z, BOMBS } from './timeline.js';
import { groundY, JAG, JAG_GLSL, jag, STEP_A, STEP_B, STEP_N, POOL_X, WALK_X, LANE_X, FX } from './layout.js';
import { smooth, clamp } from './util.js';

export const GU = {
  uJag: { value: JAG }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uGlow: { value: 0 }, uEdge: { value: CUT_Z },
  uBomb: { value: BOMBS.map(() => new THREE.Vector4(0, 0, 0, 0)) }, uBombHeat: { value: BOMBS.map(() => 0) },
  uWind: { value: 0 }, uRim: { value: 0 }, uAge: { value: 0 }, uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uWet: { value: new THREE.Vector4(0, 0, 0, 0) },
};
const WALL_D = 16;
const ampOf = (s) => [Math.abs(s.x0) >= 59 ? 0 : (Math.abs(s.x0) === 4 ? 0.45 : 1), Math.abs(s.x1) >= 59 ? 0 : (Math.abs(s.x1) === 4 ? 0.45 : 1), s.z0 === CUT_Z ? 0 : 1, s.z1 >= 60 ? 0 : 1];
// the ragged lines (world): z = zb + a jag(x + 7.3 zb), x = xb + a jag(z + 5.1 xb)
export const lineZ = (zb, a, x) => zb + a * jag(x + 7.3 * zb);
export const lineX = (xb, a, z) => xb + a * jag(z + 5.1 * xb);

// the street's profile between zA < zB: [z, y] points from zB down to zA, with every step's corner
function profile(zA, zB) {
  const pts = [[zB, groundY(zB)]];
  const tread = (STEP_A - STEP_B) / STEP_N;
  for (let k = 0; k <= STEP_N; k++) {
    const z = STEP_A - k * tread;
    if (z < zB - 1e-6 && z > zA + 1e-6) { pts.push([z, groundY(z + 1e-4)]); pts.push([z, groundY(z - 1e-4)]); }
  }
  for (let z = Math.ceil(zB) - 1; z > zA; z -= 2) if (z < STEP_B - 0.01 || z > STEP_A + 0.01) if (z < zB - 0.2 && z > zA + 0.2) pts.push([z, groundY(z)]);
  pts.push([zA, groundY(zA + 1e-5)]);
  pts.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return pts;
}

const FRAG_PARS = /* glsl */ `
uniform vec4 uB; uniform vec4 uA; uniform float uCrack; uniform float uTime; uniform float uGlow; uniform float uEdge; uniform vec4 uBomb[${BOMBS.length}]; uniform float uBombHeat[${BOMBS.length}];
uniform vec4 uWet; uniform float uRim; uniform float uAge;
varying vec3 vR; varying float vWall; varying float vTopY;
${JAG_GLSL}
float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
float gfbm(vec2 p){ return gn(p) * 0.5 + gn(p * 2.1 + 3.7) * 0.3 + gn(p * 4.3 + 9.1) * 0.2; }
`;
const FRAG_OWN = /* glsl */ `
  {
    float zl0 = uB.z + uA.z * jag(vR.x + 7.3 * uB.z), zl1 = uB.w + uA.w * jag(vR.x + 7.3 * uB.w);
    float xl0 = uB.x + uA.x * jag(vR.z + 5.1 * uB.x), xl1 = uB.y + uA.y * jag(vR.z + 5.1 * uB.y);
    if (vWall < 0.5 || vWall > 1.5) { if (vR.z <= zl0 || vR.z > zl1) discard; }
    if (vWall < 1.5) { if (vR.x <= xl0 || vR.x > xl1) discard; }
  }
`;
const FRAG_LOOK = /* glsl */ `
  {
    vec3 c;
    float ax = abs(vR.x);
    if (vWall > 0.5) {
      // under the paving: asphalt, a pale bed of gravel, then brown earth with stones, darker and wetter further down, rock below
      float d = vTopY - vR.y;
      float n = gfbm(vec2(vR.x + vR.z, vR.y) * vec2(0.9, 2.6));
      c = mix(vec3(0.34, 0.24, 0.16), vec3(0.22, 0.16, 0.11), smoothstep(1.0, 6.0, d + n * 2.0));
      c = mix(c, vec3(0.3, 0.29, 0.28) * (0.7 + 0.5 * n), smoothstep(5.0, 8.0, d + n * 3.0));
      c *= 0.75 + 0.5 * gn(vec2(vR.x + vR.z, vR.y) * 7.0);
      float band = fract((vR.y + 0.4 * n) * 0.8);
      c *= 0.86 + 0.14 * smoothstep(0.0, 0.1, band);
      c = mix(c, vec3(0.55, 0.53, 0.5), smoothstep(0.75, 0.6, d) * smoothstep(0.12, 0.2, d));
      c = mix(c, vec3(0.07, 0.07, 0.075), smoothstep(0.16, 0.12, d));
      // stones
      c = mix(c, vec3(0.5, 0.47, 0.43), step(0.93, gh(floor(vec2(vR.x + vR.z, vR.y) * 3.0))) * step(1.0, d) * 0.7);
    } else if (vR.z > ${STEP_A.toFixed(1)}) {
      // the terrace: big pale flagstones
      vec2 g = vR.xz / 1.25; vec2 f = fract(g + vec2(0.5 * floor(g.y), 0.0));
      float j = smoothstep(0.0, 0.025, f.x) * smoothstep(0.0, 0.025, f.y) * smoothstep(0.0, 0.025, 1.0 - f.x) * smoothstep(0.0, 0.025, 1.0 - f.y);
      c = vec3(0.6, 0.57, 0.52) * (0.86 + 0.2 * gh(floor(g + vec2(0.5 * floor(g.y), 0.0)))) * mix(0.62, 1.0, j);
      c = mix(c, vec3(0.42, 0.33, 0.27), step(vR.z, ${(STEP_A + 0.45).toFixed(2)}) * 0.6);
    } else if (vR.z > ${STEP_B.toFixed(1)}) {
      // the steps: stone treads, a worn pale nosing
      float tw = ${((STEP_A - STEP_B) / STEP_N).toFixed(4)};
      float f = fract((${STEP_A.toFixed(1)} - vR.z) / tw);
      c = vec3(0.56, 0.54, 0.5) * (0.9 + 0.14 * gn(vR.xz * 3.0));
      c = mix(c, vec3(0.74, 0.72, 0.68), smoothstep(0.82, 0.9, f));
      c *= 0.9 + 0.1 * step(0.5, fract(vR.x / 1.6));
    } else if (ax < ${(POOL_X + 0.3).toFixed(2)}) {
      c = vec3(0.3, 0.33, 0.34) * (0.8 + 0.3 * gn(vR.xz * 2.0));                 // the pools' beds
    } else if (ax < ${WALK_X.toFixed(2)}) {
      vec2 g = vR.xz / 0.55; vec2 f = fract(g);
      float j = smoothstep(0.0, 0.05, f.x) * smoothstep(0.0, 0.05, f.y);
      c = vec3(0.62, 0.52, 0.42) * (0.85 + 0.22 * gh(floor(g))) * mix(0.7, 1.0, j);   // the walk: warm small pavers
      c = mix(c, vec3(0.5, 0.5, 0.48), step(${(WALK_X - 0.22).toFixed(2)}, ax));          // the kerb
    } else if (ax < ${LANE_X.toFixed(2)}) {
      float n = gfbm(vR.xz * 1.3);
      c = vec3(0.105, 0.105, 0.115) * (0.8 + 0.5 * n);
      float edge = max(smoothstep(0.07, 0.04, abs(ax - ${(WALK_X + 0.32).toFixed(2)})), smoothstep(0.07, 0.04, abs(ax - ${(LANE_X - 0.3).toFixed(2)})));
      c = mix(c, vec3(0.82, 0.8, 0.74), edge * 0.85);
      // a crossing at the foot of the steps: bars along the road
      float zc = smoothstep(-15.1, -15.0, vR.z) * smoothstep(-12.5, -12.6, vR.z);
      c = mix(c, vec3(0.86, 0.84, 0.78), zc * step(0.5, fract((ax - ${WALK_X.toFixed(2)}) / 0.9 + 0.2)) * 0.9);
      // arrows of worn paint down the lane
      c = mix(c, vec3(0.8, 0.78, 0.72), step(abs(ax - ${((WALK_X + LANE_X) / 2).toFixed(2)}), 0.07) * step(0.55, fract(vR.z / 6.0)) * step(vR.z, -16.0) * 0.7);
    } else if (ax < ${FX.toFixed(2)}) {
      vec2 g = vR.xz / 0.8; vec2 f = fract(g);
      float j = smoothstep(0.0, 0.04, f.x) * smoothstep(0.0, 0.04, f.y);
      c = vec3(0.58, 0.56, 0.52) * (0.86 + 0.2 * gh(floor(g))) * mix(0.68, 1.0, j);
      c = mix(c, vec3(0.5, 0.5, 0.48), step(ax, ${(LANE_X + 0.2).toFixed(2)}));
    } else {
      c = vec3(0.3, 0.28, 0.26) * (0.8 + 0.3 * gn(vR.xz));
    }
    if (vWall < 0.5) {
      // the cracks: along this slab's landward edge and its sides, opening before it goes
      float zl1 = uB.w + uA.w * jag(vR.x + 7.3 * uB.w);
      float xl0 = uB.x + uA.x * jag(vR.z + 5.1 * uB.x), xl1 = uB.y + uA.y * jag(vR.z + 5.1 * uB.y);
      float dd = min(zl1 - vR.z, min(vR.x - xl0 + 99.0 * (1.0 - uA.x), xl1 - vR.x + 99.0 * (1.0 - uA.y)));
      float wv = 0.05 + 0.22 * uCrack;
      c = mix(c, vec3(0.02), uCrack * smoothstep(wv, wv * 0.3, dd + 0.08 * gn(vR.xz * 6.0)) * step(0.001, uA.w + uA.x + uA.y));
      // hairline cracks spreading over the slab
      { float cl = floor(vR.x / 1.7), hx = (cl + 0.5) * 1.7 + 0.6 * jag(vR.z * 2.7 + cl * 11.0);
        c = mix(c, vec3(0.02), uCrack * smoothstep(0.035, 0.012, abs(vR.x - hx)) * step(0.4, gh(vec2(cl, floor(uB.w)))) * smoothstep(7.0, 0.0, dd)); }
      // what is left cracks as the edge works toward it: jagged lines running back from the edge, longer as the minutes pass,
      // with short cross cracks between them near the edge
      {
        float dE = vR.z - uEdge;
        float cell = floor(vR.x / 3.1), cx = (cell + 0.5) * 3.1 + 1.1 * jag(vR.z * 1.9 + cell * 17.0) + 0.35 * jag(vR.z * 6.3 + cell * 5.0);
        float reach = (2.0 + 9.0 * gh(vec2(cell, 3.0))) * uAge * 1.5;
        float w = 0.018 + 0.05 * uAge * smoothstep(reach, 0.0, dE);
        float line = smoothstep(w, w * 0.35, abs(vR.x - cx)) * step(dE, reach);
        float row = floor(vR.z / 2.3), cz = (row + 0.5) * 2.3 + 0.7 * jag(vR.x * 2.3 + row * 29.0);
        float cross = smoothstep(0.03, 0.01, abs(vR.z - cz)) * step(0.55, gh(vec2(cell, row))) * step(dE, reach * 0.6);
        c = mix(c, vec3(0.015), clamp(line + cross, 0.0, 1.0) * step(0.02, uAge));
      }
      // what the molten rock did: a black scorch, and a pool of it that shrinks as it crusts over
      for (int i = 0; i < ${BOMBS.length}; i++) {
        float r = length(vR.xz - uBomb[i].xy);
        float R0 = uBomb[i].z;
        if (R0 > 0.0) {
          float nn = gn(vR.xz * 2.2 + float(i) * 7.0);
          c = mix(c, vec3(0.025, 0.02, 0.018), smoothstep(R0 * 2.6, R0 * 0.9, r + nn * R0 * 0.8) * 0.92);
          float pool = smoothstep(R0 * uBombHeat[i], R0 * uBombHeat[i] * 0.72, r + (nn - 0.5) * R0 * 0.5) * step(0.02, uBombHeat[i]);
          c = mix(c, vec3(0.0), pool);
          totalEmissiveRadiance += vec3(1.0, 0.16 + 0.3 * nn, 0.01) * pool * (1.4 + 1.6 * nn);
        }
      }
      // wet where the pool emptied
      float wet = smoothstep(0.0, 1.0, uWet.w) * step(abs(vR.x), ${(POOL_X + 0.3).toFixed(2)}) * step(uWet.x, vR.z) * step(vR.z, uWet.y);
      c *= 1.0 - 0.35 * wet;
    }
    // the gap's glow creeping up the street from the edge
    totalEmissiveRadiance += vec3(1.4, 0.62, 0.2) * uRim * exp(-max(vR.z - uEdge, 0.0) / 1.1);
    float gk = uGlow * exp(-max(vR.z - uEdge, 0.0) / 16.0);
    totalEmissiveRadiance += c * vec3(1.0, 0.4, 0.12) * gk * 0.9;
    diffuseColor.rgb = c;
  }
`;

export function makeGround(scene) {
  const slabs = [];
  const base = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  SLABS.forEach((s, i) => {
    const A = ampOf(s);
    const pos = [], nor = [], wall = [], topY = [];
    const quad = (a, b, c, d, n, w, ty) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(...n); wall.push(w); topY.push(ty ?? 0); } };
    const m = 1.0;
    const xa = s.x0 - (A[0] ? m : 0), xb = s.x1 + (A[1] ? m : 0), za = s.z0 - (A[2] ? m : 0), zb = Math.min(s.z1 + (A[3] ? m : 0), 70);
    // the top
    const pr = profile(za, zb);
    for (let k = 0; k < pr.length - 1; k++) {
      const [z1, y1] = pr[k], [z2, y2] = pr[k + 1];
      if (Math.abs(z1 - z2) < 1e-9 && Math.abs(y1 - y2) < 1e-9) continue;
      const dz = z1 - z2, dy = y1 - y2, L = Math.hypot(dz, dy) || 1;
      const n = Math.abs(dz) < 1e-9 ? [0, 0, -1] : [0, dz / L, -dy / L];
      const XS = 4;
      for (let q = 0; q < XS; q++) { const x1 = xa + (xb - xa) * q / XS, x2 = xa + (xb - xa) * (q + 1) / XS; quad([x1, y1, z1], [x2, y1, z1], [x2, y2, z2], [x1, y2, z2], n, 0); }
    }
    // the sides, down into the ground along the ragged lines
    const zwall = (zbnd, a) => {
      const st = 0.5;
      for (let x = xa; x < xb - 1e-6; x += st) {
        const x2 = Math.min(x + st, xb), z1 = lineZ(zbnd, a, x), z2 = lineZ(zbnd, a, x2);
        const y1 = groundY(z1), y2 = groundY(z2);
        quad([x, y1, z1], [x2, y2, z2], [x2, y2 - WALL_D, z2], [x, y1 - WALL_D, z1], [0, 0, 1], 1, 0);
        for (let q = 0; q < 6; q++) topY[topY.length - 6 + q] = [y1, y2, y2, y1, y2, y1][q];
      }
    };
    const xwall = (xbnd, a) => {
      const st = 0.5;
      for (let z = za; z < zb - 1e-6; z += st) {
        const z2 = Math.min(z + st, zb), x1 = lineX(xbnd, a, z), x2 = lineX(xbnd, a, z2);
        const y1 = groundY(z), y2 = groundY(z2);
        quad([x1, y1, z], [x2, y2, z2], [x2, y2 - WALL_D, z2], [x1, y1 - WALL_D, z], [1, 0, 0], 2, 0);
        for (let q = 0; q < 6; q++) topY[topY.length - 6 + q] = [y1, y2, y2, y1, y2, y1][q];
      }
    };
    if (s.z1 < 60) zwall(s.z1, A[3]);
    zwall(s.z0, A[2]);
    if (A[0]) xwall(s.x0, A[0]);
    if (A[1]) xwall(s.x1, A[1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('aWall', new THREE.Float32BufferAttribute(wall, 1));
    geo.setAttribute('aTopY', new THREE.Float32BufferAttribute(topY, 1));
    const mat = base.clone();
    const U = { uB: { value: new THREE.Vector4(s.x0, s.x1, s.z0, s.z1) }, uA: { value: new THREE.Vector4(...A) }, uCrack: { value: 0 } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, GU, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aWall; attribute float aTopY; varying vec3 vR; varying float vWall; varying float vTopY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vWall = aWall; vTopY = aTopY;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${FRAG_OWN}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_LOOK}`);
    };
    mat.customProgramCacheKey = () => 'split-ground-v1';
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false;
    const group = new THREE.Group();
    group.add(mesh);
    group.matrixAutoUpdate = false;
    scene.add(group);
    slabs.push({ s, i, group, mesh, U, M: new THREE.Matrix4(), u: -9, lean: 0, gone: false, seed: (i * 0.618) % 1 });
  });

  const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), T1 = new THREE.Matrix4(), T2 = new THREE.Matrix4(), RM = new THREE.Matrix4();
  // which slab a spot of the street belongs to (by the plain rectangles)
  function slabAt(x, z) { for (const sl of slabs) { const s = sl.s; if (x > s.x0 && x <= s.x1 && z > s.z0 && z <= s.z1) return sl; } return slabs[slabs.length - 1]; }
  function frame(av) {
    for (const sl of slabs) {
      const s = sl.s;
      const lead = s.tag === 'L1' ? 1.5 : TILT_LEAD;
      const u = av - s.t;
      sl.u = u;
      const pre = smooth(-lead, 0, u);
      sl.U.uCrack.value = s.t > 1e8 ? 0 : smooth(-lead, -lead * 0.35, u);
      // it settles and leans as the cracks open, then tips toward the gap and slides in
      let th = (s.tag === 'L1' ? 0.085 : 0.02) * pre * pre, drop = 0.12 * pre, slide = 0, roll = 0;
      if (u > 0) {
        th += Math.min(1.25, 0.55 * u * u + 0.12 * u);
        drop += 5.2 * u * u; slide = 2.6 * u * u;
        roll = (sl.seed - 0.5) * 0.5 * Math.min(1, u * u);
      }
      sl.gone = u > 2.6;
      sl.group.visible = !sl.gone;
      if (u <= -lead || s.t > 1e8) { sl.M.identity(); sl.moving = false; }
      else {
        const cx = (Math.max(s.x0, -24) + Math.min(s.x1, 24)) / 2, py = groundY(s.z1 + 0.01);
        T1.makeTranslation(-cx, -py, -s.z1); T2.makeTranslation(cx, py - drop, s.z1 - slide);
        RM.makeRotationFromEuler(E.set(-th, 0, roll, 'XYZ'));
        sl.M.copy(T2).multiply(RM).multiply(T1);
        sl.moving = true;
      }
      sl.group.matrix.copy(sl.M); sl.group.matrixWorldNeedsUpdate = true;
      sl.th = th;
    }
  }
  void P; void Q; void clamp;
  return { slabs, slabAt, frame };
}
