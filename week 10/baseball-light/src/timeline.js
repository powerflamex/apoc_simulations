// "What if a baseball was pitched at you faster and faster?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// One viewpoint the whole video: you are the batter (lefty, bottom right), the camera is over your shoulder at home plate,
// the pitcher is down the middle, the packed bowl behind him. Six pitches, each about 10x faster (the last two 100x and 7x),
// each one slowed down so it can be seen; the white between pitches puts the stadium back (the crowd already reacting to the
// last one). After the 99%-of-light pitch the white clears onto frame 0 (the loop).
//
// The numbers (checked Dec 2, 2026; a baseball is 145 g, 7.4 cm across; the pitch is 17 m from the hand to you):
//   speed (mph)  m/s          time to reach you   energy (1/2 m v^2)        what it does
//   100          44.7         0.38 s              145 J                     a hit: a line drive into the stands
//   1,000        447          38 ms (Mach 1.3)    14.5 kJ (a .50 cal bullet) beats the sound of the throw (17 m / 343 m/s = 50 ms)
//   10,000       4,470        3.8 ms (Mach 13)    1.45 MJ (a hand grenade)  shock layer ~5,000 C: glows like a re-entering capsule
//   1,000,000    447 km/s     38 us               14.5 GJ = 3.5 t of TNT    stops in ~29 m of air (m / (rho A) = 0.145 / (1.2 x 0.0042)),
//                                                                          so a line blast along the lane; at the stands ~3-5 psi (Hopkinson scaling)
//   100,000,000  44,700 km/s  0.38 us (0.15 c)   145 TJ = 35 kt            all of it dumped in the first metres of air: a fireball ~350 m wide
//   99% of light 297,000 km/s 57 ns               79 PJ = 19 Mt             (gamma - 1) m c^2; the air has no time to move: a flash over the city
// What is drawn, not measured: windows break by the shock reaching them (0.1-0.5 psi), the stands tear where 3-5 psi arrives,
// the grass at 10,000 mph burns from glowing flakes the ball sheds (its own heat is too short to light turf).
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.9;                 // the end's white clears onto frame 0 over the last LOOP seconds
export const MPH = 0.44704;              // m/s per mph
export const C_MPH = 670616629;          // light, in mph
export const LANE = 17.0;                // hand to you (m)

// t0: the scene switches to this pitch (inside the white); rel: release; hit: the ball reaches the bat (or the blast starts)
export const STOPS = [
  { key: 'p100', mph: 100, label: '100 MPH', unit: 's', t0: -LOOP, rel: -1.00, hit: 0.95 },
  { key: 'p1k', mph: 1000, label: '1,000 MPH', unit: 'ms', t0: 3.00, rel: 3.45, hit: 4.15 },
  { key: 'p10k', mph: 1e4, label: '10,000 MPH', unit: 'ms', t0: 9.00, rel: 9.40, hit: 9.80 },
  { key: 'p1m', mph: 1e6, label: '1,000,000 MPH', unit: 'us', t0: 17.00, rel: 17.40, hit: 17.52 },
  { key: 'p100m', mph: 1e8, label: '100,000,000 MPH', unit: 'ns', t0: 26.00, rel: 26.40, hit: 26.52 },
  { key: 'c99', mph: 0.99 * C_MPH, label: '99% LIGHT SPEED', unit: 'ns', t0: 35.50, rel: 35.95, hit: 36.07 },
];
STOPS.forEach((s, i) => { s.i = i; s.v = s.mph * MPH; s.T = LANE / s.v; });
export const S = Object.fromEntries(STOPS.map((s) => [s.key, s]));
export const T_SWITCH = 45.5;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
const WHITE_UP = 0.1, WHITE_DOWN = 0.18;          // (the white between stops: under 0.3 s)

// the ball's path (world metres; the plate is the origin, you stand at x = +0.95, the pitcher is at -z)
export const BALL = { x0: -0.14, y0: 1.86, z0: -LANE, x1: 0.05, y1: 0.98, z1: 0 };
// the story beats the world reads (video time)
export const EV = {
  swing: 0.34,                 // stop 1: the swing starts (contact at hit)
  s1Land: 2.62,                // the ball reaches the stands
  s2Snap: S.p1k.hit,
  s3Pass: S.p10k.hit,
  s3Glass: S.p10k.hit + 0.55,
  s4Blast: S.p1m.hit,
  s5Fire: S.p100m.rel,
  s6Flash: S.c99.rel + 0.2,
};

