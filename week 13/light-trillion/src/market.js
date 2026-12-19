// The market street and the town round it.
//  - the houses along the street: one instanced box each, their street faces drawn in the material (plaster in warm colours,
//    tall windows with white frames and open shutters, a shop front with a sign band on the ground floor, a cornice), real
//    window sills and flower boxes, terracotta roofs behind the parapets; a church with a bell tower closes the street up-sun
//  - the stalls: striped canopies (they flap in the gusts), cloth-covered tables, piles of fruit, crates, flowers
//  - bunting across the street; the TV aerial on the roof where you rise (bends in the wind above the roofs)
//  - the town: blocks of houses out to ~450 m (instanced), then a ground that draws more town, then fields, a river, hills
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp } from './util.js';
import { W2, STALL, FLOOR, ROOF_Y, SILL, WIN_H, WIN_W, RISE_BAY, WINDOWS, AERIAL } from './layout.js';
import { GUST_GLSL, gustUniforms } from './wind.js';
const GU0 = gustUniforms();

const HOLES = WINDOWS.map((w) => new THREE.Vector4(w.z, SILL(w.f), WIN_W, WIN_H));
export const MU = { uG: { value: GU0.map((g) => new THREE.Vector4(g[0], g[1], g[2], g[3])) }, uGk: { value: GU0.map((g) => g[4]) }, uGT: { value: 0 }, uHole: { value: HOLES }, uGust: { value: 0 }, uT: { value: 0 }, uSkyRef: { value: new THREE.Color(0.75, 0.82, 0.92) }, uHaze: { value: new THREE.Color(0.75, 0.8, 0.88) }, uHazeD: { value: 1 / 2500 } };

const NOISE = /* glsl */ `
float mh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float mn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mh(i), mh(i + vec2(1, 0)), f.x), mix(mh(i + vec2(0, 1)), mh(i + vec2(1, 1)), f.x), f.y); }
float mf(vec2 p) { return mn(p) * 0.55 + mn(p * 2.1 + 5.3) * 0.3 + mn(p * 4.7 + 1.7) * 0.15; }
`;
// aerial haze added to any standard material: fades to uHaze with distance from the camera
function hazed(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uHaze = MU.uHaze; sh.uniforms.uHazeD = MU.uHazeD;
    if (!/varying vec3 vWH;/.test(sh.vertexShader)) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWH;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vWH = (modelMatrix * wq).xyz; }');
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWH; uniform vec3 uHaze; uniform float uHazeD;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n{ float hd = length(vWH - cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-pow(hd * uHazeD, 1.3))); }');
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.customProgramCacheKey = () => key() + '-hz';
  return m;
}
export { hazed };

