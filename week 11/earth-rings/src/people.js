// The people, three crowds (one per place), planned up front so nobody walks through anybody, jumps or changes size:
//   A (summer evening, the plaza): packed, most standing and looking up at the rings, filming, pointing, a cheer with arms
//     up in the first second; a few walking along the plaza (on lanes kept clear of the ones standing).
//   B (winter, the plaza): fewer, in dark coats, hunched with their hands tucked in; when the Sun goes out (2:52 PM) they
//     walk off, each along a straight line checked against everyone else (0.25 s steps): into the shops, up or down the
//     avenue, past you; nobody pops out of the picture while it's on them.
//   C (the harbour on the equator, dusk): along the quay rail, looking west at the line and up; a few step back when the
//     piece lands in the bay; at the boulder everyone ducks.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { CAM0, FX, PROM, ROAD_X, FOUNT, TREES, BENCHES, QUAY, groundY } from './layout.js';
import { rng, clamp, smooth, wobble, lerp } from './util.js';
import { B0, B_END, V_OUT, V_SPLASH, V_BURST, V_RUN, sceneOf } from './timeline.js';

const SHIRTS = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xc8d4e8, 0x8a5a8a, 0xf4a040, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x40b0b0];
const COATS = [0x1d2230, 0x24384a, 0x3a2a24, 0x5a1e22, 0x2a3a2a, 0x151515, 0x6a5a48, 0x8a2a2a, 0x2a4a7a, 0xc8a060, 0x4a4a50, 0xe0dcd0];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0xc9c2b6, 0x1a1a1a, 0x3a4a6a, 0xe8e2d6];

// where you stand in each place (main.js uses the same)
export const CAMS = [
  { x: 4.0, z: -53 },
  { x: 4.4, z: -58 },
  { x: 0.0, z: QUAY + 12 },
];

export const PEOPLE = [];
export function posAt(p, v) {
  let x = p.x, z = p.z;
  if (p.dir) { const d = p.dir * p.sp * (v - p.t0); z += d; return { x, z, sp: p.sp, d: Math.abs(d), vis: true, phase: 'walk' }; }
  if (p.leave !== undefined && v > p.leave) {
    const u = v - p.leave, d = p.ls * Math.max(0, u - 0.6 * (1 - Math.exp(-u / 0.6)));
    const L = p.lL, k = Math.min(d, L);
    return { x: x + p.lx * k, z: z + p.lz * k, sp: d < L ? p.ls : 0, d, vis: d < L - 0.05, phase: 'leave' };
  }
  let zb = z;
  if (p.back !== undefined && v > p.back) zb = z + smooth(p.back, p.back + 1.3, v) * 2.2;
  if (p.run !== undefined && v > p.run) {
    // (everyone on one side runs the same way at the same speed from the same moment, so nobody runs into anybody)
    const u = v - p.run, d = 3.6 * Math.max(0, u - 0.4 * (1 - Math.exp(-u / 0.4)));
    return { x: x + p.rx * d, z: zb, sp: 3.6, d, vis: true, phase: 'run' };
  }
  if (zb !== z) return { x, z: zb, sp: 0, d: zb - z, vis: true, phase: 'back' };
  return { x, z, sp: 0, d: 0, vis: true, phase: 'still' };
}

