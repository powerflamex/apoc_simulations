// The other half: the avenue carrying on from the cut up the hill opposite, the city on the slope, the domed hall at the top,
// and under its edge the face of the cut itself, a cliff as tall as the planet, of which you see the top few metres at first and
// tens of km when it is far away (its colours go by true depth: soil, layered rock, granite, dark rock, then rock hot enough to
// glow from ~30 km down). The whole half is one group in its own frame; each frame it is carried `shift` metres along -z. Past
// 2.5 km it is drawn at 2.5 km and scaled down about the camera (the picture is the same; the depth buffer stays precise).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUT_Z, RET_END, V_FAR_RET } from './timeline.js';
import { FAR_B, DOME, TREES, LAMPS, FAR_CARS, FAR_POOLS, POOLS, farY, CUT_Y, JAG, JAG_GLSL, jag, FAR_RUN, POOL_X, WALK_X, LANE_X, FX } from './layout.js';
import { makeBuildings, makeFacadeUniforms } from './facade.js';
import { makeFleet } from './cars.js';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { rng, smooth } from './util.js';

const DMAX = 2500;
export const FU = makeFacadeUniforms();
export const WU = {
  uJag: { value: JAG }, uT: { value: 0 }, uRet: { value: 0 }, uVis: { value: 10 }, uFog: { value: 0 }, uGlow: { value: 0 }, uPour: { value: 0 }, uLava: { value: 0 },
  uSunK: { value: 1 }, uVeil: { value: 0 }, uVeilCol: { value: new THREE.Color(1, 0.55, 0.25) }, uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uHazeD: { value: 9000 }, uK: { value: 1 },
  uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uBlade: { value: 0 },
};
const NOISE = /* glsl */ `
float fh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
float ffbm(vec2 p){ return fn(p) * 0.5 + fn(p * 2.1 + 3.7) * 0.3 + fn(p * 4.3 + 9.1) * 0.2; }
`;

