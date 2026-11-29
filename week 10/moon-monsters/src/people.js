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
import { CAM0, YOU, FACE_YAW, STALL, STALLS, RAIL_X, CARTS, TABLES, frameOf, TOWARD } from './layout.js';
import { WD_FLINCH, WD_SAG, NS_DOWN, MAG_DOWN, BH_DOWN, bhLift } from './sched.js';
import { liftPose } from './props.js';

const TOPS = [0xffffff, 0x222222, 0xe94f37, 0x3b8ed0, 0xf6c445, 0x6dbf73, 0xff9ec4, 0x8e44ad, 0xd5d5d5, 0x16a085, 0x1b2a4a, 0xe8e2d0, 0xc0392b, 0x2e86c1, 0xff8c1a, 0x3a3a3a];
const PANTS = [0x1b2631, 0x2c3e50, 0x5d6d7e, 0xd5c4a1, 0x4a6fa5, 0x212121, 0x7f8c8d, 0x3b3b3b, 0x24365a];
export const PEOPLE = [];
const YOU_F = frameOf(YOU.x, YOU.z);
{
  const R = rng(4242);
  const OBS = [...CARTS.map((c) => [c.x, c.z, 1.3]), ...TABLES.map((t) => [t.x, t.z, 0.9])];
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
    if (Math.hypot(x - YOU.x, z - YOU.z) < 1.25) return false;            // your own room
    if (f < 9 && Math.abs(l - YOU_F.l) < 0.75) return false;              // not right in front of you
    if (f < 7 && l > YOU_F.l - 0.4 && l < YOU_F.l + 1.6) return false;    // (keep your right side open: the sea under the Moon)
    return true;
  };
  // a few big and close on both sides of you (frame 0: people near you, pointing, filming)
  for (const [x, z, o] of [[1.55, -4.4, { phone: 1 }], [-1.75, -5.2, { point: 1 }], [2.4, -6.3, { point: 1, kid: false }], [-2.3, -7.4, { phone: 1 }], [3.4, -8.6, {}], [0.85, -9.6, { phone: 1 }], [-1.1, -10.8, { point: 1 }]]) {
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
  // along the railing: leaning on it, facing the bay and the Moon
  for (let z = -12; z > -140; z -= 1.3 + R() * 1.4) {
    if (!free(RAIL_X - 0.55, z, 0.8)) continue;
    const p = add(RAIL_X - 0.55, z, { rail: true });
    p.yaw = FACE_YAW - 0.7 - R() * 0.4;
  }
  // a vendor behind each counter near you, facing out
  for (const s of STALLS.slice(0, 12)) {
    const p = add(STALL.front - 0.9, s.z + (R() - 0.5) * 1.4, { vendor: true });
    p.yaw = Math.PI / 2 - 0.2;
  }
}

