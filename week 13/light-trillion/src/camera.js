// The street camera (0 .. 17.75 s): keys that are either fixed in the street ('abs') or held relative to you ('rel', added
// to your pelvis), blended smoothly. look is where the frame's centre points; you sit below it (the lower middle).
import * as THREE from 'three';
import { smooth, clamp, lerp } from './util.js';

const KEYS = [
  { v: -1.0, m: 'rel', pos: [-1.6, 1.0, -2.75], look: [0.3, 1.05, 0.6], fov: 64 },
  { v: 0.0, m: 'rel', pos: [-1.6, 0.95, -2.7], look: [0.3, 1.0, 0.6], fov: 64 },
  { v: 1.2, m: 'rel', pos: [-1.55, 1.15, -2.8], look: [0.3, 1.1, 0.6], fov: 64 },
  { v: 2.2, m: 'rel', pos: [-1.45, 1.1, -2.9], look: [0.3, 1.1, 0.6], fov: 64 },
  { v: 2.8, m: 'abs', pos: [-1.6, 1.25, -8.3], look: [0.2, 2.05, -4.3], fov: 62 },
  { v: 4.9, m: 'abs', pos: [-1.55, 1.3, -8.5], look: [0.3, 2.15, -4.5], fov: 62 },
  { v: 5.7, m: 'abs', pos: [-0.95, 1.05, -9.2], look: [1.55, 3.4, -5.6], fov: 62 },
  { v: 8.2, m: 'abs', pos: [-0.85, 1.15, -9.45], look: [1.75, 3.75, -5.75], fov: 62 },
  { v: 9.2, m: 'rel', pos: [-2.5, -0.7, 1.3], look: [0.5, 0.85, -0.55], fov: 62 },
  { v: 12.9, m: 'rel', pos: [-2.6, -0.8, 1.2], look: [0.5, 0.9, -0.5], fov: 62 },
  { v: 13.9, m: 'abs', pos: [0.6, 12.4, -10.9], look: [3.6, 14.4, -7.0], fov: 62 },
  { v: 14.9, m: 'abs', pos: [0.5, 12.6, -11.6], look: [3.4, 14.4, -7.6], fov: 62 },
  { v: 15.6, m: 'rel', pos: [-1.6, 2.3, 1.9], look: [0.4, -1.1, -1.6], fov: 64 },
  { v: 16.4, m: 'rel', pos: [-1.6, 2.3, 1.9], look: [0.4, -1.1, -1.6], fov: 64 },
  { v: 17.4, m: 'rel', pos: [-2.0, 0.9, 1.6], look: [1.8, -0.4, -2.2], fov: 64 },
  { v: 17.8, m: 'rel', pos: [-2.0, 0.9, 1.6], look: [1.8, -0.4, -2.2], fov: 64 },
];
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
function resolve(k, which, youP, out) {
  const a = k[which];
  out.set(a[0], a[1], a[2]);
  if (k.m === 'rel') out.add(youP);
  return out;
}
// youAt(v) gives your pelvis at any time (the keys' 'rel' points are resolved at the current time, so a rel key holds
// the camera to you while an abs key leaves it standing)
export function streetCam(v, youP) {
  let i = 0;
  while (i < KEYS.length - 2 && v >= KEYS[i + 1].v) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const s = smooth(a.v, b.v, v);
  const pos = resolve(a, 'pos', youP, new THREE.Vector3()).lerp(resolve(b, 'pos', youP, tmpA), s);
  const look = resolve(a, 'look', youP, new THREE.Vector3()).lerp(resolve(b, 'look', youP, tmpB), s);
  return { pos, look, fov: lerp(a.fov, b.fov, s) };
}
