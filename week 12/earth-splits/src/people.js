// The people on your half, planned up front for the whole video so nobody walks through anybody, jumps or changes size.
//   The terrace crowd stands round you and reacts, a new way at every beat; at 0:26.4 (the edge 10 m off and coming) they turn
//   and run past the camera, the ones nearest the edge first, in lanes either side of it.
//   The people down on the avenue run up it from the first second (the nearest the cut first), climb the steps and stop in the
//   front of the terrace crowd, turned to look back; they run again with everyone else.
// Every path is checked once at load against everyone else (0.25 s steps), you and the camera. Nobody is ever shown hurt.
// Arms are stiff boxes: standing reactions use one arm or none; both arms go up only when the body is bent over.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { CAM0, YOU, groundY, STEP_A, STEP_B } from './layout.js';
import { rng, clamp, smooth, wobble, lerp } from './util.js';
import { VIDEO_DURATION, B, BOMBS, SLABS } from './timeline.js';
import { youPathAt } from './youpath.js';

const SHIRTS = [0xe8e2d6, 0xd05030, 0x3a6ab0, 0xf0c060, 0xffffff, 0x60a0d0, 0x2a8a5a, 0xe86a8a, 0x1d2230, 0xc8d4e8, 0x8a5a8a, 0xf4a040, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x40b0b0];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0xc9c2b6, 0x1a1a1a, 0x3a4a6a, 0xe8e2d6];
const TAU = 0.4;
const runD = (sp, u) => (u <= 0 ? 0 : sp * (u - TAU * (1 - Math.exp(-u / TAU))));

export const PEOPLE = [];
export function posAt(p, v) {
  let x = p.x, z = p.z, dAll = 0, last = null;
  for (const m of p.moves) {
    if (v < m.t) break;
    const L = Math.hypot(m.tx - x, m.tz - z), d = Math.min(runD(m.rs, v - m.t), L), q = L > 0 ? d / L : 1;
    const px = x + (m.tx - x) * q, pz = z + (m.tz - z) * q;
    last = m;
    if (d < L - 0.01) {
      const vis = !(m.out && (m.side ? Math.abs(px) > 10.6 : pz > CAM0.z + 1.5));
      return { x: px, z: pz, sp: m.rs * (1 - Math.exp(-(v - m.t) / TAU)), vis, moving: true, d: dAll + d, mv: m, dir: [(m.tx - x) / L, (m.tz - z) / L] };
    }
    dAll += L; x = m.tx; z = m.tz;
    if (m.out) return { x, z, sp: 0, vis: false, moving: false, d: dAll, mv: m };
  }
  return { x, z, sp: 0, vis: true, moving: false, d: dAll, mv: last };
}

