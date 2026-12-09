// The people: you (red hoodie), five people round you drawn as jointed figures (you.js), and the crowd as instanced
// low-poly figures with elbows and knees. Everyone was walking or standing when the ground stopped.
// What happens to a person (story time s, physics.mjs): the road grabs their feet; they tip over EAST (whatever way they
// faced: on their face, their back or their side) and are flat in ~0.31 s; then they slide on, bouncing and tumbling,
// losing ~13 mph a second like you. Their sideways walking speed carries on (kept inside their stream so nobody crosses
// the centre line of posts and palms or the kerbs). Limb poses change at every bounce; nobody is shown hurt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PEOPLE, HEROES, YOU } from './layout.js';
import { drift, DEC, SLOW } from './timeline.js';
import { makeYou } from './you.js';
import { rng, clamp, lerp, smooth, wobble } from './util.js';

const T_FALL = 0.31;
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion(), e3 = new THREE.Euler();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// ---- poses: joint angles (radians). Arms: sh [forward swing (+ = forward/up), out to the side], el bend; legs: hip
// [forward swing, out], knee bend; hunch (torso forward), head pitch. Figures face +z in their own frame. ----
const POSES = {
  walk: { shL: [0.2, 0.1], shR: [-0.2, 0.1], elL: 0.3, elR: 0.3, hipL: [0.25, 0.03], hipR: [-0.2, 0.03], knL: 0.15, knR: 0.35, hunch: 0, head: 0 },
  stand: { shL: [0, 0.12], shR: [0, 0.12], elL: 0.15, elR: 0.15, hipL: [0, 0.05], hipR: [0, 0.05], knL: 0.05, knR: 0.05, hunch: 0, head: 0 },
  brace: { shL: [1.4, 0.3], shR: [1.5, 0.25], elL: 0.25, elR: 0.3, hipL: [-0.5, 0.1], hipR: [0.1, 0.05], knL: 0.5, knR: 0.2, hunch: 0.25, head: -0.4 },
  reachUp: { shL: [2.6, 0.3], shR: [2.2, 0.6], elL: 0.2, elR: 0.5, hipL: [0.4, 0.2], hipR: [-0.3, 0.15], knL: 0.6, knR: 0.3, hunch: -0.1, head: -0.3 },
  superman: { shL: [2.9, 0.35], shR: [2.8, 0.45], elL: 0.15, elR: 0.25, hipL: [-0.08, 0.12], hipR: [-0.04, 0.16], knL: 0.25, knR: 0.1, hunch: -0.15, head: -0.7 },
  starfish: { shL: [0.6, 1.4], shR: [0.4, 1.5], elL: 0.3, elR: 0.2, hipL: [0.1, 0.55], hipR: [-0.1, 0.5], knL: 0.2, knR: 0.35, hunch: 0, head: 0.2 },
  tuck: { shL: [1.2, 0.2], shR: [1.3, 0.25], elL: 2.1, elR: 2.0, hipL: [1.7, 0.15], hipR: [1.6, 0.1], knL: 2.2, knR: 2.1, hunch: 0.6, head: 0.6 },
  sit: { shL: [-0.7, 0.5], shR: [-0.6, 0.6], elL: 0.3, elR: 0.4, hipL: [1.5, 0.15], hipR: [1.4, 0.2], knL: 0.8, knR: 1.3, hunch: 0.1, head: 0.1 },
  kneel: { shL: [0.9, 0.7], shR: [1.6, 0.3], elL: 0.8, elR: 0.3, hipL: [0.3, 0.1], hipR: [1.4, 0.1], knL: 1.9, knR: 1.6, hunch: 0.3, head: -0.2 },
  flail: { shL: [2.0, 1.0], shR: [-0.5, 1.2], elL: 0.6, elR: 1.0, hipL: [0.9, 0.3], hipR: [-0.4, 0.2], knL: 1.2, knR: 0.2, hunch: 0.15, head: 0.3 },
  side: { shL: [1.6, 0.1], shR: [0.8, 0.5], elL: 1.6, elR: 0.6, hipL: [1.0, 0.1], hipR: [0.5, 0.2], knL: 1.6, knR: 0.9, hunch: 0.4, head: 0.4 },
  shield: { shL: [2.4, 0.1], shR: [2.5, 0.15], elL: 2.3, elR: 2.4, hipL: [0.6, 0.15], hipR: [0.2, 0.2], knL: 0.9, knR: 0.6, hunch: 0.35, head: 0.5 },
};
const PN = ['brace', 'reachUp', 'starfish', 'tuck', 'sit', 'kneel', 'flail', 'side', 'shield', 'superman'];
function blendPose(a, b, k, out = {}) {
  for (const key of Object.keys(a)) {
    const va = a[key], vb = b[key];
    out[key] = Array.isArray(va) ? [lerp(va[0], vb[0], k), lerp(va[1], vb[1], k)] : lerp(va, vb, k);
  }
  return out;
}

