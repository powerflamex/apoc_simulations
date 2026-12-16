// "What if you were a Kei on the Jupiter 2011 mission?" (Dec 15). Fourth in the series: the same corridor and the same four
// minutes, seen by one of the Keis. The camera IS a Kei: it floats at head height and flies down the corridor with the swarm;
// two or three gold Kei faces ride at the edges of the frame (your own side). Everyone a Kei touches turns gold, gets the
// bored Kei face and floats up into the swarm. The finish line is the escape pod's hatch at the near end, where CaseOh stands
// with his blaster.
// y up; the airlock is at z = -62, the pod's hatch in the end wall at z = 1.5 (you fly +z toward it after the first whip).
// Looking +z, screen-left is +x: Kreek's booth is on the +x side (left), the lockers on the -x side (right).
// Everything is a function of video time v (BEATS.md has the table).
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const T_SHOT = 45.5;                   // CaseOh fires at the lens
export const T_END = 46.0;                    // the white is full here
export const VIDEO_DURATION = 46.4;
export const LOOP = 0;
export const DUR = [VIDEO_DURATION];

// ---------------- the places ----------------
export const AIRLOCK_Z = -62;
export const SPEED0 = { x: 0.1, z: -46.6 };
// Kreek's radio booth: a box against the +x wall, its front wall (the big window) facing -z (toward you as you come), a door
// in its side wall (the corridor side, x = x0) near the front
export const BOOTH = { x0: 1.15, x1: 4.0, z: -42.0, back: -39.2, wx0: 1.47, wx1: 3.58, wy0: 0.82, wy1: 3.02, h: 3.5, dz0: -41.8, dz1: -40.95, dh: 2.15 };
// the supply lockers: a bank of four tall lockers against the -x wall, doors facing -z; Joe's is the one nearest the middle
export const LOCKERS = { x0: -4.0, x1: -1.35, z: -37.125, d: 0.75, h: 2.25, n: 4, front: -37.5 };
export const JOE_DOOR = { x0: -2.0125, x1: -1.35, cx: -1.68 };
export const SLOT_Y = 1.665;
export const KREEK_TAP = { x: 2.5, y: 1.81 };     // where you tap the booth's glass (the crack starts there)
// the escape pod: its hatch in the end wall (z = 1.5), a round metal cabin behind it
export const HATCH = { x: 0, y: 1.22, z: 1.5, rx: 0.82, ry: 1.18 };
export const POD = { x: 0, y: 1.4, r: 1.5, z0: 1.5, z1: 5.7 };
export const CASEOH0 = { x: 0.05, z: 1.95 };

// ---------------- the beats ----------------
export const B = {
  whip: 2.85, whipEnd: 3.45,   // you spin round as Mateo ducks under you
  duck: 3.15,
  speedIn: 3.6,                // Speed steps into your path
  punch: 4.95, hit: 5.08,      // the glove reaches the lens
  ring0: 5.45, ring1: 7.2,     // Keis ring him
  touch1: 7.0,                 // you touch Speed
  kreekRun: 7.82, slam: 8.2,   // Kreek darts into the booth and slams the door
  hello: 8.62,
  tap: 11.0, burst: 11.45,
  touch2: 11.85,               // Kreek
  backOut: 12.85,
  alarm: 13.0,
  gunLine: 13.35,
  shot1: 14.5,                 // the Kei 1 m to your left
  toLockers: 15.4,
  joeLine: 16.35,
  tilt: 18.25,
  door: 19.42,
  touch3: 19.95,               // Joe
  run: 20.7,
  volley0: 21.35, volley1: 33.85,
  reload: 34.0,
  stumble: 34.5,
  touch4: 35.75,               // Mateo
  gunUp0: 39.0, gunUp1: 40.4,
  rush: 43.8,
  doorShut0: 38.4,
};
export const RISE = 0.35;      // a caught one starts to float up this long after the touch
export const RISE_H = { speed: 3.9, kreek: 1.2, joe: 3.3, mateo: 3.9 };
const CATCH = { speed: B.touch1, kreek: B.touch2, joe: B.touch3, mateo: B.touch4 };
export const riseOf = (id, v) => RISE_H[id] * Math.pow(clamp((v - CATCH[id] - RISE) / 1.2), 1.45);
// (and they drift aside as they go up, out of your way: Speed and Mateo to your right)
export const driftOf = (id, v) => ({ speed: -0.9, kreek: 0, joe: 0.3, mateo: -0.8 })[id] * smooth(CATCH[id] + RISE, CATCH[id] + RISE + 1.0, v);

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

