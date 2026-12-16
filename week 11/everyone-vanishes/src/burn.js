// Fire. From V_FIRE the fuel leaking from the tanker catches: flames on and round the tanker, a black column leaning west on
// the wind (off the line to the jet), and the burning fuel running down the road toward you. The road falls gently toward the
// crossing; 9,000 gallons (34 m3) is enough to cover the whole road about a centimetre deep, so it spreads across the lanes
// rather than only down the gutter. Its front runs at ~1.5 m/s at first and slows as the film thins: 3 m from you at ~0:31
// (you back off), and it stops ~3.5 m from you. The flames on a thin film stay low (0.4-1.3 m), below your eye line.
// Then the fireball when the jet's gear ploughs into the tanker, just before the end.
import { bodyAt, TANK, planeAt } from './sim.js';
import { V_FIRE, V_BLAST, T_TD, T_HIT } from './timeline.js';
import { smooth, clamp, rng } from './util.js';

// the stream's path on the road (from in front of the tanker at V_FIRE down toward you)
const T0 = bodyAt(TANK, V_FIRE, {});
// (it reaches your crosswalk at 0:25.5 and your feet at 0:31)
const PATH = [[T0.x + 0.8, T0.z + 9.0], [-4.2, -29.5], [-3.0, -24.5], [-1.9, -19.5], [-1.1, -14.6], [-0.9, -12.9], [-0.85, -11.75]];
const SEG = []; let LEN = 0;
for (let i = 0; i < PATH.length - 1; i++) { const [x0, z0] = PATH[i], [x1, z1] = PATH[i + 1], l = Math.hypot(x1 - x0, z1 - z0); SEG.push({ x0, z0, dx: (x1 - x0) / l, dz: (z1 - z0) / l, s0: LEN, l }); LEN += l; }
const S_XW = LEN - Math.hypot(PATH[6][0] - PATH[5][0], PATH[6][1] - PATH[5][1]);   // (to the crosswalk's edge)
function along(s) {
  s = clamp(s, 0, LEN);
  let g = SEG[0]; for (const q of SEG) if (s >= q.s0) g = q;
  const u = s - g.s0;
  return { x: g.x0 + g.dx * u, z: g.z0 + g.dz * u, dx: g.dx, dz: g.dz };
}
// how far the front has run: fast at first, slowing as the film thins; the crosswalk at 0:25.5, your feet at 0:31, then it stops
const TAU = 5, T_XW = 25.5;
export function fuelFront(v) {
  const t = v - V_FIRE;
  if (t <= 0) return 0;
  if (v <= T_XW) return S_XW * (1 - Math.exp(-t / TAU)) / (1 - Math.exp(-(T_XW - V_FIRE) / TAU));
  return S_XW + (LEN - S_XW) * Math.pow(Math.min(1, (v - T_XW) / 5.5), 0.75);
}
export const fuelFrontAt = (v) => along(fuelFront(v));
// the flames' spots: a grid along the stream (fixed, so they don't swim)
const SPOTS = [];
{
  const R = rng(616);
  for (let s = 0; s < LEN; s += 0.62) {
    const w = 4.4 - 2.9 * (s / LEN);               // wide at the tanker, a tongue at the front
    const n = Math.max(2, Math.round(w / 0.75));
    for (let j = 0; j < n; j++) SPOTS.push({ s, off: (j / (n - 1) - 0.5) * w + (R() - 0.5) * 0.4, h: 0.45 + 0.85 * R(), seed: R(), r: R() });
  }
}
// when the jet's gear ploughs into the tanker
// (its main gear is 35 m behind the nose: with the tanker ~20 m from you it gets there only after the nose has reached you,
// under the white, so in the video the nose bursts through the burning fuel instead)
const HIT_T = (() => { const tk = bodyAt(TANK, T_TD, {}); for (let v = T_TD; v < T_HIT + 1; v += 0.01) if (planeAt(v).z - 35.4 > tk.z - 8) return v; return 99; })();
export const FIREBALL_T = HIT_T;

