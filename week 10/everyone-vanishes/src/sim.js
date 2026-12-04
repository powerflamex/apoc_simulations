// Every vehicle on the crossing, worked out once at load (pure data: the soundtrack imports it too). Before V_EVENT the traffic
// is normal: the cross street has the green and flows both ways, the avenue waits at the red in queues on both sides. At V_EVENT
// every driver is gone. From then on a small 2D rigid-body simulation (1/120 s steps) moves them:
//   - a car in Drive with nobody's foot on the brake creeps on at walking pace (idle creep, ~2 m/s);
//   - one that was moving coasts, slowing gently, down to creep;
//   - tyres grip sideways; a hard hit makes it skid and spin; bodies collide as boxes (impulses with friction);
//   - the road's crown makes a coasting car drift slowly toward its kerb;
//   - the fuel tanker (heavy) rams the back of the south-bound queue; the bus (scripted: it was pulling in to its stop with
//     the wheel turned) goes on up the kerb and into a shop front;
//   - the pile-up in front of you is held to a front that steps nearer (pileD in timeline.js: 25 m, 15 m, 8 m), so the
//     story's distances land on time; the jet (kinematic, unstoppable) flings whatever it meets up and aside.
// Recorded at 60 Hz for the renderer (x, y, z, yaw, pitch, roll per body) with a list of crashes (time, place, speed).
import { V_EVENT, V_TANKER, V_BUS, T_TD, T_HIT, pileD } from './timeline.js';
import { LANES_NB, LANES_SB, LANES_EB, LANES_WB, STOP_NB, STOP_SB, YOU, CAM0, FX, CZ, FZ, AV, BUS_SHOP } from './layout.js';
import { rng, clamp, smooth } from './util.js';

const DT = 1 / 60, T0 = V_EVENT, T1 = 46.4, REC = 1;                // (60 Hz steps, all recorded)
const NS = Math.ceil((T1 - T0) / DT), NR = Math.floor(NS / REC) + 1;
const CRUISE = 10.5, CREEP = 2.0, COAST = 0.35;
const LEN = [4.5, 4.0, 4.6, 4.9], WID = [1.8, 1.76, 1.88, 1.92], HGT = [1.42, 1.42, 1.64, 1.88];
const PAINT = [0xe8e8e8, 0xc02a2a, 0x2a5ab0, 0x9aa0a8, 0x1c2e4a, 0x111111, 0xf0f0f0, 0xc9c2b0, 0x30a06e, 0x8a1a1a, 0x5a6a7a, 0x3a3a40, 0xe0b020];
const TAXI = 0xf0c030;

// yaw: three.js style, the front is -z at yaw 0: forward = (-sin yaw, -cos yaw)
const YAW = { N: 0, S: Math.PI, E: -Math.PI / 2, W: Math.PI / 2 };
export const BODIES = [];
export const CRASHES = [];
export const PLANE = { len: 37.6, span: 34.1, tail: 11.8 };

