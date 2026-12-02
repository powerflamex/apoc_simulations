// The ground: your beach, the wet sea floor the drawback left bare (puddles, weed, ripples), the headland's streets,
// the hills behind the town; and the boardwalk you stand on (planks, a railing, the seawall under it).
import * as THREE from 'three';
import { groundY, landD, shoreX, DECK, WALL_Z, SEA, PEAK } from './layout.js';
import { rng, smooth, clamp, lerp } from './util.js';

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vn(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), w);
}
const fbm = (x, y) => vn(x, y) * 0.55 + vn(x * 2.1 + 5, y * 2.1 + 3) * 0.3 + vn(x * 4.3 + 9, y * 4.3 + 1) * 0.15;

export function makeLand(scene, { plainMat, shadowy }) {
  const NA = 170, NR = 230, RMAX = 14000;
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  for (let i = 0; i < NA; i++) {
    const b = (i / (NA - 1) * 2 - 1) * 0.8;
    for (let j = 0; j < NR; j++) {
      const r = 0.8 * Math.pow(RMAX / 0.8, j / (NR - 1));
      const x = Math.sin(b) * r, z = -Math.cos(b) * r + 2.5;
      let y = groundY(x, z);
      const d = landD(x, z);
      // colours
      if (z > WALL_Z && d > 0 && y >= DECK - 0.01) c.setRGB(0.55, 0.53, 0.5);
      else if (d > 74 + 0) {
        // the town's streets and, far back, the hills
        const g = fbm(x / 60, z / 60);
        c.setRGB(0.5, 0.5, 0.49).multiplyScalar(0.85 + 0.25 * g);
        if (y > 30) c.setRGB(0.36, 0.42, 0.25).lerp(new THREE.Color(0.55, 0.5, 0.38), smooth(150, 500, y) * 0.6).multiplyScalar(0.8 + 0.35 * g);
      } else if (d > 0) {
        // the beach: dry, pale sand; darker, damp sand down near the old waterline
        const g = fbm(x / 3, z / 3);
        c.setRGB(0.9, 0.8, 0.6).multiplyScalar(0.92 + 0.12 * g);
        c.lerp(new THREE.Color(0.62, 0.55, 0.42), smooth(14, 0, d));
      } else {
        // the sea floor left bare: wet, darker sand with ripples, pools of water, dark weed, a few rocks
        const o = -d;
        const g = fbm(x / 7, z / 7), rip = 0.5 + 0.5 * Math.sin(z * 2.2 + 3 * vn(x / 9, z / 9));
        c.setRGB(0.36, 0.33, 0.27).multiplyScalar(0.85 + 0.2 * g + 0.1 * rip * smooth(120, 20, Math.hypot(x, z) / 3));
        const pool = fbm(x / 22 + 40, z / 16);
        if (pool > 0.52) c.lerp(new THREE.Color(0.52, 0.66, 0.8), smooth(0.52, 0.58, pool) * 0.9);
        const weed = fbm(x / 9 + 10, z / 6 + 4);
        if (weed > 0.64) c.lerp(new THREE.Color(0.16, 0.2, 0.1), smooth(0.64, 0.7, weed) * 0.8);
        c.lerp(new THREE.Color(0.35, 0.38, 0.36), smooth(250, 600, o) * 0.5);
      }
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NA - 1; i++) for (let j = 0; j < NR - 1; j++) {
    const a = i * NR + j, b = a + 1, cc = a + NR, d = cc + 1;
    idx.push(a, cc, b, b, cc, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const ground = new THREE.Mesh(geo, mat);
  ground.receiveShadow = true;
  ground.frustumCulled = false;
  scene.add(ground);

  // ---- the boardwalk: planks on top of the seawall, a railing along its edge ----
  const deckGeo = new THREE.PlaneGeometry(140, 12, 1, 1).rotateX(-Math.PI / 2).translate(0, DECK + 0.02, WALL_Z + 6);
  const deckMat = plainMat(0x9c7b58, 0.85);
  deckMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <color_fragment>', `#include <color_fragment>
      { float pl = fract(vWp.z / 0.16); float k = fract(sin(floor(vWp.z / 0.16) * 91.7) * 4373.1);
        diffuseColor.rgb *= (0.82 + 0.25 * k) * (0.75 + 0.25 * smoothstep(0.0, 0.08, pl)); }`);
  };
  const deck = shadowy(new THREE.Mesh(deckGeo, deckMat));
  const wall = shadowy(new THREE.Mesh(new THREE.BoxGeometry(140, DECK - 1.2, 0.6).translate(0, (DECK + 1.2) / 2, WALL_Z - 0.3), plainMat(0xb9b1a3, 0.9)));
  const rail = [];
  for (let x = -60; x <= 60; x += 2.2) rail.push(new THREE.BoxGeometry(0.08, 1.05, 0.08).translate(x, DECK + 0.52, WALL_Z + 0.25).toNonIndexed());
  rail.push(new THREE.BoxGeometry(124, 0.08, 0.1).translate(0, DECK + 1.06, WALL_Z + 0.25).toNonIndexed());
  rail.push(new THREE.BoxGeometry(124, 0.05, 0.05).translate(0, DECK + 0.55, WALL_Z + 0.25).toNonIndexed());
  const railing = shadowy(new THREE.Mesh(mergeAll(rail), plainMat(0xf1eee8, 0.5)));
  scene.add(deck, wall, railing);
  return { ground, deck, wall, railing };
}
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const mergeAll = (gs) => mergeGeometries(gs);
export { SEA, shoreX, clamp, rng };

// The town behind the beach and the mountain behind it (z > 3; the fan above covers everything in front): a coarse grid
// over the whole slope and a fine one round the summit, where you stand at the mile-high stop.
export function makeMountain(scene) {
  const build = (x0, x1, z0, z1, step, lift) => {
    const nx = Math.round((x1 - x0) / step) + 1, nz = Math.round((z1 - z0) / step) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = [];
    const c = new THREE.Color(), rock = new THREE.Color(0.5, 0.48, 0.45), grass = new THREE.Color(0.33, 0.43, 0.24), scrub = new THREE.Color(0.5, 0.47, 0.33), street = new THREE.Color(0.52, 0.52, 0.5);
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = x0 + i * step, z = z0 + j * step, y = groundY(x, z);
      const k = (i * nz + j) * 3;
      pos[k] = x; pos[k + 1] = y + lift; pos[k + 2] = z;
      const sl = Math.abs(groundY(x + 3, z) - groundY(x - 3, z)) / 6 + Math.abs(groundY(x, z + 3) - groundY(x, z - 3)) / 6;
      const g = fbm(x / 40, z / 40), g2 = fbm(x / 6, z / 6);
      if (y < 16) c.copy(street).multiplyScalar(0.85 + 0.25 * g);
      else {
        c.copy(grass).lerp(scrub, smooth(150, 600, y) * 0.8 + 0.2 * g);
        c.lerp(rock, clamp(smooth(0.45, 0.9, sl) + smooth(760, 940, y)) * (0.75 + 0.25 * g2));
        c.multiplyScalar(0.85 + 0.3 * g2);
      }
      col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b;
    }
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
      const a = i * nz + j, b = a + 1, cc = a + nz, d = cc + 1;
      idx.push(a, b, cc, b, d, cc);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    m.receiveShadow = true; m.castShadow = lift > 0; m.frustumCulled = false;
    scene.add(m);
    return m;
  };
  const coarse = build(-4500, 4000, 3, 7000, 25, 0);
  const fine = build(PEAK.x - 150, PEAK.x + 150, PEAK.z - 150, PEAK.z + 150, 1.5, 0.12);
  return { coarse, fine };
}
