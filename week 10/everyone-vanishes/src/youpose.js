// You: what you do, second by second (never one pose for more than ~3 s). Where you stand and which way you face (PATH),
// and a pose per beat (POSES, blended). Hands are IK targets in your own frame (x to your left, y up, z ahead), so every
// pose blends with every other. Steps: the feet are planted while you move (stride from the distance walked).
import * as THREE from 'three';
import { YOU } from './layout.js';
import { V_EVENT, V_TANKER, V_BUS, V_DOGS, V_JET, V_TRAIN, V_FIRE, V_TRAIN_STOP, V_SIGNAL, T_TD, T_HIT } from './timeline.js';
import { smooth, clamp, lerp, wobble } from './util.js';

const N = Math.PI, E = Math.PI / 2;
// [t, x, z, yaw]: walking east across the crosswalk in the crowd; stop dead; turn up the avenue; ...
const PATH = [
  [-1.6, YOU.x - 2.75, YOU.z + 0.00, E], [V_EVENT, YOU.x - 0.05, YOU.z + 0.00, E], [V_EVENT + 0.45, YOU.x + 0.25, YOU.z + 0.00, E + 0.05],
  [1.3, YOU.x + 0.25, YOU.z + 0.00, E + 0.3], [2.1, YOU.x + 0.20, YOU.z - 0.05, N - 0.15], [2.9, YOU.x + 0.20, YOU.z - 0.05, N + 0.15],
  [V_TANKER + 0.5, YOU.x + 0.05, YOU.z + 0.25, N], [4.4, YOU.x + 0.04, YOU.z + 0.30, N - 0.55], [5.6, YOU.x - 0.09, YOU.z + 0.75, N - 0.65],
  [V_BUS + 0.15, YOU.x - 0.10, YOU.z + 0.80, N + 0.2], [V_BUS + 1.1, YOU.x - 0.36, YOU.z + 1.35, N + 0.35], [7.9, YOU.x - 0.40, YOU.z + 1.30, N + 0.1],
  [V_DOGS + 0.2, YOU.x - 0.29, YOU.z + 1.00, N - 0.2], [V_DOGS + 1.2, YOU.x - 0.12, YOU.z + 0.90, N - 1.1], [10.3, YOU.x - 0.11, YOU.z + 0.85, N - 1.3],
  [11.4, YOU.x - 0.11, YOU.z + 0.60, N - 0.3], [V_JET + 0.4, YOU.x - 0.14, YOU.z + 0.45, N], [14.2, YOU.x - 0.10, YOU.z + 0.00, N + 0.05],
  [V_TRAIN + 0.6, YOU.x - 0.05, YOU.z - 0.25, N - 0.15], [17.2, YOU.x - 0.05, YOU.z - 0.30, N - 0.2], [18.9, YOU.x - 0.00, YOU.z + 0.55, N - 0.05],
  [V_FIRE + 0.4, YOU.x - 0.03, YOU.z + 0.70, N + 0.15], [21.3, YOU.x - 0.02, YOU.z + 0.65, N - 0.35], [23.2, YOU.x + 0.02, YOU.z + 0.40, N - 0.25],
  [25.0, YOU.x + 0.08, YOU.z + 0.10, N + 0.1], [V_TRAIN_STOP + 0.3, YOU.x + 0.20, YOU.z - 0.10, N - 0.1], [V_SIGNAL, YOU.x + 0.20, YOU.z - 0.10, N],
  [V_SIGNAL + 0.5, YOU.x - 0.07, YOU.z + 0.90, N + 0.1], [31.6, YOU.x - 0.09, YOU.z + 1.00, N + 0.75], [32.8, YOU.x - 0.09, YOU.z + 1.00, N + 0.1],
  [35.0, YOU.x - 0.05, YOU.z + 0.80, N - 0.05], [37.0, YOU.x - 0.19, YOU.z + 1.50, N + 0.05], [39.2, YOU.x - 0.24, YOU.z + 1.80, N - 0.1],
  [T_TD + 0.2, YOU.x - 0.24, YOU.z + 1.80, N], [T_TD + 1.4, YOU.x - 0.28, YOU.z + 2.00, N - 0.9], [T_HIT, YOU.x - 0.39, YOU.z + 2.60, N - 1.3],
  [T_HIT + 3, YOU.x - 0.39, YOU.z + 2.60, N - 1.3],
];
// poses: head [down, turn left], lean (forward), sink (crouch, m), armsOut, hands (your frame) R / L, elbow poles
const REST_R = [-0.24, 0.84, 0.04], REST_L = [0.24, 0.84, 0.04];
const P = {
  walk: { head: [0.05, 0], lean: 0.04, sink: 0, R: REST_R, L: REST_L },
  startle: { head: [-0.05, 0], lean: -0.06, sink: 0.04, R: [-0.42, 1.0, 0.2], L: [0.42, 1.0, 0.2] },
  lookL: { head: [-0.05, 0.75], lean: 0, sink: 0.02, R: [-0.3, 0.92, 0.12], L: [0.3, 0.92, 0.1] },
  lookR: { head: [-0.05, -0.75], lean: 0, sink: 0.02, R: [-0.3, 0.92, 0.1], L: [0.3, 0.92, 0.12] },
  flinch: { head: [0.35, 0], lean: 0.18, sink: 0.12, R: [-0.08, 1.55, 0.2], L: [0.08, 1.55, 0.2] },
  headHands: { head: [0.1, 0], lean: 0.02, sink: 0.03, R: [-0.13, 1.84, -0.02], L: [0.13, 1.84, -0.02] },
  watch: { head: [-0.1, 0], lean: -0.03, sink: 0.0, R: [-0.26, 0.9, 0.12], L: [0.26, 0.9, 0.12] },
  down: { head: [0.65, 0], lean: 0.14, sink: 0.08, R: [-0.24, 0.95, 0.18], L: [0.24, 0.95, 0.18] },
  up: { head: [-0.55, 0], lean: -0.05, sink: 0, R: [-0.28, 0.95, 0.14], L: [0.2, 1.58, 0.22] },
  shade: { head: [-0.45, 0], lean: -0.04, sink: 0, R: [-0.05, 1.68, 0.12], L: [0.28, 0.9, 0.12] },
  armFace: { head: [0.25, -0.2], lean: 0.12, sink: 0.1, R: [0.05, 1.56, 0.24], L: [0.3, 1.0, 0.15] },
  point: { head: [-0.35, 0], lean: 0.0, sink: 0, R: [-0.16, 1.62, 0.6], L: [0.26, 0.9, 0.08] },
  spread: { head: [-0.3, 0], lean: -0.08, sink: 0.06, R: [-0.55, 1.15, 0.12], L: [0.55, 1.15, 0.12] },
  brace: { head: [0.15, 0.2], lean: 0.1, sink: 0.18, R: [-0.12, 1.5, 0.26], L: [0.12, 1.5, 0.26] },
  back: { head: [-0.1, -0.6], lean: -0.05, sink: 0.02, R: [-0.38, 1.0, 0.0], L: [0.36, 1.05, 0.1] },
};
// [t, pose name] — each blends in over ~0.35 s (faster for a flinch)
const SEQ = [
  [-9, 'walk'], [V_EVENT + 0.05, 'startle'], [1.2, 'lookL'], [2.0, 'lookR'], [2.6, 'watch'],
  [V_TANKER + 0.08, 'flinch'], [3.9, 'lookR'], [5.4, 'watch'], [V_BUS + 0.05, 'flinch'], [6.9, 'headHands'],
  [V_DOGS, 'lookR'], [9.9, 'down'], [11.3, 'watch'], [V_JET + 0.2, 'up'], [13.6, 'shade'], [V_TRAIN + 0.2, 'watch'],
  [17.0, 'lookL'], [18.3, 'back'], [V_FIRE + 0.05, 'armFace'], [21.4, 'watch'], [23.0, 'headHands'], [25.4, 'lookR'],
  [V_TRAIN_STOP, 'watch'], [V_SIGNAL + 0.05, 'flinch'], [30.6, 'back'], [32.4, 'up'], [33.8, 'point'], [35.6, 'spread'],
  [37.6, 'up'], [39.4, 'shade'], [T_TD + 0.05, 'brace'], [42.2, 'back'], [43.6, 'brace'],
];
const FAST = new Set(['flinch', 'armFace', 'startle', 'brace']);

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function pathAt(v) {
  let i = 0;
  while (i < PATH.length - 2 && v > PATH[i + 1][0]) i++;
  const a = PATH[i], b = PATH[i + 1];
  if (v <= a[0]) return { x: a[1], z: a[2], yaw: a[3] };
  const lin = i === 0;                          // (the walk in the crowd: steady)
  const k = lin ? clamp((v - a[0]) / (b[0] - a[0])) : smooth(a[0], b[0], v);
  return { x: lerp(a[1], b[1], k), z: lerp(a[2], b[2], k), yaw: lerp(a[3], b[3], k) };
}
// distance walked (for the feet), sampled once
const DT = 1 / 60, T0 = -2, T1 = 48;
const DIST = new Float32Array(Math.ceil((T1 - T0) / DT) + 2), SPD = new Float32Array(DIST.length);
{
  let d = 0, prev = pathAt(T0);
  for (let k = 0; k < DIST.length; k++) {
    const p = pathAt(T0 + k * DT);
    // signed: forward along your facing is +
    const dx = p.x - prev.x, dz = p.z - prev.z, f = dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw);
    const step = Math.hypot(dx, dz) * (f < -1e-6 ? -1 : 1) + Math.abs(p.yaw - prev.yaw) * 0.18;
    d += step; DIST[k] = d; SPD[k] = Math.abs(step) / DT; prev = p;
  }
}
const sampleF = (a, v) => { const f = clamp((v - T0) / DT, 0, a.length - 1.001), k = Math.floor(f), u = f - k; return a[k] * (1 - u) + a[k + 1] * u; };
function poseAt(v) {
  let cur = P.walk, prev = P.walk, t0 = -9, fast = false;
  for (let i = 0; i < SEQ.length; i++) {
    if (v >= SEQ[i][0]) { prev = i ? blendOut(i - 1, SEQ[i][0]) : P.walk; cur = P[SEQ[i][1]]; t0 = SEQ[i][0]; fast = FAST.has(SEQ[i][1]); }
  }
  const k = smooth(0, fast ? 0.16 : 0.38, v - t0);
  return mix(prev, cur, k);
}
const cache = new Map();
function blendOut(i, at) { const key = i; if (cache.has(key)) return cache.get(key); const r = poseAt(at - 1e-4); cache.set(key, r); return r; }
function mix(a, b, k) {
  const L = (x, y) => x + (y - x) * k;
  return { head: [L(a.head[0], b.head[0]), L(a.head[1], b.head[1])], lean: L(a.lean, b.lean), sink: L(a.sink, b.sink),
    R: a.R.map((x, j) => L(x, b.R[j])), L: a.L.map((x, j) => L(x, b.L[j])) };
}

