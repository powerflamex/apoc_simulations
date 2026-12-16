// Every vehicle on the crossing, worked out once at load (pure data: the soundtrack imports it too). Before V_EVENT the traffic
// is normal: the cross street has the green and flows both ways, the avenue waits at the red. At V_EVENT every driver is gone.
//   - The cross-street cars and the north-bound queue behind you are a small 2D rigid-body simulation (60 Hz): a car in Drive
//     with nobody's foot on the brake creeps on at walking pace (idle creep, ~2 m/s); one that was moving coasts down to it;
//     tyres grip sideways; a hard hit makes it skid and spin; bodies collide as boxes (impulses with friction).
//   - The jam in front of you is scripted, with steady speeds (no stop-start): the south-bound queue creeps into the crossing,
//     the fuel tanker rams its back (V_TANKER), the front cars are clipped by the cross traffic and stall; from ~0:09 the
//     tanker, still in Drive, pushes the whole jam toward you at walking pace (20 m at 0:10, 12 m at 0:20, 5 m at 0:30).
//   - One car squeezed out of the jam (its wheels turned by the knock) rolls down the slope straight at you (V_CAR).
//   - The bus was turning in to its stop with the wheel over: it keeps the wheel there, crosses the plaza and goes through the
//     cafe's glass front (V_BUS).
//   - The jet (kinematic, unstoppable) flings whatever it meets up and aside; scripted cars turn into simulated ones just
//     before it arrives.
// Recorded at 60 Hz for the renderer (x, y, z, yaw, pitch, roll per body) with a list of crashes (time, place, speed).
import { V_EVENT, V_TANKER, V_BUS, V_CAR, V_SIGNAL, V_BLAST, SLAMS, T_TD, T_HIT } from './timeline.js';
import { LANES_NB, LANES_SB, LANES_EB, LANES_WB, STOP_NB, STOP_SB, YOU, FX, FXN, CZ, FZ, AV, CAFE, SIGNALS, SIG_FALL } from './layout.js';
import { youPathAt } from './youpath.js';
import { camAt } from './campath.js';
import { rng, clamp, smooth } from './util.js';

const DT = 1 / 60, T0 = V_EVENT, T1 = 46.4, REC = 1;
const NS = Math.ceil((T1 - T0) / DT), NR = Math.floor(NS / REC) + 1;
const CRUISE = 10.5, CREEP = 2.0, COAST = 0.35;
const LEN = [4.5, 4.0, 4.6, 4.9], WID = [1.8, 1.76, 1.88, 1.92], HGT = [1.42, 1.42, 1.64, 1.88];
const PAINT = [0xe8e8e8, 0xc02a2a, 0x2a5ab0, 0x9aa0a8, 0x1c2e4a, 0x111111, 0xf0f0f0, 0xc9c2b0, 0x30a06e, 0x8a1a1a, 0x5a6a7a, 0x3a3a40, 0xe0b020];
const TAXI = 0xf0c030;
const lerp = (a, b, k) => a + (b - a) * k;

// yaw: three.js style, the front is -z at yaw 0: forward = (-sin yaw, -cos yaw)
const YAW = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 };
export const BODIES = [];
export const CRASHES = [];
// a wide-body twin (A350-900 size): 66.8 m long, 64.75 m span, 17.05 m to the top of the fin, ~200 t on landing
export const PLANE = { len: 66.8, span: 64.75, tail: 17.05 };

// ---------------- the jam: how far it has been pushed toward you since it stalled (m) ----------------
// steady: ~1.3 m/s from 0:09.5 (walking pace), ~0.8 m/s through the 20s, then slowing to ~0.35 m/s as it reaches you
const JAM = new Float32Array(Math.ceil(48 * 60));
{
  let s = 0;
  for (let k = 0; k < JAM.length; k++) {
    const v = k / 60;
    // (after ~0:31 the jam itself has stalled: only the slams shove its front car nearer)
    const sp = smooth(9.3, 10.3, v) * (1.32 - 0.64 * smooth(19, 23, v) - 0.68 * smooth(29.0, 31.0, v));
    s += sp / 60; JAM[k] = s;
  }
}
export const jamShift = (v) => { const f = clamp(v * 60, 0, JAM.length - 1.001), k = Math.floor(f); return JAM[k] + (JAM[k + 1] - JAM[k]) * (f - k); };
const jamSpeed = (v) => (jamShift(v + 0.05) - jamShift(v - 0.05)) / 0.1;

