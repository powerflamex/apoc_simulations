// "What if Mars crashed into Earth?" (rework, Dec 3). ONE waterfront avenue, you at its top with the crowd round you, the
// harbour and the open sea at its end (due west), a morning with the low Sun behind you. Mars comes in low over the sea and
// lands on YOU: at the touch its centre is straight over your head. Everything is a function of VIDEO time v (STORY_START = 0).
// The numbers are physics2.mjs's (BEATS.md has the table and the vetoes):
//   Mars (radius 3,389.5 km) comes in on a straight line ER = 7 degrees above the horizon, straight down the avenue, 15 km/s far
//   out and 17.8 km/s (39,700 mph) at the touch; its path ends with its centre 3,389.5 km straight above you.
//   (A straight path is a simplification: the Earth's pull would bend it steeper near the end.)
//   The countdown MARS HITS YOU IN 30:00 -> 00:00 is a time-lapse paced so Mars looks 6.4% wider every second (12.8 degrees on
//   frame 0, 176 degrees one real second before the touch); the last real second is shown in slow motion (V_SLOW -> T_END), its
//   surface coming down from 2.2 km to the crowd's heads (storyT: a fast start, then one steady rate).
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const CAM_Z = 8;                       // where the camera stands (layout.js)
export const YOU_AHEAD = 9.0;                 // you stand this far in front of the camera
export const V_SLOW = 41.95;                  // the last real second starts here (SLOW MOTION)
export const T_END = 46.95;                   // the touch: the white that is the loop point starts here (full by +0.15)
export const VIDEO_DURATION = 47.5;
export const V_HIT = T_END;                   // (the touch)
export const LOOP = 0;
export const DUR = [VIDEO_DURATION + 0.3];

