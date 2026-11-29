// "What if Earth had Saturn's rings?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// Saturn's rings scaled to Earth (rings.js: rock and dust, Moon-bright, in the equator plane). One city at 33°N (like
// Dallas, Atlanta, Los Angeles) whose avenue runs down to a harbour, then a harbour on the equator:
//   A (0:00-0:07.6)   June 21, 7:33 PM -> 10:40 PM (time-lapse): the lit north face of the rings arches across the
//                     southern sky and comes down to the horizon; the Sun sets, the rings light the night
//                     (ringLight(): ~1,100x a full Moon at midnight, ~3,000x at dusk).
//   T1 (0:07.6-0:08.9) six months in 1.3 s: the date races to Dec 21 while the sky swings through one night and morning;
//                     as the Sun crosses to the south of the ring plane the rings turn their dark side to you.
//   B (0:08.9-0:19.4) Dec 21, 1:36 PM -> 3:15 PM in one continuous move: the Sun is seen behind the rings' band, through
//                     the thin A ring (~25% of the light gets through), out in the Cassini gap (~74%), then behind the
//                     thick B ring at 2:52 PM (<1%): street lights on, people walk off.
//   T2 (0:19.4-0:22.2) the camera flies down the avenue to the quay while the latitude races 33°N -> 0°: the arch climbs,
//                     narrows and stands up as a line (the geometry: seen from the ring plane the rings are edge-on).
//                     The harbour is 6.7 km SOUTH of the equator, so it sees the rings' lit south face in December.
//   C (0:22.2-end)    Dec 21, 6:28 PM, a 6x time-lapse slowing to real time: the line from the western horizon through
//                     the zenith; pieces of its inner edge peel off as beads and fall in as slow fireballs (~7.6 km/s =
//                     17,000 mph); one lands in the bay; a house-sized boulder comes at you from the horizon and bursts
//                     above the bay (~10 kilotons) -> white -> the loop.
import { smooth, clamp, lerp } from './util.js';
import { sunThrough, ringLight, decOf, FULL_MOON, sunENU } from './rings.js';

export const STORY_START = 0;
export const CAM_Z = 8;                 // (layout.js)
export const LOOP = 0.9;

// ---- the parts ----
export const A_END = 7.6, B0 = 8.9, B_END = 19.4, C0 = 22.2;
export const T2_FLY0 = 19.9, T2_SWAP = 21.15, T2_FLY1 = 22.3;          // the flight down the avenue; the crowds swap mid-flight
export const LAT_A = 33, LAT_C = -0.06;
export const AZ_A = 240, AZ_C = 270;                                   // which way the scene's -z points (azimuth)
// which crowd/scene: 0 summer plaza, 1 winter plaza, 2 the harbour
export const sceneOf = (v) => (v < (A_END + B0) / 2 ? 0 : v < T2_SWAP ? 1 : 2);

