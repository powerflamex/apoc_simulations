// "What if the Jupiter 2011 crew fought back?" (Dec 17). Fifth in the series. The same corridor and the same moment as the first
// Short (Mateo running at you, the swarm pouring out of the far airlock behind him), but CaseOh throws him a blaster and the crew
// fights back, one stand each, then all five walk up the corridor in a line and shoot the swarm back to the airlock... until one
// giant Kei face pushes through it. You stand at the pod end (z = 0) with your own blaster in the lower right; CaseOh 3 m ahead,
// to your right. y up, -z down the corridor. Everything is a function of video time v (BEATS.md has the table).
// The loop: at T_SWITCH (in full white) the picture jumps back to story time -0.4 and the white clears onto frame 0.
import { smooth, clamp, lerp, keys } from './util.js';

export const STORY_START = 0;
export const T_SWITCH = 46.0;
export const VIDEO_DURATION = 46.4;
export const LOOP = VIDEO_DURATION - T_SWITCH;
export const T_END = T_SWITCH;
export const DUR = [VIDEO_DURATION];
// story time for video time v: the last LOOP seconds show story -LOOP..0 (the white clearing onto frame 0)
export const storyV = (v) => (v < T_SWITCH ? v : v - VIDEO_DURATION);

// ---------------- the places ----------------
export const CAM0 = { x: -0.8, y: 1.6, z: 0 };
export const AIRLOCK_Z = -62;
export const SPEED0 = { x: 1.7, z: -10.0 };
// Kreek's radio booth against the left wall: its front wall faces you, with the window (left) and a door (right)
export const BOOTH = { x0: -4.0, x1: -1.15, z: -27.6, back: -30.4, wx0: -3.72, wx1: -2.22, wy0: 0.82, wy1: 3.02, dx0: -2.03, dx1: -1.33, dh: 2.2, h: 3.5 };
// the supply lockers: a bank of four tall lockers out from the right wall, doors facing you; Joe's is the left one (eye slot)
export const LOCKERS = { x0: 2.0, x1: 4.0, z: -40.6, d: 0.75, h: 2.25, n: 3 };
export const SLOT = { x: 2.313, y: 1.665 };         // the middle of Joe's eye slot (world x, y; on the door's face)
export const HATCH = { x: -1.3, y: 1.22, z: 1.5, rx: 0.82, ry: 1.18 };
export const CASE0 = { x: 1.25, z: -2.45 };       // (far enough right to stay out of the shot of Speed's ring)

// ---------------- the beats ----------------
export const B = {
  whipCase: 3.45,        // the phone whips from Mateo to CaseOh
  caseShow: 3.85,        // CaseOh holds the blaster up: "I got a gun!"
  pivot: 4.42, release: 4.62,
  catch: 5.72, skid: 5.74, turnM: 6.02, fire0: 6.6, fire1: 7.6,
  whipSpeed: 7.5,
  punch: [8.5, 9.1, 9.7, 10.3],
  slide0: 10.3, slide1: 10.95, kick: 11.12, kickUp: 11.48, sfire0: 11.75,
  speedRun: 13.0,
  whipBooth: 12.75, hello: 13.05, inside0: 15.45, toDoor: 15.85, kickDoor: 16.0, rideOut: 16.15, rideEnd: 17.3,
  whipLock: 18.35, joeV: 18.62, barrel: 21.0, guardShot: 21.3, door: 21.55, joeOut: 21.7,
  zoomOut: 22.8, rush: 23.9, lineGo: 24.9, lineStop: 31.0,
  reload: 31.0, rushK: [32.55, 33.15, 33.75], silence0: 33.9,
  cheer: 34.6, cheerEnd: 37.0, tremble: 37.0, slideC: 37.8, alarm: 38.4, bulge: 38.6, burst: 39.0, faceIn: 39.4,
  algo: 40.45, backAway: 41.0, fill: 45.3,
};

