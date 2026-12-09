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

const SHIRTS = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xc8d4e8, 0x8a5a8a, 0xf4a040, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x40b0b0];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0xc9c2b6, 0x1a1a1a, 0x3a4a6a, 0xe8e2d6];
const TAU = 0.35;
const runD = (sp, u) => (u <= 0 ? 0 : sp * (u - TAU * (1 - Math.exp(-u / TAU))));
export const PEOPLE = [];
export function posAt(p, v) {
  const m = p.move;
  if (!m || v < m.t) return { x: p.x, z: p.z, moving: false, d: 0 };
  const L = Math.hypot(m.tx - p.x, m.tz - p.z), d = Math.min(runD(m.rs, v - m.t), L), q = L > 0 ? d / L : 1;
  return { x: p.x + (m.tx - p.x) * q, z: p.z + (m.tz - p.z) * q, moving: d < L - 0.01, d, sp: m.rs * (1 - Math.exp(-(v - m.t) / TAU)), dir: [(m.tx - p.x) / (L || 1), (m.tz - p.z) / (L || 1)] };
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
      const dz = CAM0.z - zc, half = 0.4 + dz * 0.03;
      if (Math.abs(x) < half && k < 7) continue;
      const sitting = R() < 0.55;
      const z = sitting ? zEdge - 0.3 : zc + (R() - 0.5) * 0.5;
      if (!clear(x, z, 0.6)) continue;
      add({ x: x + (R() - 0.5) * 0.2, z, act: sitting ? 'sit' : R() < 0.45 ? 'point' : R() < 0.6 ? 'phone' : 'look', s: R() < 0.07 ? 0.66 : 0.92 + R() * 0.16, sitting });
    }
  }
  // ---- the lower quay ----
  const areas = [
    [-30, 30, QUAY + 0.9, QUAY + 2.6, 46, 'rail'],
    [-30, 30, QUAY + 2.6, STEP_BOT - 0.6, 70],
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
  // ---- the move: at 0:19.6 the lower quay's front half backs away from the edge (to free spots nearer the steps) ----
  const STEPS = []; for (let v = 0; v <= VIDEO_DURATION + 0.01; v += 0.1) STEPS.push(v);
  const occ = (p, v) => posAt(p, v);
  const movers = PEOPLE.filter((p) => p.z < QUAY + 8.5 && !p.near).sort((a, b) => b.z - a.z);
  const planned = PEOPLE.filter((p) => !movers.includes(p));
  const slots = [];
  for (let z = STEP_BOT - 0.7; z > QUAY + 9.5; z -= 0.75) for (let x = -24; x <= 24; x += 0.75) {
    if (inCafe(x, z) || inFount(x, z) || nearTable(x, z)) continue;
    if (Math.abs(x) < 1.2) continue;
    slots.push({ x: x + (R() - 0.5) * 0.2, z: z + (R() - 0.5) * 0.2, used: false });
  }
  const ok = (p) => {
    for (let s = Math.floor(B.slide / 0.1); s < STEPS.length; s++) {
      const v = STEPS[s], a = occ(p, v);
      for (const q of planned) { const b = occ(q, v); if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 < 0.36) return false; }
    }
    return true;
  };
  for (const p of movers) {
    const cand = slots.filter((s) => !s.used).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)).slice(0, 8);
    let done = false;
    for (const s of cand) {
      for (let d = 0; d < 3.0 && !done; d += 0.3) {
        p.move = { t: B.slide + 0.2 + p.ph * 0.5 + d, tx: s.x, tz: s.z, rs: 1.4 + 0.8 * p.ph };
        if (ok(p)) { done = true; s.used = true; }
      }
      if (done) break;
    }
    if (!done) p.move = null;
    planned.push(p);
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
        // --- 0:17 the second quake: down, arms over heads ---
        {
          const k = ph(B.quake2, 0.25) * (1 - ph(B.slide - 0.3, 0.4));
          const st = Math.exp(-Math.max(0, v - B.quake2 - o) / 1.2) * k;
          roll += 0.16 * st * Math.sin(v * 12 + p.ph * 20);
          sit = Math.max(sit, lerp(0, 0.75 + 0.2 * p.down, k)); pitch = lerp(pitch, 0.5, k);
          armL = lerp(armL, 1.5, k); armR = lerp(armR, 1.5, k); look = lerp(look, -0.5, k);
        }
        // --- 0:19.4 the pull: up, leaning back against it, bracing (an arm out to the next person), some sit down ---
        {
          const k = ph(B.slide, 0.4) * (1 - ph(B.hill + 1.0, 0.4));
          pitch = lerp(pitch, -0.22 - 0.1 * p.down, k); sit = lerp(sit, p.down > 0.6 || p.sitting ? 0.9 : 0.1, k);
          armL = lerp(armL, p.turn ? 0.85 : 0.35, k); armR = lerp(armR, 0.55, k); look = lerp(look, 0.2, k);
          roll += k * 0.06 * Math.sin(v * 2.1 + p.ph * 9);
        }
        // --- 0:23 the sea stands up: hands on heads (one arm), pointing at it ---
        {
          const k = ph(B.hill + 1.0, 0.5) * (1 - ph(B.tower - 0.2, 0.3));
          look = lerp(look, 0.4, k); armL = lerp(armL, p.turn ? 1.15 : 0.15, k); armR = lerp(armR, p.turn ? 0.1 : 1.3, k);
          pitch = lerp(pitch, -0.12, k); sit = lerp(sit, p.sitting ? 1 : 0.15, k);
        }
        // --- 0:26.4 the tower: pointing at it, a step back ---
        {
          const k = ph(B.tower + 0.3, 0.4) * (1 - ph(B.touch - 0.3, 0.4));
          armL = lerp(armL, p.act === 'phone' ? 0.2 : 1.2, k); armR = lerp(armR, p.act === 'phone' ? 1.35 : 0.1, k); look = lerp(look, 0.5, k);
          yaw += k * 0.15 * p.side;
        }
        // --- 0:30 it has hit the Earth: frozen, staring up, hands to the head ---
        {
          const k = ph(B.touch, 0.6) * (1 - ph(B.fire + 0.3, 0.4));
          look = lerp(look, 0.9, k); armL = lerp(armL, 0.15, k); armR = lerp(armR, p.cover ? 1.3 : 0.15, k); pitch = lerp(pitch, -0.1, k);
        }
        // --- 0:33 the sky burns: an arm over the eyes, then backs to it, crouched ---
        {
          const k = ph(B.fire + 0.3, 0.5);
          armL = lerp(armL, 1.25, k); look = lerp(look, 0.1, k);
          const k2 = ph(B.fire + 3.2, 0.9);
          yaw += k2 * Math.PI * 0.85 * p.side;
          sit = lerp(sit, 0.45 + 0.25 * p.down, k2); pitch = lerp(pitch, 0.3, k2);
          armL = lerp(armL, 1.45, k2); armR = lerp(armR, p.cover ? 1.45 : 0.6, k2); look = lerp(look, -0.35, k2);
        }
        // --- moving (backing away from the edge at 0:19.6): quick steps, leaning into it ---
        if (a.moving) {
          const tgt = Math.atan2(a.dir[0], a.dir[1]);
          let d = tgt - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
          yaw += d * smooth(0, 1, clamp((v - p.move.t) / 0.4));
          walk = a.d * 2.6 + p.ph * 10; stride = lerp(0.9, 1.5, clamp(a.sp / 3));
          sit = 0; pitch = 0.18; look = 0.0; armL = 0.35; armR = 0.3; roll = 0;
        }
        // --- the shaking ground: everyone sways ---
        if (sh > 0) { roll += sh * 0.05 * Math.sin(v * 14 + p.ph * 30); dx += sh * 0.05 * Math.sin(v * 17 + p.ph * 50); }
        const gx = a.x + dx, gz = a.z + dz;
        let gy = groundY(gx, gz) + y;
        if (gz < QUAY + 8 && gz > QUAY) { gy -= 2.4 * (s.split || 0); }
        crowd.pose(p.i, { x: gx, y: gy, z: gz, yaw, s: p.s, walk, stride, sit: clamp(sit, 0, 1), pitch, roll, armL, armR, look });
        // phone torches after the blackout (on the raised phone hand)
        if (p.torch && v > B.blackout + 0.9 && v < B.fire + 3 && armR > 0.9) {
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
