// "What if you were 1 trillion times lighter?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// Numbers: physics.mjs (node physics.mjs) and BEATS.md. You keep your size and shape; your mass drops N times.
import { smooth, clamp, lerp, mono } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.75;

// ---- the counter: how many times lighter (log10 N) ----
export const V_LIFT = 6.23;          // x824: lighter than air, you float for good
export const V_K3 = 6.5;             // x1,000 reached (held)
export const V_R6 = [18.9, 19.9];    // race to x1,000,000
export const V_R9 = [30.0, 30.9];    // race to x1,000,000,000
export const V_R12 = [32.4, 33.3];   // race to x1,000,000,000,000
const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export function logN(v) {
  if (v < V_K3) return 1 + 2 * Math.max(v, -2) / V_K3;
  if (v < V_R6[0]) return 3;
  if (v < V_R6[1]) return 3 + 3 * ease((v - V_R6[0]) / (V_R6[1] - V_R6[0]));
  if (v < V_R9[0]) return 6;
  if (v < V_R9[1]) return 6 + 3 * ease((v - V_R9[0]) / (V_R9[1] - V_R9[0]));
  if (v < V_R12[0]) return 9;
  if (v < V_R12[1]) return 9 + 3 * ease((v - V_R12[0]) / (V_R12[1] - V_R12[0]));
  return 12;
}
export const timesAt = (v) => Math.pow(10, logN(v));

// ---- the big beats (video seconds), shared by the picture and the sound ----
export const B = {
  scream: 0.2,
  grabMiss: 0.7,         // a man lunges for you and misses
  kneel: 1.55,           // the lull: you stop and get to your knees
  friendGrab: 1.95,      // your friend takes your wrist in both hands
  lift: 2.5,             // gust 2 lifts you off the ground
  dragEnd: 4.05,         // your friend has been pulled 3.6 m down the street
  sag: 4.2,              // the lull: you sag
  touch: 4.45,           // your feet touch the cobbles
  tearLoose: 5.1,        // gust 3 tears you out of their hands
  ankle: 5.65,           // your friend catches your ankle
  shoeOff: 8.4,          // your friend's grip slips: your sneaker comes off
  win1: 10.0,            // first-floor window: a woman catches your hand
  win1Slip: 10.8,
  puff: 11.3,            // a puff pushes you against the wall, and off it
  wall: 11.75,
  win2: 12.7,            // second floor: a man grabs your hood
  win2Slip: 13.3,
  aerial: 15.4,          // you grab the TV aerial on the roof edge
  roofSeen: 16.2,        // the roof gust comes: a tile flips, the weathervane spins
  roofWind: 16.9,        // it hits: the aerial bends
  aerialSlip: 17.8,
  lapse: 19.0,           // TIME-LAPSE: the climb (slow, then fast)
  cloudIn: 21.55, cloudOut: 21.95,   // through the cloud (the scene changes inside it)
  jetSeen: 22.35,        // the airliner, small, coming at you
  jetBlast: 24.0,        // its engine passes you: the blast spins you
  balloonSeen: 26.3,     // a weather balloon above you
  balloonBox: 27.55,     // you reach its box
  burst: 28.2,           // the balloon bursts (34 km)
  stop50: 29.7,          // you stop 50 km up
  space: 30.0,           // up again, to the edge of space
  push: 32.5,            // sunlight starts to push you up through the last thin air (time-lapse)
  issSeen: 33.7,         // the Space Station, far off, coming at you (slow motion from here)
  catch: 35.3,           // an astronaut on its robot arm catches your wrist
  release: 37.0,         // he lets go: you fall behind the station
  sunset: 37.85,         // TIME-LAPSE: the Sun sets behind the Earth: night, nothing pushes you
  sunrise: 39.0,         // the Sun comes up over the Earth's edge: its light hits you
  away: 39.4,            // sunlight takes you out of the air: the Earth falls away
  moon: 43.6,            // the Moon at its closest (half the frame)
  tumble: 44.0,          // you tumble from here to the end
  glare: 47.0,           // the Sun's glare comes round your head
};
export const T_END = 48.0;           // full white
export const T_SWITCH = Math.round((T_END + 0.1) * 60) / 60;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const SCENE_SWITCH = 21.75;   // street scene -> sky/space scene (inside the cloud)

