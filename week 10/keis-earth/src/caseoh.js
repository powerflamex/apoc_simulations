// CaseOh (the jupiter-2011 figure: headset, curly reddish-brown hair, full beard, NASA suit) and his blaster. His evening:
// climbs out of the pod's hatch, dizzy, waves; turns round to the gold face behind him; runs to hide behind the news kiosk;
// runs at you with the wave and stands on the step beside you; turns to you, pulls the blaster ("I got a gun!"); fires into
// the swarm; reloads; looks at you, looks at the pod... and sprints back across the plaza and dives into the pod.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeFigure, FIG, mixP, STAND, run, yawTo, ang, std } from './crew.js';
import { smooth, clamp, lerp, keys } from './util.js';
import { B, CAM0, SHOTS, KIOSK, groundY } from './timeline.js';

const sm = smooth;
export const S1 = { x: 2.05, y: 0.42, z: -42.45 };          // where he stands in the basin, in front of the pod
export const HIDE = { x: KIOSK.x + 0.4, z: KIOSK.z + 1.55 };   // crouched at the kiosk (your side of it)
export const STAND_AT = { x: -0.55, z: -3.3 };                  // at the foot of your steps, a little to your left
const PATH1 = [[S1.x, S1.z], [-1.6, -37.6], [HIDE.x, HIDE.z]];
const PATH2 = [[HIDE.x, HIDE.z], [-5.2, -14.0], [-1.6, -5.0], [STAND_AT.x, STAND_AT.z]];
const PATH3 = [[STAND_AT.x, STAND_AT.z], [-0.3, -6.0], [0.6, -36.8], [S1.x, S1.z]];
function along(path, u, out) {
  // u in 0..1 of the path's length; returns x, z and the heading
  let L = 0; const seg = [];
  for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(l); L += l; }
  let d = clamp(u) * L;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = clamp(d / seg[i]), a = path[i], b = path[i + 1];
      out.x = a[0] + (b[0] - a[0]) * k; out.z = a[1] + (b[1] - a[1]) * k; out.yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); out.L = L; return out;
    }
    d -= seg[i];
  }
  return out;
}