// ---------------- paths: [t, x, z] points, constant speed between them (held at the ends) ----------------
export function path(P, v) {
  if (v <= P[0][0]) return { x: P[0][1], z: P[0][2], i: 0, u: 0 };
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1];
    if (v <= b[0]) { const u = (v - a[0]) / (b[0] - a[0]); return { x: lerp(a[1], b[1], u), z: lerp(a[2], b[2], u), i, u }; }
  }
  const e = P[P.length - 1]; return { x: e[1], z: e[2], i: P.length - 1, u: 1 };
}
export const heading = (P, v) => { const a = path(P, v - 0.04), b = path(P, v + 0.04); return Math.atan2(b.x - a.x, b.z - a.z); };
export function pathDist(P, v) {
  let d = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], len = Math.hypot(b[1] - a[1], b[2] - a[2]);
    if (v >= b[0]) { d += len; continue; }
    if (v > a[0]) d += len * (v - a[0]) / (b[0] - a[0]);
    break;
  }
  return d;
}

// ---------------- the line: all five walk up the corridor shoulder to shoulder ----------------
export const LINE_X = { caseoh: -2.0, kreek: -1.05, speed: -0.2, mateo: 0.6, joe: 1.45 };
export const LINE_Z0 = -42.2, LINE_Z1 = -52.2;
export const zLine = (v) => lerp(LINE_Z0, LINE_Z1, clamp((v - B.lineGo) / (B.lineStop - B.lineGo)));
// after the last Kei: they turn round and come to you cheering; then they turn back and step aside for the giant; then back away
export const CHEER = { mateo: [-0.38, -49.4], speed: [0.36, -49.6], kreek: [-1.05, -50.7], joe: [1.1, -50.8], caseoh: [0.0, -51.9] };
export const SIDE = { mateo: [-1.05, -52.8], speed: [1.05, -52.9], kreek: [-2.25, -54.0], joe: [2.25, -53.8], caseoh: [2.55, -51.6] };
export const EXIT = { mateo: [-1.15, -46.2], speed: [1.2, -46.0], kreek: [-2.6, -46.6], joe: [2.6, -46.4], caseoh: [2.9, -45.6] };

// ---------------- each crew member's ground path ----------------
export const MATEO_P = [[-1.0, -0.34, -56.3], [0, -0.32, -54.0], [3.9, -0.26, -45.0], [B.catch, -0.2, -42.55], [B.catch + 0.33, -0.15, -41.85],
  [7.8, -0.15, -41.85], [9.0, -0.55, -41.75], [23.3, -0.55, -41.75], [24.05, LINE_X.mateo, LINE_Z0], [B.lineGo, LINE_X.mateo, LINE_Z0]];
// Speed: the ring 10 m out (punches step him about: crew.js); then up the corridor, waiting left of the locker shot; into the line
export const SPEED_P = [[B.speedRun, SPEED0.x, SPEED0.z], [13.5, 1.75, -12.5], [17.0, 1.0, -30.0], [18.0, -0.5, -37.0], [23.6, -0.5, -37.0], [B.lineGo, LINE_X.speed, LINE_Z0]];
// Kreek: in the booth by the window; to the door; rides the coin flood out; fires; up the left side; into the line
export const KREEK_IN = { x: -2.62, z: -28.0 };
export const KREEK_RIDE = [[B.rideOut, -1.68, -28.15], [16.45, -1.68, -27.0], [B.rideEnd, -1.4, -23.6]];
export const KREEK_P = [[B.rideEnd, -1.4, -23.6], [18.4, -1.3, -23.9], [19.3, -0.72, -26.2], [21.0, -0.85, -33.5], [21.6, -1.4, -36.0], [23.4, -1.4, -36.0], [B.lineGo, LINE_X.kreek, LINE_Z0]];
// Joe: out of his locker, shoots the Keis round it, round the bank's near corner into the line
export const JOE_IN = { x: 2.33, z: -40.62 };
export const JOE_P = [[B.joeOut, 2.33, -40.55], [22.2, 2.2, -39.4], [23.65, 2.2, -39.4], [24.1, 1.5, -39.6], [B.lineGo, LINE_X.joe, LINE_Z0]];
// CaseOh: beside you until Speed's stand is over; up the corridor behind the others; waits by the left wall; into the line
export const CASE_P = [[B.speedRun, CASE0.x, CASE0.z], [13.4, 0.9, -4.0], [17.2, 1.0, -22.0], [18.4, 0.0, -30.4], [19.3, -2.4, -32.0], [23.2, -2.4, -32.0], [B.lineGo, LINE_X.caseoh, LINE_Z0]];

