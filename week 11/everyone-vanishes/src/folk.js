// The people (rush hour on the crossing: both crosswalks over the avenue full of people walking both ways, people waiting on
// the four corners, walking the sidewalks) until they vanish in a quick wave from the far end toward you (V_WAVE0..V_WAVE1,
// the ones beside you last). What each one held drops where they were as they go: phones (screens lit; from V_BUZZ they
// buzz and light up with alarms and notifications: nobody is left to call), bags, coffee cups. Then the two dogs that bolt
// out of the crossing straight at the camera, past you. People are planned once (straight walks at 1.2-1.5 m/s), each
// checked against the ones already placed, you and the line from the camera to you.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { V_EVENT, V_DOGS, V_WAVE0, V_WAVE1 } from './timeline.js';
import { AV, FX, FXN, CZ, CR, FZ, XWALK_S, XWALK_N, YOU, CAM0 } from './layout.js';
import { rng, clamp, smooth } from './util.js';
import { youPathAt, STEPS } from './youpath.js';

const SHIRTS = [0xc8302a, 0x2a4a8a, 0xe8e4da, 0x1d1d22, 0x3a7a4a, 0xe0a020, 0x8a2a5a, 0x5a8ab8, 0xf0f0f0, 0x6a4a30, 0x2a2a2a, 0xd86a2a, 0x88a0b0, 0xb0a8d8];
const PANTS = [0x1e2430, 0x2a3a5a, 0x3a3a3a, 0x6a5a48, 0x14161a, 0x4a5a6a, 0xb8a888];
export const V_BUZZ = 9.0;
const T_FIRST = -1.4;

// ---- the people ----
export const PEOPLE = [];
{
  const R = rng(20261203);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const posAt = (p, t) => ({ x: p.x + p.vx * (t - V_EVENT), z: p.z + p.vz * (t - V_EVENT) });
  const clear = (p) => {
    // never on the line from the camera to you, nor within 1.6 m of the camera, nor bumping into you as you walk
    for (let t = T_FIRST; t <= V_WAVE1 + 0.05; t += 0.1) {
      const a = posAt(p, t), y = youPathAt(t);
      if (Math.hypot(a.x - CAM0.x, a.z - CAM0.z) < 1.6) return false;
      if (Math.hypot(a.x - y.x, a.z - y.z) < 0.75) return false;
      // (the corridor between the camera and you, ~1 m wide)
      const ux = y.x - CAM0.x, uz = y.z - CAM0.z, L = Math.hypot(ux, uz);
      const s = ((a.x - CAM0.x) * ux + (a.z - CAM0.z) * uz) / (L * L);
      if (s > -0.1 && s < 1.15 && Math.abs(((a.x - CAM0.x) * uz - (a.z - CAM0.z) * ux) / L) < 0.75) return false;
      for (const q of PEOPLE) { const b = posAt(q, t); if (Math.hypot(a.x - b.x, a.z - b.z) < 0.68) return false; }
    }
    return true;
  };
  const add = (x, z, vx, vz, wait = false) => {
    const p = { x, z, vx: wait ? 0 : vx, vz: wait ? 0 : vz, wait, shirt: pick(SHIRTS), pants: pick(PANTS), skin: pick(SKIN), hair: pick(HAIR), sleeves: R() < 0.7,
      s: 0.92 + R() * 0.16, ph: R() * 6.28, phone: R() < 0.55, bag: R() < 0.4, cup: R() < 0.22, look: R() };
    if (!clear(p)) return false;
    p.i = PEOPLE.length; PEOPLE.push(p); return true;
  };
  const sp = () => 1.2 + R() * 0.35;
  // the south crosswalk (yours) and the north one: walking east or west
  // (packed round you first: the crowd spills off the stripes on both sides)
  for (let k = 0; k < 160; k++) { const dir = R() < 0.5 ? 1 : -1; add(-11 + R() * 12, -13.4 + R() * 6.2, dir * sp(), (R() - 0.5) * 0.2); }
  for (let k = 0; k < 140; k++) { const dir = R() < 0.5 ? 1 : -1; add(-AV - 1 + R() * (2 * AV + 2), XWALK_S[0] + 0.3 + R() * 3.4, dir * sp(), (R() - 0.5) * 0.15); }
  for (let k = 0; k < 120; k++) { const dir = R() < 0.5 ? 1 : -1; add(-AV - 1 + R() * (2 * AV + 2), XWALK_N[0] + 0.3 + R() * 3.4, dir * sp(), (R() - 0.5) * 0.15); }
  // waiting on the four corners, and walking the sidewalks
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 26; k++) add(sx * (AV + 0.6 + R() * 5), CZ + sz * (CR + 0.6 + R() * 4.5), 0, 0, true);
  for (const sx of [-1, 1]) for (let k = 0; k < 110; k++) { const z = -140 + R() * 150; if (Math.abs(z - CZ) < FZ) continue; const fx = z < -36 ? FXN : FX; add(sx * (AV + 1.0 + R() * (fx - AV - 1.8)), z, 0, (R() < 0.5 ? 1 : -1) * sp()); }
  for (const sz of [-1, 1]) for (let k = 0; k < 50; k++) { const x = (R() < 0.5 ? -1 : 1) * (FX + R() * 80); add(x, CZ + sz * (CR + 0.8 + R() * 4.8), (R() < 0.5 ? 1 : -1) * sp(), 0); }
  for (const p of PEOPLE) { p.yaw = p.wait ? (p.x < 0 ? -1 : 1) * Math.PI / 2 * (R() < 0.5 ? 1 : 0) + (R() - 0.5) * 1.2 : Math.atan2(p.vx, p.vz); }
  // when each one goes: a quick wave from the far end toward you, the ones beside you last (V_WAVE0 .. V_WAVE1)
  for (const p of PEOPLE) {
    const y = youPathAt(1.0), a = posAt(p, 1.0), d = Math.max(1.0, Math.hypot(a.x - y.x, a.z - y.z));
    const k = clamp(Math.log(d / 1.0) / Math.log(90));
    p.tv = V_WAVE1 - (V_WAVE1 - V_WAVE0) * Math.pow(k, 0.7) - 0.03 * R();
  }
}
export function personAt(p, t) { return { x: p.x + p.vx * (t - V_EVENT), z: p.z + p.vz * (t - V_EVENT) }; }
export const LAST_GONE = Math.max(...PEOPLE.map((p) => p.tv));

