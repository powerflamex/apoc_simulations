// "What if you were on the Jupiter 2011 mission?" (Dec 10). A meme: five streamers on a secret NASA mission; the Keis (giant
// gold keys with a bored face) take four of them; only CaseOh gets home. You are the sixth crew member, at the near end of a
// 62 m glass-roofed corridor (y up, -z down the corridor; you at z = 0). Everything is a function of VIDEO time v, which is
// also clip A's time (the voice lines in sounds/ sit where they were said; BEATS.md has the table).
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const T_END = 47.0;                    // the white is full here (the loop point)
export const VIDEO_DURATION = 47.4;
export const LOOP = 0;
export const DUR = [VIDEO_DURATION];

// ---------------- the places ----------------
export const CAM0 = { x: -0.8, y: 1.62, z: 0 };
export const AIRLOCK_Z = -62;
export const LOCKERS = { x0: 1.3, x1: 4.0, z: -40.6 };          // Joe's supply lockers: a bank out from the right wall
export const BULK = { x0: -4.0, x1: -1.45, z: -27.6 };           // the half bulkhead with the big window (Kreek's radio under it)
export const HATCH = { x: -4.0, z: -2.6 };                      // the escape pod's hatch in the left wall, beside you

// ---------------- the beats ----------------
export const B = {
  stumble: 5.3,          // Mateo trips
  mateoGone: 8.4,        // the swarm has closed over him
  mateoTile: 9.0,
  alarm: 9.0,
  joeDive: 9.4,
  kei1: 12.6,            // the single Kei comes round the lockers
  joeFold: 16.6,
  joeTile: 17.4,
  faces: 19.6,           // the first face in Kreek's window
  burst: 23.6,           // the window bursts in
  kreekTile: 24.6,
  speedTurn: 25.3,
  charge: 28.35,         // a Kei charges Speed; he backflips over it
  flip: 28.55,
  ring: 30.4,
  close: 34.6,
  speedTile: 35.4,
  gun: 36.25,
  fire0: 37.85, fire1: 43.3,
  reload: 43.45,
  surge: 45.0,           // the Keis pour into the spot he just left (he's in the pod by then)
  pod: 44.1,             // the camera follows CaseOh as he runs for the hatch
  slam: 45.35,
  launch: 46.1,
  turnBack: 46.25,
};
// the shots: every ~0.25 s from fire0 to fire1 (a few double taps)
export const SHOTS = (() => { const o = []; let t = B.fire0, i = 0; while (t < B.fire1) { o.push(t); t += (i % 5 === 3 ? 0.17 : 0.26); i++; } return o; })();

// ---------------- the swarm's front (z of its nearest Keis along the open corridor) ----------------
export const frontZ = (v) => keys([
  [0, -59.0], [2.5, -55.0], [5.0, -50.0], [7.4, -47.6], [8.6, -45.0], [10.5, -43.2], [16.4, -42.4], [17.3, -38.0],
  [19.4, -29.0], [23.5, -28.6], [24.3, -22.5], [25.6, -17.5], [27.6, -14.6], [28.3, -14.2], [30.4, -13.6], [34.6, -10.5],
  [35.6, -7.0], [37.8, -6.2], [41.0, -5.2], [43.4, -4.6], [44.6, -4.3], [45.3, -2.4], [46.2, -2.2], [47.0, -2.05],
], v);

