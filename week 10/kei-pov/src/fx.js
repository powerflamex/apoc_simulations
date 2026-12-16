// Effects, all pure functions of video time: each of CaseOh's shots (a gold burst where the Kei was and ~30 gold coins sprayed
// out; when the Kei was near you a share of them fly straight at the lens), Kreek's window bursting inward, and the last shot:
// you burst into coins (they spray out from the lens).
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { B, SHOT_T, BOOTH, T_SHOT, camPose, mateoX } from './timeline.js';

const GRAV = 6.0;            // (the moon's 1.6 m/s^2 looks like slow motion; a livelier fall reads better)

export function makeFX(scene, keis) {
  const r = rng(77);
  const C = [];
  const hit = new THREE.Vector3();
  // ---- coins from the shots ----
  const PER = 30;
  for (let j = 0; j < SHOT_T.length; j++) {
    keis.shotPos(j, hit);
    const t0 = SHOT_T[j];
    const cp = camPose(t0), cam = new THREE.Vector3(cp.p.x, cp.p.y, cp.p.z);
    const near = hit.distanceTo(cam) < 3.4;
    for (let k = 0; k < PER; k++) {
      const p0 = hit.clone().add(new THREE.Vector3((r() - 0.5) * 0.5, (r() - 0.5) * 0.7, (r() - 0.5) * 0.3));
      let v0;
      if (near && k < 12) {
        // at the lens: aimed at where you will be a moment later (a hand's width either side)
        const tau = 0.2 + r() * 0.16, cq = camPose(t0 + tau);
        const T = new THREE.Vector3(cq.p.x + (r() - 0.5) * 0.24, cq.p.y + (r() - 0.5) * 0.2, cq.p.z);
        v0 = T.sub(p0).divideScalar(tau); v0.y += 0.5 * GRAV * tau;
      } else {
        const th = r() * 6.283, up = 0.5 + r() * 2.6, sp = 0.8 + r() * 2.4;
        v0 = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp * 0.6 - 0.6);
      }
      const a = -0.5 * GRAV, b = v0.y, c = p0.y - 0.008;
      const tl = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
      const land = p0.clone().addScaledVector(v0, tl); land.y = 0.008 + (k % 4) * 0.012 * (r() < 0.5 ? 1 : 0);
      land.x = clamp(land.x, -3.7, 3.7);
      C.push({ t0, p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.15, r() * 6, (r() - 0.5) * 0.15) });
    }
  }
  // ---- the floor near the hatch fills with coins as the run goes on (the Keis he shoots there rain down on it) ----
  const fall = (t0, p0, v0, k, flat) => {
    const a = -0.5 * GRAV, b = v0.y, c = p0.y - 0.008;
    const tl = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    const land = p0.clone().addScaledVector(v0, tl); land.y = 0.008 + (k % 3) * 0.011; land.x = clamp(land.x, -3.6, 3.6);
    C.push({ t0, p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * flat, r() * 6, (r() - 0.5) * flat) });
  };
  for (let k = 0; k < 560; k++) {
    const z = 0.9 - 11.5 * Math.pow(r(), 1.5), x = (r() * 2 - 1) * 2.7;
    fall(B.volley0 + 0.2 + r() * 11.5, new THREE.Vector3(x + (r() - 0.5) * 0.4, 2.0 + r() * 1.6, z + 0.4), new THREE.Vector3((r() - 0.5) * 0.8, 0.2 + r() * 0.8, -0.4 - r() * 0.4), k, 0.2);
  }
  // Mateo's slip: his feet kick the coins up
  for (let k = 0; k < 40; k++) fall(B.stumble + r() * 0.25, new THREE.Vector3(mateoX(B.stumble) + (r() - 0.5) * 0.5, 0.05, -1.45 + r() * 0.3), new THREE.Vector3((r() - 0.5) * 2.2, 1.0 + r() * 2.0, -0.6 - r() * 1.8), k, 0.4);
  // ---- the last shot: you burst into coins, sprayed out from the lens ----
  {
    const cp = camPose(T_SHOT), cam = new THREE.Vector3(cp.p.x, cp.p.y, cp.p.z), F = new THREE.Vector3(cp.d.x, cp.d.y, cp.d.z).normalize();
    const Rt = new THREE.Vector3().crossVectors(F, new THREE.Vector3(0, 1, 0)).normalize(), Up = new THREE.Vector3().crossVectors(Rt, F);
    for (let k = 0; k < 220; k++) {
      const a = r() * 6.283, rad = Math.sqrt(r());
      const p0 = cam.clone().addScaledVector(F, 0.06 + r() * 0.12).addScaledVector(Rt, Math.cos(a) * rad * 0.09).addScaledVector(Up, Math.sin(a) * rad * 0.15);
      const sp = 1.2 + r() * 3.2;
      const v0 = F.clone().multiplyScalar(1.5 + r() * 3.5).addScaledVector(Rt, Math.cos(a) * sp * (0.4 + rad)).addScaledVector(Up, Math.sin(a) * sp * (0.4 + rad) + 0.6);
      C.push({ t0: T_SHOT + 0.01 + r() * 0.06, p0, v0, tl: 3, land: p0, spin: new THREE.Vector3(r() * 25, r() * 25, r() * 25), rest: new THREE.Euler(), last: true });
    }
  }
  const NC = C.length;
  const coinG = new THREE.CylinderGeometry(0.07, 0.07, 0.014, 18);
  const coinM = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.76, 0.3), metalness: 1, roughness: 0.25, emissive: new THREE.Color(0.25, 0.15, 0.03) });
  const coins = new THREE.InstancedMesh(coinG, coinM, NC); coins.frustumCulled = false; scene.add(coins);
  // ---- bursts (a gold flash where each Kei was) ----
  const burstM = new THREE.MeshBasicMaterial({ color: 0xffe090, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const NB = 6;
  const bursts = Array.from({ length: NB }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), burstM.clone()); m.frustumCulled = false; scene.add(m); return m; });
  const shotL = new THREE.PointLight(0xffc060, 0, 12, 1.5); scene.add(shotL);
  const BURSTS = [];      // [t, x, y, z, size]
  for (let j = 0; j < SHOT_T.length; j++) { keis.shotPos(j, hit); BURSTS.push([SHOT_T[j], hit.x, hit.y, hit.z, 1]); }
  BURSTS.sort((a, b) => a[0] - b[0]);
  // ---- the window's glass: in over Kreek ----
  const NS = 110;
  const shardG = new THREE.PlaneGeometry(0.16, 0.12);
  const shardM = new THREE.MeshStandardMaterial({ color: 0xdcecf8, roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const shards = new THREE.InstancedMesh(shardG, shardM, NS); shards.frustumCulled = false; scene.add(shards);
  const S = [];
  for (let i = 0; i < NS; i++) {
    const p0 = new THREE.Vector3(lerp(BOOTH.wx0 + 0.05, BOOTH.wx1 - 0.05, r()), lerp(BOOTH.wy0 + 0.05, BOOTH.wy1 - 0.05, r()), BOOTH.z + 0.02);
    S.push({ p0, v0: new THREE.Vector3((r() - 0.5) * 3, r() * 1.6, 1.5 + r() * 4.5), sp: new THREE.Vector3(r() * 15, r() * 15, r() * 15), s: 0.4 + r() * 1.1 });
  }
  const dm = new THREE.Object3D();

  return {
    frame(v, camPos) {
      for (let i = 0; i < NC; i++) {
        const c = C[i];
        const u = v - c.t0;
        if (u < 0) { dm.position.set(0, -50, 0); dm.scale.setScalar(0.0001); }
        else if (u < c.tl) {
          dm.position.copy(c.p0).addScaledVector(c.v0, u); dm.position.y -= 0.5 * GRAV * u * u * (c.last ? 0.3 : 1);
          dm.rotation.set(c.spin.x * u, c.spin.y * u, c.spin.z * u); dm.scale.setScalar(1);
        } else { dm.position.copy(c.land); dm.rotation.copy(c.rest); dm.scale.setScalar(1); }
        dm.updateMatrix(); coins.setMatrixAt(i, dm.matrix);
      }
      coins.instanceMatrix.needsUpdate = true;
      // the latest bursts
      let n = 0; shotL.intensity = 0;
      for (let k = BURSTS.length - 1; k >= 0 && n < NB; k--) {
        const [t, x, y, z, s] = BURSTS[k]; const u = v - t;
        if (u < 0) continue; if (u > 0.3) break;
        // (a burst right beside you would wash the whole frame out: smaller and fainter up close)
        const near = camPos ? smooth(0.8, 3.2, Math.hypot(x - camPos.x, y - camPos.y, z - camPos.z)) : 1;
        const m = bursts[n++]; m.position.set(x, y, z); m.scale.setScalar((0.35 + u * 3.5 * (0.35 + 0.65 * near)) * s); m.material.opacity = 0.42 * (0.3 + 0.7 * near) * (1 - smooth(0.02, 0.22, u));
        if (n === 1) { shotL.position.set(x, y, z); shotL.intensity = 14 * (0.25 + 0.75 * near) * (1 - smooth(0.0, 0.25, u)); }
      }
      for (let k = n; k < NB; k++) bursts[k].material.opacity = 0;
      // glass
      for (let i = 0; i < NS; i++) {
        const s = S[i], u = v - B.burst;
        if (u < 0 || u > 2.5) { dm.position.set(0, -50, 0); dm.scale.setScalar(0.0001); }
        else {
          dm.position.copy(s.p0).addScaledVector(s.v0, u); dm.position.y = Math.max(0.01, dm.position.y - 0.5 * 9.8 * u * u);
          dm.position.z = Math.min(dm.position.z, BOOTH.back - 0.1);
          const onF = dm.position.y <= 0.011;
          dm.rotation.set(onF ? -Math.PI / 2 : s.sp.x * u, onF ? s.sp.y : s.sp.y * u, onF ? 0 : s.sp.z * u); dm.scale.setScalar(s.s);
        }
        dm.updateMatrix(); shards.setMatrixAt(i, dm.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
    },
  };
}
