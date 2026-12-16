// Everything fixed to the ground besides the buildings (all in the world group, so it streams at you):
//  - lamp posts (centre line, kerbs, junction signals): the wind folds each one flat away from you about a hinge ~1 m up in
//    the first few hundredths of a second; the lamp heads tear off (debris.js flies them)
//  - palms: the fronds tear off at once (debris.js), the trunks bend over hard, away from you, and stay bent
//  - the elevated metro: deck, parapets, two tracks, piers, the station's wider platforms and its concrete stair tower (it
//    takes the front off the bus), and the terminus where the line ends (the train bursts through its end wall: vehicles.js)
//  - planters, benches, the bike rack, the traffic island, the bollard line at the end of the roadways, the granite statue
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POLES, CENTRE, KERB, PIERS, VIA, D_END, BRIDGE, STATION, PLANTERS, BENCHES, RACK, ISLANDS, D_BOLLARDS, CROSS, CROSS_W, PROM, ROAD, BIKE, D_PLAZA, TOWER } from './layout.js';
import { CU } from './city.js';

const G = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
const withPart = (g, part) => { g = g.index ? g.toNonIndexed() : g; g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); return g; };

// fold / bend in the vertex shader (shared by the colour and the shadow materials)
const FOLD = /* glsl */ `
  {
    float t = uS - aF.x;
    float k = clamp(t / aF.y, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    if (aF.w < 0.5) {
      // a post: everything above the hinge turns about it, its top going east (-z); heads gone once torn
      float hy = 1.0;
      if (transformed.y > hy) {
        float th = aF.z * k;
        vec2 r = vec2(transformed.y - hy, transformed.z);
        transformed.y = hy + r.x * cos(th) - r.y * sin(th);
        transformed.z = -r.x * sin(th) + r.y * cos(th);
      }
      if (aPart > 0.5 && t > 0.004) transformed *= 0.0;
    } else {
      // a palm: the trunk bends in an arc (curvature grows with k). (rework 4, owner: the flying leaves looked fake) the crown
      // stays on: every frond is blown flat downwind (east, away from you) at once, a narrow streaming fan that thrashes
      if (aPart > 0.5) {
        float w = clamp(t / 0.006, 0.0, 1.0);
        vec3 c0 = vec3(0.0, 9.0, 0.0);
        vec3 d = transformed - c0;
        float r = length(d);
        float fl = sin(uS * 70.0 + r * 2.5 + d.x * 5.0 + aF.x * 900.0) * 0.16 * r;
        vec3 dn = vec3(d.x * 0.9 + fl * 0.4, d.y * 0.45 + fl * 0.6 - 0.05 * r, -r * 0.85);
        transformed = c0 + mix(d, dn, w);
      }
      float kap = aF.z * k / 9.0;
      if (kap > 1e-4) {
        float y = transformed.y;
        float a = kap * y;
        vec3 p = transformed;
        transformed.y = sin(a) / kap + p.z * sin(a);
        transformed.z = p.z * cos(a) - (1.0 - cos(a)) / kap;
      }
    }
  }`;
