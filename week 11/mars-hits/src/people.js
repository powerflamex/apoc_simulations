// The people on the avenue, planned up front for the whole video so nobody walks through anybody, jumps or changes size.
// Each person has up to two moves (from a time, to a spot, at a speed); between moves they stand and react. Who moves:
//   0:02.4  the crowd at the quay rail runs up the street from the emptying harbour and stops halfway up to look back
//   0:09.3  half the middle of the crowd hurries back up the street a few metres (the cars are sliding, the ground is cracking)
//   0:35.4  the heat: everyone further than ~14 m from you turns and runs up the street at you and past you, in lanes beside you
// The reactions, a new one every ~3 s (each person a little off the beat, ph): point and film, scream with hands on heads; turn
// to each other and point down at the bay; stagger and throw arms over heads as the glass comes down; back away, looking round;
// crouch as the tower's top comes down; stand and point up at the streaks; duck and turn away from the hit at the quay; stand
// frozen staring up, hands on heads; drop flat at the near hits; crouch with arms over heads; an arm over the eyes at the flash;
// backs to the fire, faces covered, then run (or crouch, near you). Nobody is ever shown hurt.
// Every path is checked once at load against everyone else (0.25 s steps), the palms, the benches, you and the camera.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { CAM0, FX, PROM, ROAD_X, TREES, BENCHES, YOU, QUAY, groundY } from './layout.js';
import { rng, clamp, smooth, wobble, lerp } from './util.js';
import { VIDEO_DURATION, B, HITS } from './timeline.js';
import { crackTip, crackW } from './events.js';
import { crackXAt } from './ground.js';

const SHIRTS = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xc8d4e8, 0x8a5a8a, 0xf4a040, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x40b0b0];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0xc9c2b6, 0x1a1a1a, 0x3a4a6a, 0xe8e2d6];
const TAU = 0.4;
const runD = (sp, u) => (u <= 0 ? 0 : sp * (u - TAU * (1 - Math.exp(-u / TAU))));

export const PEOPLE = [];
// where p is at video time v: { x, z, sp (m/s), vis, moving, d (m run so far, for the gait), mv (the move under way or last done) }
export function posAt(p, v) {
  let x = p.x, z = p.z, dAll = 0, last = null;
  for (const m of p.moves) {
    if (v < m.t) break;
    const L = Math.hypot(m.tx - x, m.tz - z), d = Math.min(runD(m.rs, v - m.t), L), q = L > 0 ? d / L : 1;
    const px = x + (m.tx - x) * q, pz = z + (m.tz - z) * q;
    last = m;
    if (d < L - 0.01) {
      const vis = !(m.out && pz > CAM0.z + 2.5) && !(m.door && Math.abs(px) > FX + 0.25);
      return { x: px, z: pz, sp: m.rs * (1 - Math.exp(-(v - m.t) / TAU)), vis, moving: true, d: dAll + d, mv: m, dir: [(m.tx - x) / L, (m.tz - z) / L] };
    }
    dAll += L; x = m.tx; z = m.tz;
    if (m.out || m.door) return { x, z, sp: 0, vis: false, moving: false, d: dAll, mv: m };
  }
  return { x, z, sp: 0, vis: true, moving: false, d: dAll, mv: last };
}

