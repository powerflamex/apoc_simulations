// The people near you (rows 31-38 either side of the aisle you film from), the players on the pitch, and the people who come up
// the aisle past you when the water reaches the lower rows (0:23.4). Planned up front: nobody walks through anybody.
// Reactions, a new one every ~3 s, each person a little off the beat: film and point at the Moon (a scream); the first jolt:
// stagger, grab the seat in front, drinks fly; point down-left at the sea pouring in; the mast: duck, then point; the crack:
// phones up; hands on heads as it splits; the big quake: down, arms over heads, then phone torches; flinch at the screen;
// make way for the climbers; shade their eyes in its light; the roof: flinch and point; the mast over you: duck hard; the flash:
// arm over the eyes; then backs to it, crouched, faces to you, lit by the fire. Nobody is ever shown hurt.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { CAM0, CAM_ROW, AISLE, rowY, nearRowZ, NEAR, RUN, RISE, FAR } from './layout.js';
import { rng, clamp, smooth, wobble, lerp } from './util.js';
import { B } from './timeline.js';
import { frontAt } from './water.js';

const SHIRTS = [0x1d4f9a, 0x1d4f9a, 0xe8e2d6, 0xd05030, 0xffffff, 0x2a5ab0, 0x1d2230, 0xf0c060, 0x60a0d0, 0x2a8a5a, 0x24384a, 0xb8b0a0, 0x7a2a2a, 0x1d4f9a];
const PANTS = [0x23252b, 0x2c3340, 0x4a6a9a, 0x8a7a66, 0x1a1a1a, 0x3a4a6a];
export const PEOPLE = [];

// the aisle's step height at z (each row's back half is a half step up)
const aisleY = (z) => {
  const k = Math.floor((z - NEAR.z1) / RUN) + 1;
  if (k < 1) return 0;
  const f = (z - NEAR.z1) / RUN - (k - 1);
  return rowY(Math.min(k, 42)) + (f > 0.5 ? RISE / 2 : 0);
};

{
  const R = rng(9090);
  const add = (p) => { p.i = PEOPLE.length; PEOPLE.push(p); return p; };
  // ---- the rows below you, both sides of the aisle (packed, standing) ----
  for (let k = CAM_ROW - 8; k <= CAM_ROW - 1; k++) {
    for (let x = AISLE.x1 + 0.27; x < 9.5; x += 0.5) for (const sd of [-1, 1]) {
      const xx = sd > 0 ? x : -(x + 0.0);
      if (R() < 0.08) continue;
      if ((k === CAM_ROW - 1 && x < 3.2) || (k === CAM_ROW - 2 && x < 1.3)) continue;          // (nobody's arm right across the lens)
      const act = R() < 0.5 ? 'phone' : R() < 0.5 ? 'point' : R() < 0.5 ? 'head' : 'look';
      add({ kind: 'fan', row: k, x: xx + (R() - 0.5) * 0.08, z: nearRowZ(k) + 0.05 + (R() - 0.5) * 0.1, act, s: R() < 0.06 ? 0.7 : 0.93 + R() * 0.14 });
    }
  }
  // ---- the players (on the far half of the pitch, the play on the right) and the referee ----
  const PL = [[-6, -78], [2, -88], [8, -72], [12, -96], [16, -82], [22, -90], [26, -76], [30, -98], [34, -84], [-2, -97], [19, -101], [6, -62], [38, -92]];
  PL.forEach(([x, z], i) => add({ kind: 'player', x, z, team: i % 2, ref: i === 5, s: 1.0 + (R() - 0.5) * 0.08 }));
  // ---- the climbers: up the aisle's left half from row 26 to row 38, then away along row 38 to the left ----
  for (let j = 0; j < 5; j++) add({ kind: 'climb', j, t0: B.climb + j * 0.45 + R() * 0.15, x: -0.28 + (R() - 0.5) * 0.08, s: 0.9 + R() * 0.15, sp: 1.6 + R() * 0.25 });
  PEOPLE.forEach((p) => {
    p.shirt = p.kind === 'player' ? (p.ref ? 0x111111 : p.team ? 0xf2f2f2 : 0xc01818) : SHIRTS[Math.floor(R() * SHIRTS.length)];
    p.pants = p.kind === 'player' ? (p.ref ? 0x111111 : p.team ? 0x222244 : 0xf2f2f2) : PANTS[Math.floor(R() * PANTS.length)];
    p.skin = SKIN[Math.floor(R() * SKIN.length)];
    p.hair = HAIR[Math.floor(R() * HAIR.length)];
    p.sleeves = p.kind === 'player' ? false : R() < 0.35;
    p.ph = R(); p.side = R() < 0.5 ? -1 : 1; p.cover = R() < 0.6; p.down = R(); p.torch = R() < 0.45; p.turn = R() < 0.5;
  });
  // the players' run to the far stand's front wall: each heads for the wall ahead of the water (straight there if it gets there
  // in time, else on a slant to the right), climbs over the ad boards into the front rows and is gone
  for (const p of PEOPLE) {
    if (p.kind !== 'player') continue;
    const t0 = B.quake1 + 0.9 + p.ph * 0.5, sp = 7.0 + p.ph * 1.2;
    let tx = p.x;
    for (let k = 0; k < 12; k++) {
      const tz = FAR.z1 + 1.3, L = Math.hypot(tx - p.x, tz - p.z), arrive = t0 + L / sp + 0.6;
      let ok = true;
      for (let v = t0; v <= arrive; v += 0.1) { const f = Math.min(1, (v - t0) * sp / L); const x = p.x + (tx - p.x) * f; if (frontAt(v) > x - 4) { ok = false; break; } }
      if (ok) break;
      tx += 6;
    }
    p.run = { t0, sp, tx, tz: FAR.z1 + 1.3 };
  }
}