// ---- height above the ground (m) through the time-lapse, and the speed in the last step ----
// (story numbers from physics.mjs: 50.1 km at x1e6, 96.8 km at x1e9)
const ALT_A = [[17.8, 13.9], [18.95, 19.5], [19.6, 27], [20.1, 65], [20.6, 190], [21.1, 520], [21.55, 1100], [21.75, 1450]];
const ALT_B = [[21.751, 2150], [22.05, 2700], [22.55, 10600], [22.65, 11000], [25.5, 11050], [26.2, 22000], [26.9, 32800], [28.2, 34200],
  [28.9, 44000], [29.7, 49800], [30.0, 50100], [30.4, 62000], [30.9, 88000], [31.3, 96500], [32.5, 96800],
  // (x1e12: sunlight pushes you up through the last thin air to the Space Station's height, ~80 days in time-lapse; held
  // there while the station passes, then on up)
  [33.1, 150000], [33.55, 398000], [34.0, 412000], [35.3, 415000], [37.0, 418000], [39.4, 428000]];
const LA = [ALT_A.map((k) => k[0]), ALT_A.map((k) => Math.log(k[1]))], LB = [ALT_B.map((k) => k[0]), ALT_B.map((k) => Math.log(k[1]))];
export function altAt(v) {
  // (street: carried off over the roofs, then the climb: slow for its first second so the street still reads, then fast;
  // sky: a quick climb to the airliner's height, held there for the jet (real time), up to the balloon, slowing to a stop
  // at 50 km, then up to 96.8 km, then (sunlight) to the station's height. The speed carries through the keys.)
  if (v <= ALT_A[0][0]) return ALT_A[0][1];
  return Math.exp(v < 21.7505 ? mono(LA[0], LA[1], v) : mono(LB[0], LB[1], v));
}
// distance travelled (m) since sunlight took over, and the speed (m/s), in the last step (from physics.mjs's free flight:
// 1 s 22 km, 29 s the Earth 36 deg wide, 130 s the Moon's distance at 5,900 km/s, ~258 s a dot, hours to 30% of light)
export const STORY5 = [[36.0, 0], [36.6, 5], [39.4, 1], [40.4, 10], [41.4, 30], [42.4, 75], [42.65, 121], [43.25, 129.6], [43.6, 130], [44.25, 130.25], [44.62, 131.6], [45.0, 300], [46.0, 1800], [47.1, 3 * 3600], [48.1, 14.6 * 3600]];
const S5 = STORY5.slice(2), S5T = S5.map((k) => k[0]), S5L = S5.map((k) => Math.log(Math.max(k[1], 1)));
export function storyT5(v) {
  // seconds since you left the air (a monotone cubic in log time: the clock speeds up and slows down smoothly, so the
  // Moon leaves the frame over several frames instead of vanishing in one)
  if (v < B.away) return -1;
  return Math.exp(mono(S5T, S5L, v));
}
const A12 = 46700, C = 2.998e8;
export function speedOf(t) {
  // close to physics.mjs's integration: a = 46.7 km/s^2 at first, the Sun's light thinning with distance and with your speed
  if (t <= 0) return 0;
  const vNR = A12 * t;
  const vInf = 0.306 * C;
  return vNR * vInf / Math.pow(Math.pow(vNR, 2.2) + Math.pow(vInf, 2.2), 1 / 2.2);
}
export function distOf(t) {
  // numerical integral of speedOf (cheap: 40 steps in log time)
  if (t <= 0) return 0;
  let d = 0, prev = 0;
  const n = 60;
  for (let i = 1; i <= n; i++) { const tt = t * Math.pow(i / n, 2); d += speedOf((tt + prev) / 2) * (tt - prev); prev = tt; }
  return d;
}

