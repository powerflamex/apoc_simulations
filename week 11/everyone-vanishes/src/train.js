// The train on the elevated railway: six stainless cars, lit inside and empty, running east on the near track. Its driver's
// dead-man's handle let go at V_EVENT, so the emergency brake came on at once (sim.js trainAt: 1.0 m/s², from 26.5 m/s,
// ~350 m): it comes onto the bridge at ~0:15, sparks under its wheels, and stops at V_TRAIN_STOP right over the avenue.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAIL } from './layout.js';
import { trainAt, TRAIN } from './sim.js';

export function makeTrain(scene, ctx) {
  const G = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
  const L = TRAIN.carL - 0.6, H = 3.7, W = 2.9;
  const body = G([new THREE.BoxGeometry(L, H - 0.5, W).translate(0, 0.55 + (H - 0.5) / 2, 0), new THREE.BoxGeometry(L - 0.4, 0.3, W - 0.3).translate(0, H + 0.2, 0)]);
  const stripe = G([...[-1, 1].map((s) => new THREE.BoxGeometry(L, 0.22, 0.04).translate(0, 1.15, s * (W / 2 + 0.01)))]);
  const wins = G([...[-1, 1].map((s) => new THREE.BoxGeometry(L - 2.2, 1.05, 0.04).translate(0, 2.45, s * (W / 2 + 0.015)))]);
  const under = G([new THREE.BoxGeometry(L - 1, 0.6, W - 0.5).translate(0, 0.45, 0), ...[-1, 1].flatMap((s) => [-1, 1].map((sd) => new THREE.CylinderGeometry(0.45, 0.45, W - 0.4, 12).rotateX(Math.PI / 2).translate(s * (L / 2 - 2.6) + sd * 1.1, 0.45, 0)))]);
  const n = TRAIN.cars;
  const mk = (g, mat) => { const m = new THREE.InstancedMesh(g, mat, n); ctx.shadowy(m); scene.add(m); return m; };
  const bodyM = mk(body, ctx.plainMat(0x1f3c78, 0.35, { metalness: 0.4 }));   // (dark blue: a silver train vanished against the pale evening sky)
  const stripeM = mk(stripe, ctx.plainMat(0xe8c020, 0.5));
  const winM = mk(wins, new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.1, metalness: 0.3, emissive: 0xfff2d8, emissiveIntensity: 1.1 }));
  const underM = mk(under, ctx.plainMat(0x1c1d20, 0.8));
  const m4 = new THREE.Matrix4();
  const z = RAIL.z + RAIL.tracks[1], y = RAIL.y + RAIL.t + 0.15;
  return {
    frame(v, glows) {
      const t = trainAt(v);
      for (let k = 0; k < n; k++) {
        const x = t.x - TRAIN.carL / 2 - k * TRAIN.carL;
        m4.makeTranslation(x, y, z);
        for (const m of [bodyM, stripeM, winM, underM]) m.setMatrixAt(k, m4);
        // sparks off the wheels while it brakes hard
        if (t.sp > 0.4 && Math.abs(x) < 90) for (const s of [-1, 1]) for (let j = 0; j < 6; j++) {
          const age = ((v * 2.3 + j * 0.173 + k * 0.31) % 1) * 0.3;
          const wx = x + s * (L / 2 - 2.6) - age * 6, wy = y + 0.3 - 3 * age * age * 10 + age * 2;
          glows.add(wx, Math.max(y - 1.5, wy), z + (j % 2 ? 1.3 : -1.3), 0.18, 5 * (1 - age / 0.3), 3.2 * (1 - age / 0.3), 1.2);
        }
      }
      // headlights at the front, red at the back
      glows.add(t.x + 0.2, y + 1.2, z - 0.9, 0.7, 4, 3.8, 3.2); glows.add(t.x + 0.2, y + 1.2, z + 0.9, 0.7, 4, 3.8, 3.2);
      const rx = t.x - n * TRAIN.carL - 0.2; glows.add(rx, y + 1.2, z - 0.9, 0.5, 4, 0.2, 0.1); glows.add(rx, y + 1.2, z + 0.9, 0.5, 4, 0.2, 0.1);
      for (const m of [bodyM, stripeM, winM, underM]) m.instanceMatrix.needsUpdate = true;
    },
  };
}
