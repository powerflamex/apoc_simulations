// "What if Earth split in half?" ONE spot: you and a crowd on a terrace at the top of a wide flight of steps, looking down
// your avenue. The cut runs straight across it 40 m ahead of you; the avenue carries on up the hill opposite, on the other half.
// The halves fly apart, slow under their own pull, and come back: the far half of your own avenue is what comes at you.
// Everything is a function of VIDEO time v. The numbers are physics.mjs's (BEATS.md has the table and the vetoes):
//   each half brakes at 4.73 m/s2 (the real Earth, heavy core and all), so a 10-minute round trip means they part at 2.68 km/s,
//   turn round 396 km (246 miles) apart and meet again at 2.68 km/s = 6,000 mph.
// The clock: the first two seconds are slowed (the gap goes 20 m -> a mile in 0.6 real seconds), then a time-lapse out to the
// turn-round (0:20) and back, slowing into the last real second, which is shown in slow motion (TAG says which).
import { smooth, clamp, lerp } from './util.js';
import { youPathAt, YOU_X } from './youpath.js';

export const STORY_START = 0;
export const CAM_Z = 7.5;                        // where the camera stands (layout.js)
export const CUT_Z = -37;                      // the cut across the avenue (40 m from you)
export const T_END = 46.4;                     // the road ends meet at your feet: the white (the loop point) starts here
export const VIDEO_DURATION = 47.0;
export const V_SLOW = 39.0;                    // people and fire slow down from here (the last real second and a half)
export const LOOP = 0;
export const DUR = [VIDEO_DURATION + 0.3];

// ---------------- the physics ----------------
export const TRIP = 600;                       // s
const A_REL = 9.46, FALL = 2.15e-7;            // closing rate (m/s2) and how fast the pull fades with the gap (per m)
const W0 = Math.sqrt(A_REL * FALL);
export const V0 = (W0 / FALL) * Math.tanh(W0 * TRIP / 2);        // 2,677 m/s
// how far apart the halves are T seconds after the split (m), and how fast the gap is changing (m/s)
export const gapAt = (T) => { const t = Math.min(T, TRIP - T); return t <= 0 ? 0 : V0 / W0 * Math.sinh(W0 * t) - (Math.cosh(W0 * t) - 1) / FALL; };
export const speedAt = (T) => { const t = Math.min(T, TRIP - T); return V0 * Math.cosh(W0 * t) - W0 / FALL * Math.sinh(W0 * t); };
export const GAP_MAX = gapAt(TRIP / 2);        // 396 km