// where crew member id stands at v ({x, z}); poses and yaw are crew.js's
export function crewXZ(id, v) {
  if (v >= B.lineGo) return afterLine(id, v);
  if (id === 'mateo') return path(MATEO_P, v);
  if (id === 'speed') return v < B.speedRun ? { x: SPEED0.x, z: SPEED0.z } : path(SPEED_P, v);
  if (id === 'kreek') {
    if (v < B.toDoor) return { x: KREEK_IN.x, z: KREEK_IN.z };
    if (v < B.rideOut) { const k = smooth(B.toDoor, B.rideOut, v); return { x: lerp(KREEK_IN.x, KREEK_RIDE[0][1], k), z: lerp(KREEK_IN.z, KREEK_RIDE[0][2], k) }; }
    if (v < B.rideEnd) return path(KREEK_RIDE, v);
    return path(KREEK_P, v);
  }
  if (id === 'joe') return v < B.joeOut ? { x: JOE_IN.x, z: JOE_IN.z } : path(JOE_P, v);
  if (id === 'caseoh') return v < B.speedRun ? { x: CASE0.x, z: CASE0.z } : path(CASE_P, v);
  return { x: 0, z: 0 };
}
function afterLine(id, v) {
  const lx = LINE_X[id];
  if (v < B.lineStop) return { x: lx + 0.06 * Math.sin(v * 1.3 + lx * 3), z: zLine(v) };
  let x = lx, z = LINE_Z1;
  // Speed steps out to meet the last three
  if (id === 'speed') { const k = smooth(31.9, 32.35, v) * (1 - smooth(33.95, 34.5, v)); x = lerp(lx, -0.75, k); z = lerp(LINE_Z1, LINE_Z1 - 0.75, k); }
  // the cheer: they come back to you
  const c = smooth(B.cheer, B.cheer + 0.9, v);
  x = lerp(x, CHEER[id][0], c); z = lerp(z, CHEER[id][1], c);
  // they turn back to the airlock and step aside to look
  const s = smooth(B.cheerEnd + 0.15, B.bulge + 0.2, v);
  x = lerp(x, SIDE[id][0], s); z = lerp(z, SIDE[id][1], s);
  // they back away toward you (and past you), firing
  const b = clamp((v - B.backAway - 0.08 * (id.length % 3)) / 4.1);
  const bk = b * b * (1.6 - 0.6 * b);
  x = lerp(x, EXIT[id][0], bk); z = lerp(z, EXIT[id][1], bk);
  return { x, z };
}

// ---------------- the swarm's front (z of its nearest Keis) ----------------
export function frontZ(v) {
  const m = path(MATEO_P, Math.min(v, B.catch + 0.33)).z;
  if (v < B.catch) return m - 2.6;
  // it closes on him while he turns; his first volley blows the front row away and it reels back; held while he stands there
  if (v < B.lineGo) return keys([[B.catch, m - 2.6], [B.fire0, -44.2], [B.fire1 + 0.1, -46.6], [19.0, -46.0], [23.5, -45.4], [B.lineGo, -45.4]], v);
  // the line pushes it back to the airlock
  return zLine(v) - lerp(3.2, 8.2, smooth(B.lineGo, B.lineStop, v));
}

