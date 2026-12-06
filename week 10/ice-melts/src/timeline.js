// "What if all the ice on Earth melted in one day?" The story as functions of VIDEO time v (seconds).
// All the ice on land melting raises the sea 216 ft (66 m: National Geographic, "If All the Ice Melted", 2013; USGS rounds its
// own estimate to ~230 ft). 216 ft is 20 floors of 10.8 ft: the roof terrace you stand on. In one day that is 9 ft an hour,
// a floor every 72 minutes, so the video is a time-lapse (~2,000x) until the last seconds, which run in real time.
// The city is in the far north in midsummer (midnight sun): the Sun goes once round the sky in the 24 hours and never sets,
// so the day has no dark part, and frame 0 and the end (24 h apart) have the same light.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const FH = 3.29;                  // one floor: 10.8 ft
export const FLOORS = 20;
export const Y_T = FLOORS * FH;          // the roof terrace: 65.8 m = 216 ft above the street
export const KERB = 0.26;                // the low kerb under the glass rail

// ---- floors under water (level / FH), keyed on video time; monotone, never flat ----
const KF = [[0, 0.30], [1.5, 0.50], [3, 0.95], [4.5, 1.5], [6, 2.05], [9, 3.2], [14.5, 6.5], [20, 10], [26, 13], [32, 16], [37, 18],
  [40, 19.1], [42.5, 20.03], [44.5, 20.05], [46.2, 20.06]];
