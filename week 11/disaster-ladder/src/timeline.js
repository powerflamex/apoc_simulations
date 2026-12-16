// "What if every natural disaster hit your city, weakest to strongest?" Six disasters hit ONE waterfront avenue, you at its
// top with the crowd round you, each stronger than the last and each landing nearer to you than the one before. The street is
// put back by a white flash of 0.3 s or less between them. Everything is a function of VIDEO time v (seconds, STORY_START = 0).
//
// The counter is ENERGY in tons of TNT, one honest number per stop (CAPTIONS.md has the sources):
//   1 THUNDERSTORM  one lightning bolt, 1-5 billion joules = 0.25-1.2 tons (NOAA / National Geographic): "1 TON"
//   2 TORNADO       an EF5 tornado's kinetic energy, ~50 terajoules = ~12 kilotons (Fricker et al. 2014, EF5 mean 50.4 TJ)
//   3 EARTHQUAKE    magnitude 7.5, log10 E = 1.5 M + 4.8 (J) = 1.1e16 J = 2.7 megatons (USGS: x32 per magnitude)
//   4 VOLCANO       Mount St. Helens 1980: 24 megatons of thermal energy (USGS Cascades Volcano Observatory)
//   5 TSUNAMI       a magnitude-9 quake under the sea (the energy that lifts the water) = 2e18 J = 480 megatons
//   6 ASTEROID      the dinosaur rock: 4e23 J = 1e14 tons = 100 teratons (NSF; Collins 2005)
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const CAM_Z = 8;                       // where the camera stands (layout.js)
export const YOU_AHEAD = 6.6;                 // you stand this far in front of the camera

// ---- the stops (video seconds) ----
export const T0 = [0, 7.0, 15.0, 23.0, 31.5, 40.0];
export const T_END = 47.55;                   // the white that is the loop point starts here (full by T_END + 0.2)
export const VIDEO_DURATION = 47.95;
export const LOOP = 0;                        // (the picture is on frame 0 itself; the cut is inside the white)
export const DUR = T0.map((t, i) => (i < 5 ? T0[i + 1] : T_END) - t);

export const STOPS = [
  { key: 'storm',   name: 'STORM',    label: 'LIGHTNING BOLT',        energy: 1,        e: '1 TON' },
  { key: 'tornado', name: 'TORNADO',  label: 'EF5 TORNADO',           energy: 1.2e4 },
  { key: 'quake',   name: 'QUAKE',    label: 'MAGNITUDE 7.5 QUAKE',   energy: 2.7e6 },
  { key: 'volcano', name: 'VOLCANO',  label: 'ST. HELENS ERUPTION',   energy: 2.4e7 },
  { key: 'tsunami', name: 'TSUNAMI',  label: 'MAGNITUDE 9 QUAKE',     energy: 4.8e8 },
  { key: 'asteroid', name: 'ASTEROID', label: 'DINOSAUR ASTEROID',    energy: 1e14 },
];

// which stop is on screen, and how long it has been there (s)
export function stopOf(v) {
  let k = 0;
  for (let i = 1; i < T0.length; i++) if (v >= T0[i]) k = i;
  return { k, lv: v - T0[k] };
}

// ---- the white between stops: up over 0.1 s, down over 0.2 s (0.3 s in all), and the loop white at the very end ----
export function whiteAt(v) {
  let w = 0;
  for (let i = 1; i < T0.length; i++) w = Math.max(w, smooth(T0[i] - 0.1, T0[i], v) * (1 - smooth(T0[i], T0[i] + 0.2, v)));
  w = Math.max(w, smooth(T_END, T_END + 0.2, v));
  return w;
}

// ---- the counter ----
const UNITS = [[1e12, 'TERATONS'], [1e9, 'GIGATONS'], [1e6, 'MEGATONS'], [1e3, 'KILOTONS'], [0, 'TONS']];
export function fmtTons(x) {
  for (const [u, name] of UNITS) {
    if (x >= u && u > 0) {
      const q = x / u;
      return `${q >= 100 ? Math.round(q) : q >= 10 ? q.toFixed(0) : q.toFixed(1)} ${name}`;
    }
  }
  if (x >= 0.995 && x < 1.005) return '1 TON';
  return `${x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x >= 0.1 ? x.toFixed(2) : x.toFixed(3)} TONS`;
}
const RACE = 2.5;
// the opening: frame 0 is the picture and the title only; the title fades out over 3.0-3.4 s and the bar, counter and line fade in
export const TITLE_OUT = 3.0, STACK_IN = 3.1;
export function energyAt(v) {
  const { k, lv } = stopOf(v);
  const E = STOPS[k].energy;
  // (the storm's counter is hidden under the title until ~3 s: it races from the moment it appears)
  const u = clamp((k === 0 ? lv - STACK_IN : lv) / RACE);
  // from a thousandth of the stop's energy to all of it, racing through the decades
  return E * Math.pow(10, -2.6 * Math.pow(1 - smooth(0, 1, u), 1.5));
}
export function counterAt(v) {
  const { k } = stopOf(v);
  const E = energyAt(v);
  return { label: `${STOPS[k].label} · ENERGY`, value: fmtTons(E) };
}

