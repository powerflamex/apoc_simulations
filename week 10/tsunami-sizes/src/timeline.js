// "What if tsunamis of every size hit your beach?" — the story as functions of VIDEO time v (seconds; STORY_START = 0).
// One viewpoint the whole video: the boardwalk at the back of a packed beach, the sea already pulled far back. Six
// waves, each one bigger, each one seen coming in from far out with a countdown, each one ending on a wall of foam
// filling the frame, then a white flash; after the white the beach is whole again and the next wave is already coming.
//
// The numbers (checked Nov 29, 2026):
//   3 FT (0.9 m): NOAA / the National Weather Service: 6 inches of moving water can knock an adult down, 1 ft moves a
//     car, 2 ft carries most cars away. 3 ft is about hip-high.
//   30 FT (9.1 m): over 2-3 floor beach shops.
//   100 FT (30.5 m): over 8-10 floor hotel fronts and higher than most of a pier Ferris wheel (Santa Monica's is 85 ft
//     on a deck ~20 ft over the sand).
//   1,720 FT (524 m): Lituya Bay, Alaska, July 9 1958 (USGS, Miller 1960): the highest wave ever measured (the height its
//     splash reached up the mountainside, the trimline). The Empire State Building is 1,454 ft to its tip.
//   1 MILE: Range et al. 2022 (AGU Advances): ~10 min after the dinosaur-killing impact the tsunami was ~1.5 km (0.93 mi)
//     high (the AGU release: "peaking at a mile high"). Drawn 1 mile.
//   30,000 FT (9.1 km): taller than Everest (29,032 ft). No wave on Earth has ever been this big: the last what-if.
//   How fast each comes in: about a dam-break front's speed, 2 sqrt(g H) (3 ft 13 mph, 30 ft 42 mph, 100 ft 77 mph,
//     1,720 ft 320 mph, 1 mile 560 mph, 30,000 ft 1,340 mph). The countdown is the real time left at that speed; the far
//     part of each approach is sped up (the countdown races), the last few seconds run at real speed.
// What is drawn, not measured: each wall is drawn as one breaking wave with a curling top, a little lower toward the
// edges of the frame so its shape reads on a phone (a real tsunami front is a long, ragged step of water).
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const LOOP = 0.9;                 // the end's white clears onto frame 0 over the last LOOP seconds
export const FT = 0.3048;
const G = 9.81;

// t0: the scene switches to this stop (inside the white); hit: the water reaches you (where you stand that stop);
// D0: how far out that part of the wall is at t0 (m; stop 1: at frame 0); the white follows ~0.25 s after the hit.
// Every stop puts you somewhere higher (PLACES in layout.js), and the wave still reaches you.
export const STOPS = [
  { key: 'ft3', ft: 3, label: '3 FT', say: '3 FEET', t0: -LOOP, hit: 5.0, D0: 1200, curl: 0,
    caps: [[3.85, 5.0, 'On the beach, hip-high knocks you flat']] },
  { key: 'ft30', ft: 30, label: '30 FT', say: '30 FEET', t0: 5.25, hit: 12.5, D0: 900, curl: 0.75,
    caps: [[6.75, 10.1, 'On the pier, 15 ft up. Not high enough.'], [10.4, 12.25, 'It throws the bus']] },
  { key: 'ft100', ft: 100, label: '100 FT', say: '100 FEET', t0: 12.75, hit: 20.5, D0: 1100, curl: 0.8,
    caps: [[14.25, 17.2, '8 floors up. Not high enough.'], [17.4, 20.1, 'It tears the Ferris wheel loose']] },
  { key: 'lituya', ft: 1720, label: '1,720 FT', say: '1,720 FEET', t0: 20.75, hit: 28.9, D0: 4200, curl: 1,
    caps: [[22.25, 25.3, 'A 1,250 ft tower. Not high enough.'], [25.5, 28.5, 'The tallest wave ever measured']] },
  { key: 'mile', ft: 5280, label: '1 MILE', say: '1 MILE', t0: 29.15, hit: 37.6, D0: 9000, curl: 1,
    caps: [[30.65, 33.8, 'A mountain, 3,300 ft up. Not high enough.'], [34.0, 37.2, 'The dinosaur asteroid made one this big']] },
  { key: 'everest', ft: 30000, label: '30,000 FT', say: '30,000 FEET', t0: 37.85, hit: 46.3, D0: 62000, curl: 1,
    caps: [[39.35, 42.6, 'A plane at 26,000 ft. Not high enough.'], [42.8, 45.9, 'Taller than Mount Everest']] },
];
STOPS.forEach((s, i) => {
  s.i = i; s.H = s.ft * FT; s.c = 2 * Math.sqrt(G * s.H);
  // the front's distance: D = c * tau(w), w = seconds (video) to the hit, tau = w + k w^4 (story seconds left):
  // racing far out, real speed for the last couple of seconds
  const w0 = s.hit - Math.max(0, s.t0 + (i === 0 ? LOOP : 0.05));
  s.k = (s.D0 / s.c - w0) / Math.pow(w0, 4);
  s.pop = i === 0 ? [2.55, 3.8] : [s.t0 + 0.12, s.t0 + 1.42];
});
export const S = Object.fromEntries(STOPS.map((s) => [s.key, s]));
export const T_SWITCH = Math.round((STOPS[5].hit + 0.25) * 60) / 60;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
const WHITE_UP = 0.1, WHITE_DOWN = 0.18;          // (the white between stops: under 0.3 s)