// ---------------- the cars, where they are at V_EVENT ----------------
{
  const R = rng(4419);
  const car = (x, z, yaw, sp, lane, extra = {}) => {
    const kind = [0, 1, 2, 2, 3, 0][Math.floor(R() * 6)];
    const taxi = R() < 0.16;
    BODIES.push({ kind: 'car', mesh: kind, L: LEN[kind], W: WID[kind], H: HGT[kind], m: 1500, x, z, yaw, sp, lane,
      col: taxi ? TAXI : PAINT[Math.floor(R() * PAINT.length)], ph: R() * 10, ...extra });
  };
  const queue = (x, stop, dir, n, lane, extra, kinds) => {
    let front = stop; const out = [];
    for (let k = 0; k < n; k++) {
      const kr = [0, 1, 2, 2, 3, 0][Math.floor(R() * 6)];
      const kind = kinds ? kinds[k] : kr, L = LEN[kind];
      const c = dir < 0 ? front + L / 2 : front - L / 2;
      car(x, c, dir < 0 ? YAW.N : YAW.S, 0, lane, { mesh: kind, L, W: WID[kind], H: HGT[kind], ...(extra ? extra(k) : {}) });
      out.push(BODIES.at(-1));
      front = dir < 0 ? c + L / 2 + 1.5 + R() * 1.4 : c - L / 2 - 1.5 - R() * 1.4;
    }
    return out;
  };
  queue(LANES_NB[1], STOP_NB, -1, 9, 'nb');           // (the inner north-bound lane is a bus lane: empty)
  // (the jam's cars in bright paints, so they read against the shaded road: no black or navy)
  const JP = [0xf0f0f0, 0xc02a2a, 0x2a5ab0, 0xe0b020, 0x9aa0a8, 0x30a06e, 0xd86a2a];
  // (low sedans at the front: the jam ends up in front of you, and the jet's slide must show over it)
  const inner = queue(LANES_SB[0], STOP_SB, 1, 4, 'sb', (k) => ({ jam: { lane: 0, rank: k }, col: k === 0 ? 0xc02a2a : JP[k] }), [1, 0, 1, 2]);
  const outer = queue(LANES_SB[1], STOP_SB, 1, 3, 'sb', (k) => ({ jam: { lane: 1, rank: k }, col: JP[(k + 4) % JP.length] }), [0, 1, 2]);
  // the cross street, flowing at speed; the near (east-bound) half only has the cars already at the crossing
  // (none of them in front of the tanker's crash while it happens, 2.6-4.4 s: the line from the camera to it crosses the cross
  // street at x ~ -2..-5, so a car anywhere in -13..+6 then would hide it)
  const inWay = (x0, dir) => { for (let t = 2.6; t <= 4.4; t += 0.1) { const u = t - V_EVENT, x = x0 + dir * (CRUISE * u - 0.5 * COAST * u * u); if (x > -13 && x < 6) return true; } return false; };
  for (const z of LANES_EB) for (let x = 300 - R() * 10; x > -34; x -= 19 + R() * 16) if (Math.abs(x) > 6 && !inWay(x, 1)) car(x, z, YAW.E, CRUISE, 'eb');
  // (nor the two that would reach the crossing at ~0:05 and end up parked in the red car's lane while it rolls at you)
  for (const z of LANES_WB) for (let x = -300 + R() * 10; x < 300; x += 19 + R() * 16) if (Math.abs(x) > 6 && !inWay(x, -1) && !(z === LANES_WB[1] && x > 40 && x < 120)) car(x, z, YAW.W, CRUISE, 'wb');
  // the fuel tanker (16 m, loaded ~28 t), down the outer south-bound lane at 13 m/s: it rams the back of that queue at V_TANKER
  {
    const tail = Math.min(...outer.map((b) => b.z - b.L / 2));
    BODIES.push({ kind: 'tanker', L: 16.2, W: 2.55, H: 3.7, m: 28000, x: LANES_SB[1], z: 0, yaw: YAW.S, sp: 13, lane: 'sb', col: 0xd8d8d8, ph: 3, jam: { lane: 1, rank: 3, tanker: true, tail } });
  }
  // three empty cars knocked loose in the crossing that roll down the clear right-hand lanes into the jam's burning front car
  SLAMS.forEach((t, k) => BODIES.push({ kind: 'car', mesh: [0, 1, 0][k], L: LEN[[0, 1, 0][k]], W: WID[[0, 1, 0][k]], H: HGT[[0, 1, 0][k]], m: 1500, x: 30 + k * 6, z: -60, yaw: 0, sp: 0, lane: 'slam',
    col: [0xf0f0f0, TAXI, 0x2a5ab0][k], ph: k * 2.1, script: 'slam', slam: k }));
  BODIES.push({ kind: 'bus', L: 12.2, W: 2.55, H: 3.2, m: 13000, x: 0, z: 0, yaw: 0, sp: 0, lane: 'bus', col: 0x2a6ac8, ph: 7, script: 'bus' });
  // the roller: the inner lane's front car
  inner[0].jam = null; inner[0].script = 'roller';
  for (const b of BODIES) if (b.jam) b.script = 'jam';
  BODIES.forEach((b, i) => { b.i = i; b.I = b.m * (b.L * b.L + b.W * b.W) / 12; });
}

