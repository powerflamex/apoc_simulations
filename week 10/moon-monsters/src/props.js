// Everything on and round the pier, and what each stop does to it (P from world.js: the stop, its tt, what to do).
//   the deck: wooden slabs 2.9 x 3 m (so it can split along their edges and lift off in pieces), planks across;
//   the pier's legs, the railing on the right with its lamps, a string of bulbs along the rail;
//   the stalls on the left: shells, warm-lit insides, striped awnings with bulbs along their edges, lit signs;
//   the big wheel behind them, turning, rimmed with lights; three food carts, three café tables with umbrellas;
//   boats in the bay; the pavilion and the light at the pier's end; the town's lights far across the bay.
// Every stop starts from the same night (the flash resets it). What changes: lights (the magnetar kills them, from the
// far end of the pier to you), awnings and umbrellas burning (white dwarf, Sun), carts rolling to the sea, the deck
// cracking (neutron star) and everything lifting away toward the black hole, far end first.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DECK, RAIL_X, STALL, STALLS, LAMPS, CARTS, TABLES, BOATS, WHEEL, END_Z, WATER, CAM0, CANOPIES, TRAFO, frameOf, OBJ_DIR, bedDepth } from './layout.js';
import { rng, smooth, clamp, lerp } from './util.js';
import { flown } from './sched.js';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1), tmpC = new THREE.Color();
const hash = (i, s) => { const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return x - Math.floor(x); };
// where a lifted thing has gone: a hop up off the deck, then straight away into the black hole (6 km out along its
// direction from the camera), tumbling; (x0, y0, z0): where it started
const BH_P = new THREE.Vector3(CAM0.x + OBJ_DIR.x * 6000, CAM0.y + OBJ_DIR.y * 6000, CAM0.z + OBJ_DIR.z * 6000);
const _d = new THREE.Vector3();
export function liftPose(t, seed, out = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0 }, x0 = 0, y0 = 0, z0 = -20) {
  const d = flown(t);
  _d.set(BH_P.x - x0, BH_P.y - y0, BH_P.z - z0).normalize();
  const hop = 2.2 * Math.min(1, t / 1.2) * (1 - 0.5 * Math.min(1, t / 3));
  const wob = 0.03 * d * Math.sin(seed * 40);
  out.dx = _d.x * d + wob; out.dy = _d.y * d + hop; out.dz = _d.z * d;
  const sp = t > 0 ? t * t * (0.3 + 0.6 * hash(seed, 5)) : 0;
  out.rx = sp * (hash(seed, 7) - 0.5) * 2; out.ry = sp * (hash(seed, 8) - 0.5); out.rz = sp * (hash(seed, 9) - 0.5) * 2;
  return out;
}

// wooden planks across the pier, in the slab's own coordinates (so a lifted slab keeps its pattern)
function deckMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;\n#ifdef USE_INSTANCING\nvLP.xz += vec2(instanceMatrix[3][0], instanceMatrix[3][2]) * 0.0 + vec2(0.0);\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLP;
float dh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float dn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(dh(i), dh(i+vec2(1,0)), f.x), mix(dh(i+vec2(0,1)), dh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        // planks 0.15 m wide along z, butt joints staggered along x; grain; grey-brown weathered wood
        float pz = (vLP.z + 1.5) / 0.15;
        float row = floor(pz);
        float gap = smoothstep(0.0, 0.07, fract(pz)) * smoothstep(1.0, 0.93, fract(pz));
        float off = dh(vec2(row, vColor.r * 91.0)) * 2.0;
        float pxx = (vLP.x + off) / 2.4;
        float joint = smoothstep(0.0, 0.012, fract(pxx)) * smoothstep(1.0, 0.988, fract(pxx));
        float tone = 0.78 + 0.35 * dh(vec2(row, floor(pxx) + vColor.g * 37.0));
        float grain = 0.88 + 0.12 * dn(vec2(vLP.x * 6.0, row * 3.1)) + 0.06 * sin(vLP.x * 40.0 + dn(vec2(vLP.x, row)) * 6.0);
        vec3 wood = vec3(0.5, 0.39, 0.29) * tone * grain;
        diffuseColor.rgb = mix(vec3(0.03, 0.025, 0.02), wood, gap * joint);
        if (vLP.y < -0.02) diffuseColor.rgb = vec3(0.16, 0.12, 0.09);
      }`);
  };
  m.customProgramCacheKey = () => 'deck-planks';
  return m;
}
// a striped awning that can burn: stripes across its width, scorching from its front edge, holes, glowing edges
function awningMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 1 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aAw; attribute vec3 aCol2; varying vec4 vAw; varying vec3 vCol2; varying vec2 vUv2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAw = aAw; vCol2 = aCol2; vUv2 = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vAw; varying vec3 vCol2; varying vec2 vUv2;
float ah(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float an(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(ah(i), ah(i+vec2(1,0)), f.x), mix(ah(i+vec2(0,1)), ah(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      float burnN = an(vUv2 * vec2(9.0, 4.0) + vAw.w * 13.0) * 0.65 + an(vUv2 * vec2(31.0, 13.0)) * 0.35;
      float front = 1.0 - vUv2.y;                       // 1 at its hanging front edge
      float burnT = vAw.x * 1.5 - (1.0 - front) * 0.55 - burnN * 0.45;     // vAw.x: how far it has burned (0..1)
      if (burnT > 0.42) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float st = step(0.5, fract(vUv2.x * 7.0));
          vec3 c = mix(vColor.rgb, vCol2, st);
          float scal = smoothstep(0.0, 0.05, abs(fract(vUv2.x * 14.0) - 0.5) * 0.12 + (vUv2.y - 0.0) - 0.0);
          float ch = smoothstep(-0.1, 0.3, burnT);
          diffuseColor.rgb = mix(c, vec3(0.04, 0.03, 0.025), ch);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // lit from beneath by its own bulbs (vAw.y), the canvas glowing through; the burning edge glowing orange
        totalEmissiveRadiance = diffuseColor.rgb * vAw.y * 0.32 + vec3(1.6, 0.55, 0.1) * smoothstep(0.32, 0.42, burnT) * step(0.001, vAw.x) * 2.2;`);
  };
  m.customProgramCacheKey = () => 'awning-burn';
  return m;
}

