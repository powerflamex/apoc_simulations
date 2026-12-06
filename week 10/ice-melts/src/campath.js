// Where the camera is (pure data). One spot the whole video: behind you and your neighbours at the rail. It starts high
// (the roof of the stair head behind you, looking down the avenue) and comes down and in as the sea comes up, so the water
// line on the numbered tower always sits above your heads; at the end it is at eye level behind you, looking up at the bow.
import { CAM0 } from './layout.js';
import { Y_T, T_HIT } from './timeline.js';

const DEG = Math.PI / 180;
// [t, height over the terrace, z, pitch deg, yaw deg (left +), fov]
const K = [
  [0, 4.6, 7.6, -12.0, 2.0, 58],
  [6, 4.55, 7.6, -12.2, 2.0, 58],
  [14, 4.3, 7.4, -11.0, 2.0, 58],
  [22, 3.9, 7.1, -9.3, 2.0, 58],
  [30, 3.35, 6.9, -7.2, 2.0, 58.5],
  [37, 2.8, 6.8, -4.8, 1.8, 60],
  [42.5, 2.3, 6.9, -1.6, 1.2, 62],
  [44.5, 2.15, 7.0, 1.6, 0.4, 63.5],
  [T_HIT + 0.2, 2.1, 7.1, 5.0, 0.0, 65],
];
// Catmull-Rom through the keys (uniform in the key index, eased inside each span by the neighbours): no stop-go
function cr(col, v) {
  if (v <= K[0][0]) return K[0][col];
  const n = K.length;
  if (v >= K[n - 1][0]) return K[n - 1][col];
  let i = 0;
  while (v > K[i + 1][0]) i++;
  const t0 = K[i][0], t1 = K[i + 1][0], u = (v - t0) / (t1 - t0);
  const p0 = K[Math.max(i - 1, 0)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(i + 2, n - 1)];
  // tangents in value per second (finite differences), Hermite on the span
  const m1 = (p2[col] - p0[col]) / Math.max(p2[0] - p0[0], 1e-6), m2 = (p3[col] - p1[col]) / Math.max(p3[0] - p1[0], 1e-6);
  const h = t1 - t0, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1[col] + (u3 - 2 * u2 + u) * h * m1 + (-2 * u3 + 3 * u2) * p2[col] + (u3 - u2) * h * m2;
}
export function camAt(v) {
  return { x: CAM0.x, y: Y_T + cr(1, v), z: cr(2, v), pitch: cr(3, v) * DEG, yaw: cr(4, v) * DEG, fov: cr(5, v) };
}