// ---------------- the jam's cars: queue spot + creep + the tanker's shove + the push toward you + a slow splay ----------------
// (each car's z is its centre; the queue's front was at the stop line, 25 m from you)
const JAMC = BODIES.filter((b) => b.jam && !b.jam.tanker);
const TANK = BODIES.find((b) => b.kind === 'tanker');
{
  // splay targets (where the jam has spread to by the time it reaches you): lateral offset (m), turn (rad)
  const SPL = { '0,1': [1.5, 0.32], '0,2': [-0.9, -0.28], '0,3': [-0.6, 0.12], '1,0': [0, 0], '1,1': [-1.0, 0.25], '1,2': [-0.3, -0.18] };
  for (const b of JAMC) { b.z0 = b.z; b.x0 = b.x; const sp = SPL[`${b.jam.lane},${b.jam.rank}`] || [0, 0]; b.spl = sp; }
}
// the tanker's shove: the outer lane closes up (each car moves on by the gaps behind it), fast then settling
const SHOVE = [1.0, 2.1, 3.1];
// a shove: fast at the hit, sliding to a stop over ~0.4 s (1 m)
const slamKick = (dt) => (dt <= 0 ? 0 : 1 - Math.exp(-dt / 0.12) * (1 + dt / 0.12));
function jamAt(b, v, out) {
  // creep into the crossing at walking pace from V_EVENT; the fronts stall at ~0:03 against the cross traffic's wrecks
  const creep = 4.2 * smooth(V_EVENT + 0.1, 3.6, v);
  const shove = b.jam.lane === 1 ? SHOVE[b.jam.rank] * smooth(V_TANKER, V_TANKER + 0.7, v) : 0.6 * smooth(V_TANKER + 0.1, V_TANKER + 0.9, v);
  const S = jamShift(v), k = clamp(S / 20);
  const ks = k * k * (3 - 2 * k);
  if (b.jam.lane === 1 && b.jam.rank === 0) {
    // the west front car is shoved out diagonally onto the south-west corner, as steady as the jam, until its nose hits the
    // signal's foot at V_SIGNAL (it stops there, up on the kerb)
    const zs = b.z0 + 4.2 + SHOVE[0], D = -15.9 - zs, S1 = jamShift(V_SIGNAL);
    const ph = Math.min(1, S / S1);
    out.x = lerp(b.x0, -9.8, smooth(10, 22, v)); out.z = v < V_TANKER + 1 ? b.z0 + creep + shove : zs + D * ph;
    out.yaw = Math.PI - 0.62 * smooth(10, V_SIGNAL, v) - 0.05 * smooth(V_SIGNAL, V_SIGNAL + 0.4, v);
    out.y = 0; out.pitch = 0; out.roll = 0; out.sp = v < V_SIGNAL ? jamSpeed(v) * D / S1 : 0;
    return out;
  }
  out.x = b.x0 + b.spl[0] * ks;
  out.z = b.z0 + creep + shove + S;
  out.yaw = Math.PI + b.spl[1] * ks + 0.015 * Math.sin(v * 0.7 + b.ph) * k;
  // the front car: each slam shoves it a metre nearer you (and turns it a little)
  if (b.jam.lane === 0 && b.jam.rank === 1) for (const t of SLAMS) { const e = slamKick(v - t); out.x -= 0.12 * e; out.z += 1.0 * e; out.yaw += 0.07 * e; }
  out.y = 0; out.pitch = 0; out.roll = 0;
  out.sp = (b.jam.lane === 1 ? 0 : 0) + jamSpeed(v);
  return out;
}
// the tanker: coasting in at 13 m/s, it hits the outer queue's tail at V_TANKER, slows hard into it, and from then on it is
// the back of the jam (its engine in Drive is what pushes the jam)
function tankerAt(v, out) {
  const b = TANK, tail0 = b.jam.tail + 4.2 * smooth(V_EVENT + 0.1, 3.6, V_TANKER);
  const zHit = tail0 - b.L / 2 - 0.2;                     // its centre when its front meets the tail
  let z;
  if (v < V_TANKER) z = zHit - 13 * (V_TANKER - v) + 0.5 * COAST * (V_TANKER - v) ** 2;
  else { const t = v - V_TANKER; z = zHit + 3.1 * (1 - Math.exp(-t / 0.28)) + 0.2 * smooth(0.6, 3.6, t) + jamShift(v); }
  out.x = LANES_SB[1] - 0.6 * smooth(V_TANKER, V_TANKER + 1, v) - 1.2 * smooth(10, 30, v); out.z = z; out.y = 0;
  out.yaw = Math.PI - 0.08 * smooth(V_TANKER, V_TANKER + 0.8, v) - 0.06 * smooth(10, 30, v); out.pitch = 0; out.roll = 0;
  out.sp = v < V_TANKER ? 13 : jamSpeed(v);
  return out;
}