// ---- what they dropped: { kind 0 bag, 1 phone, 2 cup, x0, y0, z0, vx, vz, yaw, color, up (phone face up) } ----
export const ITEMS = [];
{
  const R = rng(77);
  for (const p of PEOPLE) {
    const a = personAt(p, p.tv);
    const drop = (kind, y0, side) => {
      const s = p.yaw;
      ITEMS.push({ kind, t0: p.tv, x0: a.x + Math.cos(s) * 0.25 * side, y0, z0: a.z - Math.sin(s) * 0.25 * side, vx: p.vx * 0.9, vz: p.vz * 0.9, yaw: R() * 6.28, spin: (R() - 0.5) * 9,
        color: kind === 0 ? [0x9a3a2a, 0xc8a070, 0x2a4a7a, 0x8a5a2a, 0xd8c8b0, 0x3a6a4a, 0xb02a4a][Math.floor(R() * 7)] : kind === 1 ? 0x16181c : 0xf4f0e8,
        up: R() < 0.7, buzz: R(), seed: R() });
    };
    if (p.phone) drop(1, p.look < 0.4 ? 1.35 : 0.95, 1);
    if (p.bag) drop(0, 0.85, -1);
    if (p.cup) drop(2, 1.05, p.phone ? -1 : 1);
  }
  // (nothing lands where you'll stand or step later)
  const spots = []; for (let t = 0.5; t < 46; t += 0.2) spots.push(youPathAt(t));
  const feet = STEPS.filter((st) => st[2] > 0.4).map((st) => ({ x: st[3], z: st[4] }));
  for (let i = ITEMS.length - 1; i >= 0; i--) {
    const it = ITEMS[i], tf = Math.sqrt(2 * it.y0 / 9.8), x = it.x0 + it.vx * tf, z = it.z0 + it.vz * tf;
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 0.6) || feet.some((s) => Math.hypot(s.x - x, s.z - z) < 0.42)) ITEMS.splice(i, 1);
  }
  // the phone you crouch over (dropped by someone beside you, face up, an alarm going off)
  {
    const y = youPathAt(12.6), fx = Math.sin(y.yaw), fz = Math.cos(y.yaw), lx = Math.cos(y.yaw), lz = -Math.sin(y.yaw);
    const x = y.x + fx * 0.55 - lx * 0.06, z = y.z + fz * 0.55 - lz * 0.06;
    ITEMS.push({ kind: 1, t0: 1.1, x0: x, y0: 1.1, z0: z, vx: 0, vz: 0, yaw: y.yaw + 0.3, spin: 0, color: 0x16181c, up: true, buzz: 0, seed: 0.3, mine: true });
  }
}
const G0 = 9.8;
export function itemAt(it, t) {
  if (t < it.t0) return null;
  const u = t - it.t0, tf = Math.sqrt(2 * it.y0 / G0);
  if (u < tf) return { x: it.x0 + it.vx * u, y: it.y0 - 0.5 * G0 * u * u, z: it.z0 + it.vz * u, rot: it.spin * u, landed: 0 };
  // a small skid on landing, then still
  const s = Math.min(u - tf, 0.3), slide = (s - s * s / 0.6) * 0.8;
  return { x: it.x0 + it.vx * (tf + slide), y: 0, z: it.z0 + it.vz * (tf + slide), rot: it.spin * tf, landed: 1 };
}

