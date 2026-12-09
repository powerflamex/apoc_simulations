// The people: you (red hoodie), five people round you drawn as jointed figures (you.js), and the crowd as instanced
// low-poly figures with elbows and knees.
// Before the stop (story s < 0, real time) everyone walks: a real gait, their own pace. At the stop the road grabs their
// feet; they tip over EAST (on their face, back or side, whichever way they faced) and are flat in ~0.31 s (0:09 of video);
// then they slide on, bouncing, rolling and flailing, losing ~13 mph a second like you. The bounces and pose changes are
// laid out in VIDEO time (every 1.1-2.4 s) so nobody holds a pose for long whatever the slow motion is doing. After posing,
// every figure is lifted if any part of it would be under the road (rework, Dec 9: limbs had sunk into it).
// Smoke trails stream back from everyone sliding (friction heat: physics.mjs, 2.7 kW per kg). At the tower they go into
// the dust and are hidden there (nobody is shown hurt).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PEOPLE, HEROES, YOU } from './layout.js';
import { drift, sOf, vOf, S, D_TOWER, V_STOP, rateAt, speed } from './timeline.js';
import { makeYou } from './you.js';
import { rng, clamp, lerp, smooth } from './util.js';

const T_FALL = 0.31;
const qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), qC = new THREE.Quaternion();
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
  grabL: { shL: [1.3, 1.45], shR: [0.4, 0.3], elL: 0.1, elR: 1.2, hipL: [0.7, 0.35], hipR: [0.1, 0.2], knL: 1.0, knR: 0.5, hunch: 0.2, head: 0.1 },
  grabR: { shL: [0.3, 0.4], shR: [1.4, 1.5], elL: 1.1, elR: 0.1, hipL: [0.2, 0.15], hipR: [0.9, 0.4], knL: 0.4, knR: 1.1, hunch: 0.2, head: 0.1 },
  arch: { shL: [-0.9, 0.7], shR: [-1.0, 0.8], elL: 0.2, elR: 0.3, hipL: [-0.5, 0.2], hipR: [-0.35, 0.25], knL: 0.8, knR: 0.5, hunch: -0.35, head: -0.5 },
};
const PN = ['brace', 'reachUp', 'starfish', 'tuck', 'sit', 'kneel', 'flail', 'side', 'shield', 'grabL', 'grabR', 'arch', 'superman'];
function blendPose(a, b, k, out = {}) {
  for (const key of Object.keys(a)) {
    const va = a[key], vb = b[key];
    out[key] = Array.isArray(va) ? [lerp(va[0], vb[0], k), lerp(va[1], vb[1], k)] : lerp(va, vb, k);
  }
  return out;
}
// the walking gait at phase ph (radians)
function gait(ph, out) {
  const sw = Math.sin(ph), c = Math.cos(ph);
  out.hipL = [0.36 * sw, 0.03]; out.hipR = [-0.36 * sw, 0.03];
  out.knL = 0.12 + 0.55 * Math.max(0, -Math.sin(ph - 0.6)); out.knR = 0.12 + 0.55 * Math.max(0, Math.sin(ph - 0.6));
  out.shL = [-0.32 * sw, 0.1]; out.shR = [0.32 * sw, 0.1];
  out.elL = 0.3 + 0.1 * c; out.elR = 0.3 - 0.1 * c;
  out.hunch = 0.04; out.head = 0;
  return out;
}