function playerPos(p, v) {
  const r = p.run;
  if (v < r.t0) return { x: p.x + wobble(v * 0.6, p.ph * 9) * 1.5, z: p.z + wobble(v * 0.5, p.ph * 7) * 1.2, moving: v < B.quake1, dir: [0.7, -0.3], sp: 2.0, d: v * 2.5 };
  const L = Math.hypot(r.tx - p.x, r.tz - p.z), d = Math.min(L, (v - r.t0) * r.sp);
  return { x: p.x + (r.tx - p.x) * d / L, z: p.z + (r.tz - p.z) * d / L, moving: d < L, dir: [(r.tx - p.x) / L, (r.tz - p.z) / L], sp: r.sp, d, arrive: r.t0 + L / r.sp };
}
function climbPos(p, v) {
  const u = v - p.t0;
  if (u < 0) return null;
  const z0 = nearRowZ(30), z1 = nearRowZ(CAM_ROW - 1) - 0.1;
  const d = u * p.sp;
  const run = z1 - z0;
  if (d < run) return { x: p.x, z: z0 + d, y: aisleY(z0 + d), dir: [0, 1], moving: true, d };
  const d2 = d - run;                                           // then left along the row in front of you
  if (d2 > 4) return null;
  return { x: p.x - 0.6 - d2, z: z1, y: rowY(CAM_ROW - 1), dir: [-1, 0], moving: true, d };
}

