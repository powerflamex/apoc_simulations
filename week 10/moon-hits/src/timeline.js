// "What if the Moon crashed into Earth?" (Dec 12, third after mars-hits and jupiter-hits). ONE spot: the upper rows of a packed
// stadium at night during a game, looking across the pitch at the far stand (due east); the open end on the left faces the harbour.
// The Moon falls from rest straight in toward the Earth's centre; the point under it (where it touches first) is TH = 40 degrees
// round the Earth from you, straight ahead (2,764 mi). Everything is a function of VIDEO time v (STORY_START = 0). The numbers are
// physics.mjs's (BEATS.md has the table and the vetoes):
//   it falls 4.8 days from rest; 30 min before contact its centre is 21,300 km from the Earth's centre, 9,431 mi from you
//   (surface), 11.8 degrees wide (23x a normal Moon) and 36 degrees up; it hits at 9.87 km/s (22,079 mph). As it falls it comes
//   DOWN the sky toward the far horizon (it is falling toward a point beyond it) while it grows: its lower edge goes behind the
//   far stand's roof at ~0:22; at contact it is 38.9 degrees wide with its centre 1.8 degrees under the horizon.
//   The counter MOON HITS IN 30:00 -> 00:00 is a time-lapse paced so it looks 3% wider every video second. After contact the
//   counter becomes THE BLAST HITS YOU IN: the splash of rock and vapour runs out from the contact zone at ~10 km/s and reaches you
//   377 s later (also a time-lapse, then a short slow motion over the last 150 m).
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const V_C = 39.0;                      // contact (the counter reads 00:00)
export const V_FAR = 45.6;                    // the blast reaches the far stand
export const T_END = 46.4;                    // it reaches you: the white that is the loop point starts here
export const VIDEO_DURATION = 46.8;
export const LOOP = 0;
export const DUR = [VIDEO_DURATION + 0.3];

// ---------------- the physics (km; you at the origin, y up, -z ahead (east); the Earth's centre at (0, -R_E, 0)) ----------------
const G = 6.674e-11, ME = 5.972e24, MM = 7.342e22, D0 = 384400;
export const R_E = 6371, R_M = 1737.4;
export const TH = 40 * Math.PI / 180;
export const NJ = [0, Math.cos(TH), -Math.sin(TH)];                            // from the Earth's centre toward the Moon
const MU = G * (ME + MM) / 1e9;                                                // km^3/s^2
const vAt = (r) => Math.sqrt(2 * MU * (1 / r - 1 / D0));                       // km/s at r km between the centres (from rest)
export const R_C = R_E + R_M;                                                  // contact
export const V_HIT = vAt(R_C);                                                 // 9.87 km/s
const DT = 0.02;
const TAB = [];                                                                // T (s before contact) -> r (km)
{ let r = R_C, t = 0; while (t <= 1900) { TAB.push(r); r += vAt(r) * DT; t += DT; } }
export const rAt = (T) => { const f = clamp(T / DT, 0, TAB.length - 1.001), k = Math.floor(f); return lerp(TAB[k], TAB[k + 1], f - k); };
const tOfR = (r) => { let i = 0; while (TAB[i] < r) i++; return i * DT; };
export const T_ROCHE = tOfR(18365);                                            // 22.1 min: the fluid Roche limit (it starts to crack)
export const T_LIFT = tOfR(9484);                                              // 2.4 min: the tide beats its surface gravity (rock lifts off)

// ---------------- after contact: it sinks in; the blast runs out at ~10 km/s ----------------
const REFF = R_E * R_M / (R_E + R_M), VS = 10;
const TB1 = REFF * V_HIT / (2 * VS * VS), RB1 = Math.sqrt(2 * REFF * V_HIT * TB1);
const D_YOU = TH * R_E;                                                        // 4,448 km round the Earth to the contact point
export const T_BLAST = TB1 + (D_YOU - RB1) / VS;                               // 377 s
const rimAt = (tau) => (tau < TB1 ? Math.sqrt(2 * REFF * V_HIT * Math.max(tau, 0)) : RB1 + VS * (tau - TB1));
export const blastAt = (tau) => Math.max(0, D_YOU - rimAt(tau));                // km from you (along the ground)
// the Moon's centre after contact: it ploughs on, slowing as it merges (gone under the horizon by the end)
const sinkAt = (tau) => (tau <= 0 ? 0 : V_HIT * tau * (1 - Math.min(tau, 600) / 1200));

export const centreAt = (T, tau = 0) => { const r = rAt(T) - sinkAt(tau); return [r * NJ[0], -R_E + r * NJ[1], r * NJ[2]]; };

