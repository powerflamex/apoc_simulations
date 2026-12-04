// The people on the avenue, planned up front so nobody walks through anybody, jumps or changes size. The same crowd stands in
// the same places at the start of every stop (the white puts the street back) and reacts differently each time:
//   0 storm: already running for the shop doors, jackets over their heads; the rest huddle and flinch at each bolt
//   1 tornado: turn and run toward you and past you, coats whipping; the ones in the wind lean back
//   2 quake: stagger, grab each other, drop to a crouch or sit; a few run for the middle of the street away from the walls
//   3 volcano: a hand over the mouth, run bent over; the ones left crouch with their backs to it
//   4 tsunami: they stand and stare, point and film for ~3.5 s; then (0:35) they all turn and run up the street at you, the far
//     ones a moment first; a few trip and go down, then get up on their knees; the ones that can't get through crouch with their backs to it
//   5 asteroid: stare up, a hand over the eyes, turn their backs, crouch (a few make for the shops)
// Every path is checked once at load against everyone else (0.25 s steps), the palms, the benches, the streetcar, the cars,
// you and the camera; a path that comes within 0.75 m of anything is dropped (or tried with another line). Nobody is ever shown hurt.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { CAM0, FX, PROM, ROAD_X, TREES, BENCHES, STREETCAR, YOU, groundY } from './layout.js';
import { rng, clamp, smooth, wobble, lerp } from './util.js';
import { DUR, BOLTS, crackTip, crackW } from './timeline.js';
import { crackXAt } from './ground.js';
import { CARS, carZ, funnelAt } from './traffic.js';

const SHIRTS = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xc8d4e8, 0x8a5a8a, 0xf4a040, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x40b0b0];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0xc9c2b6, 0x1a1a1a, 0x3a4a6a, 0xe8e2d6];
const TAU = 0.4;
const runD = (sp, u) => (u <= 0 ? 0 : sp * (u - TAU * (1 - Math.exp(-u / TAU))));
const NS = 6;

export const PEOPLE = [];
// (the tsunami's flow: everyone runs straight up the street at one speed, and the crowd parts round you and the camera as it nears
// you; the mapping keeps everyone's left-to-right order and only widens the gaps, so no two paths ever cross)
const partAt = (x, z) => { const dx = x - CAM0.x; return (Math.sign(dx) || 1) * 2.1 * Math.exp(-Math.abs(dx) / 2.0) * smooth(YOU.z - 7, YOU.z - 1.5, z); };
const flowX = (x, z, d) => x + partAt(x, z) * smooth(0, 1.5, d);   // (eased in over the first 1.5 m: no jump for the ones already in the zone)
export function posAt(p, k, lv) {
  const P = p.pl[k];
  const x = p.x, z = p.z;
  if (!P || P.mode === 'still' || lv < P.tRun) return { x, z, sp: 0, vis: true, phase: P && P.mode !== 'still' ? 'before' : 'still', d: 0 };
  const u = lv - P.tRun;
  if (P.mode === 'flow') {
    const fell = P.fall && u > P.fall;
    const d = fell ? runD(P.rs, P.fall) + P.rs * 0.3 * (1 - Math.exp(-(u - P.fall) / 0.12)) : runD(P.rs, u);
    // (a detour round a palm, bench or the streetcar ahead: out to one side and back onto the same line)
    const det = (q) => (P.det ? P.det.dx * smooth(P.det.z0 - 3.5, P.det.z0 - 0.5, q) * (1 - smooth(P.det.z1 + 0.5, P.det.z1 + 3.5, q)) : 0);
    const lx = (q) => x + (P.dx || 0) * smooth(z, z + 1.6, q) + det(q);
    const zz = z + d, xx = flowX(lx(zz), zz, d);
    const vx = flowX(lx(zz + 0.5), zz + 0.5, d + 0.5) - flowX(lx(zz - 0.5), zz - 0.5, Math.max(0, d - 0.5));
    if (fell) return { x: xx, z: zz, sp: 0, vis: true, phase: 'fell', d, tf: u - P.fall, vx, vz: 1 };
    return { x: xx, z: zz, sp: P.rs * (1 - Math.exp(-u / TAU)), vis: true, phase: 'run', d, vx, vz: 1 };
  }
  if (P.mode === 'run') {
    if (P.fall && u > P.fall) {
      // tripped: a short slide forward, then down on the ground where they fell
      const d = runD(P.rs, P.fall) + P.rs * 0.3 * (1 - Math.exp(-(u - P.fall) / 0.12));
      return { x: x + P.rx * d, z: z + P.rz * d, sp: 0, vis: true, phase: 'fell', d, tf: u - P.fall };
    }
    const d = runD(P.rs, u);
    return { x: x + P.rx * d, z: z + P.rz * d, sp: P.rs * (1 - Math.exp(-u / TAU)), vis: true, phase: 'run', d };
  }
  const L = Math.hypot(P.tx - x, P.tz - z), d = Math.min(runD(P.rs, u), L), q = L > 0 ? d / L : 1;
  const px = x + (P.tx - x) * q, pz = z + (P.tz - z) * q;
  if (P.mode === 'shop') return { x: px, z: pz, sp: d < L ? P.rs : 0, vis: Math.abs(px) < FX + 0.25, phase: 'run', d };
  return { x: px, z: pz, sp: d < L - 0.01 ? P.rs : 0, vis: true, phase: d < L - 0.01 ? 'run' : 'hid', d };
}

