// The people: the street crowd (instanced low-poly figures, crowd.js) with their umbrellas (umbrella.js), and the two
// people in the shelter just in front of you (jointed figures, you.js). Every world starts the street afresh; each
// person's pose is a pure function of the world's local time t (and video time v for the beats in timeline.js B).
import * as THREE from 'three';
import { makeCrowd } from './crowd.js';
import { makeUmbrellas, SHAFT } from './umbrella.js';
import { makeYou } from './you.js';
import { STREET, NEAR, doorFor, CART, BUS, CAM } from './layout.js';
import { B, LAND, stormD } from './timeline.js';
import { clamp, smooth, lerp, wobble } from './util.js';

const PAVE = 0.12;
const groundY = (x) => (x < 1.6 || x > 12.4 ? PAVE : 0);

// walk from A to B starting at t0 at speed sp: position, facing, gait
function go(ax, az, bx, bz, t0, sp, t) {
  const L = Math.hypot(bx - ax, bz - az);
  const tt = Math.max(0, t - t0);
  // ease in over the first 0.4 s
  const d = Math.min(L, tt < 0.4 ? sp * tt * tt / 0.8 : sp * (tt - 0.2));
  const k = L > 1e-3 ? d / L : 1;
  return { x: lerp(ax, bx, k), z: lerp(az, bz, k), yaw: Math.atan2(bx - ax, bz - az), moving: d < L - 0.01 && tt > 0, done: d >= L - 0.01, d };
}

