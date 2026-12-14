// "What if you went back to save the Jupiter 2011 crew?" (Dec 13). Third in the series: the four were only presumed dead.
// They are still in the 62 m corridor, trapped by the Keis. You and CaseOh are back at the near end, in front of the escape
// pod's hatch (in the end wall behind you); CaseOh shoots each one free, nearest first, and each runs to you and into the pod.
// Dec 14 opening: frame 0 is the first video's frame 0 (Mateo running at you, the swarm pouring out of the far airlock behind
// him, "Help! The Keis are chasing me!"); then the phone whips to Speed. Mateo comes a little nearer in every wide shot.
// y up, -z down the corridor, you at z = 0. Everything is a function of video time v (BEATS.md has the table).
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const T_END = 46.4;                    // the white is full here (the loop point)
export const VIDEO_DURATION = 46.8;
export const LOOP = 0;
export const DUR = [VIDEO_DURATION];

// ---------------- the places ----------------
export const CAM0 = { x: -0.8, y: 1.6, z: 0 };
export const AIRLOCK_Z = -62;
export const SPEED0 = { x: 1.7, z: -10.0 };    // (right of centre: your line to Mateo at 0:00 passes left of the ring)
// Kreek's radio booth: a box against the left wall, its front wall (the big window) facing you
export const BOOTH = { x0: -4.0, x1: -1.15, z: -27.6, back: -30.4, wx0: -3.58, wx1: -1.47, wy0: 0.82, wy1: 3.02, h: 3.5 };
// the supply lockers: a bank of four tall lockers out from the right wall, doors facing you; Joe's is the left one
export const LOCKERS = { x0: 1.35, x1: 4.0, z: -40.6, d: 0.75, h: 2.25, n: 4 };
export const JOE_DOOR = { x0: 1.35, x1: 2.0 };
// the escape pod: its hatch in the end wall behind you (z = 1.5), a round metal cabin behind it
export const HATCH = { x: -1.3, y: 1.22, z: 1.5, rx: 0.82, ry: 1.18 };
export const POD = { x: -1.3, y: 1.4, r: 1.5, z0: 1.5, z1: 5.7 };

// ---------------- the beats ----------------
export const B = {
  gunUp: 0.0,
  whip: 2.85,            // from Mateo (far down the corridor) to Speed's ring
  ring0: 5.55,
  speedTurn: 6.2,        // Speed turns his back to you to face the last Keis
  flip: 7.55,            // the backflip out of the gap
  land: 8.3,
  sprint: 8.45,
  speedIn: 9.85,         // through the hatch
  hello: 9.65,
  windowShot: 11.9,
  burst: 11.97,
  slide: 12.15, slideEnd: 12.9, kreekUp: 13.25, kreekIn: 16.15,
  turn: 14.65,           // every Kei in the corridor snaps its face to you
  alarm: 14.7,
  guardShot: 18.95,
  door: 19.25,
  joeOut: 19.5,
  joeIn: 31.7,
  airlock: -5,           // (the far airlock is open from the start: the swarm pours out behind Mateo)
  mateoOut: -5,
  mateoBack: 24.3,       // the zoom goes back to Mateo, ~31 m out now
  volley0: 28.3, volley1: 33.9,
  reload: 34.05,
  stumble: 34.35,
  speedOut: 35.6,
  cover0: 36.35, cover1: 38.6,
  grab: 37.1,
  drag: 37.35,
  podIn: 39.05,          // Speed and Mateo through the hatch
  step: 39.05,           // you step back into the pod
  slam: 39.75,
  launch: 41.1,
  quiet: 42.95,
  joeTurn: 43.1,
  lunge: 45.0,
};

// ---------------- paths: [t, x, z] points, constant speed between them ----------------
function path(P, v) {
  if (v <= P[0][0]) return { x: P[0][1], z: P[0][2], i: 0, u: 0 };
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    if (v <= b[0]) { const u = (v - a[0]) / (b[0] - a[0]); return { x: lerp(a[1], b[1], u), z: lerp(a[2], b[2], u), i, u }; }
  }
  const e = P[P.length - 1]; return { x: e[1], z: e[2], i: P.length - 1, u: 1 };
}
const heading = (P, v) => { const a = path(P, v - 0.04), b = path(P, v + 0.04); return Math.atan2(b.x - a.x, b.z - a.z); };
export { path, heading };

