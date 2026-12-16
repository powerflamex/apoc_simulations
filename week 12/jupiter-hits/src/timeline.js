// "What if Jupiter crashed into Earth?" (Dec 8, the Mars sequel). ONE spot: the top of the wide steps at the head of a harbour
// at dusk, packed; the bay and a skyline ahead (due east), the Sun just set behind you. Jupiter falls straight in toward the
// Earth's centre; the point under it (where it touches first) is TH = 45 degrees round the Earth from you, straight ahead.
// Everything is a function of VIDEO time v (STORY_START = 0). The numbers are physics.mjs's (BEATS.md has the table):
//   15 km/s far out, 59.6 km/s (133,000 mph) at the end; 30 min out its cloud tops are 54,400 mi away and it is 53 degrees wide.
//   The counter JUPITER HITS YOU IN 30:00 -> 00:00 is a time-lapse paced on the distance to its clouds (~10% closer per second at
//   first, ~20% by 0:25, never slower than 1.6x real time); the last real second is shown in slow motion (V_SLOW -> T_END).
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const V_SLOW = 39.5;                   // the last real second starts here (SLOW MOTION)
export const V_LIN = 43.5;                    // from here the story clock runs at one steady rate (the cloud wall at the skyline)
export const T_END = 46.85;                   // its clouds reach you: the white that is the loop point starts here
export const VIDEO_DURATION = 47.3;
export const LOOP = 0;
export const DUR = [VIDEO_DURATION + 0.3];

// ---------------- the physics (km; you at the origin, y up, -z ahead (east); the Earth's centre at (0, -R_E, 0)) ----------------
const G = 6.674e-11, ME = 5.972e24, MJ = 1.898e27, MMOON = 7.342e22;
export const R_E = 6371, R_J = 71492, R_JP = 66854;
export const TH = 45 * Math.PI / 180;
export const NJ = [0, Math.cos(TH), -Math.sin(TH)];                            // from the Earth's centre toward Jupiter
const VINF = 15;
const vAt = (r) => Math.sqrt(VINF * VINF + 2 * G * (MJ + ME) / (r * 1e3) / 1e6);   // km/s at r km between the centres
// r when its cloud tops reach you: |O + r n| = R_J
const R_YOU = (() => { const b = -2 * R_E * Math.cos(TH), c = R_E * R_E - R_J * R_J; return (-b + Math.sqrt(b * b - 4 * c)) / 2; })();
export const R_TOUCH = R_E + R_J;
const DT = 0.02;
const TAB = [];                                                                // T (s before it reaches you) -> r (km)
{ let r = R_YOU, t = 0; while (t <= 1900) { TAB.push(r); r += vAt(r) * DT; t += DT; } }
export const rAt = (T) => { const f = clamp(T / DT, 0, TAB.length - 1.001), k = Math.floor(f); return lerp(TAB[k], TAB[k + 1], f - k); };
export const centreAt = (T) => { const r = rAt(T); return [r * NJ[0], -R_E + r * NJ[1], r * NJ[2]]; };
// the distance from you to its nearest cloud tops (km), and how fast it closes (km/s)
export const cloudAt = (T) => Math.hypot(...centreAt(T)) - R_J;
const closeAt = (T) => (cloudAt(T + 0.05) - cloudAt(Math.max(0, T - 0.05))) / (T < 0.05 ? T + 0.05 : 0.1);
export const V_HIT = vAt(R_YOU);                                               // 59.6 km/s
export const T_TOUCH = (() => { let i = 0; while (TAB[i] < R_TOUCH) i++; return i * DT; })();   // 27.1 s: it touches the Earth

