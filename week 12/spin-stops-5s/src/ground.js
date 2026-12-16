// The ground: one big plane in the world group (it slides under you), painted in its shader from where each point is:
// the pale stone promenade with its centre line, the bike lanes (green), the asphalt lanes with their dashes, the
// sidewalks, the cross streets with zebra crossings, the open lot where the viaduct curves away (dry grass, gravel), the
// plaza's paving, and the kerbs as thin boxes. Fine detail is averaged by the motion blur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROM, BIKE, ROAD, FRONT, CROSS, CROSS_W, D_PLAZA, D_BOLLARDS, TOWER, STRETCH } from './layout.js';
import { hazed, CU } from './city.js';

export const GU = { uTravel: { value: 0.0 } };

export function makeGround(world, ctx) {
  const L0 = -400, L1 = TOWER.D + 400;
  const geo = new THREE.PlaneGeometry(900, L1 - L0, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, -(L0 + L1) / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  const U = { uTravel: GU.uTravel, uCross: { value: CROSS.map((c) => -c).concat(new Array(16 - CROSS.length).fill(1e6)) } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec3 vGP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGP = (modelMatrix * vec4(transformed, 1.0)).xyz; vGW = vGP - vec3(modelMatrix[3].xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGW; varying vec3 vGP; uniform float uCross[16]; uniform float uTravel;
      float gh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }
      float band(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) * (1.0 - smoothstep(b - w, b + w, x)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float x = vGW.x, z = vGW.z, D = -z, ax = abs(x);
        vec2 fw = fwidth(vGW.xz) + 1e-4;
        float w = max(fw.x, fw.y);
        // which cross street (if any) this point is in
        float inX = 0.0; float cz = 0.0;
        for (int i = 0; i < 16; i++) { float d = abs(z - uCross[i]); if (d < ${(CROSS_W / 2).toFixed(1)}) { inX = 1.0; cz = z - uCross[i]; } }
        float plaza = step(${D_PLAZA.toFixed(1)}, D) * step(D, ${(TOWER.D + 5).toFixed(1)});
        float lot = 0.0;
        float n1 = gn(vGW.xz * 0.9), n2 = gn(vGW.xz * 6.0), n3 = gn(vGW.xz * vec2(0.15, 0.04));
        vec3 asph = vec3(0.13, 0.13, 0.135) * (0.8 + 0.3 * n1 + 0.15 * n2) * (0.9 + 0.2 * n3);
        vec3 stone = vec3(0.62, 0.58, 0.52) * (0.86 + 0.14 * n2);
        vec3 side = vec3(0.5, 0.48, 0.45) * (0.85 + 0.15 * n2);
        vec3 col = asph;
        if (ax < ${PROM.toFixed(1)}) {
          // promenade paving, a different stone in each stretch; joints across it (spaced unevenly, faded once the ground
          // moves more than about their spacing in a frame), yellow strips across, manhole covers, drain grates at the kerb:
          // marks that flash past as the ground races by
          float st = D < ${STRETCH.B.toFixed(1)} ? 0.0 : D < ${STRETCH.C.toFixed(1)} ? 1.0 : 2.0;
          vec3 pave = st < 0.5 ? vec3(0.62, 0.36, 0.26) : st < 1.5 ? vec3(0.5, 0.5, 0.48) : vec3(0.3, 0.31, 0.34);
          pave *= 0.86 + 0.14 * n2 + 0.08 * gh(floor(vec2(x / 1.6, z / 2.1)));
          col = pave;
          // transverse joints: cells 1.6-3 m long (from a hash), each joint a thin dark line
          float cell = floor(z / 2.3);
          float jz = (cell + 0.25 + 0.5 * gh(vec2(cell, 3.1))) * 2.3;
          float jd = abs(z - jz);
          float jointK = 1.0 - smoothstep(0.5, 1.3, uTravel / 2.3);
          col = mix(col, pave * 0.45, (1.0 - smoothstep(0.03, 0.06 + w, jd)) * 0.9 * jointK);
          col = mix(col, pave * 0.55, (1.0 - smoothstep(0.03, 0.05 + w, abs(fract(x / 1.6) - 0.5) * 1.6 - 0.75)) * 0.5);
          // yellow tactile strips across the whole promenade every 9-23 m
          float sc = floor(D / 16.0);
          float sD = (sc + 0.2 + 0.6 * gh(vec2(sc, 7.7))) * 16.0;
          float strip = band(D, sD - 0.35, sD + 0.35, w) * step(1.1, ax) * step(gh(vec2(sc, 1.3)), 0.75);
          col = mix(col, vec3(0.85, 0.68, 0.1) * (0.85 + 0.15 * gh(floor(vGW.xz * 8.0))), strip);
          // manhole covers: iron discs with a ring, about one per 7 m in each half
          for (int k = 0; k < 2; k++) {
            float side = k == 0 ? -1.0 : 1.0;
            float mc = floor(D / 7.0);
            vec2 mp = vec2(side * (1.6 + 3.6 * gh(vec2(mc, side + 5.0))), (mc + 0.5) * 7.0);
            float r = length(vec2(x, D) - mp);
            float on = step(gh(vec2(mc, side * 2.0 + 9.0)), 0.55);
            col = mix(col, vec3(0.09, 0.085, 0.08) * (0.8 + 0.4 * step(0.5, fract((vGW.x + vGW.z) * 5.0))), on * (1.0 - smoothstep(0.38, 0.4 + w, r)));
            col = mix(col, vec3(0.28, 0.27, 0.25), on * band(r, 0.38, 0.45, w));
          }
          // drain grates along both kerbs
          float gc = floor(D / 11.0);
          float gD = (gc + 0.5) * 11.0;
          float grate = band(ax, ${(PROM - 0.75).toFixed(2)}, ${(PROM - 0.3).toFixed(2)}, w) * band(D, gD - 0.6, gD + 0.6, w);
          col = mix(col, vec3(0.06) + 0.06 * step(0.5, fract(D * 8.0)), grate);
          // the centre band under the palms and posts, the kerb tops
          col = mix(col, pave * 0.55, band(ax, -1.0, 1.0, w));
          col = mix(col, vec3(0.78, 0.76, 0.7), band(ax, ${(PROM - 0.25).toFixed(2)}, ${PROM.toFixed(1)}, w));
        } else if (ax < ${BIKE.toFixed(1)}) {
          col = mix(vec3(0.16, 0.36, 0.22), asph, 0.35) * (0.9 + 0.2 * n2);                 // green bike lane
          col = mix(col, vec3(0.85), band(ax, ${(BIKE - 0.15).toFixed(2)}, ${BIKE.toFixed(2)}, w));
        } else if (ax < ${ROAD.toFixed(1)}) {
          // lane dashes (3 m every 9 m) and solid edge lines
          float dash = step(fract(z / 9.0), 0.333);
          for (int k = 0; k < 2; k++) { float lx = k == 0 ? 11.9 : 15.0; col = mix(col, vec3(0.86, 0.85, 0.8), band(ax, lx - 0.07, lx + 0.07, w) * dash * (1.0 - inX)); }
          col = mix(col, vec3(0.86, 0.85, 0.8), band(ax, ${(ROAD - 0.35).toFixed(2)}, ${(ROAD - 0.2).toFixed(2)}, w));
          // tyre-polished strips
          col *= 1.0 - 0.12 * band(fract((ax - 8.8) / 3.1), 0.25, 0.4, 0.05) - 0.12 * band(fract((ax - 8.8) / 3.1), 0.6, 0.75, 0.05);
        } else if (ax < ${FRONT.toFixed(1)}) {
          vec2 g = vec2(x / 0.6, z / 0.6);
          float joint = max(1.0 - smoothstep(0.0, 0.06 + w * 2.0, abs(fract(g.x) - 0.5) * 2.0 - 0.9), 1.0 - smoothstep(0.0, 0.06 + w * 2.0, abs(fract(g.y) - 0.5) * 2.0 - 0.9));
          col = mix(side, side * 0.7, joint * 0.4);
          if (x > 0.0 && x < 20.0) col = mix(col, vec3(0.3, 0.29, 0.27) * (0.8 + 0.3 * n2), 0.6);   // the verge under the viaduct
        } else {
          col = side * 0.85;
        }
        // cross streets: asphalt out to the sides, a zebra crossing on each side of the junction
        if (inX > 0.5) {
          if (ax > ${ROAD.toFixed(1)}) col = asph;
          if (ax > ${PROM.toFixed(1)} && ax < ${ROAD.toFixed(1)}) col = mix(col, asph, 0.0);
          float zeb = step(0.5, fract(x / 1.0)) * band(abs(cz), 5.5, 8.5, w) * step(ax, ${ROAD.toFixed(1)}) * step(1.1, ax);
          col = mix(col, vec3(0.88, 0.87, 0.83), zeb);
        }
        if (lot > 0.5) col = mix(vec3(0.42, 0.4, 0.27), vec3(0.5, 0.46, 0.38), n2) * (0.8 + 0.3 * n1);
        if (plaza > 0.5) {
          // the plaza: big pale granite squares in a pattern, a darker ring round the statue's side of it
          vec2 g = vec2(x / 3.0, z / 3.0);
          float joint = max(1.0 - smoothstep(0.0, 0.04 + w * 0.5, abs(fract(g.x) - 0.5) * 2.0 - 0.95), 1.0 - smoothstep(0.0, 0.04 + w * 0.5, abs(fract(g.y) - 0.5) * 2.0 - 0.95));
          // big diamonds of red and grey granite, the wave band carried on down the middle to the tower
          vec2 dg = vec2((x + z) / 8.0, (x - z) / 8.0);
          float chk = mod(floor(dg.x) + floor(dg.y), 2.0);
          col = mix(vec3(0.46, 0.33, 0.28), vec3(0.34, 0.33, 0.32), chk) * (0.88 + 0.16 * n2);
          col = mix(col, col * 0.62, joint * 0.5);
          col = mix(col, vec3(0.85, 0.68, 0.1), band(D, ${(D_PLAZA + 40).toFixed(1)}, ${(D_PLAZA + 41).toFixed(1)}, w) * step(ax, 30.0));
        }
        // the left roadway ends at the bollard line: a yellow strip
        col = mix(col, vec3(0.8, 0.65, 0.12), band(D, ${(D_BOLLARDS - 0.8).toFixed(1)}, ${(D_BOLLARDS + 0.8).toFixed(1)}, w) * step(x, -${PROM.toFixed(1)}) * step(-${ROAD.toFixed(1)}, x));
        diffuseColor.rgb = col;
      }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vGP - cameraPosition) / uHazeD));`)
      .replace('#include <common>', '#include <common>\nuniform vec3 uHaze; uniform float uHazeD;');
    sh.uniforms.uHaze = CU.uHaze; sh.uniforms.uHazeD = CU.uHazeD;
  };
  mat.customProgramCacheKey = () => 'ground-v2';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  world.add(mesh);

  // kerbs: thin pale boxes along the promenade, the bike lanes and the sidewalks (broken at the cross streets)
  const kerbG = [];
  const runs = [];
  const breaks = CROSS.map((c) => [c - CROSS_W / 2, c + CROSS_W / 2]);
  const segs = (a, b, skipCross) => {
    const out = []; let s = a;
    for (const [c0, c1] of skipCross ? breaks : []) { if (c1 < s || c0 > b) continue; if (c0 > s) out.push([s, c0]); s = c1; }
    if (s < b) out.push([s, b]);
    return out;
  };
  for (const sx of [-1, 1]) {
    for (const [a, b] of segs(-400, D_PLAZA, false)) runs.push([sx * PROM, a, b, 0.16, 0.3]);
    for (const [a, b] of segs(-400, D_PLAZA, true)) runs.push([sx * ROAD, a, b, 0.16, 0.3]);
  }
  for (const [x, a, b, h, wd] of runs) kerbG.push(new THREE.BoxGeometry(wd, h, b - a).translate(x, h / 2, -(a + b) / 2));
  const kerbs = new THREE.Mesh(mergeGeometries(kerbG), ctx.plainMat(0xb9b4aa, 0.8));
  kerbs.receiveShadow = true; kerbs.castShadow = false;
  world.add(kerbs);
  return { mesh, mat };
}