// Speed: the ring 10 m out; the backflip toward you; the sprint into the pod; later back out for Mateo and in with him
export const SPEED_RUN = [[B.sprint, SPEED0.x, -7.55], [9.35, -1.25, -1.7], [B.speedIn, -1.55, 1.6]];
export const SPEED_BACK = [[B.speedOut, -1.55, 1.6], [36.0, -1.35, -1.6], [B.grab, -0.35, -10.1]];
export const DRAG = [[B.drag, 0.2, -10.6], [38.55, -1.2, -1.9], [B.podIn, -1.45, 1.6]];
// Kreek: inside the booth; out on the coin flood; the run to the pod
export const KREEK_IN = { x: -2.42, z: -27.98 };
// (the flood carries him off the heap onto the floor, 23 m out)
export const KREEK_RUN = [[B.kreekUp, -2.05, -23.0], [15.5, -1.55, -2.4], [B.kreekIn, -1.5, 1.6]];
// Joe: out of his locker, a calm walk diagonally to the left side, down it and into the pod
// (down the right side: clear of Kreek's coin heap and of your line to Mateo; at the end round behind you into the pod)
export const JOE_WALK = [[B.joeOut, 1.68, -40.55], [19.95, 1.6, -39.7], [20.3, 1.45, -38.6], [29.77, 1.45, -4.5], [30.62, 0.5, -1.6],
  [31.35, -0.3, 0.9], [B.joeIn, -1.2, 1.8]];
export function joeXAtZ(z) {
  for (let i = 2; i < JOE_WALK.length - 1; i++) { const a = JOE_WALK[i], b = JOE_WALK[i + 1]; if (z <= b[2]) return lerp(a[1], b[1], clamp((z - a[2]) / (b[2] - a[2]))); }
  return JOE_WALK[JOE_WALK.length - 1][1];
}
// Mateo: just out of the airlock at 0:00, running at you with the swarm 2.6 m behind; slow while the others are rescued
// (he stays behind Joe), faster once Joe is out; the stumble 11 m out; dragged in by Speed
export const MATEO_RUN = [[0, -0.32, -54.0], [3.0, -0.28, -50.2], [9.5, -0.22, -47.0], [15.5, -0.15, -43.6], [19.5, -0.1, -41.6],
  [B.mateoBack, 0.2, -31.0], [B.stumble, 0.2, -11.2]];

export function mateoZ(v) {
  if (v < B.stumble) return path(MATEO_RUN, v).z;
  if (v < B.drag) return lerp(-11.2, -10.6, smooth(B.stumble, B.stumble + 0.5, v));
  return path(DRAG, v).z;
}
// his x (with a little weave while he runs)
export function mateoX(v) {
  if (v < B.stumble) return path(MATEO_RUN, v).x + 0.18 * Math.sin(v * 1.3) * (1 - smooth(B.stumble - 0.8, B.stumble, v));
  if (v < B.drag) return 0.2;
  return path(DRAG, v).x;
}

// ---------------- the swarm's front (z of its nearest Keis; it pours out of the airlock behind Mateo) ----------------
export function frontZ(v) {
  if (v < B.stumble) return path(MATEO_RUN, v).z - 2.6;
  return keys([[B.stumble, path(MATEO_RUN, B.stumble).z - 2.6], [35.2, -14.0], [36.4, -14.1], [B.grab, -13.6], [B.drag, -13.3],
    [38.55, -5.8], [B.podIn, -3.6], [39.45, -1.3], [B.slam, 0.4], [40.2, 0.95]], v);
}

