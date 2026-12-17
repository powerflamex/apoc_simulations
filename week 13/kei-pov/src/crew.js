// The crew: five figures in white NASA-style suits (round blue NASA patch on the chest, a flag on the shoulder, helmet
// ring at the neck, backpack), helmets off. Heads are modelled (no photos): each built from simple shapes to the person's
// well-known look. Each figure: root (x, z, yaw; forward = (sin yaw, cos yaw)) -> pelvis -> torso -> neck -> head, shoulders ->
// elbows; pelvis -> hips -> knees. pose(q) sets the joints; frame(v) plays each one's beats from the timeline.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth, clamp, lerp, wobble, keys } from './util.js';
import { B, RISE, RISE_H, riseOf, driftOf, T_SHOT, SPEED0, SPEED_IN, KREEK_RUN, KREEK_WIN, JOE0, CASEOH0, CREW, path, heading, mateoZ, mateoX, camPose } from './timeline.js';
import { buildKeiHead } from './keis.js';

const sm = smooth;
const std = (c, r = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, ...extra });

function patchTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0b3d91'; g.beginPath(); g.arc(128, 128, 124, 0, 6.283); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 112, 0, 6.283); g.stroke();
  g.strokeStyle = '#fc3d21'; g.lineWidth = 14; g.beginPath(); g.moveTo(30, 175); g.quadraticCurveTo(128, 60, 226, 90); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 74px Arial Black, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('NASA', 128, 132);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function flagTex() {
  const c = document.createElement('canvas'); c.width = 190; c.height = 100;
  const g = c.getContext('2d');
  for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#b22234'; g.fillRect(0, i * 100 / 13, 190, 100 / 13 + 1); }
  g.fillStyle = '#3c3b6e'; g.fillRect(0, 0, 80, 54);
  g.fillStyle = '#fff'; for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) g.fillRect(6 + x * 12, 5 + y * 10, 3, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const SUIT = std(0xe9ebee, 0.62), GREY = std(0x8d9299, 0.5), DARKG = std(0x3a3d42, 0.5), RINGM = std(0xb8bcc2, 0.35, { metalness: 0.6 });
const EYEW = std(0xf4f1ea, 0.3), PUPIL = std(0x1a120c, 0.3), BLACK = std(0x101010, 0.5);
let PATCH = null, FLAG = null;

// ---------------- the heads (y = 0 at the neck pivot; face toward +z) ----------------
function eyesAndBrows(g, o) {
  const { ey = 0.13, ex = 0.042, ez = 0.1, er = 0.017, brow = 0x2a1a10, bw = 0.045, lid = 0, skin } = o;
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 8), EYEW); e.position.set(s * ex, ey, ez); e.scale.set(1.25, 0.8, 0.6); e.userData.eye = 1; g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(er * 0.55, 10, 6), PUPIL); p.position.set(s * ex, ey - 0.001, ez + er * 0.45); p.scale.set(1, 1, 0.5); p.userData.pupil = 1; g.add(p);
    if (lid) { const l = new THREE.Mesh(new THREE.SphereGeometry(er * 1.12, 12, 6, 0, 6.283, 0, 1.4), std(skin, 0.6)); l.position.set(s * ex, ey + 0.002, ez - 0.002); l.scale.set(1.3, 0.9 * lid, 0.75); g.add(l); }
    const b = new THREE.Mesh(new RoundedBoxGeometry(bw, 0.011, 0.014, 2, 0.004), std(brow, 0.8)); b.position.set(s * ex, ey + 0.032, ez + 0.006); b.rotation.z = s * -0.12; b.userData.brow = s; g.add(b);
  }
}
function earsNose(g, skin, o = {}) {
  const { hw = 0.11, ny = 0.09, nz = 0.118, nw = 1, nl = 1 } = o;
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), std(skin, 0.6)); e.position.set(s * hw * 0.98, 0.115, 0.0); e.scale.set(0.45, 1, 0.75); g.add(e); }
  const n = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), std(skin, 0.55)); n.position.set(0, ny, nz); n.scale.set(1.0 * nw, 0.9 * nl, 0.9); g.add(n);
  const nb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011 * nw, 0.04 * nl, 4, 8), std(skin, 0.55)); nb.position.set(0, ny + 0.025, nz - 0.006); nb.rotation.x = 0.25; g.add(nb);
}
function mouth(g, o) {
  const { my = 0.045, mz = 0.106, w = 0.05, smile = 0.0, open = 0, teeth = false, lip = 0x8a4a3a } = o;
  if (open > 0) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, 6.283, Math.PI / 2, Math.PI / 2), std(0x2a0d0a, 0.7));
    m.scale.set(w * 0.62, open, 0.012); m.position.set(0, my + open * 0.3, mz); g.add(m);
    if (teeth) { const t = new THREE.Mesh(new RoundedBoxGeometry(w * 1.05, open * 0.45, 0.012, 2, 0.003), EYEW); t.position.set(0, my + open * 0.08, mz + 0.004); g.add(t); }
  } else {
    const c = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.006, 6, 16, 1.0 + smile), std(lip, 0.6));
    c.rotation.z = -Math.PI / 2 - (1.0 + smile) / 2; c.position.set(0, my + 0.06 - smile * 0.004, mz - 0.006); c.scale.set(w / 0.06 * 0.95, 1, 1);
    g.add(c);
  }
}
function hairClumps(g, color, n, seed, fn) {
  const m = std(color, 0.9);
  let a = seed;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < n; i++) { const p = fn(r, i); if (!p) continue; const s = new THREE.Mesh(new THREE.SphereGeometry(p.r, 8, 6), m); s.position.copy(p.pos); if (p.sc) s.scale.copy(p.sc); g.add(s); }
}
// a point on the skull (centre c, radius R) at polar angle th from the top, azimuth ph (0 = front)
const skull = (c, R, th, ph) => new THREE.Vector3(c.x + R * Math.sin(th) * Math.sin(ph), c.y + R * Math.cos(th), c.z + R * Math.sin(th) * Math.cos(ph));