// ---- one person's motion: a plan made once (seeded), evaluated at story time s ----
// returns { x, y (centre of the body above the road), z, q (body orientation, world), pose }
export function planPerson(p, seed, opts = {}) {
  const R = rng(Math.floor(seed * 1e9) + 7);
  const face = p.faceYaw;                   // world yaw the figure faces (0 = +z = west, toward the camera)
  // which way they fell, seen from their own body: east (-z) relative to their facing
  const tFall = T_FALL * (0.88 + 0.25 * R());
  // the bounces after the fall: [start s, duration, height]; the pose and roll change at each one
  const hops = [];
  let s = tFall + 0.02 + R() * 0.1;
  const bounciness = opts.calm ? 0.35 : 0.6 + 0.6 * p.bounce;
  while (s < 5.3) {
    const dur = 0.13 + R() * 0.22, h = bounciness * (0.12 + R() * R() * 0.9);
    hops.push({ s, dur, h, pose: opts.poses ? opts.poses[hops.length % opts.poses.length] : PN[Math.floor(R() * PN.length)], roll: (R() - 0.5) * 3.2 * (opts.rollK ?? 1), spin: (R() - 0.5) * 1.4 * (opts.rollK ?? 1) });
    s += dur + 0.05 + R() * 0.25;
  }
  const firstPose = opts.firstPose || (Math.cos(face) < -0.3 ? 'brace' : 'reachUp');
  // lateral walk carried on, but kept in the stream
  const xr = opts.xr || [p.x - 1, p.x + 1];
  const walkX = Math.sin(face) * p.walkV, walkZ = Math.cos(face) * p.walkV;
  const vx = clamp(walkX, (xr[0] - p.x) / 5, (xr[1] - p.x) / 5);
  const a = p.mu * 9.81;
  const pose = {};
  return function at(sIn) {
    const sc = Math.max(0, sIn);
    let x = p.x + vx * sc;
    let z = p.z + drift(sc, a, -walkZ);
    // ---- the fall: tip east about the centre, feet dragged back ----
    const k = clamp(sc / tFall);
    const tip = (Math.PI / 2 - 0.12) * k * k;
    let y = lerp(0.98, 0.16, Math.sin(tip));
    // world orientation: facing (yaw), tipped east (about +x by -tip), then roll and spin from the bounces
    let roll = 0, spin = 0, hop = 0, pa = null, pb = null, pk = 0;
    if (sc > tFall) {
      let rollAcc = 0, spinAcc = 0, prev = null;
      for (const hp of hops) {
        if (sc < hp.s) { pb = hp; break; }
        const u = clamp((sc - hp.s) / hp.dur);
        rollAcc += hp.roll * smooth(0, 1, u); spinAcc += hp.spin * smooth(0, 1, u);
        if (u < 1) hop = hp.h * Math.sin(Math.PI * u);
        prev = hp;
      }
      roll = rollAcc; spin = spinAcc;
      // pose: from the previous hop's pose to the next one's, changing during each hop
      const cur = prev, nxt = pb;
      pa = POSES[cur ? cur.pose : firstPose];
      if (cur) {
        const u = clamp((sc - cur.s) / Math.max(0.05, cur.dur * 0.6));
        const before = POSES[hops.indexOf(cur) > 0 ? hops[hops.indexOf(cur) - 1].pose : firstPose];
        blendPose(before, POSES[cur.pose], smooth(0, 1, u), pose);
      } else blendPose(POSES[firstPose], POSES[firstPose], 0, pose);
      void nxt; void pk;
      y = 0.16 + hop;
    } else {
      const w = POSES[opts.startPose || 'walk'];
      blendPose(w, POSES[firstPose], smooth(0.1, 0.8, k), pose);
    }
    // q = Ry(spin) * Rz(roll) * Rx(-tip) * Ry(face)
    qA.setFromAxisAngle(Y, face);
    qB.setFromAxisAngle(X, -tip);
    qC.setFromAxisAngle(Z, roll);
    const q = new THREE.Quaternion().setFromAxisAngle(Y, spin).multiply(qC).multiply(qB).multiply(qA);
    // tipping moves the body's middle down and the feet back; lying down the middle sits ~0.16 m up (more when rolled on edge)
    y += 0.06 * Math.abs(Math.sin(roll));
    return { x, y, z, q, pose, tip };
  };
}