// ---------------- the cars, where they are at V_EVENT ----------------
{
  const R = rng(4419);
  const car = (x, z, yaw, sp, lane, extra = {}) => {
    const kind = [0, 1, 2, 2, 3, 0][Math.floor(R() * 6)];
    const taxi = R() < 0.16;
    BODIES.push({ kind: 'car', mesh: kind, L: LEN[kind], W: WID[kind], H: HGT[kind], m: 1500, x, z, yaw, sp, lane,
      col: taxi ? TAXI : PAINT[Math.floor(R() * PAINT.length)], ph: R() * 10, ...extra });
  };
  // the queues at the red: nose to tail behind the stop lines
  const queue = (x, stop, dir, n, lane, pile) => {
    let front = stop;
    for (let k = 0; k < n; k++) {
      const kind = [0, 1, 2, 2, 3, 0][Math.floor(R() * 6)], L = LEN[kind];
      const c = dir < 0 ? front + L / 2 : front - L / 2;      // dir -1: heading north (stop line is the front, cars south of it)
      car(x, c, dir < 0 ? YAW.N : YAW.S, 0, lane, { pile, mesh: kind, L, W: WID[kind], H: HGT[kind] });
      front = dir < 0 ? c + L / 2 + 1.5 + R() * 1.4 : c - L / 2 - 1.5 - R() * 1.4;
    }
  };
  queue(LANES_NB[1], STOP_NB, -1, 9, 'nb', false);           // (the inner north-bound lane is a bus lane: empty)
  queue(LANES_SB[0], STOP_SB, 1, 4, 'sb', true);
  queue(LANES_SB[1], STOP_SB, 1, 3, 'sb', true);
  // the cross street, flowing at speed (the light is green for it); none closer than 6 m to the avenue's middle at V_EVENT
  // (east-bound, the near half: only the cars already at the crossing; the ones still coming are past it within ~4 s, so the
  // near lanes are clear for the rest and you see up the avenue)
  for (const z of LANES_EB) for (let x = 300 - R() * 10; x > -34; x -= 19 + R() * 16) if (Math.abs(x) > 6) car(x, z, YAW.E, CRUISE, 'eb');
  for (const z of LANES_WB) for (let x = -300 + R() * 10; x < 300; x += 19 + R() * 16) if (Math.abs(x) > 6) car(x, z, YAW.W, CRUISE, 'wb');
  // the fuel tanker (16 m, loaded ~30 t), coming down the inner south-bound lane at 13 m/s: it meets the back of the queue at V_TANKER
  {
    const q = BODIES.filter((b) => b.lane === 'sb' && b.x === LANES_SB[1]);
    const tail = Math.min(...q.map((b) => b.z - b.L / 2));
    const sp = 13, d = sp * (V_TANKER - V_EVENT) - 0.5 * COAST * (V_TANKER - V_EVENT) ** 2;
    BODIES.push({ kind: 'tanker', L: 16.2, W: 2.55, H: 3.7, m: 28000, x: LANES_SB[1], z: tail - 8.1 - d - 3.5, yaw: YAW.S, sp, lane: 'sb', pile: true, col: 0xd8d8d8, ph: 3 });
  }
  // the bus (12 m), scripted: see busAt
  BODIES.push({ kind: 'bus', L: 12.2, W: 2.55, H: 3.2, m: 13000, x: 0, z: 0, yaw: 0, sp: 0, lane: 'bus', col: 0x2a6ac8, ph: 7, script: true });
  BODIES.forEach((b, i) => { b.i = i; b.I = b.m * (b.L * b.L + b.W * b.W) / 12; });
}

// ---------------- the bus: coasting in the outer lane, then the arc it was turning into its stop, up the kerb, into the shop ----------------
// (it keeps the wheel where it was: a circle of radius 30 m; its front meets the shop front at ~V_BUS, then 2.5 m in)
const BUS_R = 30, BUS_X0 = LANES_SB[0], BUS_SP = 7.8;
const BUS_PHI1 = Math.acos(1 - (BUS_X0 - (BUS_SHOP.x + 4.6)) / BUS_R);       // its front corner meets the shop front at the arc's end, then in
const BUS_Z0 = BUS_SHOP.z - BUS_R * Math.sin(BUS_PHI1) + 1.5;
function busState(v) {
  // distance travelled along the path s(v): 7.8 m/s, coasting; then a hard stop inside the shop
  const sArc0 = 0, sArc1 = BUS_R * BUS_PHI1;
  const tArc0 = V_BUS - sArc1 / (BUS_SP - 0.4);                       // when it starts the arc
  let s;
  if (v < V_BUS) s = (v - tArc0) * (BUS_SP - 0.4);
  else s = sArc1 + 3.0 * (1 - Math.exp(-(v - V_BUS) / 0.25));            // 2.6 m into the shop, stopping in ~0.6 s
  const sp = v < V_BUS ? BUS_SP - 0.4 : 3.0 / 0.25 * Math.exp(-(v - V_BUS) / 0.25);
  let x, z, yaw;
  if (s < sArc0) { x = BUS_X0; z = BUS_Z0 + s; yaw = YAW.S; }
  else {
    const phi = Math.min(s, sArc1) / BUS_R;
    x = BUS_X0 - BUS_R * (1 - Math.cos(phi)); z = BUS_Z0 + BUS_R * Math.sin(phi); yaw = YAW.S - phi;
    if (s > sArc1) { const e = s - sArc1; x -= e * Math.sin(BUS_PHI1); z += e * Math.cos(BUS_PHI1); }
  }
  return { x, z, yaw, sp };
}
export function busAt(v) { return busState(v); }
export const BUS_HIT = (() => { const st = busState(V_BUS); return { x: BUS_SHOP.x, z: st.z + 6.1 * Math.cos(BUS_PHI1) }; })();

