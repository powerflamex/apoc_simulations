// The crew: five figures in white NASA-style suits (round blue NASA patch on the chest, a flag on the shoulder, helmet
// ring at the neck, backpack), helmets off. Heads are modelled (no photos): each built from simple shapes to the person's
// well-known look. Each figure: root (x, z, yaw; forward = (sin yaw, cos yaw)) -> pelvis -> torso -> neck -> head, shoulders ->
// elbows; pelvis -> hips -> knees. pose(q) sets the joints; frame(v) plays each one's beats from the timeline.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth, clamp, lerp, wobble, keys } from './util.js';
import { B, CAM0, HATCH, POD, SPEED0, KREEK_IN, KREEK_RUN, SPEED_RUN, SPEED_BACK, DRAG, JOE_WALK, MATEO_RUN, SHOTS, path, heading, mateoZ, mateoX, launchOff } from './timeline.js';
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
  speed: { w: 0.92, h: 1.0, skin: 0x5a3624 },
  kreek: { w: 1.0, h: 1.01, skin: 0xf0c7aa },
  joe: { w: 0.95, h: 1.0, skin: 0xeac3a8 },
  mateo: { w: 1.3, h: 1.0, belly: 1.2, skin: 0xb27a55 },
  caseoh: { w: 1.5, h: 1.08, belly: 1.6, skin: 0xeabd9e },
};
// where each one stands in the pod (pod-local: x from the pod's middle, z), and which way they face
const SPOT = {
  speed: { x: -0.3, z: 3.35, yaw: 0.2, step: -0.22 },
  kreek: { x: 0.42, z: 3.55, yaw: -0.3, step: 0.26 },
  joe: { x: 0.46, z: 2.05, yaw: Math.PI },
  mateo: { x: 0.8, z: 2.55, yaw: -0.35, step: 0.1 },
  caseoh: { x: -0.66, z: 2.45, yaw: 0.25, step: -0.1 },
};
// Joe's gold face (the Kei's) on his own head, for the end
export function addKeiFace(F, keiMat) {
  const face = new THREE.Mesh(buildKeiHead(40), keiMat);
  face.scale.set(0.275, 0.275, 0.62); face.position.set(0, 0.125, 0.045);
  face.visible = false; F.head.add(face);
  const human = F.head.children.filter((c) => c !== face).slice(0, -2);     // (all but the blond crop)
  return { face, human };
}