// ---------------- the roller: the inner front car. It creeps into the crossing, is clipped by the cross traffic at ~0:03 and
// spun; at ~0:12 the jam's push squeezes it out and it rolls down the slope at you at a steady ~5 m/s (11 mph).
// Its front reaches the spot you jump out of at V_CAR; it curves away left of the camera and stops.
const ROLL = (() => {
  const b = BODIES.find((o) => o.script === 'roller');
  const x0 = b.x, z0 = b.z;
  const yp = youPathAt(V_CAR - 0.2);                // (where you are just before you jump)
  // (it passes through the spot you jumped out of, on your left, then curves away left of the camera)
  const P = [[x0 + 0.9, z0 + 7.5], [x0 + 1.1, z0 + 11.5], [yp.x - 0.55, yp.z - 6], [yp.x - 0.85, yp.z], [yp.x - 2.9, yp.z + 5.0], [yp.x - 5.0, yp.z + 9.5], [yp.x - 5.8, yp.z + 13]];
  // a smooth curve through P (Catmull-Rom), sampled by distance
  const pts = [];
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b0 = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 40; k++) {
      const u = k / 40, cr = (j) => 0.5 * (2 * b0[j] + (-a[j] + c[j]) * u + (2 * a[j] - 5 * b0[j] + 4 * c[j] - d[j]) * u * u + (-a[j] + 3 * b0[j] - 3 * c[j] + d[j]) * u * u * u);
      pts.push([cr(0), cr(1)]);
    }
  }
  pts.push(P.at(-1));
  const S = [0]; for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  // the distance along it where its centre is when its front passes you
  let sPass = 0; for (let i = 0; i < pts.length; i++) if (pts[i][1] <= yp.z - 2.25) sPass = S[i];
  // speed: from rest, 1.2 m/s/s up to 3.6 m/s, steady, then after you it slows (0.7 m/s/s) to a stop
  const VMAX = 5.0, A = 2.0, D = 0.9, tAcc = VMAX / A, sAcc = 0.5 * A * tAcc * tAcc;
  const tStart = V_CAR - (tAcc + (sPass - sAcc) / VMAX);
  const sStop = Math.min(S.at(-1) - 0.5, sPass + 9);
  const tDec = tStart + tAcc + (sStop - VMAX * VMAX / (2 * D) - sAcc) / VMAX;
  const dist = (v) => {
    const t = v - tStart;
    if (t <= 0) return 0;
    if (t < tAcc) return 0.5 * A * t * t;
    if (v < tDec) return sAcc + VMAX * (t - tAcc);
    const u = Math.min(v - tDec, VMAX / D);
    return sAcc + VMAX * (tDec - tStart - tAcc) + VMAX * u - 0.5 * D * u * u;
  };
  const at = (s) => {
    let i = 1; while (i < S.length - 1 && S[i] < s) i++;
    const k = clamp((s - S[i - 1]) / (S[i] - S[i - 1] || 1));
    const x = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, z = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k;
    const dx = pts[i][0] - pts[i - 1][0], dz = pts[i][1] - pts[i - 1][1];
    return { x, z, yaw: Math.atan2(-dx, -dz) };
  };
  return { b, x0, z0, dist, at, tStart };
})();
function rollerAt(v, out) {
  const { x0, z0 } = ROLL;
  out.y = 0; out.pitch = 0; out.roll = 0; out.sp = 0;
  if (v < 3.25) {                                      // creeping into the crossing
    const k = smooth(V_EVENT + 0.1, 3.4, v);
    out.x = x0 + 0.1 * k; out.z = z0 + 6.4 * k; out.yaw = Math.PI; return out;
  }
  const c = smooth(3.25, 3.75, v);                     // clipped: knocked sideways and spun
  const s = ROLL.dist(v), p = ROLL.at(s);
  if (s <= 0) { out.x = x0 + 0.1 + 0.8 * c; out.z = z0 + 6.4 + 1.1 * c; out.yaw = Math.PI - 0.5 * c; return out; }
  // rolling: its heading eases from the knocked angle onto its path
  const tw = clamp(s / 3);
  let yw = p.yaw; while (yw - Math.PI > Math.PI) yw -= 2 * Math.PI; while (yw - Math.PI < -Math.PI) yw += 2 * Math.PI;
  out.x = p.x; out.z = p.z; out.yaw = lerp(Math.PI - 0.5, yw, tw);
  return out;
}

// ---------------- the bus: in the north-bound bus lane, turning in to its stop with the wheel over (a 70 m circle) ----------------
// its front corner meets the cafe's glass front at V_BUS, heading 45 degrees off the lane, then 3 m in
const BUS_R = 70, BUS_X0 = LANES_NB[0], BUS_SP = 8.5, BUS_PHI1 = Math.PI / 4;
const BUS_FRONT = { x: BUS_X0 + BUS_R * (1 - Math.cos(BUS_PHI1)), z: CAFE.z1 };
const BUS_Z0 = BUS_FRONT.z + BUS_R * Math.sin(BUS_PHI1);        // where the arc starts (its front)
function busState(v) {
  const sArc1 = BUS_R * BUS_PHI1, tArc0 = V_BUS - sArc1 / BUS_SP;
  let s;
  if (v < V_BUS) s = (v - tArc0) * BUS_SP;
  else s = sArc1 + 3.0 * (1 - Math.exp(-(v - V_BUS) / 0.25));
  const sp = v < V_BUS ? BUS_SP : 3.0 / 0.25 * Math.exp(-(v - V_BUS) / 0.25);
  // the front point along the path, then the body centre 6.1 m behind it
  let fx, fz, head;                               // head: angle turned right from north
  if (s < 0) { fx = BUS_X0; fz = BUS_Z0 - s; head = 0; }
  else {
    const phi = Math.min(s, sArc1) / BUS_R;
    fx = BUS_X0 + BUS_R * (1 - Math.cos(phi)); fz = BUS_Z0 - BUS_R * Math.sin(phi); head = phi;
    if (s > sArc1) { const e = s - sArc1; fx += e * Math.sin(BUS_PHI1); fz -= e * Math.cos(BUS_PHI1); }
  }
  const yaw = YAW.N - head;                        // (turning right = toward -yaw in this convention)
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  return { x: fx - dx * 6.1, z: fz - dz * 6.1, yaw, sp };
}
export function busAt(v) { return busState(v); }
export const BUS_HIT = { x: BUS_FRONT.x, z: BUS_FRONT.z };

// ---------------- the jet ----------------
// On its way in to land along the boulevard's line, gear down, ~72 m/s (140 kt, 160 mph), on a 3 degree path that comes down
// 230 m from you (nobody to level it off or flare): it touches down at T_TD and rolls at you, nobody braking (the wrecks and
// the tyres slow it ~2 m/s/s). The gear folds as it ploughs into the jam in the last moment.
export const JET = { va: 72, dTD: 230, gs: 3 * Math.PI / 180, dec: 2.0 };
// (where its nose ends up: the camera backs off with you as you run, so the nose ends 4.5 m in front of where the camera stops)
const X_END = -0.1, Z_END = YOU.z + 7.7;
export function planeAt(v) {
  const { va, dTD, gs, dec } = JET;
  let d, y, sp;
  if (v < T_TD) { d = dTD + va * (T_TD - v); y = (d - dTD) * Math.tan(gs); sp = va; }
  else { const t = v - T_TD; d = dTD - (va * t - 0.5 * dec * t * t); y = 0; sp = va - dec * t; }
  // a gentle sway in the gusts (nobody correcting it), less as it comes down; on the ground it runs at your camera
  const far = clamp((d - 200) / 1500);
  const x = X_END * (1 - far) + far * (5 * Math.sin(v * 0.35 + 1) + 2.5 * Math.sin(v * 0.83));
  const gear = 1 - smooth(T_HIT - 0.55, T_HIT - 0.25, v);
  // a small crab into the wind and one wing low, so it reads in 3D (no big slew: it comes nose first)
  const roll = v < T_TD ? 0.07 + 0.04 * Math.sin(v * 0.5) + 0.015 * Math.sin(v * 1.7) : 0.05 * (1 - smooth(T_TD, T_TD + 0.8, v)) + 0.06 * (1 - gear);
  const yaw = 0.07 * (1 - smooth(T_TD - 0.5, T_TD + 1.5, v)) + 0.015 * Math.sin(v * 0.4) * far + 0.05 * smooth(T_TD + 1.2, T_HIT, v);
  // nose up ~3 degrees on the approach (it was being flown slow), level once its wheels are down
  const pitch = v < T_TD ? 0.05 : 0.05 * (1 - smooth(T_TD, T_TD + 0.6, v)) - 0.03 * (1 - gear);
  // (x, z: the nose; y: how high its wheels are; the fuselage's centre is 4.8 m above them, 3 m when the gear has folded)
  return { x, y, z: Z_END - d, d, yaw, roll, pitch, sp, gear };
}
export const jetDist = (v) => planeAt(v).d;