// ---------------- the camera: you never move until you step back into the pod; your phone zooms and turns ----------------
// (the aim and the zoom; main.js adds the hand-held wobble, the shake and the pod's launch)
const PX = 1920;
export const fovFor = (h, px, d) => 2 * Math.atan((h * PX) / (2 * px * Math.max(d, 0.3))) * 180 / Math.PI;
const dist = (x, y, z) => Math.hypot(x - CAM0.x, y - CAM0.y, z - CAM0.z);
const mix = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), fov: Math.exp(lerp(Math.log(a.fov), Math.log(b.fov), k)) });
function track(p, y, px, maxFov = 60, minFov = 4) {
  const d = dist(p.x, y, p.z);
  return { x: p.x, y, z: p.z, fov: clamp(fovFor(1.85, px, d), minFov, maxFov) };
}
export function camAim(v) {
  // 0:00 Mateo far down the corridor running at you, the swarm behind him (the first video's frame 0)
  const mOpen = { x: mateoX(v), y: 1.62, z: mateoZ(v), fov: 5.6 };
  // the ring (Speed's feet low in the frame, the faces round him under the title)
  const ring = { x: SPEED0.x, y: 1.92, z: -10, fov: lerp(27.5, 25.5, smooth(3.2, 8.1, v)) };
  if (v < B.land) return mix(mOpen, ring, smooth(B.whip, B.whip + 0.38, v));
  // the sprint: keep him big, then whip over to Kreek's booth as he leaves the frame on the left
  const c = mix(ring, track(path(SPEED_RUN, Math.min(v, 9.3)), 1.2, 1250, 56), smooth(B.land, B.sprint + 0.3, v));
  const booth = { x: -2.52, y: 1.9, z: -27.6, fov: lerp(9.0, 8.3, smooth(9.7, 11.85, v)) };
  if (v < B.windowShot + 0.1) return mix(c, booth, smooth(9.25, 9.62, v));
  // the burst and the slide: down to the pile (the flood carries him off it onto the floor)
  const pile = { x: -2.25, y: 0.7, z: -24.4, fov: 10.5 };
  if (v < B.kreekUp) return mix(booth, pile, smooth(12.1, 12.75, v));
  // Kreek runs at you and out of the frame; the camera holds down the corridor for the turn (Mateo and the swarm far down it)
  const wide = { x: -0.25, y: 1.95, z: -40, fov: 26 };
  if (v < 15.6) {
    const p = path(KREEK_RUN, Math.min(v, 14.5));
    const k = track(p, 1.15, 950, 46, 12.5);
    return mix(mix(pile, k, smooth(B.kreekUp - 0.1, B.kreekUp + 0.5, v)), wide, smooth(14.0, 14.6, v));
  }
  // the lockers 40 m out (the guard Kei and Joe's door)
  const lock = { x: 1.38, y: 1.62, z: -40.2, fov: lerp(6.8, 6.2, smooth(16.2, 19.0, v)) };
  if (v < 19.5) return mix(wide, lock, smooth(15.55, 16.2, v));
  // Joe's walk: follow him, framed right of centre so Mateo and the swarm coming behind him show on the left; then to Mateo
  const jp = path(JOE_WALK, Math.min(v, 24.6));
  const mp = { x: mateoX(v), z: mateoZ(v) };
  const jt = track(jp, 1.15, 640, 30, 5.6);
  // (the aim turned from Joe toward Mateo by 55% of the angle between them: Joe right of centre, Mateo left of it)
  const aJ = Math.atan2(jp.x - CAM0.x, CAM0.z - jp.z), aM = Math.atan2(mp.x - CAM0.x, CAM0.z - mp.z);
  const joe = { ...jt, x: CAM0.x + Math.tan(lerp(aJ, aM, 0.55)) * (CAM0.z - jp.z) };
  const followJ = mix(lock, joe, smooth(19.5, 20.2, v));
  if (v < B.mateoBack) return followJ;
  const mat = track(mp, 1.2, lerp(600, 980, smooth(24.6, B.stumble, v)), 30, 4.6);
  const mateoTele = { ...mat, y: 1.45 };
  if (v < B.stumble) return mix(followJ, mateoTele, smooth(B.mateoBack, B.mateoBack + 0.7, v));
  // the stumble 11 m out, Speed running out to him, the drag back to you
  const down = { x: 0.15, y: 1.0, z: -10.6, fov: lerp(23, 27, smooth(B.stumble, B.grab, v)) };
  const dp = path(DRAG, Math.min(Math.max(v, B.drag), 38.75));
  const pair = { x: dp.x + 0.2, y: lerp(1.05, 1.45, smooth(B.drag, 38.6, v)), z: dp.z - 1.0, fov: clamp(fovFor(2.0, 1150, dist(dp.x, 1.0, dp.z)), 24, 58) };
  if (v < B.drag) return mix(mateoTele, down, smooth(B.stumble - 0.1, B.stumble + 0.5, v));
  if (v < B.step) return mix(down, pair, smooth(B.drag - 0.05, B.drag + 0.45, v));
  // into the pod (main.js moves the camera back through the hatch); straight ahead at the porthole
  const port = { x: HATCH.x, y: 1.7, z: -20, fov: 60 };
  if (v < B.launch) return mix(pair, port, smooth(B.step, B.step + 0.35, v));
  return port;     // (the pod scene's own aims are in podCam)
}
// the camera's own position: still at CAM0 until you step back into the pod
export function camPos(v) {
  const back = smooth(B.step, B.step + 0.5, v);
  const thrown = smooth(B.launch, B.launch + 0.55, v);
  return {
    x: lerp(CAM0.x, POD.x + 0.02, smooth(B.step, B.step + 0.35, v)),
    y: lerp(CAM0.y, 1.58, back),
    z: lerp(lerp(CAM0.z, 2.45, back), 4.85, thrown),
  };
}
// inside the pod: the porthole, then the cheer, then Joe (his head is passed in from crew.js)
export function podAim(v, joeHead) {
  const port = { x: HATCH.x, y: 1.72, z: -20, fov: 60 };
  const cheer = { x: HATCH.x + 0.1, y: 1.55, z: 1.5, fov: 70 };
  let c = mix(port, cheer, smooth(B.launch, B.launch + 0.5, v));
  if (joeHead) {
    const j = { x: joeHead.x, y: joeHead.y - 0.02, z: joeHead.z, fov: lerp(46, 27, smooth(B.joeTurn + 0.1, B.lunge, v)) };
    c = mix(c, j, smooth(B.quiet, B.joeTurn + 0.8, v));
    if (v > B.lunge) c = { ...j, fov: lerp(27, 58, smooth(B.lunge, B.lunge + 0.8, v)) };
  }
  return c;
}
// the pod's launch: everything inside it (and you) goes up
export function launchOff(v) {
  const t = Math.max(0, v - B.launch);
  return { x: 0, y: 4.5 * t * t, z: 0.6 * t * t };
}

