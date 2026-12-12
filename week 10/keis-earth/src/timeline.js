// "What if the Keis from Jupiter 2011 came to Earth?" (Dec 11). A meme sequel to jupiter-2011: CaseOh's escape pod crashes
// into a packed city plaza at night and the Keis pour out of it. You stand on the top step of a fountain at the near end of
// the plaza (y up, -z ahead, you at z = 0). Everything is a function of VIDEO time v (BEATS.md has the table). After T_END
// (the full white) the scene is drawn at v - VIDEO_DURATION (just before frame 0) while the white clears: the loop.
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const T_END = 47.4;                    // the white is full here
export const VIDEO_DURATION = 47.75;          // the white clears over the last 0.35 s onto the frame-0 picture
export const LOOP = VIDEO_DURATION - T_END;
export const DUR = [VIDEO_DURATION];
// the time the scene is drawn at (after the white, the moments just before frame 0)
export const sceneT = (v) => (v > T_END ? v - VIDEO_DURATION : v);

// ---------------- the places ----------------
export const CAM0 = { x: 0, y: 2.62, z: 0 };         // your eyes, on the top step (1.0 m)
export const STEP = [{ z: -0.6, y: 1.0 }, { z: -1.2, y: 0.66 }, { z: -1.8, y: 0.33 }];   // step edges (the top step runs back from -0.6)
export const STEPS_W = 9;                               // the steps run x -9..9
export function groundY(x, z) {
  if (Math.abs(x) > STEPS_W || z < -1.8 || z > 14) return 0;
  return z > -0.6 ? 1.0 : z > -1.2 ? 0.66 : 0.33;
}
export const FOUNT = { x: 0, z: -42, r: 5.0, rim: 0.55 };   // the middle fountain
export const POD_REST = { x: 0.6, y: -0.35, z: -44.6 };      // the pod comes to rest in its far half
export const HATCH = { x: 0.62, y: 2.05, z: -43.55 };         // the hatch opening (world), facing you and up
export const KIOSK = { x: -9.0, z: -30.0 };                   // CaseOh hides behind it
export const STALLS = { x0: -17.5, x1: -5.5, z0: -57.5, z1: -48.0 };
export const BUSSTOP = { x: 16.2, z: -46.0 };
export const STREET = { x0: 18.0, x1: 27.0 };
export const TOWER = { x0: 8, x1: 30, z: -88, h: 150, scr: { x: 19, y0: 30, y1: 58, w: 19 } };

// ---------------- the beats ----------------
export const B = {
  hit: 3.0,              // the pod hits
  getUp: 5.4,
  hatch: 6.05,           // the hatch blows open
  climb: 6.35,           // CaseOh climbs out
  wave: 7.6,
  cheer: 7.0,
  face: 9.0,             // the first gold face rises out of the hatch
  hush: 9.35,
  noticed: 10.2,         // CaseOh turns round and sees it
  pour: 11.0,            // the Keis pour out
  run1: 11.2,            // CaseOh runs for the kiosk
  hide: 13.1,
  stalls: 13.9,          // the swarm sweeps the food stalls (13.9-15.2)
  screen: 16.9,          // the tower screen turns to faces (16.9-19.4)
  bus: 18.9,             // the bus comes along the cross street and round the corner
  busHit: 20.8,          // the swarm flows over it
  busStop: 22.4,         // it rolls to a stop, empty
  doors: 22.6,
  wave0: 22.7,           // the wave toward you
  run2: 23.0,            // CaseOh breaks from the kiosk and runs at you
  lens: 26.0,            // one Kei glides up to the lens (26.0-28.6)
  lensOff: 28.3,
  arrive: 29.0,          // CaseOh at your step
  gun: 30.6,             // turns to you, the blaster
  fire0: 32.35, fire1: 38.0,
  reload: 38.25,
  look1: 39.4,           // looks at you
  look2: 39.9,           // looks at the pod
  run3: 40.3,            // runs for the pod
  dive: 45.0,            // dives in
  slam: 45.55,
  pull: 45.95,           // the camera pulls back: the wall of faces
};
// the shots: every ~0.24 s from fire0 to fire1 (a few double taps)
export const SHOTS = (() => { const o = []; let t = B.fire0, i = 0; while (t < B.fire1) { o.push(t); t += (i % 5 === 3 ? 0.16 : 0.25); i++; } return o; })();

// ---------------- the pod's fall: 300 mph (134 m/s), 13 deg down, from the upper left, at you ----------------
export const POD_V = 134;
export const POD_DIR = (() => { const d = [0.1, -0.225, 0.974]; const n = Math.hypot(...d); return d.map((x) => x / n); })();
export const POD_HIT = { x: 0.55, y: 0.9, z: -45.2 };
export function podPos(v) {
  const s = Math.min(v, B.hit) - B.hit;          // (negative: before the hit)
  return { x: POD_HIT.x + POD_DIR[0] * POD_V * s, y: POD_HIT.y + POD_DIR[1] * POD_V * s, z: POD_HIT.z + POD_DIR[2] * POD_V * s };
}