export function makePeople(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crowd = makeCrowd(scene, PEOPLE.length, mat, { castShadow: true });
  for (const p of PEOPLE) crowd.color(p.i, p.shirt, p.pants, p.skin, p.hair, p.sleeves);
  const hand = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const api = {
    crowd, torches: [], cups: [],
    frame(v, s) {
      const sh = (s.hz && s.hz.quake) || 0;
      api.torches.length = 0;
      for (const p of PEOPLE) {
        const o = p.ph * 0.4;
        const ph = (t0, len = 0.5) => smooth(t0 + o, t0 + o + len, v);
        let yaw = Math.PI + wobble(v * 0.35, p.ph * 10) * 0.08, walk = 0, stride = 0, armL = 0, armR = 0, look = 0.8, pitch = 0, roll = 0, sit = 0, dx = 0, dz = 0;
        let x = p.x, z = p.z, y = 0, visible = true;
        if (p.kind === 'player') {
          const a = playerPos(p, v);
          x = a.x; z = a.z; y = 0;
          yaw = Math.atan2(a.dir[0], a.dir[1]);
          walk = a.d * 2.2 + p.ph * 10; stride = a.moving ? (v < B.quake1 ? 1.0 : 1.6) : 0;
          armL = a.moving ? 0.5 + 0.35 * Math.sin(walk) : 0.1; armR = a.moving ? 0.5 - 0.35 * Math.sin(walk) : 0.1; look = 0.1;
          // the jolt throws them down; they get up and run
          const fall = smooth(B.quake1 + 0.05, B.quake1 + 0.35, v) * (1 - smooth(B.quake1 + 0.5 + o, B.quake1 + 0.9 + o, v));
          sit = fall; pitch = 0.5 * fall; stride *= 1 - fall;
          if (v > B.quake1 && v < p.run.t0) { yaw = lerp(yaw, -0.6 + Math.PI, 0.6); look = 0.6; }
          // over the wall into the front rows: up, then gone
          if (a.arrive && v > a.arrive) { const c = smooth(a.arrive, a.arrive + 0.5, v); y = 1.1 * c; z -= 0.8 * c; stride = 1.0; if (v > a.arrive + 0.6) visible = false; }
          if (v > 6.0 && frontAt(v) > x - 1.5) visible = false;
          crowd.pose(p.i, { x, y, z, yaw, s: p.s, walk, stride, sit, pitch, roll, armL, armR, look, visible });
          continue;
        }
        if (p.kind === 'climb') {
          const a = climbPos(p, v);
          if (!a) { crowd.pose(p.i, { x: 0, y: -50, z: 0, visible: false }); continue; }
          yaw = Math.atan2(a.dir[0], a.dir[1]);
          walk = a.d * 3.0 + p.ph * 10; stride = 1.1; pitch = 0.18; look = 0.1;
          armL = 0.35 + 0.3 * Math.sin(walk); armR = x < 0 ? 0.9 : 0.3;            // (a hand on the rail)
          crowd.pose(p.i, { x: a.x, y: a.y, z: a.z, yaw, s: p.s, walk, stride, pitch, armL, armR, look });
          continue;
        }
        // ---- the fans below you ----
        y = rowY(p.row);
        if (p.act === 'point') { armL = 1.15 + 0.06 * Math.sin(v * 3 + p.ph * 9); armR = 0.1; }
        else if (p.act === 'phone') { armR = 1.35; armL = 0.2; }
        else if (p.act === 'head') { armL = 1.5; armR = 1.5; pitch = -0.05; }
        else { armR = 0.15; }
        // 0:03 the jolt: stagger, grab the seat in front
        { const k = ph(B.quake1, 0.15) * (1 - ph(B.sea + 0.4, 0.4));
          const st = Math.exp(-Math.max(0, v - B.quake1 - o) / 0.8) * k;
          roll += 0.16 * st * Math.sin(v * 13 + p.ph * 20); dx += 0.12 * st * Math.sin(v * 9 + p.ph * 13);
          pitch = lerp(pitch, 0.35, k); armL = lerp(armL, 0.75, k); armR = lerp(armR, p.act === 'phone' ? 1.2 : 0.7, k); look = lerp(look, 0.2, k); sit = lerp(sit, 0.2 * p.down, k); }
        // 0:04.8 the sea: turned to the left, pointing down at it
        { const k = ph(B.sea + 0.4, 0.5) * (1 - ph(B.mast1, 0.25));
          yaw += k * (-0.35 - 0.15 * p.ph); look = lerp(look, -0.2, k); pitch = lerp(pitch, 0.1, k);
          armL = lerp(armL, p.act === 'phone' ? 0.2 : 1.1, k); armR = lerp(armR, p.act === 'phone' ? 1.3 : 0.15, k); }
        // 0:09 the mast comes down: duck, arms over heads, then point at it
        { const k = ph(B.mast1, 0.2) * (1 - ph(B.mast1 + 1.4, 0.4));
          sit = Math.max(sit, lerp(0, 0.35 + 0.3 * p.down, k)); pitch = lerp(pitch, 0.4, k); armL = lerp(armL, 1.5, k); armR = lerp(armR, p.cover ? 1.5 : 0.6, k); look = lerp(look, -0.3, k);
          const k2 = ph(B.mast1 + 1.4, 0.4) * (1 - ph(B.crack, 0.3));
          yaw += k2 * -0.2; armL = lerp(armL, p.act === 'phone' ? 0.2 : 1.2, k2); armR = lerp(armR, p.act === 'phone' ? 1.35 : 0.15, k2); look = lerp(look, 0.5, k2); }
        // 0:12 the crack: everyone films it
        { const k = ph(B.crack + 0.2, 0.5) * (1 - ph(B.split, 0.3));
          look = lerp(look, 0.9, k); armR = lerp(armR, p.down > 0.3 ? 1.4 : 0.2, k); armL = lerp(armL, p.down > 0.3 ? 0.2 : 1.3, k); pitch = lerp(pitch, -0.08, k); }
        // 0:15 it splits: hands on heads
        { const k = ph(B.split + 0.2, 0.4) * (1 - ph(B.quake3, 0.2));
          armL = lerp(armL, p.turn ? 1.5 : 0.2, k); armR = lerp(armR, p.turn ? 1.5 : 1.35, k); look = lerp(look, 0.85, k); yaw += k * (p.turn ? 0.25 * p.side : 0); }
        // 0:18 the big quake: down, arms over heads; then up, torches on
        { const k = ph(B.quake3, 0.15) * (1 - ph(B.quake3 + 2.0, 0.4));
          const st = Math.exp(-Math.max(0, v - B.quake3 - o) / 1.0) * k;
          roll += 0.22 * st * Math.sin(v * 12 + p.ph * 20); dx += 0.16 * st * Math.sin(v * 9 + p.ph * 7);
          sit = Math.max(sit, lerp(0, 0.55 + 0.3 * p.down, k)); pitch = lerp(pitch, 0.45, k); armL = lerp(armL, 1.5, k); armR = lerp(armR, p.cover ? 1.5 : 0.7, k); look = lerp(look, -0.45, k);
          const k2 = ph(B.quake3 + 2.0, 0.4) * (1 - ph(B.day, 0.4));
          look = lerp(look, 0.6, k2); armR = lerp(armR, 1.3, k2); armL = lerp(armL, 0.25, k2); }
        // 0:20.5 the screen falls: flinch, turned away a little
        { const k = ph(B.screenFall + 0.15, 0.2) * (1 - ph(B.screenFall + 1.4, 0.4));
          yaw += k * 0.3 * p.side; armL = lerp(armL, 1.4, k); pitch = lerp(pitch, 0.25, k); }
        // 0:23.4 the climbers: the ones by the aisle turn to them, lean away
        if (Math.abs(p.x) < 1.6) { const k = ph(B.climb, 0.4) * (1 - ph(B.climb + 5.5, 0.5)); yaw += k * (p.x < 0 ? 0.9 : -0.9); dx += k * Math.sign(p.x) * 0.1; look = lerp(look, 0.1, k); }
        // 0:24 day: staring, an arm shading the eyes
        { const k = ph(B.day + 0.5, 0.8) * (1 - ph(B.roof, 0.3));
          look = lerp(look, 0.75, k); armL = lerp(armL, p.cover ? 1.25 : 0.15, k); armR = lerp(armR, p.act === 'phone' ? 1.35 : 0.2, k); pitch = lerp(pitch, -0.05, k); }
        // 0:30 the roof: flinch, then point
        { const k = ph(B.roof + 0.1, 0.2) * (1 - ph(B.roof + 1.3, 0.4));
          pitch = lerp(pitch, 0.35, k); armL = lerp(armL, 1.4, k); armR = lerp(armR, 1.0, k); sit = Math.max(sit, 0.25 * k);
          const k2 = ph(B.roof + 1.3, 0.4) * (1 - ph(B.mast2 - 0.6, 0.3));
          armL = lerp(armL, 1.15, k2); look = lerp(look, 0.4, k2); }
        // 0:36 the mast over you: duck hard
        { const k = ph(B.mast2 - 0.6, 0.2) * (1 - ph(B.contact - 0.5, 0.4));
          sit = Math.max(sit, lerp(0, 0.7 + 0.25 * p.down, k)); pitch = lerp(pitch, 0.55, k); armL = lerp(armL, 1.55, k); armR = lerp(armR, 1.55, k); look = lerp(look, -0.5, k); }
        // 0:39 the flash: an arm over the eyes; then they turn their backs to it and crouch, faces toward you
        { const k = ph(B.contact - 0.1, 0.2) * (1 - ph(B.contact + 1.6, 0.3));
          armL = lerp(armL, 1.3, k); armR = lerp(armR, 0.4, k); pitch = lerp(pitch, 0.15, k); sit = lerp(sit, 0.2, k);
          const k2 = ph(B.contact + 1.6, 0.6);
          yaw = lerp(yaw, wobble(p.ph * 5, 3) * 0.25, k2); sit = Math.max(sit * (1 - k2), lerp(0, 0.6 + 0.3 * p.down, k2)); pitch = lerp(pitch, 0.4, k2);
          armL = lerp(armL, 1.5, k2); armR = lerp(armR, p.cover ? 1.5 : 0.5, k2); look = lerp(look, -0.1, k2); }
        if (sh > 0) { roll += sh * 0.05 * Math.sin(v * 14 + p.ph * 30); dx += sh * 0.05 * Math.sin(v * 17 + p.ph * 50); }
        const gx = x + dx, gz = z + dz;
        crowd.pose(p.i, { x: gx, y, z: gz, yaw, s: p.s, walk, stride, sit: clamp(sit, 0, 1), pitch, roll, armL, armR, look, visible });
        // phone screens (and, after the power fails, torches) on raised phone hands
        if (armR > 1.0 && p.act !== 'head') {
          const al = armR * 1.45;
          hand.set(0.215 * p.s, (1.38 - 0.6 * Math.cos(al)) * p.s - 0.42 * clamp(sit, 0, 1), 0.6 * Math.sin(al) * p.s).applyAxisAngle(Y, yaw);
          api.torches.push([gx + hand.x, y + hand.y, gz + hand.z, p.torch && v > B.quake3 + 2.2 ? 1 : 0]);
        }
      }
      crowd.commit();
    },
  };
  return api;
}
