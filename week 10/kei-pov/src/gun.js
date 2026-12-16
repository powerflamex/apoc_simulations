// CaseOh's blaster, in his hands in the pod's hatch (a real object in the corridor now: you fly at it). His arms are drawn
// here from his shoulders to its grips. It aims at whichever Kei he shoots next; each shot is a muzzle flash and an orange
// bolt that flies down the corridor to the Kei (it bursts into coins when the bolt lands: fx.js). At 34.0 it tips down to
// reload; from 39.0 it comes up at the lens; at the end the bore glows and he fires at you.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHOT_T, B, T_SHOT, gunUp } from './timeline.js';
import { smooth, clamp, lerp } from './util.js';

const std = (c, r = 0.5, m = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
export const BOLT_SPEED = 95;      // m/s (fast, but you see it coming)

export function makeGun(scene, keis) {
  const blaster = new THREE.Group(); scene.add(blaster);
  const S = 0.85; blaster.scale.setScalar(S);
  const bm = std(0x2c3038, 0.35, 0.7), om = std(0xe8650f, 0.4, 0.2, { emissive: new THREE.Color(0xff5a00), emissiveIntensity: 0.35 });
  { const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.2, 0.7, 3, 0.04), bm); body.position.z = 0.2; blaster.add(body);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.5, 28), bm); brl.rotation.x = Math.PI / 2; brl.position.set(0, 0.03, 0.75); blaster.add(brl);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 28), om); r.position.set(0, 0.03, 0.55 + i * 0.1); blaster.add(r); }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 16), om); tank.rotation.x = Math.PI / 2; tank.position.set(0, 0.13, 0.2); blaster.add(tank);
    const sight = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.06, 0.16, 2, 0.015), bm); sight.position.set(0, 0.25, 0.32); blaster.add(sight);
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.2, 0.09, 2, 0.02), bm); grip.position.set(0, -0.16, 0.0); grip.rotation.x = 0.3; blaster.add(grip);
    const fore = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.08, 0.22, 2, 0.02), bm); fore.position.set(0, -0.1, 0.5); blaster.add(fore); }
  // the muzzle: a thick lip, a dark bore, a glow deep inside that grows before the last shot
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 12, 36), std(0x1c1f24, 0.3, 0.8)); lip.position.set(0, 0.03, 1.0); blaster.add(lip);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.046, 32), new THREE.MeshBasicMaterial({ color: 0x050505 })); bore.position.set(0, 0.03, 1.001); blaster.add(bore);
  const coreM = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.03, 32), coreM); core.position.set(0, 0.03, 1.003); blaster.add(core);
  const ringM = new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.046, 40), ringM); ring.position.set(0, 0.03, 1.004); blaster.add(ring);
  // his gloves on the grips
  const GLOVE = std(0x8d9299, 0.5), SUIT = std(0xe9ebee, 0.62);
  const gR = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), GLOVE); gR.scale.set(0.9, 1.15, 0.8); gR.position.set(0.0, -0.19, 0.02); blaster.add(gR);
  const gL = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), GLOVE); gL.scale.set(1.0, 0.85, 1.1); gL.position.set(0.0, -0.15, 0.52); blaster.add(gL);
  // his arms (shoulder -> elbow -> glove), set every frame
  const seg = () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14), SUIT); m.castShadow = true; scene.add(m); return m; };
  const joint = (r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), SUIT); scene.add(m); return m; };
  const ARMS = [0, 1].map(() => ({ up: seg(), lo: seg(), el: joint(0.075) }));
  const setSeg = (m, a, b, r) => { const d = b.clone().sub(a); m.position.copy(a).add(b).multiplyScalar(0.5); m.scale.set(r, d.length(), r); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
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
  const tmp = new THREE.Vector3(), aim = new THREE.Vector3(), mz = new THREE.Vector3(), down = new THREE.Vector3(), sh = new THREE.Vector3();
  const grip = new THREE.Vector3(), gripL = new THREE.Vector3(), el = new THREE.Vector3();
  const MUZ = new THREE.Vector3(0, 0.03, 1.0);
  // (the flight time needs the muzzle's place: it hardly moves, so take it from the rest pose)
  const REST = new THREE.Vector3(0.17, 1.28, 1.0);
  const FIRE = HIT.map((h, j) => SHOT_T[j] - clamp(h.distanceTo(REST) / BOLT_SPEED, 0.03, 0.45));

  return {
    blaster, HIT, FIRE,
    // v; CaseOh's figure; the camera's position (the end: aimed at you)
    frame(v, F, camPos) {
      F.root.updateMatrixWorld(true);
      // the grip in front of his belly, a little to his right
      F.root.localToWorld(grip.set(-0.13, 1.27, 0.44));
      blaster.position.copy(grip);
      // aim: the next shot's Kei (or you, from 39.0); tipped down while he reloads / between bursts
      let j = 0; while (j < SHOT_T.length - 1 && FIRE[j] + 0.06 < v) j++;
      const target = v > B.gunUp0 - 0.5 ? camPos : HIT[j];
      aim.copy(target).sub(grip).normalize();
      down.set(0.15, -0.85, -0.5).normalize();
      const up = gunUp(v);
      aim.lerp(down, 1 - up).normalize();
      tmp.copy(grip).add(aim);
      blaster.lookAt(tmp);
      // the reload: a slap on the side, the gun rocks
      const rl = smooth(B.reload + 0.1, B.reload + 0.3, v) * (1 - smooth(B.reload + 0.7, B.reload + 0.95, v));
      blaster.rotateZ(0.45 * rl);
      // the recoil
      let kick = 0; for (let k = 0; k < FIRE.length; k++) if (v > FIRE[k] && v < FIRE[k] + 0.2) kick = Math.max(kick, Math.exp(-(v - FIRE[k]) * 16));
      if (v > T_SHOT) kick = Math.max(kick, Math.exp(-(v - T_SHOT) * 10));
      blaster.rotateX(-0.1 * kick); blaster.translateZ(-0.06 * kick);
      blaster.updateMatrixWorld(true);
      mz.copy(MUZ); blaster.localToWorld(mz);
      // his arms: right shoulder -> the rear grip, left shoulder -> the fore grip
      const hands = [gL.position, gR.position];
      for (let a = 0; a < 2; a++) {
        F.arms[a].sh.getWorldPosition(sh);
        const hnd = gripL.copy(hands[a]); blaster.localToWorld(hnd);
        el.copy(sh).add(hnd).multiplyScalar(0.5); el.y -= 0.14;
        F.root.localToWorld(tmp.set(F.arms[a].s * 0.5, 0, 0)).sub(F.root.position); el.addScaledVector(tmp.setY(0).normalize(), 0.1);
        setSeg(ARMS[a].up, sh, el, 0.075); setSeg(ARMS[a].lo, el, hnd, 0.066); ARMS[a].el.position.copy(el);
      }
      // the bore's glow before the last shot
      const ch = smooth(B.rush - 0.6, T_SHOT, v);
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
