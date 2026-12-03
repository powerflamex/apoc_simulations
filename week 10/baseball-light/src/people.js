// The people: 5,600 spectators in the bowl, a pitcher and a few fielders. Everyone is a pure function of video time.
// The crowd reacts to every pitch in its own way, and is already reacting to the last one when the next begins:
//   100 mph: on their feet, phones up; the hit: arms up, jumping
//   1,000 mph: still cheering, then everyone ducks, hands over their heads, at the crack
//   10,000 mph: hands over their ears, then up and running for the aisles when the streak passes
//   1,000,000 mph: already running; the shock wall throws them forward; they vanish into its dust
//   100,000,000 mph: down on the floor, heads covered; gone as the fireball reaches them
//   99% of light: frozen, staring at the mound, holding each other; gone as the flash front passes
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { patchPeople } from './fxfield.js';
import { rng, smooth, clamp, lerp } from './util.js';
import { SEATS, LOWER, UPPER, MOUND_Z, fenceR } from './layout.js';
import { STOPS, S, stopAt } from './timeline.js';
import { blastR, fireR, flashR } from './events.js';

const TOPS = [0x1d4ed8, 0x1d4ed8, 0x2563eb, 0xffffff, 0xffffff, 0xe5e7eb, 0xdc2626, 0xef4444, 0xf97316, 0xfacc15, 0x16a34a, 0x111827, 0x6b7280, 0x0ea5e9, 0xa855f7, 0xf472b6];
const PANTS = [0x1f2937, 0x374151, 0x1e3a8a, 0x6b7280, 0x111827, 0x78716c, 0x92400e];

