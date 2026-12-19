// What you and your friend do on the street (0 .. 21.75 s), as functions of video time v. Three gusts with lulls between
// them (wind.js): gust 1 knocks you down and slides you; in the lull your friend takes your wrist in both hands; gust 2 lifts
// you and you stream out from their hands like a flag while it drags them stumbling 3.6 m down the street; in the lull you
// sag to your feet and they pull you in; gust 3 tears you away and tumbles you up, they catch your ankle. Then the still air:
// lighter than air (x824) you rise over them, your sneaker comes off, you bob up the house front (a hand catches you, a puff
// throws you against the wall and off it, a hand grabs your hood), you hold the TV aerial until the roof gust takes you.
// Contacts (who holds what) are returned for main.js to solve with IK.
import * as THREE from 'three';
import { POSE, runPose } from './poses.js';
import { blend, alive } from './figure.js';
import { B, altAt } from './timeline.js';
import { gust, GUSTS, gustOne } from './wind.js';
import { smooth, clamp, lerp } from './util.js';
import { W2, WINDOWS } from './layout.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
// a body orientation from where the head points (up) and the face points (fwd)
export function quatUF(up, fwd) {
  const Y = up.clone().normalize();
  const Z = fwd.clone().addScaledVector(Y, -fwd.dot(Y)).normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
}
const easeIO = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const easeIn = (u) => { u = clamp(u); return u * u; };

// ---- your friend: feet, facing, pose; their grip point (both hands) on your wrist ----
const F_ARRIVE = V3(-0.6, 0, -0.25);          // where they stop beside you in the first lull
const F_DRAG = 3.6;                            // how far gust 2 pulls them down the street (m)
const F_END = V3(1.3, 0, -5.75);              // where they catch your ankle
export function friendAt(v) {
  let x, z, yaw = Math.PI, P;
  if (v < 1.85) {
    // running in from up the street, slowing to a stop beside you
    const u = clamp((v + 1.0) / 2.85);
    const k = 1 - Math.pow(1 - u, 1.8);
    x = lerp(-1.3, F_ARRIVE.x, k); z = lerp(4.6, F_ARRIVE.z, k);
    yaw = Math.PI - 0.14 + 0.66 * smooth(1.2, 1.85, v);
    P = blend(runPose(v * 11.0, 1, 0.3), { ...POSE.stand, torso: [0.55, 0, 0], head: [-0.3, 0, 0], hipR: [-0.7, 0, -0.05], hipL: [-0.5, 0, 0.05], kneeR: 0.75, kneeL: 0.55, mouth: 0.7, brow: 1 }, smooth(1.35, 1.85, v));
  } else if (v < B.lift) {
    // bent over you, both hands round your wrist
    x = F_ARRIVE.x; z = F_ARRIVE.z; yaw = Math.PI - 0.8;
    P = alive({ ...POSE.stand, torso: [0.55, 0, 0], head: [-0.25, 0, 0], hipR: [-0.7, 0, -0.05], hipL: [-0.45, 0, 0.05], kneeR: 0.75, kneeL: 0.5, mouth: 0.6, brow: 1 }, v, 0.04, 1.3, 7);
  } else if (v < B.sag) {
    // gust 2 pulls them off balance: leaning back, stumbling steps down the street, slow at first, then faster, then
    // they dig in
    const u = clamp((v - B.lift - 0.1) / (B.dragEnd - B.lift - 0.1));
    const k = easeIO(u);
    x = lerp(F_ARRIVE.x, -0.2, k); z = F_ARRIVE.z - F_DRAG * k;
    yaw = lerp(Math.PI - 0.8, Math.PI, smooth(B.lift, B.lift + 0.4, v)) + 0.1 * Math.sin(v * 5);
    const ph = (k * F_DRAG) / 0.7 * Math.PI;           // a step every 0.7 m
    const step = runPose(ph, 0.75 * Math.sin(Math.PI * clamp(u * 1.1)), -0.35);
    P = blend(POSE.brace2, step, 0.65 * (1 - smooth(0.85, 1, u)));
    P.torso = [-0.38 + 0.08 * Math.sin(v * 7), 0, 0]; P.mouth = 0.9; P.brow = 1;
  } else if (v < B.tearLoose) {
    // the lull: braced, pulling you in
    x = -0.2; z = F_ARRIVE.z - F_DRAG; yaw = Math.PI;
    P = alive({ ...POSE.brace2, torso: [-0.2, 0, 0] }, v, 0.05, 1.5, 8);
  } else if (v < B.ankle) {
    // gust 3 tears you away: they lunge after you
    const u = easeIn((v - B.tearLoose) / (B.ankle - B.tearLoose));
    x = lerp(-0.2, F_END.x, u); z = lerp(F_ARRIVE.z - F_DRAG, F_END.z, u);
    yaw = Math.PI - 0.35 * u;
    P = runPose(v * 13, 1, 0.45);
  } else {
    x = F_END.x; z = F_END.z;
    yaw = Math.PI - 0.35;
    P = blend(runPose(B.ankle * 13, 1, 0.45), POSE.tiptoe, smooth(B.ankle, B.ankle + 0.25, v));
    if (v > B.shoeOff + 0.15) P = blend(P, { ...POSE.tiptoe, ankR: 0, ankL: 0, head: [-0.7, 0, 0], torso: [-0.2, 0, 0], mouth: 0.9 }, smooth(B.shoeOff + 0.15, B.shoeOff + 0.5, v));
    P = alive(P, v, 0.05, 1.2, 9.0);
  }
  return { x, z, yaw, P };
}
// where your friend's hands hold your wrist (1.95 .. 5.1)
export function gripAt(v) {
  const f = friendAt(v);
  if (v < B.lift) {
    // low and close: bent over you, a small tug
    return V3(0.1, 1.18 + 0.03 * Math.sin(v * 9), -0.55);
  }
  // their arms out in front of them (down the street), at chest height, tugged by the gusts
  const fwd = V3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
  const g = gust(f.z - 0.6, v);
  let reach = 0.62, y = 1.48;
  if (v < B.lift + 0.35) { const k = easeIO((v - B.lift) / 0.35); reach = lerp(0.35, 0.62, k); y = lerp(1.18, 1.48, k); }
  if (v >= B.sag && v < B.tearLoose) { const k = easeIO((v - B.sag) / 0.4); reach = lerp(0.62, 0.42, k); y = lerp(1.48, 1.3, k); }
  if (v >= 4.95) reach += 0.25 * smooth(4.95, B.tearLoose, v);
  return V3(f.x + 0.12, y + 0.04 * Math.sin(v * 8) * g, f.z).addScaledVector(fwd, reach);
}

