// The things that happen once: the glass lobby fronts bursting in (far to near; the last is the numbered tower's, facing
// you), the power dying (blue-white flashes running down the avenue toward you), a ring of white water as each roof goes
// under, spray thrown up the walls once there are waves, the waves breaking over the bridge's road, spray coming up over
// your own rail, and at the end the sea slopping over the kerb and the ship's bow wave rolling over it.
// All spray is white puffs (smoke.js) and all light is glows; both are filled every frame from video time.
import { AV, NUM, BRIDGE, YOU, RAIL_Z, BLD, byTag } from './layout.js';
import { V_LOBBY, V_BUSHIT, V_POWER, POWER_RUN, V_BRIDGE, V_SPILL, V_SURGE, T_HIT, Y_T, KERB, FH, vAtLevel, boreZ } from './timeline.js';
import { rng, smooth, clamp, lerp } from './util.js';

const R0 = rng(31337);
// glass fronts: [time, x, z, along (0 = a wall along z, facing the avenue; 1 = a wall along x, facing you), length, size]
const BURSTS = [];
{
  const side = (t, tag, big = 1) => { const b = byTag(tag); BURSTS.push({ t, x: Math.sign(b.x) * AV, z: b.z, ax: 0, len: Math.min(b.d, 30), big, inx: Math.sign(b.x) }); };
  side(V_LOBBY[0], 'TL', 2.6); side(V_LOBBY[0] + 0.12, 'R4', 2.6);
  side(V_LOBBY[1], 'R3', 2.3); side(V_LOBBY[1] + 0.15, 'A8', 2.3);
  side(V_LOBBY[2], 'R2', 2.2); side(V_LOBBY[2] + 0.12, 'A5', 2.2);
  side(V_LOBBY[3], 'R1', 2.2); side(V_LOBBY[3] + 0.1, 'A13', 2.2);
  BURSTS.push({ t: V_LOBBY[4], x: (NUM.x0 + NUM.x1) / 2, z: NUM.z1, ax: 1, len: NUM.x1 - NUM.x0 - 3, big: 1.8, inx: 0 });
}
// the two tall jets: along a wall from (x0, z0) to (x1, z1), drifting out (ox, oz) from it, `tall` metres high
const RN3 = BLD.find((b) => b.x > 0 && b.z === -165);               // the nearest block on the right that is in the frame
export const JETS = [
  { t: V_BUSHIT, x0: AV - 0.6, z0: RN3.z - RN3.d / 2, x1: AV - 0.6, z1: RN3.z + RN3.d / 2 - 6, ox: -1, oz: 0, tall: 5 * FH, n: 70, r: 1.0 },
  { t: V_LOBBY[4], x0: NUM.x0 + 1.5, z0: NUM.z1 + 0.8, x1: NUM.x1 - 1.5, z1: NUM.z1 + 0.8, ox: 0, oz: 1, tall: 5 * FH, n: 70, r: 1.0 },
];
// the power: flashes at the lamp-post transformers, from the far quay to your end of the avenue
const FLASHES = [];
for (let k = 0; k < 15; k++) {
  const z = -436 + k * 27.5, sx = k % 2 ? 1 : -1;
  FLASHES.push({ t: V_POWER + ((z + 436) / 400) * (POWER_RUN - 0.25), x: sx * (AV - 2.2), z, s: 0.8 + R0() * 0.5 });
}
for (let k = 0; k < 8; k++) FLASHES.push({ t: V_POWER - 0.25 + R0() * 0.3, x: -300 + R0() * 600, z: -960 - R0() * 200, s: 0.55, far: true });
// each roof that goes under: a ring of white water round it
const ROOFS = ['hall', 'A5', 'R1', 'A8', 'R2', 'R3', 'A13', 'L1', 'L3', 'L5', 'ferryhall'].map((tag) => { const b = byTag(tag); return { b, t: vAtLevel(b.h) }; });
// spray up over your own rail as the sea nears it: [time, x centre, strength]
const RAIL_SPRAY = [[37.35, YOU.x - 1.2, 0.7], [38.9, YOU.x + 0.8, 0.8], [40.15, YOU.x - 0.4, 1.0], [41.35, YOU.x + 0.3, 1.15]];
export { BURSTS, FLASHES, RAIL_SPRAY };