{
  const R = rng(51077);
  const STEPS = []; for (let v = 0; v <= VIDEO_DURATION + 0.01; v += 0.25) STEPS.push(v);
  const nS = STEPS.length;
  const TX = [], TZ = [];
  const fixed = [{ x: CAM0.x, z: CAM0.z, r: 1.7 }];
  const hits = BOMBS.filter((b) => b.z > STEP_B + 1).map((b) => ({ x: b.x, z: b.z, r: 2.3, t: b.t }));
  const WHY = (globalThis.__why = {});
  const no = (k) => { WHY[k] = (WHY[k] || 0) + 1; return false; };
  const fits = (p) => {
    for (let q = 0; q < nS; q++) {
      const v = STEPS[q], a = posAt(p, v);
      if (!a.vis) break;
      const yo = youPathAt(v);
      if ((a.x - yo.x) ** 2 + (a.z - yo.z) ** 2 < 1.1 * 1.1) return no('you');
      if (fixed.some((o) => (a.x - o.x) ** 2 + (a.z - o.z) ** 2 < o.r * o.r) && !a.moving) return no('cam');
      if (a.moving && Math.abs(a.x - CAM0.x) < 1.25 && a.z > CAM0.z - 3.5) return no('lens');        // nobody runs into the lens
      if (hits.some((o) => v > o.t - 1.4 && v < o.t + 12 && (a.x - o.x) ** 2 + (a.z - o.z) ** 2 < o.r * o.r)) return no('hit');
      // nobody is on a slab when it goes
      for (const s of SLABS) if (v > s.t - 0.9 && a.x > s.x0 && a.x <= s.x1 && a.z > s.z0 - 0.5 && a.z <= s.z1 + 0.6) return no('slab');
      for (let i = 0; i < TX.length; i++) { const dx = a.x - TX[i][q], dz = a.z - TZ[i][q]; if (dx * dx + dz * dz < 0.5) return no('ppl'); }
    }
    return true;
  };
  const keep = (p) => {
    const tx = new Float32Array(nS), tz = new Float32Array(nS);
    for (let q = 0; q < nS; q++) { const a = posAt(p, STEPS[q]); tx[q] = a.vis ? a.x : 1e5; tz[q] = a.vis ? a.z : 1e5; }
    TX.push(tx); TZ.push(tz);
  };
  const add = (p) => { p.i = PEOPLE.length; p.shirt = SHIRTS[Math.floor(R() * SHIRTS.length)]; p.pants = PANTS[Math.floor(R() * PANTS.length)]; p.skin = SKIN[Math.floor(R() * SKIN.length)];
    p.hair = HAIR[Math.floor(R() * HAIR.length)]; p.sleeves = R() < 0.25; p.ph = R(); p.turn = R() < 0.45; p.cover = R() < 0.6; p.down = R(); p.side = R() < 0.5 ? -1 : 1; p.moves = []; p.yaw0 = Math.PI + (R() - 0.5) * 0.5; PEOPLE.push(p); return p; };
  // a run past the camera: one shared flow (the same speed for everyone, the ones nearest the camera away first, a parting
  // round the camera that keeps everyone's order), out of the picture behind it
  const lane = (x, z, t0, dt = 0) => {
    const dxs = x - CAM0.x, sg = dxs < 0 ? -1 : 1;
    return { t: t0 + clamp((CAM0.z - z) / 11, 0, 1.9) * 0.6 + dt, tx: CAM0.x + sg * (1.9 + Math.abs(dxs) * 0.88), tz: CAM0.z + 12, rs: 4.3, out: true };
  };
  // the steps empty sideways: up and out to the side streets either side of the terrace (the outermost away first)
  const aside = (x, z, t0, dt = 0) => {
    const sg = x < 0 ? -1 : 1;
    return { t: t0 + (9 - Math.abs(x)) / 9 * 0.9 + clamp((-z) / 11, 0, 1) * 0.3 + dt, tx: sg * (10.6 + Math.abs(x) * 0.9), tz: z + 8.5, rs: 4.3, out: true, side: true };
  };
  const clearOf = (x, z, d2 = 0.9) => !PEOPLE.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < d2);
  // ---- the terrace: placed by hand round you, then filled in ----
  // the five who stay with you to the end, close to the camera on your right: one films it all, a child points at the tower, one
  // walks to the edge in a daze and is dragged back, one drops to the ground
  const STAY = [
    { x: 0.55, z: 4.05, role: 'film', s: 1.0, act: 'phone' },
    { x: 0.8, z: 3.2, role: 'kid', s: 0.62, act: 'kid' },
    { x: 1.34, z: 3.55, role: 'drag', s: 1.0, act: 'look' },
    { x: 1.22, z: 2.75, role: 'pulled', s: 0.98, act: 'point' },
    { x: 0.22, z: 2.7, role: 'drop', s: 1.0, act: 'head' },
  ];
  for (const q of STAY) add({ ...q, terrace: true, near: true, stay: true });
  const NEAR = [
    [2.6, 2.0, 'point', 1.0], [3.9, 4.2, 'phone', 0.97], [-3.3, 2.1, 'phone', 1.02], [-4.4, 4.1, 'point', 0.98],
    [2.1, 5.4, 'kid', 0.62], [2.9, 5.5, 'hold', 1.0], [-3.1, 5.7, 'point', 0.96], [5.3, 1.3, 'point', 1.0], [-5.9, 1.2, 'head', 1.0],
    [0.95, 0.9, 'look', 0.98], [4.5, 0.6, 'phone', 1.0], [-2.7, 0.6, 'point', 1.0], [6.5, 3.1, 'head', 1.01], [-6.9, 3.3, 'phone', 0.97],
  ];
  for (const [x, z, act, s] of NEAR) add({ x, z, act, s, terrace: true, near: true });
  for (let q = 0, placed = 0; q < 900 && placed < 14; q++) {
    const x = -9 + R() * 18, z = 0.5 + R() * 5.8;
    if (Math.abs(x - CAM0.x) < 1.9 && z > CAM0.z - 3.6) continue;                       // (the camera's own spot and the strip in front of it)
    if (Math.abs(x) < 0.8 && z < 3) continue;                                           // (a gap straight ahead so the street shows)
    if (Math.abs(x - YOU.x) < 1.6 && Math.abs(z - 3.2) < 1.6) continue;
    if (!clearOf(x, z)) continue;
    add({ x, z, s: R() < 0.06 ? 0.66 : 0.92 + R() * 0.16, act: R() < 0.4 ? 'point' : R() < 0.5 ? 'phone' : R() < 0.5 ? 'head' : 'look', terrace: true });
    placed++;
  }
  // ---- the top half of the steps: people standing on them, looking down the avenue ----
  for (let q = 0, placed = 0; q < 900 && placed < 26; q++) {
    const x = -8.6 + R() * 17.2, z = -5.4 + R() * 4.9;
    if (Math.abs(x) < 0.9) continue;
    if (!clearOf(x, z)) continue;
    add({ x, z, s: R() < 0.06 ? 0.66 : 0.92 + R() * 0.16, act: R() < 0.4 ? 'point' : R() < 0.5 ? 'phone' : R() < 0.5 ? 'head' : 'look', steps: true });
    placed++;
  }
  // ---- the people down on the avenue: on the walks, the sidewalks and the crossing ----
  const street = [];
  for (let q = 0; q < 900 && street.length < 34; q++) {
    const band = R();
    const ax = band < 0.5 ? 2.8 + R() * 1.3 : band < 0.85 ? 8.0 + R() * 1.2 : 4.7 + R() * 2.8;
    const x = (R() < 0.5 ? -1 : 1) * ax, z = band >= 0.85 ? -14.8 + R() * 2.2 : -35.5 + R() * 22.5;
    if (street.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 1.2)) continue;
    if (Math.abs(z + 24.6) < 1.6 && Math.abs(x + 3.4) < 1.6) continue;
    if (Math.abs(z + 29.5) < 2 && Math.abs(x - 3.4) < 1.6) continue;
    street.push({ x, z, s: 0.92 + R() * 0.16, act: R() < 0.5 ? 'point' : 'look', street: true });
  }
  street.sort((a, b) => b.z - a.z);                                                    // plan the ones nearest the steps first
  for (const p of street) add(p);

  // ---- plan ----
  // everyone who stands: their run past the camera, checked first so the runners from the avenue plan round them.
  // The steps empty at 0:18.3 (the edge reaches their foot), the terrace at 0:26.4.
  for (const p of PEOPLE.filter((q) => !q.street)) {
    if (p.stay) { keep(p); continue; }
    let ok = false;
    const x0 = p.x, z0 = p.z, t0 = p.steps ? B.flee : B.run;
    for (const [nx, nz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.7], [1.1, 0.4], [-1.1, 0.4], [0, -0.7]]) {
      p.x = x0 + nx; p.z = z0 + nz;
      for (const dt of [0, 0.25, 0.5, -0.25, 0.8]) { p.moves = [p.steps ? aside(p.x, p.z, t0, dt) : lane(p.x, p.z, t0, dt)]; if (fits(p)) { ok = true; break; } }
      if (ok) break;
    }
    if (!ok) { p.moves = [{ t: 0, tx: p.x, tz: p.z, rs: 1, out: true }]; p.dropped = true; }
    keep(p);
  }
  // the avenue: up the street to a place on the lower steps, turned to look back; then away with the rest of the steps
  const slots = [];
  for (let k = 0; k < 2500 && slots.length < street.length + 16; k++) {
    const x = -8.8 + R() * 17.6, z = -10.9 + R() * 4.6;
    if (Math.abs(x) < 1.0) continue;
    if (slots.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < 0.85)) continue;
    slots.push({ x, z, used: false });
  }
  for (const p of PEOPLE.filter((q) => q.street)) {
    const Rk = rng(8000 + p.i * 13);
    const t0 = 0.3 + clamp((p.z + 37) / 24, 0, 1) * 1.5 + Rk() * 0.4;
    const sp = 4.3 + Rk() * 1.3;
    const cand = slots.filter((sl) => !sl.used).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)).slice(0, 16);
    let ok = false;
    for (const sl of cand) {
      for (const dl of [0, 0.3, 0.7]) {
        const mv = [{ t: t0 + dl, tx: lerp(p.x, sl.x, 0.6), tz: STEP_B - 0.4, rs: sp }, { t: t0 + dl, tx: sl.x, tz: sl.z, rs: 2.8 }];
        for (const tl of [0, 0.3, 0.6, -0.3]) { p.moves = [...mv, aside(sl.x, sl.z, B.flee, tl)]; if (fits(p)) { ok = true; break; } }
        if (ok) break;
      }
      if (ok) { sl.used = true; break; }
    }
    if (!ok) { p.moves = [{ t: 0, tx: p.x, tz: p.z, rs: 1, out: true }]; p.dropped = true; }
    keep(p);
  }
}
export const PLANNED = PEOPLE.filter((p) => !p.dropped).length;