// ---------------- the crew ----------------
export const CREW = [
  { id: 'speed', name: 'SPEED', danger: [3.2, 9.6], saved: B.speedIn + 0.05 },
  { id: 'kreek', name: 'KREEK', danger: [9.6, 15.3], saved: B.kreekIn },
  { id: 'joe', name: 'JOE', danger: [15.9, 24.3], saved: B.joeIn, kei: 43.7 },
  { id: 'mateo', name: 'MATEO', danger: [24.45, 39.05], saved: B.slam },
  { id: 'caseoh', name: 'CASEOH', danger: [-1, -1], saved: -1 },
];
export const savedCount = (v) => CREW.filter((c) => c.saved > 0 && v >= c.saved).length;

// ---------------- the shots (every one bursts a Kei into gold coins) ----------------
// kind: ring (11 round Speed, nearest first), window (four bolts into Kreek's booth), guard (the one at Joe's locker),
// volley (over Mateo's head: the Keis hanging under the roof, then the swarm's front), cover (over Speed and Mateo)
export const SHOTS = (() => {
  const o = [];
  const ring = [1.95, 2.16, 2.37, 2.55, 2.76, 2.97, 3.16, 3.37, 3.6, 3.98, 4.22].map((t) => t + (B.ring0 - 1.95));
  ring.forEach((t, k) => o.push({ t, kind: 'ring', k }));
  [0, 0.11, 0.22, 0.35].forEach((t, k) => o.push({ t: B.windowShot + t, kind: 'window', k }));
  o.push({ t: B.guardShot, kind: 'guard', k: 0 });
  let t = B.volley0, i = 0; while (t < B.volley1) { o.push({ t, kind: 'volley', k: i }); t += (i % 5 === 3 ? 0.17 : 0.25); i++; }
  t = B.cover0; i = 0; while (t < B.cover1) { o.push({ t, kind: 'cover', k: i }); t += (i % 4 === 2 ? 0.18 : 0.26); i++; }
  return o;
})();
// the gun is up (in the lower right of the frame) while he fires
export function gunUp(v) {
  let g = 0;
  for (const [a, b] of [[-1, 8.15], [11.45, 12.55], [18.55, 19.4], [27.7, 34.9], [35.9, 38.85]]) g = Math.max(g, smooth(a, a + 0.45, v) * (1 - smooth(b, b + 0.4, v)));
  return g;
}

// ---------------- the white at the end ----------------
export const whiteAt = (v) => smooth(T_END - 0.4, T_END, v);

// ---------------- the counter: real seconds to 0:00 at the end ----------------
const LABEL = 'KEIS REACH YOU IN';
export function counterAt(v) {
  const t = Math.max(0, Math.ceil(T_END - 0.55 - v - 1e-6));
  return { label: LABEL, value: `0:${String(t).padStart(2, '0')}` };
}
export const lineAt = (v) => `CREW SAVED: ${savedCount(v)} of 4`;

// ---------------- popups (heavy gold, while their thing is on screen) and captions (never both at once) ----------------
export const POPS = [
  [9.75, 11.8, 'HELLO? HELLO?'],
  [16.3, 18.65, 'HE CAN’T SEE ME'],
  [34.05, 35.3, 'RELOADING!'],
  [43.55, 45.25, 'JOE?'],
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
  [12.4, 15.2, 'Every shot turns one Kei into coins.'],
  [19.7, 23.7, 'There are 10,000 Keis in this corridor.'],
  [39.95, 42.55, 'You saved all four.'],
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
  s.inPod = v >= B.step + 0.3;
  return s;
}
export { lerp, smooth, clamp };
