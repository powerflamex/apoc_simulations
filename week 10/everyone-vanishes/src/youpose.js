// You: the body on top of the footsteps (youpath.js). The pelvis rides between the feet (a blend of your path and the
// feet's midpoint, so a planted foot is never left far behind), as high as both legs can reach; the legs are solved in 3D
// to the feet's spots, so a planted foot stays on its spot of the road. One reaction per beat, each a different outline from
// behind and used once; between them you stand (breathing, weight shifting from foot to foot, head turns). Hands are IK
// targets in your own frame (x to your left, y up, z ahead) and travel on arcs that settle in 0.3-0.5 s (one fast flinch).
import * as THREE from 'three';
import { youPathAt, footAt } from './youpath.js';
import { V_EVENT, V_TANKER, V_BUS, V_DOGS, V_JET, V_FIRE, V_SIGNAL, V_RUN, T_TD } from './timeline.js';
import { smooth, clamp, lerp, wobble } from './util.js';

// ---- poses: hands R / L (your frame), elbow poles, head [down, left], lean, sink, twist (hips, chest), shrug, hunch, curl ----
const P = {
  walk: { R: [-0.27, 0.86, 0.02], L: [0.27, 0.86, 0.02] },
  stand: { R: [-0.27, 0.85, 0.04], L: [0.27, 0.85, 0.04] },
  startle: { R: [-0.36, 0.95, 0.12], L: [0.36, 0.95, 0.12], head: [-0.12, 0], lean: -0.04, shrug: 0.02, curl: 0.25 },
  flinch: { R: [-0.1, 1.18, 0.24], L: [0.1, 1.18, 0.24], head: [0.35, 0], lean: 0.08, sink: 0.12, shrug: 0.06, hunch: 0.28, curl: 0.9, poleR: [-0.4, 0.8, -0.3], poleL: [0.4, 0.8, -0.3] },
  armsWide: { R: [-0.74, 1.2, 0.14], L: [0.74, 1.2, 0.14], head: [-0.06, -0.12], lean: -0.03, curl: 0.15, poleR: [-0.8, 0.6, -0.5], poleL: [0.8, 0.6, -0.5] },
  halfTurn: { R: [-0.25, 0.88, 0.1], L: [0.3, 0.9, -0.02], head: [0.05, 0.75], twist: 0.3, chest: 0.45 },
  crouch: { R: [-0.04, 0.17, 0.52], L: [0.17, 0.58, 0.34], head: [0.4, 0.05], lean: 0.42, sink: 0.42, curl: 0.3, poleR: [-0.5, 0.7, 0.4], poleL: [0.6, 0.8, 0.2] },
  // (you face ~50 degrees right of the jet: the arm points up the street at it, 40 degrees up, so it shows from behind)
  point: { R: [-0.27, 0.86, 0.06], L: [0.5, 1.72, 0.26], head: [-0.16, 0.7], lean: -0.02, curl: 0.4, poleL: [0.9, 1.0, -0.5], chest: 0.12 },
  jump: { R: [-0.6, 1.38, 0.08], L: [0.62, 1.42, 0.02], head: [-0.05, 0.45], lean: -0.06, curl: 0.2, poleR: [-0.8, 0.5, -0.4], poleL: [0.8, 0.5, -0.4] },
  land: { R: [-0.35, 0.82, 0.12], L: [0.45, 0.95, 0.2], head: [0.05, 0.6], lean: 0.12, sink: 0.16, curl: 0.4 },
  handsKnees: { R: [-0.16, 0.6, 0.3], L: [0.16, 0.6, 0.3], head: [0.15, 0], lean: 0.62, sink: 0.16, curl: 0.45, poleR: [-0.7, 1.1, -0.2], poleL: [0.7, 1.1, -0.2] },
  backoff: { R: [-0.33, 1.12, 0.36], L: [0.46, 0.98, -0.05], head: [0.0, 0.0], lean: -0.08, curl: 0.2, poleR: [-0.5, 0.6, 0.0] },
  lookBack: { R: [-0.24, 0.86, -0.04], L: [0.3, 0.87, 0.1], head: [0.0, -0.95], chest: -0.4, twist: -0.12 },
  tense: { R: [-0.34, 0.9, 0.1], L: [0.34, 0.9, 0.1], head: [-0.08, 0], lean: 0.06, shrug: 0.035, curl: 1.0 },
  brace: { R: [-0.42, 1.0, 0.26], L: [0.42, 1.0, 0.26], head: [-0.05, 0], lean: 0.14, sink: 0.14, curl: 0.6, poleR: [-0.8, 0.6, -0.1], poleL: [0.8, 0.6, -0.1] },
  recoil: { R: [-0.3, 0.84, -0.2], L: [0.3, 0.84, -0.2], head: [-0.2, 0], lean: -0.12, curl: 0.3, poleR: [-0.6, 1.0, 0.3], poleL: [0.6, 1.0, 0.3] },
  hipsHands: { R: [-0.2, 0.98, -0.06], L: [0.2, 0.98, -0.06], head: [0.05, 0.3], lean: -0.02, curl: 0.8, poleR: [-0.9, 1.0, -0.2], poleL: [0.9, 1.0, -0.2] },
  handsUp: { R: [-0.24, 1.3, 0.32], L: [0.24, 1.3, 0.32], head: [-0.05, 0], lean: -0.1, sink: 0.05, curl: 0.1, poleR: [-0.7, 0.8, -0.2], poleL: [0.7, 0.8, -0.2] },
  lookDown: { R: [-0.4, 0.9, 0.06], L: [0.4, 0.9, 0.06], head: [0.5, 0], lean: 0.08, curl: 0.3 },
  shield: { R: [-0.36, 0.92, -0.12], L: [-0.02, 1.52, 0.2], head: [0.3, -0.6], lean: 0.12, sink: 0.12, hunch: 0.25, shrug: 0.05, curl: 0.7, poleL: [0.8, 1.3, 0.1], chest: -0.2 },
  point2: { R: [-0.34, 1.86, 0.24], L: [0.27, 0.86, 0.06], head: [-0.16, -0.7], lean: -0.02, curl: 0.4, poleR: [-0.9, 1.0, -0.5], chest: -0.12 },
  run: { R: [-0.24, 1.0, 0.1], L: [0.24, 1.0, 0.1], head: [-0.05, 0], lean: 0.16, curl: 0.9, poleR: [-0.4, 0.7, -0.6], poleL: [0.4, 0.7, -0.6] },
};
const DEF = { head: [0, 0], lean: 0, sink: 0, twist: 0, chest: 0, shrug: 0, hunch: 0, curl: 0.55, poleR: [-0.75, 0.9, -0.45], poleL: [0.75, 0.9, -0.45] };
for (const k in P) P[k] = { ...DEF, ...P[k] };
// [t, pose, blend s]: every reaction once (the flinch is the one fast move)
const SEQ = [
  [-9, 'walk', 0.4], [V_EVENT + 0.12, 'startle', 0.45], [1.3, 'stand', 0.5],
  [V_TANKER + 0.02, 'flinch', 0.13], [3.8, 'stand', 0.5],
  [V_BUS + 0.1, 'armsWide', 0.42], [7.7, 'stand', 0.5],
  [9.3, 'halfTurn', 0.5], [10.75, 'walk', 0.45],
  [12.05, 'crouch', 0.5], [13.45, 'stand', 0.45], [13.8, 'point', 0.42], [15.55, 'stand', 0.35],
  [15.85, 'jump', 0.18], [16.35, 'land', 0.25], [17.1, 'stand', 0.5],
  [19.75, 'hipsHands', 0.45], [21.6, 'stand', 0.45],
  [23.65, 'handsUp', 0.2], [24.7, 'stand', 0.45], [25.6, 'lookDown', 0.45], [27.0, 'stand', 0.45],
  [28.02, 'shield', 0.15], [29.3, 'stand', 0.4], [29.95, 'recoil', 0.25], [30.85, 'backoff', 0.35], [32.2, 'stand', 0.45],
  [32.85, 'brace', 0.3], [34.25, 'lookBack', 0.4], [35.7, 'stand', 0.45], [36.05, 'tense', 0.3],
  [37.3, 'point2', 0.42], [39.35, 'startle', 0.4], [V_RUN, 'run', 0.25],
];
// head turns on top of the pose: [t, down, left] (0.4 s blends)
const HEAD = [
  [-9, 0.05, 0], [0.7, -0.08, 0.5], [1.45, -0.05, -0.6], [2.2, 0, 0.15], [2.8, -0.04, 0],
  [V_BUS - 0.2, -0.05, -0.2], [8.0, 0, 0.1], [8.7, 0.08, 0.15],
  [V_JET - 0.3, -0.06, 0.05], [15.4, 0.1, -0.2], [17.0, 0.05, 0.35], [18.2, -0.05, 0],
  [V_FIRE - 0.1, 0.05, 0.25], [21.6, 0.15, 0], [22.8, -0.05, -0.1], [26.9, -0.28, 0.0], [27.9, -0.05, 0],
  [V_SIGNAL - 0.1, 0.12, 0.0], [32.3, -0.05, 0.2], [33.6, -0.05, -0.1], [35.8, -0.05, 0.1],
  [39.4, -0.1, 0.12], [40.4, -0.08, -0.1],
];
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const ease = (u) => { u = clamp(u); return 1 + 1.6 * (u - 1) ** 3 + 0.6 * (u - 1) ** 2; };     // (a little overshoot, then settles)
function lerpPose(a, b, k, out) {
  for (const key of ['lean', 'sink', 'twist', 'chest', 'shrug', 'hunch', 'curl']) out[key] = lerp(a[key], b[key], k);
  out.head = [lerp(a.head[0], b.head[0], k), lerp(a.head[1], b.head[1], k)];
  for (const key of ['R', 'L', 'poleR', 'poleL']) out[key] = a[key].map((x, j) => lerp(x, b[key][j], k));
  return out;
}
// the pose at v: the last pose blended in from where the one before it was (cached), the hands on an arc
const memo = new Map();
function poseAt(v, depth = 0) {
  let i = 0;
  while (i < SEQ.length - 1 && v >= SEQ[i + 1][0]) i++;
  const [t0, name, dur] = SEQ[i];
  const cur = P[name];
  if (i === 0 || depth > 40) return { ...cur, k: 1 };
  let prev = memo.get(i);
  if (!prev) { prev = poseAt(t0 - 1e-4, depth + 1); memo.set(i, prev); }
  const u = clamp((v - t0) / dur), k = ease(u);
  const out = lerpPose(prev, cur, k, {});
  // the hands swing out on an arc between the two poses (outward and a little forward)
  const b = Math.sin(Math.PI * clamp(u)) * (dur < 0.2 ? 0.03 : 0.08);
  out.R[0] -= b; out.R[2] += b * 0.8; out.L[0] += b; out.L[2] += b * 0.8;
  out.name = name; out.k = k;
  return out;
}
function headAt(v) {
  let i = 0;
  while (i < HEAD.length - 1 && v >= HEAD[i + 1][0]) i++;
  const a = HEAD[Math.max(0, i - 1)], b = HEAD[i];
  if (i === 0) return [b[1], b[2]];
  const k = smooth(b[0], b[0] + 0.45, v);
  // (blend from wherever the previous key had got to)
  return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

const HIP_REACH = 0.818, HIP_Y = 0.91;
const tmp = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
export function poseYou(you, v) {
  const pa = youPathAt(v), po = poseAt(v), hd = headAt(v);
  const F = [footAt(0, v), footAt(1, v)];
  const yaw = pa.yaw;
  const fx = Math.sin(yaw), fz = Math.cos(yaw), lx = Math.cos(yaw), lz = -Math.sin(yaw);
  // ankles in the world: the foot's spot, lifted, and rolled onto its ball (heel up) or its heel (toe up)
  const feetW = F.map((f) => {
    const sx = Math.sin(f.yaw), sz = Math.cos(f.yaw), p = f.pitch;
    let df, du;
    if (p >= 0) { df = 0.13 - 0.13 * Math.cos(p) + 0.075 * Math.sin(p); du = 0.13 * Math.sin(p) + 0.075 * Math.cos(p); }
    else { const q = -p; df = -0.07 + 0.07 * Math.cos(q) - 0.075 * Math.sin(q); du = 0.07 * Math.sin(q) + 0.075 * Math.cos(q); }
    return { ax: f.x + sx * df, ay: f.y + du, az: f.z + sz * df, yaw: f.yaw, pitch: p };
  });
  // the pelvis: between your path and the feet's midpoint; weight shifting from foot to foot while you stand
  const still = 1 - clamp(pa.moving || 0);
  const mx = (F[0].x + F[1].x) / 2, mz = (F[0].z + F[1].z) / 2;
  let cx = lerp(pa.x, mx, 0.45), cz = lerp(pa.z, mz, 0.45);
  const shift = 0.032 * Math.sin(v * 1.45 + 0.6) * still;
  cx += lx * shift; cz += lz * shift;
  // breathing (faster after you back off and the fire)
  const breath = Math.sin(v * (v > 31 && v < 36 ? 5.2 : 2.3)) * (v > 31 && v < 36 ? 0.03 : 0.012);
  // a shiver for a second after everyone goes
  const shiv = (v > 1.15 && v < 2.4 ? 1 - smooth(1.6, 2.4, v) : 0) * smooth(1.15, 1.3, v);
  const tr = 0.012 * shiv * Math.sin(v * 71) * Math.sin(v * 23 + 1);
  // hip height: what the pose asks for, but never more than both legs can reach
  let hipH = HIP_Y - po.sink + (pa.y || 0) - 0.006 * breath / 0.03;
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    const hx = cx + lx * 0.105 * s, hz = cz + lz * 0.105 * s;
    const dh = Math.hypot(feetW[i].ax - hx, feetW[i].az - hz);
    const reach = feetW[i].ay + Math.sqrt(Math.max(HIP_REACH * HIP_REACH - dh * dh, 0.01)) + 0.01;
    hipH = Math.min(hipH, reach);
  }
  // place the figure: its pelvis (local x 0.105) over (cx, cz)
  you.root.rotation.set(0, yaw, 0);
  // (the figure's +x is its left: local (0.105, 0, 0) is 0.105 to the left of the root)
  you.root.position.set(cx - 0.105 * lx, 0, cz - 0.105 * lz);
  you.root.updateMatrixWorld(true);
  // walking: the arms swing against the legs
  const fwdOf = (f) => (f.x - cx) * fx + (f.z - cz) * fz;
  const walking = po.name === 'walk' || po.name === 'stand' || po.name === 'run' ? 1 : 0.25;
  const sw = clamp((fwdOf(F[1]) - fwdOf(F[0])) / 0.7, -1, 1) * walking * (po.name === 'run' ? 0.32 : 0.2) * (pa.moving ? 1 : 0.3);
  const twist = po.twist + (pa.moving && pa.gait === 'walk' ? -0.12 * sw : 0);
  const toW = (a, dz = 0, dy = 0) => {
    tmp.set(a[0], a[1] + dy, a[2] + dz).applyAxisAngle(up, twist * 0.6 + po.chest * 0.6);
    tmp.applyAxisAngle(up, yaw).add(new THREE.Vector3(cx, 0, cz));
    return tmp.clone();
  };
  const fear = smooth(V_EVENT, V_EVENT + 1, v);
  const q = {
    head: [po.head[0] + hd[0] + 0.02 * wobble(v * 0.8, 2), po.head[1] + hd[1] + 0.04 * wobble(v * 0.5, 5) * fear],
    lean: po.lean + tr + 0.01 * breath, hipH, shiftX: 0, twist, chestTwist: po.chest + tr * 2, hunch: po.hunch, shrug: po.shrug + breath * 0.4,
    curl: 0.5, feetW, kneeW: feetW.map((f, i) => new THREE.Vector3(f.ax + Math.sin(f.yaw) * 1.2 + lx * (i ? 0.15 : -0.15), 0.6, f.az + Math.cos(f.yaw) * 1.2 + lz * (i ? 0.15 : -0.15))),
    holdR: toW(po.R, sw, po.name === 'run' ? 0.08 * Math.abs(sw) : 0), holdL: toW(po.L, -sw, po.name === 'run' ? 0.08 * Math.abs(sw) : 0),
    poleR: toW(po.poleR), poleL: toW(po.poleL), curlR: po.curl, curlL: po.curl,
  };
  you.pose(q);
}
export { youPathAt };
