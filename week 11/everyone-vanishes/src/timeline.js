// "What if everyone disappeared except you?" The story as functions of VIDEO time v (seconds; real time, STORY_START = 0).
// Evening rush hour at a downtown crossing. At V_EVENT every person on Earth but you vanishes (8.3 billion: UN World
// Population Prospects 2024, end of 2026). Everything with nobody at the controls carries on: the cars in Drive creep on at
// walking pace, the ones that were moving coast and crash, a fuel tanker rams the queue, a bus pulling in to its stop goes on
// up the kerb, a train's dead-man's handle brakes it to a stop, and a jet on its way in to land comes down on the avenue.
// The counter: PEOPLE ON EARTH (8.3 billion -> 1 as the last one near you goes, ~1.2 s). Once the title has gone (~5 s) the big
// number is the countdown to the jet, with PEOPLE ON EARTH: 1 as a small line above it.
import { smooth, clamp, lerp } from './util.js';

export const STORY_START = 0;
export const V_EVENT = 0.5;              // everyone but you is gone
export const V_TANKER = 3.8;             // the tanker rams the back of the queue (seen coming from ~2.8 s)
export const V_BUS = 6.3;                // the bus goes into the shop front
export const V_DOGS = 7.6;               // two dogs bolt out of the crossing, straight at you and past
export const V_WAVE0 = 0.3, V_WAVE1 = 1.2;   // people vanish in a wave from the far end toward you (the ones beside you last)
export const V_CAR = 16.05;              // the empty car that rolled out of the jam reaches you (you jump aside)
export const V_JET = 12.0;               // NO PILOTS: the jet's landing lights at the end of the avenue
export const V_TRAIN = 15.0;             // the train comes onto the bridge, braking
export const V_FIRE = 19.6;              // the tanker's spilled fuel catches
export const V_TRAIN_STOP = 27.0;        // it stops over the avenue
export const V_SIGNAL = 29.9;            // the corner signal's arm snaps and falls in front of you
export const V_BLAST = 28.0;             // the tanker blows
export const SLAMS = [23.6, 32.8, 36.0]; // an empty car slams the burning front car of the jam, a metre nearer each time
export const V_RUN = 41.0;               // you turn and run
export const T_TD = 41.35;               // the jet touches down on the avenue, 230 m from you
export const T_HIT = 44.7;               // it reaches you
export const T_SWITCH = 44.9;            // full white: the loop point (mostly white for ~0.5 s in all)
export const LOOP = 0.5;
export const VIDEO_DURATION = Math.round((T_SWITCH + LOOP) * 60) / 60;
export const PEOPLE = 8.3e9;
export const HITS = [V_EVENT, V_TANKER, V_BUS, V_JET, V_FIRE, 23.6, V_BLAST, V_SIGNAL, 32.8, 36.0, T_TD];


// ---- the counter: people on Earth, racing down from 8.3 billion to 1 as the last person near you goes (V_WAVE1) ----
export function peopleAt(v) {
  if (v <= 0.02) return PEOPLE;
  const k = smooth(0.02, V_WAVE1, v);
  // through the decades: log-linear from 8.3e9 to 1
  return Math.max(1, Math.round(Math.exp(Math.log(PEOPLE) * (1 - k))));
}
export function fmtPeople(n) { return n.toLocaleString('en-US'); }

// ---- after the title: the big number is the countdown to the jet ----
export const T_COUNT = 5.3;
export function countdownAt(v) {
  const s = Math.max(0, Math.ceil(T_HIT - v - 0.05));
  return `0:${String(s).padStart(2, '0')}`;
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
  [5.7, 8.5, 'A car left in Drive rolls on by itself, at about 4 mph.'],
  [9.0, 11.7, '900 million dogs, and nobody coming home.'],
  [V_JET + POP + 0.15, 16.4, 'Can you see it? Right there, in the sky.'],
  [17.0, 19.9, 'About 20,000 planes are in the air. Not one has a pilot.'],
  [20.8, 23.4, '9,000 gallons of burning fuel, running downhill at you.'],
  [V_TRAIN_STOP - 0.6, V_TRAIN_STOP + 2.3, 'The driver let go, so the train braked itself: 350 m to stop.'],
  [30.8, 33.6, 'Nobody runs the power plants. Within hours, the lights start going out.'],
  [37.0, 40.3, 'A 200-ton jet, coming in at 160 mph. Nobody to stop it.'],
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
  s.stackUp = smooth(5.0, 5.6, v);       // once the title has gone: the countdown in, the people count shrinks to a line above it
  return s;
}
export { lerp, smooth, clamp };
