// Drawing the vehicles from the simulation (sim.js): the cars (instanced, cars.js), the city bus (lit inside, empty), the fuel
// tanker (cab and a polished tank). Headlights and tail lights stay on (nobody turns them off), hazard-free. Steam rises from
// every crumpled front; sparks and glass burst where things hit hard; the bus's shop front breaks in a shower of glass and dust.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFleet } from './cars.js';
import { BODIES, CRASHES, bodyAt, BUS_HIT } from './sim.js';
import { V_BUS, V_EVENT, V_TANKER, V_BLAST, SLAMS } from './timeline.js';
import { rng, smooth, clamp } from './util.js';

const G = (geos) => mergeGeometries(geos.map((g) => (g.index ? g.toNonIndexed() : g)));
const cylZ = (r, l, x, y, z, s = 12) => new THREE.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2).translate(x, y, z);
const cylX = (r, l, x, y, z, s = 12) => new THREE.CylinderGeometry(r, r, l, s).rotateZ(Math.PI / 2).translate(x, y, z);

function makeBus(ctx) {
  // front = -z; 12.2 m long, 2.55 wide, 3.2 tall
  const g = new THREE.Group();
  const paint = ctx.plainMat(0x2a6ac8, 0.45, { metalness: 0.2 });
  const white = ctx.plainMat(0xeef0f2, 0.5);
  const dark = ctx.plainMat(0x16181c, 0.6);
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.08, metalness: 0.5, emissive: 0xfff0d0, emissiveIntensity: 0.55 });
  g.add(new THREE.Mesh(G([new THREE.BoxGeometry(2.55, 1.2, 12.2).translate(0, 0.95, 0)]), paint));
  g.add(new THREE.Mesh(G([new THREE.BoxGeometry(2.5, 0.35, 12.0).translate(0, 3.05, 0)]), white));
  g.add(new THREE.Mesh(G([new THREE.BoxGeometry(2.57, 1.3, 11.6).translate(0, 2.2, 0.15), new THREE.BoxGeometry(2.4, 1.8, 0.06).translate(0, 2.0, -6.1)]), glass));
  g.add(new THREE.Mesh(G([
    ...[[-1, -4.4], [1, -4.4], [-1, 3.6], [1, 3.6]].map(([sx, z]) => cylX(0.5, 0.35, sx * 1.1, 0.5, z)),
    new THREE.BoxGeometry(2.6, 0.3, 0.2).translate(0, 0.45, -6.15), new THREE.BoxGeometry(2.6, 0.3, 0.2).translate(0, 0.45, 6.15),
    new THREE.BoxGeometry(1.6, 0.28, 0.05).translate(0, 2.98, -6.12),                 // the destination sign's box
  ]), dark));
  const sign = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 0.02).translate(0, 2.98, -6.15), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.9, 0.3) }));
  g.add(sign);
  g.traverse((o) => { if (o.isMesh) ctx.shadowy(o); });
  return g;
}
function makeTanker(ctx) {
  // front = -z; 16.2 m: a cab (5.2 m) and a 10.5 m polished tank on its trailer
  const g = new THREE.Group();
  const red = ctx.plainMat(0xb82a22, 0.4, { metalness: 0.25 });
  const steel = ctx.plainMat(0xd6d8da, 0.18, { metalness: 0.85 });
  const dark = ctx.plainMat(0x18191b, 0.7);
  const glass = ctx.plainMat(0x0e141c, 0.1, { metalness: 0.5 });
  g.add(new THREE.Mesh(G([new THREE.BoxGeometry(2.45, 2.0, 2.2).translate(0, 2.3, -6.9), new THREE.BoxGeometry(2.3, 1.15, 1.6).translate(0, 1.6, -8.7)]), red));
  g.add(new THREE.Mesh(G([new THREE.BoxGeometry(2.2, 0.95, 0.06).translate(0, 2.75, -8.02)]), glass));
  const tank = new THREE.CylinderGeometry(1.25, 1.25, 10.6, 24).rotateX(Math.PI / 2).scale(1, 0.85, 1).translate(0, 2.35, 1.95);
  const ends = [-1, 1].map((s) => new THREE.SphereGeometry(1.25, 20, 10).scale(1, 0.85, 0.25).translate(0, 2.35, 1.95 + s * 5.3));
  const tankMesh = new THREE.Mesh(G([tank, ...ends]), steel);
  g.add(tankMesh); g.userData.tank = tankMesh;
  g.add(new THREE.Mesh(G([
    new THREE.BoxGeometry(1.5, 1.0, 0.08).translate(0, 1.65, -9.52), new THREE.BoxGeometry(2.55, 0.35, 0.3).translate(0, 0.75, -9.55),
    new THREE.BoxGeometry(1.0, 0.25, 15.6).translate(0, 0.95, -0.2),
    ...[[-1, -8.5], [1, -8.5], [-1, -5.8], [1, -5.8], [-1, 4.8], [1, 4.8], [-1, 6.1], [1, 6.1]].map(([sx, z]) => cylX(0.5, 0.35, sx * 1.05, 0.5, z)),
    new THREE.BoxGeometry(0.06, 0.3, 10.0).translate(1.28, 3.25, 1.95), new THREE.BoxGeometry(0.06, 0.3, 10.0).translate(-1.28, 3.25, 1.95),
  ]), dark));
  // the hazmat diamond
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateZ(Math.PI / 4).translate(0, 2.3, 7.3), new THREE.MeshStandardMaterial({ color: 0xd83020, roughness: 0.6, side: THREE.DoubleSide })));
  g.traverse((o) => { if (o.isMesh) ctx.shadowy(o); });
  return g;
}

