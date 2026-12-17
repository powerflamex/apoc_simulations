// The plan of every Kei: where each one is at video time v, which Kei each shot (or punch) hits, when it bursts into coins, and
// the KEIS LEFT count. Plain math (no three.js), so audio.mjs can use the same burst times. Everything is fixed at load: the
// Keis' positions are pure functions of time, so the shots are resolved once, in time order.
//
// Groups: RING (11 round Speed: four lunge in and are punched, seven are shot), BOOTH (16 packed in Kreek's booth), GUARD (the
// one staring at Joe's slot), LOIT (hanging in the corridor: some dive at Kreek, some hang round the lockers for Joe, the rest
// flee to the swarm when the five line up), SW (the swarm: slots that pour out of the airlock; a burst slot comes back out of
// the airlock as a new Kei until 28.6), RUSH (the last three, punched by Speed).
import { B, CAM0, AIRLOCK_Z, BOOTH, SLOT, SPEED0, SHOTS, THROW, LINE_X, LINE_Z1, CAPTIONS, frontZ, crewXZ, path, MATEO_P, RISE, fmt, throwPos, storyV } from './timeline.js';
import { smooth, clamp, lerp, rng, wobble } from './util.js';

const sst = smooth;
export const N_RING = 11, N_BOOTH = 16, N_LOIT = 124, N_SW = 440, N_RUSH = 3;
export const I_RING = 0, I_BOOTH = I_RING + N_RING, I_GUARD = I_BOOTH + N_BOOTH, I_LOIT = I_GUARD + 1, I_SW = I_LOIT + N_LOIT, I_RUSH = I_SW + N_SW;
export const N_KEIS = I_RUSH + N_RUSH;
const roofY = (x) => 3.2 + 2.3 * Math.sqrt(Math.max(0, 1 - (x / 4) ** 2));
const V3 = (x, y, z) => ({ x, y, z });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const NO_RESPAWN = 29.9, FLOW = 3.2, GONE = 31.0;

