// You: a left-handed batter at x = +0.95, seen from behind-left. Built from limbs between joints (two-bone IK for the arms
// onto the bat's grip and for the legs onto planted feet), so the swing, the knock-back and the cowering are all just poses.
// The bat is a separate piece so it can snap (stop 2: the barrel flies off) or burn (stop 3).
import * as THREE from 'three';
import { patchPeople } from './fxfield.js';
import { STOPS, S, stopAt } from './timeline.js';
import { smooth, clamp, lerp } from './util.js';
import { BAT_X } from './layout.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NAVY = 0x14234d, WHITE = 0xf3f3ee, RED = 0xd22b2b, SKINC = 0xc99468;

// the swing: keys of [u, grip (the hands' midpoint), bat direction (grip -> barrel)], Catmull-Rom through them
const KEYS = [
  [-0.35, [0.84, 1.50, 0.40], [-0.26, 0.80, -0.50]],
  [0.0, [0.84, 1.50, 0.40], [-0.26, 0.80, -0.50]],
  [0.22, [0.90, 1.44, 0.52], [0.05, 0.70, 0.70]],
  [0.5, [0.72, 1.24, 0.22], [-0.45, 0.14, 0.88]],
  [0.82, [0.60, 1.12, -0.20], [-0.97, 0.03, -0.24]],
  [1.0, [0.55, 1.30, -0.48], [-0.35, 0.34, -0.87]],
  [1.25, [0.86, 1.52, -0.30], [0.62, 0.40, -0.66]],
  [1.6, [0.94, 1.50, -0.05], [0.70, 0.55, 0.40]],
];
const cr = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};
const _g = V(), _d = V();
function swingPose(u, grip, dir) {
  u = clamp(u, KEYS[0][0], KEYS[KEYS.length - 1][0]);
  let k = 0;
  while (k < KEYS.length - 2 && u > KEYS[k + 1][0]) k++;
  const a = KEYS[Math.max(k - 1, 0)], b = KEYS[k], c = KEYS[k + 1], d = KEYS[Math.min(k + 2, KEYS.length - 1)];
  const t = (u - b[0]) / (c[0] - b[0]);
  for (let j = 0; j < 3; j++) { _g.setComponent(j, cr(a[1][j], b[1][j], c[1][j], d[1][j], t)); _d.setComponent(j, cr(a[2][j], b[2][j], c[2][j], d[2][j], t)); }
  grip.copy(_g); dir.copy(_d).normalize();
}
// stop 1 is real speed: a quick swing (0.28 s from the load to contact at u = 0.82). Every later pitch has a slow lead-in, so the swing
// is slow too: it starts just after the release, is at u = 0.72 when the lead-in ends, and the snap whips the bat through contact
// (u = 0.82) in the last 1-2 frames, exactly when the pitch reaches you.
const SWING_REAL = 2.9;
export function swingU(i, v) {
  const st = STOPS[i];
  if (i === 0) return (v - (st.hit - 0.82 / SWING_REAL)) * SWING_REAL;
  const start = st.rel + 0.12, ls = Math.max(st.tl - start, 0.15);
  if (v <= st.tl) return 0.72 * (v - start) / ls;
  if (v <= st.hit) return 0.72 + 0.10 * (v - st.tl) / (st.hit - st.tl);
  return 0.82 + (v - st.hit) * (0.72 / ls);
}

// two-bone IK: the middle joint for a limb from s to h with the given bone lengths, bending toward pole
const _a = V(), _b = V(), _c = V();
function ik2(s, h, l1, l2, pole, out) {
  _a.subVectors(h, s);
  let dist = _a.length();
  const maxD = l1 + l2 - 0.004;
  if (dist > maxD) { h.copy(s).addScaledVector(_a.normalize(), maxD); dist = maxD; }
  _a.normalize();
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const hh = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a)).normalize();
  return out.copy(s).addScaledVector(_a, a).addScaledVector(_b, hh);
}
const Y = V(0, 1, 0);
const _q = new THREE.Quaternion();
function limb(mesh, a, b) {
  const d = _c.subVectors(b, a), len = d.length();
  mesh.position.copy(a);
  mesh.scale.set(1, Math.max(len, 1e-4), 1);
  mesh.quaternion.copy(_q.setFromUnitVectors(Y, d.divideScalar(Math.max(len, 1e-6))));
}
function basis(mesh, right, up, fwd) {
  const m = new THREE.Matrix4().makeBasis(right, up, fwd);
  mesh.quaternion.setFromRotationMatrix(m);
}

