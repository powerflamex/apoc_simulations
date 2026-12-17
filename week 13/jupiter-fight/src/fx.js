// Effects, all pure functions of (story) time: every burst from plan.js (a gold flash where the Kei was and gold coins sprayed out
// of it that fall and stay on the floor; Mateo's first volley throws them up like a fountain), the flood of coins out of Kreek's
// booth door, the ankle-deep carpet of coins the line walks into, and at the end the coins trembling and sliding away into the
// airlock. The sparks where bolts splash off the giant face are here too.
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { B, BOOTH, AIRLOCK_Z, SHOTS, faceZ } from './timeline.js';
import { plan } from './plan.js';

const GRAV = 6.0;            // (the moon's 1.6 m/s^2 looks like slow motion; a livelier fall reads better)
const NEAR = new Set(['punch', 'ring', 'booth', 'boothBurst', 'guard', 'loit', 'rush']);
const PER = { punch: 30, ring: 26, booth: 22, boothBurst: 26, guard: 30, loit: 24, rush: 30, erupt: 20, eruptDeep: 8, swarm: 11, swarmDeep: 5, wall: 15 };
// the flood out of the booth door: a tongue of coins growing toward you
export const FLOOD = { x: -1.68, z0: BOOTH.z + 0.05 };
export function floodShape(v) {
  const k = smooth(B.kickDoor + 0.02, B.rideEnd - 0.1, v);
  const rz = lerp(0.15, 2.3, k), rx = lerp(0.45, 1.25, k), h = lerp(0.55, 0.3, k) * smooth(B.kickDoor, B.kickDoor + 0.2, v);
  return { x: FLOOD.x + 0.15 * k, z: FLOOD.z0 + rz, rx, rz, h };
}
const floodY = (x, z, v) => { const f = floodShape(v); return f.h * Math.sqrt(Math.max(0, 1 - ((x - f.x) / f.rx) ** 2 - ((z - f.z) / f.rz) ** 2)); };
// the carpet of coins in front of the line (ankle-deep by 31 s); it drains into the airlock at the end
export const CARPET = { z0: -40.6, z1: AIRLOCK_Z - 0.2 };
export const carpetH = (z, v) => 0.13 * smooth(B.lineGo, 30.6, v) * smooth(-40.6, -43.0, z) * (1 - smooth(B.slideC + 0.4, 41.6, v)) * (z > AIRLOCK_Z - 0.2 ? 1 : 0);
// how far the floor's coins have slid toward the airlock
const slideOff = (v) => { const t = Math.max(0, v - B.slideC); return 1.4 * t * t; };