export function stopAt(v) {
  let i = 0;
  while (i + 1 < STOPS.length && v >= STOPS[i + 1].t0) i++;
  return i;
}
// how far along the lane the ball is (0 at the hand, 1 at you), at video time v
export function ballS(st, v) { return clamp((v - st.rel) / (st.hit - st.rel), 0, 1.7) * 0.982; }

// ---- the text ----
function group(n) { return Math.round(n).toLocaleString('en-US'); }
export function speedText(v) {
  const i = stopAt(v), st = STOPS[i];
  if (i === 0) return st.label;
  const u = clamp((v - st.t0 - 0.05) / 0.6);
  if (u >= 1) return st.label;
  const e = 1 - Math.pow(1 - u, 2.2);
  const val = Math.exp(lerp(Math.log(STOPS[i - 1].mph), Math.log(st.mph), e));
  return `${group(val)} MPH`;
}
// the line under the counter: the real time left before the ball reaches you
export function timeText(v) {
  const i = stopAt(v), st = STOPS[i];
  const left = Math.max(0, 1 - Math.min(1, (v - st.rel) / (st.hit - st.rel))) * st.T;
  if (st.unit === 's') return `TIME TO REACH YOU  ${left.toFixed(2)} s`;
  if (st.unit === 'ms') return `TIME TO REACH YOU  ${(left * 1e3).toFixed(left * 1e3 >= 10 ? 1 : 2)} ms`;
  if (st.unit === 'us') return `TIME TO REACH YOU  ${(left * 1e6).toFixed(1)} µs`;
  return `TIME TO REACH YOU  ${Math.round(left * 1e9)} ns`;
}
// the gold popup: a phrase, no number
const POPS = [
  [5.20, 6.50, 'SONIC BOOM'], [10.30, 11.55, 'A METEOR'], [18.00, 19.25, 'NOT A BALL'], [27.00, 28.25, 'A FIREBALL'], [37.00, 38.25, 'ONE FLASH'],
];
// one caption per stop with one hard number (stop 1 has none: the title is up)
const CAPS = [
  [6.60, 8.55, 'Mach 1.3. You’re hit before you hear it.'],
  [11.65, 14.60, 'Mach 13. It burns like a meteor.'],
  [19.35, 22.60, '3.5 tons of TNT go off at the plate.'],
  [28.40, 32.20, '35 kilotons. More than two Hiroshimas.'],
  [38.40, 41.90, '19 megatons. The air can’t get out of the way.'],
];
export function popupAt(v) {
  for (const [a, b, text] of POPS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.16, v) * (1 - smooth(b - 0.2, b, v)), rise: (1 - smooth(a, a + 0.22, v)) * 22 };
  return null;
}
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.25, v) * (1 - smooth(b - 0.3, b, v)), rise: (1 - smooth(a, a + 0.25, v)) * 12 };
  return null;
}
// the white between pitches (and at the end: main.js clears it over the loop's tail)
const END_WHITE = [44.3, 45.1];            // the last picture fills the frame, then the white (the cut sits inside it)
export function whiteAt(v) {
  let w = 0;
  for (let i = 1; i < STOPS.length; i++) {
    const t = STOPS[i].t0;
    w = Math.max(w, smooth(t - WHITE_UP, t - 0.02, v) * (1 - smooth(t + 0.04, t + WHITE_DOWN, v)));
  }
  w = Math.max(w, smooth(END_WHITE[0], END_WHITE[1], v));
  return w;
}
export const WHITE_CLEAR = (tail) => 1 - smooth(0.04, 0.4, tail);

export function state(v) {
  const s = { v };
  const i = stopAt(v), st = STOPS[i];
  s.i = i; s.stop = st; s.key = st.key;
  s.dt = v - st.t0;                 // seconds since this pitch's switch
  s.tr = v - st.rel;                // seconds since release
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.75, 5.25, v);
  s.ballS = ballS(st, v);
  return s;
}
export { lerp };