// ---- the line under the counter ----
const fmtInt = (x) => Math.round(x).toLocaleString('en-US');
export function weightText(N) {
  const lb = 154.32 / N;
  if (N >= 1e12 - 1) return 'YOU WEIGH AS MUCH AS A SPECK OF DUST';
  if (N >= 1e9 - 1) return 'YOU WEIGH AS MUCH AS A GRAIN OF SAND';
  if (N >= 1e6 - 1) return 'YOU WEIGH AS MUCH AS A RAINDROP';
  if (lb >= 9.95) return `YOU WEIGH ${fmtInt(lb)} LB`;
  if (lb >= 0.995) return `YOU WEIGH ${lb.toFixed(1)} LB`;
  const oz = lb * 16;
  if (oz >= 9.95) return `YOU WEIGH ${fmtInt(oz)} OZ`;
  if (oz >= 0.995) return `YOU WEIGH ${oz.toFixed(1)} OZ`;
  const d = Math.max(2, Math.ceil(-Math.log10(oz)) + 1);
  return `YOU WEIGH ${oz.toFixed(d)} OZ`;
}
export const V_SPEED = 39.8;          // the line switches to your speed
export function lineAt(v) {
  if (v >= V_SPEED) {
    const t = storyT5(v), s = speedOf(t) * 2.23694;
    if (v >= T_END - 1.4) return 'SPEED: 205,000,000 MPH';
    return `SPEED: ${fmtInt(Math.round(s / 1000) * 1000)} MPH`;
  }
  return weightText(timesAt(v));
}
export function counterAt(v) {
  const L = logN(v);
  const n = Math.pow(10, L);
  const value = L >= 11.9999 ? 'x1,000,000,000,000' : `x${fmtInt(n)}`;
  return { label: 'YOU ARE', value, tail: 'LIGHTER', line: lineAt(v) };
}
// the TIME-LAPSE tag: on while time is sped up (the climbs, the 80 days in the thin air and the hours to light speed),
// off for the airliner and the rocket, which are shown at their real speed
export const lapseAt = (v) => {
  const on = (a, b) => smooth(a - 0.1, a + 0.15, v) * (1 - smooth(b - 0.15, b + 0.1, v));
  return Math.max(on(B.lapse, 22.6), on(25.5, 33.45), on(37.35, B.glare));
};
// the tag's words: TIME-LAPSE, or SLOW MOTION for the 0.6 s round the airliner's pass and while the Space Station comes
// at you and its astronaut holds you
export function tagAt(v) {
  const slow = Math.max(smooth(23.55, 23.75, v) * (1 - smooth(24.55, 24.75, v)), smooth(33.6, 33.8, v) * (1 - smooth(37.0, 37.2, v)));
  const lap = lapseAt(v);
  return slow > lap ? { a: slow, text: 'SLOW MOTION' } : { a: lap, text: 'TIME-LAPSE' };
}
// ---- popups (a phrase, never a number); never with a caption ----
export const BEATS = [
  { v: 6.6, say: 'LIGHTER THAN AIR' },
  { v: 19.1, say: 'LIGHT AS A RAINDROP' },
  { v: 39.2, say: 'PUSHED BY SUNLIGHT' },
];
export const POP = 1.7;
export function popupAt(v) {
  let b = null;
  for (const x of BEATS) if (v >= x.v && v < x.v + POP) b = x;
  return b ? { say: b.say, dt: v - b.v } : null;
}
// ---- captions (one at a time, none while the title or a popup is up) ----
export const CAPTIONS = [
  [4.85, 6.4, 'A 10 mph breeze now blows you away.'],
  [8.45, 10.9, 'You weigh less than the air around you. You float up.'],
  [12.9, 15.3, 'You weigh 2.5 oz. A puff of air throws you around.'],
  [24.05, 26.3, '7 miles up, a jet’s blast spins you like a leaf.'],
  [28.45, 30.6, 'You stop 30 miles up, higher than any jet can fly.'],
  [30.95, 32.35, 'You float up to 60 miles: the edge of space.'],
  [35.3, 37.45, 'An astronaut catches you at 16,000 mph. You feel nothing.'],
  [37.75, 38.95, 'In Earth’s shadow, sunlight can’t push you.'],
  [40.95, 42.8, 'Sunlight pushes you 5,000 times harder than gravity.'],
  [42.9, 44.85, 'You pass the Moon in 2 minutes.'],
  [45.05, 47.1, 'You leave the Solar System at 30% of light speed.'],
];
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPTIONS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.22, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.22, v)) * 12 };
  return null;
}

export function state(v) {
  const s = { v };
  s.L = logN(v);
  s.N = Math.pow(10, s.L);
  s.title = 1 - smooth(4.45, 4.85, v);
  s.flash = smooth(T_END - 0.42, T_END, v);
  s.tag = tagAt(v);
  s.lapse = s.tag.a;
  return s;
}
export { lerp, smooth, clamp };
