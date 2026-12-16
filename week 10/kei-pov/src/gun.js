// CaseOh's blaster, in his hands in the pod's hatch (a real object in the corridor: you fly at it). His arms are drawn here
// from his shoulders to his gloves. It aims at whichever Kei he shoots next; each shot is a muzzle flash and an orange bolt
// that flies to the Kei (it bursts into coins when the bolt lands: fx.js). The end, seen step by step: the last three Keis
// round you are shot; he aims at you and pulls the trigger: click, click, its four lights die; the reload: the gun tips up and
// the spent cell drops out and bounces toward you; his left hand pats his belt and pulls a fresh cell; it slips, he traps it
// against his chest; he slaps it in; the lights come back on one by one; the gun snaps up at the lens, the bore glows, he fires.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHOT_T, B, T_SHOT, gunUp, CELL } from './timeline.js';
import { smooth, clamp, lerp } from './util.js';

const std = (c, r = 0.5, m = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
export const BOLT_SPEED = 95;      // m/s (fast, but you see it coming)

export function makeGun(scene, keis) {
  const blaster = new THREE.Group(); scene.add(blaster);
  const S = 0.85; blaster.scale.setScalar(S);
  const bm = std(0x2c3038, 0.35, 0.7), om = std(0xe8650f, 0.4, 0.2, { emissive: new THREE.Color(0xff5a00), emissiveIntensity: 0.35 });
  // the four lights round the barrel (each its own material: they die at the click and come back one by one)
  const ringMs = [0, 1, 2, 3].map(() => std(0xe8650f, 0.4, 0.2, { emissive: new THREE.Color(0xff6a10), emissiveIntensity: 0.35 }));
  let tank;
  { const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.2, 0.7, 3, 0.04), bm); body.position.z = 0.2; blaster.add(body);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.5, 28), bm); brl.rotation.x = Math.PI / 2; brl.position.set(0, 0.03, 0.75); blaster.add(brl);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 28), ringMs[i]); r.position.set(0, 0.03, 0.55 + i * 0.1); blaster.add(r); }
    tank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 16), om); tank.rotation.x = Math.PI / 2; tank.position.set(0, 0.13, 0.2); blaster.add(tank);
    const sight = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.06, 0.16, 2, 0.015), bm); sight.position.set(0, 0.25, 0.32); blaster.add(sight);
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.2, 0.09, 2, 0.02), bm); grip.position.set(0, -0.16, 0.0); grip.rotation.x = 0.3; blaster.add(grip);
    const fore = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.08, 0.22, 2, 0.02), bm); fore.position.set(0, -0.1, 0.5); blaster.add(fore); }
  // the two loose cells (the spent one that drops out, the fresh one from his belt): the tank's shape, in the world
  const cellG = new THREE.CylinderGeometry(0.05 * S, 0.05 * S, 0.26 * S, 16);
  const capM = std(0x2c3038, 0.35, 0.7);
  const mkCell = (lit) => { const g = new THREE.Group(); const c = new THREE.Mesh(cellG, lit ? om : std(0x6a3a1a, 0.5, 0.2)); g.add(c);
    for (const e of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.053 * S, 0.053 * S, 0.03, 16), capM); cap.position.y = e * 0.13 * S; g.add(cap); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); g.visible = false; scene.add(g); return g; };
  const spent = mkCell(false), fresh = mkCell(true);
  // the muzzle: a thick lip, a dark bore, a glow deep inside that grows before the last shot
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 12, 36), std(0x1c1f24, 0.3, 0.8)); lip.position.set(0, 0.03, 1.0); blaster.add(lip);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.046, 32), new THREE.MeshBasicMaterial({ color: 0x050505 })); bore.position.set(0, 0.03, 1.001); blaster.add(bore);
  const coreM = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.03, 32), coreM); core.position.set(0, 0.03, 1.003); blaster.add(core);
  const ringM = new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.046, 40), ringM); ring.position.set(0, 0.03, 1.004); blaster.add(ring);
  // his gloves: the right one stays on the rear grip; the left one is free (on the fore grip, or at his belt, his chest...)
  const GLOVE = std(0x8d9299, 0.5), SUIT = std(0xe9ebee, 0.62);
  const gR = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), GLOVE); gR.scale.set(0.9, 1.15, 0.8); gR.position.set(0.0, -0.19, 0.02); blaster.add(gR);
  const gL = new THREE.Mesh(new THREE.SphereGeometry(0.062 * S, 16, 12), GLOVE); gL.scale.set(1.0, 0.85, 1.1); gL.castShadow = true; scene.add(gL);
  const FORE = new THREE.Vector3(0.0, -0.15, 0.52), TANK = new THREE.Vector3(0, 0.13, 0.2);
  // his arms (shoulder -> elbow -> glove), set every frame
  const seg = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14), SUIT); m.castShadow = true; scene.add(m); return m; };
  const joint = (r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), SUIT); scene.add(m); return m; };
  const ARMS = [0, 1].map(() => ({ up: seg(), lo: seg(), el: joint(0.075) }));
  const setSeg = (m, a, b, r) => { const d = b.clone().sub(a); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(r, Math.max(d.length(), 1e-3), r); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  // the flash and the bolts
  const flashM = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), flashM); flash.frustumCulled = false; scene.add(flash);
  const flashL = new THREE.PointLight(0xffc060, 0, 14, 1.4); scene.add(flashL);
  const boltM = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
  const boltG = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false);
  const BOLTS = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(boltG, boltM); m.frustumCulled = false; m.visible = false; scene.add(m); return m; });
  const boltL = new THREE.PointLight(0xff9a30, 0, 6, 1.5); scene.add(boltL);

  // each shot: where it lands and when it leaves the muzzle
  const HIT = SHOT_T.map((_, j) => keis.shotPos(j, new THREE.Vector3()));
  const REST = new THREE.Vector3(0.17, 1.28, 1.0);
  const FIRE = HIT.map((h, j) => SHOT_T[j] - clamp(h.distanceTo(REST) / BOLT_SPEED, 0.03, 0.45));
  const tmp = new THREE.Vector3(), aim = new THREE.Vector3(), mz = new THREE.Vector3(), sh = new THREE.Vector3();
  const grip = new THREE.Vector3(), el = new THREE.Vector3(), hL = new THREE.Vector3(), hR = new THREE.Vector3();
  const D_DOWN = new THREE.Vector3(0.15, -0.85, -0.5).normalize(), D_UP = new THREE.Vector3(0.12, 0.85, -0.5).normalize(), D_LOW = new THREE.Vector3(0.02, -0.45, -1).normalize();
  const MUZ = new THREE.Vector3(0, 0.03, 1.0);
  const loc = (F, x, y, z) => F.root.localToWorld(new THREE.Vector3(x, y, z));
  const lerpV = (a, b, k) => a.clone().lerp(b, clamp(k));
  let tank0 = null;      // (where the tank was when the spent cell dropped out)

  // the gun's pose at v (the grip, its aim, the reload's rocking); returns nothing, sets blaster
  function poseGun(v, F, camPos) {
    F.root.updateMatrixWorld(true);
    F.root.localToWorld(grip.set(-0.13, 1.27, 0.44));
    blaster.position.copy(grip);
    let j = 0; while (j < SHOT_T.length - 1 && FIRE[j] + 0.06 < v) j++;
    const toT = tmp.copy(HIT[j]).sub(grip).normalize().clone();
    const toC = camPos.clone().sub(grip).normalize();
    aim.copy(D_DOWN).lerp(toT, gunUp(v));
    aim.lerp(toC, smooth(B.click - 0.2, B.click - 0.05, v));                                 // at you: click, click
    aim.lerp(D_UP, smooth(B.eject - 0.25, B.eject, v));                                       // tipped up: the cell drops out
    aim.lerp(D_LOW, smooth(B.slap + 0.05, B.slap + 0.3, v));                                  // down in front of him: the lights come on
    aim.lerp(toC, smooth(B.snap, B.snap + 0.14, v));                                          // snap: at the lens
    aim.normalize();
    blaster.lookAt(tmp.copy(grip).add(aim));
    // a little roll while he works on it; the twitch of each empty trigger pull; the slap
    blaster.rotateZ(0.35 * smooth(B.eject - 0.2, B.eject, v) * (1 - smooth(B.slap + 0.05, B.slap + 0.3, v)));
    let tw = 0; for (const t of [B.click, B.click + 0.2]) if (v > t && v < t + 0.15) tw = Math.max(tw, Math.exp(-(v - t) * 30));
    blaster.rotateX(-0.04 * tw);
    if (v > B.slap && v < B.slap + 0.3) blaster.translateY(-0.04 * Math.exp(-(v - B.slap) * 18));
    let kick = 0; for (let k = 0; k < FIRE.length; k++) if (v > FIRE[k] && v < FIRE[k] + 0.2) kick = Math.max(kick, Math.exp(-(v - FIRE[k]) * 16));
    if (v > T_SHOT) kick = Math.max(kick, Math.exp(-(v - T_SHOT) * 10));
    blaster.rotateX(-0.1 * kick); blaster.translateZ(-0.06 * kick);
    blaster.updateMatrixWorld(true);
  }

  return {
    blaster, HIT, FIRE,
    // v; CaseOh's figure; the camera's position
    frame(v, F, camPos) {
      if (!tank0) { poseGun(B.eject, F, camPos); tank0 = blaster.localToWorld(TANK.clone()); }
      poseGun(v, F, camPos);
      mz.copy(MUZ); blaster.localToWorld(mz);
      // ---- his left hand: on the fore grip, or doing the reload ----
      const foreW = blaster.localToWorld(FORE.clone()), tankW = blaster.localToWorld(TANK.clone());
      const belt = loc(F, 0.34, 0.98, 0.26), chest = loc(F, 0.05, 1.24, 0.4), up = loc(F, 0.14, 1.42, 0.5);
      let hand = foreW, cellP = null;
      if (v > B.belt - 0.12 && v < B.slap + 0.3) {
        const pat = Math.max(0, Math.sin((v - B.belt - 0.12) * Math.PI / 0.17)) * (v < B.pull ? 1 : 0);
        if (v < B.belt + 0.1) hand = lerpV(foreW, belt, (v - B.belt + 0.12) / 0.22);
        else if (v < B.pull) hand = belt.clone().add(new THREE.Vector3(0, 0.05 * pat, 0));
        else if (v < B.pull + 0.35) hand = lerpV(belt, up, smooth(B.pull, B.pull + 0.35, v));
        else if (v < B.drop) hand = up.clone().add(new THREE.Vector3(0, 0.01 * Math.sin(v * 20), 0));
        else if (v < B.catchCell) hand = lerpV(up, chest, smooth(B.drop + 0.02, B.catchCell, v));
        else if (v < B.catchCell + 0.35) hand = chest.clone();
        else if (v < B.slap) hand = lerpV(chest, tankW.clone().add(new THREE.Vector3(0, 0.08, 0)), smooth(B.catchCell + 0.35, B.slap - 0.05, v));
        else hand = lerpV(tankW.clone().add(new THREE.Vector3(0, 0.06, 0)), foreW, smooth(B.slap + 0.05, B.slap + 0.28, v));
        // the fresh cell: in his hand, slipping out, trapped against his chest, slapped in
        if (v > B.pull + 0.05 && v < B.slap) {
          if (v < B.drop) cellP = hand.clone().add(new THREE.Vector3(0, 0.07, 0.03));
          else if (v < B.catchCell) { const u = (v - B.drop) / (B.catchCell - B.drop); cellP = lerpV(up.clone().add(new THREE.Vector3(0, 0.07, 0.03)), chest.clone().add(new THREE.Vector3(0, -0.06, -0.03)), u * u); }
          else if (v < B.catchCell + 0.35) cellP = chest.clone().add(new THREE.Vector3(0, -0.06, -0.03));
          else cellP = hand.clone().add(new THREE.Vector3(0, -0.05, 0));
        }
      }
      gL.position.copy(hand);
      fresh.visible = !!cellP; if (cellP) { fresh.position.copy(cellP); fresh.rotation.set(0.4 + (v > B.drop && v < B.catchCell ? (v - B.drop) * 14 : 0), 0, 0.5); }
      // the spent cell: out of the tank and bouncing toward you
      tank.visible = !(v > B.eject && v < B.slap);
      spent.visible = v > B.eject;
      if (spent.visible) {
        const c = CELL.at(v), k = smooth(B.eject, B.eject + 0.2, v);
        const c0 = CELL.at(B.eject);
        spent.position.set(c[0] + (tank0.x - c0[0]) * (1 - k), c[1] + (tank0.y - c0[1]) * (1 - k), c[2] + (tank0.z - c0[2]) * (1 - k));
        const u = v - B.eject; spent.rotation.set(u * 9, 0.3, Math.PI / 2 + u * 4);
        if (spent.position.y < 0.045) { spent.position.y = 0.045; spent.rotation.set(0, 0.3 + u, Math.PI / 2); }
      }
      // ---- his arms: right shoulder -> the rear grip, left shoulder -> his left glove ----
      hR.copy(gR.position); blaster.localToWorld(hR);
      const hands = [hand, hR];
      for (let a = 0; a < 2; a++) {
        F.arms[a].sh.getWorldPosition(sh);
        el.copy(sh).add(hands[a]).multiplyScalar(0.5); el.y -= 0.14;
        F.root.localToWorld(tmp.set(F.arms[a].s * 0.5, 0, 0)).sub(F.root.position); el.addScaledVector(tmp.setY(0).normalize(), 0.1);
        setSeg(ARMS[a].up, sh, el, 0.075); setSeg(ARMS[a].lo, el, hands[a], 0.066); ARMS[a].el.position.copy(el);
      }
      // ---- the lights: normal, dead at the click, back on one by one ----
      for (let i = 0; i < 4; i++) {
        const dead = smooth(B.click + 0.15, B.click + 0.3, v), on = smooth(B.lights[i], B.lights[i] + 0.04, v);
        const pop = v > B.lights[i] ? 2.2 * Math.exp(-(v - B.lights[i]) * 6) : 0;
        const charge = smooth(B.snap, T_SHOT, v) * (0.8 + 0.4 * Math.sin(v * 30 + i));
        ringMs[i].emissiveIntensity = lerp(0.35 * (1 - dead), 1.2, on) + pop + 1.5 * charge;
      }
      // the bore's glow before the last shot
      const ch = smooth(B.snap - 0.1, T_SHOT, v);
      coreM.opacity = 0.9 * ch * (0.8 + 0.2 * Math.sin(v * 40)); ringM.opacity = 0.75 * ch; core.scale.setScalar(0.6 + 0.6 * ch);
      // the latest shot: the flash at the muzzle, its bolt flying to the Kei
      flashM.opacity = 0; flashL.intensity = 0; boltL.intensity = 0;
      let last = -1; for (let k = 0; k < FIRE.length; k++) if (v >= FIRE[k]) last = k;
      if (last >= 0) { const u = v - FIRE[last]; flashM.opacity = 0.95 * Math.exp(-u * 22); flash.position.copy(mz); flash.scale.setScalar(0.8 + 1.6 * Math.exp(-u * 22)); flashL.position.copy(mz); flashL.intensity = 40 * Math.exp(-u * 22); }
      let nb = 0;
      for (let k = 0; k < FIRE.length && nb < BOLTS.length; k++) {
        if (v < FIRE[k] || v > SHOT_T[k]) continue;
        const u = (v - FIRE[k]) / Math.max(SHOT_T[k] - FIRE[k], 1e-3);
        const d = tmp.copy(HIT[k]).sub(mz), L = d.length();
        const head = mz.clone().addScaledVector(d, u), tail = mz.clone().addScaledVector(d, Math.max(0, u - 1.8 / Math.max(L, 1)));
        const m = BOLTS[nb++]; m.visible = true; setSeg(m, tail, head, 0.03);
        if (nb === 1) { boltL.position.copy(head); boltL.intensity = 8; }
      }
      for (let k = nb; k < BOLTS.length; k++) BOLTS[k].visible = false;
      // the last shot: at you
      if (v >= T_SHOT) { const u = v - T_SHOT; flashM.opacity = Math.exp(-u * 9); flash.position.copy(mz); flash.scale.setScalar(1.5 + 7 * u); flashL.position.copy(mz); flashL.intensity = 120 * Math.exp(-u * 6); }
    },
  };
}