// ---- how far the danger is from you (m), one number per stop that counts down ----
// bolts: the lamp 54 m down the street, a palm 40 m, a palm 22 m (layout.js picks the real objects; these are replaced by main.js with
// the true distances once the world is built: BOLTS[i].d)
export const BOLTS = [
  { t: 0.0, kind: 'lamp', d: 54 }, { t: 3.1, kind: 'tree', d: 38 }, { t: 5.6, kind: 'tree', d: 21 },
];
// the tornado's foot on the road (distance from the camera, m): 36 m away at 0 (29 m from you), 14 m at the end (7 m from you)
export const tornadoD = (lv) => lerp(36, 14, smooth(0, 7.6, lv) * 0.8 + 0.2 * clamp(lv / 7.6));
// the fault: 4 m from you, the whole stop; the ash wall's front (m), the wave's front (m)
export const FAULT_D = 3;       // (m from you to the crack: set from the layout in meterAt)
export const crackTip = (lv) => (lv < 0.95 ? 1e5 : lerp(20, -160, smooth(0.95, 2.0, lv)));       // world z of the tip of the crack (it races down the avenue)
export const crackW = (lv) => (lv < 0.95 ? 0 : 0.2 + 1.7 * smooth(0.95, 3.0, lv) + 0.6 * smooth(3, 8, lv));   // its half-width (m)
// the blast cloud's front (m): across the bay at 300 mph (134 m/s: 530 m out at the start, at the quay at 3 s), then slowed down to
// film pace up the street so it is seen swallowing the far buildings, the near ones and the crowd (CAPTIONS.md says so): at you at 8.2 s
export const ashFront = (lv) => (lv < 3 ? 128 + 134 * (3 - lv) : 128 * Math.max(0, 1 - (lv - 3) / 5.2));
export const waveFront = (lv) => {
  // the wave reaches the quay (128 m) at lv 4.5 and you at lv 8.4: fast far out, slower near
  if (lv < 4.5) return lerp(640, 128, Math.pow(lv / 4.5, 0.75));
  // (clamped before the power: past lv 8.4 a negative base gave NaN, and "NaN M FROM YOU" and a vanished wave on the last frames)
  return Math.max(0, 128 * Math.pow(Math.max(0, 1 - (lv - 4.5) / 3.9), 0.9));
};
// the asteroid's heat and blast, arriving ahead of it: a front that sweeps up the avenue from the waterfront toward you (distance
// ahead of the camera, m). The glass goes ~45 m ahead of it, the buildings break up behind it and their pieces fly at you. It
// crosses the visible buildings (121 -> 52 m) between lv 4.97 and 5.65 (0:45.0-0:45.7), before the rock is as wide as the street.
export const BLAST0 = 4.85;
export const blastD = (lv) => (lv < BLAST0 ? 1e4 : 140 * Math.pow(Math.max(0, 1 - (lv - BLAST0) / 1.25), 0.9));
export function meterAt(v) {
  const { k, lv } = stopOf(v);
  let d;
  if (k === 0) { let best = null; for (const b of BOLTS) if (lv >= b.t - 0.05) best = b; d = best ? best.d : BOLTS[0].d; }
  else if (k === 1) d = tornadoD(lv) - YOU_AHEAD;
  else if (k === 2) d = FAULT_D;
  else if (k === 3) d = ashFront(lv);
  else if (k === 4) d = waveFront(lv);
  else return `IT HITS IN ${Math.max(0, DUR[5] - 0.1 - lv).toFixed(1)} S`;
  if (d <= 0.5) return 'ON YOU';
  if (k === 3 && d > 1000) return `${(d / 1609.344).toFixed(1)} MI FROM YOU`;
  return `${Math.round(d)} M FROM YOU`;
}

// ---- the gold popups: the name of the disaster in big words (one phrase, no number) ----
export const POP = 1.55;
// (no popup on the storm: frame 0 is the title alone)
export const POPS = T0.map((t, i) => [t + 0.12, ['THUNDERSTORM', 'TORNADO', 'EARTHQUAKE', 'VOLCANO', 'TSUNAMI', 'ASTEROID'][i]]).slice(1);
export function popupAt(v) {
  for (const [t, text] of POPS) {
    if (v >= t && v < t + POP) {
      const dt = v - t, fi = clamp(dt / 0.12), fo = clamp((POP - dt) / 0.2);
      return { text, alpha: Math.min(fi, fo), rise: (1 - fi) * 16, dt };
    }
  }
  return null;
}

// ---- one caption per stop, up within ~1 s after the popup goes: what it does to you, one hard number ----
export const CAPTIONS = [
  [T0[0] + 3.75, T0[0] + 6.7, 'The bolt is 50,000°F: five times hotter than the Sun’s surface.'],
  [T0[1] + 1.8, T0[1] + 6.3, 'Winds over 200 mph throw cars like toys.'],
  [T0[2] + 1.8, T0[2] + 6.3, 'The ground shakes for up to a minute. Walls come down.'],
  [T0[3] + 1.8, T0[3] + 6.5, 'The blast cloud races at 300 mph.'],
  [T0[4] + 1.8, T0[4] + 7.0, 'A 250-foot wave: taller than every building on your street.'],
  [T0[5] + 1.8, T0[5] + 5.8, 'A 6-mile rock hits at 45,000 mph.'],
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

// ---- the state at video time v ----
export function state(v) {
  const { k, lv } = stopOf(v);
  const s = { v, k, lv, dur: DUR[k] };
  s.white = whiteAt(v);
  s.title = 1 - smooth(TITLE_OUT, TITLE_OUT + 0.4, v);
  s.stack = smooth(STACK_IN, STACK_IN + 0.4, v);   // the bar, the counter and its line fade in as the title goes
  s.up = 1;                                        // (the stack sits in its high place from the start)
  // the six-icon bar goes for the asteroid (the last stop; it would hide the rock coming in at the top): it switches off at 40.0,
  // inside the white between the stops
  s.bar = k === 5 ? 0 : 1;
  s.cursor = k;
  s.snap = Math.exp(-lv / 0.25);
  return s;
}
export { lerp, smooth, clamp };