export function makeFar(scene, ctx) {
  const group = new THREE.Group();
  scene.add(group);
  const lipLine = (x, ret) => CUT_Z - ret + (ret > 0 ? jag(x * 0.9 + 40) * 1.2 : 0);

  // ---------------- the ground: the avenue up the middle, the city's streets and blocks either side ----------------
  {
    const rows = [CUT_Z, CUT_Z - 20, CUT_Z - RET_END - 3, CUT_Z - 120, CUT_Z - 300, CUT_Z - FAR_RUN, CUT_Z - FAR_RUN - 400, CUT_Z - 3200, CUT_Z - 30000];
    const xs = [-3e6, -3e5, -3e4, -2600, -600, -60, 0, 60, 600, 2600, 3e4, 3e5, 3e6];
    const pos = [], idx = [];
    rows.forEach((z) => xs.forEach((x) => pos.push(x, farY(z), z)));
    for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) { const a = r * xs.length + c, b = a + 1, d = a + xs.length, e = d + 1; idx.push(a, b, e, a, e, d); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.93, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, WU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vWP;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position; vWP = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vR; varying vec3 vWP; uniform float uRet; uniform float uVeil; uniform vec3 uVeilCol; uniform vec3 uHaze; uniform float uHazeD; uniform float uK; uniform float uGlow;\n${JAG_GLSL}\n${NOISE}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          if (vR.z > ${CUT_Z.toFixed(1)} - uRet + (uRet > 0.0 ? jag(vR.x * 0.9 + 40.0) * 1.2 : 0.0)) discard;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            vec3 c; float ax = abs(vR.x);
            float fwz = fwidth(vR.z);
            if (ax < ${(POOL_X + 0.3).toFixed(2)}) c = vec3(0.3, 0.33, 0.34) * (0.8 + 0.3 * fn(vR.xz * 2.0));
            else if (ax < ${WALK_X.toFixed(2)}) c = vec3(0.6, 0.5, 0.41) * (0.88 + 0.16 * fh(floor(vR.xz / 0.55)) * smoothstep(0.5, 0.1, fwz));
            else if (ax < ${LANE_X.toFixed(2)}) {
              c = vec3(0.105, 0.105, 0.115) * (0.85 + 0.4 * ffbm(vR.xz * 1.3));
              float edge = max(smoothstep(0.09, 0.05, abs(ax - ${(WALK_X + 0.32).toFixed(2)})), smoothstep(0.09, 0.05, abs(ax - ${(LANE_X - 0.3).toFixed(2)})));
              c = mix(c, vec3(0.82, 0.8, 0.74), edge * 0.85);
              c = mix(c, vec3(0.8, 0.78, 0.72), step(abs(ax - ${((WALK_X + LANE_X) / 2).toFixed(2)}), 0.07) * step(0.55, fract(vR.z / 6.0)) * 0.7 * smoothstep(1.5, 0.4, fwz));
            } else if (ax < ${FX.toFixed(2)}) c = vec3(0.58, 0.56, 0.52) * (0.9 + 0.14 * fh(floor(vR.xz / 0.8)) * smoothstep(0.6, 0.1, fwz));
            else {
              // the city: streets between blocks; courtyards, a few parks
              vec2 g = vec2((ax - ${FX.toFixed(1)}) / 52.0, vR.z / 46.0);
              vec2 f = fract(g), id = floor(g);
              float st = max(step(f.x, 0.14), step(f.y, 0.17));
              float r = fh(id + 3.0);
              vec3 blk = r < 0.14 ? vec3(0.2, 0.36, 0.14) : mix(vec3(0.4, 0.37, 0.33), vec3(0.52, 0.47, 0.4), r);
              c = mix(blk * (0.85 + 0.3 * fn(vR.xz * 0.2)), vec3(0.13, 0.13, 0.14), st);
            }
            // cross streets over the avenue
            float cz = fract(vR.z / 46.0);
            if (ax > ${WALK_X.toFixed(2)} && ax < ${FX.toFixed(2)} && cz < 0.17) c = mix(c, vec3(0.12, 0.12, 0.13), 0.8);
            diffuseColor.rgb = c;
            totalEmissiveRadiance += c * vec3(1.0, 0.4, 0.12) * uGlow * exp(-(${CUT_Z.toFixed(1)} - uRet - vR.z) / 30.0) * 0.8;
          }`)
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          { float dTrue = length(vWP - cameraPosition) / uK;
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-dTrue / uHazeD));
            gl_FragColor.rgb = mix(gl_FragColor.rgb, uVeilCol, uVeil); }`);
    };
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; group.add(m);
  }

  // ---------------- the face of the cut: a cliff 4,000 miles tall ----------------
  const walls = [0, RET_END].map((ret) => {
    const xs = [-3e6, -3e5, -3e4]; for (let x = -3000; x <= 3000; x += Math.abs(x) < 70 ? 0.7 : Math.abs(x) < 300 ? 15 : 300) xs.push(x); xs.push(3e4, 3e5, 3e6);
    const ds = [0, 2, 8, 30, 120, 600, 3000, 15000, 80000, 400000];
    const pos = [], dep = [], idx = [];
    for (const d of ds) for (const x of xs) { const z = lipLine(x, ret); pos.push(x, farY(z) - d, z + (d > 0 ? 0 : 0)); dep.push(d); }
    for (let r = 0; r < ds.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) { const a = r * xs.length + c, b = a + 1, d = a + xs.length, e = d + 1; idx.push(a, e, b, a, d, e); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aD', new THREE.Float32BufferAttribute(dep, 1));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: WU, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute float aD; varying float vD; varying vec3 vP; varying vec3 vWP;
        void main() { vD = aD; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vWP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        uniform float uRet; uniform float uT; uniform float uVis; uniform float uFog; uniform float uGlow; uniform float uPour; uniform float uLava; uniform float uSunK; uniform float uVeil; uniform vec3 uVeilCol; uniform float uBlade;
        varying float vD; varying vec3 vP; varying vec3 vWP;
        ${NOISE}
        // layered rock at a scale chosen by how many metres one pixel covers (so the wall reads at 20 m and at 400 km)
        vec3 strata(float d, float x0, float sc) {
          float x = mod(x0 / sc, 211.0) * sc;
          float u = d / sc + 0.35 * ffbm(vec2(x / sc * 0.12, d / sc * 0.3));
          float id = floor(u), f = fract(u);
          float r = fh(vec2(id, 7.0)), r2 = fh(vec2(id, 19.0));
          vec3 a = mix(vec3(0.42, 0.31, 0.22), vec3(0.2, 0.18, 0.17), r);
          a = mix(a, vec3(0.5, 0.2, 0.1), step(0.74, r2) * 0.85);
          a = mix(a, vec3(0.66, 0.6, 0.48), step(r2, 0.14) * 0.8);
          a = mix(a, vec3(0.1, 0.1, 0.11), step(0.9, r) * 0.8);
          a *= 0.7 + 0.45 * smoothstep(0.0, 0.1, f) * smoothstep(1.0, 0.75, f);
          a *= 0.75 + 0.5 * fn(vec2(x / sc * 2.0, d / sc * 6.0));
          // joints: dark cracks running down through the beds
          a *= 0.72 + 0.28 * smoothstep(0.03, 0.1, abs(fn(vec2(x / sc * 0.9 + id * 3.7, d / sc * 0.25)) - 0.5));
          return a;
        }
        void main() {
          float d = max(vD, 0.0);
          float px = max(fwidth(vD), 1e-3);
          float lf = log2(px * 30.0), o = floor(lf), t = fract(lf);
          vec3 c = mix(strata(d, vP.x, exp2(o)), strata(d, vP.x, exp2(o + 1.0)), t);
          // by true depth: earth, layered rock, granite, dark rock, the mantle
          float ld = log(d + 1.0) / 2.302585;                     // log10
          c = mix(vec3(0.3, 0.21, 0.13) * (0.7 + 0.6 * fn(vP.xy * 1.7)), c, smoothstep(0.5, 1.1, ld));
          c = mix(c, c * vec3(0.8, 0.76, 0.78) + 0.03, smoothstep(3.2, 3.9, ld));
          c = mix(c, vec3(0.2, 0.2, 0.23) * (0.6 + 0.8 * dot(c, vec3(0.33))), smoothstep(4.0, 4.4, ld));
          // the paving and the made ground on top, cellars and pipes cut open
          float top = smoothstep(0.5, 0.0, d);
          c = mix(c, vec3(0.5, 0.5, 0.48), smoothstep(0.7, 0.45, d) * smoothstep(0.1, 0.25, d) * step(px, 0.5));
          c = mix(c, vec3(0.06), smoothstep(0.2, 0.12, d) * step(px, 0.3));
          if (px < 0.4 && uRet < 0.5) {
            vec2 cg = vec2(vP.x / 7.0, (d - 0.8) / 3.2); vec2 ci = floor(cg), cf = fract(cg);
            float cellar = step(9.6, abs(vP.x)) * step(0.0, cg.y) * step(cg.y, 2.0) * step(0.45, fh(ci)) * step(0.08, cf.x) * step(cf.x, 0.92) * step(0.1, cf.y);
            c = mix(c, vec3(0.1, 0.09, 0.08) + vec3(0.9, 0.7, 0.4) * 0.25 * step(0.75, fh(ci + 5.0)), cellar);
            float pipe = smoothstep(0.42, 0.34, length(vec2(mod(vP.x + 3.0, 6.3) - 3.15, d - 2.6 - 1.5 * fh(vec2(floor((vP.x + 3.0) / 6.3), 2.0)))));
            c = mix(c, vec3(0.03), pipe * step(abs(vP.x), 9.4));
            // the metro: a lit tunnel cut clean through, under the left-hand lane
            float tun = length(vec2(vP.x + 6.1, (d - 11.0) * 1.1));
            c = mix(c, vec3(0.75, 0.74, 0.7), smoothstep(3.3, 3.15, tun));
            c = mix(c, vec3(0.05, 0.05, 0.06), smoothstep(2.95, 2.8, tun));
          }
          float lit = (0.5 + 0.8 * uSunK) * mix(1.0, 0.5, smoothstep(0.0, 1.0, d / max(uVis, 1.0)));
          vec3 col = c * lit;
          if (px < 0.4 && uRet < 0.5) { float tun = length(vec2(vP.x + 6.1, (d - 11.0) * 1.1)); col += vec3(1.0, 0.9, 0.7) * 0.5 * smoothstep(2.9, 1.0, tun) * step(d, 12.6); }
          // hot rock: a dull red from ~30 km down, orange by 70, yellow-white far below
          float hot = smoothstep(4.38, 4.62, ld);
          float sc2 = exp2(o + 3.0);
          vec2 hp = vec2(mod(vP.x / sc2, 173.0), d / sc2);
          // the crust's plates: cells, their edges glowing (two sizes)
          float seam = 0.0;
          for (int L = 0; L < 2; L++) {
            vec2 g = hp * (L == 0 ? 1.1 : 2.9) + float(L) * 17.0, gi = floor(g), gf = fract(g);
            float d1 = 9.0, d2 = 9.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 o2 = vec2(float(i), float(j)); vec2 pt = o2 + vec2(fh(gi + o2), fh(gi + o2 + 31.7)) - gf;
              float dd = dot(pt, pt); if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
            }
            seam += smoothstep(0.1, 0.01, sqrt(d2) - sqrt(d1)) * (L == 0 ? 1.0 : 0.55);
          }
          float deepK = smoothstep(4.5, 5.3, ld);
          vec3 hc = mix(vec3(0.85, 0.09, 0.01), vec3(1.3, 0.42, 0.05), smoothstep(4.55, 4.9, ld));
          hc = mix(hc, vec3(1.7, 1.1, 0.45), smoothstep(4.95, 5.4, ld));
          col = mix(col, col * 0.3, hot);
          // a crust that has gone dark where it faces space, split by glowing seams; brighter and less crusted the deeper it is
          col += hc * hot * (clamp(seam, 0.0, 1.0) * 1.5 + mix(0.1, 0.75, deepK) * (0.5 + 0.8 * fn(hp * 0.6 + 3.0)));
          // the light from the depths on whatever hangs in the gap: stronger the deeper the line of sight goes
          float deep = smoothstep(0.3, 1.0, d / max(uVis, 1.0));
          col += vec3(1.0, 0.33, 0.06) * uGlow * deep * deep * (0.5 + 0.6 * fn(vec2(mod(vP.x / max(uVis, 1.0) * 6.0, 97.0), d / max(uVis, 1.0) * 5.0 - uT * 0.35)));
          // the glare of the slit itself in the first moments (and the last)
          col += vec3(1.3, 0.62, 0.2) * uBlade * (0.35 + 0.65 * smoothstep(0.0, 1.0, d / max(uVis, 1.0)));
          // molten rock run down the face while it was away
          if (uLava > 0.0) {
            float sx = mod(vP.x / max(uVis * 0.035, 0.5), 151.0);
            float run = smoothstep(0.74, 0.92, fn(vec2(sx * 2.2 + 0.6 * fn(vec2(d / max(uVis, 1.0) * 9.0, sx)), 3.0))) * smoothstep(0.35, 0.75, fn(vec2(sx * 0.7 + 9.0, d / max(uVis, 1.0) * 4.0 - uT * 0.12)));
            col += vec3(1.3, 0.38, 0.04) * run * uLava * smoothstep(0.02, 0.2, d / max(uVis, 1.0));
          }
          // the air pouring over the far edge: falls of white fog down the top of the wall
          float Lf = max(uVis * 0.16, 5.0);
          float fx = mod(vP.x / (Lf * 0.035), 149.0);
          float col1 = fn(vec2(fx, 1.0)), col2 = fn(vec2(fx * 2.7 + 5.0, 9.0));
          float len = 0.35 + 0.65 * col1;                                      // each fall its own length
          float tt = d / (Lf * len);
          float strand = smoothstep(0.5, 0.75, col1 * 0.7 + col2 * 0.3 + 0.2 * fn(vec2(fx * 0.6, tt * 3.0 - uT * 1.6)));
          float fog = uFog * strand * smoothstep(1.0, 0.25, tt) * (0.75 + 0.25 * fn(vec2(fx * 3.0, tt * 7.0 - uT * 3.0)));
          col = mix(col, vec3(0.95, 0.97, 1.0) * (0.75 + 0.35 * uSunK), clamp(fog, 0.0, 1.0) * 0.82);
          // the pool that was cut in two, emptying down the face
          float pw = uPour * step(abs(vP.x), ${POOL_X.toFixed(2)}) * smoothstep(26.0, 0.0, d) * (0.55 + 0.45 * fn(vec2(vP.x * 5.0, d * 0.7 - uT * 9.0)));
          col = mix(col, vec3(0.86, 0.94, 1.0), clamp(pw, 0.0, 1.0));
          col = mix(col, uVeilCol, uVeil * smoothstep(0.55, 0.0, d / max(uVis, 1.0)));
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; group.add(m);
    return m;
  });

  // ---------------- the buildings and the dome ----------------
  const B = makeBuildings(FAR_B, FU, 17);
  group.add(B.mesh);
  const hideM = new THREE.Matrix4().makeScale(0, 0, 0);
  const nearLip = FAR_B.map((b) => b.z + b.d / 2 > CUT_Z - RET_END - 2);
  {
    const stone = ctx.plainMat(0xe6dcc6, 0.8), copper = ctx.plainMat(0x5aa08a, 0.5, { metalness: 0.2 });
    const y = farY(DOME.z + 30);
    const hall = new THREE.Mesh(mergeGeometries([
      new THREE.BoxGeometry(92, 26, 50).translate(0, 13, 0),
      new THREE.CylinderGeometry(DOME.r * 0.92, DOME.r, 20, 28).translate(0, 36, 0),
      new THREE.BoxGeometry(56, 34, 12).translate(0, 17, 28),
    ]), stone);
    const dome = new THREE.Mesh(mergeGeometries([
      new THREE.SphereGeometry(DOME.r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.15, 1).translate(0, 46, 0),
      new THREE.CylinderGeometry(2.2, 3.2, 12, 10).translate(0, 46 + DOME.r * 1.15 + 5, 0),
    ]), copper);
    for (const m of [hall, dome]) { m.position.set(DOME.x, y, DOME.z); m.frustumCulled = false; group.add(m); }
  }

  // ---------------- trees and lamps up the avenue (instanced), the pools ----------------
  const farTrees = TREES.filter((t) => t.far), farLamps = LAMPS.filter((t) => t.far);
  const trunkG = new THREE.CylinderGeometry(0.11, 0.16, 1, 6).translate(0, 0.5, 0);
  const crownG = new THREE.IcosahedronGeometry(1, 1);
  const trunks = new THREE.InstancedMesh(trunkG, ctx.plainMat(0x4a3626, 0.9), farTrees.length);
  const crowns = new THREE.InstancedMesh(crownG, ctx.plainMat(0x3f7a2c, 0.9), farTrees.length);
  const lampG = mergeGeometries([new THREE.CylinderGeometry(0.07, 0.1, 6.4, 6).translate(0, 3.2, 0), new THREE.BoxGeometry(0.9, 0.12, 0.3).translate(-0.4, 6.4, 0)]);
  const lamps = new THREE.InstancedMesh(lampG, ctx.plainMat(0x30343a, 0.6), farLamps.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const setTrees = (cut) => {
    farTrees.forEach((t, i) => {
      if (t.z > cut) { trunks.setMatrixAt(i, hideM); crowns.setMatrixAt(i, hideM); return; }
      const y = farY(t.z);
      trunks.setMatrixAt(i, m4.compose(p.set(t.x, y, t.z), q.identity(), sc.set(1, t.h * 0.6, 1)));
      crowns.setMatrixAt(i, m4.compose(p.set(t.x, y + t.h * 0.72, t.z), q.setFromEuler(e.set(t.seed * 3, t.seed * 7, 0)), sc.set(t.r, t.r * 1.1, t.r)));
    });
    farLamps.forEach((t, i) => {
      if (t.z > cut) { lamps.setMatrixAt(i, hideM); return; }
      lamps.setMatrixAt(i, m4.compose(p.set(t.x, farY(t.z), t.z), q.setFromEuler(e.set(0, t.x > 0 ? 0 : Math.PI, 0)), sc.set(1, 1, 1)));
    });
    for (const m of [trunks, crowns, lamps]) m.instanceMatrix.needsUpdate = true;
  };
  for (const m of [trunks, crowns, lamps]) { m.frustumCulled = false; group.add(m); }
  // the pools (rims and still water): the far part of the one the cut went through, and the rest of the cascade
  const poolList = [{ z0: POOLS[0].z0, z1: CUT_Z, cutP: true }, ...FAR_POOLS];
  const rimMat = ctx.plainMat(0xd8d2c4, 0.7), waterMat = new THREE.MeshStandardMaterial({ color: 0x3f8fa8, roughness: 0.12, metalness: 0.3 });
  const poolMeshes = poolList.map((pl) => {
    const g = new THREE.Group();
    const yl = farY(pl.z1), yh = farY(pl.z0), len = pl.z1 - pl.z0, zc = (pl.z0 + pl.z1) / 2;
    const top = yh + 0.25;
    const parts = [
      new THREE.BoxGeometry(0.3, top - yl + 0.4, len).translate(-POOL_X - 0.15, (top + yl - 0.4) / 2, zc),
      new THREE.BoxGeometry(0.3, top - yl + 0.4, len).translate(POOL_X + 0.15, (top + yl - 0.4) / 2, zc),
      new THREE.BoxGeometry(POOL_X * 2 + 0.6, 0.5, 0.3).translate(0, top - 0.25, pl.z0 - 0.15),
    ];
    if (!pl.cutP) parts.push(new THREE.BoxGeometry(POOL_X * 2 + 0.6, top - yl + 0.4, 0.3).translate(0, (top + yl - 0.4) / 2, pl.z1 + 0.15));
    g.add(new THREE.Mesh(mergeGeometries(parts), rimMat));
    const w = new THREE.Mesh(new THREE.PlaneGeometry(POOL_X * 2, len).rotateX(-Math.PI / 2).translate(0, top - 0.12, zc), waterMat);
    g.add(w); g.userData = { pl, w, top, yl };
    group.add(g);
    return g;
  });

  // ---------------- cars standing on the far road, and people at its edge looking back at you ----------------
  const fleet = makeFleet(group, FAR_CARS.length, ctx);
  FAR_CARS.forEach((c, i) => fleet.color(i, c.col, c.kind));
  const setCars = (cut) => {
    FAR_CARS.forEach((c, i) => {
      if (c.z > cut) { fleet.set(i, hideM, false); return; }
      m4.compose(p.set(c.x, farY(c.z), c.z), q.setFromEuler(e.set(Math.atan(0.13) * (c.x < 0 ? -1 : 1), c.x < 0 ? Math.PI : 0, 0, 'YXZ')), sc.set(1, 1, 1));
      fleet.set(i, m4, false);
    });
    fleet.commit();
  };
  const NP = 46;
  const folk = [];
  const crowd = makeCrowd(group, NP, ctx.plainMat(0xffffff, 0.85), { castShadow: false });
  {
    const R = rng(52);
    const SH = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xf4a040];
    for (let i = 0; i < NP; i++) {
      const band = i < 22 ? 0 : 1;
      const x = (R() < 0.5 ? -1 : 1) * (band ? 2.6 + R() * 6.6 : 2.6 + R() * 6.8), z = band ? CUT_Z - 14 - R() * 60 - RET_END : CUT_Z - 1.2 - R() * 12;
      folk.push({ x, z, band, ph: R() * 6.28, wave: R() < 0.5, s: 0.92 + R() * 0.16, yaw: (R() - 0.5) * 0.5, run: R() < 0.6 });
      crowd.color(i, SH[Math.floor(R() * SH.length)], [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66][Math.floor(R() * 4)], SKIN[Math.floor(R() * SKIN.length)], HAIR[Math.floor(R() * HAIR.length)]);
    }
  }
  let state = -1;
  const O = new THREE.Vector3();
  function frame(v, s, camera) {
    // its edge crumbled back while it was away
    const st = v >= V_FAR_RET ? 1 : 0;
    if (st !== state) {
      state = st;
      const cut = st ? CUT_Z - RET_END - 2.5 : 1e9;
      walls[0].visible = !st; walls[1].visible = !!st;
      FAR_B.forEach((b, i) => B.mesh.setMatrixAt(i, st && nearLip[i] ? hideM : B.base[i]));
      B.mesh.instanceMatrix.needsUpdate = true;
      setTrees(cut); setCars(cut);
      poolMeshes.forEach((g) => { g.visible = g.userData.pl.z1 <= cut; });
    }
    WU.uRet.value = st ? RET_END : 0;
    // the people at its edge: the first row wave and back away up their street as it goes; later a few stand far up it
    const av = s.av;
    folk.forEach((f, i) => {
      if ((f.band === 0 && st) || (f.band === 1 && !st && false)) { crowd.pose(i, { x: 0, y: 0, z: 0, visible: false }); return; }
      let z = f.z, walk = 0, stride = 0, yaw = f.yaw;
      if (f.band === 0) { const d = f.run ? 4.2 * Math.max(0, av - 0.25 - f.ph * 0.05) : 0; z = f.z - d; yaw = f.run && d > 0.2 ? Math.PI + f.yaw : f.yaw; walk = d * 2.4; stride = d > 0.05 ? 1.5 : 0; }
      const up = f.wave && !(f.run && f.band === 0 && av > 0.4) ? 1.5 + 0.2 * Math.sin(av * 7 + f.ph) : 0;
      crowd.pose(i, { x: f.x, y: farY(z), z, yaw, s: f.s, walk, stride, armL: up, armR: f.band ? up * 0.0 : 0.0 });
    });
    crowd.commit();
    // the cut pool's far part empties down the face in the first moments
    { const g = poolMeshes[0], u = g.userData; const k = smooth(0.0, 1.6, av); u.w.position.y = -(u.top - u.yl - 0.3) * k; u.w.visible = k < 0.98; }
    // carry it away
    const shift = s.shift;
    const dist = shift + (camera.position.z - CUT_Z) + 0.0;
    const k = dist > DMAX ? DMAX / dist : 1;
    O.set(0, 0, -shift);
    group.position.copy(camera.position).multiplyScalar(1 - k).addScaledVector(O, k);
    group.scale.setScalar(k);
    group.updateMatrixWorld(true);
    FU.uK.value = k; WU.uK.value = k;
    WU.uT.value = av;
    return k;
  }
  return { group, frame, walls };
}