{
  const R = rng(5150);
  const STEPS = (a, b) => { const s = []; for (let v = a; v <= b; v += 0.25) s.push(v); return s; };
  // ---- A: the summer plaza ----
  {
    const cam = CAMS[0];
    const obst = [{ x: FOUNT.x, z: FOUNT.z, r: FOUNT.r + 0.45 }, ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.85 })), ...BENCHES.map((b) => ({ x: b.x, z: b.z, r: 1.25 })), { x: cam.x, z: cam.z, r: 2.6 }, { x: 4.2, z: -56.5, r: 2.6 }, { x: 4.4, z: -58, r: 2.6 }];
    const LANES = [-3.4, 17.2, -17.2, 19.3, -19.3];
    const placed = [];
    const free = (x, z, r = 0.78) => !obst.some((o) => (x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) && !placed.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < r * r);
    // in front of you (hand placed): ahead, right, act, scale
    const NEAR = [[2.3, -1.6, 'phone', 1.0], [3.0, 1.2, 'wow', 0.96], [3.9, -2.7, 'point', 1.02], [4.6, 0.1, 'phone', 0.98], [4.2, 2.5, 'kid', 0.62],
      [4.3, 3.1, 'hold', 1.0], [5.9, -1.4, 'wow', 0.95], [3.2, -3.6, 'look', 0.97], [6.8, 2.2, 'phone', 1.0], [7.6, -0.6, 'point', 0.96], [6.4, 3.7, 'look', 1.0], [8.6, -2.9, 'phone', 1.0]];
    for (const [a, r, act, s] of NEAR) { const p = { sc: 0, x: cam.x + r, z: cam.z - a - 4.5, act, s }; placed.push(p); PEOPLE.push(p); }
    const areas = [[-6.3, 6.3, -95, 3, 230], [-6.3, 6.3, 9.5, 30, 40], [-FX + 0.8, -ROAD_X - 0.6, -95, 25, 70], [ROAD_X + 0.6, FX - 0.8, -95, 25, 70]];
    for (const [x0, x1, z0, z1, n] of areas) {
      let k = 0;
      for (let t = 0; t < n * 30 && k < n; t++) {
        const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
        if (LANES.some((l) => Math.abs(x - l) < 0.75)) continue;
        // (keep the line down the avenue to the rings clear right in front of you)
        if (z < cam.z - 2 && z > cam.z - 22 && Math.abs(x - cam.x) < 0.4 + (cam.z - z) * 0.02) continue;
        if (!free(x, z)) continue;
        const r = R();
        const p = { sc: 0, x, z, s: R() < 0.07 ? 0.66 : 0.92 + R() * 0.16, act: r < 0.38 ? 'phone' : r < 0.55 ? 'point' : r < 0.72 ? 'wow' : 'look' };
        placed.push(p); PEOPLE.push(p); k++;
      }
    }
    // walkers along the lanes, both ways (spaced so they never meet head on in the same lane)
    for (const lx of LANES) for (let k = 0; k < 7; k++) {
      const dir = (k + Math.round(lx)) % 2 ? 1 : -1, x = lx + (dir > 0 ? 0.32 : -0.32);
      const z = -90 + k * 13 + R() * 5;
      const p = { sc: 0, x, z, dir, sp: 1.15 + R() * 0.3, t0: 0, act: 'walk', s: 0.92 + R() * 0.14 };
      // (none walk into you: the lane near you is to your side)
      if (Math.abs(x - cam.x) < 1.6) continue;
      PEOPLE.push(p);
    }
  }
  // ---- B: winter in the plaza ----
  {
    const cam = CAMS[1];
    const obst = [{ x: FOUNT.x, z: FOUNT.z, r: FOUNT.r + 0.5 }, ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.85 })), ...BENCHES.map((b) => ({ x: b.x, z: b.z, r: 1.25 })), { x: cam.x, z: cam.z, r: 1.5 }];
    const steps = STEPS(B0 - 0.6, B_END + 2), NS = steps.length;
    const TX = [], TZ = [];
    const fits = (p) => {
      for (let k = 0; k < NS; k++) {
        const a = posAt(p, steps[k]);
        if (!a.vis) break;
        if (obst.some((o) => (a.x - o.x) ** 2 + (a.z - o.z) ** 2 < o.r * o.r)) return false;
        for (let q = 0; q < TX.length; q++) { const dx = a.x - TX[q][k], dz = a.z - TZ[q][k]; if (dx * dx + dz * dz < 0.6) return false; }
      }
      return true;
    };
    const keep = (p) => { const tx = new Float32Array(NS), tz = new Float32Array(NS); for (let k = 0; k < NS; k++) { const a = posAt(p, steps[k]); tx[k] = a.vis ? a.x : 1e5; tz[k] = a.vis ? a.z : 1e5; } TX.push(tx); TZ.push(tz); };
    const areas = [[-6.3, 6.3, -70, -3, 110], [-FX + 0.8, -ROAD_X - 0.6, -80, 0, 30], [ROAD_X + 0.6, FX - 0.8, -80, 0, 30]];
    for (const [x0, x1, z0, z1, n] of areas) {
      let k = 0;
      for (let t = 0; t < n * 40 && k < n; t++) {
        const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
        const p = { sc: 1, x, z, s: R() < 0.06 ? 0.68 : 0.92 + R() * 0.16, act: R() < 0.35 ? 'shield' : 'cold' };
        // when the Sun goes out they leave: into a shop door, or down the avenue (away from you), within a few seconds
        p.leave = V_OUT + 0.3 + R() * 2.2;
        const side = Math.abs(x) > PROM;
        let tx, tz;
        if (side || R() < 0.45) { tx = Math.sign(x || 1) * (FX + 0.9); tz = z + (R() - 0.5) * 6; }
        else { tx = x + (R() - 0.5) * 3; tz = z - 60; }
        const L = Math.hypot(tx - x, tz - z);
        Object.assign(p, { lx: (tx - x) / L, lz: (tz - z) / L, lL: L, ls: 1.4 + R() * 0.5 });
        if ((x - cam.x) ** 2 + (z - cam.z) ** 2 < 4) continue;
        let ok = false;
        for (let tr = 0; tr < 4 && !ok; tr++) { if (fits(p)) ok = true; else p.leave += 0.5; }
        if (!ok) continue;
        keep(p); PEOPLE.push(p); k++;
      }
    }
  }
  // ---- C: the quay on the equator ----
  {
    const cam = CAMS[2];
    const placed = [];
    // (a clear wedge in front of you, so the bay and the line stay in view)
    const free = (x, z, r = 0.8) => !placed.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < r * r) && (x - cam.x) ** 2 + (z - cam.z) ** 2 > 2.6 * 2.6 && !(z < cam.z - 0.5 && z > QUAY + 2.5 && Math.abs(x - cam.x) < 0.7 + 0.1 * (cam.z - z));
    const NEAR = [[2.4, -2.2, 'phone', 1.0], [3.2, 2.4, 'point', 0.97], [4.4, -3.0, 'look', 1.02], [5.0, 3.6, 'kid', 0.62], [5.1, 4.2, 'hold', 1.0], [6.6, -3.4, 'wow', 0.98]];
    for (const [a, r, act, s] of NEAR) { const p = { sc: 2, x: cam.x + r, z: cam.z - a, act, s }; if (free(p.x, p.z, 0.5)) { placed.push(p); PEOPLE.push(p); } }
    let k = 0;
    for (let t = 0; t < 9000 && k < 230; t++) {
      const x = -48 + R() * 96, z = QUAY + 1.0 + Math.pow(R(), 1.3) * 24;
      if (Math.abs(x) > 5.3 && Math.abs(x) < 6.5 && z > QUAY + 9) continue;
      if (z < cam.z - 2 && Math.abs(x - cam.x) < 1.2) continue;
      if (!free(x, z)) continue;
      const r = R();
      const p = { sc: 2, x, z, s: R() < 0.07 ? 0.66 : 0.92 + R() * 0.16, act: r < 0.4 ? 'phone' : r < 0.6 ? 'point' : 'look' };
      // (the ones at the rail step back from the edge when the piece hits the bay)
      if (z < QUAY + 4 && R() < 0.6) p.back = V_SPLASH + 0.15 + R() * 0.5;
      placed.push(p); PEOPLE.push(p); k++;
    }
    // packed close in front of you, between you and the rail
    for (let t = 0, k2 = 0; t < 6000 && k2 < 70; t++) {
      const x = cam.x - 9 + R() * 18, z = QUAY + 1.0 + R() * (cam.z - QUAY - 3.5);
      
      if (!free(x, z, 0.85)) continue;
      const r = R();
      const p = { sc: 2, x, z, s: R() < 0.08 ? 0.66 : 0.92 + R() * 0.16, act: r < 0.45 ? 'phone' : r < 0.65 ? 'point' : 'look' };
      if (z < QUAY + 4 && R() < 0.6) p.back = V_SPLASH + 0.15 + R() * 0.5;
      placed.push(p); PEOPLE.push(p); k2++;
    }
  }
  PEOPLE.forEach((p, i) => {
    p.i = i;
    p.shirt = p.sc === 1 ? COATS[Math.floor(R() * COATS.length)] : SHIRTS[Math.floor(R() * SHIRTS.length)];
    p.pants = PANTS[Math.floor(R() * PANTS.length)];
    p.skin = SKIN[Math.floor(R() * SKIN.length)];
    p.hair = p.sc === 1 && R() < 0.5 ? [0x2a2a30, 0x8a2a2a, 0x3a5a8a, 0xd8d0c0][Math.floor(R() * 4)] : HAIR[Math.floor(R() * HAIR.length)];
    p.sleeves = p.sc === 1 ? true : R() < 0.25;
    p.ph = R() * 10;
    // facing: A and B toward the rings (south: -z), C west over the water (-z)
    p.yaw0 = Math.PI + (R() - 0.5) * 0.7;
    p.duck = V_RUN + 0.3 + R() * 0.8;
    if (p.sc === 2 && p.z < QUAY + 5 && Math.abs(p.x - CAMS[2].x) > 3.5) { p.run = V_RUN; p.rx = Math.sign(p.x - CAMS[2].x); }
  });
}