// ---------------- the pace: the time-lapse, then the slow motion ----------------
const KP = [[0, 0.07], [8, 0.085], [15, 0.11], [24, 0.2], [32, 0.3]];         // how fast its clouds close in (log-distance per s)
const RMIN = 1.6;
const PH = 0.01;
let PACE = null;
{
  const run = (s, keep) => {
    let T = 1800, v = 0; const out = keep ? [1800] : null;
    while (T > 1 && v < 80) {
      const rate = Math.max(s * keys(KP, v) * cloudAt(T) / closeAt(T), RMIN);
      T -= rate * PH; v += PH; if (keep) out.push(T);
    }
    return keep ? out : v;
  };
  let lo = 0.3, hi = 3;
  for (let i = 0; i < 34; i++) { const m = (lo + hi) / 2; if (run(m, false) > V_SLOW) lo = m; else hi = m; }
  PACE = run((lo + hi) / 2, true);
}
const tLapse = (v) => { const f = clamp(v / PH, 0, PACE.length - 1.001), k = Math.floor(f); return Math.max(1, lerp(PACE[k], PACE[k + 1], f - k)); };
// the slow motion: T 1.0 -> T_LIN (the cloud deck meets the ground 3 km ahead, at the skyline) as a cubic in log(T) that
// plunges and then eases into one steady rate (SLOW_K story s per video s, ~100x slower than real) to T = 0 at T_END
export const T_LIN = 3.0 * Math.sin(TH) / V_HIT;                              // 0.0324 s
export const SLOW_K = T_LIN / (T_END - V_LIN);
const R0 = (tLapse(V_SLOW - 0.05) - tLapse(V_SLOW)) / 0.05;
export function storyT(v) {
  if (v < V_SLOW) return tLapse(v);
  if (v < V_LIN) {
    const L = V_LIN - V_SLOW, u = (v - V_SLOW) / L, u2 = u * u, u3 = u2 * u;
    const lT = (u3 - 2 * u2 + u) * (-R0 * L) + (-2 * u3 + 3 * u2) * Math.log(T_LIN) + (u3 - u2) * (-SLOW_K / T_LIN * L);
    return clamp(Math.exp(lT), T_LIN, 1.0);
  }
  return Math.max(0, T_LIN - SLOW_K * (Math.min(v, T_END) - V_LIN));
}
// ---------------- Jupiter at video time v ----------------
export function jupAt(v) {
  const T = storyT(v);
  const C = centreAt(T);
  const D = Math.hypot(...C);
  const r = rAt(T);
  const acc = (q) => { const d = [C[0] - q[0], C[1] - q[1], C[2] - q[2]], L = Math.hypot(...d) * 1e3; return d.map((c) => G * MJ * c * 1e3 / L ** 3); };
  const a0 = acc([0, 0, 0]), a1 = acc([0, -R_E, 0]);
  const up = a0[1] - a1[1], side = -(a0[2] - a1[2]);
  const k = G * MJ / (r * 1e3) ** 3;
  return {
    T, C, D, r,
    cloud: D - R_J,                                                             // km to its nearest cloud tops
    diam: 2 * Math.asin(Math.min(1, R_J / D)) * 180 / Math.PI,
    el: Math.asin(C[1] / D) * 180 / Math.PI,
    lighter: up / 9.81, side: side / 9.81,                                       // share of your weight: taken off you / pulling you toward it
    tilt: Math.atan2(side, 9.81 - up),                                          // how far "down" leans toward it (rad)
    xMoon: k / (G * MMOON / (384400e3) ** 3),
    field: 4.2 * (R_J / r) ** 3,                                                // its magnetic field at the Earth (gauss)
    rate: v < V_SLOW ? (storyT(Math.max(0, v - 0.05)) - storyT(v + 0.05)) / (v < 0.05 ? 0.05 + v : 0.1) : 0.01,
  };
}
// the sea's tilt toward it (m per m), held at its steepest (heaped water cannot run back in seconds)
export const seaSlope = (v) => Math.max(0, jupAt(Math.min(v, V_SLOW)).side);

