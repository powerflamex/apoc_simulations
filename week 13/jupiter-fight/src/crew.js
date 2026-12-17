// The crew: five figures in white NASA-style suits (round blue NASA patch on the chest, a flag on the shoulder, helmet
// ring at the neck, backpack), helmets off. Heads are modelled (no photos): each built from simple shapes to the person's
// well-known look. Each figure: root (x, z, yaw; forward = (sin yaw, cos yaw)) -> pelvis -> torso -> neck -> head, shoulders ->
// elbows; pelvis -> hips -> knees. pose(q) sets the joints; frame(v) plays each one's beats from the timeline (BEATS.md):
// each holds a blaster in the right hand once armed, aims at the Kei its next shot hits (plan.js), and recoils when it fires.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth, clamp, lerp, wobble, keys } from './util.js';
import { B, CAM0, SPEED0, SHOTS, crewXZ, path, heading, pathDist, frontZ, faceZ, SPEED_P, KREEK_P, JOE_P, CASE_P } from './timeline.js';
import { plan } from './plan.js';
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
// ---------------- the five, and what each one does ----------------
export const FIG = {
  speed: { w: 0.92, h: 1.0, skin: 0x5a3624 },
  kreek: { w: 1.0, h: 1.01, skin: 0xf0c7aa },
  joe: { w: 0.95, h: 1.0, skin: 0xeac3a8 },
  mateo: { w: 1.3, h: 1.0, belly: 1.2, skin: 0xb27a55 },
  caseoh: { w: 1.5, h: 1.08, belly: 1.6, skin: 0xeabd9e },
};
// Joe's gold face (the Kei's) on his own head, for the end
export function addKeiFace(F, keiMat) {
  const face = new THREE.Mesh(buildKeiHead(40), keiMat);
  face.scale.set(0.275, 0.275, 0.62); face.position.set(0, 0.125, 0.045);
  face.visible = false; F.head.add(face);
  const human = F.head.children.filter((c) => c !== face).slice(0, -2);     // (all but the blond crop)
  return { face, human };
}


