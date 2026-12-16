// What the crowd leaves behind when it runs: bags, phones, caps, a bottle, a shoe. Each one is let go of as its owner turns to
// run (it is seen falling from hand height), lies where it fell, and goes into the gap with the slab it lies on.
import * as THREE from 'three';
import { PEOPLE } from './people.js';
import { groundY } from './layout.js';
import { rng, clamp } from './util.js';

export function makeDrops(scene, ground) {
  const R = rng(8080);
  const KINDS = [
    { s: [0.34, 0.26, 0.14], cols: [0x8a3a2a, 0x24384a, 0x1d1d22, 0xc8a060, 0x2a6a4a, 0xd05030] },   // a bag
    { s: [0.08, 0.012, 0.16], cols: [0x101014, 0x202028] },                                            // a phone
    { s: [0.2, 0.09, 0.24], cols: [0xd8452a, 0x3a5aa8, 0xf0f0ea, 0x1d1d22] },                          // a cap
    { s: [0.075, 0.24, 0.075], cols: [0x7fc4e0, 0x58b070] },                                           // a bottle
    { s: [0.1, 0.09, 0.27], cols: [0xf3f1ec, 0x1d1d22, 0xc8261e] },                                    // a shoe
  ];
  const items = [];
  for (const p of PEOPLE) {
    if (p.dropped || p.street || !p.moves.length) continue;
    if (R() > 0.62) { R(); R(); R(); R(); continue; }
    const k = KINDS[Math.floor(R() * KINDS.length)];
    const x = p.x + (R() - 0.5) * 0.7, z = p.z + (R() - 0.5) * 0.7;
    items.push({ x, z, t: p.moves[p.moves.length - 1].t + 0.1 + R() * 0.25, k, col: k.cols[Math.floor(R() * k.cols.length)], yaw: R() * 6.28, sl: ground.slabAt(x, z), seed: R(), lie: k === KINDS[3] });
  }
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), items.length);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  const c = new THREE.Color();
  items.forEach((it, i) => mesh.setColorAt(i, c.set(it.col)));
  scene.add(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    count: items.length,
    frame(av) {
      items.forEach((it, i) => {
        const u = av - it.t;
        if (u < 0 || it.sl.gone) { mesh.setMatrixAt(i, hide); return; }
        const fall = clamp(u / 0.38), h = 1.0 * (1 - fall * fall);
        const gy = groundY(it.z), half = (it.lie ? it.k.s[2] : it.k.s[1]) / 2;
        p.set(it.x, gy + half + h, it.z);
        q.setFromEuler(e.set((it.lie ? Math.PI / 2 : 0) + (1 - fall) * 3 * (it.seed - 0.3), it.yaw + (1 - fall) * 2, (1 - fall) * 2 * (it.seed - 0.6)));
        m4.compose(p, q, sc.set(...it.k.s));
        if (it.sl.moving) m4.premultiply(it.sl.M);
        mesh.setMatrixAt(i, m4);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
