// The equator: pieces of the rings' inner edge falling in. Ring particles spiral down in the ring plane and hit the air at
// orbital speed (~7.6 km/s, 17,000 mph); from a harbour on the equator that plane is the line from the western horizon up
// through the zenith (scene: the plane x = 0; you face west, -z; the equator, where they come down, is 6.7 km to your
// right, +x). So every piece starts ON the line as a bright bead (where it first glows), peels off it to the right and
// falls toward the horizon as a slow fireball, breaking up (real re-entries look like this). Drawn in direction space
// at 4 km (the meteor-storm streak shader) so the city hides the low ones.
//   - one piece holds together and comes down into the bay (the splash: splash.js);
//   - the boulder (house-sized): a bead low on the line from 0:33, peeling off and coming straight at the harbour,
//     growing (drawn much bigger than true at the end, art-directed) until it fills half the frame, lighting everything
//     orange, then the burst (white) at V_BURST.
// Story time is the video clock here (the harbour's time-lapse only changes the clock; the beads are art-timed).
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { V_SPLASH, V_BURST, C0, V_BOULDER } from './timeline.js';

const DEG = Math.PI / 180;
export const RS = 4000;
export const SPLASH = { x: 22, z: -390 };   // m (scene): where the piece lands in the bay

// a direction on the line at elevation e (deg), pushed off it to the right by x (deg)
const tmp = new THREE.Vector3();
export function lineDir(e, x = 0, out = new THREE.Vector3()) {
  return out.set(Math.sin(x * DEG), Math.sin(e * DEG) * Math.cos(x * DEG), -Math.cos(e * DEG) * Math.cos(x * DEG)).normalize();
}

// pieces: t0 (when the bead lights), e0 (where on the line, deg up), bead (s), fall (deg/s^1.5), peel (deg/s), dur (s
// falling), size, breakUp
const PIECES = [];
{
  const R = rng(20126);
  // something big at once: a bright one high on the line, falling right across the frame by 0:25
  PIECES.push({ t0: C0 + 0.15, e0: 52, bead: 0.55, fall: 9, peel: 5, dur: 3.6, size: 3.2, brk: 1, seed: 0.3 });
  PIECES.push({ t0: C0 + 0.9, e0: 30, bead: 0.6, fall: 6, peel: 3.5, dur: 3.0, size: 2.0, brk: 0.6, seed: 0.7 });
  for (let k = 0; k < 20; k++) {
    const t0 = C0 + 1.8 + k * 0.95 + R() * 0.6;
    if (t0 > V_BURST - 4.5) break;
    PIECES.push({ t0, e0: 12 + 50 * Math.pow(R(), 1.2), bead: 0.45 + 0.3 * R(), fall: 4 + 5 * R(), peel: 2 + 3 * R(), dur: 2 + 2 * R(), size: 1.1 + 1.6 * Math.pow(R(), 2), brk: R() < 0.5 ? 0.4 + 0.6 * R() : 0, seed: R() });
  }
}
// the splash piece: from the line at 40°, down into the bay at V_SPLASH
const SPL = { t0: V_SPLASH - 3.4, e0: 40, bead: 0.6 };
// the boulder: a bead low on the line, then straight at the harbour
const BOULDER = { t0: V_BOULDER - 1.0, e0: 7, bead: 0.8 };
export function boulderAt(v) {
  const u = (v - BOULDER.t0 - BOULDER.bead) / (V_BURST - BOULDER.t0 - BOULDER.bead);
  if (v < BOULDER.t0 || v > V_BURST + 0.3) return null;
  const k = clamp(u, 0, 1);
  // its place in the sky: off the line, up and a little right, ending up over the bay ahead (~24° up)
  const e = lerp(BOULDER.e0, 24, smooth(0, 1, Math.pow(k, 0.8)));
  const x = lerp(0, 7, smooth(0, 1, k));
  // its drawn radius (deg): grows ~25% a second at first, faster at the end, to ~11° (half the frame wide)
  const rad = u < 0 ? 0.25 : 0.25 * Math.exp(Math.log(58) * Math.pow(k, 1.6));
  return { u, k, e, x, rad, dir: lineDir(e, x) };
}

function pieceAt(p, v) {
  const t = v - p.t0;
  if (t < 0 || t > p.bead + p.dur) return null;
  if (t < p.bead) return { phase: 'bead', e: p.e0 + 0.3 * t, x: 0, u: t / p.bead, t };
  const f = t - p.bead;
  return { phase: 'fall', e: p.e0 - p.fall * Math.pow(f, 1.5) * 0.5, x: p.peel * f, u: f / p.dur, t };
}