export function makePeople(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  for (const p of PEOPLE) crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves);
  return {
    crowd, mat,
    frame(v) {
      const sc = sceneOf(v);
      for (const p of PEOPLE) {
        if (p.sc !== sc) { crowd.pose(p.i, { x: 0, y: 0, z: 0, visible: false }); continue; }
        const a = posAt(p, v);
        if (!a.vis) { crowd.pose(p.i, { x: 0, y: 0, z: 0, visible: false }); continue; }
        let yaw = p.yaw0 + wobble(v * 0.35, p.ph) * 0.12, walk = 0, stride = 0, armL = 0, armR = 0, look = 0.45, pitch = 0, sit = 0;
        if (a.phase === 'run') {
          const tgt = p.rx > 0 ? Math.PI / 2 : -Math.PI / 2, u = clamp((v - p.run) / 0.4);
          let dy = tgt - p.yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          crowd.pose(p.i, { x: a.x, y: groundY(a.z), z: a.z, yaw: p.yaw0 + dy * smooth(0, 1, u), s: p.s, walk: a.d * 2.4 + p.ph, stride: 1.5, sit: 0, pitch: 0.1, roll: 0, armL: 1.5, armR: 0.2, look: 0.1 });
          continue;
        }
        if (a.phase === 'walk') { yaw = p.dir > 0 ? 0 : Math.PI; walk = a.d * 4.0 + p.ph; stride = 1; look = 0.25; armL = 0.12; }
        else if (a.phase === 'leave') {
          const tgt = Math.atan2(p.lx, p.lz), u = clamp((v - p.leave) / 0.6);
          let dy = tgt - p.yaw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
          yaw = p.yaw0 + dy * smooth(0, 1, u); walk = a.d * 3.4 + p.ph; stride = 1.05; look = -0.1; armL = 0.55; armR = 0.55; pitch = 0.08;
        } else {
          const act = p.act;
          if (act === 'phone') { armR = 1.12; armL = 0.35; look = 0.5; }
          else if (act === 'point') { armL = 1.2 + 0.15 * Math.sin(v * 0.9 + p.ph); look = 0.55; }
          else if (act === 'wow') {
            // the cheer in the first second, then a hand up now and then
            const up = p.sc === 0 ? 1 - smooth(1.2, 2.2, v + 0.3 * (p.ph % 1)) : 0;
            armL = armR = lerp(0.3, 1.6, up); look = 0.6;
          } else if (act === 'kid') { armR = 1.4; look = 0.65; yaw = Math.PI - 0.2; }
          else if (act === 'hold') { armL = 0.35; armR = 1.25; look = 0.5; yaw = Math.PI + 0.25; }
          else if (act === 'look') { look = 0.65; armL = 0.1; armR = 0.1; if (p.sc === 0 && (p.ph % 1) < 0.65) armR = 1.12 * smooth(3.6 + (p.ph % 1) * 3, 4.2 + (p.ph % 1) * 3, v); }
          else if (act === 'shield') { armR = 1.32; look = 0.5; pitch = -0.02; }
          else if (act === 'cold') { armL = 0.62; armR = 0.62; look = 0.15 + 0.1 * Math.sin(v * 0.4 + p.ph); pitch = 0.1; }
          // the cheer on frame 0: in A most people's arms go up
          if (p.sc === 0 && act !== 'kid' && v < 2.4 && (p.ph % 1) < 0.45) { const up = 1 - smooth(1.0, 2.2, v + 0.4 * (p.ph % 1)); armL = Math.max(armL, 1.6 * up); armR = Math.max(armR, 1.6 * up); }
          if (a.phase === 'back') { yaw = p.yaw0; look = 0.3; armL = Math.max(armL, 0.9); }
          // C: a flinch when the piece hits the bay (arms up, leaning back)
          if (p.sc === 2) { const f = smooth(V_SPLASH + 0.05, V_SPLASH + 0.25, v) * (1 - smooth(V_SPLASH + 0.9, V_SPLASH + 1.6, v)); armL = lerp(armL, 1.3, f); armR = lerp(armR, 1.2, f); pitch -= 0.12 * f; }
          // C: everyone ducks as the boulder comes over
          if (p.sc === 2) { const dk = smooth(p.duck, p.duck + 0.7, v); sit = 0.55 * dk; pitch += 0.35 * dk; armL = lerp(armL, 1.55, dk); armR = lerp(armR, 1.55, dk); look = lerp(look, 0.35, dk); }
        }
        crowd.pose(p.i, { x: a.x, y: groundY(a.z), z: a.z, yaw, s: p.s, walk, stride, sit, pitch, roll: 0, armL, armR, look });
      }
      crowd.commit();
    },
  };
}