// ---------------- the blaster CaseOh throws (his hand -> Mateo's raised hand), and the one he slides to Speed ----------------
export const THROW = { p0: { x: 1.5, y: 2.42, z: -2.3 }, p1: { x: 0.02, y: 2.28, z: -42.38 }, arc: 2.5, spins: 6.5 };
export function throwPos(v) {
  const u = clamp((v - B.release) / (B.catch - B.release));
  const { p0, p1 } = THROW;
  return { x: lerp(p0.x, p1.x, u), y: lerp(p0.y, p1.y, u) + 4 * THROW.arc * u * (1 - u), z: lerp(p0.z, p1.z, u), spin: THROW.spins * 2 * Math.PI * u, u };
}
export const SLIDE = { p0: { x: 1.15, z: -3.2 }, p1: { x: 1.52, z: -9.42 } };
export function slidePos(v) {
  const u = clamp((v - B.slide0) / (B.slide1 - B.slide0)), e = 1 - (1 - u) * (1 - u);
  return { x: lerp(SLIDE.p0.x, SLIDE.p1.x, e), y: 0.07, z: lerp(SLIDE.p0.z, SLIDE.p1.z, e), spin: 9 * e, u };
}

// ---------------- the giant face (its centre z; it is 7.7 m wide, 5.5 m tall, the nose 1.2 m in front of the centre) ----------------
// (its nose is ~2.1 m in front of the centre). It squeezes through the doorway, slows, then comes faster and faster: its face
// fills the frame from ~5 m at 44.6 (eyes, nose and lips all in the picture) to 1.2 m from the lens at B.fill
export function faceZ(v) {
  if (v < 41.0) { const P = [[38.9, -66.5], [39.4, -63.6], [40.4, -61.4], [41.0, -60.7]]; return path(P.map(([t, z]) => [t, 0, z]), v).z; }
  const u = clamp((v - 41.0) / (B.fill - 41.0));
  return lerp(-60.7, -50.2, 0.25 * u + 0.75 * u * u) + 0.4 * smooth(B.fill, 46.0, v);
}

// ---------------- the camera: {pos, aim, fov} ----------------
const PX = 1920;
const D2R = Math.PI / 180;
export const fovH = (h, d) => 2 * Math.atan(h / (2 * Math.max(d, 0.3))) / D2R;
const dist3 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const A = (x, y, z, fov) => ({ x, y, z, fov });
// blend two aims (position lerp, fov in log space)
export const mix = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), fov: Math.exp(lerp(Math.log(a.fov), Math.log(b.fov), k)) });
export const LINE_CAM = (v) => ({ x: -0.28, y: 1.32, z: zLine(v) + 6.6 });