// ---- you ----
// the fall and slide in gust 1 (keys), and the rise up the house front (keys, from the sneaker on)
const K1 = [
  { v: -1.0, p: [0.5, 0.92, 2.4], up: [0, 1, 0.05], fwd: [-0.3, 0, -1], pose: 'stand' },
  { v: 0.0, p: [0.45, 0.85, 1.4], up: [0.15, 0.62, -0.77], fwd: [-0.8, -0.1, -0.55], pose: 'fall' },
  { v: 0.45, p: [0.42, 0.36, 0.55], up: [0.05, 0.25, -1], fwd: [-0.95, 0.25, 0], pose: 'sprawl' },
  { v: 0.95, p: [0.38, 0.3, -0.35], up: [0.0, 0.15, -1], fwd: [-0.75, 0.65, 0], pose: 'sprawl' },
  { v: 1.3, p: [0.37, 0.34, -0.85], up: [0.0, 0.4, -1], fwd: [-0.4, 0.9, 0], pose: 'tuck' },
  { v: 1.55, p: [0.38, 0.44, -1.0], up: [0.0, 0.9, -0.4], fwd: [-0.55, 0, -0.85], pose: 'kneel' },
  { v: 2.0, p: [0.38, 0.52, -1.05], up: [0.0, 1, 0.08], fwd: [-0.4, 0, -0.9], pose: 'kneel' },
];
const K2 = [
  { v: 8.4, p: [1.4, 3.05, -6.05], up: [0.15, 1, -0.05], fwd: [-0.8, -0.1, -0.55], pose: 'balloon' },
  { v: 8.95, p: [1.6, 3.2, -6.0], up: [0.1, 1, 0.05], fwd: [-0.7, 0.05, -0.7], pose: 'star' },
  { v: 9.55, p: [2.55, 4.15, -5.75], up: [0.05, 1, 0.1], fwd: [-0.75, 0.1, -0.65], pose: 'reach' },
  { v: 10.0, p: [3.35, 4.95, -5.55], up: [0.05, 1, 0.05], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 10.4, p: [3.4, 5.15, -5.55], up: [0.12, 1, 0.0], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 10.8, p: [3.45, 5.32, -5.55], up: [0.15, 1, 0.0], fwd: [-0.75, 0, -0.65], pose: 'reach' },
  { v: 11.25, p: [3.5, 5.55, -5.5], up: [-0.1, 1, 0.1], fwd: [-0.9, 0, -0.4], pose: 'star' },
  { v: 11.75, p: [4.22, 6.02, -5.6], up: [0.05, 1, 0.0], fwd: [-1, 0, -0.1], pose: 'wall' },
  { v: 12.15, p: [3.55, 6.6, -5.65], up: [-0.15, 1, 0.05], fwd: [-0.9, 0.1, -0.3], pose: 'star' },
  { v: 12.7, p: [3.72, 7.9, -5.4], up: [0.0, 1, 0.0], fwd: [-1, 0, -0.2], pose: 'reach' },
  { v: 13.0, p: [3.85, 8.05, -5.42], up: [0.35, 1, -0.05], fwd: [-1, 0.2, 0.1], pose: 'hood' },
  { v: 13.3, p: [3.85, 8.15, -5.45], up: [0.3, 1, -0.05], fwd: [-1, 0.15, 0.05], pose: 'hood' },
  { v: 13.75, p: [3.55, 8.4, -5.95], up: [-0.1, 1, 0.1], fwd: [-0.9, 0, -0.45], pose: 'star' },
  { v: 14.55, p: [3.6, 9.85, -6.15], up: [0.1, 1, 0.05], fwd: [-0.6, 0.1, -0.8], pose: 'spread' },
  { v: 15.1, p: [3.85, 12.05, -6.45], up: [0.05, 1, 0.0], fwd: [0.15, 0, -1], pose: 'reach' },
  { v: 15.4, p: [3.95, 12.55, -6.62], up: [0.0, 1, 0.0], fwd: [0.1, 0, -1], pose: 'grab2' },
  { v: 16.3, p: [3.96, 12.68, -6.62], up: [0.03, 1, 0.0], fwd: [0.12, 0, -1], pose: 'grab2' },
  { v: 16.9, p: [3.97, 12.7, -6.63], up: [0.0, 1, 0.05], fwd: [0.1, 0, -1], pose: 'grab2' },
  { v: 17.35, p: [3.85, 12.75, -8.05], up: [0.05, 0.3, 1], fwd: [-0.95, 0.2, 0.1], pose: 'flag' },
  { v: 17.8, p: [3.8, 13.0, -8.45], up: [0.1, 0.35, 1], fwd: [-0.95, 0.15, 0.0], pose: 'flag' },
  { v: 18.3, p: [3.3, 15.2, -9.6], up: [-0.3, 0.7, 0.6], fwd: [-0.6, -0.6, -0.4], pose: 'star' },
];
function keyed(K, v) {
  let i = 0; while (i < K.length - 2 && v >= K[i + 1].v) i++;
  const a = K[i], b = K[i + 1];
  const u = clamp((v - a.v) / (b.v - a.v));
  const s = u * u * (3 - 2 * u);
  const k0 = K[Math.max(0, i - 1)], k3 = K[Math.min(K.length - 1, i + 2)];
  const cr = (p0, p1, p2, p3, t) => 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  const pos = V3(...[0, 1, 2].map((j) => cr(k0.p[j], a.p[j], b.p[j], k3.p[j], s)));
  const q = quatUF(V3(...a.up), V3(...a.fwd)).slerp(quatUF(V3(...b.up), V3(...b.fwd)), s);
  const P = blend(POSE[a.pose], POSE[b.pose], smooth(0.15, 0.85, u));
  return { pos, q, P };
}
// the flag: the direction you stream from the grip (unit, from the hands to your pelvis), flapping
function flagDir(v) {
  const t = v - B.lift;
  let el = -0.12 + 0.34 * Math.sin(TAU * 1.25 * t) + 0.12 * Math.sin(TAU * 2.7 * t + 1);
  const az = 0.32 * Math.sin(TAU * 0.8 * t + 0.5) + 0.1 * Math.sin(TAU * 1.9 * t);
  // lifting off: from kneeling (down) into the stream
  el = lerp(-1.1, el, easeIO((v - B.lift) / 0.35));
  // the lull: you sag till your feet touch
  if (v >= B.sag) el = lerp(el, -1.25, easeIO((v - B.sag) / (B.touch - B.sag)));
  // gust 3: up again, harder
  if (v >= 4.95) el = lerp(el, 0.25 + 0.2 * Math.sin(TAU * 2 * t), easeIO((v - 4.95) / 0.15));
  return V3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}
