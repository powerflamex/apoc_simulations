// The equator: pieces of the rings' inner edge falling in. Ring particles spiral down in the equator plane and hit the air
// at orbital speed (~7.6 km/s, 17,000 mph), moving west to east, so from a harbour on the equator they rise out of the
// western horizon along the line of the rings and come over (real Starlink re-entries look like this: slow, breaking up).
//   - each piece: a ground track along the equator (km west of you, 6.7 km south of you), its height falling as it goes;
//     drawn as a streak (head + trail, the meteor-storm streak shader) at 4 km on the line of sight, so the city hides the
//     low ones; it brightens, breaks up and burns out at ~70 km;
//   - one piece holds together lower down and comes into the bay (the splash, at V_SPLASH);
//   - the boulder (house-sized): from the horizon at 0:24 to a burst ~35 km above and just west of you at V_BURST.
// Story time is the harbour's clock (storyC: 6x, slowing to real time at the end).
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { storyC, V_SPLASH, V_BURST, CUT2 } from './timeline.js';

const DEG = Math.PI / 180, RE = 6371;
export const RS = 4000;
export const SOUTH = 6.7;                     // km: the equator is this far south of you
export const SPLASH = { x: -40, z: -620 };   // m (scene): where the piece lands in the bay

// scene frame at the harbour: -z west, +x north, +y up. A point xw km west, ys km south, h km up -> unit direction
const tmp = new THREE.Vector3();
export function dirOf(xw, ys, h, out = new THREE.Vector3()) {
  const drop = (xw * xw + ys * ys) / (2 * RE);
  return out.set(-ys, h - drop, -xw).normalize();
}

// a piece: s0 (story s when it starts burning, 100 km up), x0 (km west then), v (km/s along the track, west -> east),
// dh (how fast it sinks, km/s), dur (s of burning), size (px), breakUp
const PIECES = [];
{
  const R = rng(20126);
  // story seconds run 0 .. ~115 over the harbour part
  for (let k = 0; k < 22; k++) {
    const s0 = -40 + k * 7 + R() * 5;
    PIECES.push({ s0, x0: 650 + R() * 500, v: 7.4 + R() * 0.3, dh: 0.08 + R() * 0.12, dur: 55 + R() * 50, size: 1.0 + 1.6 * Math.pow(R(), 2), brk: R() < 0.6 ? 0.4 + 0.6 * R() : 0, seed: R(), side: (R() - 0.5) * 6 });
  }
}
// the one that reaches the bay: it comes in lower and steeper and is still glowing when it drops in
const SPL_S = () => storyC(V_SPLASH);
// the boulder
const B = { x0: 980, h0: 112, xb: 14, hb: 35 };

function pieceAt(p, s) {
  const u = (s - p.s0) / p.dur;
  if (u < 0 || u > 1) return null;
  const t = s - p.s0;
  const xw = p.x0 - p.v * t, h = 100 - p.dh * t - 12 * u * u;
  return { u, xw, h, ys: SOUTH + p.side };
}

