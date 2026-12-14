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
export const V_WALL = 41.0;                   // the wall of rock and fire is 30 km off and comes in (one steady approach)
export const T_END = 46.0;                    // it reaches you: full white just after
export const VIDEO_DURATION = 46.6;           // the white clears to frame 0 over the last 0.45 s (the loop)
export const LOOP = VIDEO_DURATION - T_END;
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
const sinkAt = (tau) => (tau <= 0 ? 0 : V_HIT * tau * (1 - Math.min(tau, 600) / 1200));
// the wall's distance (km) from 0:41: 30 km, coming in (one steady-looking approach: it crosses the city ~0:44.5, the far stand ~0:45.7)
export const D_WALL0 = 30;
export const V_FAR = V_WALL + (T_END - V_WALL) * (1 - Math.pow(0.12 / D_WALL0, 1 / 2.2));   // the wall at the far stand (~0:45.6)
export const wallD = (v) => (v < V_WALL ? 1e9 : D_WALL0 * Math.pow(Math.max(0, 1 - (v - V_WALL) / (T_END - V_WALL)), 2.2));
export const centreAt = (T, tau = 0) => { const r = rAt(T) - sinkAt(tau); return [r * NJ[0], -R_E + r * NJ[1], r * NJ[2]]; };

// ---------------- the pace ----------------
const diamOf = (T) => { const C = centreAt(T), D = Math.hypot(...C); return 2 * Math.asin(Math.min(1, R_M / D)) * 180 / Math.PI; };
const DIAM0 = diamOf(1800), DIAM1 = diamOf(0);
const KD = Math.log(DIAM1 / DIAM0) / V_C;
const tOfDiam = (d) => { let lo = 0, hi = 1800; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (diamOf(m) > d) lo = m; else hi = m; } return (lo + hi) / 2; };
// story seconds before contact at video time v (v < V_C)
const TL = []; for (let i = 0; i <= 3900; i++) TL.push(tOfDiam(DIAM0 * Math.exp(KD * i / 100)));
const tLog = (v) => { const f = clamp(v * 100, 0, 3899.999), k = Math.floor(f); return Math.max(0, lerp(TL[k], TL[k + 1], f - k)); };
// (from 0:36.5 the last ~70 s are drawn out over 2.5 s, so the rock that comes off it can be seen hitting first: T = 3 s at ~0:38.1)
const V_LATE = 36.5, T_LATE = tLog(V_LATE);
export function storyT(v) {
  if (v >= V_C) return 0;
  if (v < V_LATE) return tLog(v);
  if (v < V_C - 0.05) return Math.exp(lerp(Math.log(T_LATE), Math.log(0.5), (v - V_LATE) / (V_C - 0.05 - V_LATE)));
  return 0.5 * (V_C - v) / 0.05;
}
// story seconds after contact at video time v: the blast front's distance falls evenly in log from 4,448 km (v = V_C) to the far stand
// (150 m) at V_FAR, then on at one steady speed to you at T_END (a slow motion: 150 m in 0.8 s)
// story seconds after contact: 0:39 -> 0:41 the counter races down to the last 3 s (the blast far beyond the horizon, a rising glow);
// from 0:41 the wall is 30 km off and its last 3 s are drawn out over 5 s (the front at ~10 km/s)
export function tauAt(v) {
  if (v < V_C) return 0;
  if (v < V_WALL) { const u = (v - V_C) / (V_WALL - V_C); return (T_BLAST - D_WALL0 / VS) * u * u * u; }
  return T_BLAST - wallD(v) / VS;
}
export const blastD = (v) => (v < V_C ? D_YOU : v < V_WALL ? blastAt(tauAt(v)) : wallD(v));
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

// ---------------- the Moon as drawn: up to 1.8x its true width and up to 12 degrees lower in the sky early on (it reads on a phone
// and sits just over the far stand on frame 0), 1.25x by contact; the counter and the miles are the true numbers ----------------
export const drawScale = (v) => keys([[0, 1.8], [20, 1.55], [V_C, 1.25]], Math.min(v, V_C));
export const drawDrop = (v) => keys([[0, 12], [V_C, 0]], Math.min(v, V_C));