// ---------------- the train: braking on its own from V_EVENT (the dead-man's handle let go) ----------------
export const TRAIN = { cars: 6, carL: 19.5, a: 1.0, v0: 26.5, xStop: 52 };
export function trainAt(v) {
  const { a, v0, xStop } = TRAIN;
  const tStop = V_EVENT + v0 / a;
  if (v >= tStop) return { x: xStop, sp: 0 };
  if (v >= V_EVENT) { const r = tStop - v; return { x: xStop - 0.5 * a * r * r, sp: a * r }; }
  return { x: xStop - 0.5 * a * (v0 / a) ** 2 - v0 * (V_EVENT - v), sp: v0 };
}

// ---------------- the simulation ----------------
const fwd = (yaw) => [-Math.sin(yaw), -Math.cos(yaw)];
function corners(b, out) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), rx = -fz, rz = fx, hl = b.L / 2, hw = b.W / 2;
  out[0] = b.x + fx * hl + rx * hw; out[1] = b.z + fz * hl + rz * hw;
  out[2] = b.x + fx * hl - rx * hw; out[3] = b.z + fz * hl - rz * hw;
  out[4] = b.x - fx * hl - rx * hw; out[5] = b.z - fz * hl - rz * hw;
  out[6] = b.x - fx * hl + rx * hw; out[7] = b.z - fz * hl + rz * hw;
  return out;
}
const CA = new Float64Array(8), CB = new Float64Array(8), AX = new Float64Array(8);
let PL = 0, PH = 0;
function project(c, ax, az) { let lo = Infinity, hi = -Infinity; for (let k = 0; k < 8; k += 2) { const p = c[k] * ax + c[k + 1] * az; if (p < lo) lo = p; if (p > hi) hi = p; } PL = lo; PH = hi; }
function inside(b, px, pz) { const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), dx = px - b.x, dz = pz - b.z; return Math.abs(dx * fx + dz * fz) <= b.L / 2 && Math.abs(-dx * fz + dz * fx) <= b.W / 2; }
function sat(a, b) {
  corners(a, CA); corners(b, CB);
  const fa = -Math.sin(a.yaw), ga = -Math.cos(a.yaw), fb = -Math.sin(b.yaw), gb = -Math.cos(b.yaw);
  AX[0] = fa; AX[1] = ga; AX[2] = -ga; AX[3] = fa; AX[4] = fb; AX[5] = gb; AX[6] = -gb; AX[7] = fb;
  let best = Infinity, nx = 0, nz = 0;
  for (let k = 0; k < 8; k += 2) {
    const ax = AX[k], az = AX[k + 1];
    project(CA, ax, az); const l1 = PL, h1 = PH;
    project(CB, ax, az);
    const o = Math.min(h1, PH) - Math.max(l1, PL);
    if (o <= 0) return null;
    if (o < best) { best = o; nx = ax; nz = az; }
  }
  if ((b.x - a.x) * nx + (b.z - a.z) * nz < 0) { nx = -nx; nz = -nz; }
  let px = 0, pz = 0, n = 0;
  for (let k = 0; k < 8; k += 2) { if (inside(b, CA[k], CA[k + 1])) { px += CA[k]; pz += CA[k + 1]; n++; } if (inside(a, CB[k], CB[k + 1])) { px += CB[k]; pz += CB[k + 1]; n++; } }
  if (n) { px /= n; pz /= n; } else { px = (a.x + b.x) / 2; pz = (a.z + b.z) / 2; }
  return { nx, nz, depth: best, px, pz };
}
function nearestOnBox(b, px, pz) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), dx = px - b.x, dz = pz - b.z;
  const u = clamp(dx * fx + dz * fz, -b.L / 2, b.L / 2), w = clamp(-dx * fz + dz * fx, -b.W / 2, b.W / 2);
  return [b.x + fx * u - fz * w, b.z + fz * u + fx * w];
}
const FRONT = BODIES.find((b) => b.jam && b.jam.lane === 0 && b.jam.rank === 1);
function slamAt(b, v, out) {
  const t = SLAMS[b.slam], fh = jamAt(FRONT, t, {});
  // where it hits: the front car's back (it faces you, so its back is up the street), a little to its right-hand corner
  const fx = -Math.sin(fh.yaw), fz = -Math.cos(fh.yaw);
  // the last 14 m it angles in from the north-bound lane toward the burning car's back, seen over its roof
  const ang = 0.2 + 0.03 * b.slam, yaw = Math.PI - ang, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const back = FRONT.L / 2 + b.L / 2 - 0.25;
  const hx = fh.x - fx * back + 0.75, hz = fh.z - fz * back;
  // before that it coasts down the clear north-bound lane from 80 m up the street (it swerved round the tanker's wreck up there),
  // slowing from 10 to 5.7 m/s: seen coming small and far for ~10 s, big for the last 2
  const u = v - t, SP = 5.7, T = 10.2, ac = (10 - SP) / T;
  if (u < -T) { out.x = 40; out.z = -400; out.yaw = 0; out.y = -5; out.pitch = 0; out.roll = 0; out.sp = 0; return out; }   // (not on the street yet)
  if (u < 0) {
    const d = SP * -u + 0.5 * ac * u * u;
    if (d <= 14) { out.x = hx - dx * d; out.z = hz - dz * d; out.yaw = yaw; }
    else { const ax = hx - dx * 14, az = hz - dz * 14; out.x = ax; out.z = az - (d - 14); out.yaw = Math.PI - ang * Math.max(0, 1 - (d - 14) / 6); }
  }
  else {
    // it glances off the burning car's back and slews off to the east side, out of the next one's way, and stops there
    const k = 1 - Math.exp(-u / 0.35) * (1 + u / 0.35);
    out.x = hx + ([4.4, 6.6, 3.6][b.slam] - hx) * k; out.z = hz + 1.2 * k; out.yaw = yaw - (0.9 + 0.15 * b.slam) * k;
  }
  out.y = 0; out.pitch = 0; out.roll = 0; out.sp = u < 0 ? SP - ac * u : 0;
  return out;
}
const SCRIPT = { jam: (b, v, o) => jamAt(b, v, o), slam: (b, v, o) => slamAt(b, v, o), roller: (b, v, o) => rollerAt(v, o), bus: (b, v, o) => Object.assign(o, busState(v), { y: 0, pitch: 0, roll: 0 }) };
const scriptAt = (b, v, o) => (b.kind === 'tanker' ? tankerAt(v, o) : SCRIPT[b.script](b, v, o));
// the scripted ones become simulated just before the jet reaches them (so it can throw them)
const T_FREE = T_TD - 0.3;
const PREV = {};

