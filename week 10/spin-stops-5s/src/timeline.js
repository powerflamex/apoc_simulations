// "What if Earth stopped spinning for 5 seconds?" One shot that travels with you. Everything is a function of VIDEO time v.
// The clock (rework, Dec 9): 1.2 s of the avenue at normal speed (story time s from -1.2 to 0: everyone walking, the counter
// EARTH STOPS IN racing down), then the stop as one hard frame at V_STOP, then slow motion that eases off all the way to the
// tower: ~26x at the stop, ~12x from 0:11, ~8x from 0:21, ~5.5x from 0:33 (smoothed; it adds up to exactly 5.00 s).
// The numbers are physics.mjs's: the ground stops dead; you, the crowd, the cars, the train and the air keep going east at
// 465.1 m/s (1,040 mph). You slide (mu 0.6, 5.89 m/s2 lost), so in 5 s you cover 2,252 m: the tower's face stands there.
// Coordinates: x across the avenue (+x = right on screen = south), y up, z along it (-z = east, where you slide).
// "Your frame": you stay at the origin and the camera rides with you; the ground and everything fixed to it is drawn in a
// group shifted by S(s), so a thing D metres down the avenue sits at z = S(s) - D.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const V0 = 465.1;                        // m/s: the equator's speed (2 pi R / 23 h 56 min)
export const MPH = 2.23694;
export const MU = 0.6, G = 9.81, DEC = MU * G;  // you slide and tumble on the road
export const WALK = 1.4;                        // m/s: your walking pace before the stop
export const T_END = 5.0;                       // story s: you reach the tower
export const V_STOP = 1.2;                      // video s: the ground stops
export const V_END = 45.0;                      // video s: you reach the tower (white)
export const VIDEO_DURATION = 45.45;            // the white holds from 45.0, then frame 0
export const LOOP = 0;
export const DUR = [VIDEO_DURATION];

