// crowd.js with one change (planet-rain only, so the shared crowd.js stays as it is in every project): pose() takes the
// ground height under the person (`ground`) and lifts the whole figure so no part of it (feet, knees, hands, head, hips)
// is ever under it. lowest(i) reports how far the lowest point sits above the ground, for the automatic check.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const HIP = 0.9, SHOULDER = 1.42;
const base = new THREE.Matrix4(), loc = new THREE.Matrix4(), rot = new THREE.Matrix4(), tmp = new THREE.Matrix4();
const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), sc = new THREE.Vector3(), P = new THREE.Vector3();
const tmpC = new THREE.Color();
// points of each part (in the part's own frame) that can touch the ground
const PTS = {
  torso: [[-0.17, HIP + 0.53, -0.1], [0.17, HIP + 0.53, 0.1], [-0.17, HIP - 0.02, 0.1], [0.17, HIP - 0.02, -0.1], [-0.17, HIP + 0.53, 0.1], [0.17, HIP - 0.02, 0.1]],
  head: [[0, SHOULDER + 0.33, 0], [0, SHOULDER + 0.2, 0.11], [0, SHOULDER + 0.2, -0.11], [0.1, SHOULDER + 0.2, 0], [-0.1, SHOULDER + 0.2, 0]],
  leg: [[0, -HIP, 0.08], [0, -HIP, -0.08], [0, -HIP / 2, 0.08]],
  arm: [[0, -0.6, 0.05], [0, -0.6, -0.05], [0, -0.3, 0]],
};

export function makeCrowd(scene, n, mat, { castShadow = true } = {}) {
  const torsoGeo = mergeGeometries([
    new THREE.BoxGeometry(0.34, 0.52, 0.2).translate(0, HIP + 0.27, 0),
    new THREE.BoxGeometry(0.3, 0.12, 0.19).translate(0, HIP + 0.04, 0),
  ]);
  const legGeo = new THREE.BoxGeometry(0.13, HIP, 0.15).translate(0, -HIP / 2, 0);
  const armGeo = new THREE.BoxGeometry(0.085, 0.6, 0.1).translate(0, -0.3, 0);
  const headGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6).translate(0, SHOULDER + 0.06, 0),
    new THREE.SphereGeometry(0.11, 10, 8).scale(0.92, 1.05, 1).translate(0, SHOULDER + 0.2, 0),
  ]);
  const hairGeo = new THREE.SphereGeometry(0.118, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.05).translate(0, SHOULDER + 0.215, -0.015);
  const mk = (g) => { const m = new THREE.InstancedMesh(g, mat, n); m.castShadow = castShadow; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const torso = mk(torsoGeo), head = mk(headGeo), hair = mk(hairGeo);
  const legs = [mk(legGeo), mk(legGeo)], arms = [mk(armGeo), mk(armGeo)];
  const all = [torso, head, hair, ...legs, ...arms];
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const low = new Float32Array(n).fill(1);
  const M = { torso: new THREE.Matrix4(), head: new THREE.Matrix4(), l0: new THREE.Matrix4(), l1: new THREE.Matrix4(), a0: new THREE.Matrix4(), a1: new THREE.Matrix4() };
  const partM = (out, ox, oy, rx, rz = 0) => { e.set(rx, 0, rz, 'XYZ'); loc.makeRotationFromEuler(e).setPosition(ox, oy, 0); return out.multiplyMatrices(base, loc); };
  const minY = (m, pts) => { let y = 1e9; for (const p of pts) { P.set(p[0], p[1], p[2]).applyMatrix4(m); y = Math.min(y, P.y); } return y; };

  return {
    meshes: all,
    color(i, shirt, pants, skin, hairC, sleeves = true) {
      torso.setColorAt(i, tmpC.set(shirt));
      legs.forEach((m) => m.setColorAt(i, tmpC.set(pants)));
      arms.forEach((m) => m.setColorAt(i, tmpC.set(sleeves ? shirt : skin)));
      head.setColorAt(i, tmpC.set(skin));
      hair.setColorAt(i, tmpC.set(hairC));
    },
    pose(i, { x, y, z, yaw = 0, s = 1, walk = 0, stride = 0, sit = 0, pitch = 0, roll = 0, armL = 0, armR = 0, look = 0, visible = true, ground = 0 }) {
      if (!visible || s <= 1e-4) { for (const m of all) m.setMatrixAt(i, hide); low[i] = 1; return; }
      const sw = Math.sin(walk) * 0.42 * stride;
      const bob = Math.abs(Math.cos(walk)) * 0.045 * stride;
      const lean = pitch + 0.08 * Math.max(stride - 1, 0) + 0.06 * sit;
      e.set(lean, yaw, roll, 'YXZ');
      q.setFromEuler(e);
      v.set(x, y + bob - sit * 0.42, z);
      sc.set(s, s, s);
      base.compose(v, q, sc);
      partM(M.torso, 0, 0, 0);
      e.set(-look * 0.55, 0, 0, 'XYZ');
      rot.makeRotationFromEuler(e);
      loc.makeTranslation(0, SHOULDER, 0).multiply(rot).multiply(tmp.makeTranslation(0, -SHOULDER, 0));
      M.head.multiplyMatrices(base, loc);
      const legSit = -1.45 * sit;
      partM(M.l0, -0.085, HIP, sw + legSit);
      partM(M.l1, 0.085, HIP, -sw + legSit);
      const armSw = 0.75 * sw;
      partM(M.a0, -0.215, SHOULDER - 0.02, -armSw - armL * 1.45, -0.07 - 0.15 * Math.max(armL - 1, 0));
      partM(M.a1, 0.215, SHOULDER - 0.02, armSw - armR * 1.45, 0.07 + 0.15 * Math.max(armR - 1, 0));
      // nothing under the ground: lift the whole figure by however far its lowest point is below it
      const lo = Math.min(minY(M.torso, PTS.torso), minY(M.head, PTS.head), minY(M.l0, PTS.leg), minY(M.l1, PTS.leg), minY(M.a0, PTS.arm), minY(M.a1, PTS.arm));
      const lift = Math.max(0, ground + 0.01 - lo);
      if (lift > 0) { tmp.makeTranslation(0, lift, 0); for (const k in M) M[k].premultiply(tmp); }
      low[i] = lo + lift - ground;
      torso.setMatrixAt(i, M.torso); head.setMatrixAt(i, M.head); hair.setMatrixAt(i, M.head);
      legs[0].setMatrixAt(i, M.l0); legs[1].setMatrixAt(i, M.l1); arms[0].setMatrixAt(i, M.a0); arms[1].setMatrixAt(i, M.a1);
    },
    lowest(i) { return low[i]; },
    commit() { for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } },
  };
}