{
  const R = rng(7);
  const B = BODIES;
  const n = B.length;
  const st = {};
  for (const b of B) {
    b.rec = new Float32Array(NR * 6); b.rad = Math.hypot(b.L, b.W) / 2;
    if (b.script) { scriptAt(b, T0, st); b.x = st.x; b.z = st.z; b.yaw = st.yaw; }
    const [fx, fz] = fwd(b.yaw);
    b.vx = fx * b.sp; b.vz = fz * b.sp; b.w = 0;
    b.skid = 0; b.wreck = -1; b.dead = !!b.script; b.fly = null; b.inv = b.script ? 0 : 1 / b.m; b.invI = b.script ? 0 : 1 / b.I;
    b.steer = 0;
    if (b.lane === 'eb' || b.lane === 'wb') b.steer = -(0.0003 + 0.0004 * R());
    b.pre = { x: b.x, z: b.z, yaw: b.yaw, vx: b.vx, vz: b.vz };
    b.y = 0; b.pitch = 0; b.roll = 0;
  }
  // the jet's parts that reach down to car height: the fuselage with its gear, and the two engines (~16 m out, ~25 m back)
  const jet = { kind: 'jet', L: PLANE.len, W: 11.0, inv: 0, invI: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0 };
  const engs = [-1, 1].map((s) => ({ kind: 'eng', s, L: 6.0, W: 3.6, inv: 0, invI: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0 }));
  const cross = (rx, rz, jx, jz) => rz * jx - rx * jz;
  const ACT = new Array(n);
  for (let s = 0; s <= NS; s++) {
    const v = T0 + s * DT;
    // the scripted ones (until the jet is nearly here)
    for (const b of B) if (b.script && !b.freed) {
      scriptAt(b, v, st); scriptAt(b, v + DT, PREV);
      b.vx = (PREV.x - st.x) / DT; b.vz = (PREV.z - st.z) / DT; b.w = (PREV.yaw - st.yaw) / DT;
      b.x = st.x; b.z = st.z; b.yaw = st.yaw;
      if (v >= T_FREE && b.script !== 'bus') { b.freed = true; b.inv = 1 / b.m; b.invI = 1 / b.I; b.dead = true; }
    }
    const jetOn = v > T_TD - 0.4;
    if (jetOn) {
      const p = planeAt(v), p2 = planeAt(v + DT);
      const fx = -Math.sin(Math.PI + p.yaw), fz = -Math.cos(Math.PI + p.yaw);       // (its nose points at you: +z)
      const vx = (p2.x - p.x) / DT, vz = (p2.z - p.z) / DT;
      // (the plane's reference point is its nose: the fuselage's middle is 33.4 m behind it, the engines ~27 m)
      Object.assign(jet, { x: p.x - fx * 33.4, z: p.z - fz * 33.4, yaw: Math.PI + p.yaw, vx, vz });
      for (const e of engs) { const rx = -fz, rz = fx; Object.assign(e, { x: p.x - fx * 27 + rx * 16 * e.s, z: p.z - fz * 27 + rz * 16 * e.s, yaw: Math.PI + p.yaw, vx, vz }); }
    }
    // drive, grip, integrate
    for (const b of B) {
      if (b.script && !b.freed) continue;
      if (b.fly) {
        b.x += b.vx * DT; b.z += b.vz * DT; b.yaw += b.w * DT;
        b.fly.vy -= 9.8 * DT; b.y += b.fly.vy * DT; b.pitch += b.fly.wp * DT; b.roll += b.fly.wr * DT;
        if (b.y < 0) { b.y = 0; b.fly.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; b.fly.wp *= 0.6; b.fly.wr *= 0.6; }
        continue;
      }
      const [fx, fz] = fwd(b.yaw), rx = -fz, rz = fx;
      let vf = b.vx * fx + b.vz * fz, vr = b.vx * rx + b.vz * rz;
      if (!b.dead) {
        if (vf < CREEP) vf = Math.min(CREEP, vf + 0.9 * DT);
        else vf = Math.max(CREEP, vf - COAST * DT);
      } else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.2 * DT);
      if (b.skid > 0) { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 2.5 * DT); b.skid -= DT; }
      vr *= Math.exp(-(b.skid > 0 ? 2.0 : 10.0) * DT);
      const wT = b.skid > 0 ? b.w * Math.exp(-1.2 * DT) : vf * b.steer / 2.7;
      b.w += (wT - b.w) * (1 - Math.exp(-(b.skid > 0 ? 1.0 : 6.0) * DT));
      b.vx = vf * fx + vr * rx; b.vz = vf * fz + vr * rz;
      b.x += b.vx * DT; b.z += b.vz * DT; b.yaw += b.w * DT;
    }
    // collisions (only near the crossing and up the boulevard to the bridge)
    let na = 0;
    for (const b of B) if (Math.abs(b.x) < 75 && b.z > -170 && b.z < 70) ACT[na++] = b;
    for (let i = 0; i < na; i++) {
      const a = ACT[i];
      if (a.fly) continue;
      for (let j = i + 1; j < na; j++) {
        const b = ACT[j];
        if (b.fly) continue;
        const dx = b.x - a.x, dz = b.z - a.z, rr = a.rad + b.rad + 0.05;
        if (dx * dx + dz * dz > rr * rr) continue;
        if (a.inv === 0 && b.inv === 0) continue;
        const c = sat(a, b);
        if (!c) continue;
        resolve(a, b, c, v, 0.12);
      }
      if (jetOn && a.inv > 0) {
        for (const J of [jet, ...engs]) {
          const dx = a.x - J.x, dz = a.z - J.z, rr = (a.L + Math.max(J.L, J.W)) / 2 + 2;
          if (dx * dx + dz * dz > rr * rr) continue;
          const c = sat(J, a);
          if (!c) continue;
          const side = Math.sign(a.x - J.x + 0.3 * (R() - 0.5)) || 1;
          const jsp = Math.hypot(J.vx, J.vz);
          a.fly = { vy: 5 + 6 * R(), wp: (R() - 0.5) * 5, wr: side * (2 + 3 * R()) };
          a.vx = side * (12 + 10 * R()); a.vz = J.vz * (0.55 + 0.2 * R()); a.w = (R() - 0.5) * 6;
          a.y = 0.3;
          CRASHES.push({ t: v, x: a.x, z: a.z, rel: jsp, a: a.i, b: -1, jet: true });
          break;
        }
      }
    }
    // the walls: building fronts (the bus is scripted into its cafe)
    const yp = youPathAt(v), cp = camAt(v);
    const keepOut = [{ x: yp.x, z: yp.z, r: 2.2 }, { x: cp.x, z: cp.z, r: 2.4 }];
    for (const b of B) {
      if ((b.script && !b.freed) || b.fly) continue;
      corners(b, CA);
      for (let k = 0; k < 8; k += 2) {
        const px = CA[k], pz = CA[k + 1];
        const fxz = pz < -36 ? FXN : FX;
        const inCross = Math.abs(pz - CZ) < FZ, inAv = Math.abs(px) < fxz;
        if (!inCross && Math.abs(px) > fxz) wallHit(b, px, pz, -Math.sign(px), 0, Math.abs(px) - fxz, v);
        else if (!inAv && Math.abs(pz - CZ) > FZ) wallHit(b, px, pz, 0, -Math.sign(pz - CZ), Math.abs(pz - CZ) - FZ, v);
      }
      if (b.freed) continue;
      for (const o of keepOut) {
        const [qx, qz] = nearestOnBox(b, o.x, o.z), dx = qx - o.x, dz = qz - o.z, d = Math.hypot(dx, dz) + 1e-6;
        if (d < o.r) { const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz; b.x += nx * (o.r - d); b.z += nz * (o.r - d); if (vn < 0) { b.vx -= vn * nx; b.vz -= vn * nz; } }
      }
    }
    if (s % REC === 0) {
      const r = s / REC;
      for (const b of B) { const o = r * 6; b.rec[o] = b.x; b.rec[o + 1] = b.y; b.rec[o + 2] = b.z; b.rec[o + 3] = b.yaw; b.rec[o + 4] = b.pitch; b.rec[o + 5] = b.roll; }
    }
  }
  function resolve(a, b, c, v, e) {
    const { nx, nz, depth, px, pz } = c;
    const rax = px - a.x, raz = pz - a.z, rbx = px - b.x, rbz = pz - b.z;
    const vax = a.vx + a.w * raz, vaz = a.vz - a.w * rax, vbx = b.vx + b.w * rbz, vbz = b.vz - b.w * rbx;
    const rvx = vbx - vax, rvz = vbz - vaz, vn = rvx * nx + rvz * nz;
    const im = a.inv + b.inv;
    if (im > 0) { const k = Math.max(depth - 0.01, 0) * 0.8 / im; a.x -= nx * k * a.inv; a.z -= nz * k * a.inv; b.x += nx * k * b.inv; b.z += nz * k * b.inv; }
    if (vn >= 0) return;
    const ca = cross(rax, raz, nx, nz), cb = cross(rbx, rbz, nx, nz);
    const den = a.inv + b.inv + ca * ca * a.invI + cb * cb * b.invI;
    if (den <= 0) return;
    const j = -(1 + e) * vn / den;
    apply(a, -j * nx, -j * nz, rax, raz); apply(b, j * nx, j * nz, rbx, rbz);
    const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz;
    const ct = cross(rax, raz, tx, tz), cbt = cross(rbx, rbz, tx, tz);
    const dt = a.inv + b.inv + ct * ct * a.invI + cbt * cbt * b.invI;
    if (dt > 0) { const jt = clamp(-vt / dt, -0.5 * j, 0.5 * j); apply(a, -jt * tx, -jt * tz, rax, raz); apply(b, jt * tx, jt * tz, rbx, rbz); }
    const hard = -vn;
    if (hard > 1.5) {
      for (const o of [a, b]) if (o.inv > 0) { o.skid = Math.max(o.skid, 0.3 + 0.15 * hard); if (o.wreck < 0) o.wreck = v; if (hard > 7 && o.kind === 'car') o.dead = true; }
      if (hard > 2.2) CRASHES.push({ t: v, x: px, z: pz, rel: hard, a: a.i, b: b.i });
    }
  }
  function apply(o, jx, jz, rx, rz) { if (!o.inv) return; o.vx += jx * o.inv; o.vz += jz * o.inv; o.w += cross(rx, rz, jx, jz) * o.invI; }
  function wallHit(b, px, pz, nx, nz, depth, v) {
    b.x += nx * depth; b.z += nz * depth;
    const rx = px - b.x, rz = pz - b.z;
    const vpx = b.vx + b.w * rz, vpz = b.vz - b.w * rx, vn = vpx * nx + vpz * nz;
    if (vn >= 0) return;
    const cn = cross(rx, rz, nx, nz), j = -1.15 * vn / (b.inv + cn * cn * b.invI);
    apply(b, j * nx, j * nz, rx, rz);
    if (-vn > 2.2) { CRASHES.push({ t: v, x: px, z: pz, rel: -vn, a: b.i, b: -2 }); if (b.wreck < 0) b.wreck = v; b.skid = Math.max(b.skid, 0.5); }
  }
  // the scripted hits, for the sound and the sparks: the tanker into the queue, the roller clipped, the bus into the cafe
  CRASHES.push({ t: V_TANKER, x: TANK.x, z: tankerAt(V_TANKER, {}).z + 8, rel: 11, a: TANK.i, b: -3 });
  CRASHES.push({ t: 3.3, x: rollerAt(3.3, {}).x - 1, z: rollerAt(3.3, {}).z - 1.5, rel: 5, a: ROLL.b.i, b: -3 });
  for (const b of BODIES) if (b.script === 'slam') { const t = SLAMS[b.slam], p = slamAt(b, t, {}); CRASHES.push({ t, x: p.x, z: p.z, rel: 6, a: b.i, b: FRONT.i, slam: true }); }
  CRASHES.sort((p, q) => p.t - q.t);
}