// ---------------- the camera: you never move; your phone zooms (vertical field of view, degrees) and turns ----------------
// [v, aim x, y, z, fov]
export const CAMK = [
  [0.0, 0.3, 1.75, -57.5, 7.5],
  [2.1, 0.3, 1.7, -53.0, 8.0],
  [3.5, 0.6, 1.9, -30.0, 50.0],
  [4.5, 0.4, 1.8, -36.0, 40.0],
  [5.2, 0.4, 1.0, -47.0, 15.0],
  [7.6, 0.4, 1.1, -46.5, 15.5],
  [8.8, 0.6, 1.2, -44.0, 20.0],
  [9.6, 1.5, 1.3, -41.0, 26.0],
  [11.2, 2.3, 1.15, -39.7, 11.5],
  [16.4, 2.25, 1.2, -39.8, 12.0],
  [17.4, 1.0, 1.6, -36.0, 28.0],
  [18.6, -2.65, 1.85, -27.0, 14.5],
  [23.4, -2.6, 1.9, -27.0, 16.0],
  [24.4, -1.2, 1.8, -23.0, 32.0],
  [25.3, 1.5, 1.3, -10.5, 30.0],
  [30.0, 1.4, 1.3, -10.0, 34.0],
  [34.6, 1.1, 1.4, -8.5, 42.0],
  [35.8, -1.6, 1.75, -6.0, 62.0],
  [44.2, -1.6, 1.75, -6.0, 62.0],
];
// the turn to the pod hatch (44.1 -> 44.5, following CaseOh) and back to the swarm (46.25 -> 46.55): extra yaw (rad, + = left)
export const podYaw = (v) => 0.95 * smooth(B.pod, B.pod + 0.4, v) * (1 - smooth(B.turnBack, B.turnBack + 0.32, v));

// ---------------- the crew ----------------
export const CREW = [
  { id: 'mateo', name: 'MATEO', danger: [0, B.mateoGone], tile: B.mateoTile, gone: B.mateoGone },
  { id: 'joe', name: 'JOE', danger: [B.joeDive - 0.4, B.joeFold + 0.5], tile: B.joeTile, gone: B.joeFold + 0.55 },
  { id: 'kreek', name: 'KREEK', danger: [18.0, B.burst + 0.6], tile: B.kreekTile, gone: B.burst + 0.6 },
  { id: 'speed', name: 'SPEED', danger: [B.speedTurn - 0.2, B.close + 0.5], tile: B.speedTile, gone: B.close + 0.6 },
  { id: 'caseoh', name: 'CASEOH', danger: [B.gun - 0.2, B.slam], tile: 999, gone: 999 },
];
export const crewLeft = (v) => 5 - CREW.filter((c) => v >= c.tile).length;

// ---------------- the white at the end ----------------
export const whiteAt = (v) => smooth(T_END - 0.12, T_END, v);

// ---------------- the counter: real seconds to 0:00 at the white ----------------
const LABEL = 'KEIS REACH YOU IN';
export function counterAt(v) {
  const t = Math.max(0, Math.ceil(T_END - 0.55 - v - 1e-6));          // (0:00 shows for the last half second before the white)
  return { label: LABEL, value: `0:${String(t).padStart(2, '0')}` };
}
export const lineAt = (v) => `CREW LEFT: ${crewLeft(v)}`;

// ---------------- the gold popups (the voice lines, shown while they are said) and the one caption ----------------
export const POPS = [
  [11.95, 14.3, 'HE CAN’T SEE ME'],
  [19.2, 22.5, 'HELLO? HELLO?'],
  [25.55, 27.2, 'WHAT WAS THAT?'],
  [36.35, 37.85, 'I GOT A GUN!'],
  [43.5, 44.55, 'RELOADING!'],
];
export function popupAt(v) {
  for (const [a, b, text] of POPS) {
    if (v >= a && v < b) {
      const dt = v - a, fi = clamp(dt / 0.1), fo = clamp((b - v) / 0.15);
      return { text, alpha: Math.min(fi, fo), rise: (1 - fi) * 16, dt };
    }
  }
  return null;
}
export const CAPTIONS = [
  [45.0, 46.85, 'Only CaseOh made it home.'],
];
export function captionAt(v) {
  if (popupAt(v)) return null;
  for (const [a, b, text] of CAPTIONS) {
    if (v >= a - 0.01 && v <= b + 0.01) {
      const fadeIn = clamp((v - a) / 0.2), fadeOut = clamp((b - v) / 0.15);
      return { text, alpha: Math.min(fadeIn, fadeOut), rise: (1 - fadeIn) * 14 };
    }
  }
  return null;
}

// ---------------- the state at video time v ----------------
export function state(v) {
  const s = { v };
  s.white = whiteAt(v);
  s.title = 1 - smooth(4.65, 4.95, v);
  s.front = frontZ(v);
  s.alarm = smooth(B.alarm, B.alarm + 0.3, v);
  return s;
}
export { lerp, smooth, clamp };