export function makePeople(scene, parts) {
  const N = STREET.length;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  const crowd = makeCrowd(scene, N, mat, { castShadow: false });
  STREET.forEach((p, i) => crowd.color(i, p.shirt, p.pants, p.skin, p.hair));
  const umb = makeUmbrellas(scene, N);
  STREET.forEach((p, i) => umb.color(i, p.umbCol, p.seed));
  // the two in the shelter
  const near = NEAR.map((n) => {
    const f = makeYou(scene, { hoodie: n.hoodie, jeans: n.jeans, skin: n.skin, hair: n.hair });
    f.root.scale.setScalar(n.s);
    return { ...n, f };
  });

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
  // the umbrella in a person's raised hand (crowd.js: the armR arm at +0.215 m, raised by armR)
  function umbrellaAt(x, y, z, yaw, armR, tiltX = 0.1, tiltZ = 0) {
    const a = armR * 1.45;
    const hx = 0.215, hy = 1.4 - 0.6 * Math.cos(a), hz = 0.6 * Math.sin(a);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const wx = x + hx * c + hz * s, wz = z - hx * s + hz * c;
    E.set(tiltX, yaw, tiltZ - 0.12);
    Q.setFromEuler(E);
    // the apex SHAFT above the hand, along the tilted shaft
    V.set(0, SHAFT - 0.12, 0).applyQuaternion(Q);
    M.compose(new THREE.Vector3(wx + V.x, y + hy + V.y, wz + V.z), Q, S1);
    return M;
  }
  function umbrellaDropped(x, y, z, seed, k) {
    // falls over onto the ground beside where it was dropped
    E.set(lerp(0.1, 1.35, k), seed * 6.28, lerp(0, 0.3, k));
    Q.setFromEuler(E);
    M.compose(new THREE.Vector3(x + 0.4 * k, y + lerp(1.95, 0.45, k * k), z + 0.2 * k), Q, S1);
    return M;
  }

  // ---- per world: one person ----
  function venus(p, i, t, v) {
    const near = p.near;
    const tRun = p.hero === 0 ? B.venusRibs + 0.15 : p.hero > 0 ? B.venusRun + [0, 0.25, 0.55, 0.9, 1.2, 1.5][p.hero] : B.venusRun + 0.4 + p.seed * 2.2 + Math.max(0, -p.z - 15) * 0.012;
    const acid0 = p.hero === 0 ? 0.45 + 0.55 * smooth(-0.6, B.venusRibs, v) : clamp(0.22 + 0.15 * p.seed + 0.6 * smooth(-1 + p.seed, tRun + 0.5, v), 0, 0.92);
    let x = p.x, z = p.z, yaw = p.yaw, walk = 0, stride = 0, armL = 0, armR = p.umb ? 0.62 : 0, look = 0, pitch = 0;
    if (p.walk && !near) { const wz = p.z + Math.cos(p.yaw) * 1.1 * (t - 0.6); z = wz; walk = t * 7 + p.seed * 6; stride = 0.9; }
    // a look up at the umbrella as it smokes
    look = p.umb ? smooth(0.6, 1.4, v - p.seed * 1.5) * 0.7 : 0;
    let ub = null;
    if (v >= tRun) {
      const d = doorFor(p);
      const r = go(x, z, d.x, d.z, tRun, 4.2 + p.seed * 1.2, v);
      x = r.x; z = r.z; yaw = r.yaw; walk = (v - tRun) * 11 + p.seed * 6; stride = r.moving ? 1.6 : 0;
      armL = 1.55; armR = 1.55; look = 0; pitch = r.moving ? 0.12 : 0;
      if (r.done) { yaw = d.x < 0 ? Math.PI / 2 : -Math.PI / 2; armL = 0.4; armR = 0.4; }
      // the umbrella: hero 0 drops her bare ribs; the others carry what's left
      if (p.umb) {
        if (p.hero === 0 || p.hero === 1) ub = { m: umbrellaDropped(p.x, groundY(p.x), p.z, p.seed, smooth(tRun - 0.05, tRun + 0.45, v)), d: [Math.min(1, acid0 + 0.1), 0, 0, 0] };
        else ub = null;
      }
    }
    if (!ub && p.umb) ub = { m: umbrellaAt(x, groundY(x), z, yaw, armR, 0.1, 0), d: [acid0, 0, 0, 0] };
    // acid smoke off the canopy
    if (p.umb && near && acid0 > 0.05 && acid0 < 0.99) {
      const apex = new THREE.Vector3().setFromMatrixPosition(ub.m);
      for (let k = 0; k < 7; k++) {
        const ph = (((v + 1.2) * 0.9 + k / 7 + p.seed) % 1);
        parts.puff(apex.x + Math.sin(k * 2.1 + p.seed * 9) * 0.32, apex.y - 0.08 + ph * 1.1, apex.z + Math.cos(k * 1.7) * 0.32, 0.12 + ph * 0.45, 1.05, 1.0, 0.85, 0.55 * (1 - ph) * Math.min(1, acid0 * 3), 0, k * 0.17 + p.seed);
      }
    }
    return { x, z, yaw, walk, stride, armL, armR, look, pitch, ub, vis: true };
  }

  function titan(p, i, t, v) {
    let x = p.x, z = p.z, yaw = p.yaw, walk = 0, stride = 0, armL = 0, armR = p.umb ? 0.62 : 0, look = 0, pitch = 0;
    if (p.walk && !p.near) { const k = Math.min(t, 1.0); z = p.z + Math.cos(p.yaw) * 1.0 * (k - 0.5 * k * k); walk = k * 6; stride = 0.9 * (1 - k); }
    // stop and stare: faces turn up, a hand held out
    look = smooth(0.7 + p.seed, 1.6 + p.seed, t);
    armL = smooth(1.2 + p.seed * 1.5, 2.0 + p.seed * 1.5, t) * 0.75 * (p.seed > 0.4 ? 1 : 0);
    // frost: the canopy is hit at th, frosts over, cracks, and shatters at ts
    const th = 0.5 + p.seed * 2.5, ts = 4.4 + p.seed * 1.4;
    const frost = smooth(th, th + 2.2, t) + (t > ts ? 2 : 0);
    let ub = p.umb ? { m: umbrellaAt(x, groundY(x), z, yaw, armR), d: [0, frost, 0, 0] } : null;
    if (p.umb && p.near && t > ts && t < ts + 1.6) {
      // the shards fall
      const apex = new THREE.Vector3().setFromMatrixPosition(umbrellaAt(x, groundY(x), z, yaw, armR));
      const dt = t - ts;
      for (let k = 0; k < 14; k++) {
        const a = k * 2.4 + p.seed * 5, r = 0.1 + 0.35 * ((k * 0.37) % 1);
        const vx = Math.cos(a) * 0.9, vz = Math.sin(a) * 0.9;
        const y = Math.max(groundY(x) + 0.02, apex.y - 0.1 - 4.9 * dt * dt);
        parts.piece(apex.x + Math.cos(a) * r + vx * dt, y, apex.z + Math.sin(a) * r + vz * dt, a + dt * 6, k, dt * 5, 0.12, 0.008, 0.09, [0.85, 0.9, 0.97]);
      }
    }
    // the flash fire: everyone runs from it (near the cart first)
    const fireT = B.titanFire - LAND.titan;
    const tRun = fireT - 0.25 + Math.min(1.6, Math.hypot(p.x - CART.x, p.z - CART.z) * 0.06) + p.seed * 0.2;
    if (t > tRun) {
      const d = doorFor(p);
      const r = go(x, z, d.x, d.z + 2, tRun, 5.2, t);
      x = r.x; z = r.z; yaw = r.yaw; walk = (t - tRun) * 12 + p.seed * 6; stride = r.moving ? 1.7 : 0; look = 0;
      armL = 1.2; armR = p.umb ? 0.62 : 1.2; pitch = r.moving ? 0.15 : 0;
      if (p.umb) ub = t > ts ? null : { m: umbrellaAt(x, groundY(x), z, yaw, armR), d: [0, frost, 0, 0] };
      if (r.done) { yaw = d.x < 0 ? Math.PI / 2 : -Math.PI / 2; armL = 0.3; }
    }
    return { x, z, yaw, walk, stride, armL, armR, look, pitch, ub, vis: true };
  }

  function neptune(p, i, t, v) {
    let x = p.x, z = p.z, yaw = p.yaw, walk = 0, stride = 0, armL = 0, armR = p.umb ? 0.62 : 0, look = 0, pitch = 0, y = 0, sit = 0;
    // dodging the stones: hops and quick side steps, looking down at them
    const hop = Math.max(0, Math.sin((t * 3.1 + p.seed * 5) * Math.PI)) * 0.18 * smooth(0.4, 0.8, t);
    y = hop;
    x += 0.35 * Math.sin(t * 2.3 + p.seed * 7) * smooth(0.4, 1.0, t);
    z += 0.25 * Math.cos(t * 1.9 + p.seed * 3) * smooth(0.4, 1.0, t);
    walk = t * 9 + p.seed * 6; stride = 0.7 * smooth(0.4, 0.8, t);
    look = -0.35; armL = 0.5 * smooth(0.5, 1.0, t);
    if (p.hero === 5) { sit = smooth(0.9, 1.3, t) * (1 - smooth(2.6, 2.9, t)); stride *= 1 - sit; armL = sit * 0.8; }    // kneels to look at one
    const holes = smooth(0.3, 2.8, t - p.seed * 0.4);
    let ub = p.umb ? { m: umbrellaAt(x, groundY(x) + y, z, yaw, armR), d: [0, 0, holes, 0] } : null;
    // the volley: cover your head, run for the bus and dive under it (the far pavement runs for doorways)
    const tv = B.nepVolley - LAND.neptune + p.seed * 0.5;
    if (t > tv) {
      const farSide = p.x > 12;
      const tgt = farSide ? doorFor(p) : { x: 3.6 + p.seed * 0.5, z: clamp(BUS.z + 4.5 - p.seed * 9, -26, -15) };
      if (!farSide && p.z < -32) { tgt.x = -4.4; tgt.z = p.z - 2; }
      const r = go(p.x, p.z, tgt.x, tgt.z, tv, 5.0 + p.seed, t);
      x = r.x; z = r.z; yaw = r.yaw; walk = (t - tv) * 12 + p.seed * 6; stride = r.moving ? 1.7 : 0; y = 0; sit = 0;
      armL = 1.55; armR = 1.55; look = 0; pitch = r.moving ? 0.2 : 0;
      ub = null;
      if (r.done && !farSide && tgt.x > 0) {
        // the dive: forward onto your front toward the bus
        const td = (r.d / (5.0 + p.seed)) + tv + 0.2;
        const k = smooth(0, 0.35, t - td);
        pitch = lerp(0.2, Math.PI / 2 - 0.08, k);
        x += 0.9 * k; yaw = Math.PI / 2; y = lerp(0, 0.1, k) - 0.0;
        armL = lerp(1.55, 1.7, k); armR = armL; stride = 0;
      } else if (r.done) { yaw = Math.PI / 2; armL = 1.5; armR = 1.5; sit = 0.5; }
      if (p.umb && p.near) ub = { m: umbrellaDropped(p.x, groundY(p.x), p.z, p.seed, smooth(tv, tv + 0.5, t)), d: [0, 0, holes, 0] };
    }
    return { x, z, yaw, walk, stride, armL, armR, look, pitch, ub, vis: true, y, sit };
  }

  function glass(p, i, t, v) {
    // backs to the storm, crouched, arms over heads; the storm front swallows them
    const D = stormD(v);
    let x = p.x, z = p.z;
    const crouch = smooth(0.8 + p.seed, 2.0 + p.seed, t);
    const near = -p.z;
    const swallowed = D < near - 1.0;
    const lean = Math.max(0, 1 - (near - D) / 30) * smooth(1.5, 3, t);
    // near the front they're pushed along a little, then knocked flat as it hits
    const knock = smooth(near + 6, near - 0.5, D);
    z += knock * 2.2;
    return { x, z, yaw: Math.PI * 0 + (p.seed - 0.5) * 0.5, walk: t * 5 + p.seed * 6, stride: 0.6 * (1 - crouch), armL: 1.55 * crouch, armR: 1.55 * crouch,
      look: 0, pitch: 0.25 * crouch + lean * 0.15 + knock * 1.2, sit: crouch * 0.55 * (1 - knock), ub: null, vis: !swallowed };
  }

  // ---- the two in the shelter ----
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();
  function nearPose(n, j, key, t, v) {
    const f = n.f;
    let shiftZ = 0, lean = 0, hunch = 0, head = [0, 0], holdR = null, holdL = null, sink = 0, twist = 0, armsOut = 0, elbow = 0, shrug = 0;
    const W = (x, y, z) => new THREE.Vector3(x, y, z);
    // head and hands in world space; the figure faces -z (the street)
    const bx = n.x, bz = n.z;
    const idle = wobble(v * 0.5, j * 3) * 0.04;
    if (key === 'venus') {
      head = [-0.05 + idle, (j ? 0.15 : -0.1) + 0.1 * Math.sin(v * 0.7 + j)];
      // a flinch as the first umbrella goes, then both look up at the roof
      const fl = smooth(B.venusRibs - 0.2, B.venusRibs + 0.2, v) * (1 - smooth(B.venusRibs + 1.0, B.venusRibs + 2.0, v));
      shiftZ = 0.12 * fl; lean = -0.08 * fl;
      const up = smooth(B.venusPits - 0.4, B.venusPits + 0.4, v);
      head = [lerp(head[0], -0.95, up), lerp(head[1], j ? -0.25 : 0.3, up)];
      hunch = -0.08 * up;
      if (j === 0) { const pt = smooth(B.venusPits, B.venusPits + 0.5, v); if (pt > 0) holdR = W(bx - 0.05, lerp(1.0, 1.85, pt), bz - 0.25); }
    } else if (key === 'titan') {
      const up = smooth(0.6, 1.4, t) * (1 - smooth(5.6, 6.0, t));
      head = [-0.75 * up + idle, j ? 0.2 : -0.15];
      if (j === 0) {
        // the hand out past the roof's edge, palm up... the drop lands, the hand jerks back to the chest
        const tc = B.titanCatch - LAND.titan;
        const out = smooth(1.6, 2.6, t) * (1 - smooth(tc + 0.05, tc + 0.25, t));
        const back = smooth(tc + 0.05, tc + 0.25, t) * (1 - smooth(tc + 2.5, tc + 3.2, t));
        if (out > 0.01) holdR = W(lerp(bx - 0.25, bx - 0.05, out), lerp(1.0, 1.32, out), lerp(bz - 0.2, bz - 0.78, out));
        if (back > 0.01) { holdR = W(bx - 0.02, 1.2, bz - 0.12); shiftZ = 0.18 * back; lean = -0.12 * back; head = [0.45 * back, 0.1]; }
      } else {
        const pt = smooth(2.2, 2.8, t) * (1 - smooth(4.6, 5.2, t));
        if (pt > 0) holdL = W(bx + 0.15, lerp(1.0, 1.75, pt), bz - 0.55);
      }
      // the fire: both step back and throw an arm up in front of their faces
      const fireT = B.titanFire - LAND.titan;
      const fr = smooth(fireT + 0.3, fireT + 0.6, t) * (1 - smooth(fireT + 2.4, fireT + 3.2, t));
      if (fr > 0.01) {
        shiftZ = 0.3 * fr; lean = -0.15 * fr; head = [0.3 * fr, j ? 0.4 : -0.4];
        const arm = W(bx + (j ? 0.05 : -0.05), 1.48, bz - 0.25);
        if (j === 0) holdR = arm; else holdL = arm;
      }
    } else if (key === 'neptune') {
      head = [0.25 + idle, j ? 0.25 : -0.2];
      const fl = Math.max(0, Math.sin(t * 2.7 + j)) * 0.05;
      shiftZ = fl;
      // the crack overhead: duck, arms over heads
      const tc = B.nepCrack - LAND.neptune;
      const du = smooth(tc - 0.05, tc + 0.25, t);
      if (du > 0) {
        hunch = 0.55 * du; sink = 0.22 * du; head = [lerp(head[0], 0.6, du), head[1]];
        holdR = W(bx - 0.1, 1.55 - 0.2 * du, bz - 0.05); holdL = W(bx + 0.1, 1.55 - 0.2 * du, bz - 0.05);
        shiftZ = 0.1 * du;
      }
      if (t > tc + 1.2) { const lk = smooth(tc + 1.2, tc + 1.8, t); head = [lerp(0.6, -0.8, lk), j ? -0.2 : 0.25]; hunch = 0.55 * (1 - lk * 0.6); }
    } else if (key === 'iron') {
      // pressed back against the glass, arms up against the glare
      const pb = smooth(0.4, 1.2, t);
      shiftZ = 0.35 * pb; lean = -0.12 * pb; head = [0.15 + idle, j ? 0.35 : -0.3];
      const arm = W(bx + (j ? 0.12 : -0.12), 1.4, bz - 0.15);
      if (j === 0) holdR = pb > 0.3 ? arm : null; else holdL = pb > 0.3 ? arm : null;
      const tr = B.ironRoof - LAND.iron;
      const jb = smooth(tr + 0.2, tr + 0.5, t);
      if (jb > 0) { shiftZ += 0.25 * jb; head = [lerp(head[0], -0.7, smooth(tr + 0.6, tr + 1.2, t)), head[1]]; hunch = 0.2 * jb; sink = 0.12 * jb; }
    } else {
      // the glass storm: braced, then crouched low as the roof goes
      const br = smooth(1.0, 2.0, t);
      hunch = 0.25 * br; head = [0.2 * br + idle, j ? 0.2 : -0.2];
      const tr = B.glassRoof - LAND.glass;
      const cr = smooth(tr - 0.3, tr + 0.3, t);
      hunch += 0.4 * cr; sink = 0.3 * cr; shiftZ = 0.15 * cr;
      holdR = W(bx - 0.1, 1.5 - 0.25 * cr, bz - 0.12); holdL = W(bx + 0.1, 1.5 - 0.25 * cr, bz - 0.12);
      if (t < 1.0) { holdR = null; holdL = null; }
    }
    f.root.position.set(bx, PAVE, bz + shiftZ);
    f.root.rotation.set(0, Math.PI + n.yaw, 0);
    f.root.updateMatrixWorld(true);
    const poleR = holdR ? W(bx - 0.6, 0.9, bz + 0.2) : null, poleL = holdL ? W(bx + 0.6, 0.9, bz + 0.2) : null;
    f.pose({ lean, hunch, head, holdR, holdL, poleR, poleL, sink, twist, armsOut, elbow, shrug, curl: 0.4 });
  }

  return {
    update(key, t, v) {
      for (let i = 0; i < N; i++) {
        const p = STREET[i];
        let q;
        if (key === 'venus') q = venus(p, i, t, v);
        else if (key === 'titan') q = titan(p, i, t, v);
        else if (key === 'neptune') q = neptune(p, i, t, v);
        else if (key === 'glass') q = glass(p, i, t, v);
        else q = { vis: false };
        if (!q.vis) { crowd.pose(i, { visible: false }); umb.set(i, M, [0, 0, 0, 0], false); continue; }
        crowd.pose(i, { x: q.x, y: groundY(q.x) + (q.y || 0), z: q.z, yaw: q.yaw, walk: q.walk, stride: q.stride, sit: q.sit || 0, pitch: q.pitch, armL: q.armL, armR: q.armR, look: q.look });
        if (q.ub) umb.set(i, q.ub.m, q.ub.d, true); else umb.set(i, M, [0, 0, 0, 0], false);
      }
      crowd.commit(); umb.commit();
      near.forEach((n, j) => nearPose(n, j, key, t, v));
    },
    near,
  };
}