// where your friend's hands hold your ankle after gust 3
export function ankleHoldAt(v) {
  return V3(F_END.x + 0.05, 2.1 + 0.08 * smooth(6.3, 6.8, v) + 0.03 * Math.sin(v * 2.3), F_END.z - 0.2);
}

export function youStreet(v) {
  let pos, q, P, hold = null, feet = false;
  if (v < 2.0) {
    ({ pos, q, P } = keyed(K1, v));
    if (v > 1.55) feet = true;                     // (kneeling: knees on the cobbles)
  } else if (v < B.tearLoose) {
    const H = gripAt(v);
    hold = H;
    if (v < B.lift) {
      ({ pos, q, P } = keyed(K1, Math.min(v, 2.0)));
      feet = true;
    } else if (v < B.touch || v >= 4.95) {
      const d = flagDir(v);
      pos = H.clone().addScaledVector(d, 1.02);
      const up = d.clone().negate();
      const roll = 0.7 * Math.sin(TAU * 0.9 * (v - B.lift));
      const fwd = V3(-1, 0.2, 0).applyAxisAngle(up, roll);
      q = quatUF(up, fwd);
      P = blend(POSE.kneel, POSE.flag, easeIO((v - B.lift) / 0.3));
    } else {
      // on your feet, leaning back to them, stumbling in as they pull
      const k = easeIO((v - B.touch) / (4.95 - B.touch));
      pos = V3(H.x + 0.05, 0.9, H.z - 0.62 + 0.18 * k);
      q = quatUF(V3(0, 1, 0.35), V3(-0.85, 0, 0.3));
      P = blend(POSE.flag, { ...POSE.stand, torso: [-0.15, 0, 0], hipR: [-0.35, 0, -0.05], kneeR: 0.4, mouth: 0.8, brow: 1 }, smooth(B.touch - 0.1, B.touch + 0.15, v));
      feet = true;
    }
  } else if (v < B.ankle) {
    // torn away: you tumble up and down the street, head over heels, into your friend's reach
    const u = (v - B.tearLoose) / (B.ankle - B.tearLoose);
    const H5 = gripAt(B.tearLoose).addScaledVector(flagDir(B.tearLoose), 1.02);
    const A = ankleHoldAt(B.ankle);
    const P1 = A.clone().add(V3(0.05, 0.25, -0.85));
    pos = V3(lerp(H5.x, P1.x, u), lerp(H5.y, P1.y, u) + 0.6 * Math.sin(Math.PI * u), lerp(H5.z, P1.z, u));
    const turn = easeIO(u) * TAU;
    q = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0.2).normalize(), turn).multiply(quatUF(V3(0.05, 0.2, 1), V3(-1, 0.1, 0)));
    P = POSE.star;
  } else if (v < 8.4) {
    // held by one ankle: streaming down the street in the fading gust, then (lighter than air, the air still) rising over
    // your friend like a balloon on a string
    const A = ankleHoldAt(v);
    const th = lerp(0.25, 1.42, smooth(5.85, 6.95, v)) + 0.08 * Math.sin(v * 2.1) * smooth(6.9, 7.5, v);
    const az = 0.15 * Math.sin(v * 1.3) * smooth(6.9, 7.5, v);
    const dir = V3(0.1 + Math.sin(az) * Math.cos(th), Math.sin(th), -Math.cos(th) * Math.cos(az)).normalize();
    pos = A.clone().addScaledVector(dir, 0.92);
    q = quatUF(dir, V3(-0.8, -0.1, -0.55));
    P = blend(POSE.flag, POSE.balloon, smooth(5.8, 6.6, v));
    hold = A;
  } else if (v < 18.3) {
    ({ pos, q, P } = keyed(K2, v));
    // you bob as you rise
    pos.y += 0.05 * Math.sin(v * 4.4) * smooth(8.4, 9.0, v);
  } else {
    // the climb: carried off over the roofs, then the time-lapse
    const h = altAt(v), k = h - 15.2;
    pos = V3(3.3 - 0.003 * k, h, -9.6 - 0.55 * k);
    // face up toward the camera above you, the street below behind you; a new shape every ~1.3 s
    const sp = (v - 18.3) * 1.1;
    q = quatUF(V3(0.2 + 0.25 * Math.sin(sp), 0.55, -0.8), V3(-0.5, 0.75, 0.45));
    const CYC = ['spread', 'star', 'wonder', 'reach', 'spread', 'star'];
    const ci = Math.floor((v - 18.3) / 1.3), cu = ((v - 18.3) / 1.3) % 1;
    P = blend(POSE[CYC[ci % CYC.length]], POSE[CYC[(ci + 1) % CYC.length]], smooth(0.55, 1, cu));
  }
  // never still: a wild flail in the gusts, gentler when floating
  const gw = v < 6.5 ? gust(pos.z, v) : 0;
  const wild = v < 6.5 ? 0.08 + 0.16 * gw : v < 18.3 ? 0.13 : 0.1;
  P = alive(P, v, wild, v < 6.5 ? 1.6 + gw : 1.3, 3.1);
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
  for (let k = 0; k < 6; k++) { const t = v - (k / 5) * lag; const w = 1 - k / 7; p.addScaledVector(youStreet(t).pos, w); wsum += w; }
  return p.multiplyScalar(1 / wsum);
}

// ---- the people at the windows: each leans out over the sill toward you when you come near ----
export function windowAt(i, v) {
  const w = WINDOWS[i];
  const near = { woman: [9.2, 11.8], boy: [8.9, 11.6], man: [11.6, 14.0], gran: [11.8, 14.6] }[w.who];
  const lean = smooth(near[0], near[0] + 0.7, v) * (1 - 0.4 * smooth(near[1], near[1] + 1.2, v));
  return { lean, w };
}
