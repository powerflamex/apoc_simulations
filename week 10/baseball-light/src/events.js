// What the pitches do, as functions of video time: the radii every module reads (people, shaders, effects), so one clock
// drives the picture. All distances are metres from the named centre; all times are video seconds.
import { S, EV, BALL, ballS } from './timeline.js';
import { keys, clamp, smooth, lerp } from './util.js';
import { MOUND_Z } from './layout.js';

export const MOUND = [0, 1.9, MOUND_Z];                  // the pitcher's hand (fireball / flash centre)

// stop 4: the shock wall from the plate. 85 m/s at first (a slowed-down 3.5 t blast), reaching the lower stands ~1.9 s after
export function blastR(v) {
  const t = v - S.p1m.hit;
  if (t < 0) return 0;
  return 175 * (1 - Math.exp(-t / 2.1)) + 0.5;
}
// stop 5: the fireball at the mound (radius)
export function fireR(v) {
  const t = v - S.p100m.rel;
  if (t < 0) return 0;
  return keys([[0, 0.25], [0.3, 2], [0.8, 5], [1.5, 9], [2.4, 14], [3.0, 19], [3.6, 34], [4.4, 70], [5.2, 118], [6.0, 160], [7.0, 200], [9.5, 245]], t);
}
// how hot the fireball still is (1 -> 0.2: it cools into a charred, glowing ruin)
export function fireK(v) {
  const t = v - S.p100m.rel;
  return 1 - 0.8 * smooth(5.0, 9.4, t);
}
// stop 6: the flash front at the mound
export function flashR(v) {
  const t = v - EV.s6Flash;
  if (t < 0) return 0;
  return keys([[0, 0.3], [1.0, 1.2], [2.2, 4], [3.6, 10], [4.6, 18], [5.6, 40], [6.6, 80], [7.4, 120], [8.0, 165], [8.5, 330], [8.9, 900]], t);
}
// stop 6: how hard the flash lights everything outside it
export function flashI(v) {
  const t = v - EV.s6Flash;
  return smooth(0.3, 3.0, t) * 0.9;
}
// stop 3: the glowing strip along the lane (0 at the mound .. 1 at the plate), following the ball's burn
export function laneBurn(v) {
  const t = v - S.p10k.rel;
  return clamp(t / (S.p10k.hit - S.p10k.rel) * 1.0, 0, 1);
}
// the pitch's position in the lane (world), and whether it is drawn as a ball
export function ballPos(st, v, out) {
  const s = ballS(st, v);
  out.x = lerp(BALL.x0, BALL.x1, s); out.y = lerp(BALL.y0, BALL.y1, s) - 0.0; out.z = lerp(BALL.z0, BALL.z1, s);
  return s;
}
// the first pitch after contact: the ball flies out toward the stands (a slowed line drive: a rising arc into the upper deck)
export const S1_FLIGHT = { t0: S.p100.hit, t1: EV.s1Land, from: [0.02, 1.0, -0.3], to: [-6, 24, -118] };
export function s1BallPos(v, out) {
  const u = clamp((v - S1_FLIGHT.t0) / (S1_FLIGHT.t1 - S1_FLIGHT.t0));
  const e = 1 - Math.pow(1 - u, 1.6);                                     // fast out of the bat, a little slower at the top
  out.x = lerp(S1_FLIGHT.from[0], S1_FLIGHT.to[0], e); out.z = lerp(S1_FLIGHT.from[2], S1_FLIGHT.to[2], e);
  out.y = lerp(S1_FLIGHT.from[1], S1_FLIGHT.to[1], e) + 14 * Math.sin(Math.PI * Math.min(u * 1.1, 1)) * 0.0 + 18 * Math.sin(Math.PI * u) * (1 - 0.35 * u);
  return u;
}
