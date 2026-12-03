// "What if a baseball was pitched at you at the speed of light?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// One viewpoint the whole video: you are the batter (lefty, right of centre), the camera is behind you at home plate,
// the pitcher is down the middle, the packed bowl behind him. Eight pitches, each about 10x faster (the last one 7x).
//   Pitch 1 (100 mph) is shown at REAL speed (0.38 s from his hand to you): the baseline.
//   Every later pitch: the wind-up and release at normal speed, then the picture slows down so the pitch (or what it has
//   become) takes 2.5 s to cross from the mound to you, growing the whole way. A tag says how much it is slowed down, and the
//   line under the counter is the REAL time left. Then 2 s of aftermath, a white flash (<= 0.3 s) that puts the stadium back
//   (the crowd already reacting to the last pitch), and the next pitch. The finale (99% of light) is the white-blue front
//   leaving the mound and eating the field toward you; the white clears onto frame 0 (the loop).
//
// The numbers (checked Dec 3, 2026; a baseball is 145 g, 7.4 cm across; the pitch is 17 m from the hand to you):
//   speed (mph)    m/s          time to reach you   energy (1/2 m v^2)         what it does
//   100            44.7         0.38 s              145 J                      a hit: a line drive into the stands
//   1,000          447          38 ms (Mach 1.3)    14.5 kJ (a .50 cal bullet) beats the sound of the throw (17 m / 343 m/s = 50 ms)
//   10,000         4,470        3.8 ms (Mach 13)    1.45 MJ (a hand grenade)   shock layer ~5,000 C: glows like a re-entering capsule
//   100,000        44.7 km/s    0.38 ms (Mach 130)  145 MJ = 35 kg of TNT      faster than a meteor: it burns the air in a line along the lane
//   1,000,000      447 km/s     38 us               14.5 GJ = 3.5 t of TNT     stops in ~29 m of air (m / (rho A) = 0.145 / (1.2 x 0.0042)),
//                                                                              so a line blast along the lane; at the stands ~3-5 psi (Hopkinson scaling)
//   10,000,000     4,470 km/s   3.8 us              1.45 TJ = 350 t of TNT     the same line blast, 100x the energy: at the back of the bowl ~35 psi
//   100,000,000    44,700 km/s  0.38 us (0.15 c)    145 TJ = 35 kt             all of it dumped in the first metres of air: a fireball ~350 m wide
//   99% of light   297,000 km/s 57 ns               79 PJ = 19 Mt              (gamma - 1) m c^2; the air has no time to move: a flash over the city
// Slowed down: the 2.5 s (6.9 s for the last) the pitch takes on screen over the real time: 66x, 660x, 6,600x, 66,000x, 660,000x,
// 6.6 million x, 120 million x. The wind-up is NOT slowed; the picture slows at the release.
// What is drawn, not measured: windows break by the shock reaching them (0.1-0.5 psi), the stands tear where 3-5 psi arrives, the
// grass at 10,000 mph burns from glowing flakes the ball sheds (its own heat is too short to light turf), the pitcher is thrown down
// by the shock of his own release at Mach 13 and is gone in the flash at 100,000 mph and up.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.9;                 // the end's white clears onto frame 0 over the last LOOP seconds
export const MPH = 0.44704;              // m/s per mph
export const C_MPH = 670616629;          // light, in mph
export const LANE = 17.0;                // hand to you (m)
export const WINDUP = 0.9;               // t0 -> release (normal speed)
export const APPROACH = 2.5;             // release -> reaches you, on screen (the slowed-down part)

// t0: the scene switches to this pitch (inside the white); rel: release; hit: the pitch reaches you (the bat, the plate)
export const STOPS = [
  { key: 'p100', mph: 100, label: '100 MPH', t0: -LOOP, rel: 0.30, A: 0.38, dec: 2 },
  { key: 'p1k', mph: 1e3, label: '1,000 MPH', t0: 2.8, unit: 'ms', dec: 1 },
  { key: 'p10k', mph: 1e4, label: '10,000 MPH', t0: 8.3, unit: 'ms', dec: 2 },
  { key: 'p100k', mph: 1e5, label: '100,000 MPH', t0: 13.8, unit: 'us', dec: 0 },
  { key: 'p1m', mph: 1e6, label: '1,000,000 MPH', t0: 19.3, unit: 'us', dec: 1 },
  { key: 'p10m', mph: 1e7, label: '10,000,000 MPH', t0: 24.8, unit: 'us', dec: 2 },
  { key: 'p100m', mph: 1e8, label: '100,000,000 MPH', t0: 30.3, unit: 'ns', dec: 0 },
  { key: 'c99', mph: 0.99 * C_MPH, label: '99% LIGHT SPEED', t0: 35.8, unit: 'ns', dec: 1, A: 6.9 },
];
STOPS.forEach((s, i) => {
  s.i = i; s.v = s.mph * MPH; s.T = LANE / s.v;
  if (i > 0) { s.rel = s.t0 + WINDUP; s.A = s.A ?? APPROACH; }
  s.unit = s.unit ?? 's';
  s.hit = s.rel + s.A;
  s.slow = i === 0 ? 1 : s.A / s.T;                 // how much the picture is slowed down during the approach
});
export const S = Object.fromEntries(STOPS.map((s) => [s.key, s]));
export const T_SWITCH = STOPS[7].hit + 0.6;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
const WHITE_UP = 0.1, WHITE_DOWN = 0.18;          // (the white between stops: under 0.3 s)

