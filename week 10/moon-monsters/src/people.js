// The crowd on the pier and what each stop does to them. Every stop starts from the same calm night (the flash resets
// it): everyone stands looking out at the Moon, some pointing, some filming it. A person's pose is a pure function of
// (the stop, seconds since its flare). Positions are planned up front: packed on the walkway between the stalls and the
// railing, thinning out along the pier; a few leaning on the rail; a vendor in each stall near you; nobody closer than
// ~3.4 m to the lens, nobody between you and the lens, nobody right in front of you.
//   white dwarf: they point and shout as it flares, then throw their arms up over their eyes and turn away from it;
//     its pull (1.9x their weight) bends their knees; a few run for the stalls.
//   neutron star / magnetar: 3x their weight: they drop where they stand (crouched, some down on their hands, a few
//     flat), and look up from there (at the magnetar's aurora, phones up: phones keep working).
//   black hole: 16x: slammed down flat; then the ground they lie on lets go and lifts away with them, far end first.
//   the Sun: down low (2.5x), arms over their faces from the heat and light; some run back toward the shore.
import { rng, smooth, clamp, lerp } from './util.js';
import { SKIN, HAIR } from './crowd.js';
import { CAM0, YOU, FACE_YAW, STALL, STALLS, RAIL_X, CARTS, TABLES, CANOPIES, TRAFO, LANE, frameOf, TOWARD } from './layout.js';
import { WD_FLINCH, WD_SAG, WD_RUN, NS_DOWN, MAG_DOWN, BH_DOWN, bhLift } from './sched.js';
import { liftPose } from './props.js';

const TOPS = [0xffffff, 0x222222, 0xe94f37, 0x3b8ed0, 0xf6c445, 0x6dbf73, 0xff9ec4, 0x8e44ad, 0xd5d5d5, 0x16a085, 0x1b2a4a, 0xe8e2d0, 0xc0392b, 0x2e86c1, 0xff8c1a, 0x3a3a3a];
const PANTS = [0x1b2631, 0x2c3e50, 0x5d6d7e, 0xd5c4a1, 0x4a6fa5, 0x212121, 0x7f8c8d, 0x3b3b3b, 0x24365a];
export const PEOPLE = [];
const YOU_F = frameOf(YOU.x, YOU.z);
{
  const R = rng(4242);
  const OBS = [...CARTS.map((c) => [c.x, c.z, 1.3]), ...TABLES.map((t) => [t.x, t.z, 0.9]), ...CANOPIES.map((c) => [c.x, c.z, 0.45]), [TRAFO.x, TRAFO.z, 0.55]];
  const add = (x, z, o = {}) => {
    const fr = frameOf(x, z);
    // facing the Moon (out along the pier, a little right), each a little different
    const p = { x, z, f: fr.f, l: fr.l, yaw: FACE_YAW + (R() - 0.5) * 0.5, s: 0.93 + R() * 0.13, seed: R(), ph: R() * 6.28, g1: R(), g2: R(), g3: R(),
      col: [TOPS[Math.floor(R() * TOPS.length)], PANTS[Math.floor(R() * PANTS.length)], SKIN[Math.floor(R() * SKIN.length)], HAIR[Math.floor(R() * HAIR.length)], R() < 0.5], ...o };
    PEOPLE.push(p);
    return p;
  };
  const free = (x, z, gap) => !PEOPLE.some((p) => Math.hypot(p.x - x, p.z - z) < gap) && !OBS.some(([ox, oz, r]) => Math.hypot(ox - x, oz - z) < r);
  const ok = (x, z) => {
    const { f, l } = frameOf(x, z);
    if (f < 3.4) return false;                                            // the lens, and nobody behind it
    if (x > LANE.x0 && z < LANE.z) return false;                         // the carts' lane along the rail
    if (Math.hypot(x - YOU.x, z - YOU.z) < 1.25) return false;            // your own room
    if (f < 9 && Math.abs(l - YOU_F.l) < 0.75) return false;              // not right in front of you
    if (f < 7 && l > YOU_F.l - 0.4 && l < YOU_F.l + 1.6) return false;    // (keep your right side open: the sea under the Moon)
    return true;
  };
  // a few big and close on both sides of you (frame 0: people near you, pointing, filming)
  for (const [x, z, o] of [[1.55, -4.4, { phone: 1 }], [-1.75, -5.2, { point: 1 }], [-1.3, -8.4, { point: 1 }], [-2.3, -7.4, { phone: 1 }], [3.4, -8.6, {}], [0.85, -9.6, { phone: 1 }], [-1.1, -10.8, { point: 1 }]]) {
    const p = add(x, z, { near: true, ...o });
  }
  // packed on the walkway near you, thinner further out along the pier
  for (let k = 0; k < 9000 && PEOPLE.length < 520; k++) {
    const z = -3.5 - Math.pow(R(), 1.6) * 150, x = STALL.front + 0.5 + R() * (RAIL_X - 0.5 - STALL.front - 0.5);
    const dens = Math.exp(-(-z) / 70);
    if (R() > 0.25 + 0.75 * dens) continue;
    if (!ok(x, z) || !free(x, z, -z < 30 ? 0.92 : 1.05)) continue;
    const p = add(x, z);
    if (R() < 0.1) { p.s = 0.6 + R() * 0.12; p.kid = true; }
    if (!p.kid && R() < 0.16) p.phone = 1; else if (!p.kid && R() < 0.12) p.point = 1;
  }
  // a vendor behind each counter near you, facing out
  for (const s of STALLS.slice(0, 12)) {
    const p = add(STALL.front - 0.9, s.z + (R() - 0.5) * 1.4, { vendor: true });
    p.yaw = Math.PI / 2 - 0.2;
  }
}