// ---------------- the story beats (video s) ----------------
export const B = {
  scream: 0.0,
  screen: 3.0,            // the big screen cuts to the Moon
  quake1: 3.0,            // the first jolt: the rows in front stagger, drinks and a phone fly, players go down
  sea: 4.6,               // the sea pours through the open end (frame left) in a white churning wave and across the pitch
  mast1: 9.0,             // a second quake: the floodlight mast at the near left corner buckles and falls across the pitch
  crack: 12.0,            // a bright crack runs across its face
  split: 15.0,            // it splits: the crack opens into a chasm, the two sides shift, dust along it
  quake3: 18.0,           // the big quake: the far stand's lights and the city go out in a wave
  screenFall: 21.0,       // a quake breaks the big screen: it flickers, sparks, goes dark, a leg buckles and it falls into the flood
  climb: 23.4,            // the water at the lower rows: people come up the steps past you
  day: 24.0,              // its light turns night into day (24 -> 28)
  roof: 30.0,             // a quake tears the far stand's roof down in pieces
  rubble: 33.0,           // slabs and rock peel off its lower edge (its near-side rock lifts off 2.4 min out), each seen leaving
  mast2: 36.0,            // the floodlight mast over your section bends and falls past the lens onto the pitch
  contact: V_C,           // contact (behind the horizon): the white-hot line
  wall: V_WALL,
};

// ---------------- the white at the end ----------------
export function whiteAt(v) { return v > T_END + 0.12 ? 1 - smooth(T_END + 0.12, VIDEO_DURATION - 0.02, v) : smooth(T_END - 0.06, T_END + 0.06, v); }
// after the white peaks the picture is frame 0's (the loop)
export const sceneV = (v) => (v > T_END + 0.12 ? 0 : v);

// ---------------- the counter ----------------
const mmss = (T) => { const t = Math.max(0, Math.ceil(T - 1e-6)); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
export function counterAt(v) {
  if (v < V_C) return { label: 'MOON HITS IN', value: mmss(storyT(v)) };
  if (v < V_C + 0.6) return { label: 'MOON HITS IN', value: '00:00' };
  const L = 'THE BLAST REACHES YOU IN';
  if (v >= T_END) return { label: L, value: '00:00' };
  return { label: L, value: mmss(T_BLAST - tauAt(v)) };
}
const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const lineAt = (v) => {
  if (v < V_C) return `THE MOON IS ${fmt(moonAt(v).surf / 1.609344)} MILES AWAY`;
  if (v < V_C + 0.6) return 'THE MOON IS 0 MILES AWAY';
  const d = blastD(v) / 1.609344;
  if (v >= T_END) return 'THE BLAST IS 0 FEET AWAY';
  if (d >= 2) return `THE BLAST IS ${fmt(d)} MILES AWAY`;
  return `THE BLAST IS ${fmt(Math.max(0, Math.round(d * 5280 / 10) * 10))} FEET AWAY`;
};

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.5;
export const POPS = [
  [5.4, 'THE SEA IS COMING IN'],              // the wave pours through the open end and across the pitch (4.6 -> 9)
  [15.0, 'IT’S BREAKING APART'],              // the crack opens into a chasm, a slab of its edge comes loose (15.0 -> 17)
  [39.1, 'IT TOUCHED DOWN'],                  // the white-hot line on the horizon (39.0 ->)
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
  [7.0, 9.9, 'Its pull on the sea is 10,000 times a normal tide.'],
  [16.6, 19.6, 'It will hit at 22,000 mph.'],
  [25.8, 28.6, 'Its light is 2,500 times a full Moon’s.'],
  [36.6, 38.95, 'Pieces bigger than cities hit first.'],
  [40.7, 43.0, 'It hits harder than every nuke on Earth, 300 billion times over.'],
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
