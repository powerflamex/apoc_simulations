// "What if the Keis from Jupiter 2011 came to Earth?" (Dec 11). A meme sequel to jupiter-2011: CaseOh's escape pod crashes
// into a packed city plaza at night and the Keis pour out of it. You stand on the top step of a fountain at the near end of
// the plaza (y up, -z ahead, you at z = 0). Everything is a function of VIDEO time v (BEATS.md has the table). After T_END
// (the full white) the scene is drawn at v - VIDEO_DURATION (just before frame 0) while the white clears: the loop.
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
// The story clock runs OFF seconds ahead of the video: frame 0 is the pod already crashed in the fountain, the hatch open, the
// first Kei halfway out (the fall and the crash before it are never shown; Dec 12 fix pass: viewers came for the Keis).
export const OFF = 9.0;
export const T_END = 45.3;                    // the white is full here (video time)
export const VIDEO_DURATION = 45.65;          // the white clears over the last 0.35 s onto the frame-0 picture
export const LOOP = VIDEO_DURATION - T_END;
export const DUR = [VIDEO_DURATION];
// the story time the scene is drawn at (after the white, the moments just before frame 0)
export const sceneT = (v) => (v > T_END ? v - VIDEO_DURATION : v) + OFF;
// the extra seconds put into the first cut's later beats (its story times, shifted): the faces at the lens +2.0 s, the gun
// stretch +3.5 s, the wall of faces at the end +1.4 s
export const LS = (o) => o + (o >= 27.0 ? 2.0 : 0) + (o >= 35.5 ? 3.5 : 0) + (o >= 46.4 ? 1.4 : 0);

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
  hit: 3.0,              // the pod hit (before frame 0; never shown)
  getUp: 5.4,
  hatch: 6.05,           // the hatch blew open
  climb: 6.35,
  wave: 99, cheer: 99, hush: 99,       // (the first cut's wave and cheer: gone)
  face: 8.0,             // the first gold face rising out of the hatch (halfway out at frame 0, all out by ~10.3)
  noticed: 9.0,          // CaseOh, half out of the hatch, looking back up at it
  drop: 10.45,           // he drops off the hatch into the basin
  pour: 11.0,            // the Keis pour out
  run1: 11.2,            // CaseOh runs for the kiosk
  hide: 13.1,
  stalls: 13.3,          // the swarm sweeps the food stalls (13.3-14.6)
  swoop: 15.95,          // one Kei dives at your lens, hangs in front of it, whips past (15.4-16.5)
  screen: 16.9,          // the tower screen turns to faces (16.9-19.4)
  bus: 18.9,             // the bus comes along the cross street and round the corner
  busHit: 20.8,          // the swarm flows over it
  busStop: 22.4,         // it rolls to a stop, empty
  doors: 22.6,
  wave0: 22.7,           // the wave toward you
  run2: 23.0,            // CaseOh breaks from the kiosk and runs at you
  lens: 26.0,            // one Kei glides up to the lens (26.0-30.3)
  lens2: 28.2,           // a second face pushes in beside it
  lensOff: LS(28.3),
  arrive: LS(29.0),      // CaseOh at your step
  gun: LS(30.6),         // turns to you, the blaster
  fire0: LS(32.35), fire1: LS(38.0),
  burstLens: 39.0,       // he blasts the Kei right in front of you: its coins fly at the lens
  reload: LS(38.25),
  look1: LS(39.4),       // looks at you
  look2: LS(39.9),       // looks at the pod
  run3: LS(40.3),        // runs for the pod
  dive: LS(45.0),        // dives in
  slam: LS(45.55),
  pull: LS(45.95),       // the camera pulls back: the wall of faces (they press in until the white)
};
// the shots: every ~0.24 s from fire0 to fire1 (a few double taps); a short gap while the one in front of you comes close, then
// that one (B.burstLens)
export const SHOTS = (() => { const o = []; let t = B.fire0, i = 0; while (t < B.fire1) { if (t < B.burstLens - 0.75 || t > B.burstLens + 0.2) o.push(t); t += (i % 5 === 3 ? 0.16 : 0.25); i++; }
  o.push(B.burstLens); return o.sort((a, b) => a - b); })();
export const LENS_SHOT = SHOTS.indexOf(B.burstLens);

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
].map(([t, z]) => [LS(t), z]), v);

