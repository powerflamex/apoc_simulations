// The crowd, planned up front for the whole video so nobody walks through anybody.
//   - five people right by you at the top of the steps (two at the frame's edges, three a step or two down): they stay to the end
//   - the steps: people sitting and standing on them, packed
//   - the lower quay: at the railing, round the cafe tables, by the fountain
// One move: at 0:19.6 the pull drags everyone toward the water: the ones on the lower quay's front half back away from the edge,
// up toward the steps (each waits until its way is clear). Everyone else stays put and reacts.
// The reactions, a new one every ~3 s (each person a little off the beat): point and film, a scream; lean over and point down at
// the draining harbour; stagger and grab each other in the first quake; point at the crane going over; look up at the meteors,
// then duck from the burst; film the aurora; the blackout: phone torches come on; stare at the Red Spot; the second quake: down,
// arms over heads; the pull: lean back, brace, sit down; point at the sea standing up and the tower; hands on heads; the burning
// sky: an arm over the eyes, then backs to it, crouched. Nobody is ever shown hurt.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { CAM0, CAFE, FOUNT, TABLES, QUAY, STEP_TOP, STEP_BOT, STEP_RUN, LOW_Y, CAR, groundY } from './layout.js';
import { rng, clamp, smooth, wobble, lerp } from './util.js';
import { VIDEO_DURATION, B } from './timeline.js';
import { dropAt } from './land.js';
const gxOf = (p, a) => a.x;

const SHIRTS = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xc8d4e8, 0x8a5a8a, 0xf4a040, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x40b0b0];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0xc9c2b6, 0x1a1a1a, 0x3a4a6a, 0xe8e2d6];
const TAU = 0.35;
const runD = (sp, u) => (u <= 0 ? 0 : sp * (u - TAU * (1 - Math.exp(-u / TAU))));
export const PEOPLE = [];
// where p is at time v: its moves run one after another, each from where the last one ended
export function posAt(p, v) {
  let x = p.x, z = p.z, dAll = 0;
  for (const m of p.moves || []) {
    if (v < m.t) break;
    const L = Math.hypot(m.tx - x, m.tz - z), d = Math.min(runD(m.rs, v - m.t), L), q = L > 0 ? d / L : 1;
    if (d < L - 0.01) return { x: x + (m.tx - x) * q, z: z + (m.tz - z) * q, moving: true, d: dAll + d, sp: m.rs * (1 - Math.exp(-(v - m.t) / TAU)), dir: [(m.tx - x) / (L || 1), (m.tz - z) / (L || 1)], mv: m };
    dAll += L; x = m.tx; z = m.tz;
  }
  return { x, z, moving: false, d: dAll };
}