export function camAim(v) {
  // 0:00 Mateo far down the corridor running at you, the swarm behind him (the first video's frame 0)
  const m = path(MATEO_P, v);
  const mOpen = A(m.x, 1.62, m.z, fovH(5.3, dist3({ x: m.x, y: 1.62, z: m.z }, CAM0)));
  if (v < B.whipCase) return mOpen;
  // CaseOh 3 m away, holding the blaster up beside his head (his face low in the frame, under the popup)
  const cs = A(CASE0.x - 0.2, 2.0, CASE0.z - 0.16, 50);
  if (v < B.pivot + 0.05) return mix(mOpen, cs, smooth(B.whipCase, B.whipCase + 0.33, v));
  // the throw: follow the spinning blaster down the corridor, zooming in; at the end onto Mateo for the catch
  const tp = throwPos(v);
  const tb = A(tp.x, tp.y - 0.15, tp.z, clamp(fovH(3.4, dist3(tp, CAM0)), 6.6, 44));
  const mc = path(MATEO_P, v);
  const mCatch = A(mc.x, 1.55, mc.z, 6.9);
  if (v < B.catch + 0.3) return mix(mix(cs, tb, smooth(B.release - 0.12, B.release + 0.12, v)), mCatch, smooth(5.38, B.catch + 0.05, v));
  // Mateo turns and fires: the front row bursts behind... in front of him now
  const mFire = A(mc.x, 1.75, mc.z - 1.0, 6.9);
  // Speed's ring (his feet low in the frame, the faces round him under the caption); lower and wider for the slide
  let ring = A(SPEED0.x, 1.92, SPEED0.z, 26.5);
  ring = mix(ring, A(1.5, 1.55, -9.4, 29.0), smooth(10.15, 10.5, v) * (1 - smooth(11.35, 11.8, v)));
  if (v < B.whipBooth) return mix(mix(mCatch, mFire, smooth(B.catch + 0.3, B.fire0, v)), ring, smooth(B.whipSpeed, B.whipSpeed + 0.35, v));
  // Kreek's booth (the window and the door), then follow him out on the flood
  const booth = A(-2.55, 1.95, BOOTH.z, lerp(9.4, 8.8, smooth(13.1, 15.9, v)));
  const kp = crewXZ('kreek', Math.min(v, 18.3));
  const kf = A(kp.x + 0.15, 1.35, kp.z, clamp(fovH(4.4, dist3({ x: kp.x, y: 1.35, z: kp.z }, CAM0)), 8.8, 16));
  if (v < B.whipLock) return mix(mix(ring, booth, smooth(B.whipBooth, B.whipBooth + 0.3, v)), kf, smooth(16.08, 16.55, v));
  // the lockers 40 m out (the staring Kei and Joe's slot); as he steps out, a little onto him; then out to the five
  let lock = A(2.03, 1.62, -40.2, lerp(6.8, 6.3, smooth(18.8, 21.0, v)));
  lock = mix(lock, A(1.9, 1.6, -39.6, 8.0), smooth(21.6, 22.3, v));
  const five = A(-0.25, 1.85, -42.5, 15.5);
  if (v < B.rush) return mix(mix(kf, lock, smooth(B.whipLock, B.whipLock + 0.33, v)), five, smooth(B.zoomOut, B.zoomOut + 0.9, v));
  // the line: from 6 m behind them, looking up the corridor at the wall of faces
  const lineA = A(-0.28, 2.05, zLine(v) - 15, 64);
  if (v < B.lineStop) return mix(five, lineA, smooth(B.rush + 0.1, B.lineGo, v));
  // the reload and the last three
  const rl = A(-0.45, 1.95, LINE_Z1 - 13, 62);
  // the cheer, close: from a little above their heads
  const ch = A(0.0, 1.62, -51.2, 56);
  // the giant: down the corridor at the airlock, then on the face as it comes
  const gz = faceZ(v);
  const gi = A(0.0, lerp(2.45, 3.05, smooth(B.burst, 41.5, v)) + 0.4 * smooth(43.4, 44.5, v), Math.min(AIRLOCK_Z, gz + 2), 56);
  let c = mix(mix(lineA, rl, smooth(B.lineStop, B.lineStop + 0.5, v)), ch, smooth(B.cheer - 0.1, B.cheer + 0.7, v));
  c = mix(c, gi, smooth(B.cheerEnd, B.cheerEnd + 0.9, v));
  return c;
}
// the camera's own position: at CAM0 until you run up to join the line; then behind it
export function camPos(v) {
  if (v < B.rush) return { ...CAM0 };
  const L = LINE_CAM(Math.max(v, B.lineGo));
  if (v < B.lineGo) { const k = smooth(B.rush, B.lineGo, v); return { x: lerp(CAM0.x, L.x, k), y: lerp(CAM0.y, L.y, k) + 0.12 * Math.sin(Math.PI * k), z: lerp(CAM0.z, L.z, k) }; }
  let p = { x: L.x, y: L.y + 0.025 * Math.abs(Math.sin((v - B.lineGo) * 5.2)) * (1 - smooth(B.lineStop - 0.3, B.lineStop, v)), z: L.z };
  // up a little for the cheer (you lift your phone); then down; a step forward to look at the airlock; a step back as it comes
  const up = smooth(B.cheer - 0.2, B.cheer + 0.6, v) * (1 - smooth(B.cheerEnd, B.cheerEnd + 0.8, v));
  p.y = lerp(p.y, 1.98, up); p.z = lerp(p.z, LINE_Z1 + 5.4, up);
  const g = smooth(B.cheerEnd, B.cheerEnd + 1.0, v);
  p = { x: lerp(p.x, 0.0, g), y: lerp(p.y, 1.42, g), z: lerp(p.z, LINE_Z1 + 4.6, g) };
  p.z += 1.0 * smooth(B.backAway, B.fill, v);
  return p;
}

