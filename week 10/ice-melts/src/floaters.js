// Everything that floats: the cars and two buses in the avenue (they float off, pile up against the tram, then fill and
// go down nose first), the rescue boats (white wakes; they take people off the low roofs to higher ones), the loose harbour
// ferry (it jams bow first into the side street beside the numbered tower, later floats free), shipping containers, the
// marina's sailing boats, and the cargo ship: off its dock in the first hours, adrift in the harbour, then carried up the
// avenue at you. Every path is a function of video time (pure data: the soundtrack and the people read them too).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFleet } from './cars.js';
import { swellAt } from './water.js';
import { AV, TRAM, FOOTBR, MASTS, QUAY_Z, TERMINAL_Z, NUM, byTag } from './layout.js';
import { levelAt, vAtLevel, FH, V_SINK0, V_SINK1, V_BOATS, V_FERRY, V_REAL, T_HIT, Y_T, boreT, BORE_H, V_BUSHIT } from './timeline.js';
import { rng, smooth, clamp, lerp } from './util.js';

const mergeG = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
const DEG = Math.PI / 180;

// ---- a path through [t, x, z] keys: Catmull-Rom in time (steady, no stop-go), with its velocity ----
function pathAt(K, t) {
  const n = K.length;
  if (t <= K[0][0]) return { x: K[0][1], z: K[0][2], vx: 0, vz: 0 };
  if (t >= K[n - 1][0]) return { x: K[n - 1][1], z: K[n - 1][2], vx: 0, vz: 0 };
  let i = 0;
  while (t > K[i + 1][0]) i++;
  const p0 = K[Math.max(i - 1, 0)], p1 = K[i], p2 = K[i + 1], p3 = K[Math.min(i + 2, n - 1)];
  const h = p2[0] - p1[0], u = (t - p1[0]) / h, u2 = u * u, u3 = u2 * u;
  const out = {};
  const same = (a, b) => a[1] === b[1] && a[2] === b[2];
  if (same(p1, p2)) return { x: p1[1], z: p1[2], vx: 0, vz: 0 };
  // (a key next to a wait has no speed: the boat pulls away from rest and comes to rest)
  const hold1 = i === 0 || same(p0, p1), hold2 = i === n - 2 || same(p2, p3);
  for (const [c, name] of [[1, 'x'], [2, 'z']]) {
    const m1 = hold1 ? 0 : (p2[c] - p0[c]) / (p2[0] - p0[0]), m2 = hold2 ? 0 : (p3[c] - p1[c]) / (p3[0] - p1[0]);
    out[name] = (2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * h * m1 + (-2 * u3 + 3 * u2) * p2[c] + (u3 - u2) * h * m2;
    out['v' + name] = ((6 * u2 - 6 * u) * p1[c] + (3 * u2 - 4 * u + 1) * h * m1 + (-6 * u2 + 6 * u) * p2[c] + (3 * u2 - 2 * u) * h * m2) / h;
  }
  return out;
}

// =====================================================================================================================
// the cargo ship: 220 m long, 32 m wide, ~40,000 tons; its bow (stem at the water line) is dBow metres from your tower
// =====================================================================================================================
export const SHIP = { L: 220, B: 16, deck: 9, bowUp: 6.5, rake: 7.5 };
const BOW_KEYS = [[26, 440], [30, 345], [33, 272], [36, 198], [38, 148], [40, 97], [41.5, 54], [V_REAL, 24], [T_HIT, 0.4]];
function bowDist(v) {
  // (monotone: straight pieces eased at the joins; real time from V_REAL: ~7 m/s, about 15 mph)
  if (v >= V_REAL) return lerp(24, 0.4, clamp((v - V_REAL) / (T_HIT - V_REAL)));
  let i = 0;
  while (i < BOW_KEYS.length - 2 && v > BOW_KEYS[i + 1][0]) i++;
  const a = BOW_KEYS[i], b = BOW_KEYS[i + 1];
  return lerp(a[1], b[1], clamp((v - a[0]) / (b[0] - a[0])));
}
// drifting in the harbour: [t, x, z of the hull's centre], and its heading (0 = bow toward you, 90 deg = bow to the right)
const DRIFT = [[0, 24, TERMINAL_Z + 24], [4, 22, TERMINAL_Z + 28], [9, 14, TERMINAL_Z + 62], [14, 6, -770], [20, 1, -648], [24, 0, -578], [26, 0, -550]];
const YAWK = [[0, 90], [5, 88], [10, 74], [15, 50], [20, 22], [24, 5], [26, 0]];
export function shipAt(v) {
  let x, z, yaw, speed;
  if (v < 26) {
    const p = pathAt(DRIFT, v);
    x = p.x; z = p.z; speed = Math.hypot(p.vx, p.vz);
    let i = 0;
    while (i < YAWK.length - 2 && v > YAWK[i + 1][0]) i++;
    yaw = lerp(YAWK[i][1], YAWK[i + 1][1], smooth(YAWK[i][0], YAWK[i + 1][0], v)) * DEG;
  } else {
    const d = bowDist(v);
    z = -d - SHIP.L / 2; x = 3.6 * smooth(30, 44, v); yaw = 0;
    speed = (bowDist(v - 0.05) - bowDist(v + 0.05)) / 0.1;
  }
  const level = levelAt(v);
  return { x, z, yaw, y: level, speed, dBow: v < 26 ? 9999 : bowDist(v), roll: 0.02 * Math.sin(v * 0.9) + 0.012 * Math.sin(v * 2.3), pitch: 0.006 * Math.sin(v * 1.3) };
}

function shipHull() {
  // half breadth at (u along the hull 0 stern .. 1 bow, y from the water line): a full midbody, a pointed bow that flares out
  // toward the deck, the stem raked forward
  const { L, B, deck, bowUp, rake } = SHIP;
  const NU = 96, NY = 22, Y0 = -3.0;
  const zOf = (u, k) => -L / 2 + L * u + rake * k * smooth(0.82, 1.0, u);
  const deckY = (u) => deck + bowUp * smooth(0.72, 1.0, u);
  const half = (u, k) => {
    const stern = 0.72 + 0.28 * smooth(0.0, 0.1, u);
    const wl = u < 0.7 ? 1 : Math.pow(Math.max(1 - Math.pow((u - 0.7) / 0.3, 1.9), 0), 0.8);
    const dk = u < 0.82 ? 1 : Math.pow(Math.max(1 - Math.pow((u - 0.82) / 0.18, 2.4), 0), 0.62);
    return B * stern * lerp(wl, dk, Math.pow(k, 1.4));
  };
  const pos = [], col = [], idx = [];
  const navy = new THREE.Color(0x24487a), red = new THREE.Color(0x9c2218), white = new THREE.Color(0xdfe3e6), dark = new THREE.Color(0x1a3358);
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NY; j++) {
      const u = i / NU, k = j / NY, y = lerp(Y0, deckY(u), k);
      const kk = clamp((y - 0) / deckY(u));
      pos.push(side * half(u, kk), y, zOf(u, kk));
      // red below the load line, a white line over it, blue plates (every other strake a shade darker), a white bulwark
      const c = y < 1.5 ? red : y < 1.95 ? white : y > deckY(u) - 1.1 ? white : (Math.floor(y / 2.4) % 2 ? navy : dark);
      col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < NU; i++) for (let j = 0; j < NY; j++) {
      const a = base + i * (NY + 1) + j, b = a + 1, c = a + NY + 1, d = c + 1;
      if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  // the deck
  const base = pos.length / 3;
  for (let i = 0; i <= NU; i++) { const u = i / NU; for (const side of [1, -1]) { pos.push(side * half(u, 1), deckY(u), zOf(u, 1)); col.push(0.32, 0.2, 0.17); } }
  for (let i = 0; i < NU; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, deckY, half };
}

// =====================================================================================================================
// the ferry: 46 m, white with a blue band; [t, x, z, heading deg (0 = bow toward you, -90 = bow to the left)]
// =====================================================================================================================
const GAP_Z = (NUM.z0 + (NUM.z0 - 12)) / 2;                 // the side street between the numbered tower and the block behind it
export const V_FERRY_OUT = vAtLevel(13 * FH + 1.0 + 2.6);    // the block it leans on goes under: it floats free
const FERRY_K = [[0, -86, -505], [7.2, -84, -502], [9.2, -30, -440], [10.6, -10, -330], [11.6, -5, -262], [V_FERRY, -19, GAP_Z],
  [V_FERRY_OUT, -19, GAP_Z], [V_FERRY_OUT + 3, -52, -236], [V_FERRY_OUT + 7, -110, -256], [46.8, -210, -280]];
const FERRY_YAW = [[0, 90], [7.2, 90], [9.2, 40], [10.6, 8], [11.4, -30], [V_FERRY, -90], [V_FERRY_OUT, -90], [V_FERRY_OUT + 4, -104], [46.8, -120]];
export function ferryAt(v) {
  const p = pathAt(FERRY_K, v);
  let i = 0;
  while (i < FERRY_YAW.length - 2 && v > FERRY_YAW[i + 1][0]) i++;
  const yaw = lerp(FERRY_YAW[i][1], FERRY_YAW[i + 1][1], smooth(FERRY_YAW[i][0], FERRY_YAW[i + 1][0], v)) * DEG;
  const jam = smooth(V_FERRY - 0.05, V_FERRY + 0.25, v) * (1 - smooth(V_FERRY_OUT, V_FERRY_OUT + 1.5, v));
  return { x: p.x, z: p.z, yaw, speed: Math.hypot(p.vx, p.vz), jam, roll: 0.13 * jam + 0.02 * Math.sin(v * 1.4), pitch: -0.035 * jam };
}

// =====================================================================================================================
// the rescue boats: [t, x, z] keys. Boats 0 and 1 take people off the low roofs to higher ones (STOPS: where each waits,
// its side against a roof edge); the others run up the avenue toward you and off into the side streets.
// =====================================================================================================================
const A5 = byTag('A5'), A8 = byTag('A8'), A13 = byTag('A13'), TL = byTag('TL'), R1 = byTag('R1'), R2 = byTag('R2'), R3 = byTag('R3'), R4 = byTag('R4');
const under = (b) => vAtLevel(b.h);
// alongside a block's avenue-side edge (in the avenue, where you can see it)
export const edgeOf = (b) => [Math.sign(b.x) * (AV - 2.6), b.z + 3];
// each hop: be alongside the roof ~2 s before it goes under, leave 0.6 s before, 1.7 s to the next (higher) building, wait there
function hops(chain, start, t0, dz = 0) {
  const K = [[t0, start[0], start[1]]];
  const stops = [];
  let t = t0 + 2.2;
  for (let i = 0; i < chain.length - 1; i++) {
    const b = chain[i], [ex, ez0] = edgeOf(b), nxt = chain[i + 1], [nx, nz0] = edgeOf(nxt), ez = ez0 + dz, nz = nz0 + dz;
    const leave = under(b) - 0.6, arrive = Math.min(t, leave - 1.6);
    K.push([arrive, ex, ez], [leave, ex, ez]);
    const land = leave + 1.7;
    stops.push({ from: b, arrive, leave, to: nxt, land, ex, ez, nx, nz });
    t = land;
    if (i === chain.length - 2) K.push([land, nx, nz], [land + 60, nx, nz]);
  }
  return { K, stops };
}
const NUMB = byTag('num');
const HOP0 = hops([A5, A13, NUMB], [-20, -470], V_BOATS - 0.4);
const HOP1 = hops([R1, R3, R4], [18, -480], V_BOATS + 0.2);
const HOP2 = hops([A13, NUMB], [-10, -470], 21.0, -10);
const HOP5 = hops([A8, TL], [-14, -476], 13.0);
const HOP6 = hops([R2, R4], [14, -478], 14.4, -10);
export const BOATS = [
  HOP0.K, HOP1.K, HOP2.K,
  [[V_BOATS, -8, -470], [V_BOATS + 2.0, -10, -300], [V_BOATS + 3.3, -8, -190], [V_BOATS + 4.6, -6, -110], [V_BOATS + 6.2, -40, -72], [V_BOATS + 8.5, -120, -60], [V_BOATS + 12, -260, -40]],
  [[V_BOATS + 0.7, 12, -480], [V_BOATS + 2.6, 14, -310], [V_BOATS + 4.2, 10, -200], [V_BOATS + 5.6, 16, -120], [V_BOATS + 7.6, 22, -60], [V_BOATS + 10, 24, 10], [V_BOATS + 13, 24, 60]],
  HOP5.K, HOP6.K,
];
export const BOAT_STOPS = { 0: HOP0.stops, 1: HOP1.stops, 2: HOP2.stops, 5: HOP5.stops, 6: HOP6.stops };
export function boatAt(i, v) {
  const K = BOATS[i], p = pathAt(K, v);
  const sp = Math.hypot(p.vx, p.vz);
  // heading: along the motion; when stopped keep the last heading
  let hx = p.vx, hz = p.vz;
  if (sp < 0.4) { const q = pathAt(K, v - 0.6), q2 = pathAt(K, v + 0.6); const a = Math.hypot(q.vx, q.vz) > 0.4 ? q : q2; hx = a.vx; hz = a.vz; if (Math.hypot(hx, hz) < 0.01) { hx = 0; hz = 1; } }
  const n = Math.hypot(hx, hz) || 1;
  return { x: p.x, z: p.z, hx: hx / n, hz: hz / n, speed: sp, on: v >= K[0][0] - 0.01 && v <= K[K.length - 1][0] + 0.01 };
}

// ---- the rescue helicopter: in from the far shore, a hover over the jammed ferry's stern, then low over your heads ----
const HELI_K = [[20.2, 240, 140, -950], [23.0, 30, 82, -400], [23.9, -1, 65, -234], [25.6, -1, 67, -232], [26.6, 5, 73, -150], [27.6, 8, 81, -46], [28.4, 10, 101, 40]];
export function heliAt(v) {
  const n = HELI_K.length;
  if (v < HELI_K[0][0] || v > HELI_K[n - 1][0]) return null;
  let i = 0;
  while (v > HELI_K[i + 1][0]) i++;
  const p0 = HELI_K[Math.max(i - 1, 0)], p1 = HELI_K[i], p2 = HELI_K[i + 1], p3 = HELI_K[Math.min(i + 2, n - 1)];
  const h = p2[0] - p1[0], u = (v - p1[0]) / h, u2 = u * u, u3 = u2 * u, o = [], d = [];
  for (const c of [1, 2, 3]) {
    const m1 = i === 0 ? (p2[c] - p1[c]) / h : (p2[c] - p0[c]) / (p2[0] - p0[0]), m2 = i === n - 2 ? (p2[c] - p1[c]) / h : (p3[c] - p1[c]) / (p3[0] - p1[0]);
    o.push((2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * h * m1 + (-2 * u3 + 3 * u2) * p2[c] + (u3 - u2) * h * m2);
    d.push(((6 * u2 - 6 * u) * p1[c] + (3 * u2 - 4 * u + 1) * h * m1 + (-6 * u2 + 6 * u) * p2[c] + (3 * u2 - 2 * u) * h * m2) / h);
  }
  return { x: o[0], y: o[1], z: o[2], vx: d[0], vy: d[1], vz: d[2], speed: Math.hypot(d[0], d[2]) };
}

// ---- the cars: where each is and when it goes down ----
const CARS = [];
{
  const R = rng(613);
  const PAL = [0xb8bcc2, 0x1f2328, 0xf2f2f0, 0x9c1d1d, 0x24406b, 0x55595e, 0xd9c9a3, 0x2f4f3a, 0xf2c21a, 0xf2f2f0, 0x3a6aa0, 0x2a8a8a];
  const LANES = [-17.5, -14, -10.5, -7, 7, 10.5, 14, 17.5];
  for (const x of LANES) for (let z = -100 - R() * 14; z > -420; z -= 9 + R() * 22) {
    if (Math.abs(z - FOOTBR.z) < 4) continue;
    CARS.push({ x: x + (R() - 0.5) * 0.6, z, kind: Math.floor(R() * 4), col: PAL[Math.floor(R() * PAL.length)], yaw0: (x < 0 ? Math.PI : 0) + (R() - 0.5) * 0.1,
      spin: (R() - 0.5) * 1.6, sp: 5 + R() * 3, side: (R() - 0.5) * 5, ph: R() * 6.28, tSink: V_SINK0 + R() * (V_SINK1 - V_SINK0), tLift: boreT(z) + R() * 0.12 });
  }
  // the ones upstream of the tram (the current runs toward you) pile up against it, in ranks
  const up = CARS.filter((c) => c.z < TRAM.z - 4 && c.z > TRAM.z - 120 && Math.abs(c.x - TRAM.x) < 17).sort((a, b) => b.z - a.z);
  up.slice(0, 22).forEach((c, k) => { c.pile = k; c.pz = TRAM.z - 3.4 - Math.floor(k / 4) * 4.4 - R() * 0.8; c.px = TRAM.x + ((k % 4) - 1.5) * 3.4 + (R() - 0.5); c.tSink = V_SINK0 + 0.8 + R() * 2.2; });
}
export function carAt(c, v) {
  const level = levelAt(v);
  // standing in knee-deep water until the front reaches it; then it floats off with the current
  const fl = smooth(c.tLift - 0.05, c.tLift + 0.35, v), t = Math.max(0, v - c.tLift);
  const run = c.sp * (t + 1.6 * (1 - Math.exp(-t / 0.5)));                 // (shoved along by the front, then drifting)
  let z = c.z + run, x = c.x + (c.side * smooth(0, 6, t) + 0.5 * Math.sin(v * 0.5 + c.ph)) * fl;
  let yaw = c.yaw0 + c.spin * smooth(0, 7, t), pitch = 0.04 * Math.sin(v * 1.7 + c.ph) * fl, roll = 0.05 * Math.sin(v * 1.3 + c.ph * 2) * fl;
  let ride = 0;
  if (c.pile !== undefined) {
    // carried to the pile, then jammed against the tram (the later ranks ride up on the first)
    let tArr = c.tLift + 0.3;
    for (let k = 0; k < 6; k++) { const tt = tArr - c.tLift; tArr += (c.pz - c.z - c.sp * (tt + 1.6 * (1 - Math.exp(-tt / 0.5)))) / (c.sp * 1.5); }
    const k = smooth(tArr - 0.5, tArr, v);
    if (z > c.pz) z = c.pz;
    x = c.x + (c.px - c.x) * k;
    yaw = c.yaw0 + c.spin * smooth(0, 7, Math.min(t, tArr - c.tLift)) + k * 0.5 * Math.sin(c.ph * 3);
    roll += k * 0.22 * Math.sin(c.ph * 5); pitch += k * 0.16 * Math.cos(c.ph * 7);
    ride = k * (c.pile % 3 === 1 ? 0.55 : 0.1);
    // once the water is over the tram's roof the pile washes on over it
    const over = smooth(3.5, 5.2, level);
    z += over * c.sp * 0.5 * Math.max(0, v - vAtLevel(3.5));
  }
  const sink = smooth(c.tSink, c.tSink + 1.5, v);
  const y = fl * (level - 0.62 + ride + 0.06 * Math.sin(v * 2.1 + c.ph * 3)) - sink * sink * 5.0;
  pitch += 0.75 * smooth(0, 0.55, sink);
  return { x, y, z, yaw, pitch, roll, sink, gone: sink >= 1 };
}
const BUSES = [
  // carried by the front into the corner of the nearest block on the right (V_BUSHIT), nose into its shop front
  { x: 11, z: -256, yaw0: 0.0, yawEnd: 0.85, zEnd: -191.5, xEnd: 23.4, tArr: V_BUSHIT, tSink: 6.6, ph: 0.3 },
  // comes to rest against the footbridge's pier
  { x: -12, z: -330, yaw0: Math.PI, yawEnd: Math.PI + 0.5, zEnd: -276, xEnd: -15, tArr: boreT(-330) + 1.9, tSink: 7.3, ph: 2.1, drift: 6 },
];
export function busAt(b, v) {
  const level = levelAt(v), t0 = boreT(b.z), fl = smooth(t0 - 0.05, t0 + 0.4, v), sink = smooth(b.tSink, b.tSink + 1.8, v);
  // picked up by the front, faster and faster until it hits
  const k = Math.pow(clamp((v - t0) / (b.tArr - t0)), 1.6), hit = v >= b.tArr ? Math.exp(-(v - b.tArr) * 5) : 0;
  return { x: lerp(b.x, b.xEnd, k), z: lerp(b.z, b.zEnd, k) + (b.drift || 0) * smooth(4.3, 7.5, v), yaw: lerp(b.yaw0, b.yawEnd, k) + 0.12 * hit, y: fl * (level - 1.05 + 0.05 * Math.sin(v * 1.6 + b.ph)) - sink * sink * 6,
    pitch: 0.5 * smooth(0, 0.6, sink) - 0.1 * hit, roll: (0.05 * Math.sin(v * 1.1 + b.ph) + 0.12 * k) * fl + 0.2 * hit, sink, tHit: b.tArr };
}
// ---- containers adrift: each comes up the avenue from the harbour, then the current swings it left over the drowned
// plaza, where it slows and turns (out of the ship's way, and never against your tower) ----
const BOXES = [];
{
  const R = rng(9911);
  for (let i = 0; i < 18; i++) {
    BOXES.push({ t0: 13.5 + i * 0.95 + R() * 0.8, x0: -20 + R() * 40, xEnd: -48 - R() * 90, zEnd: -52 - R() * 96, z0: -500 - R() * 60, sp: 30 + R() * 16, spin: (R() - 0.5) * 0.7, yaw0: R() * 3.14,
      col: i % 6, ph: R() * 6.28, tilt: (R() < 0.5 ? -1 : 1) * (0.1 + R() * 0.16) });
  }
}
export function boxAt(b, v) {
  const t = Math.max(0, v - b.t0);
  // fast in from the harbour, slowing as it nears its resting place (never quite stopping)
  const run = b.sp * (t * 0.25 + 9.5 * (1 - Math.exp(-t / 9.5)) * 0.75), far = b.zEnd - b.z0;
  const z = b.z0 + far * (1 - Math.exp(-run / (far * 0.62)));
  const k = smooth(-172, -70, z);
  return { x: lerp(b.x0, b.xEnd, k) + 2 * Math.sin(v * 0.21 + b.ph), z, yaw: b.yaw0 + b.spin * t * 0.6, on: v > b.t0 };
}

export function makeFloaters(scene, ctx) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const put = (x, y, z, yaw, pitch = 0, roll = 0, s = 1) => { e.set(pitch, yaw, roll, 'YXZ'); q.setFromEuler(e); return m4.compose(p.set(x, y, z), q, sc.setScalar(s)); };

  // ---- cars and buses ----
  const fleet = makeFleet(scene, CARS.length, ctx);
  CARS.forEach((c, i) => fleet.color(i, c.col, c.kind));
  const busGeo = [];
  busGeo.push(new THREE.BoxGeometry(2.55, 2.0, 12).translate(0, 1.45, 0));
  const busBody = new THREE.InstancedMesh(mergeG([new THREE.BoxGeometry(2.55, 1.15, 12).translate(0, 0.95, 0), new THREE.BoxGeometry(2.55, 0.45, 12).translate(0, 2.95, 0)]), ctx.plainMat(0xffffff, 0.5), BUSES.length);
  const busWin = new THREE.InstancedMesh(new THREE.BoxGeometry(2.57, 1.25, 11.6).translate(0, 2.12, 0), ctx.plainMat(0x12161b, 0.15, { metalness: 0.5 }), BUSES.length);
  BUSES.forEach((b, i) => busBody.setColorAt(i, col.set(i ? 0x2a7fb8 : 0xd8a01c)));
  for (const m of [busBody, busWin]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  void busGeo;

  // ---- rescue boats: an orange rigid inflatable, 7.5 m ----
  const hullShape = (len, wid, hgt, taper = 0.55) => {
    const g = new THREE.BoxGeometry(wid, hgt, len, 1, 1, 6).translate(0, hgt / 2, 0);
    const pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) { const zz = pp.getZ(i) / (len / 2); if (zz > 0.2) { const k = 1 - taper * Math.pow((zz - 0.2) / 0.8, 1.6); pp.setX(i, pp.getX(i) * k); if (pp.getY(i) > hgt * 0.5) pp.setY(i, pp.getY(i) + 0.25 * hgt * (zz - 0.2)); } }
    g.computeVertexNormals();
    return g;
  };
  const boatHull = new THREE.InstancedMesh(mergeG([hullShape(7.5, 2.7, 0.85, 0.7), new THREE.BoxGeometry(1.1, 1.2, 1.0).translate(0, 1.2, -1.6)]), ctx.plainMat(0xe8601c, 0.6), BOATS.length);
  const boatIn = new THREE.InstancedMesh(new THREE.BoxGeometry(1.7, 0.1, 5.2).translate(0, 0.82, -0.4), ctx.plainMat(0x3b4046, 0.8), BOATS.length);
  for (const m of [boatHull, boatIn]) { m.frustumCulled = false; m.castShadow = true; scene.add(m); }

  // ---- the ferry ----
  const ferry = new THREE.Group();
  {
    const white = ctx.plainMat(0xeef0f2, 0.5), blue = ctx.plainMat(0x1f4f8f, 0.5), dark = ctx.plainMat(0x12161b, 0.15, { metalness: 0.5 }), redm = ctx.plainMat(0xc0321e, 0.5);
    ferry.add(new THREE.Mesh(hullShape(46, 11, 3.4, 0.6).translate(0, -1.0, 0), blue));
    ferry.add(new THREE.Mesh(new THREE.BoxGeometry(10.4, 2.6, 36).translate(0, 3.7, -3), white));
    ferry.add(new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.2, 34).translate(0, 3.9, -3), dark));
    ferry.add(new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.5, 28).translate(0, 6.25, -5), white));
    ferry.add(new THREE.Mesh(new THREE.BoxGeometry(9.3, 1.1, 26).translate(0, 6.5, -5), dark));
    ferry.add(new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.4, 6).translate(0, 8.7, 7), white));
    ferry.add(new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.0, 6.1).translate(0, 9.1, 7), dark));
    ferry.add(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 4.5, 12).translate(0, 9.7, -12), redm));
    ferry.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    scene.add(ferry);
  }
  // ---- containers adrift ----
  const BOXC = [0xb3361f, 0x1f5fa8, 0x2c8a55, 0xd9a326, 0xc9c9c4, 0x7a4a2a];
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(2.44, 2.6, 12.2), ctx.plainMat(0xffffff, 0.7), BOXES.length);
  BOXES.forEach((b, i) => boxes.setColorAt(i, col.set(BOXC[b.col]).lerp(new THREE.Color(0x6d6a64), 0.45)));
  boxes.frustumCulled = false; boxes.castShadow = true; scene.add(boxes);
  // ---- the marina's sailing boats ----
  const sail = new THREE.InstancedMesh(mergeG([hullShape(9, 2.8, 1.1, 0.8).translate(0, -0.3, 0), new THREE.CylinderGeometry(0.07, 0.09, 1, 6).translate(0, 0.5, 0).scale(1, 13, 1).translate(0, 0.8, 0.6),
    new THREE.BoxGeometry(0.12, 0.12, 4.2).translate(0, 2.0, -1.4), new THREE.BoxGeometry(1.6, 0.55, 2.6).translate(0, 1.0, -0.4)]), ctx.plainMat(0xf2f1ec, 0.5), MASTS.length);
  sail.frustumCulled = false; sail.castShadow = true; scene.add(sail);

  // ---- the cargo ship ----
  const ship = new THREE.Group();
  const hull = shipHull();
  {
    const hm = new THREE.Mesh(hull.g, ctx.plainMat(0xffffff, 0.62, { vertexColors: true, side: THREE.DoubleSide }));
    ship.add(hm);
    const white = ctx.plainMat(0xe9ebec, 0.55), dark = ctx.plainMat(0x10151a, 0.15, { metalness: 0.5 }), fun = ctx.plainMat(0x16335c, 0.5), redm = ctx.plainMat(0xc23a22, 0.5), steel = ctx.plainMat(0x8d9399, 0.5);
    const D = SHIP.deck;
    // the house at the stern: accommodation block, the bridge with its wings, the funnel, a mast
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(26, 26, 15).translate(0, D + 13, -93), white));
    for (let k = 0; k < 6; k++) ship.add(new THREE.Mesh(new THREE.BoxGeometry(26.2, 1.0, 15.2).translate(0, D + 4 + k * 3.6, -93), dark));
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(34, 3.6, 9).translate(0, D + 27.8, -90), white));
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(34.2, 1.5, 9.2).translate(0, D + 28.2, -90), dark));
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(7, 12, 8).translate(0, D + 28, -103), fun));
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.4, 8.2).translate(0, D + 30, -103), redm));
    ship.add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 9, 8).translate(0, D + 34, -90), steel));
    // the foremast on the forecastle and its bulwark
    ship.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 11, 8).translate(0, D + SHIP.bowUp + 5.5, 96), steel));
    ship.add(new THREE.Mesh(new THREE.BoxGeometry(5, 0.3, 0.3).translate(0, D + SHIP.bowUp + 9, 96), steel));
    // two anchors in their pockets
    // two anchors hung at the bow, their dark hawse pipes, and white draft marks down the stem
    for (const sx of [-1, 1]) {
      ship.add(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 1.2).translate(sx * 5.6, D + SHIP.bowUp - 3.0, 106.2), dark));
      ship.add(new THREE.Mesh(mergeG([new THREE.BoxGeometry(0.5, 3.4, 0.5), new THREE.BoxGeometry(2.6, 0.5, 0.5).translate(0, -1.5, 0), new THREE.BoxGeometry(0.5, 1.2, 0.5).rotateZ(0.6).translate(-1.3, -1.0, 0), new THREE.BoxGeometry(0.5, 1.2, 0.5).rotateZ(-0.6).translate(1.3, -1.0, 0)]).translate(sx * 5.5, D + SHIP.bowUp - 5.6, 106.6), steel));
    }
    // the boxes on deck: bays of 11 across, 3 to 6 high (lower toward the bow)
    const R = rng(88);
    const list = [];
    for (let bay = 0; bay < 11; bay++) {
      const z = -66 + bay * 13.3, u = (z + SHIP.L / 2) / SHIP.L;
      const wide = Math.min(11, Math.floor((hull.half(u, 1) * 2 - 1.2) / 2.62));
      const dy = hull.deckY(u);
      for (let a = 0; a < wide; a++) {
        const tiers = Math.max(2, Math.round((bay > 8 ? 3.4 : 5.2) + (R() - 0.5) * 2.2));
        for (let t = 0; t < tiers; t++) list.push([(a - (wide - 1) / 2) * 2.62, dy + 0.4 + t * 2.62, z, Math.floor(R() * 6)]);
      }
    }
    const cont = new THREE.InstancedMesh(new THREE.BoxGeometry(2.5, 2.52, 12.6).translate(0, 1.26, 0), ctx.plainMat(0xffffff, 0.72), list.length);
    list.forEach(([x, y, z, c], i) => { cont.setMatrixAt(i, m4.makeTranslation(x, y, z)); cont.setColorAt(i, col.set(BOXC[c]).multiplyScalar(0.8 + 0.3 * ((i * 7) % 5) / 5)); });
    ship.add(cont);
    ship.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    scene.add(ship);
  }
  const bowTop = SHIP.deck + SHIP.bowUp;
  // ---- the helicopter: red and white, a blurred rotor disc ----
  const heli = new THREE.Group();
  {
    const redm = ctx.plainMat(0xd3301c, 0.45), white = ctx.plainMat(0xf0f0ee, 0.45), dark = ctx.plainMat(0x12161b, 0.2, { metalness: 0.5 });
    heli.add(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(1.25, 1.25, 3.3), redm));
    heli.add(new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10).scale(1.1, 0.85, 1.4).translate(0, 0.2, 2.2), dark));
    heli.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 6.5).translate(0, 0.5, -5.6), white));
    heli.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 1.2).translate(0, 1.5, -8.4), redm));
    heli.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.5, 2.2).translate(0, 1.5, -0.2), white));
    for (const sx of [-1, 1]) heli.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 4.6).translate(sx * 1.2, -1.75, 0.3), dark));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6.2, 28).rotateX(-Math.PI / 2).translate(0, 2.0, 0), new THREE.MeshBasicMaterial({ color: 0x1b1d20, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    const tail = new THREE.Mesh(new THREE.CircleGeometry(1.15, 14).rotateY(Math.PI / 2).translate(0.2, 1.5, -8.4), disc.material);
    heli.add(disc, tail);
    heli.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    heli.visible = false;
    scene.add(heli);
  }

  return {
    ship, ferry,
    frame(v, s, fx) {
      const level = s.level, amp = fx.water.u.uAmp.value;
      const ride = (x, z) => swellAt(x, z, v, amp) * 0.6;
      // cars
      CARS.forEach((c, i) => {
        const f = carAt(c, v);
        if (f.gone) { fleet.set(i, zero, false); return; }
        fleet.set(i, put(f.x, f.y, f.z, f.yaw, f.pitch, f.roll), false);
        // hazard lights blinking on about half of them, till the water gets to the wiring
        if (i % 2 === 0 && f.sink < 0.05 && Math.sin(v * 7.5 + c.ph) > 0) {
          const hx = Math.sin(f.yaw) * 2.1, hz = Math.cos(f.yaw) * 2.1;
          fx.glows.add(f.x + hx, f.y + 0.9, f.z + hz, 1.5, 5, 2.4, 0.3); fx.glows.add(f.x - hx, f.y + 0.9, f.z - hz, 1.5, 5, 2.4, 0.3);
        }
        // bubbles and a ring of foam where one goes down
        if (f.sink > 0.02 && f.sink < 0.98) for (let k = 0; k < 2; k++) fx.smoke.puff(f.x + Math.sin(k * 2.1 + i) * 1.4, level + 0.15, f.z + Math.cos(k * 2.1 + i) * 1.6, 1.1 + 1.2 * f.sink, 0.5 * Math.sin(Math.PI * f.sink), 1.25, 0, i * 0.37 + k);
      });
      fleet.commit();
      BUSES.forEach((b, i) => {
        const f = busAt(b, v);
        const m = f.sink >= 1 ? zero : put(f.x, f.y, f.z, f.yaw, f.pitch, f.roll);
        busBody.setMatrixAt(i, m); busWin.setMatrixAt(i, m);
        // white water where it comes up against the tram / the footbridge pier
        const ht = v - f.tHit;
        if (ht > 0 && ht < 1.3) for (let k = 0; k < 12; k++) { const u = ht / 1.3 * (0.6 + 0.4 * ((k * 5) % 7) / 7); fx.smoke.puff(f.x + Math.sin(k * 1.9 + i) * (2 + 4 * u), level + 0.4 + 6 * u - 6 * u * u, f.z + 3 + Math.cos(k * 1.9) * 3, 1.2 + 2 * u, 0.7 * (1 - u), 0.9, 0, k + i * 9); }
        if (f.sink > 0.02 && f.sink < 0.98) for (let k = 0; k < 4; k++) fx.smoke.puff(f.x + Math.sin(k * 1.6) * 3, level + 0.2, f.z + Math.cos(k * 1.6) * 4, 1.6 + 1.6 * f.sink, 0.55 * Math.sin(Math.PI * f.sink), 1.25, 0, i * 3.7 + k);
      });
      busBody.instanceMatrix.needsUpdate = true; busWin.instanceMatrix.needsUpdate = true;
      // boats
      BOATS.forEach((K, i) => {
        const b = boatAt(i, v);
        if (!b.on) { boatHull.setMatrixAt(i, zero); boatIn.setMatrixAt(i, zero); return; }
        const yaw = Math.atan2(b.hx, b.hz), y = level - 0.25 + ride(b.x, b.z) + 0.05 * Math.sin(v * 3 + i);
        const m = put(b.x, y, b.z, yaw, -0.06 * clamp(b.speed / 20), 0.03 * Math.sin(v * 2.2 + i * 2));
        boatHull.setMatrixAt(i, m); boatIn.setMatrixAt(i, m);
        fx.water.wake(b.x - b.hx * 2.5, b.z - b.hz * 2.5, b.hx, b.hz, 2.2, 40 + 3.2 * b.speed, clamp(b.speed / 7) * 1.5);
      });
      boatHull.instanceMatrix.needsUpdate = true; boatIn.instanceMatrix.needsUpdate = true;
      // ferry
      {
        const f = ferryAt(v), hx = Math.sin(f.yaw), hz = Math.cos(f.yaw);
        ferry.position.set(f.x, level + ride(f.x, f.z) * 0.3, f.z);
        ferry.rotation.set(f.pitch, f.yaw, f.roll, 'YXZ');
        fx.water.wake(f.x - hx * 16, f.z - hz * 16, hx, hz, 5, 70 + 3 * f.speed, clamp(f.speed / 14) * 1.0 + 0.5 * f.jam);
        // spray where it grinds into the gap
        const jt = v - V_FERRY;
        if (jt > -0.05 && jt < 2.2) for (let k = 0; k < 24; k++) {
          const a = (k / 24) * 6.28, u = jt * (0.6 + 0.4 * ((k * 7) % 5) / 5);
          fx.smoke.puff(f.x + hx * 16 + Math.cos(a) * (3 + 8 * u), level + 1 + 15 * u - 8 * u * u, f.z + hz * 2 + Math.sin(a) * (4 + 6 * u), 2.4 + 4 * u, 0.8 * Math.exp(-jt * 1.3), 0.92, 0, k * 1.3);
        }
      }
      // containers
      BOXES.forEach((b, i) => {
        const f = boxAt(b, v);
        if (!f.on) { boxes.setMatrixAt(i, zero); return; }
        // (riding high, most of the box out of the water, rocking end to end and side to side)
        boxes.setMatrixAt(i, put(f.x, level + 0.5 + ride(f.x, f.z) + 0.28 * Math.sin(v * 1.5 + b.ph), f.z, f.yaw, b.tilt * 0.3 + 0.09 * Math.sin(v * 1.3 + b.ph), 0.13 * Math.sin(v * 1.7 + b.ph * 2)));
      });
      boxes.instanceMatrix.needsUpdate = true;
      // sailing boats: up with the water on their moorings, then adrift along the quay
      MASTS.forEach((m, i) => {
        const t = Math.max(0, v - (5 + m.seed * 9));
        const x = m.x + Math.sign(m.x) * 9 * Math.log1p(t * 0.4) * (0.4 + m.seed), z = m.z + 5 * Math.sin(t * 0.13 + m.seed * 6);
        sail.setMatrixAt(i, put(x, level + ride(x, z) * 0.5, z, m.yaw + 0.3 * Math.sin(t * 0.2 + i), 0.05 * Math.sin(v * 1.3 + i), 0.09 * Math.sin(v * 1.1 + i * 1.7) + 0.25 * smooth(8, 30, t) * (m.seed - 0.5)));
      });
      sail.instanceMatrix.needsUpdate = true;
      // the helicopter (nose down a little when it flies, level in the hover), a red light blinking under it
      {
        const hl = heliAt(v);
        heli.visible = !!hl;
        if (hl) {
          heli.position.set(hl.x, hl.y, hl.z);
          const sp = clamp(hl.speed / 90);
          heli.rotation.set(0.2 * sp, hl.speed > 2 ? Math.atan2(hl.vx, hl.vz) : heli.rotation.y, 0.04 * Math.sin(v * 2.1), 'YXZ');
          if (Math.sin(v * 9) > 0.3) fx.glows.add(hl.x, hl.y - 1.6, hl.z, 2.2, 8, 0.6, 0.4);
          fx.glows.add(hl.x, hl.y - 1.2, hl.z + 2.5, 1.6, 3, 3, 2.6);
          // its downwash on the water while it hangs low: a ring of spray
          const alt = hl.y - level;
          if (alt < 45) for (let j = 0; j < 22; j++) {
            const a = j * 0.2856 * 6.28 + v * 2.2, r = 8 + 5 * ((j * 7) % 5) / 5;
            fx.smoke.puff(hl.x + Math.cos(a) * r, level + 0.6 + 0.8 * Math.sin(j + v * 6), hl.z + Math.sin(a) * r, 1.6 + 0.8 * ((j * 3) % 4) / 4, 0.42 * smooth(45, 28, alt), 0.92, 0, j * 1.3);
          }
        }
      }
      // the ship
      {
        const f = shipAt(v), hx = Math.sin(f.yaw), hz = Math.cos(f.yaw);
        ship.position.set(f.x, f.y + ride(f.x, f.z + 60) * 0.25, f.z);
        ship.rotation.set(f.pitch, f.yaw, f.roll, 'YXZ');
        const ws = clamp(f.speed / 22), near = smooth(160, 20, f.dBow);
        fx.water.u.uShip.value.set(f.x, f.z, hx, hz);
        fx.water.u.uShipS.value.set(SHIP.B, SHIP.L / 2, 0.35 + 0.65 * Math.max(ws, near), 0);
        // the bow wave: white water thrown up either side of the stem, bigger as it nears
        if (f.dBow < 400) {
          const bx = f.x + hx * (SHIP.L / 2 + 1), bz = f.z + hz * (SHIP.L / 2 + 1), k = 0.35 + 0.65 * smooth(300, 30, f.dBow);
          for (let j = 0; j < 70; j++) {
            const sd = j % 2 ? 1 : -1, u = ((j * 0.377 + v * 1.3) % 1), back = u * 30, jit = ((j * 7919) % 13) / 13;
            fx.smoke.puff(bx + sd * (0.8 + back * 0.5 + jit * 1.5), level + 0.3 + (3.0 * u - 3.3 * u * u) * (3 + 3 * jit) * k, bz - back + 2 + jit * 2, (0.7 + 1.5 * u) * (0.6 + 0.6 * k), 0.5 * (1 - u) * k, 0.75 + 0.25 * jit, 0, j * 0.71);
          }
        }
        // its lights (it has its own power): white at the mastheads, red and green at the bridge wings
        const gl = 0.6 + 0.8 * fx.low;
        const P = (lx, ly, lz) => p.set(lx, ly, lz).applyEuler(ship.rotation).add(ship.position);
        P(0, bowTop + 11.2, 96); fx.glows.add(p.x, p.y, p.z, 2.6, 2.4 * gl, 2.3 * gl, 2.0 * gl);
        P(0, SHIP.deck + 39, -90); fx.glows.add(p.x, p.y, p.z, 2.6, 2.4 * gl, 2.3 * gl, 2.0 * gl);
        P(-17, SHIP.deck + 29, -90); fx.glows.add(p.x, p.y, p.z, 2.0, 0.2 * gl, 2.4 * gl, 0.5 * gl);
        P(17, SHIP.deck + 29, -90); fx.glows.add(p.x, p.y, p.z, 2.0, 2.6 * gl, 0.2 * gl, 0.15 * gl);
      }
    },
  };
}
export { CARS, BUSES, BOXES };
void QUAY_Z; void AV; void Y_T;