{
  const R = rng(66066);
  const at = (a, r) => ({ x: CAM0.x + r, z: CAM0.z - a });
  const obstacles = [
    ...TREES.map((t) => ({ x: t.x, z: t.z, r: 0.75 })),
    ...BENCHES.map((b) => ({ x: b.x, z: b.z, r: 1.25 })),
    { x: YOU.x, z: YOU.z, r: 1.15 },
    { x: CAM0.x, z: CAM0.z, r: 1.9 },
  ];
  const STEPS = []; for (let v = 0; v <= VIDEO_DURATION + 0.01; v += 0.25) STEPS.push(v);
  const nS = STEPS.length;
  const TX = [], TZ = [];
  const fits = (p) => {
    for (let q = 0; q < nS; q++) {
      const a = posAt(p, STEPS[q]);
      if (!a.vis) break;
      if (a.z > CAM0.z + 110) break;
      const onRoad = Math.abs(a.x) > PROM - 0.45 && Math.abs(a.x) < ROAD_X + 0.6 && a.z > -96;
      if (onRoad && a.moving) return false;
      if (obstacles.some((o) => (a.x - o.x) ** 2 + (a.z - o.z) ** 2 < o.r * o.r)) return false;
      for (let i = 0; i < TX.length; i++) { const dx = a.x - TX[i][q], dz = a.z - TZ[i][q]; if (dx * dx + dz * dz < 0.5625) return false; }
    }
    return true;
  };
  const keep = (p) => {
    const tx = new Float32Array(nS), tz = new Float32Array(nS);
    for (let q = 0; q < nS; q++) { const a = posAt(p, STEPS[q]); tx[q] = a.vis ? a.x : 1e5; tz[q] = a.vis ? a.z : 1e5; }
    TX.push(tx); TZ.push(tz);
  };

  // ---- who is where ----
  const add = (p) => { p.moves = []; p.i = PEOPLE.length; PEOPLE.push(p); };
  // right round you (placed by hand): [ahead of the camera, right of it, act, scale]
  const NEAR = [
    [5.4, -2.0, 'point', 1.0], [5.8, 2.1, 'phone', 0.96], [7.4, -2.6, 'head', 1.02], [7.6, 2.5, 'point', 0.98],
    [8.7, 0.2, 'kid', 0.62], [9.0, -1.2, 'hold', 1.0], [9.9, 1.6, 'phone', 0.95], [8.2, -3.6, 'point', 0.97],
    [11.2, 2.4, 'head', 1.0], [11.8, -2.1, 'phone', 1.0], [13.0, 0.9, 'point', 0.96], [10.4, 3.7, 'phone', 1.0], [12.6, -3.7, 'point', 1.03],
    [6.6, -3.2, 'phone', 0.98], [6.5, 3.0, 'hold', 1.0], [14.2, -1.4, 'head', 0.99], [15.0, 2.3, 'phone', 1.0],
    [3.3, -1.15, 'phone', 1.0], [3.5, 1.2, 'point', 1.02], [4.6, -1.9, 'head', 0.98], [4.8, 2.0, 'phone', 1.0], [4.1, 0.0, 'hold', 0.97], [3.0, 2.5, 'point', 1.0], [3.1, -2.6, 'phone', 0.98],
  ];
  const FAM = [[7.3, 1.35, 'hold', 1.0, 1], [7.4, 2.05, 'point', 0.98, 0], [7.0, 1.7, 'kid', 0.62, 0], [10.2, -0.9, 'phone', 1.0, 4], [10.3, -0.25, 'head', 0.96, 3]];
  const fam0 = PEOPLE.length;
  for (const [a, r, act, s, pt] of FAM) add({ ...at(a, r), act, s, near: true, stay: true, partner: fam0 + pt });
  for (const [a, r, act, s] of NEAR) add({ ...at(a, r), act, s, near: true });
  const areas = [
    [-6.2, 6.2, -60, 2, 170],
    [-6.2, 6.2, -104, -60, 70],
    [-6.2, 6.2, 10.5, 48, 60],
    [-FX + 0.8, -ROAD_X - 0.6, -104, 30, 66], [ROAD_X + 0.6, FX - 0.8, -104, 30, 66],
    [-34, 34, QUAY + 2.5, QUAY + 11, 46, 'rail'],                   // at the quay rail, watching the harbour
  ];
  const clear = (x, z) => obstacles.every((o) => (x - o.x) ** 2 + (z - o.z) ** 2 > (o.r + 0.45) ** 2) && PEOPLE.every((q) => (x - q.x) ** 2 + (z - q.z) ** 2 > 0.8);
  for (const [x0, x1, z0, z1, n, tag] of areas) {
    let placed = 0;
    for (let q = 0; q < n * 25 && placed < n; q++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0);
      if (!clear(x, z)) continue;
      if (tag === 'rail' && Math.abs(x) > 7 && Math.abs(x) < ROAD_X + 1) continue;
      // (the first stretch of the steep street below you is left clear, so you see over it to the bay)
      if (!tag && Math.abs(x) < PROM && z < 2 && z > -12) continue;
      const p = { x, z, s: R() < 0.07 ? 0.66 : 0.92 + R() * 0.16, rail: tag === 'rail' };
      p.act = R() < 0.42 ? 'point' : R() < 0.55 ? 'phone' : R() < 0.5 ? 'head' : 'look';
      // (a gap straight ahead of you so the street shows)
      { const dx = p.x - CAM0.x, dz = CAM0.z - p.z; if (dz > 2 && dz < 45 && Math.abs(dx) < 0.45 + dz * 0.03) continue; }
      add(p); placed++;
    }
  }
  PEOPLE.forEach((p) => {
    p.shirt = SHIRTS[Math.floor(R() * SHIRTS.length)];
    p.pants = PANTS[Math.floor(R() * PANTS.length)];
    p.skin = SKIN[Math.floor(R() * SKIN.length)];
    p.hair = HAIR[Math.floor(R() * HAIR.length)];
    p.sleeves = R() < 0.25;
    p.ph = R();                                       // how far off each beat this one reacts (0..1 -> 0..0.45 s)
    p.yaw0 = Math.PI + (R() - 0.5) * 0.6;             // facing down the street, toward Mars
    p.turn = R() < 0.45;
    p.cover = R() < 0.6;
    p.down = R();                                     // crouch / sit / stay up
    p.side = R() < 0.5 ? -1 : 1;
  });
  // ---- the moves ----
  for (const p of PEOPLE) {
    const Rk = rng(9000 + p.i * 13);
    const dxs = p.x - CAM0.x, onPlaza = Math.abs(p.x) < PROM - 0.5, ahead = CAM0.z - p.z;
    const lane = (t) => {      // up the street past you, in a lane to one side of the camera, and out of the picture
      const lx = Math.abs(dxs) < 1.8 ? (dxs < 0 ? -2.0 - Rk() * 2.6 : 2.0 + Rk() * 2.6) : clamp(dxs * (0.7 + 0.5 * Rk()), -5.6, 5.6);
      return { t, tx: CAM0.x + lx, tz: CAM0.z + 30, rs: 3.6 + Rk() * 1.6, out: true };
    };
    const opts = [];
    const m1 = [], m2 = [];
    if (p.rail) {
      // the harbour runs out under them: they run up the street and stop to look back
      const t = 2.2 + Rk() * 1.4, up = 26 + Rk() * 22;
      const tx = clamp(p.x * 0.35 + (Rk() - 0.5) * 6, -6, 6);
      m1.push({ t, tx, tz: p.z + up, rs: 3.2 + Rk() * 1.2 }, { t, tx, tz: p.z + up * 0.6, rs: 3.0 + Rk() }, null);
    } else if (onPlaza && !p.near && ahead > 14 && ahead < 70 && Rk() < 0.5) {
      const t = 9.3 + Rk() * 1.2, back = 4 + Rk() * 6;
      m1.push({ t, tx: p.x + (Rk() - 0.5) * 1.5, tz: p.z + back, rs: 2.4 + Rk() * 1.0 }, { t, tx: p.x, tz: p.z + back * 0.5, rs: 2.4 }, null);
    } else if (!onPlaza && Math.abs(p.x) > ROAD_X && ahead > 6 && ahead < 70 && Rk() < 0.45) {
      // the sidewalk: into the shop doorways out of the falling glass
      const t = 6.3 + Rk() * 1.5;
      m1.push({ t, tx: Math.sign(p.x) * (FX + 0.7), tz: p.z + (Rk() - 0.5) * 4, rs: 3.0 + Rk(), out: false, door: true }, null);
    } else m1.push(null);
    // the run at the end (the plaza only; the ones close to you stay crouched)
    if (!p.near && onPlaza || (p.rail)) m2.push('lane');
    m2.push(null);
    let done = false;
    for (const a of m1) {
      for (const b of m2) {
        p.moves = [];
        if (a) p.moves.push(a);
        if (b === 'lane') {
          const t = B.run + clamp((ahead - 14) / 90, 0, 1) * -0.6 + Rk() * 0.9;
          p.moves.push(lane(t));
        }
        if (fits(p)) { done = true; break; }
      }
      if (done) break;
    }
    if (!done) p.moves = [];
    keep(p);
  }
}