// the pitch's path (world metres; the plate is the origin, you stand at x = +0.95, the pitcher is at -z)
export const BALL = { x0: -0.26, y0: 2.15, z0: -17.9, x1: 0.05, y1: 0.98, z1: 0 };

export function stopAt(v) {
  let i = 0;
  while (i + 1 < STOPS.length && v >= STOPS[i + 1].t0) i++;
  return i;
}
// how far along the lane the pitch is (0 at the hand, 1 at you), at video time v
export function ballS(st, v) { return clamp((v - st.rel) / (st.hit - st.rel), 0, 1.7) * 0.982; }

// ---- the text ----
const group = (n) => Math.round(n).toLocaleString('en-US');
export function speedText(v) {
  const i = stopAt(v), st = STOPS[i];
  if (i === 0) return st.label;
  const u = clamp((v - st.t0 - 0.05) / 0.6);
  if (u >= 1) return st.label;
  const e = 1 - Math.pow(1 - u, 2.2);
  const val = Math.exp(lerp(Math.log(STOPS[i - 1].mph), Math.log(st.mph), e));
  return `${group(val)} MPH`;
}
// the line under the counter: the real time left before the pitch reaches you (null once it reaches zero, or before the stop shows it)
const UNITS = { s: 1, ms: 1e3, us: 1e6, ns: 1e9 }, UNAME = { s: 's', ms: 'ms', us: 'µs', ns: 'ns' };
export function timeText(v) {
  const i = stopAt(v), st = STOPS[i];
  if (v >= st.hit - 1e-4) return null;                                // hidden once it reaches zero
  if (i > 0 && v < st.t0 + 0.3) return null;
  const left = (1 - clamp((v - st.rel) / (st.hit - st.rel))) * st.T;
  return `TIME TO REACH YOU  ${(left * UNITS[st.unit]).toFixed(st.dec)} ${UNAME[st.unit]}`;
}
// the tag: how much the picture is slowed (racing up from 1x at the release); stop 1 says REAL SPEED
function two(x) { return Number(x.toPrecision(2)); }
export function slowLabel(x) {
  if (x < 1e6) return `${group(two(x))}x`;
  const m = two(x / 1e6);
  return `${m >= 10 ? group(m) : m.toFixed(1)} MILLION x`;
}
export function slowInfo(v) {
  const i = stopAt(v), st = STOPS[i];
  if (i === 0) return { text: 'REAL SPEED', alpha: 1 - smooth(st.hit + 0.3, st.hit + 1.0, v), real: true };
  const a = smooth(st.rel - 0.05, st.rel + 0.1, v) * (1 - smooth(st.hit + 0.15, st.hit + 0.5, v));
  if (a <= 0.001) return null;
  const u = smooth(st.rel, st.rel + 0.5, v);
  const val = Math.exp(lerp(Math.log(2), Math.log(st.slow), u));
  return { text: `SLOWED ${slowLabel(val)}`, alpha: a, real: false };
}

// the gold popup (a phrase, no number) in the middle of the approach, and one caption with one hard number right after the hit
const TEXT = [
  null,
  { pop: 'SONIC BOOM', cap: 'Mach 1.3. You’re hit before you hear it.' },
  { pop: 'A METEOR', cap: 'Mach 13. It burns like a meteor.' },
  { pop: 'FIRE LINE', cap: '35 kg of TNT, in a line of fire.' },
  { pop: 'NOT A BALL', cap: '3.5 tons of TNT go off at the plate.' },
  { pop: 'A BOMB', cap: '350 tons of TNT. The stands come down.' },
  { pop: 'A FIREBALL', cap: '35 kilotons. More than two Hiroshimas.' },
  { pop: 'ONE FLASH', cap: '19 megatons. The air can’t get out of the way.' },
];
export const POPS = [], CAPS = [];
STOPS.forEach((st, i) => {
  if (!TEXT[i]) return;
  const p0 = i === 1 ? 5.05 : i === 7 ? st.rel + 1.0 : st.rel + 0.8;
  POPS.push([p0, p0 + 0.85, TEXT[i].pop]);
  const c0 = i === 7 ? st.rel + 2.7 : st.hit + 0.12, c1 = i === 7 ? T_SWITCH - 1.3 : Math.min(st.hit + 1.95, (STOPS[i + 1] ? STOPS[i + 1].t0 : 99) - 0.12);
  CAPS.push([c0, c1, TEXT[i].cap]);
});
export function popupAt(v) {
  for (const [a, b, text] of POPS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.14, v) * (1 - smooth(b - 0.18, b, v)), rise: (1 - smooth(a, a + 0.2, v)) * 22 };
  return null;
}
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.18, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.18, v)) * 12 };
  return null;
}
// the white between pitches (and at the end: main.js clears it over the loop's tail)
export const END_WHITE = [STOPS[7].hit - 0.5, STOPS[7].hit + 0.2];   // the front reaches the lens, then the white (the cut sits inside it)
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
export const TITLE_FADE = [4.4, 4.95];            // gone well before the 1,000 mph pitch reaches you

export function state(v) {
  const s = { v };
  const i = stopAt(v), st = STOPS[i];
  s.i = i; s.stop = st; s.key = st.key;
  s.dt = v - st.t0;                 // seconds since this pitch's switch
  s.tr = v - st.rel;                // seconds since release
  s.white = whiteAt(v);
  s.title = 1 - smooth(TITLE_FADE[0], TITLE_FADE[1], v);
  s.ballS = ballS(st, v);
  return s;
}
export { lerp };