{
  const R = rng(66066);
  const at = (a, r) => ({ x: CAM0.x + r, z: CAM0.z - a });
  const SC = STREETCAR;
  const obstacles = [
    ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.75 })),
    ...BENCHES.map((b) => ({ x: b.x, z: b.z, r: 1.25 })),
    { x: YOU.x, z: YOU.z, r: 1.15 },
    { x: CAM0.x, z: CAM0.z, r: 1.9 },
  ];
  const inCar = (x, z) => Math.abs(x - SC.x) < 1.75 && Math.abs(z - SC.z) < SC.len / 2 + 0.6;
  const STEPS = []; for (let v = -1.6; v <= 9; v += 0.25) STEPS.push(v);
  const planStop = (k) => {
    const nS = STEPS.filter((v) => v <= DUR[k]).length;
    const TX = [], TZ = [];
    const fits = (p, P) => {
      p.pl[k] = P;
      for (let q = 0; q < nS; q++) {
        const lv = STEPS[q];
        const a = posAt(p, k, lv);
        if (!a.vis) break;
        if (a.z > CAM0.z + 110) break;
        const onRoad = Math.abs(a.x) > PROM - 0.45 && Math.abs(a.x) < ROAD_X + 0.6;
        if (onRoad && (P.mode === 'run' || P.mode === 'flow')) return false;
        if (onRoad && CARS.some((c) => Math.abs(c.x - a.x) < 1.5 && Math.abs(carZ(c, k, lv) - a.z) < 2.9)) return false;
        if (inCar(a.x, a.z)) return false;
        // (the tsunami: once behind the lens nobody can see them, and the crowd standing behind the camera must not block the lanes)
        if (k === 4 && a.z > CAM0.z + 0.5) break;
        if (obstacles.some((o) => (a.x - o.x) ** 2 + (a.z - o.z) ** 2 < o.r * o.r)) return false;
        // (the tsunami: you back away toward the camera, so your whole path is kept clear)
        if (k === 4 && (a.x - YOU.x) ** 2 < 1.3 && a.z > YOU.z - 1.2 && a.z < YOU.z + 1.7) return false;
        for (let i = 0; i < TX.length; i++) { const dx = a.x - TX[i][q], dz = a.z - TZ[i][q]; if (dx * dx + dz * dz < 0.5625) return false; }
      }
      return true;
    };
    const keep = (p) => {
      const tx = new Float32Array(nS), tz = new Float32Array(nS);
      for (let q = 0; q < nS; q++) { const a = posAt(p, k, STEPS[q]); tx[q] = a.vis ? a.x : 1e5; tz[q] = a.vis ? a.z : 1e5; }
      TX.push(tx); TZ.push(tz);
    };
    const still = { mode: 'still', tRun: 1e9 };
    // (the tsunami plans the people nearest the camera first: a blocked one there must not stand in the way of all behind it)
    for (const p of (k === 4 ? [...PEOPLE].sort((a, b) => b.z - a.z) : PEOPLE)) {
      const Rk = rng(9000 + k * 977 + p.i * 13);
      const side = Math.abs(p.x) > PROM;
      const dxs = p.x - CAM0.x;
      const tryPlans = [];
      const door = (sd) => ({ mode: 'shop', tx: sd * (FX + 0.8), tz: p.z + (Rk() - 0.5) * 5, rs: 3.4 + Rk() * 1.4 });
      const lane = () => {   // running up the street past you, in a lane to one side of the camera
        const lx = Math.abs(dxs) < 1.8 ? (dxs < 0 ? -2.0 - Rk() * 2.6 : 2.0 + Rk() * 2.6) : clamp(dxs * (0.7 + 0.5 * Rk()), -5.6, 5.6);
        const dx = CAM0.x + lx - p.x, dz = CAM0.z + 120 - p.z, L = Math.hypot(dx, dz);
        return { mode: 'run', rx: dx / L, rz: dz / L, rs: 3.6 + Rk() * 1.8 };
      };
      if (k === 0) {
        if (p.stay || p.hide) tryPlans.push(still);
        else if (side || Rk() < 0.7) tryPlans.push({ ...door(Math.sign(dxs + (Rk() - 0.5) * 6) || 1), tRun: -1.6 + Rk() * 1.5 }, { ...door(-Math.sign(dxs) || 1), tRun: -1.2 + Rk() });
        tryPlans.push(still);
      } else if (k === 1) {
        const f0 = funnelAt(0);
        const dd = Math.hypot(p.x - f0.x, p.z - f0.z);
        const t0 = 0.15 + Math.max(0, (dd - 6)) / 45 * 2.2 + Rk() * 0.6;
        if (p.stay) tryPlans.push(still);
        else if (side) tryPlans.push({ ...door(Math.sign(p.x)), tRun: t0 });
        else tryPlans.push({ ...lane(), tRun: t0 }, { ...lane(), tRun: t0 + 0.4 }, { ...door(Math.sign(dxs) || 1), tRun: t0 + 0.2 });
        tryPlans.push(still);
      } else if (k === 2) {
        if (side && Rk() < 0.45) tryPlans.push({ mode: 'shop', tx: Math.sign(p.x) * (PROM - 0.8), tz: p.z + (Rk() - 0.5) * 3, rs: 2.2 + Rk() * 0.8, tRun: 1.6 + Rk() * 1.8, ground: true });
        tryPlans.push(still);
      } else if (k === 3) {
        if (p.stay) tryPlans.push(still);
        else if (side) tryPlans.push({ ...door(Math.sign(p.x)), tRun: 0.9 + Rk() * 1.6 });
        else if (Rk() < 0.62) tryPlans.push({ ...lane(), tRun: 0.9 + Math.max(0, p.z - (CAM0.z - 80)) / 80 * -0.4 + Rk() * 1.4 });
        tryPlans.push(still);
      } else if (k === 4) {
        // everyone stands and watches until ~3.4 s (0:35); then they turn and run up the street at you, all at one speed, the near
        // ones a moment first (nobody catches anybody up), parting round you (flowX); the last one on each line may trip and go down
        // (nobody behind to run into them); one blocked by a palm, a bench or the streetcar steps onto the next line
        const t0 = 3.4 + 0.006 * Math.max(0, CAM0.z - p.z) + 0.03 * Rk();
        const out = Math.sign(dxs) || (Rk() < 0.5 ? -1 : 1);
        // (the ones near you jog, pressed in round you; the far ones sprint: the street round you stays full while they come on)
        const rsK = 3.0 + 1.8 * smooth(6, 50, CAM0.z - p.z);
        const flow = (dx, det) => ({ mode: 'flow', dx, det, rs: rsK, tRun: t0 });
        // the first palm, bench or the streetcar ahead on this line, and the detour round it
        const BLK = [...TREES.map((t) => ({ x: t.x, z0: t.z, z1: t.z, r: 0.75 })), ...BENCHES.map((b) => ({ x: b.x, z0: b.z, z1: b.z, r: 1.25 })),
          { x: SC.x, z0: SC.z - SC.len / 2 - 0.6, z1: SC.z + SC.len / 2 + 0.6, r: 1.75 }];
        const bl = BLK.filter((o) => o.z1 > p.z - 0.5 && o.z0 < CAM0.z && Math.abs(o.x - p.x) < o.r + 0.8).sort((a, b) => a.z0 - b.z0)[0];
        const det = bl ? { z0: bl.z0, z1: bl.z1, dx: (Math.sign(p.x - bl.x) || out) * (bl.r + 0.95 - Math.abs(p.x - bl.x)) } : null;
        const det2 = bl ? { ...det, dx: -(Math.sign(det.dx)) * (bl.r + 0.95 + Math.abs(p.x - bl.x)) } : null;
        const lastInLine = !PEOPLE.some((q) => q !== p && q.z < p.z && Math.abs(q.x - p.x) < 1.0);
        const fall = lastInLine && CAM0.z - p.z > 14 && Rk() < 0.3 ? 1.0 + Rk() * 1.2 : 0;
        if (fall) tryPlans.push({ ...flow(0, null), fall });
        tryPlans.push(flow(0, null), flow(out * 1.0, null), flow(-out * 1.0, null));
        if (det) tryPlans.push(flow(0, det));
        if (det2) tryPlans.push(flow(0, det2));
        tryPlans.push(flow(out * 2.0, null), flow(-out * 2.0, null), { ...lane(), tRun: t0 + 0.1 },
          { mode: 'shop', tx: p.x + out * 2.4, tz: p.z + 1.2, rs: 3.0, tRun: t0 });
        if (side) tryPlans.push({ ...door(Math.sign(p.x)), tRun: t0 });
        tryPlans.push(still);
      } else {
        if (side && Rk() < 0.5) tryPlans.push({ ...door(Math.sign(p.x)), tRun: 1.4 + Rk() * 1.4 });
        tryPlans.push(still);
      }
      let done = false;
      for (const P of tryPlans) { if (fits(p, P)) { done = true; break; } }
      if (!done) p.pl[k] = still;
      keep(p);
    }
  };

  // ---- who is where ----
  const add = (p) => { p.pl = []; p.i = PEOPLE.length; PEOPLE.push(p); };
  // right round you (placed by hand): [ahead of the camera, right of it, act, scale, hides]
  const NEAR = [
    [5.4, -2.0, 'point', 1.0], [5.8, 2.1, 'phone', 0.96], [7.4, -2.6, 'head', 1.02, true], [7.6, 2.5, 'point', 0.98],
    [8.7, 0.2, 'kid', 0.62], [9.0, -1.2, 'hold', 1.0, true], [9.9, 1.6, 'phone', 0.95], [8.2, -3.6, 'point', 0.97, true],
    [11.2, 2.4, 'head', 1.0], [11.8, -2.1, 'phone', 1.0], [13.0, 0.9, 'point', 0.96], [10.4, 3.7, 'phone', 1.0, true], [12.6, -3.7, 'point', 1.03],
    [6.6, -3.2, 'phone', 0.98], [6.5, 3.0, 'hold', 1.0], [14.2, -1.4, 'head', 0.99], [15.0, 2.3, 'phone', 1.0],
    // the ones right beside the camera: heads and shoulders along the bottom edge of the frame
    [3.3, -1.15, 'phone', 1.0], [3.5, 1.2, 'point', 1.02], [4.6, -1.9, 'head', 0.98, true], [4.8, 2.0, 'phone', 1.0], [4.1, 0.0, 'hold', 0.97, true], [3.0, 2.5, 'point', 1.0], [3.1, -2.6, 'phone', 0.98],
  ];
  // the family that stays beside you: [ahead, right, act, scale, partner]
  const FAM = [[7.3, 1.35, 'hold', 1.0, 1], [7.4, 2.05, 'point', 0.98, 0], [7.0, 1.7, 'kid', 0.62, 0], [10.2, -0.9, 'phone', 1.0, 4], [10.3, -0.25, 'head', 0.96, 3]];
  const fam0 = PEOPLE.length;
  for (const [a, r, act, s, pt] of FAM) add({ ...at(a, r), act, s, near: true, stay: true, partner: fam0 + pt });
  for (const [a, r, act, s, hide] of NEAR) add({ ...at(a, r), act, s, near: true, hide: !!hide });
  // the crowd: the neutral ground and the sidewalks, both ways
  const areas = [
    [-6.2, 6.2, -60, 2, 170, 0],
    [-6.2, 6.2, -104, -60, 70, 0],
    [-6.2, 6.2, 10.5, 48, 60, 0],
    [-FX + 0.8, -ROAD_X - 0.6, -104, 30, 66, 0], [ROAD_X + 0.6, FX - 0.8, -104, 30, 66, 0],
  ];
  const clear = (x, z) => obstacles.every((o) => (x - o.x) ** 2 + (z - o.z) ** 2 > (o.r + 0.45) ** 2) && PEOPLE.every((q) => (x - q.x) ** 2 + (z - q.z) ** 2 > 0.8);
  for (const [x0, x1, z0, z1, n] of areas) {
    let placed = 0;
    for (let q = 0; q < n * 25 && placed < n; q++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (!clear(x, z)) continue;
      const p = { x, z, s: R() < 0.07 ? 0.66 : 0.92 + R() * 0.16 };
      p.act = R() < 0.42 ? 'point' : R() < 0.55 ? 'phone' : R() < 0.5 ? 'head' : 'look';
      // (a gap straight ahead of you so the street shows)
      { const dx = p.x - CAM0.x, dz = CAM0.z - p.z; if (dz > 2 && dz < 45 && Math.abs(dx) < 0.45 + dz * 0.03) continue; }
      p.hide = Math.abs(x) > PROM && z > CAM0.z - 30 && z < CAM0.z + 4 && R() < 0.4;
      p.stay = !p.hide && Math.abs(x) < PROM && z < CAM0.z - 3 && z > CAM0.z - 48 && R() < 0.5;
      add(p); placed++;
    }
  }
  PEOPLE.forEach((p) => {
    p.shirt = SHIRTS[Math.floor(R() * SHIRTS.length)];
    p.pants = PANTS[Math.floor(R() * PANTS.length)];
    p.skin = SKIN[Math.floor(R() * SKIN.length)];
    p.hair = HAIR[Math.floor(R() * HAIR.length)];
    p.sleeves = R() < 0.25;
    p.ph = R() * 10;
    p.yaw0 = Math.PI + (R() - 0.5) * 0.6;            // facing down the street, toward whatever is coming
    p.turn = R() < 0.35;
    p.cover = R() < 0.6;
    p.tFall = 1.5 + R() * 2.4;                       // the quake: when this one goes down
    p.fallKind = R();                                // crouch / sit / hold on
    p.tReact = R() * 1.2;
    p.tDown = 3.6 + R() * 1.6;                       // the asteroid: when this one crouches
  });
  for (let k = 0; k < NS; k++) planStop(k);
}

