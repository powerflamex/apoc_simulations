// "What if Earth had Saturn's rings?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// Saturn's rings scaled to Earth (rings.js: rock and dust, Moon-bright, in the equator plane). Three places:
//   A (0:00-0:12.9)  a packed plaza in a city at 33°N (like Dallas, Atlanta, Los Angeles, Shanghai), June 21, a
//                    time-lapse from 7:33 PM to midnight: the lit north face of the rings arches across the southern sky
//                    (19°-36° up); the Sun sets, Earth's shadow bites into the arch, and the rings light the night:
//                    ringLight() at midnight ~1,100x a full Moon (Moon-bright rock).
//   B (0:12.9-0:23.9) the same plaza in winter: noon-ish (1 PM) day by day from Nov 5 to Dec 21 (the Sun now lights the
//                    rings' south face, so the city sees their dark side), the Sun sinks into the arch and its shadow takes
//                    the light; then Dec 21 from 1 PM: through the A ring (~22% of the sunlight), a bright spell through the
//                    Cassini division (~74%), then the B ring swallows it at ~2:52 PM (<1%): street lights at 3 PM.
//   C (0:23.9-end)   a harbour on the equator (6.7 km north of it), June 21, 6:28 PM, a 6x time-lapse that slows to real
//                    time: the rings are a razor-thin line straight up from the western horizon; pieces of their inner edge
//                    fall in along it as slow fireballs (~7.6 km/s = 17,000 mph); one lands in the bay; a house-sized boulder
//                    comes in from the horizon and bursts above you (~10 kilotons) -> white -> the loop.
import { smooth, clamp, lerp } from './util.js';
import { sunThrough, ringLight, decOf, FULL_MOON, sunENU } from './rings.js';

export const STORY_START = 0;
export const CAM_Z = 8;                 // where you stand (layout.js)
export const LOOP = 0.9;

// ---- the cuts ----
export const CUT1 = 12.9, CUT2 = 23.9;
export const LAT_A = 33, LAT_C = 0.06;
export const sceneOf = (v) => (v < CUT1 ? 0 : v < CUT2 ? 1 : 2);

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
// A: solar time (hours) on June 21; the clock shows daylight-saving time (+1 h)
const hourA = mono([[-1, 18.38], [0, 18.55], [2.6, 19.08], [6, 20.3], [9, 22.0], [12.9, 23.2], [13.9, 23.5]]);
// B: day of year at 1 PM (Nov 5 = 309 .. Dec 21 = 355), then Dec 21's afternoon (solar hours)
const B_DAYS_END = 16.6;
const dayB = mono([[CUT1, 309], [14.2, 322], [15.5, 342], [B_DAYS_END, 355]]);
const hourB = mono([[B_DAYS_END, 13.0], [18.2, 13.95], [20.4, 14.75], [21.4, 14.98], [CUT2, 15.55]]);
// C: real seconds since 6:28:00 PM: 6x, slowing to real time for the last seconds before the burst
export const V_BURST = 45.75;
const RATE_C = (v) => lerp(6, 1, smooth(40.6, 43.6, v));
let _cT = null;
export function storyC(v) {                 // seconds since 6:28 PM (integrated rate)
  if (!_cT) { _cT = []; let s = 0; for (let k = 0; k <= 3000; k++) { _cT.push(s); s += RATE_C(CUT2 - 1 + k / 100) / 100; } }
  const f = clamp((v - (CUT2 - 1)) * 100, 0, 2999.999), k = Math.floor(f);
  return lerp(_cT[k], _cT[k + 1], f - k) - (_cT[100]);
}
export const HOUR_C0 = 18 + 28 / 60;

// ---- the beats ----
export const V_SUNSET = 2.6;
export const V_LAMPS = 4.2;
export const V_INTO = 15.2;            // B: the 1 PM Sun reaches the arch's top edge (late November)
// B: when it comes out into the Cassini division (~2 PM, a bright spell) and when the B ring swallows it (~2:52 PM)
const crossB = (above) => { let prev = null; for (let v = B_DAYS_END; v < CUT2; v += 0.005) { const h = hourB(v), T = sunThrough(LAT_A, decOf(355), h - 12); if (prev !== null && (above ? prev < 0.5 && T >= 0.5 : prev > 0.1 && T <= 0.1)) return v; prev = T; } return CUT2; };
export const V_GAP = crossB(true);
export const V_OUT = crossB(false);
export const V_SPLASH = 31.2;          // C: a piece lands in the bay
export const V_BOULDER = 35.5;         // C: the boulder's turn (popup)
export const T_SWITCH = Math.round((V_BURST + 0.45) * 60) / 60;    // inside the full white: the loop point
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const HITS = [CUT1, V_GAP, V_OUT, CUT2, V_SPLASH, V_BOULDER];