export function makeCaseOh(scene, pod) {
  const F = makeFigure('caseoh', FIG.caseoh);
  scene.add(F.root);
  F.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const blaster = new THREE.Group();
  { const bm = std(0x2c3038, 0.35, { metalness: 0.7 }), om = std(0xff7a18, 0.4, { emissive: new THREE.Color(0xff5a00), emissiveIntensity: 0.6 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.2, 0.7, 3, 0.04), bm); body.position.z = 0.2; blaster.add(body);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.5, 16), bm); brl.rotation.x = Math.PI / 2; brl.position.set(0, 0.03, 0.75); blaster.add(brl);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16), om); r.position.set(0, 0.03, 0.55 + i * 0.1); blaster.add(r); }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 14), om); tank.rotation.x = Math.PI / 2; tank.position.set(0, 0.14, 0.15); blaster.add(tank);
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.2, 0.09, 2, 0.02), bm); grip.position.set(0, -0.16, 0.0); grip.rotation.x = 0.3; blaster.add(grip);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.8), transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }));
    muzzle.position.set(0, 0.03, 1.08); blaster.add(muzzle); blaster.userData.muzzle = muzzle;
    blaster.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  scene.add(blaster);
  const cam = new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z);
  const tmp = new THREE.Vector3(), at = {};
  const out = { F, blaster, head: new THREE.Vector3(), pos: new THREE.Vector3(), muzzle: new THREE.Vector3(), shotK: 0, visible: false };
  // aimTarget(j): where shot j's Kei is (set by main once the swarm exists)
  out.aimTarget = null;

  out.frame = (t) => {
    let x = S1.x, z = S1.z, y = S1.y, yaw = yawTo(S1.x, S1.z, cam.x, cam.z), pitch = 0;
    let q = mixP(STAND, { head: [0.05, 0, 0] }, 1);
    let vis = t >= B.climb && t < B.dive + 0.5;
    let gunK = 0;
    if (t < B.run1) {
      // out of the hatch: up through it, then forward and down into the water in front of the pod
      const hp = pod.hatchP, hn = pod.hatchN;
      const a = sm(B.climb, B.climb + 0.5, t), b = sm(B.climb + 0.45, B.climb + 0.85, t);
      const p0 = new THREE.Vector3(hp.x, hp.y - 1.75, hp.z).addScaledVector(hn, -0.45), p1 = new THREE.Vector3(hp.x, hp.y - 0.95, hp.z).addScaledVector(hn, 0.15);
      const p = p0.clone().lerp(p1, a).lerp(new THREE.Vector3(S1.x, S1.y, S1.z), b);
      x = p.x; y = p.y; z = p.z;
      q = mixP(q, { lean: 0.35, arms: [[-2.3, 0, 0.6, 0.8], [-2.3, 0, -0.6, 0.8]], head: [-0.3, 0, 0] }, (1 - b) * (t < B.climb + 0.9 ? 1 : 0));
      // dizzy: sways, head lolling, arms out
      const dz = sm(B.climb + 0.8, B.climb + 1.0, t) * (1 - sm(B.wave - 0.1, B.wave + 0.3, t));
      q = mixP(q, { roll: 0.12 * Math.sin(t * 5.5), head: [0.15 * Math.sin(t * 4.1), 0.3 * Math.sin(t * 3.3), 0.35 * Math.sin(t * 5.1)], arms: [[-0.4, 0, 1.1, 0.3], [-0.4, 0, -1.1, 0.3]], legs: [[0, 0.15, 0.1], [0, -0.15, 0.1]] }, dz);
      // the wave (his right arm, -x side), a big grin at the crowd
      const wv = sm(B.wave, B.wave + 0.25, t) * (1 - sm(B.hush, B.hush + 0.5, t));
      q = mixP(q, { ...q, arms: [[-0.2, 0, 0.3, 0.5], [-0.3, -0.2, -2.5 + 0.4 * Math.sin(t * 13), 0.9]], head: [-0.1, 0.25 * Math.sin(t * 1.4), 0.15] }, wv);
      // the hush: arm down slowly, head tilted (what's wrong?)
      const hu = sm(B.hush, B.hush + 0.6, t);
      q = mixP(q, { ...q, head: [0.0, 0.0, -0.35] }, hu * (1 - sm(B.noticed, B.noticed + 0.3, t)));
      // he turns round to the face behind him, and jumps back from it
      const nt = sm(B.noticed, B.noticed + 0.35, t);
      yaw = ang(yaw, yawTo(x, z, pod.hatchP.x, pod.hatchP.z), nt * 0.75);
      q = mixP(q, { ...q, head: [-0.55, 0.9, 0], lean: -0.15 }, nt);
      const jb = sm(10.75, 11.0, t);
      q = mixP(q, { lean: -0.3, arms: [[-2.0, 0.4, 0.9, 1.6], [-2.0, -0.4, -0.9, 1.6]], head: [-0.4, 0.5, 0], legs: [[0.3, 0.12, 0.3], [-0.4, -0.12, 0.5]] }, jb);
      z += 0.35 * jb;
    } else if (t < B.hide) {
      // run to the kiosk (out of the basin over the near-left rim)
      const u = sm(B.run1, B.hide, t) * 0.92 + 0.08 * clamp((t - B.run1) / (B.hide - B.run1));
      along(PATH1, u, at); x = at.x; z = at.z; yaw = at.yaw;
      const rim = Math.hypot(x, z + 42) < 5.3;
      y = rim ? 0.42 * (1 - sm(4.6, 5.3, Math.hypot(x, z + 42))) : 0;
      q = run((t - B.run1) * 12.5, 0.6, 1.05);
    } else if (t < B.run2) {
      // crouched at the kiosk, peeking round it
      x = HIDE.x; z = HIDE.z; yaw = Math.PI + 0.25;
      q = { lean: 0.3, pelvisY: -0.5, arms: [[-1.0, 0.2, 0.5, 2.0], [-1.0, -0.2, -0.5, 2.0]], legs: [[-1.6, 0.25, 2.5], [-1.6, -0.25, 2.5]], head: [0.1, 0.6 * Math.sin(t * 0.9), 0] };
      q = mixP(STAND, q, sm(B.hide - 0.2, B.hide + 0.25, t));
    } else if (t < B.arrive) {
      // run at you, with everyone
      const u = clamp((t - B.run2) / (B.arrive - B.run2));
      along(PATH2, u * u * (1.8 - 0.8 * u), at); x = at.x; z = at.z; yaw = at.yaw;
      y = groundY(x, z);
      q = run((t - B.run2) * 11, 0.0, 1.0);
      q = mixP(q, STAND, sm(B.arrive - 0.25, B.arrive, t));
    } else if (t < B.run3) {
      x = STAND_AT.x; z = STAND_AT.z; y = groundY(x, z);
      yaw = Math.PI + 0.15;
      q = mixP(STAND, { lean: 0.15 + 0.04 * Math.sin(t * 6), arms: [[-0.4, 0, 0.4, 0.8], [-0.4, 0, -0.4, 0.8]], head: [0.1, 0, 0] }, 1 - sm(B.gun - 0.4, B.gun, t));
      // turns to you, the blaster: "I got a gun!"
      const tg = sm(B.gun, B.gun + 0.35, t) * (1 - sm(31.65, 32.0, t));
      yaw = ang(yaw, yawTo(x, z, cam.x, cam.z) - 0.25, tg);
      gunK = sm(B.gun + 0.15, B.gun + 0.5, t);
      const show = { lean: -0.05, arms: [[-0.6, 0.2, 0.3, 1.2], [-2.3, -0.3, -0.35, 0.8]], head: [-0.15, 0.25, 0.1] };
      q = mixP(q, show, tg);
      // then into the swarm: fire at each Kei
      const ag = sm(31.65, 32.1, t);
      let ai = 0; while (ai < SHOTS.length - 1 && SHOTS[ai] + 0.08 < t) ai++;
      let aimYaw = Math.PI + 0.35;
      if (out.aimTarget) { out.aimTarget(ai, tmp); aimYaw = yawTo(x, z, tmp.x, tmp.z); }
      yaw = ang(yaw, aimYaw, ag * (1 - sm(B.reload, B.reload + 0.3, t) * 0.3));
      const aim = { lean: -0.05, arms: [[-1.45, 0.2, 0.25, 0.5], [-1.35, -0.6, -0.1, 1.2]], head: [0.05, -0.25, 0], legs: [[-0.25, 0.12, 0.2], [0.25, -0.12, 0.1]] };
      q = mixP(q, aim, ag);
      let kick = 0; for (const s of SHOTS) if (t > s && t < s + 0.18) kick = Math.max(kick, Math.exp(-(t - s) * 18));
      out.shotK = kick; q.lean = (q.lean || 0) - 0.08 * kick;
      // reload: the gun down, a slap
      q = mixP(q, { ...q, arms: [[-0.7, 0.2, 0.25, 1.2], [-0.9, -0.5, -0.1, 1.7 + 0.4 * Math.sin(t * 18)]], head: [0.5, 0, 0] }, sm(B.reload, B.reload + 0.2, t) * (1 - sm(B.look1 - 0.1, B.look1 + 0.1, t)));
      // looks at you... looks at the pod
      const l1 = sm(B.look1, B.look1 + 0.25, t);
      yaw = ang(yaw, yawTo(x, z, cam.x, cam.z), l1 * (1 - sm(B.look2, B.look2 + 0.2, t)));
      q = mixP(q, { ...q, head: [0.0, 0.0, 0.15], arms: [[-0.4, 0.2, 0.3, 0.6], [-0.5, -0.2, -0.3, 0.9]], lean: 0 }, l1);
      yaw = ang(yaw, yawTo(x, z, S1.x, S1.z), sm(B.look2, B.look2 + 0.2, t));
    } else {
      // the sprint back to the pod, and the dive into the hatch
      const u = clamp((t - B.run3) / (B.dive - B.run3));
      along(PATH3, u * (0.85 + 0.15 * u), at); x = at.x; z = at.z; yaw = at.yaw;
      y = groundY(x, z);
      const rr = Math.hypot(x, z + 42); if (rr < 5.3) y = 0.42 * (1 - sm(4.6, 5.3, rr));
      q = run((t - B.run3) * 15, 0.0, 1.2);
      gunK = 1 - sm(B.run3, B.run3 + 0.3, t);
      if (t > B.dive) {
        // the dive: up and in, head first
        const d = sm(B.dive, B.dive + 0.42, t);
        const hp = pod.hatchP, hn = pod.hatchN;
        const p = new THREE.Vector3(S1.x, S1.y, S1.z).lerp(new THREE.Vector3(hp.x, hp.y - 0.4, hp.z).addScaledVector(hn, -0.9), d);
        x = p.x; y = p.y; z = p.z; pitch = 1.3 * d;
        yaw = yawTo(S1.x, S1.z, hp.x, hp.z + 3) + Math.PI;
        yaw = Math.atan2(-hn.x, -hn.z);
        q = { lean: 0.5, arms: [[-2.9, 0, 0.3, 0.2], [-2.9, 0, -0.3, 0.2]], legs: [[0.3, 0.05, 0.2], [0.2, -0.05, 0.4]], head: [-0.4, 0, 0] };
        vis = d < 0.97;
      }
    }
    F.pose(q);
    F.root.position.set(x, y, z); F.root.rotation.set(pitch, yaw, 0, 'YXZ');
    F.root.visible = vis; out.visible = vis;
    out.pos.set(x, y, z);
    F.head.getWorldPosition(out.head); out.head.y += 0.1;
    // the blaster in his right (-x) hand
    const bh = F.arms[1].hand;
    F.root.updateMatrixWorld(true);
    blaster.visible = vis && gunK > 0.02;
    if (blaster.visible) {
      bh.getWorldPosition(tmp);
      blaster.position.copy(tmp).add(new THREE.Vector3(0, -0.02, 0));
      blaster.rotation.set(-0.08 * out.shotK, yaw, 0, 'YXZ');
      if (t > B.reload && t < B.look1 + 0.2) blaster.rotation.x = 0.5 * sm(B.reload, B.reload + 0.2, t);
      if (t < 32.0) blaster.rotation.x = -0.5 * sm(B.gun, B.gun + 0.4, t) * (1 - sm(31.65, 32.0, t));
      blaster.scale.setScalar(Math.max(gunK, 1e-3));
      const mz = blaster.userData.muzzle; mz.material.opacity = 0.9 * out.shotK; mz.scale.setScalar(0.6 + out.shotK);
      out.muzzle.set(0, 0.03, 1.08); blaster.localToWorld(out.muzzle);
    } else blaster.userData.muzzle.material.opacity = 0;
  };
  return out;
}