// ---- one person's motion: a plan made once (seeded), evaluated at story time s ----
// returns { x, y (centre of the body above the road), z, q (body orientation, world), pose, down, hop }
export function planPerson(p, seed, opts = {}) {
  const R = rng(Math.floor(seed * 1e9) + 7);
  const face = p.faceYaw;                   // world yaw the figure faces (0 = +z = west, toward the camera)
  const tFall = T_FALL * (0.88 + 0.25 * R());
  const vFall = vOf(tFall);
  // the fall itself takes ~8 s of video: three poses through it (a reflex, a grab at the air, ready to land)
  const fallPoses = opts.fallPoses || [Math.cos(face) < -0.3 ? 'brace' : 'reachUp', PN[Math.floor(R() * 12)], Math.cos(face) < -0.3 ? 'superman' : 'arch'];
  // the bounces after the fall, laid out in video time: [start s, duration, height]; pose, roll and spin change at each
  const hops = [];
  const bounciness = opts.calm ? 0.35 : 0.6 + 0.6 * p.bounce;
  let v = vFall + 0.2 + R() * 0.6;
  while (v < 46) {
    const dv = 0.7 + R() * 0.8, h = bounciness * (0.12 + R() * R() * 0.9);
    const s0 = sOf(v), s1 = sOf(v + dv);
    hops.push({ s: s0, dur: Math.max(0.01, s1 - s0), h, pose: opts.poses ? opts.poses[hops.length % opts.poses.length] : PN[Math.floor(R() * PN.length)], roll: (R() - 0.5) * 3.4 * (opts.rollK ?? 1), spin: (R() - 0.5) * 1.6 * (opts.rollK ?? 1) });
    v += dv + 0.4 + R() * 1.1;
  }
  // sideways walking carried on, kept in the stream
  const xr = opts.xr || [p.x - 1, p.x + 1];
  const walkX = Math.sin(face) * p.walkV, walkZ = Math.cos(face) * p.walkV;
  const vx = clamp(walkX, (xr[0] - p.x) / 6.2, (xr[1] - p.x) / 6.2);
  const a = p.mu * 9.81;
  const ph0 = R() * 6.28, cad = 2 * Math.PI * (0.85 + 0.15 * R()) * (p.walkV > 0.2 ? 1 : 0);
  const pose = {}, pw = {};
  return function at(sIn) {
    let x = p.x + vx * sIn;
    // (you are the frame itself: you stay put and the camera rides with you)
    let z = opts.pinZ ? p.z : p.z + drift(sIn, a, -walkZ);
    if (sIn < 0) {
      // walking: the gait, a slight bob
      gait(ph0 + cad * sIn, pose);
      if (p.walkV <= 0.2) blendPose(POSES.stand, POSES.stand, 0, pose);
      qA.setFromAxisAngle(Y, face);
      return { x, y: 0.98 + 0.025 * Math.abs(Math.cos(ph0 + cad * sIn)) * (p.walkV > 0.2 ? 1 : 0), z, q: qA.clone(), pose, tip: 0, down: 0, hop: 0 };
    }
    const sc = sIn;
    // ---- the fall: tip east about the middle, feet dragged back ----
    const k = clamp(sc / tFall);
    const tip = (Math.PI / 2 - 0.12) * k * k;
    let y = lerp(0.98, 0.16, Math.sin(tip));
    let roll = 0, spin = 0, hop = 0;
    if (sc > tFall) {
      let rollAcc = 0, spinAcc = 0, prev = null;
      for (const hp of hops) {
        if (sc < hp.s) break;
        const u = clamp((sc - hp.s) / hp.dur);
        rollAcc += hp.roll * smooth(0, 1, u); spinAcc += hp.spin * smooth(0, 1, u);
        if (u < 1) hop = hp.h * Math.sin(Math.PI * u);
        prev = hp;
      }
      roll = rollAcc; spin = spinAcc;
      const i = prev ? hops.indexOf(prev) : -1;
      const before = POSES[i > 0 ? hops[i - 1].pose : fallPoses[2]];
      if (prev) blendPose(before, POSES[prev.pose], smooth(0, 1, clamp((sc - prev.s) / Math.max(1e-3, prev.dur * 0.7))), pose);
      else blendPose(POSES[fallPoses[2]], POSES[fallPoses[2]], 0, pose);
      y = 0.16 + hop;
    } else {
      // walk (frozen at the stop) -> three poses through the fall
      gait(ph0, pw);
      if (p.walkV <= 0.2) blendPose(POSES.stand, POSES.stand, 0, pw);
      const f = k;
      if (f < 0.35) blendPose(pw, POSES[fallPoses[0]], smooth(0.02, 0.35, f), pose);
      else if (f < 0.7) blendPose(POSES[fallPoses[0]], POSES[fallPoses[1]], smooth(0.35, 0.7, f), pose);
      else blendPose(POSES[fallPoses[1]], POSES[fallPoses[2]], smooth(0.7, 1, f), pose);
    }
    // q = Ry(spin) * Rz(roll) * Rx(-tip) * Ry(face)
    qA.setFromAxisAngle(Y, face);
    qB.setFromAxisAngle(X, -tip);
    qC.setFromAxisAngle(Z, roll);
    const q = new THREE.Quaternion().setFromAxisAngle(Y, spin).multiply(qC).multiply(qB).multiply(qA);
    y += 0.06 * Math.abs(Math.sin(roll));
    return { x, y, z, q, pose, tip, down: sc > tFall ? 1 : 0, hop };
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
  const geos = { torso: torsoGeo, head: headGeo, hair: hairGeo, ua: cap(0.05, UA), fa: cap(0.042, FA), th: cap(0.075, TH), sh: cap(0.058, SH) };
  const mk = (g) => { const m = new THREE.InstancedMesh(g, mat, n); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; };
  const P = { torso: mk(geos.torso), head: mk(geos.head), hair: mk(geos.hair), ua: [mk(geos.ua), mk(geos.ua)], fa: [mk(geos.fa), mk(geos.fa)], th: [mk(geos.th), mk(geos.th)], sh: [mk(geos.sh), mk(geos.sh)] };
  const all = [P.torso, P.head, P.hair, ...P.ua, ...P.fa, ...P.th, ...P.sh];
  const B = new THREE.Matrix4(), L = new THREE.Matrix4(), T = new THREE.Matrix4();
  const e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(), pt = new THREE.Vector3();
  // the parts' matrices for one figure, and the points checked against the road (local point, radius)
  const mats = Array.from({ length: 11 }, () => new THREE.Matrix4());
  const CHECK = [
    [0, [[0.16, 0, 0.1], [-0.16, 0, 0.1], [0.16, 0, -0.1], [-0.16, 0, -0.1], [0.17, 0.45, 0.1], [-0.17, 0.45, -0.1], [0.17, 0.45, -0.1], [-0.17, 0.45, 0.1]], 0.02],
    [1, [[0, 0.2, 0]], 0.13],
    [3, [[0, -UA, 0]], 0.06], [4, [[0, -UA, 0]], 0.06], [5, [[0, -FA, 0]], 0.06], [6, [[0, -FA, 0]], 0.06],
    [7, [[0, -TH, 0]], 0.08], [8, [[0, -TH, 0]], 0.08], [9, [[0, -SH, 0]], 0.08], [10, [[0, -SH, 0]], 0.08],
  ];
  const limb = (iu, il, base, ox, oy, rx, rz, bend, len, sideSign) => {
    e.set(rx, 0, rz * sideSign, 'XZY');
    L.makeRotationFromEuler(e).setPosition(ox, oy, 0);
    mats[iu].multiplyMatrices(base, L);
    e.set(bend, 0, 0, 'XYZ');
    T.makeRotationFromEuler(e).setPosition(0, -len, 0);
    mats[il].multiplyMatrices(mats[iu], T);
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
    // centre: the middle of the body (your frame); q: body orientation; s: size. Lifted if any part would be under the road.
    pose(i, centre, q, pz, s = 1) {
      v.set(0, -0.12 * s, 0).applyQuaternion(q).add(centre);
      B.compose(v, q, one.set(s, s, s));
      e.set(pz.hunch, 0, 0, 'XYZ');
      T.makeRotationFromEuler(e);
      mats[0].multiplyMatrices(B, T);                                // torso
      e.set(pz.head, 0, 0, 'XYZ');
      T.makeRotationFromEuler(e).setPosition(0, SHO - HIP + 0.04, 0);
      mats[1].multiplyMatrices(mats[0], T); mats[2].copy(mats[1]);   // head, hair
      limb(3, 5, mats[0], -0.215, SHO - HIP - 0.04, -pz.shL[0], pz.shL[1], -pz.elL, UA, -1);
      limb(4, 6, mats[0], 0.215, SHO - HIP - 0.04, -pz.shR[0], pz.shR[1], -pz.elR, UA, 1);
      limb(7, 9, B, -0.09, 0.0, -pz.hipL[0], pz.hipL[1], pz.knL, TH, -1);
      limb(8, 10, B, 0.09, 0.0, -pz.hipR[0], pz.hipR[1], pz.knR, TH, 1);
      let lift = 0;
      for (const [k, pts, r] of CHECK) for (const p of pts) { pt.set(p[0], p[1], p[2]).applyMatrix4(mats[k]); lift = Math.max(lift, r * s + 0.015 - pt.y); }
      const parts = [P.torso, P.head, P.hair, P.ua[0], P.ua[1], P.fa[0], P.fa[1], P.th[0], P.th[1], P.sh[0], P.sh[1]];
      for (let k = 0; k < 11; k++) { if (lift > 0) mats[k].elements[13] += lift; parts[k].setMatrixAt(i, mats[k]); }
      return lift;
    },
    hide(i) { T.makeScale(0, 0, 0); for (const m of all) m.setMatrixAt(i, T); },
    commit() { for (const m of all) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } },
  };
}

