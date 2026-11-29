// "What if the deadliest things in space replaced the Moon?" — the story as functions of VIDEO time v (seconds;
// STORY_START = 0). One busy fairground pier at night, looking out to sea; you (red hoodie) stand just in front of the
// camera the whole video. The full Moon hangs low over the sea ahead. At every stop the Moon flares into something
// else at exactly that spot, at the Moon's distance (239,000 miles), a gold popup names it, and the world ends in that
// thing's own way; a white flash resets the night (the Moon is back) and the next one flares in.
//   white dwarf -> neutron star -> magnetar -> black hole -> the Sun (you end up inside it) -> white -> loop.
//
// The numbers (checked Nov 29, 2026; physics.mjs in this folder prints them all):
//   Moon: 7.342e22 kg, radius 1,737 km, 384,400 km away (238,855 mi). Sun: 1.989e30 kg = 27.1 million Moons, 864,900 mi wide.
//   White dwarf: a typical one, 0.6 Suns (16.3 million Moons), radius ~8,700 km (a bit bigger than Earth; 5.0x the Moon's
//     width in the sky), surface 8,500 K (white, a little blue). Its light here: 23.7x the Sun's disc area x 4.4x the
//     Sun's surface brightness (550 nm) = ~105x the Sun's visible light ("100 TIMES BRIGHTER THAN THE SUN"); heat
//     ~110x sunlight (~150 kW/m²): cloth and canvas catch fire in a few seconds (~20-40 kW/m² ignites them in seconds).
//   Neutron star: 1.4 Suns (37.9 million Moons), ~12 miles (20 km) wide: a point. An old, cool one (~30,000 K) shines
//     ~850x a full Moon from here: a needle of light in a deep-blue sky.
//   Magnetar: a young neutron star, same weight; field ~1e11 T at its surface, falling as 1/r³: ~0.002 T here, ~35x
//     Earth's own field. Too weak to pull metal, but switched on in a second it drives huge currents through every long
//     power line (the grid blows, the lights die; phones are too small to care and stay on). Its X-rays (~1e27 W, typical
//     of magnetars) hit the top of the air with ~400,000x the Sun's power: the whole sky glows, like an aurora everywhere.
//   Black hole: 10 Suns (271 million Moons), 59 km = 37 miles wide (its event horizon). It bends starlight into a ring
//     sqrt(2 Rs / d) = 0.71 degrees in radius around it (2.7x the Moon's width).
//   Every one of them is far heavier than the Moon, so its pull is the real killer. With it low in the sky (7 degrees up),
//     the tidal pull pushes you DOWN and a little toward the sea: you weigh 1 + 0.96 x (G M R / d³) / g:
//     white dwarf 1.9x, neutron star / magnetar 3.0x ("YOU NOW WEIGH 3 TIMES MORE"), black hole 16x, the Sun 2.5x; and
//     sideways toward it 0.33 g / 0.77 g / 5.5 g / 0.5 g. So people sag and drop, wheeled things roll seaward and the
//     sea runs out from the shore and piles up toward the thing (its surface tilts toward it): the "hill under it".
//   The Sun: its middle where the Moon was, 239,000 mi away; it is 432,000 mi in radius, so you are inside it.
//
// What is drawn, not measured: every object is drawn 4x wider than life (the true Moon is ~20 px on a phone); their
// sizes next to each other are true, except the black hole's dark middle (its true shadow is 1/30 of its ring). The Sun's
// surface is drawn sweeping out from the Moon's spot over ~9 s so you can see how big it is; really you would be inside
// it the moment it appeared. The neutron star's and black hole's stops speed up (TIME-LAPSE) once the first seconds
// have played in real time.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;            // everything runs on the video clock
export const LOOP = 0.9;                 // the white clears onto the first frame over the last LOOP seconds
export const DRAW = 4;                   // everything in the sky is drawn this many times wider than life
export const MOON_R = 0.004519 * DRAW;   // the Moon's angular radius on screen (rad): asin(1737.4 / 384400) x DRAW
export const MOONS_PER_SUN = 1.989e30 / 7.342e22;      // 27.09 million

// start: the flash's peak that brings this stop's night back (the stop before it ends there); flare: the Moon starts to
// turn into it; dur: how long the flare takes; M: its mass in Suns; wide: its width in the sky x the Moon's
export const STOPS = [
  { key: 'wd', name: 'WHITE DWARF', start: -1.4, flare: -0.55, dur: 1.15, M: 0.6, wide: 5.0 },
  { key: 'ns', name: 'NEUTRON STAR', start: 7.2, flare: 7.62, dur: 0.42, M: 1.4, wide: 0 },
  { key: 'mag', name: 'MAGNETAR', start: 15.4, flare: 15.82, dur: 0.42, M: 1.4, wide: 0 },
  { key: 'bh', name: 'BLACK HOLE', start: 22.6, flare: 23.02, dur: 0.5, M: 10, wide: 0 },
  { key: 'sun', name: 'THE SUN', start: 34.2, flare: 34.62, dur: 0.6, M: 1, wide: 1 },
];
STOPS.forEach((s, i) => { s.i = i; s.moons = s.M * MOONS_PER_SUN; s.end = STOPS[i + 1] ? STOPS[i + 1].start : 0; });
export const ST = Object.fromEntries(STOPS.map((s) => [s.key, s]));
export const T_END = 45.6;               // the Sun's white is full; the loop point sits just after it
STOPS[STOPS.length - 1].end = T_END;
export const T_SWITCH = Math.round((T_END + 0.1) * 60) / 60;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;

