// What you and your friend do on the street (0 .. 21.75 s), as functions of video time v. Three gusts with lulls between
// them (wind.js): gust 1 knocks you down and slides you; in the lull your friend takes your wrist in both hands; gust 2 lifts
// you and you stream out from their hands like a flag while it drags them stumbling 3.6 m down the street; in the lull you
// sag to your feet and they pull you in; gust 3 tears you away and tumbles you up, they catch your ankle. Then the still air:
// lighter than air (x824) you rise over them, your sneaker comes off, you bob up the house front (a hand catches you, a puff
// throws you against the wall and off it, a hand grabs your hood), you hold the TV aerial until the roof gust takes you.
// Contacts (who holds what) are returned for main.js to solve with IK.
import * as THREE from 'three';
import { POSE, runPose } from './poses.js';
import { blend, alive, poseAt, POSE_DEF } from './figure.js';
import { B, altAt } from './timeline.js';
import { gust, GUSTS, gustOne } from './wind.js';
import { smooth, clamp, lerp, mono } from './util.js';
import { W2, WINDOWS } from './layout.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
// a body orientation from where the head points (up) and the face points (fwd)
export function quatUF(up, fwd) {
  const Y = up.clone().normalize();
  const Z = fwd.clone().addScaledVector(Y, -fwd.dot(Y));
  if (Z.lengthSq() < 1e-8) Z.set(Y.y, -Y.x, 0).add(new THREE.Vector3(0, Y.z, -Y.y));
  Z.normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}
const easeIO = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const easeIn = (u) => { u = clamp(u); return u * u; };
// pick the part of a piecewise story that holds at v, cross-fading over each window XF[i] = [a, b] between part i and
// part i + 1 (so no part ever hands over in a single frame); mix(A, B, w) blends two states
function pieces(XF, FN, v, mix) {
  let i = 0;
  while (i < XF.length && v >= XF[i][1]) i++;
  if (i < XF.length && v > XF[i][0]) return mix(FN[i](v), FN[i + 1](v), smooth(XF[i][0], XF[i][1], v));
  return FN[i](v);
}

