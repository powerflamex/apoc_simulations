// Where you are, second by second, and where your feet are (pure data, no three.js: the traffic, the crowd, the camera and the
// soundtrack read it too). A few real moves, each with a reason; between them you stand (weight shifts, small pivots).
// Each move is planned as footsteps: a planted foot stays on its spot of the road until it lifts; the other lifts, travels
// and lands. Steps go the way you actually move (side steps, back steps); a move has a steady speed through its middle and
// eases only its first and last step. A turn under ~40 degrees is a pivot on the spot (no steps).
// Yaw: three.js style, the figure faces +z at yaw 0, so forward = (sin yaw, cos yaw); north (up the avenue) is PI.
import { YOU } from './layout.js';

const N = Math.PI, E = Math.PI / 2;
const W = 0.105;                                    // each foot's offset from your centre line
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;

// ---- the moves: [t0, t1, x, z, yaw (facing at the end), gait] (gaits: walk, side, back, run, turn, pivot, jump) ----
// You start mid-stride, walking east across the crosswalk in the crowd (steady), and stop as everyone goes.
const X0 = YOU.x, Z0 = YOU.z;
export const START = { t: -2.4, x: X0 - 3.9, z: Z0, yaw: E };
export const MOVES = [
  { t0: -2.4, t1: 1.05, x: X0 + 0.05, z: Z0, yaw: E, gait: 'walk', steady: 'start' },     // in the crowd; to a stop as they vanish
  { t0: 1.7, t1: 2.15, x: X0 + 0.05, z: Z0, yaw: E + 0.3, gait: 'pivot' },               // (looking round)
  { t0: 2.2, t1: 2.95, x: X0 + 0.02, z: Z0 - 0.08, yaw: N - 0.05, gait: 'turn' },          // turn to face up the avenue
  { t0: 6.4, t1: 6.8, x: X0 + 0.02, z: Z0 - 0.08, yaw: N + 0.25, gait: 'pivot' },          // (toward the bus)
  { t0: 8.9, t1: 9.4, x: X0 + 0.02, z: Z0 - 0.08, yaw: N - 0.35, gait: 'pivot' },          // (toward the dogs)
  { t0: 9.4, t1: 9.9, x: X0 + 0.02, z: Z0 - 0.08, yaw: N + 0.45, gait: 'pivot' },          // (half turn after them)
  { t0: 10.9, t1: 12.15, x: X0 - 0.65, z: Z0 - 1.65, yaw: N - 0.05, gait: 'walk' },        // to a buzzing phone
  { t0: 13.45, t1: 14.05, x: X0 - 0.62, z: Z0 - 1.65, yaw: N - 0.85, gait: 'turn' },        // (turned right, so the arm pointing at the jet shows)
  { t0: 15.4, t1: 15.85, x: X0 - 0.62, z: Z0 - 1.65, yaw: N - 0.3, gait: 'pivot' },         // (sees the car)
  { t0: 15.95, t1: 16.38, x: X0 + 0.42, z: Z0 - 1.6, yaw: N - 0.1, gait: 'jump' },           // jump aside from the car (to your right)
  { t0: 16.55, t1: 16.95, x: X0 + 0.42, z: Z0 - 1.6, yaw: N + 0.35, gait: 'pivot' },         // (after it)
  { t0: 18.0, t1: 18.4, x: X0 + 0.42, z: Z0 - 1.6, yaw: N, gait: 'pivot' },
  { t0: 19.8, t1: 20.2, x: X0 + 0.42, z: Z0 - 1.6, yaw: N + 0.32, gait: 'pivot' },          // (the fire goes up, on your left)
  { t0: 23.75, t1: 24.45, x: X0 + 0.32, z: Z0 - 1.0, yaw: N + 0.05, gait: 'back' },          // a car slams the burning one: step back
  { t0: 25.6, t1: 27.0, x: X0 - 0.1, z: Z0 - 0.25, yaw: N, gait: 'back' },                   // the fuel reaches your crosswalk: back away
  { t0: 28.05, t1: 28.45, x: X0 - 0.1, z: Z0 - 0.25, yaw: N - 0.55, gait: 'pivot' },        // (the tanker blows: turn your face away)
  { t0: 29.3, t1: 29.7, x: X0 - 0.1, z: Z0 - 0.25, yaw: N - 0.1, gait: 'pivot' },
  { t0: 30.9, t1: 32.0, x: X0 + 0.15, z: Z0 + 2.1, yaw: N - 0.1, gait: 'back', fast: true }, // back off fast: the fuel is at your feet
  { t0: 33.0, t1: 33.4, x: X0 + 0.15, z: Z0 + 2.1, yaw: N + 0.2, gait: 'pivot' },
  { t0: 34.3, t1: 34.7, x: X0 + 0.15, z: Z0 + 2.1, yaw: N - 0.4, gait: 'pivot' },           // (look behind you)
  { t0: 35.7, t1: 36.1, x: X0 + 0.15, z: Z0 + 2.1, yaw: N, gait: 'pivot' },
  { t0: 37.2, t1: 37.6, x: X0 + 0.15, z: Z0 + 2.1, yaw: N + 0.5, gait: 'pivot' },          // (turned a little left: the right arm points up at the jet)
  { t0: 39.3, t1: 39.7, x: X0 + 0.15, z: Z0 + 2.1, yaw: N, gait: 'pivot' },
  { t0: 41.0, t1: 44.95, x: X0 + 1.5, z: Z0 + 12.0, yaw: N - 2.85, gait: 'run' },            // turn and run
];