// ---- helpers ----
const blank = () => ({ x: 0, y: 0, z: 0, yaw: 0, s: 1, walk: 0, stride: 0, sit: 0, pitch: 0, roll: 0, armL: 0, armR: 0, look: 0.12, visible: true, body: false, kneel: 0, bend: 0 });
// the calm night: looking at the Moon, swaying a little; the ones with phones hold them up; pointers point
function night(p, o, tt) {
  o.look = 0.18 + 0.06 * Math.sin(tt * 0.6 + p.ph);
  o.yaw = p.yaw + 0.05 * Math.sin(tt * 0.3 + p.ph);
  if (p.phone) o.armR = 0.95;
  if (p.point) o.armR = 1.35;
  if (p.vendor) { o.armL = 0.4; o.armR = 0.4; o.look = 0.05; }
}
// pushed down by the pull (k 0..1, in real time): posed with knees and a waist (bodies.js). mode:
//   'ns': about half go down on their hands, the rest kneel upright looking at it, a few flat;
//   'mag': kneeling, looking up at the sky, phones up;  'bh': flat on the deck, arms out past their heads
function down(p, o, k, mode) {
  if (k <= 0) return;
  o.body = true;
  const g = p.g2;
  if (mode === 'bh' || (mode === 'ns' && g < 0.12)) {
    // falling forward flat
    o.pitch = 1.47 * smooth(0, 1, k); o.y = 0.1 * k; o.kneel = 0.25 * Math.sin(Math.PI * k);
    o.armL = lerp(o.armL, 1.6, k); o.armR = lerp(o.armR, 1.55, k); o.look = lerp(o.look, 0.9, k);
    o.roll = 0.15 * (p.g3 - 0.5) * k;
    return;
  }
  const hands = mode === 'ns' ? g < 0.6 : g < 0.25;
  o.kneel = k;
  o.bend = (hands ? 1.2 : 0.22) * smooth(0.3, 1, k);
  o.armL = lerp(o.armL, hands ? 0.12 : 0.25, k); o.armR = lerp(o.armR, hands ? 0.15 : (p.phone && mode === 'mag' ? 1.0 : 0.25), k);
  o.look = lerp(o.look, hands ? 0.7 : 0.35, k);
  o.yaw = p.yaw + (p.g3 - 0.5) * 0.6 * k;
}