export function stopAt(v) {
  let i = 0;
  while (i + 1 < STOPS.length && v >= STOPS[i + 1].t0) i++;
  return i;
}
// story seconds left before stop st's front reaches you, at video time v
export function tauAt(st, v) {
  const w = st.hit - v;
  if (w <= 0) return w;
  return w + st.k * w * w * w * w;
}
export const frontD = (st, v) => st.c * tauAt(st, v);

// ---- the text ----
export function fmtFt(ft) {
  if (ft >= 5280 && ft < 5400) return '1 MILE';
  return `${Math.round(ft).toLocaleString('en-US')} FT`;
}
// the counter: the wave's height, racing up from the last one as each stop comes on
export function heightAt(v) {
  const i = stopAt(v), st = STOPS[i];
  if (i === 0) return st.label;
  const u = clamp((v - st.t0 - 0.02) / 0.6);
  if (u >= 1) return st.label;
  const e = 1 - Math.pow(1 - u, 2.2);
  const ft = Math.exp(lerp(Math.log(STOPS[i - 1].ft), Math.log(st.ft), e));
  return ft >= 5280 && st.ft === 5280 && u > 0.97 ? '1 MILE' : `${Math.round(ft).toLocaleString('en-US')} FT`;
}
// the line under the counter: the countdown
export function countdownAt(v) {
  const st = STOPS[stopAt(v)];
  const t = Math.max(0, tauAt(st, v));
  const m = Math.floor(t / 60), s = t - m * 60;
  return `HITS IN ${m}:${s.toFixed(1).padStart(4, '0')}`;
}
// the gold popup: the new height, big, as each stop comes on
export function popupAt(v) {
  for (const st of STOPS) {
    const [a, b] = st.pop;
    if (v >= a && v < b) return { text: st.say, alpha: smooth(a, a + 0.18, v) * (1 - smooth(b - 0.22, b, v)), rise: (1 - smooth(a, a + 0.22, v)) * 22 };
  }
  return null;
}
// a caption now and then (never while a popup shows)
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const st of STOPS) for (const [a, b, text] of st.caps) {
    if (v >= a && v < b) return { text, alpha: smooth(a, a + 0.25, v) * (1 - smooth(b - 0.25, b, v)), rise: (1 - smooth(a, a + 0.25, v)) * 12 };
  }
  return null;
}
// the white between stops (and at the end: main.js clears it over the loop's tail)
export function whiteAt(v) {
  let w = 0;
  for (let i = 1; i < STOPS.length; i++) {
    const t = STOPS[i].t0;
    w = Math.max(w, smooth(t - WHITE_UP, t - 0.02, v) * (1 - smooth(t + 0.04, t + WHITE_DOWN, v)));
  }
  w = Math.max(w, smooth(T_SWITCH - WHITE_UP, T_SWITCH - 0.02, v));
  return w;
}
export const WHITE_CLEAR = (tail) => 1 - smooth(0.04, WHITE_DOWN, tail);
// the foam closing over the lens as the wall reaches you (0 .. 1), before the white
export function foamAt(st, v) { return smooth(st.hit - 0.12, st.hit + 0.12, v); }

export function state(v) {
  const s = { v };
  const i = stopAt(v), st = STOPS[i];
  s.i = i; s.stop = st; s.key = st.key;
  s.dt = v - st.t0;
  s.D = frontD(st, v);
  s.white = whiteAt(v);
  s.foam = foamAt(st, v);
  s.title = 1 - smooth(2.3, 2.8, v);
  s.snap = i === 0 ? 0 : Math.exp(-Math.max(0, s.dt) / 0.18) * smooth(-0.02, 0.04, s.dt);
  return s;
}
export { lerp };