// ---- the body's path through a move: trapezoid speed (eased first and last step, steady between) ----
function nSteps(m, d, dyaw) {
  if (m.gait === 'pivot') return 0;
  if (m.gait === 'turn') return Math.max(2, Math.ceil(Math.abs(dyaw) / 0.55) + 1);
  if (m.gait === 'jump') return 0;
  const L = { walk: 0.66, side: 0.4, back: m.fast ? 0.55 : 0.42, run: 1.25 }[m.gait];
  return Math.max(2, Math.ceil(d / L));
}
// distance fraction at u (0..1) for a trapezoid with ramps r at each end (or only at the end when steady = 'start')
function trap(u, r, steadyStart) {
  u = clamp(u);
  if (steadyStart) { const v = 1 / (1 - r / 2); if (u < 1 - r) return v * u; const w = (u - (1 - r)) / r; return v * ((1 - r) + r * (w - w * w / 2)); }
  const v = 1 / (1 - r);
  if (u < r) return v * u * u / (2 * r);
  if (u > 1 - r) { const w = 1 - u; return 1 - v * w * w / (2 * r); }
  return v * (r / 2 + (u - r));
}
// the plan: each move gets its from-pose, steps, and timing
const PLAN = [];
{
  let cur = { x: START.x, z: START.z, yaw: START.yaw };
  for (const m of MOVES) {
    const dx = m.x - cur.x, dz = m.z - cur.z, d = Math.hypot(dx, dz), dyaw = m.yaw - cur.yaw;
    const n = nSteps(m, d, dyaw);
    PLAN.push({ ...m, from: { ...cur }, n, d, r: n ? (m.gait === 'run' ? 0.32 : Math.min(0.5, 1 / n)) : 0.5 });   // (a run picks up speed over its first second)
    cur = { x: m.x, z: m.z, yaw: m.yaw };
  }
}
function moveAt(v) {
  // the move under way at v (or the last one finished, or null before the first)
  let last = null;
  for (const p of PLAN) { if (v < p.t0) break; last = p; }
  return last;
}
// your centre on the ground (x, z), facing (yaw), and how high you are off it (y: the jump)
export function youPathAt(v) {
  const p = moveAt(v);
  if (!p) return { x: START.x, z: START.z, yaw: START.yaw, y: 0, moving: 0 };
  const T = p.t1 - p.t0, u = (v - p.t0) / T;
  if (u >= 1) return { x: p.x, z: p.z, yaw: p.yaw, y: 0, moving: 0 };
  let k;
  if (p.gait === 'pivot' || p.gait === 'turn') k = sm(0, 1, u);
  else if (p.gait === 'jump') k = sm(0.08, 0.92, u);
  else k = trap(u, p.r, p.steady === 'start');
  const y = p.gait === 'jump' ? 0.26 * Math.sin(Math.PI * clamp((u - 0.1) / 0.8)) : 0;
  const ky = p.gait === 'run' ? sm(0, 0.35, u) : sm(0, 1, u);
  return { x: lerp(p.from.x, p.x, k), z: lerp(p.from.z, p.z, k), yaw: lerp(p.from.yaw, p.yaw, ky), y, moving: 1, gait: p.gait, u };
}

