// A person who takes real steps (the footstep planner from everyone-vanishes, made reusable): planPath(START, MOVES) lays
// each move out as footsteps (a planted foot keeps its spot of the floor until it lifts; side and back steps; a steady speed
// through the middle of a move, eased only at its first and last step; a turn under ~40 degrees is a pivot on the spot),
// and makePoser() puts a jointed figure (you.js) on top: the pelvis rides between the feet, the legs are solved in 3D to the
// feet's spots, one reaction pose per beat (each a different outline, hands on arcs that settle in 0.3-0.5 s).
// Yaw: the figure faces +z at 0, so forward = (sin yaw, cos yaw); facing down the avenue (-z) is PI; a left turn adds.
import * as THREE from 'three';
import { smooth, clamp, lerp, wobble } from './util.js';

const W = 0.105;                                    // each foot's offset from the centre line
const sm = smooth;

// ---- the moves: { t0, t1, x, z, yaw (facing at the end), gait } (gaits: walk, side, back, run, turn, pivot) ----
export function planPath(START, MOVES) {
  function nSteps(m, d, dyaw) {
    if (m.gait === 'pivot') return 0;
    if (m.gait === 'turn') return Math.max(2, Math.ceil(Math.abs(dyaw) / 0.55) + 1);
    const L = { walk: 0.66, side: 0.4, back: m.fast ? 0.55 : 0.42, run: 1.2 }[m.gait];
    return Math.max(2, Math.ceil(d / L));
  }
  // distance fraction at u (0..1) for a trapezoid with ramps r at each end
  function trap(u, r) {
    u = clamp(u);
    const v = 1 / (1 - r);
    if (u < r) return v * u * u / (2 * r);
    if (u > 1 - r) { const w = 1 - u; return 1 - v * w * w / (2 * r); }
    return v * (r / 2 + (u - r));
  }
  const PLAN = [];
  {
    let cur = { x: START.x, z: START.z, yaw: START.yaw };
    for (const m of MOVES) {
      const mm = { ...m, x: m.x ?? cur.x, z: m.z ?? cur.z, yaw: m.yaw ?? cur.yaw };
      const dx = mm.x - cur.x, dz = mm.z - cur.z, d = Math.hypot(dx, dz), dyaw = mm.yaw - cur.yaw;
      const n = nSteps(mm, d, dyaw);
      PLAN.push({ ...mm, from: { ...cur }, n, d, r: n ? (mm.gait === 'run' ? 0.3 : Math.min(0.5, 1 / n)) : 0.5 });
      cur = { x: mm.x, z: mm.z, yaw: mm.yaw };
    }
  }
  function moveAt(v) {
    let last = null;
    for (const p of PLAN) { if (v < p.t0) break; last = p; }
    return last;
  }
  function pathAt(v) {
    const p = moveAt(v);
    if (!p) return { x: START.x, z: START.z, yaw: START.yaw, moving: 0 };
    const T = p.t1 - p.t0, u = (v - p.t0) / T;
    if (u >= 1) return { x: p.x, z: p.z, yaw: p.yaw, moving: 0 };
    const k = p.gait === 'pivot' || p.gait === 'turn' ? sm(0, 1, u) : trap(u, p.r);
    const ky = p.gait === 'run' ? sm(0, 0.35, u) : sm(0, 1, u);
    return { x: lerp(p.from.x, p.x, k), z: lerp(p.from.z, p.z, k), yaw: lerp(p.from.yaw, p.yaw, ky), moving: 1, gait: p.gait, u };
  }
  // ---- the footsteps: FEET[i] (0 = right, 1 = left): [{ ts, te, to: {x, z, yaw}, h (lift), kind }] ----
  const side = (i) => (i === 0 ? -1 : 1);
  const leftOf = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];
  function stance(x, z, yaw, i, spread = 1) { const [lx, lz] = leftOf(yaw); return { x: x + side(i) * W * spread * lx, z: z + side(i) * W * spread * lz, yaw: yaw + side(i) * 0.07 }; }
  const FEET = [[], []];
  const startFoot = [stance(START.x, START.z, START.yaw, 0), stance(START.x, START.z, START.yaw, 1)];
  {
    const planted = [startFoot[0], startFoot[1]];
    const push = (i, s) => { FEET[i].push(s); planted[i] = s.to; };
    // keep the feet from crossing: in the body frame at yaw, the left foot stays >= 0.15 m left of the right one
    const uncross = (i, spot, yaw) => {
      const o = planted[1 - i], [lx, lz] = leftOf(yaw);
      const lat = (spot.x - o.x) * lx + (spot.z - o.z) * lz;
      if (side(i) * lat < 0.15) { const fix = side(i) * 0.15 - lat; spot.x += fix * lx; spot.z += fix * lz; }
      return spot;
    };
    for (const p of PLAN) {
      const T = p.t1 - p.t0;
      if (p.gait === 'pivot') continue;
      const n = p.n, dt = T / n;
      const [lx, lz] = leftOf(p.from.yaw), lat = (p.x - p.from.x) * lx + (p.z - p.from.z) * lz;
      let first;
      if (p.gait === 'turn') first = p.yaw > p.from.yaw ? 1 : 0;
      else if (Math.abs(lat) > 0.3 * p.d) first = lat > 0 ? 1 : 0;
      else first = FEET[0].length + FEET[1].length === 0 ? 0 : (FEET[0].at(-1)?.te ?? -9) > (FEET[1].at(-1)?.te ?? -9) ? 1 : 0;
      const swingK = p.gait === 'run' ? 1.4 : p.gait === 'turn' ? 0.75 : 0.85;
      const h = p.gait === 'run' ? 0.2 : p.gait === 'turn' ? 0.1 : p.gait === 'back' ? 0.11 : 0.13;
      const lead = p.gait === 'run' ? 0.3 : p.gait === 'turn' ? 0 : 0.55;
      for (let k = 0; k < n; k++) {
        const i = (first + k) % 2;
        const te = p.t0 + (k + 1) * dt;
        let ts = te - swingK * dt * (k === 0 || k === n - 1 ? 1.15 : 1);
        if (ts < p.t0 - 0.05) ts = p.t0 - 0.05;
        const ta = Math.min(p.t1, te + lead * dt);
        const c = pathAt(ta);
        const spot = uncross(i, stance(c.x, c.z, c.yaw, i, p.gait === 'run' ? 0.7 : 1), c.yaw);
        push(i, { ts, te, to: spot, h, kind: p.gait });
      }
      // close the trailing foot into a stance if it was left behind
      for (const i of [0, 1]) {
        const want = stance(p.x, p.z, p.yaw, i, 1), at = planted[i];
        if (Math.hypot(want.x - at.x, want.z - at.z) > 0.09 || Math.abs(want.yaw - at.yaw) > 0.3) {
          if (p.gait === 'run') continue;
          const lastTe = Math.max(FEET[0].at(-1)?.te ?? -9, FEET[1].at(-1)?.te ?? -9);
          const ts = Math.max(lastTe - 0.05, p.t1 - 0.1);
          push(i, { ts, te: ts + 0.32, to: uncross(i, want, p.yaw), h: 0.08, kind: 'close' });
        }
      }
    }
  }
  const HEEL = { walk: 0.5, run: 0.6, side: 0.15, back: 0, turn: 0.1, close: 0.1 };
  function footAt(i, v) {
    const L = FEET[i];
    let prev = startFoot[i];
    for (let k = 0; k < L.length; k++) {
      const s = L[k];
      const p0 = HEEL[s.kind] ?? 0;
      if (v < s.ts) {
        const pre = Math.min(0.3, (s.ts - (k ? L[k - 1].te : -9)) * 0.6);
        return { x: prev.x, z: prev.z, y: 0, yaw: prev.yaw, pitch: p0 * sm(s.ts - pre, s.ts, v), swing: -1 };
      }
      if (v < s.te) {
        const u = (v - s.ts) / (s.te - s.ts), e = sm(0, 1, u);
        const lift = s.h * Math.sin(Math.PI * Math.pow(u, 0.85));
        const pitch = p0 * (1 - sm(0, 0.4, u)) - (s.kind === 'back' ? -0.2 : 0.25) * sm(0.5, 0.85, u) * (1 - sm(0.88, 1, u));
        return { x: lerp(prev.x, s.to.x, e), z: lerp(prev.z, s.to.z, e), y: lift, yaw: lerp(prev.yaw, s.to.yaw, e), pitch, swing: u };
      }
      prev = s.to;
    }
    return { x: prev.x, z: prev.z, y: 0, yaw: prev.yaw, pitch: 0, swing: -1 };
  }
  const STEPS = FEET.flatMap((L, i) => L.map((s) => [i, s.ts, s.te, s.to.x, s.to.z, s.kind]));
  return { pathAt, footAt, STEPS };
}