export function makePlan() {
  const r = rng(2017);
  // ---------------- the ring round Speed (0 = toward you; +x = right in the frame) ----------------
  const RING_A = Array.from({ length: N_RING }, (_, k) => (40 + k * 28) * Math.PI / 180);
  // punched (in order): front-left in the frame, front-right, his left, his right; the rest shot, front ones first
  const PUNCHED = [10, 0, 8, 2];
  const SHOT_RING = [1, 9, 3, 7, 4, 6, 5];
  const RING = RING_A.map((a, k) => ({ a, y: 1.52 + 0.22 * ((k % 3) / 2), ph: r() * 6.3, sc: 0.96 + 0.04 * ((k * 7) % 3) / 2 }));
  const ringPunchT = new Map(PUNCHED.map((k, n) => [k, B.punch[n]]));
  function ringPos(k, v) {
    const R0 = RING[k];
    const a = R0.a + 0.06 * Math.sin(v * 0.8 + k);
    let R = 1.34 + 0.05 * Math.sin(v * 1.1 + k * 2), y = R0.y + 0.06 * Math.sin(v * 1.6 + k);
    // after he has his gun the rest pull back and up a little
    R += 0.35 * sst(B.kick, B.kickUp + 0.2, v); y += 0.25 * sst(B.kick, B.kickUp + 0.3, v);
    let p = V3(SPEED0.x + R * Math.sin(a), y, SPEED0.z + R * Math.cos(a));
    // a punched one lunges at his face just before the punch
    const tp = ringPunchT.get(k);
    if (tp !== undefined) { const l = sst(tp - 0.42, tp - 0.04, v); const tgt = V3(SPEED0.x + 0.62 * Math.sin(a), 1.62, SPEED0.z + 0.62 * Math.cos(a)); p = V3(lerp(p.x, tgt.x, l), lerp(p.y, tgt.y, l), lerp(p.z, tgt.z, l)); }
    return p;
  }

  // ---------------- the booth: faces pressed on the window round Kreek, more behind ----------------
  const BO = [];
  const front = [[-3.36, 1.36], [-3.34, 2.5], [-2.98, 1.96], [-2.5, 2.66], [-3.08, 2.93]];
  for (const [x, y] of front) BO.push({ x, y, z: BOOTH.z - 0.42 - r() * 0.05, sc: 0.84 + r() * 0.05, ph: r() * 6.3 });
  while (BO.length < N_BOOTH) BO.push({ x: lerp(BOOTH.x0 + 0.5, BOOTH.x1 - 0.5, r()), y: 1.3 + r() * 1.5, z: lerp(BOOTH.z - 1.0, BOOTH.back + 0.5, r()), sc: 0.8 + r() * 0.08, ph: r() * 6.3 });

  const GUARD = V3(1.63, 1.7, -40.0);

  // ---------------- the ones hanging in the corridor ----------------
  const LO = [];
  const segD = (p, a, b) => { const ab = V3(b.x - a.x, b.y - a.y, b.z - a.z), L2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
    const t = clamp(((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / L2); const q = V3(a.x + ab.x * t, a.y + ab.y * t, a.z + ab.z * t); return { d: dist(p, q), q, t }; };
  // sightlines kept clear: [a, b, radius at a, radius at b, high ones allowed]
  const C0 = V3(CAM0.x, CAM0.y, CAM0.z);
  const m15 = path(MATEO_P, 1.5);
  const LANES = [
    [C0, V3(-2.55, 1.9, BOOTH.z), 0.3, 1.75, true],                 // the booth's window and door
    [C0, V3(2.0, 1.7, -40.1), 0.3, 1.15, true],                     // Joe's slot and the staring Kei
    [C0, V3(m15.x, 1.75, m15.z), 0.3, 1.35, true],                  // Mateo at 0:00-0:03
    [C0, V3(-1.5, 1.3, -25.4), 0.3, 1.35, true],                    // Kreek on the flood
  ];
  const TP = []; for (let u = 0; u <= 1.0001; u += 0.05) { const p = throwPos(B.release + u * (B.catch - B.release)); TP.push(V3(p.x, p.y, p.z)); }
  const inLanes = (p) => {
    for (const [a, b, r0, r1, hi] of LANES) { const q = segD(p, a, b); if (q.d < lerp(r0, r1, q.t) && !(hi && p.y - q.q.y > 1.95)) return true; }
    for (let i = 0; i < TP.length - 1; i++) if (segD(p, TP[i], TP[i + 1]).d < 1.05) return true;    // the thrown blaster's arc
    return false;
  };
  const blocked = (x, y, z) => {
    if (x < BOOTH.x1 + 0.55 && z > BOOTH.back - 0.7 && z < BOOTH.z + 0.8) return true;              // the booth
    if (x > 1.1 && z > -42.0 && z < -39.2) return true;                                           // the lockers and the guard
    if (Math.abs(x - SPEED0.x) < 2.3 && z > -15) return true;                                      // the ring
    // the runners' lanes (x -1.0 .. 2.9 at head height from z -4 to -36): only high ones there
    if (x > -1.15 && x < 3.0 && z > -37 && y < 3.9) return true;
    return false;
  };
  const add = (o) => LO.push({ ...o, sc: 0.8 + r() * 0.14, ph: r() * 6.3, yawS: (r() - 0.5) * 0.6 });
  // Kreek's: high over the corridor in front of the booth (they dive at him when he rides out)
  for (const [x, y, z] of [[-1.2, 4.3, -21.0], [0.2, 4.55, -23.0], [-0.6, 4.15, -24.8], [0.9, 4.45, -26.0], [-1.5, 4.6, -19.6],
    [0.45, 4.2, -20.4], [-0.25, 4.5, -27.2], [1.35, 4.3, -22.6], [-0.95, 4.35, -26.9]]) add({ x, y, z, zone: 'booth' });
  // Joe's: round the lockers, in the locker shot (above the staring one, and over the other three lockers)
  for (const [x, y, z] of [[1.07, 3.2, -38.9], [0.8, 2.85, -39.6], [1.31, 3.55, -39.2], [3.0, 3.35, -40.0], [3.4, 3.05, -39.8]]) add({ x, y, z, zone: 'lock' });
  let guard = 0;
  while (LO.length < N_LOIT && guard++ < 40000) {
    const z = lerp(-13.5, -44.5, Math.pow(r(), 0.85));
    const wall = r() < 0.4;
    const x = wall ? (r() < 0.5 ? -1 : 1) * lerp(2.65, 3.25, r()) : (r() * 2 - 1) * 2.4;
    const y = wall ? 1.5 + r() * 1.9 : Math.min(3.9 + r() * 0.9, roofY(x) - 0.75);
    const p = V3(x, y, z);
    if (blocked(x, y, z) || inLanes(p)) continue;
    if (LO.some((o) => Math.hypot(o.x - x, o.z - z) < 0.85 && Math.abs(o.y - y) < 1.2)) continue;
    add({ x, y, z, zone: 'mid' });
  }
  // when each one that is still there flees to the swarm (it rises and flies up the corridor over the five)
  // (the near ones go first, so they are all up the corridor ahead of you when you run up to the line)
  LO.forEach((o, k) => { o.tFlee = 22.55 + 1.15 * clamp((-13.5 - o.z) / 31) + 0.25 * ((k * 0.618) % 1); o.fx = o.x * 0.75; o.fy = 2.0 + 2.1 * ((k * 0.377) % 1); o.fd = 0.6 + 7 * ((k * 0.271) % 1); });

  // ---------------- the swarm ----------------
  const SW = [];
  for (let i = 0; i < N_SW; i++) {
    const fr = i < 170;
    SW.push({ x: (r() * 2 - 1) * 3.25, y: 1.25 + r() * (fr ? 2.4 : 3.1), d0: fr ? Math.pow(r(), 1.2) * 2.6 : 2.6 + Math.pow(r(), 1.5) * 17,
      ph: r() * 6.28, sc: 0.82 + r() * 0.14, sw: r() * 10, lagk: 0.04 + r() * 0.05, lives: [{ tS: -99, popT: Infinity, x: 0, y: 0, dS: 0, dHome: 0 }] });
    SW[i].lives[0].x = SW[i].x; SW[i].lives[0].y = SW[i].y; SW[i].lives[0].dHome = SW[i].d0; SW[i].lives[0].dS = SW[i].d0;
  }
  function swDepth(L, v) { return Math.max(L.dHome, L.dS - FLOW * Math.max(0, v - L.tS)); }
  function swPos(i, L, v) {
    const m = SW[i];
    const depth = swDepth(L, v);
    let z = frontZ(v - depth * m.lagk) - depth;
    let x = L.x + 0.25 * wobble(v * 0.35 + m.sw, 2), y = L.y + 0.13 * Math.sin(v * 1.7 + m.ph);
    const inDoor = 1 - sst(AIRLOCK_Z - 2.0, AIRLOCK_Z + 2.5, z);
    if (inDoor > 0) { x = lerp(x, x * 0.3, inDoor); y = lerp(y, Math.min(y, 2.0), inDoor); z = Math.max(z, AIRLOCK_Z - 3.5 - depth * 0.05); }
    // round Mateo while he runs and turns: a gap round his body
    if (v < B.fire1) { const mp = path(MATEO_P, v); const dz = mp.z - z; if (dz < 2.2 && dz > -1.0 && Math.abs(x - mp.x) < 1.2 && y < 2.4) z = mp.z - 2.2; }
    z = Math.min(z, -2.0);
    return V3(x, y, z);
  }
  const lifeAt = (i, v) => { for (const L of SW[i].lives) if (v >= L.tS && v < L.popT) return L; return null; };

  // ---------------- the last three ----------------
  const RUSH = [0, 1, 2].map((k) => ({ t0: 31.35 + 0.28 * k, x0: [-1.4, 1.1, 0.1][k], y0: [2.6, 2.1, 3.2][k] }));
  const fist = (k) => V3(-0.72 + [0.18, -0.2, 0.05][k], [1.72, 1.78, 1.95][k], LINE_Z1 - 0.75 - 0.95);

  // ---------------- where instance i is at v: {x, y, z, sc, look ('cam' | 'speed' | 'fixed'), yaw} or null ----------------
  const popAt = new Float64Array(N_KEIS).fill(Infinity);     // (for the non-swarm ones)
  const dive = new Map();                                     // loiterer -> {t0, t1, to}
  function posAt(i, v) {
    if (i < I_BOOTH) {
      const k = i - I_RING; if (v >= popAt[i]) return null;
      const p = ringPos(k, v); return { ...p, sc: RING[k].sc, look: 'speed' };
    }
    if (i < I_GUARD) {
      const b = BO[i - I_BOOTH]; if (v >= popAt[i]) return null;
      return { x: b.x + 0.03 * Math.sin(v * 1.3 + b.ph), y: b.y + 0.04 * Math.sin(v * 1.7 + b.ph), z: b.z, sc: b.sc, look: 'cam' };
    }
    if (i === I_GUARD) {
      if (v >= popAt[i]) return null;
      return { x: GUARD.x + 0.015 * Math.sin(v * 0.9), y: GUARD.y + 0.03 * Math.sin(v * 1.4), z: GUARD.z, sc: 1.02, look: 'fixed', yaw: 1.32 };
    }
    if (i < I_SW) {
      const o = LO[i - I_LOIT]; if (v >= popAt[i]) return null;
      let x = o.x + 0.12 * Math.sin(v * 0.3 + o.ph), y = o.y + 0.1 * Math.sin(v * 1.4 + o.ph), z = o.z;
      const dv = dive.get(i);
      if (dv) { const k = sst(dv.t0, dv.t1, v); x = lerp(x, dv.to.x, k); y = lerp(y, dv.to.y, k); z = lerp(z, dv.to.z, k); }
      // Joe's ones turn to stare at his door when it opens
      let look = 'cam', yaw;
      if (o.zone === 'lock' && v > B.door) { look = 'fixed'; yaw = Math.atan2(SLOT.x - x, -40.0 - z); }
      // the rest flee to the swarm: up and away down the corridor, then they ride with its front
      if (v > o.tFlee) {
        // (high in the middle of the flight: over the heads of the five gathering up there)
        const u = Math.min(1, (v - o.tFlee) / 1.5), k = sst(0, 1, u);
        const tz = frontZ(v) - o.fd;
        const yl = lerp(y, Math.min(o.fy, roofY(o.fx) - 0.9), k);
        x = lerp(x, o.fx, k); y = yl + Math.max(0, Math.min(4.1, roofY(x) - 0.8) - yl) * Math.sin(Math.PI * u); z = lerp(z, tz, k);
      }
      if (v > GONE + 0.02) return null;
      return { x: clamp(x, -3.4, 3.4), y, z, sc: o.sc, look, yaw, yawS: o.yawS, ph: o.ph };
    }
    if (i < I_RUSH) {
      const k = i - I_SW; const L = lifeAt(k, v); if (!L || v > GONE) return null;
      const p = swPos(k, L, v);
      return { ...p, sc: SW[k].sc * (L.tS > 0 ? sst(L.tS, L.tS + 0.25, v) : 1), look: 'cam', ph: SW[k].ph };
    }
    const k = i - I_RUSH, R0 = RUSH[k];
    if (v < R0.t0 || v >= popAt[i]) return null;
    const u = clamp((v - R0.t0) / (B.rushK[k] - R0.t0)), e = u * u * (0.4 + 0.6 * u);
    const a = V3(R0.x0, R0.y0, AIRLOCK_Z - 1.0), b = fist(k);
    return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) + 0.6 * Math.sin(Math.PI * u), z: lerp(a.z, b.z, e) - 0.38, sc: 0.95, look: 'cam' };
  }
  // is it there and in plain sight at v (in front of the airlock)?
  const alive = (i, v) => { const p = posAt(i, v); return p && p.z > AIRLOCK_Z + 0.6 && p.sc > 0.5 ? p : null; };

  // ---------------- the shots, in time order ----------------
  const pops = [];                                    // {t, i, x, y, z, kind, by, w, fountain}
  const shotTarget = [];                              // per shot: {x, y, z} (the bolt's end) or null
  const popOne = (i, t, kind, by, extra = {}) => {
    const p = posAt(i, t); if (!p) return false;
    if (i >= I_SW && i < I_RUSH) {
      const k = i - I_SW, L = lifeAt(k, t); if (!L) return false;
      L.popT = t;
      if (t < NO_RESPAWN) {
        const tS = t + 0.35 + r() * 0.7;
        const dS = frontZ(tS) - (AIRLOCK_Z - 2.5 - r() * 6);
        SW[k].lives.push({ tS, popT: Infinity, x: (r() * 2 - 1) * 3.2, y: 1.25 + r() * 3.0, dS, dHome: t > 26.5 ? 0.3 + r() * 2.0 : 0.3 + Math.pow(r(), 1.4) * 9 });
      }
    } else popAt[i] = t;
    pops.push({ t, i, x: p.x, y: p.y, z: p.z, kind, by, w: 1, ...extra });
    return true;
  };
  // nearest alive one of a group to a point at t
  const nearest = (lo, hi, t, want, score = null) => {
    let best = -1, bd = 1e9, bp = null;
    for (let i = lo; i < hi; i++) { const p = alive(i, t); if (!p) continue; const d = score ? score(p, i) : dist(p, want); if (d < bd) { bd = d; best = i; bp = p; } }
    return best >= 0 ? { i: best, p: bp, d: bd } : null;
  };
  const swFront = (t) => frontZ(t);
  // a burst in the swarm: the hit one, its neighbours, and (chain) a line of them deeper in
  function swarmBurst(S, hit, rr, dd, chainR, chainD, kind) {
    const t = S.t, hp = hit.p, hd = swFront(t) - hp.z;
    popOne(hit.i, t + 0.02, kind, S.by, { fountain: kind === 'erupt' });
    for (let i = I_SW; i < I_RUSH; i++) {
      if (i === hit.i) continue;
      const p = alive(i, t); if (!p) continue;
      const dxy = Math.hypot(p.x - hp.x, p.y - hp.y), d = swFront(t) - p.z;
      if (dxy < rr && d < hd + dd && d > hd - 0.8) popOne(i, t + 0.04 + 0.06 * dxy + 0.04 * Math.max(0, d - hd), kind, S.by, { fountain: kind === 'erupt' });
      else if (chainR > 0 && dxy < chainR && d >= hd + dd && d < hd + chainD) popOne(i, t + 0.1 + 0.035 * (d - hd), kind + 'Deep', S.by);
    }
  }
  for (const S of SHOTS) {
    const t = S.t;
    let tgt = null;
    if (S.kind === 'erupt' || S.kind === 'swarm') {
      const fz = swFront(t);
      const want = V3(S.want[0], S.want[1], fz);
      const hit = nearest(I_SW, I_RUSH, t, want, (p) => Math.hypot(p.x - want.x, p.y - want.y) + 0.5 * Math.max(0, fz - p.z));
      if (hit) { tgt = hit.p; S.kind === 'erupt' ? swarmBurst(S, hit, 1.35, 2.2, 0.75, 9, 'erupt') : swarmBurst(S, hit, 0.95, 1.5, 0.6, 6, 'swarm'); }
    } else if (S.kind === 'wall') {
      const fz = swFront(t);
      const want = V3(S.want[0], S.want[1], fz);
      const sc = (p) => Math.hypot(p.x - want.x, p.y - want.y) + 0.45 * Math.max(0, fz - p.z);
      const a = nearest(I_SW, I_RUSH, t, want, sc), b = nearest(I_LOIT, I_SW, t, want, (p, i) => (v_fled(i, t) ? sc(p) : 1e9));
      const hit = !a ? b : !b ? a : a.d <= b.d ? a : b;
      if (hit) { tgt = hit.p; if (hit.i >= I_SW) swarmBurst(S, hit, 0.85, 1.0, 0, 0, 'wall'); else popOne(hit.i, t + 0.02, 'wall', S.by); }
    } else if (S.kind === 'punch') {
      const k = PUNCHED[S.k]; tgt = posAt(I_RING + k, t); popOne(I_RING + k, t + 0.02, 'punch', S.by);
    } else if (S.kind === 'ring') {
      const k = SHOT_RING[S.k]; tgt = posAt(I_RING + k, t); popOne(I_RING + k, t + 0.03, 'ring', S.by);
    } else if (S.kind === 'booth') {
      const i = I_BOOTH + S.k; tgt = posAt(i, t); popOne(i, t + 0.03, 'booth', S.by);
    } else if (S.kind === 'guard') {
      tgt = posAt(I_GUARD, t); popOne(I_GUARD, t + 0.03, 'guard', S.by);
    } else if (S.kind === 'loit') {
      // the nearest one of that zone still there
      const zone = S.zone;
      let best = -1, bd = 1e9;
      for (let i = I_LOIT; i < I_SW; i++) { const o = LO[i - I_LOIT]; if (o.zone !== zone || popAt[i] < Infinity) continue; const d = zone === 'booth' ? -o.y + 0.2 * Math.abs(o.z + 23) : Math.abs(o.x - 2.1) * 0.3 + i * 0.001; if (d < bd) { bd = d; best = i; } }
      if (best >= 0) {
        if (zone === 'booth') {
          // it dives at Kreek and is shot on the way down
          const kp = crewXZ('kreek', t);
          const o = LO[best - I_LOIT];
          dive.set(best, { t0: t - 0.55, t1: t + 0.35, to: V3(lerp(o.x, kp.x, 0.62), lerp(o.y, 2.2, 0.62), lerp(o.z, kp.z, 0.62)) });
        }
        tgt = posAt(best, t); popOne(best, t + 0.03, 'loit', S.by);
      }
    } else if (S.kind === 'rush') {
      const i = I_RUSH + S.k; tgt = posAt(i, t); popOne(i, t + 0.0, 'rush', S.by);
    } else if (S.kind === 'giant') {
      tgt = null;      // (main.js aims these at the face itself)
    }
    shotTarget[S.j] = tgt ? V3(tgt.x, tgt.y, tgt.z) : null;
  }
  function v_fled(i, t) { const o = LO[i - I_LOIT]; return t > o.tFlee + 1.0; }
  // the booth's other ten burst one after another as he kicks the door open (their coins are the flood)
  { let n = 0; for (let i = I_BOOTH; i < I_GUARD; i++) if (popAt[i] === Infinity) { popOne(i, B.kickDoor + 0.02 + 0.032 * n++, 'boothBurst', 'kreek'); } }
  // any of the swarm (or the ones that fled to it) still in sight at the end of the line: the last bolts of the volley
  const FINAL = [];
  { const tF = 30.9; let n = 0;
    for (let i = I_LOIT; i < I_RUSH; i++) { const p = alive(i, tF); if (!p) continue; const t = tF + 0.012 * (n++ % 8); if (popOne(i, t, 'wall', 'line')) FINAL.push({ t, p }); } }
  pops.sort((a, b) => a.t - b.t);

  // ---------------- the count ----------------
  // single Keis count one each. The swarm bursts stand for the Keis packed behind the front row: Mateo's first volley is worth
  // 2,400 in all, and the line's bursts share what is left so the counter reads exactly 4,000 when the line caption comes on and
  // 3 when the last three come out; Mateo's fire behind the lockers takes the rest.
  const isLine = (p) => p.kind === 'wall' || p.kind === 'wallDeep';
  const isSw = (p) => p.i >= I_SW && p.i < I_RUSH;
  const er = pops.filter((p) => p.kind === 'erupt' || p.kind === 'eruptDeep');
  er.forEach((p) => { p.w = 2400 / er.length; });
  const line = pops.filter(isLine);
  // the caption comes on with the first line burst after 25.55 s
  const capIdx = line.findIndex((p) => p.t >= 25.55);
  const nb = line.length - (capIdx + 1);
  const wl = 3997 / nb;
  line.forEach((p) => { p.w = wl; });
  const sw2 = pops.filter((p) => (p.kind === 'swarm' || p.kind === 'swarmDeep'));
  const singlesBefore = pops.filter((p) => !isLine(p) && !er.includes(p) && !sw2.includes(p) && p.t <= line[capIdx].t).length;
  const W2 = 6000 - 2400 - singlesBefore - (capIdx + 1) * wl;
  sw2.forEach((p) => { p.w = W2 / sw2.length; });
  // (the ones that fled into the wall and were shot there count as line bursts above; any single after that is one Kei)
  const T_CAP = line[capIdx].t;
  const cum = []; { let s = 0; for (const p of pops) { s += p.w; cum.push(s); } }
  function countAt(sv) {
    if (sv >= B.faceIn) return 1;
    let lo = 0, hi = pops.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (pops[m].t <= sv) lo = m + 1; else hi = m; }
    const gone = lo > 0 ? cum[lo - 1] : 0;
    return Math.max(0, Math.round(RISE(sv) - gone));
  }
  // the captions with the line's real time and number
  // (it comes on with the next burst, so 'Under 4,000' is true on every frame while the counter races on down)
  const caps = CAPTIONS.map((c) => (c[0] === 'LINE' ? [line[capIdx + 1].t, c[1], c[2].replace('N', fmt(countAt(T_CAP)))] : c));

  return {
    posAt, pops, shotTarget, countAt, caps, T_CAP, RING, BO, LO, SW, GUARD, FINAL,
    groups: { I_RING, I_BOOTH, I_GUARD, I_LOIT, I_SW, I_RUSH, N_KEIS },
    lifeAt,
  };
}

let _plan = null;
export const plan = () => (_plan || (_plan = makePlan()));
// (for the overlay: counter at video time v)
export const countAtVideo = (v) => plan().countAt(storyV(v));
