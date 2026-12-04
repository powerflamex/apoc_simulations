// You, seen from behind in the lower middle of the frame, 6.6 m ahead of the camera, facing down the avenue at Mars. A new
// pose at every beat (each blended in over ~0.4 s): pointing up at it; looking down at the bay as it empties; thrown off
// balance by the jolt, then hands over your head as the glass comes down; a step back, looking round; crouched as the tower's
// top falls; up again, staring at the streaks; flinching from the hit at the quay; hands on your head; down at the near hits;
// looking up at the whole sky of Mars; an arm over your eyes at the flash; then you turn your back on the fire (your face to
// the camera), crouched, arms over your head. Poses are IK targets in the world.
import * as THREE from 'three';
import { YOU, groundY } from './layout.js';
import { B } from './timeline.js';
import { smooth, clamp, lerp } from './util.js';

const V = (a, b, k) => a.clone().lerp(b, k);
export function poseYou(you, s, sh) {
  const v = s.v;
  const gy = groundY(YOU.z);
  const hz = s.hz || {};
  let x = YOU.x, z = YOU.z, y = gy, yaw = Math.PI, rz = 0;
  // the turn at the end (your back to the fire)
  const turn = smooth(B.heat + 0.3, B.heat + 1.3, v);
  yaw = Math.PI - Math.PI * 0.94 * turn;
  const R = [-Math.cos(yaw), 0, Math.sin(yaw)], F = [Math.sin(yaw), 0, Math.cos(yaw)];
  const HL = (r, up, f) => new THREE.Vector3(x + r * R[0] + f * F[0], y + up, z + r * R[2] + f * F[2]);
  const q = { head: [0, 0], lean: 0, sink: 0, armsOut: 0, curl: 0.5 };
  // the hands' resting places, and every pose as a blend toward its own targets
  let hR = HL(0.27, 0.95, 0.06), hL = HL(-0.27, 0.95, 0.06), head = [0, 0], lean = 0.02, sink = 0, armsOut = 0;
  const go = (k, pr, pl, hd, ln, sk, ao = 0) => {
    if (k <= 0) return;
    if (pr) hR = V(hR, pr, k); if (pl) hL = V(hL, pl, k);
    head = [lerp(head[0], hd[0], k), lerp(head[1], hd[1], k)]; lean = lerp(lean, ln, k); sink = lerp(sink, sk, k); armsOut = lerp(armsOut, ao, k);
  };
  const ph = (a, b, len = 0.4) => smooth(a, a + len, v) * (1 - smooth(b, b + len, v));
  // 0:00 pointing up at it
  go(ph(-1, 3.0), HL(0.24, 1.75, 0.55), null, [-0.38, 0.05], -0.04, 0);
  // 0:03 looking down at the bay
  go(ph(3.0, 6.0), HL(0.2, 1.3, 0.45), null, [0.12, -0.1], 0.02, 0.02);
  // 0:06 the jolt: arms out for balance, then hands over the head
  { const k = ph(6.0, 9.0, 0.25); go(k, HL(0.55, 1.25, 0.1), HL(-0.55, 1.25, 0.1), [0.1, 0.1], 0.05, 0.1, 0.5);
    go(ph(6.9, 9.0), HL(0.1, 1.85, 0.03), HL(-0.1, 1.85, 0.03), [0.35, 0], 0.22, 0.16); }
  // 0:09 a step back, looking round
  go(ph(9.0, 12.0), null, null, [0.0, 0.45 * Math.sin((v - 9) * 1.4)], 0.0, 0.02);
  if (v > 9) z += 0.45 * smooth(9.0, 9.8, v);
  // 0:12 crouched, arms over the head
  go(ph(12.1, 15.0), HL(0.1, 1.78, 0.05), HL(-0.1, 1.78, 0.05), [0.45, 0], 0.32, 0.3);
  // 0:15 up again, staring at the streaks, pointing
  go(ph(15.0, 18.0, 0.5), HL(0.2, 1.9, 0.4), null, [-0.48, 0.1], -0.06, 0);
  // 0:18 flinch from the hit at the quay
  go(ph(18.05, 21.0, 0.25), HL(0.08, 1.7, -0.05), HL(-0.25, 1.45, 0.25), [0.3, 0.4], 0.18, 0.18);
  // 0:21 hands on the head, staring up
  go(ph(21.0, 24.0, 0.5), HL(0.13, 1.83, 0.02), HL(-0.13, 1.83, 0.02), [-0.5, 0], -0.05, 0);
  // 0:24 down: the near hits
  go(ph(24.0, 29.0, 0.25), HL(0.1, 1.72, 0.08), HL(-0.1, 1.72, 0.08), [0.5, 0.2], 0.3, 0.38);
  // 0:29 looking up at the whole sky
  go(ph(29.0, 30.5, 0.5), HL(0.3, 1.1, 0.25), HL(-0.3, 1.1, 0.25), [-0.55, 0], -0.06, 0.05, 0.15);
  // 0:30.5 the flash: an arm over the eyes
  // 0:32 lighter, pulled toward the sea: a hand out for balance, staring up
  go(ph(32.0, B.heat + 0.3, 0.4), HL(0.5, 1.2, 0.3), HL(-0.45, 1.05, 0.1), [-0.5, 0.15], -0.06, 0.04, 0.3);
  // the heat: your back to it, crouched, arms over your head
  go(smooth(B.heat + 0.3, B.heat + 1.4, v), HL(0.1, 1.74, 0.1), HL(-0.1, 1.74, 0.1), [0.45, 0], 0.3, 0.36);
  // the shaking
  const sh0 = hz.shake || 0;
  x += 0.08 * sh0 * Math.sin(v * 15.0); rz = 0.04 * sh0 * Math.sin(v * 13);
  // knocked by the near hit at 0:27
  { const t = v - 27.0; if (t > 0 && t < 1.2) { const k = Math.exp(-t / 0.3); sink = Math.min(0.45, sink + 0.12 * k); lean += 0.12 * k; } }
  q.head = head; q.lean = lean; q.sink = sink; q.armsOut = armsOut;
  q.holdR = hR; q.holdL = hL; q.poleR = HL(0.6, 1.3, -0.2); q.poleL = HL(-0.6, 1.3, -0.2); q.curlR = q.curlL = 0.8;
  you.root.position.set(x, y, z);
  you.root.rotation.set(0, yaw, rz);
  you.root.updateMatrixWorld(true);
  you.pose(q);
}