// ---------------- the clock: story seconds since the split at video time v ----------------
// knots [v, T] going out, [v, seconds left] coming back; interpolated (monotone cubic) on a log scale mirrored at the turn-round.
// The turn is a beat: the gap rounds to 246 miles from 04:50 before to 04:50 after (T 290.5 .. 309.5), spread over 1.4 s.
// The way back is laid out by distance: the gap shrinks 1.6x every two seconds from 0:21 to 0:39 (so the far half looks a
// third bigger every two seconds), then the last two seconds of story time in slow motion.
const OUT = [[0, 20 / V0], [1, 0.067], [2, 0.6], [4, 5], [6, 24], [8, 62], [10, 112], [15, 200], [19.6, 290.5], [20.3, 300]];
const leftOfGap = (g) => { let lo = 0, hi = TRIP / 2; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (gapAt(m) < g) lo = m; else hi = m; } return (lo + hi) / 2; };
const BACK_GAP = [[23, 247e3], [25, 154e3], [27, 96e3], [29, 60e3], [31, 37.6e3], [33, 23.5e3], [35, 14.7e3], [37, 9.2e3], [39, 5.7e3], [40, 3.6e3], [41, 2.2e3], [42, 1150], [43, 560], [44, 240], [45, 90], [45.7, 30]];
const BACK = [[21.0, 290.5], ...BACK_GAP.map(([v, g]) => [v, leftOfGap(g)])];
const U300 = Math.log(300);
const KV = [], KU = [];
for (const [v, T] of OUT) { KV.push(v); KU.push(Math.log(T)); }
for (const [v, L] of BACK) { KV.push(v); KU.push(2 * U300 - Math.log(L)); }
const KM = (() => {                                              // Fritsch-Carlson slopes
  const n = KV.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((KU[i + 1] - KU[i]) / (KV[i + 1] - KV[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return m;
})();
const V_LAST = BACK[BACK.length - 1][0], L_LAST = BACK[BACK.length - 1][1];
export function storyT(v) {
  if (v >= T_END) return TRIP;
  if (v >= V_LAST) return TRIP - L_LAST * (T_END - v) / (T_END - V_LAST);       // the last 30 m at a steady speed
  v = Math.max(0, v);
  let i = 0; while (i < KV.length - 2 && v > KV[i + 1]) i++;
  const h = KV[i + 1] - KV[i], t = (v - KV[i]) / h, t2 = t * t, t3 = t2 * t;
  const u = (2 * t3 - 3 * t2 + 1) * KU[i] + (t3 - 2 * t2 + t) * h * KM[i] + (-2 * t3 + 3 * t2) * KU[i + 1] + (t3 - t2) * h * KM[i + 1];
  return u <= U300 ? Math.exp(u) : TRIP - Math.exp(2 * U300 - u);
}
export const rateAt = (v) => (storyT(v + 0.02) - storyT(Math.max(0, v - 0.02))) / (v < 0.02 ? v + 0.02 : 0.04);   // story s per video s
// the clock people, cars, fire and water move on: the video's own (nobody races in the time-lapse), slowed for the last second
export function motionT(v) {
  if (v <= V_SLOW) return v;
  const a = V_SLOW, b = V_SLOW + 2.0, lo = 0.3;                  // 1x -> 0.3x over two seconds, then held
  if (v < b) { const u = (v - a) / (b - a); return a + (b - a) * (u - (1 - lo) * (u * u * u - u * u * u * u / 2)); }
  return a + (b - a) * (1 - (1 - lo) / 2) + (v - b) * lo;
}

// ---------------- the edge: slabs of your half break off and go into the gap, nearer each time ----------------
// [x0, x1, z0 (gap side), z1 (your side), fall time (video s)]. Columns: L (the left-hand buildings, x < -8.5), C (the roadway
// and the pools), R (the right-hand buildings).
const XL = -8.5, XR = 8.5, XW = 60;
export const SLABS = [
  { x0: XL, x1: XR, z0: CUT_Z, z1: -22, t: 6.2, tag: 'C1' },          // the road, a pool, the kiosk and the column: the edge is 25 m off
  { x0: XR, x1: XW, z0: CUT_Z, z1: -20.5, t: 8.6, tag: 'R1' },        // the stone block on the right goes with it
  { x0: -4, x1: 4, z0: -22, z1: -20.6, t: 12.3, tag: 'C1b' },         // the next pool's wall: it pours over the edge
  { x0: -XW, x1: XL, z0: CUT_Z, z1: -21, t: 16.3, tag: 'L1' },        // the tower on the left leans (from 0:14.9) and goes over
  { x0: XL, x1: -4, z0: -22, z1: -12, t: 18.5, tag: 'C2' },           // 15 m: the foot of the steps
  { x0: -4, x1: 4, z0: -20.6, z1: -12, t: 18.75, tag: 'C2' },
  { x0: 4, x1: XR, z0: -22, z1: -12, t: 18.6, tag: 'C2' },
  { x0: XR, x1: XW, z0: -20.5, z1: -9, t: 20.8, tag: 'R2' },
  { x0: -XW, x1: XL, z0: -21, z1: -9, t: 22.8, tag: 'L2' },
  { x0: XL, x1: XR, z0: -12, z1: -6.9, t: 24.6, tag: 'C3' },          // 10 m: the lower steps
  { x0: XL, x1: XR, z0: -6.9, z1: -2.9, t: 26.9, tag: 'C4' },         // 6 m
  { x0: -XW, x1: XL, z0: -9, z1: -2.9, t: 27.7, tag: 'L3' },
  { x0: XR, x1: XW, z0: -9, z1: -2.9, t: 28.5, tag: 'R3' },
  { x0: -XW, x1: XW, z0: -2.9, z1: 0.1, t: 32.6, tag: 'T1' },         // the top steps: 3 m
  { x0: -XW, x1: XW, z0: 0.1, z1: 2.0, t: 38.9, tag: 'T2' },          // at your feet
  { x0: -XW, x1: XW, z0: 2.0, z1: 70, t: 1e9, tag: 'rest' },          // what is left: where you stand
];
export const TILT_LEAD = 1.3;                                         // cracks open this long before a slab goes
export const RET_END = 39.0;                                          // how far the edge has walked by the end (m)
// the edge straight ahead of you (world z) at v
export function edgeZ(v) {
  let z = CUT_Z;
  for (const s of SLABS) if (s.x0 < -0.85 && s.x1 > -0.85 && v >= s.t + 0.25) z = Math.max(z, s.z1);
  return z;
}
// the same edge, moving smoothly (each slab's retreat spread over 1.6 s): what the far wall's picture is scaled by
export function edgeSmooth(v) {
  let z = CUT_Z, prev = CUT_Z;
  for (const s of SLABS) if (s.x0 < -0.85 && s.x1 > -0.85 && s.t < 1e8) { z += (s.z1 - prev) * smooth(s.t, s.t + 1.6, v); prev = s.z1; }
  return z;
}
// the far half's own edge has crumbled the same way while it was away (in its own frame: metres back from its cut)
export const V_FAR_RET = 10.5;
export const farRet = (v) => (v >= V_FAR_RET ? RET_END : 0);
// where the far half is: how far it has been carried along -z (m). (Once the deep faces meet the two streets keep closing at
// the same speed until their crumbled ends touch: 79 m more, 0.03 s. Folded in while it is hundreds of km off.)
export const farShift = (v) => gapAt(storyT(v)) - 2 * RET_END * smooth(14, 24, v);
// the distance between your edge and its edge, straight ahead of you (m)
export const lipGap = (v) => farShift(v) + farRet(v) + (edgeZ(v) - CUT_Z);

// ---------------- you (youpath.js plans your steps on the motion clock) ----------------
export { YOU_X };
export const youZ = (v) => youPathAt(motionT(v)).z;

// ---------------- the story beats (video s) ----------------
export const B = {
  wind: 2.2,             // the air starts pouring into the gap: papers, hats, umbrellas, the fountains bend
  cars: 3.6,             // the wind drags the cars down the street to the edge, one by one
  slab1: SLABS[0].t,     // the road, the pool and the clock tower go into the gap
  pool: 12.3,            // the pools pour over the edge and boil away
  glow: 7.0,             // the gap glows from below
  fount: 8.6,            // the first molten rock comes up out of the gap
  lean: 14.9,            // the tower on the left starts to lean
  tower: SLABS.find((q) => q.tag === 'L1').t,
  flee: 18.3,            // the crowd on the steps runs up them and past the camera
  run: 26.4,             // the crowd on the terrace turns and runs past the camera
  back: 30.0,            // the far half shows again
};
// molten rock thrown up out of the gap that lands on your street: [lands at, x, z, size]: each nearer than the last
export const BOMBS = [
  { t: 10.8, x: 7.0, z: -19.0, big: 1.25, fly: 2.3 },
  { t: 13.4, x: 0.3, z: -16.6, big: 1.1, fly: 2.3 },          // into the pool that is pouring over the edge: a burst of steam
  { t: 21.4, x: 4.0, z: -9.5, big: 1.0, fly: 2.4 },
  { t: 23.4, x: 1.9, z: -2.0, big: 0.9, fly: 2.4 },
  { t: 31.6, x: 1.5, z: 0.3, big: 0.75, fly: 2.4 },
  { t: 35.7, x: 0.0, z: 0.9, big: 0.6, fly: 2.4 },
];

// ---------------- the white at the end ----------------
export function whiteAt(v) { return smooth(T_END - 0.02, T_END + 0.13, v); }

// ---------------- the counter: one countdown, to the moment the halves meet ----------------
const two = (n) => String(n).padStart(2, '0');
export function counterAt(v) {
  const label = 'THE HALVES SLAM SHUT IN';
  const left = Math.max(0, TRIP - storyT(v));
  if (v >= T_END) return { label, value: '00:00.000' };
  if (rateAt(v) > 3) { const t = Math.ceil(left - 1e-6); return { label, value: `${two(Math.floor(t / 60))}:${two(t % 60)}` }; }
  if (left < 0.1) return { label, value: `00:00.${String(Math.ceil(left * 1000 - 1e-6)).padStart(3, '0')}` };
  const c = Math.min(59999, Math.ceil(left * 100 - 1e-6)), s = Math.floor(c / 100);
  return { label, value: `${two(Math.floor(s / 60))}:${two(s % 60)}.${two(c % 100)}` };
}
// the one line under the counter: how far away the other half is (it climbs to 246 miles at 05:00, holds, and falls to 0)
export function lineAt(v) {
  const d = Math.max(0, lipGap(v)), mi = d / 1609.344;
  if (v >= T_END) return 'OTHER HALF: 0 FEET AWAY';
  if (mi >= 10) return `OTHER HALF: ${Math.round(mi)} MILES AWAY`;
  if (mi >= 0.1) return `OTHER HALF: ${mi.toFixed(1)} MILES AWAY`;
  return `OTHER HALF: ${Math.round(d * 3.28084)} FEET AWAY`;
}
export const tagAt = (v) => { const r = rateAt(v); return r > 1.6 ? 'TIME-LAPSE' : r < 0.7 ? 'SLOW MOTION' : ''; };

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.4;
export const V_TURN = 19.6;                    // the gap reaches 246 miles: IT STOPS (the clock passes 05:00 at 0:20.3)
export const POPS = [
  [5.0, 'THE AIR POURS IN'],
  [9.4, 'THE GAP SPITS FIRE'],
  [14.6, 'THE EDGE WALKS TO YOU'],
  [V_TURN, 'THE HALVES STOP'],
  [36.0, 'THE OTHER HALF RETURNS'],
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
  [6.6, 9.2, 'The gap is empty space. Your air rushes into it at 600 mph.'],
  [11.0, 14.4, 'Molten rock from 40 miles down lands on your street.'],
  [16.2, 19.4, 'No rock can hold up a cliff 4,000 miles tall. It crumbles toward you.'],
  [21.2, 25.2, 'At 246 miles, gravity stops the two halves. Now they fall back together.'],
  [27.5, 30.6, 'Nothing is left to run on. The edge is 6 m from you.'],
  [31.9, 35.8, 'Half the planet is falling back at you, faster every second.'],
  [37.6, 40.8, 'That tower stood at the end of your street 10 minutes ago.'],
  [41.4, 45.9, 'The halves slam shut at 6,000 mph. On you.'],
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
  const s = { v, dur: DUR[0] };
  s.T = storyT(v);
  s.rate = rateAt(v);
  s.av = motionT(v);
  s.gap = gapAt(s.T);
  s.shift = farShift(v);
  s.lip = lipGap(v);
  s.edge = edgeZ(v);
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.6, 4.95, v);
  s.lineK = smooth(4.9, 5.3, v);
  return s;
}
export { lerp, smooth, clamp };
