// The bay at the end of the avenue: yachts and fishing boats moored out in the bay (200-700 m from you, where you can see the
// water over the brow of the street), a fishing trawler further out and a container ship near the horizon. The water runs out
// from under them toward Mars (ground.js: uLevel, uTilt): the boats swing stern-out on their moorings, are dragged seaward by
// the outflow while they still float, then settle on the mud and keel over. The pieces of Phobos and, at the end, the fire,
// take them (main.js hides the ones a hit or the wall has passed).
import * as THREE from 'three';
import { SEA_Y, QUAY, CAM0, PIER } from './layout.js';
import { rng, smooth, clamp, lerp } from './util.js';

// the seabed (the same big shape as ground.js's bedBase, without its fine relief)
export const bedY = (x, z) => {
  const d = Math.max(-z + QUAY, 0);
  return Math.max(SEA_Y - 2.0 - 0.012 * Math.min(d, 300) - 0.02 * Math.max(d - 300, 0) - 3.0 * Math.sin(x * 0.004 + 1.0) * smooth(100, 600, d), -125) - d * d / 12742000;
};
// the water's surface over a point z (the same as ground.js's waterAt): null where the edge has run out past it
export const waterY = (z, level, tilt, shore = 0, wall = 0) => {
  const d = Math.max(-z + QUAY, 0);
  if (shore > 0 && d < shore - 2) return null;
  return level + tilt * Math.max(d - shore, 0) + wall * smooth(shore + 1500, shore + 4500, d) - d * d / 12742000;
};

