// "What if Mars crashed into Earth?" ONE waterfront avenue, you at its top with the crowd round you, the harbour and the open
// sea at its end (due west), a morning with the low Sun behind you. Mars comes in over the sea straight down the avenue and
// gets closer every second; the finish is the fire coming up the street at you. Everything is a function of VIDEO time v
// (seconds, STORY_START = 0). The numbers are the same as physics.mjs (BEATS.md has the table and the vetoes):
//   Mars (radius 3,389.5 km) comes in on a straight line ER = 8 degrees above the horizon, 15 km/s far out, and first touches
//   the sea floor 1,500 km out (straight down the avenue): 17.8 km/s (39,700 mph) by then.
//   Phase A (v 0 -> V_HIT): the countdown MARS HITS IN 30:00 -> 00:00, a time-lapse paced so that Mars looks 8% wider every
//   second (12 degrees wide on frame 0, 123 at the touch).
//   Phase B (V_HIT -> T_END): where the two planets meet spreads outward (the overlap of two balls, rho = sqrt(2 R_eff v t)),
//   and reaches you, 1,500 km out, 28.6 s after the touch. Shown with its distance halving every video second: a time-lapse
//   first, then slow motion for the last ~0.2 s of real time (it crosses the bay and the avenue).
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const CAM_Z = 8;                       // where the camera stands (layout.js)
export const YOU_AHEAD = 6.6;                 // you stand this far in front of the camera
export const V_HIT = 30.5;                    // Mars touches (video s)
export const T_END = 46.95;                   // the fire is on you: the white that is the loop point starts here (full by +0.15)
export const VIDEO_DURATION = 47.5;
export const LOOP = 0;                        // (the cut is inside the white: frame 0 is the picture itself)
export const DUR = [VIDEO_DURATION + 0.3];    // (one long stop: the modules from the engine take k = 0, lv = v)

// ---------------- the physics: Mars's path (km; you at the origin, y up, -z down the avenue to the sea) ----------------
const G = 6.674e-11, ME = 5.972e24, MM = 6.417e23, MMOON = 7.342e22;
export const R_E = 6371, R_M = 3389.5;
const L_TOUCH = 1500, ER = 8 * Math.PI / 180, VINF = 15;
const phi = L_TOUCH / R_E;
const nC = [0, Math.cos(phi), -Math.sin(phi)];                                  // Earth's "up" where it touches
const PC = [0, R_E * Math.cos(phi) - R_E + R_M * nC[1], -R_E * Math.sin(phi) + R_M * nC[2]];   // Mars's centre at the touch
export const U_PATH = [0, Math.sin(ER), -Math.cos(ER)];                         // back along its path
export const TOUCH_DIR = [-nC[0], -nC[1], -nC[2]];                              // from Mars's centre to the first touch
const vAt = (r) => Math.sqrt(VINF * VINF + 2 * G * (ME + MM) / (r * 1e3) / 1e6);   // km/s at separation r (km)
const rOf = (P) => Math.hypot(P[0], P[1] + R_E, P[2]);
const DT = 0.25;
const TAB = [];                                                                // [T (s before the touch), s (km along), D (km), diam (deg)]
{
  let s = 0, t = 0;
  while (t <= 1830) {
    const P = PC.map((c, i) => c + U_PATH[i] * s);
    const D = Math.hypot(...P);
    TAB.push({ t, s, D, diam: 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI, r: rOf(P) });
    s += vAt(rOf(P)) * DT; t += DT;
  }
}
export const V_TOUCH = vAt(TAB[0].r);                                          // 17.8 km/s
const DIAM0 = TAB[Math.round(1800 / DT)].diam, DIAM1 = TAB[0].diam;
const KD = Math.log(DIAM1 / DIAM0) / V_HIT;
// story seconds before the touch at video time v (phase A): Mars's apparent diameter grows as DIAM0 * e^(KD v)
const tBefore = (v) => {
  const d = DIAM0 * Math.exp(KD * clamp(v, 0, V_HIT));
  let lo = 0, hi = Math.round(1800 / DT);
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (TAB[m].diam > d) lo = m; else hi = m; }
  const a = TAB[lo], b = TAB[hi], u = (d - a.diam) / (b.diam - a.diam || 1);
  return { T: lerp(a.t, b.t, u), s: lerp(a.s, b.s, u) };
};
// phase B: the front where they meet, km from you; story seconds since the touch
const R_EFF = R_E * R_M / (R_E + R_M);
const C_RHO = 1 / (2 * R_EFF * V_TOUCH);                                         // t = rho^2 * C_RHO (km, s)
export const T_REACH = L_TOUCH * L_TOUCH * C_RHO;                              // 28.6 s
export const frontKm = (v) => L_TOUCH * Math.pow(2, -(v - V_HIT));
export function marsAt(v) {
  let T, s, after = 0, x = L_TOUCH;
  if (v < V_HIT) { ({ T, s } = tBefore(v)); }
  else {
    x = frontKm(v);
    after = (L_TOUCH - x) ** 2 * C_RHO;
    T = -after; s = -V_TOUCH * after;
  }
  const P = PC.map((c, i) => c + U_PATH[i] * s);
  const D = Math.hypot(...P);
  const r = rOf(P);
  const Pe = [P[0], P[1] + R_E, P[2]];
  const th = Math.acos(Pe[1] / Math.hypot(...Pe));
  const k = G * MM / (r * 1e3) ** 3;
  const ah = 3 * k * R_E * 1e3 * Math.sin(th) * Math.cos(th);                  // its sideways pull on your bay (m/s^2), out to sea
  return {
    T, P, D, r, front: x, after,
    diam: 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI,
    el: Math.asin(P[1] / D) * 180 / Math.PI,
    xMoon: k / (G * MMOON / (384400e3) ** 3),
    slope: ah / 9.81,                                                         // how much the sea tilts up toward it (m per m)
    rate: v < V_HIT ? (tBefore(v - 0.05).T - tBefore(v + 0.05).T) / 0.1 : 2 * C_RHO * (L_TOUCH - x) * x * Math.LN2,
  };
}

