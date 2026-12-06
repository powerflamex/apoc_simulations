// The other half: the avenue carrying on from the cut (a short rise, a level stretch where the red-and-white tower stands astride
// it, then the hill to the domed hall), the city either side, and under its edge the face of the cut. The whole half is one
// group in its own frame; each frame it is carried `shift` metres along -z. Past 2.5 km it is drawn at 2.5 km and scaled down
// about the camera (the picture is the same; the depth buffer stays precise). So that it can be followed all the way out to 246
// miles and back, what stands on it is drawn TALLER than true the further away it is (K = (distance / 2 km)^0.4, about its
// edge's height), and the tower wider as well: it never shrinks below a dot. Within 2 km everything is true size.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CUT_Z, RET_END, V_FAR_RET } from './timeline.js';
import { FAR_B, DOME, TOWER, TREES, LAMPS, FAR_CARS, FAR_POOLS, POOLS, farY, CUT_Y, JAG, JAG_GLSL, jag, FAR_RUN, POOL_X, WALK_X, LANE_X, FX } from './layout.js';
import { makeBuildings, makeFacadeUniforms } from './facade.js';
import { makeFleet } from './cars.js';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { rng, smooth } from './util.js';

const DMAX = 2500;
export const FU = makeFacadeUniforms();
export const WU = {
  uJag: { value: JAG }, uT: { value: 0 }, uRet: { value: 0 }, uS: { value: 5 }, uG: { value: 5 }, uM: { value: 1 }, uHazeK: { value: 0 }, uFog: { value: 0 }, uGlow: { value: 0 }, uPour: { value: 0 }, uLava: { value: 0 },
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
  const city = new THREE.Group();          // everything that stands on the half (drawn taller when far); the cut face stays in `group`
  group.add(city);
  const lipLine = (x, ret) => CUT_Z - ret + (ret > 0 ? jag(x * 0.9 + 40) * 1.2 : 0);

  // ---------------- the ground: the avenue up the middle, the city's streets and blocks either side ----------------
  {
    const rows = [CUT_Z, CUT_Z - 20, CUT_Z - RET_END, CUT_Z - 105, CUT_Z - 300, CUT_Z - FAR_RUN, CUT_Z - FAR_RUN - 400, CUT_Z - 3200, CUT_Z - 30000];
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
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; city.add(m);
  }

  // ---------------- the face of the cut: the Earth cut open like the school-book picture, the same at every distance ----------------
  // Right under the far street a thin dark band of things you know, cut through: cellars (some lit), pipes pouring water, a metro
  // tunnel with a lit train. Under it the rock glows, dark red at the top to orange and yellow the deeper you look. The picture
  // keeps its size on screen: the band and what is in it are drawn bigger the further away the half is (uS = a quarter of the gap).
  const walls = [0, RET_END].map((ret) => {
    const xs = [-3e6, -3e5, -3e4]; for (let x = -3000; x <= 3000; x += Math.abs(x) < 70 ? 0.7 : Math.abs(x) < 300 ? 15 : 300) xs.push(x); xs.push(3e4, 3e5, 3e6);
    const ds = [0, 2, 8, 30, 120, 600, 3000, 15000, 80000, 400000];
    const pos = [], dep = [], idx = [];
    for (const d of ds) for (const x of xs) { const z = lipLine(x, ret); pos.push(x, farY(z) - d, z); dep.push(d); }
    for (let r = 0; r < ds.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) { const a = r * xs.length + c, b = a + 1, d = a + xs.length, e = d + 1; idx.push(a, e, b, a, d, e); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aD', new THREE.Float32BufferAttribute(dep, 1));
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: WU, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute float aD; varying float vD; varying vec3 vP;
        void main() { vD = aD; vP = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uT; uniform float uS; uniform float uG; uniform float uM; uniform float uSunK; uniform float uBlade; uniform float uHazeK; uniform float uPour;
        varying float vD; varying vec3 vP;
        ${NOISE}
        void main() {
          float d = max(vD, 0.0);
          // the band (14 m of cellars, pipes and the metro) is drawn only a little bigger as the half recedes (sqrt of the gap), so on
          // screen it shrinks to a thin line and the glowing depths open up under it: it reads as zooming out
          float m = uM, Tb = 14.0 * m;
          float bx = vP.x / m, bd = d / m;                       // the band's own metres (14 m deep)
          float aa = max(fwidth(bd), 1e-4);
          float lit = 0.5 + 0.8 * uSunK;
          // ---- the glowing rock: by how far down the visible wall you look, never by lines ----
          float edgeB = 14.0 + 2.2 * (fn(vec2(bx * 0.11, 3.0)) - 0.5) + 0.7 * (fn(vec2(bx * 0.6, 9.0)) - 0.5);
          // the rock under the band, at its true depth: dark rock split by red cracks near the top, glowing red from ~100 m down,
          // orange by a few km, deep orange tens of km down. Its cracks and veins come in fixed real sizes (8 m, 80 m, 800 m and 8 km
          // apart) and each size fades out once it is thinner than a pixel, so as the half recedes the small ones shrink away and
          // bigger ones take over: it reads as zooming out (and in again on the way back).
          float dd = max(0.0, d - edgeB * m);
          float lf = log2(max(fwidth(d), 1e-3) * 70.0), o = floor(lf), tf = fract(lf);
          float sc0 = exp2(o), sc1 = exp2(o + 1.0);
          vec2 q0 = vec2(mod(vP.x / sc0, 157.0), d / sc0 - uT * 0.04), q1 = vec2(mod(vP.x / sc1, 157.0), d / sc1 - uT * 0.02);
          float n = mix(fn(q0) * 0.5 + fn(q0 * 2.3 + 5.0) * 0.3 + fn(q0 * 0.45 + 2.0) * 0.2, fn(q1) * 0.5 + fn(q1 * 2.3 + 5.0) * 0.3 + fn(q1 * 0.45 + 2.0) * 0.2, tf);
          float gg = clamp(log2(1.0 + dd / 120.0) / 9.55 + (n - 0.5) * 0.08, 0.0, 1.2);
          vec3 hot = mix(vec3(0.13, 0.07, 0.05), vec3(0.42, 0.05, 0.015), smoothstep(0.02, 0.16, gg));
          hot = mix(hot, vec3(0.95, 0.12, 0.01), smoothstep(0.14, 0.36, gg));
          hot = mix(hot, vec3(1.1, 0.3, 0.015), smoothstep(0.34, 0.62, gg));
          hot = mix(hot, vec3(1.15, 0.5, 0.03), smoothstep(0.62, 0.95, gg));
          // darker clots, stronger the deeper (big slow convection blotches far down)
          { float clot = smoothstep(0.2, 0.85, n); vec3 dk = hot * vec3(0.62, 0.3, 0.3);
            hot = mix(dk, hot, mix(0.5 + 0.5 * clot, clot, smoothstep(0.45, 0.9, gg))); }
          // the cracks and veins: near-vertical jagged lines, glowing hotter than the rock round them
          float ax = max(fwidth(vP.x), 1e-3);
          float vein = 0.0;
          for (int k = 0; k < 4; k++) {
            float S = 8.0 * pow(10.0, float(k));
            float xs = mod(vP.x / S + 61.3 * float(k), 211.0), ds = d / S;
            float cell = floor(xs), hh = fh(vec2(cell, float(k) * 7.1));
            float cx = cell + 0.5 + 0.5 * (hh - 0.5) + 0.32 * (fn(vec2(ds * 0.9, cell * 1.7 + float(k))) - 0.5) + 0.1 * (fn(vec2(ds * 4.0, cell * 3.1)) - 0.5);
            float w = (0.035 + 0.03 * fn(vec2(ds * 1.3, cell))) * (k == 3 ? 0.5 : 1.0);
            float aaS = ax / S;
            float line = smoothstep(w + aaS, w, abs(xs - cx)) * step(0.3, hh);
            line *= smoothstep(0.35, 0.55, fn(vec2(ds * 0.45 + cell * 3.3, float(k) * 5.0)));     // each crack runs a while, then stops
            line *= smoothstep(0.6, 1.8, w / aaS);                                                    // gone once thinner than a pixel
            line *= step(S * 0.15, dd + 2.0);                                                         // (not up inside the band)
            vein = max(vein, line);
          }
          vec3 veinC = mix(vec3(0.95, 0.16, 0.02), vec3(1.45, 0.78, 0.14), smoothstep(0.1, 0.7, gg));
          hot = mix(hot, veinC, vein * 0.9);
          // ---- the dark band ----
          vec3 band = mix(vec3(0.105, 0.082, 0.068), vec3(0.2, 0.145, 0.105), fn(vec2(bx * 0.33 + 4.0, bd * 0.4))) * (0.78 + 0.4 * fn(vec2(bx, bd) * 1.3)) * lit;
          band = mix(band, vec3(0.46, 0.45, 0.43) * lit, smoothstep(0.6 + aa, 0.6, bd) * smoothstep(0.15, 0.15 + aa, bd));   // the paving's bed
          band = mix(band, vec3(0.05) * lit, smoothstep(0.17 + aa, 0.17, bd));                                              // asphalt
          vec3 glowB = vec3(0.0);
          // cellars under the buildings: two floors of them, some with the light still on
          if (abs(bx) > 9.6) {
            vec2 cg = vec2(bx / 7.0, (bd - 0.9) / 3.3); vec2 ci = floor(cg), cf = fract(cg);
            float ax = aa / 7.0, ay = aa / 3.3;
            float has = step(0.0, cg.y) * step(cg.y, 2.0) * step(0.28, fh(ci));
            float room = has * smoothstep(0.05, 0.05 + ax, cf.x) * smoothstep(0.95, 0.95 - ax, cf.x) * smoothstep(0.1, 0.1 + ay, cf.y) * smoothstep(0.96, 0.96 - ay, cf.y);
            float on = step(0.5, fh(ci + 5.0));
            vec3 rc = mix(vec3(0.06, 0.055, 0.05) * lit, vec3(0.8, 0.6, 0.34), on);
            float stuff = step(0.6, cf.y) * step(fract(cf.x * 2.6 + fh(ci + 2.0)), 0.42);                 // shelves, a boiler
            rc *= 1.0 - 0.6 * stuff;
            float lamp = on * exp(-(pow((cf.x - 0.5) * 5.0, 2.0) + pow((cf.y - 0.2) * 7.0, 2.0)));
            band = mix(band, rc, room);
            glowB += vec3(1.0, 0.8, 0.5) * (0.35 * on + 1.1 * lamp) * room;
          }
          // pipes under the street, each one pouring water down the face
          float water = 0.0;
          for (int i = 0; i < 4; i++) {
            float px = i == 0 ? -2.3 : i == 1 ? 3.0 : i == 2 ? 6.9 : 0.6, pd = i == 0 ? 2.3 : i == 1 ? 3.4 : i == 2 ? 2.0 : 5.2, R = i == 3 ? 0.62 : 0.42;
            float r = length(vec2(bx - px, bd - pd));
            band = mix(band, vec3(0.36, 0.38, 0.4) * lit, smoothstep(R + aa, R, r));
            band = mix(band, vec3(0.015), smoothstep(R * 0.72 + aa, R * 0.72, r));
            float fall = bd - pd, w = R * 0.42 + 0.02 * fall;
            float st = smoothstep(w + aa, w, abs(bx - px + 0.07 * sin(fall * 1.3 + uT * 5.0 + float(i))))
              * step(0.0, fall) * smoothstep(15.0, 5.0, fall) * (0.55 + 0.45 * fn(vec2(bx * 9.0 + float(i) * 3.0, fall * 1.4 - uT * 8.0)));
            water = max(water, st);
          }
          // the metro: a tunnel cut clean through, a train stopped in it with its lights on
          vec2 tc = vec2(bx + 6.2, bd - 9.2);
          float tr = length(tc);
          band = mix(band, vec3(0.62, 0.61, 0.58) * lit, smoothstep(3.35 + aa, 3.35, tr));
          band = mix(band, vec3(0.035, 0.035, 0.045), smoothstep(3.0 + aa, 3.0, tr));
          {
            float body = smoothstep(1.5 + aa, 1.5, abs(tc.x)) * smoothstep(-2.05 - aa, -2.05, tc.y) * smoothstep(2.2 + aa, 2.2, tc.y) * smoothstep(3.0, 3.0 - aa, tr);
            vec3 bc = vec3(0.78, 0.8, 0.84) * (0.55 + 0.25 * lit);
            bc = mix(bc, vec3(0.8, 0.1, 0.08), smoothstep(0.25 - aa, 0.25, tc.y) * smoothstep(0.62 + aa, 0.62, tc.y));          // a red stripe
            float scr = smoothstep(1.2 + aa, 1.2, abs(tc.x)) * smoothstep(-1.45 - aa, -1.45, tc.y) * smoothstep(-0.1 + aa, -0.1, tc.y);
            float sign = smoothstep(0.8 + aa, 0.8, abs(tc.x)) * smoothstep(-1.92 - aa, -1.92, tc.y) * smoothstep(-1.62 + aa, -1.62, tc.y);
            float lampL = smoothstep(0.26 + aa, 0.26, length(tc - vec2(-0.98, 1.35))), lampR = smoothstep(0.26 + aa, 0.26, length(tc - vec2(0.98, 1.35)));
            band = mix(band, bc, body);
            band = mix(band, vec3(0.1, 0.12, 0.16), body * scr);
            glowB += body * (scr * vec3(1.0, 0.86, 0.6) * 0.75 + sign * vec3(1.2, 0.7, 0.1) + (lampL + lampR) * vec3(2.2, 2.1, 1.8));
            glowB += vec3(1.0, 0.9, 0.7) * 0.12 * smoothstep(3.0, 1.0, tr) * (1.0 - body);                                     // its light on the tunnel
          }
          // the band's underside, where the rock under it starts to glow
          band += vec3(0.55, 0.06, 0.01) * smoothstep(edgeB - 3.0, edgeB, bd);
          float inBand = smoothstep(edgeB + aa, edgeB - aa, bd);
          vec3 col = mix(hot, band + glowB, inBand);
          col = mix(col, vec3(0.8, 0.9, 1.0) * lit, clamp(water, 0.0, 1.0) * 0.9);
          // the pool that was cut in two, emptying down the face in the first moments
          float pw = uPour * step(abs(vP.x), ${POOL_X.toFixed(2)}) * smoothstep(26.0, 0.0, d) * (0.55 + 0.45 * fn(vec2(vP.x * 5.0, d * 0.7 - uT * 9.0)));
          col = mix(col, vec3(0.86, 0.94, 1.0), clamp(pw, 0.0, 1.0));
          // the glare of the slit itself in the first moments
          col += vec3(1.3, 0.62, 0.2) * uBlade * 0.3;
          // far away it is paler and bluer
          col = mix(col, vec3(0.62, 0.72, 0.9), uHazeK);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; group.add(m);
    return m;
  });

  // ---------------- the landmark: a red-and-white lattice tower astride the avenue, just behind the far edge ----------------
  const tower = new THREE.Group();
  {
    const H = TOWER.h, B = TOWER.b, parts = [];
    const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), mid = new THREE.Vector3(), qq = new THREE.Quaternion();
    const RED = [0.8, 0.09, 0.05], WHITE = [0.95, 0.95, 0.93];
    const paint = (g, y) => { const c = Math.floor(y / (H / 11)) % 2 === 0 ? RED : WHITE, n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const beam = (a, b, t) => { dir.subVectors(b, a); const L = dir.length(); mid.addVectors(a, b).multiplyScalar(0.5); qq.setFromUnitVectors(up, dir.normalize()); const g = new THREE.BoxGeometry(t, L, t).applyQuaternion(qq).translate(mid.x, mid.y, mid.z); parts.push(paint(g, mid.y)); };
    const box = (w, h, d2, y) => parts.push(paint(new THREE.BoxGeometry(w, h, d2).translate(0, y, 0), y));
    const HL = 0.6 * H, N = 15;
    const wAt = (y) => B * (1 - 0.87 * Math.pow(Math.min(1, y / HL), 0.5));
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (let i = 0; i < N; i++) {
      const y0 = HL * Math.pow(i / N, 1.25), y1 = HL * Math.pow((i + 1) / N, 1.25), w0 = wAt(y0), w1 = wAt(y1), t = 1.1 - 0.5 * i / N;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(V(sx * w0, y0, sz * w0), V(sx * w1, y1, sz * w1), t);
      // a ring of girders at the top of each stage, and cross braces on all four faces (none across the avenue at street level)
      for (const s of [-1, 1]) { beam(V(-w1, y1, s * w1), V(w1, y1, s * w1), 0.5); beam(V(s * w1, y1, -w1), V(s * w1, y1, w1), 0.5); }
      if (i > 0) for (const s of [-1, 1]) {
        beam(V(-w0, y0, s * w0), V(w1, y1, s * w1), 0.34); beam(V(w0, y0, s * w0), V(-w1, y1, s * w1), 0.34);
        beam(V(s * w0, y0, -w0), V(s * w1, y1, w1), 0.34); beam(V(s * w0, y0, w0), V(s * w1, y1, -w1), 0.34);
      }
    }
    // a solid shaft inside the lattice from 24 m up (the avenue runs under it), so the tower is still a shape when it is a few pixels tall
    for (let i = 0; i < 26; i++) { const ya = 24 + (HL - 24) * i / 26, yb = 24 + (HL - 24) * (i + 1) / 26, w = 1.3 * wAt((ya + yb) / 2); box(w, yb - ya, w, (ya + yb) / 2); }
    box(wAt(HL * 0.34) * 2 + 3, 5, wAt(HL * 0.34) * 2 + 3, HL * 0.34);            // the first deck
    box(5.5, 7, 5.5, HL + 2);                                                       // the top deck
    box(2.2, 0.26 * H, 2.2, HL + 0.13 * H);                                         // the mast
    box(0.9, 0.14 * H, 0.9, HL + 0.33 * H);                                         // the antenna
    const mesh = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1 }));
    mesh.frustumCulled = false;
    tower.add(mesh);
    tower.position.set(0, farY(TOWER.z), TOWER.z);
    city.add(tower);
  }

  // ---------------- the buildings and the dome ----------------
  const B = makeBuildings(FAR_B, FU, 17);
  city.add(B.mesh);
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
    for (const m of [hall, dome]) { m.position.set(DOME.x, y, DOME.z); m.frustumCulled = false; city.add(m); }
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
  for (const m of [trunks, crowns, lamps]) { m.frustumCulled = false; city.add(m); }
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
    city.add(g);
    return g;
  });

  // ---------------- cars standing on the far road, and people at its edge looking back at you ----------------
  const fleet = makeFleet(city, FAR_CARS.length, ctx);
  FAR_CARS.forEach((c, i) => fleet.color(i, c.col, c.kind));
  const setCars = (cut) => {
    FAR_CARS.forEach((c, i) => {
      if (c.z > cut) { fleet.set(i, hideM, false); return; }
      m4.compose(p.set(c.x, farY(c.z), c.z), q.setFromEuler(e.set(Math.atan((farY(c.z - 2) - farY(c.z + 2)) / 4) * (c.x < 0 ? -1 : 1), c.x < 0 ? Math.PI : 0, 0, 'YXZ')), sc.set(1, 1, 1));
      fleet.set(i, m4, false);
    });
    fleet.commit();
  };
  const NP = 46;
  const folk = [];
  const crowd = makeCrowd(city, NP, ctx.plainMat(0xffffff, 0.85), { castShadow: false });
  {
    const R = rng(52);
    const SH = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xf4a040];
    for (let i = 0; i < NP; i++) {
      const band = i < 22 ? 0 : 1;
      const edgeRow = band && i < 36;
      const x = (R() < 0.5 ? -1 : 1) * (2.7 + R() * 5.0), z = band ? CUT_Z - RET_END - (edgeRow ? 1.8 + R() * 2.6 : 6 + R() * 40) : CUT_Z - 1.2 - R() * 12;
      folk.push({ x, z, band, ph: R() * 6.28, wave: R() < 0.5, s: 0.92 + R() * 0.16, yaw: (R() - 0.5) * 0.5, run: R() < 0.6 });
      crowd.color(i, SH[Math.floor(R() * SH.length)], [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66][Math.floor(R() * 4)], SKIN[Math.floor(R() * SKIN.length)], HAIR[Math.floor(R() * HAIR.length)]);
    }
  }
  let state = -1;
  const O = new THREE.Vector3(), TOP = new THREE.Vector3();
  function frame(v, s, camera, glows) {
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
    // the people on it: the first row at the cut back away up their street as it goes; the rest stand on what becomes its edge,
    // looking back at you (they wave as it leaves, and again when it comes home)
    const av = s.av;
    const home = smooth(36, 39, v);
    folk.forEach((f, i) => {
      if (f.band === 0 && st) { crowd.pose(i, { x: 0, y: 0, z: 0, visible: false }); return; }
      let z = f.z, walk = 0, stride = 0, yaw = f.yaw;
      if (f.band === 0) { const d = f.run ? 4.2 * Math.max(0, av - 0.25 - f.ph * 0.05) : 0; z = f.z - d; yaw = f.run && d > 0.2 ? Math.PI + f.yaw : f.yaw; walk = d * 2.4; stride = d > 0.05 ? 1.5 : 0; }
      const waving = f.band === 0 ? !(f.run && av > 0.4) : (av < 6 || home > 0);
      const up = f.wave && waving ? 1.5 + 0.2 * Math.sin(av * 7 + f.ph) : 0;
      crowd.pose(i, { x: f.x, y: farY(z), z, yaw, s: f.s, walk, stride, armL: up, armR: f.wave ? 0.1 : 1.25 * (f.band ? home : 0) });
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
    // what stands on it is drawn taller the further off it is (about its edge's height), the tower wider too
    const K = Math.max(1, Math.pow(Math.max(dist, 1) / 2000, 0.4));
    const y0 = st ? farY(CUT_Z - RET_END - 1) : CUT_Y;
    city.scale.set(1, K, 1); city.position.set(0, y0 * (1 - K), 0);
    // the tower: from 300 m out it is drawn wider, from 800 m taller, so its outline holds (about 58 x 22 px at 246 miles)
    { const Kw = Math.max(1, Math.pow(Math.max(dist, 1) / 300, 0.8)), Kt = Math.max(1, Math.pow(Math.max(dist, 1) / 800, 0.58)); tower.scale.set(Kw, Math.max(Kt, K) / K, Kw); }
    group.updateMatrixWorld(true);
    FU.uK.value = k; WU.uK.value = k;
    WU.uT.value = av;
    // the tower's beacon: a red light at its top that never gets smaller than a few pixels
    if (glows) {
      TOP.set(0, TOWER.h * 0.6, 0); tower.localToWorld(TOP);
      const dd = camera.position.distanceTo(TOP);
      const blink = 0.55 + 0.45 * Math.sin(av * 5.0);
      const farK = smooth(300, 3000, dist);
      glows.add(TOP.x, TOP.y, TOP.z, Math.max(4.0, dd * 0.012) * farK, 2.6 * blink * farK, 0.2 * blink * farK, 0.08 * blink * farK);
    }
    s.farK = K; s.farDist = dist;
    return k;
  }
  return { group, city, tower, frame, walls };
}