export function makeHarbour(scene, ctx) {
  // ---- the pier: a timber deck on piles, rails and lamp posts, from the quay 340 m out into the bay ----
  {
    const { plainMat } = ctx;
    const pier = new THREE.Group();
    const deckY = SEA_Y + 3.2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(PIER.w, 0.5, PIER.len), plainMat(0x8a6a4a, 0.85));
    deck.position.set(PIER.x, deckY, PIER.z0 - PIER.len / 2);
    pier.add(deck);
    const nP = Math.floor(PIER.len / 9);
    const piles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.3, 60, 6).translate(0, -30, 0), plainMat(0x4a3a2c, 0.9), nP * 2);
    const lamps = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.09, 5, 5).translate(0, 2.5, 0), plainMat(0x2a2a2e, 0.5), Math.floor(PIER.len / 30) * 2);
    const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 1.0, PIER.len), plainMat(0xd8d0c0, 0.6), 2);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < nP; i++) for (const sd of [-1, 1]) piles.setMatrixAt(i * 2 + (sd > 0 ? 1 : 0), m4.makeTranslation(PIER.x + sd * (PIER.w / 2 - 0.3), deckY, PIER.z0 - 4 - i * 9));
    let li = 0;
    for (let z = 15; z < PIER.len; z += 30) for (const sd of [-1, 1]) lamps.setMatrixAt(li++, m4.makeTranslation(PIER.x + sd * (PIER.w / 2 - 0.2), deckY + 0.25, PIER.z0 - z));
    lamps.count = li;
    for (const sd of [-1, 1]) rails.setMatrixAt(sd > 0 ? 1 : 0, m4.makeTranslation(PIER.x + sd * (PIER.w / 2 - 0.06), deckY + 0.75, PIER.z0 - PIER.len / 2));
    for (const m of [piles, lamps, rails]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; pier.add(m); }
    deck.castShadow = deck.receiveShadow = true;
    scene.add(pier);
  }
  const { plainMat } = ctx;
  const R = rng(2025);
  const group = new THREE.Group();
  scene.add(group);
  const COL = [0xf6f4ee, 0xf6f4ee, 0x2f6fd0, 0xd8342c, 0xf6f4ee, 0x1d2a44, 0xe8c030, 0x2e9a5a];
  const BOATS = [];
  const mk = (L, col, sail, kind) => {
    const g = new THREE.Group();
    // hull: a box with a pointed bow, white topsides, dark bottom paint
    const hullG = new THREE.BoxGeometry(L * 0.32, L * 0.15, L * 0.8);
    const hull = new THREE.Mesh(hullG, plainMat(col, 0.55));
    const bow = new THREE.Mesh(new THREE.ConeGeometry(L * 0.226, L * 0.22, 4, 1).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.47, 1), plainMat(col, 0.55));
    bow.position.set(0, 0, -L * 0.51);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(L * 0.3, L * 0.07, L * 0.78), plainMat(kind === 2 ? 0x6a2a22 : 0x2a2f3a, 0.7));
    keel.position.y = -L * 0.1;
    g.add(hull, bow, keel);
    if (kind === 2) {
      // a fishing boat: a tall wheelhouse aft, a mast with a boom
      const wh = new THREE.Mesh(new THREE.BoxGeometry(L * 0.24, L * 0.16, L * 0.22), plainMat(0xf2efe8, 0.7));
      wh.position.set(0, L * 0.15, L * 0.2);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, L * 0.55, 5), plainMat(0xd8d4cc, 0.6));
      m.position.set(0, L * 0.3, -L * 0.15);
      g.add(wh, m);
    } else {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(L * 0.22, L * 0.1, L * 0.3), plainMat(0xe8e4da, 0.6));
      cab.position.set(0, L * 0.12, sail ? 0.0 : L * 0.05);
      g.add(cab);
      if (sail) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, L * 1.25, 5), plainMat(0xdedede, 0.5));
        mast.position.set(0, L * 0.68, -L * 0.08);
        g.add(mast);
      }
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    return g;
  };
  // moorings in rows out in the bay (they all point their bows at the wind off the sea, toward -z, before it starts)
  // boats moored along the pier, then out in the bay
  for (let i = 0; i < 12; i++) {
    const d = 25 + i * 26 + R() * 6, sd = i % 2 ? 1 : -1;
    const kind = R() < 0.25 ? 2 : R() < 0.6 ? 1 : 0;
    const L = kind === 2 ? 13 + R() * 6 : 8 + R() * 6;
    const g = mk(L, COL[Math.floor(R() * COL.length)], kind === 1, kind);
    g.rotation.order = 'YXZ';
    group.add(g);
    BOATS.push({ g, x: PIER.x + sd * (PIER.w / 2 + L * 0.2 + 1.2), z: QUAY - d, L, yaw0: (R() - 0.5) * 0.1, roll: sd * (0.35 + 0.4 * R()), drift: 4 + R() * 10, ph: R() * 10, kind });
  }
  for (let i = 0; i < 34; i++) {
    const d = 200 + Math.pow(R(), 0.8) * 520;
    const z = QUAY - d, x = (R() - 0.5) * (80 + d * 0.55);
    if (Math.abs(x - CAM0.x) < 6 && d < 260) continue;
    const kind = R() < 0.25 ? 2 : R() < 0.55 ? 1 : 0;
    const L = kind === 2 ? 14 + R() * 8 : 7 + R() * 7;
    const g = mk(L, COL[Math.floor(R() * COL.length)], kind === 1, kind);
    g.rotation.order = 'YXZ';
    group.add(g);
    BOATS.push({ g, x, z, L, yaw0: (R() - 0.5) * 0.5, roll: (R() < 0.5 ? -1 : 1) * (0.3 + 0.55 * R()), drift: 18 + R() * 60, ph: R() * 10, kind });
  }
  // the trawler and the container ship
  const ship = new THREE.Group();
  {
    const L = 220;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(32, 18, L), plainMat(0x1f3a5a, 0.6));
    hull.position.y = 4;
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(31.5, 6, L - 4), plainMat(0x7a2a20, 0.7));
    bottom.position.y = -6;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(30, 22, 14), plainMat(0xf2efe8, 0.6));
    bridge.position.set(0, 24, L * 0.38);
    ship.add(hull, bottom, bridge);
    const CC = [0xc23a2a, 0x2a6ab0, 0xe8a030, 0x3a8a4a, 0xd8d4cc, 0x8a3a6a];
    for (let k = 0; k < 26; k++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(28, 2.6 * (1 + Math.floor(R() * 4)), 12), plainMat(CC[Math.floor(R() * CC.length)], 0.7));
      c.position.set(0, 13 + c.geometry.parameters.height / 2, -L * 0.42 + k * 6.6);
      ship.add(c);
    }
    ship.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
  }
  ship.rotation.order = 'YXZ';
  scene.add(ship);
  const SHIP = { x: 420, z: QUAY - 2300, yaw: 0.9 };
  const trawler = mk(30, 0xc8402a, false, 2);
  trawler.rotation.order = 'YXZ';
  scene.add(trawler);
  const TRAW = { x: -160, z: QUAY - 980, yaw: -0.4, L: 30 };

  const place = (g, x, z, L, level, tilt, yaw, roll, v, ph, shore, wall = 0) => {
    const w0 = waterY(z, level, tilt, shore, wall), b = bedY(x, z);
    const w = w0 === null ? b - 10 : w0;
    const draft = L * 0.08;
    const afloat = w - b > draft;
    let y, r = 0, p = 0;
    if (afloat) { y = w + L * 0.02 + 0.08 * L * Math.sin(v * 1.3 + ph) * 0.02; r = 0.03 * Math.sin(v * 1.1 + ph); p = 0.02 * Math.sin(v * 0.9 + ph * 2); }
    else {
      // aground: it settles on its keel, then over on its side as the water drains from round it
      y = b + L * 0.05;
      r = roll * smooth(0, 1, clamp((draft - (w - b)) / (L * 0.12)));
    }
    g.position.set(x, y, z);
    g.rotation.set(p, yaw, r);
    return afloat;
  };
  // ships far out, carried up the face of the heaped sea (container ships and a tanker)
  const FAR = [[-900, 6800, 0.6], [1600, 9200, -0.5], [-2800, 12800, 0.9], [3600, 16500, 0.2]].map(([x, d, yaw], i) => {
    const g = ship.clone(); g.rotation.order = 'YXZ'; g.scale.setScalar(i === 3 ? 1.4 : 1); scene.add(g);
    return { g, x, z: QUAY - d, yaw };
  });
  return {
    BOATS, ship,
    frame(v, s, level, tilt, gone, shore, wall = 0, ceilAt = null) {
      for (const f of FAR) {
        const y = waterY(f.z, level, tilt, shore, wall);
        const y2 = waterY(f.z - 60, level, tilt, shore, wall), y1 = waterY(f.z + 60, level, tilt, shore, wall);
        f.g.visible = y !== null;
        if (y === null) continue;
        let yy = y + 4;
        if (ceilAt) yy = Math.min(yy, ceilAt(f.x, f.z) - 30);
        f.g.position.set(f.x, yy, f.z);
        f.g.rotation.set(-Math.atan((y2 - y1) / 120), f.yaw, 0.05 * Math.sin(v * 0.7 + f.x));
      }
      // the outflow: how far the water has carried each boat out to sea (only while it floats)
      const out = smooth(1.0, 6.0, v);
      for (const b of BOATS) {
        if (gone(b.x, b.z, v)) { b.g.visible = false; continue; }
        b.g.visible = true;
        const zz = b.z - b.drift * out * (1 - 0.5 * smooth(200, 600, -b.z + QUAY));
        const swing = smooth(0.4, 1.6, v);
        place(b.g, b.x + 6 * out * Math.sin(b.ph), zz, b.L, level, tilt, b.yaw0 * (1 - swing) + Math.PI * 0.08 * Math.sin(b.ph) * swing, b.roll, v, b.ph, shore, wall);
      }
      ship.visible = !gone(SHIP.x, SHIP.z, v);
      place(ship, SHIP.x, SHIP.z, 220, level, tilt, SHIP.yaw, 0.18, v, 1.3, shore);
      ship.position.y = Math.max(ship.position.y, bedY(SHIP.x, SHIP.z) + 4);
      trawler.visible = !gone(TRAW.x, TRAW.z, v);
      place(trawler, TRAW.x, TRAW.z - 40 * smooth(0.6, 4.0, v), TRAW.L, level, tilt, TRAW.yaw, -0.5, v, 4.2, shore);
    },
  };
}