// ---------- the house fronts ----------
function facadeMat(detail) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSkyRef = MU.uSkyRef; sh.uniforms.uHole = MU.uHole;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aB; attribute vec3 aC; varying vec4 vB; varying vec3 vC; varying vec3 vWP; varying vec3 vNW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vB = aB; vC = aC; { vec4 wq = instanceMatrix * vec4(transformed, 1.0); vWP = (modelMatrix * wq).xyz; vNW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vB; varying vec3 vC; varying vec3 vWP; varying vec3 vNW; uniform vec3 uSkyRef; uniform vec4 uHole[${WINDOWS.length}];
      float gGlass = 0.0, gDark = 0.0;
      ${NOISE}
      float box(vec2 p, vec2 a, vec2 b) { return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 P = vWP;
        float seed = vB.w;
        vec3 wall = vC * (0.9 + 0.14 * mf(P.zy * 2.3 + seed * 7.0) - 0.08 * mn(P.zy * 19.0));
        // weathering: darker near the ground, streaks under the cornice
        wall *= 0.86 + 0.14 * smoothstep(0.0, 1.2, P.y);
        vec3 col = wall;
        bool front = abs(vNW.x) > 0.5 && vNW.x * P.x < 0.0;
        // the open windows where people lean out: real holes (a dark room is built behind each)
        if (front && P.x > 0.0) for (int i = 0; i < ${WINDOWS.length}; i++) { vec4 hl = uHole[i]; if (abs(P.z - hl.x) < hl.z * 0.5 && P.y > hl.y && P.y < hl.y + hl.w) discard; }
        if (front && ${detail ? '1' : '0'} == 1) {
          float u = P.z - vB.x, w = vB.y, h = vB.z, y = P.y;
          // ground floor: a shop front (dark glass, frame), a sign band, a stone band over it
          if (y < 4.2) {
            vec3 stone = vec3(0.62, 0.58, 0.52) * (0.85 + 0.2 * mn(P.zy * 8.0));
            col = mix(wall, stone, 0.35);
            float sx0 = 0.35, sx1 = w - 0.35;
            float win = box(vec2(u, y), vec2(sx0, 0.45), vec2(sx1, 3.05));
            float frame = box(vec2(u, y), vec2(sx0 - 0.08, 0.38), vec2(sx1 + 0.08, 3.12)) - win;
            float mull = step(abs(fract((u - sx0) / ((sx1 - sx0) / 3.0) + 0.5) - 0.5) * (sx1 - sx0) / 3.0, 0.04) * win;
            vec3 shopC = vec3(0.07, 0.08, 0.09) + vec3(0.25, 0.2, 0.15) * mf(P.zy * 1.7 + seed) * 0.6;
            col = mix(col, shopC, win); gGlass = max(gGlass, win * 0.55); gDark = max(gDark, win);
            col = mix(col, vec3(0.2, 0.17, 0.14), max(frame, mull));
            float sign = box(vec2(u, y), vec2(sx0, 3.3), vec2(sx1, 3.95));
            vec3 signC = 0.5 + 0.45 * cos(6.2831 * (seed * 3.7 + vec3(0.0, 0.33, 0.67)));
            float letters = step(0.45, mn(vec2(u * 5.5, floor(y * 3.0) + seed * 9.0))) * box(vec2(u, y), vec2(sx0 + 0.5, 3.45), vec2(sx1 - 0.5, 3.8));
            col = mix(col, mix(signC * 0.55, vec3(0.95, 0.92, 0.85), letters), sign);
            col = mix(col, stone * 1.1, box(vec2(u, y), vec2(-1.0, 4.02), vec2(w + 1.0, 4.2)));
          } else if (y < h - 0.45) {
            // upper floors: tall windows with white frames, two panes, open shutters, a sill
            float f = floor((y - 4.2) / 3.2);
            float fy = 4.2 + f * 3.2;
            float n = max(1.0, floor((w - 0.6) / 2.3));
            float cw = w / n;
            float ci = floor(u / cw);
            float cu = u - (ci + 0.5) * cw;           // across the window, 0 at its centre
            float sill = fy + 0.72, top = sill + ${WIN_H.toFixed(2)};
            float hw = ${(WIN_W / 2).toFixed(3)};
            float win = box(vec2(cu, y), vec2(-hw, sill), vec2(hw, top));
            float frame = box(vec2(cu, y), vec2(-hw - 0.09, sill - 0.04), vec2(hw + 0.09, top + 0.09)) - win;
            float inner = win * (step(abs(cu), 0.035) + step(abs(y - (sill + 1.05)), 0.03)) ;
            float rnd = mh(vec2(ci + seed * 31.0, f + 7.0));
            float open = step(0.72, rnd);
            // glass: the sky reflected (lighter at the top), a curtain inside some
            float gy = (y - sill) / ${WIN_H.toFixed(2)};
            vec3 glass = mix(vec3(0.16, 0.18, 0.21), uSkyRef * 0.55, 0.35 + 0.4 * gy) * (0.85 + 0.3 * mn(vec2(cu * 3.0, y * 2.0) + seed));
            float curtain = step(0.5, mh(vec2(ci * 3.1 + seed, f))) * smoothstep(0.25, 0.1, abs(abs(cu) - hw * 0.7));
            glass = mix(glass, vec3(0.75, 0.68, 0.56) * 0.6, curtain * 0.7);
            vec3 inside = vec3(0.06, 0.05, 0.045) + vec3(0.12, 0.09, 0.07) * smoothstep(sill, top, y) * 0.5;
            vec3 wc = mix(glass, inside, open);
            col = mix(col, wc, win); gGlass = max(gGlass, win * (1.0 - open)); gDark = max(gDark, win);
            col = mix(col, vec3(0.93, 0.92, 0.88), max(frame, inner * (1.0 - open)));
            // open shutters either side, louvred, one colour per house
            float shL = box(vec2(cu, y), vec2(-hw - 0.62, sill - 0.02), vec2(-hw - 0.11, top + 0.05));
            float shR = box(vec2(cu, y), vec2(hw + 0.11, sill - 0.02), vec2(hw + 0.62, top + 0.05));
            vec3 shC = mix(vec3(0.17, 0.38, 0.27), vec3(0.2, 0.32, 0.52), step(0.5, fract(seed * 13.7)));
            shC = mix(shC, vec3(0.45, 0.25, 0.14), step(0.78, fract(seed * 5.3)));
            float lou = 0.8 + 0.2 * step(0.5, fract(y * 9.0));
            col = mix(col, shC * lou, max(shL, shR) * step(0.18, mh(vec2(ci + seed, f + 2.0))));
            // a lintel shadow over the window
            col *= 1.0 - 0.35 * box(vec2(cu, y), vec2(-hw - 0.09, top + 0.09), vec2(hw + 0.09, top + 0.2)) * smoothstep(top + 0.2, top + 0.09, y);
            // floor band
            col = mix(col, wall * 0.82, box(vec2(u, y), vec2(-1.0, fy - 0.08), vec2(w + 1.0, fy + 0.05)));
          } else {
            // the cornice: a pale moulding and its shadow
            float c = smoothstep(h - 0.45, h - 0.3, y);
            col = mix(wall * 0.7, vec3(0.88, 0.84, 0.76), c);
          }
          // edges between houses: a thin shadow
          col *= 0.75 + 0.25 * smoothstep(0.0, 0.08, u) * smoothstep(0.0, 0.08, w - u);
        }
        diffuseColor.rgb = col;
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, gGlass);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSkyRef * gGlass * 0.12;');
  };
  m.customProgramCacheKey = () => 'facade-' + detail;
  return hazed(m);
}

function roofMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; varying vec3 vC; varying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vC = aC; { vec4 wq = instanceMatrix * vec4(transformed, 1.0); vWP = (modelMatrix * wq).xyz; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vC; varying vec3 vWP;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p = vWP.xz + vWP.y;
          float rows = 0.75 + 0.25 * smoothstep(0.0, 0.25, fract(vWP.y * 3.4 + vWP.x * 0.0));
          float tiles = 0.85 + 0.15 * step(0.5, fract(vWP.z * 4.0 + 0.5 * floor(vWP.y * 3.4)));
          diffuseColor.rgb = vC * rows * tiles * (0.8 + 0.35 * mf(p * 0.7)) * (0.9 + 0.2 * mn(p * 6.0)); }`);
  };
  m.customProgramCacheKey = () => 'roof';
  return hazed(m);
}

// ---------- the stall canopies (striped cloth that flaps in the gusts) ----------
function canopyMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = MU.uT; sh.uniforms.uG = MU.uG; sh.uniforms.uGk = MU.uGk; sh.uniforms.uGT = MU.uGT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 aC; attribute vec3 aC2; attribute float aS; varying vec3 vC; varying vec3 vC2; varying vec2 vL; uniform float uT;\n${GUST_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vC = aC; vC2 = aC2; vL = position.xz;
        { float edge = smoothstep(-0.2, 0.9, position.z);   // the front edge (and its valance) flaps most
          float lg = gustAt((instanceMatrix * vec4(position, 1.0)).z);   // the gust where this bit of cloth is
          float f = 9.0 + 9.0 * lg;
          float w = sin(uT * f + aS * 6.0 + position.x * 2.5) * 0.6 + sin(uT * f * 1.7 + aS * 3.0 - position.x * 4.0) * 0.4;
          transformed.y += (0.015 + 0.2 * lg) * edge * w + 0.16 * lg * edge;
          transformed.z -= 0.14 * lg * edge * (0.6 + 0.4 * w); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC; varying vec3 vC2; varying vec2 vL;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float s = step(0.5, fract(vL.x * 2.2));
          diffuseColor.rgb = mix(vC, vC2, s); }`)
      // sunlight through the cloth: the underside glows a little with its colour
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16 * (gl_FrontFacing ? 0.0 : 1.0);');
  };
  m.customProgramCacheKey = () => 'canopy';
  return hazed(m);
}

// ---------- bunting: triangles on strings across the street, fluttering ----------
function buntingMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = MU.uT; sh.uniforms.uG = MU.uG; sh.uniforms.uGk = MU.uGk; sh.uniforms.uGT = MU.uGT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT; attribute float aS;\n${GUST_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float k = -position.y / 0.32;      // 0 at the string, 1 at the tip
          float lg = gustAt(instanceMatrix[3].z);
          float f = 8.0 + 14.0 * lg;
          float w = sin(uT * f + aS * 7.0) * 0.6 + sin(uT * f * 1.6 + aS * 3.0) * 0.4;
          transformed.z -= k * (0.03 + 0.26 * lg) * (0.75 + 0.25 * w);
          transformed.y += k * (0.2 * lg + 0.05 * lg * w); }`);
  };
  m.customProgramCacheKey = () => 'bunting';
  return hazed(m);
}

// ---------- the ground: cobbles in the street; far away more town, then fields, a river, hills ----------
function groundMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec2 p = vWP.xz;
        float dist = length(vWP - cameraPosition);
        float fw = max(fwidth(p.x), fwidth(p.y));
        vec3 col;
        if (abs(p.x) < ${W2.toFixed(2)} && abs(p.y) < 150.0) {
          // cobbles: rounded stones in rows, dark joints; worn smooth down the middle
          vec2 g = vec2(p.x / 0.16, p.y / 0.2);
          g.x += 0.5 * mod(floor(g.y), 2.0);
          vec2 f = fract(g) - 0.5, id = floor(g);
          float stone = smoothstep(0.5, 0.36, max(abs(f.x), abs(f.y)) + 0.08 * mn(id * 3.1));
          stone = mix(0.6, stone, clamp(1.0 - fw * 6.0, 0.0, 1.0));
          vec3 sc = vec3(0.5, 0.47, 0.43) * (0.8 + 0.35 * mh(id)) * (0.85 + 0.2 * mf(p * 0.8));
          col = mix(vec3(0.2, 0.19, 0.17), sc, stone);
          col *= 0.92 + 0.1 * smoothstep(3.0, 0.0, abs(p.x));
        } else {
          // the town seen from above: roofs in blocks, streets, a few trees; out past 1.5 km fields, a river
          vec2 b = vec2(p.x / 34.0, p.y / 46.0);
          vec2 bf = fract(b), bi = floor(b);
          float street = step(bf.x, 0.18) + step(bf.y, 0.14);
          vec2 q = vec2(p.x / 7.5, p.y / 9.0);
          vec3 roofC = mix(vec3(0.58, 0.3, 0.2), vec3(0.47, 0.4, 0.36), step(0.7, mh(floor(q) + 3.0)));
          roofC *= 0.75 + 0.4 * mh(floor(q));
          float court = smoothstep(0.32, 0.3, max(abs(bf.x - 0.59), abs(bf.y - 0.57)));
          vec3 town = mix(roofC, vec3(0.3, 0.36, 0.22) * (0.7 + 0.5 * mn(p * 0.3)), court * 0.8);
          town = mix(town, vec3(0.36, 0.35, 0.33), clamp(street, 0.0, 1.0));
          float r = length(p);
          float edge = smoothstep(1300.0, 2300.0, r + 400.0 * (mf(p * 0.002) - 0.5));
          vec2 fq = p / vec2(260.0, 180.0);
          float fid = mh(floor(fq + 0.3 * mf(p * 0.004)));
          vec3 field = mix(vec3(0.33, 0.42, 0.2), vec3(0.62, 0.55, 0.3), step(0.6, fid));
          field = mix(field, vec3(0.24, 0.32, 0.16), step(0.85, fid));
          field *= 0.85 + 0.25 * mn(p * 0.02);
          float road = smoothstep(4.0, 1.0, abs(fract(p.x / 900.0 + 0.2 * sin(p.y / 700.0)) - 0.5) * 900.0);
          field = mix(field, vec3(0.45, 0.43, 0.4), road * 0.8);
          col = mix(town, field, edge);
          // the river: a winding band across everything far out
          float rv = abs(p.x - 2600.0 - 500.0 * sin(p.y / 1900.0) - 200.0 * sin(p.y / 610.0));
          col = mix(col, vec3(0.16, 0.24, 0.3), smoothstep(90.0, 60.0, rv));
          col = mix(col, vec3(0.42, 0.42, 0.38), smoothstep(fw * 60.0 + 200.0, 0.0, dist) * 0.0);
        }
        diffuseColor.rgb = col;
      }`);
  };
  m.customProgramCacheKey = () => 'ground';
  return hazed(m);
}

