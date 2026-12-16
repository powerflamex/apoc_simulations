// You, seen from behind in the lower middle of the frame, 6.6 m ahead of the camera, facing down the avenue: what you do at each
// stop (hunched under your arms in the hail, leaning into the wind with a hand over your eyes, staggering and dropping to a crouch,
// a sleeve over your mouth, bracing as the wave comes, a hand shielding your eyes from the rock). Poses are IK targets in the world.
import * as THREE from 'three';
import { YOU } from './layout.js';
import { groundY } from './layout.js';
import { BOLTS } from './timeline.js';
import { smooth, clamp, wobble, lerp } from './util.js';

const hold = (v) => new THREE.Vector3(...v);
export function poseYou(you, s, sh) {
  const { k, lv } = s;
  const gy = groundY(YOU.z);
  const hz = s.hz || {};
  let x = YOU.x, z = YOU.z, y = gy, yaw = Math.PI, rz = 0;
  const q = { head: [0, 0], lean: 0, sink: 0, armsOut: 0, curl: 0.5 };
  const H = (dx, dy, dz) => hold([x + dx, y + dy, z + dz]);     // a point near your head, in the world (x right, z toward the camera)
  const flinch = (t0, len = 0.45) => { const t = lv - t0; return t > 0 && t < len ? Math.exp(-t / 0.16) : 0; };
  if (k === 0) {
    let f = 0; for (const b of BOLTS) f = Math.max(f, flinch(b.t));
    q.sink = 0.26 + 0.1 * f + 0.02 * Math.sin(lv * 9); q.lean = 0.3 + 0.12 * f; q.head = [0.45 + 0.2 * f, 0];
    q.holdR = H(0.11, 1.88, 0.02); q.holdL = H(-0.11, 1.88, 0.02);
    q.poleR = H(0.6, 1.5, 0.3); q.poleL = H(-0.6, 1.5, 0.3); q.curlR = q.curlL = 0.9;
    x += 0.01 * Math.sin(lv * 25);
  } else if (k === 1) {
    const w = smooth(0, 3, lv), c = smooth(4.5, 6, lv);
    q.lean = 0.16 + 0.1 * w + 0.14 * c; q.sink = 0.08 + 0.12 * w + 0.16 * c; q.head = [0.18 * w, 0.18 * Math.sin(lv * 0.9)];
    q.holdL = H(-0.07, lerp(1.62, 1.8, c), lerp(-0.2, -0.05, c));
    q.holdR = c > 0.05 ? H(0.1, lerp(1.4, 1.85, c), lerp(-0.1, -0.03, c)) : H(0.28, 1.22, -0.3);
    q.poleL = H(-0.55, 1.4, 0.3); q.poleR = H(0.6, 1.3, 0.2); q.curlL = 0.9; q.curlR = 0.4;
    x += (0.01 + 0.012 * w) * Math.sin(lv * 17); rz = 0.02 * w * Math.sin(lv * 11);
  } else if (k === 2) {
    const sh_ = hz.shake || 0, down = smooth(3.0, 3.8, lv);
    x += 0.14 * sh_ * Math.sin(lv * 15.0); z += 0.1 * sh_ * Math.sin(lv * 12.0 + 1);
    q.sink = 0.1 + 0.08 * sh_ + 0.18 * down; q.lean = 0.12 * sh_ + 0.28 * down; q.armsOut = 0.55 * (1 - down) * sh_;
    q.head = [0.05 + 0.3 * down, 0.2 * Math.sin(lv * 3)];
    if (down > 0.02) { q.holdR = H(0.1, lerp(1.1, 1.84, down), 0.02); q.holdL = H(-0.1, lerp(1.1, 1.84, down), 0.02); q.poleR = H(0.55, 1.4, 0.3); q.poleL = H(-0.55, 1.4, 0.3); q.curlR = q.curlL = 0.9; }
    rz = 0.05 * sh_ * Math.sin(lv * 13);
  } else if (k === 3) {
    let f = 0; for (const t of (hz.bombTimes || [])) f = Math.max(f, flinch(t, 0.5));
    const c = smooth(5.3, 6.2, lv);
    q.lean = 0.22 + 0.12 * f + 0.1 * c; q.sink = 0.12 + 0.1 * f + 0.16 * c; q.head = [0.3 + 0.2 * c, 0];
    q.holdR = H(0.07, 1.57, lerp(-0.2, -0.05, c)); q.poleR = H(0.55, 1.2, 0.2);
    q.holdL = c > 0.05 ? H(-0.1, lerp(1.2, 1.85, c), 0.0) : H(-0.28, 1.15, -0.1); q.poleL = H(-0.55, 1.3, 0.3);
    q.curlR = q.curlL = 0.8;
  } else if (k === 4) {
    const look = smooth(0.4, 3.0, lv), brace = smooth(6.0, 7.2, lv);
    // as the crowd turns and runs (0:35) you back away: three steps back toward the camera, still facing the wave
    {
      const ST = 3.75, SD = 0.45, SL = 0.4, n = clamp((lv - ST) / SD, 0, 3), i = Math.min(Math.floor(n), 2), f = n >= 3 ? 1 : n - Math.floor(n);
      z += SL * (Math.min(Math.floor(n), 3) + (n >= 3 ? 0 : smooth(0.15, 0.85, f)));
      const lf = n >= 3 ? 0 : Math.sin(Math.PI * f) * 0.12;
      q.lift = i % 2 ? [lf, 0] : [0, lf];
      q.head = [0, 0];
    }
    q.head = [-0.4 * look + 0.5 * brace, 0.1 * Math.sin(lv * 0.8) * (1 - brace) + 0.25 * smooth(3.6, 4.2, lv) * (1 - brace) * Math.sin(lv * 2.6)];
    q.lean = -0.04 * look + 0.1 * brace - 0.06 * smooth(3.7, 4.0, lv) * (1 - brace); q.sink = 0.02 + 0.15 * brace;
    q.armsOut = 0.12 * look * (1 - brace);
    if (brace > 0.02) { q.holdR = H(0.1, lerp(1.1, 1.7, brace), lerp(-0.1, -0.25, brace)); q.holdL = H(-0.1, lerp(1.1, 1.7, brace), lerp(-0.1, -0.25, brace)); q.poleR = H(0.55, 1.3, 0.2); q.poleL = H(-0.55, 1.3, 0.2); q.curlR = q.curlL = 0.9; }
    x += 0.012 * Math.sin(lv * 13) * brace;
  } else {
    const look = smooth(0.2, 1.4, lv), sh_ = smooth(2.8, 3.5, lv), dn = smooth(4.6, 5.4, lv);
    q.head = [-0.5 * look * (1 - sh_) + 0.15 * sh_ + 0.4 * dn, 0];
    q.lean = -0.05 * look * (1 - sh_) + 0.12 * sh_ + 0.2 * dn; q.sink = 0.05 * sh_ + 0.24 * dn;
    q.holdR = sh_ > 0.02 ? H(0.08, lerp(1.7, 1.78, dn), lerp(-0.2, -0.04, dn)) : H(0.2, lerp(1.2, 1.74, look), lerp(0, -0.12, look));
    q.poleR = H(0.55, 1.4, 0.2);
    if (sh_ > 0.02) { q.holdL = H(-0.1, lerp(1.62, 1.84, dn), lerp(-0.22, -0.03, dn)); q.poleL = H(-0.55, 1.4, 0.2); }
    q.curlR = q.curlL = 0.8;
    x += 0.01 * Math.sin(lv * 15) * dn;
  }
  you.root.position.set(x, y, z);
  you.root.rotation.set(0, yaw, rz);
  you.root.updateMatrixWorld(true);
  you.pose(q);
}