// ---- helpers ----
const blank = () => ({ x: 0, y: 0, z: 0, yaw: 0, s: 1, walk: 0, stride: 0, sit: 0, pitch: 0, roll: 0, armL: 0, armR: 0, look: 0.12, visible: true });
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
// the calm night: looking at the Moon, swaying a little; the ones with phones hold them up; pointers point
function night(p, o, tt) {
  o.look = 0.18 + 0.06 * Math.sin(tt * 0.6 + p.ph);
  o.yaw = p.yaw + 0.05 * Math.sin(tt * 0.3 + p.ph);
  if (p.phone) o.armR = 0.95;
  if (p.point) o.armR = 1.35;
  if (p.rail) { o.pitch = 0.2; o.armL = 0.55; o.armR = 0.55; }
  if (p.vendor) { o.armL = 0.4; o.armR = 0.4; o.look = 0.05; }
}
// dropped by the pull: k 0..1 how far down, deep: 0 crouched .. 1 down on their hands / flat
// (the stiff low-poly legs go down into the deck: kneeling; flat ones lie forward, arms out past their heads)
function down(p, o, k, deep) {
  if (k <= 0) return;
  const flat = p.g2 < deep - 0.4;
  const hands = !flat && p.g2 < deep + 0.2;
  o.sit = lerp(o.sit, flat ? 0 : 0.12, k);
  o.pitch += (flat ? 1.48 : hands ? 0.85 : 0.38) * k;
  o.y -= (flat ? 0.0 : hands ? 0.5 : 0.44) * k;
  o.armL = lerp(o.armL, flat ? 1.55 : hands ? 0.75 : 0.3, k);
  o.armR = lerp(o.armR, flat ? 1.55 : hands ? 0.75 : 0.3, k);
  o.look = lerp(o.look, flat ? 0.75 : hands ? 0.6 : 0.3, k);
  o.stride = 0;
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
    // the pull: knees bend, some go down
    const sg = smooth(WD_SAG + delay, WD_SAG + delay + 1.2, tt);
    o.sit = 0.32 * sg + (p.g2 < 0.35 ? 0.5 * smooth(WD_SAG + 1.5, WD_SAG + 2.5, tt) : 0);
    o.y -= 0.06 * sg;
    // a few run for the stalls' shade (to their left), the near ones a short way
    if (p.g1 > 0.82 && !p.vendor && !p.rail && !p.near && p.f > 9) {
      const t0 = 1.4 + p.seed;
      const d = Math.max(0, tt - t0);
      const run = Math.min(d * 3.2, p.near ? 2.2 : 7);
      o.x -= run * 0.92; o.z += run * 0.3;
      o.yaw = -Math.PI / 2 + 0.3; o.walk = run / 0.8 * Math.PI + p.ph; o.stride = d > 0 && run < (p.near ? 2.2 : 7) ? 1.5 : 0; o.sit *= 0.3;
    }
  } else if (key === 'ns' || key === 'mag') {
    const T = key === 'ns' ? NS_DOWN : MAG_DOWN;
    if (tt > -0.1) { o.look = 0.3; if (!p.vendor && p.g3 < 0.35) o.armR = Math.max(o.armR, 1.2); }
    const k = smooth(T + delay * 0.3, T + delay * 0.3 + 0.22, tt);
    down(p, o, k, key === 'ns' ? 0.55 : 0.45);
    // the magnetar's aurora: they look up at it, phones up
    if (key === 'mag') { o.look = lerp(o.look, 0.75, smooth(1.0, 2.0, tt)); if (p.phone || p.g1 > 0.7) o.armR = lerp(o.armR, 1.1, smooth(1.2, 2.0, tt)); }
  } else if (key === 'bh') {
    const k = smooth(BH_DOWN + delay * 0.2, BH_DOWN + delay * 0.2 + 0.16, tt);
    down(p, o, k, 0.6);
    const lt = tt - bhLift(p.f);
    if (lt > 0) {
      const lp = liftPose(lt, p.seed * 100, undefined, p.x, 0.5, p.z);
      o.x += lp.dx; o.y += lp.dy; o.z += lp.dz;
      o.pitch += lp.rx * 0.8; o.roll = lp.rz * 0.8;
      o.armL = 1.5 + 0.3 * Math.sin(tt * 7 + p.ph); o.armR = 1.5 + 0.3 * Math.sin(tt * 6 + p.ph * 2);
      o.sit = 0.3 + 0.3 * Math.sin(tt * 5 + p.ph);
    }
  } else if (key === 'sun') {
    const fl = smooth(0.5 + delay, 0.9 + delay, tt);
    o.armL = lerp(o.armL, 1.25, fl); o.armR = lerp(o.armR, 1.15, fl); o.look = lerp(o.look, -0.3, fl);
    o.yaw = p.yaw + (p.g3 < 0.5 ? 1 : -1) * 1.0 * fl;
    o.sit = 0.55 * smooth(0.9 + delay, 1.6 + delay, tt);
    o.y -= 0.08 * smooth(0.9, 1.6, tt);
    if (p.g1 > 0.7 && !p.vendor && !p.rail && !p.near) {
      const d = Math.max(0, tt - (2.0 + p.seed * 2));
      const run = Math.min(d * 3.4, Math.max(0, p.f - 6.5));
      o.z += run; o.x += (p.x > 2 ? 1 : -1) * run * 0.15;
      o.yaw = 0; o.walk = run / 0.85 * Math.PI + p.ph; o.stride = d > 0 ? 1.6 : 0; o.sit = 0;
      if (run >= p.f - 6.5) o.stride = 0;
    }
  }
  return o;
}
