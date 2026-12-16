// What the pitches do, as functions of video time: the radii every module reads (people, shaders, effects), so one clock
// drives the picture. All distances are metres from the named centre; all times are video seconds.
import { S, BALL, ballS, laneF } from './timeline.js';
import { keys, clamp, smooth, lerp } from './util.js';
import { MOUND_Z } from './layout.js';

export const MOUND = [0, 1.9, MOUND_Z];                  // the pitcher's hand (fireball / flash centre)

// stop 5 (1,000,000 mph): the shock wall from the plate, a 3.5 t blast: reaches the lower stands ~0.3 s after, the back of the bowl in ~2 s
const TAU5 = 1.5;
export function blastR(v) {
  const t = v - S.p1m.hit;
  if (t < 0) return 0;
  return 175 * (1 - Math.exp(-t / TAU5)) + 0.5;
}
// time (after the hit) the stop-5 wall reaches radius R
export const tOfR = (R) => -TAU5 * Math.log(Math.max(1e-4, 1 - (R - 0.5) / 175));
// stop 6 (10,000,000 mph): the bigger blast (350 t): out to the back of the bowl in ~1.2 s
export function blast6R(v) {
  const t = v - S.p10m.hit;
  if (t < 0) return 0;
  return 300 * (1 - Math.exp(-t / 0.9)) + 0.5;
}
export const tOfR6 = (R) => -0.9 * Math.log(Math.max(1e-4, 1 - (R - 0.5) / 300));
// stop 6: how far the stands have come down (0 standing .. 1 down) for a point at distance r from the plate (the stands' own shader
// runs the same curve: it is given K6 x the seconds since the blast). The finale runs the same collapse K8 times faster.
export const K6 = 1.3, K8 = 2.6;
export function collapseAt(v, r, j = 0) {
  const t = (v - S.p10m.hit) * K6 - tOfR6(Math.max(r - 8, 0)) - j * 0.25;
  return smooth(0, 1.5, t);
}
export function collapse8At(v, r, j = 0) {
  const t = Math.max(0, v - S.c99.hit) * K8 - tOfR6(Math.max(r - 8, 0)) - j * 0.25;
  return smooth(0, 1.5, t);
}
// stop 7 (100,000,000 mph): the pitch is a fireball: a spark at his hand swells as it rides the pitch down the lane (the slow lead-in),
// is the size of the picture when it reaches you (the hit: the snap), and then engulfs the stadium (in about 2 s)
export function fireR(v) {
  const t = v - S.p100m.rel;
  if (t < 0) return 0;
  const th = S.p100m.hit - S.p100m.rel;
  return keys([[0, 0.25], [0.15, 0.5], [0.3, 1.0], [th - 0.0167, 1.8], [th, 3.0], [th + 0.15, 9], [th + 0.35, 22], [th + 0.55, 42], [th + 0.85, 80], [th + 1.2, 140], [th + 1.6, 205], [th + 2.15, 245]], t);
}
// where the fireball is centred: at his hand, then riding the pitch to the plate (and staying there)
export function fireC(v, out) {
  const u = laneF(S.p100m, v);
  out.x = 0; out.z = lerp(MOUND_Z, -0.6, u); out.y = Math.max(lerp(MOUND[1], 1.2, u), fireR(v) * 0.3);
  return out;
}
// how hot the fireball still is (1 -> 0.2: it cools into a charred, glowing ruin)
export function fireK(v) {
  const t = v - S.p100m.hit;
  return 1 - 0.8 * smooth(0.9, 2.1, t);
}
// stop 8: the flash front, centred on the mound: a hard-edged dome growing slowly (the lead-in), then the snap: it crosses the lens
// at the hit and runs on out over the stands
export function flashR(v) {
  const st = S.c99;
  if (v < st.rel) return 0;
  const f = laneF(st, v), a = st.a;
  const R = f <= a ? 0.3 + 11.75 * Math.pow(f / a, 1.6) : 12.05 + 11.75 * (f - a) / (1 - a);
  return R + (v > st.hit ? (v - st.hit) * 120 : 0);
}
// stop 8: how far the white-blue wash has swept the stadium (0..1; far things first): all of it inside the snap
export function flashWash(v) {
  const st = S.c99;
  return v <= st.tl ? 0 : clamp((v - st.tl) / (st.hit - st.tl));
}
// stop 4: the strip the bolt burns along the lane (0 at the mound .. 1 at the plate)
export function laneBurn(v, st) {
  return laneF(st, v);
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