// ---- the dogs: they bolt from the far corner, down the empty lanes and past you on your right ----
// (they come out of the crossing straight at the camera, one 1 m past your left side, one past your right, and on past the
// camera within ~1.5 m of it: big in the frame as they come, below it when they're closest)
export const DOGS = (() => {
  const y = youPathAt(9.9);
  return [
    { t0: V_DOGS, path: [[-3.4, -31], [-2.3, -21], [y.x - 1.1, y.z], [y.x - 1.9, y.z + 5.2], [y.x - 3.2, y.z + 15]], sp: 8.2, size: 1.0, col: 0xc8903e, leash: 0xc8201a },
    { t0: V_DOGS + 0.3, path: [[-0.8, -30], [0.2, -20.5], [y.x + 0.95, y.z + 0.4], [y.x + 1.1, y.z + 5.6], [y.x + 2.4, y.z + 15]], sp: 7.6, size: 0.75, col: 0x2a2420, leash: 0x2a6ac8 },
  ];
})();
function along(path, d) {
  for (let i = 0; i < path.length - 1; i++) {
    const [x0, z0] = path[i], [x1, z1] = path[i + 1], L = Math.hypot(x1 - x0, z1 - z0);
    if (d <= L || i === path.length - 2) { const u = Math.min(d / L, 1); return { x: x0 + (x1 - x0) * u, z: z0 + (z1 - z0) * u, yaw: Math.atan2(x1 - x0, z1 - z0) }; }
    d -= L;
  }
}
export function dogAt(dg, v) {
  const t = v - dg.t0;
  if (t < 0 || t > 9) return null;
  const a = along(dg.path, t * dg.sp);
  return { ...a, t, gait: t * dg.sp / (1.1 * dg.size) };
}

function makeDog(ctx, col, leashCol) {
  // built facing +z, 1 m long at size 1 (a Labrador-sized dog, ~0.6 m at the shoulder)
  const fur = ctx.plainMat(col, 0.85), dark = ctx.plainMat(0x111111, 0.5);
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  body.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.5, 6, 12).rotateX(Math.PI / 2).translate(0, 0.55, 0), fur));
  body.add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10).scale(1, 1.05, 1.1).translate(0, 0.58, 0.24), fur));
  const head = new THREE.Group(); head.position.set(0, 0.74, 0.42); body.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10).scale(0.95, 0.95, 1.05), fur));
  head.add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.16).translate(0, -0.03, 0.14), fur));
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6).translate(0, -0.0, 0.23), dark));
  for (const sx of [-1, 1]) {
    head.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, 0.08).rotateZ(sx * 0.35).translate(sx * 0.1, -0.02, -0.02), fur));
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5).translate(sx * 0.05, 0.035, 0.1), dark));
  }
  // the collar
  body.add(new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 6, 16).rotateX(Math.PI / 2 - 0.5).translate(0, 0.66, 0.33), ctx.plainMat(leashCol, 0.5)));
  const tail = new THREE.Group(); tail.position.set(0, 0.62, -0.38); body.add(tail);
  tail.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.3, 4, 8).translate(0, 0.0, -0.17).rotateX(0.5), fur));
  const legs = [];
  for (const [x, z] of [[-0.09, 0.27], [0.09, 0.27], [-0.09, -0.28], [0.09, -0.28]]) {
    const hip = new THREE.Group(); hip.position.set(x, 0.5, z); body.add(hip);
    hip.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 4, 8).translate(0, -0.14, 0), fur));
    const knee = new THREE.Group(); knee.position.set(0, -0.27, 0); hip.add(knee);
    knee.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.2, 4, 8).translate(0, -0.12, 0), fur));
    legs.push({ hip, knee, front: z > 0 });
  }
  g.traverse((o) => { if (o.isMesh) ctx.shadowy(o); });
  return { g, body, head, tail, legs };
}