// ---- your friend: feet, facing, pose; their grip point (both hands) on your wrist ----
const F_ARRIVE = V3(-0.6, 0, -0.25);          // where they stop beside you in the first lull
const F_DRAG = 3.6;                            // how far gust 2 pulls them down the street (m)
const F_END = V3(1.3, 0, -5.75);              // where they catch your ankle
const BENT = { ...POSE.stand, torso: [0.55, 0, 0], head: [-0.25, 0, 0], hipR: [-0.7, 0, -0.05], hipL: [-0.45, 0, 0.05], kneeR: 0.75, kneeL: 0.5, mouth: 0.6, brow: 1 };
const fRun = (v) => {
  // running in from up the street, slowing to a stop beside you, turning to you
  const u = clamp((v + 1.0) / 2.85);
  const k = 1 - Math.pow(1 - u, 1.8);
  const P = blend(runPose(v * 11.0, 1, 0.3), { ...BENT, head: [-0.3, 0, 0], kneeL: 0.55, mouth: 0.7 }, smooth(1.35, 1.85, v));
  return { x: lerp(-1.3, F_ARRIVE.x, k), z: lerp(4.6, F_ARRIVE.z, k), yaw: Math.PI - 0.14 - 0.66 * smooth(1.2, 1.85, v), P };
};
// bent over you, both hands round your wrist
const fHold = (v) => ({ x: F_ARRIVE.x, z: F_ARRIVE.z, yaw: Math.PI - 0.8, P: BENT });
const fDrag = (v) => {
  // gust 2 pulls them off balance: leaning back, stumbling steps down the street, slow at first, then faster, then they
  // dig in
  const u = clamp((v - B.lift - 0.1) / (B.dragEnd - B.lift - 0.1));
  const k = easeIO(u);
  const ph = (k * F_DRAG) / 0.7 * Math.PI;           // a step every 0.7 m
  const step = runPose(ph, 0.75 * Math.sin(Math.PI * clamp(u * 1.1)), -0.35);
  const P = blend(POSE.brace2, step, 0.65 * (1 - smooth(0.85, 1, u)));
  P.torso = [-0.3 + 0.08 * Math.sin(v * 4.5) * (1 - smooth(0.8, 1, u)), 0, 0]; P.mouth = 0.9; P.brow = 1;
  return { x: lerp(F_ARRIVE.x, -0.2, k), z: F_ARRIVE.z - F_DRAG * k, yaw: lerp(Math.PI - 0.8, Math.PI, smooth(B.lift, B.lift + 0.6, v)) + 0.08 * Math.sin(v * 3.5) * (1 - smooth(0.8, 1, u)), P };
};
// the lull: braced, pulling you in
const fBrace = (v) => ({ x: -0.2, z: F_ARRIVE.z - F_DRAG, yaw: Math.PI, P: { ...POSE.brace2, torso: [-0.25, 0, 0] } });
const fLunge = (v) => {
  // gust 3 tears you away: they lunge after you and stop under you on tiptoe
  const u = easeIO((v - B.tearLoose + 0.05) / (B.ankle - B.tearLoose + 0.15));
  let P = blend(runPose(v * 11, 1, 0.45), POSE.tiptoe, smooth(B.ankle - 0.1, B.ankle + 0.3, v));
  if (v > B.shoeOff + 0.15) P = blend(P, { ...POSE.tiptoe, ankR: 0, ankL: 0, head: [-0.7, 0, 0], torso: [-0.2, 0, 0], mouth: 0.9 }, smooth(B.shoeOff + 0.15, B.shoeOff + 0.6, v));
  return { x: lerp(-0.2, F_END.x, u), z: lerp(F_ARRIVE.z - F_DRAG, F_END.z, u), yaw: Math.PI - 0.35 * u, P };
};
const F_XF = [[1.75, 1.95], [B.lift - 0.05, B.lift + 0.35], [B.sag - 0.05, B.sag + 0.3], [B.tearLoose - 0.1, B.tearLoose + 0.2]];
const F_FN = [fRun, fHold, fDrag, fBrace, fLunge];
const fMix = (a, b, w) => ({ x: lerp(a.x, b.x, w), z: lerp(a.z, b.z, w), yaw: lerp(a.yaw, b.yaw, w), P: blend(a.P, b.P, w) });
export function friendAt(v) {
  const f = pieces(F_XF, F_FN, v, fMix);
  return { ...f, P: alive(f.P, v, 0.05, 1.3, 7) };
}
// where your friend's hands hold your wrist (1.95 .. 5.1)
export function gripAt(v) {
  // low and close while you kneel: bent over you, a small tug
  const low = V3(0.1, 1.18 + 0.03 * Math.sin(v * 9), -0.55);
  if (v < B.lift) return low;
  // then their arms out in front of them (down the street), at chest height, tugged by the gusts
  const f = friendAt(v);
  const fwd = V3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
  const g = gust(f.z - 0.6, v);
  let reach = 0.62, y = 1.48;
  if (v >= B.sag) { const k = easeIO((v - B.sag) / 0.5); reach = lerp(0.62, 0.42, k); y = lerp(1.48, 1.3, k); }
  if (v >= 4.95) reach += 0.25 * smooth(4.95, B.tearLoose, v);
  const H = V3(f.x + 0.12, y + 0.04 * Math.sin(v * 8) * g, f.z).addScaledVector(fwd, reach);
  return low.lerp(H, easeIO((v - B.lift) / 0.45));
}

