// "What if a baseball was pitched at you at the speed of light?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// One viewpoint the whole video: you are the batter (lefty, right of centre), the camera is behind you at home plate,
// the pitcher is down the middle, the packed bowl behind him. Eight pitches, each about 10x faster (the last one 7x).
//   Pitch 1 (100 mph) is shown at REAL speed (0.38 s from his hand to you = 23 frames): the baseline.
//   Pitches 2-7 get FASTER AND FASTER on screen: his wind-up and release at normal speed (the wind-up gets quicker and more
//   violent every pitch, 0.9 s down to 0.45 s), then a SHORT slow-motion lead-in while the pitch covers about the first two thirds
//   of the lane (1.6 s, 1.3, 1.0, 0.8, 0.6, 0.45 s: the SLOWED tag shows only here), then the picture SNAPS back to real speed:
//   the pitch crosses the rest in 1-2 frames as one long streak and hits, with a hard camera kick on the hit frame. The streak
//   behind it is longer and brighter every pitch. Then ~2 s of aftermath, a white flash (<= 0.3 s) that puts the stadium back
//   (the crowd already reacting to the last pitch), and the next pitch. Every stop is shorter than the one before.
//   The finale (99% of light) is the white-blue front leaving the mound (1.5 s of slow lead-in), the snap (it sweeps the whole
//   picture in 2 frames), about 0.8 s of the stadium visibly breaking, then the white, which clears onto frame 0 (the loop).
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
// Slowed down (the lead-in only): the seconds on screen over the real time the same stretch of lane takes:
//   L / (a x T) = 60x, 500x, 4,000x, 33,000x, 250,000x, 2 million x, 53 million x. The wind-up is NOT slowed.
// What is drawn, not measured: windows break by the shock reaching them (0.1-0.5 psi), the stands tear where 3-5 psi arrives, the
// grass at 10,000 mph burns from glowing flakes the ball sheds (its own heat is too short to light turf), the pitcher is thrown down
// by the shock of his own release at Mach 13 and is gone in the flash at 100,000 mph and up.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.9;                 // the end's white clears onto frame 0 over the last LOOP seconds
export const MPH = 0.44704;              // m/s per mph
export const C_MPH = 670616629;          // light, in mph
export const LANE = 17.0;                // hand to you (m)
const F = (x) => Math.round(x * 60) / 60;   // snap a time to the 60 fps frame grid (the hit frame is a real frame)

// per pitch: W the wind-up (normal speed), L the slow lead-in, n the frames the snap takes, a the share of the lane covered in the
// lead-in, aft the aftermath (hit -> next pitch). Every stop is shorter than the one before: wind-up, lead-in and aftermath all shrink.
export const STOPS = [
  { key: 'p100', mph: 100, label: '100 MPH', unit: 's', dec: 2, aft: 2.32 },
  { key: 'p1k', mph: 1e3, label: '1,000 MPH', unit: 'ms', dec: 1, W: 0.90, L: 1.60, n: 2, a: 0.70, aft: 2.10 },
  { key: 'p10k', mph: 1e4, label: '10,000 MPH', unit: 'ms', dec: 2, W: 0.80, L: 1.30, n: 2, a: 0.68, aft: 2.10 },
  { key: 'p100k', mph: 1e5, label: '100,000 MPH', unit: 'us', dec: 0, W: 0.70, L: 1.00, n: 1, a: 0.64, aft: 2.05 },
  { key: 'p1m', mph: 1e6, label: '1,000,000 MPH', unit: 'us', dec: 1, W: 0.60, L: 0.80, n: 1, a: 0.62, aft: 2.05 },
  { key: 'p10m', mph: 1e7, label: '10,000,000 MPH', unit: 'us', dec: 2, W: 0.50, L: 0.60, n: 1, a: 0.58, aft: 2.00 },
  { key: 'p100m', mph: 1e8, label: '100,000,000 MPH', unit: 'ns', dec: 0, W: 0.45, L: 0.45, n: 1, a: 0.54, aft: 2.10 },
  { key: 'c99', mph: 0.99 * C_MPH, label: '99% LIGHT SPEED', unit: 'ns', dec: 1, W: 0.40, L: 1.50, n: 2, a: 0.50, aft: 1.00 },
];
STOPS.forEach((s, i) => {
  s.i = i; s.v = s.mph * MPH; s.T = LANE / s.v;
  if (i === 0) {                                     // real speed: the wind-up starts inside the loop's white, 23 frames from his hand to you
    s.t0 = -LOOP; s.rel = 0.30; s.hit = F(s.rel + 0.38); s.L = s.hit - s.rel; s.tl = s.hit; s.n = 0; s.a = 1; s.W = s.rel - s.t0;
  } else {
    const p = STOPS[i - 1];
    s.t0 = F(p.hit + p.aft); s.rel = F(s.t0 + s.W); s.tl = F(s.rel + s.L); s.hit = s.tl + s.n / 60;
  }
  s.slow = i === 0 ? 1 : s.L / (s.a * s.T);          // how much the picture is slowed down during the lead-in
  s.A = s.hit - s.rel;                               // release -> reaches you, on screen
});
export const S = Object.fromEntries(STOPS.map((s) => [s.key, s]));
export const T_SWITCH = F(STOPS[7].hit + 1.0);
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
const WHITE_UP = 0.1, WHITE_DOWN = 0.18;          // (the white between stops: under 0.3 s)