function makeHead(id) {
  const g = new THREE.Group();
  const C = new THREE.Vector3(0, 0.12, 0);
  if (id === 'mateo') {
    const skin = 0xb27a55;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.128, 32, 24), std(skin, 0.42)); h.position.copy(C); h.scale.set(1.05, 1.08, 1.0); g.add(h);
    const jw = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), std(skin, 0.5)); jw.position.set(0, 0.035, 0.02); jw.scale.set(1.12, 0.62, 0.95); g.add(jw);
    eyesAndBrows(g, { ey: 0.14, ex: 0.046, ez: 0.115, er: 0.017, brow: 0x3a2618, lid: 0.15, skin });
    earsNose(g, skin, { hw: 0.132, ny: 0.098, nz: 0.13, nw: 1.25, nl: 1.0 });
    mouth(g, { my: 0.03, mz: 0.123, w: 0.068, open: 0.042, teeth: true, lip: 0x7a4a38 });
  } else if (id === 'joe') {
    // short blond crop, clean-shaven (a light shadow of stubble on the jaw), square jaw, no glasses
    const skin = 0xeac3a8;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24), std(skin, 0.5)); h.position.copy(C); h.scale.set(0.97, 1.12, 1.0); g.add(h);
    const jw = new THREE.Mesh(new RoundedBoxGeometry(0.155, 0.075, 0.14, 4, 0.035), std(skin, 0.5)); jw.position.set(0, 0.055, 0.03); g.add(jw);
    const stub = new THREE.Mesh(new RoundedBoxGeometry(0.159, 0.05, 0.142, 4, 0.024), std(0xd6b296, 0.8)); stub.position.set(0, 0.045, 0.031); g.add(stub);
    eyesAndBrows(g, { ey: 0.14, ex: 0.04, ez: 0.1, er: 0.017, brow: 0x8a6a44, bw: 0.048, lid: 0.12, skin });
    earsNose(g, skin, { hw: 0.106, ny: 0.1, nz: 0.112, nw: 1.0, nl: 1.1 });
    mouth(g, { my: 0.05, mz: 0.106, w: 0.045, smile: 0.05, lip: 0xc08070 });
    // the short blond crop: a close cap over the top and back, a slightly longer front
    const hc = std(0xc7a266, 0.9);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.114, 24, 12, 0, 6.283, 0, 1.2), hc); cap.position.set(0, 0.128, -0.006); cap.scale.set(1.0, 1.03, 1.03); g.add(cap);
    const quiff = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), hc); quiff.position.set(0, 0.215, 0.045); quiff.scale.set(0.085, 0.03, 0.06); quiff.rotation.x = -0.25; g.add(quiff);
  } else if (id === 'kreek') {
    // the black beanie with a red stripe and ear flaps on long braided cords; long brown hair with a big fringe over one eye; the grin
    const skin = 0xf0c7aa;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24), std(skin, 0.5)); h.position.copy(C); h.scale.set(0.95, 1.12, 1.0); g.add(h);
    eyesAndBrows(g, { ey: 0.14, ex: 0.04, ez: 0.1, er: 0.016, brow: 0x4a2c18 });
    earsNose(g, skin, { hw: 0.104, ny: 0.098, nz: 0.112, nl: 1.1 });
    mouth(g, { my: 0.04, mz: 0.1, w: 0.062, open: 0.022, teeth: true });
    for (const s of [-1, 1]) { const ck = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), std(skin, 0.5)); ck.position.set(s * 0.055, 0.075, 0.085); g.add(ck); }
    const hm = std(0x5e3a20, 0.85);
    // hair hanging down the sides and back to the shoulders
    for (const s of [-1, 1]) { const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.17, 4, 10), hm); side.position.set(s * 0.1, 0.06, -0.025); side.rotation.z = s * 0.12; side.scale.set(0.8, 1, 1.25); g.add(side); }
    const backH = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.13, 4, 12), hm); backH.position.set(0, 0.07, -0.06); backH.scale.set(1.25, 1, 0.75); g.add(backH);
    // the fringe: one smooth sweep from under the beanie on his right, across the forehead and down over his left eye
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), hm); sweep.position.set(0.03, 0.165, 0.097); sweep.scale.set(0.095, 0.06, 0.03); sweep.rotation.z = -0.45; g.add(sweep);
    const sweep2 = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), hm); sweep2.position.set(0.062, 0.12, 0.108); sweep2.scale.set(0.05, 0.06, 0.022); sweep2.rotation.z = -0.2; g.add(sweep2);
    for (const [x, y, rz] of [[0.035, 0.105, 0.3], [0.075, 0.085, 0.15], [0.095, 0.1, -0.1]]) { const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.06, 8), hm); tip.position.set(x, y, 0.108); tip.rotation.set(0, 0, Math.PI + rz); tip.scale.set(1, 1, 0.5); g.add(tip); }
    // the beanie: black, a red stripe round it, ear flaps, braided cords and tassels
    const bk = std(0x151517, 0.95), rd = std(0xc4161c, 0.9);
    const hat = new THREE.Mesh(new THREE.SphereGeometry(0.124, 28, 14, 0, 6.283, 0, 1.45), bk); hat.position.set(0, 0.14, -0.012); hat.scale.set(1.0, 1.08, 1.03); hat.rotation.x = -0.18; g.add(hat);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.119, 0.009, 8, 36), rd); band.rotation.x = Math.PI / 2; band.position.set(0, 0.19, -0.012); band.scale.set(1.0, 1.03, 1); band.scale.set(1.0, 1.04, 1); g.add(band);
    for (const s of [-1, 1]) {
      const flap = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.1, 0.075, 3, 0.012), bk); flap.position.set(s * 0.118, 0.1, -0.005); g.add(flap);
      for (let k = 0; k < 9; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), bk); b.position.set(s * (0.118 - k * 0.002), 0.045 - k * 0.026, 0.005 + (k % 2) * 0.004); b.scale.set(1, 1.3, 1); g.add(b); }
      const tas = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 10), bk); tas.position.set(s * 0.1, -0.21, 0.005); g.add(tas);
    }
  } else if (id === 'speed') {
    const skin = 0x5a3624;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.105, 32, 24), std(skin, 0.42)); h.position.copy(C); h.scale.set(0.94, 1.14, 1.0); g.add(h);
    eyesAndBrows(g, { ey: 0.14, ex: 0.039, ez: 0.097, er: 0.016, brow: 0x0c0806 });
    earsNose(g, skin, { hw: 0.1, ny: 0.095, nz: 0.108, nw: 1.2 });
    mouth(g, { my: 0.045, mz: 0.097, w: 0.05, open: 0.016, teeth: true, lip: 0x3a2018 });
    const mu = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.04, 4, 6), std(0x0c0806, 0.9)); mu.rotation.z = Math.PI / 2; mu.position.set(0, 0.07, 0.1); g.add(mu);
    // short twists standing up all over the top
    const tw = std(0x0b0807, 0.9);
    const hc = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 12, 0, 6.283, 0, 1.3), tw); hc.position.set(0, 0.13, -0.004); g.add(hc);
    let a = 5; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
    for (let i = 0; i < 64; i++) {
      const th = Math.pow(r(), 0.7) * 1.25, ph = r() * 6.283;
      if (th > 0.95 && Math.cos(ph) > 0.5) continue;
      const p = skull(new THREE.Vector3(0, 0.13, -0.004), 0.1, th, ph);
      const t = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.045 + r() * 0.03, 3, 6), tw);
      t.position.copy(p); const n = p.clone().sub(new THREE.Vector3(0, 0.1, 0)).normalize();
      t.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); t.position.addScaledVector(n, 0.025); g.add(t);
    }
  } else if (id === 'caseoh') {
    const skin = 0xeabd9e;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.135, 32, 24), std(skin, 0.5)); h.position.copy(C); h.scale.set(1.08, 1.06, 1.0); g.add(h);
    eyesAndBrows(g, { ey: 0.15, ex: 0.046, ez: 0.12, er: 0.016, brow: 0x5a2a14 });
    earsNose(g, skin, { hw: 0.14, ny: 0.105, nz: 0.135, nw: 1.15 });
    // full beard: clumps round the jaw, chin and cheeks, a moustache over the mouth
    const bc = 0x6e3418;
    hairClumps(g, bc, 90, 3, (r) => { const ang = (r() - 0.5) * 3.6, yy = -0.04 + r() * 0.12; const rad = 0.132 - Math.max(0, yy - 0.04) * 0.2;
      const p = new THREE.Vector3(Math.sin(ang) * rad * 1.08, yy + 0.02, Math.cos(ang) * rad * 0.95);
      if (Math.cos(ang) < -0.2) return null; if (yy > 0.05 && Math.abs(Math.sin(ang)) < 0.35) return null;
      return { r: 0.03 + r() * 0.012, pos: p }; });
    const mu = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.06, 4, 8), std(bc, 0.95)); mu.rotation.z = Math.PI / 2; mu.position.set(0, 0.075, 0.128); g.add(mu);
    mouth(g, { my: 0.05, mz: 0.13, w: 0.045, smile: 0.1, lip: 0x9a5040 });
    // curly reddish-brown hair on top
    hairClumps(g, 0x7a3a1a, 80, 13, (r) => { const th = Math.pow(r(), 0.8) * 1.5, ph = r() * 6.283; if (th > 0.85 && Math.cos(ph) > 0.3) return null;
      return { r: 0.032 + r() * 0.016, pos: skull(new THREE.Vector3(0, 0.135, -0.005), 0.13, th, ph) }; });
    // the gaming headset: a band over the top, big ear cups, a mic boom
    const hs = std(0x141416, 0.35, { metalness: 0.3 });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.014, 8, 32, Math.PI), hs); band.position.set(0, 0.13, -0.01); g.add(band);
    for (const s of [-1, 1]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 20), hs); cup.rotation.z = Math.PI / 2; cup.position.set(s * 0.158, 0.12, 0); g.add(cup);
      const glow = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.005, 6, 20), new THREE.MeshBasicMaterial({ color: 0x40ff80 })); glow.rotation.y = Math.PI / 2; glow.position.set(s * 0.18, 0.12, 0); g.add(glow); }
    const boom = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.12, 3, 6), hs); boom.position.set(-0.13, 0.07, 0.08); boom.rotation.set(0, 0.6, 1.25); g.add(boom);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ---------------- the body ----------------
