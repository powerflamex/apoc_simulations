// "What if everyone disappeared except you?" The story as functions of VIDEO time v (seconds; real time, STORY_START = 0).
// Evening rush hour at a downtown crossing. At V_EVENT every person on Earth but you vanishes (8.3 billion: UN World
// Population Prospects 2024, end of 2026). Everything with nobody at the controls carries on: the cars in Drive creep on at
// walking pace, the ones that were moving coast and crash, a fuel tanker rams the queue, a bus pulling in to its stop goes on
// up the kerb, a train's dead-man's handle brakes it to a stop, and a jet on its way in to land comes down on the avenue.
// The counter: PEOPLE ON EARTH (8.3 billion -> 1 by 1.5 s). From V_JET the line under it counts down to the jet.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const V_EVENT = 0.5;              // everyone but you is gone
export const V_TANKER = 3.0;             // the tanker rams the back of the queue (~52 m from you)
export const V_BUS = 6.3;                // the bus goes into the shop front
export const V_DOGS = 8.6;               // two dogs run past
export const V_JET = 12.0;               // NO PILOTS: the jet's landing lights at the end of the avenue
export const V_TRAIN = 15.0;             // the train comes onto the bridge, braking
export const V_FIRE = 19.6;              // the tanker's spilled fuel catches
export const V_TRAIN_STOP = 27.0;        // it stops over the avenue
export const V_SIGNAL = 29.4;            // the corner traffic signal is shoved over
export const T_TD = 41.35;               // the jet touches down on the avenue, 230 m from you
export const T_HIT = 44.7;               // it reaches you
export const T_SWITCH = 44.9;            // full white: the loop point (mostly white for ~0.5 s in all)
export const LOOP = 0.5;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const PEOPLE = 8.3e9;
export const HITS = [V_EVENT, V_TANKER, V_BUS, V_JET, V_FIRE, V_SIGNAL, T_TD];

// the pile-up's front: how far it is from you (m), a step nearer every few seconds from 0:15 (25 m, 15 m, 8 m)
export const pileD = (v) => (v < 15 ? 24.5 : v < 24 ? lerp(24.5, 15, smooth(15, 24, v)) : lerp(15, 6.5, smooth(24.5, 33, v)));

// ---- the counter: people on Earth, racing down from 8.3 billion to 1 ----
export function peopleAt(v) {
  if (v <= 0.02) return PEOPLE;
  const k = smooth(0.02, 1.5, v);
  // through the decades: log-linear from 8.3e9 to 1
  return Math.max(1, Math.round(Math.exp(Math.log(PEOPLE) * (1 - k))));
}
export function fmtPeople(n) { return n.toLocaleString('en-US'); }

// ---- the line under the counter (from V_JET): the countdown to the jet ----
export function lineAt(v) {
  if (v < V_JET + 0.3) return '';
  const s = Math.max(0, Math.ceil(T_HIT - v - 0.05));
  return `PLANE REACHES YOU IN 0:${String(s).padStart(2, '0')}`;
}

// ---- popups (gold, a phrase, no number) and captions (one per beat, never together; within ~1 s after a popup) ----
export const POP = 1.5;
export const POPS = [[V_JET, 'NO PILOTS']];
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
  [5.6, 8.4, 'Over a billion cars just lost their drivers.'],
  [9.0, 11.7, '900 million dogs, and nobody coming home.'],
  [V_JET + POP + 0.15, V_JET + POP + 3.6, 'About 20,000 planes are in the air. Not one has a pilot.'],
  [V_FIRE + 1.0, V_FIRE + 4.0, '9,000 gallons of fuel, burning 40 m from you.'],
  [V_TRAIN_STOP - 0.6, V_TRAIN_STOP + 2.3, 'The driver let go, so the train braked itself: 350 m to stop.'],
  [30.8, 33.6, 'Nobody runs the power plants. Within hours, the lights start going out.'],
  [37.0, 40.3, 'A 60-ton jet, coming in at 160 mph. Nobody to stop it.'],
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

// ---- the white at the end: up as the jet's nose fills the frame ----
export function whiteAt(v) { return smooth(T_HIT - 0.15, T_HIT + 0.05, v); }

export function state(v) {
  const s = { v };
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.9, 5.3, v);
  s.people = peopleAt(v);
  s.stackUp = smooth(5.0, 5.6, v);       // the counter slides up once the title has gone
  return s;
}
export { lerp, smooth, clamp };