// ---------------- the camera: you never move; your phone turns and zooms ----------------
// [v, aim x, y, z, vertical fov (deg)]
export const CAMK = [
  // frame 0: the phone zoomed in on the crashed pod (the first Kei halfway out of the hatch, CaseOh on its lip)
  [7.5, 0.6, 2.6, -43.6, 9.0],
  [9.0, 0.6, 2.6, -43.6, 9.0],
  [10.5, 0.62, 2.95, -43.6, 8.2],
  // the pour: up and out with them
  [11.0, 0.6, 3.6, -43.8, 12],
  [11.6, 0.2, 9.0, -44, 40],
  [12.5, -1.0, 9.5, -44, 46],
  // the food stalls
  [12.95, -10.5, 3.2, -52, 22],
  [15.05, -10.5, 3.4, -52, 21],
  // back to the plaza: one of them dives at you
  [15.4, 0.0, 3.4, -24, 52],
  [16.45, 0.0, 3.0, -22, 52],
  // the tower screen, the bus, the wave
  [16.9, 18.5, 43, -87, 22],
  [19.3, 18.5, 43, -87, 21],
  [19.9, 23.0, 3.2, -62, 13],
  [21.3, 20.5, 2.6, -52, 12],
  [22.5, 19.0, 2.4, -48, 13],
  [23.4, 0.5, 3.2, -30, 52],
  [25.8, 0.0, 2.8, -20, 54],
  // the faces at your lens
  [26.6, 0.0, 2.62, -10, 50],
  [28.0, 0.0, 2.62, -10, 50],
  [28.6, 0.1, 2.75, -10, 52],
  [30.4, 0.1, 2.75, -10, 52],
  // CaseOh on your step, the gun
  [31.2, -0.6, 1.75, -8, 56],
  [33.8, -0.5, 1.8, -8, 58],
  [36.6, -0.4, 1.9, -8, 56],
  // in on the Keis bursting
  [37.1, 0.8, 2.5, -9, 30],
  [38.2, 0.6, 2.5, -9, 28],
  // the one right in front of you
  [38.6, 0.85, 2.35, -4.8, 40],
  [39.4, 0.85, 2.3, -4.8, 42],
  // the coins round your feet
  [40.0, -0.3, 0.9, -4.5, 58],
  [41.3, -0.4, 1.0, -5.0, 58],
  [42.0, -0.2, 1.7, -8, 58],
  [43.5, -0.2, 1.2, -7, 60],
  [44.9, -0.5, 1.5, -7, 58],
];
// (the run back to the pod: the camera follows CaseOh, see main.js)

// ---------------- the crowd count ----------------
export const peopleAt = (v) => {
  const steps = [[13.75, 1160], [14.2, 1110], [21.2, 1050], [23.6, 1010], [24.2, 960], [24.8, 900], [25.4, 840], [26.0, 790], [27.0, 760],
    [LS(28.0), 730], [LS(30.5), 700], [LS(39.6), 690], [LS(46.0), 640]];
  let n = 1200; for (const [t, c] of steps) if (v >= t) n = c;
  return n;
};

// ---------------- the white at the end ----------------
export const whiteAt = (v) => (v > T_END ? 1 - smooth(T_END, VIDEO_DURATION - 0.02, v) : smooth(T_END - 0.2, T_END, v));

// ---------------- the counter ----------------
export function counterAt(v) {
  const t = v > T_END ? 45 : Math.max(0, Math.ceil(T_END - 0.5 - v - 1e-6));
  return { label: 'KEIS REACH YOU IN', value: `0:${String(t).padStart(2, '0')}` };
}
export const lineAt = (v) => `PEOPLE ON THE PLAZA: ${peopleAt(v > T_END ? 0 : sceneT(v)).toLocaleString('en-US')}`;

// ---------------- the roster (all four taken on Jupiter; CaseOh en route) ----------------
export const CREW = [
  { id: 'mateo', name: 'MATEO' }, { id: 'joe', name: 'JOE' }, { id: 'kreek', name: 'KREEK' }, { id: 'speed', name: 'SPEED' },
  { id: 'caseoh', name: 'CASEOH' },
];

// ---------------- the gold popups and the captions (never both at once) ----------------
// (video time; the first cut's HE'S BACK and HE DIDN'T COME ALONE are gone: the title is still up at the pour)
const V = (o) => o - OFF;
export const POPS = [
  [V(B.gun + 0.15), V(B.gun + 1.7), 'I GOT A GUN!'],
  [V(B.reload - 0.05), V(B.reload + 1.1), 'RELOADING!'],
];
export const CAPTIONS = [
  [4.95, 6.85, 'Every Kei that touches someone takes them.'],
  [V(B.slam), V(B.slam) + 1.9, 'Only CaseOh got away. Again.'],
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