// ---- the sky at time v: latitude, declination, hour angle (h from noon), the clock ----
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUNE', 'JULY', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const dateOf = (doy) => { let d = Math.floor(doy), m = 0; while (d > MDAYS[m]) { d -= MDAYS[m]; m++; } return `${MON[m]} ${d}`; };
const clock = (h, secs = false) => {
  h = ((h % 24) + 24) % 24;
  const tot = Math.floor(h * 3600 + 1e-6), hh = Math.floor(tot / 3600), mm = Math.floor((tot % 3600) / 60), ss = tot % 60;
  const ap = hh < 12 ? 'AM' : 'PM', h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${String(mm).padStart(2, '0')}${secs ? ':' + String(ss).padStart(2, '0') : ''} ${ap}`;
};
export function skyAt(v) {
  const sc = sceneOf(v);
  if (sc === 0) { const h = hourA(v); return { sc, lat: LAT_A, doy: 172, dec: decOf(172), H: h - 12, hour: h, show: clock(h + 1) }; }
  if (sc === 1) {
    const doy = v < B_DAYS_END ? dayB(v) : 355, h = v < B_DAYS_END ? 13 : hourB(v);
    return { sc, lat: LAT_A, doy, dec: decOf(doy), H: h - 12, hour: h, show: clock(h), date: dateOf(doy) };
  }
  const s = storyC(v), h = HOUR_C0 + s / 3600;
  return { sc, lat: LAT_C, doy: 172, dec: decOf(172), H: h - 12, hour: h, show: clock(h, true), secs: s };
}

// ---- the numbers on screen ----
export const MIDNIGHT_X = ringLight(LAT_A, decOf(172), 11).E / FULL_MOON;          // the rings' light at midnight (DST)
const nice = (x) => { const p = Math.pow(10, Math.floor(Math.log10(x)) - 1); return Math.round(x / p) * p; };
const comma = (x) => Math.round(x).toLocaleString('en-US');

// ---- text: popups name each stop (no numbers); captions sit in the gaps (never both at once) ----
export const POP = 1.7;
export const POPS = [
  [3.0, 'SUMMER NIGHTS'],
  [CUT1, 'WINTER'],
  [CUT2, 'THE EQUATOR'],
  [V_BOULDER, 'A HOUSE-SIZED ROCK'],
];
export const CAPTIONS = [
  [9.7, 12.65, `At midnight: ${comma(nice(MIDNIGHT_X))}x brighter than a full Moon.`],
  [V_OUT + 0.35, CUT2 - 0.2, 'On Dec 21, your Sun goes out at 3 p.m.'],
  [26.6, 30.6, 'Its inner edge rains down at 17,000 mph.'],
  [38.0, 42.2, 'It bursts right over you: 10 kilotons.'],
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
export function sunlightPct(k) {
  const p = k.sc === 1 ? sunThrough(k.lat, k.dec, k.H) * 100 : 100;
  return p;
}
export function counterAt(v) {
  const k = skyAt(v);
  if (k.sc === 0) return { label: `${k.hour + 1 >= 24 ? 'JUNE 22' : 'JUNE 21'} · TIME-LAPSE`, value: k.show, line: '' };
  if (k.sc === 1) {
    const p = sunlightPct(k);
    const val = p >= 9.5 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`;
    return { label: 'SUNLIGHT REACHING YOU', value: val, line: `${k.date} · ${k.show}` };
  }
  return { label: 'JUNE 21 · TIME-LAPSE', value: k.show, line: '' };
}

// ---- the state at video time v ----
export function state(v) {
  const s = { v, ...skyAt(v) };
  s.title = 1 - smooth(2.6, 2.95, v);
  // B: snow builds over the late-November days; the fountain freezes; people leave once it's dark
  s.snow = s.sc === 1 ? smooth(CUT1 + 0.6, B_DAYS_END - 0.3, v) : 0;
  s.snowing = s.sc === 1 ? smooth(CUT1 + 0.2, CUT1 + 1.0, v) * (1 - 0.7 * smooth(B_DAYS_END - 0.4, B_DAYS_END + 0.6, v)) : 0;
  s.ice = s.sc === 1 ? smooth(CUT1 + 1.4, B_DAYS_END - 0.6, v) : 0;
  s.flash = smooth(V_BURST - 0.12, V_BURST + 0.28, v);
  return s;
}
export { lerp, sunENU };