// ---------------- the clock ----------------
// slow-motion factor through the video (video s per story s), log-smoothed between keys, then scaled to add up to 5.00 s
const KEYS = [[V_STOP, 27], [8.5, 25], [10.5, 13], [19, 12], [21.5, 8.3], [30.5, 7.6], [33.5, 5.7], [V_END, 5.2]];
const slowAt = (v) => {
  if (v <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [a, fa] = KEYS[i], [b, fb] = KEYS[i + 1];
    if (v <= b) { let t = (v - a) / (b - a); t = t * t * (3 - 2 * t); return Math.exp(Math.log(fa) + (Math.log(fb) - Math.log(fa)) * t); }
  }
  return KEYS[KEYS.length - 1][1];
};
const DT = 1 / 1200, NT = Math.ceil((V_END - V_STOP) / DT) + 2;
const TAB = new Float64Array(NT + 1);
{
  let raw = 0;
  for (let i = 0; i < NT; i++) { TAB[i] = raw; raw += DT / slowAt(V_STOP + (i + 0.5) * DT); }
  TAB[NT] = raw;
  const total = (() => { const f = (V_END - V_STOP) / DT, i = Math.floor(f); return TAB[i] + (TAB[i + 1] - TAB[i]) * (f - i); })();
  for (let i = 0; i <= NT; i++) TAB[i] *= T_END / total;
}
// story seconds since the stop at video time v (negative before it: real time)
export function sOf(v) {
  if (v < V_STOP) return v - V_STOP;
  if (v >= V_END) return T_END;
  const f = (v - V_STOP) / DT, i = Math.min(NT - 1, Math.floor(f));
  return TAB[i] + (TAB[i + 1] - TAB[i]) * (f - i);
}
export const storyOf = sOf;
// the video time at story time s
export function vOf(s) {
  if (s <= 0) return s + V_STOP;
  if (s >= T_END) return V_END;
  let lo = V_STOP, hi = V_END;
  for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (sOf(m) < s) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
// story seconds per video second at v
export const rateAt = (v) => (v < V_STOP ? 1 : (sOf(v + 0.005) - sOf(v - 0.005)) / 0.01);

// how far you have slid (m) after s story seconds (before the stop: how far you have walked), and your speed
export const S = (s) => (s <= 0 ? WALK * s : V0 * s - 0.5 * DEC * s * s);
export const speed = (s) => (s < 0 ? WALK : V0 - DEC * s);
export const D_TOWER = S(T_END);                // 2,252 m: the tower's west face (its open lobby)

// relative drift in your frame (m, -z = ahead of you) of something with its own speed u0 (m/s, + = east) that, after the
// stop, slows at a (m/s2) instead of DEC. Before the stop it simply moves at u0 against your walking pace.
export const drift = (s, a, u0 = 0) => (s <= 0 ? -(u0 - WALK) * s : -(u0 * s + 0.5 * (DEC - a) * s * s));

// ---------------- the beats (video s) ----------------
export const B = {
  stop: V_STOP,          // the ground stops: a bang, the jolt, every window bursts (story 0.004-0.03 s)
  fall: 9.0,             // everyone is down on the road (story 0.31 s)
  flip: 4.5,             // the oncoming cars flip over the first kerb island (the nearest, ~50 m ahead)
  scoot: 7.0,            // the rental scooters hit the bike rack
  market: 9.5,           // the market stalls hit the planters
  bus: 12.5,             // the station's stair tower takes the front off the red bus
  train: 18.5,           // the train's front car bursts through the terminus wall
  pier: 26.5,            // the road bridge's middle pier passes between the two streams
  flip2: 32.0,           // the next oncoming lane's cars flip over their island
  bolls: 37.0,           // the oncoming cars still ahead hit the plaza's bollards
  tower: 42.5,           // the first cars reach the tower
};

// ---------------- the white at the end ----------------
export function whiteAt(v) { return smooth(V_END - 0.06, V_END + 0.02, v); }

// ---------------- the counter and the line under it ----------------
export function counterAt(v) {
  if (v < V_STOP) {
    const c = Math.max(0, Math.ceil((V_STOP - v) * 100 - 1e-6));
    return { label: 'EARTH STOPS IN', value: `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')} s` };
  }
  const s = Math.max(0, sOf(v));
  const c = v >= V_END ? 500 : Math.min(499, Math.floor(s * 100 + 1e-6));
  return { label: 'EARTH STOPPED FOR', value: `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')} s` };
}
export function towerFt(v) { return Math.max(0, (D_TOWER - S(Math.max(0, sOf(v)))) * 3.28084); }
export function lineAt(v) {
  const ft = v >= V_END ? 0 : Math.round(towerFt(v));
  return `TOWER: ${ft.toLocaleString('en-US')} FT AWAY`;
}
export const tagAt = (v) => (v >= V_STOP ? 'SLOW MOTION' : '');

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
// (each names something big on screen at that moment; numbers from physics.mjs)
export const POP = 1.4;
export const POPS = [
  [5.0, 'THE GROUND STOPPED'],
  [B.market - 0.1, 'EVERY WINDOW BURSTS'],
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
const vTower2 = vOf(T_END - 2);               // the moment you are 2 story seconds from the tower
export const CAPTIONS = [
  [6.5, 9.2, 'You didn’t. You are still going 1,040 mph.'],
  [10.95, 13.9, 'The air keeps going too. It hits every building at 1,040 mph.'],
  [14.3, 17.6, 'Anything bolted to the ground is now coming at you at 1,000 mph.'],
  [21.0, 24.4, 'The road only slows you by 13 mph every second.'],
  [vTower2 - 0.2, vTower2 + 3.2, 'You reach that tower in 2 seconds.'],
  [42.6, 44.95, 'You hit it at 975 mph.'],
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
  const s = sOf(v);
  const st = { v, s, dur: DUR[0] };
  st.S = S(s);
  st.speed = speed(s);
  st.white = whiteAt(v);
  st.title = 1 - smooth(4.6, 4.95, v);
  st.lineK = smooth(4.9, 5.3, v);
  st.tagK = smooth(V_STOP, V_STOP + 0.05, v);
  return st;
}
export { lerp, smooth, clamp };