// ---- you ----
// the fall and slide in gust 1 (keys), and the rise up the house front (keys, from the sneaker on). The keys are passed
// through smoothly: the position, the body's up and facing and every joint follow monotone cubics, so you never stop dead
// at a key and never snap from one pose to the next.
const K1 = [
  { v: -1.0, p: [0.5, 0.92, 2.4], up: [0, 1, 0.05], fwd: [-0.3, 0, -1], pose: 'stand' },
  { v: 0.0, p: [0.45, 0.85, 1.4], up: [0.15, 0.62, -0.77], fwd: [-0.8, -0.1, -0.55], pose: 'fall' },
  { v: 0.45, p: [0.42, 0.36, 0.55], up: [0.05, 0.25, -1], fwd: [-0.95, 0.25, 0], pose: 'sprawl' },
  { v: 0.95, p: [0.38, 0.3, -0.35], up: [0.0, 0.15, -1], fwd: [-0.75, 0.65, 0], pose: 'sprawl' },
  { v: 1.3, p: [0.37, 0.34, -0.85], up: [0.0, 0.4, -1], fwd: [-0.4, 0.9, 0], pose: 'tuck' },
  { v: 1.72, p: [0.38, 0.44, -1.0], up: [0.0, 0.9, -0.4], fwd: [-0.55, 0, -0.85], pose: 'kneel' },
  { v: 2.2, p: [0.38, 0.52, -1.05], up: [0.0, 1, 0.08], fwd: [-0.4, 0, -0.9], pose: 'kneel' },
];
const K2 = [
  { v: 8.4, p: [1.47, 3.08, -6.08], up: [0.12, 1, -0.1], fwd: [-0.8, -0.1, -0.55], pose: 'balloon' },
  { v: 8.95, p: [1.65, 3.25, -6.0], up: [0.1, 1, 0.05], fwd: [-0.7, 0.05, -0.7], pose: 'star' },
  { v: 9.55, p: [2.55, 4.15, -5.75], up: [0.05, 1, 0.1], fwd: [-0.75, 0.1, -0.65], pose: 'reach' },
  { v: 10.0, p: [3.35, 4.95, -5.6], up: [0.05, 1, 0.05], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 10.4, p: [3.4, 5.15, -5.6], up: [0.12, 1, 0.0], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 10.8, p: [3.45, 5.32, -5.6], up: [0.15, 1, 0.0], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 11.25, p: [3.5, 5.55, -5.55], up: [-0.1, 1, 0.1], fwd: [-0.9, 0, -0.4], pose: 'star' },
  { v: 11.75, p: [4.22, 6.02, -5.65], up: [0.05, 1, 0.0], fwd: [-1, 0, -0.1], pose: 'wall' },
  { v: 12.15, p: [3.6, 6.65, -5.85], up: [-0.15, 1, 0.05], fwd: [-0.9, 0.1, -0.3], pose: 'star' },
  // (the hood grab right in front of the man's window, so his arm comes straight out of it)
  { v: 12.7, p: [3.72, 7.9, -6.0], up: [0.0, 1, 0.0], fwd: [-1, 0, -0.2], pose: 'reach' },
  { v: 13.0, p: [3.85, 8.05, -6.05], up: [0.35, 1, -0.05], fwd: [-1, 0.2, 0.1], pose: 'hood' },
  { v: 13.3, p: [3.85, 8.15, -6.05], up: [0.3, 1, -0.05], fwd: [-1, 0.15, 0.05], pose: 'hood' },
  { v: 13.75, p: [3.55, 8.45, -6.2], up: [-0.1, 1, 0.1], fwd: [-0.9, 0, -0.45], pose: 'star' },
  { v: 14.55, p: [3.6, 9.85, -6.25], up: [0.1, 1, 0.05], fwd: [-0.6, 0.1, -0.8], pose: 'spread' },
  { v: 15.1, p: [3.85, 12.05, -6.45], up: [0.05, 1, 0.0], fwd: [0.15, 0, -1], pose: 'reach' },
  { v: 15.4, p: [3.95, 12.55, -6.62], up: [0.0, 1, 0.0], fwd: [0.1, 0, -1], pose: 'grab2' },
  { v: 16.3, p: [3.96, 12.68, -6.62], up: [0.03, 1, 0.0], fwd: [0.12, 0, -1], pose: 'grab2' },
  { v: 16.9, p: [3.97, 12.7, -6.63], up: [0.0, 1, 0.05], fwd: [0.1, 0, -1], pose: 'grab2' },
  { v: 17.35, p: [3.85, 12.75, -8.05], up: [0.05, 0.3, 1], fwd: [-0.95, 0.2, 0.1], pose: 'flag' },
  { v: 17.8, p: [3.8, 13.0, -8.45], up: [0.1, 0.35, 1], fwd: [-0.95, 0.15, 0.0], pose: 'flag' },
  // (turning over onto your back as you are carried off, ready for the climb)
  { v: 18.3, p: [3.3, 15.2, -9.6], up: [0.4, 0.87, 0.16], fwd: [-0.8, 0.5, 0.25], pose: 'star' },
];
function keyed(K, v) {
  if (!K.c) {
    K.ts = K.map((k) => k.v);
    K.c = {}; for (const f of ['p', 'up', 'fwd']) K.c[f] = [0, 1, 2].map((j) => K.map((k) => k[f][j]));
    K.ps = K.map((k) => POSE[k.pose]);
  }
  const at = (f) => V3(...K.c[f].map((ys) => mono(K.ts, ys, v)));
  return { pos: at('p'), q: quatUF(at('up'), at('fwd')), P: poseAt(K.ts, K.ps, v) };
}
// the flag: the direction you stream from the grip (unit, from the hands to your pelvis), flapping (slow, wide swings:
// a body this light rides the gust like a sheet, it doesn't buzz)
function flagDir(v) {
  const t = v - B.lift;
  let el = -0.05 + 0.26 * Math.sin(TAU * 0.62 * t) + 0.07 * Math.sin(TAU * 1.35 * t + 1);
  const az = 0.22 * Math.sin(TAU * 0.45 * t + 0.5) + 0.06 * Math.sin(TAU * 1.1 * t);
  // lifting off: from kneeling (down) into the stream
  el = lerp(-1.1, el, easeIO((v - B.lift) / 0.55));
  // the lull: you sag toward your feet
  if (v >= B.sag) el = lerp(el, -0.6, easeIO((v - B.sag) / 0.4));
  return V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}
