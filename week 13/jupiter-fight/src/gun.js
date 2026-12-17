// The blasters. buildBlaster() is the one model (dark body, orange rings and tank; the muzzle at local (0, 0.03, 1.08), the grip
// round (0, -0.16, 0)): the crew hold scaled copies, CaseOh throws one, one slides to Speed. YOUR blaster is drawn the way games
// draw the player's gun: its own little scene and camera, rendered over the main picture (depth cleared), so it sits in the lower
// right of the frame at every zoom of your phone; your gloved hands hold it and it points at the screen position of what you aim
// at. Each of your shots: a recoil, a muzzle flash and an orange bolt from the muzzle toward the target.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHOTS, gunUp } from './timeline.js';
import { smooth, clamp } from './util.js';

const std = (c, r = 0.5, m = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
const BM = std(0x2c3038, 0.35, 0.7), OM = std(0xe8650f, 0.4, 0.2, { emissive: new THREE.Color(0xff5a00), emissiveIntensity: 0.35 });
export const MUZZLE = new THREE.Vector3(0, 0.03, 1.08);
export function buildBlaster() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.2, 0.7, 3, 0.04), BM); body.position.z = 0.2; g.add(body);
  const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.5, 20), BM); brl.rotation.x = Math.PI / 2; brl.position.set(0, 0.03, 0.75); g.add(brl);
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 20), OM); r.position.set(0, 0.03, 0.55 + i * 0.1); g.add(r); }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 16), OM); tank.rotation.x = Math.PI / 2; tank.position.set(0, 0.13, 0.2); g.add(tank);
  const sight = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.06, 0.16, 2, 0.015), BM); sight.position.set(0, 0.25, 0.32); g.add(sight);
  const grip = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.2, 0.09, 2, 0.02), BM); grip.position.set(0, -0.16, 0.0); grip.rotation.x = 0.3; g.add(grip);
  const fore = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.08, 0.22, 2, 0.02), BM); fore.position.set(0, -0.1, 0.5); g.add(fore);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// a capsule from a to b (radius r)
function limb(a, b, r, mat) {
  const d = b.clone().sub(a), len = d.length();
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 6, 12), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
const YOU_SHOTS = SHOTS.filter((S) => S.by === 'you');