export function makeFireballs(scene, streaks, glows, smoke) {
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vD = new THREE.Vector3();
  const at = (d, C, out) => out.copy(d).multiplyScalar(RS).add(C);
  return {
    // returns the light they throw: [{ dir, I }]
    frame(v, cam, pxPerRad) {
      const lights = [];
      if (v < CUT2 - 0.01) return { lights, burst: 0 };
      const C = cam.position, s = storyC(v);
      // the small pieces
      for (const p of PIECES) {
        const a = pieceAt(p, s);
        if (!a) continue;
        const br = smooth(0, 0.15, a.u) * (1 - smooth(0.8, 1, a.u)) * (0.6 + 0.4 * Math.sin(a.u * 40 + p.seed * 20) ** 2) * (1 + 1.5 * p.brk * Math.exp(-(((a.u - 0.7) / 0.08) ** 2)));
        const head = dirOf(a.xw, a.ys, a.h, vC);
        const back = pieceAt(p, s - 9);
        const tailD = back ? dirOf(back.xw, back.ys, back.h, vD) : dirOf(a.xw + p.v * 9, a.ys, a.h + 1, vD);
        at(tailD, C, vA); at(head, C, vB);
        const w = p.size * (2.4 + 2.6 * br);
        streaks.add(vA, vB, w * 0.35, w, 2.4 * br, 1.7 * br, 1.0 * br, 2, p.seed * 7);
        glows.add(vB.x, vB.y, vB.z, RS * 0.009 * p.size * (1 + br), 3.2 * br, 2.3 * br, 1.3 * br);
        // breaking up: a string of fragments behind the head
        if (p.brk > 0 && a.u > 0.55) for (let k = 0; k < 5; k++) {
          const lag = (a.u - 0.55) * (4 + 5 * k), b2 = pieceAt(p, s - lag);
          if (!b2) continue;
          const fd = dirOf(b2.xw, b2.ys + (k - 2) * 0.6 * (a.u - 0.55) * 8, b2.h - 0.4 * k, vC);
          at(fd, C, vB);
          const fb = br * 0.55 * p.brk;
          glows.add(vB.x, vB.y, vB.z, RS * 0.003, 1.8 * fb, 1.0 * fb, 0.45 * fb);
          const ft = dirOf(b2.xw + 6, b2.ys, b2.h + 0.3, vD); at(ft, C, vA);
          streaks.add(vA, vB, 0.5, 1.4, 1.6 * fb, 0.9 * fb, 0.4 * fb, 3, k);
        }
      }
      // the piece that lands in the bay (from 30 km up, 9 story-seconds before it hits)
      {
        const sh = SPL_S(), T = 16;
        const u = (s - (sh - T)) / T;
        if (u >= 0 && u <= 1) {
          const xw = lerp(120, 1.5, Math.pow(u, 0.85)), h = 30 * Math.pow(1 - u, 1.6) + 0.01;
          const ys = lerp(SOUTH, 0.06, u);
          const hd = dirOf(xw, ys, h, vC);
          const pos = u > 0.93 ? vB.set(SPLASH.x + (1 - u) * 40, lerp(60, -22, (u - 0.93) / 0.07), SPLASH.z - (1 - u) * 400) : at(hd, C, vB);
          const ub = Math.max(0, u - 0.12);
          const tail = at(dirOf(lerp(120, 1.5, Math.pow(ub, 0.85)), lerp(SOUTH, 0.06, ub), 30 * Math.pow(1 - ub, 1.6) + 0.01, vD), C, vA);
          const br = 1.6 * smooth(0, 0.2, u);
          streaks.add(tail, pos, 1.2, 3.5, 1.6 * br, 1.0 * br, 0.5 * br, 2, 3.3);
          glows.add(pos.x, pos.y, pos.z, u > 0.93 ? 30 : RS * 0.007, 3 * br, 2 * br, 1 * br);
          lights.push({ dir: hd.clone(), I: 0.15 * br });
        }
      }
      // the splash: a white column, falling back, spray drifting
      {
        const t = v - V_SPLASH;
        if (t > 0 && t < 9) {
          const k = smooth(0, 0.25, t) * (1 - smooth(4, 9, t));
          for (let i = 0; i < 44; i++) {
            // a tall narrow column thrown up in the first second, falling back as a spreading curtain of spray
            const a = i * 2.39, f = (i * 0.37) % 1, rr = 2 + (i % 6) * 1.6;
            const v0 = 26 + 22 * f, top = v0 * v0 / (2 * 9.81);
            const tt = Math.min(t, v0 / 9.81 * 2);
            const y = -23 + Math.max(0, v0 * tt - 0.5 * 9.81 * tt * tt) * (top > 0 ? 1 : 0);
            const spread = 1 + t * (0.8 + f);
            smoke.puff(SPLASH.x + Math.cos(a) * rr * spread, y, SPLASH.z + Math.sin(a) * rr * spread, 3.5 + 2.5 * Math.min(t, 2) + (i % 3) * 1.5, 0.9 * k, 1.0, 0, f);
          }
          for (let i = 0; i < 16; i++) {
            const a = i / 16 * Math.PI * 2, rr = 6 + t * 14;
            smoke.puff(SPLASH.x + Math.cos(a) * rr, -22.5 + 2 * Math.sin(Math.min(t, 1) * Math.PI), SPLASH.z + Math.sin(a) * rr, 3 + t * 1.5, 0.6 * k * (1 - smooth(1, 4, t)), 1.0, 0, (i * 0.21) % 1);
          }
          if (t < 0.5) glows.add(SPLASH.x, -18, SPLASH.z, 90, 6 * (1 - t / 0.5), 4 * (1 - t / 0.5), 2 * (1 - t / 0.5));
        }
      }
      // the boulder
      let burst = 0, bdir = null;
      {
        const s0 = storyC(CUT2), s1 = storyC(V_BURST);
        const u = (s - s0) / (s1 - s0);
        if (u >= -0.01 && v < V_BURST + 0.25) {
          const uu = clamp(u, 0, 1);
          const xw = lerp(B.x0, B.xb, uu), h = lerp(B.h0, B.hb, Math.pow(uu, 0.8));
          const hd = dirOf(xw, SOUTH, h, new THREE.Vector3());
          bdir = hd;
          const dist = Math.hypot(xw, SOUTH, h);
          const ub = Math.max(0, uu - 0.06);
          const tailD = dirOf(lerp(B.x0, B.xb, ub) + 25, SOUTH, lerp(B.h0, B.hb, Math.pow(ub, 0.8)) + 2, vD);
          at(tailD, C, vA); at(hd, C, vB);
          // apparent size: a fireball ~1.5 km across near the end (the glowing air round a 10 m rock), more as it flares
          const angR = Math.max(0.0025, 1.4 / dist);
          const px = angR * pxPerRad;
          const br = 0.8 + 2.5 * smooth(0.6, 1, uu) + 4 * smooth(0.97, 1, uu);
          streaks.add(vA, vB, px * 1.6 + 2, px * 0.9 + 2, 1.4 * br, 0.95 * br, 0.55 * br, 4, 9.1, Math.max(px, 1));
          glows.add(vB.x, vB.y, vB.z, RS * angR * 2.2, 2.6 * br, 2.1 * br, 1.5 * br);
          glows.add(vB.x, vB.y, vB.z, RS * angR * 0.9, 6 * br, 5.5 * br, 5 * br);
          // chunks peeling off in the last seconds
          if (uu > 0.8) for (let k = 0; k < 10; k++) {
            const lag = (uu - 0.8) * (0.03 + 0.012 * k);
            const cu = Math.max(0, uu - lag);
            const cd = dirOf(lerp(B.x0, B.xb, cu), SOUTH + (k - 4.5) * 0.35, lerp(B.h0, B.hb, Math.pow(cu, 0.8)) - 0.15 * k, vC);
            at(cd, C, vB);
            const cb = br * 0.4;
            glows.add(vB.x, vB.y, vB.z, RS * 0.006, 2.4 * cb, 1.5 * cb, 0.6 * cb);
          }
          lights.push({ dir: hd.clone(), I: 0.06 * br * br });
        }
        burst = smooth(V_BURST - 0.12, V_BURST + 0.05, v);
      }
      return { lights, burst, bdir };
    },
  };
}