// ---------------- the jet ----------------
// On its way in to land along the avenue's line, gear down, ~72 m/s (140 kt), on a 3° path that comes down 230 m from you
// (nobody to level it off or flare): it touches down at T_TD and rolls at you, ploughing everything aside, nobody braking.
export const JET = { va: 72, dTD: 230, gs: 3 * Math.PI / 180, dec: 2.0 };
export function planeAt(v) {
  const { va, dTD, gs, dec } = JET;
  let d, y, sp;
  if (v < T_TD) { d = dTD + va * (T_TD - v); y = (d - dTD) * Math.tan(gs); sp = va; }
  else { const t = v - T_TD; d = dTD - (va * t - 0.5 * dec * t * t); y = 0; sp = va - dec * t; }
  // a gentle sway in the gusts (nobody correcting it), one wing low; less as it comes down
  const far = clamp((d - 150) / 1500);
  const x = -1.2 * (1 - clamp(d / 300)) + far * (6 * Math.sin(v * 0.35 + 1) + 3 * Math.sin(v * 0.83));
  // the gear folds when it hits the wrecks (the belly then slides); the left side goes first, so it drops onto that wing
  const gear = v < T_TD + 1.9 ? 1 : 1 - smooth(T_TD + 1.9, T_TD + 2.3, v);
  // crabbed into a crosswind on the way in (nobody to straighten it at the touchdown), one wing low in the gusts; on the
  // ground it slews further round as it slides
  const roll = v < T_TD ? 0.1 + 0.05 * Math.sin(v * 0.5) + 0.02 * Math.sin(v * 1.7) : 0.03 + 0.14 * (1 - gear);
  const yaw = 0.16 + 0.02 * Math.sin(v * 0.4) * far + 0.32 * smooth(T_TD + 0.8, T_HIT, v);
  const pitch = v < T_TD ? 0.035 : 0.035 * (1 - smooth(T_TD, T_TD + 0.5, v)) - 0.03 * (1 - gear);
  return { x, y: y + 1.6 * gear + 0.15, z: YOU.z - d, d, yaw, roll, pitch, sp, gear };
}
export const jetDist = (v) => planeAt(v).d;

// ---------------- the train: braking on its own from V_EVENT (the dead-man's handle let go) ----------------
export const TRAIN = { cars: 6, carL: 19.5, a: 1.0, v0: 26.5, xStop: 47 };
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
// separating axis test between two boxes: { nx, nz (from a to b), depth, px, pz (contact) } or null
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
// the nearest point of box b to (px, pz)
function nearestOnBox(b, px, pz) {
  const fx = -Math.sin(b.yaw), fz = -Math.cos(b.yaw), dx = px - b.x, dz = pz - b.z;
  const u = clamp(dx * fx + dz * fz, -b.L / 2, b.L / 2), w = clamp(-dx * fz + dz * fx, -b.W / 2, b.W / 2);
  return [b.x + fx * u - fz * w, b.z + fz * u + fx * w];
}