// ---- the instanced crowd figure: torso, head, hair, upper arms, forearms, thighs, shins ----
const HIP = 0.92, SHO = 1.42, UA = 0.3, FA = 0.28, TH = 0.44, SH = 0.44;
function makeCrowdMesh(scene, n, mat) {
  const lat = (pts, zs, seg = 10) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.scale(1, 1, zs); return g; };
  const torsoGeo = lat([[0.0, -0.06], [0.15, -0.05], [0.16, 0.05], [0.155, 0.2], [0.17, 0.4], [0.165, 0.5], [0.1, 0.56], [0.0, 0.57]], 0.62);
  const headGeo = mergeGeometries([
    new THREE.CylinderGeometry(0.05, 0.06, 0.1, 6).translate(0, 0.06, 0),
    new THREE.SphereGeometry(0.11, 10, 8).scale(0.92, 1.05, 1).translate(0, 0.2, 0),
  ]);
  const hairGeo = new THREE.SphereGeometry(0.118, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.05).translate(0, 0.215, -0.015);
  const cap = (r, L) => new THREE.CapsuleGeometry(r, L - 2 * r, 3, 8).translate(0, -L / 2, 0);
  const uaGeo = cap(0.05, UA);
  const faGeo = cap(0.042, FA);
  const thGeo = cap(0.075, TH);
  const shGeo = cap(0.058, SH);
  const mk = (g) => { const m = new THREE.InstancedMesh(g, mat, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const P = { torso: mk(torsoGeo), head: mk(headGeo), hair: mk(hairGeo), ua: [mk(uaGeo), mk(uaGeo)], fa: [mk(faGeo), mk(faGeo)], th: [mk(thGeo), mk(thGeo)], sh: [mk(shGeo), mk(shGeo)] };
  const all = [P.torso, P.head, P.hair, ...P.ua, ...P.fa, ...P.th, ...P.sh];
  const M = new THREE.Matrix4(), B = new THREE.Matrix4(), L = new THREE.Matrix4(), J = new THREE.Matrix4(), T = new THREE.Matrix4();
  const e = new THREE.Euler(), qq = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
  // a limb: from a joint at (ox, oy, 0) in the pelvis frame, rotated (rx forward swing, rz out), then the lower segment bent
  const limb = (i, up, lo, ox, oy, rx, rz, bend, len, sideSign, kneeBack) => {
    e.set(rx, 0, rz * sideSign, 'XZY');
    L.makeRotationFromEuler(e).setPosition(ox, oy, 0);
    J.multiplyMatrices(B, L);
    up.setMatrixAt(i, J);
    e.set(kneeBack ? -bend : bend, 0, 0, 'XYZ');
    T.makeRotationFromEuler(e).setPosition(0, -len, 0);
    lo.setMatrixAt(i, M.multiplyMatrices(J, T));
  };
  return {
    meshes: all,
    color(i, shirt, pants, skin, hair) {
      P.torso.setColorAt(i, c.set(shirt));
      for (const m of P.ua) m.setColorAt(i, c.set(shirt));
      for (const m of P.fa) m.setColorAt(i, c.set(skin));
      for (const m of [...P.th, ...P.sh]) m.setColorAt(i, c.set(pants));
      P.head.setColorAt(i, c.set(skin)); P.hair.setColorAt(i, c.set(hair));
    },
    // centre: the pelvis-ish middle of the body (world); q: body orientation; s: size
    pose(i, centre, q, pz, s = 1) {
      // the pelvis frame: the body's middle is ~0.15 m above the hips
      v.set(0, -0.12 * s, 0).applyQuaternion(q).add(centre);
      B.compose(v, q, one.set(s, s, s));
      // torso leans forward by hunch about the hips
      e.set(pz.hunch, 0, 0, 'XYZ');
      T.makeRotationFromEuler(e);
      M.multiplyMatrices(B, T);
      P.torso.setMatrixAt(i, M);
      const Bt = M.clone();
      e.set(pz.head, 0, 0, 'XYZ');
      T.makeRotationFromEuler(e).setPosition(0, SHO - HIP + 0.04, 0);
      P.head.setMatrixAt(i, J.multiplyMatrices(Bt, T)); P.hair.setMatrixAt(i, J);
      // arms hang from the shoulders (in the torso's frame); + swing = forward (+z)
      const saveB = B.clone(); B.copy(Bt);
      limb(i, P.ua[0], P.fa[0], -0.215, SHO - HIP - 0.04, -pz.shL[0], pz.shL[1], -pz.elL, UA, -1, false);
      limb(i, P.ua[1], P.fa[1], 0.215, SHO - HIP - 0.04, -pz.shR[0], pz.shR[1], -pz.elR, UA, 1, false);
      B.copy(saveB);
      limb(i, P.th[0], P.sh[0], -0.09, 0.0, -pz.hipL[0], pz.hipL[1], pz.knL, TH, -1, false);
      limb(i, P.th[1], P.sh[1], 0.09, 0.0, -pz.hipR[0], pz.hipR[1], pz.knR, TH, 1, false);
    },
    hide(i) { M.makeScale(0, 0, 0); for (const m of all) m.setMatrixAt(i, M); },
    commit() { for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } },
  };
}