export function makeProps(scene) {
  const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  const shadowy = (m, cast = true) => { m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; return m; };
  const all = [];          // every thing that can be lifted: { kind, x, z, f, apply(dx...) }

  // ---------- the deck: slabs ----------
  const NX = 6, SW = (DECK.x1 - DECK.x0) / NX, SL = 3.0, NZ = Math.ceil((DECK.z0 - DECK.z1) / SL);
  const slabGeo = new THREE.BoxGeometry(SW - 0.01, 0.3, SL - 0.01).translate(0, -0.15, 0);
  const deck = shadowy(new THREE.InstancedMesh(slabGeo, deckMat(), NX * NZ), false);
  const SLABS = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = DECK.x0 + SW * (i + 0.5), z = DECK.z0 - SL * (j + 0.5);
    const k = SLABS.length;
    deck.setColorAt(k, tmpC.setRGB(hash(k, 1), hash(k, 2), 0));
    SLABS.push({ x, z, i, j, f: frameOf(x, z).f, seed: hash(k, 3) * 100 });
  }
  scene.add(deck);
  // the deck's edge beams and the pier's legs down into the sea floor
  const timber = std(0x3a2c20, 0.9);
  const legs = [];
  for (let z = DECK.z0 - 2; z > DECK.z1; z -= 5) for (const x of [DECK.x0 + 0.3, 0.4, DECK.x1 - 0.3]) legs.push([x, z]);
  const legGeo = new THREE.CylinderGeometry(0.22, 0.26, 1, 8).translate(0, 0.5, 0);
  const legMesh = shadowy(new THREE.InstancedMesh(legGeo, std(0x2c241c, 0.95), legs.length), false);
  legs.forEach(([x, z], k) => {
    const bot = WATER - bedDepth(x, z) - 1, top = -0.3;
    legMesh.setMatrixAt(k, tmpM.compose(tmpV.set(x, bot, z), tmpQ.identity(), tmpS.set(1, top - bot, 1)));
  });
  scene.add(legMesh);
  // weed and barnacles: the legs dark and green below the normal water line (shows when the sea runs out)
  const weed = shadowy(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.27, 0.3, 1, 8).translate(0, 0.5, 0), std(0x1e2a16, 1), legs.length), false);
  legs.forEach(([x, z], k) => { const bot = WATER - bedDepth(x, z) - 1; weed.setMatrixAt(k, tmpM.compose(tmpV.set(x, bot, z), tmpQ.identity(), tmpS.set(1, WATER + 0.6 - bot, 1))); });
  scene.add(weed);
  const beams = shadowy(new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(0.3, 0.6, DECK.z0 - DECK.z1).translate(DECK.x1 - 0.15, -0.6, (DECK.z0 + DECK.z1) / 2),
    new THREE.BoxGeometry(0.3, 0.6, DECK.z0 - DECK.z1).translate(DECK.x0 + 0.15, -0.6, (DECK.z0 + DECK.z1) / 2),
  ]), timber));
  scene.add(beams);

  // ---------- the railing on the right ----------
  const railMat = std(0xe8e2d6, 0.6);
  const posts = [];
  for (let z = DECK.z0 - 1; z > END_Z; z -= 2.4) posts.push(z);
  const railPosts = shadowy(new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 1.1, 0.1).translate(0, 0.55, 0), railMat, posts.length));
  posts.forEach((z, k) => railPosts.setMatrixAt(k, tmpM.makeTranslation(RAIL_X, 0, z)));
  scene.add(railPosts);
  const rails = shadowy(new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(0.12, 0.08, DECK.z0 - END_Z).translate(RAIL_X, 1.1, (DECK.z0 + END_Z) / 2),
    new THREE.BoxGeometry(0.05, 0.05, DECK.z0 - END_Z).translate(RAIL_X, 0.6, (DECK.z0 + END_Z) / 2),
  ]), railMat));
  scene.add(rails);
  // the lamp posts: a dark green pole, a white globe
  const poleMat = std(0x1d3a2e, 0.5, { metalness: 0.3 });
  const lampPoles = shadowy(new THREE.InstancedMesh(mergeGeometries([
    new THREE.CylinderGeometry(0.07, 0.11, 4.2, 8).translate(0, 2.1, 0),
    new THREE.CylinderGeometry(0.16, 0.2, 0.5, 8).translate(0, 0.25, 0),
    new THREE.BoxGeometry(0.9, 0.06, 0.06).translate(0, 4.0, 0),
  ]), poleMat, LAMPS.length));
  const globeMat = new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffe2b0, emissiveIntensity: 2.5, roughness: 0.3 });
  const globes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 12, 10), globeMat, LAMPS.length * 2);
  globes.frustumCulled = false;
  scene.add(lampPoles, globes);
  LAMPS.forEach((l) => { l.f = frameOf(l.x, l.z).f; });

  // ---------- the stalls ----------
  const nS = STALLS.length;
  const D = STALL.front - STALL.back;           // depth (x)
  const shellGeo = mergeGeometries([
    new THREE.BoxGeometry(0.15, STALL.h, STALL.w).translate(STALL.back + 0.075 - STALL.front, STALL.h / 2, 0),      // back
    new THREE.BoxGeometry(D, STALL.h, 0.12).translate(-D / 2, STALL.h / 2, STALL.w / 2 - 0.06),                    // sides
    new THREE.BoxGeometry(D, STALL.h, 0.12).translate(-D / 2, STALL.h / 2, -STALL.w / 2 + 0.06),
    new THREE.BoxGeometry(D + 0.3, 0.16, STALL.w + 0.2).translate(-D / 2 + 0.1, STALL.h + 0.08, 0),               // roof
    new THREE.BoxGeometry(0.55, 1.0, STALL.w - 0.24).translate(-0.28, 0.5, 0),                                      // the counter
    new THREE.BoxGeometry(0.2, 0.55, STALL.w + 0.1).translate(-0.05, STALL.h - 0.2, 0),                           // the fascia
  ]);
  const shells = shadowy(new THREE.InstancedMesh(shellGeo, std(0xffffff, 0.75), nS));
  // inside: a warm-lit back wall with shelves of prizes (an emissive plane), and the sign on the roof
  const insideMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 1, roughness: 1 });
  insideMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv3;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUv3 = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUv3;\nfloat ih(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // shelves of bright prizes, lit warm (vColor carries the light level)
        vec2 c = floor(vUv3 * vec2(11.0, 5.0));
        float sh = step(0.18, fract(vUv3.y * 5.0));
        float h = ih(c + vColor.b * 50.0);
        vec3 toy = h < 0.25 ? vec3(1.0, 0.25, 0.2) : h < 0.5 ? vec3(0.2, 0.55, 1.0) : h < 0.7 ? vec3(1.0, 0.85, 0.2) : h < 0.85 ? vec3(0.4, 0.9, 0.4) : vec3(1.0, 0.5, 0.8);
        vec3 wall = vec3(1.0, 0.72, 0.42) * 0.55;
        totalEmissiveRadiance = mix(wall, toy * 0.9, sh * step(0.35, ih(c * 1.7))) * vColor.r * 1.7;`);
  };
  insideMat.customProgramCacheKey = () => 'stall-inside';
  const insides = new THREE.InstancedMesh(new THREE.PlaneGeometry(STALL.w - 0.3, STALL.h - 0.5).rotateY(Math.PI / 2).translate(STALL.back + 0.17 - STALL.front, STALL.h / 2 + 0.1, 0), insideMat, nS);
  insides.frustumCulled = false;
  const signMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const signs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.62, STALL.w * 0.82).translate(0.05, STALL.h + 0.5, 0), signMat, nS);
  signs.frustumCulled = false;
  // the awnings: one quad each, sloping out and down from the fascia, its front edge hanging scalloped
  const awGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
  {
    // map the unit quad: u across the stall (z), v from the hanging front (0) to the fascia (1)
    const p = awGeo.attributes.position, uv = awGeo.attributes.uv;
    for (let k = 0; k < p.count; k++) {
      const u = uv.getX(k), v = uv.getY(k);
      p.setXYZ(k, lerp(1.35, 0.0, v), lerp(STALL.h - 0.55, STALL.h - 0.02, v), (u - 0.5) * (STALL.w + 0.05));
    }
    awGeo.computeVertexNormals();
  }
  const aAw = new THREE.InstancedBufferAttribute(new Float32Array(nS * 4), 4);
  const aCol2 = new THREE.InstancedBufferAttribute(new Float32Array(nS * 3), 3);
  awGeo.setAttribute('aAw', aAw); awGeo.setAttribute('aCol2', aCol2);
  const awnings = shadowy(new THREE.InstancedMesh(awGeo, awningMat(), nS));
  const SIGNC = [0xff3b6b, 0x3bc8ff, 0xffd23b, 0x7cff6b, 0xff8a2b, 0xd36bff];
  STALLS.forEach((s, k) => {
    s.x = STALL.front; s.f = frameOf(STALL.front, s.z).f;
    shells.setColorAt(k, tmpC.set([0xf2ece0, 0xe9dcc4, 0xdfe8ef, 0xf3e2e2][k % 4]));
    awnings.setColorAt(k, tmpC.set(s.col[0]));
    tmpC.set(s.col[1]); aCol2.setXYZ(k, tmpC.r, tmpC.g, tmpC.b);
    aAw.setXYZW(k, 0, 1, 0, s.seed);
    s.signC = new THREE.Color(SIGNC[Math.floor(s.sign * SIGNC.length)]);
  });
  scene.add(shells, insides, signs, awnings);

  // ---------- the big wheel ----------
  const wheel = new THREE.Group();
  wheel.position.set(WHEEL.x, 0, WHEEL.z);
  wheel.rotation.y = 0.5;
  const turn = new THREE.Group();
  turn.position.set(0, WHEEL.hub, 0);
  wheel.add(turn);
  const steel = std(0xf4f4f2, 0.45, { metalness: 0.4 });
  turn.add(shadowy(new THREE.Mesh(mergeGeometries([
    new THREE.TorusGeometry(WHEEL.r, 0.25, 6, 72).toNonIndexed(),
    new THREE.TorusGeometry(WHEEL.r - 1.8, 0.14, 5, 64).toNonIndexed(),
    ...Array.from({ length: 24 }, (_, i) => new THREE.BoxGeometry(0.12, WHEEL.r, 0.12).translate(0, WHEEL.r / 2, 0).rotateZ((i / 24) * Math.PI * 2).toNonIndexed()),
    new THREE.CylinderGeometry(1.0, 1.0, 1.8, 12).rotateX(Math.PI / 2).toNonIndexed(),
  ]), steel), false));
  wheel.add(shadowy(new THREE.Mesh(mergeGeometries([-1, 1].flatMap((sz) => [-1, 1].map((sx) => {
    const g = new THREE.CylinderGeometry(0.3, 0.42, WHEEL.hub + 1, 6).translate(0, WHEEL.hub / 2, 0);
    g.rotateZ(sx * 0.3); g.translate(sx * 3.4, 0, sz * 1.8);
    return g.toNonIndexed();
  }))), steel), false));
  const GCOL = [0xe94f37, 0xf6c445, 0x3b8ed0, 0x6dbf73, 0xff7f2a, 0x8e44ad, 0x16a085, 0xff9ec4];
  const gondolas = shadowy(new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 1.5, 1.3).translate(0, -1.0, 0), std(0xffffff, 0.6), 24), false);
  for (let i = 0; i < 24; i++) gondolas.setColorAt(i, tmpC.set(GCOL[i % GCOL.length]));
  turn.add(gondolas);
  scene.add(wheel);

  // ---------- carts, tables, umbrellas ----------
  const cartGeo = mergeGeometries([
    new THREE.BoxGeometry(1.6, 0.9, 0.9).translate(0, 0.75, 0).toNonIndexed(),
    new THREE.BoxGeometry(1.75, 0.08, 1.05).translate(0, 1.22, 0).toNonIndexed(),
    new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5).translate(0.8, 1.65, 0.45).toNonIndexed(),
    new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5).translate(-0.8, 1.65, 0.45).toNonIndexed(),
    new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5).translate(0.8, 1.65, -0.45).toNonIndexed(),
    new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5).translate(-0.8, 1.65, -0.45).toNonIndexed(),
    new THREE.BoxGeometry(1.9, 0.12, 1.2).translate(0, 2.12, 0).toNonIndexed(),
  ]);
  const wheelGeo = mergeGeometries([-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12).rotateX(Math.PI / 2).translate(sx * 0.55, 0.28, sz * 0.47).toNonIndexed())));
  const carts = CARTS.map((c) => {
    const g = new THREE.Group();
    g.add(shadowy(new THREE.Mesh(cartGeo, std(c.col, 0.6))));
    g.add(shadowy(new THREE.Mesh(wheelGeo, std(0x222222, 0.7))));
    // its bulbs (a glow over the counter)
    scene.add(g);
    const o = { ...c, g, f: frameOf(c.x, c.z).f, seed: hash(c.x, c.z) };
    all.push(o);
    return o;
  });
  const umbMat = std(0xffffff, 0.8, { side: THREE.DoubleSide });
  const tables = TABLES.map((t) => {
    const g = new THREE.Group();
    g.add(shadowy(new THREE.Mesh(mergeGeometries([
      new THREE.CylinderGeometry(0.45, 0.45, 0.04, 14).translate(0, 0.74, 0).toNonIndexed(),
      new THREE.CylinderGeometry(0.03, 0.03, 2.3, 6).translate(0, 1.15, 0).toNonIndexed(),
      new THREE.CylinderGeometry(0.25, 0.3, 0.06, 10).translate(0, 0.03, 0).toNonIndexed(),
    ]), std(0xdedad2, 0.5))));
    const umb = shadowy(new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.45, 8, 1, true).translate(0, 2.2, 0), umbMat.clone()));
    umb.material.color.set(t.col);
    g.add(umb);
    g.position.set(t.x, 0, t.z);
    scene.add(g);
    const o = { ...t, g, umb, f: frameOf(t.x, t.z).f, seed: hash(t.x, t.z + 3) };
    all.push(o);
    return o;
  });

  // ---------- boats in the bay ----------
  const boats = BOATS.map((b) => {
    const g = new THREE.Group();
    const hull = new THREE.BoxGeometry(b.len * 0.36, 1.1, b.len);
    { const p = hull.attributes.position; for (let k = 0; k < p.count; k++) { const z = p.getZ(k), y = p.getY(k); if (z > b.len * 0.3) p.setX(k, p.getX(k) * (1 - (z - b.len * 0.3) / (b.len * 0.2) * 0.85)); if (y < 0) p.setX(k, p.getX(k) * 0.6); } hull.computeVertexNormals(); }
    g.add(shadowy(new THREE.Mesh(hull, std(b.col, 0.5))));
    g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(b.len * 0.26, 0.9, b.len * 0.3).translate(0, 0.95, -b.len * 0.1), std(0xeeeeee, 0.5))));
    g.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, b.len * 0.9, 5).translate(0, b.len * 0.45 + 0.5, 0.1 * b.len), std(0xcccccc, 0.4))));
    g.position.set(b.x, WATER + 0.2, b.z);
    g.rotation.y = b.yaw;
    scene.add(g);
    return { ...b, g };
  });

  // ---------- the pier's end: a pavilion with lit windows, a beacon ----------
  const pav = new THREE.Group();
  pav.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(13, 4.2, 9).translate(0, 2.1, 0), std(0xe9e2d4, 0.7))));
  pav.add(shadowy(new THREE.Mesh(new THREE.ConeGeometry(8.5, 3.2, 4).rotateY(Math.PI / 4).translate(0, 5.8, 0), std(0x2e5a7a, 0.6))));
  const winMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffd9a0, emissiveIntensity: 1.6 });
  const pavWin = new THREE.Mesh(mergeGeometries(Array.from({ length: 6 }, (_, i) => new THREE.PlaneGeometry(1.3, 1.7).translate(-5.2 + i * 2.08, 2.2, 4.52))), winMat);
  pav.add(pavWin);
  pav.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 9, 10).translate(5.5, 4.5, -2), std(0xf2f0ea, 0.5))));
  pav.position.set(-1.0, 0, END_Z + 5);
  pav.rotation.y = Math.PI;
  scene.add(pav);

  // ---------- the town across the bay (right), and the coast's dark hills ----------
  const town = [];
  {
    const R = rng(77);
    for (let k = 0; k < 520; k++) {
      const az = (9 + Math.pow(R(), 0.8) * 55) * Math.PI / 180, r = 2600 + R() * 2600;
      const x = CAM0.x + Math.sin(az) * r, z = CAM0.z - Math.cos(az) * r;
      const y = WATER + 2 + Math.pow(R(), 3) * 40 + Math.max(0, (az - 0.35)) * 60 * R();
      const hue = R();
      town.push({ x, y, z, s: 4 + R() * 7, c: hue < 0.75 ? [1.0, 0.72, 0.38] : hue < 0.92 ? [0.85, 0.9, 1.0] : [1.0, 0.35, 0.25], f: 0.6 + 0.8 * R() });
    }
  }
  const hillGeo = new THREE.BufferGeometry();
  {
    const pos = [], idx = [];
    const N = 80;
    for (let k = 0; k <= N; k++) {
      const az = (7 + 70 * k / N) * Math.PI / 180, r = 5600;
      const hgt = 60 + 90 * Math.pow(Math.sin(k * 0.21) * 0.5 + 0.5, 2) + 40 * Math.sin(k * 0.7) * Math.sin(k * 0.13) + 100 * k / N;
      const x = CAM0.x + Math.sin(az) * r, z = CAM0.z - Math.cos(az) * r;
      pos.push(x, WATER - 5, z, x, WATER + Math.max(20, hgt), z);
      if (k < N) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    }
    hillGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hillGeo.setIndex(idx);
    hillGeo.computeVertexNormals();
  }
  const hills = new THREE.Mesh(hillGeo, new THREE.MeshBasicMaterial({ color: 0x05070b, side: THREE.DoubleSide, fog: false }));
  hills.frustumCulled = false;
  scene.add(hills);

  // ---------- cracks in the deck (the neutron star, the black hole): dark ragged ribbons opening across it ----------
  const CRACKS = [];
  {
    const R = rng(99);
    for (const [z0, z1, seed] of [[-8.5, -11.5, 1], [-16, -14, 2], [-24, -28.5, 3], [-35, -31, 4], [-46, -50, 5]]) {
      const pts = [];
      const n = 26;
      for (let k = 0; k <= n; k++) {
        const u = k / n;
        const x = lerp(STALL.front, RAIL_X - 0.2, u);
        const z = lerp(z0, z1, u) + (R() - 0.5) * 0.9 + 0.5 * Math.sin(u * 9 + seed);
        pts.push([x, z]);
      }
      CRACKS.push({ pts, seed, f: frameOf(0, (z0 + z1) / 2).f });
    }
  }
  const crackGeo = new THREE.BufferGeometry();
  {
    const pos = [], aS = [], idx = [];
    let base = 0;
    for (const c of CRACKS) {
      const n = c.pts.length;
      for (let k = 0; k < n; k++) {
        const [x, z] = c.pts[k];
        const [x2, z2] = c.pts[Math.min(n - 1, k + 1)], [x0, z0] = c.pts[Math.max(0, k - 1)];
        let tx = x2 - x0, tz = z2 - z0; const L = Math.hypot(tx, tz); tx /= L; tz /= L;
        for (const sd of [-1, 1]) { pos.push(x, 0.012, z); aS.push(k / (n - 1), sd, tz * sd, -tx * sd); }
        if (k < n - 1) idx.push(base + 2 * k, base + 2 * k + 1, base + 2 * k + 2, base + 2 * k + 1, base + 2 * k + 3, base + 2 * k + 2);
      }
      base += 2 * n;
    }
    crackGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    crackGeo.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 4));
    crackGeo.setIndex(idx);
  }
  const crackMat = new THREE.ShaderMaterial({
    uniforms: { uLen: { value: 0 }, uW: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aS; uniform float uLen; uniform float uW; varying float vS; varying float vSd;
      float hh(float x){ return fract(sin(x * 91.7) * 43758.5); }
      void main() {
        vS = aS.x; vSd = aS.y;
        float w = uW * (0.55 + 0.9 * hh(floor(aS.x * 26.0) + aS.y)) * smoothstep(uLen, uLen - 0.08, aS.x);
        vec3 p = position + vec3(aS.z, 0.0, aS.w) * w * 0.5;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vS; varying float vSd; uniform float uLen;
      void main() { if (vS > uLen) discard; gl_FragColor = vec4(vec3(0.004, 0.003, 0.002), 1.0); }`,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const cracks = new THREE.Mesh(crackGeo, crackMat);
  cracks.frustumCulled = false;
  scene.add(cracks);

  // ---------- the market canopies near you: four poles, a striped pyramid roof with a valance (burns like an awning) ----------
  const canGeo = (() => {
    const pos = [], uv = [], idx = [];
    const W = 1.55, H0 = 0, Hp = 0.7, V = 0.32;    // half width, eave height (local), peak rise, valance drop
    const corners = [[-W, -W], [W, -W], [W, W], [-W, W]];
    let n = 0;
    for (let s2 = 0; s2 < 4; s2++) {
      const [ax, az] = corners[s2], [bx, bz] = corners[(s2 + 1) % 4];
      // roof triangle (eave edge v = 0.35 .. peak v = 1), valance strip below the eave (v 0 .. 0.35)
      pos.push(ax, H0, az, bx, H0, bz, 0, H0 + Hp, 0); uv.push(0, 0.35, 1, 0.35, 0.5, 1); idx.push(n, n + 1, n + 2); n += 3;
      pos.push(ax, H0 - V, az, bx, H0 - V, bz, bx, H0, bz, ax, H0, az); uv.push(0, 0, 1, 0, 1, 0.35, 0, 0.35); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  })();
  const cAw = new THREE.InstancedBufferAttribute(new Float32Array(CANOPIES.length * 4), 4);
  const cCol2 = new THREE.InstancedBufferAttribute(new Float32Array(CANOPIES.length * 3), 3);
  canGeo.setAttribute('aAw', cAw); canGeo.setAttribute('aCol2', cCol2);
  const canRoofs = shadowy(new THREE.InstancedMesh(canGeo, awningMat(), CANOPIES.length));
  const canPoles = shadowy(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0), std(0xdddddd, 0.4, { metalness: 0.4 }), CANOPIES.length * 4));
  CANOPIES.forEach((c, k) => {
    canRoofs.setColorAt(k, tmpC.set(c.col[0])); tmpC.set(c.col[1]); cCol2.setXYZ(k, tmpC.r, tmpC.g, tmpC.b);
    c.f = frameOf(c.x, c.z).f; c.seed = hash(c.x, c.z + 11);
  });
  scene.add(canRoofs, canPoles);
  // ---------- the utility pole in the crowd: a transformer can on top, wires out to the lamps by the rail ----------
  const trafo = new THREE.Group();
  const poleWood = std(0x4a3a2a, 0.9);
  trafo.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, TRAFO.h, 8).translate(0, TRAFO.h / 2, 0), poleWood)));
  trafo.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.1).translate(0, TRAFO.h - 0.35, 0), poleWood)));
  trafo.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.85, 12).translate(-0.38, TRAFO.can, 0), std(0x8c9296, 0.5, { metalness: 0.4 }))));
  for (const x of [-0.75, 0, 0.75]) trafo.add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.18, 6).translate(x, TRAFO.h - 0.2, 0), std(0x6b4a2e, 0.4)));
  const trafoBurnt = std(0x0b0a09, 0.9);
  trafo.position.set(TRAFO.x, 0, TRAFO.z);
  scene.add(trafo);
  const trafoMats = trafo.children.map((m) => m.material);
  TRAFO.f = frameOf(TRAFO.x, TRAFO.z).f;
  // its wires: sagging spans out to the two nearest lamp posts on the rail
  const wireMat = new THREE.LineBasicMaterial({ color: 0x141414 });
  const wires = [[-6, 0.75], [-20, 0.75], [-6, -0.75], [-20, -0.75]].map(([lz, ax]) => {
    const pts = [];
    for (let j = 0; j <= 16; j++) {
      const u = j / 16;
      pts.push(new THREE.Vector3(lerp(TRAFO.x + ax, RAIL_X - 0.15, u), lerp(TRAFO.h - 0.3, 4.05, u) - 0.8 * Math.sin(Math.PI * u), lerp(TRAFO.z, lz, u)));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat);
    line.frustumCulled = false;
    scene.add(line);
    return { line, pts };
  });

  // ---------- big ships out at sea: carried up the mound of water at the neutron star (they show it is water) ----------
  const shipMat = std(0x1a1d22, 0.7), shipTop = std(0xd8d8d0, 0.6);
  const SHIPS = [[4200, -260, 170, 0.3], [5600, 420, 230, 1.1], [7000, -800, 200, 2.0], [4800, 1100, 150, 2.6]].map(([t0, lat, len, ph]) => {
    const g = new THREE.Group();
    const hull = new THREE.BoxGeometry(len * 0.16, len * 0.1, len);
    { const p = hull.attributes.position; for (let k = 0; k < p.count; k++) { const z = p.getZ(k); if (z > len * 0.35) p.setX(k, p.getX(k) * 0.35); } hull.computeVertexNormals(); }
    g.add(new THREE.Mesh(hull, shipMat));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(len * 0.13, len * 0.12, len * 0.14).translate(0, len * 0.1, -len * 0.36), shipTop));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(len * 0.12, len * 0.07, len * 0.55).translate(0, len * 0.08, len * 0.04), std(0x8a3324, 0.7)));
    g.visible = false;
    scene.add(g);
    return { g, t0, lat, len, ph };
  });
  const sm1 = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hillY = (H, t, lat) => { const T = Math.max(t, 1); return H.k * T * Math.pow(clamp(t / H.D, 0, 1), 1.6) * (1 - sm1(H.D, H.D * 1.12, t)) * Math.exp(-Math.pow(lat / (T * H.W), 2)); };

  // ---------- the lights: point lights for the fair's glow on people and the deck ----------
  const pl = [];
  for (const [x, y, z, I] of [[-2.6, 2.4, -12, 9], [-2.6, 2.4, -22, 9], [-2.6, 2.4, -34, 9], [-2.6, 2.4, -50, 9], [RAIL_X - 0.6, 4.0, -6, 6], [RAIL_X - 0.6, 4.0, -20, 6], [RAIL_X - 0.6, 4.0, -34, 6], [1.5, 3.5, 4.5, 4]]) {
    const L = new THREE.PointLight(0xffc887, I, 22, 1.6);
    L.position.set(x, y, z);
    L.userData.I = I; L.userData.f = frameOf(x, z).f;
    scene.add(L);
    pl.push(L);
  }

  const lp = { dx: 0, dy: 0, dz: 0, rx: 0, ry: 0, rz: 0 };
  const v3 = new THREE.Vector3(), q2 = new THREE.Quaternion(), e2 = new THREE.Euler();
  // a spark shower: n sparks thrown from (x, y, z), t s after it went
  const sparks = (parts, x, y, z, t, n, seed, k = 1) => {
    if (t < 0 || t > 1.2) return;
    for (let q = 0; q < n; q++) {
      const a = hash(q, seed), b = hash(q, seed + 1), c = hash(q, seed + 2);
      const vx = (a - 0.5) * 7, vy = 1 + b * 5, vz = (c - 0.5) * 7;
      const tt2 = t * (0.6 + 0.4 * hash(q, seed + 3));
      parts.add(x + vx * tt2, y + vy * tt2 - 4.9 * tt2 * tt2, z + vz * tt2, 0.06, vx, vy - 9.8 * tt2, vz, 3, 3.0, 2.3, 1.2, k * (1 - t / 1.2), a);
    }
  };
  return {
    SLABS, CRACKS, carts, tables, wheel, all,
    // P (from world.js): key, tt, v, lightAt(f) (0..1 at f m out), townK, pop(f) (when that light pops), awnBurn(stall),
    //   stallFire(stall), umbBurn(table), canBurn(canopy) (0..1 burnt), awnDroop(stall), umbFold, canBuckle(canopy),
    //   crush(f) (stalls, carts, umbrellas, canopies flattened), lampBend(lamp), wheelFold, wheelSpin, sag, snap(k),
    //   roll(cart) (m), crack, crackW, lift(f) (s since that spot let go), seaLevel(), boatDrift(boat),
    //   trafo { arc 0..1, blow (s since it blew, or < 0) }, melt(f) (0..1), wallF (m: the Sun's surface; beyond it, gone)
    frame(P, { fire, smoke, glows, parts, cam }) {
      const { tt, v } = P;
      const gone = (f) => P.wallF !== undefined && f > P.wallF;
      const meltK = (f) => (P.melt ? P.melt(f) : 0);
      // ---- the deck's slabs: in place, splitting, lifting away, or gone into the Sun ----
      for (let k = 0; k < SLABS.length; k++) {
        const s = SLABS[k];
        const lt = P.lift ? P.lift(s.f) : -1;
        let dy = 0, rx = 0;
        if (P.crack > 0) {
          for (const c of CRACKS) {
            const cz = (c.pts[0][1] + c.pts[c.pts.length - 1][1]) / 2;
            if (s.z < cz && s.z > cz - 3.2) { dy -= 0.22 * P.crack * (0.5 + hash(k, 4)); rx += 0.07 * P.crack * (hash(k, 5) - 0.3); }
          }
        }
        if (gone(s.f)) { deck.setMatrixAt(k, tmpM.makeScale(0, 0, 0)); continue; }
        if (lt > 0) {
          liftPose(lt, s.seed, lp, s.x, 0, s.z);
          tmpE.set(lp.rx + rx, lp.ry, lp.rz);
          tmpM.compose(tmpV.set(s.x + lp.dx, lp.dy + dy, s.z + lp.dz), tmpQ.setFromEuler(tmpE), tmpS.set(1, 1, 1));
        } else {
          tmpE.set(rx, 0, 0);
          tmpM.compose(tmpV.set(s.x, dy - 0.25 * meltK(s.f), s.z), tmpQ.setFromEuler(tmpE), tmpS.set(1, 1, 1));
        }
        deck.setMatrixAt(k, tmpM);
      }
      deck.instanceMatrix.needsUpdate = true;
      crackMat.uniforms.uLen.value = P.crack; crackMat.uniforms.uW.value = P.crackW || 0;
      cracks.visible = P.crack > 0 && !(P.lift && P.lift(20) > 0);
      // ---- lamps along the railing: globes, glows; they bend over under the black hole ----
      const lampTop = [];
      LAMPS.forEach((l, k) => {
        const lk = P.lightAt(l.f);
        const lt = P.lift ? P.lift(l.f) : -1;
        let x = l.x, y = 0, z = l.z;
        const bend = P.lampBend ? P.lampBend(l) : 0;
        tmpQ.setFromEuler(tmpE.set(0, 0, 1.25 * bend * (0.85 + 0.3 * hash(k, 2))));
        if (lt > 0) { liftPose(lt, k * 3.1, lp, l.x, 2, l.z); x += lp.dx; y += lp.dy; z += lp.dz; tmpQ.setFromEuler(tmpE.set(lp.rx, lp.ry, lp.rz + 1.25 * bend)); }
        if (gone(l.f)) { lampPoles.setMatrixAt(k, tmpM.makeScale(0, 0, 0)); globes.setMatrixAt(2 * k, tmpM); globes.setMatrixAt(2 * k + 1, tmpM); lampTop.push(null); return; }
        lampPoles.setMatrixAt(k, tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(1, 1, 1)));
        for (const side of [0, 1]) {
          v3.set((side ? 0.42 : -0.42), 4.22, 0).applyQuaternion(tmpQ).add(tmpV.set(x, y, z));
          globes.setMatrixAt(k * 2 + side, tmpM.compose(v3, tmpQ, tmpS.set(1, 1, 1)));
          if (lk > 0.01) glows.add(v3.x, v3.y, v3.z, 1.5, 3.2 * lk, 2.4 * lk, 1.5 * lk);
          // the globe bursting as its power dies (the magnetar)
          if (P.pop) { const d = tt - P.pop(l.f); if (d > 0 && d < 0.3) { const f2 = 1 - d / 0.3; glows.add(v3.x, v3.y, v3.z, 3.5 * f2, 7 * f2, 7 * f2, 9 * f2); } sparks(parts, v3.x, v3.y, v3.z, d, 14, k * 7 + side, 1); }
        }
        lampTop.push(new THREE.Vector3(0, 3.95, 0).applyQuaternion(tmpQ).add(tmpV.set(x, y, z)));
      });
      lampPoles.instanceMatrix.needsUpdate = true; globes.instanceMatrix.needsUpdate = true;
      globeMat.emissiveIntensity = 2.5 * P.lightAt(20);
      // the bulb string along the rail: it sags between the lamps (more under 3x weight), some lengths snap and swing
      // down, and under the magnetar each bulb pops in turn as the power dies toward you
      for (let k = 0; k < LAMPS.length - 1; k++) {
        const a = LAMPS[k], b = LAMPS[k + 1];
        if (!lampTop[k] || !lampTop[k + 1] || (P.lift && P.lift(a.f) > 0)) continue;
        const A = lampTop[k], Bp = lampTop[k + 1];
        const sag = 1.1 + 1.0 * (P.sag || 0);
        const sn = P.snap ? P.snap(k) : 0;
        for (let j = 1; j < 14; j++) {
          const u = j / 14;
          let x = lerp(A.x, Bp.x, u), y = lerp(A.y, Bp.y, u) - sag * Math.sin(Math.PI * u), z = lerp(A.z, Bp.z, u);
          if (sn > 0) {    // snapped at the far end: the length swings down to hang from the near lamp
            const L2 = u * Math.hypot(Bp.z - A.z, 1);
            const ang = lerp(0, Math.PI / 2 - 0.15, sn) + 0.25 * Math.sin(tt * 4 + k) * sn * (1 - sn);
            x = A.x; z = A.z + (Bp.z - A.z) * u * Math.cos(ang); y = Math.max(0.15, A.y - L2 * Math.sin(ang) - sag * Math.sin(Math.PI * u) * (1 - sn));
          }
          const f = a.f + (b.f - a.f) * u;
          let lk = P.lightAt(f);
          if (P.pop) { const d = tt - (P.pop(f) - 0.02 * j); lk = d < 0 ? 1 : 0; if (d > 0 && d < 0.18) { const f2 = 1 - d / 0.18; glows.add(x, y, z, 1.4 * f2, 7 * f2, 6.5 * f2, 8 * f2); } }
          if (lk < 0.01) continue;
          const c = [[1, 0.35, 0.25], [1, 0.8, 0.3], [0.4, 0.7, 1], [0.5, 1, 0.5]][(j + k) % 4];
          glows.add(x, y, z, 0.42, 2.2 * c[0] * lk, 2.2 * c[1] * lk, 2.2 * c[2] * lk);
        }
        if (sn > 0 && sn < 0.6) sparks(parts, Bp.x, Bp.y, Bp.z, sn * 1.5, 10, k * 13, 0.8);
      }
      // ---- the stalls ----
      STALLS.forEach((s, k) => {
        const lk = P.lightAt(s.f);
        const lt = P.lift ? P.lift(s.f) : -1;
        const cr = P.crush ? P.crush(s.f) : 0, ml = meltK(s.f);
        if (gone(s.f)) { for (const m of [shells, insides, signs, awnings]) m.setMatrixAt(k, tmpM.makeScale(0, 0, 0)); return; }
        let x = STALL.front, y = 0, z = s.z;
        tmpQ.identity();
        if (lt > 0) { liftPose(lt, s.seed * 50, lp, STALL.front, 1.5, s.z); x += lp.dx; y += lp.dy; z += lp.dz; tmpQ.setFromEuler(tmpE.set(lp.rx, lp.ry, lp.rz)); }
        const sy = Math.max(0.12, 1 - 0.86 * cr - 0.6 * ml);
        tmpM.compose(tmpV.set(x, y, z), tmpQ, tmpS.set(1, sy, 1 + 0.06 * cr));
        shells.setMatrixAt(k, tmpM); insides.setMatrixAt(k, tmpM); signs.setMatrixAt(k, tmpM);
        // the awning: torn down at the front under 3x weight (it swings down to hang flat against the front)
        const dr = P.awnDroop ? P.awnDroop(s) : 0;
        const awM = tmpM.clone().multiply(new THREE.Matrix4().makeTranslation(0, STALL.h, 0)).multiply(new THREE.Matrix4().makeRotationZ(-1.15 * dr)).multiply(new THREE.Matrix4().makeTranslation(0, -STALL.h, 0));
        awnings.setMatrixAt(k, awM);
        const flick = 0.75 + 0.25 * Math.sin(v * 31 + k * 7) * Math.sin(v * 17 + k);
        const lkk = P.pop ? (tt < P.pop(s.f) ? 1 : 0) : lk;
        insides.setColorAt(k, tmpC.setRGB(lkk * (cr > 0.5 ? 0 : 1), 0, s.seed));
        signs.setColorAt(k, tmpC.copy(s.signC).multiplyScalar(1.6 * lkk * (cr > 0.3 ? 0 : 1)));
        if (P.pop) { const d = tt - P.pop(s.f); if (d > 0 && d < 0.25) glows.add(x + 0.05, STALL.h + 0.5, z, 3 * (1 - d / 0.25), 6, 5.5, 8); sparks(parts, x + 0.1, STALL.h + 0.5, z, d, 12, k * 3 + 1, 0.8); }
        const burn = P.awnBurn ? P.awnBurn(s) : 0;
        const fr = P.stallFire ? P.stallFire(s) : 0;
        shells.setColorAt(k, tmpC.set([0xf2ece0, 0xe9dcc4, 0xdfe8ef, 0xf3e2e2][k % 4]).lerp(new THREE.Color(0.05, 0.04, 0.035), clamp(fr * 1.3)));
        aAw.setXYZW(k, Math.max(burn, cr > 0.5 ? 0 : 0), lkk * (1 - dr * 0.7), 0, s.seed);
        // bulbs along the awning's hanging edge, and flames along it while it burns
        const hang = burn < 0.6 && cr < 0.3;
        if (lkk > 0.01 && lt <= 0 && hang && dr < 0.3) for (let j = 0; j < 8; j++) {
          const zz = z + (j / 7 - 0.5) * (STALL.w - 0.3);
          glows.add(x + 1.32, y + (STALL.h - 0.6) * sy, zz, 0.36, 2.6 * lkk, 1.9 * lkk, 1.0 * lkk);
        }
        if (burn > 0.02 && burn < 0.98 && lt <= 0) {
          const fk = Math.sin(Math.PI * Math.min(1, burn * 1.15));
          for (let j = 0; j < 5; j++) {
            const zz = z + (hash(k, j) - 0.5) * STALL.w * 0.9;
            const xx = x + 1.25 * (1 - burn) + 0.1;
            fire.add(xx, y + lerp(STALL.h - 0.55, STALL.h, burn) * sy, zz, 1.1 + 0.6 * hash(k, j + 9), 1.6 + 1.4 * fk, fk, hash(k, j + 3));
          }
          smoke.puff(x + 0.8, y + STALL.h + 1.0 + 2.5 * ((v * 0.4 + s.seed) % 1), z, 1.3 + 1.6 * ((v * 0.4 + s.seed) % 1), 0.4 * fk, 0.35, 0.25 * fk, s.seed);
        }
        // the wooden front itself on fire: tall flames from the counter up past the roof, black smoke
        if (fr > 0.02 && lt <= 0) {
          const fk = Math.min(1, fr * 1.6) * (1 - 0.4 * smooth(0.8, 1, fr));
          for (let j = 0; j < 6; j++) {
            const zz = z + (hash(k, j + 20) - 0.5) * STALL.w;
            fire.add(x - 0.1, y + 0.3 + 1.2 * hash(k, j + 21), zz, 1.3 + 0.7 * hash(k, j + 22), (2.4 + 2.2 * fk) * sy, fk * flick, hash(k, j + 23));
          }
          const ph = (v * 0.35 + s.seed) % 1;
          smoke.puff(x - 0.5, y + STALL.h + 1.5 + 6 * ph, z, 1.6 + 3 * ph, 0.5 * fk * Math.sin(Math.PI * ph), 0.25, 0.2 * fk, s.seed + 3);
        }
      });
      shells.instanceMatrix.needsUpdate = true; insides.instanceMatrix.needsUpdate = true; signs.instanceMatrix.needsUpdate = true; awnings.instanceMatrix.needsUpdate = true;
      insides.instanceColor.needsUpdate = true; signs.instanceColor.needsUpdate = true; shells.instanceColor.needsUpdate = true; aAw.needsUpdate = true;
      // ---- the canopies near you: burn, buckle, crushed flat ----
      CANOPIES.forEach((c, k) => {
        const lt = P.lift ? P.lift(c.f) : -1;
        const bk = P.canBuckle ? P.canBuckle(c) : 0, cr = P.crush ? P.crush(c.f) : 0, ml = meltK(c.f);
        const hgt = c.h * Math.max(0.08, 1 - 0.55 * bk - 0.9 * cr - 0.7 * ml);
        let x = c.x, y = 0, z = c.z;
        tmpQ.setFromEuler(tmpE.set(0.25 * bk * (hash(k, 1) - 0.5), 0.3 * k, 0.3 * bk));
        if (lt > 0) { liftPose(lt, c.seed * 40, lp, c.x, 2, c.z); x += lp.dx; y += lp.dy; z += lp.dz; tmpQ.setFromEuler(tmpE.set(lp.rx, lp.ry, lp.rz)); }
        if (gone(c.f)) { canRoofs.setMatrixAt(k, tmpM.makeScale(0, 0, 0)); for (let j = 0; j < 4; j++) canPoles.setMatrixAt(k * 4 + j, tmpM); return; }
        canRoofs.setMatrixAt(k, tmpM.compose(tmpV.set(x, y + hgt, z), tmpQ, tmpS.set(1, 1 - 0.6 * cr, 1)));
        for (let j = 0; j < 4; j++) {
          const px = (j === 0 || j === 3 ? -1.45 : 1.45), pz = (j < 2 ? -1.45 : 1.45);
          v3.set(px, 0, pz).applyQuaternion(tmpQ);
          // a buckled pole kinks over; crushed ones lie flat
          q2.copy(tmpQ).multiply(new THREE.Quaternion().setFromEuler(e2.set(0.9 * (bk + cr) * (hash(k, j) - 0.5), 0, 1.2 * (bk * 0.5 + cr) * (hash(k, j + 4) - 0.3))));
          canPoles.setMatrixAt(k * 4 + j, tmpM.compose(tmpV.set(x + v3.x, y, z + v3.z), q2, tmpS.set(1, hgt, 1)));
        }
        const b = P.canBurn ? P.canBurn(c) : 0;
        cAw.setXYZW(k, b, P.lightAt(c.f) * 0.5, 0, c.seed);
        if (b > 0.02 && b < 0.99 && lt <= 0) {
          const fk = Math.sin(Math.PI * Math.min(1, b * 1.1));
          for (let j = 0; j < 8; j++) {
            const a2 = j * 0.785 + c.seed * 3, r = 1.2 * (1 - 0.5 * b);
            fire.add(x + Math.cos(a2) * r, y + hgt - 0.3 + 0.4 * b, z + Math.sin(a2) * r, 1.4 + 0.5 * hash(k, j), 2.4 + 2.2 * fk, fk, hash(k, j + 5));
          }
          const ph = (v * 0.45 + c.seed) % 1;
          smoke.puff(x, y + hgt + 1.5 + 5 * ph, z, 1.2 + 2.5 * ph, 0.45 * fk * Math.sin(Math.PI * ph), 0.3, 0.3 * fk, c.seed);
          for (let j = 0; j < 6; j++) { const ph2 = (v * 0.9 + hash(k, j + 30)) % 1; parts.add(x + (hash(k, j + 31) - 0.5) * 2, y + hgt + 4 * ph2, z + (hash(k, j + 32) - 0.5) * 2, 0.04, 0, 2, 0, 3, 3, 1.1, 0.3, fk * (1 - ph2), hash(k, j)); }
        }
      });
      canRoofs.instanceMatrix.needsUpdate = true; canPoles.instanceMatrix.needsUpdate = true; cAw.needsUpdate = true;
      // ---- the transformer on its pole: humming, arcing along its wires, then blowing apart and burning ----
      {
        const T = P.trafo || { arc: 0, blow: -1 };
        const lt = P.lift ? P.lift(TRAFO.f) : -1;
        const bend = P.lampBend ? P.lampBend({ f: TRAFO.f }) : 0;
        trafo.position.set(TRAFO.x, 0, TRAFO.z); trafo.rotation.set(0, 0, 1.0 * bend); trafo.scale.set(1, 1 - 0.5 * meltK(TRAFO.f), 1);
        if (lt > 0) { liftPose(lt, 5.5, lp, TRAFO.x, 2, TRAFO.z); trafo.position.x += lp.dx; trafo.position.y += lp.dy; trafo.position.z += lp.dz; trafo.rotation.set(lp.rx, lp.ry, lp.rz + bend); }
        trafo.visible = !gone(TRAFO.f);
        for (const w of wires) w.line.visible = trafo.visible && bend < 0.05 && lt <= 0;
        const bl = T.blow;
        trafo.children.forEach((m, j) => { m.material = bl > 0 && j === 2 ? trafoBurnt : trafoMats[j]; });
        trafo.updateMatrixWorld(true);
        const cp = v3.set(-0.38, TRAFO.can, 0).applyMatrix4(trafo.matrixWorld).clone();
        if (T.arc > 0 && bl < 0) {
          // blue-white arcs jumping on the can and running along the wires
          const on = Math.sin(v * 47) * Math.sin(v * 29 + 1) > 0.15 ? 1 : 0.2;
          glows.add(cp.x + 0.3 * Math.sin(v * 37), cp.y + 0.5, cp.z, 1.4 * T.arc * on, 4 * T.arc * on, 5 * T.arc * on, 9 * T.arc * on);
          for (const w of wires) {
            const j = Math.floor((v * 9 + w.pts[16].z) % 16 + 16) % 16, pt = w.pts[j];
            if (hash(j, Math.floor(v * 12)) > 0.5) glows.add(pt.x, pt.y, pt.z, 0.9 * T.arc, 3 * T.arc, 4 * T.arc, 8 * T.arc);
          }
          if (on > 0.5) for (let q = 0; q < 5; q++) parts.add(cp.x, cp.y + 0.4, cp.z, 0.035, (hash(q, Math.floor(v * 20)) - 0.5) * 5, 1, (hash(q + 4, Math.floor(v * 20)) - 0.5) * 5, 3, 2.5, 3, 4, T.arc, q);
        }
        if (bl > 0 && bl < 6 && trafo.visible) {
          const f1 = Math.exp(-bl / 0.22), f2 = Math.exp(-bl / 0.9);
          glows.add(cp.x, cp.y, cp.z, 6 * f1 + 2.5 * f2, 9 * f1 + 2.5 * f2, 9 * f1 + 2.5 * f2, 12 * f1 + 3.5 * f2);
          for (let j = 0; j < 8; j++) { const ph = clamp(bl / 1.4 + j * 0.02); smoke.puff(cp.x + Math.cos(j * 0.8) * 2.2 * ph, cp.y + Math.sin(j * 0.8) * 1.8 * ph, cp.z, 0.5 + 1.8 * ph, 0.55 * (1 - ph), 0.5, 0.5 * (1 - ph) * f2, j * 0.1); }
          sparks(parts, cp.x, cp.y, cp.z, bl, 120, 77, 1.3);
          sparks(parts, cp.x, cp.y, cp.z, bl - 0.12, 80, 78, 1.0);
          // then it burns at the top of the pole: flames out of the split can, black smoke
          const fk = smooth(0.1, 0.5, bl);
          if (fk > 0) for (let j = 0; j < 5; j++) fire.add(cp.x + (hash(j, 61) - 0.5) * 0.5, cp.y + 0.2, cp.z + (hash(j, 62) - 0.5) * 0.4, 0.8, 1.4 + 0.8 * hash(j, 63), fk * (0.8 + 0.2 * Math.sin(v * 13 + j)), hash(j, 64));
          for (let j = 0; j < 6; j++) { const ph = (bl * 0.4 + j / 6) % 1; smoke.puff(cp.x + 0.5 * ph, cp.y + 0.8 + 5 * ph, cp.z - 0.8 * ph, 0.5 + 1.8 * ph, 0.5 * Math.sin(Math.PI * ph) * smooth(0, 0.4, bl), 0.18, 0.15, j * 0.17); }
          // the wires snap and fall sparking
          for (const w of wires) w.line.visible = false;
        }
      }
      // ---- the wheel: turning (it stops when the power dies), lights round its rim; it folds and comes down ----
      const wl = P.lift ? P.lift(130) : -1;
      const fold = P.wheelFold || 0, wml = meltK(130);
      wheel.position.set(WHEEL.x, -9 * smooth(0.3, 1, fold) - 6 * wml, WHEEL.z); wheel.rotation.set(0.35 * fold, 0.5, 0.75 * smooth(0, 1, fold));
      wheel.scale.set(1, 1 - 0.3 * fold - 0.5 * wml, 1);
      wheel.visible = !gone(125);
      if (wl > 0) { liftPose(wl * 0.9, 7.7, lp, WHEEL.x, WHEEL.hub, WHEEL.z); wheel.position.x += lp.dx; wheel.position.y += lp.dy; wheel.position.z += lp.dz; wheel.rotation.x += lp.rx * 0.3; wheel.rotation.z += lp.rz * 0.3; }
      const spin = P.wheelSpin ?? (v * 0.05);
      turn.rotation.z = spin;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        gondolas.setMatrixAt(i, tmpM.makeTranslation(Math.sin(a) * WHEEL.r, Math.cos(a) * WHEEL.r, 0).multiply(new THREE.Matrix4().makeRotationZ(-spin + (P.swing || 0))));
      }
      gondolas.instanceMatrix.needsUpdate = true;
      if (wheel.visible) {
        wheel.updateMatrixWorld(true);
        for (let i = 0; i < 48; i++) {
          const a = spin + (i / 48) * Math.PI * 2;
          // the rim's lights die in a chase round the wheel when the power goes
          const wk = P.pop ? (tt < P.pop(130) + 0.5 * (i / 48) ? 1 : 0) : P.lightAt(130);
          if (wk < 0.01) continue;
          tmpV.set(Math.sin(a) * WHEEL.r, WHEEL.hub + Math.cos(a) * WHEEL.r, 0).applyMatrix4(wheel.matrixWorld);
          const c = i % 3 === 0 ? [3, 0.6, 1.6] : i % 3 === 1 ? [0.8, 1.8, 3] : [3, 2.4, 0.8];
          glows.add(tmpV.x, tmpV.y, tmpV.z, 1.5, c[0] * wk, c[1] * wk, c[2] * wk);
          if (i % 2 === 0) {
            tmpV.set(Math.sin(a) * WHEEL.r * 0.5, WHEEL.hub + Math.cos(a) * WHEEL.r * 0.5, 0).applyMatrix4(wheel.matrixWorld);
            glows.add(tmpV.x, tmpV.y, tmpV.z, 1.0, 2.5 * wk, 2.0 * wk, 1.2 * wk);
          }
        }
        // its steel glowing red-orange in the Sun's heat
        if (P.wheelGlow > 0) for (let i = 0; i < 24; i++) {
          const a = spin + (i / 24) * Math.PI * 2;
          tmpV.set(Math.sin(a) * WHEEL.r, WHEEL.hub + Math.cos(a) * WHEEL.r, 0).applyMatrix4(wheel.matrixWorld);
          glows.add(tmpV.x, tmpV.y, tmpV.z, 3.5, 3 * P.wheelGlow, 0.9 * P.wheelGlow, 0.2 * P.wheelGlow);
        }
      }
      // ---- carts: rolling out along their lane by the rail toward the sea; crushed ----
      for (const c of carts) {
        const lt = P.lift ? P.lift(c.f) : -1;
        const roll = P.roll ? P.roll(c) : 0;
        const cr = P.crush ? P.crush(c.f) : 0;
        c.g.position.set(c.x, 0, c.z - roll);
        c.g.rotation.set(0, c.yaw, 0.04 * Math.sin(roll * 2.3));
        c.g.scale.set(1, 1 - 0.55 * cr - 0.5 * meltK(c.f + roll), 1);
        c.g.visible = !gone(c.f + roll);
        if (lt > 0) { liftPose(lt, c.seed * 30, lp, c.x, 1, c.z - roll); c.g.position.x += lp.dx; c.g.position.y += lp.dy; c.g.position.z += lp.dz; c.g.rotation.set(lp.rx, c.yaw + lp.ry, lp.rz); }
        const lk = P.pop ? (tt < P.pop(c.f + roll) ? 1 : 0) : P.lightAt(c.f);
        if (lk > 0.01 && lt <= 0 && cr < 0.3) glows.add(c.g.position.x, 2.0, c.g.position.z, 0.9, 2.4 * lk, 1.9 * lk, 1.2 * lk);
        const b = P.umbBurn ? P.umbBurn({ seed: c.seed + 0.3 }) : 0;
        if (b > 0.03 && b < 0.95 && lt <= 0) { const fk = Math.sin(Math.PI * b); for (let j = 0; j < 3; j++) fire.add(c.g.position.x + (j - 1) * 0.6, 2.1, c.g.position.z, 0.9, 1.4 + fk, fk, c.seed + j); }
      }
      for (const t of tables) {
        const lt = P.lift ? P.lift(t.f) : -1;
        const cr = P.crush ? P.crush(t.f) : 0, fold = P.umbFold || 0;
        t.g.position.set(t.x, 0, t.z); t.g.rotation.set(0, 0, 0); t.g.scale.set(1, 1 - 0.7 * cr, 1);
        t.g.visible = !gone(t.f);
        if (lt > 0) { liftPose(lt, t.seed * 30, lp, t.x, 1, t.z); t.g.position.x += lp.dx; t.g.position.y += lp.dy; t.g.position.z += lp.dz; t.g.rotation.set(lp.rx, lp.ry, lp.rz); }
        const b = P.umbBurn ? P.umbBurn(t) : 0;
        t.umb.visible = b < 0.95;
        t.umb.material.color.set(t.col).lerp(tmpC.setRGB(0.03, 0.025, 0.02), smooth(0.05, 0.6, b));
        // folded down like a closed umbrella under 3x weight
        const sq = 1 - 0.5 * smooth(0.5, 0.95, b) - 0.72 * fold;
        t.umb.scale.set(sq, 1 + 0.6 * fold, sq);
        t.umb.position.y = -0.45 * fold;
        if (b > 0.03 && b < 0.95) {
          const fk = Math.sin(Math.PI * b);
          for (let j = 0; j < 4; j++) { const a = j * 1.57 + t.seed; fire.add(t.x + Math.cos(a) * 0.8, 2.0, t.z + Math.sin(a) * 0.8, 1.0, 1.5 + fk, fk, t.seed + j); }
        }
      }
      // ---- boats: settling on the mud as the sea runs out, then dragged out ----
      for (const b of boats) {
        const lev = P.seaLevel ? P.seaLevel(b.x, b.z) : 0;
        const floorY = WATER - bedDepth(b.x, b.z) + 0.55;
        const y = Math.max(WATER + lev + 0.2, floorY);
        const aground = smooth(0, 1.5, floorY - (WATER + lev + 0.2));
        b.g.position.set(b.x, y, b.z - (P.boatDrift ? P.boatDrift(b) : 0));
        b.g.rotation.set(0.04 * Math.sin(v * 0.9 + b.x), b.yaw, 0.03 * Math.sin(v * 0.7 + b.z) * (1 - aground) + 0.32 * aground);
        b.g.visible = !gone(Math.hypot(b.x, b.z) * 0.9);
        const lt = P.lift ? P.lift(Math.hypot(b.x, b.z) * 0.8) : -1;
        if (lt > 0) { liftPose(lt, b.x, lp, b.x, WATER, b.z); b.g.position.x += lp.dx; b.g.position.y += lp.dy; b.g.position.z += lp.dz; b.g.rotation.x += lp.rx; }
        const lk = P.pop ? (tt < P.pop(60) ? 1 : 0) : P.lightAt(60);
        if (lk > 0.01 && b.g.visible) glows.add(b.g.position.x, b.g.position.y + b.len * 0.9 + 0.5, b.g.position.z + 0.1 * b.len, 1.4, 3 * lk, 2.6 * lk, 2.0 * lk);
      }
      // ---- ships carried up the mound of water, tilted with its slope, their lights on ----
      for (const sh of SHIPS) {
        sh.g.visible = !!(P.hill && P.hill.k > 0.002);
        if (!sh.g.visible) continue;
        const t = sh.t0 + 180 * Math.max(0, tt - 2.6), lat = sh.lat;
        const y = WATER + hillY(P.hill, t, lat) + sh.len * 0.03;
        const slope = (hillY(P.hill, t + 60, lat) - hillY(P.hill, t - 60, lat)) / 120;
        const tw = { x: Math.sin(0.0524), z: -Math.cos(0.0524) };
        sh.g.position.set(CAM0.x + tw.x * t - tw.z * lat, y, CAM0.z + tw.z * t + tw.x * lat);
        sh.g.rotation.set(Math.atan(slope) * 0.9, 0.0524 + 0.4 * Math.sin(sh.ph), 0.05 * Math.sin(v + sh.ph), 'YXZ');
        sh.g.updateMatrixWorld(true);
        for (const [lx, ly, lz] of [[0, sh.len * 0.17, -sh.len * 0.36], [0, sh.len * 0.07, sh.len * 0.45], [0, sh.len * 0.07, -sh.len * 0.45]]) {
          v3.set(lx, ly, lz).applyMatrix4(sh.g.matrixWorld);
          glows.add(v3.x, v3.y, v3.z, sh.len * 0.08, 3, 2.7, 2.2);
        }
      }
      // ---- the pier's end: windows, the beacon ----
      const ek = P.lightAt(175);
      winMat.emissiveIntensity = 1.6 * ek;
      const el = P.lift ? P.lift(172) : -1;
      pav.position.set(-1.0, -4 * meltK(172), END_Z + 5); pav.rotation.set(0, Math.PI, 0);
      pav.visible = !gone(170);
      if (el > 0) { liftPose(el, 3.3, lp, -1, 2, END_Z + 5); pav.position.x += lp.dx; pav.position.y += lp.dy; pav.position.z += lp.dz; pav.rotation.x += lp.rx * 0.4; pav.rotation.z += lp.rz * 0.4; }
      if (ek > 0.01 && el <= 0 && pav.visible) {
        const bl = 0.5 + 0.5 * Math.sin(v * 3.0);
        glows.add(-1 - 5.5, 9.4, END_Z + 7, 3.5, 4 * ek * bl, 0.4 * ek * bl, 0.3 * ek * bl);
        for (let i = 0; i < 6; i++) glows.add(-1 + 5.2 - i * 2.08, 2.2, END_Z + 0.4, 1.6, 1.4 * ek, 1.0 * ek, 0.6 * ek);
      }
      // ---- the town across the bay ----
      const tk = P.townK ?? P.lightAt(3000);
      if (tk > 0.01 && P.wallF === undefined) for (const t of town) glows.add(t.x, t.y, t.z, t.s, t.c[0] * t.f * tk * 1.6, t.c[1] * t.f * tk * 1.6, t.c[2] * t.f * tk * 1.6);
      // ---- point lights ----
      for (const L of pl) L.intensity = L.userData.I * (P.pop ? (tt < P.pop(L.userData.f) ? 1 : 0) : P.lightAt(L.userData.f)) * (P.lift && P.lift(L.userData.f) > 0 ? 0 : 1) * (P.crush ? 1 - P.crush(L.userData.f) : 1);
    },
  };
}