const tmp = new THREE.Vector3();
export function poseYou(you, v) {
  const pa = pathAt(v), po = poseAt(v);
  const sp = sampleF(SPD, v), dist = sampleF(DIST, v);
  // the gait: a stride of 1.35 m when walking (0.68 m steps), shorter when shuffling
  const amp = clamp(sp / 1.1), S = 1.35 * (0.35 + 0.65 * amp);
  const phase = dist / S;
  const fz = [0, 0], lift = [0, 0];
  for (const i of [0, 1]) {
    const u = ((phase + 0.5 * i) % 1 + 1) % 1;
    if (u < 0.5) fz[i] = S / 4 - (u / 0.5) * (S / 2);
    else { const w = (u - 0.5) / 0.5; fz[i] = -S / 4 + w * (S / 2); lift[i] = 0.09 * Math.sin(w * Math.PI) * amp; }
    fz[i] *= Math.min(1, amp * 2.5);
  }
  const swing = 0.35 * (fz[0] / Math.max(S / 4, 0.01)) * amp;
  // breathing, a tremble when scared
  const fear = smooth(V_EVENT, V_EVENT + 1, v);
  const tr = 0.006 * fear * Math.sin(v * 23);
  const yaw = pa.yaw;
  you.root.position.set(pa.x, 0, pa.z);
  you.root.rotation.set(0, yaw, 0);
  you.root.updateMatrixWorld(true);
  const toW = (a, dz = 0) => tmp.set(a[0], a[1], a[2] + dz).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(you.root.position).clone();
  const sw = (a, s) => [a[0], a[1], a[2] + s];
  const q = {
    head: [po.head[0] + 0.03 * wobble(v * 0.8, 2), po.head[1] + 0.06 * wobble(v * 0.6, 5) * fear],
    lean: po.lean + tr, sink: po.sink, fz, lift, curl: 0.5,
    holdR: toW(sw(po.R, -swing * 0.25)), holdL: toW(sw(po.L, swing * 0.25)),
    poleR: toW([-0.75, 0.9, -0.45]), poleL: toW([0.75, 0.9, -0.45]), curlR: 0.55, curlL: 0.55,
  };
  you.pose(q);
}
export { pathAt as youPathAt };