// ---- you.js figures: set joints from the same pose table ----
function poseFigure(F, centre, q, pz) {
  // the root sits at the figure's right sole; its pelvis ~0.91 m up. Put the pelvis at the centre (minus 0.12 along the body)
  F.root.quaternion.copy(q);
  const off = new THREE.Vector3(0.105, 0.91 + 0.1, 0).applyQuaternion(q);
  F.root.position.copy(centre).sub(off);
  F.pelvis.position.set(0.105, 0.91, 0);
  F.pelvis.rotation.set(0, 0, 0);
  F.torso.rotation.set(pz.hunch, 0, 0);
  F.neck.rotation.set(pz.head * 0.5, 0, 0);
  F.head.rotation.set(pz.head * 0.5, 0, 0);
  F.legs.forEach((L, i) => {
    const hp = i === 0 ? pz.hipR : pz.hipL, kn = i === 0 ? pz.knR : pz.knL;
    // you.js: legs[0] is at x -0.105 (the figure's right); rotation.x negative swings the leg forward (+z)
    L.hip.rotation.set(-hp[0], 0, (i === 0 ? -1 : 1) * hp[1], 'XYZ');
    L.knee.rotation.set(kn, 0, 0);
    L.ankle.rotation.set(-0.2 - 0.3 * kn * 0.3, 0, 0);
  });
  F.arms.forEach((A, i) => {
    const sh = i === 0 ? pz.shR : pz.shL, el = i === 0 ? pz.elR : pz.elL;
    A.sh.rotation.set(-sh[0], 0, A.sx * (0.1 + sh[1]), 'XZY');
    A.el.rotation.set(-el, 0, 0);
    A.wr.rotation.set(0.1, 0, 0);
    A.fingers.forEach((f, j) => f.forEach((seg, k) => seg.rotation.set(0, 0, (k === 0 ? 0.3 : 0.45) * (0.6 + 0.1 * j))));
    A.thumb.forEach((seg) => seg.rotation.set(0, 0, 0.2));
  });
}