// a pitched roof prism: unit size (x across -0.5..0.5, ridge along z), height 1
function prismGeo() {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  // ExtrudeGeometry extrudes along z, the triangle in xy: just what we want
  return g;
}

export function makeMarket(scene, shadowy) {
  const R = rng(777);
  const out = { aerial: null, near: [] };
  // ---- the houses along the market street ----
  const BAYS = [];
  const COLS = [[0.86, 0.7, 0.48], [0.84, 0.58, 0.46], [0.9, 0.84, 0.7], [0.92, 0.8, 0.56], [0.74, 0.47, 0.34], [0.7, 0.74, 0.72], [0.8, 0.74, 0.62], [0.88, 0.66, 0.56], [0.68, 0.7, 0.56]];
  for (const side of [-1, 1]) {
    let z = -140;
    while (z < 140) {
      let w = 5.6 + R() * 3.0;
      let h = R() < 0.35 ? FLOOR[4] + 0.5 : ROOF_Y;
      if (side === 1 && z < RISE_BAY.z0 && z + w > RISE_BAY.z0 - 2.5) w = RISE_BAY.z0 - z;   // leave room for the bay you rise past
      if (side === 1 && Math.abs(z - RISE_BAY.z0) < 1e-6) { w = RISE_BAY.w; h = ROOF_Y; }
      if (side === 1 && z > RISE_BAY.z0 && z < RISE_BAY.z0 + RISE_BAY.w + 6 && h > ROOF_Y) h = ROOF_Y;      // low neighbours by the aerial
      if (w < 2) { z += w; continue; }
      BAYS.push({ side, z0: z, w, h, c: COLS[Math.floor(R() * COLS.length)], seed: R() });
      z += w;
    }
  }
  const N = BAYS.length;
  const boxG = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const facades = new THREE.InstancedMesh(boxG, facadeMat(true), N);
  const aB = new Float32Array(N * 4), aC = new Float32Array(N * 3);
  const m4 = new THREE.Matrix4();
  const DEPTH = 9.4;
  BAYS.forEach((b, i) => {
    m4.makeScale(DEPTH, b.h, b.w).setPosition(b.side * (W2 + DEPTH / 2), 0, b.z0 + b.w / 2);
    facades.setMatrixAt(i, m4);
    aB.set([b.z0, b.w, b.h, b.seed], i * 4); aC.set(b.c, i * 3);
  });
  boxG.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4));
  boxG.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 3));
  shadowy(facades); scene.add(facades);
  // roofs: a terracotta prism behind each parapet (ridge along the street)
  const roofG = prismGeo();
  const roofs = new THREE.InstancedMesh(roofG, roofMat(), N);
  const rC = new Float32Array(N * 3);
  BAYS.forEach((b, i) => {
    m4.makeScale(DEPTH - 0.6, 2.6 + 0.4 * R(), b.w).setPosition(b.side * (W2 + 0.3 + (DEPTH - 0.6) / 2), b.h - 0.35, b.z0 + b.w / 2);
    roofs.setMatrixAt(i, m4);
    rC.set(R() < 0.8 ? [0.66, 0.33, 0.22] : [0.5, 0.42, 0.36], i * 3);
  });
  roofG.setAttribute('aC', new THREE.InstancedBufferAttribute(rC, 3));
  shadowy(roofs); scene.add(roofs);
  // parapet copings: a pale ledge along each roof line
  {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const cop = new THREE.InstancedMesh(g, hazed(new THREE.MeshStandardMaterial({ color: 0xd8cfbf, roughness: 0.8 })), N);
    BAYS.forEach((b, i) => { m4.makeScale(0.42, 0.16, b.w).setPosition(b.side * (W2 + 0.1), b.h - 0.02, b.z0 + b.w / 2); cop.setMatrixAt(i, m4); });
    shadowy(cop); scene.add(cop);
  }
  // window sills (real ledges) and flower boxes on the near houses
  {
    const sills = [], boxes = [], flowers = [];
    for (const b of BAYS) {
      if (Math.abs(b.z0) > 70) continue;
      const nf = b.h > ROOF_Y + 1 ? 3 : 2;
      const n = Math.max(1, Math.floor((b.w - 0.6) / 2.3)), cw = b.w / n;
      for (let f = 1; f <= nf; f++) for (let c = 0; c < n; c++) {
        const z = b.z0 + (c + 0.5) * cw, y = SILL(f);
        sills.push([b.side * (W2 - 0.09), y - 0.06, z, 0.18, 0.08, WIN_W + 0.3]);
        const r = (b.seed * 97 + f * 13 + c * 7) % 1;
        const isPeople = b.side === 1 && Math.abs(b.z0 - RISE_BAY.z0) < 1e-6;
        if (!isPeople && r < 0.45) {
          boxes.push([b.side * (W2 - 0.17), y + 0.02, z, 0.22, 0.2, WIN_W]);
          for (let k = 0; k < 9; k++) flowers.push([b.side * (W2 - 0.17 + (R() - 0.5) * 0.12), y + 0.22 + R() * 0.08, z + (R() - 0.5) * (WIN_W - 0.12), r]);
        }
      }
    }
    const sg = new THREE.BoxGeometry(1, 1, 1);
    const sm = new THREE.InstancedMesh(sg, hazed(new THREE.MeshStandardMaterial({ color: 0xe2dccf, roughness: 0.8 })), sills.length);
    sills.forEach(([x, y, z, sx, sy, sz], i) => { m4.makeScale(sx, sy, sz).setPosition(x, y, z); sm.setMatrixAt(i, m4); });
    shadowy(sm); scene.add(sm);
    const bm = new THREE.InstancedMesh(sg, hazed(new THREE.MeshStandardMaterial({ color: 0x7a4a2c, roughness: 0.85 })), boxes.length);
    boxes.forEach(([x, y, z, sx, sy, sz], i) => { m4.makeScale(sx, sy, sz).setPosition(x, y + sy / 2, z); bm.setMatrixAt(i, m4); });
    shadowy(bm); scene.add(bm);
    const fg = new THREE.IcosahedronGeometry(0.075, 1);
    const fm = new THREE.InstancedMesh(fg, hazed(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 })), flowers.length);
    const FC = [0xd8263a, 0xf05a8a, 0xf6f0e8, 0xe83a2a, 0xb03adc, 0x3d8a3a];
    const c = new THREE.Color();
    flowers.forEach(([x, y, z, r], i) => { m4.makeScale(1, 0.8, 1).setPosition(x, y, z); fm.setMatrixAt(i, m4); fm.setColorAt(i, c.set(FC[Math.floor(((r * 1000 + i * 0.37) % 1) * FC.length)])); });
    shadowy(fm); scene.add(fm);
  }
  // the open windows where people lean out: a dark room behind, the casements swung open
  {
    const roomG = new THREE.BoxGeometry(1, 1, 1);
    const roomM = hazed(new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1, side: THREE.BackSide }));
    const caseM = hazed(new THREE.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.5 }));
    const glassM = new THREE.MeshStandardMaterial({ color: 0x8aa0b4, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.45 });
    for (const w of WINDOWS) {
      const y0 = SILL(w.f);
      const room = new THREE.Mesh(roomG, roomM);
      room.scale.set(1.6, WIN_H + 0.6, WIN_W + 1.2); room.position.set(W2 + 0.8, y0 + WIN_H / 2 + 0.1, w.z);
      room.receiveShadow = true; scene.add(room);
      // the frame round the opening
      const fm = new THREE.Mesh(new THREE.BoxGeometry(0.12, WIN_H + 0.16, WIN_W + 0.16), caseM); fm.position.set(W2 + 0.02, y0 + WIN_H / 2, w.z);
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.2, WIN_H, WIN_W), caseM); hole.position.copy(fm.position);
      // (a frame = the big box minus the opening: draw four bars instead)
      for (const [dy, dz, sy, sz] of [[WIN_H / 2 + 0.04, 0, 0.08, WIN_W + 0.16], [-WIN_H / 2 - 0.04, 0, 0.08, WIN_W + 0.16], [0, WIN_W / 2 + 0.04, WIN_H, 0.08], [0, -WIN_W / 2 - 0.04, WIN_H, 0.08]]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, sy, sz), caseM); bar.position.set(W2 - 0.03, y0 + WIN_H / 2 + dy, w.z + dz); bar.castShadow = true; scene.add(bar);
      }
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        g.position.set(W2 - 0.02, y0, w.z + s * WIN_W / 2);
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.05, WIN_H, 0.06), caseM); fr.position.set(-0.26, WIN_H / 2, -s * 0.0);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.02, WIN_H - 0.1, WIN_W / 2 - 0.08), glassM); pane.position.set(-0.26 + 0.0, WIN_H / 2, 0);
        // the casement swung out into the street, hinged at the frame
        const leaf = new THREE.Group(); leaf.rotation.y = s * 1.2; g.add(leaf);
        const lf = new THREE.Mesh(new THREE.BoxGeometry(0.04, WIN_H - 0.04, WIN_W / 2), caseM); lf.position.set(0, WIN_H / 2, -s * WIN_W / 4);
        const lp = new THREE.Mesh(new THREE.BoxGeometry(0.015, WIN_H - 0.2, WIN_W / 2 - 0.12), glassM); lp.position.set(0, WIN_H / 2, -s * WIN_W / 4);
        leaf.add(lf, lp);
        shadowy(lf);
        scene.add(g);
      }
    }
  }
  // ---- the church that closes the street up-sun ----
  {
    const m = hazed(new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.9 }));
    const g = new THREE.Group();
    const nave = new THREE.Mesh(new THREE.BoxGeometry(26, 16, 18).translate(0, 8, 0), m);
    const gable = new THREE.Mesh(prismGeo().scale(26, 7, 18).rotateY(Math.PI / 2).translate(0, 16, 0), m);
    gable.rotation.y = 0;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(7, 34, 7).translate(9, 17, -4), m);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 14, 4).rotateY(Math.PI / 4).translate(9, 41, -4), hazed(new THREE.MeshStandardMaterial({ color: 0x55606a, roughness: 0.7 })));
    const rose = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24).translate(0, 11, -9.02).rotateY(Math.PI), hazed(new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.3 })));
    g.add(nave, gable, tower, spire, rose);
    g.position.set(0, 0, 152);
    g.traverse((o) => { if (o.isMesh) shadowy(o); });
    scene.add(g);
  }
  // ---- the stalls ----
  {
    const ST = [];
    const PAL = [[0xd9343a, 0xf4efe6], [0x2f8a4a, 0xf4efe6], [0x2b5fb0, 0xf4efe6], [0xf0b429, 0xf4efe6], [0xd9343a, 0xf0b429], [0x7a3fa0, 0xf4efe6], [0xe8682a, 0xf4efe6], [0x1f8a8a, 0xf4efe6]];
    for (const side of [-1, 1]) {
      for (let z = -62; z < 66; z += STALL.len + STALL.gap) {
        if (side === 1 && z > -12.5 && z < -1.5) { ST.push({ side, z, kind: R() < 0.5 ? 0 : 1, pal: PAL[Math.floor(R() * PAL.length)], s: R(), low: true }); continue; }
        if (R() < 0.08) continue;
        ST.push({ side, z, kind: Math.floor(R() * 4), pal: PAL[Math.floor(R() * PAL.length)], s: R() });
      }
    }
    out.stalls = ST;
    // canopy: a sloped sheet from the front edge (2.3 m) up to the back (2.75 m), with a valance hanging from the front
    const cw = STALL.len, cd = STALL.x1 - STALL.x0 + 0.35;
    const sheet = new THREE.PlaneGeometry(cw, cd, 10, 4).rotateX(-Math.PI / 2);
    // local: x along the street (-cw/2..cw/2), z from the front (+cd/2... we'll orient per side)
    const p = sheet.attributes.position;
    for (let i = 0; i < p.count; i++) { const zz = p.getZ(i); const u = 0.5 - zz / cd; p.setY(i, 0.45 * (1 - u) + 0.04 * Math.sin(Math.PI * (p.getX(i) / cw + 0.5)) * 0); }
    const val = new THREE.PlaneGeometry(cw, 0.28, 10, 1).translate(0, -0.14, cd / 2);
    const canG = mergeGeometries([sheet, val]);
    const cn = ST.length;
    const can = new THREE.InstancedMesh(canG, canopyMat(), cn);
    const aC1 = new Float32Array(cn * 3), aC2 = new Float32Array(cn * 3), aS = new Float32Array(cn);
    const c = new THREE.Color();
    const q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
    ST.forEach((s, i) => {
      // front edge toward the street middle: for side +1 the front is at x = +x0, the sheet's +z must point to -x
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.side > 0 ? -Math.PI / 2 : Math.PI / 2);
      pos.set(s.side * (STALL.x0 + cd / 2 - 0.05), 2.3, s.z + cw / 2);
      m4.compose(pos, q, sc); can.setMatrixAt(i, m4);
      c.set(s.pal[0]); aC1.set([c.r, c.g, c.b], i * 3); c.set(s.pal[1]); aC2.set([c.r, c.g, c.b], i * 3); aS[i] = s.s * 10;
    });
    canG.setAttribute('aC', new THREE.InstancedBufferAttribute(aC1, 3));
    canG.setAttribute('aC2', new THREE.InstancedBufferAttribute(aC2, 3));
    canG.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 1));
    shadowy(can); scene.add(can);
    // poles, tables with cloths, crates under them
    const poleG = new THREE.CylinderGeometry(0.025, 0.025, 1, 6).translate(0, 0.5, 0);
    const poles = new THREE.InstancedMesh(poleG, hazed(new THREE.MeshStandardMaterial({ color: 0x5a5a58, roughness: 0.6, metalness: 0.3 })), cn * 2);
    const tabG = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const tabs = new THREE.InstancedMesh(tabG, hazed(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })), cn);
    const crates = new THREE.InstancedMesh(tabG, hazed(new THREE.MeshStandardMaterial({ color: 0x9a7048, roughness: 0.9 })), cn * 3);
    const CL = [0xe9e2d2, 0x3a6a9a, 0xb83a3a, 0xe9e2d2, 0x5a7a3a, 0xd8b060];
    let k = 0, kc = 0;
    ST.forEach((s, i) => {
      for (const dz of [0.08, cw - 0.08]) { m4.makeScale(1, 2.3, 1).setPosition(s.side * (STALL.x0 + 0.06), 0, s.z + dz); poles.setMatrixAt(k++, m4); }
      m4.makeScale(1.0, 0.86, cw - 0.3).setPosition(s.side * (STALL.x0 + 0.65), 0, s.z + cw / 2); tabs.setMatrixAt(i, m4);
      tabs.setColorAt(i, c.set(CL[Math.floor(s.s * 97) % CL.length]));
      for (let j = 0; j < 3; j++) { m4.makeScale(0.5, 0.32, 0.4).setPosition(s.side * (STALL.x0 + 1.5 + 0.2 * (j % 2)), 0.16 + 0.32 * (j === 2 ? 1 : 0), s.z + 0.5 + j * 0.65); crates.setMatrixAt(kc++, m4); }
    });
    for (const mm of [poles, tabs, crates]) { shadowy(mm); scene.add(mm); }
    // the goods: piles of round fruit and veg (instanced balls), flower buckets
    const goods = [];
    const FR = [[0xf28a1a, 0.042], [0xd8261e, 0.04], [0xf2d23a, 0.036], [0x6aa83a, 0.04], [0x6a2a6a, 0.028], [0xe85a2a, 0.045]];
    ST.forEach((s) => {
      const kinds = [FR[Math.floor(s.s * 13) % FR.length], FR[Math.floor(s.s * 29 + 1) % FR.length], FR[Math.floor(s.s * 41 + 2) % FR.length]];
      for (let pile = 0; pile < 3; pile++) {
        const [col, r] = kinds[pile];
        const cz = s.z + 0.45 + pile * 0.8, cx = s.side * (STALL.x0 + 0.62);
        for (let layer = 0; layer < 3; layer++) {
          const n = 4 - layer;
          for (let a = 0; a < n; a++) for (let b2 = 0; b2 < n; b2++) {
            goods.push([cx + (a - (n - 1) / 2) * r * 2.05, 0.86 + r + layer * r * 1.6, cz + (b2 - (n - 1) / 2) * r * 2.05, r, col]);
          }
        }
      }
    });
    const gG = new THREE.IcosahedronGeometry(1, 1);
    const gm = new THREE.InstancedMesh(gG, hazed(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })), goods.length);
    goods.forEach(([x, y, z, r, col], i) => { m4.makeScale(r, r, r).setPosition(x, y, z); gm.setMatrixAt(i, m4); gm.setColorAt(i, c.set(col)); });
    shadowy(gm); scene.add(gm);
  }
  // ---- bunting across the street ----
  {
    const flags = [], strings = [];
    for (let z = -60; z < 70; z += 7.5) {
      const y0 = 6.6 + 0.5 * Math.sin(z), sag = 0.7;
      const n = 22;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n, x = -W2 + u * 2 * W2;
        flags.push([x, y0 - sag * 4 * u * (1 - u), z + 0.4 * (u - 0.5), k]);
      }
      strings.push([y0, z, sag]);
    }
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.32, 0], 3));
    tri.computeVertexNormals();
    const bm = new THREE.InstancedMesh(tri, buntingMat(), flags.length);
    const aS = new Float32Array(flags.length);
    const BC = [0xd9343a, 0xf0b429, 0x2b5fb0, 0x2f8a4a, 0xf4efe6, 0xe8682a];
    const c = new THREE.Color();
    flags.forEach(([x, y, z, k], i) => { m4.makeTranslation(x, y, z); bm.setMatrixAt(i, m4); bm.setColorAt(i, c.set(BC[k % BC.length])); aS[i] = i * 0.37; });
    tri.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 1));
    bm.castShadow = true; bm.frustumCulled = false; scene.add(bm);
    const sg = [];
    for (const [y0, z, sag] of strings) {
      const pts = [];
      for (let k = 0; k <= 16; k++) { const u = k / 16; pts.push(new THREE.Vector3(-W2 + u * 2 * W2, y0 - sag * 4 * u * (1 - u), z + 0.4 * (u - 0.5))); }
      sg.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.008, 3, false));
    }
    const sm = new THREE.Mesh(mergeGeometries(sg), new THREE.MeshStandardMaterial({ color: 0x302a24, roughness: 0.8 }));
    sm.frustumCulled = false; scene.add(sm);
  }
  // ---- the TV aerial on the roof edge where you rise: a mast and a Yagi boom with crossbars; it bends at the base ----
  {
    const m = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.35, metalness: 0.7 });
    const base = new THREE.Group(); base.position.set(AERIAL.x, AERIAL.y0, AERIAL.z);
    const bend = new THREE.Group(); base.add(bend);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, AERIAL.h, 8).translate(0, AERIAL.h / 2, 0), m);
    bend.add(mast);
    const top = new THREE.Group(); top.position.y = AERIAL.h - 0.25; bend.add(top);
    top.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.4, 6).rotateX(Math.PI / 2), m));
    for (let k = 0; k < 7; k++) top.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42 - k * 0.025, 5).rotateZ(Math.PI / 2).translate(0, 0, -0.6 + k * 0.2), m));
    // a bracket bolted to the parapet, and the cable down
    base.add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.12).translate(0, -0.1, 0), m));
    base.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    scene.add(base);
    out.aerial = { base, bend, top };
    // a weathervane (a cockerel on an arrow) on a chimney 4 m up-wind: it whips round when the roof gust comes
    const vm = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.5, metalness: 0.6 });
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.8).translate(0, 0.8, 0), hazed(new THREE.MeshStandardMaterial({ color: 0xa8826a, roughness: 0.9 })));
    chim.position.set(5.6, ROOF_Y + 0.9, -3.0); shadowy(chim); scene.add(chim);
    const vbase = new THREE.Group(); vbase.position.set(5.6, ROOF_Y + 2.5, -3.0); scene.add(vbase);
    vbase.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6).translate(0, 0.5, 0), vm));
    for (const [dx, dz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) vbase.add(new THREE.Mesh(new THREE.BoxGeometry(Math.abs(dx) * 2 + 0.02, 0.015, Math.abs(dz) * 2 + 0.02).translate(0, 0.55, 0), vm));
    const vane = new THREE.Group(); vane.position.y = 0.95; vbase.add(vane);
    vane.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 1.1), vm));
    const cock = new THREE.Shape([[0, 0], [0.12, 0.05], [0.2, 0.3], [0.1, 0.42], [0.02, 0.35], [-0.18, 0.4], [-0.26, 0.2], [-0.15, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
    vane.add(new THREE.Mesh(new THREE.ExtrudeGeometry(cock, { depth: 0.02, bevelEnabled: false }).rotateY(Math.PI / 2).translate(0, 0.02, 0.05), vm));
    vane.add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4).rotateX(Math.PI / 2).translate(0, 0, -0.6), vm));
    vbase.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    out.vane = vane;
    // a loose roof tile 2.5 m up-wind that flips up and tumbles over the ridge
    const tile = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.42), hazed(new THREE.MeshStandardMaterial({ color: 0xa8553a, roughness: 0.8 })));
    tile.castShadow = true; tile.frustumCulled = false; scene.add(tile);
    out.tile = tile;
    // chimneys and other aerials along the roofs, so the roof line is busy
    const chG = new THREE.BoxGeometry(0.6, 1.4, 0.7).translate(0, 0.7, 0);
    const chM = hazed(new THREE.MeshStandardMaterial({ color: 0xa8826a, roughness: 0.9 }));
    const list = BAYS.filter((b) => Math.abs(b.z0) < 90);
    const ch = new THREE.InstancedMesh(chG, chM, list.length);
    list.forEach((b, i) => { m4.makeTranslation(b.side * (W2 + 2.5 + 2 * ((b.seed * 7) % 1)), b.h + 1.0, b.z0 + b.w * (0.3 + 0.4 * ((b.seed * 3) % 1))); ch.setMatrixAt(i, m4); });
    shadowy(ch); scene.add(ch);
  }
  // ---- the town: blocks of houses round the market street (seen once you rise over the roofs) ----
  {
    const H = [];
    for (let bx = -14; bx <= 13; bx++) for (let bz = -12; bz <= 11; bz++) {
      const x0 = bx * 34 + 34 * 0.18, x1 = (bx + 1) * 34, z0 = bz * 46 + 46 * 0.14, z1 = (bz + 1) * 46;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (Math.hypot(cx, cz) > 470) continue;
      // the market street's own houses already stand along x = +-4.6
      if (x0 < 15 && x1 > -15) continue;
      // houses round the block's edge, 9 m deep, each 6-9 m wide
      const edge = (ax, az, bx2, bz2, nx, nz) => {
        const L = Math.hypot(bx2 - ax, bz2 - az); let s = 0;
        while (s < L - 4) { const w = Math.min(5.5 + 3.5 * R(), L - s); const u = (s + w / 2) / L; H.push({ x: ax + (bx2 - ax) * u + nx * 4.5, z: az + (bz2 - az) * u + nz * 4.5, w, along: Math.abs(bx2 - ax) > Math.abs(bz2 - az) ? 'x' : 'z', h: 7 + Math.floor(R() * 3.2) * 3.2, s: R() }); s += w; }
      };
      edge(x0, z0, x1, z0, 0, 1); edge(x0, z1, x1, z1, 0, -1); edge(x0, z0 + 9, x0, z1 - 9, 1, 0); edge(x1, z0 + 9, x1, z1 - 9, -1, 0);
    }
    const n = H.length;
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mesh = new THREE.InstancedMesh(g, facadeMat(false), n);
    const aB2 = new Float32Array(n * 4), aC2 = new Float32Array(n * 3);
    const rg = prismGeo();
    const roofs2 = new THREE.InstancedMesh(rg, roofMat(), n);
    const rc2 = new Float32Array(n * 3);
    const q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    H.forEach((h, i) => {
      const alongX = h.along === 'x';
      q.setFromAxisAngle(Y, alongX ? Math.PI / 2 : 0);
      sc.set(9, h.h, h.w); pos.set(h.x, 0, h.z);
      m4.compose(pos, q, sc); mesh.setMatrixAt(i, m4);
      aB2.set([0, h.w, h.h, h.s], i * 4); aC2.set(COLS[Math.floor(h.s * 97) % COLS.length], i * 3);
      sc.set(8.6, 2.4, h.w); pos.set(h.x, h.h - 0.2, h.z);
      m4.compose(pos, q, sc); roofs2.setMatrixAt(i, m4);
      rc2.set(h.s < 0.8 ? [0.62, 0.32, 0.22] : [0.48, 0.42, 0.38], i * 3);
    });
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(aB2, 4));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(aC2, 3));
    rg.setAttribute('aC', new THREE.InstancedBufferAttribute(rc2, 3));
    for (const mm of [mesh, roofs2]) { mm.frustumCulled = false; mm.castShadow = true; mm.receiveShadow = true; scene.add(mm); }
    out.town = [mesh, roofs2];
  }
  // ---- the ground ----
  {
    const g = new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(g, groundMat());
    ground.receiveShadow = true; ground.frustumCulled = false;
    scene.add(ground);
    out.ground = ground;
    // the street's own pavement strip (finer, so the cobbles hold up close)
    const sg = new THREE.PlaneGeometry(2 * W2, 300, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.002, 0);
    const street = new THREE.Mesh(sg, groundMat());
    street.receiveShadow = true; scene.add(street);
  }
  out.bays = BAYS;
  return out;
}
