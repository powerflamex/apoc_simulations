// The crew: five figures in white NASA-style suits (round blue NASA patch on the chest, a flag on the shoulder, helmet
// ring at the neck, backpack), helmets off. Heads are modelled (no photos): each built from simple shapes to the person's
// well-known look. Each figure: root (x, z, yaw; forward = (sin yaw, cos yaw)) -> pelvis -> torso -> neck -> head, shoulders ->
// elbows; pelvis -> hips -> knees. pose(q) sets the joints; frame(v) plays each one's beats from the timeline.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth, clamp, lerp, wobble, keys } from './util.js';
import { B, CAM0, LOCKERS, BULK, HATCH, SHOTS, CREW } from './timeline.js';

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
    const e = new THREE.Mesh(new THREE.SphereGeometry(er, 12, 8), EYEW); e.position.set(s * ex, ey, ez); e.scale.set(1.25, 0.8, 0.6); g.add(e);
    const p = new THREE.Mesh(new THREE.SphereGeometry(er * 0.55, 10, 6), PUPIL); p.position.set(s * ex, ey - 0.001, ez + er * 0.45); p.scale.set(1, 1, 0.5); g.add(p);
    if (lid) { const l = new THREE.Mesh(new THREE.SphereGeometry(er * 1.12, 12, 6, 0, 6.283, 0, 1.4), std(skin, 0.6)); l.position.set(s * ex, ey + 0.002, ez - 0.002); l.scale.set(1.3, 0.9 * lid, 0.75); g.add(l); }
    const b = new THREE.Mesh(new RoundedBoxGeometry(bw, 0.011, 0.014, 2, 0.004), std(brow, 0.8)); b.position.set(s * ex, ey + 0.032, ez + 0.006); b.rotation.z = s * -0.12; g.add(b);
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
    eyesAndBrows(g, { ey: 0.14, ex: 0.046, ez: 0.115, er: 0.015, brow: 0x3a2618, lid: 0.55, skin });
    earsNose(g, skin, { hw: 0.132, ny: 0.098, nz: 0.13, nw: 1.25, nl: 1.0 });
    mouth(g, { my: 0.05, mz: 0.122, w: 0.055, smile: 0.25, lip: 0x7a4a38 });
  } else if (id === 'joe') {
    // short blond crop, clean-shaven (a light shadow of stubble on the jaw), square jaw, no glasses
    const skin = 0xeac3a8;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 24), std(skin, 0.5)); h.position.copy(C); h.scale.set(0.97, 1.12, 1.0); g.add(h);
    const jw = new THREE.Mesh(new RoundedBoxGeometry(0.155, 0.075, 0.14, 4, 0.035), std(skin, 0.5)); jw.position.set(0, 0.055, 0.03); g.add(jw);
    const stub = new THREE.Mesh(new RoundedBoxGeometry(0.159, 0.05, 0.142, 4, 0.024), std(0xd6b296, 0.8)); stub.position.set(0, 0.045, 0.031); g.add(stub);
    eyesAndBrows(g, { ey: 0.14, ex: 0.04, ez: 0.1, er: 0.015, brow: 0x8a6a44, bw: 0.048, lid: 0.45, skin });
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

