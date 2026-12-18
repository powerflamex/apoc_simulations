// What you, your friend and the people round you do on the street (0 .. ~17.75 s), as functions of video time v.
// You: a track of keys { v, p: pelvis [x,y,z], up: body up (world), fwd: where your face points (world), pose } blended
// smoothly; extra arm/leg contacts (your friend's hand, the windows, the aerial) are solved with IK in main.js.
import * as THREE from 'three';
import { POSE, runPose } from './poses.js';
import { blend, alive } from './figure.js';
import { B, V_LIFT, altAt } from './timeline.js';
import { smooth, clamp, lerp } from './util.js';
import { W2, WINDOWS, SILL, AERIAL } from './layout.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// a body orientation from where the head points (up) and the face points (fwd)
export function quatUF(up, fwd) {
  const Y = up.clone().normalize();
  const Z = fwd.clone().addScaledVector(Y, -fwd.dot(Y)).normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}

// ---- your keys on the street ----
// (the friend's hand at the flag: HAND; their grip on your ankle: ANK)
export const HAND = V3(-0.05, 1.78, -3.3);
const ANK0 = V3(1.45, 2.05, -5.95);
const K = [
  { v: -1.0, p: [0.5, 0.92, 2.4], up: [0, 1, 0.05], fwd: [-0.3, 0, -1], pose: 'stand' },
  { v: 0.0, p: [0.45, 0.85, 1.4], up: [0.15, 0.62, -0.77], fwd: [-0.8, -0.1, -0.55], pose: 'fall' },
  { v: 0.45, p: [0.4, 0.36, 0.5], up: [0.05, 0.25, -1], fwd: [-0.95, 0.25, 0], pose: 'sprawl' },
  { v: 0.95, p: [0.38, 0.3, -0.45], up: [0.0, 0.15, -1], fwd: [-0.75, 0.65, 0], pose: 'sprawl' },
  { v: 1.35, p: [0.35, 0.4, -1.2], up: [0.0, 0.35, -1], fwd: [-0.3, 0.95, 0], pose: 'tuck' },
  { v: 1.75, p: [0.3, 0.42, -1.9], up: [0.1, 0.2, -1], fwd: [-0.95, -0.3, 0], pose: 'tuck' },
  { v: 2.15, p: [0.25, 0.6, -2.6], up: [0.1, 0.3, -1], fwd: [-0.35, -0.95, 0], pose: 'scramble' },
  { v: 2.6, p: [0.15, 1.35, -3.95], up: [0.0, 0.35, 1], fwd: [-0.9, 0.3, 0], pose: 'flag' },
  { v: 3.4, p: [0.2, 1.38, -4.6], up: [0.05, 0.28, 1], fwd: [-0.95, 0.2, 0], pose: 'flag' },
  { v: 4.2, p: [0.25, 1.5, -4.72], up: [-0.05, 0.12, 1], fwd: [-0.9, 0.4, 0], pose: 'flag' },
  { v: 5.05, p: [0.3, 1.62, -4.75], up: [0.05, 0.05, 1], fwd: [-0.95, 0.1, 0], pose: 'flag' },
  { v: 5.35, p: [0.9, 2.0, -5.7], up: [0.4, 0.6, 0.6], fwd: [0.7, -0.3, -0.6], pose: 'star' },
  { v: 5.6, p: [1.4, 2.35, -6.1], up: [0.2, 0.9, -0.2], fwd: [-0.6, 0.1, -0.8], pose: 'balloon' },
  { v: 6.4, p: [1.5, 2.85, -6.05], up: [0.12, 1, 0.05], fwd: [-0.75, -0.1, -0.65], pose: 'balloon' },
  { v: 8.3, p: [1.55, 3.05, -6.1], up: [0.18, 1, -0.05], fwd: [-0.8, -0.1, -0.55], pose: 'balloon' },
  { v: 9.0, p: [2.4, 3.95, -5.7], up: [0.1, 1, 0.1], fwd: [-0.6, 0.1, -0.8], pose: 'star' },
  { v: 9.9, p: [3.4, 5.0, -5.5], up: [0.05, 1, 0.05], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 10.75, p: [3.45, 5.55, -5.55], up: [0.15, 1, 0.0], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 11.4, p: [3.3, 6.75, -5.45], up: [-0.1, 1, 0.1], fwd: [-0.9, 0, -0.4], pose: 'star' },
  { v: 12.0, p: [3.5, 7.95, -5.65], up: [0.0, 1, 0.0], fwd: [-1, 0, -0.2], pose: 'reach' },
  { v: 12.55, p: [3.65, 8.2, -5.75], up: [0.35, 1, -0.05], fwd: [-1, 0.2, -0.1], pose: 'hood' },
  { v: 12.95, p: [3.5, 9.15, -6.0], up: [-0.15, 1, 0.1], fwd: [-0.9, 0, -0.45], pose: 'star' },
  { v: 13.55, p: [3.65, 12.35, -6.7], up: [0.1, 1, -0.05], fwd: [-0.8, 0, -0.6], pose: 'reach' },
  { v: 14.25, p: [3.65, 12.6, -6.75], up: [0.05, 1, 0.1], fwd: [-0.85, 0.1, -0.5], pose: 'reach' },
  { v: 14.75, p: [3.85, 12.85, -8.25], up: [0.05, 0.3, 1], fwd: [-0.95, 0.2, 0.1], pose: 'flag' },
  { v: 15.0, p: [3.8, 13.15, -8.6], up: [0.1, 0.35, 1], fwd: [-0.95, 0.15, 0.0], pose: 'flag' },
  { v: 15.5, p: [3.2, 15.0, -10.6], up: [-0.3, 0.7, 0.6], fwd: [-0.6, -0.6, -0.4], pose: 'star' },
  { v: 15.9, p: [2.7, 16.4, -12.4], up: [0.0, 0.6, 0.8], fwd: [-0.2, -0.8, 0.5], pose: 'spread' },
];
const keyIdx = (v) => { let i = 0; while (i < K.length - 2 && v >= K[i + 1].v) i++; return i; };