// ---------------- holding the blaster (in the right hand; its barrel along the forearm) ----------------
// pitch: how far the barrel points up from level; side: aim a little across (+ to his left)
const hold = (pitch = 0, side = 0) => ({ arms: [[-1.2 - 0.5 * pitch, 0.1, -0.5 - 0.3 * side, 0.6 + 0.2 * pitch], [-1.0 - 0.15 * pitch, 0, 0.14 + 0.3 * side, 0.57 + 0.85 * pitch]] });
const aimQ = (pitch, side = 0) => ({ ...hold(pitch, side), lean: 0.06, pelvisY: -0.04, legs: [[-0.18, 0.12, 0.22], [0.12, -0.12, 0.12]], head: [-0.35 * pitch, 0, 0] });
// a walk (legs only), the arms holding the gun; reverse = walking backward
const walkAim = (ph, pitch, amp = 1) => { const w = walk(ph, amp); return { ...w, ...hold(pitch), head: [-0.35 * pitch, 0, 0], lean: 0.05 }; };
const runGun = (ph, amp = 1.1) => { const r0 = run(ph, 0, amp); return { ...r0, arms: [r0.arms[0], [-0.75, 0, 0.25, 1.35]] }; };
const cheerQ = (v, id) => {
  const b = Math.abs(Math.sin(v * 7.2 + id.length));
  return { pelvisY: -0.04 + 0.07 * b, lean: -0.08, head: [-0.3, 0.12 * Math.sin(v * 3 + id.length), 0],
    arms: [[-2.75 - 0.3 * Math.sin(v * 9 + id.length), 0, 0.55, 0.7 + 0.4 * Math.sin(v * 9 + id.length)], [-2.95, 0, -0.25, 0.25]], legs: [[-0.15, 0.12, 0.3 - 0.2 * b], [-0.15, -0.12, 0.3 - 0.2 * b]] };
};
const reloadQ = (u) => {
  // the gun tipped up, the empty cell out, a new one slapped in (u: 0..1 over the reload)
  const slap = Math.exp(-Math.pow((u - 0.62) / 0.06, 2));
  return { lean: 0.02, pelvisY: -0.05, head: [0.25, 0, 0], arms: [[-1.5 + 0.35 * Math.sin(u * 9), 0.2, -0.55, 1.5 - 0.6 * slap], [-1.15, 0, 0.2, 1.75]], legs: [[-0.12, 0.12, 0.15], [0.1, -0.12, 0.1]] };
};
const boxQ = (v) => ({ lean: 0.2, pelvisY: -0.12 + 0.03 * Math.sin(v * 9), arms: [[-1.3, 0.3, 0.3, 2.3], [-1.6, -0.3, -0.3, 2.4]], legs: [[-0.45, 0.15, 0.55], [0.3, -0.15, 0.35]], head: [0.1, -0.25 * Math.sin(v * 1.7), 0] });
// a punch with the left (side 0) or right (1) hand; up = an uppercut. u: -1..0 wind, 0 contact, 0..1 back
function punchQ(v, u, side, up = false) {
  const q = boxQ(v);
  const k = u < 0 ? smooth(-1, 0, u) : 1 - smooth(0.05, 1, u);
  const arms = q.arms.map((a) => a.slice());
  arms[side] = up ? [lerp(a0(arms[side]), -2.35, k), 0, side ? -0.15 : 0.15, lerp(arms[side][3], 1.25, k)] : [lerp(a0(arms[side]), -1.52, k), 0, side ? 0.06 : -0.06, lerp(arms[side][3], 0.08, k)];
  return { ...q, arms, chestTwist: (side ? 0.35 : -0.35) * k, lean: q.lean + 0.15 * k, pelvisY: up ? q.pelvisY - 0.1 * (1 - k) + 0.08 * k : q.pelvisY };
}
const a0 = (a) => a[0];