function capsule(r, len, mat) { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 12), mat); m.position.y = -len / 2 - r * 0.2; m.castShadow = true; return m; }

export function makeFigure(id, o) {
  if (!PATCH) { PATCH = patchTex(); FLAG = flagTex(); }
  const { w = 1, h = 1, belly = 0 } = o;
  const root = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(h); root.add(body);
  const pelvis = new THREE.Group(); pelvis.position.y = 0.93; body.add(pelvis);
  const hipM = new THREE.Mesh(new RoundedBoxGeometry(0.36 * w, 0.2, 0.24 * w, 3, 0.07), SUIT); hipM.position.y = -0.02; hipM.castShadow = true; pelvis.add(hipM);
  const torso = new THREE.Group(); torso.position.y = 0.06; pelvis.add(torso);
  const ch = new THREE.Mesh(new RoundedBoxGeometry(0.44 * w, 0.56, 0.27 * w, 4, 0.1), SUIT); ch.position.y = 0.3; ch.castShadow = true; torso.add(ch);
  if (belly) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), SUIT); b.scale.set(1.05 * w, 1.0, 0.75 * belly); b.position.set(0, 0.16, 0.1 * w); b.castShadow = true; torso.add(b); }
  const pack = new THREE.Mesh(new RoundedBoxGeometry(0.4 * w, 0.48, 0.16, 3, 0.05), std(0xd8dade, 0.55)); pack.position.set(0, 0.32, -0.2 * w); pack.castShadow = true; torso.add(pack);
  const vent = new THREE.Mesh(new THREE.BoxGeometry(0.28 * w, 0.06, 0.02), DARKG); vent.position.set(0, 0.45, -0.285 * w); torso.add(vent);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.105 * Math.sqrt(w), 0.028, 10, 28), RINGM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; torso.add(ring);
  const patch = new THREE.Mesh(new THREE.CircleGeometry(0.075, 28), new THREE.MeshStandardMaterial({ map: PATCH, roughness: 0.5 }));
  patch.position.set(0.1 * w, 0.42, 0.137 * w + (belly ? 0.02 : 0) + 0.002); torso.add(patch);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.11 * w, 0.06, 0.01), std(0x5a6a80, 0.4)); strip.position.set(-0.11 * w, 0.42, 0.137 * w); torso.add(strip);
  const lite = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.012), new THREE.MeshBasicMaterial({ color: 0x40ff60 })); lite.position.set(-0.13 * w, 0.42, 0.143 * w); torso.add(lite);
  const neck = new THREE.Group(); neck.position.y = 0.6; torso.add(neck);
  const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * Math.sqrt(w), 0.065 * Math.sqrt(w), 0.1, 14), std(o.skin, 0.55)); nk.position.y = 0.03; neck.add(nk);
  const head = makeHead(id); head.position.y = 0.04; neck.add(head);
  const arms = [], legs = [];
  for (const s of [1, -1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.25 * w, 0.5, 0); torso.add(sh);
    const shm = new THREE.Mesh(new THREE.SphereGeometry(0.085 * Math.sqrt(w), 14, 10), SUIT); sh.add(shm);
    sh.add(capsule(0.068 * Math.sqrt(w), 0.2, SUIT));
    if (s === 1) { const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.045), new THREE.MeshStandardMaterial({ map: FLAG, roughness: 0.6 }));
      fl.position.set(0.07 * Math.sqrt(w) + 0.003, -0.08, 0.0); fl.rotation.y = Math.PI / 2; sh.add(fl); }
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.062 * Math.sqrt(w), 0.014, 6, 16), GREY); cuff.rotation.x = Math.PI / 2; el.add(cuff);
    el.add(capsule(0.06 * Math.sqrt(w), 0.18, SUIT));
    const hand = new THREE.Group(); hand.position.y = -0.27; el.add(hand);
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), GREY); glove.scale.set(0.85, 1.2, 0.7); glove.position.y = -0.04; glove.castShadow = true; hand.add(glove);
    arms.push({ sh, el, hand, s });
    const hp = new THREE.Group(); hp.position.set(s * 0.1 * w, -0.05, 0); pelvis.add(hp);
    hp.add(capsule(0.085 * Math.sqrt(w), 0.3, SUIT));
    const kn = new THREE.Group(); kn.position.y = -0.44; hp.add(kn);
    const kr = new THREE.Mesh(new THREE.TorusGeometry(0.075 * Math.sqrt(w), 0.016, 6, 16), GREY); kr.rotation.x = Math.PI / 2; kn.add(kr);
    kn.add(capsule(0.075 * Math.sqrt(w), 0.3, SUIT));
    const ft = new THREE.Group(); ft.position.y = -0.44; kn.add(ft);
    const boot = new THREE.Mesh(new RoundedBoxGeometry(0.13 * Math.sqrt(w), 0.11, 0.27, 3, 0.04), std(0xc9ccd2, 0.55)); boot.position.set(0, -0.045, 0.04); boot.castShadow = true; ft.add(boot);
    legs.push({ hp, kn, ft, s });
  }
  // q: { lean, twist, roll, pelvisY, head: [pitch, yaw, roll], arms: [[x, y, z, elbow], [..]] (+x side first), legs: [[x, z, knee], [..]] }
  function pose(q) {
    pelvis.position.y = 0.93 + (q.pelvisY || 0);
    pelvis.rotation.set(q.lean || 0, q.twist || 0, q.roll || 0, 'YXZ');
    torso.rotation.set(q.chest || 0, q.chestTwist || 0, 0, 'YXZ');
    const hd = q.head || [0, 0, 0];
    neck.rotation.set(hd[0] * 0.4, hd[1] * 0.4, (hd[2] || 0) * 0.4);
    head.rotation.set(hd[0] * 0.6, hd[1] * 0.6, (hd[2] || 0) * 0.6);
    arms.forEach((A, i) => { const a = (q.arms && q.arms[i]) || [0, 0, 0.1 * A.s, 0.2]; A.sh.rotation.set(a[0], a[1], a[2], 'XZY'); A.el.rotation.set(-(a[3] || 0), 0, 0); });
    legs.forEach((L, i) => { const l = (q.legs && q.legs[i]) || [0, 0, 0]; L.hp.rotation.set(l[0], 0, l[1]); L.kn.rotation.set(l[2], 0, 0); L.ft.rotation.set(-(l[0] + l[2]) * 0.6, 0, 0); });
  }
  return { root, body, pelvis, torso, neck, head, arms, legs, pose, h };
}