// ---------------- the story beats (video s) ----------------
export const B = {
  drain: 1.2,            // the water slides off the quay steps; the harbour runs out toward Jupiter
  empty: 8.5,            // the water's edge has run out of the harbour (the drain is stretched so the words land on it)
  quake1: 4.3,           // the first jolt: lamps whip, the cafe's glass front bursts
  crane: 6.6,            // the tower crane on the left quay goes over across the harbour
  ring: 8.0,             // the Earth tears into its main ring: meteors
  fireball: 9.8,         // a big one bursts overhead; its pieces thump into the mud
  aurora: 11.8,          // the sky lights up green and pink (gone again by 0:19.8)
  blackout: 13.5,        // the lights go out, far to near
  quake2: 17.0,          // inside the Roche limit: the steps crack and their left side drops, the cafe folds, a lamp post falls
  slide: 19.4,           // its sideways pull: the furniture slides in one mass to the railing, the police car rolls off the quay
  boats: 23.0,           // the grounded boats, the crane and the car slide away over the mud toward it
  block: 26.5,           // the near waterfront block on the left sheds its front into the harbour
  tower: 27.4,           // the supertall on the skyline leans and breaks (far off)
  split: 28.0,           // the lower quay's front edge tears off with the railing and the furniture and slides out over the mud
  touch: 30.1,           // it touches the Earth 3,109 mi ahead (T = 33.8 s): a flash on the horizon, then a glow that stays
  fire: 31.8,            // the burning front reaches the horizon ahead and climbs
  run: 38.2,             // everyone runs up the steps toward you (mid-run when the slow motion starts)
};
// house-size ring boulders that get through the air (most of the ring is dust and pebbles that burn up): [video s, kind, where, size].
// 'air' explodes high over the skyline (like Chelyabinsk, much bigger); 'bld' hits a building's front; 'mud' hits the bare harbour
export const HITS = [
  { t: 8.7, kind: 'air', x: 380, y: 1100, z: -3100, big: 3.2 },
  { t: 10.3, kind: 'mud', x: -45, z: -205, big: 1.6 },
  { t: 10.75, kind: 'bld', x: 147, y: 11, z: -430, big: 1.7, nx: -1 },
  { t: 11.25, kind: 'mud', x: 12, z: -96, big: 2.4 },
  { t: 11.9, kind: 'bld', x: -151, y: 64, z: -560, big: 2.0, nx: 1 },
  { t: 12.5, kind: 'mud', x: 72, z: -430, big: 1.5 },
];

// ---------------- the white at the end ----------------
export function whiteAt(v) { return smooth(T_END - 0.02, T_END + 0.1, v); }

// ---------------- the counter: one countdown, to the moment its clouds reach you ----------------
const LABEL = 'JUPITER HITS YOU IN';
const mmss = (T) => { const t = Math.max(0, Math.ceil(T - 1e-6)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export function counterAt(v) {
  if (v >= T_END) return { label: LABEL, value: '00:00.000' };
  if (v >= V_SLOW) {
    const T = storyT(v);
    if (T > 0.1) { const t = Math.ceil(T * 10 - 1e-6) / 10; return { label: LABEL, value: `00:0${t.toFixed(1)}` }; }
    const t = Math.max(0.001, Math.ceil(T * 1000 - 1e-6) / 1000); return { label: LABEL, value: `00:0${t.toFixed(3)}` };
  }
  return { label: LABEL, value: mmss(storyT(v)) };
}
// the one line under it: how far its clouds are
const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const lineAt = (v) => {
  if (v >= T_END) return 'JUPITER: 0 FEET AWAY';
  const mi = jupAt(v).cloud / 1.609344;
  if (mi >= 2) return `JUPITER: ${fmt(mi)} MILES AWAY`;
  return `JUPITER: ${fmt(Math.max(0, mi * 5280))} FEET AWAY`;
};

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.5;
export const POPS = [
  [5.2, 'THE SEA RUNS TO JUPITER'],          // the waterline is racing out across the harbour (1.2 -> ~8.3 s)
  [10.6, 'ITS RINGS HIT US'],                // meteors 8.0 -> 14
  [14.3, 'THE LIGHTS GO OUT'],               // the blackout 13.5 -> 16.3 (the lamps by you last)
  [19.6, 'EVERYTHING SLIDES'],               // the furniture and the car slide 19.4 -> 23
  [23.2, 'THE BAY SLIDES AWAY'],             // the boats slide from 23.0 on
  [33.8, 'THE SKY CATCHES FIRE'],            // the front climbs off the horizon from 31.8; ~10 degrees up by 33.8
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
  [6.8, 10.3, 'Its pull on the sea is 330,000x the Moon’s: the whole bay runs out.'],
  [12.2, 14.1, 'Its rings rain down on you at 107,000 mph.'],
  [15.9, 18.9, 'Its magnetic field is 3x Earth’s: every light around you dies.'],
  [21.2, 23.1, 'Jupiter drags you toward it with a fifth of your weight.'],
  [24.8, 27.6, 'Its pull is now nearly a quarter of your weight: the bay slides toward it.'],
  [28.3, 30.0, 'Its tide is 3 million times the Moon’s: the quay tears off.'],
  [30.5, 33.6, 'It has hit the Earth, 3,100 miles from you.'],
  [35.4, 39.3, 'The sky over you burns: its air hits ours at 37 miles a second.'],
  [39.6, 44.3, 'In slow motion: it lands on you at 133,000 mph.'],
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
  s.lineK = 1;
  s.j = jupAt(v);
  return s;
}
export { lerp, smooth, clamp };