// ---------------- the story beats (video s) ----------------
export const B = {
  drain: 0.6,            // the harbour starts running out
  empty: 3.0,            // the harbour is empty
  crack: 6.0,            // the street cracks; glass rains
  slide: 9.0,            // cars slide toward the sea
  tower: 12.0,           // the waterfront tower's front comes off; a second crack nearer
  phobos: 14.2,          // the first pieces of Phobos streak in
  heat: 33.4,            // the heat reaches the street (the front ~120 miles out)
  run: 35.4,             // the crowd turns and runs at you
  wall: 38.5,            // the wall of fire comes over the sea's horizon
  quay: 44.0,            // it reaches the quay
};
// the pieces of Phobos that land where you can see them: [video s, x, z (world m), size]: each nearer than the last
export const HITS = [
  { t: 15.6, x: 40, z: -640, big: 2.2 },        // the bare seabed, 650 m out
  { t: 18.0, x: -14, z: -128, big: 1.5 },       // the quay, 136 m
  { t: 21.0, x: 11, z: -66, big: 1.25 },        // the right-hand road, 75 m
  { t: 24.0, x: 11.5, z: -36, big: 1.05 },      // the right-hand road, 45 m: a car flips toward you
  { t: 27.0, x: -3.2, z: -15, big: 0.85 },      // the plaza, 24 m
];

// ---------------- the white at the end ----------------
export function whiteAt(v) {
  return smooth(T_END, T_END + 0.15, v);
}

// ---------------- the counter ----------------
const mmss = (T) => { const t = Math.max(0, Math.ceil(T - 1e-6)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export function counterAt(v) {
  const m = marsAt(v);
  if (v < V_HIT) return { label: 'MARS HITS IN', value: mmss(m.T) };
  const rem = Math.max(0, T_REACH - m.after);
  const val = rem >= 10 ? `${Math.ceil(rem)} SEC` : rem >= 1 ? `${rem.toFixed(1)} SEC` : rem >= 0.1 ? `${rem.toFixed(2)} SEC` : `${rem.toFixed(3)} SEC`;
  return { label: 'THE FIRE REACHES YOU IN', value: val };
}
// the one line under the counter: TIME-LAPSE while story time runs faster than the video, SLOW MOTION once slower
export function lineAt(v) {
  const r = marsAt(v).rate;
  if (r > 1.15) return 'TIME-LAPSE';
  if (r < 0.87) return 'SLOW MOTION';
  return '';
}

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.5;
export const POPS = [
  [5.2, 'THE SEA RUNS TO MARS'],
  [10.4, 'THE GROUND SNAPS'],
  [15.5, 'ITS MOON SHATTERS'],
  [20.8, 'THE SKY IS MARS'],
  [V_HIT + 0.05, 'IT HITS'],
  [35.2, 'THE HEAT'],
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
  [12.0, 15.3, 'Windows 40 floors up shatter and rain down on you.'],
  [17.1, 20.6, 'Its moon is torn apart. The pieces hit first, at 40,000 mph.'],
  [22.4, 26.6, 'Its canyon alone is as long as the USA is wide.'],
  [32.1, 35.0, 'It hits 900 miles away, at 40,000 mph.'],
  [36.8, 40.3, 'Its heat sets your street on fire from 100 miles away.'],
  [40.6, 44.0, 'The fire races at you at nearly 60,000 mph.'],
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
  s.lineK = smooth(5.0, 5.4, v);                 // the line under the counter comes in as the title goes (frame 0: title + one number)
  s.m = marsAt(v);
  return s;
}
export { lerp, smooth, clamp };