// ---- you.js figures: set joints from the same pose table, then lift clear of the road ----
const fp = new THREE.Vector3();
function poseFigure(F, centre, q, pz) {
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
    L.hip.rotation.set(-hp[0], 0, (i === 0 ? -1 : 1) * hp[1], 'XYZ');
    L.knee.rotation.set(kn, 0, 0);
    L.ankle.rotation.set(-0.2 - 0.09 * kn, 0, 0);
  });
  F.arms.forEach((A, i) => {
    const sh = i === 0 ? pz.shR : pz.shL, el = i === 0 ? pz.elR : pz.elL;
    A.sh.rotation.set(-sh[0], 0, A.sx * (0.1 + sh[1]), 'XZY');
    A.el.rotation.set(-el, 0, 0);
    A.wr.rotation.set(0.1, 0, 0);
    A.fingers.forEach((f, j) => f.forEach((seg, k) => seg.rotation.set(0, 0, (k === 0 ? 0.3 : 0.45) * (0.6 + 0.1 * j))));
    A.thumb.forEach((seg) => seg.rotation.set(0, 0, 0.2));
  });
  // nothing under the road: check the joints (with the size of what hangs off them) and lift the whole figure
  F.root.updateMatrixWorld(true);
  let lift = 0;
  const chk = (o, r) => { o.getWorldPosition(fp); lift = Math.max(lift, r + 0.015 - fp.y); };
  for (const L of F.legs) { chk(L.knee, 0.07); chk(L.ankle, 0.16); }
  for (const A of F.arms) { chk(A.el, 0.06); chk(A.wr, 0.14); }
  chk(F.head, 0.12); chk(F.neck, 0.1); chk(F.pelvis, 0.13);
  // (the hands' and shoes' ends: a point 0.18 m past the wrist / ankle along the bone)
  for (const A of F.arms) { fp.set(0, -0.18, 0).applyMatrix4(A.wr.matrixWorld); lift = Math.max(lift, 0.04 - fp.y); }
  for (const L of F.legs) { fp.set(0, -0.08, 0.16).applyMatrix4(L.ankle.matrixWorld); lift = Math.max(lift, 0.05 - fp.y); }
  if (lift > 0) { F.root.position.y += lift; F.root.updateMatrixWorld(true); }
  return lift;
}

