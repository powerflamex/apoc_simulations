// The people on the plaza (crowd.js figures). Everyone's whole evening is planned at boot from a seeded random list (both
// render Chromes plan the same), then frame(t) poses them: filming the pod, knocked flat by the hit (the ones near it; they
// get up), cheering CaseOh, falling silent, then running. Some are taken: at the food stalls, at the bus stop, in the bus,
// and whoever the wave catches. A taken person is gone in a gold blur and their phone drops and spins on the ground.
import * as THREE from 'three';
import { makeCrowd, SKIN, HAIR } from './crowd.js';
import { rng, smooth, clamp, lerp } from './util.js';
import { B, FOUNT, POD_REST, STALLS, KIOSK, BUSSTOP, groundY, frontZ, CAM0 } from './timeline.js';

const SHIRTS = [0xd23a3a, 0x3a6fd2, 0xf2f2f2, 0x2a2a2e, 0xe8b830, 0x3aa860, 0xd86aa8, 0x7a4ad0, 0xf08a30, 0x58c8d8, 0xb0b0b8, 0x8a2a2a, 0x1e3a6e, 0xffffff, 0xe85050];
const PANTS = [0x1e2638, 0x2a2a2e, 0x3a3a40, 0x4a3a2a, 0x22324a, 0x6a6a70, 0x101014];
export function makePeople(scene, { busAt, fxPhones }) {
  const r = rng(1200);
  const P = [];
  const pod = new THREE.Vector2(POD_REST.x, POD_REST.z);
  const inLane = (x, z) => {
    // keep clear: the sightline to the pod (and the hatch), your own lens column
    const lx = 1.2 * (-z / 43);
    if (z < -5 && z > -47 && Math.abs(x - lx) < 1.5 + 1.1 * (-z / 43)) return true;
    if (z > -6 && Math.abs(x) < 1.4) return true;
    return false;
  };
  const blocked = (x, z) => {
    if (Math.hypot(x - FOUNT.x, z - FOUNT.z) < FOUNT.r + 0.5) return true;
    if (x > 17.6) return true;                                    // the street
    if (z > -0.7) return true;                                    // the top step (yours) and behind
    if (Math.abs(x - KIOSK.x) < 1.7 && Math.abs(z - KIOSK.z) < 1.4) return true;
    if (Math.abs(x - BUSSTOP.x) < 1.2 && Math.abs(z - BUSSTOP.z) < 2.6) return true;
    if (x > STALLS.x0 && x < STALLS.x1 && z > STALLS.z0 && z < STALLS.z1 && !((z > -54 && z < -51.5) || (z > -48.5))) return true;
    for (const [lx, lz] of [[-8.5, -6], [8.5, -6], [-11, -20], [11, -20], [-11, -36], [11, -36]]) if (Math.hypot(x - lx, z - lz) < 0.6) return true;
    for (const [lx, lz] of [[-14, -12], [14, -12], [-14, -44], [13.5, -44], [-20, -18], [-20, -40]]) if (Math.hypot(x - lx, z - lz) < 1.2) return true;
    return false;
  };
  const add = (o) => { P.push(o); return o; };
  const person = (x, z, group) => {
    const lane = inLane(x, z);
    const p = {
      x, z, group, s: 0.92 + r() * 0.16,
      film: r() < 0.62, ph: r() * 6.28, seed: r(),
      look: 0.35 + r() * 0.3,
      shirt: SHIRTS[(r() * SHIRTS.length) | 0], pants: PANTS[(r() * PANTS.length) | 0], skin: SKIN[(r() * SKIN.length) | 0], hair: HAIR[(r() * HAIR.length) | 0],
      taken: 999, gone: 999, run: 999, runSpd: 3 + r() * 2.2, exit: null, getUp: 5.2 + r() * 1.4, cheer: r() < 0.8,
    };
    // (in the sightline to the pod: shorter, no phone up, no arms up, so the zoomed shots stay clear)
    if (lane) { p.film = false; p.cheer = false; p.s = 0.9 + r() * 0.08; p.lane = true; }
    return add(p);
  };
  // ---- the general crowd: denser near the middle and near you ----
  let tries = 0;
  while (P.length < 470 && tries < 40000) {
    tries++;
    const z = -1.0 - Math.pow(r(), 0.85) * 62;
    const x = (r() * 2 - 1) * (z > -12 ? 9.5 : 16.5);
    if (blocked(x, z)) continue;
    // not too close to anyone else
    let ok = true; for (let i = Math.max(0, P.length - 60); i < P.length; i++) if (Math.hypot(P[i].x - x, P[i].z - z) < 0.62) { ok = false; break; }
    if (!ok) continue;
    person(x, z, 'gen');
  }
  // ---- the food stall queue (taken by the swarm at ~14-15 s) ----
  for (let k = 0; k < 34; k++) {
    const x = STALLS.x0 + 1 + r() * (STALLS.x1 - STALLS.x0 - 2), z = -53.2 + (r() - 0.5) * 2.2 + (k % 3 === 0 ? 5.2 : 0);
    if (blocked(x, z) && !(z > -54 && z < -51.5)) continue;
    const p = person(x, z, 'stall'); if (!p.lane) p.film = r() < 0.4;
  }
  // ---- the bus stop (taken at ~21.2 s) ----
  for (let k = 0; k < 7; k++) { const p = person(BUSSTOP.x - 0.4 + (r() - 0.5) * 1.6, BUSSTOP.z + (r() - 0.5) * 4.6, 'stop'); p.film = r() < 0.5; }
  // ---- on the bus: the driver and passengers (seated; taken at ~21 s) ----
  for (let k = 0; k < 9; k++) { const p = person(0, 0, 'bus'); p.seat = k; p.film = false; }
  // ---- people standing on the steps near you ----
  for (const [x, z] of [[-1.9, -1.0], [-3.0, -1.5], [-4.6, -1.1], [-6.2, -1.6], [2.0, -1.4], [3.2, -1.0], [4.4, -1.6], [5.8, -1.2], [7.4, -1.5], [-7.8, -1.0], [-2.6, -2.4], [2.6, -2.6]]) {
    const p = person(x, z, 'steps'); if (!p.lane) p.film = r() < 0.85;
  }
  const N = P.length;

  // ---- plan each one ----
  for (const p of P) {
    const d = Math.hypot(p.x - pod.x, p.z - pod.y);
    p.d = d;
    p.yaw0 = Math.atan2(POD_REST.x - p.x, POD_REST.z - p.z) + (r() - 0.5) * 0.5;      // facing the pod (+ a bit)
    p.flat = p.group !== 'bus' && d < 13 ? 1 : 0;                                      // knocked flat
    p.flatT = B.hit + d / 340 + 0.02;
    p.flinch = d < 30 ? 1 - d / 30 : 0;
    // ---- the fates ----
    if (p.group === 'stall') { p.taken = B.stalls + clamp((-5.5 - p.x) / 12, 0, 1) * 1.15 + r() * 0.15; }
    else if (p.group === 'stop') { p.taken = 21.15 + r() * 0.35; }
    else if (p.group === 'bus') { p.taken = 20.95 + p.seat * 0.04; }
    else {
      // running: the ones near the pod at the pour; the rest as the swarm spreads; the ones near you when the wave comes
      // two runs: back from the swarm a little (then they stop and stare), and the real run when the wave comes
      if (d < 16) p.run = B.pour + 0.3 + r() * 0.8 + d * 0.03;
      else if (p.z < -20) p.run = 12.3 + r() * 5;
      else p.run = 99;
      p.mid = p.run < 90 ? { x: p.x + (p.x - POD_REST.x) * 0.25 + (r() - 0.5) * 3, z: Math.min(p.z + 7 + r() * 9, -9) } : { x: p.x, z: p.z };
      if (Math.hypot(p.mid.x - FOUNT.x, p.mid.z - FOUNT.z) < FOUNT.r + 1) p.mid.x += Math.sign(p.mid.x - FOUNT.x || 1) * 6;
      p.run2 = B.wave0 + 0.6 + r() * 1.6 + (p.mid.z > -12 ? 0.8 + r() * 1.2 : 0);
      // where to: up the steps past you (from the near half), else off to the sides
      if (p.mid.z > -30 && Math.abs(p.mid.x) < 11 && r() < 0.85) {
        const side = p.mid.x < 0 ? -1 : 1;
        p.exit = [{ x: side * (2.2 + r() * 5.5), z: -1.9 }, { x: side * (2.0 + r() * 6), z: 12 }];
      } else {
        const side = p.mid.x < -1 ? -1 : p.mid.x > 1 ? 1 : (r() < 0.5 ? -1 : 1);
        p.exit = [{ x: side * 38, z: p.mid.z + 6 + r() * 14 }];
        if (side > 0) p.exit = [{ x: 15.5, z: Math.min(p.mid.z + 8, -3) }, { x: 15.5, z: 14 }];          // (not through the street's cars)
      }
      p.runSpd = (p.group === 'steps' ? 3.2 : 3.4) + r() * 2.3;
    }
  }
  // ---- where someone is at t (running along their exit path) ----
  function posAt(p, t, out) {
    let x = p.x, z = p.z, yaw = p.yaw0, moving = 0, dist = 0;
    // the first run: back from the swarm to where they stop and stare
    if (p.mid && t > p.run && t < p.run2) {
      const L = Math.hypot(p.mid.x - p.x, p.mid.z - p.z), d = Math.max(0, (t - p.run) * p.runSpd * 0.8 - 0.4 * p.runSpd * Math.min(t - p.run, 0.4));
      const k = Math.min(1, d / Math.max(L, 1e-3));
      x = p.x + (p.mid.x - p.x) * k; z = p.z + (p.mid.z - p.z) * k;
      yaw = k < 1 ? Math.atan2(p.mid.x - p.x, p.mid.z - p.z) : Math.atan2(POD_REST.x - x, POD_REST.z - z);
      moving = k < 1 ? 1 : 0; dist = d;
      out.x = x; out.z = z; out.yaw = yaw; out.moving = moving; out.dist = dist; out.stopped = k >= 1;
      return out;
    }
    const t0 = p.mid ? p.run2 : p.run;
    if (t > t0 && p.exit) {
      let left = (t - t0) * p.runSpd - 0.5 * p.runSpd * Math.min(t - t0, 0.4);    // (a short start)
      left = Math.max(0, left);
      dist = left;
      let ax = p.mid ? p.mid.x : p.x, az = p.mid ? p.mid.z : p.z;
      x = ax; z = az;
      for (const w of p.exit) {
        const L = Math.hypot(w.x - ax, w.z - az);
        if (left <= L) { const k = left / L; x = ax + (w.x - ax) * k; z = az + (w.z - az) * k; yaw = Math.atan2(w.x - ax, w.z - az); moving = 1; left = -1; break; }
        left -= L; ax = w.x; az = w.z; x = ax; z = az; yaw = Math.atan2(w.x - ax, w.z - az);
      }
      if (left >= 0) moving = 2;          // off the plaza
      // keep out of your lens
      if (z > -2.6 && Math.abs(x) < 1.7) x = Math.sign(x || 1) * 1.7;
    }
    out.x = x; out.z = z; out.yaw = yaw; out.moving = moving; out.dist = dist; out.stopped = false;
    return out;
  }
  // the wave catches whoever is behind its front: find the moment once (pure: the same plan every time)
  const tmp = {};
  for (const p of P) {
    if (p.group !== 'gen' && p.group !== 'steps') continue;
    for (let t = B.wave0; t < 47; t += 0.02) {
      posAt(p, t, tmp);
      if (tmp.moving === 2) break;
      if (tmp.z < frontZ(t) + 0.3 - p.seed * 1.2 && tmp.z < -2.0) { p.taken = t; break; }
    }
  }
  // the phones they leave
  for (const p of P) if (p.taken < 900 && p.group !== 'bus' && fxPhones.length < 420) {
    let x = p.x, z = p.z;
    if (p.group === 'stop' || p.group === 'gen' || p.group === 'steps') { posAt(p, p.taken, tmp); x = tmp.x; z = tmp.z; }
    fxPhones.push([p.taken + 0.12, x + 0.2, z + 0.15, p.seed]);
  }

  // ---- the meshes ----
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75 });
  const crowd = makeCrowd(scene, N, mat);
  P.forEach((p, i) => crowd.color(i, p.shirt, p.pants, p.skin, p.hair, p.seed > 0.3));
  // phones in hand (lit screens)
  const phM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.6, 2.0) });
  const ph = new THREE.InstancedMesh(new THREE.BoxGeometry(0.075, 0.15, 0.012), phM, N); ph.frustumCulled = false; scene.add(ph);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const at = {};

  return {
    P, crowd, posAt,
    frame(t) {
      const bus = busAt(t);
      for (let i = 0; i < N; i++) {
        const p = P[i];
        // taken: a quick shrink into the gold
        const gone = smooth(p.taken, p.taken + 0.14, t);
        if (gone >= 1) { crowd.pose(i, { x: 0, y: 0, z: 0, visible: false }); ph.setMatrixAt(i, zero); continue; }
        let x, z, yaw, y = 0, stride = 0, walk = 0, sit = 0, pitch = 0, roll = 0, armL = 0, armR = 0, look = 0, moving = 0;
        if (p.group === 'bus') {
          if (!bus.visible) { crowd.pose(i, { x: 0, y: 0, z: 0, visible: false }); ph.setMatrixAt(i, zero); continue; }
          // seats along the bus (the driver at the front)
          const lz = p.seat === 0 ? -4.9 : -3.6 + (p.seat - 1) * 1.15, lx = p.seat === 0 ? -0.6 : (p.seat % 2 ? -0.55 : 0.55);
          const c = Math.cos(bus.yaw), s = Math.sin(bus.yaw);
          x = bus.x + lx * c + lz * s; z = bus.z - lx * s + lz * c; y = 0.75; yaw = bus.yaw + Math.PI; sit = 1;
        } else {
          posAt(p, t, at);
          if (at.moving === 2) { crowd.pose(i, { x: 0, y: 0, z: 0, visible: false }); ph.setMatrixAt(i, zero); continue; }
          x = at.x; z = at.z; yaw = at.yaw; moving = at.moving;
          y = groundY(x, z);
          if (moving) { stride = 1.5; walk = at.dist * 2.4 + p.ph; }
          else {
            // standing: filming the pod (frame 0) / looking at it
            look = t < B.hit ? p.look + 0.25 : 0.12;
            if (p.film) armR = t < B.wave0 ? 1.15 + 0.08 * Math.sin(t * 1.3 + p.ph) : 0.3;
            // the flinch at the hit (arms up), the flat ones fall backwards and get up
            if (t > B.hit && p.flinch > 0) { const k = smooth(B.hit, B.hit + 0.15, t) * (1 - smooth(B.hit + 0.9, B.hit + 1.6, t)) * p.flinch; armL = Math.max(armL, 1.5 * k); armR = Math.max(armR * (1 - k), 1.5 * k); sit = Math.max(sit, 0.25 * k); }
            if (p.flat && t > p.flatT) {
              const k = smooth(p.flatT, p.flatT + 0.32, t) * (1 - smooth(p.getUp, p.getUp + 0.7, t));
              const away = Math.atan2(p.x - POD_REST.x, p.z - POD_REST.z);
              pitch = -1.45 * k; yaw = lerp(yaw, away + Math.PI, Math.min(1, k * 3));
              const push = 0.9 * smooth(p.flatT, p.flatT + 0.3, t);
              x += Math.sin(away) * push; z += Math.cos(away) * push;
              y += 0.12 * k; armL = Math.max(armL * (1 - k), 1.2 * k); armR = Math.max(armR * (1 - k), 1.2 * k);
            }
            // the cheer for CaseOh, then the hush
            if (p.cheer && t > B.cheer && t < B.hush + 0.6) {
              const k = smooth(B.cheer + p.seed * 0.4, B.cheer + 0.3 + p.seed * 0.4, t) * (1 - smooth(B.hush, B.hush + 0.5, t));
              armL = lerp(armL, 1.6 + 0.1 * Math.sin(t * 9 + p.ph), k); if (!p.film) armR = lerp(armR, 1.6, k);
              y += 0.1 * k * Math.abs(Math.sin(t * 6 + p.ph));
            }
            // the stall and stop people freeze, staring at the swarm coming
            if ((p.group === 'stall' || p.group === 'stop') && t > p.taken - 1.6) { armL = Math.max(armL, 0.9); armR = Math.max(armR, 0.9); look = 0.4; }
          }
          // the taken lift a little into the gold as they go
          if (gone > 0) y += 0.5 * gone;
        }
        crowd.pose(i, { x, y, z, yaw, s: p.s * (1 - gone * 0.95), walk, stride, sit, pitch, roll, armL, armR, look });
        // the phone in the right hand (when raised)
        if (armR > 0.7 && p.group !== 'bus' && gone < 0.5) {
          const a = armR * 1.45, hx = 0.215, hy = 1.40 - 0.62 * Math.cos(a), hz = 0.62 * Math.sin(a);
          e.set(pitch, yaw, roll, 'YXZ'); q.setFromEuler(e);
          v3.set(hx * p.s, hy * p.s - sit * 0.42, hz * p.s).applyQuaternion(q).add({ x, y, z });
          e.set(-0.35 - (a - 1.57) * 0.6, yaw, 0, 'YXZ'); q.setFromEuler(e);
          m4.compose(v3, q, one); ph.setMatrixAt(i, m4);
        } else ph.setMatrixAt(i, zero);
      }
      crowd.commit(); ph.instanceMatrix.needsUpdate = true;
    },
  };
}
