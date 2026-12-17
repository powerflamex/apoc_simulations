// Effects, all pure functions of video time: each of CaseOh's shots (a bolt from the muzzle, a gold burst where the Kei was,
// ~30 gold coins sprayed out that fall and stay on the floor), the window's glass bursting in (23.6), and flashes.
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { B, SHOTS, BULK } from './timeline.js';

const GRAV = 6.0;            // (the moon's 1.6 m/s^2 looks like slow motion; a livelier fall reads better)
export function makeFX(scene, keis) {
  // ---- coins ----
  const PER = 30, NC = SHOTS.length * PER;
  const coinG = new THREE.CylinderGeometry(0.07, 0.07, 0.014, 18);
  const coinM = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.76, 0.3), metalness: 1, roughness: 0.25 });
  const coins = new THREE.InstancedMesh(coinG, coinM, NC); coins.frustumCulled = false; scene.add(coins);
  const r = rng(77);
  const C = [];
  const hit = new THREE.Vector3();
  for (let j = 0; j < SHOTS.length; j++) {
    keis.shotPos(j, hit);
    for (let k = 0; k < PER; k++) {
      const th = r() * 6.283, up = 0.5 + r() * 2.6, sp = 0.8 + r() * 2.4;
      const p0 = hit.clone().add(new THREE.Vector3((r() - 0.5) * 0.5, (r() - 0.5) * 0.7, (r() - 0.5) * 0.3));
      const v0 = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp * 0.6 + 0.9);
      // when it reaches the floor
      const a = -0.5 * GRAV, b = v0.y, c = p0.y - 0.008;
      const tl = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
      const land = p0.clone().addScaledVector(v0, tl); land.y = 0.008 + (k % 4) * 0.012 * (r() < 0.5 ? 1 : 0);
      land.x = clamp(land.x, -3.7, 3.7);
      C.push({ t0: SHOTS[j], p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.15, r() * 6, (r() - 0.5) * 0.15) });
    }
  }
  // ---- bolts and bursts ----
  const boltM = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8), boltM); bolt.frustumCulled = false; scene.add(bolt);
  const burstM = new THREE.MeshBasicMaterial({ color: 0xffe090, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const burst = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), burstM); scene.add(burst);
  const shotL = new THREE.PointLight(0xffc060, 0, 12, 1.5); scene.add(shotL);
  // ---- the window's glass ----
  const NS = 80;
  const shardG = new THREE.PlaneGeometry(0.16, 0.12);
  const shardM = new THREE.MeshStandardMaterial({ color: 0xcfe4f4, roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const shards = new THREE.InstancedMesh(shardG, shardM, NS); shards.frustumCulled = false; scene.add(shards);
  const S = [];
  for (let i = 0; i < NS; i++) {
    const p0 = new THREE.Vector3(lerp(BULK.x0 + 0.5, BULK.x1 - 0.7, r()), lerp(1.35, 3.0, r()), BULK.z + 0.15);
    S.push({ p0, v0: new THREE.Vector3((r() - 0.5) * 3, r() * 2.0, 2.0 + r() * 4.5), sp: new THREE.Vector3(r() * 15, r() * 15, r() * 15), s: 0.5 + r() * 1.2 });
  }
  const dm = new THREE.Object3D();
  const tmp = new THREE.Vector3();

  return {
    frame(v, crew) {
      // coins
      for (let i = 0; i < NC; i++) {
        const c = C[i];
        const u = v - c.t0;
        if (u < 0) { dm.position.set(0, -50, 0); dm.scale.setScalar(0.0001); }
        else if (u < c.tl) {
          dm.position.copy(c.p0).addScaledVector(c.v0, u); dm.position.y -= 0.5 * GRAV * u * u;
          dm.rotation.set(c.spin.x * u, c.spin.y * u, c.spin.z * u); dm.scale.setScalar(1);
        } else { dm.position.copy(c.land); dm.rotation.copy(c.rest); dm.scale.setScalar(1); }
        dm.updateMatrix(); coins.setMatrixAt(i, dm.matrix);
      }
      coins.instanceMatrix.needsUpdate = true;
      // the latest shot's bolt and burst
      let j = -1; for (let k = 0; k < SHOTS.length; k++) if (v >= SHOTS[k]) j = k;
      boltM.opacity = 0; burstM.opacity = 0; shotL.intensity = 0;
      if (j >= 0) {
        const u = v - SHOTS[j];
        keis.shotPos(j, hit);
        if (u < 0.09) {
          const a = crew.muzzle, d = tmp.copy(hit).sub(a), len = d.length();
          const k = clamp(u / 0.05);
          bolt.position.copy(a).addScaledVector(d, 0.5 * k + 0.05); bolt.scale.set(1.6, len * Math.min(k + 0.15, 1) * 0.6, 1.6);
          bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
          boltM.opacity = 0.95 * (1 - smooth(0.05, 0.09, u));
        }
        if (u < 0.3) {
          burst.position.copy(hit); burst.scale.setScalar(0.4 + u * 6); burstM.opacity = 0.9 * (1 - smooth(0.02, 0.3, u));
          shotL.position.copy(hit); shotL.intensity = 18 * (1 - smooth(0.0, 0.25, u));
        }
      }
      // glass
      for (let i = 0; i < NS; i++) {
        const s = S[i], u = v - B.burst;
        if (u < 0 || u > 2.5) { dm.position.set(0, -50, 0); dm.scale.setScalar(0.0001); }
        else {
          dm.position.copy(s.p0).addScaledVector(s.v0, u); dm.position.y = Math.max(0.01, dm.position.y - 0.5 * 9.8 * u * u);
          const onF = dm.position.y <= 0.011;
          dm.rotation.set(onF ? -Math.PI / 2 : s.sp.x * u, onF ? s.sp.y : s.sp.y * u, onF ? 0 : s.sp.z * u); dm.scale.setScalar(s.s);
        }
        dm.updateMatrix(); shards.setMatrixAt(i, dm.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
    },
  };
}