export function makeFX(scene) {
  const P = plan();
  const r = rng(77);
  const C = [];
  for (const q of P.pops) {
    const n = PER[q.kind] || 10;
    const near = NEAR.has(q.kind);
    for (let k = 0; k < n; k++) {
      const th = r() * 6.283;
      const fount = q.fountain;
      const up = fount ? 2.6 + r() * 3.6 : 0.5 + r() * 2.6, sp = fount ? 0.6 + r() * 1.6 : 0.8 + r() * 2.4;
      const p0 = new THREE.Vector3(q.x + (r() - 0.5) * 0.5, q.y + (r() - 0.5) * 0.7, q.z + (r() - 0.5) * 0.3);
      const v0 = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp * 0.6 + (near ? 0.9 : 0.4));
      const a = -0.5 * GRAV, b = v0.y, c = p0.y - 0.008;
      const tl = (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a);
      const land = p0.clone().addScaledVector(v0, tl); land.y = 0.008 + (k % 4) * 0.012 * (r() < 0.5 ? 1 : 0);
      land.x = clamp(land.x, -3.7, 3.7); land.z = Math.max(land.z, AIRLOCK_Z + 0.4);
      C.push({ t0: q.t, p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.15, r() * 6, (r() - 0.5) * 0.15), sl: 0.7 + 0.6 * r(), ph: r() * 6.3 });
    }
  }
  // the flood: coins pouring out of the doorway toward you, onto the growing tongue
  const NJ = 720;
  for (let k = 0; k < NJ; k++) {
    const t0 = B.kickDoor + 0.04 + 1.2 * Math.pow(r(), 1.5);
    // (low and along the floor: a flood he rides on top of, not a fountain round him)
    const p0 = new THREE.Vector3(lerp(BOOTH.dx0 + 0.08, BOOTH.dx1 - 0.08, r()), lerp(0.12, 1.15, Math.pow(r(), 1.6)), BOOTH.z + 0.05);
    const v0 = new THREE.Vector3((r() - 0.5) * 1.8, 0.1 + r() * 0.9, 1.6 + r() * 2.2);
    let tl = 0.02;
    for (; tl < 3; tl += 0.01) { const x = p0.x + v0.x * tl, z = p0.z + v0.z * tl, y = p0.y + v0.y * tl - 0.5 * GRAV * tl * tl; if (y <= Math.max(0.008, floodY(x, z, t0 + tl) * 0.97)) break; }
    const land = p0.clone().addScaledVector(v0, tl); land.y = Math.max(0.008, floodY(land.x, land.z, t0 + tl) * 0.97 + 0.01); land.x = clamp(land.x, -3.7, 3.7);
    C.push({ t0, p0, v0, tl, land, spin: new THREE.Vector3(r() * 20, r() * 20, r() * 20), rest: new THREE.Euler((r() - 0.5) * 0.9, r() * 6, (r() - 0.5) * 0.9), flood: true, sl: 0.7 + 0.6 * r(), ph: r() * 6.3 });
  }
  const NC = C.length;
  const coinG = new THREE.CylinderGeometry(0.07, 0.07, 0.014, 14);
  const coinM = new THREE.MeshStandardMaterial({ color: new THREE.Color(1.0, 0.76, 0.3), metalness: 1, roughness: 0.25 });
  const coins = new THREE.InstancedMesh(coinG, coinM, NC); coins.frustumCulled = false; scene.add(coins);
  // the coin texture for the flood's tongue and the carpet
  const coinTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#7a5a18'; g.fillRect(0, 0, 512, 512);
    const rr = rng(5); for (let i = 0; i < 900; i++) { const x = rr() * 512, y = rr() * 512, s = 10 + rr() * 9, l = 0.55 + rr() * 0.45;
      g.fillStyle = `rgb(${Math.round(250 * l)},${Math.round(196 * l)},${Math.round(80 * l)})`; g.beginPath(); g.ellipse(x, y, s, s * (0.45 + rr() * 0.55), rr() * 3, 0, 6.3); g.fill();
      g.strokeStyle = 'rgba(90,60,10,0.6)'; g.lineWidth = 2; g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
  const tongueTex = coinTex.clone(); tongueTex.repeat.set(2, 3); tongueTex.needsUpdate = true;
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, map: tongueTex, metalness: 0.85, roughness: 0.35 }));
  tongue.receiveShadow = true; scene.add(tongue);
  // the carpet: a sheet of coins over the floor, pushed up by carpetH (with a little lumpiness), its texture sliding at the end
  const carpTex = coinTex.clone(); carpTex.repeat.set(5, 14); carpTex.needsUpdate = true;
  const cg = new THREE.PlaneGeometry(7.7, CARPET.z0 - CARPET.z1, 48, 140); cg.rotateX(-Math.PI / 2); cg.translate(0, 0, (CARPET.z0 + CARPET.z1) / 2);
  const carpM = new THREE.MeshStandardMaterial({ color: 0xffffff, map: carpTex, metalness: 0.85, roughness: 0.35 });
  const cu = { uH: { value: 0 }, uRamp: { value: new THREE.Vector2(-40.6, -43.0) }, uDrain: { value: 0 }, uTrem: { value: 0 }, uT: { value: 0 } };
  carpM.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, cu);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uH; uniform vec2 uRamp; uniform float uTrem; uniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ramp = smoothstep(uRamp.x, uRamp.y, position.z);
        float lump = 0.75 + 0.25 * sin(position.x * 3.1 + position.z * 1.7) * sin(position.z * 2.3 - position.x * 1.3);
        transformed.y += 0.004 + uH * ramp * lump + uTrem * 0.012 * sin(position.x * 23.0 + uT * 61.0) * sin(position.z * 19.0 - uT * 53.0) * ramp;`);
  };
  const carpet = new THREE.Mesh(cg, carpM); carpet.receiveShadow = true; scene.add(carpet);
  // ---- bursts (a gold flash where each Kei was) and sparks (bolts splashing off the giant) ----
  const burstM = new THREE.MeshBasicMaterial({ color: 0xffe090, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const NB = 18;
  const bursts = Array.from({ length: NB }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), burstM.clone()); m.frustumCulled = false; scene.add(m); return m; });
  const shotL = new THREE.PointLight(0xffc060, 0, 12, 1.5); scene.add(shotL);
  const BURSTS = P.pops.map((q) => [q.t, q.x, q.y, q.z, NEAR.has(q.kind) ? 1 : q.kind.endsWith('Deep') ? 0.6 : 0.85]);
  // the sparks on the giant face: where each bolt at it lands (on its front, at that moment)
  for (const S of SHOTS) if (S.kind === 'giant') BURSTS.push([S.t + 0.06, S.want[0] * 0.8, S.want[1] + 0.3, faceZ(S.t + 0.06) + 1.0, -0.45]);
  BURSTS.sort((a, b) => a[0] - b[0]);
  const dm = new THREE.Object3D();

  return {
    tongue, carpet, BURSTS,
    frame(v) {
      const so = slideOff(v);
      const trem = smooth(B.tremble, B.tremble + 0.3, v) * (1 - smooth(B.slideC + 0.6, B.slideC + 1.2, v));
      for (let i = 0; i < NC; i++) {
        const c = C[i];
        const u = v - c.t0;
        if (u < 0) { dm.position.set(0, -50, 0); dm.scale.setScalar(0.0001); }
        else if (u < c.tl) {
          dm.position.copy(c.p0).addScaledVector(c.v0, u); dm.position.y -= 0.5 * GRAV * u * u;
          dm.rotation.set(c.spin.x * u, c.spin.y * u, c.spin.z * u); dm.scale.setScalar(1);
        } else {
          dm.position.copy(c.land); dm.rotation.copy(c.rest); dm.scale.setScalar(1);
          // (coins on the flood sink into it as later ones cover them)
          if (c.flood) { const top = floodY(c.land.x, c.land.z, v); if (top > c.land.y + 0.06) dm.scale.setScalar(0.0001); }
          // on the carpet they ride its top
          const ch = carpetH(c.land.z, v); if (ch > dm.position.y) dm.position.y = ch + 0.008;
          // the end: they tremble, then slide away to the airlock (faster and faster), funnelling into the doorway
          if (trem > 0) { dm.position.y += 0.01 * trem * Math.abs(Math.sin(v * 47 + c.ph)); dm.rotation.x += 0.2 * trem * Math.sin(v * 39 + c.ph); }
          if (so > 0) {
            const z = c.land.z - so * c.sl;
            const toDoor = smooth(AIRLOCK_Z + 9, AIRLOCK_Z + 0.5, z);
            dm.position.z = z; dm.position.x = lerp(c.land.x, c.land.x * 0.35, toDoor);
            dm.rotation.y += so * 0.3 * c.sl;
            if (z < AIRLOCK_Z - 0.3) dm.scale.setScalar(0.0001);
          }
        }
        dm.updateMatrix(); coins.setMatrixAt(i, dm.matrix);
      }
      coins.instanceMatrix.needsUpdate = true;
      // the flood's tongue
      const f = floodShape(v);
      tongue.visible = f.h > 0.01; tongue.scale.set(f.rx, Math.max(f.h, 0.001), f.rz); tongue.position.set(f.x, 0, f.z);
      // the carpet
      const H = carpetH(-50, v);
      carpet.visible = H > 0.004;
      cu.uH.value = H / Math.max(1e-4, smooth(-40.6, -43.0, -50)); cu.uTrem.value = trem; cu.uT.value = v;
      carpTex.offset.y = -so / ((CARPET.z0 - CARPET.z1) / carpTex.repeat.y) * 0.85;
      // the latest bursts
      let n = 0; shotL.intensity = 0;
      for (let k = BURSTS.length - 1; k >= 0 && n < NB; k--) {
        const [t, x, y, z, s] = BURSTS[k]; const uu = v - t;
        if (uu < 0) continue; if (uu > 0.3) { if (t < v - 1.0) break; continue; }
        const m = bursts[n++]; m.position.set(x, y, z);
        const spark = s < 0, sz = Math.abs(s);
        m.material.color.setHex(spark ? 0xfff2d0 : 0xffe090);
        m.scale.setScalar((0.35 + uu * (spark ? 2.0 : 3.5)) * sz); m.material.opacity = (spark ? 0.6 : 0.38) * (1 - smooth(0.02, spark ? 0.16 : 0.22, uu));
        if (n === 1) { shotL.position.set(x, y, z); shotL.intensity = 12 * (1 - smooth(0.0, 0.25, uu)); }
      }
      for (let k = n; k < NB; k++) bursts[k].material.opacity = 0;
    },
  };
}