// a monotone cubic through keys (no pauses at the keys)
function mono(K) {
  const n = K.length, x = K.map((k) => k[0]), y = K.map((k) => k[1]), dk = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) dk.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = dk[0]; m[n - 1] = dk[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = dk[i - 1] * dk[i] <= 0 ? 0 : (3 * (dk[i - 1] + dk[i])) / ((2 * dk[i] + dk[i - 1]) / dk[i - 1] + (dk[i] + 2 * dk[i - 1]) / dk[i]);
  return (v) => {
    if (v <= x[0]) return y[0] + m[0] * (v - x[0]);
    if (v >= x[n - 1]) return y[n - 1] + m[n - 1] * (v - x[n - 1]);
    let i = 0; while (v > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = (v - x[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
// hours (solar, counted on from June 21 00:00 for A and T1, so T1 runs on into the next morning)
const hourA = mono([[-1, 18.38], [0, 18.55], [2.4, 19.1], [5, 20.3], [A_END, 21.7], [B0, 37.6], [B0 + 0.4, 37.66]]);
// B: Dec 21's afternoon (solar hours)
const hourB = mono([[B0 - 0.4, 13.56], [B0, 13.62], [12.3, 13.99], [14.2, 14.45], [15.8, 14.9], [B_END, 15.22], [B_END + 1, 15.3]]);
// C: real seconds since 6:28:00 PM: 6x, slowing to real time for the last seconds before the burst
export const V_BURST = 46.6;
const RATE_C = (v) => lerp(6, 1, smooth(41.2, 44.2, v));
let _cT = null;
export function storyC(v) {
  if (!_cT) { _cT = []; let s = 0; for (let k = 0; k <= 3500; k++) { _cT.push(s); s += RATE_C(C0 - 2 + k / 100) / 100; } }
  const f = clamp((v - (C0 - 2)) * 100, 0, 3499.999), k = Math.floor(f);
  return lerp(_cT[k], _cT[k + 1], f - k) - _cT[200];
}
export const HOUR_C0 = 18 + 28 / 60;

// ---- the beats ----
const crossB = (above) => { let prev = null; for (let v = B0; v < B_END; v += 0.005) { const T = sunThrough(LAT_A, decOf(355), hourB(v) - 12); if (prev !== null && (above ? prev < 0.5 && T >= 0.5 : prev > 0.1 && T <= 0.1)) return v; prev = T; } return B_END; };
export const V_GAP = crossB(true);      // B: the Sun comes out in the Cassini gap (~2 PM)
export const V_OUT = crossB(false);     // B: the B ring swallows it (~2:52 PM)
export const V_SPLASH = 30.4;           // C: a piece lands in the bay
export const V_BOULDER = 34.0;          // C: the boulder's popup
export const V_RUN = 42.6;              // C: the crowd runs
export const T_SWITCH = Math.round((V_BURST + 0.45) * 60) / 60;    // inside the full white: the loop point
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const HITS = [A_END + 0.1, V_GAP, V_OUT, T2_FLY0 + 0.3, C0, V_SPLASH, V_BOULDER];

// ---- the sky at time v ----
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUNE', 'JULY', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const dateOf = (doy) => { let d = Math.max(1, Math.floor(doy)), m = 0; while (d > MDAYS[m]) { d -= MDAYS[m]; m++; } return `${MON[m]} ${d}`; };
const clock = (h, secs = false) => {
  h = ((h % 24) + 24) % 24;
  const tot = Math.floor(h * 3600 + 1e-6), hh = Math.floor(tot / 3600), mm = Math.floor((tot % 3600) / 60), ss = tot % 60;
  const ap = hh < 12 ? 'AM' : 'PM', h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')}${secs ? ':' + String(ss).padStart(2, '0') : ''} ${ap}`;
};
// the latitude race (T2)
export const latK = (v) => smooth(T2_FLY0 + 0.15, T2_FLY1 - 0.15, v);
export function skyAt(v) {
  if (v < B0) {
    // A, then T1: the date (doy) races with the hours; the hours run on through the night into the next day
    const h = hourA(v), u = smooth(A_END, B0, v);
    const doy = lerp(172, 355, u);
    const hd = ((h % 24) + 24) % 24;
    return { part: v < A_END ? 'A' : 'T1', lat: LAT_A, az: AZ_A, doy, dec: decOf(doy), H: hd - 12, hour: hd, show: clock(hd + (u < 0.5 ? 1 : 0)), u };
  }
  if (v < T2_FLY0) {
    const h = hourB(v);
    return { part: 'B', lat: LAT_A, az: AZ_A, doy: 355, dec: decOf(355), H: h - 12, hour: h, show: clock(h), date: 'DEC 21' };
  }
  // T2 and C: latitude, the hour and the scene's heading move together; then the harbour's clock
  const k = latK(v);
  const hB = hourB(Math.min(v, B_END + 0.5));
  const s = storyC(v), hC = HOUR_C0 + s / 3600;
  const h = v < C0 ? lerp(hB, HOUR_C0 + storyC(C0) / 3600, k) : hC;
  return { part: v < C0 ? 'T2' : 'C', lat: lerp(LAT_A, LAT_C, k), az: lerp(AZ_A, AZ_C, k), doy: 355, dec: decOf(355), H: h - 12, hour: h, show: clock(h, v >= C0), secs: s, k };
}

// ---- the numbers on screen ----
export const MIDNIGHT_X = ringLight(LAT_A, decOf(172), 11).E / FULL_MOON;
const nice = (x) => { const p = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; };
const comma = (x) => Math.round(x).toLocaleString('en-US');

// ---- text: popups name each part (no numbers); captions say what the rings are doing to you (never both at once) ----
export const POP = 1.7;
export const POPS = [
  [2.75, 'SUMMER NIGHTS'],
  [B0, 'WINTER'],
  [C0, 'THE EQUATOR'],
  [V_BOULDER, 'A HOUSE-SIZED ROCK'],
];
export const CAPTIONS = [
  [4.5, 7.5, `The rings light up your night: ${comma(nice(MIDNIGHT_X))}x a full Moon.`],
  [B0 + POP + 0.05, V_GAP - 0.1, 'In winter the rings stand between you and the Sun.'],
  [V_GAP + 0.25, V_OUT - 0.1, 'The Sun peeks through a gap in the rings.'],
  [V_OUT + 0.25, B_END - 0.05, 'On Dec 21, your Sun goes out at 3 p.m.'],
  [B_END + 0.1, C0 - 0.05, 'Now fly to the equator...'],
  [C0 + POP + 0.05, 27.0, 'At the equator the rings are edge-on: a line.'],
  [27.3, 31.0, 'Its inner edge rains down at 17,000 mph.'],
  [V_BOULDER + POP + 0.05, 39.6, 'It comes straight at the harbour.'],
  [40.0, 44.4, 'A 10-kiloton blast, right above the bay.'],
];
export function popupAt(v) {
  let b = null;
  for (const [t, say] of POPS) if (v >= t && v < t + POP) b = { say, dt: v - t };
  return b;
}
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

// ---- the counter ----
export function counterAt(v) {
  const k = skyAt(v);
  if (k.part === 'A') return { label: `${k.hour + 1 >= 24 ? 'JUNE 22' : 'JUNE 21'} · TIME-LAPSE`, value: k.show, line: '' };
  if (k.part === 'T1') return { label: 'TIME-LAPSE · 6 MONTHS', value: dateOf(k.doy), line: '' };
  if (k.part === 'B') {
    const p = sunThrough(k.lat, k.dec, k.H) * 100;
    return { label: 'SUNLIGHT REACHING YOU', value: p >= 9.5 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`, line: `DEC 21 · ${k.show}` };
  }
  if (k.part === 'T2') {
    const lat = k.lat;
    return { label: 'YOUR LATITUDE', value: Math.abs(lat) < 0.5 ? '0° (EQUATOR)' : `${lat.toFixed(1)}°N`, line: '' };
  }
  return { label: 'DEC 21 · TIME-LAPSE', value: k.show, line: '' };
}

// ---- the state at video time v ----
export function state(v) {
  const s = { v, ...skyAt(v), sc: sceneOf(v) };
  s.title = 1 - smooth(2.4, 2.72, v);
  // snow arrives during the six-month jump and is there all afternoon; gone in the flight south
  s.snow = s.sc === 1 ? smooth(A_END + 0.5, B0 - 0.1, v) : 0;
  s.snowing = s.sc === 1 ? 0.45 + 0.35 * smooth(V_OUT, V_OUT + 1.5, v) : 0;
  s.ice = s.snow;
  s.flash = smooth(V_BURST - 0.1, V_BURST + 0.22, v);
  return s;
}
export { lerp, sunENU };
