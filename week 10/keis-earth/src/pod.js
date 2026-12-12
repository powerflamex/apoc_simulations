// The escape pod: a white capsule (2.5 m across the heat shield, 2.3 m tall) with NASA down its side, a round hatch, a
// scorched heat shield. It falls at 300 mph from the upper left, burning, its side (NASA) toward you, a long fire and smoke
// trail behind it; slams into the middle fountain at B.hit and comes to rest tilted in its far half, the hatch toward you
// and up. Then: steam, small fires, the hatch blows open (B.hatch) and slams shut again (B.slam).
// Local frame: +Y = the cone's axis (base -> top), the hatch and NASA on the +Z side.
import * as THREE from 'three';
import { rng, smooth, clamp, lerp } from './util.js';
import { B, POD_REST, podPos, POD_DIR, CAM0 } from './timeline.js';

const RB = 1.25, RT = 0.62, HC = 2.0;          // base radius, top radius, cone height
export const coneR = (y) => RB + (RT - RB) * (y / HC);
const HATCH_Y = 1.0;                             // the hatch's centre height on the cone

function nasaTex() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, 2048, 512);
  // panel seams and scorch streaks
  g.strokeStyle = 'rgba(60,60,60,0.35)'; g.lineWidth = 3;
  for (let x = 0; x < 2048; x += 128) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (const y of [170, 340]) { g.beginPath(); g.moveTo(0, y); g.lineTo(2048, y); g.stroke(); }
  const r = rng(9);
  for (let i = 0; i < 160; i++) { const x = r() * 2048, w = 6 + r() * 30; const gr = g.createLinearGradient(0, 512, 0, 512 - 120 - r() * 300); gr.addColorStop(0, 'rgba(30,20,15,0.75)'); gr.addColorStop(1, 'rgba(30,20,15,0)'); g.fillStyle = gr; g.fillRect(x, 0, w, 512); }
  // NASA (u = 0.5 is the +Z side; the canvas wraps round the cone)
  g.save(); g.translate(1024 + 300, 250); g.fillStyle = '#c8102e'; g.font = '900 210px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('NASA', 0, 0); g.restore();
  g.fillStyle = '#0b3d91'; g.font = '900 64px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('JUPITER 2011', 1024 + 300, 400);
  // a US flag
  g.save(); g.translate(1024 - 560, 150);
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b22234'; g.fillRect(0, i * 14, 260, 14); }
  g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 110, 98); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function makePod(scene, puffs, puffsAdd) {
  const pod = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ map: nasaTex(), roughness: 0.55, metalness: 0.1 });
  // the cone: its texture u runs round the cone starting at -Z (u = 0.5 at +Z)
  const cone = new THREE.CylinderGeometry(RT, RB, HC, 64, 4, true); cone.translate(0, HC / 2, 0);
  const cm = new THREE.Mesh(cone, shell); pod.add(cm);
  // (CylinderGeometry's u = 0 is at +Z... rotate so the hatch side lines up with the NASA lettering's left)
  cm.rotation.y = Math.PI;
  const heatM = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.9, emissive: 0xff5a10, emissiveIntensity: 0 });
  const shield = new THREE.Mesh(new THREE.SphereGeometry(RB * 1.6, 48, 12, 0, 6.283, Math.PI - 0.9, 0.9), heatM);
  shield.scale.set(1, 0.45, 1); shield.position.y = RB * 1.6 * 0.45 * Math.cos(0.9) * 0.98; pod.add(shield);
  const rimB = new THREE.Mesh(new THREE.TorusGeometry(RB, 0.06, 8, 64), new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.6, metalness: 0.4 })); rimB.rotation.x = Math.PI / 2; pod.add(rimB);
  const topM = new THREE.MeshStandardMaterial({ color: 0x9a9ca0, roughness: 0.45, metalness: 0.6 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, RT, 0.25, 32), topM); top.position.y = HC + 0.12; pod.add(top);
  const ringT = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 32), topM); ringT.rotation.x = Math.PI / 2; ringT.position.y = HC + 0.26; pod.add(ringT);
  // a small window on the -X side, thrusters round the top
  const win = new THREE.Mesh(new THREE.CircleGeometry(0.16, 20), new THREE.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.1, metalness: 0.6, emissive: 0xffb070, emissiveIntensity: 0.2 }));
  { const y = 1.45, rr = coneR(y) + 0.01; win.position.set(-rr * 0.94, y, rr * 0.34); win.lookAt(new THREE.Vector3(-3, y + 0.8, 1.2)); pod.add(win); }
  // the hatch: a dark opening and its door, hinged at its upper edge
  const slope = Math.atan2(RB - RT, HC);                       // the cone side leans in by this much
  const hy = HATCH_Y, hr = coneR(hy);
  const hatchFrame = new THREE.Group(); hatchFrame.position.set(0, hy, hr); hatchFrame.rotation.x = -slope; pod.add(hatchFrame);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.47, 32), new THREE.MeshBasicMaterial({ color: 0x050403 })); hole.position.z = 0.012; hatchFrame.add(hole);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 32), topM); lip.position.z = 0.02; hatchFrame.add(lip);
  const hinge = new THREE.Group(); hinge.position.set(0, 0.5, 0.03); hatchFrame.add(hinge);
  const door = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.09, 32).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8d6d0, roughness: 0.5, metalness: 0.2 }));
  door.position.set(0, -0.5, 0.045); hinge.add(door);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 20), topM); wheel.position.set(0, -0.5, 0.1); hinge.add(wheel);
  // the inside glow (a dim warm light in the cabin) when the door is open
  pod.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(pod);

  // ---- orientations ----
  const cam = new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z);
  const basis = (Y, toCam) => {
    const y = Y.clone().normalize();
    const z = toCam.clone().addScaledVector(y, -toCam.dot(y)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  const restP = new THREE.Vector3(POD_REST.x, POD_REST.y, POD_REST.z);
  const restQ = basis(new THREE.Vector3(0.12, 0.8, -0.58), cam.clone().sub(restP).normalize().add(new THREE.Vector3(0, 0.35, 0)).normalize());
  const U = new THREE.Vector3(...POD_DIR);
  const flightQ = (p, t) => {
    const toCam = cam.clone().sub(p).normalize();
    // the axis points back up the trail (as seen from you), tumbling a little
    const back = U.clone().negate(); back.addScaledVector(toCam, -back.dot(toCam)).normalize();
    back.applyAxisAngle(toCam, 0.35 + 0.12 * Math.sin(t * 2.3));
    return basis(back, toCam);
  };
  // the hatch in the world (at rest)
  const hatchP = new THREE.Vector3(0, hy, hr + 0.05).applyQuaternion(restQ).add(restP);
  const hatchN = new THREE.Vector3(0, Math.sin(slope), Math.cos(slope)).applyQuaternion(restQ).normalize();
  const upAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(restQ);

  // ---- the puffs: the trail (fire and smoke), the hit, steam, small fires, the hatch blowing ----
  const r = rng(303);
  const C = (r_, g_, b_) => new THREE.Color(r_, g_, b_);
  for (let te = -4.5; te < B.hit; te += 0.018) {
    const p = podPos(te); const P = new THREE.Vector3(p.x, p.y, p.z);
    // smoke: dark grey, lit orange near the pod, lingering in the sky
    const lowK = clamp(P.y / 40, 0.15, 1);
    puffs.add({ t0: te + 0.12, life: 4.5 + r() * 2, p: P.clone().addScaledVector(U, -16).add(new THREE.Vector3((r() - 0.5) * 2, (r() - 0.5) * 2, (r() - 0.5) * 2)), v: new THREE.Vector3((r() - 0.5) * 3, 1 + r() * 2, (r() - 0.5) * 3),
      drag: 0.6, r0: 2.5, r1: 9 + r() * 6, k: 0.6, col: C(0.3, 0.27, 0.26), a: 0.5 * lowK, fin: 0.4, fo: 0.7 });
    // fire: orange-yellow, short-lived, behind the pod
    puffsAdd.add({ t0: te, life: 1.2 + r() * 0.6, p: P.clone().addScaledVector(U, -1.5 - r() * 2), v: U.clone().multiplyScalar(-6).add(new THREE.Vector3((r() - 0.5) * 8, (r() - 0.5) * 8, (r() - 0.5) * 8)),
      drag: 1.5, r0: 3.0, r1: 7.5, k: 2.5, col: C(3.6, 1.3, 0.3), a: 0.5, fin: 0.02, fo: 0.9 });
  }
  // the hit: a fireball, a dust and smoke cloud rolling out, water thrown up
  const H = new THREE.Vector3(POD_REST.x, 0.8, POD_REST.z + 0.6);
  for (let i = 0; i < 14; i++) puffsAdd.add({ t0: B.hit + r() * 0.05, life: 0.4 + r() * 0.4, p: H.clone().add(new THREE.Vector3((r() - 0.5) * 2, r() * 2, (r() - 0.5) * 2)),
    v: new THREE.Vector3((r() - 0.5) * 14, 4 + r() * 10, (r() - 0.5) * 14), drag: 3, r0: 1.2, r1: 3.6, k: 5, col: C(2.2, 1.0, 0.3), a: 0.3, fin: 0.01, fo: 0.8 });
  for (let i = 0; i < 55; i++) { const th = r() * 6.283, sp = 5 + r() * 12;
    puffs.add({ t0: B.hit + 0.02 + r() * 0.1, life: 3 + r() * 2, p: H.clone().add(new THREE.Vector3(0, 0.3 + r() * 1.5, 0)), v: new THREE.Vector3(Math.cos(th) * sp, 1.5 + r() * 5, Math.sin(th) * sp * 0.8),
      drag: 1.3, acc: new THREE.Vector3(0, 0.25, 0), r0: 0.9, r1: 2.6 + r() * 2.2, k: 1.2, col: C(0.16, 0.145, 0.13), a: 0.45, fin: 0.05, fo: 0.6 }); }
  // water: a crown of spray and drops
  for (let i = 0; i < 300; i++) { const th = r() * 6.283, sp = 2 + r() * 9, up = 6 + r() * 12;
    const p = new THREE.Vector3(POD_REST.x + Math.cos(th) * (1 + r() * 2.5), 0.5, POD_REST.z + 1 + Math.sin(th) * (1 + r() * 2.5));
    const v = new THREE.Vector3(Math.cos(th) * sp, up, Math.sin(th) * sp + 1.5);
    const life = (up + Math.sqrt(up * up + 2 * 9.8 * 0.1)) / 9.8;
    puffs.add({ t0: B.hit + 0.03 + r() * 0.12, life, p, v, acc: new THREE.Vector3(0, -9.8, 0), r0: 0.08 + r() * 0.12, r1: 0.18 + r() * 0.25, k: 2, col: C(0.6, 0.72, 0.85), a: 0.45, fin: 0.02, fo: 0.15 }); }
  // steam from the wreck (white, rising), thick at first
  for (let te = B.hit + 0.4; te < 48; te += 0.07) { const k = Math.exp(-(te - B.hit) / 7);
    puffs.add({ t0: te, life: 3.5 + r() * 2, p: new THREE.Vector3(POD_REST.x - 1.2 + (r() - 0.5) * 2.4, 0.6 + r() * 0.8, POD_REST.z - 1.6 - r() * 1.8), v: new THREE.Vector3((r() - 0.5) * 0.8, 1.6 + r() * 1.4, (r() - 0.5) * 0.8),
      drag: 0.4, r0: 0.5, r1: 1.8 + r() * 1.2, k: 0.8, col: C(0.32, 0.32, 0.34), a: 0.05 + 0.12 * k, fin: 0.3, fo: 0.7 }); }
  // small fires round the heat shield, dying down
  for (let te = B.hit + 0.2; te < 48; te += 0.035) { const k = 0.35 + 0.65 * Math.exp(-(te - B.hit) / 10); const a = Math.PI * (0.35 + r() * 1.3);
    puffsAdd.add({ t0: te, life: 0.5 + r() * 0.35, p: new THREE.Vector3(POD_REST.x + Math.cos(a) * 1.7, 0.5 + r() * 0.3, POD_REST.z - 0.6 - Math.abs(Math.sin(a)) * 1.3), v: new THREE.Vector3((r() - 0.5) * 0.5, 1.6 + r() * 1.5, (r() - 0.5) * 0.5),
      drag: 0.5, r0: 0.25 * k + 0.1, r1: 0.55 * k + 0.15, k: 3, col: C(3.0, 1.2, 0.3), a: 0.55 * k, fin: 0.05, fo: 0.8 }); }
  // the hatch blowing: a white puff out of it
  // (straight up and away from you, gone before CaseOh is out: it must not hide his face)
  for (let i = 0; i < 16; i++) puffs.add({ t0: B.hatch + r() * 0.08, life: 0.5 + r() * 0.25, p: hatchP.clone(), v: new THREE.Vector3((r() - 0.5) * 2.5, 6 + r() * 4, -2 - r() * 3),
    drag: 2.5, r0: 0.25, r1: 0.9 + r() * 0.4, k: 3, col: C(0.5, 0.5, 0.52), a: 0.45, fin: 0.03, fo: 0.7 });

  const fireL = new THREE.PointLight(0xff8a3a, 0, 120, 1.2); scene.add(fireL);
  // the plasma glow round the falling pod (behind it, as you see it): a soft additive sprite
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.15, 'rgba(255,170,70,0.9)'); gr.addColorStop(0.45, 'rgba(255,90,20,0.35)'); gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.2, 1.6, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  glowS.renderOrder = 3; scene.add(glowS);
  const tmp = new THREE.Vector3();
  const out = {
    group: pod, hatchP, hatchN, upAxis, restP, restQ, fireL,
    // the door: 0 shut .. 1 open (blown open at B.hatch, slammed at B.slam)
    doorAt: (t) => (t < B.hatch ? 0 : t < B.slam ? 1 : 1 - smooth(B.slam - 0.02, B.slam + 0.06, t)),
    frame(t) {
      if (t < B.hit) {
        const p = podPos(t);
        pod.position.set(p.x, p.y, p.z);
        pod.quaternion.copy(flightQ(pod.position, t));
        heatM.emissiveIntensity = 2.5;
        glowS.visible = true; glowS.position.copy(pod.position).addScaledVector(U, -2.5).add(tmp.copy(cam).sub(pod.position).normalize().multiplyScalar(-2)); glowS.scale.setScalar(26 + 3 * Math.sin(t * 31));
        fireL.position.copy(pod.position).addScaledVector(U, -3).add(tmp.copy(cam).sub(pod.position).normalize().multiplyScalar(4));
        fireL.intensity = 900;
        fireL.distance = 300;
      } else {
        const u = smooth(B.hit, B.hit + 0.22, t);
        glowS.visible = false;
        const p = podPos(B.hit);
        pod.position.set(lerp(p.x, restP.x, u), lerp(p.y, restP.y, u), lerp(p.z, restP.z, u));
        pod.quaternion.copy(flightQ(new THREE.Vector3(p.x, p.y, p.z), B.hit)).slerp(restQ, u);
        heatM.emissiveIntensity = 2.5 * Math.exp(-(t - B.hit) / 4) + 0.3;
        fireL.position.set(restP.x + 0.5, 2.6, restP.z - 2.2);
        fireL.distance = 40;
        fireL.intensity = 45 * (0.45 + 0.55 * Math.exp(-(t - B.hit) / 6)) * (1 + 0.12 * Math.sin(t * 23) + 0.08 * Math.sin(t * 37));
      }
      // the door
      const k = out.doorAt(t);
      const bounce = t > B.hatch && t < B.hatch + 0.5 ? 0.12 * Math.sin((t - B.hatch) * 30) * Math.exp(-(t - B.hatch) * 8) : 0;
      hinge.rotation.x = -(1.95 * k + bounce);
    },
  };
  return out;
}