// TIME-LAPSE: [from, to] video time (the only line under the counter)
export const LAPSE = [[ST.ns.flare + 2.6, ST.ns.end], [ST.bh.flare + 1.2, ST.bh.end]];
export const lapseAt = (v) => LAPSE.some(([a, b]) => v >= a && v < b);
export function lineAt(v) {
  for (const [a, b] of LAPSE) if (v >= a - 0.01 && v < b) return { text: 'TIME-LAPSE', alpha: smooth(a, a + 0.2, v) * (1 - smooth(b - 0.25, b - 0.05, v)), rise: (1 - smooth(a, a + 0.2, v)) * 10 };
  return null;
}

// the gold popup: the new thing's name, from just after it flares in, for POP seconds
export const POP = 1.75;
export function popupAt(v) {
  for (const st of STOPS) {
    const a = st.flare + (st.key === 'wd' ? 0.55 : 0.12), b = a + POP;
    if (v >= a && v < b) return { text: st.name, alpha: smooth(a, a + 0.16, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.2, v)) * 26 };
  }
  return null;
}
// captions: [from, to, text]; each one in a gap between popups, one number each
export const CAPTIONS = [
  [2.15, 6.85, "110 times the Sun's heat. Everything burns"],
  [ST.ns.flare + 2.03, ST.ns.flare + 4.6, 'You now weigh 3 times more'],
  [ST.ns.flare + 4.8, ST.ns.end - 0.35, 'The sea runs out and piles into a hill'],
  [ST.mag.flare + 2.03, ST.mag.flare + 4.25, 'Its X-rays light up the whole sky'],
  [ST.mag.flare + 4.38, ST.mag.end - 0.35, 'Every power line on Earth blows'],
  [ST.bh.flare + 1.98, ST.bh.flare + 4.7, 'You weigh 16 times more'],
  [ST.bh.flare + 4.9, ST.bh.flare + 7.9, 'It eats the air, then the sea'],
  [ST.bh.flare + 8.1, ST.bh.end - 0.3, 'Then the ground you stand on'],
  [ST.sun.flare + 2.03, ST.sun.flare + 4.35, 'The whole pier catches fire'],
  [ST.sun.flare + 4.55, ST.sun.flare + 7.6, "The Moon's whole orbit fits inside it"],
  [ST.sun.flare + 7.8, T_END - 0.45, 'You are inside the Sun'],
];
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPTIONS) if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.22, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.22, v)) * 12 };
  return null;
}

// the stop on screen at v (a new one from its flash's peak)
export function stopAt(v) {
  let i = 0;
  while (i + 1 < STOPS.length && v >= STOPS[i + 1].start) i++;
  return i;
}
// the counter: what hangs where the Moon was weighs this many Moons. 1 until the flare, then racing up (in log steps,
// so every digit runs) to the new thing's weight
export function moonsAt(v) {
  const st = STOPS[stopAt(v)];
  const u = clamp((v - st.flare) / (st.key === 'wd' ? 2.0 : 1.35));
  const k = 1 - Math.pow(1 - u, 2.4);
  return Math.max(1, Math.exp(lerp(0, Math.log(st.moons), k)));
}
export function fmtMoons(n) {
  if (n < 1.5) return '1 MOON';
  const r = n < 1e4 ? Math.round(n) : Math.round(n / 1000) * 1000;
  return `${r.toLocaleString('en-US')} MOONS`;
}

// ---- state ----
export function state(v) {
  const s = { v };
  const i = stopAt(v);
  s.i = i; s.stop = STOPS[i]; s.key = STOPS[i].key;
  s.tt = v - STOPS[i].flare;                         // seconds since this stop's flare started
  s.fk = smooth(0, STOPS[i].dur, s.tt);              // the flare's progress
  // the white flash at every reset: up over 0.3 s to the stop's end, then off over 0.34 s after the next start
  const st = STOPS[i];
  const up = i < STOPS.length - 1 ? smooth(st.end - 0.3, st.end, v) : smooth(T_END - 0.45, T_END - 0.02, v);
  const down = i > 0 ? 1 - smooth(st.start + 0.06, st.start + 0.4, v) : 0;
  s.flash = Math.max(up, down);
  s.cover = i === STOPS.length - 1 ? smooth(T_END - 0.45, T_END - 0.02, v) : 0;
  s.flashColor = '#ffffff';
  s.title = 1 - smooth(4.7, 5.3, v);
  s.lapse = lapseAt(v);
  return s;
}