// the pitch's path (world metres; the plate is the origin, you stand at x = +0.95, the pitcher is at -z)
export const BALL = { x0: -0.26, y0: 2.15, z0: -17.9, x1: 0.05, y1: 0.98, z1: 0 };

export function stopAt(v) {
  let i = 0;
  while (i + 1 < STOPS.length && v >= STOPS[i + 1].t0 - 1e-6) i++;
  return i;
}
// how far along the lane the pitch is (0 at the hand, 1 at you): real speed for pitch 1; for the rest a slow lead-in over the first
// share `a` of the lane, then the SNAP: the rest of the lane in `n` frames
export function laneF(st, v) {
  if (v <= st.rel) return 0;
  if (v >= st.hit - 1e-6) return 1;
  if (st.i === 0) return (v - st.rel) / (st.hit - st.rel);
  if (v <= st.tl) return st.a * (v - st.rel) / (st.tl - st.rel);
  return st.a + (1 - st.a) * (v - st.tl) / (st.hit - st.tl);
}
// the time the pitch passes lane fraction f
export function tPass(st, f) {
  if (f <= 0) return st.rel;
  if (st.i === 0) return st.rel + f * (st.hit - st.rel);
  if (f <= st.a) return st.rel + (f / st.a) * (st.tl - st.rel);
  return st.tl + ((f - st.a) / (1 - st.a)) * (st.hit - st.tl);
}
export function ballS(st, v) { return laneF(st, v) * 0.982; }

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
  if (i > 0 && v < st.t0 + 0.15) return null;
  const left = (1 - laneF(st, v)) * st.T;
  return `TIME TO REACH YOU  ${(left * UNITS[st.unit]).toFixed(st.dec)} ${UNAME[st.unit]}`;
}
// the tag: how much the picture is slowed (racing up from 2x at the release), only during the slow lead-in; stop 1 says REAL SPEED
function two(x) { return Number(x.toPrecision(2)); }
export function slowLabel(x) {
  if (x < 1e6) return `${group(two(x))}x`;
  const m = two(x / 1e6);
  return `${m >= 10 ? group(m) : m.toFixed(1)} MILLION x`;
}
export function slowInfo(v) {
  const i = stopAt(v), st = STOPS[i];
  if (i === 0) return { text: 'REAL SPEED', alpha: 1 - smooth(st.hit + 0.3, st.hit + 1.0, v), real: true };
  const a = smooth(st.rel - 0.05, st.rel + 0.1, v) * (1 - smooth(st.tl - 0.02, st.tl + 0.03, v));
  if (a <= 0.001) return null;
  const u = smooth(st.rel, st.rel + Math.min(0.5, 0.6 * st.L), v);
  const val = Math.exp(lerp(Math.log(2), Math.log(st.slow), u));
  return { text: `SLOWED ${slowLabel(val)}`, alpha: a, real: false };
}

// the gold popup (a phrase, no number) at the release, and one caption with one hard number right after the hit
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
  let p0, p1, c0, c1;
  if (i === 1) { p0 = 4.9; p1 = st.hit - 0.03; }                                    // (the title is still fading at his release: the popup waits for it)
  else if (i === 7) { p0 = st.rel + 0.05; p1 = p0 + 0.8; }
  else { p0 = Math.max(st.t0 + 0.12, st.rel - 0.3); p1 = Math.min(p0 + 0.85, st.hit + 0.05); }
  POPS.push([p0, p1, TEXT[i].pop]);
  if (i === 7) { c0 = st.rel + 0.95; c1 = st.hit + 0.62; }                          // the last pitch has no aftermath: the caption runs through the snap
  else { c0 = st.hit + 0.12; c1 = Math.min(st.hit + 1.95, STOPS[i + 1].t0 - 0.12); }
  CAPS.push([c0, c1, TEXT[i].cap]);
});
export function popupAt(v) {
  for (const [a, b, text] of POPS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.14, v) * (1 - smooth(b - 0.16, b, v)), rise: (1 - smooth(a, a + 0.2, v)) * 22 };
  return null;
}
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.18, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.18, v)) * 12 };
  return null;
}
// the white between pitches (and at the end: main.js clears it over the loop's tail)
export const END_WHITE = [STOPS[7].hit + 0.75, STOPS[7].hit + 0.95];   // the stadium breaks for ~0.8 s, then the white (the cut sits inside it)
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
export const TITLE_FADE = [4.35, 4.85];           // gone before the 1,000 mph pitch reaches you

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