// ---------------- the crew ----------------
export const CREW = [
  { id: 'mateo', name: 'MATEO' },
  { id: 'speed', name: 'SPEED' },
  { id: 'kreek', name: 'KREEK' },
  { id: 'joe', name: 'JOE' },
  { id: 'caseoh', name: 'CASEOH' },
];
// the name tag over whoever's stand it is
export const TAGS = [[0.0, 3.4, 'mateo'], [3.85, 4.45, 'caseoh'], [5.75, 7.45, 'mateo'], [7.9, 12.7, 'speed'], [13.1, 18.3, 'kreek'], [21.75, 22.75, 'joe']];
// when each one has a blaster in hand
export const ARMED = { mateo: B.catch, speed: B.kickUp, kreek: 15.25, joe: B.barrel, caseoh: -99 };

// ---------------- the shots: who fires, at what (keis.js/plan.js picks the Kei each one hits) ----------------
// kind: erupt (Mateo's first volley), punch (Speed's fist, a ring Kei), ring, booth (inside the booth), loit (a Kei hanging in the
// corridor), guard, swarm (Mateo's fire into the swarm behind the lockers), wall (the line), rush (Speed's fist), giant (no effect)
export const SHOTS = (() => {
  const o = [];
  const R = (() => { let a = 91; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  [[6.6, -0.25, 2.1], [6.78, 0.95, 2.55], [6.95, -1.25, 1.85], [7.12, 0.35, 2.95], [7.3, 1.7, 2.15], [7.48, -0.85, 2.6]].forEach(([t, x, y], k) => o.push({ t, by: 'mateo', kind: 'erupt', want: [x, y], k }));
  B.punch.forEach((t, k) => o.push({ t, by: 'speed', kind: 'punch', k }));
  for (let k = 0; k < 7; k++) o.push({ t: B.sfire0 + k * 0.165, by: 'speed', kind: 'ring', k });
  for (let k = 0; k < 6; k++) o.push({ t: B.inside0 + k * 0.085, by: 'kreek', kind: 'booth', k });
  [16.5, 16.75, 17.0, 17.22, 17.5, 17.7, 17.92, 18.12, 18.3].forEach((t, k) => o.push({ t, by: 'kreek', kind: 'loit', zone: 'booth', k }));
  o.push({ t: B.guardShot, by: 'joe', kind: 'guard', k: 0 });
  [22.42, 22.66, 22.9, 23.14, 23.38].forEach((t, k) => o.push({ t, by: 'joe', kind: 'loit', zone: 'lock', k }));
  // Mateo holding the swarm (seen behind the lockers): bursts of three
  for (let t = 19.1, k = 0; t < 23.25; k++) { o.push({ t, by: 'mateo', kind: 'swarm', want: [1.05 + 2.3 * R(), 2.7 + 1.6 * R()], k }); t += k % 3 === 2 ? 0.42 : 0.15; }
  // the line: six guns, each ~3.6 shots a second, at the wall in front of it
  const who = ['kreek', 'speed', 'mateo', 'caseoh', 'joe', 'you'];
  who.forEach((by, w) => {
    let t = B.lineGo + 0.05 + 0.04 * w;
    let k = 0;
    while (t < 30.85) {
      const x = by === 'you' ? lerp(-1.6, 1.4, R()) : LINE_X[by] + (R() - 0.5) * 2.2;
      o.push({ t, by, kind: 'wall', want: [clamp(x, -3.0, 3.0), 1.4 + 2.8 * R()], k: k++ });
      t += 0.2 + 0.12 * R() + (k % 6 === 5 ? 0.25 : 0);
    }
  });
  B.rushK.forEach((t, k) => o.push({ t, by: 'speed', kind: 'rush', k }));
  // at the giant: they back away firing; the bolts splash off
  who.forEach((by, w) => { for (let t = 41.2 + 0.11 * w; t < 45.05; t += 0.3 + 0.15 * R()) o.push({ t, by, kind: 'giant', want: [(R() - 0.5) * 5.0, 1.2 + 3.4 * R()] }); });
  o.sort((a, b) => a.t - b.t);
  o.forEach((s, j) => { s.j = j; });
  return o;
})();

// your own blaster: up all the time (lower right); lowered a little while the crew cheer
export function gunUp(v) { return 1 - 0.55 * smooth(B.cheer - 0.1, B.cheer + 0.4, v) * (1 - smooth(B.cheerEnd, B.cheerEnd + 0.5, v)); }

// ---------------- the white at the end (and clearing onto frame 0 after the switch) ----------------
export const whiteAt = (v) => (v < T_SWITCH ? smooth(45.55, 45.92, v) : 1 - smooth(T_SWITCH, VIDEO_DURATION - 0.02, v));
export const goldAt = (v) => (v < T_SWITCH ? smooth(45.0, 45.45, v) * (1 - smooth(45.6, 45.95, v)) : 0);

// ---------------- the counter: KEIS LEFT (plan.js counts the bursts; here only the label) ----------------
export const COUNT_LABEL = 'KEIS LEFT';
export const RISE = (v) => 10000 - Math.round(1420 * (1 - smooth(-1.0, 5.0, v)));     // while they pour out of the airlock
export const fmt = (n) => Math.max(0, Math.round(n)).toLocaleString('en-US');
export const lineAt = () => 'CREW STANDING: 5 of 5';

// ---------------- popups and captions (never both at once). Captions: lines broken by hand ----------------
export const POPS = [
  [4.08, 5.32, 'I GOT A GUN!'],
  [B.hello, 15.35, 'HELLO? HELLO?'],
  [19.05, 20.95, 'HE CAN’T SEE ME'],
  [31.0, 32.35, 'RELOADING!'],
  [40.5, 42.0, 'ONE MORE'],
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
// (the line's caption: its time and number are filled in by plan.js, from the moment the counter reads 4,000)
export const CAPTIONS = [
  [5.4, 7.42, 'There are 10,000 Keis.\nThis time the crew\nshoots back.'],
  [8.5, 11.0, 'Speed has no gun yet.\nOne punch, one Kei.'],
  [15.5, 18.4, 'Every Kei that is hit\nturns into gold coins.'],
  [21.4, 23.9, 'Now all 5 of the crew\nhave a gun.'],
  ['LINE', 28.2, 'Five guns in a line.\nUnder N Keis left.'],
  [32.5, 34.0, 'All 5 guns are empty.\nThe last Keis rush you.'],
  [34.3, 36.8, 'You got all 10,000.'],
  [37.5, 40.0, 'The coins are sliding\nback to the airlock...'],
  [42.3, 45.2, 'Your blasters do\nnothing to this one.'],
];

// ---------------- the state at video time v (story time sv) ----------------
export function state(v) {
  const sv = storyV(v);
  const s = { v, sv };
  s.white = whiteAt(v);
  s.gold = goldAt(v);
  s.title = 1 - smooth(3.82, 4.0, sv);
  s.front = frontZ(sv);
  s.alarm = smooth(B.alarm, B.alarm + 0.3, sv);
  return s;
}
export { lerp, smooth, clamp };