export function makeGun(env) {
  const scene = new THREE.Scene();
  scene.environment = env; scene.environmentIntensity = 0.5;
  const cam = new THREE.PerspectiveCamera(46, 1080 / 1920, 0.05, 200);
  const hemi = new THREE.HemisphereLight(0x9aa6c0, 0x3a3230, 1.1); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0dc, 2.2); key.position.set(1.2, 2.5, 1.5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe2c0, 1.2); rim.position.set(-1.5, 0.5, -2); scene.add(rim);
  const flashL = new THREE.PointLight(0xffc060, 0, 3, 1.5); scene.add(flashL);

  const blaster = new THREE.Group(); scene.add(blaster); blaster.scale.setScalar(0.74);
  blaster.add(buildBlaster());
  // your hands: grey gloves, white suit sleeves running back out of the frame
  const SUIT = std(0xe9ebee, 0.62), GLOVE = std(0x8d9299, 0.5), CUFF = std(0x6d7278, 0.5);
  const gR = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), GLOVE); gR.scale.set(0.9, 1.15, 0.8); gR.position.set(0.0, -0.19, 0.02); blaster.add(gR);
  const gL = new THREE.Mesh(new THREE.SphereGeometry(0.062, 16, 12), GLOVE); gL.scale.set(1.0, 0.85, 1.1); gL.position.set(0.0, -0.15, 0.52); blaster.add(gL);
  blaster.add(limb(new THREE.Vector3(0.03, -0.24, -0.02), new THREE.Vector3(0.3, -0.5, -0.5), 0.075, SUIT));
  blaster.add(limb(new THREE.Vector3(-0.04, -0.18, 0.48), new THREE.Vector3(-0.38, -0.55, 0.0), 0.072, SUIT));
  for (const [p, q] of [[[0.04, -0.25, -0.04], [0.32, -0.52, -0.52]], [[-0.05, -0.19, 0.46], [-0.38, -0.55, 0.0]]]) {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a).normalize();
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 20), CUFF); c.position.copy(a).addScaledVector(d, 0.1); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); blaster.add(c);
  }
  const muzzleM = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), muzzleM); muzzle.position.copy(MUZZLE); blaster.add(muzzle);
  const boltM = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const bolt = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true), boltM); bolt.frustumCulled = false; scene.add(bolt);
  blaster.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  const tanV = Math.tan(cam.fov * Math.PI / 360), tanH = tanV * cam.aspect;
  const ray = (nx, ny) => new THREE.Vector3(nx * tanH, ny * tanV, -1).normalize();
  const ndc = new THREE.Vector3(), M = new THREE.Vector3(), A = new THREE.Vector3(), mz = new THREE.Vector3(), tmp = new THREE.Vector3();
  const gripNDC = { x: 0.97, y: -0.97 };

  return {
    scene, cam, blaster,
    // sv (story time); the main camera; the world point you aim at (or null); the alarm (0..1); a reload tip (0..1); hide (0..1)
    frame(sv, mainCam, target, alarm, reload = 0, hide = 0) {
      const up = gunUp(sv) * (1 - hide);
      blaster.visible = up > 0.02;
      bolt.visible = false; muzzleM.opacity = 0; flashL.intensity = 0;
      hemi.color.setRGB(0.6, 0.65, 0.75).lerp(new THREE.Color(0.85, 0.4, 0.38), 0.5 * alarm);
      if (!blaster.visible) return;
      if (target) { ndc.copy(target).project(mainCam); if (ndc.z > 1) ndc.set(0, 0.1, 0.5); } else ndc.set(0, 0.1, 0.5);
      const tx = clamp(ndc.x, -1.2, 1.2), ty = clamp(ndc.y, -1.2, 1.2);
      let kick = 0; for (const S of YOU_SHOTS) if (sv > S.t && sv < S.t + 0.2) kick = Math.max(kick, Math.exp(-(sv - S.t) * 16));
      M.copy(ray(gripNDC.x, gripNDC.y)).multiplyScalar(0.95);
      M.y -= (1 - up) * 0.75; M.x += (1 - up) * 0.2;
      A.copy(ray(Math.max(tx, -0.35), ty)).multiplyScalar(8.0);
      A.y -= (1 - up) * 2.0 + reload * 1.1;
      blaster.position.copy(M); blaster.lookAt(A);
      blaster.rotateX(-0.12 * kick); blaster.rotateZ(reload * 0.5);
      blaster.translateZ(-0.07 * kick);
      blaster.updateMatrixWorld(true);
      mz.copy(MUZZLE); blaster.localToWorld(mz);
      let j = -1; for (let k = 0; k < YOU_SHOTS.length; k++) if (sv >= YOU_SHOTS[k].t) j = k;
      if (j >= 0) {
        const u = sv - YOU_SHOTS[j].t;
        if (u < 0.3) {
          muzzleM.opacity = 0.95 * Math.exp(-u * 22); muzzle.scale.setScalar(0.7 + 1.2 * Math.exp(-u * 22));
          flashL.position.copy(mz); flashL.intensity = 30 * Math.exp(-u * 22);
        }
        if (u < 0.09 && target) {
          const end = tmp.copy(ray(tx, ty)).multiplyScalar(30);
          const d = end.clone().sub(mz), len = d.length();
          const k = clamp(u / 0.05);
          bolt.visible = true;
          bolt.position.copy(mz).addScaledVector(d, 0.5 * Math.min(k + 0.15, 1));
          bolt.scale.set(0.022, len * Math.min(k + 0.15, 1), 0.022);
          bolt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
          boltM.opacity = 0.95 * (1 - smooth(0.05, 0.09, u));
        }
      }
    },
  };
}