// where body b is at video time v: before V_EVENT straight-line normal traffic (the scripted ones: their script), after it the recording
export function bodyAt(b, v, out = {}) {
  if (v <= T0) {
    if (b.script) { scriptAt(b, v, out); out.sp = b.script === 'bus' ? BUS_SP : b.kind === 'tanker' ? 13 : 0; return out; }
    const t = v - T0;
    out.x = b.pre.x + b.pre.vx * t; out.z = b.pre.z + b.pre.vz * t; out.y = 0; out.yaw = b.pre.yaw; out.pitch = 0; out.roll = 0; out.sp = b.sp; return out;
  }
  const f = clamp((v - T0) / (DT * REC), 0, NR - 1.001), k = Math.floor(f), u = f - k, o = k * 6, p = o + 6, r = b.rec;
  out.x = r[o] + (r[p] - r[o]) * u; out.y = r[o + 1] + (r[p + 1] - r[o + 1]) * u; out.z = r[o + 2] + (r[p + 2] - r[o + 2]) * u;
  out.yaw = r[o + 3] + (r[p + 3] - r[o + 3]) * u; out.pitch = r[o + 4] + (r[p + 4] - r[o + 4]) * u; out.roll = r[o + 5] + (r[p + 5] - r[o + 5]) * u;
  out.sp = Math.hypot(r[p] - r[o], r[p + 2] - r[o + 2]) / (DT * REC);
  return out;
}
// the jam's nearest point to you right now (for checks): distance from you to the nearest jam car's nearest corner
export function jamFront(v) {
  let best = Infinity;
  const t = {}, y = youPathAt(v);
  for (const b of BODIES) {
    if (!b.jam || b.kind === 'tanker') continue;
    bodyAt(b, v, t);
    const fake = { x: t.x, z: t.z, yaw: t.yaw, L: b.L, W: b.W };
    const [qx, qz] = nearestOnBox(fake, y.x, y.z);
    best = Math.min(best, Math.hypot(qx - y.x, qz - y.z));
  }
  return best;
}
export const ROLLER = ROLL.b;
export { TANK };
export const FIRE_AT = (v = 19.6) => { const t = {}; bodyAt(TANK, v, t); return { x: t.x, z: t.z, yaw: t.yaw }; };