// how hard each landing knocks the people near it (0..1)
const knock = (x, z, v) => {
  let k = 0, tk = 0;
  for (const h of BOMBS) {
    const t = v - h.t;
    if (t < -0.9) continue;
    const d = Math.hypot(x - h.x, z - h.z);
    const r = 5.5 * h.big;
    if (d < r * 2) { const a = (t < 0 ? 0.55 * smooth(-0.9, -0.2, t) : 1) * smooth(r * 2, r * 0.7, d) * (1 - smooth(1.4, 3.2, t)); if (a > k) { k = a; tk = t; } }
  }
  return { k, tk };
};

export function makePeople(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  for (const p of PEOPLE) crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves);
  return {
    crowd,
    frame(v, s, wind) {
      for (const p of PEOPLE) {
        const a = posAt(p, v);
        if (p.dropped || !a.vis) { crowd.pose(p.i, { x: 0, y: 0, z: 0, visible: false }); continue; }
        const o = p.ph * 0.45;
        const ph = (t0, len = 0.5) => smooth(t0 + o, t0 + o + len, v);
        let yaw = p.yaw0 + wobble(v * 0.35, p.ph * 10) * 0.12, walk = 0, stride = 0, armL = 0, armR = 0, look = 0.1, pitch = 0, roll = 0, sit = 0, dz = 0, dx = 0;
        // --- 0:00 the street splits: pointing, filming, a hand to the head ---
        if (p.act === 'point') { armL = 1.0 + 0.05 * Math.sin(v * 3 + p.ph * 9); armR = 0.12; }
        else if (p.act === 'phone') { armR = 1.25; armL = 0.25; }
        else if (p.act === 'head') { armL = 0.15; armR = 1.55; pitch = -0.06; }
        else if (p.act === 'kid') { armR = 1.2; yaw = Math.PI - 0.2; }
        else if (p.act === 'hold') { armL = 0.35; armR = 1.25; yaw = Math.PI + 0.25; }
        else { armR = 0.12; pitch = -0.04; }
        // --- 0:02.4 the wind at their backs, toward the gap: they lean back against it, feet apart, a hand out ---
        {
          const k = wind * (1 - 0.5 * ph(9.0));
          pitch = lerp(pitch, -0.16 - 0.03 * Math.sin(v * 5.3 + p.ph * 30), k);
          roll += 0.035 * k * Math.sin(v * 3.7 + p.ph * 20);
          const k1 = ph(2.5) * (1 - ph(5.6, 0.3));
          armL = lerp(armL, p.turn ? 0.75 : 0.2, k1); armR = lerp(armR, p.cover ? 1.55 : 0.4, k1);
        }
        // --- 0:06.2 the block goes: they flinch down, bent over, arms in ---
        {
          const k = ph(6.15, 0.25) * (1 - ph(8.0));
          sit = lerp(sit, 0.3 + 0.3 * p.down, k); pitch = lerp(pitch, 0.4, k); armL = lerp(armL, 0.6, k); armR = lerp(armR, 0.65, k); look = lerp(look, -0.3, k);
        }
        // --- 0:08.6 the stone block on the right goes over: heads turn right, a hand to the mouth ---
        {
          const k = ph(8.3, 0.4) * (1 - ph(9.6, 0.3));
          yaw -= 0.35 * k; armR = lerp(armR, p.cover ? 1.3 : 0.15, k); armL = lerp(armL, 0.15, k);
        }
        // --- 0:09.6 the fire comes up out of the gap: one arm pointing up at it, heads back ---
        {
          const k = ph(9.6, 0.5) * (1 - ph(10.6, 0.3));
          armL = lerp(armL, p.act === 'phone' ? 0.25 : 1.45, k); armR = lerp(armR, p.act === 'phone' ? 1.45 : 0.12, k); look = lerp(look, 0.6, k);
        }
        // --- 0:10.8 the first piece lands down the street: duck, half turned away ---
        {
          const k = ph(10.75, 0.25) * (1 - ph(12.2));
          yaw += k * (p.turn ? 0.5 * p.side : 0.2 * p.side); sit = lerp(sit, 0.4 + 0.35 * p.down, k); pitch = lerp(pitch, 0.42, k); armL = lerp(armL, p.cover ? 1.5 : 0.6, k); armR = lerp(armR, 0.5, k); look = lerp(look, -0.4, k);
        }
        // --- 0:12.4 the pool pours over the edge: they point down at it, turning to each other ---
        {
          const k = ph(12.4, 0.5) * (1 - ph(13.35, 0.2));
          yaw += k * (p.turn ? 0.45 * p.side : 0.1 * p.side); armL = lerp(armL, p.act === 'phone' ? 0.3 : 0.8, k); look = lerp(look, -0.15, k);
          const k2 = ph(13.4, 0.2) * (1 - ph(14.7));
          pitch = lerp(pitch, -0.2, k2); armR = lerp(armR, p.cover ? 1.5 : 0.3, k2); dz += 0.25 * k2;
        }
        // --- 0:15 the tower on the left leans and goes: frozen, heads left, a hand on the head ---
        {
          const k = ph(15.0, 0.5) * (1 - ph(18.2, 0.3));
          yaw += 0.4 * k; armR = lerp(armR, p.act === 'head' || p.cover ? 1.55 : 0.12, k); armL = lerp(armL, p.act === 'point' ? 1.2 : 0.12, k); look = lerp(look, 0.45, k); pitch = lerp(pitch, -0.1, k);
        }
        // --- 0:18.6 the edge at 15 m: backing off, crouched, looking round at each other ---
        {
          const k = ph(18.6, 0.3) * (1 - ph(21.0, 0.3));
          sit = lerp(sit, 0.25, k); pitch = lerp(pitch, 0.25, k); armL = lerp(armL, 0.45, k); armR = lerp(armR, 0.4, k);
          yaw += k * (p.turn ? 0.55 * p.side : 0.2 * p.side) * Math.sin((v - 18.6) * 1.6 + p.ph * 6);
          dz += 0.45 * smooth(18.6 + o, 20.0 + o, v) * (p.z < 1.2 ? 1 : 0.4);
        }
        // --- 0:21.4 and 0:23.4 the pieces land at the steps and on the terrace: down, arms over heads ---
        {
          const k = ph(21.3, 0.25) * (1 - ph(22.6, 0.3)) + ph(23.3, 0.2) * (1 - ph(25.0, 0.4));
          sit = lerp(sit, 0.75, k); pitch = lerp(pitch, 0.5, k); armL = lerp(armL, p.cover ? 1.5 : 0.65, k); armR = lerp(armR, 0.65, k); look = lerp(look, -0.45, k);
          yaw += k * (p.turn ? 0.5 * p.side : 0.2 * p.side);
        }
        // --- 0:25 up, turning to go ---
        {
          const k = p.stay ? 0 : ph(25.2, 0.5);
          yaw += k * 0.5 * p.side; armL = lerp(armL, 0.3, k); armR = lerp(armR, 0.3, k); pitch = lerp(pitch, 0.1, k);
        }
        // --- the ones who ran up from the avenue: they stop, bent double with hands on knees, then look back ---
        if (p.street && !a.moving && a.mv) {
          const since = v - (a.mv.t + (a.d / Math.max(2.4, 1)) * 0.25);
          const k = 1 - smooth(1.2, 3.0, since - 6);
          if (k > 0 && v < B.flee) { pitch = lerp(pitch, 0.6, k); sit = lerp(sit, 0.2, k); armL = lerp(armL, 0.55, k); armR = lerp(armR, 0.55, k); look = lerp(look, -0.2, k); }
        }
        // --- moving ---
        if (a.moving) {
          const tgt = Math.atan2(a.dir[0], a.dir[1]);
          const u = clamp((v - a.mv.t) / 0.45);
          let d = tgt - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
          yaw = yaw + d * smooth(0, 1, a.mv === p.moves[0] ? u : 1);
          walk = a.d * 2.4 + p.ph * 10; stride = lerp(1.0, 1.6, clamp(a.sp / 3.4));
          sit = 0; look = -0.1; pitch = 0.14 * clamp(a.sp / 3.4) + 0.12 * wind;       // (into the wind: bent forward)
          armL = 0.15; armR = 0.1; roll = 0; dz = 0; dx = 0;
          // on the steps: knees up
          if (a.z < STEP_A && a.z > STEP_B) stride = 1.25;
        }
        // --- knocked down by a near landing (then up again) ---
        {
          const kn = knock(a.x, a.z, v);
          if (kn.k > 0.01 && !a.moving) { sit = lerp(sit, 0.95, kn.k); pitch = lerp(pitch, 0.7, kn.k); armL = lerp(armL, 0.6, kn.k); armR = lerp(armR, 0.6, kn.k); look = lerp(look, -0.5, kn.k); }
        }
        if (p.stay && v > 25.5) {
          // each of the five does their own thing once the crowd has gone
          const K = smooth(25.5, 26.6, v);
          const hit = Math.max(Math.exp(-Math.max(0, v - 31.6) / 0.7) * (v > 31.45 ? 1 : 0), Math.exp(-Math.max(0, v - 32.6) / 0.6) * (v > 32.5 ? 0.7 : 0), Math.exp(-Math.max(0, v - 38.9) / 0.7) * (v > 38.8 ? 0.8 : 0));
          let Y = Math.PI, L = 0.1, R2 = 0.1, LK = 0.15, PI2 = -0.1, ST = 0, WK = 0, SD = 0, RL = 0, ddz = 0, ddx = 0;
          if (p.role === 'film') {
            // the phone up the whole time, braced; it never comes down
            R2 = 1.3 + 0.03 * Math.sin(v * 2.1); L = 0.3; LK = 0.3; PI2 = -0.08 - 0.06 * hit; ST = 0.12 * hit; Y = Math.PI + 0.08 * Math.sin(v * 0.4);
          } else if (p.role === 'kid') {
            // points up at the tower as it grows; hides against the grown-up at the landings and at the end
            const pt = smooth(28.4, 29.2, v) * (1 - smooth(39.6, 40.4, v));
            L = 1.5 * pt; LK = 0.75 * pt; Y = Math.PI - 0.15;
            const hide = Math.max(hit, Math.exp(-Math.max(0, v - 35.7) / 1.0) * (v > 35.5 ? 1 : 0), smooth(39.8, 40.8, v));
            ST = 0.7 * hide; PI2 = 0.35 * hide; L = lerp(L, 0.6, hide); R2 = 0.6 * hide; Y += 0.5 * hide; ddx = -0.12 * hide;
            if (pt > 0.5 && hide < 0.1) ddz = 0; 
          } else if (p.role === 'pulled') {
            // walks to the edge as if asleep (0:33.3), flinches at the landing beside it, and is hauled back (0:36.3)
            const fw = smooth(33.3, 34.6, v), bk = smooth(36.3, 37.7, v);
            ddz = -0.55 * fw + 0.9 * bk;
            if (fw > 0 && fw < 1) { WK = fw * 0.55 * 2.4 * 2.2; SD = 0.7; }
            if (bk > 0 && bk < 1) { WK = bk * 0.9 * 2.4 * 2.0; SD = 0.75; PI2 = -0.22; RL = 0.06 * Math.sin(v * 9); }
            const fl = Math.exp(-Math.max(0, v - 35.7) / 0.5) * (v > 35.55 ? 1 : 0);
            ST = 0.45 * fl + 0.3 * hit; PI2 = bk > 0 && bk < 1 ? -0.22 : 0.3 * fl + 0.06 * fw * (1 - bk); L = 0.5 * fl; R2 = 0.5 * fl + 0.25 * bk; LK = 0.2;
            const end = smooth(39.8, 40.8, v); ST = lerp(ST, 0.5, end); PI2 = lerp(PI2, 0.4, end); L = lerp(L, 0.6, end); R2 = lerp(R2, 0.6, end);
          } else if (p.role === 'drag') {
            // steps after them (0:35.9), gets hold, and backs away pulling, then keeps an arm on them
            const fw = smooth(35.75, 36.3, v), bk = smooth(36.3, 37.7, v);
            ddz = -0.62 * fw + 0.88 * bk; ddx = -0.06 * fw;
            if (fw > 0 && fw < 1) { WK = fw * 0.62 * 2.4 * 2.4; SD = 1.2; PI2 = 0.14; }
            if (bk > 0 && bk < 1) { WK = bk * 0.88 * 2.4 * 2.0; SD = 0.75; PI2 = -0.2; }
            const hold = smooth(35.9, 36.3, v);
            L = 1.05 * hold * (1 - 0.35 * smooth(37.7, 38.6, v)); R2 = 1.0 * hold * (1 - smooth(37.7, 38.4, v)); LK = 0.0;
            ST = 0.3 * hit; const end = smooth(39.8, 40.8, v); ST = lerp(ST, 0.45, end); PI2 = lerp(PI2, 0.35, end);
          } else {
            // 'drop': watches, hand on head; at 0:35.2, seeing the piece come down beside them, drops to the ground, arms over the head
            const dn = smooth(35.15, 35.6, v);
            R2 = lerp(1.55, 1.5, dn); L = lerp(0.15, 1.5, dn); ST = dn; PI2 = lerp(-0.06, 0.55, dn); LK = lerp(0.2, -0.5, dn); ST = Math.max(ST, 0.3 * hit);
          }
          yaw = lerp(yaw, Y, K); armL = lerp(armL, L, K); armR = lerp(armR, R2, K); look = lerp(look, LK, K); pitch = lerp(pitch, PI2, K); sit = lerp(sit, ST, K);
          roll = lerp(roll, RL, K); dz = lerp(dz, ddz, K); dx = lerp(dx, ddx, K);
          if (SD > 0) { walk = WK; stride = SD; }
        }
        const zz = a.z + dz;
        crowd.pose(p.i, { x: a.x + dx, y: groundY(zz), z: zz, yaw, s: p.s, walk, stride, sit: clamp(sit, 0, 1), pitch, roll, armL, armR, look });
      }
      crowd.commit();
    },
  };
}
void YOU;