// Mateo: out of the airlock at 0:00 running at you, under you at 3.15, then down the corridor ahead of you (slow through the
// crowd, faster once you are on his tail), the stumble 3 m from the hatch
export const MATEO_RUN = [[0, 0.0, -54.5], [2.3, 0.0, -51.5], [B.duck, 0.05, -49.35], [3.6, -0.4, -48.2], [4.2, -1.0, -46.8],
  [5.0, -1.05, -45.6], [8.0, -0.55, -41.5], [13.0, -0.3, -34.5], [21.0, -0.75, -24.0], [B.stumble, -0.7, -1.6]];
export const mateoZ = (v) => path(MATEO_RUN, Math.min(v, B.stumble)).z;
export const mateoX = (v) => path(MATEO_RUN, Math.min(v, B.stumble)).x + 0.12 * Math.sin(v * 1.3) * (1 - smooth(B.stumble - 0.8, B.stumble, v)) * smooth(3.6, 4.5, v);
// Speed: steps into your path from the left (+x)
export const SPEED_IN = [[B.speedIn, 1.35, -46.95], [4.15, SPEED0.x, SPEED0.z]];
// Kreek: in front of his booth, then in through the side door and over to the window (his face behind the glass)
export const KREEK_RUN = [[B.kreekRun, 0.7, -43.0], [8.03, 0.95, -41.45], [8.19, 1.55, -41.35], [8.62, 2.48, -41.55]];
export const KREEK_WIN = { x: 2.48, z: -41.55 };
// Joe: crouched in his locker, eyes at the slot
export const JOE0 = { x: JOE_DOOR.cx, z: -37.3 };