// ---------------- helpers for poses ----------------
const mixP = (a, b, k) => {
  if (k <= 0) return a; if (k >= 1) return b;
  const o = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[key], y = b[key];
    if (Array.isArray(x) || Array.isArray(y)) {
      const xa = x || y.map((e) => (Array.isArray(e) ? e.map(() => 0) : 0)), ya = y || xa.map((e) => (Array.isArray(e) ? e.map(() => 0) : 0));
      o[key] = xa.map((e, i) => (Array.isArray(e) ? e.map((f, j) => lerp(f, (ya[i] || [])[j] ?? 0, k)) : lerp(e, ya[i] ?? 0, k)));
    } else o[key] = lerp(x || 0, y || 0, k);
  }
  return o;
};
const STAND = { arms: [[0.05, 0, 0.12, 0.2], [0.05, 0, -0.12, 0.2]], legs: [[0, 0.03, 0], [0, -0.03, 0]] };
const run = (ph, armsUp = 0, amp = 1) => {
  const s = Math.sin(ph), c = Math.cos(ph);
  const up = [[-2.7 + 0.35 * s, 0, 0.35, 0.35 + 0.2 * c], [-2.7 - 0.35 * s, 0, -0.35, 0.35 - 0.2 * c]];
  const sw = [[0.6 * s * amp, 0, 0.15, 1.3], [-0.6 * s * amp, 0, -0.15, 1.3]];
  return {
    lean: 0.15 * amp - armsUp * 0.05, pelvisY: -0.04 + 0.04 * Math.abs(c),
    arms: mixP({ a: sw }, { a: up }, armsUp).a,
    legs: [[-0.7 * s * amp, 0.03, 0.5 + 0.7 * Math.max(0, -s) * amp], [0.7 * s * amp, -0.03, 0.5 + 0.7 * Math.max(0, s) * amp]],
    head: [-0.25 * armsUp, 0, 0],
  };
};
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const ang = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };

// a calm walk (long stride) and the distance walked along a path, for the step phase
const walk = (ph, amp = 1) => {
  const s = Math.sin(ph), c = Math.cos(ph);
  return {
    lean: 0.03, pelvisY: -0.025 + 0.025 * Math.abs(c),
    arms: [[0.32 * s * amp, 0, 0.12, 0.3], [-0.32 * s * amp, 0, -0.12, 0.3]],
    legs: [[-0.52 * s * amp, 0.03, 0.12 + 0.55 * Math.max(0, s) * amp], [0.52 * s * amp, -0.03, 0.12 + 0.55 * Math.max(0, -s) * amp]],
    head: [0.03, 0, 0],
  };
};
function pathDist(P, v) {
  let d = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], len = Math.hypot(b[1] - a[1], b[2] - a[2]);
    if (v >= b[0]) { d += len; continue; }
    if (v > a[0]) d += len * (v - a[0]) / (b[0] - a[0]);
    break;
  }
  return d;
}

// ---------------- the five, and what each one does ----------------
export const FIG = {
  speed: { w: 0.92, h: 1.0, skin: 0x5a3624, mask: 0.262 },
  kreek: { w: 1.0, h: 1.01, skin: 0xf0c7aa, mask: 0.272 },
  joe: { w: 0.95, h: 1.0, skin: 0xeac3a8, mask: 0.275 },
  mateo: { w: 1.3, h: 1.0, belly: 1.2, skin: 0xb27a55, mask: 0.322 },
  caseoh: { w: 1.5, h: 1.08, belly: 1.6, skin: 0xeabd9e, mask: 0.33 },
};
// the Kei's face on a human head (the head's front half only, so his own hair shows behind)
export function addKeiFace(F, keiMat, s = 0.275) {
  const face = new THREE.Mesh(buildKeiHead(40), keiMat);
  face.scale.set(s, s, s * 2.25); face.position.set(0, 0.125, 0.045 * s / 0.275);
  face.visible = false; F.head.add(face);
  const human = F.head.children.filter((c) => c !== face && c.position.z > 0.07);
  return { face, human };
}
// gold that spreads over a figure from the spot a Kei touched: each figure gets its own copies of its materials, patched so
// everything within uGR of uGC turns to the Keis' gold (a hot rim runs ahead of it)
function goldify(F) {
  const U = { uGC: { value: new THREE.Vector3(0, -99, 0) }, uGR: { value: 0 } };
  const cache = new Map();
  F.root.traverse((o) => {
    if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
    let m = cache.get(o.material);
    if (!m) {
      m = o.material.clone();
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uGC = U.uGC; sh.uniforms.uGR = U.uGR;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; uniform vec3 uGC; uniform float uGR;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            float gD = distance(vGW, uGC);
            float gK = (1.0 - smoothstep(uGR - 0.05, uGR, gD)) * step(0.001, uGR);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.42, 0.15), gK);`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.4, gK);')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 1.0, gK);')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            float gE = smoothstep(uGR - 0.16, uGR - 0.03, gD) * (1.0 - smoothstep(uGR - 0.03, uGR + 0.02, gD)) * step(0.001, uGR) * step(uGR, 2.0);
            totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - gK) + vec3(1.0, 0.7, 0.22) * gE * 1.1;`);
      };
      m.customProgramCacheKey = () => 'gold1';
      cache.set(o.material, m);
    }
    o.material = m;
  });
  F.gold = U;
}
// (limp, floating up)
const FLOAT = { lean: -0.06, pelvisY: 0, arms: [[-0.4, 0, 0.62, 0.55], [-0.4, 0, -0.62, 0.55]], legs: [[0.22, 0.07, 0.45], [0.06, -0.07, 0.62]], head: [0.3, 0, 0] };