// ---------------- the physics (km; you at the origin, y up, -z down the avenue to the sea; the Earth's centre at (0, -R_E, 0)) ----
const G = 6.674e-11, ME = 5.972e24, MM = 6.417e23, MMOON = 7.342e22;
export const R_E = 6371, R_M = 3389.5;
const ER = 7 * Math.PI / 180, VINF = 15;
const PC = [0, R_M, 0];                                                        // Mars's centre at the touch
export const U_PATH = [0, Math.sin(ER), -Math.cos(ER)];                         // back along its path
const vAt = (r) => Math.sqrt(VINF * VINF + 2 * G * (ME + MM) / (r * 1e3) / 1e6);
const rOf = (P) => Math.hypot(P[0], P[1] + R_E, P[2]);
const DT = 0.05;
const TAB = [];                                                                // T (s before the touch), s (km along its path), diam (deg)
{
  let s = 0, t = 0;
  while (t <= 1830) {
    const P = PC.map((c, i) => c + U_PATH[i] * s);
    const D = Math.hypot(...P);
    TAB.push({ t, s, diam: 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI });
    s += vAt(rOf(P)) * DT; t += DT;
  }
}
export const V_TOUCH = vAt(rOf(PC));                                           // 17.76 km/s
const sAt = (T) => { const f = clamp(T / DT, 0, TAB.length - 1.001), k = Math.floor(f), u = f - k; return lerp(TAB[k].s, TAB[k + 1].s, u); };
export const posAt = (T) => { const s = sAt(T); return PC.map((c, i) => c + U_PATH[i] * s); };
// the height of Mars's surface straight above you (km)
export const ceilAt = (T) => { const P = posAt(T); return P[1] - Math.sqrt(Math.max(0, R_M * R_M - P[2] * P[2])); };
const DIAM0 = TAB[Math.round(1800 / DT)].diam, DIAM1 = TAB[Math.round(1 / DT)].diam;
const KD = Math.log(DIAM1 / DIAM0) / V_SLOW;
// story seconds before the touch at video time v
const tOfDiam = (d) => {
  let lo = Math.round(1 / DT), hi = Math.round(1800 / DT);
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TAB[m].diam > d) lo = m; else hi = m; }
  const a = TAB[lo], b = TAB[hi], u = (d - a.diam) / (b.diam - a.diam || 1);
  return lerp(a.t, b.t, u);
};
const tOfCeil = (h) => {                                                       // (in the last second the ceiling falls ~2.2 km/s)
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ceilAt(m) > h) hi = m; else lo = m; }
  return (lo + hi) / 2;
};
// The slow motion (Dec 5): one real second in 5 video seconds, but not evenly. Over the first 0.45 s the last second races down
// to 0.014 s (the ceiling plunges from 2.2 km to 30 m: the tenths fly by); then the story clock runs at one steady rate to
// the touch (SLOW_K story s per video s, ~350x slower than real), so the counter's thousandths tick evenly, one every ~0.33 s,
// right up to the white, and the ceiling comes down at one steady speed (6.5 m per video second): it is into the glass
// block's top (34 m, top left) at 0:42.4, the next fronts (24-27 m) by 0:43.5, the palms (8-10 m) at ~0:45.9 and the
// crowd's raised phones at the white.
export const V_LIN = 42.4;
const T_LIN = tOfCeil(0.030);
const T_FIN = tOfCeil(0.0021);                                                 // the ceiling at your lowered phone (2.1 m)
export const SLOW_K = (T_LIN - T_FIN) / (T_END - V_LIN);
const tLapse = (v) => tOfDiam(DIAM0 * Math.exp(KD * clamp(v, 0, V_SLOW)));
const R0 = (tLapse(V_SLOW - 0.02) - tLapse(V_SLOW)) / 0.02;                  // the time-lapse's own rate as it ends
export function storyT(v) {
  if (v < V_SLOW) return tLapse(v);
  if (v < V_LIN) {
    // a cubic in log(T) from (1.0, rate R0) to (T_LIN, rate SLOW_K): it plunges, then eases into the steady rate
    const L = V_LIN - V_SLOW, u = (v - V_SLOW) / L, u2 = u * u, u3 = u2 * u;
    const lT = (u3 - 2 * u2 + u) * (-R0 * L) + (-2 * u3 + 3 * u2) * Math.log(T_LIN) + (u3 - u2) * (-SLOW_K / T_LIN * L);
    return clamp(Math.exp(lT), T_LIN, 1.0);
  }
  return Math.max(T_FIN, T_LIN - SLOW_K * (Math.min(v, T_END) - V_LIN));
}
export function marsAt(v) {
  const T = storyT(v);
  const P = posAt(T);
  const D = Math.hypot(...P);
  const Pe = [P[0], P[1] + R_E, P[2]], r = Math.hypot(...Pe), th = Math.acos(Pe[1] / r);
  // Mars's pull on you minus its pull on the Earth's centre (m/s^2): up = lighter, sideways (-z) = out to sea
  const acc = (q) => { const d = [P[0] - q[0], P[1] - q[1], P[2] - q[2]], L = Math.hypot(...d) * 1e3; return d.map((c) => G * MM * c * 1e3 / L ** 3); };
  const a0 = acc([0, 0, 0]), a1 = acc([0, -R_E, 0]);
  const up = a0[1] - a1[1], side = a0[2] - a1[2];
  const k = G * MM / (r * 1e3) ** 3;
  return {
    T, P, D, th,
    diam: 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI,
    el: Math.asin(P[1] / D) * 180 / Math.PI,
    lighter: up / 9.81,                                                         // share of your weight Mars takes off you
    slope: Math.max(0, -side / 9.81),                                           // how steeply the sea is pulled up toward it (m per m)
    xMoon: k / (G * MMOON / (384400e3) ** 3),
    ceil: ceilAt(T),                                                            // km
    rate: v < V_SLOW ? (storyT(Math.max(0, v - 0.05)) - storyT(v + 0.05)) / (v < 0.05 ? 0.05 + v : 0.1) : 0.2,
  };
}
// the sea's slope never relaxes on screen (the water heaped out there cannot run back in seconds): the steepest so far
const SLOPE_MAX = [];
{ let mx = 0; for (let i = 0; i <= 480; i++) { const v = i * 0.1; mx = Math.max(mx, marsAt(v).slope); SLOPE_MAX.push(mx); } }
export const seaSlope = (v) => { const f = clamp(v / 0.1, 0, 479.999), k = Math.floor(f); return lerp(SLOPE_MAX[k], SLOPE_MAX[k + 1], f - k); };