export function youStreet(v) {
  let pos, q, P;
  if (v <= 15.9) {
    const i = keyIdx(v), a = K[i], b = K[i + 1];
    const u = clamp((v - a.v) / (b.v - a.v));
    const s = u * u * (3 - 2 * u);
    // position: Catmull-Rom through the neighbours (smooth motion), orientation: slerp
    const k0 = K[Math.max(0, i - 1)], k3 = K[Math.min(K.length - 1, i + 2)];
    const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
    pos = V3(...[0, 1, 2].map((j) => cr(k0.p[j], a.p[j], b.p[j], k3.p[j], u)));
    q = quatUF(V3(...a.up), V3(...a.fwd)).slerp(quatUF(V3(...b.up), V3(...b.fwd)), s);
    P = blend(POSE[a.pose], POSE[b.pose], smooth(0.15, 0.85, u));
  } else {
    // the time-lapse: straight up, drifting down-wind
    const h = altAt(v), k = (h - 16.4);
    pos = V3(2.7 + 0.15 * k * 0.02, 16.4 + k, -12.4 - 0.55 * k);
    const sp = (v - 15.9) * 1.6;
    q = quatUF(V3(Math.sin(sp) * 0.3, 0.6, 0.8), V3(-0.2, -0.8, 0.5));
    P = POSE.spread;
  }
  // never still: a flail that is wild in the gust, gentler when floating
  const wild = v < 5.6 ? 0.22 : v < 15.9 ? 0.13 : 0.1;
  P = alive(P, v, wild, v < 5.6 ? 2.2 : 1.3, 3.1);
  // the scream at the start, mouth open while flying
  P.mouth = Math.max(P.mouth || 0, 1 - smooth(1.6, 2.4, v) * 0.35);
  P.hairBlow = [v < 5.6 ? 0.9 : v < 14.3 ? 0.25 : 0.8, 0.2 * Math.sin(v * 3)];
  P.t = v;
  return { pos, q, P };
}

// ---- your friend: runs in from behind, catches your hand, braces, loses you, lunges for your ankle, holds you up on
// tiptoe, is left holding your sneaker ----
export function friendAt(v) {
  // feet position (x, z), facing yaw (0 = +z), pose
  let x, z, yaw = Math.PI, P;
  if (v < 2.45) {
    // running after you down the street (toward -z), from behind the stall line
    const u = clamp((v + 1.0) / 3.45);
    x = lerp(-1.2, -0.25, u); z = lerp(3.8, -2.65, u);
    P = runPose(v * 11.5, 1, 0.3);
    P.mouth = 0.6; P.brow = 1;
  } else if (v < 5.15) {
    x = -0.25; z = -2.65;
    P = blend(runPose(2.45 * 11.5, 1, 0.3), POSE.brace2, smooth(2.45, 2.75, v));
    P = alive(P, v, 0.06, 1.5, 7.0);
  } else if (v < 5.6) {
    // the lunge: three quick steps after you
    const u = smooth(5.15, 5.6, v);
    x = lerp(-0.25, 1.3, u); z = lerp(-2.65, -5.75, u);
    P = runPose(v * 13, 1, 0.45);
  } else {
    x = 1.3; z = -5.75;
    yaw = Math.PI - 0.35;
    P = blend(runPose(5.6 * 13, 1, 0.45), POSE.tiptoe, smooth(5.6, 5.85, v));
    if (v > B.shoeOff + 0.15) P = blend(P, { ...POSE.tiptoe, ankR: 0, ankL: 0, head: [-0.7, 0, 0], torso: [-0.2, 0, 0], mouth: 0.9 }, smooth(B.shoeOff + 0.15, B.shoeOff + 0.5, v));
    P = alive(P, v, 0.05, 1.2, 9.0);
  }
  return { x, z, yaw, P };
}

// ---- the people at the windows: each leans out over the sill toward you when you come near ----
export function windowAt(i, v) {
  const w = WINDOWS[i];
  const near = {
    woman: [9.1, 11.6], boy: [8.8, 11.4], man: [10.9, 13.6], gran: [11.0, 14.2],
  }[w.who];
  const lean = smooth(near[0], near[0] + 0.7, v) * (1 - 0.4 * smooth(near[1], near[1] + 1.2, v));
  return { lean, w };
}
export { V_LIFT };
