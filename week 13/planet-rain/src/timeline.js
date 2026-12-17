// "What if Earth had other planets' rain?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// One spot the whole video: under a glass bus shelter on a busy shopping street. Every ~8.8 s the rain swaps to another
// world's in one quick wipe; the street resets, your shelter keeps its damage. Numbers and sources: BEATS.md.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.9;                 // the white clears onto the first frame over the last LOOP seconds
export const WIPE = 0.28;                // one wipe (s)
export const BASE_F = 55;                // ordinary rain (°F): the counter races up from it on frame 0

// land: when the wipe to this world starts; f: the rain's temperature (°F)
export const STOPS = [
  { key: 'venus', name: 'VENUS', land: -1.2, f: 167, line: 'VENUS: ACID RAIN' },
  { key: 'titan', name: 'TITAN', land: 8.4, f: -290, line: 'TITAN: METHANE RAIN' },
  { key: 'neptune', name: 'NEPTUNE', land: 17.2, f: 8500, line: 'NEPTUNE: DIAMOND RAIN' },
  { key: 'iron', name: 'WASP-76b', land: 26.0, f: 2700, line: 'WASP-76b: IRON RAIN' },
  { key: 'glass', name: 'HD 189733b', land: 34.8, f: 1800, line: 'HD 189733b: GLASS RAIN' },
];
STOPS.forEach((s, i) => { s.i = i; });
export const LAND = Object.fromEntries(STOPS.map((s) => [s.key, s.land]));

// the beats (video seconds), shared by the picture and the sound
export const B = {
  scream: 0.25,
  venusRibs: 3.0,          // the nearest umbrella falls to bare ribs
  venusRun: 3.2,           // people run for the doorways
  venusPits: 6.9,          // the acid pits your roof (camera looks up at the end of the world)
  titanFirst: LAND.titan + 0.45,
  titanCatch: LAND.titan + 3.0,
  titanFog: LAND.titan + 3.6,
  titanFire: LAND.titan + 6.0,
  nepFirst: LAND.neptune + 0.3,
  nepVolley: LAND.neptune + 3.0,
  nepCrack: LAND.neptune + 6.6,
  ironFirst: LAND.iron + 0.35,
  ironTaxi: LAND.iron + 3.0,
  ironBus: LAND.iron + 3.8,          // the bus's windows blow out
  ironGas: LAND.iron + 5.3,          // the cart's gas bottle goes up
  ironRoof: LAND.iron + 6.6,
  glassTower: LAND.glass + 2.0,
  glassShops: LAND.glass + 4.6,
  glassBus: LAND.glass + 5.25,
  glassCarry: LAND.glass + 7.6,
  glassRoof: LAND.glass + 8.8,
};

// the ending: the glass storm reaches you and fills the frame; full white at T_END, the loop point sits in it
export const T_END = LAND.glass + 10.2;
export const T_SWITCH = Math.round((T_END + 0.3) * 60) / 60;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;

// the glass storm's front: metres from you, down the street (the tower is 260 m away)
export function stormD(v) {
  const t = v - LAND.glass;
  if (t < 0) return 400;
  // far and fast at first (it is seen eating the tower), then it slows a little through the shops and reaches you
  const K = [[0, 340], [2.6, 262], [4.6, 140], [6.2, 30], [7.6, 13], [8.8, 3.0], [9.6, -0.5], [11, -6]];
  for (let k = 0; k < K.length - 1; k++) if (t <= K[k + 1][0]) return lerp(K[k][1], K[k + 1][1], (t - K[k][0]) / (K[k + 1][0] - K[k][0]));
  return -6;
}

// captions: [from, to, text] (video time), one per world, each while its thing is on screen (after the title)
export const CAPTIONS = [
  [5.4, LAND.titan - 0.2, 'Venus rains acid at 167°F. It eats cloth and paint.'],
  [LAND.titan + 3.6, LAND.neptune - 0.3, 'Titan’s rain is liquid gas at −290°F. One spark lights it.'],
  [LAND.neptune + 2.6, LAND.neptune + 7.2, 'Deep inside Neptune it may rain diamonds, at 8,500°F.'],
  [LAND.iron + 1.4, LAND.iron + 5.6, 'On this planet it rains melted iron, at 2,700°F.'],
  [LAND.glass + 1.6, LAND.glass + 5.8, 'Here it rains glass, sideways, at 4,500 mph.'],
];
export function captionAt(v) {
  for (const [a, b, text] of CAPTIONS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.22, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.22, v)) * 12 };
  return null;
}

// the stop whose rain is on screen now (the newer one once its wipe has started)
export function stopAt(v) {
  let i = 0;
  while (i + 1 < STOPS.length && v >= STOPS[i + 1].land) i++;
  return i;
}
const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
// the bar's cursor (0..4, fractional while it slides): it slides in the 0.4 s before each wipe and snaps on
export function cursorAt(v) {
  for (let i = STOPS.length - 1; i >= 1; i--) {
    const L = STOPS[i].land;
    if (v >= L) return i;
    if (v >= L - 0.4) return lerp(i - 1, i, ease((v - (L - 0.4)) / 0.4));
  }
  return 0;
}
// the counter: the temperature racing from the last world's to this one's (frame 0: already racing up from 55°F)
export function tempAt(v) {
  const i = stopAt(v), st = STOPS[i];
  const from = i === 0 ? BASE_F : STOPS[i - 1].f;
  const t0 = i === 0 ? -0.6 : st.land;
  const dur = i === 0 ? 3.6 : 1.4;
  const u = clamp((v - t0) / dur);
  const k = i === 0 ? u * u * (3 - 2 * u) : 1 - Math.pow(1 - u, 2.4);
  return Math.round(lerp(from, st.f, k));
}
export const fmtF = (f) => `${f < 0 ? '−' : ''}${Math.abs(f).toLocaleString('en-US')}°F`;

// the one line under the counter: { text, alpha, rise }
export function lineAt(v) {
  const i = stopAt(v), st = STOPS[i];
  const nx = STOPS[i + 1];
  const dt = v - st.land;
  const end = (nx ? nx.land : T_END - 0.8) - st.land;
  const a = i === 0 ? -9 : 0.12;
  if (dt < a || dt >= end) return null;
  return { text: st.line, alpha: (i === 0 ? 1 : smooth(a, a + 0.2, dt)) * (1 - smooth(end - 0.15, end, dt)), rise: i === 0 ? 0 : (1 - smooth(a, a + 0.2, dt)) * 12 };
}

// ---- state: which worlds are drawn (a, b), the wipe between them (w), the snap at each landing ----
export function state(v) {
  const s = { v };
  const i = stopAt(v);
  s.i = i;
  const L = STOPS[i].land;
  if (i > 0 && v < L + WIPE) { s.a = i - 1; s.b = i; s.w = clamp((v - L) / WIPE); }
  else { s.a = i; s.b = i; s.w = 0; }
  s.since = v - L;
  s.cursor = cursorAt(v);
  s.snap = i === 0 ? 0 : Math.exp(-Math.max(0, s.since) / 0.14) * smooth(-0.01, 0.03, s.since);
  s.title = 1 - smooth(4.7, 5.2, v);
  s.cover = smooth(T_END - 0.7, T_END - 0.02, v);
  s.flash = s.cover;
  s.flashColor = '#ffffff';
  return s;
}
