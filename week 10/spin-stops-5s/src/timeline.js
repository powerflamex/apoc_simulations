// "What if Earth stopped spinning for 5 seconds?" The whole video is those 5 seconds, 9x slowed, one shot that travels
// with you. Everything is a function of VIDEO time v; story time s = v / 9 (seconds since the ground stopped).
// The numbers are physics.mjs's: the ground stops dead; you, the crowd, the cars, the train and the air keep going east at
// 465.1 m/s (1,040 mph). You slide (mu 0.6, 5.89 m/s2 lost), so in 5 s you cover 2,252 m: the tower's face stands there.
// Coordinates: x across the avenue (+x = right on screen = south), y up, z along it (-z = east, where you slide).
// "Your frame": you start at the origin and the camera rides with you; the ground and everything fixed to it is drawn in
// a group shifted by S(s) (the distance you have slid), so a thing D metres down the avenue sits at z = S(s) - D.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const SLOW = 9;
export const V0 = 465.1;                        // m/s: the equator's speed (2 pi R / 23 h 56 min)
export const MPH = 2.23694;
export const MU = 0.6, G = 9.81, DEC = MU * G;  // you slide and tumble on the road
export const T_END = 5.0;                       // story s: you reach the tower
export const V_END = T_END * SLOW;              // 45.0 video s
export const VIDEO_DURATION = 45.45;            // the white holds from 45.0, then frame 0
export const LOOP = 0;
export const DUR = [VIDEO_DURATION];

export const storyOf = (v) => clamp(v / SLOW, -1, T_END);
// how far you have slid (m) after s story seconds, and your speed
export const S = (s) => (s <= 0 ? V0 * s : V0 * s - 0.5 * DEC * s * s);
export const speed = (s) => V0 - DEC * Math.max(0, s);
export const D_TOWER = S(T_END);                // 2,252 m: the tower's west face (its open lobby)

// relative drift in your frame (m, -z = ahead of you) of something that slows at a (m/s2) instead of DEC, with its own
// starting speed u0 (m/s, + = east) on top of the Earth's
export const drift = (s, a, u0 = 0) => { s = Math.max(0, s); return -(u0 * s + 0.5 * (DEC - a) * s * s); };

// ---------------- the beats (video s) ----------------
export const B = {
  burst: 0.04,           // every window on Earth breaks (story 0.004-0.03 s)
  fall: 2.8,             // people are down on the road (story 0.31 s)
  flip: 4.0,             // a car in the left lanes hits a traffic island and flips
  bus: 7.0,              // the station's stair tower clips the bus
  air: 9.6,              // interiors pour out, the first block leans
  market: 12.0,          // the market stalls hit the planters
  train: 14.0,           // the train's front car leaves the curve
  scoot: 17.5,           // scooters hit the bike rack
  block: 19.5,           // a block on the left gives way as you pass
  plane: 22.0,           // the airliner crosses
  land: 26.0,            // the train comes down
  bend: 28.0,            // the tower starts to lean
  end: 36.0,             // the avenue ends: bollards, the statue takes the bus
};

// ---------------- the white at the end ----------------
export function whiteAt(v) { return smooth(V_END - 0.06, V_END + 0.02, v); }

// ---------------- the counter and the line under it ----------------
export function counterAt(v) {
  const s = Math.max(0, storyOf(v));
  const c = v >= V_END ? 500 : Math.min(499, Math.floor(s * 100 + 1e-6));
  return { label: 'EARTH STOPPED FOR', value: `${Math.floor(c / 100)}.${String(c % 100).padStart(2, '0')} s` };
}
export function towerFt(v) { return Math.max(0, (D_TOWER - S(Math.max(0, storyOf(v)))) * 3.28084); }
export function lineAt(v) {
  const ft = v >= V_END ? 0 : Math.round(towerFt(v));
  return `TOWER: ${ft.toLocaleString('en-US')} FT AWAY`;
}
export const tagAt = () => 'SLOW MOTION';

// ---------------- the gold popups (a phrase, no number) and the captions (what it does to you, one hard number) ----------------
export const POP = 1.4;
export const POPS = [
  [5.0, 'THE GROUND STOPPED'],
  [9.6, 'THE AIR KEEPS GOING'],
  [14.0, 'THE TRAIN FLIES OFF'],
  [36.0, 'THE STREET ENDS'],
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
  [6.4, 9.4, 'You didn’t. You kept going at 1,040 mph.'],
  [11.0, 13.8, 'You feel no wind. The buildings feel 1,040 mph.'],
  [15.4, 18.6, 'Its track turned. At 1,070 mph, the train couldn’t.'],
  [19.4, 22.4, 'Sliding slows you by only 13 mph a second.'],
  [23.4, 27.0, 'Planes in the air feel nothing. Their air never stopped.'],
  [28.6, 32.4, 'Even the tower is giving way: 27 psi on every wall.'],
  [32.8, 35.8, 'You are still doing 990 mph.'],
  [37.4, 42.4, 'Everything bolted down stopped. You didn’t.'],
  [42.8, 44.95, 'You hit it at 975 mph.'],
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
  const s = storyOf(v);
  const st = { v, s, dur: DUR[0] };
  st.S = S(s);
  st.speed = speed(s);
  st.white = whiteAt(v);
  st.title = 1 - smooth(4.6, 4.95, v);
  st.lineK = smooth(4.9, 5.3, v);
  return st;
}
export { lerp, smooth, clamp };