// ---------------- the five, and what each one does ----------------
export const FIG = {
  mateo: { w: 1.3, h: 1.0, belly: 1.2, skin: 0xb27a55 },
  joe: { w: 0.95, h: 1.0, skin: 0xeac3a8 },
  kreek: { w: 1.0, h: 1.01, skin: 0xf0c7aa },
  speed: { w: 0.92, h: 1.0, skin: 0x5a3624 },
  caseoh: { w: 1.5, h: 1.08, belly: 1.6, skin: 0xeabd9e },
};
export function makeCrew(scene) {
  const P = {};
  for (const k in FIG) P[k] = makeFigure(k, FIG[k]);
  for (const k in P) scene.add(P[k].root);
  // the handset (Kreek), the blaster (CaseOh)
  const handset = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.2, 0.06, 2, 0.02), std(0x222428, 0.4));
  handset.position.set(0, -0.1, 0.04); P.kreek.arms[1].hand.add(handset);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), BLACK); cord.position.set(0, -0.35, 0.0); handset.add(cord);
  const blaster = new THREE.Group();
  { const bm = std(0x2c3038, 0.35, { metalness: 0.7 }), om = std(0xff7a18, 0.4, { emissive: new THREE.Color(0xff5a00), emissiveIntensity: 0.4 });
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.2, 0.7, 3, 0.04), bm); body.position.z = 0.2; blaster.add(body);
    const brl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.5, 16), bm); brl.rotation.x = Math.PI / 2; brl.position.set(0, 0.03, 0.75); blaster.add(brl);
    for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 16), om); r.position.set(0, 0.03, 0.55 + i * 0.1); blaster.add(r); }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 14), om); tank.rotation.x = Math.PI / 2; tank.position.set(0, 0.14, 0.15); blaster.add(tank);
    const grip = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.2, 0.09, 2, 0.02), bm); grip.position.set(0, -0.16, 0.0); grip.rotation.x = 0.3; blaster.add(grip);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending }));
    muzzle.position.set(0, 0.03, 1.08); blaster.add(muzzle); blaster.userData.muzzle = muzzle;
    blaster.traverse((o) => { if (o.isMesh) o.castShadow = true; }); }
  scene.add(blaster);
  // helmets (left spinning where someone was taken)
  const helmets = {};
  for (const k in P) {
    const hg = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 16), std(0xf2f3f5, 0.35)); hg.add(shell);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.172, 24, 16, -0.9, 1.8, 0.7, 1.2), new THREE.MeshStandardMaterial({ color: 0xd9a640, metalness: 1, roughness: 0.15 })); hg.add(visor);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 24), RINGM); rim.rotation.x = Math.PI / 2; rim.position.y = -0.12; hg.add(rim);
    hg.visible = false; hg.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(hg); helmets[k] = hg;
  }
  const cam = new THREE.Vector3(CAM0.x, CAM0.y, CAM0.z);
  const camYaw = (x, z) => yawTo(x, z, CAM0.x, CAM0.z);
  const headPos = {}, tmp = new THREE.Vector3();
  const place = (F, x, z, yaw, y = 0, pitch = 0) => { F.root.position.set(x, y, z); F.root.rotation.set(pitch, yaw, 0, 'YXZ'); };

  const out = { P, helmets, blaster, headPos, mateo: new THREE.Vector3(), speed: new THREE.Vector3(), kreek: new THREE.Vector3(), joeHead: new THREE.Vector3(), mateoHead: new THREE.Vector3(), speedHead: new THREE.Vector3(), kreekHead: new THREE.Vector3(), muzzle: new THREE.Vector3(), shotK: 0 };

  function spinHelmet(k, v, t0, x, z) {
    const H = helmets[k];
    H.visible = v >= t0;
    if (!H.visible) return;
    const u = v - t0;
    H.position.set(x, 0.17 + 0.05 * Math.exp(-u * 3) * Math.abs(Math.sin(u * 14)), z);
    H.rotation.set(Math.PI / 2 * 0.9 + 0.12 * Math.sin(u * 9) * Math.exp(-u * 0.5), 2 + 14 * (1 - Math.exp(-u * 0.55)), 0.15 * Math.sin(u * 7));
  }

  out.frame = (v, s) => {
    // ---- Mateo: runs at you, arms up, from the airlock; trips; on his knees; the swarm closes over him ----
    { const F = P.mateo;
      const z = keys([[0, -58.6], [B.stumble, -46.9], [B.stumble + 0.6, -46.5], [9, -46.5]], v);
      const x = 0.3 + 0.25 * Math.sin(v * 0.9);
      let q = run(v * 9.0, 0.85, 1);
      if (v > B.stumble) {
        const k = sm(B.stumble, B.stumble + 0.5, v);
        const knees = { lean: 0.35 + 0.15 * Math.sin(v * 3), pelvisY: -0.45, head: [-0.5, 0.35 * Math.sin(v * 2.2), 0],
          arms: [[-1.9 + 0.3 * Math.sin(v * 7), 0, 0.5, 0.6], [-1.9 - 0.3 * Math.sin(v * 7), 0, -0.5, 0.6]], legs: [[-1.4, 0.15, 2.4], [-1.4, -0.15, 2.4]] };
        const trip = { lean: 0.9, pelvisY: -0.4, head: [-0.2, 0, 0], arms: [[-1.4, 0, 0.3, 0.3], [-1.4, 0, -0.3, 0.3]], legs: [[-1.2, 0.1, 2.0], [-0.6, -0.1, 1.2]] };
        q = mixP(mixP(q, trip, k), knees, sm(B.stumble + 0.5, B.stumble + 1.1, v));
      }
      F.pose(q);
      place(F, x, z, 0 + (v > 6.8 ? 0.4 * sm(6.8, 7.3, v) : 0));
      F.root.visible = v < B.mateoGone;
      out.mateo.set(x, 0, z); out.mateoHead.set(x, v > B.stumble ? 1.15 : 1.7, z);
      spinHelmet('mateo', v, B.mateoGone + 0.35, x + 0.15, z + 0.3);
    }
    // ---- Joe: by the lockers' far side; spins round; dives behind them; crouched, whispering; the one Kei; folded over ----
    { const F = P.joe;
      const A = { x: 0.9, z: -42.3 }, C = { x: 2.55, z: -39.55 };
      let x = A.x, z = A.z, yaw = camYaw(A.x, A.z), pitch = 0, q = mixP(STAND, { head: [0.1, 0.4 * Math.sin(v * 0.7), 0] }, 1);
      if (v > 2.3) yaw = ang(yaw, Math.PI + 0.2, sm(2.3, 2.75, v));
      q = mixP(q, { arms: [[-0.6, 0, 0.5, 1.2], [-0.6, 0, -0.5, 1.2]], legs: [[-0.2, 0.08, 0.3], [0.15, -0.08, 0.2]], lean: -0.1, pelvisY: -0.05 }, sm(2.4, 2.9, v));
      if (v > B.joeDive) {
        const u = sm(B.joeDive, B.joeDive + 0.7, v);
        x = lerp(A.x, C.x, u); z = lerp(A.z, C.z, u);
        const dive = { lean: 1.1, pelvisY: -0.35, arms: [[-2.6, 0, 0.3, 0.2], [-2.6, 0, -0.3, 0.2]], legs: [[0.6, 0.05, 0.4], [-0.3, -0.05, 1.0]], head: [-0.5, 0, 0] };
        const crouch = { lean: 0.25, pelvisY: -0.5, arms: [[-1.3, 0.3, 0.55, 2.2], [-1.3, -0.3, -0.55, 2.2]], legs: [[-1.6, 0.25, 2.5], [-1.6, -0.25, 2.5]], head: [0.15, -0.9, 0] };
        q = mixP(mixP(q, dive, sm(B.joeDive, B.joeDive + 0.35, v)), crouch, sm(B.joeDive + 0.55, B.joeDive + 1.0, v));
        yaw = ang(yaw, yawTo(C.x, C.z, -1.0, 2.0), sm(B.joeDive + 0.4, B.joeDive + 1.0, v));
        // the whisper: peeks left round his hands; then the Kei is there: he turns to it, frozen; "please": hands up a little
        const peek = { head: [0.05, -1.25 + 0.25 * Math.sin(v * 5), 0] };
        q = mixP(q, { ...q, ...peek }, sm(11.7, 12.0, v) * (1 - sm(13.9, 14.3, v)));
        const froze = { head: [0.0, -1.5, 0.12], arms: [[-1.5, 0.2, 0.7, 2.4], [-1.5, -0.2, -0.7, 2.4]] };
        q = mixP(q, { ...q, ...froze }, sm(14.0, 14.5, v));
        const please = { arms: [[-1.7, 0.4, 0.4, 1.4], [-1.7, -0.4, -0.4, 1.4]], head: [-0.1, -1.4, 0.1] };
        q = mixP(q, { ...q, ...please }, sm(15.0, 15.4, v));
        const cower = { lean: 0.6, arms: [[-2.6, 0.3, 0.9, 2.3], [-2.6, -0.3, -0.9, 2.3]], head: [0.6, 0, 0], pelvisY: -0.55 };
        q = mixP(q, { ...q, ...cower }, sm(16.3, 16.8, v));
      }
      F.pose(q); place(F, x, z, yaw, 0, pitch);
      F.root.visible = v < CREW[1].gone;
      F.head.getWorldPosition(tmp); out.joeHead.copy(tmp).add(new THREE.Vector3(0, 0.12, 0));
      spinHelmet('joe', v, CREW[1].gone + 0.2, C.x - 0.4, C.z + 0.4);
    }
    // ---- Kreek: at the radio under the window; spins round; handset up, "hello?", not seeing the faces behind him ----
    { const F = P.kreek;
      const x = -2.45, z = -26.45;
      let yaw = Math.PI - 0.3, q = mixP(STAND, { arms: [[-0.9, 0, 0.3, 1.4], [-0.9, 0, -0.3, 1.4]], lean: 0.1 }, 1);
      if (v > 2.4) { yaw = ang(yaw, Math.PI + 0.75, sm(2.4, 2.8, v)); q = mixP(q, { arms: [[-0.4, 0, 0.4, 0.8], [-0.4, 0, -0.4, 0.8]], lean: -0.05 }, sm(2.4, 2.8, v)); }
      if (v > 17.6) {
        yaw = ang(yaw, 0.55, sm(17.6, 18.2, v));
        const phone = { arms: [[-0.2, 0, 0.25, 0.4], [-2.0 + 0.1 * Math.sin(v * 3), 0.6, -0.9, 2.5]], head: [0.05 + 0.08 * Math.sin(v * 2.3), -0.5, 0.3], lean: 0.02 };
        q = mixP(q, phone, sm(17.6, 18.3, v));
        // he turns to look up at the window: the faces
        q = mixP(q, { ...q, ...{ head: [-0.6, -1.5, 0], lean: -0.2, arms: [[-0.5, 0, 0.7, 0.6], [-1.2, 0.3, -0.8, 2.3]] } }, sm(22.55, 22.9, v));
        yaw = ang(yaw, 0.95, sm(22.6, 23.2, v));
      }
      const back = sm(22.9, 23.5, v);
      F.pose(q); place(F, x + 0.25 * back, z + 0.7 * back, yaw);
      F.root.visible = v < CREW[2].gone;
      F.head.getWorldPosition(tmp); out.kreekHead.copy(tmp).add(new THREE.Vector3(0, 0.12, 0));
      out.kreek.set(x + 0.25 * back, 0, z + 0.7 * back);
      spinHelmet('kreek', v, CREW[2].gone + 0.4, x + 0.6, z + 0.9);
    }
    // ---- Speed: 10 m out; spins round; "what was that?"; squares up; the backflip; the ring; backs toward you ----
    { const F = P.speed;
      const x0 = 1.6, z0 = -10.5;
      let x = x0, z = z0, yaw = camYaw(x0, z0), y = 0, pitch = 0;
      let q = mixP(STAND, { pelvisY: 0.02 * Math.abs(Math.sin(v * 5)), arms: [[-0.3 + 0.3 * Math.sin(v * 5), 0, 0.3, 1.0], [-0.3 - 0.3 * Math.sin(v * 5), 0, -0.3, 1.0]], head: [0, 0.3 * Math.sin(v * 1.5), 0] }, 1);
      if (v > 2.3) { yaw = ang(yaw, Math.PI, sm(2.3, 2.7, v)); q = mixP(q, { lean: 0.15, pelvisY: -0.08, arms: [[-0.8, 0, 0.5, 1.6], [-0.8, 0, -0.5, 1.6]], legs: [[-0.3, 0.12, 0.4], [0.2, -0.12, 0.3]] }, sm(2.3, 2.7, v)); }
      if (v > B.speedTurn) {
        yaw = ang(yaw, camYaw(x0, z0) + 0.5, sm(B.speedTurn, B.speedTurn + 0.35, v));
        const what = { lean: -0.05, arms: [[-0.6, 0.5, 1.1, 1.0], [-0.6, -0.5, -1.1, 1.0]], head: [-0.15, -0.6, 0.2], legs: [[0, 0.1, 0], [0, -0.1, 0]] };
        q = mixP(q, what, sm(B.speedTurn, B.speedTurn + 0.35, v));
        const box = { lean: 0.2, pelvisY: -0.12 + 0.03 * Math.sin(v * 9), arms: [[-1.3, 0.3, 0.3, 2.3], [-1.6, -0.3, -0.3, 2.4]], legs: [[-0.45, 0.15, 0.55], [0.3, -0.15, 0.35]], head: [0.1, 0, 0] };
        yaw = ang(yaw, Math.PI, sm(27.2, 27.7, v));
        q = mixP(q, box, sm(27.2, 27.8, v));
        // the backflip over the charger: up, round backward, down
        if (v > B.flip && v < B.flip + 0.85) {
          const u = (v - B.flip) / 0.85;
          y = 1.25 * Math.sin(Math.PI * u);
          pitch = 2 * Math.PI * sm(0.05, 0.92, u);
          q = mixP(q, { lean: 0, pelvisY: 0, arms: [[-2.6, 0, 0.5, 0.4], [-2.6, 0, -0.5, 0.4]], legs: [[-2.0, 0.1, 2.3], [-2.0, -0.1, 2.3]], head: [0.3, 0, 0] }, Math.sin(Math.PI * u) * 1.2);
        }
        // the ring: he backs toward you, turning to keep the nearest in front of him
        if (v > B.ring) {
          const u = sm(B.ring, B.close, v);
          z = lerp(z0, -8.2, u); x = lerp(x0, 1.2, u);
          yaw = ang(yaw, Math.PI + 0.9 * Math.sin((v - B.ring) * 1.4), sm(B.ring, B.ring + 0.6, v));
          const scared = { lean: -0.1, pelvisY: -0.08, arms: [[-1.8, 0.6, 0.7, 1.9], [-1.8, -0.6, -0.7, 1.9]], legs: [[0.25 * Math.sin(v * 6), 0.12, 0.3], [-0.25 * Math.sin(v * 6), -0.12, 0.3]], head: [0.05, 0.5 * Math.sin(v * 2.1), 0] };
          q = mixP(q, scared, sm(B.ring, B.ring + 0.5, v));
          const cover = { lean: 0.5, pelvisY: -0.4, arms: [[-2.8, 0.2, 0.9, 2.4], [-2.8, -0.2, -0.9, 2.4]], head: [0.6, 0, 0], legs: [[-1.0, 0.2, 1.6], [-1.0, -0.2, 1.6]] };
          q = mixP(q, cover, sm(33.85, 34.3, v));
        }
      }
      F.pose(q); place(F, x, z, yaw, y, -pitch);
      F.root.visible = v < CREW[3].gone;
      out.speed.set(x, 0, z); out.speedHead.set(x, 1.6, z);
      spinHelmet('speed', v, CREW[3].gone + 0.25, x - 0.4, z + 0.5);
    }
    // ---- CaseOh: beside you; turns to look; grabs the blaster; fires; reloads; steps into the pod; the sorry wave ----
    { const F = P.caseoh;
      const x0 = -2.1, z0 = -3.65;
      let x = x0, z = z0, yaw = camYaw(x0, z0) - 0.3;
      let q = mixP(STAND, { head: [0.05, 0.2 * Math.sin(v * 0.6), 0] }, 1);
      yaw = ang(yaw, Math.PI - 0.15, sm(1.4, 2.1, v));
      q = mixP(q, { arms: [[-0.25, 0, 0.35, 0.6], [-0.25, 0, -0.35, 0.6]], head: [0.1, 0, 0] }, sm(1.4, 2.1, v));
      if (v > 9.0 && v < 10.5) q = mixP(q, { head: [-0.1, 0.4, 0], lean: -0.08 }, sm(9.0, 9.3, v) * (1 - sm(10.0, 10.5, v)));
      // to the locker on his left (36.0), then the gun up
      let gunK = 0, aimYaw = Math.PI - 0.1;
      if (v > 35.75) {
        yaw = ang(yaw, -Math.PI / 2 - 0.25, sm(35.75, 36.1, v) * (1 - sm(36.45, 36.8, v)));
        q = mixP(q, { arms: [[-1.3, 0, 0.2, 0.4], [-1.3, 0, -0.2, 0.4]], lean: 0.1 }, sm(35.8, 36.1, v));
        gunK = sm(36.25, 36.6, v);
        // aim at the Kei that is about to be shot (or the middle of the front)
        let ai = 0; while (ai < SHOTS.length - 1 && SHOTS[ai] + 0.08 < v) ai++;
        aimYaw = Math.PI + 0.25 * Math.sin(ai * 2.3) - 0.1;
        yaw = ang(yaw, aimYaw, gunK * sm(36.45, 36.85, v));
        const aim = { lean: -0.05, arms: [[-1.45, 0.2, 0.25, 0.5], [-1.35, -0.6, -0.1, 1.2]], head: [0.1, 0.0, 0], legs: [[-0.25, 0.12, 0.2], [0.25, -0.12, 0.1]] };
        q = mixP(q, aim, gunK);
        // the recoil on every shot
        let kick = 0; for (const t of SHOTS) if (v > t && v < t + 0.18) kick = Math.max(kick, Math.exp(-(v - t) * 18));
        out.shotK = kick;
        q.lean = (q.lean || 0) - 0.08 * kick;
        // reload: the gun down, a slap
        q = mixP(q, { ...q, ...{ arms: [[-0.7, 0.2, 0.25, 1.2], [-0.9, -0.5, -0.1, 1.7 + 0.4 * Math.sin(v * 18)]], head: [0.5, 0, 0] } }, sm(B.reload, B.reload + 0.2, v) * (1 - sm(44.05, 44.2, v)));
      }
      // into the pod: he turns and runs for the hatch (you see him go in), then turns to face you through the porthole and waves
      let wave = 0;
      if (v > 44.1) {
        const u = sm(44.25, 44.95, v), px = HATCH.x - 0.62, pz = HATCH.z - 0.42;
        x = lerp(x0, px, u); z = lerp(z0, pz, u);
        yaw = ang(yaw, yawTo(x0, z0, px, pz), sm(44.1, 44.3, v));
        yaw = ang(yaw, camYaw(px, pz), sm(44.9, 45.25, v));
        q = mixP(q, run((v - 44.1) * 14, 0, 0.9), sm(44.15, 44.3, v) * (1 - sm(44.9, 45.15, v)));
        wave = sm(45.4, 45.6, v);
        q = mixP(q, { arms: [[-0.2, 0, 0.3, 0.5], [-0.3, -0.2, -2.4 + 0.35 * Math.sin(v * 14), 1.0]], head: [0.2, 0, 0.35] }, wave);
      }
      F.pose(q); place(F, x, z, yaw);
      F.root.visible = v < B.launch + 0.05;
      // the blaster in his right (-x) hand
      const bh = F.arms[1].hand;
      bh.updateWorldMatrix(true, false);
      blaster.visible = gunK > 0.02 && v < 45.0;
      if (blaster.visible) {
        bh.getWorldPosition(tmp);
        blaster.position.copy(tmp).add(new THREE.Vector3(0, -0.02, 0));
        blaster.rotation.set(-0.08 * out.shotK, yaw, 0, 'YXZ');
        if (v > B.reload) blaster.rotation.x = 0.5 * sm(B.reload, B.reload + 0.2, v);
        const mz = blaster.userData.muzzle; mz.material.opacity = 0.9 * out.shotK; mz.scale.setScalar(0.6 + out.shotK);
        out.muzzle.set(0, 0.03, 1.08); blaster.localToWorld(out.muzzle);
      } else blaster.userData.muzzle.material.opacity = 0;
    }
    // the name-tag anchors
    for (const k in P) { const F = P[k]; F.head.getWorldPosition(tmp); headPos[k] = tmp.clone().add(new THREE.Vector3(0, 0.42, 0)); }
  };
  return out;
}