// ---------------- the swarm's front (z of its nearest Keis down the plaza) ----------------
export const frontZ = (v) => keys([
  [B.wave0, -36], [24.0, -26], [25.2, -17.5], [26.2, -12.5], [28.5, -10.5], [30.5, -8.8], [32.3, -7.6], [35.0, -6.6], [38.0, -5.6],
  [39.4, -5.0], [45.0, -4.2], [45.9, -3.8], [46.5, -2.4], [47.4, -2.2],
], v);

// ---------------- the camera: you never move; your phone turns and zooms ----------------
// [v, aim x, y, z, vertical fov (deg)]
export const CAMK = [
  [-1.0, -16.5, 50, -224, 60],
  [0.0, -14.5, 45, -205, 60],
  [1.2, -8.5, 28, -132, 54],
  [2.3, -1.5, 12, -70, 42],
  [2.85, 0.4, 3.6, -46, 36],
  [3.4, 0.4, 3.8, -45, 40],
  [4.9, 0.5, 3.2, -44.5, 30],
  [5.7, 1.2, 2.2, -43.6, 15],
  [8.6, 1.3, 2.3, -43.6, 13.5],
  [9.5, 0.75, 2.6, -43.7, 8.5],
  [10.6, 0.85, 2.6, -43.7, 8.0],
  [11.5, 0.2, 9.0, -44, 40],
  [12.6, -1.0, 9.5, -44, 46],
  [13.5, -10.5, 3.2, -52, 22],
  [16.2, -10.5, 3.4, -52, 21],
  [16.9, 18.5, 43, -87, 22],
  [19.3, 18.5, 43, -87, 21],
  [19.9, 23.0, 3.2, -62, 13],
  [21.3, 20.5, 2.6, -52, 12],
  [22.5, 19.0, 2.4, -48, 13],
  [23.4, 0.5, 3.2, -30, 52],
  [25.8, 0.0, 2.8, -20, 54],
  [26.6, 0.0, 2.62, -10, 50],
  [28.4, 0.0, 2.62, -10, 50],
  [29.2, -0.6, 1.75, -8, 56],
  [31.8, -0.5, 1.8, -8, 58],
  [36.5, -0.2, 1.7, -8, 58],
  [38.0, -0.2, 1.2, -7, 60],
  [39.4, -0.5, 1.5, -7, 58],
];
// (the run back to the pod: the camera follows CaseOh, see main.js)

// ---------------- the crowd count ----------------
export const peopleAt = (v) => {
  const steps = [[14.35, 1160], [14.8, 1110], [21.2, 1050], [23.6, 1010], [24.2, 960], [24.8, 900], [25.4, 840], [26.0, 790], [27.0, 760],
    [28.0, 730], [30.5, 700], [39.6, 690], [46.0, 640]];
  let n = 1200; for (const [t, c] of steps) if (v >= t) n = c;
  return n;
};

// ---------------- the white at the end ----------------
export const whiteAt = (v) => (v > T_END ? 1 - smooth(T_END, VIDEO_DURATION - 0.02, v) : smooth(T_END - 0.2, T_END, v));

// ---------------- the counter ----------------
export function counterAt(v) {
  if (v > T_END || v < B.hit) {
    const t = v > T_END ? 3 : Math.max(0, Math.ceil(B.hit - v - 1e-6));
    return { label: 'POD LANDS IN', value: `0:${String(t).padStart(2, '0')}` };
  }
  const t = Math.max(0, Math.ceil(T_END - 0.5 - v - 1e-6));
  return { label: 'KEIS REACH YOU IN', value: `0:${String(t).padStart(2, '0')}` };
}
export const lineAt = (v) => `PEOPLE ON THE PLAZA: ${peopleAt(v > T_END ? 0 : v).toLocaleString('en-US')}`;

// ---------------- the roster (all four taken on Jupiter; CaseOh en route) ----------------
export const CREW = [
  { id: 'mateo', name: 'MATEO' }, { id: 'joe', name: 'JOE' }, { id: 'kreek', name: 'KREEK' }, { id: 'speed', name: 'SPEED' },
  { id: 'caseoh', name: 'CASEOH' },
];

// ---------------- the gold popups and the captions (never both at once) ----------------
export const POPS = [
  [6.7, 8.5, 'HE’S BACK'],
  [10.85, 12.7, 'HE DIDN’T COME ALONE'],
  [30.75, 32.3, 'I GOT A GUN!'],
  [38.2, 39.35, 'RELOADING!'],
];
export const CAPTIONS = [
  [5.0, 6.55, 'The pod hit the plaza at 300 mph.'],
  [13.4, 16.6, 'Every Kei that touches someone takes them.'],
  [45.55, 47.15, 'Only CaseOh got away. Again.'],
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
  const s = { v, t: sceneT(v) };
  s.white = whiteAt(v);
  // the title: frame 0 to ~5 s, and back with the loop as the white clears
  s.title = v > T_END ? 1 : 1 - smooth(4.65, 4.95, v);
  s.front = frontZ(s.t);
  return s;
}
export { lerp, smooth, clamp };