// ---------------- the pace ----------------
const diamOf = (T) => { const C = centreAt(T), D = Math.hypot(...C); return 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI; };
const DIAM0 = diamOf(1800), DIAM1 = diamOf(0);
const KD = Math.log(DIAM1 / DIAM0) / V_C;
const tOfDiam = (d) => { let lo = 0, hi = 1800; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (diamOf(m) > d) lo = m; else hi = m; } return (lo + hi) / 2; };
// story seconds before contact at video time v (v < V_C)
const TL = []; for (let i = 0; i <= 3900; i++) TL.push(tOfDiam(DIAM0 * Math.exp(KD * i / 100)));
export function storyT(v) {
  if (v >= V_C) return 0;
  const f = clamp(v * 100, 0, 3899.999), k = Math.floor(f);
  return Math.max(0, lerp(TL[k], TL[k + 1], f - k));
}
// story seconds after contact at video time v: the blast front's distance falls evenly in log from 4,448 km (v = V_C) to the far stand
// (150 m) at V_FAR, then on at one steady speed to you at T_END (a slow motion: 150 m in 0.8 s)
// (the first 2 video seconds after contact show its first minute: it sinks visibly while the splash rises; then the front's distance
//  falls evenly in log to the far stand)
const D_FAR = 0.15, V_SPLASH = V_C + 2.0, TAU_S = 60;
const tauOfD = (d) => { let lo = 0, hi = T_BLAST; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (blastAt(m) > d) lo = m; else hi = m; } return (lo + hi) / 2; };
const D_S = blastAt(TAU_S), V_MID = V_C + 4.0, D_MID = 400;
export function blastD(v) {
  if (v < V_C) return D_YOU;
  if (v < V_SPLASH) return blastAt(tauAt(v));
  // (two even-log stretches: it sinks out of sight while the splash crosses ~2,000 mi (41 -> 43), then the wall comes in from 250 mi)
  if (v < V_MID) return Math.exp(lerp(Math.log(D_S), Math.log(D_MID), (v - V_SPLASH) / (V_MID - V_SPLASH)));
  if (v < V_FAR) return Math.exp(lerp(Math.log(D_MID), Math.log(D_FAR), (v - V_MID) / (V_FAR - V_MID)));
  return Math.max(0, D_FAR * (1 - (v - V_FAR) / (T_END - V_FAR)));
}
export function tauAt(v) {
  if (v < V_C) return 0;
  if (v < V_SPLASH) { const u = (v - V_C) / (V_SPLASH - V_C); return TAU_S * u * (0.55 + 0.45 * u); }
  return tauOfD(blastD(v));
}

// ---------------- the Moon at video time v ----------------
export function moonAt(v) {
  const T = storyT(v), tau = tauAt(v);
  const C = centreAt(T, tau);
  const D = Math.hypot(...C);
  const r = rAt(T) - sinkAt(tau);
  return {
    T, tau, C, D, r,
    surf: D - R_M,                                                              // km from you to its nearest point
    diam: 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI,
    el: Math.asin(C[1] / D) * 180 / Math.PI,
    xTide: (D0 / r) ** 3,                                                       // its tide vs a normal one
    v: vAt(Math.max(r, R_C)),
  };
}

// ---------------- the story beats (video s) ----------------
export const B = {
  scream: 0.0,
  screen: 3.0,            // the big screen cuts to the Moon
  quake1: 3.0,            // the first jolt: the rows stagger, drinks fly, players go down
  sea: 4.0,               // the sea pours in through the open end (from the left) and across the pitch
  mast1: 9.0,             // a second quake: the floodlight mast behind the far stand's left end bends and crashes onto its roof
  crack: 12.0,            // a bright crack runs across its face
  split: 15.0,            // it splits: the crack opens into a chasm, the two sides shift, dust along it
  quake3: 18.0,           // the big quake: the far stand's lights and the city go out in a wave
  screenFall: 20.5,       // the big screen tears off the roof and falls into the stand in sparks
  climb: 23.0,            // the water at the lower rows: people come up the steps past you
  day: 24.0,              // its light turns night into day (24 -> 28)
  roof: 30.0,             // a quake tears the far stand's roof down in pieces
  rubble: 33.0,           // rock lifts off its lower face and streams down toward the horizon, glowing as it hits the air
  mast2: 36.0,            // the floodlight mast over your section bends and falls past the lens
  contact: V_C,           // contact (behind the horizon): the white-hot line
  far: V_FAR,
};

// ---------------- the white at the end ----------------
export function whiteAt(v) { return smooth(T_END - 0.05, T_END + 0.08, v); }