export function makeTraffic(scene, ctx) {
  const cars = BODIES.filter((b) => b.kind === 'car');
  const fleet = makeFleet(scene, cars.length, ctx);
  cars.forEach((b, k) => { b.fi = k; fleet.color(k, b.col, b.mesh); });
  const busB = BODIES.find((b) => b.kind === 'bus'), tankB = BODIES.find((b) => b.kind === 'tanker');
  const bus = makeBus(ctx), tank = makeTanker(ctx);
  scene.add(bus, tank);
  // the shop front the bus goes into: shards of glass and the broken frame (instanced little planes)
  const SH = 260, shards = [], R = rng(55);
  // (the cafe's front faces you: the glass bursts in with the bus, and sprays back out over the plaza)
  for (let i = 0; i < SH; i++) { const out = R() < 0.45; shards.push({ x: BUS_HIT.x + (R() - 0.5) * 6.5, y: 0.3 + R() * 3.6, z: BUS_HIT.z + 0.1, vx: (R() - 0.5) * 7, vy: R() * 3.5, vz: out ? 1.5 + R() * 4.5 : -(1 + R() * 5), s: 0.1 + R() * 0.28, sp: R() * 9 }); }
  const shardMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xcfe4ee, roughness: 0.05, metalness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }), SH);
  shardMesh.frustumCulled = false;
  scene.add(shardMesh);
  // glass from the tanker's hit and from each slam: where the crash list puts them, thrown the way the hit went
  const NB = 70, BURSTS = [];
  {
    const tk = CRASHES.find((c) => Math.abs(c.t - V_TANKER) < 0.01 && c.b === -3);
    if (tk) BURSTS.push({ t: V_TANKER, x: tk.x, z: tk.z, dz: 1 });
    for (const c of CRASHES) if (c.slam) BURSTS.push({ t: c.t, x: c.x, z: c.z + 2, dz: 1 });
    for (const B of BURSTS) B.items = Array.from({ length: NB }, () => ({ y: 0.6 + R() * 0.8, vx: (R() - 0.5) * 4, vy: 0.5 + R() * 2.5, vz: B.dz * (0.5 + R() * 4), s: 0.05 + R() * 0.12, sp: R() * 9 }));
  }
  const burstMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shardMesh.material, Math.max(1, BURSTS.length * NB));
  burstMesh.frustumCulled = false; scene.add(burstMesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const at = {};
  const wreckOf = new Map();
  for (const c of CRASHES) for (const id of [c.a, c.b]) if (id >= 0 && !wreckOf.has(id) && c.rel > 3.0) wreckOf.set(id, c.t);
  const place = (b, v) => {
    bodyAt(b, v, at);
    const rx = -0.006 * Math.sin(v * 13 + b.ph) * clamp(at.sp / 8);
    e.set(at.pitch + rx, at.yaw, at.roll);
    q.setFromEuler(e);
    return m4.compose(p.set(at.x, at.y, at.z), q, one);
  };
  return {
    frame(v, s, glows, smoke) {
      for (const b of cars) {
        place(b, v);
        if (Math.abs(at.x) > 260 || at.z > 120) { fleet.set(b.fi, zero, false); continue; }
        // (the jam's inner lane has ploughed through the crossing's wrecks: its front cars' lights are smashed from ~0:12)
        const smashed = b.jam && b.jam.lane === 0 && v > 12;
        fleet.set(b.fi, m4, !smashed);
        // lights: headlights and tail lights (nobody to switch them off)
        if (at.y < 0.5 && !smashed) {
          const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw), half = b.L / 2 + 0.05, w = 0.7;
          const br = b.lane === 'nb' || b.lane === 'sb' ? (v < V_EVENT ? 1.5 : 0.5) : 0.45;
          // (the jam's cars end up right behind you: their headlights, smashed or not, would bloom through your outline)
          const hb = b.jam || b.script === 'roller' ? 0.3 : 1;
          for (const sd of [-1, 1]) {
            const ox = -fz * sd * w, oz = fx * sd * w;
            glows.add(at.x + ox - fx * half, 0.74, at.z + oz - fz * half, 0.3, 2.4 * br, 0.1 * br, 0.04 * br);
            glows.add(at.x + ox + fx * half, 0.7, at.z + oz + fz * half, 0.3, 0.8 * hb, 0.76 * hb, 0.65 * hb);      // (headlights at dusk: bright, not a glare)
          }
        }
        // steam from a crumpled front
        const wt = wreckOf.get(b.i);
        if (wt !== undefined && v > wt && smoke && at.y < 0.5) {
          const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw);
          for (let k = 0; k < 4; k++) {
            const T = 2.6, age = ((v - wt) + k * T / 4 + b.ph) % T;
            if (v - wt < age) continue;
            smoke.puff(at.x + fx * (b.L / 2 - 0.4) + 0.2 * age, 1.0 + 0.7 * age, at.z + fz * (b.L / 2 - 0.4), 0.3 + 0.4 * age, 0.3 * (1 - age / T) * (1 - smooth(wt + 6, wt + 16, v)), 0.85, 0, (b.i * 0.13 + k * 0.21) % 1);   // (a radiator's steam: it dies down)
          }
        }
      }
      fleet.commit();
      // the bus
      place(busB, v); bus.matrix.copy(m4); bus.matrixAutoUpdate = false; bus.matrixWorldNeedsUpdate = true;
      bus.position.set(at.x, at.y, at.z); bus.quaternion.copy(q); bus.matrixAutoUpdate = true; bus.updateMatrixWorld();
      {
        const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw);
        if (v < V_BUS + 0.3) for (const sd of [-1, 1]) glows.add(at.x + fx * 6.2 - fz * sd * 0.95, 0.85, at.z + fz * 6.2 + fx * sd * 0.95, 0.5, 2.2, 2.0, 1.7);
      }
      // the tanker
      place(tankB, v); tank.position.set(at.x, at.y, at.z); tank.quaternion.copy(q); tank.updateMatrixWorld();
      // after it blows: the tank is gone, the cab and chassis left burnt black
      if (v > V_BLAST && !tank.userData.burnt) { tank.userData.burnt = true; tank.userData.tank.visible = false; tank.traverse((o) => { if (o.isMesh && o.material.color) { o.userData.c0 = o.material.color.clone(); o.material = o.material.clone(); o.material.color.setRGB(0.05, 0.045, 0.04); } }); }
      if (v <= V_BLAST && tank.userData.burnt) { tank.userData.burnt = false; tank.userData.tank.visible = true; tank.traverse((o) => { if (o.isMesh && o.userData.c0) o.material.color.copy(o.userData.c0); }); }
      {
        const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw);
        for (const sd of [-1, 1]) glows.add(at.x + fx * 9.65 - fz * sd * 0.9, 1.0, at.z + fz * 9.65 + fx * sd * 0.9, 0.5, 2.2, 2.0, 1.7);
      }
      // the shop front's glass
      const tb = v - V_BUS + 0.05;
      shards.forEach((sh, i) => {
        if (tb < 0) { shardMesh.setMatrixAt(i, zero); return; }
        const t = Math.min(tb, 1.2 + (i % 7) * 0.1);
        let y = sh.y + sh.vy * t - 4.9 * t * t;
        const x = sh.x + sh.vx * t * 0.6, z = sh.z + sh.vz * t * 0.6;
        if (y < 0.01) y = 0.01;
        e.set(sh.sp * t + (y < 0.02 ? Math.PI / 2 : 0), sh.sp * 0.7, sh.sp * t * 0.6);
        q.setFromEuler(e);
        shardMesh.setMatrixAt(i, m4.compose(p.set(x, y, z), q, sc.set(sh.s, sh.s * 0.7, 1)));
      });
      shardMesh.instanceMatrix.needsUpdate = true;
      BURSTS.forEach((B, bi) => {
        const dtb = v - B.t;
        B.items.forEach((sh, i) => {
          if (dtb < 0 || dtb > 2.5) { burstMesh.setMatrixAt(bi * NB + i, zero); return; }
          const t = Math.min(dtb, 0.9 + (i % 5) * 0.08);
          let y = sh.y + sh.vy * t - 4.9 * t * t; if (y < 0.01) y = 0.01;
          e.set(sh.sp * t + (y < 0.02 ? Math.PI / 2 : 0), sh.sp * 0.7, sh.sp * t * 0.6); q.setFromEuler(e);
          burstMesh.setMatrixAt(bi * NB + i, m4.compose(p.set(B.x + sh.vx * t, y, B.z + sh.vz * t), q, sc.set(sh.s, sh.s * 0.7, 1)));
        });
      });
      burstMesh.instanceMatrix.needsUpdate = true;
      // dust from the shop the bus went into
      if (smoke && tb > 0) {
        for (let k = 0; k < 26; k++) {
          const T = 5.5, age = (tb + (k / 26) * T) % T;
          if (tb < age || tb > 16) continue;
          const a = k * 2.4;
          smoke.puff(BUS_HIT.x + Math.cos(a) * 2.2 * age, 0.8 + 0.8 * age, BUS_HIT.z + 0.8 + Math.abs(Math.sin(a)) * 1.6 * age, 1.0 + 1.0 * age, 0.55 * (1 - age / T) * (1 - smooth(10, 16, tb)), 0.62, 0, (k * 0.137) % 1);
        }
      }
      // sparks where things hit hard (a quick burst)
      for (const c of CRASHES) {
        const dt = v - c.t;
        if (dt < 0 || dt > 0.5 || c.rel < 4 || c.jet) continue;
        const n = Math.min(18, Math.floor(c.rel * 1.5));
        for (let k = 0; k < n; k++) {
          const a = k * 2.39 + c.t * 7, sp = 2 + (k % 5) * 1.3;
          const x = c.x + Math.cos(a) * sp * dt, z = c.z + Math.sin(a) * sp * dt, y = 0.6 + (2 + (k % 3)) * dt - 4.9 * dt * dt;
          if (y > 0) glows.add(x, y, z, 0.12, 4 * (1 - dt / 0.5), 2.4 * (1 - dt / 0.5), 0.8 * (1 - dt / 0.5));
        }
      }
    },
  };
}