// where your friend's hands hold your ankle after gust 3
export function ankleHoldAt(v) {
  return V3(F_END.x + 0.05, 2.1 + 0.08 * smooth(6.3, 6.8, v) + 0.03 * Math.sin(v * 2.3), F_END.z - 0.2);
}
const STANDLEAN = { ...POSE.stand, torso: [-0.15, 0, 0], hipR: [-0.35, 0, -0.05], kneeR: 0.4, mouth: 0.8, brow: 1 };
// the parts of your street story, each a function of v giving { pos, q, P, hold, feet (0..1: on the cobbles) }
const yKneel = (v) => ({ ...keyed(K1, v), hold: null, feet: smooth(1.4, 1.65, v) });
function yFlag(v) {
  const H = gripAt(v);
  const d = flagDir(v);
  const up = d.clone().negate();
  const roll = 0.45 * Math.sin(TAU * 0.5 * (v - B.lift));
  const fwd = V3(-1, 0.2, 0).applyAxisAngle(up, roll);
  return { pos: H.clone().addScaledVector(d, 1.02), q: quatUF(up, fwd), P: blend(POSE.kneel, POSE.flag, easeIO((v - B.lift) / 0.5)), hold: H, feet: 0 };
}
function yStand(v) {
  // on your feet, leaning back to them, stumbling in as they pull
  const H = gripAt(v);
  const k = easeIO((v - B.touch) / (4.95 - B.touch));
  return { pos: V3(H.x + 0.05, 0.9, H.z - 0.62 + 0.18 * k), q: quatUF(V3(0, 1, 0.35), V3(-0.85, 0, 0.3)), P: STANDLEAN, hold: H, feet: 1 };
}
function yAnkle(v) {
  // held by one ankle: streaming down the street in the fading gust, then (lighter than air, the air still) rising over
  // your friend like a balloon on a string
  const A = ankleHoldAt(v);
  const th = lerp(0.25, 1.42, smooth(5.85, 6.95, v)) + 0.08 * Math.sin(v * 2.1) * smooth(6.9, 7.5, v);
  const az = 0.15 * Math.sin(v * 1.3) * smooth(6.9, 7.5, v);
  const dir = V3(0.1 + Math.sin(az) * Math.cos(th), Math.sin(th), -Math.cos(th) * Math.cos(az)).normalize();
  return { pos: A.clone().addScaledVector(dir, 0.92), q: quatUF(dir, V3(-0.8, -0.1, -0.55)), P: blend(POSE.flag, POSE.balloon, smooth(5.8, 6.6, v)), hold: A, feet: 0 };
}
const G3A = yStand(4.95), G3B = yAnkle(B.ankle);
function yGust3(v) {
  // gust 3 lifts you off your feet and, at 5.1, tears your wrist out of their hands: you are swept up and down the street
  // in one long arc, turning over, until they catch your ankle (5.65)
  const T = B.ankle - 4.95;
  const u = clamp((v - 4.95) / T), u2 = u * u, u3 = u2 * u;
  const m1 = V3(0.15, 0.25, -1.1).multiplyScalar(T);
  const pos = G3A.pos.clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(G3B.pos, -2 * u3 + 3 * u2).addScaledVector(m1, u3 - u2);
  pos.y += 0.45 * Math.sin(Math.PI * u);
  const q = G3A.q.clone().slerp(G3B.q, easeIO(u));
  const P = poseAt([4.95, 5.3, B.ankle], [STANDLEAN, POSE.star, POSE.flag], v);
  return { pos, q, P, hold: v < B.tearLoose ? gripAt(v) : null, feet: 1 - smooth(4.95, 5.12, v) };
}
const yRise = (v) => {
  const r = keyed(K2, v);
  r.pos.y += 0.05 * Math.sin(v * 4.4) * smooth(8.4, 9.0, v);     // you bob as you rise
  return { ...r, hold: null, feet: 0 };
};
// the climb: carried off over the roofs, then the time-lapse; face up toward the camera above you, the street below
// behind you; a new shape every ~1.3 s
const CYC = ['spread', 'star', 'wonder', 'reach', 'spread', 'star', 'wonder'];
const CYC_T = CYC.map((_, i) => 18.75 + i * 1.3), CYC_P = CYC.map((n) => POSE[n]);
function yClimb(v) {
  const h = altAt(v), k = h - 15.2;
  const sp = (v - 18.3) * 1.1;
  return {
    pos: V3(3.3 - 0.003 * k, h, -9.6 - 0.55 * k),
    q: quatUF(V3(0.2 + 0.25 * Math.sin(sp), 0.55, -0.8), V3(-0.5, 0.75, 0.45)),
    P: poseAt(CYC_T, CYC_P, v), hold: null, feet: 0,
  };
}
const Y_XF = [[B.lift - 0.08, B.lift + 0.4], [B.sag + 0.05, B.touch + 0.15], [4.93, 4.97], [B.ankle - 0.08, B.ankle + 0.2], [8.3, 8.6], [18.15, 18.75]];
const Y_FN = [yKneel, yFlag, yStand, yGust3, yAnkle, yRise, yClimb];
const yMix = (a, b, w) => ({ pos: a.pos.clone().lerp(b.pos, w), q: a.q.clone().slerp(b.q, w), P: blend(a.P, b.P, w), hold: w < 0.5 ? a.hold : b.hold, feet: lerp(a.feet, b.feet, w) });
const youRaw = (v) => pieces(Y_XF, Y_FN, v, yMix);
// and a light smoothing over +-0.08 s on top, so nothing is ever left with a corner
const FK = [-0.075, -0.05, -0.025, 0, 0.025, 0.05, 0.075], FW = FK.map((k) => Math.exp(-0.5 * (k / 0.035) ** 2));
function youSmoothed(v) {
  const C = youRaw(v);
  const pos = V3(0, 0, 0), q = new THREE.Quaternion(0, 0, 0, 0), Ps = [];
  let ws = 0, feet = 0;
  FK.forEach((dk, j) => {
    const R = dk === 0 ? C : youRaw(v + dk), w = FW[j];
    pos.addScaledVector(R.pos, w);
    const sg = R.q.dot(C.q) < 0 ? -w : w;
    q.x += R.q.x * sg; q.y += R.q.y * sg; q.z += R.q.z * sg; q.w += R.q.w * sg;
    Ps.push([R.P, w]); feet += R.feet * w; ws += w;
  });
  const P = {};
  for (const key of Object.keys(POSE_DEF)) {
    if (!Ps.some(([p]) => p[key] !== undefined)) continue;
    const vals = Ps.map(([p, w]) => [p[key] ?? POSE_DEF[key], w]);
    P[key] = Array.isArray(vals[0][0]) ? vals[0][0].map((_, i) => vals.reduce((s, [x, w]) => s + (x[i] ?? 0) * w, 0) / ws) : vals.reduce((s, [x, w]) => s + x * w, 0) / ws;
  }
  return { pos: pos.multiplyScalar(1 / ws), q: q.normalize(), P, hold: C.hold, feet: feet / ws };
}