export function makeBurn() {
  const COL = Array.from({ length: 70 }, (_, i) => ({ ph: i / 70, a: (i * 2.39) % 6.28, r: (i * 0.618) % 1 }));
  const at = {};
  return {
    frame(v, glows, fire, smoke) {
      const ft = v - V_FIRE;
      if (ft > -0.05) {
        const grow = smooth(-0.05, 1.2, ft);
        bodyAt(TANK, v, at);
        const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw);
        // flames along the tank and round it
        for (let k = 0; k < 16; k++) {
          const u = (k / 15 - 0.5) * 14, side = ((k * 0.618) % 1 - 0.3) * (1.5 + 3 * grow);
          const x = at.x + fx * u - fz * side - 0.5, z = at.z + fz * u + fx * side;
          const h = (2.4 + 2.8 * ((k * 0.37) % 1)) * grow * (0.8 + 0.25 * Math.sin(v * 3 + k));
          fire.add(x, 0.05, z, 2.6 + 1.4 * ((k * 0.71) % 1), h, 0.95 * grow, (k * 0.13) % 1);
        }
        glows.add(at.x - 1, 2, at.z, 9 * grow, 2.6 * grow, 1.1 * grow, 0.3 * grow);
        // its black column, leaning west on the wind (to your left, off the line to the jet)
        if (smoke) for (const c of COL) {
          const T = 9, age = (ft + c.ph * T) % T;
          if (ft < age) continue;
          const h = 3.5 + age * 6.5, r = 1.1 + age * 1.0;
          smoke.puff(at.x - 2.5 + Math.cos(c.a) * r * 0.3 - age * age * 1.1 - h * 0.6, h, at.z - 2 + Math.sin(c.a) * r * 0.3, r, 0.9 * Math.min(1, age / 0.6) * (1 - age / T) * grow, 0.04, 0.5 * Math.exp(-h / 8), c.r);
        }
        // the burning fuel running at you: low flames on the film, new ones catching at its front
        const f = fuelFront(v);
        for (const p of SPOTS) {
          if (p.s > f) continue;
          const a = along(p.s), lx = -a.dz, lz = a.dx;
          const age = f - p.s;                         // (metres behind the front)
          const catchK = smooth(0, 1.4, age);
          const fade = 1 - 0.5 * smooth(8, 20, age);       // (the thin film back up the road burns lower)
          const h = p.h * (0.75 + 0.3 * Math.sin(v * (5 + 3 * p.r) + p.seed * 9)) * catchK * fade * (p.s < 3 ? 2.2 : 1);
          fire.add(a.x + lx * p.off, 0.02, a.z + lz * p.off, 0.8 + 0.5 * p.r, h, 0.9 * catchK, p.seed);
        }
        // the front's glow on the road, and a little dark smoke from the film, blown west at once
        if (f > 0) {
          const a = along(f);
          glows.add(a.x, 0.4, a.z, 3.2, 2.4, 1.0, 0.25);
          if (smoke) for (let k = 0; k < 14; k++) {
            const T = 1.6, age = (ft * 1.0 + k * T / 14) % T, sp = clamp(f - 1 - k * 1.3, 0, LEN), b = along(sp);
            smoke.puff(b.x - 3.2 * age - 0.5, 0.5 + 1.4 * age, b.z, 0.35 + 0.6 * age, 0.4 * (1 - age / T), 0.08, 0.2, (k * 0.37) % 1);
          }
        }
      }
      // the tanker blows (V_BLAST): a fireball rolling up and out to the west (your left), a flash, burning bits
      const bt = v - V_BLAST;
      if (bt > -0.02 && bt < 4.5) {
        bodyAt(TANK, V_BLAST, at);
        const k1 = smooth(-0.02, 0.15, bt), fade = 1 - smooth(1.8, 4.5, bt);
        // a ball of fire that swells out of the tanker toward the middle of the street and rolls up into a column
        const R = 4 + 10 * smooth(0, 1.0, bt), cx = at.x + 4.5, cy = 3 + 12 * smooth(0, 3, bt), cz = at.z + 3;
        for (let k = 0; k < 48; k++) {
          const a1 = k * 2.399, a2 = Math.acos(1 - 2 * ((k * 0.618 + 0.3) % 1));
          const ox = Math.cos(a1) * Math.sin(a2) * R, oy = Math.cos(a2) * R * 0.8, oz = Math.sin(a1) * Math.sin(a2) * R * 0.7;
          fire.add(cx + ox, Math.max(0, cy + oy - 4), cz + oz, 5 + 5 * ((k * 0.61) % 1), (7 + 6 * ((k * 0.37) % 1)) * fade, k1 * fade, (k * 0.13) % 1);
        }
        // the fire left on the ground round the wreck
        for (let k = 0; k < 12; k++) { const a = k * 0.52; fire.add(at.x + Math.cos(a) * 6, 0, at.z + Math.sin(a) * 4, 4, (5 + 4 * ((k * 0.4) % 1)) * (0.6 + 0.4 * fade), 0.9, (k * 0.21) % 1); }
        glows.add(cx, cy, cz, 55 * k1 * Math.exp(-bt * 1.5), 4, 2.2, 0.8);
        if (smoke) for (let k = 0; k < 40; k++) {
          const age = bt - k * 0.05; if (age < 0) continue;
          const a = k * 2.4, h = 4 + age * 9;
          smoke.puff(cx - 2 + Math.cos(a) * (3 + age * 4) - age * age * 1.6, h + 6, cz + Math.sin(a) * 4, 3 + age * 3.2, 0.85 * Math.min(1, age / 0.4) * (1 - smooth(3, 9, age)), 0.05, 0.6 * Math.exp(-age), (k * 0.37) % 1);
        }
      }
      // the fireball as the jet's gear and wing root plough into the tanker
      const fb = v - HIT_T;
      if (fb > -0.02 && fb < 3) {
        bodyAt(TANK, Math.min(v, HIT_T), at);
        const k1 = smooth(-0.02, 0.18, fb);
        for (let k = 0; k < 20; k++) {
          const ang = k * 0.314, rr = (4 + 20 * smooth(0, 0.9, fb)) * (0.6 + 0.4 * ((k * 0.37) % 1));
          fire.add(at.x - 4 + Math.cos(ang) * rr, 0, at.z - 8 + Math.sin(ang) * rr * 0.6, 9 + 6 * ((k * 0.61) % 1), (10 + 24 * smooth(0, 0.8, fb)) * (0.75 + 0.3 * Math.sin(k * 3.1)), k1, (k * 0.13) % 1);
        }
        glows.add(at.x - 4, 8, at.z - 8, 40 * k1, 3 * k1, 1.5 * k1, 0.4 * k1);
      }
    },
  };
}