export function makeCrew(scene, keiMat) {
  const P = {};
  for (const k in FIG) P[k] = makeFigure(k, FIG[k]);
  for (const k in P) scene.add(P[k].root);
  const joeFace = addKeiFace(P.joe, keiMat);
  const out0 = {};
  // Kreek's handset
  const handset = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.2, 0.06, 2, 0.02), std(0x222428, 0.4));
  handset.position.set(0, -0.1, 0.04); P.kreek.arms[1].hand.add(handset); out0.handset = handset;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), BLACK); cord.position.set(0, -0.35, 0.0); handset.add(cord);

  const camYaw = (x, z) => yawTo(x, z, CAM0.x, CAM0.z);
  const headPos = {}, tmp = new THREE.Vector3();
  const place = (F, x, z, yaw, y = 0, pitch = 0) => { F.root.position.set(x, y, z); F.root.rotation.set(pitch, yaw, 0, 'YXZ'); };
  const out = { P, headPos, joeFace, speedHead: new THREE.Vector3(), kreekHead: new THREE.Vector3(), joeHead: new THREE.Vector3(), mateoHead: new THREE.Vector3(), pos: {} };
  // in the pod: pod-local spot + the launch
  function inPod(F, id, v, q, yawAdd = 0) {
    const s = SPOT[id], lo = launchOff(v);
    // when the cheering stops they shuffle aside (so you see Joe at the back) and turn toward him
    const st = smooth(B.quiet + 0.1, B.quiet + 0.7, v) * (s.step || 0);
    const toJoe = Math.atan2(POD.x + SPOT.joe.x - (POD.x + s.x), SPOT.joe.z - s.z);
    const yaw = ang(s.yaw + yawAdd, toJoe, 0.55 * smooth(B.joeTurn + 0.6, B.joeTurn + 1.2, v));
    F.pose(q); place(F, POD.x + s.x + st + lo.x, s.z + lo.z, yaw, lo.y);
  }
  // the cheer in the pod (41.2-42.95), then everybody freezes and looks at Joe
  function podPose(id, v) {
    const ch = smooth(B.launch + 0.1, B.launch + 0.4, v) * (1 - smooth(B.quiet, B.quiet + 0.25, v));
    const bob = Math.abs(Math.sin(v * 7 + id.length));
    let q = mixP(STAND, { pelvisY: -0.02, arms: [[-0.3, 0, 0.35, 0.8], [-0.3, 0, -0.35, 0.8]], head: [0.05, 0, 0] }, 1);
    const cheer = { pelvisY: 0.05 * bob - 0.04, lean: -0.05, arms: [[-3.05 + 0.18 * Math.sin(v * 9), 0, 0.75, 0.35], [-3.05 - 0.18 * Math.sin(v * 9), 0, -0.75, 0.35]], head: [-0.25, 0.15 * Math.sin(v * 3), 0], legs: [[-0.1, 0.1, 0.2], [-0.1, -0.1, 0.2]] };
    q = mixP(q, cheer, ch);
    // the freeze: arms drop a little, heads turn toward Joe
    const fr = smooth(B.quiet, B.quiet + 0.3, v);
    q = mixP(q, { ...q, ...{ arms: [[-0.5, 0, 0.4, 1.2], [-0.5, 0, -0.4, 1.2]], head: [0.15, id === 'kreek' ? -0.9 : id === 'mateo' ? -0.5 : 0.8, 0] } }, fr);
    const recoil = smooth(B.joeTurn + 0.9, B.joeTurn + 1.3, v);
    q = mixP(q, { ...q, ...{ lean: -0.25, arms: [[-1.6, 0.3, 0.6, 2.0], [-1.6, -0.3, -0.6, 2.0]] } }, recoil);
    return q;
  }

  out.frame = (v, s) => {
    // ---------------- Speed ----------------
    { const F = P.speed;
      let x = SPEED0.x, z = SPEED0.z, yaw = camYaw(x, z) + 0.35 * Math.sin(v * 0.9) + 0.25, y = 0, pitch = 0;
      const box = { lean: 0.2, pelvisY: -0.12 + 0.03 * Math.sin(v * 9), arms: [[-1.3, 0.3, 0.3, 2.3], [-1.6, -0.3, -0.3, 2.4]], legs: [[-0.45, 0.15, 0.55], [0.3, -0.15, 0.35]], head: [0.1, -0.4 * Math.sin(v * 1.7), 0] };
      let q = box;
      // a flinch at each shot near him
      let fl = 0; for (const S of SHOTS) if (S.kind === 'ring' && v > S.t && v < S.t + 0.3) fl = Math.max(fl, Math.exp(-(v - S.t) * 10));
      q = { ...q, lean: q.lean - 0.15 * fl, head: [q.head[0] - 0.3 * fl, q.head[1], q.head[2]] };
      // he turns his back to you to face the last ones
      yaw = ang(yaw, Math.PI + 0.1, smooth(B.speedTurn, B.speedTurn + 0.4, v));
      if (v > B.flip && v < B.land) {
        const u = (v - B.flip) / (B.land - B.flip);
        y = 1.2 * Math.sin(Math.PI * u);
        pitch = 2 * Math.PI * smooth(0.05, 0.92, u);
        z = lerp(SPEED0.z, SPEED_RUN[0][2], smooth(0, 1, u));
        q = mixP(q, { lean: 0, pelvisY: 0, arms: [[-2.6, 0, 0.5, 0.4], [-2.6, 0, -0.5, 0.4]], legs: [[-2.0, 0.1, 2.3], [-2.0, -0.1, 2.3]], head: [0.3, 0, 0] }, Math.min(1, Math.sin(Math.PI * u) * 1.3));
      }
      if (v >= B.land) {
        z = SPEED_RUN[0][2]; x = SPEED_RUN[0][1];
        const crouch = { lean: 0.35, pelvisY: -0.3, arms: [[-0.6, 0, 0.5, 1.0], [-0.6, 0, -0.5, 1.0]], legs: [[-1.0, 0.15, 1.5], [-0.6, -0.15, 1.1]], head: [-0.2, 0, 0] };
        q = mixP(box, crouch, 1 - smooth(B.land + 0.08, B.sprint + 0.05, v));
        yaw = ang(Math.PI + 0.1, heading(SPEED_RUN, B.sprint + 0.1), smooth(B.land, B.sprint + 0.1, v));
      }
      if (v >= B.sprint) {
        const p = path(SPEED_RUN, v); x = p.x; z = p.z;
        yaw = heading(SPEED_RUN, Math.min(v, B.speedIn - 0.05));
        q = mixP(q, run(pathDist(SPEED_RUN, v) / 3.4 * 2 * Math.PI, 0, 1.15), smooth(B.sprint, B.sprint + 0.15, v));
        q.head = [0.05, 0, 0];
      }
      // back out for Mateo; grabs him; drags him in
      if (v >= B.speedOut && v < B.podIn) {
        if (v < B.grab) { const p = path(SPEED_BACK, v); x = p.x; z = p.z; yaw = heading(SPEED_BACK, v); q = run(pathDist(SPEED_BACK, v) / 3.4 * 2 * Math.PI, 0, 1.15); }
        else {
          const dp = path(DRAG, Math.max(v, B.drag));
          const m = { x: lerp(0.2, dp.x, 1), z: Math.max(mateoZ(v), -10.6) };
          x = (v < B.drag ? 0.2 : dp.x) - 0.55; z = v < B.drag ? -10.45 : dp.z + 0.05;
          yaw = v < B.drag ? ang(heading(SPEED_BACK, B.grab - 0.05), Math.PI / 2 + 0.4, smooth(B.grab, B.grab + 0.2, v)) : heading(DRAG, v);
          const pull = { lean: 0.45, pelvisY: -0.25, arms: [[-1.2, 0.2, 1.1, 0.6], [-0.6, 0, -0.4, 1.0]], legs: [[-0.9, 0.15, 1.2], [-0.4, -0.15, 0.8]], head: [-0.2, 0.3, 0] };
          q = v < B.drag ? pull : mixP(run(pathDist(DRAG, v) / 3.0 * 2 * Math.PI, 0, 1.0), { arms: [[-0.5, 0.1, 1.25, 0.4], [0.5 * Math.sin(v * 13), 0, -0.2, 1.3]], head: [0.0, 0.9, 0], lean: 0.25 }, 0.8);
          void m;
        }
      }
      if (v >= B.podIn) { inPod(F, 'speed', v, podPose('speed', v)); }
      else { F.pose(q); place(F, x, z, yaw, y, -pitch); }
      F.root.visible = v < B.speedIn + 0.08 || v >= B.speedOut - 0.05;
      F.head.getWorldPosition(tmp); out.speedHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      out.pos.speed = { x, z };
    }
    // ---------------- Kreek ----------------
    { const F = P.kreek;
      let x = KREEK_IN.x, z = KREEK_IN.z, yaw = 0.05, y = 0, pitch = 0;
      // in the booth: handset at his ear (right hand), the left hand slapping the glass, squashed among the faces
      const slap = Math.pow(Math.max(0, Math.sin(v * 2 * Math.PI * 1.6)), 3);
      let q = { lean: -0.06, pelvisY: -0.06, arms: [[-2.05 - 0.22 * slap, -0.1, 0.32, 0.55 - 0.4 * slap], [-2.0 + 0.1 * Math.sin(v * 3), 0.6, -0.9, 2.5]], head: [0.05 + 0.06 * Math.sin(v * 2.3), 0.25 * Math.sin(v * 1.2), 0.18], legs: [[0, 0.05, 0.08], [0, -0.05, 0.08]] };
      // the flood carries him out of the window feet first, down the pile
      if (v > B.burst) {
        const K0 = KREEK_RUN[0];
        const SL = [[B.burst, KREEK_IN.x, 0.0, KREEK_IN.z], [B.slide, -2.38, 1.12, -27.45], [B.slide + 0.32, -2.3, 0.82, -25.9], [B.slideEnd, K0[1], 0.06, K0[2]]];
        let k = 0; while (k < SL.length - 2 && v > SL[k + 1][0]) k++;
        const a = SL[k], b = SL[k + 1], u = clamp((v - a[0]) / (b[0] - a[0]));
        x = lerp(a[1], b[1], u); y = lerp(a[2], b[2], u); z = lerp(a[3], b[3], u);
        const lie = smooth(B.burst, B.slide, v);
        pitch = lerp(0, -Math.PI / 2 + 0.3, lie);
        q = mixP(q, { lean: 0, pelvisY: 0, arms: [[-2.8 + 0.4 * Math.sin(v * 15), 0, 0.6, 0.4], [-2.6 - 0.4 * Math.sin(v * 13), 0, -0.6, 0.5]], legs: [[-0.3, 0.15, 0.3], [-0.1, -0.15, 0.4]], head: [-0.5, 0.3 * Math.sin(v * 9), 0] }, lie);
        if (v > B.slideEnd) {
          // gets up
          const g = smooth(B.slideEnd, B.kreekUp, v);
          x = K0[1]; z = K0[2]; y = 0.06 * (1 - g);
          pitch = lerp(-Math.PI / 2 + 0.3, 0, g);
          q = mixP({ lean: 0, pelvisY: 0, arms: [[-2.8, 0, 0.6, 0.4], [-2.6, 0, -0.6, 0.5]], legs: [[-0.3, 0.15, 0.3], [-0.1, -0.15, 0.4]], head: [-0.5, 0, 0] }, { lean: 0.5, pelvisY: -0.35, arms: [[-0.8, 0, 0.5, 1.0], [-0.8, 0, -0.5, 1.0]], legs: [[-1.2, 0.15, 1.6], [-0.7, -0.15, 1.0]], head: [-0.3, 0, 0] }, g);
          yaw = ang(0.05, heading(KREEK_RUN, B.kreekUp + 0.1), g);
        }
        if (v >= B.kreekUp) {
          const p = path(KREEK_RUN, v); x = p.x; z = p.z; y = 0; pitch = 0;
          yaw = heading(KREEK_RUN, Math.min(v, B.kreekIn - 0.05));
          q = mixP(q, run(pathDist(KREEK_RUN, v) / 3.4 * 2 * Math.PI, 0, 1.15), smooth(B.kreekUp, B.kreekUp + 0.2, v));
        }
      }
      if (v >= B.podIn) inPod(F, 'kreek', v, podPose('kreek', v));
      else { F.pose(q); place(F, x, z, yaw, y, pitch); }
      F.root.visible = v < B.kreekIn + 0.08 || v >= B.podIn;
      out0.handset.visible = v < B.burst;
      F.head.getWorldPosition(tmp); out.kreekHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      out.pos.kreek = { x, z };
    }
    // ---------------- Joe ----------------
    { const F = P.joe;
      const L0 = JOE_WALK[0];
      let x = L0[1], z = L0[2] - 0.07, yaw = 0.02;
      // in the locker: crouched a little so his eyes are at the slot, hands at his chest, very still
      let q = { lean: 0.02, pelvisY: -0.1, arms: [[-0.9, 0.2, 0.25, 2.1], [-0.9, -0.2, -0.25, 2.1]], legs: [[-0.15, 0.06, 0.25], [-0.15, -0.06, 0.25]], head: [0.0, 0.12 * Math.sin(v * 0.8), 0] };
      if (v >= B.joeOut && v < B.joeIn) {
        const p = path(JOE_WALK, v); x = p.x; z = p.z;
        yaw = heading(JOE_WALK, Math.max(v, B.joeOut + 0.1));
        const w = walk(pathDist(JOE_WALK, v) / 2.7 * 2 * Math.PI, 1.0);
        q = mixP(q, w, smooth(B.joeOut, B.joeOut + 0.3, v));
      }
      if (v >= B.joeIn) {
        // in the pod: by the porthole, his back to you; at the end he turns round slowly, then comes at the lens
        const sp = SPOT.joe, lo = launchOff(v);
        let px = POD.x + sp.x, pz = sp.z, pyaw = sp.yaw;
        let pq = mixP(STAND, { arms: [[0.0, 0, 0.12, 0.25], [0.0, 0, -0.12, 0.25]], head: [0.05, 0, 0] }, 1);
        const turn = smooth(B.joeTurn, B.joeTurn + 1.2, v);
        pyaw = ang(Math.PI, 0.05, turn);
        pq = mixP(pq, { head: [-0.05, 0, 0.12], arms: [[0.05, 0, 0.1, 0.15], [0.05, 0, -0.1, 0.15]] }, turn);
        const lg = smooth(B.lunge, B.lunge + 0.85, v);
        px = lerp(px, POD.x + 0.03, lg); pz = lerp(pz, 4.12, lg);
        pq = mixP(pq, { ...pq, lean: 0.22, pelvisY: -0.1, arms: [[-1.4, 0.3, 0.4, 0.5], [-1.4, -0.3, -0.4, 0.5]], head: [-0.2, 0, 0] }, lg);
        F.pose(pq); place(F, px + lo.x, pz + lo.z, pyaw, lo.y);
        x = px; z = pz;
      } else { F.pose(q); place(F, x, z, yaw); }
      // the gold face replaces his (while his back is turned)
      const gold = v >= B.joeTurn + 0.15;
      joeFace.face.visible = gold; for (const h of joeFace.human) h.visible = !gold;
      F.head.getWorldPosition(tmp); out.joeHead.copy(tmp).add(new THREE.Vector3(0, 0.125, 0));
      F.root.visible = true;
      out.pos.joe = { x, z };
    }
    // ---------------- Mateo ----------------
    { const F = P.mateo;
      let x = mateoX(v), z = mateoZ(v), yaw = 0.0;
      // (a running stride at a steady cadence: he is slow through the crowd early on, faster once Joe is out)
      let q = run(v * 9.6, 0.85, 1);
      if (v < B.stumble) { yaw = 0.05 * Math.sin(v * 2); }
      else if (v < B.drag) {
        const k = smooth(B.stumble, B.stumble + 0.45, v);
        const trip = { lean: 0.9, pelvisY: -0.4, head: [-0.2, 0, 0], arms: [[-1.4, 0, 0.3, 0.3], [-1.4, 0, -0.3, 0.3]], legs: [[-1.2, 0.1, 2.0], [-0.6, -0.1, 1.2]] };
        const knees = { lean: 0.3 + 0.1 * Math.sin(v * 3), pelvisY: -0.45, head: [-0.35, 0.5 * Math.sin(v * 2.4), 0],
          arms: [[-1.5 + 0.25 * Math.sin(v * 7), 0, 0.6, 0.5], [-1.5 - 0.25 * Math.sin(v * 7), 0, -0.6, 0.5]], legs: [[-1.4, 0.15, 2.4], [-1.4, -0.15, 2.4]] };
        q = mixP(mixP(q, trip, k), knees, smooth(B.stumble + 0.45, B.stumble + 0.9, v));
        // pulled up by Speed
        q = mixP(q, { lean: 0.4, pelvisY: -0.25, arms: [[-0.6, 0, 0.5, 0.8], [-2.4, 0, -0.9, 0.3]], legs: [[-0.8, 0.15, 1.1], [-0.5, -0.15, 0.9]], head: [-0.1, 0, 0] }, smooth(B.grab, B.drag, v));
        x = 0.2;
      } else if (v < B.podIn) {
        const p = path(DRAG, v); x = p.x; yaw = heading(DRAG, v);
        q = mixP(run(pathDist(DRAG, v) / 2.8 * 2 * Math.PI, 0, 0.75), { arms: [[0.6 * Math.sin(v * 12), 0, 0.5, 1.0], [-2.3, 0, -1.1, 0.3]], lean: 0.35, head: [0.1, -0.5, 0] }, 0.7);
      }
      if (v >= B.podIn) inPod(F, 'mateo', v, mixP(podPose('mateo', v), { pelvisY: -0.42, legs: [[-1.5, 0.1, 1.5], [-1.5, -0.1, 1.5]] }, 0.9));
      else { F.pose(q); place(F, x, z, yaw); }
      F.root.visible = v >= B.mateoOut - 0.03;
      F.head.getWorldPosition(tmp); out.mateoHead.copy(tmp).add(new THREE.Vector3(0, 0.1, 0));
      out.pos.mateo = { x, z };
    }
    // ---------------- CaseOh (only his hands and the gun show until the pod: see gun.js) ----------------
    { const F = P.caseoh;
      F.root.visible = v >= B.podIn - 0.3;
      if (F.root.visible) {
        let q = podPose('caseoh', v);
        // the fist up, pumping
        const fist = smooth(B.launch + 0.15, B.launch + 0.4, v) * (1 - smooth(B.quiet, B.quiet + 0.25, v));
        q = mixP(q, { ...q, arms: [q.arms[0], [-2.9 + 0.3 * Math.abs(Math.sin(v * 8)), 0.0, -0.25, 1.1 + 0.3 * Math.sin(v * 8)]] }, fist);
        inPod(F, 'caseoh', v, q);
      }
    }
    for (const k in P) { const F = P[k]; F.head.getWorldPosition(tmp); headPos[k] = tmp.clone().add(new THREE.Vector3(0, 0.42, 0)); }
  };
  return out;
}