{
  const R = rng(7);
  const B = BODIES;
  const n = B.length;
  for (const b of B) {
    b.rec = new Float32Array(NR * 6); b.rad = Math.hypot(b.L, b.W) / 2; b.pileT = b.pile ? -1 : 1e9;
    const [fx, fz] = fwd(b.yaw);
    b.vx = fx * b.sp; b.vz = fz * b.sp; b.w = 0;
    b.skid = 0; b.wreck = -1; b.dead = false; b.fly = null; b.inv = b.script ? 0 : 1 / b.m; b.invI = b.script ? 0 : 1 / b.I;
    b.steer = 0;
    // the road's crown: coasting cars drift toward their kerb (a slight steer to the right)
    if (b.lane === 'eb' || b.lane === 'wb') b.steer = -(0.0003 + 0.0004 * R());       // (negative: to the right)
    b.pre = { x: b.x, z: b.z, yaw: b.yaw, vx: b.vx, vz: b.vz };
    b.y = 0; b.pitch = 0; b.roll = 0;
  }
  const jet = { kind: 'jet', L: PLANE.len, W: 5.0, inv: 0, invI: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0 };
  const wing = { kind: 'wing', L: 6.5, W: PLANE.span, inv: 0, invI: 0, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0 };
  const cross = (rx, rz, jx, jz) => rz * jx - rx * jz;        // matches the point velocity w * (rz, -rx)
  const ACT = new Array(n);
  const keepOut = [{ x: YOU.x, z: YOU.z, r: 2.4 }, { x: CAM0.x, z: CAM0.z, r: 2.6 }];
  for (let s = 0; s <= NS; s++) {
    const v = T0 + s * DT;
    // the scripted ones
    for (const b of B) if (b.script) { const st = busState(v); const [fx, fz] = fwd(st.yaw); b.vx = fx * st.sp; b.vz = fz * st.sp; b.x = st.x; b.z = st.z; b.yaw = st.yaw; b.w = 0; }
    const jetOn = v > T_TD - 0.4;
    if (jetOn) {
      const p = planeAt(v), p2 = planeAt(v + DT);
      Object.assign(jet, { x: p.x, z: p.z, yaw: p.yaw, vx: (p2.x - p.x) / DT, vz: (p2.z - p.z) / DT });
      Object.assign(wing, { x: p.x, z: p.z + 1.5, yaw: p.yaw, vx: jet.vx, vz: jet.vz });
    }
    // drive, grip, integrate
    for (const b of B) {
      if (b.script) continue;
      if (b.fly) {
        b.x += b.vx * DT; b.z += b.vz * DT; b.yaw += b.w * DT;
        b.fly.vy -= 9.8 * DT; b.y += b.fly.vy * DT; b.pitch += b.fly.wp * DT; b.roll += b.fly.wr * DT;
        if (b.y < 0) { b.y = 0; b.fly.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; b.fly.wp *= 0.6; b.fly.wr *= 0.6; }
        continue;
      }
      const [fx, fz] = fwd(b.yaw), rx = -fz, rz = fx;
      let vf = b.vx * fx + b.vz * fz, vr = b.vx * rx + b.vz * rz;
      if (!b.dead) {
        if (vf < CREEP) vf = Math.min(CREEP, vf + (b.kind === 'car' ? 0.9 : 0.5) * DT);
        else vf = Math.max(CREEP, vf - COAST * DT);
      } else vf -= Math.sign(vf) * Math.min(Math.abs(vf), 1.2 * DT);
      if (b.skid > 0) { vf -= Math.sign(vf) * Math.min(Math.abs(vf), 2.5 * DT); b.skid -= DT; }
      vr *= Math.exp(-(b.skid > 0 ? 2.0 : 10.0) * DT);
      const wT = b.skid > 0 ? b.w * Math.exp(-1.2 * DT) : vf * b.steer / 2.7;
      b.w += (wT - b.w) * (1 - Math.exp(-(b.skid > 0 ? 1.0 : 6.0) * DT));
      b.vx = vf * fx + vr * rx; b.vz = vf * fz + vr * rz;
      b.x += b.vx * DT; b.z += b.vz * DT; b.yaw += b.w * DT;
    }
    // collisions (only near the crossing: the far cross-street traffic just drives)
    let na = 0;
    for (const b of B) if (Math.abs(b.x) < 75 && b.z > -150 && b.z < 70) ACT[na++] = b;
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
      // the jet: everything it meets is flung up and aside
      if (jetOn && a.inv > 0) {
        for (const J of [jet, wing]) {
          const dx = a.x - J.x, dz = a.z - J.z, rr = (a.L + Math.max(J.L, J.W)) / 2;
          if (dx * dx + dz * dz > rr * rr) continue;
          const c = sat(J, a);
          if (!c) continue;
          const side = Math.sign(a.x - J.x + 0.3 * (R() - 0.5)) || 1;
          const jsp = Math.hypot(J.vx, J.vz);
          a.fly = { vy: 5 + 6 * R(), wp: (R() - 0.5) * 5, wr: side * (2 + 3 * R()) };
          a.vx = side * (14 + 10 * R()); a.vz = J.vz * (0.55 + 0.2 * R()); a.w = (R() - 0.5) * 6;
          a.y = 0.3;
          CRASHES.push({ t: v, x: a.x, z: a.z, rel: jsp, a: a.i, b: -1, jet: true });
          break;
        }
      }
    }
    // the walls: building fronts (no building is crossed; the bus is scripted into its shop)
    for (const b of B) {
      if (b.script || b.fly) continue;
      corners(b, CA);
      for (let k = 0; k < 8; k += 2) {
        const px = CA[k], pz = CA[k + 1];
        const inCross = Math.abs(pz - CZ) < FZ, inAv = Math.abs(px) < FX;
        if (!inCross && Math.abs(px) > FX) wallHit(b, px, pz, -Math.sign(px), 0, Math.abs(px) - FX, v);
        else if (!inAv && Math.abs(pz - CZ) > FZ) wallHit(b, px, pz, 0, -Math.sign(pz - CZ), Math.abs(pz - CZ) - FZ, v);
      }
      // nothing runs into you or the camera
      for (const o of keepOut) {
        const [qx, qz] = nearestOnBox(b, o.x, o.z), dx = qx - o.x, dz = qz - o.z, d = Math.hypot(dx, dz) + 1e-6;
        if (d < o.r) { const nx = dx / d, nz = dz / d, vn = b.vx * nx + b.vz * nz; b.x += nx * (o.r - d); b.z += nz * (o.r - d); if (vn < 0) { b.vx -= vn * nx; b.vz -= vn * nz; } }
      }
      // the pile-up in front of you holds to its front (pileD: m from you)
      if (b.pile && v < T_TD + 0.5) {
        const zW = YOU.z - pileD(v);
        let ext = -Infinity; for (let k = 1; k < 8; k += 2) ext = Math.max(ext, CA[k]);
        if (ext > zW) {
          const over = ext - zW;
          b.z -= over * 0.5; if (b.vz > 0) b.vz *= 0.8;
        }
      }
    }
    // the ones that meet the pile slowly become part of it
    if (s % 6 === 0) for (const b of B) if (!b.pile && !b.script && b.wreck >= 0 && b.x < 1.0 && b.z + b.rad < YOU.z - pileD(v) + 1.5 && Math.hypot(b.vx, b.vz) < 3 && B.some((o) => o.pile && Math.hypot(o.x - b.x, o.z - b.z) < (o.L + b.L) / 2 + 0.6)) { b.pile = true; b.pileT = v; }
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
    // push apart
    const im = a.inv + b.inv;
    if (im > 0) { const k = Math.max(depth - 0.01, 0) * 0.8 / im; a.x -= nx * k * a.inv; a.z -= nz * k * a.inv; b.x += nx * k * b.inv; b.z += nz * k * b.inv; }
    if (vn >= 0) return;
    const ca = cross(rax, raz, nx, nz), cb = cross(rbx, rbz, nx, nz);
    const den = a.inv + b.inv + ca * ca * a.invI + cb * cb * b.invI;
    if (den <= 0) return;
    const j = -(1 + e) * vn / den;
    apply(a, -j * nx, -j * nz, rax, raz); apply(b, j * nx, j * nz, rbx, rbz);
    // friction along the contact
    const tx = -nz, tz = nx, vt = rvx * tx + rvz * tz;
    const ct = cross(rax, raz, tx, tz), cbt = cross(rbx, rbz, tx, tz);
    const dt = a.inv + b.inv + ct * ct * a.invI + cbt * cbt * b.invI;
    if (dt > 0) { const jt = clamp(-vt / dt, -0.5 * j, 0.5 * j); apply(a, -jt * tx, -jt * tz, rax, raz); apply(b, jt * tx, jt * tz, rbx, rbz); }
    const hard = -vn;
    if (hard > 1.5) {
      for (const o of [a, b]) if (o.inv > 0) { o.skid = Math.max(o.skid, 0.3 + 0.15 * hard); if (o.wreck < 0) o.wreck = v; if (hard > 7 && o.kind === 'car') o.dead = true; if (hard > 4 && o.kind === 'tanker') o.dead = true; }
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
  CRASHES.sort((p, q) => p.t - q.t);
}

// where body b is at video time v: before V_EVENT straight-line normal traffic, after it the recording
export function bodyAt(b, v, out = {}) {
  if (b.script) { const st = busState(v); out.x = st.x; out.y = 0; out.z = st.z; out.yaw = st.yaw; out.pitch = 0; out.roll = 0; out.sp = st.sp; return out; }
  if (v <= T0) {
    const t = v - T0;
    out.x = b.pre.x + b.pre.vx * t; out.z = b.pre.z + b.pre.vz * t; out.y = 0; out.yaw = b.pre.yaw; out.pitch = 0; out.roll = 0; out.sp = b.sp; return out;
  }
  const f = clamp((v - T0) / (DT * REC), 0, NR - 1.001), k = Math.floor(f), u = f - k, o = k * 6, p = o + 6, r = b.rec;
  out.x = r[o] + (r[p] - r[o]) * u; out.y = r[o + 1] + (r[p + 1] - r[o + 1]) * u; out.z = r[o + 2] + (r[p + 2] - r[o + 2]) * u;
  out.yaw = r[o + 3] + (r[p + 3] - r[o + 3]) * u; out.pitch = r[o + 4] + (r[p + 4] - r[o + 4]) * u; out.roll = r[o + 5] + (r[p + 5] - r[o + 5]) * u;
  out.sp = Math.hypot(r[p] - r[o], r[p + 2] - r[o + 2]) / (DT * REC);
  return out;
}
// the pile-up's nearest point to you right now (for checks)
export function pileFront(v) {
  let best = Infinity;
  const t = {};
  for (const b of BODIES) { if (b.script || b.pileT > v) continue; bodyAt(b, v, t); if (t.z < YOU.z - 2 && t.z > YOU.z - 60) best = Math.min(best, YOU.z - t.z - b.L / 2); }
  return best;
}
export const FIRE_AT = () => { const t = {}; const tk = BODIES.find((b) => b.kind === 'tanker'); bodyAt(tk, 19, t); return { x: t.x, z: t.z, yaw: t.yaw }; };