// ---------------- the counter ----------------
const mmss = (T) => { const t = Math.max(0, Math.ceil(T - 1e-6)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export function counterAt(v) {
  if (v < V_C) return { label: 'MOON HITS IN', value: mmss(storyT(v)) };
  if (v < V_C + 0.6) return { label: 'MOON HITS IN', value: '00:00' };
  const L = 'THE BLAST HITS YOU IN';
  if (v >= T_END) return { label: L, value: '00:00.000' };
  const T = T_BLAST - tauAt(v);
  if (T >= 1) return { label: L, value: mmss(T) };
  if (T > 0.1) { const t = Math.ceil(T * 10 - 1e-6) / 10; return { label: L, value: `00:0${t.toFixed(1)}` }; }
  const t = Math.max(0.001, Math.ceil(T * 1000 - 1e-6) / 1000); return { label: L, value: `00:0${t.toFixed(3)}` };
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const lineAt = (v) => {
  if (v < V_C) return `THE MOON IS ${fmt(moonAt(v).surf / 1.609344)} MILES AWAY`;
  if (v < V_C + 0.6) return 'THE MOON IS 0 MILES AWAY';
  const d = blastD(v) / 1.609344;
  if (v >= T_END) return 'THE BLAST IS 0 FEET AWAY';
  if (d >= 2) return `THE BLAST IS ${fmt(d)} MILES AWAY`;
  return `THE BLAST IS ${fmt(Math.max(0, d * 5280))} FEET AWAY`;
};

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.5;
export const POPS = [
  [5.2, 'THE SEA IS COMING IN'],              // the water pours in from the left and across the pitch (4.4 -> 8.5)
  [15.0, 'IT’S BREAKING APART'],              // the crack opens into a chasm (15.0 -> 17)
  [39.2, 'IT TOUCHED DOWN'],                  // the white-hot line on the horizon (39.0 ->)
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
// (the numbers: physics.mjs / tools: node -e "import('./src/timeline.js').then(m => m.report())")
export const CAPTIONS = [
  [6.8, 9.6, 'Its pull on the sea is now 10,000 times a normal tide.'],
  [9.9, 12.6, 'It lands 2,760 miles from you, at 22,000 mph.'],
  [16.6, 19.6, 'Its pull lifts the ground under you a mile: every fault snaps.'],
  [25.8, 28.6, 'Its light is now 2,500 times a full Moon’s: night turns to day.'],
  [40.8, 44.0, 'It hits harder than every nuke on Earth, 300 billion times over.'],
];
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPTIONS) {
    if (v >= a - 0.01 && v <= b + 0.01) {
      const fadeIn = clamp((v - a) / 0.2), fadeOut = clamp((b - v) / 0.2);
      return { text, alpha: Math.min(fadeIn, fadeOut), rise: (1 - fadeIn) * 14, a };
    }
  }
  return null;
}
// the numbers each caption quotes, at the moment it goes up
export function report() {
  const P2 = (3 * Math.cos(TH) ** 2 - 1) / 2;
  for (const [a, , text] of CAPTIONS) {
    const m = moonAt(a);
    const W = (MM / ME) * (R_E / m.r) ** 3 * R_E * P2;
    console.log(a.toFixed(1), `T=${(m.T / 60).toFixed(2)} min`, `diam ${m.diam.toFixed(1)}`, `tide x${Math.round(m.xTide)}`, `ground ${(0.6 * W / 1.609).toFixed(2)} mi`, `light x${Math.round((m.diam / 0.518) ** 2)}`, '|', text);
  }
  for (const v of [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 38, 38.9]) { const m = moonAt(v); console.log(`v ${v}: ${counterAt(v).value} ${lineAt(v)} diam ${m.diam.toFixed(1)} el ${m.el.toFixed(1)} bottom ${(m.el - m.diam / 2).toFixed(1)}`); }
  for (const v of [39.0, 39.6, 40, 41, 42, 43, 44, 45, 45.6, 46, 46.3]) console.log(`v ${v}: ${counterAt(v).label} ${counterAt(v).value} | ${lineAt(v)} | moon el ${moonAt(v).el.toFixed(1)} top ${(moonAt(v).el + moonAt(v).diam / 2).toFixed(1)}`);
  console.log(`Roche T ${(T_ROCHE / 60).toFixed(1)} min, lift-off T ${(T_LIFT / 60).toFixed(1)} min, blast ${T_BLAST.toFixed(0)} s`);
}

// ---------------- the state at video time v ----------------
export function state(v) {
  const s = { v, k: 0, lv: v, dur: DUR[0] };
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.75, 5.15, v);
  s.lineK = 1;
  s.m = moonAt(v);
  return s;
}
export { lerp, smooth, clamp, keys };
