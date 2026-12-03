// The people: 5,600 spectators in the bowl, a pitcher and a few fielders. Everyone is a pure function of video time.
// The crowd reacts to every pitch in its own way, and is already reacting to the last one when the next begins:
//   100 mph: on their feet, phones up; the hit: arms up, jumping
//   1,000 mph: still cheering, then everyone ducks, hands over their heads, at the crack
//   10,000 mph: hands over their ears, then up and running for the aisles when the streak passes
//   100,000 mph: still running, then flat on the floor as the line of fire reaches the plate
//   1,000,000 mph: already running; the shock wall throws them forward; they vanish into its dust
//   10,000,000 mph: the shock wall brings the stands down under them; they vanish into the dust
//   100,000,000 mph: down on the floor, heads covered; gone as the fireball reaches them
//   99% of light: frozen, staring at the mound, holding each other; washed out by the flash
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { patchPeople } from './fxfield.js';
import { rng, smooth, clamp, lerp } from './util.js';
import { SEATS, LOWER, UPPER, MOUND_Z, fenceR } from './layout.js';
import { STOPS, S, stopAt } from './timeline.js';
import { blastR, blast6R, collapseAt, collapse8At, fireR, fireC, flashR } from './events.js';

// piecewise linear through [t, value] keys (constant speed between keys: a throw is not eased)
const lin = (list, t) => {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 0; i < list.length - 1; i++) {
    const [t0, v0] = list[i], [t1, v1] = list[i + 1];
    if (t <= t1) return lerp(v0, v1, (t - t0) / (t1 - t0));
  }
  return list[list.length - 1][1];
};
export const PITCHER_SCALE = 1.1;
const fc = { x: 0, y: 0, z: 0 };

const TOPS = [0x1d4ed8, 0x1d4ed8, 0x2563eb, 0xffffff, 0xffffff, 0xe5e7eb, 0xdc2626, 0xef4444, 0xf97316, 0xfacc15, 0x16a34a, 0x111827, 0x6b7280, 0x0ea5e9, 0xa855f7, 0xf472b6];
const PANTS = [0x1f2937, 0x374151, 0x1e3a8a, 0x6b7280, 0x111827, 0x78716c, 0x92400e];

const out = { x: 0, y: 0, z: 0, yaw: 0, s: 1, walk: 0, stride: 0, sit: 0, pitch: 0, roll: 0, armL: 0, armR: 0, look: 0, visible: true };
const slope = [LOWER.rise / LOWER.run, UPPER.rise / UPPER.run];
const capD = [20.4, 37.6];                       // the back of each deck (where the concourse is)


// the wind-up is laid out for a 0.9 s wind-up: a shorter wind-up (the later pitches: 0.8 s down to 0.4 s) plays the same motion faster,
// so the throw gets quicker and more violent every pitch
export const trw = (i, tr) => (i > 0 ? tr * (0.9 / STOPS[i].W) : tr);
// the throwing arm (his right hand, on the left of the picture: arm param armL) and the glove arm, by time since release (as laid out)
function pitcherArms(i, tr, o) {
  const w0 = i > 0 ? 0.075 : 0.2;
  o.armL = lin([[-0.9, 1.0], [-0.55, 1.6], [-0.36, -0.9], [-w0 - 0.02, -1.45], [0.0, 1.85], [0.12, 1.2], [0.4, 0.3], [0.8, 0.15]], tr);
  o.armR = lin([[-0.9, 1.0], [-0.55, 1.6], [-0.36, 1.15], [-0.08, 0.9], [0.15, 0.3], [0.4, 0.1]], tr);
}
const _po = { armL: 0, armR: 0 };
// where the pitcher's throwing hand is (world), at video time v of stop i: the ball starts here and the arm blur follows it
export function pitcherHand(i, v, out) {
  const tr = trw(i, v - STOPS[i].rel);
  pitcherArms(i, tr, _po);
  const lean = lin([[-0.9, 0.0], [-0.55, -0.28], [-0.3, -0.34], [-(i > 0 ? 0.075 : 0.2), -0.1], [0.0, 0.62], [0.3, 0.9], [0.8, 0.9]], tr);
  const a = 1.45 * _po.armL;
  const ly = 1.40 - 0.64 * Math.cos(a), lz = 0.64 * Math.sin(a);
  const c = Math.cos(lean), s = Math.sin(lean);
  const y = ly * c - lz * s, z = ly * s + lz * c;
  out.x = -0.215 * PITCHER_SCALE; out.y = 0.26 + y * PITCHER_SCALE; out.z = MOUND_Z - 0.2 + z * PITCHER_SCALE;
  return out;
}