export function makeYou(scene) {
  const mk = (color, rough = 0.8) => patchPeople(new THREE.MeshStandardMaterial({ color, roughness: rough }), `you${color}`);
  const jersey = mk(WHITE, 0.85), pants = mk(0xe6e6e0, 0.85), navy = mk(NAVY, 0.6), skin = mk(SKINC, 0.7), red = mk(RED, 0.7), black = mk(0x15151a, 0.5);
  const woodMat = mk(0xdcb98a, 0.45);
  const g = new THREE.Group();
  scene.add(g);
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); g.add(m); return m; };
  const cylY = (r0, r1) => new THREE.CylinderGeometry(r1, r0, 1, 10).translate(0, 0.5, 0);   // base at the origin, along +Y
  const upperArm = [add(cylY(0.058, 0.05), jersey), add(cylY(0.058, 0.05), jersey)];
  const foreArm = [add(cylY(0.05, 0.042), jersey), add(cylY(0.05, 0.042), jersey)];
  const gloves = [add(new THREE.SphereGeometry(0.05, 10, 8), red), add(new THREE.SphereGeometry(0.05, 10, 8), red)];
  const shoulders = [add(new THREE.SphereGeometry(0.085, 10, 8), jersey), add(new THREE.SphereGeometry(0.085, 10, 8), jersey)];
  const thigh = [add(cylY(0.095, 0.075), pants), add(cylY(0.095, 0.075), pants)];
  const shin = [add(cylY(0.072, 0.058), pants), add(cylY(0.072, 0.058), pants)];
  const sock = [add(cylY(0.058, 0.056), navy), add(cylY(0.058, 0.056), navy)];
  const cleat = [add(new THREE.BoxGeometry(0.11, 0.08, 0.3).translate(0, 0.0, 0.07), black), add(new THREE.BoxGeometry(0.11, 0.08, 0.3).translate(0, 0.0, 0.07), black)];
  const pelvis = add(new THREE.BoxGeometry(0.34, 0.2, 0.22), pants);
  const belt = add(new THREE.BoxGeometry(0.35, 0.05, 0.225), navy);
  const torso = add(new THREE.CylinderGeometry(0.21, 0.145, 0.58, 16).scale(1, 1, 0.58).translate(0, 0.29, 0), jersey);
  const backTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g2 = c.getContext('2d'); g2.fillStyle = '#f3f3ee'; g2.fillRect(0, 0, 256, 192); g2.fillStyle = '#14234d'; g2.font = '800 96px Arial Black, Arial, sans-serif'; g2.textAlign = 'center'; g2.fillText('YOU', 128, 118); g2.fillStyle = '#d22b2b'; g2.fillRect(40, 140, 176, 8); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.255), patchPeople(new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.85 }), 'back')); g.add(backPlane);
  const neck = add(cylY(0.05, 0.05), skin);
  const head = new THREE.Group(); g.add(head);
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12).scale(0.92, 1.05, 1), skin); head.add(face);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.66).scale(0.97, 1.04, 1.06).translate(0, 0.012, -0.008), navy); head.add(helmet);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.012, 0.09).translate(0, 0.05, 0.14), navy); head.add(brim);
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.1, 0.1).translate(0.115, -0.03, 0.0), navy); head.add(flap);
  // the bat: a lathe profile, knob at the origin, +Y along the bat
  const prof = [[0.0, 0.0], [0.03, 0.006], [0.032, 0.02], [0.0155, 0.045], [0.0155, 0.22], [0.019, 0.32], [0.026, 0.46], [0.034, 0.62], [0.0345, 0.80], [0.03, 0.855], [0.0, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
  const batGeo = new THREE.LatheGeometry(prof, 14);
  const bat = new THREE.Mesh(batGeo, woodMat); g.add(bat);
  const BAT_LEN = 0.86;
  // the barrel, as a separate piece for when it breaks (0.3 m above the knob to the end)
  const prof2 = prof.filter(([r, y]) => y >= 0.3).map((p) => p.clone());
  prof2.unshift(new THREE.Vector2(0.0, 0.3), new THREE.Vector2(0.021, 0.3));
  prof2.sort((a, b) => a.y - b.y || a.x - b.x);
  const prof1 = prof.filter((p) => p.y <= 0.3).concat([new THREE.Vector2(0.0205, 0.3), new THREE.Vector2(0.0, 0.3)]);
  const handle = new THREE.Mesh(new THREE.LatheGeometry(prof1, 14), woodMat); handle.visible = false; g.add(handle);
  const barrel = new THREE.Mesh(new THREE.LatheGeometry(prof2, 14), woodMat); barrel.visible = false; g.add(barrel);
  const charMat = patchPeople(new THREE.MeshStandardMaterial({ color: 0x120a06, roughness: 0.9, emissive: 0x401400 }), 'char');
  void charMat;

  const P0 = V(), N = V(), SL = V(), SR = V(), E = V(), H = V(), HL = V(), HR = V(), tmp = V(), tmp2 = V();
  const Fh = V(), Rh = V(), Ft = V(), Rt = V(), Ut = V(), grip = V(), dir = V(), knob = V();
  const out = { youAt: V(), grip: V(), dir: V(), tip: V(), knob: V(), contact: V(), pelvis: V(0.95, 0.86, 0), vis: true, u: 0, hands: V() };

  // the batter's state at video time v: what he does at each pitch (swing and hit; the bat snaps; thrown onto his back; a dive;
  // arms over his face and knocked back; flung sideways; a crouch; a forearm over his eyes)
  function stateAt(v) {
    const i = stopAt(v), st = STOPS[i], hit = st.hit, rel = st.rel;
    const s = { i, vis: true, u: -1, kb: 0, lean: 0, cower: 0, hang: 0, bat: 'whole', bd: 0, thrown: 0, lift: 0, cheer: 0, fall: 0, dive: 0, brace: 0, shield: 0, back: 0, tt: v - st.t0 };
    const uraw = swingU(i, v);
    const post = (r) => 0.82 + (v - hit) * r;                       // after contact the swing runs on faster
    if (i === 0) {
      s.u = v < hit ? uraw : post(SWING_REAL);
      s.kb = 0.12 * smooth(hit, hit + 0.3, v) * (1 - smooth(hit + 0.5, hit + 1.6, v));
      s.bd = smooth(hit + 0.55, hit + 0.9, v);                        // he flips the bat away and throws his arms up
      s.cheer = smooth(hit + 0.6, hit + 0.95, v);
    } else if (i === 1) {
      s.u = v < hit ? uraw : Math.min(post(1.6), 1.0);
      s.bat = v >= hit ? 'broken' : 'whole';
      s.kb = 0.55 * smooth(hit, hit + 0.25, v) * (1 - 0.35 * smooth(hit + 1.0, hit + 2.0, v));
    } else if (i === 2) {
      s.u = v < hit ? uraw : Math.min(post(1.2), 0.9);
      s.bat = v >= hit ? 'burning' : 'whole';
      s.thrown = smooth(hit - 0.02, hit + 0.9, v);                   // the shock throws him sideways off his feet, tumbling, out of the frame
      s.vis = v < hit + 1.3;
    } else if (i === 3) {
      const td = hit - 0.35;                                          // he sees the burning line coming: the bat drops, he dives
      s.u = uraw; s.bd = smooth(td, td + 0.35, v);
      s.dive = smooth(td, td + 0.5, v);
    } else if (i === 4) {
      const tb = rel + 0.05;                                          // turns his shoulder, arms over his face
      s.u = uraw; s.bd = smooth(tb, tb + 0.35, v);
      s.brace = smooth(tb, tb + 0.55, v);
      s.back = smooth(hit, hit + 0.5, v);                             // the wall knocks him back a step
    } else if (i === 5) {
      const tb = rel;
      s.u = uraw; s.bd = smooth(tb, tb + 0.35, v);
      s.brace = smooth(tb, tb + 0.5, v);
      s.lift = smooth(hit, hit + 0.6, v);                             // lifted off his feet and flung back toward the lens, into the white
      s.vis = v < hit + 0.75;
    } else if (i === 6) {
      s.cower = smooth(rel, rel + 0.4, v); s.bd = smooth(rel, rel + 0.28, v);
      s.vis = v < hit + 0.3;                                          // the fireball reaches him
    } else {
      s.shield = smooth(rel + 0.15, rel + 0.7, v); s.hang = s.shield;
      s.back = smooth(hit, hit + 0.4, v);                             // the front knocks him back toward the lens
    }
    return s;
  }

  const lastBat = { v: -99 };
  function frame(v, o = {}) {
    const st = stateAt(v);
    out.vis = st.vis; out.state = st;
    g.visible = st.vis;
    if (!st.vis) return out;
    // ---- body
    const swing = st.u >= -0.35;
    const u = clamp(st.u, -0.35, 1.6);
    swingPose(swing ? u : -0.35, grip, dir);
    // turn: hips lead the shoulders (the reactions turn him toward the camera, or flat to the ground)
    let hipYaw = swing ? lerp(0.1, -1.45, smooth(0.05, 0.78, u)) + lerp(0, -0.2, smooth(1.0, 1.4, u)) : 0.1;
    let shYaw = swing ? lerp(0.0, -1.65, smooth(0.15, 0.86, u)) + lerp(0, -0.3, smooth(1.0, 1.5, u)) : 0.0;
    const faceCam = Math.max(st.brace, st.shield), prone = Math.max(st.dive, st.fall);
    if (faceCam > 0) { hipYaw = lerp(hipYaw, 0.8, faceCam); shYaw = lerp(shYaw, 1.1, faceCam); }
    if (prone > 0) { hipYaw = lerp(hipYaw, -1.45, prone); shYaw = lerp(shYaw, -1.65, prone); }
    let px = BAT_X + st.kb * 0.55, py = 0.86, pz = st.kb * 0.25;
    py += 0.14 * st.cheer * Math.abs(Math.sin(v * 9));                         // a little hop
    px += 0.2 * st.back; pz += 1.3 * st.back;                                  // the wall knocks him back toward the lens
    if (st.thrown > 0) { const t = st.thrown; px += 3.2 * t; py += 1.3 * Math.sin(Math.PI * Math.min(t, 1) * 0.8); pz += 1.4 * t; }
    if (st.lift > 0) { const t = st.lift; px += 0.5 * t; py += 1.1 * Math.sin(Math.PI * Math.min(t, 1) * 0.7); pz += 3.6 * t; }
    px += 0.25 * st.dive; py -= 0.58 * st.dive; pz -= 1.6 * st.dive;           // the dive: flat on his front, sliding toward the mound
    px += 0.4 * st.fall; py -= 0.62 * st.fall; pz += 0.95 * st.fall;           // the fall: flat on his back, head toward the lens
    let lean = 0.1 + (swing ? 0.18 * smooth(0.2, 0.7, u) : 0) - st.kb * 0.5 - st.thrown * 0.8 - st.lift * 0.9 - st.back * 0.55 + 0.7 * st.cower + 3.6 * st.dive - 4.2 * st.fall + 0.25 * st.brace;
    py -= 0.35 * st.cower;
    P0.set(px, py, pz); out.pelvis.copy(P0);
    Fh.set(-Math.cos(hipYaw), 0, Math.sin(hipYaw)); Rh.set(-Math.sin(hipYaw), 0, -Math.cos(hipYaw));
    Ft.set(-Math.cos(shYaw), 0, Math.sin(shYaw)); Rt.set(-Math.sin(shYaw), 0, -Math.cos(shYaw));
    Ut.set(0, 1, 0).addScaledVector(Ft, lean).normalize();
    // feet: planted (they slide a little with the knock-back); in the air when he is thrown
    const air = clamp(Math.max(st.thrown, st.lift) * 3);
    const footR = V(BAT_X + st.kb * 0.35 - 0.02 + 0.5 * st.dive, 0.05, -0.34 + 1.0 * st.back * 0 + 0.3 * st.back), footL = V(BAT_X + st.kb * 0.35 + 0.5 * st.dive, 0.05, 0.34 + 1.0 * st.back);
    if (air > 0) { footR.lerp(V(px + 0.1, py - 0.7, pz - 0.2), air); footL.lerp(V(px - 0.1, py - 0.78, pz + 0.25), air); }
    // legs
    const hipR = tmp.copy(P0).addScaledVector(Rh, 0.1), hipL = tmp2.copy(P0).addScaledVector(Rh, -0.1);
    const kneeR = ik2(hipR, footR.clone().setY(footR.y + 0.09), 0.43, 0.43, Fh.clone().multiplyScalar(1).add(V(0, 0, 0)), V());
    const kneeL = ik2(hipL, footL.clone().setY(footL.y + 0.09), 0.43, 0.43, Fh.clone(), V());
    const ankR = footR.clone().setY(footR.y + 0.09), ankL = footL.clone().setY(footL.y + 0.09);
    limb(thigh[1], hipR, kneeR); limb(shin[1], kneeR, ankR); limb(sock[1], kneeR.clone().lerp(ankR, 0.45), ankR);
    limb(thigh[0], hipL, kneeL); limb(shin[0], kneeL, ankL); limb(sock[0], kneeL.clone().lerp(ankL, 0.45), ankL);
    cleat[1].position.copy(footR).setY(footR.y - 0.005); cleat[1].rotation.set(0, -1.5708, 0);
    cleat[0].position.copy(footL).setY(footL.y - 0.005); cleat[0].rotation.set(0, -1.5708, 0);
    // pelvis + torso
    pelvis.position.copy(P0); basis(pelvis, Rh, Y, Fh.clone().negate());
    belt.position.copy(P0).setY(P0.y + 0.1); belt.quaternion.copy(pelvis.quaternion);
    N.copy(P0).addScaledVector(Ut, 0.1);
    torso.position.copy(N); basis(torso, Rt, Ut, Ft.clone().negate());
    backPlane.position.copy(N).addScaledVector(Ut, 0.34).addScaledVector(Ft, -0.1); basis(backPlane, Rt, Ut, Ft.clone().negate());
    const topC = V().copy(P0).addScaledVector(Ut, 0.6);                     // base of the neck
    SR.copy(topC).addScaledVector(Rt, 0.2); SL.copy(topC).addScaledVector(Rt, -0.2);
    shoulders[1].position.copy(SR); shoulders[0].position.copy(SL);
    // ---- the head: looks at the pitcher (the ball), a little down; the helmet turns with it
    const hc = V().copy(topC).addScaledVector(Ut, 0.22);
    limb(neck, topC, hc);
    head.position.copy(hc);
    const gz = V(0.0, -0.04, -1).normalize();
    if (st.cower > 0) gz.lerp(V(-0.3, -0.7, -0.4), st.cower).normalize();
    if (st.hang > 0) gz.lerp(V(-0.15, 0.1, -1), st.hang).normalize();
    if (faceCam > 0) gz.lerp(V(0.15, -0.1, 1), faceCam).normalize();
    if (st.dive > 0) gz.lerp(V(0, -0.35, -1), st.dive).normalize();
    if (st.fall > 0) gz.lerp(V(0.1, 1, 0.1), st.fall).normalize();
    const hr = V().crossVectors(Y, gz).normalize();                       // head's local +x (its left when facing gz)
    basis(head, hr, V().crossVectors(gz, hr).normalize(), gz);
    // ---- the bat and the hands
    let batMode = st.bat;
    if (st.bd > 0) {                                                        // the bat drops to the ground
      grip.lerp(V(BAT_X + 0.3, 0.07, 0.35), st.bd); dir.lerp(V(-0.3, 0.05, 0.95).normalize(), st.bd).normalize();
    }
    if (st.hang > 0) { grip.lerp(V(BAT_X - 0.1, 0.78, 0.05), st.hang); dir.lerp(V(-0.1, -0.98, 0.1), st.hang).normalize(); }
    if (swing && st.kb > 0) { grip.x += st.kb * 0.35; }
    if (st.fall > 0) { grip.lerp(V(BAT_X + 1.0, 0.06, 0.6), smooth(0, 0.6, st.fall)); dir.lerp(V(0.2, 0.02, 1).normalize(), smooth(0, 0.6, st.fall)).normalize(); }
    if (st.thrown > 0) { grip.addScaledVector(V(1, 0.3, 0.3), 1.6 * st.thrown); }
    if (st.lift > 0) { grip.addScaledVector(V(0.2, 0.5, 1), 2.4 * st.lift); }
    knob.copy(grip).addScaledVector(dir, -0.16);
    bat.position.copy(knob); bat.quaternion.copy(_q.setFromUnitVectors(Y, dir));
    out.grip.copy(grip); out.dir.copy(dir); out.knob.copy(knob);
    out.tip.copy(knob).addScaledVector(dir, BAT_LEN);
    out.contact.copy(knob).addScaledVector(dir, 0.66);
    // the hands: two grips a hand-width apart on the bat, or wherever the reaction puts them
    HL.copy(grip).addScaledVector(dir, -0.065); HR.copy(grip).addScaledVector(dir, 0.065);
    const faceP = V().copy(hc).addScaledVector(gz, 0.14).add(V(0, -0.02, 0));
    if (st.cower > 0) {
      const hd = V().copy(P0).addScaledVector(Ut, 0.88).addScaledVector(Ft, 0.12);
      HL.lerp(V(hd.x, hd.y + 0.02, hd.z + 0.1), st.cower); HR.lerp(V(hd.x, hd.y + 0.02, hd.z - 0.1), st.cower);
    }
    if (st.brace > 0) { HL.lerp(V(faceP.x + 0.05, faceP.y - 0.01, faceP.z), st.brace); HR.lerp(V(faceP.x - 0.05, faceP.y + 0.03, faceP.z + 0.02), st.brace); }
    if (st.shield > 0) { HR.lerp(V(faceP.x, faceP.y + 0.02, faceP.z), st.shield); HL.lerp(V(px - 0.12, 0.8, pz + 0.1), st.shield); }
    if (st.cheer > 0) { HL.lerp(V(SL.x - 0.12, SL.y + 0.6, SL.z + 0.05), st.cheer); HR.lerp(V(SR.x + 0.12, SR.y + 0.62, SR.z + 0.05), st.cheer); }
    if (st.dive > 0) { const hb = V().copy(hc).add(V(0, 0.09, 0.15)); HL.lerp(V(hb.x + 0.08, hb.y, hb.z), st.dive); HR.lerp(V(hb.x - 0.08, hb.y, hb.z), st.dive); }
    if (st.fall > 0) { HL.lerp(V(SL.x - 0.5, SL.y + 0.12, SL.z + 0.25), st.fall); HR.lerp(V(SR.x + 0.5, SR.y + 0.12, SR.z + 0.25), st.fall); }
    const flung = Math.max(st.thrown, st.lift);
    if (flung > 0) { HL.lerp(V(SL.x, SL.y + 0.5, SL.z + 0.35), clamp(flung * 2)); HR.lerp(V(SR.x, SR.y + 0.5, SR.z + 0.35), clamp(flung * 2)); }
    // arms: rear (left) arm bends with the elbow down/out, front (right) arm likewise
    ik2(SL, HL, 0.3, 0.28, V(0.4, -1.0, 0.8), E); limb(upperArm[0], SL, E); limb(foreArm[0], E, HL); gloves[0].position.copy(HL);
    ik2(SR, HR, 0.3, 0.28, V(0.6, -1.0, -0.4), E); limb(upperArm[1], SR, E); limb(foreArm[1], E, HR); gloves[1].position.copy(HR);
    out.youAt.copy(hc).add(V(0, 0.14, 0));
    // ---- the bat's state: whole, broken (handle + a free barrel), burning
    bat.visible = batMode === 'whole' || batMode === 'burning';
    handle.visible = barrel.visible = false;
    if (batMode === 'broken') {
      bat.visible = false;
      const tb = v - STOPS[1].hit;
      handle.visible = true; handle.position.copy(knob); handle.quaternion.copy(bat.quaternion);
      barrel.visible = tb >= 0 && tb < 1.4;
      // the barrel is flung toward the lens, spinning (it clears the camera on its left)
      const t = Math.max(tb, 0);
      const bp = V(out.contact.x, out.contact.y, out.contact.z).add(V(-1.4 * t, 1.8 * t - 4.0 * t * t, 7.5 * t));
      barrel.position.copy(bp);
      barrel.quaternion.setFromEuler(new THREE.Euler(t * 3.2, t * 5.1, t * 8.7)).multiply(bat.quaternion);
      out.barrelAt = bp;
    }
    if (batMode === 'burning') {
      bat.visible = true;
      const tb = v - STOPS[2].hit;
      bat.material = charMat;
      bat.scale.set(1, 1 - 0.5 * smooth(0.2, 1.2, tb), 1);
    } else { bat.material = woodMat; bat.scale.set(1, 1, 1); }
    return out;
  }
  return { frame, stateAt, group: g, out };
}