export function makeFolk(scene, ctx) {
  const mat = ctx.plainMat(0xffffff, 0.82);
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  PEOPLE.forEach((p) => crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves));
  // held items while they're alive: a phone in the hand, a shoulder bag
  const tmpC = new THREE.Color();
  // the dropped items
  const itemGeo = [new THREE.BoxGeometry(0.36, 0.12, 0.26).translate(0, 0.06, 0), new THREE.BoxGeometry(0.075, 0.011, 0.155).translate(0, 0.0055, 0), new THREE.CylinderGeometry(0.045, 0.035, 0.14, 10).translate(0, 0.07, 0)];
  const byKind = [0, 1, 2].map((k) => ITEMS.filter((it) => it.kind === k));
  const itemMesh = itemGeo.map((g, k) => { const m = new THREE.InstancedMesh(g, ctx.plainMat(0xffffff, k === 1 ? 0.25 : 0.6), Math.max(1, byKind[k].length)); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m; });
  byKind.forEach((list, k) => list.forEach((it, i) => { it.j = i; itemMesh[k].setColorAt(i, tmpC.set(it.color)); }));
  // the phones' screens: a thin lit plane on the face-up ones
  const screens = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.066, 0.142).rotateX(-Math.PI / 2).translate(0, 0.0125, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true }), Math.max(1, byKind[1].length));
  screens.frustumCulled = false; scene.add(screens);
  const SC = [new THREE.Color(0.55, 0.75, 1.3), new THREE.Color(1.3, 1.1, 0.8), new THREE.Color(0.7, 1.3, 0.8), new THREE.Color(1.2, 0.6, 0.9)];
  // the dogs and their leads
  const dogs = DOGS.map((d) => { const m = makeDog(ctx, d.col, d.leash); m.g.scale.setScalar(d.size); scene.add(m.g); return m; });
  const leashMat = DOGS.map((d) => new THREE.LineBasicMaterial({ color: d.leash }));
  const NL = 24;
  const leashes = DOGS.map((d, k) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NL * 3), 3)); const l = new THREE.Line(geo, leashMat[k]); l.frustumCulled = false; scene.add(l); return l; });
  // a leash as a tube for thickness: draw a few parallel lines (cheap) — plus small instanced cylinders along it
  const leashSegs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2), ctx.plainMat(0xffffff, 0.6), DOGS.length * NL);
  leashSegs.frustumCulled = false; scene.add(leashSegs);
  DOGS.forEach((d, k) => { for (let i = 0; i < NL; i++) leashSegs.setColorAt(k * NL + i, tmpC.set(d.leash)); });

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const pts = DOGS.map(() => Array.from({ length: NL }, () => new THREE.Vector3()));
  return {
    frame(v, s, glows) {
      // people: until V_EVENT, then nobody
      for (const pp of PEOPLE) {
        if (v >= pp.tv) { crowd.pose(pp.i, { visible: false }); continue; }
        const a = personAt(pp, v);
        const moving = !pp.wait;
        crowd.pose(pp.i, { x: a.x, y: 0, z: a.z, yaw: pp.yaw, s: pp.s, walk: moving ? (v * 1.35 / 0.36) * 1.0 + pp.ph : 0, stride: moving ? 1 : 0, armR: pp.phone && pp.look < 0.4 ? 1 : 0, look: 0 });
      }
      crowd.commit();
      // items
      for (let k = 0; k < 3; k++) {
        for (const it of byKind[k]) {
          const a = itemAt(it, v);
          if (!a) { itemMesh[k].setMatrixAt(it.j, zero); if (k === 1) screens.setMatrixAt(it.j, zero); continue; }
          // phones buzz: a small shiver on the ground while an alarm goes off
          let jx = 0, jz = 0, lit = 0.45;
          if (k === 1 && a.landed) {
            const bt = it.mine ? v - V_BUZZ + 0.6 : v - V_BUZZ - it.buzz * 6;
            if (bt > 0) {
              const on = (bt % (2.4 + it.seed * 2)) < 1.1;
              if (on) { jx = 0.004 * Math.sin(v * 160 + it.seed * 9); jz = 0.004 * Math.cos(v * 143); lit = 1.4; }
            }
          }
          const flip = k === 1 && !it.up && a.landed ? Math.PI : 0;
          e.set(a.landed ? flip : a.rot, it.yaw + (a.landed ? 0 : a.rot * 0.5), a.landed ? 0 : a.rot * 0.7);
          q.setFromEuler(e);
          m4.compose(p.set(a.x + jx, a.y, a.z + jz), q, one);
          itemMesh[k].setMatrixAt(it.j, m4);
          if (k === 1) {
            if (it.up || !a.landed) { screens.setMatrixAt(it.j, m4); screens.setColorAt(it.j, tmpC.copy(SC[Math.floor(it.seed * 4)]).multiplyScalar(lit)); }
            else screens.setMatrixAt(it.j, zero);
            if (a.landed && lit > 1 && it.up) glows.add(a.x, 0.06, a.z, 0.5, 0.5, 0.6, 0.9);
          }
        }
        itemMesh[k].instanceMatrix.needsUpdate = true;
      }
      screens.instanceMatrix.needsUpdate = true; if (screens.instanceColor) screens.instanceColor.needsUpdate = true;
      // dogs
      DOGS.forEach((d, k) => {
        const D = dogs[k], a = dogAt(d, v);
        if (!a) { D.g.visible = false; leashSegs.count = leashSegs.count; for (let i = 0; i < NL; i++) leashSegs.setMatrixAt(k * NL + i, zero); leashes[k].visible = false; return; }
        D.g.visible = true; leashes[k].visible = false;
        const ph = a.gait * Math.PI * 2;
        D.g.position.set(a.x, 0.02 * Math.abs(Math.sin(ph)) * d.size, a.z);
        D.g.rotation.set(0, a.yaw, 0);
        D.body.rotation.x = 0.08 * Math.sin(ph);
        D.body.position.y = 0.04 * Math.sin(ph * 2) * 0.5;
        D.head.rotation.x = -0.15 + 0.1 * Math.sin(ph + 1);
        D.tail.rotation.x = 0.3 + 0.2 * Math.sin(ph * 2);
        D.legs.forEach((L, i) => {
          const o = L.front ? (i % 2 ? 0.15 : 0) : (i % 2 ? 0.65 : 0.5);
          const sw = Math.sin(ph + o * Math.PI * 2);
          L.hip.rotation.x = 0.75 * sw;
          L.knee.rotation.x = (L.front ? -1 : 1) * 0.5 * Math.max(0, Math.cos(ph + o * Math.PI * 2));
        });
        D.g.updateMatrixWorld(true);
        // the lead: from the collar, trailing and bouncing along the ground behind
        const P = pts[k];
        const cx = a.x + Math.sin(a.yaw) * 0.33 * d.size, cz = a.z + Math.cos(a.yaw) * 0.33 * d.size, cy = 0.64 * d.size;
        const seg = 0.08;
        for (let i = 0; i < NL; i++) {
          const back = i * seg;
          // the point on the path the dog passed "back" metres ago, with a little whip
          const bd = Math.max(0, a.t * d.sp - back - 0.3);
          const b = along(d.path, bd);
          const sway = 0.12 * Math.sin(v * 9 - i * 0.6) * Math.min(1, i / 6);
          const y = i < 6 ? cy * (1 - i / 6) + 0.01 : 0.01 + 0.03 * Math.abs(Math.sin(v * 12 - i));
          const w = Math.min(1, i / 5);
          P[i].set(cx * (1 - w) + (b.x + Math.cos(b.yaw) * sway) * w, y, cz * (1 - w) + (b.z - Math.sin(b.yaw) * sway) * w);
        }
        for (let i = 0; i < NL - 1; i++) {
          const A = P[i], B = P[i + 1];
          const len = A.distanceTo(B);
          m4.lookAt(B, A, p.set(0, 1, 0));
          q.setFromRotationMatrix(m4);
          leashSegs.setMatrixAt(k * NL + i, m4.compose(A, q, sc.set(1, 1, len)));
        }
        leashSegs.setMatrixAt(k * NL + NL - 1, zero);
      });
      leashSegs.instanceMatrix.needsUpdate = true;
    },
  };
}