// ---------------- the story beats (video s) ----------------
export const B = {
  drain: 0.5,            // the harbour starts running out
  empty: 3.5,            // the harbour is bare, boats on the mud
  out: 10.0,             // the shoreline has raced far out
  crack: 6.0,            // the street cracks down the middle; glass rains
  slide: 9.0,            // cars slide down the steep street
  tower: 12.0,           // the waterfront tower's top snaps
  tower2: 33.6,          // a tower on the right goes over into the street (the ground shaking, a tenth of g pulling it sideways)
  phobos: 9.5,           // Phobos comes out from behind Mars's edge and crosses its face
  breakup: 15.0,         // it breaks into a string of pieces
  sun: 40.7,             // Mars covers the Sun (behind you)
  run: 35.4,             // the crowd beyond you runs up the street, away from the sea
  heat: 39.5,            // the air under Mars glows: heat on the street
};
// the pieces of Phobos you see land: [video s, x, z (world m), size]: each nearer than the last
export const HITS = [
  { t: 19.0, x: 70, z: -760, big: 2.2 },        // the bare seabed, 770 m out
  { t: 21.4, x: 24, z: -150, big: 1.5 },        // the pier at the quay, 160 m
  { t: 23.8, x: 9, z: -112, big: 1.25 },        // the right-hand road at the bottom of the street, 120 m
  { t: 26.2, x: -11.5, z: -52, big: 1.05 },     // the left-hand road, 60 m
  { t: 28.6, x: 2.5, z: -17, big: 0.85 },       // the street below you, 25 m
];

// ---------------- the white at the end ----------------
export function whiteAt(v) { return smooth(T_END, T_END + 0.15, v); }

// ---------------- the counter: one countdown, to the touch ----------------
const mmss = (T) => { const t = Math.max(0, Math.ceil(T - 1e-6)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export function counterAt(v) {
  if (v >= T_END) return { label: 'MARS HITS YOU IN', value: '00:00.000' };
  // the last real second: tenths while they race, then thousandths, ticking at one steady rate to the white
  if (v >= V_SLOW) {
    const T = storyT(v);
    if (T > 0.1) { const t = Math.ceil(T * 10 - 1e-6) / 10; return { label: 'MARS HITS YOU IN', value: `00:0${t.toFixed(1)}` }; }
    const t = Math.max(0.001, Math.ceil((T - T_FIN) * 1000 - 1e-6) / 1000); return { label: 'MARS HITS YOU IN', value: `00:0${t.toFixed(3)}` };
  }
  return { label: 'MARS HITS YOU IN', value: mmss(storyT(v)) };
}
export const lineAt = (v) => (v >= V_SLOW ? 'SLOW MOTION' : 'TIME-LAPSE');

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.5;
export const POPS = [
  [5.2, 'THE SEA RUNS TO MARS'],
  [10.4, 'THE GROUND SNAPS'],
  [15.15, 'ITS MOON BREAKS UP'],
  [21.0, 'THE SEA STANDS UP'],
  [27.0, 'THE SKY IS MARS'],
  [36.4, 'ITS GROUND IS OVERHEAD'],
];
export function popupAt(v) {
  for (const [t, text] of POPS) {
    if (v >= t && v < t + POP) {
      const dt = v - t, fi = clamp(dt / 0.12), fo = clamp((POP - dt) / 0.2);
      return { text, alpha: Math.min(fi, fo), rise: (1 - fi) * 16, dt };
    }
  }
  return null;
}
export const CAPTIONS = [
  [6.8, 10.2, 'Its pull on the sea is 50,000x the Moon’s. The bay at your feet empties.'],
  [12.0, 15.0, 'Windows 40 floors up shatter and rain down on you.'],
  [16.75, 20.6, 'Its moon is torn apart. The pieces hit first, at 40,000 mph.'],
  [22.6, 26.6, 'The sea is pulled up into a hill a mile high, out under Mars.'],
  [28.6, 33.0, 'You weigh 10% less: Mars is pulling you up.'],
  [38.0, 41.6, 'You weigh almost a third less: Mars is lifting you.'],
  [42.2, 46.3, 'It lands on you at 40,000 mph.'],
];
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPTIONS) {
    if (v >= a - 0.01 && v <= b + 0.01) {
      const fadeIn = clamp((v - a) / 0.2), fadeOut = clamp((b - v) / 0.2);
      return { text, alpha: Math.min(fadeIn, fadeOut), rise: (1 - fadeIn) * 14 };
    }
  }
  return null;
}

// ---------------- the state at video time v ----------------
export function state(v) {
  const s = { v, k: 0, lv: v, dur: DUR[0] };
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.75, 5.15, v);
  s.lineK = smooth(5.0, 5.4, v);
  s.m = marsAt(v);
  return s;
}
export { lerp, smooth, clamp };