{
  const R = rng(7070);
  const add = (p) => { p.i = PEOPLE.length; PEOPLE.push(p); return p; };
  const clear = (x, z, r = 0.62) => PEOPLE.every((q) => (x - q.x) ** 2 + (z - q.z) ** 2 > r * r);
  const inCafe = (x, z) => x > CAFE.x0 - 0.6 && x < CAFE.x1 + 0.6 && z > CAFE.z0 - 0.6 && z < CAFE.z1 + 0.6;
  const inFount = (x, z) => Math.hypot(x - FOUNT.x, z - FOUNT.z) < FOUNT.r + 0.55;
  const nearTable = (x, z) => TABLES.some((t) => Math.hypot(x - t.x, z - t.z) < 1.55);
  // ---- right by you (they stay to the end) ----
  for (const [x, z, act, s] of [[-1.02, -2.95, 'phone', 1.0], [1.12, -3.35, 'point', 1.03], [0.42, -5.15, 'hold', 0.98], [-0.62, -6.4, 'head', 1.0], [1.55, -6.0, 'phone', 0.96]]) add({ x, z, act, s, near: true });
  // a child with the one holding hands
  add({ x: 0.85, z: -5.05, act: 'kid', s: 0.62, near: true });
  // ---- the steps: sitting on the front edges of the treads, some standing; packed, a gap down the middle so you see past ----
  for (let k = 2; k <= 8; k++) {
    const zEdge = STEP_TOP - (k - 1) * STEP_RUN;            // the tread's near edge (its top: -(k-1) * rise... the step above)
    const zc = STEP_TOP - (k - 0.5) * STEP_RUN;
    for (let x = -11; x <= 11; x += 0.62 + R() * 0.5) {
      // (an open lane down the middle, beside the handrail, so you see down the steps to the quay)
      const dz = CAM0.z - zc, half = 1.0 + dz * 0.045;
      if (Math.abs(x) < half) continue;
      const sitting = R() < 0.55;
      const z = sitting ? zEdge - 0.3 : zc + (R() - 0.5) * 0.5;
      if (!clear(x, z, 0.6)) continue;
      add({ x: x + (R() - 0.5) * 0.2, z, act: sitting ? 'sit' : R() < 0.45 ? 'point' : R() < 0.6 ? 'phone' : 'look', s: R() < 0.07 ? 0.66 : 0.92 + R() * 0.16, sitting });
    }
  }
  // ---- the lower quay ----
  const areas = [
    [-13, 13, QUAY + 0.9, QUAY + 2.6, 13, 'rail'],
    [-30, -13, QUAY + 0.9, QUAY + 2.6, 14, 'rail'], [13, 30, QUAY + 0.9, QUAY + 2.6, 14, 'rail'],
    [-30, 30, QUAY + 2.6, STEP_BOT - 0.6, 56],
  ];
  for (const [x0, x1, z0, z1, n, tag] of areas) {
    let placed = 0;
    for (let t = 0; t < n * 30 && placed < n; t++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (inCafe(x, z) || inFount(x, z) || nearTable(x, z) || !clear(x, z, 0.62)) continue;
      if (Math.abs(x - CAR.x) < 1.7 && z < CAR.z + 2.8) continue;                      // (round the police car)
      add({ x, z, act: R() < 0.4 ? 'point' : R() < 0.55 ? 'phone' : R() < 0.5 ? 'head' : 'look', s: R() < 0.06 ? 0.66 : 0.92 + R() * 0.16, rail: tag === 'rail' });
      placed++;
    }
  }
  PEOPLE.forEach((p) => {
    p.shirt = SHIRTS[Math.floor(R() * SHIRTS.length)];
    p.pants = PANTS[Math.floor(R() * PANTS.length)];
    p.skin = SKIN[Math.floor(R() * SKIN.length)];
    p.hair = HAIR[Math.floor(R() * HAIR.length)];
    p.sleeves = R() < 0.3;
    p.ph = R();
    p.yaw0 = Math.PI + (R() - 0.5) * 0.5 + (p.x - CAM0.x) * -0.004;
    p.side = R() < 0.5 ? -1 : 1;
    p.turn = R() < 0.45;
    p.cover = R() < 0.6;
    p.down = R();
    p.torch = R() < 0.35;
  });
  // ---- the moves ----
  PEOPLE.forEach((p) => { p.moves = []; });
  // 0:19.5 the ones right by you are dragged a step down toward the water (they grab the handrail and each other)
  for (const p of PEOPLE) if (p.near) p.moves.push({ t: B.slide + 0.1 + p.ph * 0.2, tx: p.x, tz: p.z - 1.3, rs: 1.1, drag: true });
  // 0:17.5 after the quake the lower quay's middle (the furniture's and the police car's way to the water) and its front half clear:
  // everyone there goes to a free spot at the sides (on their own side), each waiting until its way is clear
  const STEPS = []; for (let v = 17.0; v <= B.run; v += 0.1) STEPS.push(v);
  const strip = (p) => p.z < STEP_BOT - 0.2 && !p.near && (Math.abs(p.x) < 5.6 || (p.z < QUAY + 8.5 && Math.abs(p.x) < 13));
  const movers = PEOPLE.filter(strip).sort((a, b) => b.z - a.z);           // (the ones nearest the steps go first)
  const planned = PEOPLE;                     // (the ones not yet planned count where they stand)
  const slots = [];
  for (let z = STEP_BOT - 0.7; z > QUAY + 9.6; z -= 0.72) for (let x = 5.9; x <= 24; x += 0.72) for (const sd of [-1, 1]) {
    const xx = sd * x + (R() - 0.5) * 0.15, zz = z + (R() - 0.5) * 0.15;
    if (inCafe(xx, zz) || inFount(xx, zz)) continue;
    slots.push({ x: xx, z: zz, used: false });
  }
  // (static things in the way until the slide: the tables and chairs, the car, the fountain, the cafe)
  const blocked = (x, z, v) => (v < B.slide && (TABLES.some((t) => Math.hypot(x - t.x, z - t.z) < 1.2) || (Math.abs(x - CAR.x) < 1.4 && z < CAR.z + 2.8 && z > CAR.z - 2.8))) || inFount(x, z) || inCafe(x, z);
  const ok = (p) => {
    for (const v of STEPS) {
      const a = posAt(p, v);
      if (a.moving && blocked(a.x, a.z, v)) return false;
      for (const q of planned) { if (q === p) continue; const b = posAt(q, v); if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 0.3) return false; }
    }
    return true;
  };
  for (const p of movers) {
    const cand = slots.filter((s) => !s.used && Math.sign(s.x) === Math.sign(p.x || 1)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 40);
    let done = false;
    for (const sl of cand) {
      for (let d = 0; d < (p.z < QUAY + 4 ? 5.0 : 3.7) && !done; d += 0.4) {
        p.moves = [{ t: B.quake2 + 0.5 + p.ph * 0.4 + d, tx: sl.x, tz: sl.z, rs: 1.8 + 0.7 * p.ph }];
        if (ok(p)) { done = true; sl.used = true; }
      }
      if (done) break;
    }
    // (no free spot within reach: along the railing and away to the far ends of the quay, out of the picture)
    for (let k = 0; k < 16 && !done; k++) {
      const sd = Math.sign(p.x || 1) * (k % 4 === 3 ? -1 : 1);
      const tx = sd * (14 + (k >> 1) * 0.9 + R()), tz = QUAY + 1.6 + (k % 3) * 0.8;
      for (let d = 0; d < 3.7 && !done; d += 0.4) {
        p.moves = [{ t: B.quake2 + 0.5 + p.ph * 0.4 + d, tx, tz, rs: 2.0 + 0.6 * p.ph }];
        if (ok(p)) done = true;
      }
    }
    if (!done) p.moves = [];
    p.cleared = done;
  }
  // (anyone boxed in by the cafe and the car with no way out of the furniture's path in time is left out of the crowd)
  for (let i = PEOPLE.length - 1; i >= 0; i--) { const p = PEOPLE[i]; if (strip(p) && !p.cleared && (Math.abs(p.x) < 5.8 || p.z < QUAY + 8.5)) PEOPLE.splice(i, 1); }
  PEOPLE.forEach((p, i) => { p.i = i; });
  // 0:37.6 everyone runs up the steps toward you and past you, in one flow: the same speed for all, the nearest starting first, a
  // parting round the camera. The ones on the steps' inner columns cut into the open lane and come straight up it at the lens (each
  // waits until its way is clear), so the picture is full of people running at you while the wall comes
  const T0 = B.run, T1 = 41.6;
  const RS = []; for (let v = T0; v <= T1; v += 0.1) RS.push(v);
  const lane = PEOPLE.filter((p) => !p.near && p.z < STEP_TOP - 0.3 && p.z > STEP_BOT - 0.2 && Math.abs(p.x) < 4.2).sort((a, b) => b.z - a.z);
  const flowRun = (p) => { const e = posAt(p, T0 - 0.01); const tx = e.x + Math.sign(e.x || 1) * Math.max(0, 1.45 - Math.abs(e.x));
    return { t: T0 + Math.max(0, -e.z) * 0.06 + p.ph * 0.04, tx, tz: 45.0, rs: 3.3, run: true }; };
  // first everyone in the one flow (consistent among themselves), then the inner ones switched into the lane where the way is clear
  for (const p of PEOPLE) p.moves.push(flowRun(p));
  const clearOf = (p) => {
    for (const v of RS) { const a = posAt(p, v); for (const q of PEOPLE) { if (q === p || (q.near && p.near)) continue; const b = posAt(q, v); if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 0.36) return false; } }
    return true;
  };
  for (const p of lane) {
    const keepMoves = p.moves;
    const base = p.moves.slice(0, -1);
    const e = posAt(p, T0 - 0.01);
    let done = false;
    for (let k = 0; k < 6 && !done; k++) {
      const lx = Math.sign(e.x || 1) * (0.55 + 0.18 * k);
      for (let d = 0; d < 1.6 && !done; d += 0.2) {
        const t = T0 + Math.max(0, -e.z) * 0.04 + d;
        p.moves = [...base, { t, tx: lx, tz: e.z + 1.2, rs: 2.6, run: true }, { t: t + Math.hypot(lx - e.x, 1.2) / 2.6 + 0.15, tx: lx, tz: 45.0, rs: 3.2, run: true }];
        if (clearOf(p)) done = true;
      }
    }
    if (!done) p.moves = keepMoves;
  }
}

