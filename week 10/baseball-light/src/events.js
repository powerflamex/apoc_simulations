// What the pitches do, as functions of video time: the radii every module reads (people, shaders, effects), so one clock
// drives the picture. All distances are metres from the named centre; all times are video seconds.
import { S, BALL, ballS } from './timeline.js';
import { keys, clamp, smooth, lerp } from './util.js';
import { MOUND_Z } from './layout.js';

export const MOUND = [0, 1.9, MOUND_Z];                  // the pitcher's hand (fireball / flash centre)

// stop 5 (1,000,000 mph): the shock wall from the plate, a slowed-down 3.5 t blast: reaches the lower stands ~1.9 s after
export function blastR(v) {
  const t = v - S.p1m.hit;
  if (t < 0) return 0;
  return 175 * (1 - Math.exp(-t / 2.1)) + 0.5;
}
// time (after the hit) the stop-5 wall reaches radius R
export const tOfR = (R) => -2.1 * Math.log(Math.max(1e-4, 1 - (R - 0.5) / 175));
// stop 6 (10,000,000 mph): the bigger blast (350 t): out to the back of the bowl in ~1.2 s
export function blast6R(v) {
  const t = v - S.p10m.hit;
  if (t < 0) return 0;
  return 300 * (1 - Math.exp(-t / 0.9)) + 0.5;
}
export const tOfR6 = (R) => -0.9 * Math.log(Math.max(1e-4, 1 - (R - 0.5) / 300));
// stop 6: how far the stands have come down (0 standing .. 1 down) for a point at distance r from the plate
export function collapseAt(v, r, j = 0) {
  const t = v - S.p10m.hit - tOfR6(Math.max(r - 8, 0)) - j * 0.25;
  return smooth(0, 1.5, t);
}
// stop 7 (100,000,000 mph): the pitch is a fireball: it leaves his hand, swells as it comes down the lane (centre follows the pitch), is the
// size of the picture when it reaches you (the hit), and then engulfs the stadium
export function fireR(v) {
  const t = v - S.p100m.rel;
  if (t < 0) return 0;
  return keys([[0, 0.25], [0.5, 0.8], [1.2, 1.5], [1.9, 2.4], [2.5, 4.0], [3.0, 9], [3.5, 22], [4.0, 42], [4.6, 80], [5.4, 140], [6.4, 205], [8, 245]], t);
}
// where the fireball is centred: at his hand, then riding the pitch to the plate (and staying there)
export function fireC(v, out) {
  const t = v - S.p100m.rel, u = clamp(t / S.p100m.A);
  out.x = 0; out.z = lerp(MOUND_Z, -0.6, u); out.y = Math.max(lerp(MOUND[1], 1.2, u), fireR(v) * 0.3);
  return out;
}
// how hot the fireball still is (1 -> 0.2: it cools into a charred, glowing ruin)
export function fireK(v) {
  const t = v - S.p100m.rel;
  return 1 - 0.8 * smooth(4.6, 8.5, t);
}
// stop 8: the flash front, centred on the mound, eating the field toward you (reaches the lens at the hit)
export function flashR(v) {
  const t = v - S.c99.rel;
  if (t < 0) return 0;
  const u = clamp(t / S.c99.A);
  return 0.3 + 23.5 * Math.pow(u, 1.25) + (t > S.c99.A ? (t - S.c99.A) * 60 : 0);
}
// stop 8: how far the flash has washed the whole stadium (0..1); the far stands go first, then the field
export function flashWash(v) {
  const t = v - S.c99.rel;
  return clamp((t / S.c99.A - 0.6) / 0.4);
}
// stop 4: the strip the bolt burns along the lane (0 at the mound .. 1 at the plate)
export function laneBurn(v, st) {
  return clamp((v - st.rel) / (st.hit - st.rel), 0, 1);
}
// the pitch's position in the lane (world), and how far along it is
export function ballPos(st, v, out) {
  const s = ballS(st, v);
  out.x = lerp(BALL.x0, BALL.x1, s); out.y = lerp(BALL.y0, BALL.y1, s); out.z = lerp(BALL.z0, BALL.z1, s);
  return s;
}
// the first pitch after contact: the ball flies out toward the stands (a line drive: a rising arc into the upper deck)
export const S1_FLIGHT = { t0: S.p100.hit, t1: S.p100.hit + 1.9, from: [0.02, 1.0, -0.3], to: [-6, 24, -118] };
export function s1BallPos(v, out) {
  const u = clamp((v - S1_FLIGHT.t0) / (S1_FLIGHT.t1 - S1_FLIGHT.t0));
  const e = 1 - Math.pow(1 - u, 1.6);                                     // fast out of the bat, a little slower at the top
  out.x = lerp(S1_FLIGHT.from[0], S1_FLIGHT.to[0], e); out.z = lerp(S1_FLIGHT.from[2], S1_FLIGHT.to[2], e);
  out.y = lerp(S1_FLIGHT.from[1], S1_FLIGHT.to[1], e) + 18 * Math.sin(Math.PI * u) * (1 - 0.35 * u);
  return u;
}
export const S1_LAND = S1_FLIGHT.t1;