export function makePeople(scene) {
  const group = new THREE.Group();
  scene.add(group);
  // ---- the crowd ----
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 });
  const n = PEOPLE.length;
  const crowd = makeCrowdMesh(group, n, mat);
  const plans = PEOPLE.map((p, i) => {
    crowd.color(i, p.shirt, p.pants, p.skin, p.hair);
    const faceYaw = p.yaw + Math.PI;                       // layout yaw 0 = east; figures face +z at 0
    const xr = p.far ? [Math.sign(p.x) * 20.8, Math.sign(p.x) * 23.6].sort((a, b) => a - b) : p.x > 0 ? [1.25, 5.5] : [-4.15, -1.25];
    return planPerson({ ...p, faceYaw, walkV: 0.9 + p.seed * 0.7 }, p.seed, { xr });
  });
  // ---- you and the five ----
  const youFig = makeYou(group, { hoodie: 0xd8342a, jeans: 0x2a3550, skin: 0xd09a74, hair: 0x2a1a10 });
  const youPlan = planPerson({ x: YOU.x, z: YOU.z, faceYaw: Math.PI, walkV: 0, mu: 0.6, bounce: 0.2 }, 0.4242, {
    xr: [YOU.x - 0.3, YOU.x + 0.3], firstPose: 'superman', startPose: 'stand', calm: true, rollK: 0.12, poses: ['superman', 'superman', 'reachUp', 'superman', 'brace', 'superman'],
  });
  const heroFigs = HEROES.map((h) => makeYou(group, { hoodie: h.cloth[0], jeans: h.cloth[1], skin: h.cloth[2], hair: h.cloth[3] }));
  const HP = [
    ['starfish', 'tuck', 'flail', 'side', 'reachUp', 'kneel', 'shield', 'starfish', 'sit', 'flail', 'tuck', 'side', 'starfish', 'reachUp', 'kneel'],
    ['sit', 'shield', 'starfish', 'kneel', 'tuck', 'flail', 'reachUp', 'side', 'sit', 'starfish', 'shield', 'kneel', 'flail', 'tuck', 'side'],
    ['side', 'flail', 'tuck', 'starfish', 'shield', 'sit', 'kneel', 'reachUp', 'flail', 'side', 'starfish', 'tuck', 'shield', 'sit', 'kneel'],
    ['tuck', 'reachUp', 'side', 'sit', 'starfish', 'kneel', 'flail', 'shield', 'tuck', 'reachUp', 'sit', 'side', 'starfish', 'kneel', 'flail'],
    ['kneel', 'starfish', 'shield', 'flail', 'side', 'tuck', 'sit', 'reachUp', 'kneel', 'starfish', 'flail', 'shield', 'side', 'tuck', 'sit'],
  ];
  const heroPlans = HEROES.map((h, i) => planPerson({ x: h.x, z: h.z, faceYaw: h.yaw + Math.PI, walkV: 0.6 + 0.2 * i, mu: 0.6, bounce: 0.5 + 0.1 * i }, 0.137 + i * 0.173, {
    xr: h.x > 0 ? [Math.max(1.3, h.x - 0.8), Math.min(5.4, h.x + 0.8)] : [Math.max(-4.1, h.x - 0.8), Math.min(-1.3, h.x + 0.8)], poses: HP[i],
  }));
  const objects = [group];
  const tmp = new THREE.Vector3();
  return {
    objects,
    you: youFig,
    youAt: (s) => youPlan(s),
    frame(v, s) {
      for (let i = 0; i < n; i++) {
        const r = plans[i](s);
        crowd.pose(i, tmp.set(r.x, r.y, r.z), r.q, r.pose, PEOPLE[i].kid ? 0.72 : 1);
      }
      crowd.commit();
      { const r = youPlan(s); poseFigure(youFig, tmp.set(r.x, r.y, r.z), r.q, r.pose); }
      heroFigs.forEach((F, i) => { const r = heroPlans[i](s); poseFigure(F, tmp.set(r.x, r.y, r.z), r.q, r.pose); });
    },
  };
}