const out = { x: 0, y: 0, z: 0, yaw: 0, s: 1, walk: 0, stride: 0, sit: 0, pitch: 0, roll: 0, armL: 0, armR: 0, look: 0, visible: true };
const slope = [LOWER.rise / LOWER.run, UPPER.rise / UPPER.run];
const capD = [20.4, 37.6];                       // the back of each deck (where the concourse is)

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
    o.x = p.x; o.z = p.z; o.y = p.y0; o.yaw = -p.th + Math.sin(v * 1.7 + p.ph) * 0.04; o.s = p.sc;
    o.walk = 0; o.stride = 0; o.sit = 0; o.pitch = 0; o.roll = 0; o.armL = 0; o.armR = 0; o.look = 0.05; o.visible = true;
    const g1 = p.g1, g2 = p.g2, g3 = p.g3, ph = p.ph;
    const cheer = (k) => { o.armL = (1.5 + 0.3 * Math.sin(v * 7 + ph)) * k; o.armR = (1.5 + 0.3 * Math.sin(v * 6.3 + ph * 2)) * k; o.y += Math.abs(Math.sin(v * (5.2 + 2 * g2) + ph)) * 0.14 * k; o.look = 0.45 * k; };
    if (i === 0) {
      const hitT = S.p100.hit + 0.08 + 0.35 * g1;
      if (v < hitT) {                                            // on their feet, tense: phones up, hands on heads
        if (g2 < 0.34) { o.armR = 1.0; o.look = 0.05; } else if (g2 < 0.52) { o.armL = 1.5; o.armR = 1.5; o.pitch = 0.1; } else { o.armL = 0.1 * Math.sin(v * 3 + ph); o.armR = 0.3 * g3; }
      } else cheer(smooth(hitT, hitT + 0.2, v));
      return o;
    }
    if (i === 1) {
      const snap = S.p1k.hit + 0.03 + Math.max(0, p.r - 88) / 34 + 0.2 * g1;
      if (v < snap) { cheer(1 - 0.35 * smooth(S.p1k.t0 + 0.5, snap, v)); return o; }
      const k = smooth(snap, snap + 0.2, v);                         // duck, hands over the head
      const peek = smooth(snap + 1.8, snap + 2.6, v);
      o.pitch = 0.8 * k * (1 - 0.3 * peek); o.sit = 0.55 * k; o.armL = (1.75 - 1.0 * peek * g3) * k; o.armR = (1.75 - 0.8 * peek) * k; o.look = -0.2 * k;
      return o;
    }
    if (i === 2) {
      const pass = S.p10k.hit + 0.15 + 0.45 * g1;
      if (v < pass) { const c = smooth(S.p10k.t0, S.p10k.t0 + 0.25, v); o.pitch = 0.3 * c; o.sit = 0.2 * c; o.armL = 1.55 * c; o.armR = 1.55 * c; o.look = 0.1; return o; }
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
      // already running when the pitch begins (they saw the last one); then the shock wall throws them forward
      const run = tt + 1.5;
      const speed = 3.4 + 2.0 * g2, cap = Math.max(0, capD[p.deck] - p.d - 0.4 * g3);
      let dist = Math.min(run * speed * 0.8, cap);
      const B = blastR(v);
      const k = smooth(p.r - 6, p.r + 8, B);                          // how far the wall has gone over them
      o.yaw = -p.th + Math.PI + 0.3 * (g3 - 0.5);
      o.x = p.x + p.ox * (dist + 7 * k); o.z = p.z + p.oz * (dist + 7 * k);
      o.y = p.y0 + dist * slope[p.deck] + 2.2 * Math.sin(Math.PI * Math.min(k, 1) * 0.85);
      const moving = dist < cap - 0.05;
      o.stride = (moving ? 1.6 : 0) * (1 - k); o.walk = v * 11 + ph; o.armL = lerp(0.3, 1.7, k); o.armR = lerp(0.3, 1.5, k);
      o.pitch = 1.35 * k; o.roll = 2.2 * k * (g3 - 0.5);
      if (B > p.r + 12) o.visible = false;                            // lost in the wall's dust
      return o;
    }
    if (i === 4) {
      const F = fireR(v);
      const c = smooth(0, 0.3 + 0.3 * g1, tt);                        // down on the floor, heads covered; a few hold on to each other
      o.sit = 0.95 * c; o.pitch = 0.95 * c; o.armL = 1.7 * c; o.armR = (g3 < 0.3 ? 1.0 : 1.7) * c; o.look = -0.1;
      if (F > 0 && p.dm < F * 0.92) o.visible = false;                // the fireball reaches them
      return o;
    }
    // 99% of light: frozen, staring at the mound, holding on to each other
    {
      const c = smooth(0.1, 0.5 + 0.5 * g1, tt);
      o.armL = (g1 < 0.4 ? 0.95 : 0.1) * c; o.armR = (g1 < 0.4 ? 0.95 : g2 < 0.3 ? 1.2 : 0.1) * c; o.look = 0.12; o.pitch = -0.05 * c;
      const F = flashR(v);
      if (F > 0 && p.dm < F * 0.96) o.visible = false;
      return o;
    }
  }

  // the pitcher and fielders
  function field(k, f, W, o) {
    const { i, v } = W;
    const st = STOPS[i], tr = v - st.rel;
    o.x = f.x; o.z = f.z; o.y = f.who === 'pitcher' ? 0.26 : 0; o.yaw = f.who === 'pitcher' ? 0 : Math.atan2(-f.x, -f.z) + Math.PI; o.s = 1; o.walk = 0; o.stride = 0; o.sit = 0; o.pitch = 0; o.roll = 0; o.armL = 0; o.armR = 0; o.look = 0; o.visible = true;
    if (f.who === 'pitcher') {
      // wind-up (hands together), the arm cocked back, the throw, the follow-through
      const wind = smooth(-0.9, -0.35, tr) * (1 - smooth(-0.35, -0.1, tr));
      const back = smooth(-0.35, -0.08, tr) * (1 - smooth(-0.05, 0.12, tr));
      const thr = smooth(-0.04, 0.2, tr);
      o.armL = 1.1 * wind + 0.5 * thr; o.armR = 1.1 * wind - 1.2 * back + 2.1 * thr - 1.3 * smooth(0.25, 0.9, tr);
      o.pitch = 0.1 * wind - 0.2 * back + 0.6 * thr; o.stride = 0.5 * smooth(-0.3, 0.0, tr) * (1 - smooth(0.1, 0.3, tr)); o.walk = 1.2;
      o.look = 0.0;
      if (i === 1 && v > S.p1k.hit + 0.15) { const k = smooth(S.p1k.hit + 0.15, S.p1k.hit + 0.4, v); o.sit = 0.5 * k; o.pitch = 0.5 * k; o.armL = 1.7 * k; o.armR = 1.7 * k; }
      if ((i === 3 && v > S.p1m.hit - 0.01) || (i === 4 && v > S.p100m.rel + 0.04) || (i === 5 && v > S.c99.rel + 0.55)) o.visible = false;
      if (i === 5 && v > S.c99.rel + 0.55) o.visible = false;
      return o;
    }
    // fielders: crouched, ready; then each pitch's reaction (they duck, run, drop)
    o.sit = 0.25; o.pitch = 0.35; o.armL = 0.3; o.armR = 0.3;
    if (i === 1 && v > S.p1k.hit) { o.sit = 0.6; o.pitch = 0.8; o.armL = 1.7; o.armR = 1.7; }
    if (i === 2) { const s = smooth(S.p10k.hit + 0.2, S.p10k.hit + 0.5, v); o.yaw += Math.PI * s; o.stride = 1.6 * s; o.walk = v * 11 + k; o.z += (f.z < -50 ? -1 : -1) * 6 * Math.max(0, v - S.p10k.hit - 0.4); o.sit *= 1 - s; o.pitch *= 1 - s; }
    if (i === 3) { const B = blastR(v), d = Math.hypot(f.x, f.z); if (B > d - 4) { o.visible = false; } }
    if (i === 4) { o.sit = 0.9; o.pitch = 0.9; o.armL = 1.7; o.armR = 1.7; const F = fireR(v); if (F > 0 && Math.hypot(f.x, f.z - MOUND_Z) < F * 0.9) o.visible = false; }
    if (i === 5) { o.sit = 0; o.pitch = 0; o.armL = 0.1; o.armR = 0.1; o.look = 0.4; const F = flashR(v); if (F > 0 && Math.hypot(f.x, f.z - MOUND_Z) < F * 0.96) o.visible = false; }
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
      if (i > 1 || v > S.p1k.hit - 0.1) return;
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
