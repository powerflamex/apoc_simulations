// "What if you were 1 trillion times lighter?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// Numbers: physics.mjs (node physics.mjs) and BEATS.md. You keep your size and shape; your mass drops N times.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.75;

// ---- the counter: how many times lighter (log10 N) ----
export const V_LIFT = 6.23;          // x824: lighter than air, you float for good
export const V_K3 = 6.5;             // x1,000 reached (held)
export const V_R6 = [15.8, 17.0];    // race to x1,000,000
export const V_R9 = [25.0, 26.2];    // race to x1,000,000,000
export const V_R12 = [33.0, 34.2];   // race to x1,000,000,000,000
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
  grabMiss: 1.3,         // a man lunges for you and misses
  friendCatch: 2.6,      // your friend catches your hand
  tearLoose: 5.1,        // the gust tears you loose
  ankle: 5.55,           // your friend grabs your ankle
  calm: 5.6,             // the gust dies: still air in the street
  shoeOff: 8.4,          // your friend's grip slips: your sneaker comes off
  win1: 9.9,             // first-floor window: a woman catches your hand
  win1Slip: 10.75,
  win2: 12.0,            // second floor: a man grabs your hood
  win2Slip: 12.6,
  aerial: 13.55,         // you grab the TV aerial on the roof edge
  roofWind: 14.3,        // the wind above the roofs catches you: the aerial bends
  aerialSlip: 15.0,
  lapse: 15.9,           // TIME-LAPSE: you shoot up
  cloudIn: 17.55, cloudOut: 17.95,   // through the cloud (the scene changes inside it)
  jet: 19.5,             // the airliner's nose enters the frame
  wake: 20.85,           // its wake spins you
  jetStream: 22.0,       // the jet stream carries you sideways
  stop50: 24.0,          // you stop 50 km up
  space: 26.2,           // you rise again to the edge of space
  meteor: 29.7,          // a shooting star burns up below you
  push: 34.4,            // sunlight starts to push you
  iss: 35.75,            // the Space Station whips past
  away: 36.4,            // the Earth falls away
  moon: 40.8,            // the Moon at its closest (half the frame)
  glare: 44.3,           // the Sun's glare comes round your head
};
export const T_END = 45.55;          // full white
export const T_SWITCH = Math.round((T_END + 0.1) * 60) / 60;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const SCENE_SWITCH = 17.75;   // street scene -> sky/space scene (inside the cloud)

// ---- height above the ground (m) through the time-lapse, and the speed in the last step ----
// (story numbers from physics.mjs: 50.1 km at x1e6, 96.8 km at x1e9)
export function altAt(v) {
  const K = [[15.9, 22], [16.6, 150], [17.3, 700], [17.75, 1350], [17.751, 2150], [18.2, 2700], [19.4, 10500], [20.9, 11300], [22.0, 12500], [23.4, 38000], [24.2, 48500], [25.0, 50100],
    [25.6, 52000], [26.6, 70000], [27.6, 92000], [28.4, 96500], [33.0, 96800]];
  if (v <= K[0][0]) return K[0][1];
  for (let i = 0; i < K.length - 1; i++) if (v <= K[i + 1][0]) {
    const u = (v - K[i][0]) / (K[i + 1][0] - K[i][0]);
    const s = u * u * (3 - 2 * u);
    return Math.exp(lerp(Math.log(K[i][1]), Math.log(K[i + 1][1]), s));
  }
  return 96800;
}
// distance travelled (m) since sunlight took over, and the speed (m/s), in the last step (from physics.mjs's free flight:
// 1 s 22 km, 29 s the Earth 36 deg wide, 130 s the Moon's distance at 5,900 km/s, ~258 s a dot, hours to 30% of light)
export const STORY5 = [[34.4, 0], [35.6, 5], [36.3, 1], [37.4, 10], [38.6, 30], [39.6, 75], [40.2, 129.2], [40.8, 130], [41.4, 130.8], [42.2, 300], [43.2, 1800], [44.3, 3 * 3600], [45.6, 14.6 * 3600]];
export function storyT5(v) {
  // seconds since you left the air (before 36.3: the slow drift, counted as negative "lead-in")
  if (v < 36.3) return -1;
  for (let i = 2; i < STORY5.length - 1; i++) if (v <= STORY5[i + 1][0]) {
    const [a, ta] = STORY5[i], [b, tb] = STORY5[i + 1];
    const u = (v - a) / (b - a);
    return Math.exp(lerp(Math.log(Math.max(ta, 1)), Math.log(tb), u));
  }
  return 14.6 * 3600;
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
export const V_SPEED = 37.0;          // the line switches to your speed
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
// the TIME-LAPSE tag (from the race to a million until the glare)
export const lapseAt = (v) => smooth(B.lapse - 0.1, B.lapse + 0.2, v) * (1 - smooth(B.glare - 0.3, B.glare, v));

// ---- popups (a phrase, never a number); never with a caption ----
export const BEATS = [
  { v: 6.6, say: 'LIGHTER THAN AIR' },
  { v: 17.1, say: 'LIGHT AS A RAINDROP' },
  { v: 27.6, say: 'EDGE OF SPACE' },
  { v: 34.3, say: 'PUSHED BY SUNLIGHT' },
];
export const POP = 1.7;
export function popupAt(v) {
  let b = null;
  for (const x of BEATS) if (v >= x.v && v < x.v + POP) b = x;
  return b ? { say: b.say, dt: v - b.v } : null;
}
// ---- captions (one at a time, none while the title or a popup is up) ----
export const CAPTIONS = [
  [4.85, 6.5, 'A 10 mph breeze now blows you away.'],
  [8.45, 10.9, 'You weigh less than the air around you. You float up.'],
  [20.95, 22.75, '7 miles up, a jet’s wake spins you.'],
  [22.95, 24.95, 'You stop 30 miles up, higher than any jet can fly.'],
  [29.45, 32.2, '60 miles up, shooting stars burn up below you.'],
  [36.15, 38.7, 'Sunlight pushes you 5,000 times harder than gravity.'],
  [41.75, 44.2, 'You leave the Solar System at 30% of light speed.'],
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
  s.lapse = lapseAt(v);
  return s;
}
export { lerp, smooth, clamp };