function bendMats(color, rough) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.1 });
  const pv = (vs) => vs.replace('#include <common>', '#include <common>\nattribute vec4 aF; attribute float aPart; uniform float uS;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n${FOLD}`);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uS = CU.uS; sh.uniforms.uHaze = CU.uHaze; sh.uniforms.uHazeD = CU.uHazeD;
    sh.vertexShader = pv(sh.vertexShader).replace('#include <common>', '#include <common>\nvarying vec3 vHW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 hw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          hw = instanceMatrix * hw;
          #endif
          vHW = (modelMatrix * hw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform vec3 uHaze; uniform float uHazeD;')
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vHW - cameraPosition) / uHazeD));`);
  };
  m.customProgramCacheKey = () => 'bend-' + color;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  d.onBeforeCompile = (sh) => { sh.uniforms.uS = CU.uS; sh.vertexShader = pv(sh.vertexShader); };
  d.customProgramCacheKey = () => 'bend-depth';
  return { m, d };
}

export function makeProps(world, ctx) {
  const { plainMat, shadowy } = ctx;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
  const out = { posts: [], palms: [] };

  // ---------------- lamp posts ----------------
  const postGeo = G([
    withPart(new THREE.CylinderGeometry(0.17, 0.2, 0.9, 10).translate(0, 0.45, 0), 0),
    withPart(new THREE.CylinderGeometry(0.075, 0.1, 8.6, 10, 8).translate(0, 0.9 + 4.3, 0), 0),
    withPart(new THREE.BoxGeometry(2.6, 0.08, 0.08).translate(0, 9.2, 0), 0),
    withPart(new THREE.BoxGeometry(0.7, 0.16, 0.34).translate(-1.25, 9.1, 0), 1),
    withPart(new THREE.BoxGeometry(0.7, 0.16, 0.34).translate(1.25, 9.1, 0), 1),
  ]);
  const POSTS = [
    ...CENTRE.filter((c) => c.kind === 'post').map((c) => ({ x: 0, D: c.D, seed: c.seed })),
    ...KERB.filter((c) => c.kind === 'post').map((c) => ({ x: c.x, D: c.D, seed: c.seed })),
  ];
  // traffic signals at each junction's corners (a pole with a mast arm; they fold the same way)
  const sigGeo = G([
    withPart(new THREE.CylinderGeometry(0.15, 0.18, 0.8, 10).translate(0, 0.4, 0), 0),
    withPart(new THREE.CylinderGeometry(0.11, 0.13, 6.2, 10, 6).translate(0, 0.8 + 3.1, 0), 0),
    withPart(new THREE.BoxGeometry(0.1, 0.1, 0.1).translate(0, 7, 0), 0),
    withPart(new THREE.BoxGeometry(0.36, 1.0, 0.3).translate(0, 5.2, 0.2), 1),
  ]);
  const SIGS = [];
  for (const c of CROSS) for (const sx of [-1, 1]) for (const dz of [-1, 1]) SIGS.push({ x: sx * (ROAD + 0.8), D: c + dz * (CROSS_W / 2 + 1.2), seed: (c * 0.37 + sx + dz * 3) % 1 });
  {
    const { m, d } = bendMats(0x3a3d40, 0.5);
    for (const [geo, list, ang] of [[postGeo, POSTS, 1.42], [sigGeo, SIGS, 1.35]]) {
      const n = list.length;
      const mesh = new THREE.InstancedMesh(geo, m, n);
      const aF = new Float32Array(n * 4);
      list.forEach((o, i) => {
        m4.makeTranslation(o.x, 0, -o.D);
        mesh.setMatrixAt(i, m4);
        // fold starts 0.003-0.012 s, takes 0.03-0.06 s, ends 72-82 degrees over
        aF.set([0.003 + 0.009 * o.seed, 0.03 + 0.03 * ((o.seed * 7.3) % 1), ang * (0.88 + 0.12 * ((o.seed * 3.1) % 1)), 0], i * 4);
      });
      geo.setAttribute('aF', new THREE.InstancedBufferAttribute(aF, 4));
      mesh.customDepthMaterial = d;
      shadowy(mesh);
      world.add(mesh);
    }
    out.posts = POSTS; out.sigs = SIGS;
  }

  // ---------------- palms ----------------
  {
    const trunk = new THREE.CylinderGeometry(0.15, 0.23, 9, 8, 18).translate(0, 4.5, 0);
    // ring texture by vertex colour bands (darker every 0.5 m)
    const tr = withPart(trunk, 0);
    const crownParts = [];
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2;
      const leaf = new THREE.PlaneGeometry(0.55, 3.6, 1, 4).translate(0, 1.8, 0);
      const pa = leaf.attributes.position;
      for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); pa.setZ(i, -0.18 * y * y); pa.setX(i, pa.getX(i) * (1 - y / 4.2)); }
      leaf.rotateX(-0.95 - 0.25 * ((k * 0.37) % 1)).rotateY(a).translate(0, 9, 0);
      crownParts.push(withPart(leaf, 1));
    }
    crownParts.push(withPart(new THREE.SphereGeometry(0.42, 8, 6).translate(0, 8.95, 0), 1));
    const trunkMesh = { geo: tr, mat: bendMats(0x8a7458, 0.9) };
    const crownGeo = G(crownParts);
    const crownMat = bendMats(0x3f6a28, 0.75);
    crownMat.m.side = THREE.DoubleSide;
    const PALMS = [...CENTRE.filter((c) => c.kind === 'palm').map((c) => ({ x: 0, D: c.D, seed: c.seed })), ...KERB.filter((c) => c.kind === 'palm').map((c) => ({ x: c.x, D: c.D, seed: c.seed }))];
    // the plaza's palm rows
    for (let D = D_PLAZA + 25; D < TOWER.D - 25; D += 22) for (const x of [-32, -21, 21, 32]) PALMS.push({ x, D: D + (x > 0 ? 6 : 0), seed: ((D * 0.731 + x * 0.17) % 1 + 1) % 1, plaza: true });
    const n = PALMS.length;
    const aF = new Float32Array(n * 4);
    const tMesh = new THREE.InstancedMesh(tr, trunkMesh.mat.m, n), cMesh = new THREE.InstancedMesh(crownGeo, crownMat.m, n);
    PALMS.forEach((o, i) => {
      // a little lean of its own and a random turn
      q.setFromEuler(e.set((o.seed - 0.5) * 0.08, o.seed * 6.28, (o.seed * 7 % 1 - 0.5) * 0.08));
      m4.compose(p.set(o.x, 0, -o.D), q, sc.set(1, 0.85 + 0.3 * ((o.seed * 5.7) % 1), 1));
      tMesh.setMatrixAt(i, m4); cMesh.setMatrixAt(i, m4);
      aF.set([0.002 + 0.006 * o.seed, 0.12 + 0.08 * ((o.seed * 3.3) % 1), 1.05 + 0.25 * ((o.seed * 9.1) % 1), 1], i * 4);
    });
    // (each palm is turned randomly: the bend must still go east, so it is undone per instance: bend in world -z needs the
    // instance unrotated about y. Keep palms unturned instead.)
    PALMS.forEach((o, i) => { m4.compose(p.set(o.x, 0, -o.D), q.identity(), sc.set(1, 0.85 + 0.3 * ((o.seed * 5.7) % 1), 1)); tMesh.setMatrixAt(i, m4); cMesh.setMatrixAt(i, m4); });
    tr.setAttribute('aF', new THREE.InstancedBufferAttribute(aF, 4));
    crownGeo.setAttribute('aF', new THREE.InstancedBufferAttribute(aF, 4));
    tMesh.customDepthMaterial = trunkMesh.mat.d; cMesh.customDepthMaterial = crownMat.d;
    shadowy(tMesh); shadowy(cMesh);
    world.add(tMesh, cMesh);
    // the palms' round planters (centre line only)
    const pl = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.8, 0.45, 16).translate(0, 0.22, 0), plainMat(0x9a948a, 0.85), n);
    PALMS.forEach((o, i) => { m4.makeTranslation(o.x, o.x === 0 ? 0 : -10, -o.D); pl.setMatrixAt(i, m4); });
    shadowy(pl); world.add(pl);
    out.palms = PALMS;
  }

  // ---------------- the elevated metro ----------------
  {
    const concrete = plainMat(0xb9b6ae, 0.85), dark = plainMat(0x55575a, 0.7), rail = plainMat(0x6b6e72, 0.35, { metalness: 0.6 });
    const parts = [], railParts = [], darkParts = [];
    const seg = (x0, z0, x1, z1, w, y0, y1, arr) => {
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz);
      const g = new THREE.BoxGeometry(w, y1 - y0, L + 0.05).translate(0, (y0 + y1) / 2, 0);
      g.rotateY(Math.atan2(dx, dz)).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      arr.push(g);
    };
    const deck = (x0, z0, x1, z1, w) => {
      seg(x0, z0, x1, z1, w, VIA.y0, VIA.y1, parts);
      // parapets and the two tracks (rails), offset sideways along the segment's normal
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz), nx = dz / L, nz = -dx / L;
      for (const o of [-w / 2 + 0.15, w / 2 - 0.15]) seg(x0 + nx * o, z0 + nz * o, x1 + nx * o, z1 + nz * o, 0.3, VIA.y1, VIA.y1 + 1.0, parts);
      for (const tc of [-2.1, 2.1]) for (const r of [-0.72, 0.72]) seg(x0 + nx * (tc + r), z0 + nz * (tc + r), x1 + nx * (tc + r), z1 + nz * (tc + r), 0.09, VIA.y1, VIA.y1 + 0.2, railParts);
      for (const tc of [-2.1, 2.1]) seg(x0 + nx * tc, z0 + nz * tc, x1 + nx * tc, z1 + nz * tc, 2.4, VIA.y1, VIA.y1 + 0.06, darkParts);
    };
    // straight, in 60 m pieces, to the terminus (its end wall is drawn by vehicles.js: the train breaks it)
    const sD0 = STATION.D0, sD1 = STATION.D1;
    for (let D = -320; D < D_END; D += 60) deck(VIA.x, -D, VIA.x, -Math.min(D + 60, D_END), VIA.w);
    // the station: platforms either side of the tracks (wider deck), a canopy frame
    seg(VIA.x - VIA.w / 2 - 2.5, -sD0, VIA.x - VIA.w / 2 - 2.5, -sD1, 2.6, VIA.y0 + 0.3, VIA.y1, parts);
    seg(VIA.x + VIA.w / 2 + 2.5, -sD0, VIA.x + VIA.w / 2 + 2.5, -sD1, 2.6, VIA.y0 + 0.3, VIA.y1, parts);
    for (let D = sD0 + 4; D < sD1; D += 12) for (const o of [-6.4, 6.4]) seg(VIA.x + o, -D, VIA.x + o, -D - 0.3, 0.3, VIA.y1, VIA.y1 + 4.2, darkParts);
    for (const o of [-6.4, 6.4]) seg(VIA.x + o, -sD0, VIA.x + o, -sD1, 0.35, VIA.y1 + 4.0, VIA.y1 + 4.3, darkParts);
    // piers (layout), a big block under the terminus
    const pierG = [];
    const pier = (x, z, rot = 0) => { const g = new THREE.BoxGeometry(1.6, VIA.y0, 2.4).translate(0, VIA.y0 / 2, 0); const c = new THREE.BoxGeometry(VIA.w - 1, 0.9, 2.8).translate(0, VIA.y0 - 0.45, 0); const gg = G([g, c]); gg.rotateY(rot).translate(x, 0, z); pierG.push(gg); };
    for (const pr of PIERS) pier(pr.x, -pr.D);
    parts.push(new THREE.BoxGeometry(4, VIA.y0, 4).translate(VIA.x + 1.5, VIA.y0 / 2, -(D_END - 2)));
    // the station's stair tower: a concrete box from the street up to the platform, jutting into lane 3
    const st = STATION.stair;
    parts.push(new THREE.BoxGeometry(st.x1 - st.x0, VIA.y1 + 3.2, st.l).translate((st.x0 + st.x1) / 2, (VIA.y1 + 3.2) / 2, -(st.D + st.l / 2)));
    const deckM = new THREE.Mesh(G([...parts, ...pierG]), concrete), railM = new THREE.Mesh(G(railParts), rail), darkM = new THREE.Mesh(G(darkParts), dark);
    for (const mm of [deckM, railM, darkM]) { shadowy(mm); world.add(mm); }
  }

  // ---------------- street furniture ----------------
  {
    const stone = plainMat(0xa8a296, 0.85), steel = plainMat(0x4a4d52, 0.45, { metalness: 0.5 }), wood = plainMat(0x6a4a30, 0.8), bush = plainMat(0x3a5a26, 0.9), yellow = plainMat(0xd8b020, 0.6);
    const stoneP = [], steelP = [], bushP = [], yellowP = [];
    for (const k of PLANTERS) {
      stoneP.push(new THREE.BoxGeometry(k.w, 0.75, k.l).translate(k.x, 0.375, -(k.D + k.l / 2)));
      bushP.push(new THREE.BoxGeometry(k.w - 0.3, 0.12, k.l - 0.3).translate(k.x, 0.78, -(k.D + k.l / 2)));   // stripped: only stubs left
    }
    for (const b of BENCHES) {
      steelP.push(new THREE.BoxGeometry(0.5, 0.45, 2.0).translate(b.x, 0.225, -b.D));
      steelP.push(new THREE.BoxGeometry(0.08, 0.5, 2.0).translate(b.x + 0.25, 0.7, -b.D));
    }
    // the bike rack: a row of steel hoops along the kerb
    for (let i = 0; i < 6; i++) { const g = new THREE.TorusGeometry(0.42, 0.035, 6, 14, Math.PI).translate(0, 0.42, 0).rotateY(Math.PI / 2); g.translate(RACK.x + (i % 2) * 0.5 - 0.25, 0.0, -(RACK.D + i * 0.9)); steelP.push(g); }
    steelP.push(new THREE.BoxGeometry(1.6, 0.08, 5.6).translate(RACK.x, 0.04, -(RACK.D + 2.4)));
    // the traffic island: a kerbed concrete strip with a yellow bollard at its nose
    for (const is of ISLANDS) {
      stoneP.push(new THREE.BoxGeometry(is.w, 0.22, is.l).translate(is.x, 0.11, -(is.D + is.l / 2)));
      yellowP.push(new THREE.CylinderGeometry(0.16, 0.18, 1.05, 10).translate(is.x, 0.52, -(is.D + 0.3)));
    }
    // the bollard line across the left roadway where the avenue opens into the plaza (the right lanes run on to the tower)
    for (let x = PROM + 1.9; x < ROAD + 0.5; x += 1.55) {
      steelP.push(new THREE.CylinderGeometry(0.16, 0.17, 1.0, 10).translate(-x, 0.5, -D_BOLLARDS));
      yellowP.push(new THREE.CylinderGeometry(0.172, 0.172, 0.12, 10).translate(-x, 0.82, -D_BOLLARDS));
    }
    // the road bridge across the avenue (glass-tower stretch): deck, parapets and its piers (the middle one splits the crowd)
    {
      const B0 = BRIDGE, zc = -(B0.D + B0.len / 2);
      stoneP.push(new THREE.BoxGeometry(49, B0.y1 - B0.y0, B0.len).translate(0, (B0.y0 + B0.y1) / 2, zc));
      for (const o of [-B0.len / 2 + 0.2, B0.len / 2 - 0.2]) stoneP.push(new THREE.BoxGeometry(49, 1.1, 0.35).translate(0, B0.y1 + 0.55, zc + o));
      for (const px of B0.piers) {
        const w = px === 0 ? 1.8 : 1.2, l = px === 0 ? 7 : 5;
        stoneP.push(new THREE.BoxGeometry(w, B0.y0, l).translate(px, B0.y0 / 2, zc));
      }
      // a painted band and lights along its face (it reads as a bridge from far off)
      yellowP.push(new THREE.BoxGeometry(49, 0.35, 0.05).translate(0, B0.y0 + 0.5, zc + B0.len / 2 + 0.03));
    }
    // the crash-rated steel poles in the crowd's streams (yellow with black bands, a dark cap)
    const blackP = [];
    for (const pl of POLES) {
      // (rework 4) the people's poles: chest-high steel bollards, 0.5 m across (people can go up and over them). The vans' poles
      // are tall posts drawn in vehicles.js (the van snaps them): only their stump is here.
      if (pl.van) {
        yellowP.push(new THREE.CylinderGeometry(0.25, 0.27, 0.45, 16).translate(pl.x, 0.225, -pl.D));
        blackP.push(new THREE.CylinderGeometry(0.2, 0.25, 0.08, 7).translate(pl.x, 0.49, -pl.D));
      } else {
        yellowP.push(new THREE.CylinderGeometry(0.25, 0.27, 1.6, 16).translate(pl.x, 0.8, -pl.D));
        for (const yb of [0.4, 1.1]) blackP.push(new THREE.CylinderGeometry(0.255, 0.265, 0.22, 16).translate(pl.x, yb, -pl.D));
        blackP.push(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 16).translate(pl.x, 1.66, -pl.D));
      }
      stoneP.push(new THREE.CylinderGeometry(0.55, 0.6, 0.1, 16).translate(pl.x, 0.05, -pl.D));
    }
    const mk = (arr, mat) => { if (!arr.length) return; const mm = new THREE.Mesh(G(arr), mat); shadowy(mm); world.add(mm); };
    mk(blackP, plainMat(0x141414, 0.6));
    mk(stoneP, stone); mk(steelP, steel); mk(bushP, bush); mk(yellowP, yellow);
    void wood;
  }

  return out;
}