export function makePeople(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  for (const p of PEOPLE) crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves);
  const hand = new THREE.Vector3();
  const api = {
    crowd, torches: [],
    frame(v, s) {
      const hz = s.hz || {};
      const sh = hz.quake || 0;
      api.torches.length = 0;
      for (const p of PEOPLE) {
        const a = posAt(p, v);
        // (the ones on the front strip are gone before it drops; anyone still there would ride it down)
        const o = p.ph * 0.45;
        const ph = (t0, len = 0.5) => smooth(t0 + o, t0 + o + len, v);
        let yaw = p.yaw0 + wobble(v * 0.35, p.ph * 10) * 0.1, walk = 0, stride = 0, armL = 0, armR = 0, look = 0.5, pitch = 0, roll = 0, sit = 0, y = 0, dx = 0, dz = 0;
        // --- 0:00 point and film (one arm), hands on heads, a kid held by the hand ---
        if (p.act === 'point') { armL = 1.1 + 0.06 * Math.sin(v * 3 + p.ph * 9); armR = 0.12; look = 0.7; }
        else if (p.act === 'phone') { armR = 1.3; armL = 0.25; look = 0.6; }
        else if (p.act === 'head') { armL = 0.15; armR = 1.25; look = 0.6; pitch = -0.08; }
        else if (p.act === 'kid') { armR = 0.5; armL = 0.1; look = 0.8; }
        else if (p.act === 'hold') { armL = 0.45; armR = 1.25; look = 0.6; }
        else if (p.act === 'sit') { sit = 1; armL = 0.2; armR = p.ph > 0.5 ? 1.2 : 0.2; look = 0.7; }
        else { armR = 0.12; look = 0.7; pitch = -0.04; }
        if (p.sitting) sit = 1;
        // --- 0:02.6 the harbour drains: lean forward, look and point down at it, turn to each other ---
        {
          const k = ph(2.6) * (1 - ph(4.3, 0.25));
          yaw += k * (p.turn ? 0.5 * p.side : 0.12 * p.side);
          look = lerp(look, -0.2, k); pitch = lerp(pitch, 0.12, k);
          armL = lerp(armL, p.act === 'phone' ? 0.25 : 0.9, k);
        }
        // --- 0:04.3 the first jolt: stagger, grab each other, bend over (arms over heads for some) ---
        {
          const k = ph(B.quake1, 0.25) * (1 - ph(B.crane - 0.2, 0.4));
          const st = Math.exp(-Math.max(0, v - B.quake1 - o) / 1.0) * k;
          roll += 0.14 * st * Math.sin(v * 13 + p.ph * 20); dx += 0.12 * st * Math.sin(v * 9 + p.ph * 13);
          armL = lerp(armL, p.cover ? 1.5 : 0.7, k); armR = lerp(armR, p.cover ? 1.5 : 0.6, k);
          look = lerp(look, -0.3, k); pitch = lerp(pitch, 0.38, k); sit = Math.max(sit, lerp(0, 0.35 + 0.3 * p.down, k));
          yaw += k * (p.turn ? 0.35 * p.side : 0);
        }
        // --- 0:06.6 the crane goes over: up, turned to the left, pointing at it ---
        {
          const k = ph(B.crane + 0.2, 0.5) * (1 - ph(B.ring + 0.3, 0.4));
          yaw += k * (-0.45 - 0.2 * p.ph);
          armL = lerp(armL, p.act === 'phone' ? 0.2 : 1.15, k); armR = lerp(armR, p.act === 'phone' ? 1.3 : 0.15, k);
          look = lerp(look, 0.3, k); pitch = lerp(pitch, -0.05, k);
        }
        // --- 0:08.3 the meteors: heads up, an arm up at them ---
        {
          const k = ph(B.ring + 0.3, 0.5) * (1 - ph(B.fireball, 0.2));
          look = lerp(look, 1.0, k); armL = lerp(armL, p.turn ? 1.5 : 0.2, k); armR = lerp(armR, p.act === 'phone' ? 1.45 : 0.15, k); pitch = lerp(pitch, -0.1, k);
        }
        // --- 0:09.8 the burst: duck, arms over heads, turned half away ---
        {
          const k = ph(B.fireball + 0.1, 0.25) * (1 - ph(B.aurora - 0.2, 0.5));
          yaw += k * (p.turn ? 0.55 * p.side : 0.2 * p.side);
          sit = Math.max(sit, lerp(0, 0.5 + 0.4 * p.down, k)); pitch = lerp(pitch, 0.45, k);
          armL = lerp(armL, 1.5, k); armR = lerp(armR, p.cover ? 1.5 : 0.6, k); look = lerp(look, -0.45, k);
        }
        // --- 0:12 the aurora: up again, filming the sky ---
        {
          const k = ph(B.aurora + 0.2, 0.6) * (1 - ph(B.blackout + 0.6, 0.4));
          look = lerp(look, 0.95, k); armR = lerp(armR, 1.4, k); armL = lerp(armL, 0.2, k); pitch = lerp(pitch, -0.12, k);
        }
        // --- 0:14 the lights go out: they look round at the dark city, torches on ---
        {
          const k = ph(B.blackout + 0.7, 0.5) * (1 - ph(B.quake2, 0.25));
          yaw += k * (p.turn ? 0.9 * p.side : 0.3 * p.side);
          look = lerp(look, 0.2, k); armR = lerp(armR, 1.1, k); armL = lerp(armL, 0.3, k);
        }
        // --- 0:15.5 the Red Spot on the skyline: they stand still and stare, holding on to each other ---
        {
          const k = ph(15.6, 0.6) * (1 - ph(B.quake2, 0.25));
          yaw = lerp(yaw, p.yaw0, k * 0.8); look = lerp(look, 0.55, k); armL = lerp(armL, p.turn ? 0.75 : 0.15, k); armR = lerp(armR, p.act === 'phone' ? 1.3 : 0.2, k);
        }
        // --- 0:17 the second quake: thrown about, down, arms over heads (the ones on the steps' left side go down with it) ---
        {
          const k = ph(B.quake2, 0.2) * (1 - ph(B.quake2 + 1.6, 0.4));
          const st = Math.exp(-Math.max(0, v - B.quake2 - o) / 0.9) * k;
          roll += 0.22 * st * Math.sin(v * 12 + p.ph * 20); dx += 0.18 * st * Math.sin(v * 9 + p.ph * 7);
          sit = Math.max(sit, lerp(0, 0.6 + 0.3 * p.down, k)); pitch = lerp(pitch, 0.45, k);
          armL = lerp(armL, 1.5, k); armR = lerp(armR, p.cover ? 1.5 : 0.7, k); look = lerp(look, -0.45, k);
        }
        // --- 0:18.6 up again, looking round at the cracked steps and the folded cafe, a hand on the next shoulder ---
        {
          const k = ph(B.quake2 + 1.6, 0.4) * (1 - ph(B.slide, 0.25));
          yaw += k * (p.turn ? 0.5 * p.side : 0.15 * p.side); look = lerp(look, -0.1, k); armL = lerp(armL, p.turn ? 0.8 : 0.2, k); armR = lerp(armR, 0.3, k);
        }
        // --- 0:19.4 the pull: leaning back hard against it, grabbing the handrail and each other; a few fall and slide ---
        {
          const k = ph(B.slide, 0.3) * (1 - ph(B.boats - 0.3, 0.4));
          const fall = p.near && p.ph > 0.55 ? smooth(B.slide + 0.4, B.slide + 0.9, v) * (1 - smooth(B.slide + 2.4, B.slide + 3.2, v)) : 0;
          pitch = lerp(pitch, -0.38 - 0.08 * p.down, k); sit = lerp(sit, p.sitting ? 0.95 : 0.25 + 0.2 * p.down, k);
          armL = lerp(armL, Math.abs(gxOf(p, a)) < 1.0 ? 0.95 : 0.8, k); armR = lerp(armR, p.turn ? 0.9 : 0.5, k); look = lerp(look, 0.1, k);
          yaw += k * 0.25 * Math.sign(-gxOf(p, a) || 1) * (Math.abs(gxOf(p, a)) < 1.3 ? 1 : 0);
          roll += k * 0.08 * Math.sin(v * 2.4 + p.ph * 9);
          sit = lerp(sit, 1.0, fall); pitch = lerp(pitch, -0.9, fall); armL = lerp(armL, 1.2, fall); armR = lerp(armR, 1.2, fall);
        }
        // --- 0:23 the bay slides away: up, pointing out at the boats going, turned to each other ---
        {
          const k = ph(B.boats, 0.4) * (1 - ph(B.block - 0.2, 0.3));
          look = lerp(look, 0.15, k); pitch = lerp(pitch, -0.12, k); sit = lerp(sit, p.sitting ? 1 : 0.1, k);
          armL = lerp(armL, p.act === 'phone' ? 0.2 : 1.1, k); armR = lerp(armR, p.act === 'phone' ? 1.35 : 0.15, k);
          yaw += k * (p.turn ? 0.4 * p.side : 0.08 * p.side);
        }
        // --- 0:26.5 the block on the left sheds its front: they flinch away from it, a hand to the head, turned toward it ---
        {
          const k = ph(B.block + 0.2, 0.3) * (1 - ph(B.split, 0.3));
          yaw += k * 0.5; look = lerp(look, 0.35, k); pitch = lerp(pitch, -0.2, k);
          armL = lerp(armL, p.cover ? 1.45 : 0.2, k); armR = lerp(armR, p.cover ? 0.3 : 1.3, k);
          dz += k * 0.25 * smooth(B.block, B.block + 1, v);
        }
        // --- 0:28 the quay tears off: they back away from it, looking down at it, arms out ---
        {
          const k = ph(B.split + 0.1, 0.3) * (1 - ph(B.touch, 0.15));
          look = lerp(look, -0.35, k); pitch = lerp(pitch, -0.25, k); armL = lerp(armL, 0.6, k); armR = lerp(armR, 0.6, k);
          dz += k * 0.45 * smooth(B.split, B.split + 1.2, v);
        }
        // --- 0:30.1 the flash on the horizon: they duck and throw an arm over their eyes, turned half away ---
        {
          const k = ph(B.touch, 0.15) * (1 - ph(B.touch + 2.6, 0.4));
          yaw += k * (p.turn ? 0.7 * p.side : 0.3 * p.side); sit = lerp(sit, 0.45 + 0.3 * p.down, k); pitch = lerp(pitch, 0.4, k);
          armL = lerp(armL, 1.3, k); armR = lerp(armR, p.cover ? 1.4 : 0.4, k); look = lerp(look, -0.3, k);
        }
        // --- 0:32.7 up, staring at the fire climbing off the horizon, filming, a hand on the head ---
        {
          const k = ph(B.touch + 2.6, 0.5) * (1 - ph(B.fire + 2.6, 0.4));
          look = lerp(look, 0.3, k); pitch = lerp(pitch, -0.1, k); sit = lerp(sit, p.sitting ? 1 : 0, k);
          armL = lerp(armL, p.turn ? 1.2 : 0.15, k); armR = lerp(armR, p.act === 'phone' || !p.turn ? 1.3 : 0.2, k);
        }
        // --- 0:34.4 it climbs: an arm over the eyes, a step back, then they turn to run ---
        {
          const k = ph(B.fire + 2.6, 0.4);
          armL = lerp(armL, 1.25, k); armR = lerp(armR, 0.4, k); look = lerp(look, 0.0, k); pitch = lerp(pitch, 0.05, k); sit = lerp(sit, p.sitting ? 0.6 : 0, k);
          yaw += k * 0.6 * p.side * smooth(B.run - 1.2, B.run, v);
        }
        // --- moving: dragged a step (stumbling, leaning back), clearing the quay (quick steps), running (arms pumping, faces to you) ---
        if (a.moving) {
          const tgt = Math.atan2(a.dir[0], a.dir[1]);
          let d = tgt - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
          if (a.mv.drag) { pitch = -0.45; armL = 0.9; armR = 0.8; sit = Math.max(sit, 0.25); walk = a.d * 3.5; stride = 0.6; }
          else {
            yaw += d * smooth(0, 1, clamp((v - a.mv.t) / 0.35));
            walk = a.d * (a.mv.run ? 2.2 : 2.6) + p.ph * 10; stride = a.mv.run ? 1.6 : lerp(0.9, 1.5, clamp(a.sp / 3));
            sit = 0; pitch = a.mv.run ? 0.22 : 0.15; look = a.mv.run ? -0.05 : 0.0; roll = 0;
            armL = a.mv.run ? 0.55 + 0.35 * Math.sin(walk) : 0.35; armR = a.mv.run ? 0.55 - 0.35 * Math.sin(walk) : 0.3;
          }
        }
        // --- the shaking ground: everyone sways ---
        if (sh > 0) { roll += sh * 0.05 * Math.sin(v * 14 + p.ph * 30); dx += sh * 0.05 * Math.sin(v * 17 + p.ph * 50); }
        const gx = a.x + dx, gz = a.z + dz;
        let gy = groundY(gx, gz) + y + dropAt(gx, gz, v);
        crowd.pose(p.i, { x: gx, y: gy, z: gz, yaw, s: p.s, walk, stride, sit: clamp(sit, 0, 1), pitch, roll, armL, armR, look });
        // phone torches after the blackout (on the raised phone hand)
        if (p.torch && v > B.blackout + 0.9 && v < B.run && armR > 0.9) {
          const al = armR * 1.45;
          hand.set(0.215 * p.s, (1.38 - 0.6 * Math.cos(al)) * p.s - 0.42 * clamp(sit, 0, 1), 0.6 * Math.sin(al) * p.s).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
          api.torches.push([gx + hand.x, gy + hand.y, gz + hand.z, p.i]);
        }
      }
      crowd.commit();
    },
  };
  return api;
}
