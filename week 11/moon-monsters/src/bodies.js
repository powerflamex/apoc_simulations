// The crowd while it is pushed down (3x / 16x its weight): the same low-poly people as crowd.js (same sizes and
// colours), but with knees and a waist, so they can drop to their knees, go down on their hands, or lie flat.
// world.js poses a person here while they are down and hides them in crowd.js (and the other way round); at kneel 0,
// bend 0 the figure is crowd.js's standing pose, so the swap doesn't show.
//   pose(i, { x, y, z, yaw, s, pitch (whole body, about the feet: lying), roll, kneel 0..1, bend (waist, rad),
//             armL, armR (crowd.js units: 1 = forward, 1.6 overhead), look, visible })
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const THIGH = 0.45, SHIN = 0.45, TORSO = 0.52;
const M = new THREE.Matrix4(), B = new THREE.Matrix4(), L = new THREE.Matrix4(), R = new THREE.Matrix4();
const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
const tmpC = new THREE.Color();

export function makeBodies(scene, n, mat) {
  const hipsGeo = new THREE.BoxGeometry(0.3, 0.12, 0.19).translate(0, 0.04, 0);
  const torsoGeo = new THREE.BoxGeometry(0.34, TORSO, 0.2).translate(0, TORSO / 2 + 0.01, 0);
  const segGeo = new THREE.BoxGeometry(0.13, THIGH, 0.15).translate(0, -THIGH / 2, 0);
  const armGeo = new THREE.BoxGeometry(0.085, 0.6, 0.1).translate(0, -0.3, 0);
  const headGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6).translate(0, 0.06, 0),
    new THREE.SphereGeometry(0.11, 10, 8).scale(0.92, 1.05, 1).translate(0, 0.2, 0),
  ]);
  const hairGeo = new THREE.SphereGeometry(0.118, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.05).translate(0, 0.215, -0.015);
  const mk = (g) => { const m = new THREE.InstancedMesh(g, mat, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const hips = mk(hipsGeo), torso = mk(torsoGeo), head = mk(headGeo), hair = mk(hairGeo);
  const thigh = [mk(segGeo), mk(segGeo)], shin = [mk(segGeo), mk(segGeo)], arm = [mk(armGeo), mk(armGeo)];
  const all = [hips, torso, head, hair, ...thigh, ...shin, ...arm];
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const rotX = (a) => R.makeRotationX(a);
  // world matrix of a part: base * translate(p) * rotX(rx)
  const put = (mesh, i, base, px, py, pz, rx, rz = 0) => {
    e.set(rx, 0, rz, 'XYZ');
    L.makeRotationFromEuler(e).setPosition(px, py, pz);
    mesh.setMatrixAt(i, M.multiplyMatrices(base, L));
  };
  return {
    meshes: all,
    color(i, shirt, pants, skin, hairC, sleeves = true) {
      torso.setColorAt(i, tmpC.set(shirt)); hips.setColorAt(i, tmpC.set(pants));
      for (const m of [...thigh, ...shin]) m.setColorAt(i, tmpC.set(pants));
      for (const m of arm) m.setColorAt(i, tmpC.set(sleeves ? shirt : skin));
      head.setColorAt(i, tmpC.set(skin)); hair.setColorAt(i, tmpC.set(hairC));
    },
    hide(i) { for (const m of all) m.setMatrixAt(i, hide); },
    pose(i, o) {
      if (o.visible === false || (o.s ?? 1) <= 1e-4) { this.hide(i); return; }
      const s = o.s ?? 1, k = o.kneel || 0, bend = o.bend || 0;
      // legs: the thigh leans forward a little, the shin folds back to lie along the ground
      const a = 0.12 * k, c = k * Math.PI * 0.49;
      const kneeY = -THIGH * Math.cos(a), kneeZ = THIGH * Math.sin(a);
      const footY = kneeY - SHIN * Math.cos(c);
      const pY = Math.max(-footY, -kneeY + 0.075 * Math.sin(c));
      e.set(o.pitch || 0, o.yaw || 0, o.roll || 0, 'YXZ');
      q.setFromEuler(e);
      B.compose(v.set(o.x, o.y || 0, o.z), q, sc.set(s, s, s));
      // the body above the hips, bent at the waist
      const base = B.clone().multiply(new THREE.Matrix4().makeTranslation(0, pY, 0));
      put(hips, i, base, 0, 0, 0, 0);
      for (const [j, sx] of [[0, -0.085], [1, 0.085]]) {
        put(thigh[j], i, base, sx, 0, 0, -a);
        put(shin[j], i, base, sx, kneeY, kneeZ, c);
      }
      const up = base.clone().multiply(rotX(bend));
      put(torso, i, up, 0, 0, 0, 0);
      // head on the shoulders, tipped back to look up
      const sh = up.clone().multiply(new THREE.Matrix4().makeTranslation(0, TORSO, 0));
      const look = -(o.look || 0) * 0.55 - Math.min(bend, 1.2) * 0.45;
      put(head, i, sh, 0, 0, 0, look);
      put(hair, i, sh, 0, 0, 0, look);
      // arms from the shoulders: their angle is measured from straight down in the body's own frame (not the torso's)
      put(arm[0], i, up, -0.215, TORSO - 0.02, 0, -(o.armL || 0) * 1.45 - bend, -0.07);
      put(arm[1], i, up, 0.215, TORSO - 0.02, 0, -(o.armR || 0) * 1.45 - bend, 0.07);
    },
    commit() { for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } },
  };
}