export function makeCrew(scene, makeBlaster) {
  const P = {};
  for (const k in FIG) P[k] = makeFigure(k, FIG[k]);
  for (const k in P) scene.add(P[k].root);
  // each one's blaster, in the right hand (the barrel along the forearm, the sight up)
  const GUN = {};
  for (const k in P) {
    const g = makeBlaster(); g.scale.setScalar(0.66); g.rotation.x = Math.PI / 2; g.position.set(0, -0.06, 0.106);
    P[k].arms[1].hand.add(g); GUN[k] = g;
  }
  // Kreek's radio handset (right hand) until he picks up his blaster
  const handset = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.2, 0.06, 2, 0.02), std(0x222428, 0.4));
  handset.position.set(0, -0.1, 0.04); P.kreek.arms[1].hand.add(handset);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), BLACK); cord.position.set(0, -0.35, 0.0); handset.add(cord);

  const headPos = {}, tmp = new THREE.Vector3();
  const out = { P, GUN, headPos, speedHead: new THREE.Vector3(), muzzle: {}, hand: {}, gunVis: {}, pos: {} };
  for (const k in P) { out.muzzle[k] = new THREE.Vector3(); out.hand[k] = new THREE.Vector3(); }
  const place = (F, x, z, yaw, y = 0, pitch = 0) => { F.root.position.set(x, y, z); F.root.rotation.set(pitch, yaw, 0, 'YXZ'); };
  const MZ = new THREE.Vector3(0, 0.03, 1.08);

  // what each one is aiming at (a world point) at v: their current shot's Kei, else a hold point
  const mine = {}; for (const S of SHOTS) (mine[S.by] = mine[S.by] || []).push(S);
  const TG = plan().shotTarget;
  const face = (v) => ({ x: 0, y: 2.9, z: faceZ(v) + 1.2 });
  function aimAt(id, v, fallback) {
    const L = mine[id] || [];
    let best = null, bd = 1e9;
    for (const S of L) {
      if (S.kind === 'punch' || S.kind === 'rush') continue;
      const dt = S.t - v;
      if (dt < -0.35 || dt > 0.7) continue;
      const tg = S.kind === 'giant' ? { x: S.want[0] * 0.8, y: S.want[1] + 0.3, z: faceZ(S.t) + 1.0 } : TG[S.j];
      if (!tg) continue;
      const d = dt >= 0 ? dt : -dt * 1.6;
      if (d < bd) { bd = d; best = tg; }
    }
    return best || fallback;
  }
  // recoil (0..1) from one's own last shot
  function kickOf(id, v) { let k = 0; for (const S of mine[id] || []) { if (S.kind === 'punch' || S.kind === 'rush') continue; const u = v - S.t; if (u > 0 && u < 0.25) k = Math.max(k, Math.exp(-u * 18)); } return k; }
  // yaw and barrel pitch from (x, z) toward a world point
  function aimYP(x, z, T, h = 1.45) { const dx = T.x - x, dz = T.z - z; return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(T.y - h, Math.hypot(dx, dz)) }; }
  const fwd = (x, z, v) => ({ x: x * 0.4, y: 2.2, z: frontZ(v) });

  // the after-the-line part every one shares: the line walk, reload, (Speed: the last three), the cheer, the giant
  function late(id, v, F) {
    const p = crewXZ(id, v);
    let yaw = Math.PI, q;
    const lineT = aimAt(id, v, fwd(p.x, p.z, v));
    if (v < B.lineStop) {
      const a = aimYP(p.x, p.z, lineT);
      yaw = a.yaw; q = walkAim((v - B.lineGo) * 1.64 / 1.4 * 2 * Math.PI + id.length, clamp(a.pitch, -0.3, 0.8), 0.9);
      q.lean += 0.06 * kickOf(id, v) * -1;
    } else {
      // the reload (all at once)
      const ru = clamp((v - B.reload) / 1.4);
      q = v < B.reload + 1.4 ? mixP(aimQ(0.1), reloadQ(ru), smooth(B.reload, B.reload + 0.2, v) * (1 - smooth(B.reload + 1.25, B.reload + 1.4, v))) : aimQ(0.05);
      q = { ...q, ...(v < B.reload + 1.4 ? {} : {}) };
      if (id === 'speed' && v > 31.85 && v < 34.3) {
        // Speed steps out and punches the last three into coins: left, right, an uppercut
        const k = B.rushK.reduce((n, t, i) => (Math.abs(v - t) < Math.abs(v - B.rushK[n]) ? i : n), 0);
        const t = B.rushK[k], u = v < t ? (v - t) / 0.3 : (v - t) / 0.45;
        const pq = punchQ(v, clamp(u, -1, 1), k === 1 ? 1 : 0, k === 2);
        q = mixP(q, { ...pq, arms: k === 1 ? [pq.arms[0], [pq.arms[1][0], 0, 0.06, pq.arms[1][3]]] : [pq.arms[0], [-0.7, 0, 0.2, 1.1]] }, smooth(31.85, 32.15, v) * (1 - smooth(34.0, 34.3, v)));
        // (his body turns to each one as it comes)
        const rp = plan().posAt(plan().groups.I_RUSH + k, Math.min(v, t - 0.01));
        if (rp) yaw = ang(Math.PI, Math.atan2(rp.x - p.x, rp.z - p.z), smooth(31.85, 32.1, v));
      }
      // the cheer: they turn to you and come close, arms up
      const c = smooth(B.cheer - 0.1, B.cheer + 0.5, v) * (1 - smooth(B.cheerEnd - 0.05, B.cheerEnd + 0.25, v));
      if (c > 0) { const walking = smooth(B.cheer, B.cheer + 0.25, v) * (1 - smooth(B.cheer + 0.75, B.cheer + 1.0, v)); q = mixP(q, mixP(cheerQ(v, id), walk(v * 9, 0.8), walking * 0.5), c); yaw = ang(yaw, Math.PI + Math.PI, c); }
      // the giant: they turn back and step aside, guns low, staring; then back away firing
      const g = smooth(B.cheerEnd, B.cheerEnd + 0.5, v);
      if (g > 0) {
        const fp = face(v);
        const a = aimYP(p.x, p.z, aimAt(id, v, fp));
        const stare = { ...aimQ(-0.35), lean: -0.05, head: [-0.25, 0, 0] };
        const ga = smooth(B.bulge, B.burst + 0.6, v);
        const moving = smooth(B.cheerEnd + 0.15, B.cheerEnd + 0.4, v) * (1 - smooth(B.bulge, B.bulge + 0.3, v));
        let gq = mixP(mixP(stare, aimQ(clamp(a.pitch, -0.2, 0.6)), ga), walk(v * 8.5, 0.8), moving * 0.6);
        if (v > B.backAway) gq = mixP(gq, walkAim(-(v - B.backAway) * 8.0 + id.length, clamp(a.pitch, -0.2, 0.7), 0.85), smooth(B.backAway, B.backAway + 0.3, v));
        q = mixP(q, gq, g);
        yaw = ang(yaw, a.yaw, g);
      }
    }
    return { x: p.x, z: p.z, yaw, q, gun: true };
  }

  out.frame = (v) => {
    const R = {};
    // ---------------- Mateo ----------------
    { const id = 'mateo';
      const p = crewXZ(id, v);
      let yaw = 0.05 * Math.sin(v * 2), q = run(v * 9.6, 0.85, 1), gun = false;
      if (v >= B.lineGo) R[id] = late(id, v, P[id]);
      else {
        // reaching up for the throw
        const reach = smooth(5.3, 5.62, v);
        q = mixP(q, { ...q, arms: [q.arms[0], [-2.95, 0, 0.05, 0.12]] }, reach);
        if (v >= B.catch) {
          // the skid (heels out, leaning back), then the turn and the aim
          const sk = smooth(B.catch, B.catch + 0.12, v) * (1 - smooth(B.turnM, B.turnM + 0.25, v));
          const skid = { lean: -0.3, pelvisY: -0.22, arms: [[-1.1, 0, 0.9, 0.5], [-2.6, 0, -0.1, 0.5]], legs: [[-0.9, 0.15, 0.35], [-0.5, -0.2, 0.7]], head: [0.1, 0.2, 0] };
          q = mixP(q, skid, sk);
          const T = aimAt(id, v, fwd(p.x, p.z, v));
          const a = aimYP(p.x, p.z, T);
          const turn = smooth(B.turnM, B.turnM + 0.42, v);
          yaw = ang(0, a.yaw - 0.22, turn);     // (a little open to you, so his blaster shows past his side)
          q = mixP(q, aimQ(clamp(a.pitch, -0.2, 0.6)), smooth(B.turnM + 0.1, B.turnM + 0.45, v));
          gun = v >= B.catch + 0.3;
          if (v > 23.4) { q = mixP(q, walkAim(-(v - 23.4) * 9, clamp(a.pitch, -0.2, 0.6), 0.8), smooth(23.4, 23.6, v) * (1 - smooth(24.7, 24.9, v))); }
        }
        R[id] = { x: p.x, z: p.z, yaw, q, gun };
      }
    }
    // ---------------- Speed ----------------
    { const id = 'speed';
      const p = crewXZ(id, v);
      const RG = plan().groups;
      let yaw = Math.atan2(CAM0.x - p.x, CAM0.z - p.z) + 0.25 + 0.3 * Math.sin(v * 0.9), q = boxQ(v), gun = false;
      if (v >= B.lineGo) R[id] = late(id, v, P[id]);
      else {
        if (v < B.speedRun) {
          // the punches: he turns to each lunging Kei and hits it
          const n = B.punch.reduce((m, t, i) => (Math.abs(v - t) < Math.abs(v - B.punch[m]) ? i : m), 0), t = B.punch[n];
          if (Math.abs(v - t) < 0.6 && v < 10.8) {
            const u = v < t ? (v - t) / 0.28 : (v - t) / 0.4;
            q = punchQ(v, clamp(u, -1, 1), n % 2, n === 2);
            const kp = plan().posAt(RG.I_RING + [10, 0, 8, 2][n], Math.min(v, t - 0.02));
            if (kp) yaw = ang(yaw, Math.atan2(kp.x - p.x, kp.z - p.z), smooth(t - 0.5, t - 0.25, v) * (1 - smooth(t + 0.25, t + 0.55, v)));
          }
          // the blaster slides to him: he looks down at it, then kicks it up into his hand
          const look = smooth(10.4, 10.7, v) * (1 - smooth(B.kickUp, B.kickUp + 0.2, v));
          q = mixP(q, { ...q, head: [0.45, 0.25, 0], lean: 0.25 }, look);
          if (v > B.kick - 0.15 && v < B.kickUp + 0.25) {
            const u = clamp((v - B.kick) / (B.kickUp - B.kick));
            const kq = { lean: -0.1, pelvisY: -0.05, arms: [[-0.6, 0, 0.6, 0.6], [-1.3 + 0.5 * u, 0, 0.3, 0.9]], legs: [[0.0, 0.12, 0.2], [-1.5 * Math.sin(Math.PI * Math.min(1, u * 1.4)), -0.12, 0.5 * (1 - u)]], head: [0.3 - 0.4 * u, 0, 0] };
            q = mixP(q, kq, smooth(B.kick - 0.15, B.kick, v) * (1 - smooth(B.kickUp, B.kickUp + 0.25, v)));
            yaw = ang(yaw, Math.atan2(-0.2, 1), 0.6);
          }
          gun = v >= B.kickUp;
          if (v > B.kickUp + 0.1) {
            const T = aimAt(id, v, { x: SPEED0.x, y: 2.2, z: SPEED0.z - 1.5 });
            const a = aimYP(p.x, p.z, T);
            q = mixP(q, aimQ(clamp(a.pitch, -0.3, 0.9)), smooth(B.kickUp + 0.1, B.kickUp + 0.3, v));
            yaw = ang(yaw, a.yaw, smooth(B.kickUp + 0.1, B.kickUp + 0.3, v));
          }
        } else {
          gun = true;
          const moving = v < 18.6 || (v > 22.8 && v < B.lineGo);
          yaw = moving ? heading(SPEED_P, Math.min(v, 24.8)) : Math.PI;
          q = moving ? runGun(pathDist(SPEED_P, v) / 3.4 * 2 * Math.PI) : aimQ(-0.25);
          if (v < 13.25) q = mixP(aimQ(0.2), q, smooth(B.speedRun, 13.25, v));
        }
        R[id] = { x: p.x, z: p.z, yaw, q, gun };
      }
    }
    // ---------------- Kreek ----------------
    { const id = 'kreek';
      const p = crewXZ(id, v);
      let yaw = 0.05, q, gun = false, y = 0;
      if (v >= B.lineGo) R[id] = late(id, v, P[id]);
      else {
        // in the booth: the handset at his ear, the left hand slapping the glass
        const slap = Math.pow(Math.max(0, Math.sin(v * 2 * Math.PI * 1.6)), 3);
        q = { lean: -0.06, pelvisY: -0.06, arms: [[-2.05 - 0.22 * slap, -0.1, 0.32, 0.55 - 0.4 * slap], [-2.0 + 0.1 * Math.sin(v * 3), 0.6, -0.9, 2.5]], head: [0.05 + 0.06 * Math.sin(v * 2.3), 0.25 * Math.sin(v * 1.2), 0.18], legs: [[0, 0.05, 0.08], [0, -0.05, 0.08]] };
        // he picks up his blaster and shoots the faces round him
        if (v > 15.2) {
          gun = v > 15.3;
          const T = aimAt(id, v, { x: -3.3, y: 2.0, z: -28.0 });
          const a = aimYP(p.x, p.z, T);
          q = mixP(q, aimQ(clamp(a.pitch, -0.3, 1.0)), smooth(15.2, 15.4, v));
          yaw = ang(yaw, a.yaw, smooth(15.2, 15.4, v));
        }
        // to the door, out on the flood (a surfer's stance on the moving coins), shooting the ones that dive at him
        if (v > B.toDoor) {
          const fh = v < B.rideEnd ? 0.32 + 0.12 * Math.sin(v * 11) * (1 - smooth(16.9, B.rideEnd, v)) : 0;
          y = v > B.rideOut - 0.05 ? fh * smooth(B.rideOut - 0.05, B.rideOut + 0.1, v) * (1 - smooth(B.rideEnd - 0.15, B.rideEnd + 0.05, v)) : 0;
          const T = aimAt(id, v, { x: p.x + 0.5, y: 3.8, z: p.z - 2.5 });
          const a = aimYP(p.x, p.z, T, 1.45 + y);
          const ride = { lean: 0.15, pelvisY: -0.24 + 0.04 * Math.sin(v * 11), legs: [[-0.75, 0.2, 0.9], [0.35, -0.25, 0.7]], ...hold(clamp(a.pitch, -0.2, 1.1)), head: [-0.4 * a.pitch, 0, 0] };
          q = mixP(q, ride, smooth(B.rideOut - 0.05, B.rideOut + 0.15, v));
          yaw = ang(yaw, a.yaw, smooth(B.toDoor, B.rideOut, v));
          if (v > B.rideEnd) {
            q = mixP(q, aimQ(clamp(a.pitch, -0.2, 1.1)), smooth(B.rideEnd - 0.1, B.rideEnd + 0.15, v));
            if (v > 18.4) { yaw = heading(KREEK_P, Math.min(v, 24.8)); q = mixP(q, runGun(pathDist(KREEK_P, v) / 3.2 * 2 * Math.PI, 1.0), smooth(18.4, 18.6, v)); }
          }
        }
        R[id] = { x: p.x, z: p.z, yaw, q, gun, y };
      }
      handset.visible = v < 15.25;
    }
    // ---------------- Joe ----------------
    { const id = 'joe';
      const p = crewXZ(id, v);
      let yaw = 0.02, q, gun = false;
      if (v >= B.lineGo) R[id] = late(id, v, P[id]);
      else {
        // in the locker: crouched a little so his eyes are at the slot, very still; then the barrel goes out of the slot
        q = { lean: 0.02, pelvisY: -0.1, arms: [[-0.9, 0.2, 0.25, 2.1], [-0.9, -0.2, -0.25, 2.1]], legs: [[-0.15, 0.06, 0.25], [-0.15, -0.06, 0.25]], head: [0.0, 0.12 * Math.sin(v * 0.8), 0] };
        if (v > B.barrel - 0.2) q = mixP(q, { ...aimQ(0.0), pelvisY: -0.1, lean: 0.05 }, smooth(B.barrel - 0.2, B.barrel, v));
        gun = v >= B.door + 0.05;
        if (v >= B.joeOut) {
          const T = aimAt(id, v, { x: 1.1, y: 3.0, z: -39.2 });
          const a = aimYP(p.x, p.z, T);
          const stepping = 1 - smooth(22.1, 22.25, v);
          yaw = ang(heading(JOE_P, Math.max(v, B.joeOut + 0.05)), a.yaw, smooth(21.95, 22.3, v));
          q = mixP(walkAim(pathDist(JOE_P, v) / 1.4 * 2 * Math.PI, 0.0, 0.8), aimQ(clamp(a.pitch, -0.2, 1.0)), 1 - stepping);
          if (v > 23.65) { yaw = heading(JOE_P, Math.min(v, 24.8)); q = walkAim(pathDist(JOE_P, v) / 1.4 * 2 * Math.PI, -0.1, 0.9); }
        }
        R[id] = { x: p.x, z: p.z - (v < B.joeOut ? 0.07 : 0), yaw, q, gun };
      }
    }
    // ---------------- CaseOh ----------------
    { const id = 'caseoh';
      const p = crewXZ(id, v);
      const toYou = Math.atan2(CAM0.x - p.x, CAM0.z - p.z);
      let yaw = toYou, q, gun = true;
      if (v >= B.lineGo) R[id] = late(id, v, P[id]);
      else {
        // holding the blaster up beside his head ("I got a gun!"), shaking it
        const shake = 0.12 * Math.sin(v * 17) * smooth(B.caseShow, B.caseShow + 0.1, v);
        q = { lean: -0.05, pelvisY: -0.02, arms: [[-0.4, 0, 0.3, 0.6], [-2.55 + shake, 0, -0.55, 1.55]], legs: [[0, 0.08, 0.05], [0, -0.08, 0.05]], head: [-0.05, 0, 0] };
        // the pivot and the throw: the arm goes back, then whips over and forward
        if (v > B.pivot) {
          const u = clamp((v - B.pivot) / (B.release + 0.08 - B.pivot));
          yaw = ang(toYou, Math.PI - 0.12, smooth(0, 0.6, u));
          const back = { lean: -0.15, arms: [[-1.2, 0, 0.5, 0.3], [-3.5, 0, -0.35, 1.8]], legs: [[0.25, 0.1, 0.1], [-0.4, -0.1, 0.2]], chestTwist: -0.35 };
          const thrown = { lean: 0.3, arms: [[-0.3, 0, 0.6, 0.3], [-1.35, 0, -0.1, 0.1]], legs: [[0.35, 0.1, 0.1], [-0.6, -0.1, 0.35]], chestTwist: 0.3 };
          q = mixP(mixP(q, back, smooth(0, 0.45, u)), thrown, smooth(0.45, 1, u));
          if (v > B.release + 0.3) q = mixP(q, aimQ(-0.3), smooth(B.release + 0.3, 5.2, v));
        }
        // (the thrown one has left his hand; he has his own back out by 5.0)
        gun = v < B.release || v > 5.0;
        if (v >= B.speedRun) {
          const moving = v < 19.2 || (v > 23.1 && v < B.lineGo);
          yaw = moving ? heading(CASE_P, Math.min(v, 24.8)) : Math.PI;
          q = moving ? runGun(pathDist(CASE_P, v) / 3.2 * 2 * Math.PI, 0.9) : aimQ(-0.25);
        }
        R[id] = { x: p.x, z: p.z, yaw, q, gun };
      }
    }
    // pose and place them all; where their heads, hands and muzzles are
    for (const id in R) {
      const F = P[id], r0 = R[id];
      F.pose(r0.q); place(F, r0.x, r0.z, r0.yaw, r0.y || 0);
      F.root.updateMatrixWorld(true);
      GUN[id].visible = !!r0.gun; out.gunVis[id] = !!r0.gun;
      out.muzzle[id].copy(MZ); GUN[id].localToWorld(out.muzzle[id]);
      F.arms[1].hand.getWorldPosition(out.hand[id]);
      F.head.getWorldPosition(tmp); headPos[id] = tmp.clone().add(new THREE.Vector3(0, 0.42, 0));
      out.pos[id] = { x: r0.x, z: r0.z };
      if (id === 'speed') out.speedHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
    }
  };
  return out;
}