export function makeEvents() {
  return {
    frame(v, s, fx) {
      const level = s.level, { smoke, glows } = fx;
      // ---- the opening's front: a wall of spray along the roller, twice a person's height in mid-avenue, and thrown up
      // the walls either side to the third floor as it passes ----
      if (v < 3.4) {
        const bz = boreZ(v), k = 1 - smooth(2.6, 3.4, v);
        for (let j = 0; j < 90; j++) {
          const h1 = (j * 0.618) % 1, h2 = (j * 0.381) % 1, u = (v * 1.5 + h2) % 1;
          smoke.puff(-AV + 1 + h1 * (2 * AV - 2), level + 0.6 + (9 * u - 8.4 * u * u) * (0.8 + 1.2 * h2), bz + 4 - 12 * u + 5 * Math.sin(h1 * 40), 2.4 + 3.2 * u, 0.75 * (1 - u) * k, 0.92, 0, j * 1.3);
        }
        for (let j = 0; j < 44; j++) {
          const sd = j % 2 ? 1 : -1, h1 = (j * 0.618) % 1, h2 = (j * 0.381) % 1, u = (v * 1.2 + h1) % 1;
          // (only where a wall stands: the left side is an open plaza between your tower and the numbered one)
          const z = bz + 3 - 26 * u;
          if (sd < 0 && z > -178) continue;
          smoke.puff(sd * (AV - 1.2 - 2.5 * h2), level + 0.8 + (22 * u - 20 * u * u) * (0.75 + 0.9 * h2), z, 1.8 + 2.6 * u, 0.7 * (1 - u) * k, 0.94, 0, j * 2.3);
        }
      }
      // ---- the two big ones: the bus goes into the corner block on the right and its whole glass front bursts (a white
      // jet along the wall, five floors tall); the numbered tower's lobby bursts with a jet up to its "5" ----
      for (const J of JETS) {
        const dt = v - J.t;
        if (dt < 0 || dt > 2.1) continue;
        const rise = 1 - Math.exp(-dt * 9), sag = 1 - 0.6 * smooth(0.55, 2.0, dt), a = smooth(0, 0.07, dt) * (1 - smooth(0.7, 2.1, dt));
        for (let k = 0; k < J.n; k++) {
          const h1 = (k * 0.618 + 0.13) % 1, h2 = (k * 0.381 + 0.29) % 1, h3 = (k * 0.7548) % 1;
          const hf = 0.12 + 0.88 * h2, y = level + 0.5 + J.tall * hf * rise * sag * (0.9 + 0.2 * Math.sin(k * 3.1 + dt * 7));
          const out = (0.6 + 2.6 * h3 + 3.5 * dt * hf);
          smoke.puff(lerp(J.x0, J.x1, h1) + J.ox * out, y, lerp(J.z0, J.z1, h1) + J.oz * out, (1.5 + 1.9 * hf + 1.6 * dt) * J.r, 0.85 * a * (1 - 0.35 * hf), 0.9 + 0.1 * h3, 0, k * 1.7 + J.t);
          if (dt < 0.4 && k % 3 === 0) glows.add(lerp(J.x0, J.x1, h1) + J.ox * out, y + 1, lerp(J.z0, J.z1, h1) + J.oz * out, 1.4, 3 * (1 - dt / 0.4), 3.4 * (1 - dt / 0.4), 3.8 * (1 - dt / 0.4));
        }
      }
      // ---- glass fronts bursting in: a white jet up and into the building, glints of glass ----
      for (let bi = 0; bi < BURSTS.length; bi++) {
        const b = BURSTS[bi], dt = v - b.t;
        if (dt < 0 || dt > 1.5) continue;
        const n = Math.round(14 + 6 * b.big), fade = Math.exp(-dt * 2.4);
        for (let k = 0; k < n; k++) {
          const h1 = ((k * 0.618 + bi * 0.37) % 1), h2 = ((k * 0.381 + bi * 0.71) % 1);
          const al = (h1 - 0.5) * b.len, u = dt * (0.8 + 0.6 * h2);
          const up = (6.5 * u - 6.0 * u * u) * b.big * 1.5, inn = 4.5 * u * b.big;
          const x = b.ax ? b.x + al : b.x + b.inx * (inn - 1.2), z = b.ax ? b.z - inn + 1.4 : b.z + al;
          smoke.puff(x, level + 0.4 + Math.max(up, 0), z, (0.9 + 2.2 * u) * b.big, 0.8 * fade * smooth(0, 0.08, dt), 0.85 + 0.15 * h2, 0, k * 1.7 + bi);
          if (dt < 0.45 && k % 2 === 0) glows.add(x, level + 0.6 + up * 1.2 + h2, z + (b.ax ? 1.5 : 0), 0.7 * b.big, 3 * (1 - dt / 0.45), 3.4 * (1 - dt / 0.45), 3.8 * (1 - dt / 0.45));
        }
      }
      // ---- the power dying: an arc at each transformer, sparks falling from it ----
      for (let k = 0; k < FLASHES.length; k++) {
        const f = FLASHES[k], dt = v - f.t;
        if (dt < 0 || dt > 0.7) continue;
        const y = f.far ? level + 12 : Math.max(level + 1.2, 9.2);
        const fl = dt < 0.16 ? (0.6 + 0.4 * Math.sin(dt * 190)) : 0;
        const nearK = f.far ? 1 : clamp((-f.z - 20) / 160, 0.3, 1);
        if (fl > 0) { glows.add(f.x, y, f.z, (f.far ? 40 : 9) * f.s * nearK, 22 * fl, 30 * fl, 44 * fl); glows.add(f.x, y, f.z, (f.far ? 90 : 24) * f.s * nearK, 1.6 * fl, 2.4 * fl, 4 * fl); }
        if (!f.far) for (let j = 0; j < 9; j++) {
          const a = j * 2.4 + k, u = dt / 0.7, e = (1 - u) * (1 - u);
          glows.add(f.x + Math.cos(a) * 3.2 * u, y + 2.2 * u - 7 * u * u + Math.sin(a * 1.7) * 0.6, f.z + Math.sin(a) * 3.2 * u, 0.5, 9 * e, 7 * e, 4 * e);
        }
      }
      // ---- roofs going under: white water round the edge as the sea closes over ----
      for (const r of ROOFS) {
        const dt = v - r.t;
        if (dt < -0.55 || dt > 1.3) continue;
        const b = r.b, per = 2 * (b.w + b.d), n = Math.min(54, Math.round(per / 3.2)), k = smooth(-0.55, 0, dt) * (1 - smooth(0.2, 1.3, dt));
        for (let j = 0; j < n; j++) {
          let d = (j / n) * per, x, z;
          if (d < b.w) { x = b.x - b.w / 2 + d; z = b.z + b.d / 2; } else if ((d -= b.w) < b.d) { x = b.x + b.w / 2; z = b.z + b.d / 2 - d; }
          else if ((d -= b.d) < b.w) { x = b.x + b.w / 2 - d; z = b.z - b.d / 2; } else { d -= b.w; x = b.x - b.w / 2; z = b.z - b.d / 2 + d; }
          const inw = smooth(0, 1.2, dt) * 0.45;
          x += (b.x - x) * inw; z += (b.z - z) * inw;
          smoke.puff(x, level + 0.5 + 0.8 * Math.sin(j * 2.3 + v * 5), z, 1.6 + 1.2 * Math.sin(j * 1.3) ** 2, 0.55 * k, 0.9, 0, j * 0.9);
        }
      }
      // ---- waves hitting the numbered tower's corner and the towers by the quay: bursts of spray up the wall ----
      if (s.waves > 0.15) {
        const SPOTS = [[NUM.x1 + 1, NUM.z0 + 2], [NUM.x1 + 1, NUM.z1 - 3], [NUM.x0 + 8, NUM.z1 + 1], [29, -400], [-29, -410], [NUM.x1 + 1, NUM.z0 + 17]];
        SPOTS.forEach(([x, z], si) => {
          const per = 2.3 + 0.37 * si, ph = ((v + si * 0.83) % per) / per;
          if (ph > 0.42) return;
          const u = ph / 0.42;
          for (let j = 0; j < 7; j++) smoke.puff(x + (j - 3) * 0.9 * (si === 2 ? 1 : 0.2), level + 0.5 + (7 * u - 6 * u * u) * (1 + 0.25 * j) * s.waves, z + (j - 3) * 0.9 * (si === 2 ? 0.2 : 1), 1.3 + 1.6 * u, 0.6 * (1 - u) * s.waves, 0.9, 0, j + si * 7);
        });
      }
      // ---- the bridge: waves break over its road for a couple of seconds as it goes under ----
      {
        const dt = v - V_BRIDGE;
        if (dt > -1.2 && dt < 1.6) {
          const k = smooth(-1.2, -0.2, dt) * (1 - smooth(0.5, 1.6, dt));
          for (let j = 0; j < 60; j++) {
            const x = -700 + j * 22 + 10 * Math.sin(j * 3.1), u = ((v * 0.9 + j * 0.37) % 1);
            smoke.puff(x, BRIDGE.deck + 2 + 22 * u * (1 - u) * 2, BRIDGE.z + 14, 15 + 12 * u, 0.7 * k * (1 - u), 0.95, 0, j * 1.1);
          }
        }
      }
      // ---- spray up over your own rail ----
      for (const [t, x, k] of RAIL_SPRAY) {
        const dt = v - t;
        if (dt < 0 || dt > 1.2) continue;
        const u = dt / 1.2;
        for (let j = 0; j < 26; j++) {
          const h1 = (j * 0.618) % 1, h2 = (j * 0.381) % 1;
          smoke.puff(x + (h1 - 0.5) * 5.5, Y_T - 1.2 + (5.2 * u - 4.4 * u * u) * (0.6 + 0.8 * h2) * k * 1.3, RAIL_Z - 0.9 + 0.5 * h2 + 0.7 * u * h1, 0.3 + 0.55 * u, 0.55 * (1 - u) * k, 0.9, 0, j * 1.3 + t);
        }
      }
      // ---- the sea over the kerb: a line of splashes along the rail at each slop, then the bow wave's wall of white ----
      for (const [t, k] of [[V_SPILL, 0.6], [V_SPILL + 0.7, 0.85]]) {
        const dt = v - t;
        if (dt < 0 || dt > 0.9) continue;
        const u = dt / 0.9;
        for (let j = 0; j < 30; j++) {
          const h1 = (j * 0.618) % 1, h2 = (j * 0.381) % 1;
          smoke.puff(YOU.x - 4 + h1 * 8, Y_T + KERB + (1.5 * u - 1.6 * u * u) * (0.5 + h2) * k, RAIL_Z + 0.1 + 1.4 * u * h2, 0.2 + 0.3 * u, 0.6 * (1 - u) * k, 0.92, 0, j * 2.1 + t);
        }
      }
      {
        const dt = v - V_SURGE;
        if (dt > -0.3 && v < T_HIT + 0.3) {
          const k = smooth(-0.3, 0.3, dt);
          for (let j = 0; j < 60; j++) {
            const h1 = (j * 0.618) % 1, h2 = (j * 0.381) % 1, u = ((v * 0.8 + h2) % 1);
            smoke.puff(YOU.x - 6 + h1 * 12, Y_T + 0.3 + (2.6 * u - 2.4 * u * u) * (0.6 + 0.8 * h1), RAIL_Z - 0.4 + 2.6 * u, 0.35 + 0.55 * u, 0.5 * (1 - u) * k, 0.92, 0, j * 1.9);
          }
        }
      }
      void clamp;
    },
  };
}