export function makePeople(scene) {
  const mat = patchPeople(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }), 'ppl2');
  const R = rng(4242);
  const N = SEATS.length;
  const crowd = makeCrowd(scene, N, mat, { castShadow: false });
  const P = SEATS.map((s, i) => {
    const p = { ...s, y0: s.y, g1: R(), g2: R(), g3: R(), ph: R() * 6.28, sc: 0.92 + R() * 0.14 };
    p.ox = Math.sin(s.th); p.oz = -Math.cos(s.th);
    p.dm = Math.hypot(s.x, 1.9 - 1.9, s.z - MOUND_Z);       // distance from the mound (ground plane)
    p.run0 = s.deck === 0 ? 0 : 0;
    // neighbour for holding on to each other: the next seat along
    crowd.color(i, TOPS[Math.floor(R() * TOPS.length)], PANTS[Math.floor(R() * PANTS.length)], SKIN[Math.floor(R() * SKIN.length)], HAIR[Math.floor(R() * HAIR.length)]);
    return p;
  });
  // the field: pitcher, second baseman, shortstop, centre fielder
  const FP = [
    { x: 0, z: MOUND_Z - 0.2, who: 'pitcher' }, { x: 7.5, z: -36.5, who: 'in' }, { x: -8.5, z: -35.0, who: 'in' }, { x: 3, z: -78, who: 'out' },
  ];
  const players = makeCrowd(scene, FP.length, mat, { castShadow: false });
  players.pos = [];
  FP.forEach((f, i) => players.color(i, f.who === 'pitcher' ? 0xe5e7eb : 0xe5e7eb, 0x6b7280, SKIN[i % SKIN.length], HAIR[i % HAIR.length]));

  function spectator(p, W, o) {
    const { i, v, tt } = W;
    const st = STOPS[i], hit = st.hit, rel = st.rel;
    o.x = p.x; o.z = p.z; o.y = p.y0; o.yaw = -p.th + Math.sin(v * 1.7 + p.ph) * 0.04; o.s = p.sc;
    o.walk = 0; o.stride = 0; o.sit = 0; o.pitch = 0; o.roll = 0; o.armL = 0; o.armR = 0; o.look = 0.05; o.visible = true;
    const g1 = p.g1, g2 = p.g2, g3 = p.g3, ph = p.ph;
    const cheer = (k) => { o.armL = (1.5 + 0.3 * Math.sin(v * 7 + ph)) * k; o.armR = (1.5 + 0.3 * Math.sin(v * 6.3 + ph * 2)) * k; o.y += Math.abs(Math.sin(v * (5.2 + 2 * g2) + ph)) * 0.14 * k; o.look = 0.45 * k; };
    // running up the aisles toward the concourse (they start already running: they saw the last pitch)
    const runUp = (run, k = 1) => {
      const speed = 3.4 + 2.0 * g2, cap = Math.max(0, capD[p.deck] - p.d - 0.4 * g3);
      const dist = Math.min(run * speed * 0.8, cap);
      o.yaw = -p.th + Math.PI + 0.3 * (g3 - 0.5);
      o.x = p.x + p.ox * dist * k; o.z = p.z + p.oz * dist * k; o.y = p.y0 + dist * k * slope[p.deck];
      const moving = dist < cap - 0.05;
      o.stride = moving ? 1.6 : 0; o.walk = v * 11 + ph; o.armL = 0.3; o.armR = 0.3;
      return { dist, moving };
    };
    if (i === 0) {
      const hitT = hit + 0.08 + 0.35 * g1;
      if (v < hitT) {                                            // on their feet, tense: phones up, hands on heads
        if (g2 < 0.34) { o.armR = 1.0; o.look = 0.05; } else if (g2 < 0.52) { o.armL = 1.5; o.armR = 1.5; o.pitch = 0.1; } else { o.armL = 0.1 * Math.sin(v * 3 + ph); o.armR = 0.3 * g3; }
      } else cheer(smooth(hitT, hitT + 0.2, v));
      return o;
    }
    if (i === 1) {
      const snap = hit + 0.03 + Math.max(0, p.r - 88) / 34 + 0.2 * g1;
      if (v < snap) {                                            // still cheering from the hit, then they watch the pitcher
        const w = smooth(st.t0 + 0.3, rel + 0.5, v);
        cheer(1 - 0.85 * w);
        return o;
      }
      const k = smooth(snap, snap + 0.2, v);                         // duck, hands over the head
      const peek = smooth(snap + 1.2, snap + 1.9, v);
      o.pitch = 0.8 * k * (1 - 0.3 * peek); o.sit = 0.55 * k; o.armL = (1.75 - 1.0 * peek * g3) * k; o.armR = (1.75 - 0.8 * peek) * k; o.look = -0.2 * k;
      return o;
    }
    if (i === 2) {
      const pass = hit + 0.15 + 0.45 * g1;
      if (v < pass) { const c = smooth(st.t0, st.t0 + 0.25, v); o.pitch = 0.3 * c; o.sit = 0.2 * c; o.armL = 1.55 * c; o.armR = 1.55 * c; o.look = 0.1; return o; }
      const run = v - pass, turn = smooth(0, 0.3, run);
      const speed = 3.0 + 2.2 * g2, cap = Math.max(0, capD[p.deck] - p.d - 0.6 * g3);
      const dist = Math.min(Math.max(0, run - 0.2) * speed, cap);
      o.yaw = lerp(-p.th, -p.th + Math.PI, turn) + 0.25 * (g3 - 0.5) * turn;
      o.x = p.x + p.ox * dist; o.z = p.z + p.oz * dist; o.y = p.y0 + dist * slope[p.deck];
      const moving = dist < cap - 0.05 && run > 0.2;
      o.stride = (moving ? 1.6 : 0) * turn; o.walk = v * 11 + ph; o.armL = 0.2; o.armR = 0.2;
      if (!moving && run > 0.2) { o.yaw = lerp(o.yaw, -p.th, smooth(0, 0.5, run - cap / speed - 0.2)); o.armL = 1.5; o.armR = 1.55; o.look = 0.45; }
      return o;
    }
    if (i === 3) {
      // still running from the meteor; then flat on the floor, hands over their heads, as the line of fire reaches the plate
      const td = hit - 0.3 + 0.35 * g1;
      const { moving } = runUp(Math.min(tt + 0.5, td - st.t0 + 0.5));
      const k = smooth(td, td + 0.3, v);
      if (k > 0) { o.stride = 0; o.sit = 0.95 * k; o.pitch = 0.9 * k; o.armL = 1.7 * k; o.armR = (g3 < 0.3 ? 1.0 : 1.7) * k; o.look = -0.1; o.yaw = lerp(o.yaw, -p.th, k); }
      void moving;
      return o;
    }
    if (i === 4) {
      // already running when the pitch begins (they saw the last one); then the shock wall throws them forward
      runUp(tt + 0.5);
      const B = blastR(v);
      const k = smooth(p.r - 6, p.r + 8, B);                          // how far the wall has gone over them
      const dist = Math.hypot(o.x - p.x, o.z - p.z);
      o.x += p.ox * 7 * k; o.z += p.oz * 7 * k;
      o.y += 2.2 * Math.sin(Math.PI * Math.min(k, 1) * 0.85);
      o.stride *= 1 - k; o.armL = lerp(0.3, 1.7, k); o.armR = lerp(0.3, 1.5, k);
      o.pitch = 1.35 * k; o.roll = 2.2 * k * (g3 - 0.5);
      void dist;
      if (B > p.r + 30) o.visible = false;                            // lost in the wall's dust
      return o;
    }
    if (i === 5) {
      // up and running again; the shock reaches them and the stands come down under them
      const run = runUp(tt + 0.4);
      const B = blast6R(v);
      const c = collapseAt(v, p.r, g1);                               // 0 standing .. 1 down (same curve as the stand's own sag)
      const fall = c * (p.deck === 1 ? 14 : 6);
      o.y -= fall * (p.deck === 1 ? 0.55 : 0.4);
      o.x -= p.ox * c * 6; o.z -= p.oz * c * 6;
      o.pitch = 1.1 * c; o.roll = 1.6 * c * (g3 - 0.5); o.stride *= 1 - c; o.armL = lerp(0.3, 1.7, c); o.armR = lerp(0.3, 1.5, c);
      void run;
      if (B > p.r + 3) o.visible = false;                             // gone into the dust
      return o;
    }
    if (i === 6) {
      const F = fireR(v); fireC(v, fc);
      const c = smooth(0, 0.3 + 0.3 * g1, tt);                        // down on the floor, heads covered; a few hold on to each other
      o.sit = 0.95 * c; o.pitch = 0.95 * c; o.armL = 1.7 * c; o.armR = (g3 < 0.3 ? 1.0 : 1.7) * c; o.look = -0.1;
      if (F > 0 && Math.hypot(p.x - fc.x, p.z - fc.z) < F * 0.92) o.visible = false;   // the fireball reaches them
      return o;
    }
    // 99% of light: frozen, staring at the mound, holding on to each other; then the snap: the stands come down under them
    {
      const c = smooth(0.1, 0.5 + 0.5 * g1, tt);
      o.armL = (g1 < 0.4 ? 0.95 : 0.1) * c; o.armR = (g1 < 0.4 ? 0.95 : g2 < 0.3 ? 1.2 : 0.1) * c; o.look = 0.12; o.pitch = -0.05 * c;
      const k = collapse8At(v, p.r, g1);
      if (k > 0) {
        o.y -= k * (p.deck === 1 ? 14 : 6) * (p.deck === 1 ? 0.55 : 0.4);
        o.x -= p.ox * k * 6; o.z -= p.oz * k * 6;
        o.pitch = lerp(o.pitch, 1.1, k); o.roll = 1.6 * k * (g3 - 0.5); o.armL = lerp(o.armL, 1.7, k); o.armR = lerp(o.armR, 1.5, k);
      }
      return o;
    }
  }

  // the pitcher and fielders
  function field(k, f, W, o) {
    const { i, v } = W;
    const st = STOPS[i], tr = trw(i, v - st.rel);
    o.x = f.x; o.z = f.z; o.y = f.who === 'pitcher' ? 0.26 : 0; o.yaw = f.who === 'pitcher' ? 0 : Math.atan2(-f.x, -f.z) + Math.PI; o.s = 1; o.walk = 0; o.stride = 0; o.sit = 0; o.pitch = 0; o.roll = 0; o.armL = 0; o.armR = 0; o.look = 0; o.visible = true;
    if (f.who === 'pitcher') {
      o.s = PITCHER_SCALE;
      // wind-up (hands together over the head, rock back), the leg lifts and the arm cocks, the whip, the release, the follow-through.
      // From 1,000 mph up the whip is shorter and harder (the arm is a blur).
      const vio = i > 0 ? 1 : 0;
      const w0 = vio ? 0.075 : 0.2;
      pitcherArms(i, tr, o);
      o.pitch = lin([[-0.9, 0.0], [-0.55, -0.28], [-0.3, -0.34], [-w0, -0.1], [0.0, 0.62], [0.3, 0.9], [0.8, 0.9]], tr);
      o.stride = lin([[-0.9, 0], [-0.52, 0], [-0.36, 1.5], [-0.05, 1.7], [0.25, 0.3], [0.5, 0]], tr); o.walk = -1.57;
      o.look = 0.1;
      o.y += Math.max(0, lin([[-0.6, 0], [-0.34, 0.18], [-0.05, 0.1], [0.1, 0]], tr)) * 0.0;
      if (i === 1) { const kk = smooth(0.3, 1.1, tr); o.sit = 0.5 * kk; o.pitch = lerp(o.pitch, 0.5, kk); o.armL = lerp(o.armL, 1.7, kk); o.armR = lerp(o.armR, 1.7, kk); }
      if (i === 2) {                                                   // knocked down by his own throw: thrown onto his back
        const kk = smooth(-0.02, 0.5, tr);
        o.pitch = lerp(o.pitch, -1.45, kk); o.z -= 0.9 * kk; o.armL = lerp(o.armL, 1.7, kk); o.armR = lerp(o.armR, 1.2, kk); o.stride = lerp(o.stride, 0, kk);
        o.y += 0.5 * Math.sin(Math.PI * Math.min(kk, 1));
      }
      if (i >= 3 && i < 7 && tr > 0.1) o.visible = false;              // gone in the flash at his hand
      if (i === 7 && flashR(v) > 1.1) o.visible = false;               // the front eats him
      return o;
    }
    // fielders: crouched, ready; then each pitch's reaction (they duck, run, drop)
    o.sit = 0.25; o.pitch = 0.35; o.armL = 0.3; o.armR = 0.3;
    if (i === 1 && v > st.hit) { o.sit = 0.6; o.pitch = 0.8; o.armL = 1.7; o.armR = 1.7; }
    if (i === 2) { const s = smooth(st.hit + 0.2, st.hit + 0.5, v); o.yaw += Math.PI * s; o.stride = 1.6 * s; o.walk = v * 11 + k; o.z += -6 * Math.max(0, v - st.hit - 0.4); o.sit *= 1 - s; o.pitch *= 1 - s; }
    if (i === 3) { const s = smooth(st.hit - 0.3, st.hit, v); o.sit = lerp(o.sit, 0.9, s); o.pitch = lerp(o.pitch, 0.9, s); o.armL = lerp(0.3, 1.7, s); o.armR = lerp(0.3, 1.7, s); }
    if (i === 4) { const B = blastR(v), d = Math.hypot(f.x, f.z); if (B > d - 4) o.visible = false; }
    if (i === 5) { const B = blast6R(v), d = Math.hypot(f.x, f.z); o.sit = 0.5; o.pitch = 0.6; if (B > d - 4) o.visible = false; }
    if (i === 6) { o.sit = 0.9; o.pitch = 0.9; o.armL = 1.7; o.armR = 1.7; const F = fireR(v); fireC(v, fc); if (F > 0 && Math.hypot(f.x - fc.x, f.z - fc.z) < F * 0.9) o.visible = false; }
    if (i === 7) { o.sit = 0; o.pitch = 0; o.armL = 0.1; o.armR = 0.1; o.look = 0.4; const F = flashR(v); if (F > 0 && Math.hypot(f.x, f.z - MOUND_Z) < F * 0.96) o.visible = false; }
    return o;
  }

  const W = { i: 0, v: 0, tt: 0 };
  return {
    crowd, players, mat,
    frame(v) {
      W.v = v; W.i = stopAt(v); W.tt = v - STOPS[W.i].t0;
      for (let k = 0; k < N; k++) crowd.pose(k, spectator(P[k], W, out));
      crowd.commit();
      players.pos = FP.map((f) => ({ x: f.x, z: f.z, visible: true }));
      for (let k = 0; k < FP.length; k++) { players.pose(k, field(k, FP[k], W, out)); players.pos[k].x = out.x; players.pos[k].z = out.z; players.pos[k].visible = out.visible; }
      players.commit();
    },
    // phone flashes in the stands while they are filming / cheering (stops 1 and 2)
    sparkles(glows, v) {
      const i = stopAt(v);
      if (i > 1 || v > S.p1k.rel + 1.5) return;
      const fb = Math.floor(v * 9);
      for (let k = 0; k < N; k += 9) {
        const p = P[k];
        const x = Math.sin(fb * 12.9898 + k * 78.233) * 43758.5453; const r = x - Math.floor(x);
        if (r < 0.1) glows.add(p.x, p.y0 + 1.5, p.z, 0.9, 5, 5, 5.5);
      }
    },
    P,
  };
}