export function makeCrew(scene, keiMat) {
  const P = {};
  for (const k in FIG) { P[k] = makeFigure(k, FIG[k]); goldify(P[k]); }
  for (const k in P) scene.add(P[k].root);
  const masks = {};
  for (const k of ['speed', 'kreek', 'joe', 'mateo']) masks[k] = addKeiFace(P[k], keiMat, FIG[k].mask);
  // Kreek's handset
  const handset = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.2, 0.06, 2, 0.02), std(0x222428, 0.4));
  handset.position.set(0, -0.1, 0.04); P.kreek.arms[1].hand.add(handset);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), BLACK); cord.position.set(0, -0.35, 0.0); handset.add(cord);
  // CaseOh's arms are drawn by gun.js (from his shoulders to the blaster's grips)
  for (const A of P.caseoh.arms) { A.el.visible = false; A.sh.children[1].visible = false; if (A.sh.children[2]) A.sh.children[2].visible = A.s > 0; }

  const headPos = {}, tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  const place = (F, x, z, yaw, y = 0, pitch = 0) => { F.root.position.set(x, y, z); F.root.rotation.set(pitch, yaw, 0, 'YXZ'); };
  const out = { P, headPos, masks, speedHead: new THREE.Vector3(), kreekHead: new THREE.Vector3(), joeHead: new THREE.Vector3(), mateoHead: new THREE.Vector3(), pos: {} };
  const catchT = {}; for (const c of CREW) catchT[c.id] = c.caught;

  // the catch: freeze, gold spreads from the face, the Kei face comes on, then he floats up (limp) into the swarm
  // returns { q, dy, yawAdd } given the pose he had
  function caught(id, F, v, q) {
    const c = catchT[id];
    const R = v < c ? 0 : keys([[c, 0.03], [c + 0.22, 0.3], [c + 0.75, 2.4]], v);
    F.gold.uGR.value = R;
    const m = masks[id], on = v >= c + 0.17;
    m.face.visible = on; for (const h of m.human) h.visible = !on;
    if (v < c) return { q, dy: 0, yawAdd: 0, dx: 0 };
    // a jolt at the touch, then frozen; then limp and up
    const u = clamp((v - c - RISE) / 1.5);
    const fl = smooth(c + RISE - 0.1, c + RISE + 0.5, v);
    const jolt = Math.exp(-(v - c) * 9) * Math.sin((v - c) * 40) * 0.05;
    const q2 = mixP({ ...q, head: [(q.head ? q.head[0] : 0) + jolt, q.head ? q.head[1] : 0, q.head ? q.head[2] || 0 : 0] }, FLOAT, fl);
    return { q: q2, dy: riseOf(id, v), yawAdd: 0.5 * u, dx: driftOf(id, v) };
  }
  const gone = (id, v) => v > catchT[id] + RISE + 1.3;

  out.frame = (v, s) => {
    const cp = camPose(v).p;
    // ---------------- Speed ----------------
    { const F = P.speed;
      let x = SPEED_IN[0][1], z = SPEED_IN[0][2];
      if (v > B.speedIn) { const p = path(SPEED_IN, v); x = p.x; z = p.z; }
      let yaw = yawTo(x, z, cp.x, cp.z);
      const box = { lean: 0.2, pelvisY: -0.12 + 0.03 * Math.sin(v * 9), arms: [[-1.3, 0.3, 0.3, 2.3], [-1.6, -0.3, -0.3, 2.4]], legs: [[-0.45, 0.15, 0.55], [0.3, -0.15, 0.35]], head: [0.1, 0.25 * Math.sin(v * 1.7), 0] };
      let q = box;
      // the punch at the lens (his right hand)
      const pk = smooth(B.punch, B.hit - 0.01, v) * (1 - smooth(B.hit + 0.12, B.hit + 0.4, v));
      if (pk > 0) {
        q = mixP(q, { ...q, lean: 0.08, chestTwist: 0.25, arms: [[-1.2, 0.3, 0.35, 2.2], [-1.66, 0.4, -0.02, 0.0]], head: [0.05, 0.25, 0] }, pk);
        fwd.set(cp.x - x, 0, cp.z - z).normalize(); x += fwd.x * 0.12 * pk; z += fwd.z * 0.12 * pk;
      }
      F.arms[1].hand.scale.setScalar(1 + 0.6 * pk);
      // the ring: he turns and jabs at them; at the end he faces you again
      if (v > B.ring0 && v < 6.75) {
        const k = smooth(B.ring0, B.ring0 + 0.3, v) * (1 - smooth(6.45, 6.75, v));
        yaw += k * 1.0 * Math.sin(v * 3.1);
        const j0 = Math.max(0, Math.sin(v * 15)) ** 2, j1 = Math.max(0, -Math.sin(v * 15)) ** 2;
        q = mixP(q, { ...q, arms: [[-1.3 - 0.35 * j0, 0.3, 0.3, 2.3 - 2.0 * j0], [-1.6 - 0.1 * j1, -0.3, -0.3, 2.4 - 2.2 * j1]] }, k);
      }
      // a flinch at each shot near him? (none: CaseOh isn't shooting yet)
      const C = caught('speed', F, v, q);
      F.pose(C.q); place(F, x + C.dx, z, yaw + C.yawAdd, C.dy);
      F.root.visible = !gone('speed', v);
      F.head.getWorldPosition(tmp); out.speedHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      F.gold.uGC.value.copy(out.speedHead).add(new THREE.Vector3(0, 0.02, 0));
      out.pos.speed = { x, z };
    }
    // ---------------- Kreek ----------------
    { const F = P.kreek;
      const K0 = KREEK_RUN[0];
      let x = K0[1], z = K0[2], yaw = yawTo(x, z, cp.x, cp.z);
      let q = { lean: -0.08, pelvisY: -0.02, arms: [[-2.35, 0.1, 0.55, 2.3], [-2.3, -0.1, -0.55, 2.3]], head: [0.08, 0.2 * Math.sin(v * 2.2), 0], legs: [[0, 0.06, 0.05], [0, -0.06, 0.05]] };
      if (v > K0[0]) {
        const p = path(KREEK_RUN, v); x = p.x; z = p.z;
        if (v < 8.3) { yaw = heading(KREEK_RUN, Math.min(v, 8.25)); q = mixP(q, run(v * 11, 0, 1.15), smooth(K0[0], K0[0] + 0.12, v)); }
        // (he pulls the door shut behind him as he goes in)
        if (v > 8.03 && v < 8.3) q = { ...q, arms: [q.arms[0], [-0.6, 0.4, -0.9, 0.6]] };
        if (v >= 8.3) {
          yaw = ang(heading(KREEK_RUN, 8.25), Math.PI, smooth(8.3, 8.6, v));
          const slap = Math.pow(Math.max(0, Math.sin(v * 2 * Math.PI * 1.6)), 3);
          const win = { lean: 0.1, pelvisY: -0.05, arms: [[-1.5 - 0.22 * slap, -0.1, 0.28, 0.45 - 0.35 * slap], [-2.0 + 0.1 * Math.sin(v * 3), 0.6, -0.9, 2.5]], head: [0.05 + 0.06 * Math.sin(v * 2.3), 0.22 * Math.sin(v * 1.2), 0.12], legs: [[0, 0.05, 0.08], [0, -0.05, 0.08]] };
          q = mixP(run(v * 11, 0, 1.0), win, smooth(8.3, 8.65, v));
          // the glass bursts: he recoils, arms over his face
          q = mixP(q, { lean: -0.25, pelvisY: -0.08, arms: [[-2.4, 0.3, 0.7, 2.4], [-2.3, -0.3, -0.7, 2.3]], head: [-0.15, 0.35, 0], legs: [[0.1, 0.08, 0.2], [-0.2, -0.08, 0.3]] }, smooth(B.burst, B.burst + 0.15, v) * (1 - smooth(B.touch2 - 0.15, B.touch2, v)));
          q = mixP(q, { ...q, lean: -0.05, arms: [[-1.2, 0.3, 0.6, 1.6], [-1.2, -0.3, -0.6, 1.6]], head: [-0.05, 0, 0] }, smooth(B.touch2 - 0.15, B.touch2, v));
        }
      }
      const C = caught('kreek', F, v, q);
      F.pose(C.q); place(F, x, z, yaw + C.yawAdd, C.dy);
      F.root.visible = !gone('kreek', v);
      handset.visible = v < B.burst;
      F.head.getWorldPosition(tmp); out.kreekHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      F.gold.uGC.value.copy(out.kreekHead).add(new THREE.Vector3(0, 0.02, 0));
      out.pos.kreek = { x, z };
    }
    // ---------------- Joe ----------------
    { const F = P.joe;
      let x = JOE0.x, z = JOE0.z, yaw = Math.PI;
      // crouched in the locker, eyes at the slot, very still; his head tilts with yours
      const roll = camPose(v).roll;
      let q = { lean: 0.02, pelvisY: -0.1, arms: [[-0.9, 0.2, 0.25, 2.1], [-0.9, -0.2, -0.25, 2.1]], legs: [[-0.15, 0.06, 0.25], [-0.15, -0.06, 0.25]], head: [0.0, 0.06 * Math.sin(v * 0.8), -roll * 1.4] };
      // the door swings open: he flinches back, hands up
      q = mixP(q, { lean: -0.12, pelvisY: -0.12, arms: [[-2.0, 0.3, 0.55, 2.2], [-2.0, -0.3, -0.55, 2.2]], legs: q.legs, head: [-0.1, 0, 0] }, smooth(B.door + 0.05, B.door + 0.3, v));
      const C = caught('joe', F, v, q);
      // (out of the locker before he goes up)
      z -= 0.4 * smooth(B.touch3 + RISE - 0.1, B.touch3 + RISE + 0.5, v);
      F.pose(C.q); place(F, x + C.dx, z, yaw + C.yawAdd, C.dy);
      F.root.visible = !gone('joe', v);
      F.head.getWorldPosition(tmp); out.joeHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      F.gold.uGC.value.copy(out.joeHead).add(new THREE.Vector3(0, 0.0, -0.1));
      out.pos.joe = { x, z };
    }
    // ---------------- Mateo ----------------
    { const F = P.mateo;
      let x = mateoX(v), z = mateoZ(v), yaw = 0.05 * Math.sin(v * 2);
      let q = run(v * 9.4, v < 3.3 ? 0.9 : 0.6, 1);
      // the knee slide under you: down onto his knees, leaning back, arms up, sliding on; then he scrambles up and sprints
      const KN = { lean: -0.32, pelvisY: -0.47, head: [-0.35, 0.15 * Math.sin(v * 9), 0], arms: [[-2.75 + 0.15 * Math.sin(v * 11), 0, 0.55, 0.4], [-2.75 - 0.15 * Math.sin(v * 11), 0, -0.55, 0.4]], legs: [[-1.45, 0.16, 2.45], [-1.4, -0.16, 2.45]] };
      const sl = smooth(B.slide, B.slide + 0.22, v) * (1 - smooth(B.getUp - 0.05, B.whipEnd, v));
      q = mixP(q, KN, sl);
      const UP = { lean: 0.6, pelvisY: -0.3, head: [0.1, 0, 0], arms: [[-0.5, 0, 0.5, 1.2], [0.3, 0, -0.5, 1.2]], legs: [[-1.3, 0.1, 1.6], [-0.2, -0.1, 0.9]] };
      q = mixP(q, UP, smooth(B.getUp - 0.08, B.getUp + 0.08, v) * (1 - smooth(B.whipEnd - 0.05, B.whipEnd + 0.15, v)));
      // on the run: one look back over his shoulder at you
      { const k = smooth(B.lookBack, B.lookBack + 0.25, v) * (1 - smooth(B.lookBack + 0.85, B.lookBack + 1.1, v));
        if (k > 0) q = { ...q, chestTwist: 0.55 * k, head: [0.05, 1.9 * k, 0] }; }
      // he skids on the first coins (feet go out, arms windmill) and keeps going
      { const k = smooth(B.skid, B.skid + 0.12, v) * (1 - smooth(B.skid + 0.45, B.skid + 0.7, v));
        if (k > 0) q = mixP(q, { lean: -0.35, pelvisY: -0.12, head: [-0.2, 0.3, 0], arms: [[-2.4 + 0.9 * Math.sin(v * 22), 0, 1.2, 0.3], [-2.4 - 0.9 * Math.sin(v * 22), 0, -1.2, 0.3]], legs: [[-0.9, 0.25, 0.15], [0.35, -0.2, 0.3]] }, k); }
      if (v >= B.stumble) {
        // the slip: his feet shoot forward on the coins, he goes down onto his knees, then turns round on them to face you, arms up
        const k = smooth(B.stumble, B.stumble + 0.25, v);
        const slip = { lean: -0.5, pelvisY: -0.2, head: [-0.4, 0, 0], arms: [[-2.6 + 0.6 * Math.sin(v * 20), 0, 1.1, 0.3], [-2.6 - 0.6 * Math.sin(v * 20), 0, -1.1, 0.3]], legs: [[-1.2, 0.2, 0.1], [-0.4, -0.2, 0.2]] };
        const knees = { lean: 0.1 + 0.05 * Math.sin(v * 3), pelvisY: -0.47, head: [-0.2, 0.2 * Math.sin(v * 2.4), 0],
          arms: [[-2.3 + 0.2 * Math.sin(v * 7), 0, 0.7, 1.3], [-2.3 - 0.2 * Math.sin(v * 7), 0, -0.7, 1.3]], legs: [[-1.4, 0.15, 2.4], [-1.4, -0.15, 2.4]] };
        q = mixP(mixP(q, slip, k), knees, smooth(B.stumble + 0.3, B.stumble + 0.65, v));
        yaw = ang(0, Math.PI + 0.15, smooth(B.stumble + 0.5, 35.4, v));
        z += 0.35 * smooth(B.stumble, B.stumble + 0.5, v);       // (he slides on a little)
      }
      const C = caught('mateo', F, v, q);
      F.pose(C.q); place(F, x + C.dx, z, yaw + C.yawAdd, C.dy);
      F.root.visible = !gone('mateo', v);
      F.head.getWorldPosition(tmp); out.mateoHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      F.gold.uGC.value.copy(out.mateoHead).add(new THREE.Vector3(0, 0.0, -0.08));
      out.pos.mateo = { x, z };
    }
    // ---------------- CaseOh: in the pod's hatch, the blaster in his hands (gun.js) ----------------
    { const F = P.caseoh;
      const fear = keys([[B.click + 0.05, 0], [B.click + 0.2, 0.55], [B.belt, 0.7], [B.catchCell, 0.85], [B.slap, 1.0]], v) * (1 - smooth(T_SHOT - 0.1, T_SHOT, v) * 0.3);
      // (between the reload steps he looks up at you; during them, down at his hands)
      const down = v > B.eject - 0.1 && v < B.lights[0] ? Math.max(smooth(B.eject - 0.1, B.eject + 0.05, v) * (1 - smooth(B.eject + 0.3, B.eject + 0.45, v)),
        smooth(B.belt + 0.05, B.belt + 0.2, v) * (1 - smooth(B.pull + 0.35, B.pull + 0.45, v)), smooth(B.drop, B.drop + 0.1, v) * (1 - smooth(B.catchCell + 0.05, B.catchCell + 0.2, v)),
        smooth(B.slap - 0.2, B.slap - 0.1, v) * (1 - smooth(B.slap + 0.1, B.slap + 0.25, v))) : 0;
      const q = { lean: 0.04 - 0.08 * fear, pelvisY: -0.02, legs: [[-0.12, 0.12, 0.1], [0.1, -0.12, 0.05]],
        head: [lerp(-0.05, 0.6, down) + 0.08 * fear * Math.sin(v * 31), 0.08 * Math.sin(v * 0.7) + 0.1 * fear * Math.sin(v * 23), 0] };
      F.pose(q); place(F, CASEOH0.x, CASEOH0.z, Math.PI);
      const wide = fear * (1 - down * 0.6);
      for (const o of F.head.children) {
        if (o.userData.eye) o.scale.set(1.25 * (1 + 0.6 * wide), 0.8 * (1 + 1.7 * wide), 0.6 + 0.2 * wide);
        if (o.userData.pupil) { o.scale.set(1 - 0.3 * wide, 1 - 0.3 * wide, 0.5); o.position.z = 0.12 + 0.016 * 0.45 + 0.004 * wide; }
        if (o.userData.brow) { o.position.y = 0.15 + 0.032 + 0.034 * wide; o.rotation.z = o.userData.brow * (-0.12 + 0.35 * wide); }
      }
      F.root.visible = true;
    }
    for (const k in P) { const F = P[k]; F.head.getWorldPosition(tmp); headPos[k] = tmp.clone().add(new THREE.Vector3(0, 0.42, 0)); }
  };
  return out;
}