// ---- the footsteps ----
// FEET[i] (0 = right, 1 = left): [{ ts, te, to: {x, z, yaw}, h (lift), kind }]; before its first step a foot stands at START.
const side = (i) => (i === 0 ? -1 : 1);            // the left foot is at +W on your left: left of facing (sin y, cos y) is (cos y, -sin y)
const leftOf = (yaw) => [Math.cos(yaw), -Math.sin(yaw)];
function stance(x, z, yaw, i, spread = 1) { const [lx, lz] = leftOf(yaw); return { x: x + side(i) * W * spread * lx, z: z + side(i) * W * spread * lz, yaw: yaw + side(i) * 0.07 }; }
export const FEET = [[], []];
const startFoot = [stance(START.x, START.z, START.yaw, 0), stance(START.x, START.z, START.yaw, 1)];
{
  const planted = [startFoot[0], startFoot[1]];
  const push = (i, s) => { FEET[i].push(s); planted[i] = s.to; };
  // keep the feet from crossing: in the body frame at yaw, the left foot stays >= 0.15 m left of the right one
  const uncross = (i, spot, yaw) => {
    const o = planted[1 - i], [lx, lz] = leftOf(yaw);
    const lat = (spot.x - o.x) * lx + (spot.z - o.z) * lz;            // >0: spot is left of the other foot
    const need = side(i) * 0.15;
    if (side(i) * lat < 0.15) { const fix = need - lat; spot.x += fix * lx; spot.z += fix * lz; }
    return spot;
  };
  for (const p of PLAN) {
    const T = p.t1 - p.t0;
    if (p.gait === 'pivot') continue;
    if (p.gait === 'jump') {
      // both feet push off together and land together (the lead foot first)
      const [lx, lz] = leftOf(p.from.yaw), lat = (p.x - p.from.x) * lx + (p.z - p.from.z) * lz;
      const lead = lat > 0 ? 1 : 0;
      for (const i of [lead, 1 - lead]) push(i, { ts: p.t0 + (i === lead ? 0.0 : 0.03), te: p.t1 - (i === lead ? 0.05 : 0.0), to: stance(p.x, p.z, p.yaw, i, 1.6), h: 0.22, kind: 'jump' });
      continue;
    }
    const n = p.n, dt = T / n;
    // which foot first: the one on the side you move toward (or turn toward); forward/back: the one behind
    const [lx, lz] = leftOf(p.from.yaw), lat = (p.x - p.from.x) * lx + (p.z - p.from.z) * lz;
    let first;
    if (p.gait === 'turn') first = p.yaw > p.from.yaw ? 1 : 0;            // (yaw up = turning to your left)
    else if (Math.abs(lat) > 0.3 * p.d) first = lat > 0 ? 1 : 0;
    else first = FEET[0].length + FEET[1].length === 0 ? 0 : (FEET[0].at(-1)?.te ?? -9) > (FEET[1].at(-1)?.te ?? -9) ? 1 : 0;
    // (a foot swings for swingK of a step; running has a flight phase, so its swing is longer than a step)
    const swingK = p.gait === 'run' ? 1.4 : p.gait === 'turn' ? 0.75 : 0.85;
    const h = p.gait === 'run' ? 0.2 : p.gait === 'turn' ? 0.1 : p.gait === 'back' ? 0.11 : 0.13;
    const lead = p.gait === 'run' ? 0.3 : p.gait === 'turn' ? 0 : 0.55;
    for (let k = 0; k < n; k++) {
      const i = (first + k) % 2;
      let te = p.t0 + (k + 1) * dt, ts = te - swingK * dt * (k === 0 || k === n - 1 ? 1.15 : 1);
      if (p.steady === 'start' && k < n - 2) { ts = te - swingK * dt; }
      if (ts < p.t0 - 0.05 && p.steady !== 'start') ts = p.t0 - 0.05;
      const ta = Math.min(p.t1, te + lead * dt);
      const c = youPathAt(ta);
      const spot = uncross(i, stance(c.x, c.z, c.yaw, i, p.gait === 'run' ? 0.7 : 1), c.yaw);
      push(i, { ts, te, to: spot, h, kind: p.gait });
    }
    // close the trailing foot into a stance if it was left behind
    for (const i of [0, 1]) {
      const want = stance(p.x, p.z, p.yaw, i, 1), at = planted[i];
      if (Math.hypot(want.x - at.x, want.z - at.z) > 0.09 || Math.abs(want.yaw - at.yaw) > 0.3) {
        const lastTe = Math.max(FEET[0].at(-1)?.te ?? -9, FEET[1].at(-1)?.te ?? -9);
        const ts = Math.max(lastTe - 0.05, p.t1 - 0.1);
        if (p.gait === 'run') continue;
        push(i, { ts, te: ts + 0.32, to: uncross(i, want, p.yaw), h: 0.08, kind: 'close' });
      }
    }
  }
}
// where foot i is at v: { x, y (lift), z, yaw, pitch (toe-off / heel-strike), swing (0..1 or -1 when planted) }
const HEEL = { walk: 0.5, run: 0.6, side: 0.15, back: 0, turn: 0.1, close: 0.1, jump: 0.35 };
export function footAt(i, v) {
  const L = FEET[i];
  let prev = startFoot[i];
  for (let k = 0; k < L.length; k++) {
    const s = L[k];
    const p0 = HEEL[s.kind] ?? 0;
    if (v < s.ts) {
      // the heel comes up in the last part of the stance (the foot rolls onto its ball) before it lifts
      const pre = Math.min(0.3, (s.ts - (k ? L[k - 1].te : -9)) * 0.6);
      return { x: prev.x, z: prev.z, y: 0, yaw: prev.yaw, pitch: p0 * sm(s.ts - pre, s.ts, v), swing: -1 };
    }
    if (v < s.te) {
      const u = (v - s.ts) / (s.te - s.ts), e = sm(0, 1, u);
      // lift: up early, down late; the toe-off carries on into the swing, the heel strikes first at the end
      const lift = s.h * Math.sin(Math.PI * Math.pow(u, 0.85));
      const pitch = p0 * (1 - sm(0, 0.4, u)) - (s.kind === 'back' ? -0.2 : 0.25) * sm(0.5, 0.85, u) * (1 - sm(0.88, 1, u));
      return { x: lerp(prev.x, s.to.x, e), z: lerp(prev.z, s.to.z, e), y: lift, yaw: lerp(prev.yaw, s.to.yaw, e), pitch, swing: u };
    }
    prev = s.to;
  }
  return { x: prev.x, z: prev.z, y: 0, yaw: prev.yaw, pitch: 0, swing: -1 };
}
// (for checks) every step: [foot, ts, te, x, z]
export const STEPS = FEET.flatMap((L, i) => L.map((s) => [i, s.ts, s.te, s.to.x, s.to.z, s.kind]));