export function youStreet(v) {
  let { pos, q, P, hold, feet } = youSmoothed(v);
  // never still: a wild flail in the gusts, gentler when floating
  const gw = v < 6.5 ? gust(pos.z, v) : 0;
  const wild = lerp(0.08 + 0.16 * gw, v < 18.3 ? 0.13 : 0.1, smooth(6.0, 7.0, v));
  P = alive(P, v, wild, lerp(1.4 + 0.5 * gw, 1.3, smooth(6.0, 7.0, v)), 3.1);
  P.mouth = Math.max(P.mouth || 0, 1 - smooth(1.6, 2.4, v) * 0.35);
  P.t = v;
  // hair and hood: whipped in a gust, hanging in a lull (the roof gust from 16.9)
  const roof = v > 16.5 && v < 19 ? smooth(16.85, 17.1, v) * (1 - smooth(18.0, 18.8, v)) : 0;
  const w = Math.max(gw, roof, v > 6.5 && v < 16.5 ? 0.12 : 0, gustOne(GUSTS[3], pos.z, v));
  P.hairBlow = [0.15 + 0.9 * w, 0.2 * Math.sin(v * 3)];
  return { pos, q, P, hold, feet, wind: w };
}
// your position as the camera sees it: a little behind (it follows you with a lag, so you move on screen)
export function youLag(v, lag = 0.45) {
  const p = V3(0, 0, 0);
  let wsum = 0;
  for (let k = 0; k < 6; k++) { const t = v - (k / 5) * lag; const w = 1 - k / 7; p.addScaledVector(youRaw(t).pos, w); wsum += w; }
  return p.multiplyScalar(1 / wsum);
}

// ---- the people at the windows: each leans out over the sill toward you when you come near ----
export function windowAt(i, v) {
  const w = WINDOWS[i];
  const near = { woman: [9.2, 11.8], boy: [8.9, 11.6], man: [11.6, 14.0], gran: [11.8, 14.6] }[w.who];
  const lean = smooth(near[0], near[0] + 0.7, v) * (1 - 0.4 * smooth(near[1], near[1] + 1.2, v));
  return { lean, w };
}