export function personPose(p, key, tt, v) {
  const o = blank();
  o.x = p.x; o.z = p.z; o.y = 0; o.yaw = p.yaw; o.s = p.s;
  night(p, o, v);
  const delay = p.seed * 0.25 + (p.near ? 0 : 0.08);
  if (key === 'wd') {
    // pointing and shouting as it flares (arms up); then arms over the eyes, turning away from the light
    if (tt > -0.2 && !p.vendor) { o.armR = Math.max(o.armR, 1.2 * smooth(-0.2, 0.2, tt)); o.look = 0.3; }
    const fl = smooth(WD_FLINCH + delay, WD_FLINCH + delay + 0.35, tt);
    if (fl > 0) {
      o.armL = lerp(o.armL, 1.25 + 0.2 * p.g1, fl); o.armR = lerp(o.armR, 1.15 + 0.2 * p.g2, fl);
      o.look = lerp(o.look, -0.35, fl);
      o.yaw = p.yaw + (p.g3 < 0.5 ? 1 : -1) * (0.9 + 1.2 * p.g1) * fl;
      o.pitch += 0.18 * fl;
    }
    // the pull: knees bend
    const sg = smooth(WD_SAG + delay, WD_SAG + delay + 1.2, tt);
    o.sit = 0.3 * sg; o.y -= 0.05 * sg;
    // the heat: they turn and run a few steps back toward the shore (out of the light), arms over their heads
    if (p.g1 > 0.55 && !p.vendor && p.f > 6.5) {
      const d = Math.max(0, tt - WD_RUN - p.seed * 0.8);
      const cap = Math.min(2.6, p.f - 6);
      const run = Math.min(d * 3.0, cap);
      o.z += run; o.x += (p.g3 - 0.5) * run * 0.3;
      o.yaw = (p.g3 - 0.5) * 0.4; o.walk = run / 0.8 * Math.PI + p.ph; o.stride = d > 0 && run < cap ? 1.55 : 0;
      o.sit *= d > 0 ? 0.2 : 1; o.armL = d > 0 ? 1.55 : o.armL; o.armR = d > 0 ? 1.5 : o.armR; o.look = d > 0 ? -0.2 : o.look;
      if (run >= cap && d > 0) { o.sit = 0.45; o.pitch = 0.35; }
    }
  } else if (key === 'ns' || key === 'mag') {
    const T = key === 'ns' ? NS_DOWN : MAG_DOWN;
    if (tt > -0.1) { o.look = 0.3; if (!p.vendor && p.g3 < 0.35) o.armR = Math.max(o.armR, 1.2); }
    const k = smooth(T + delay * 0.35, T + delay * 0.35 + 0.26, tt);
    if (key === 'mag') { o.look = lerp(o.look, 0.75, smooth(1.0, 2.0, tt)); if (p.phone || p.g1 > 0.7) o.armR = lerp(o.armR, 1.1, smooth(1.2, 2.0, tt)); }
    down(p, o, k, key);
  } else if (key === 'bh') {
    const k = smooth(BH_DOWN + delay * 0.15, BH_DOWN + delay * 0.15 + 0.2, tt);
    down(p, o, k, 'bh');
    const lt = tt - bhLift(p.f);
    if (lt > 0) {
      const lp = liftPose(lt, p.seed * 100, undefined, p.x, 0.5, p.z);
      o.x += lp.dx; o.y += lp.dy; o.z += lp.dz;
      o.pitch = 1.47 * (1 - smooth(0, 0.8, lt)) + lp.rx * 0.8; o.roll = lp.rz * 0.8;
      o.armL = 1.5 + 0.3 * Math.sin(tt * 7 + p.ph); o.armR = 1.5 + 0.3 * Math.sin(tt * 6 + p.ph * 2);
      o.kneel = 0.4 + 0.3 * Math.sin(tt * 5 + p.ph); o.bend = 0.3;
    }
  } else if (key === 'sun') {
    const fl = smooth(0.5 + delay, 0.9 + delay, tt);
    o.armL = lerp(o.armL, 1.25, fl); o.armR = lerp(o.armR, 1.15, fl); o.look = lerp(o.look, -0.3, fl);
    o.yaw = p.yaw + (p.g3 < 0.5 ? 1 : -1) * 1.0 * fl;
    o.sit = 0.5 * smooth(0.9 + delay, 1.6 + delay, tt);
    o.y -= 0.08 * smooth(0.9, 1.6, tt);
    if (p.g1 > 0.6 && !p.vendor && p.f > 6.5) {
      const d = Math.max(0, tt - (1.8 + p.seed * 1.5));
      const cap = Math.min(2.6, p.f - 6);
      const run = Math.min(d * 3.2, cap);
      o.z += run; o.x += (p.g3 - 0.5) * run * 0.3;
      o.yaw = (p.g3 - 0.5) * 0.4; o.walk = run / 0.85 * Math.PI + p.ph; o.stride = d > 0 && run < cap ? 1.6 : 0; o.sit = d > 0 ? 0 : o.sit;
      if (run >= cap && d > 0) { o.sit = 0.5; o.pitch = 0.35; }
    }
  }
  return o;
}
