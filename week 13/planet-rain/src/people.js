// The people. Fix pass (Dec 16):
//  - HEROES: three jointed figures (you.js) on the pavement 3-5 m ahead, FACING you, coming toward the shelter with
//    umbrellas; what each world does to them is close and big (their umbrellas eaten to rags, frosted, punched; they run
//    into the shelter and to the doorways, grab diamonds, run with coats over their heads, are knocked flat and slide).
//  - NEAR: the two in the shelter with you, a head and shoulder in each lower corner; they never hold still (each world
//    is a list of actions ~1.2-2 s long: point, duck, grab each other, pull back, cover, look up).
//  - the background crowd (crowd2.js, which never lets a limb under the ground) from ~7 m on.
// Everything is a pure function of the world's local time t (and video time v for the beats in timeline.js B).
import * as THREE from 'three';
import { makeCrowd } from './crowd2.js';
import { makeUmbrellas, SHAFT } from './umbrella.js';
import { makeYou } from './you.js';
import { STREET, NEAR, HEROES, doorFor, CART, BUS, CAM, KERB, ROAD1 } from './layout.js';
import { B, LAND, stormD } from './timeline.js';
import { clamp, smooth, lerp, wobble } from './util.js';

const PAVE = 0.12;
export const groundY = (x) => (x < KERB || x > ROAD1 ? PAVE : 0);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function go(ax, az, bx, bz, t0, sp, t) {
  const L = Math.hypot(bx - ax, bz - az);
  const tt = Math.max(0, t - t0);
  const d = Math.min(L, tt < 0.4 ? sp * tt * tt / 0.8 : sp * (tt - 0.2));
  const k = L > 1e-3 ? d / L : 1;
  return { x: lerp(ax, bx, k), z: lerp(az, bz, k), yaw: Math.atan2(bx - ax, bz - az), moving: d < L - 0.01 && tt > 0, done: d >= L - 0.01, d, L };
}
// a path through several points at speed sp from t0: position, heading, moving?
function path(pts, t0, sp, t) {
  let tt = Math.max(0, t - t0) * sp;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (tt <= L || i + 2 === pts.length) {
      const k = Math.min(1, tt / Math.max(L, 1e-3));
      return { x: lerp(ax, bx, k), z: lerp(az, bz, k), yaw: Math.atan2(bx - ax, bz - az), moving: t > t0 && tt < L, done: tt >= L && i + 2 === pts.length };
    }
    tt -= L;
  }
}

// ---- the near pair's actions (hand targets in the figure's own frame: +z forward, -x its right, y up) ----
const ACT = {
  idle: { head: [0.05, 0], hr: [-0.22, 0.88, 0.06], hl: [0.22, 0.88, 0.06] },
  look: { head: [-0.9, 0.15], hr: [-0.22, 0.9, 0.08], hl: [0.2, 0.95, 0.12], hunch: -0.08 },
  point: { head: [-0.25, 0.1], hr: [-0.1, 1.62, 0.42], hl: [0.22, 0.9, 0.08] },
  pointL: { head: [-0.25, -0.1], hr: [-0.22, 0.9, 0.08], hl: [0.08, 1.6, 0.42] },
  duck: { head: [0.55, 0], hr: [-0.09, 1.32, 0.14], hl: [0.09, 1.32, 0.14], sink: 0.22, hunch: 0.55 },
  cover: { head: [0.25, 0], hr: [-0.07, 1.36, 0.2], hl: [0.07, 1.36, 0.2], hunch: 0.15 },
  back: { head: [0.1, 0.3], hr: [-0.16, 1.28, 0.32], hl: [0.16, 1.32, 0.3], shiftZ: 0.26, lean: -0.14 },
  reach: { head: [-0.2, 0], hr: [-0.1, 1.28, 0.5], hl: [0.22, 0.9, 0.08] },
  jerk: { head: [0.4, 0.2], hr: [-0.04, 1.18, 0.14], hl: [0.04, 1.15, 0.16], shiftZ: 0.22, lean: -0.12, hunch: 0.2 },
  grab: { head: [0.0, 0.5], grab: true, hl: [0.2, 1.05, 0.2] },
  flinch: { head: [0.35, 0.2], hr: [-0.1, 1.3, 0.2], hl: [0.12, 1.25, 0.18], sink: 0.1, hunch: 0.3 },
};
const SCRIPT = {
  venus: [[[-2, 'idle'], [0.2, 'point'], [2.6, 'back'], [4.0, 'grab'], [5.7, 'flinch'], [7.4, 'look'], [9.3, 'duck']],
    [[-2, 'look'], [1.0, 'cover'], [2.6, 'flinch'], [4.2, 'pointL'], [5.8, 'duck'], [7.4, 'look'], [9.2, 'cover']]],
  titan: [[[-1, 'look'], [1.6, 'reach'], [3.05, 'jerk'], [4.6, 'grab'], [5.95, 'back'], [7.6, 'look']],
    [[-1, 'pointL'], [1.8, 'look'], [3.15, 'grab'], [4.5, 'pointL'], [6.0, 'cover'], [7.6, 'look']]],
  neptune: [[[-1, 'flinch'], [1.2, 'point'], [2.6, 'duck'], [3.9, 'grab'], [5.2, 'point'], [6.55, 'duck'], [7.7, 'look']],
    [[-1, 'cover'], [1.6, 'look'], [3.0, 'duck'], [4.4, 'pointL'], [6.55, 'duck'], [7.8, 'look']]],
  iron: [[[-1, 'back'], [1.5, 'cover'], [3.0, 'point'], [4.4, 'grab'], [5.95, 'duck'], [7.4, 'look']],
    [[-1, 'cover'], [1.2, 'back'], [2.8, 'grab'], [4.2, 'pointL'], [5.95, 'duck'], [7.5, 'look']]],
  glass: [[[-1, 'point'], [1.8, 'cover'], [3.3, 'grab'], [4.9, 'duck'], [6.5, 'cover'], [8.0, 'duck']],
    [[-1, 'look'], [1.4, 'grab'], [3.0, 'cover'], [4.6, 'duck'], [6.3, 'grab'], [8.4, 'duck']]],
};