// ---- poses: hands R / L in your own frame (x to your left, y up, z ahead), elbow poles, head [down, left], lean, sink,
// twist (hips), chest, shrug, hunch, curl. Standing 0.5 m from the rail, its top bar is at about [.., 1.12, 0.5]. ----
export const P = {
  walk: { R: [-0.27, 0.86, 0.02], L: [0.27, 0.86, 0.02] },
  stand: { R: [-0.27, 0.85, 0.04], L: [0.27, 0.85, 0.04] },
  rail: { R: [-0.3, 1.13, 0.5], L: [0.3, 1.13, 0.5], lean: 0.13, curl: 0.9, poleR: [-0.7, 0.9, 0.0], poleL: [0.7, 0.9, 0.0] },
  railLow: { R: [-0.34, 1.13, 0.5], L: [0.34, 1.13, 0.5], lean: 0.42, head: [0.45, 0], sink: 0.05, curl: 0.9, poleR: [-0.8, 1.1, 0.0], poleL: [0.8, 1.1, 0.0] },
  railOne: { R: [-0.3, 1.13, 0.5], L: [0.27, 0.86, 0.04], lean: 0.08, curl: 0.8, poleR: [-0.7, 0.9, 0.0] },
  // (turned ~40 degrees right: the left arm points down the avenue, a little below level, and shows from behind)
  pointDown: { R: [-0.27, 0.86, 0.06], L: [0.52, 1.3, 0.42], head: [0.12, 0.6], lean: 0.05, curl: 0.4, poleL: [0.9, 0.9, -0.3], chest: 0.1 },
  pointFar: { R: [-0.27, 0.86, 0.06], L: [0.5, 1.56, 0.36], head: [-0.06, 0.65], lean: -0.02, curl: 0.4, poleL: [0.9, 1.0, -0.4], chest: 0.12 },
  pointR: { R: [-0.5, 1.5, 0.36], L: [0.27, 0.86, 0.06], head: [-0.04, -0.65], lean: -0.02, curl: 0.4, poleR: [-0.9, 1.0, -0.4], chest: -0.12 },
  shout: { R: [-0.11, 1.52, 0.17], L: [0.11, 1.52, 0.17], head: [-0.1, 0], lean: 0.1, curl: 0.5, poleR: [-0.9, 1.35, 0.0], poleL: [0.9, 1.35, 0.0] },
  phone: { R: [-0.14, 1.58, 0.3], L: [0.27, 0.86, 0.04], head: [-0.05, 0], curl: 0.8, poleR: [-0.7, 1.1, 0.0] },
  visor: { R: [-0.27, 0.86, 0.04], L: [0.15, 1.64, 0.15], head: [-0.06, 0], lean: 0.04, curl: 0.15, poleL: [0.95, 1.5, 0.0] },
  mouth: { R: [-0.04, 1.53, 0.14], L: [0.3, 0.88, 0.04], head: [0.04, 0], shrug: 0.03, curl: 0.3, poleR: [-0.7, 1.1, 0.1] },
  hug: { R: [0.14, 1.2, 0.17], L: [-0.14, 1.26, 0.19], head: [0.12, 0], shrug: 0.05, hunch: 0.12, curl: 0.7, poleR: [-0.6, 1.0, 0.1], poleL: [0.6, 1.0, 0.1] },
  wave: { R: [-0.27, 0.86, 0.04], L: [0.42, 1.92, 0.08], head: [-0.1, 0.1], lean: -0.03, curl: 0.05, poleL: [1.0, 1.4, -0.2] },
  hair: { R: [-0.07, 1.72, 0.0], L: [0.07, 1.72, 0.0], head: [0.1, 0], lean: 0.02, curl: 0.5, poleR: [-1.0, 1.42, -0.1], poleL: [1.0, 1.42, -0.1] },
  wipe: { R: [-0.27, 0.86, 0.04], L: [-0.03, 1.6, 0.14], head: [0.2, -0.2], hunch: 0.1, curl: 0.5, poleL: [0.9, 1.3, 0.1] },
  startle: { R: [-0.36, 0.95, 0.12], L: [0.36, 0.95, 0.12], head: [-0.12, 0], lean: -0.04, shrug: 0.02, curl: 0.25 },
  flinch: { R: [-0.1, 1.18, 0.24], L: [0.1, 1.18, 0.24], head: [0.35, 0], lean: 0.08, sink: 0.12, shrug: 0.06, hunch: 0.28, curl: 0.9, poleR: [-0.4, 0.8, -0.3], poleL: [0.4, 0.8, -0.3] },
  armsWide: { R: [-0.74, 1.2, 0.14], L: [0.74, 1.2, 0.14], head: [-0.06, -0.12], lean: -0.03, curl: 0.15, poleR: [-0.8, 0.6, -0.5], poleL: [0.8, 0.6, -0.5] },
  halfTurn: { R: [-0.25, 0.88, 0.1], L: [0.3, 0.9, -0.02], head: [0.05, 0.75], twist: 0.3, chest: 0.45 },
  halfTurnR: { R: [-0.3, 0.9, -0.02], L: [0.25, 0.88, 0.1], head: [0.05, -0.75], twist: -0.3, chest: -0.45 },
  shrugUp: { R: [-0.5, 1.05, 0.22], L: [0.5, 1.05, 0.22], head: [0.0, 0.3], shrug: 0.06, curl: 0.1, poleR: [-0.6, 0.6, -0.2], poleL: [0.6, 0.6, -0.2] },
  backoff: { R: [-0.33, 1.12, 0.36], L: [0.46, 0.98, -0.05], head: [0.0, 0.0], lean: -0.08, curl: 0.2, poleR: [-0.5, 0.6, 0.0] },
  lookBack: { R: [-0.24, 0.86, -0.04], L: [0.3, 0.87, 0.1], head: [0.0, -0.95], chest: -0.4, twist: -0.12 },
  lookBackL: { R: [-0.3, 0.87, 0.1], L: [0.24, 0.86, -0.04], head: [0.0, 0.95], chest: 0.4, twist: 0.12 },
  tense: { R: [-0.34, 0.9, 0.1], L: [0.34, 0.9, 0.1], head: [-0.08, 0], lean: 0.06, shrug: 0.035, curl: 1.0 },
  brace: { R: [-0.42, 1.0, 0.26], L: [0.42, 1.0, 0.26], head: [-0.05, 0], lean: 0.14, sink: 0.14, curl: 0.6, poleR: [-0.8, 0.6, -0.1], poleL: [0.8, 0.6, -0.1] },
  recoil: { R: [-0.3, 0.84, -0.2], L: [0.3, 0.84, -0.2], head: [-0.2, 0], lean: -0.12, curl: 0.3, poleR: [-0.6, 1.0, 0.3], poleL: [0.6, 1.0, 0.3] },
  hipsHands: { R: [-0.2, 0.98, -0.06], L: [0.2, 0.98, -0.06], head: [0.05, 0.3], lean: -0.02, curl: 0.8, poleR: [-0.9, 1.0, -0.2], poleL: [0.9, 1.0, -0.2] },
  handsUp: { R: [-0.24, 1.3, 0.32], L: [0.24, 1.3, 0.32], head: [-0.05, 0], lean: -0.1, sink: 0.05, curl: 0.1, poleR: [-0.7, 0.8, -0.2], poleL: [0.7, 0.8, -0.2] },
  lookDown: { R: [-0.4, 0.9, 0.06], L: [0.4, 0.9, 0.06], head: [0.5, 0], lean: 0.08, curl: 0.3 },
  shield: { R: [-0.36, 0.92, -0.12], L: [-0.02, 1.52, 0.2], head: [0.3, -0.6], lean: 0.12, sink: 0.12, hunch: 0.25, shrug: 0.05, curl: 0.7, poleL: [0.8, 1.3, 0.1], chest: -0.2 },
  shieldUp: { R: [-0.4, 0.95, -0.1], L: [0.02, 1.7, 0.24], head: [-0.4, 0.15], lean: -0.2, sink: 0.22, hunch: 0.1, curl: 0.3, poleR: [-0.7, 0.7, -0.4], poleL: [0.95, 1.5, 0.1], chest: 0.15 },
  crouchPeer: { R: [-0.3, 0.75, 0.42], L: [0.3, 0.75, 0.42], head: [0.2, 0], lean: 0.3, sink: 0.4, curl: 0.8, poleR: [-0.8, 0.9, 0.1], poleL: [0.8, 0.9, 0.1] },
  // (the right hand stays on the rail, the left takes hold of the arm of whoever stands on your left)
  grab: { R: [-0.3, 1.13, 0.5], L: [0.7, 1.22, 0.14], head: [0.0, -0.55], lean: 0.05, chest: 0.18, curl: 0.9, poleR: [-0.7, 0.9, 0.0], poleL: [0.6, 0.8, -0.3] },
  fend: { R: [-0.3, 1.28, 0.44], L: [0.3, 1.28, 0.44], head: [-0.2, 0], lean: -0.1, sink: 0.08, curl: 0.05, poleR: [-0.8, 0.8, 0.0], poleL: [0.8, 0.8, 0.0] },
  run: { R: [-0.24, 1.0, 0.1], L: [0.24, 1.0, 0.1], head: [-0.05, 0], lean: 0.16, curl: 0.9, poleR: [-0.4, 0.7, -0.6], poleL: [0.4, 0.7, -0.6] },
};
const DEF = { head: [0, 0], lean: 0, sink: 0, twist: 0, chest: 0, shrug: 0, hunch: 0, curl: 0.55, poleR: [-0.75, 0.9, -0.45], poleL: [0.75, 0.9, -0.45] };
for (const k in P) P[k] = { ...DEF, ...P[k] };

