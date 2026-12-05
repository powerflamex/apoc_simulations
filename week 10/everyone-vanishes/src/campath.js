// Where the camera is (pure data: the traffic keeps cars clear of it). Frame 0 is the wide shot from behind your left
// shoulder (CAM0, a 64 degree lens). From 0:03 to 0:06 it moves in behind your left shoulder and the lens tightens 2.3x:
// you big in the lower right, the intersection in the middle, the avenue under the bridge at the top. From then on it
// follows you a little (it steps back when you back off), eases right to the bus, and widens a touch at the very end.
import { CAM0, EYE, YOU } from './layout.js';
import { youPathAt } from './youpath.js';
import { V_BUS, T_TD, T_HIT } from './timeline.js';

const DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, k) => a + (b - a) * k;
export const FOV0 = 64, FOV1 = 28;
export const ZOOM0 = 3.0, ZOOM1 = 6.0;
const OFF = { x: -0.4, z: 4.5, y: 2.2 };         // behind your left shoulder, tight

// you, followed smoothly (the camera eases after you; it never jerks with a step)
const DT = 1 / 60, T0 = -2, T1 = 47;
const FX_ = new Float32Array(Math.ceil((T1 - T0) / DT) + 2), FZ_ = new Float32Array(FX_.length);
{
  let x = youPathAt(T0).x, z = youPathAt(T0).z;
  for (let k = 0; k < FX_.length; k++) {
    const p = youPathAt(T0 + k * DT);
    x += (p.x - x) * (1 - Math.exp(-DT / 0.45));
    z += (p.z - z) * (1 - Math.exp(-DT / 0.7));
    FX_[k] = x; FZ_[k] = z;
  }
}
const samp = (a, v) => { const f = clamp((v - T0) / DT, 0, a.length - 1.001), k = Math.floor(f), u = f - k; return a[k] * (1 - u) + a[k + 1] * u; };
// the focal length (not the angle) is what eases: tan(fov/2) from FOV0 to FOV1
const tanOf = (f) => Math.tan(f * DEG / 2);
export function camAt(v) {
  const z1 = sm(ZOOM0, ZOOM1, v);
  // the tight position: behind you (you, followed smoothly)
  // (in the last second the camera stops following you: you run out past it, it stays on the jet's nose)
  const vf = Math.min(v, T_HIT - 1.3 + 0.4 * sm(T_HIT - 1.7, T_HIT - 0.9, v));
  const fx = samp(FX_, vf), fz = samp(FZ_, vf);
  const tight = { x: fx + OFF.x, y: OFF.y, z: fz + OFF.z };
  const x = lerp(CAM0.x, tight.x, z1), y = lerp(EYE, tight.y, z1), z = lerp(CAM0.z, tight.z, z1);
  let t = lerp(tanOf(FOV0), tanOf(FOV1), z1);
  // the end: a touch wider as the jet comes down the street, so its engines stay in the frame a little longer
  t *= 1 + 0.45 * sm(T_TD + 0.3, T_HIT - 0.2, v);
  const fov = 2 * Math.atan(t) / DEG;
  // aim: frame 0 looks up a little; tight it looks a little down (you to your knees, the bridge at the top)
  let pitch = lerp(4.0, -5.3, z1) * DEG, yaw = lerp(0.6, 0.0, z1) * DEG;
  // eases right toward the bus going into the cafe, then back
  yaw -= 3.6 * DEG * sm(V_BUS - 0.9, V_BUS - 0.1, v) * (1 - sm(V_BUS + 1.4, V_BUS + 2.6, v));
  // keep you in the frame: if a quick move (the jump) takes you past the right third, the camera turns after you
  if (z1 > 0) {
    const y = youPathAt(v), b = Math.atan2(y.x - x, -(y.z - z)) / DEG + yaw / DEG;
    const over = b - 4.2;
    if (over > 0) yaw -= over * 0.85 * DEG * z1 * (1 - sm(T_HIT - 1.7, T_HIT - 1.0, v));
  }
  // up a little while the train comes to its stop on the bridge (so it sits below the countdown, not behind it)
  pitch += 5.8 * DEG * sm(25.6, 26.6, v) * (1 - sm(28.6, 29.6, v));
  // and up with the jet in the last seconds (its tail and the bridge stay in)
  pitch += 3.0 * DEG * sm(T_TD - 1, T_HIT, v);
  return { x, y, z, yaw, pitch, fov };
}