export function makeFireballs(scene, streaks, glows) {
  const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), vD = new THREE.Vector3();
  const at = (d, C, out) => out.copy(d).multiplyScalar(RS).add(C);
  return {
    frame(v, cam, pxPerRad) {
      const lights = [];
      if (v < C0 - 0.01) return { lights };
      const C = cam.position;
      const near = smooth(V_BURST - 4, V_BURST - 1.5, v);          // (the small ones stop as the boulder fills the sky)
      const draw = (p, a, prev, scale = 1) => {
        if (a.phase === 'bead') {
          const b = smooth(0, 1, a.u) * 2.2 * scale;
          at(lineDir(a.e, 0, vC), C, vB);
          glows.add(vB.x, vB.y, vB.z, RS * 0.006 * p.size * (0.6 + a.u), 2.4 * b, 2.2 * b, 1.9 * b);
          glows.add(vB.x, vB.y, vB.z, RS * 0.0016 * p.size, 6 * b, 5.6 * b, 5 * b);
          return;
        }
        const br = (1 - smooth(0.75, 1, a.u)) * (0.75 + 0.25 * Math.sin(a.t * 23 + p.seed * 20) ** 2) * (1 + 1.2 * (p.brk || 0) * Math.exp(-(((a.u - 0.6) / 0.1) ** 2))) * scale;
        const head = lineDir(a.e, a.x, vC);
        const tail = lineDir(prev.e, prev.x, vD);
        at(tail, C, vA); at(head, C, vB);
        const w = (p.size || 2) * (2.2 + 2.4 * br);
        streaks.add(vA, vB, w * 0.05, w, 2.2 * br, 1.5 * br, 0.8 * br, 2, (p.seed || 0) * 7);
        glows.add(vB.x, vB.y, vB.z, RS * 0.008 * (p.size || 2) * (1 + br), 3.0 * br, 2.1 * br, 1.1 * br);
        if (p.brk && a.u > 0.45) for (let k = 0; k < 4; k++) {
          const lag = 0.12 + 0.1 * k, b2 = pieceAt(p, v - lag);
          if (!b2 || b2.phase !== 'fall') continue;
          at(lineDir(b2.e - 0.25 * k, b2.x + (k - 1.5) * 0.35 * (a.u - 0.45) * 6), C, vB);
          const fb = br * 0.5 * p.brk;
          glows.add(vB.x, vB.y, vB.z, RS * 0.0035, 1.9 * fb, 1.1 * fb, 0.5 * fb);
        }
      };
      for (const p of PIECES) {
        const a = pieceAt(p, v);
        if (!a) continue;
        const prev = a.phase === 'fall' ? pieceAt(p, Math.max(p.t0 + p.bead, v - 0.55)) || a : a;
        draw(p, a, prev, 1 - near);
      }
      // the piece that lands in the bay: bead, peel, fall; the last stretch straight down into the water
      {
        const t = v - SPL.t0;
        if (t >= 0 && v <= V_SPLASH + 0.02) {
          if (t < SPL.bead) draw({ size: 3 }, { phase: 'bead', e: SPL.e0, x: 0, u: t / SPL.bead, t }, null);
          else {
            const T = V_SPLASH - SPL.t0 - SPL.bead, u = (t - SPL.bead) / T;
            const posAt = (uu) => {
              // falls in direction space toward the splash point, then in the last 20% in the world, onto the water
              const end = new THREE.Vector3(SPLASH.x, -10, SPLASH.z).sub(C).normalize();
              const e1 = Math.asin(end.y) / DEG, x1 = Math.asin(end.x) / DEG;
              const k = Math.pow(clamp(uu, 0, 1), 1.3);
              return lineDir(lerp(SPL.e0, e1, k), lerp(0, x1, Math.sin(k * Math.PI / 2)));
            };
            const hd = posAt(u), tl = posAt(u - 0.12);
            let head = at(hd, C, vB);
            if (u > 0.8) head = vB.copy(hd).multiplyScalar(lerp(RS, C.distanceTo(new THREE.Vector3(SPLASH.x, -22, SPLASH.z)), smooth(0.8, 1, u))).add(C);
            at(tl, C, vA);
            const br = 2.0 * (1 - 0.3 * smooth(0.85, 1, u));
            streaks.add(vA, head, 0.3, 5, 2.4 * br, 1.6 * br, 0.8 * br, 2, 3.3);
            glows.add(head.x, head.y, head.z, head.distanceTo(C) * 0.012, 3.5 * br, 2.4 * br, 1.2 * br);
            lights.push({ dir: hd.clone(), I: 0.2 * br });
          }
        }
      }
      // the boulder's trail and glow (the rock and its flames are drawn by main.js: rock.js, bighead.js)
      const B = boulderAt(v);
      if (B && v < V_BURST + 0.05) {
        if (B.u < 0) {
          const b = smooth(BOULDER.t0, BOULDER.t0 + BOULDER.bead, v) * 2.5;
          at(lineDir(B.e, 0), C, vB);
          glows.add(vB.x, vB.y, vB.z, RS * 0.012, 2.6 * b, 2.2 * b, 1.6 * b);
          glows.add(vB.x, vB.y, vB.z, RS * 0.003, 7 * b, 6 * b, 5 * b);
        } else {
          // a trail that tapers and fades to nothing behind a round glowing head
          const Bp = boulderAt(Math.max(BOULDER.t0 + BOULDER.bead, v - 1.6));
          at(B.dir, C, vB); at(Bp ? Bp.dir : B.dir, C, vA);
          const px = B.rad * DEG * pxPerRad;
          const br = 1.4 + 1.6 * smooth(0.5, 1, B.k);
          streaks.add(vA, vB, 0.0, px * 1.05 + 4, 1.3 * br, 0.75 * br, 0.32 * br, 2, 9.1);
          glows.add(vB.x, vB.y, vB.z, RS * Math.tan(B.rad * DEG) * 2.2, 0.35 * br, 0.18 * br, 0.07 * br);
        }
        // its light on the harbour: orange, growing with it
        lights.push({ dir: B.dir.clone(), I: 0.25 + 14 * Math.pow(B.k, 3), boulder: true });
      }
      return { lights, boulder: B };
    },
  };
}