// ---------------- the camera (you): position, the point you look at, the zoom, the roll ----------------
// (main.js adds the float wobble and the knocks)
const V = (x, y, z) => ({ x, y, z });
const lerpV = (a, b, k) => V(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const norm = (a) => { const l = len(a) || 1; return V(a.x / l, a.y / l, a.z / l); };
// a pose: p (position), d (unit look direction), fov, roll
const pose = (p, look, fov, roll = 0) => ({ p, d: norm(sub(look, p)), fov, roll, f: len(sub(look, p)) });
function mixPose(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  return { p: lerpV(a.p, b.p, k), d: norm(lerpV(a.d, b.d, k)), fov: Math.exp(lerp(Math.log(a.fov), Math.log(b.fov), k)), roll: lerp(a.roll, b.roll, k), f: lerp(a.f, b.f, k) };
}
// faces (eye-level points) of the crew, for aiming
const mateoFace = (v) => V(mateoX(v), 1.72, mateoZ(v));
export const camZRun = (v) => keys([[B.run, -38.6], [24.0, -32.4], [30.0, -17.5], [B.reload, -7.2], [35.3, -3.15]], v);

// the shots in order: each is [start time, blend time, pose function]
const CAM = [
  // 0:00 backing away in front of Mateo (2 m), his face and raised arms in the middle, the swarm pouring out behind him
  [0, 0, (v) => {
    const mz = mateoZ(v);
    const cz = v < 2.3 ? mz + 1.65 : lerp(-49.85, -49.32, smooth(2.3, 2.85, v));
    const p = V(0.0, 1.66, cz);
    const f = mateoFace(v);
    // (he comes nearer from 2.3 and ducks: the aim follows his face down)
    const look = V(f.x * 0.6, lerp(1.84, 1.25, smooth(2.45, 3.0, v)), Math.min(f.z, cz - 0.6));
    return pose(p, look, lerp(60, 66, smooth(2.2, 2.9, v)));
  }],
  // the whip: you spin round (following him to the -x side) as he ducks under you; far ahead CaseOh stands lit in the hatch
  [B.whip, 0.12, (v) => {
    const u = smooth(B.whip, B.whipEnd, v);
    const yaw = Math.PI * (1 - u);          // pi (looking -z) -> 0 (looking +z), turning through -x
    const pitch = -0.32 * Math.sin(Math.PI * u);
    const p = V(0.0, 1.66, -49.32 + 0.25 * u);
    const d = V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    return { p, d: norm(d), fov: lerp(64, 56, u), roll: -0.12 * Math.sin(Math.PI * u), f: 3 };
  }],
  // Speed steps into your path; you drift at him (his face 0.9 m away at the punch)
  [B.whipEnd, 0.35, (v) => {
    const z = keys([[B.whipEnd, -49.07], [4.2, -48.3], [B.punch, -47.55]], v);
    const sx = lerp(0.05, 0.35, smooth(4.3, B.punch, v));
    const look = V(lerp(0.0, lerp(SPEED0.x, 0.35, smooth(4.3, B.punch, v)), smooth(3.6, 4.3, v)), lerp(1.45, lerp(1.62, 1.52, smooth(4.3, B.punch, v)), smooth(3.6, 4.4, v)), lerp(-30, SPEED0.z, smooth(3.5, 4.3, v)));
    const py = lerp(1.6, 1.41, smooth(4.6, B.punch, v));
    return pose(V(sx, py, z), V(look.x, lerp(look.y, 1.41, smooth(4.6, B.punch, v)), look.z), lerp(56, 60, smooth(3.6, 4.8, v)));
  }],
  // the ring: pulled back a little to see them circle him; then in through the gap to his face
  [B.hit + 0.5, 0.6, (v) => {
    const z = keys([[B.hit + 0.5, -47.5], [6.0, -48.15], [6.55, -48.15], [B.touch1, -47.22], [7.35, -47.18]], v);
    const y = keys([[6.55, 1.68], [B.touch1, 1.6]], v);
    const look = V(SPEED0.x, keys([[6.0, 1.55], [6.7, 1.6], [B.touch1, 1.6]], v), SPEED0.z);
    return pose(V(SPEED0.x - 0.02, y, z), look, keys([[6.0, 64], [6.6, 62], [B.touch1, 56]], v));
  }],
  // Speed floats up out of the frame (the aim follows him a little)
  [7.4, 0.25, (v) => {
    const look = V(SPEED0.x, 1.6 + Math.min(riseOf('speed', v), 0.9), SPEED0.z);
    return pose(V(SPEED0.x - 0.02, 1.6, -47.18 - 0.3 * smooth(7.4, 7.9, v)), look, 58);
  }],
  // Kreek darts into his booth (left) and slams the door
  [7.6, 0.38, (v) => {
    const p = V(lerp(0.1, 0.45, smooth(7.6, 8.4, v)), 1.72, lerp(-47.3, -45.6, smooth(7.6, 8.45, v)));
    return pose(p, V(lerp(0.75, 1.25, smooth(7.8, 8.2, v)), 1.35, lerp(-42.8, -41.5, smooth(7.8, 8.15, v))), 54);
  }],
  // to the booth's window: his face behind the glass; the Keis press on it round you
  [8.4, 0.5, (v) => {
    const z = keys([[8.9, -43.3], [B.tap - 0.15, -43.12], [B.tap + 0.08, -42.32], [B.burst, -42.32], [B.burst + 0.3, -42.12], [B.touch2, -42.1]], v);
    const y = keys([[8.9, 1.84], [B.burst, 1.84], [B.touch2, 1.79]], v);
    const look = V(KREEK_WIN.x + 0.01, keys([[8.9, 1.72], [B.burst, 1.76], [B.touch2, 1.79]], v), KREEK_WIN.z);
    return pose(V(KREEK_WIN.x + 0.02, y, z), look, keys([[8.9, 46], [B.tap, 48], [B.burst + 0.1, 54], [B.touch2, 56]], v));
  }],
  // Kreek floats up to the booth's roof
  [12.3, 0.25, (v) => pose(V(KREEK_WIN.x + 0.02, 1.79, -42.1 - 0.35 * smooth(12.3, 12.8, v)), V(KREEK_WIN.x, 1.79 + riseOf('kreek', v), KREEK_WIN.z), 58)],
  // back out through the window and round to the corridor: the alarm, the first shots from the far hatch
  [B.backOut, 0.75, (v) => {
    const z = keys([[13.6, -43.3], [B.toLockers, -42.4]], v);
    return pose(V(lerp(0.9, 0.2, smooth(13.2, 14.2, v)), 1.76, z), V(0.0, 1.45, 0.0), 50);
  }],
  // up to the little window in Joe's locker door: his eyes 30 cm from the lens; the head tilt; pulled back as the door opens
  [B.toLockers + 0.15, 0.9, (v) => {
    const z = keys([[16.4, -37.94], [B.door - 0.15, -37.9], [B.door + 0.25, -38.75], [19.7, -38.75], [B.touch3, -37.88], [20.4, -37.86]], v);
    const x = keys([[B.door - 0.15, JOE_DOOR.cx], [B.door + 0.25, -1.35], [19.7, -1.4], [B.touch3, JOE0.x]], v);
    const roll = 0.36 * smooth(B.tilt, B.tilt + 0.6, v) * (1 - smooth(19.0, 19.35, v));
    const fy = keys([[B.door, SLOT_Y], [B.touch3, 1.64]], v);
    return pose(V(x, keys([[B.door, SLOT_Y], [B.touch3, 1.64]], v), z), V(JOE0.x, fy, -36.9), keys([[16.4, 58], [B.door, 58], [B.door + 0.25, 62], [B.touch3, 56]], v), roll);
  }],
  // Joe floats out and up
  [20.4, 0.25, (v) => pose(V(JOE0.x + 0.1, 1.64, -37.86 - 1.1 * smooth(20.35, 20.9, v)), V(JOE0.x, 1.64 + Math.min(riseOf('joe', v), 1.0), -37.75), 60)],
  // the run at CaseOh: down the corridor behind Mateo, the hatch at the end
  [B.run, 0.65, (v) => {
    const z = camZRun(v);
    const p = V(-0.35 + 0.25 * Math.sin(v * 0.7), 1.78 + 0.06 * Math.sin(v * 2.1), z);
    // aim between Mateo and the hatch (both in the frame), lower as he nears
    const m = mateoFace(Math.min(v, B.stumble));
    const look = lerpV(V(m.x, m.y - 0.25, m.z), V(0.0, 1.5, 1.9), 0.4);
    return pose(p, look, keys([[21.5, 44], [30, 46], [B.reload, 50]], v));
  }],
  // the stumble: you reach him on his knees (he has turned round to you)
  [B.reload + 0.4, 0.9, (v) => {
    const z = keys([[34.6, -5.6], [35.3, -3.15], [B.touch4, -2.42], [36.3, -2.4]], v);
    const look = V(-0.7, keys([[34.6, 1.25], [B.touch4, 1.17]], v), -1.6);
    return pose(V(lerp(-0.6, -0.42, smooth(34.6, 35.6, v)), keys([[34.6, 1.62], [B.touch4, 1.2]], v), z), look, keys([[34.6, 52], [B.touch4, 56]], v));
  }],
  // Mateo floats up; then only CaseOh is left, in the hatch, the door sliding shut; the blaster comes up at the lens; you rush it
  [36.3, 0.35, (v) => pose(V(-0.42, 1.2 + 0.3 * smooth(36.3, 37.2, v), -2.4 - 1.1 * smooth(36.25, 36.9, v)), V(-0.75, 1.17 + Math.min(riseOf('mateo', v), 1.2), -1.6), 58)],
  [37.25, 0.8, (v) => {
    const z = keys([[38.0, -3.0], [B.gunUp1, -2.8], [B.rush, -1.7], [44.8, -0.6], [T_SHOT, 0.2]], v);
    const y = keys([[38.0, 1.66], [B.rush, 1.6], [44.8, 1.45], [T_SHOT, 1.38]], v);
    const look = V(0.06, keys([[38.0, 1.62], [B.gunUp1, 1.55], [B.rush, 1.5], [44.8, 1.38], [T_SHOT, 1.33]], v), 1.6);
    return pose(V(0.05, y, z), look, keys([[38.0, 50], [B.gunUp1, 48], [B.rush, 46], [44.8, 48], [T_SHOT, 54]], v));
  }],
];
export function camPose(v) {
  let i = 0; while (i < CAM.length - 1 && v >= CAM[i + 1][0]) i++;
  const [t0, bl, f] = CAM[i];
  const c = f(v);
  if (i > 0 && bl > 0 && v < t0 + bl) return mixPose(CAM[i - 1][2](v), c, smooth(t0, t0 + bl, v));
  return c;
}
export const camZ = (v) => camPose(v).p.z;

// ---------------- the crew ----------------
// catch: when you touch them (the gold spreads from there); the tile turns gold a moment later
export const CREW = [
  { id: 'speed', name: 'SPEED', danger: [3.6, 7.3], caught: B.touch1 },
  { id: 'kreek', name: 'KREEK', danger: [7.6, 12.2], caught: B.touch2 },
  { id: 'joe', name: 'JOE', danger: [15.6, 20.3], caught: B.touch3 },
  { id: 'mateo', name: 'MATEO', danger: [21.4, 36.1], caught: B.touch4 },
  { id: 'caseoh', name: 'CASEOH', danger: [-1, -1], caught: -1 },
];
export const caughtCount = (v) => CREW.filter((c) => c.caught > 0 && v >= c.caught + 0.35).length;

// ---------------- CaseOh's shots (each bursts one Kei near you into gold coins) ----------------
// impact times; keis.js picks the Kei for each (a nearer one each time, alternating left / right / above)
export const SHOT_T = (() => {
  const o = [B.shot1, 15.05];
  let t = B.volley0, i = 0;
  while (t < B.volley1) { o.push(t); t += [0.24, 0.2, 0.3, 0.22, 0.17, 0.26][i % 6]; i++; }
  return o;
})();
// the gun is up (aimed at the corridor) while he fires; tips down to reload; comes up at you from 39.0
export function gunUp(v) {
  return Math.max(smooth(13.6, 14.1, v) * (1 - smooth(B.reload, B.reload + 0.25, v)), smooth(B.gunUp0, B.gunUp1, v));
}

// ---------------- the white at the end ----------------
export const whiteAt = (v) => smooth(T_SHOT + 0.22, T_END, v);

// ---------------- the counter: real seconds to 0:00 at the shot ----------------
const LABEL = 'THE POD LEAVES IN';
export function counterAt(v) {
  const t = Math.max(0, Math.ceil(T_SHOT - v - 1e-6));
  return { label: LABEL, value: `0:${String(t).padStart(2, '0')}` };
}
export const lineAt = (v) => `CREW CAUGHT: ${caughtCount(v)} of 4`;

// ---------------- popups (heavy gold, while their thing is on screen) and captions (never both at once) ----------------
export const POPS = [
  [8.75, 11.05, 'HELLO? HELLO?'],
  [16.85, 19.2, 'YOU CAN SEE HIM'],
  [B.reload, 35.25, 'RELOADING!'],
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
  [12.35, 15.3, 'Everyone a Kei touches becomes a Kei.'],
  [21.4, 24.9, 'Every shot turns one of you into coins.'],
  [36.9, 39.6, 'You caught all four.'],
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
  // the swarm's front: behind Mateo at the start, then right behind you (the ceiling lights go out behind you)
  s.front = v < B.whipEnd ? mateoZ(v) - 2.6 : Math.max(mateoZ(B.whipEnd) - 2.6, camZ(v) - 2.5);
  s.alarm = smooth(B.alarm, B.alarm + 0.3, v);
  return s;
}
export { lerp, smooth, clamp };