// ---- smoke trails: soft grey puffs streaming back from everyone sliding on the road ----
function makeTrails(scene, n) {
  const geo = new THREE.PlaneGeometry(1, 1);
  const pos = new Float32Array(n * 4), col = new Float32Array(n * 2);
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(pos, 4));     // xyz, size
  geo.setAttribute('aA', new THREE.InstancedBufferAttribute(col, 2));     // alpha, seed
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `attribute vec4 aP; attribute vec2 aA; varying vec2 vUv; varying vec2 vA;
      void main() { vUv = uv; vA = aA; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec2 vA;
      void main() { vec2 d = vUv - 0.5; float r = length(d) * 2.0; float a = (1.0 - smoothstep(0.35, 1.0, r)) * vA.x;
        if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.62, 0.6, 0.57) * (0.85 + 0.2 * vA.y), a); }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false; mesh.castShadow = false; mesh.renderOrder = 2;
  scene.add(mesh);
  let k = 0;
  return {
    begin() { k = 0; },
    add(x, y, z, size, a, seed) { if (k >= n) return; pos.set([x, y, z, size], k * 4); col.set([a, seed], k * 2); k++; },
    commit() { for (let i = k; i < n; i++) { pos.set([0, -50, 0, 0], i * 4); col.set([0, 0], i * 2); } geo.attributes.aP.needsUpdate = true; geo.attributes.aA.needsUpdate = true; },
  };
}

export function makePeople(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0 });
  const n = PEOPLE.length;
  const crowd = makeCrowdMesh(group, n, mat);
  const plans = PEOPLE.map((p, i) => {
    crowd.color(i, p.shirt, p.pants, p.skin, p.hair);
    const faceYaw = p.yaw + Math.PI;                       // layout yaw 0 = east; figures face +z at 0
    return planPerson({ ...p, faceYaw, walkV: 0.9 + p.seed * 0.7 }, p.seed, { xr: p.xr });
  });
  // ---- you and the five ----
  const youFig = makeYou(group, { hoodie: 0xd8342a, jeans: 0x2a3550, skin: 0xd09a74, hair: 0x2a1a10 });
  const youPlan = planPerson({ x: YOU.x, z: YOU.z, faceYaw: Math.PI, walkV: 1.4, mu: 0.6, bounce: 0.2 }, 0.4242, {
    xr: [YOU.x - 0.3, YOU.x + 0.3], fallPoses: ['brace', 'reachUp', 'superman'], calm: true, rollK: 0.12, pinZ: true,
    poses: ['superman', 'grabR', 'superman', 'reachUp', 'superman', 'brace', 'superman', 'grabL', 'superman', 'reachUp', 'superman', 'brace', 'superman', 'grabR'],
  });
  const heroFigs = HEROES.map((h) => makeYou(group, { hoodie: h.cloth[0], jeans: h.cloth[1], skin: h.cloth[2], hair: h.cloth[3] }));
  const HP = [
    ['starfish', 'tuck', 'grabL', 'flail', 'side', 'reachUp', 'kneel', 'shield', 'arch', 'sit', 'flail', 'tuck', 'grabR', 'side', 'starfish', 'reachUp', 'kneel', 'arch'],
    ['sit', 'grabR', 'shield', 'starfish', 'kneel', 'tuck', 'flail', 'reachUp', 'arch', 'side', 'sit', 'starfish', 'grabL', 'shield', 'kneel', 'flail', 'tuck', 'side'],
    ['side', 'flail', 'grabL', 'tuck', 'starfish', 'arch', 'shield', 'sit', 'kneel', 'reachUp', 'flail', 'side', 'grabR', 'starfish', 'tuck', 'shield', 'sit', 'kneel'],
    ['tuck', 'reachUp', 'grabR', 'side', 'sit', 'arch', 'starfish', 'kneel', 'flail', 'shield', 'tuck', 'grabL', 'reachUp', 'sit', 'side', 'starfish', 'kneel', 'flail'],
    ['kneel', 'starfish', 'shield', 'grabL', 'flail', 'side', 'arch', 'tuck', 'sit', 'reachUp', 'kneel', 'starfish', 'grabR', 'flail', 'shield', 'side', 'tuck', 'sit'],
  ];
  const heroPlans = HEROES.map((h, i) => planPerson({ x: h.x, z: h.z, faceYaw: h.yaw + Math.PI, walkV: 0.9 + 0.15 * i, mu: 0.6, bounce: 0.5 + 0.1 * i }, 0.137 + i * 0.173, {
    xr: h.x > 0 ? [Math.max(1.3, h.x - 0.8), Math.min(5.4, h.x + 0.8)] : [Math.max(-2.4, h.x - 0.6), Math.min(-1.3, h.x + 0.6)], poses: HP[i],
  }));
  const trails = makeTrails(group, 3200);
  const tmp = new THREE.Vector3();
  const R = rng(99);
  const seeds = Array.from({ length: n + 6 }, () => R());
  // smoke behind one slider: puffs born every 0.14 s of video, living 1.3 s, carried back (the road drags the air next to it)
  const trail = (id, v, r) => {
    if (!r.down || r.hop > 0.35) return;
    const back = 0.06 * (speed(sOf(v)) * rateAt(v));            // m per video s: a fraction of how fast the ground passes
    for (let j = 0; j < 9; j++) {
      const age = ((v / 0.14 + seeds[id] * 9 + j) % 9) * 0.14 + (v % 0.14) * 0;
      const a = age / 1.26;
      if (a >= 1) continue;
      tmp.set(r.x + (seeds[(id + j) % seeds.length] - 0.5) * 0.5, 0.12 + 0.55 * a, r.z + 0.4 + back * age);
      if (tmp.z > -4.5) continue;                                   // (none right under the lens: they read as blurry bubbles)
      trails.add(tmp.x, tmp.y, tmp.z, 0.35 + 1.1 * a, 0.22 * (1 - a) * smooth(0, 0.1, a), seeds[(id * 3 + j) % seeds.length]);
    }
  };
  return {
    objects: [group],
    you: youFig,
    youAt: (s) => youPlan(s),
    frame(v, s) {
      trails.begin();
      const face = S(s) - D_TOWER;                                // the tower's face, in your frame (z)
      for (let i = 0; i < n; i++) {
        const r = plans[i](s);
        // at the tower: into the dust (hidden there; the dust is thick by then)
        if (r.z < face + 3) { crowd.hide(i); continue; }
        crowd.pose(i, tmp.set(r.x, r.y, r.z), r.q, r.pose, PEOPLE[i].kid ? 0.72 : 1);
        if (r.z > -60 && v > V_STOP) trail(i, v, r);
      }
      crowd.commit();
      { const r = youPlan(s); poseFigure(youFig, tmp.set(r.x, r.y, r.z), r.q, r.pose); if (v > V_STOP) trail(n, v, r); }
      heroFigs.forEach((F, i) => {
        const r = heroPlans[i](s);
        F.root.visible = r.z >= face + 3;
        poseFigure(F, tmp.set(r.x, r.y, r.z), r.q, r.pose);
        if (v > V_STOP) trail(n + 1 + i, v, r);
      });
      trails.commit();
    },
  };
}