const HIP_REACH = 0.818, HIP_Y = 0.91;
const up = new THREE.Vector3(0, 1, 0);
const ease = (u) => { u = clamp(u); return 1 + 1.6 * (u - 1) ** 3 + 0.6 * (u - 1) ** 2; };     // (a little overshoot, then settles)
function lerpPose(a, b, k, out) {
  for (const key of ['lean', 'sink', 'twist', 'chest', 'shrug', 'hunch', 'curl']) out[key] = lerp(a[key], b[key], k);
  out.head = [lerp(a.head[0], b.head[0], k), lerp(a.head[1], b.head[1], k)];
  for (const key of ['R', 'L', 'poleR', 'poleL']) out[key] = a[key].map((x, j) => lerp(x, b[key][j], k));
  return out;
}
// fig: makeYou(...); path: planPath(...); SEQ: [[t, pose, blend s]]; HEAD: [[t, down, left]]; baseY: the floor's height
export function makePoser(fig, path, SEQ, HEAD, baseY, seed = 0) {
  for (const [, name] of SEQ) if (!P[name]) throw new Error(`no pose "${name}"`);
  const memo = new Map();
  function poseAt(v, depth = 0) {
    let i = 0;
    while (i < SEQ.length - 1 && v >= SEQ[i + 1][0]) i++;
    const [t0, name, dur] = SEQ[i];
    const cur = P[name];
    if (i === 0 || depth > 60) return { ...cur, name, k: 1 };
    let prev = memo.get(i);
    if (!prev) { prev = poseAt(t0 - 1e-4, depth + 1); memo.set(i, prev); }
    const u = clamp((v - t0) / dur), k = ease(u);
    const out = lerpPose(prev, cur, k, {});
    const b = Math.sin(Math.PI * clamp(u)) * (dur < 0.2 ? 0.03 : 0.07);
    out.R[0] -= b; out.R[2] += b * 0.8; out.L[0] += b; out.L[2] += b * 0.8;
    out.name = name; out.k = k;
    return out;
  }
  function headAt(v) {
    if (!HEAD.length) return [0, 0];
    let i = 0;
    while (i < HEAD.length - 1 && v >= HEAD[i + 1][0]) i++;
    const a = HEAD[Math.max(0, i - 1)], b = HEAD[i];
    if (i === 0) return [b[1], b[2]];
    const k = smooth(b[0], b[0] + 0.45, v);
    return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  }
  const tmp = new THREE.Vector3();
  return function pose(v, floorDy = 0, breathFast = 0) {
    const pa = path.pathAt(v), po = poseAt(v), hd = headAt(v);
    const F = [path.footAt(0, v), path.footAt(1, v)];
    const yaw = pa.yaw, by = baseY + floorDy;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
    const feetW = F.map((f) => {
      const sx = Math.sin(f.yaw), sz = Math.cos(f.yaw), p = f.pitch;
      let df, du;
      if (p >= 0) { df = 0.13 - 0.13 * Math.cos(p) + 0.075 * Math.sin(p); du = 0.13 * Math.sin(p) + 0.075 * Math.cos(p); }
      else { const q = -p; df = -0.07 + 0.07 * Math.cos(q) - 0.075 * Math.sin(q); du = 0.07 * Math.sin(q) + 0.075 * Math.cos(q); }
      return { ax: f.x + sx * df, ay: by + f.y + du, az: f.z + sz * df, yaw: f.yaw, pitch: p };
    });
    const still = 1 - clamp(pa.moving || 0);
    const mx = (F[0].x + F[1].x) / 2, mz = (F[0].z + F[1].z) / 2;
    let cx = lerp(pa.x, mx, 0.45), cz = lerp(pa.z, mz, 0.45);
    const shift = 0.03 * Math.sin(v * (1.2 + 0.3 * seed) + seed * 5) * still;
    cx += lx * shift; cz += lz * shift;
    const bf = 2.3 + 2.6 * breathFast;
    const breath = Math.sin(v * bf + seed * 3) * (0.012 + 0.016 * breathFast);
    let hipH = HIP_Y - po.sink - 0.2 * breath;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      const hx = cx + lx * 0.105 * s, hz = cz + lz * 0.105 * s;
      const dh = Math.hypot(feetW[i].ax - hx, feetW[i].az - hz);
      hipH = Math.min(hipH, feetW[i].ay - by + Math.sqrt(Math.max(HIP_REACH * HIP_REACH - dh * dh, 0.01)) + 0.01);
    }
    fig.root.rotation.set(0, yaw, 0);
    fig.root.position.set(cx - 0.105 * lx, by, cz - 0.105 * lz);
    fig.root.updateMatrixWorld(true);
    const fwdOf = (f) => (f.x - cx) * fx + (f.z - cz) * fz;
    const walking = po.name === 'walk' || po.name === 'stand' || po.name === 'run' ? 1 : 0.25;
    const sw = clamp((fwdOf(F[1]) - fwdOf(F[0])) / 0.7, -1, 1) * walking * (po.name === 'run' ? 0.32 : 0.2) * (pa.moving ? 1 : 0.3);
    const twist = po.twist + (pa.moving && pa.gait === 'walk' ? -0.12 * sw : 0);
    const toW = (a, dz = 0, dy = 0) => {
      tmp.set(a[0], a[1] + dy, a[2] + dz).applyAxisAngle(up, twist * 0.6 + po.chest * 0.6);
      tmp.applyAxisAngle(up, yaw);
      return new THREE.Vector3(tmp.x + cx, tmp.y + by, tmp.z + cz);
    };
    fig.pose({
      head: [po.head[0] + hd[0] + 0.02 * wobble(v * 0.8, 2 + seed), po.head[1] + hd[1] + 0.04 * wobble(v * 0.5, 5 + seed)],
      lean: po.lean + 0.01 * breath, hipH, shiftX: 0, twist, chestTwist: po.chest, hunch: po.hunch, shrug: po.shrug + breath * 0.4,
      curl: 0.5, feetW, kneeW: feetW.map((f, i) => new THREE.Vector3(f.ax + Math.sin(f.yaw) * 1.2 + lx * (i ? 0.15 : -0.15), by + 0.6, f.az + Math.cos(f.yaw) * 1.2 + lz * (i ? 0.15 : -0.15))),
      holdR: toW(po.R, sw, po.name === 'run' ? 0.08 * Math.abs(sw) : 0), holdL: toW(po.L, -sw, po.name === 'run' ? 0.08 * Math.abs(sw) : 0),
      poleR: toW(po.poleR), poleL: toW(po.poleL), curlR: po.curl, curlL: po.curl,
    });
    return { x: cx, z: cz, yaw, feet: F };
  };
}