// how hard each hit knocks the people near it (0..1), by distance (m)
const knock = (p, v) => {
  let k = 0, tk = 0;
  for (const h of HITS) {
    const t = v - h.t;
    if (t < 0) continue;
    const d = Math.hypot(p.x - h.x, p.z - h.z);
    const r = 14 * h.big;
    if (d < r * 2.2) { const a = smooth(0, 0.35, t) * smooth(r * 2.2, r * 0.6, d); if (a > k) { k = a; tk = t; } }
  }
  return { k, tk };
};

export function makePeople(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  for (const p of PEOPLE) crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves);
  // the reaction phases: [start (video s), pose]
  return {
    crowd,
    frame(v, s) {
      const hz = s.hz || {};
      const sh = hz.shake || 0;
      for (const p of PEOPLE) {
        const a = posAt(p, v);
        if (!a.vis || a.z > CAM0.z + 110) { crowd.pose(p.i, { x: 0, y: 0, z: 0, visible: false }); continue; }
        const o = p.ph * 0.45;
        const ph = (t0, len = 0.55) => smooth(t0 + o, t0 + o + len, v);
        let yaw = p.yaw0 + wobble(v * 0.35, p.ph * 10) * 0.12, walk = 0, stride = 0, armL = 0, armR = 0, look = 0.45, pitch = 0, roll = 0, sit = 0, y = 0, dx = 0, dz = 0;
        // (arms are stiff boxes here: both arms up only reads as cowering when the body is bent over; standing, it reads as
        // cheering, so standing reactions use one arm (pointing, filming, a hand over the eyes) or none)
        // --- 0:00 point and film; a few step back, arms limp ---
        if (p.act === 'point') { armL = 1.05 + 0.06 * Math.sin(v * 3 + p.ph * 9); armR = 0.15; look = 0.62; }
        else if (p.act === 'phone') { armR = 1.3; armL = 0.3; look = 0.55; }
        else if (p.act === 'head') { armL = 0.2; armR = 1.25; look = 0.55; pitch = -0.08; }
        else if (p.act === 'kid') { armR = 1.3; look = 0.65; yaw = Math.PI - 0.2; }
        else if (p.act === 'hold') { armL = 0.35; armR = 1.3; look = 0.55; yaw = Math.PI + 0.25; }
        else { armR = 0.15; look = 0.6; pitch = -0.05; }
        // --- 0:03 they turn to each other and point down at the emptying bay ---
        {
          const k = ph(3.0) * (1 - ph(6.0, 0.3));
          yaw += k * (p.turn ? 0.6 * p.side : 0.15 * p.side);
          look = lerp(look, 0.05, k);
          armL = lerp(armL, p.act === 'phone' ? 0.3 : 0.85, k);
        }
        // --- 0:06 the ground jolts and the glass comes down: stagger, bend over, arms over heads ---
        {
          const k = ph(6.0, 0.3) * (1 - ph(9.0));
          const st = Math.exp(-Math.max(0, v - 6.0 - o) / 1.2) * k;
          roll += 0.12 * st * Math.sin(v * 13 + p.ph * 20);
          dx += 0.12 * st * Math.sin(v * 9 + p.ph * 13);
          armL = lerp(armL, 1.55, k); armR = lerp(armR, p.cover ? 1.55 : 1.4, k);
          look = lerp(look, -0.45, k); pitch = lerp(pitch, 0.42, k); sit = lerp(sit, 0.35 + 0.35 * p.down, k);
        }
        // --- 0:09 up again, backing off, looking back over a shoulder, arms down ---
        {
          const k = ph(9.0) * (1 - ph(12.0, 0.4));
          yaw += k * (p.turn ? 0.55 * p.side : 0.25 * p.side) * (a.moving ? 0 : 1);
          armL = lerp(armL, 0.2, k); armR = lerp(armR, p.act === 'phone' ? 1.2 : 0.15, k); look = lerp(look, 0.25, k); pitch = lerp(pitch, 0.0, k);
        }
        // --- 0:12 the tower's top comes down: crouch low, arms over heads ---
        {
          const k = ph(12.1, 0.45) * (1 - ph(15.0));
          sit = lerp(sit, p.down < 0.6 ? 0.9 : 0.6, k); pitch = lerp(pitch, 0.45, k);
          armL = lerp(armL, 1.55, k); armR = lerp(armR, p.cover ? 1.55 : 0.5, k); look = lerp(look, -0.45, k);
        }
        // --- 0:15 up again, one arm pointing up at the streaks (or filming them) ---
        {
          const k = ph(15.0, 0.6) * (1 - ph(18.0, 0.3));
          armL = lerp(armL, p.act === 'phone' ? 0.25 : 1.5, k); armR = lerp(armR, p.act === 'phone' ? 1.5 : 0.15, k); look = lerp(look, 0.95, k);
          yaw += k * 0.2 * Math.sin(v * 0.8 + p.ph * 6);
        }
        // --- 0:18 the hit at the quay: duck and turn half away, one arm over the head ---
        {
          const k = ph(18.05, 0.3) * (1 - ph(21.0));
          yaw += k * (p.turn ? 0.5 * p.side : 0.25 * p.side);
          sit = lerp(sit, 0.45 + 0.4 * p.down, k); pitch = lerp(pitch, 0.4, k); armL = lerp(armL, p.cover ? 1.5 : 0.6, k); armR = lerp(armR, 0.5, k); look = lerp(look, -0.4, k);
        }
        // --- 0:21 frozen, staring straight up, arms hanging, a step back ---
        {
          const k = ph(21.0, 0.6) * (1 - ph(24.0, 0.3));
          armL = lerp(armL, 0.12, k); armR = lerp(armR, p.act === 'phone' ? 1.35 : 0.1, k); look = lerp(look, 1.0, k); pitch = lerp(pitch, -0.12, k);
          dz += k * 0.4 * smooth(21, 24, v);
        }
        // --- 0:24 ducking from the near hits, turned away; 0:27 everyone down, arms over heads ---
        {
          const k = ph(24.0, 0.3) * (1 - ph(27.0, 0.3));
          sit = lerp(sit, 0.8, k); pitch = lerp(pitch, 0.5, k); armL = lerp(armL, p.cover ? 1.5 : 0.6, k); armR = lerp(armR, 0.6, k); look = lerp(look, -0.4, k);
          yaw += k * (p.turn ? 0.5 * p.side : 0.2 * p.side);
          const k2 = ph(27.0, 0.3) * (1 - ph(29.0, 0.5));
          sit = lerp(sit, 0.95, k2); pitch = lerp(pitch, 0.55, k2); armL = lerp(armL, 0.65, k2); armR = lerp(armR, 0.65, k2); look = lerp(look, -0.5, k2);
        }
        // --- 0:29 they look up, still kneeling: Mars is the whole sky ---
        {
          const k = ph(29.0, 0.6) * (1 - ph(32.0, 0.3));
          sit = lerp(sit, 0.55, k); armL = lerp(armL, 0.15, k); armR = lerp(armR, 0.15, k); look = lerp(look, 1.0, k); pitch = lerp(pitch, -0.05, k);
        }
        // --- 0:32 lighter on their feet and pulled toward the sea: they hold on to each other, sway, a hand out ---
        {
          const k = ph(32.0, 0.5) * (1 - ph(B.run, 0.3));
          sit = lerp(sit, 0.15, k); armL = lerp(armL, p.turn ? 0.9 : 0.4, k); armR = lerp(armR, 0.35, k); look = lerp(look, 0.75, k);
          pitch = lerp(pitch, -0.12, k); roll += k * 0.08 * Math.sin(v * 1.7 + p.ph * 9);
          dz += -k * 0.25 * Math.sin(v * 0.9 + p.ph * 5);
        }
        // --- 0:39.5 the air glows over them: backs to it, bent double, arms over heads (the ones that ran turn as they go) ---
        {
          const k = ph(B.heat, 0.6);
          yaw += k * (Math.PI * 0.92 * p.side);
          armL = lerp(armL, 0.6, k); armR = lerp(armR, 0.65, k); look = lerp(look, -0.5, k); pitch = lerp(pitch, 0.45, k);
          sit = lerp(sit, (p.near ? 0.9 : 0.6) * (0.6 + 0.4 * p.down), k);
        }
        // --- 0:37 a third lighter: some hop on the spot to feel it, and go up a third higher than they could (0.65 m, not 0.5) ---
        if (!a.moving && (p.turn || p.act === 'kid') && !p.rail) {
          const k = ph(36.9, 0.3) * (1 - ph(39.3, 0.3));
          if (k > 0) { const per = 0.95, tt = ((v + p.ph * per) % per) / per; y += k * 0.65 * (p.act === 'kid' ? 0.8 : 1) * 4 * tt * (1 - tt); sit *= 1 - k; look = lerp(look, 0.6, k); armL = lerp(armL, 1.1, k * 0.6); armR = lerp(armR, 1.0, k * 0.6); }
        }
        // --- 0:39.6 the air glows, the ground of Mars comes down: everyone drops flat ---
        {
          const k = ph(39.6, 0.6);
          if (k > 0 && !a.moving) { sit = lerp(sit, 1.0, k); pitch = lerp(pitch, 1.15, k); armL = lerp(armL, 1.45, k); armR = lerp(armR, 1.45, k); look = lerp(look, -0.3, k); roll *= 1 - k; }
        }
        // --- the crack: nobody stands in it (they step back from its edge as it opens) ---
        {
          const tip = crackTip(v), W = crackW(v);
          const dC = a.x - crackXAt(a.z), clr = W + 0.8;
          if (W > 0 && a.z >= tip - 1 && Math.abs(dC) < clr) dx += Math.sign(dC || 1) * (clr - Math.abs(dC)) * smooth(B.crack, B.crack + 0.6, v);
        }
        // --- moving ---
        if (a.moving) {
          const tgt = Math.atan2(a.dir[0], a.dir[1]);
          const u = clamp((v - a.mv.t) / 0.45);
          let d = tgt - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
          yaw = yaw + d * smooth(0, 1, u);
          walk = a.d * 2.4 + p.ph * 10; stride = lerp(1.0, 1.6, clamp(a.sp / 3.4));
          sit = 0; look = -0.1; pitch = 0.12 * clamp(a.sp / 3.4) + (v > B.run - 1 ? 0.18 : 0);
          armL = v > B.run - 1 ? 1.5 : 0.15; armR = v > B.run - 1 && p.cover ? 1.5 : 0.1;
          roll = 0;
        }
        // --- the shaking ground: everyone sways ---
        if (sh > 0) { roll += sh * 0.05 * Math.sin(v * 14 + p.ph * 30); dx += sh * 0.05 * Math.sin(v * 17 + p.ph * 50); }
        // --- knocked flat by a near hit (then back up on hands and knees) ---
        {
          const kn = knock(p, v);
          if (kn.k > 0.01) {
            const flat = kn.k * (1 - 0.6 * smooth(1.6, 3.0, kn.tk));
            sit = lerp(sit, 1.0, flat); pitch = lerp(pitch, 0.75, flat); armL = lerp(armL, 0.55, flat); armR = lerp(armR, 0.6, flat); look = lerp(look, -0.5, flat);
          }
        }
        crowd.pose(p.i, { x: a.x + dx, y: groundY(a.z) + y, z: a.z + dz, yaw, s: p.s, walk, stride, sit: clamp(sit, 0, 1), pitch, roll, armL, armR, look });
      }
      crowd.commit();
    },
  };
}