// monotone cubic (Fritsch-Carlson) through the keys
const KM = (() => {
  const n = KF.length, d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((KF[i + 1][1] - KF[i][1]) / (KF[i + 1][0] - KF[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return m;
})();
export function floorsAt(v) {
  if (v <= KF[0][0]) return KF[0][1] + (v - KF[0][0]) * KM[0];
  const n = KF.length;
  if (v >= KF[n - 1][0]) return KF[n - 1][1];
  let i = 0;
  while (v > KF[i + 1][0]) i++;
  const h = KF[i + 1][0] - KF[i][0], t = (v - KF[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * KF[i][1] + (t3 - 2 * t2 + t) * h * KM[i] + (-2 * t3 + 3 * t2) * KF[i + 1][1] + (t3 - t2) * h * KM[i + 1];
}
export const levelAt = (v) => floorsAt(v) * FH;
// the video time at which f floors are under (bisection)
export function vAtFloors(f) {
  let a = 0, b = 46.2;
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (floorsAt(m) < f) a = m; else b = m; }
  return (a + b) / 2;
}
export const vAtLevel = (y) => vAtFloors(y / FH);

// ---- the clock: hours since the melt began (24 h for the 20 floors), and the Sun ----
export const HOUR0 = 16.0;               // local solar time when the melt began
export const hoursAt = (v) => 24 * Math.min(floorsAt(v), FLOORS) / FLOORS;
const DEG = Math.PI / 180;
const LAT = 69.5 * DEG, DEC = 23.44 * DEG;
export const VIEW_AZ = 30 * DEG;         // the compass direction the camera looks (down the avenue, north-north-east)
// the Sun's direction in the world (x right, y up, z toward the camera) and its height in degrees
export function sunAt(v) {
  const H = ((HOUR0 + hoursAt(v)) - 12) * 15 * DEG;
  const sinEl = Math.sin(LAT) * Math.sin(DEC) + Math.cos(LAT) * Math.cos(DEC) * Math.cos(H);
  const el = Math.asin(sinEl);
  const az = Math.atan2(-Math.sin(H) * Math.cos(DEC), Math.sin(DEC) * Math.cos(LAT) - Math.cos(DEC) * Math.sin(LAT) * Math.cos(H));
  const rel = az - VIEW_AZ;
  return { x: Math.sin(rel) * Math.cos(el), y: Math.sin(el), z: -Math.cos(rel) * Math.cos(el), el: el / DEG, az: az / DEG };
}

// ---- the opening: the sea has topped the quay and a foaming front runs up the avenue toward you (in the time-lapse it
// crosses the 400 m in under 3 s). Ahead of it the street is knee deep (cars standing, people wading for the doors); behind
// it the water is BORE_H deeper and everything floats ----
export const BORE_H = 1.2, BORE_V = 92, BORE_Z0 = -318;       // (the step is at most BORE_H, and never leaves less than 0.3 m ahead of it)
export const boreZ = (v) => BORE_Z0 + BORE_V * v;
export const boreT = (z) => (z - BORE_Z0) / BORE_V;

// ---- events ----
export const V_SHOUT = 0.05;
export const V_LOBBY = [2.52, 2.87, 3.23, 3.58, 3.8];    // glass fronts burst, far to near (the last: the numbered tower's lobby, a jet up to its "5")
export const V_BUSHIT = 2.3;             // a bus is carried into the corner of the nearest block on the right: its whole glass front bursts
export const V_POWER = 6.0;              // the power dies: flashes run down the avenue for ~1.6 s
export const POWER_RUN = 1.7;
export const V_SINK0 = 5.2, V_SINK1 = 8.6;             // the floating cars and buses fill and go down
export const V_BOATS = 8.4;              // rescue boats come up the avenue
export const V_FERRY = 12.3;             // the loose ferry jams between two buildings
export const V_FERRY_FREE = 18.2;        // it floats free over the drowned roofs
export const V_WAVES = 21.0;             // open water now: waves
export const V_NEWFOLK = 28.4;           // more neighbours come to the rail
export const BRIDGE_DECK = 50;           // the harbour bridge's road, metres above the old street level (~160 ft)
export const V_BRIDGE = vAtLevel(BRIDGE_DECK);         // ~31.3
export const V_SHIPIN = 26.0;            // the ship turns into the avenue's mouth
export const V_BACK = 37.0;              // neighbours start backing away
export const V_REAL = 42.5;              // real time from here
export const V_SPILL = 42.9;             // the first wave slops over the kerb
export const V_SURGE = 44.3;             // the bow wave rolls over the rail
export const T_HIT = 46.0;               // the bow hits the tower
export const T_SWITCH = 46.2;            // full white: the loop point
export const LOOP = 0.5;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const HITS = [V_BUSHIT, V_LOBBY[4], V_POWER, V_FERRY, V_BRIDGE, V_SURGE];

// ---- the counter ----
export function fmtFloors(v) { return Math.min(FLOORS, floorsAt(v)).toFixed(1); }

// ---- popups (gold, a phrase, no number) and captions (one per beat, never together; one within ~1 s after each popup) ----
export const POP = 1.6;
export const POPS = [[V_POWER, 'THE POWER DIES'], [V_BRIDGE - 0.5, 'NO WAY OUT']];
export function popupAt(v) {
  for (const [t, text] of POPS) {
    if (v >= t && v < t + POP) {
      const dt = v - t, fi = clamp(dt / 0.12), fo = clamp((POP - dt) / 0.2);
      return { text, alpha: Math.min(fi, fo), rise: (1 - fi) * 16, dt };
    }
  }
  return null;
}
const PB = V_BRIDGE - 0.5 + POP;
export const CAPTIONS = [
  [V_POWER + POP + 0.15, 10.5, 'No power, no elevators: 20 floors of stairs to the roof.'],
  [11.0, 13.4, 'The sea climbs 9 feet an hour. Your street is deep under it.'],
  [13.8, 16.6, 'Hour 7: the sea is over every 6-floor roof.'],
  [18.6, 21.6, '4 in 10 people on Earth live near a coast like this one.'],
  [23.6, 26.6, 'Hour 15: only towers taller than 13 floors are left.'],
  [27.3, 30.2, 'That ship broke loose hours ago. It needs just 40 feet of water.'],
  [PB + 0.15, PB + 2.3, 'The last road out was 160 feet above the sea.'],
  [34.1, 36.6, '40,000 tons of ship, coming straight up your street.'],
  [37.0, 39.5, 'Two floors left: 20 feet of wall between you and the sea.'],
  [39.9, 41.4, 'One floor left. Nowhere higher to go.'],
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

// ---- the white at the end: up as the bow fills the frame ----
export function whiteAt(v) { return smooth(T_HIT - 0.1, T_HIT + 0.12, v); }

export function state(v) {
  const s = { v };
  s.floors = floorsAt(v);
  s.level = s.floors * FH;
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.9, 5.3, v);
  s.stackUp = smooth(5.0, 5.6, v);       // once the title has gone the counter moves to the top
  s.real = smooth(V_REAL - 0.3, V_REAL + 0.3, v);
  s.sun = sunAt(v);
  s.power = 1 - smooth(V_POWER, V_POWER + POWER_RUN, v);
  s.waves = smooth(V_WAVES - 3, V_WAVES + 6, v);
  return s;
}
export { lerp, smooth, clamp };
