// The street camera (0 .. 21.75 s): keys that are either fixed in the street ('abs') or held relative to you ('rel', added
// to your pelvis; with lag: to where you were a moment ago, so you move on screen and the camera catches up), blended
// smoothly. look is where the frame's centre points; you sit below it (the lower middle).
import * as THREE from 'three';
import { smooth, lerp } from './util.js';

const KEYS = [
  // gust 1: knocked down and sliding (the opening, unchanged)
  { v: -1.0, m: 'rel', pos: [-1.6, 1.0, -2.75], look: [0.3, 1.05, 0.6], fov: 64 },
  { v: 0.0, m: 'rel', pos: [-1.6, 0.95, -2.7], look: [0.3, 1.0, 0.6], fov: 64 },
  { v: 1.1, m: 'rel', pos: [-1.55, 1.05, -2.6], look: [0.3, 0.95, 0.7], fov: 64 },
  // the lull: from the side, close on the grip (your friend's two hands round your wrist), the street behind where the
  // next gust comes from
  { v: 1.65, m: 'abs', pos: [-0.15, 1.15, -3.45], look: [0.15, 0.95, -0.6], fov: 60 },
  { v: 2.45, m: 'abs', pos: [-0.2, 1.2, -3.5], look: [0.12, 1.0, -0.65], fov: 60 },
  // gust 2: you stream from their hands, they are dragged down the street; the camera backs away, following you a moment
  // behind so you flap about the frame
  { v: 2.9, m: 'lag', pos: [-1.35, 0.45, -3.1], look: [0.35, 0.15, 0.55], fov: 64 },
  { v: 4.3, m: 'lag', pos: [-1.4, 0.5, -3.15], look: [0.35, 0.15, 0.55], fov: 64 },
  // gust 3 and the ankle
  { v: 4.95, m: 'abs', pos: [-1.6, 1.3, -7.9], look: [0.3, 1.55, -5.0], fov: 62 },
  { v: 5.7, m: 'abs', pos: [-0.95, 1.05, -9.2], look: [1.5, 3.2, -5.7], fov: 62 },
  { v: 8.2, m: 'abs', pos: [-0.85, 1.15, -9.45], look: [1.75, 3.75, -5.75], fov: 62 },
  // up the house front: the camera follows a moment behind, so your bobs, stops and spurts show
  { v: 9.2, m: 'lag', pos: [-2.5, -0.7, 1.3], look: [0.5, 0.85, -0.55], fov: 62 },
  { v: 11.9, m: 'lag', pos: [-2.55, -0.75, 1.25], look: [0.5, 0.9, -0.5], fov: 62 },
  // the hood grab: from the side of the window, so the man leaning out is beside you, not behind you
  { v: 12.5, m: 'abs', pos: [1.45, 7.55, -7.55], look: [4.0, 8.7, -5.7], fov: 62 },
  { v: 13.45, m: 'abs', pos: [1.5, 7.75, -7.6], look: [4.0, 8.85, -5.75], fov: 62 },
  { v: 14.3, m: 'lag', pos: [-2.6, -0.8, 1.2], look: [0.5, 0.9, -0.5], fov: 62 },
  { v: 14.6, m: 'lag', pos: [-2.6, -0.8, 1.2], look: [0.5, 0.9, -0.5], fov: 62 },
  // the aerial: in front of you, the roof behind (the gust comes over it)
  { v: 15.5, m: 'abs', pos: [1.55, 12.55, -9.7], look: [3.8, 12.95, -6.5], fov: 62 },
  { v: 17.1, m: 'abs', pos: [1.6, 12.75, -10.0], look: [3.8, 13.0, -7.2], fov: 62 },
  // carried off over the roofs, then the climb: the street, its stalls and faces still there for the first second
  { v: 18.2, m: 'lag', pos: [-1.8, 1.7, 1.6], look: [0.4, -0.7, -1.4], fov: 64 },
  { v: 19.0, m: 'rel', pos: [-1.6, 2.2, 1.8], look: [0.4, -1.1, -1.6], fov: 64 },
  { v: 19.9, m: 'rel', pos: [-1.6, 2.3, 1.9], look: [0.4, -1.15, -1.6], fov: 64 },
  { v: 20.8, m: 'rel', pos: [-1.8, 1.5, 1.8], look: [1.0, -0.8, -2.0], fov: 64 },
  { v: 21.4, m: 'rel', pos: [-2.0, 0.9, 1.6], look: [1.8, -0.4, -2.2], fov: 64 },
  { v: 21.8, m: 'rel', pos: [-2.0, 0.9, 1.6], look: [1.8, -0.4, -2.2], fov: 64 },
];
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
function resolve(k, which, youP, lagP, out) {
  const a = k[which];
  out.set(a[0], a[1], a[2]);
  if (k.m === 'rel') out.add(youP);
  if (k.m === 'lag') out.add(lagP);
  return out;
}
export function streetCam(v, youP, lagP) {
  let i = 0;
  while (i < KEYS.length - 2 && v >= KEYS[i + 1].v) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const s = smooth(a.v, b.v, v);
  const pos = resolve(a, 'pos', youP, lagP, new THREE.Vector3()).lerp(resolve(b, 'pos', youP, lagP, tmpA), s);
  const look = resolve(a, 'look', youP, lagP, new THREE.Vector3()).lerp(resolve(b, 'look', youP, lagP, tmpB), s);
  return { pos, look, fov: lerp(a.fov, b.fov, s) };
}