export function makePeople(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  for (const p of PEOPLE) crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves);
  return {
    crowd,
    frame(v, s) {
      const { k, lv } = s;
      const hz = s.hz || {};
      const f = k === 1 ? funnelAt(lv) : null;
      for (const p of PEOPLE) {
        const a = posAt(p, k, lv);
        if (!a.vis || a.z > CAM0.z + 110) { crowd.pose(p.i, { x: 0, y: 0, z: 0, visible: false }); continue; }
        // (the asteroid: the far crowd is lost in the blast's wall of fire as it passes them; it never reaches the people round you)
        if (k === 5 && hz.blastZ != null && a.z < hz.blastZ - 3 && CAM0.z - a.z > 16) { crowd.pose(p.i, { x: 0, y: 0, z: 0, visible: false }); continue; }
        let yaw = p.yaw0 + wobble(lv * 0.35, p.ph) * 0.12, walk = 0, stride = 0, armL = 0, armR = 0, look = 0.35, pitch = 0, roll = 0, sit = 0, y = 0, dx = 0, dz = 0;
        const idle = () => {
          if (p.act === 'point') { armL = 1.05 + 0.06 * Math.sin(lv * 3 + p.ph); armR = 0.2; look = 0.6; }
          else if (p.act === 'phone') { armR = 1.3; armL = 0.35; look = 0.55; }
          else if (p.act === 'head') { armL = armR = 1.0; look = 0.55; }
          else if (p.act === 'kid') { armR = 1.3; look = 0.6; yaw = Math.PI - 0.2; }
          else if (p.act === 'hold') { armL = 0.35; armR = 1.3; look = 0.5; yaw = Math.PI + 0.25; }
          else { armR = 0.3; look = 0.5; }
        };
        const runPose = (cover) => {
          const md = p.pl[k].mode;
          const vx = md === 'flow' ? a.vx : md === 'run' ? p.pl[k].rx : p.pl[k].tx - a.x, vz = md === 'flow' ? a.vz : md === 'run' ? p.pl[k].rz : p.pl[k].tz - a.z;
          const tgt = Math.atan2(vx, vz);
          const u = clamp((lv - p.pl[k].tRun) / 0.45);
          let d = tgt - p.yaw0; d = Math.atan2(Math.sin(d), Math.cos(d));
          yaw = p.yaw0 + d * smooth(0, 1, u);
          walk = a.d * 2.4 + p.ph; stride = lerp(1.0, 1.6, clamp(a.sp / 3.4));
          look = -0.15; pitch = 0.1 * clamp(a.sp / 3.4);
          armL = cover ? 1.5 : 0.1;
          if (cover === 2) armR = 1.5;
        };
        const moving = a.phase === 'run';
        const still = a.phase !== 'run';
        const sway = (amp, fq) => amp * Math.sin(lv * fq + p.ph * 3);

        if (k === 0) {
          // the storm
          if (moving) runPose(p.cover ? 2 : 1);
          else if (a.phase === 'hid') { yaw = Math.atan2(-Math.sign(a.x), 0.4); look = -0.2; armL = armR = 1.5; sit = 0.5; pitch = 0.25; }
          else {
            // huddled: jacket over the head, bent over, flinching
            armL = armR = 1.55; look = -0.35; sit = 0.55 + 0.1 * Math.sin(lv * 2 + p.ph); pitch = 0.28; y = 0;
            yaw = p.yaw0 + Math.PI * 0.8 * (p.turn ? 1 : 0.2);
            roll = 0.03 * Math.sin(lv * 24 + p.ph * 7);
          }
          for (const b of BOLTS) { const t = lv - b.t; if (t > 0 && t < 0.5 && still) { const fl = Math.exp(-t / 0.18); sit = Math.min(0.95, sit + 0.35 * fl); pitch += 0.12 * fl; } }
        } else if (k === 1) {
          // the tornado
          const wind = f ? smooth(46, 12, Math.hypot(a.x - f.x, a.z - f.z)) : 0;
          if (moving) { runPose(p.cover ? 2 : 0); pitch = 0.18 + 0.1 * wind; }
          else if (a.phase === 'before') {
            idle();
            // the funnel: they stare, then it's too close
            const re = smooth(p.tReact, p.tReact + 0.5, lv);
            look = lerp(look, 0.7, re);
          } else if (a.phase === 'hid') { yaw = Math.atan2(-Math.sign(a.x), 0.4); look = -0.2; armL = armR = 1.45; sit = 0.5; pitch = 0.2; }
          else { idle(); }
          if (still && wind > 0.15) { const near = smooth(0.6, 0.95, wind); pitch = -0.16 * wind + 0.02; roll += sway(0.05 * wind, 9); armL = lerp(armL, 1.5, near * (p.cover ? 1 : 0.3)); armR = lerp(armR, 1.45, near * (p.cover ? 1 : 0)); look = lerp(look, -0.1, near); sit = Math.max(sit, 0.6 * near); }
        } else if (k === 2) {
          // the quake
          const sh = hz.shake || 0;
          const down = smooth(p.tFall, p.tFall + 0.7, lv);
          { const dC = a.x - crackXAt(a.z), clr = crackW(lv) + 1.0; if (Math.abs(dC) < clr && a.z >= crackTip(lv)) dx += Math.sign(dC || 1) * (clr - Math.abs(dC)) * smooth(0.95, 1.7, lv); }
          if (moving) { runPose(p.cover ? 1 : 0); roll += sh * 0.07 * Math.sin(lv * 13 + p.ph); pitch += 0.08; }
          else {
            idle();
            roll += sh * (0.1 + 0.05 * (p.ph % 1)) * Math.sin(lv * 14 + p.ph * 3);
            dx += sh * 0.09 * Math.sin(lv * 17 + p.ph * 5); dz += sh * 0.07 * Math.sin(lv * 13 + p.ph * 2);
            y += sh * 0.025 * Math.abs(Math.sin(lv * 19 + p.ph));
            armL = lerp(armL, 0.9 + 0.3 * Math.sin(lv * 6 + p.ph), 0.7 * sh); armR = lerp(armR, 0.9 + 0.3 * Math.cos(lv * 5 + p.ph), 0.7 * sh);
            if (p.fallKind < 0.55) { sit = lerp(sit, 0.95, down); pitch = lerp(pitch, 0.42, down); armL = armR = lerp(armL, 1.5, down); look = lerp(look, -0.35, down); }
            else if (p.fallKind < 0.8) { sit = lerp(sit, 1.0, down); pitch = lerp(pitch, 0.1, down); armL = lerp(armL, 0.55, down); armR = lerp(armR, 0.55, down); }
          }
        } else if (k === 3) {
          // the volcano
          const t1 = smooth(0.2, 0.7, lv);
          if (moving) { runPose(p.cover ? 0 : 0); armR = 1.35; pitch = 0.26; look = -0.3; }
          else { idle(); armR = lerp(armR, 1.35, t1); armL = lerp(armL, p.act === 'head' ? 1.4 : 0.3, t1); look = lerp(look, -0.25, t1); pitch = lerp(pitch, 0.2, t1);
            const cr = smooth(4.8, 5.8, lv) * (p.cover ? 1 : 0.4); sit = Math.max(sit, 0.7 * cr); armL = lerp(armL, 1.45, cr); yaw += Math.PI * 0.8 * smooth(5.0, 5.9, lv) * (p.turn ? 1 : 0.3); }
        } else if (k === 4) {
          // the tsunami
          if (moving) { runPose(p.cover ? 0 : 0); look = 0.0; pitch = 0.16; armL = armR = 0.12; }
          else if (a.phase === 'fell') {
            // down flat on their front (arms out to break it), then up on hands and knees
            yaw = Math.atan2(a.vx ?? 0, a.vz ?? 1);
            const dn = smooth(0, 0.3, a.tf), up = smooth(1.1, 1.7, a.tf);
            pitch = 1.42 * dn - 0.55 * up; sit = 0.85 * up; y = 0.1 * dn; armL = armR = 1.0 * dn - 0.3 * up; look = 0.4 * dn;
          } else {
            idle(); const e2 = smooth(2.6, 3.6, lv); armL = lerp(armL, 1.5, e2 * (p.act === 'head' ? 1 : 0.3)); look = lerp(look, 0.6, e2); if (p.act === 'point') armL = 1.3 + 0.1 * Math.sin(lv * 4 + p.ph);
            // (the few with no way through: crouch where they are, arms over their heads, facing it: turned to the camera, the arms
            // over the head point at the lens and read as a zombie's)
            const cr = smooth(3.6 + 0.3 * (p.ph % 1), 4.3 + 0.3 * (p.ph % 1), lv);
            sit = Math.max(sit, 0.7 * cr); armL = lerp(armL, 1.55, cr); armR = lerp(armR, 1.55, cr); look = lerp(look, -0.35, cr); pitch = lerp(pitch, 0.3, cr);
          }
        } else {
          // the asteroid
          idle();
          if (moving) { runPose(p.cover ? 2 : 1); }
          else {
            const sh = smooth(2.6 + p.ph * 0.05, 3.3 + p.ph * 0.05, lv);
            armR = lerp(armR, 1.45, sh); armL = lerp(armL, p.act === 'head' ? 1.5 : 0.5, sh); look = lerp(look, 0.0, sh);
            if (p.turn) yaw += Math.PI * 0.85 * smooth(3.3, 4.0, lv);
            const dn = smooth(p.tDown, p.tDown + 0.6, lv);
            sit = lerp(sit, 0.85, dn); pitch = lerp(pitch, 0.22, dn); armL = lerp(armL, 1.45, dn); armR = lerp(armR, 1.45, dn); look = lerp(look, -0.4, dn);
          }
        }
        crowd.pose(p.i, { x: a.x + dx, y: groundY(a.z) + y + (hz.liftAt ? hz.liftAt(a.x, a.z) : 0), z: a.z + dz, yaw, s: p.s, walk, stride, sit, pitch, roll, armL, armR, look });
      }
      crowd.commit();
    },
  };
}