export function makePeople(scene, parts) {
  const N = STREET.length, NH = HEROES.length;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  const crowd = makeCrowd(scene, N, mat, { castShadow: false });
  STREET.forEach((p, i) => crowd.color(i, p.shirt, p.pants, p.skin, p.hair));
  const umb = makeUmbrellas(scene, N + NH);
  STREET.forEach((p, i) => umb.color(i, p.umbCol, p.seed));
  HEROES.forEach((h, j) => umb.color(N + j, h.umb, 0.3 + j * 0.21));
  const near = NEAR.map((n) => { const f = makeYou(scene, { hoodie: n.hoodie, jeans: n.jeans, skin: n.skin, hair: n.hair }); f.root.scale.setScalar(n.s); return { ...n, f }; });
  const heroes = HEROES.map((h) => { const f = makeYou(scene, { hoodie: h.hoodie, jeans: h.jeans, skin: h.skin, hair: h.hair }); f.root.scale.setScalar(h.s); return { ...h, f }; });

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), S1 = new THREE.Vector3(1, 1, 1);
  // crowd umbrella in the raised hand (crowd2: the armR arm at +0.215, raised by armR)
  function umbrellaAt(x, y, z, yaw, armR) {
    const a = armR * 1.45;
    const hx = 0.215, hy = 1.4 - 0.6 * Math.cos(a), hz = 0.6 * Math.sin(a);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    E.set(0.1, yaw, -0.12); Q.setFromEuler(E);
    const up = V3(0, SHAFT - 0.12, 0).applyQuaternion(Q);
    return M.compose(V3(x + hx * c + hz * s + up.x, y + hy + up.y, z - hx * s + hz * c + up.z), Q, S1).clone();
  }
  function umbrellaDropped(x, y, z, seed, k) {
    E.set(lerp(0.1, 1.4, k), seed * 6.28, lerp(0, 0.3, k)); Q.setFromEuler(E);
    return M.compose(V3(x + 0.35 * k, y + lerp(1.95, 0.46, k * k), z + 0.2 * k), Q, S1).clone();
  }
  // a jointed figure's frame: body centre (cx, cz) on the ground, facing yaw; to world, and the root placed accordingly
  const placeFig = (f, s, cx, cy, cz, yaw, extra = null) => {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    f.root.position.set(cx - 0.105 * s * c, cy, cz + 0.105 * s * sn);
    if (extra) f.root.rotation.set(extra.rx || 0, yaw, extra.rz || 0, 'YXZ'); else f.root.rotation.set(0, yaw, 0, 'YXZ');
    f.root.updateMatrixWorld(true);
  };
  // after posing a jointed figure: lift it so its lowest point (a shoe, a knee, a hand) sits on the ground, never under it
  const BB = new THREE.Box3();
  const groundFix = (f, gx) => {
    f.root.updateMatrixWorld(true);
    let lo = 1e9;
    f.root.traverse((o) => { if (o.isMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); BB.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); lo = Math.min(lo, BB.min.y); } });
    const d = groundY(gx) + 0.004 - lo;
    if (d > 0) { f.root.position.y += d; f.root.updateMatrixWorld(true); }
  };
  const toW = (f, s, lp) => V3(lp[0] / s + 0.105, lp[1] / s, lp[2] / s).applyMatrix4(f.root.matrixWorld);
  // a run / walk cycle for a jointed figure: amp 0 standing .. 1 running
  const gait = (ph, amp) => ({ lift: [Math.max(0, Math.sin(ph)) * 0.16 * amp, Math.max(0, -Math.sin(ph)) * 0.16 * amp],
    fz: [0.2 * amp * Math.cos(ph), -0.2 * amp * Math.cos(ph)], swing: 0.45 * amp * Math.sin(ph), lean: 0.1 * amp });

  // ---- the background crowd, per world ----
  function venus(p, t, v) {
    const tRun = B.venusRun + 0.3 + p.seed * 2.6 + Math.max(0, -p.z - 15) * 0.012;
    const acid0 = clamp(0.2 + 0.15 * p.seed + 0.6 * smooth(-1 + p.seed, tRun + 0.5, v), 0, 0.9);
    let x = p.x, z = p.z, yaw = p.yaw, walk = t * 6 + p.seed * 6, stride = p.walk ? 0.8 : 0.15, armL = 0.15, armR = p.umb ? 0.62 : 0.2, look = 0.3 * Math.sin(t + p.seed * 9), pitch = 0;
    if (p.walk) z = p.z + Math.cos(p.yaw) * 1.0 * (t - 0.6);
    let ub = p.umb ? { m: umbrellaAt(x, groundY(x), z, yaw, armR), d: [acid0, 0, 0, 0] } : null;
    if (v >= tRun) {
      const d = doorFor(p);
      const r = go(x, z, d.x, d.z, tRun, 4.2 + p.seed * 1.2, v);
      x = r.x; z = r.z; yaw = r.yaw; walk = (v - tRun) * 11 + p.seed * 6; stride = r.moving ? 1.6 : 0.2;
      armL = 1.55; armR = 1.55; look = 0; pitch = r.moving ? 0.12 : 0.05;
      if (r.done) { yaw = Math.PI / 2 * (d.x < 6 ? 1 : -1) + 0.3 * Math.sin(t * 1.3 + p.seed * 7); armL = 1.2 + 0.3 * Math.sin(t * 2 + p.seed); armR = 0.4; }
      ub = p.umb && p.seed < 0.5 ? { m: umbrellaDropped(p.x, groundY(p.x), p.z, p.seed, smooth(tRun - 0.05, tRun + 0.45, v)), d: [Math.min(1, acid0 + 0.4 * smooth(tRun, tRun + 2, v)), 0, 0, 0] } : null;
    }
    return { x, z, yaw, walk, stride, armL, armR, look, pitch, ub, vis: true };
  }
  function titan(p, t, v) {
    let x = p.x, z = p.z, yaw = p.yaw, walk = 0, stride = 0.1, armL = 0.15, armR = p.umb ? 0.62 : 0.15, look = 0, pitch = 0;
    if (p.walk) { const k = Math.min(t, 1.0); z = p.z + Math.cos(p.yaw) * 1.0 * (k - 0.5 * k * k); walk = k * 6; stride = 0.9 * (1 - k) + 0.1; }
    look = smooth(0.7 + p.seed, 1.6 + p.seed, t) * (0.8 + 0.2 * Math.sin(t * 1.7 + p.seed * 5));
    armL = 0.15 + smooth(1.2 + p.seed * 1.5, 2.0 + p.seed * 1.5, t) * 0.65 * (p.seed > 0.4 ? 1 : 0.2);
    const th = 0.5 + p.seed * 2.5, ts = 4.4 + p.seed * 1.4;
    const frost = smooth(th, th + 2.2, t) * 0.95;
    let ub = p.umb ? { m: umbrellaAt(x, groundY(x), z, yaw, armR), d: [0, frost, 0, 0] } : null;
    const fireT = B.titanFire - LAND.titan;
    const tRun = fireT - 0.3 + Math.min(1.6, Math.hypot(p.x - CART.x, p.z - CART.z) * 0.05) + p.seed * 0.2;
    if (t > tRun) {
      const d = doorFor(p);
      const r = go(x, z, d.x, d.z + 2, tRun, 5.2, t);
      x = r.x; z = r.z; yaw = r.yaw; walk = (t - tRun) * 12 + p.seed * 6; stride = r.moving ? 1.7 : 0.2; look = 0;
      armL = 1.2; armR = p.umb ? 0.62 : 1.2; pitch = r.moving ? 0.15 : 0.05;
      if (p.umb) ub = t > ts ? null : { m: umbrellaAt(x, groundY(x), z, yaw, armR), d: [0, frost, 0, 0] };
      if (r.done) { yaw = Math.PI / 2 * (d.x < 6 ? 1 : -1) + 0.3 * Math.sin(t * 1.5 + p.seed * 3); armL = 0.3 + 0.9 * smooth(0, 1, Math.sin(t * 2 + p.seed)); }
    }
    return { x, z, yaw, walk, stride, armL, armR, look, pitch, ub, vis: true };
  }
  function neptune(p, t, v) {
    let x = p.x, z = p.z, yaw = p.yaw, walk = t * 9 + p.seed * 6, stride = 0.7 * smooth(0.4, 0.8, t) + 0.1, armL = 0.5 * smooth(0.5, 1.0, t), armR = p.umb ? 0.62 : 0.2, look = -0.35, pitch = 0, y = 0, sit = 0;
    y = Math.max(0, Math.sin((t * 3.1 + p.seed * 5) * Math.PI)) * 0.16 * smooth(0.4, 0.8, t);
    x += 0.35 * Math.sin(t * 2.3 + p.seed * 7) * smooth(0.4, 1.0, t);
    z += 0.25 * Math.cos(t * 1.9 + p.seed * 3) * smooth(0.4, 1.0, t);
    const holes = smooth(0.3, 2.8, t - p.seed * 0.4);
    let ub = p.umb ? { m: umbrellaAt(x, groundY(x) + y, z, yaw, armR), d: [0, 0, holes, 0] } : null;
    const tv = B.nepVolley - LAND.neptune + p.seed * 0.5;
    if (t > tv) {
      const farSide = p.x > 12;
      const tgt = farSide || p.z < -30 ? doorFor(p) : { x: 3.7 + p.seed * 0.4, z: clamp(BUS.z + 5 - p.seed * 10, -32, -21) };
      const r = go(p.x, p.z, tgt.x, tgt.z, tv, 5.0 + p.seed, t);
      x = r.x; z = r.z; yaw = r.yaw; walk = (t - tv) * 12 + p.seed * 6; stride = r.moving ? 1.7 : 0.2; y = 0; sit = 0;
      armL = 1.55; armR = 1.55; look = 0; pitch = r.moving ? 0.2 : 0.05;
      ub = null;
      if (r.done && !farSide && tgt.x > 3) {
        // the dive: forward onto the road beside the bus, then crawl under it
        const td = r.L / (5.0 + p.seed) + tv + 0.2;
        const k = smooth(0, 0.35, t - td);
        pitch = lerp(0.2, Math.PI / 2 - 0.05, k);
        yaw = Math.PI / 2; x += 0.9 * k + 0.5 * smooth(0.4, 2.5, t - td); armL = lerp(1.55, 1.7, k) + 0.2 * Math.sin(t * 6 + p.seed); armR = armL; stride = 0.3 * k;
      } else if (r.done) { yaw = Math.PI / 2 * (tgt.x < 6 ? 1 : -1); armL = 1.5; armR = 1.3 + 0.2 * Math.sin(t * 3); sit = 0.4; }
    }
    return { x, z, yaw, walk, stride, armL, armR, look, pitch, ub, vis: true, y, sit };
  }
  function iron(p, t, v) {
    // most are inside; one in five runs from one doorway to the next with a coat over the head
    if (p.seed > 0.22 || p.x > 12) return { vis: false };
    const t0 = 0.3 + p.seed * 25 % 5;
    const a = { x: -1.6, z: p.z }, b = { x: -1.6, z: p.z + 4 + p.seed * 6 };
    const r = go(a.x, a.z, b.x, b.z, t0, 4.6, t);
    if (t < t0 || r.done) return { vis: false };
    return { x: r.x + 0.4 * Math.sin(r.d * 0.7), z: r.z, yaw: r.yaw, walk: (t - t0) * 12, stride: 1.6, armL: 1.6, armR: 1.6, look: 0, pitch: 0.18, ub: null, vis: true };
  }
  function glass(p, t, v) {
    // they run toward you with the storm behind them; once it reaches them they're knocked flat and slide along
    const D = stormD(v);
    const near = -p.z;
    const tRun = Math.max(0.5 + p.seed * 1.5, (near + 25 - (D - 5)) * 0) ;
    const runT = 0.4 + p.seed * 1.2 + Math.max(0, (near - 8) * 0.02);
    const d = doorFor(p);
    const target = { x: p.x < 6 ? -1.5 : 15.5, z: Math.min(-6.5, p.z + 5 + p.seed * 6) };
    const r = go(p.x, p.z, target.x, target.z, runT, 4.8 + p.seed, t);
    let x = r.x, z = r.z, yaw = r.moving ? r.yaw : Math.PI, walk = (t - runT) * 12 + p.seed * 6, stride = r.moving ? 1.6 : 0.3;
    let pitch = r.moving ? 0.25 : 0.35, armL = 1.55, armR = 1.4 + 0.2 * Math.sin(t * 4 + p.seed), sit = r.moving ? 0 : 0.45, roll = 0;
    if (t < runT) { yaw = Math.PI + 0.4 * (p.seed - 0.5); stride = 0.3; pitch = 0.1; armL = 1.3; armR = 0.6; sit = 0; walk = t * 4; }
    // knocked flat: the front reaches them -> they go down forward and slide along the ground with the wind
    const hitT = (() => { for (let k = 0; k < 60; k++) { const tt = k * 0.2; if (stormD(LAND.glass + tt) < near + 1.5) return tt; } return 99; })();
    if (t > hitT) {
      const k = smooth(hitT, hitT + 0.3, t), s = t - hitT;
      pitch = lerp(pitch, Math.PI / 2, k); sit = 0; stride = 0.2; yaw = 0;
      z = z + 6 * (1 - Math.exp(-s / 0.6)); roll = 0.3 * Math.sin(s * 5);
      armL = 1.6; armR = 1.6;
    }
    if (-z < 1.5) return { vis: false };
    return { x, z, yaw, walk, stride, armL, armR, look: 0, pitch, sit, roll, ub: null, vis: true };
  }

  // ---- the three coming at you ----
  function heroPose(h, j, key, t, v) {
    const f = h.f, s = h.s;
    const q = { head: [0, 0], curl: 0.6 };
    let cx = h.x, cz = h.z, yaw = 0, cy = groundY(h.x), extra = null;
    let umbD = null, umbM = null, hold = 'umb', run = 0, ph = 0;
    const N0 = N + j;
    if (key === 'venus') {
      const acidOf = (a, b) => smooth(a, b, v);
      if (j === 0) {
        // frame 0: running at you under a smoking, holed umbrella; it rots to rags, she lets go and runs into the shelter
        const p = path([[1.2, -5.6], [1.0, -3.45]], -1.2, 1.5, v);
        cx = p.x; cz = p.z; run = p.moving ? 0.8 : 0; ph = v * 9;
        const tDrop = B.venusRibs - 0.3;
        umbD = [0.42 + 0.46 * acidOf(-0.6, tDrop), 0, 0, 0];
        q.head = [-0.55 * smooth(0.6, 1.4, v), 0.15];
        if (v > tDrop) {
          const r = path([[1.0, -3.45], [0.7, -2.4], [0.2, -1.2], [-0.4, 0.2]], tDrop + 0.25, 4.0, v);
          cx = r.x; cz = r.z; yaw = r.yaw; run = r.moving ? 1 : 0; ph = v * 12; hold = 'head';
          umbM = umbrellaDropped(1.0, cy, -3.5, 0.3, smooth(tDrop, tDrop + 0.5, v)); umbD = [0.88 + 0.12 * smooth(tDrop, tDrop + 2, v), 0, 0, 0];
          if (r.done) return hideFig(f, N0, umbM, umbD);
        }
      } else {
        const z0 = h.z - 1.2 * (j === 1 ? 1 : 0.8);
        const p = path([[h.x, z0], [h.x, h.z]], -1.2, 0.9, v);
        cx = p.x; cz = p.z; run = p.moving ? 0.35 : 0; ph = v * 6 + j;
        const tDrop = B.venusRun + (j === 1 ? 0.3 : 1.3);
        umbD = [clamp(0.25 + 0.6 * acidOf(-0.8, tDrop + 0.5), 0, 0.86), 0, 0, 0];
        q.head = [-0.4 * Math.max(0, Math.sin(v * 1.3 + j)), 0.2 * Math.sin(v * 0.9 + j)];
        if (v > tDrop) {
          const pts = j === 1 ? [[cx, cz], [-1.0, cz - 0.6], [-1.6, cz - 1.5]] : [[cx, cz], [1.4, -3.0], [2.3, -1.5], [2.6, 0.3]];
          const r = path(pts, tDrop + 0.2, 4.2, v);
          cx = r.x; cz = r.z; yaw = r.yaw; run = r.moving ? 1 : 0; ph = v * 12 + j; hold = 'head';
          umbM = umbrellaDropped(h.x, cy, h.z, 0.5 + j * 0.2, smooth(tDrop, tDrop + 0.5, v)); umbD = [Math.min(1, umbD[0] + 0.3 * smooth(tDrop, tDrop + 2, v)), 0, 0, 0];
          if (r.done) return hideFig(f, N0, umbM, umbD);
        }
      }
    } else if (key === 'titan') {
      cz = h.z + 0.2; ph = t * 2 + j;
      q.head = [-0.85 * smooth(0.6 + j * 0.3, 1.3 + j * 0.3, t), 0.2 * Math.sin(t * 0.7 + j)];
      const frost = smooth(0.6 + j, 2.6 + j, t);
      umbD = [0, frost, 0, 0];
      const tc = B.titanCatch - LAND.titan;
      if (j === 1) {
        hold = 'free';
        // her hand out, palm up; the drop lands in it: it jerks back to her chest, white with frost
        const out = smooth(1.4, 2.2, t) * (1 - smooth(tc + 0.03, tc + 0.18, t));
        const back = smooth(tc + 0.03, tc + 0.18, t);
        q.holdR = toWorldLocal(f, s, cx, cz, yaw, lerp(-0.2, -0.08, out), lerp(0.95, 1.25, out), lerp(0.15, 0.55, out));
        if (back > 0) { q.holdR = toWorldLocal(f, s, cx, cz, yaw, -0.05, 1.22, 0.16); q.head = [0.35, 0.3]; q.lean = -0.12 * back; q.hunch = 0.2 * back; }
        f.setRim(...(t > tc ? [0.2, 0.24, 0.3] : [0, 0, 0]));
      }
      if (j === 2) {
        // he drops his frozen umbrella: it shatters like glass on the pavement
        const td = 4.2;
        if (t > td) { hold = 'free'; umbM = umbrellaDropped(h.x, cy, h.z, 0.7, smooth(td, td + 0.45, t)); umbD = [0, t > td + 0.45 ? 2 : frost, 0, 0]; q.head = [0.4, 0]; }
        if (t > td + 0.45 && t < td + 2) {
          const dt = t - td - 0.45;
          for (let k = 0; k < 26; k++) {
            const a = k * 2.4, r0 = 0.1 + 0.35 * ((k * 0.37) % 1), sp = 0.8 + 1.6 * ((k * 0.61) % 1);
            const yy = Math.max(cy + 0.01, cy + 0.15 + 1.4 * dt - 4.9 * dt * dt);
            const dd = Math.min(dt, 0.6);
            parts.piece(h.x + 0.35 + Math.cos(a) * (r0 + sp * dd), yy, h.z + 0.2 + Math.sin(a) * (r0 + sp * dd), a + dd * 8, k, dd * 6, 0.09, 0.006, 0.07, [0.85, 0.9, 0.98]);
          }
        }
      }
      // the fire: all three turn and run
      const fireT = B.titanFire - LAND.titan;
      const tr = fireT - 0.15 + j * 0.12;
      if (t > tr) {
        const pts = j === 0 ? [[cx, cz], [0.6, -2.3], [-0.4, 0.2]] : j === 1 ? [[cx, cz], [-1.6, cz + 0.4]] : [[cx, cz], [1.6, -3.6], [2.6, 0.3]];
        const r = path(pts, tr + 0.1, 5.2, t);
        cx = r.x; cz = r.z; yaw = r.yaw; run = r.moving ? 1 : 0; ph = t * 12 + j; hold = j === 0 && t < fireT + 2 ? 'umbRun' : 'head';
        if (j === 1) f.setRim(0.2, 0.24, 0.3);
        if (r.done) return hideFig(f, N0, umbM, umbD);
      }
    } else if (key === 'neptune') {
      cz = h.z + 0.15; ph = t * 2;
      umbD = [0, 0, smooth(0.3, 2.6, t), 0];
      // the stones: first a grab at one (down, up, a look at the glowing thing), then cover up and run for the bus
      const tg = 0.7 + j * 0.35;
      const g = smooth(tg, tg + 0.35, t) * (1 - smooth(tg + 0.55, tg + 0.9, t));
      const look = smooth(tg + 0.6, tg + 0.9, t);
      if (t > tg) hold = 'free';
      if (g > 0) { q.sink = 0.42 * g; q.hunch = 0.75 * g; q.holdR = toWorldLocal(f, s, cx, cz, yaw, -0.15, lerp(1.0, 0.2, g), lerp(0.2, 0.45, g)); q.head = [0.7 * g, 0]; }
      if (look > 0 && g < 0.5) { q.holdR = toWorldLocal(f, s, cx, cz, yaw, -0.1, 1.35, 0.35); q.head = [0.25, -0.1]; q.hunch = 0.1; }
      if (t > tg) umbM = umbrellaDropped(h.x, cy, h.z, 0.4 + j * 0.2, smooth(tg - 0.05, tg + 0.4, t));
      const tv = B.nepVolley - LAND.neptune + j * 0.2;
      if (t > tv) {
        const r = path([[cx, cz], [1.5 - 0.08 * j, cz - 1.2], [1.52 - 0.08 * j, -11.2 - 0.6 * j], [3.7, BUS.z + 7 - j]], tv, 5.6, t);
        cx = r.x; cz = r.z; yaw = r.yaw; run = r.moving ? 1 : 0; ph = t * 12 + j; hold = 'head';
        if (r.done) {
          // the dive: flat onto the road beside the bus, then pulling yourself under
          const td = tv + 3.2;
          const k = smooth(td, td + 0.35, t);
          extra = { rx: lerp(0.2, Math.PI / 2 - 0.05, k) };
          cy = lerp(0, 0.16, k); yaw = Math.PI / 2; cx += 0.4 * smooth(td + 0.3, td + 2.5, t); run = 0;
        }
      }
    } else if (key === 'iron') {
      // with coats over their heads, from one doorway to the next, across the pavement in front of you
      const plans = [[[2.2, -3.2], [0.6, -3.9], [-1.6, -5.2]], [[-1.6, -11], [-0.2, -7.0], [0.4, -3.4], [-0.4, -1.0]], [[-1.6, -15], [-0.8, -10.5], [-1.6, -7.5]]];
      const t0 = [0.9, 2.5, 4.3][j];
      if (t < t0) return hideFig(f, N0, null);
      const r = path(plans[j], t0, 4.6, t);
      if (r.done) return hideFig(f, N0, null);
      cx = r.x; cz = r.z; cy = groundY(cx); yaw = r.yaw; run = 1; ph = t * 12 + j; hold = 'head';
    } else {
      // the glass storm: they run at you and past you, bent double; the second is knocked flat and slides along
      const plans = [[[h.x, h.z - 1], [0.9, -2.6], [0.0, -1.0], [-0.6, 0.4]], [[h.x, h.z - 2], [h.x + 0.2, -3.6]], [[h.x, h.z - 3], [1.3, -3.2], [2.4, -1.4], [2.7, 0.5]]];
      const t0 = [1.2, 2.6, 3.8][j];
      const r = path(plans[j], t0, 4.2, t);
      cx = r.x; cz = r.z; yaw = r.moving ? r.yaw : Math.PI; run = r.moving ? 1 : 0.2; ph = t * 12 + j; hold = 'head';
      q.hunch = 0.35;
      if (t < t0) { yaw = Math.PI + 0.3; run = 0.2; ph = t * 3 + j; }
      if (j === 1 && t > t0 + 0.55) {
        // knocked flat on her front and slid along the pavement toward you
        const s2 = t - t0 - 0.55, k = smooth(0, 0.3, s2);
        extra = { rx: lerp(0, Math.PI / 2 - 0.05, k) };
        yaw = 0; cy = groundY(cx) + 0.16 * k; cz = -3.6 + 1.3 * (1 - Math.exp(-s2 / 0.7)); run = 0;
      }
      if (j !== 1 && r.done) return hideFig(f, N0, null);
    }
    // ---- pose it ----
    const gt = gait(ph, run);
    q.lift = gt.lift; q.fz = gt.fz; q.swing = gt.swing; q.lean = (q.lean || 0) + gt.lean;
    placeFig(f, s, cx, cy, cz, yaw, extra);
    if (hold === 'umb' || hold === 'umbRun') {
      const G = toW(f, s, [-0.14, 1.18, 0.3]);
      q.holdR = G; q.poleR = toW(f, s, [-0.6, 0.7, -0.1]); q.curlR = 1;
      E.set(-0.12, yaw, 0.05); Q.setFromEuler(E);
      const up = V3(0, SHAFT - 0.12, 0).applyQuaternion(Q);
      umbM = M.compose(G.clone().add(up), Q, S1).clone();
      if (hold === 'umbRun') umbD = umbD || [0, 1, 0, 0];
    } else if (hold === 'head') {
      q.holdR = toW(f, s, [-0.1, 1.72, 0.08]); q.holdL = toW(f, s, [0.1, 1.72, 0.08]);
      q.poleR = toW(f, s, [-0.7, 1.4, 0.2]); q.poleL = toW(f, s, [0.7, 1.4, 0.2]);
      q.hunch = (q.hunch || 0) + 0.2; q.head = [0.35, 0];
    }
    f.pose(q);
    groundFix(f, cx);
    if (umbM) umb.set(N0, umbM, umbD || [0, 0, 0, 0], true); else umb.set(N0, M, [0, 0, 0, 0], false);
    // smoke off an acid-eaten umbrella
    if (key === 'venus' && umbM && umbD[0] > 0.05 && umbD[0] < 0.99) {
      const apex = V3(0, 0, 0).setFromMatrixPosition(umbM);
      for (let k = 0; k < 8; k++) {
        const ph2 = (((v + 1.2) * 0.9 + k / 8 + j * 0.3) % 1);
        parts.puff(apex.x + Math.sin(k * 2.1 + j * 9) * 0.32, apex.y - 0.1 + ph2 * 1.1, apex.z + Math.cos(k * 1.7 + j) * 0.32, 0.1 + ph2 * 0.45, 1.0, 0.96, 0.82, 0.5 * (1 - ph2), 0, k * 0.17 + j);
      }
    }
    return f;
  }
  // a figure-local point (metres, its own frame) for a figure about to be placed at (cx, cz, yaw)
  function toWorldLocal(f, s, cx, cz, yaw, lx, ly, lz) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    return V3(cx + lx * c + lz * sn, groundY(cx) + ly, cz - lx * sn + lz * c);
  }
  function hideFig(f, n0, um, ud) {
    f.root.visible = false;
    if (um) umb.set(n0, um, ud || [0, 0, 0, 0], true); else umb.set(n0, M, [0, 0, 0, 0], false);
    return f;
  }

  // ---- the pair in the shelter ----
  function nearPose(n, j, key, t, v) {
    const f = n.f, s = n.s, partner = near[1 - j];
    const list = SCRIPT[key][j];
    let i = 0; while (i + 1 < list.length && t >= list[i + 1][0]) i++;
    const cur = ACT[list[i][1]], prev = ACT[list[Math.max(0, i - 1)][1]];
    const k = i === 0 ? 1 : smooth(list[i][0], list[i][0] + 0.35, t);
    const mixN = (a, b) => lerp(a ?? 0, b ?? 0, k);
    const bob = wobble(t * 1.3, j * 7 + 3);
    const shiftZ = mixN(prev.shiftZ, cur.shiftZ) + 0.03 * bob;
    const yaw = Math.PI + n.yaw + 0.12 * wobble(t * 0.6, j * 5);
    placeFig(f, s, n.x, groundY(n.x), n.z + shiftZ, yaw);
    const hand = (A, side) => {
      if (A.grab) {
        // grab the other one's near arm
        const me = V3(n.x, groundY(n.x) + 1.15, n.z), to = V3(partner.x, groundY(partner.x) + 1.15, partner.z).sub(me).normalize();
        const p = me.clone().addScaledVector(to, 0.5);
        return side === (j === 0 ? 'r' : 'l') ? p : toW(f, s, side === 'r' ? [-0.2, 1.0, 0.15] : A.hl);
      }
      return toW(f, s, side === 'r' ? A.hr : A.hl);
    };
    const hr = hand(prev, 'r').lerp(hand(cur, 'r'), k), hl = hand(prev, 'l').lerp(hand(cur, 'l'), k);
    const q = {
      head: [mixN(prev.head[0], cur.head[0]) + 0.08 * bob, mixN(prev.head[1], cur.head[1]) + 0.15 * wobble(t * 0.8, j)],
      hunch: 0.18 + mixN(prev.hunch, cur.hunch), sink: 0.05 + mixN(prev.sink, cur.sink), lean: mixN(prev.lean, cur.lean),
      holdR: hr, holdL: hl, poleR: toW(f, s, [-0.6, 0.8, -0.2]), poleL: toW(f, s, [0.6, 0.8, -0.2]), curl: 0.5,
      lift: [0.03 * Math.max(0, Math.sin(t * 2.1 + j)), 0.03 * Math.max(0, -Math.sin(t * 2.1 + j))],
    };
    f.pose(q);
    groundFix(f, n.x);
  }

  const DBG = { crowdLow: [], figLow: [], rest: [] };
  const box = new THREE.Box3();
  return {
    near, heroes, crowd,
    update(key, t, v) {
      DBG.rest.length = 0;
      for (let i = 0; i < N; i++) {
        const p = STREET[i];
        let q;
        if (key === 'venus') q = venus(p, t, v);
        else if (key === 'titan') q = titan(p, t, v);
        else if (key === 'neptune') q = neptune(p, t, v);
        else if (key === 'iron') q = iron(p, t, v);
        else q = glass(p, t, v);
        if (!q.vis) { crowd.pose(i, { visible: false }); umb.set(i, M, [0, 0, 0, 0], false); continue; }
        if (!q.stride && !q.armL && !q.armR && !q.pitch && !q.look && !q.sit) DBG.rest.push(i);
        crowd.pose(i, { x: q.x, y: groundY(q.x) + (q.y || 0), z: q.z, yaw: q.yaw, walk: q.walk, stride: q.stride, sit: q.sit || 0, pitch: q.pitch, roll: q.roll || 0, armL: q.armL, armR: q.armR, look: q.look, ground: groundY(q.x) });
        if (q.ub) umb.set(i, q.ub.m, q.ub.d, true); else umb.set(i, M, [0, 0, 0, 0], false);
      }
      for (const h of heroes) { h.f.root.visible = true; h.f.setRim(0, 0, 0); }
      heroes.forEach((h, j) => heroPose(h, j, key, t, v));
      crowd.commit(); umb.commit();
      near.forEach((n, j) => nearPose(n, j, key, t, v));
    },
    // the automatic check: every visible person's lowest point above the ground (m), and anyone in the rest pose
    check() {
      const out = { under: [], rest: DBG.rest.slice() };
      for (let i = 0; i < N; i++) { const lo = crowd.lowest(i); if (lo < -0.05) out.under.push(['crowd', i, +lo.toFixed(3)]); }
      for (const [name, list] of [['hero', heroes], ['near', near]]) list.forEach((h, j) => {
        if (!h.f.root.visible) return;
        h.f.root.updateMatrixWorld(true);
        box.setFromObject(h.f.root, true);
        const gx = box.getCenter(V3(0, 0, 0)).x;
        const lo = box.min.y - groundY(gx);
        if (lo < -0.05) out.under.push([name, j, +lo.toFixed(3)]);
      });
      return out;
    },
  };
}
