// Effects, all pure functions of video time: each of CaseOh's shots (a gold burst where the Kei was and ~30 gold coins
// sprayed out that fall and stay on the floor), the jackpot at Kreek's booth (the window's glass bursts out, the Keis inside
// pop one after another and ~900 coins pour out of the window onto a growing gold heap), and the flashes.
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { B, SHOTS, BOOTH } from './timeline.js';

const GRAV = 6.0;            // (the moon's 1.6 m/s^2 looks like slow motion; a livelier fall reads better)
export const HEAP = { x: -2.4, z: -26.25, rx: 1.6, rz: 1.95 };
export const heapH = (v) => 0.88 * smooth(B.burst + 0.05, B.burst + 1.1, v);
const heapY = (x, z, v) => heapH(v) * Math.sqrt(Math.max(0, 1 - ((x - HEAP.x) / HEAP.rx) ** 2 - ((z - HEAP.z) / HEAP.rz) ** 2));

export function makeFX(scene, keis) {
  const r = rng(77);
  const C = [];
  const hit = new THREE.Vector3();
  // ---- coins from the shots ----
  const PER = 30;
  for (let j = 0; j < SHOTS.length; j++) {
    if (SHOTS[j].kind === 'window') continue;
    keis.shotPos(j, hit);
    for (let k = 0; k < PER; k++) {
      const th = r() * 6.283, up = 0.5 + r() * 2.6, sp = 0.8 + r() * 2.4;
      const p0 = hit.clone().add(new THREE.Vector3((r() - 0.5) * 0.5, (r() - 0.5) * 0.7, (r() - 0.5) * 0.3));
      const v0 = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp * 0.6 + 0.9);
      const a = -0.5 * GRAV, b = v0.y, c = p0.y - 0.008;
      const tl = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
      const land = p0.clone().addScaledVector(v0, tl); land.y = 0.008 + (k % 4) * 0.012 * (r() < 0.5 ? 1 : 0);
      land.x = clamp(land.x, -3.7, 3.7);
      C.push({ t0: SHOTS[j].t, p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.15, r() * 6, (r() - 0.5) * 0.15) });
    }
  }
  // ---- the jackpot: coins pour out of the booth's window in an arc onto the heap ----
  const NJ = 900;
  for (let k = 0; k < NJ; k++) {
    const t0 = B.burst + 0.03 + 1.15 * Math.pow(r(), 1.6);
    const p0 = new THREE.Vector3(lerp(BOOTH.wx0 + 0.15, BOOTH.wx1 - 0.15, r()), lerp(BOOTH.wy0 + 0.1, BOOTH.wy1 - 0.25, Math.pow(r(), 1.3)), BOOTH.z + 0.05);
    const v0 = new THREE.Vector3((r() - 0.5) * 1.6, 0.3 + r() * 1.8, 1.6 + r() * 2.4);
    // where it lands: on the heap as it is by then (step along the arc)
    let tl = 0.02, y = p0.y;
    for (; tl < 3; tl += 0.01) { const x = p0.x + v0.x * tl, z = p0.z + v0.z * tl; y = p0.y + v0.y * tl - 0.5 * GRAV * tl * tl; if (y <= Math.max(0.008, heapY(x, z, t0 + tl) * 0.97)) break; }
    const land = p0.clone().addScaledVector(v0, tl); land.y = Math.max(0.008, heapY(land.x, land.z, t0 + tl) * 0.97 + 0.01); land.x = clamp(land.x, -3.7, 3.7);
    C.push({ t0, p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.9), heap: true });
  }
  const NC = C.length;
  const coinG = new THREE.CylinderGeometry(0.07, 0.07, 0.014, 18);
  const coinM = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.76, 0.3), metalness: 1, roughness: 0.25 });
  const coins = new THREE.InstancedMesh(coinG, coinM, NC); coins.frustumCulled = false; scene.add(coins);
  // the heap's body: a mound of coins (texture) that grows under the falling ones, rising with the late landings
  const heapTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#7a5a18'; g.fillRect(0, 0, 512, 512);
    const rr = rng(5); for (let i = 0; i < 900; i++) { const x = rr() * 512, y = rr() * 512, s = 10 + rr() * 9, l = 0.55 + rr() * 0.45;
      g.fillStyle = `rgb(${Math.round(250 * l)},${Math.round(196 * l)},${Math.round(80 * l)})`; g.beginPath(); g.ellipse(x, y, s, s * (0.45 + rr() * 0.55), rr() * 3, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(90,60,10,0.6)'; g.lineWidth = 2; g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); return t; })();
  const heap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, map: heapTex, metalness: 0.85, roughness: 0.35 }));
  heap.position.set(HEAP.x, 0, HEAP.z); heap.receiveShadow = true; scene.add(heap);
  // ---- bursts (a gold flash where each Kei was) ----
  const burstM = new THREE.MeshBasicMaterial({ color: 0xffe090, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const NB = 6;
  const bursts = Array.from({ length: NB }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), burstM.clone()); m.frustumCulled = false; scene.add(m); return m; });
  const shotL = new THREE.PointLight(0xffc060, 0, 12, 1.5); scene.add(shotL);
  const BURSTS = [];      // [t, x, y, z, size]
  for (let j = 0; j < SHOTS.length; j++) { if (SHOTS[j].kind === 'window') continue; keis.shotPos(j, hit); BURSTS.push([SHOTS[j].t, hit.x, hit.y, hit.z, 1]); }
  for (const b of keis.booth) BURSTS.push([b.pop, b.x, b.y, b.z, 0.9]);
  BURSTS.sort((a, b) => a[0] - b[0]);
  // ---- the window's glass: out toward you ----
  const NS = 90;
  const shardG = new THREE.PlaneGeometry(0.16, 0.12);
  const shardM = new THREE.MeshStandardMaterial({ color: 0xdcecf8, roughness: 0.05, metalness: 0.8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const shards = new THREE.InstancedMesh(shardG, shardM, NS); shards.frustumCulled = false; scene.add(shards);
  const S = [];
  for (let i = 0; i < NS; i++) {
    const p0 = new THREE.Vector3(lerp(BOOTH.wx0 + 0.05, BOOTH.wx1 - 0.05, r()), lerp(BOOTH.wy0 + 0.05, BOOTH.wy1 - 0.05, r()), BOOTH.z + 0.13);
    S.push({ p0, v0: new THREE.Vector3((r() - 0.5) * 3, r() * 2.0, 2.5 + r() * 5.0), sp: new THREE.Vector3(r() * 15, r() * 15, r() * 15), s: 0.5 + r() * 1.2 });
  }
  const dm = new THREE.Object3D();

  return {
    heap,
    frame(v) {
      for (let i = 0; i < NC; i++) {
        const c = C[i];
        const u = v - c.t0;
        if (u < 0) { dm.position.set(0, -50, 0); dm.scale.setScalar(0.0001); }
        else if (u < c.tl) {
          dm.position.copy(c.p0).addScaledVector(c.v0, u); dm.position.y -= 0.5 * GRAV * u * u;
          dm.rotation.set(c.spin.x * u, c.spin.y * u, c.spin.z * u); dm.scale.setScalar(1);
        } else {
          dm.position.copy(c.land); dm.rotation.copy(c.rest); dm.scale.setScalar(1);
          // (coins on the heap sink into it as later ones cover them)
          if (c.heap) { const top = heapY(c.land.x, c.land.z, v); if (top > c.land.y + 0.06) dm.scale.setScalar(0.0001); }
        }
        dm.updateMatrix(); coins.setMatrixAt(i, dm.matrix);
      }
      coins.instanceMatrix.needsUpdate = true;
      const H = heapH(v);
      heap.visible = H > 0.01; heap.scale.set(HEAP.rx, Math.max(H, 0.001), HEAP.rz);
      // the latest bursts
      let n = 0; shotL.intensity = 0;
      for (let k = BURSTS.length - 1; k >= 0 && n < NB; k--) {
        const [t, x, y, z, s] = BURSTS[k]; const u = v - t;
        if (u < 0) continue; if (u > 0.3) break;
        const m = bursts[n++]; m.position.set(x, y, z); m.scale.setScalar((0.35 + u * 3.5) * s); m.material.opacity = 0.38 * (1 - smooth(0.02, 0.22, u));
        if (n === 1) { shotL.position.set(x, y, z); shotL.intensity = 12 * (1 - smooth(0.0, 0.25, u)); }
      }
      for (let k = n; k < NB; k++) bursts[k].material.opacity = 0;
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
