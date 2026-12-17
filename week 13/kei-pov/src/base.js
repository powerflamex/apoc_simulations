// The NASA base: one 62 m corridor (x -4..4, floor y = 0, from the end wall at z = 1.5 behind you to the airlock bulkhead at
// z = -62) under a glass roof on steel arches, Jupiter through the glass. Busy on purpose: crates, consoles with screens,
// pipes, wall screens, warning beacons, hazard stripes. The stations: Kreek's radio booth (25 m, left, a big window in its
// front wall), the supply lockers (40 m, right; Joe's door swings open), the far airlock (its doors slide open at 0:24), and
// behind you the escape pod: a round metal cabin behind the end wall, its hatch right behind you; the door slams at 39.75
// and the whole pod (with you in it) launches at 41.1. Ceiling lights in 4 m sections go out as the swarm passes; from 0:14
// the red beacons spin, switching on far to near.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth, clamp, lerp, rng } from './util.js';
import { B, AIRLOCK_Z, LOCKERS, JOE_DOOR, BOOTH, HATCH, POD, SLOT_Y, KREEK_TAP, T_SHOT } from './timeline.js';

const std = (c, r = 0.6, m = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });
function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.anisotropy = 8;
  return t;
}
const stripes = (g, x, y, w, h, n = 10) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#f2c200'; g.fillRect(x, y, w, h); g.fillStyle = '#151515';
  for (let i = -n; i < n * 2; i++) { g.beginPath(); g.moveTo(x + i * w / n, y); g.lineTo(x + i * w / n + h, y + h); g.lineTo(x + i * w / n + h + w / n / 2, y + h); g.lineTo(x + i * w / n + w / n / 2, y); g.fill(); } g.restore(); };

export function makeBase(scene) {
  const R = rng(62);
  const group = new THREE.Group(); scene.add(group);
  const add = (m, cast = false, recv = true, parent = group) => { m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m; };
  const Z0 = 1.5, Z1 = AIRLOCK_Z, L = Z0 - Z1;

  // ---- the floor: deck plates, a walkway line, hazard stripes at both ends ----
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5d6168'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#646870' : '#595d64'; g.fillRect(i * 256 + 3, j * 256 + 3, 250, 250); }
    g.fillStyle = '#3a3d42'; for (let i = 0; i < 3; i++) { g.fillRect(i * 256 - 2, 0, 4, h); g.fillRect(0, i * 256 - 2, w, 4); }
    g.fillStyle = '#7a7e86'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (const [a, b] of [[14, 14], [242, 14], [14, 242], [242, 242]]) { g.beginPath(); g.arc(i * 256 + a, j * 256 + b, 5, 0, 6.3); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 30; y < h; y += 22) for (let x = 30; x < w; x += 22) { g.fillRect(x, y, 8, 3); }
  }, [4, L / 2]);
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(8, L), std(0xffffff, 0.45, 0.35, { map: floorTex })));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (Z0 + Z1) / 2);
  const lineM = std(0x2a7bd6, 0.5, 0, { emissive: new THREE.Color(0x1a5aaa), emissiveIntensity: 0.6 });
  for (const x of [-1.6, 1.6]) { const l = add(new THREE.Mesh(new THREE.PlaneGeometry(0.08, L), lineM)); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.004, (Z0 + Z1) / 2); }
  const hazTex = canvasTex(512, 64, (g, w, h) => stripes(g, 0, 0, w, h, 12));
  for (const z of [AIRLOCK_Z + 1.2]) { const hz = add(new THREE.Mesh(new THREE.PlaneGeometry(8, 0.5), std(0xffffff, 0.6, 0, { map: hazTex }))); hz.rotation.x = -Math.PI / 2; hz.position.set(0, 0.005, z); }

  // ---- the walls: lower panels, windows every 8 m, upper band; pipes along them ----
  const wallTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#c9ccd1'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#8e939b'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.strokeStyle = '#a7abb2'; g.lineWidth = 3; g.strokeRect(40, 40, w - 80, h - 80);
    g.fillStyle = '#9da2a9'; for (let i = 0; i < 8; i++) g.fillRect(60 + i * 50, h - 90, 30, 8);
    g.fillStyle = '#2f3237'; g.fillRect(0, h - 26, w, 26);
  }, [1, 1]);
  const wallM = std(0xffffff, 0.55, 0.1, { map: wallTex });
  const winFrameM = std(0x2b2e33, 0.4, 0.6);
  const glassM = new THREE.MeshStandardMaterial({ color: 0x9fb8d0, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.16, depthWrite: false });
  const WH = 3.2;
  function wallStrip(x, za, zb, y0, y1) {
    const len = za - zb; if (len <= 0.01 || y1 - y0 <= 0.01) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.25, y1 - y0, len), wallM);
    m.position.set(x + Math.sign(x) * 0.125, (y0 + y1) / 2, (za + zb) / 2);
    add(m, false, true);
  }
  const windowsZ = [];
  for (let z = -8; z > AIRLOCK_Z + 4; z -= 8) windowsZ.push(z);
  for (const x of [-4, 4]) {
    let zc = Z0;
    const holes = [];
    for (const z of windowsZ) holes.push([z + 0.9, z - 0.9, 1.15, 2.55]);
    holes.sort((a, b) => b[0] - a[0]);
    for (const [za, zb, y0, y1] of holes) {
      wallStrip(x, zc, za, 0, WH);
      wallStrip(x, za, zb, 0, y0); wallStrip(x, za, zb, y1, WH);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(za - zb, y1 - y0), glassM); gl.rotation.y = Math.PI / 2; gl.position.set(x + Math.sign(x) * 0.12, (y0 + y1) / 2, (za + zb) / 2); add(gl);
      for (const [w, h, px, py] of [[0.1, y1 - y0 + 0.1, za, (y0 + y1) / 2], [0.1, y1 - y0 + 0.1, zb, (y0 + y1) / 2]]) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, w), winFrameM); f.position.set(x, py, px); add(f); }
      for (const yy of [y0, y1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, za - zb), winFrameM); f.position.set(x, yy, (za + zb) / 2); add(f); }
      zc = zb;
    }
    wallStrip(x, zc, Z1, 0, WH);
    const pipeM = std(x < 0 ? 0x9aa3ad : 0xb0b6be, 0.35, 0.7);
    for (const [y, r, dx] of [[2.95, 0.07, 0.18], [2.75, 0.05, 0.3], [0.35, 0.09, 0.2]]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 12), pipeM); p.rotation.x = Math.PI / 2; p.position.set(x - Math.sign(x) * dx, y, (Z0 + Z1) / 2); add(p, false); }
    const colM = std(0xd34a2a, 0.5, 0.2);
    const cp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, L, 8), colM); cp.rotation.x = Math.PI / 2; cp.position.set(x - Math.sign(x) * 0.12, 2.6, (Z0 + Z1) / 2); add(cp);
  }

  // ---- the roof: steel arches every 4 m, glass between, a spine beam; the end gable ----
  const archM = std(0x3a3e44, 0.45, 0.7);
  const RISE = 2.3;
  for (let z = Z0 - 0.5; z > Z1; z -= 4) {
    const a = new THREE.Mesh(new THREE.TorusGeometry(4.0, 0.09, 8, 40, Math.PI), archM);
    a.scale.set(1, RISE / 4, 1); a.position.set(0, WH, z); add(a);
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.22, WH, 0.22), archM);
    for (const x of [-3.95, 3.95]) { const cc = c.clone(); cc.position.set(x, WH / 2, z); add(cc); }
  }
  const roofG = new THREE.CylinderGeometry(4.0, 4.0, L, 40, 1, true, Math.PI / 2, Math.PI); roofG.rotateX(Math.PI / 2);
  const roof = new THREE.Mesh(roofG, glassM); roof.scale.set(1, RISE / 4, 1); roof.position.set(0, WH, (Z0 + Z1) / 2);
  add(roof);
  for (const x of [-1.6, 1.6]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, L), archM); sp.position.set(x, WH + RISE * Math.sqrt(1 - (x / 4) ** 2) - 0.03, (Z0 + Z1) / 2); add(sp); }
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, L), archM); spine.position.set(0, WH + RISE - 0.04, (Z0 + Z1) / 2); add(spine);

  // ---- the ceiling lights: two rows of bars hung under the arches, in 4 m sections ----
  const lampOn = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(1.0, 0.96, 0.9), emissiveIntensity: 2.6 });
  const sections = [];
  for (let z = Z0 - 2.5, i = 0; z > Z1 + 1; z -= 4, i++) {
    const mats = lampOn.clone();
    const g = new THREE.Group();
    for (const x of [-2.4, 2.4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 3.0), mats); bar.position.set(x, 4.45 - Math.abs(x) * 0.12, z); g.add(bar);
      const hou = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 3.1), archM); hou.position.set(x, 4.52 - Math.abs(x) * 0.12, z); g.add(hou);
    }
    group.add(g);
    sections.push({ z, mat: mats, k: 1 });
  }
  const PL = [];
  for (const z of [-3.5, -13, -24, -35, -46, -56]) {
    const p = new THREE.PointLight(0xfff1e0, 0, 22, 1.3); p.position.set(0, 4.1, z); scene.add(p); PL.push({ p, z });
  }

  // ---- warning beacons on both walls every 8 m: a red dome and a spinning beam ----
  const beacons = [];
  const domeOff = std(0x5a1010, 0.3, 0.1);
  const beamM = new THREE.MeshBasicMaterial({ color: 0xff2010, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  for (let z = -4; z > AIRLOCK_Z + 1; z -= 8) for (const x of [-3.82, 3.82]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 14), archM); base.position.set(x, 3.05, z + (x > 0 ? 4 : 0)); add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 8, 0, 6.3, 0, 1.6), domeOff.clone()); dome.position.set(x, 3.1, z + (x > 0 ? 4 : 0)); add(dome);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.0, 16, 1, true), beamM.clone()); beam.geometry.translate(0, -2.0, 0);
    const piv = new THREE.Group(); piv.position.copy(dome.position); piv.add(beam); beam.rotation.z = Math.PI / 2; group.add(piv);
    beacons.push({ dome, piv, beam, z: dome.position.z });
  }
  const redL = [];
  for (const z of [-8, -22, -38, -52]) { const p = new THREE.PointLight(0xff2a14, 0, 18, 1.4); p.position.set(0, 2.8, z); scene.add(p); redL.push({ p, z }); }

  // ---- props: crates, consoles with screens, wall screens, cable trays ----
  const crateTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a8f78'; g.fillRect(0, 0, w, h); g.strokeStyle = '#5d6150'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
    g.lineWidth = 8; g.beginPath(); g.moveTo(14, 14); g.lineTo(w - 14, h - 14); g.stroke();
    g.fillStyle = '#f0f0e8'; g.font = 'bold 44px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('NASA', w / 2, h / 2 + 16);
    stripes(g, 20, h - 46, w - 40, 22, 6);
  });
  const crateTex2 = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#d7dadf'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2a5fb0'; g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#2a5fb0'; g.font = 'bold 30px Arial'; g.textAlign = 'center'; g.fillText('SUPPLIES', w / 2, h / 2); g.fillText('J-2011', w / 2, h / 2 + 40); });
  const crateM = [std(0xffffff, 0.7, 0, { map: crateTex }), std(0xffffff, 0.6, 0, { map: crateTex2 })];
  const screenTex = (seed) => canvasTex(256, 160, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#041018'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#30e0ff'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < w; x += 4) g.lineTo(x, h * 0.5 + Math.sin(x * 0.07 + seed) * 20 + (r() - 0.5) * 10); g.stroke();
    g.fillStyle = '#ffb020'; for (let i = 0; i < 6; i++) g.fillRect(10, 10 + i * 12, 30 + r() * 80, 6);
    g.strokeStyle = '#50ff90'; g.strokeRect(150, 20, 90, 60); g.beginPath(); g.arc(195, 50, 22, 0, 6.3); g.stroke();
    g.fillStyle = '#ff4040'; g.fillRect(150, 100, 20 + r() * 60, 10);
    g.fillStyle = '#30e0ff'; g.font = 'bold 16px monospace'; g.fillText('JUPITER 2011', 12, h - 14);
  });
  const screens = [];
  function screen(x, y, z, w, h, ry, seed, parent = group) {
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex(seed), emissiveIntensity: 1.3, roughness: 0.2 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); s.position.set(x, y, z); s.rotation.y = ry; add(s, false, true, parent);
    const f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.05), archM); f.position.set(x, y, z); f.rotation.y = ry; f.translateZ(-0.03); add(f, false, true, parent);
    screens.push({ m, z }); return s;
  }
  function console1(x, z, face, seed) {
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.4, 1.0, 0.7, 3, 0.05), std(0xb9bec6, 0.5, 0.3)); body.position.set(x, 0.5, z); body.rotation.y = face; add(body, true);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.55), std(0x2e3238, 0.4, 0.4)); top.position.set(x, 1.02, z); top.rotation.y = face; add(top);
    const s = screen(x, 1.4, z, 1.0, 0.6, face, seed); s.translateZ(-0.15); s.rotation.x = -0.25;
    const knobs = std(0xff6a20, 0.4, 0, { emissive: new THREE.Color(0xff4a10), emissiveIntensity: 0.8 });
    for (let i = 0; i < 5; i++) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.06), i % 2 ? knobs : lineM); k.position.set(x, 1.06, z); k.rotation.y = face; k.translateX(-0.5 + i * 0.25); k.translateZ(0.1); add(k); }
  }
  function crate(x, y, z, s, k) { const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateM[k]); c.position.set(x, y + s / 2, z); c.rotation.y = (R() - 0.5) * 0.3; add(c, true); return c; }
  const busy = [
    ['crate', -3.3, -7.5], ['console', -3.25, -12, Math.PI / 2], ['crate', -3.3, -17], ['crate', -3.4, -19.5], ['console', -3.25, -33.2, Math.PI / 2],
    ['crate', -3.3, -44], ['console', -3.25, -49, Math.PI / 2], ['crate', -3.3, -54], ['crate', -3.4, -57.5],
    ['console', 3.25, -6, -Math.PI / 2], ['crate', 3.3, -13.5], ['crate', 3.4, -16], ['console', 3.25, -21, -Math.PI / 2], ['crate', 3.3, -25],
    ['console', 3.25, -30.5, -Math.PI / 2], ['crate', 3.3, -34.5], ['crate', 3.3, -47], ['console', 3.25, -52, -Math.PI / 2], ['crate', 3.3, -56.5],
  ];
  for (const b of busy) {
    if (b[0] === 'crate') { const s = 0.8 + R() * 0.35; crate(b[1], 0, b[2], s, R() < 0.5 ? 0 : 1); if (R() < 0.6) crate(b[1] + (R() - 0.5) * 0.2, s, b[2] + (R() - 0.5) * 0.2, 0.55 + R() * 0.2, R() < 0.5 ? 0 : 1); }
    else console1(b[1], b[2], b[3], Math.round(R() * 100));
  }
  for (let z = -4; z > AIRLOCK_Z + 3; z -= 8) { if (!(z > -39 && z < -34)) screen(-3.84, 2.15, z, 1.2, 0.7, Math.PI / 2, Math.round(z * 7)); if (!(z - 4 > -43 && z - 4 < -38)) screen(3.84, 2.15, z - 4, 1.2, 0.7, -Math.PI / 2, Math.round(z * 3)); }
  for (const x of [-3.3, 3.3]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, L), std(0x50565e, 0.5, 0.5)); tr.position.set(x, 3.6, (Z0 + Z1) / 2); add(tr); }

  // ---- the far bulkhead and the airlock: its two doors slide open at 0:24 ----
  const airDoors = [];
  {
    const bh = new THREE.Group(); group.add(bh);
    const bm = std(0xbfc3c9, 0.5, 0.2);
    const parts = [[-4, -1.35, 0, WH], [1.35, 4, 0, WH], [-1.35, 1.35, 2.9, WH]];
    for (const [x0, x1, y0, y1] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.5), bm); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, AIRLOCK_Z); m.receiveShadow = true; bh.add(m); }
    const doorFrame = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 8, 4, Math.PI), std(0x2b2e33, 0.4, 0.5)); doorFrame.scale.set(1, 1.95, 1); doorFrame.position.set(0, 0, AIRLOCK_Z + 0.26); bh.add(doorFrame);
    const hz = canvasTex(512, 64, (g, w, h) => stripes(g, 0, 0, w, h, 12));
    for (const [x, w] of [[-1.55, 0.3], [1.55, 0.3]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.9), std(0xffffff, 0.6, 0, { map: hz })); s.position.set(x, 1.45, AIRLOCK_Z + 0.26); bh.add(s); }
    const inner = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.9, 6), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.8, side: THREE.BackSide, emissive: new THREE.Color(0.5, 0.3, 0.05), emissiveIntensity: 0.25 }));
    inner.position.set(0, 1.45, AIRLOCK_Z - 3.2); bh.add(inner);
    const sign = canvasTex(1024, 192, (g, w, h) => { g.fillStyle = '#0b3d91'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 104px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('JUPITER 2011', w / 2, h / 2 + 4); g.fillStyle = '#fc3d21'; g.fillRect(0, h - 14, w, 14); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.55, roughness: 0.4 }));
    sg.position.set(0, 2.95, AIRLOCK_Z + 0.27); sg.scale.setScalar(0.62); bh.add(sg);
    const gable = new THREE.Mesh(new THREE.CircleGeometry(4.0, 40, 0, Math.PI), glassM); gable.scale.set(1, RISE / 4, 1); gable.position.set(0, WH, AIRLOCK_Z); add(gable);
    // the doors: grey with a yellow-black chevron edge and a red AIRLOCK label each
    const dt = (side) => canvasTex(256, 512, (g, w, h) => { g.fillStyle = '#9aa0a8'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6b7078'; g.lineWidth = 8; g.strokeRect(12, 12, w - 24, h - 24);
      stripes(g, side > 0 ? 0 : w - 40, 0, 40, h, 14); g.fillStyle = '#c8241c'; g.fillRect(40, 200, w - 80, 70); g.fillStyle = '#fff'; g.font = 'bold 38px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('AIRLOCK', w / 2, 248); });
    for (const s of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(1.38, 2.92, 0.12), [std(0x7a8088, 0.5, 0.4), std(0x7a8088, 0.5, 0.4), std(0x7a8088, 0.5, 0.4), std(0x7a8088, 0.5, 0.4), std(0xffffff, 0.5, 0.3, { map: dt(s) }), std(0x7a8088, 0.5, 0.4)]);
      d.position.set(s * 0.68, 1.46, AIRLOCK_Z + 0.14); bh.add(d); airDoors.push({ d, s });
    }
  }

  // ---- Kreek's radio booth (+x side, 39-42 m out): its front wall with the big window faces you as you come down the
  // corridor; a side wall on the corridor side with a door near the front (it slams shut), a back wall and a roof ----
  const booth = new THREE.Group(); group.add(booth);
  {
    const bm = std(0xc4c8ce, 0.5, 0.25, { map: wallTex });
    const { x0, x1, z, back, wx0, wx1, wy0, wy1, h, dz0, dz1, dh } = BOOTH;
    const T = 0.22;
    // the front wall round the window (its outer face at z)
    for (const [a, b, c, d] of [[x0, wx0, 0, h], [wx1, x1, 0, h], [wx0, wx1, 0, wy0], [wx0, wx1, wy1, h]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b - a, d - c, T), bm); m.position.set((a + b) / 2, (c + d) / 2, z + T / 2); add(m, true, true, booth); }
    // the side wall (corridor side) with the door hole
    const sw = (za, zb, y0, y1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(T, y1 - y0, zb - za), bm); m.position.set(x0 + T / 2, (y0 + y1) / 2, (za + zb) / 2); add(m, true, true, booth); };
    sw(z, dz0, 0, h); sw(dz1, back, 0, h); sw(dz0, dz1, dh, h);
    const bk = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, T), bm); bk.position.set((x0 + x1) / 2, h / 2, back - T / 2); add(bk, true, true, booth);
    const top = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.1, 0.18, back - z + 0.1), std(0x8d9299, 0.5, 0.4)); top.position.set((x0 + x1) / 2, h + 0.09, (z + back) / 2); add(top, true, true, booth);
    const fr = std(0x22252a, 0.4, 0.6);
    for (const [w, hh, x, y] of [[wx1 - wx0 + 0.16, 0.12, (wx0 + wx1) / 2, wy0], [wx1 - wx0 + 0.16, 0.12, (wx0 + wx1) / 2, wy1], [0.12, wy1 - wy0, wx0, (wy0 + wy1) / 2], [0.12, wy1 - wy0, wx1, (wy0 + wy1) / 2]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.3), fr); f.position.set(x, y, z + T / 2); add(f, false, true, booth); }
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), new THREE.MeshStandardMaterial({ color: 0xbcd6ea, roughness: 0.03, metalness: 0.6, transparent: true, opacity: 0.12, depthWrite: false }));
    pane.position.set((wx0 + wx1) / 2, (wy0 + wy1) / 2, z + 0.02); pane.rotation.y = Math.PI; booth.add(pane); booth.userData.pane = pane;
    const streak = canvasTex(256, 256, (g, w, hh) => { g.clearRect(0, 0, w, hh); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 10; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(30 + i * 70, 20); g.lineTo(110 + i * 70, 236); g.stroke(); } });
    const st = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), new THREE.MeshBasicMaterial({ map: streak, transparent: true, opacity: 0.22, depthWrite: false })); st.position.copy(pane.position); st.position.z -= 0.005; st.rotation.y = Math.PI; booth.add(st); booth.userData.streak = st;
    // the crack: white lines that run out from the spot you tap (drawn once; uncovered from the middle outward)
    const crackTex = canvasTex(1024, 1024, (g, w, hh) => {
      g.clearRect(0, 0, w, hh); const r = rng(11); const cx = w / 2, cy = hh / 2;
      g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round';
      for (let i = 0; i < 15; i++) { let a = (i / 15) * 6.283 + (r() - 0.5) * 0.3, x = cx, y = cy; g.lineWidth = 5;
        g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += (r() - 0.5) * 0.5; const s = 22 + r() * 30; x += Math.cos(a) * s; y += Math.sin(a) * s; g.lineTo(x, y); g.lineWidth = Math.max(2, 5 - k * 0.3); } g.stroke(); }
      for (let ring = 1; ring <= 4; ring++) { g.lineWidth = 3; g.beginPath(); const R = ring * 70 + r() * 20; for (let k = 0; k <= 30; k++) { const a = k / 30 * 6.283, rr = R * (0.85 + r() * 0.3); const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.arc(cx, cy, 14, 0, 6.3); g.fill();
    });
    crackTex.wrapS = crackTex.wrapT = THREE.ClampToEdgeWrapping;
    const crackM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: crackTex }, uR: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float uR; varying vec2 vUv; void main(){ vec4 c = texture2D(map, vUv); float d = length(vUv - 0.5) * 2.0; float k = 1.0 - smoothstep(uR - 0.08, uR, d); gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), c.a * k * 0.85); }' });
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), crackM); crack.rotation.y = Math.PI;
    crack.position.set(KREEK_TAP.x, KREEK_TAP.y, z - 0.01); booth.add(crack); booth.userData.crack = crack;
    const lab = canvasTex(512, 96, (g, w, hh) => { g.fillStyle = '#1b2430'; g.fillRect(0, 0, w, hh); g.fillStyle = '#ffffff'; g.font = 'bold 60px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('COMMS', w / 2, 68); });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), std(0xffffff, 0.6, 0, { map: lab, emissive: 0xffffff, emissiveMap: lab, emissiveIntensity: 0.35 })); lb.position.set((wx0 + wx1) / 2, 3.27, z - 0.01); lb.rotation.y = Math.PI; booth.add(lb);
    // inside: the radio console along the back wall, screens, a warm light
    const rc = new THREE.Mesh(new RoundedBoxGeometry(2.3, 1.0, 0.6, 3, 0.05), std(0x9aa0a8, 0.5, 0.3)); rc.position.set((x0 + x1) / 2 + 0.2, 0.5, back - 0.45); add(rc, false, true, booth);
    screen((x0 + x1) / 2 - 0.35, 1.55, back - 0.14, 0.8, 0.5, Math.PI, 77, booth); screen((x0 + x1) / 2 + 0.65, 1.55, back - 0.14, 0.8, 0.5, Math.PI, 78, booth);
    const bl = new THREE.PointLight(0xffd2a0, 3.0, 5, 1.4); bl.position.set((x0 + x1) / 2 + 0.3, 2.7, (z + back) / 2); booth.add(bl);
    // a lamp outside over the window lights the face behind it and the Keis on the glass
    const fl = new THREE.PointLight(0xfff0e0, 4.0, 7, 1.4); fl.position.set((wx0 + wx1) / 2, 3.0, z - 1.4); booth.add(fl);
    // the door: hinged at its back edge, swung open out into the corridor; it slams shut
    const dh2 = new THREE.Group(); dh2.position.set(x0, 0, dz1); booth.add(dh2); booth.userData.door = dh2;
    const doorTexB = canvasTex(128, 320, (g, W, Hh) => { g.fillStyle = '#b8bdc4'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#7f858d'; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, Hh - 12);
      g.fillStyle = '#2a2d32'; g.fillRect(W - 30, Hh / 2 - 6, 18, 12); stripes(g, 10, Hh - 40, W - 20, 22, 4); });
    const dmesh = new THREE.Mesh(new THREE.BoxGeometry(0.06, dh - 0.02, dz1 - dz0 - 0.02), [std(0xffffff, 0.5, 0.2, { map: doorTexB }), std(0xffffff, 0.5, 0.2, { map: doorTexB }), bm, bm, bm, bm]);
    dmesh.position.set(-0.03, (dh - 0.02) / 2, -(dz1 - dz0) / 2); dmesh.castShadow = true; dh2.add(dmesh);
  }

  // ---- the supply lockers (-x side, 37 m out): four tall lockers against the wall, doors facing you; Joe's (the one nearest
  // the middle) has a little window (an eye slot) and swings open ----
  let joeHinge = null;
  {
    const { x0, x1, z, d, h, n } = LOCKERS;
    const w = (x1 - x0) / n, fz = z - d / 2;
    const body = std(0x3d5670, 0.5, 0.4);
    const doorTex = (k) => canvasTex(128, 400, (g, W, Hh) => { g.fillStyle = '#4f6f8f'; g.fillRect(0, 0, W, Hh); g.strokeStyle = '#2d4258'; g.lineWidth = 6; g.strokeRect(4, 4, W - 8, Hh - 8);
      g.fillStyle = '#22344a'; for (let i = 0; i < 6; i++) g.fillRect(22, Hh - 110 + i * 13, W - 44, 6);
      if (k !== 3) for (let i = 0; i < 6; i++) g.fillRect(22, 30 + i * 13, W - 44, 6);
      g.fillStyle = '#d8dde3'; g.fillRect(14, Hh / 2 - 26, 9, 52);
      g.fillStyle = '#ffffff'; g.font = 'bold 22px Arial'; g.fillText('S-' + (11 + k), 40, Hh / 2 + 70); });
    const bx = (sx, sy, sz, px, py, pz) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), body); m.position.set(px, py, pz); add(m, true, true); return m; };
    bx(x1 - x0, h, 0.05, (x0 + x1) / 2, h / 2, z + d / 2 - 0.025);
    bx(x1 - x0, 0.05, d, (x0 + x1) / 2, h - 0.025, z);
    bx(x1 - x0, 0.08, d, (x0 + x1) / 2, 0.04, z);
    for (let i = 0; i <= n; i++) bx(0.04, h, d, x0 + i * w, h / 2, z);
    for (let i = 0; i < n - 1; i++) bx(w - 0.04, h - 0.13, d - 0.1, x0 + (i + 0.5) * w, h / 2, z + 0.03);      // (the others are full)
    const DW = w - 0.03, DH = h - 0.1, SH = 0.13, SW = 0.38;   // Joe's door and its eye slot (centred, at SLOT_Y)
    for (let i = 0; i < n; i++) {
      const joe = i === n - 1;
      let front = std(0xffffff, 0.45, 0.4, { map: doorTex(joe ? 3 : i) });
      if (joe) {
        // the slot is cut out of the door's face (alpha test), so Joe's eyes show through it
        const t = doorTex(3); const cv = t.image; const g = cv.getContext('2d');
        const yc = (SLOT_Y - 0.05) / DH;                                    // (door bottom at y = 0.05)
        const u0 = 0.5 - SW / 2 / DW, u1 = 0.5 + SW / 2 / DW, v0 = yc - SH / 2 / DH, v1 = yc + SH / 2 / DH;
        g.fillStyle = '#1a2838'; g.fillRect(u0 * cv.width - 6, (1 - v1) * cv.height - 6, (u1 - u0) * cv.width + 12, (v1 - v0) * cv.height + 12);
        g.clearRect(u0 * cv.width, (1 - v1) * cv.height, (u1 - u0) * cv.width, (v1 - v0) * cv.height); t.needsUpdate = true;
        front = std(0xffffff, 0.45, 0.4, { map: t, alphaTest: 0.5, side: THREE.DoubleSide });
      }
      const dm = new THREE.Mesh(new THREE.BoxGeometry(DW, DH, 0.035), joe ? front : [body, body, body, body, body, front]);
      if (joe) {
        // hinged at its wall-side edge, it swings out toward you
        joeHinge = new THREE.Group(); joeHinge.position.set(x0 + i * w + 0.015, 0, fz - 0.02); group.add(joeHinge);
        dm.position.set(DW / 2, h / 2, 0); dm.castShadow = true; dm.receiveShadow = true; joeHinge.add(dm);
        // (a dark frame round the slot inside, so the box's sides don't show through it)
      } else { dm.position.set(x0 + (i + 0.5) * w, h / 2, fz - 0.02); add(dm, true, true); }
    }
    const lamp = new THREE.PointLight(0xffe0c0, 1.6, 1.6, 1.5); lamp.position.set(JOE_DOOR.cx, 2.05, z + 0.05); group.add(lamp); joeHinge.userData.lamp = lamp;
    // a little light on the outside of the slot (so the door's face reads in the close-up)
    const sgT = canvasTex(512, 96, (g, W, Hh) => { g.fillStyle = '#f2c200'; g.fillRect(0, 0, W, Hh); g.fillStyle = '#111'; g.font = 'bold 56px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('SUPPLIES', W / 2, 68); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), std(0xffffff, 0.5, 0, { map: sgT })); sg.position.set((x0 + x1) / 2, h + 0.25, fz - 0.01); sg.rotation.y = Math.PI; add(sg);
  }

  // ---- the end wall behind you with the pod's hatch; the pod itself (a round metal cabin) behind it ----
  const pod = new THREE.Group(); scene.add(pod);
  {
    // the end wall: a plate across the corridor with an oval hole (the hatch), up to the arch
    const sh = new THREE.Shape(); sh.moveTo(-4, 0); sh.lineTo(4, 0); sh.lineTo(4, WH);
    for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI; sh.lineTo(4 * Math.cos(a), WH + RISE * Math.sin(a)); }
    sh.lineTo(-4, 0);
    const hole = new THREE.Path(); hole.absellipse(HATCH.x, HATCH.y, HATCH.rx, HATCH.ry, 0, Math.PI * 2, true); sh.holes.push(hole);
    const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false, curveSegments: 40 });
    const podWallTex = canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#8f959d'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6a7078'; g.lineWidth = 5;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.strokeRect(i * 128 + 4, j * 128 + 4, 120, 120);
      g.fillStyle = '#5d636b'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (const [a, b] of [[12, 12], [116, 12], [12, 116], [116, 116]]) { g.beginPath(); g.arc(i * 128 + a, j * 128 + b, 4, 0, 6.3); g.fill(); } }, [1, 1]);
    podWallTex.repeat.set(0.7, 0.7);
    const ew = new THREE.Mesh(eg, std(0xffffff, 0.5, 0.45, { map: podWallTex })); ew.position.set(0, 0, HATCH.z - 0.08); ew.castShadow = true; ew.receiveShadow = true; pod.add(ew);
    // the hatch rim (yellow) on both sides
    for (const zz of [HATCH.z - 0.1, HATCH.z + 0.1]) { const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 10, 48), std(0xf2c200, 0.5, 0.3)); rim.scale.set(HATCH.rx + 0.04, HATCH.ry + 0.04, 1); rim.position.set(HATCH.x, HATCH.y, zz); pod.add(rim); }
    // the cabin: a cylinder along z, ribbed, with benches, handles, screens, a light strip
    const cabTex = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#b4bac2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7d848d'; g.lineWidth = 6;
      for (let i = 0; i < 8; i++) g.strokeRect(i * 64 + 3, 3, 58, h - 6); g.fillStyle = '#6e757e'; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { g.beginPath(); g.arc(i * 64 + 10, 14 + j * 45, 3, 0, 6.3); g.fill(); } }, [6, 2]);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, POD.z1 - POD.z0, 40, 1, true), std(0xffffff, 0.45, 0.55, { map: cabTex, side: THREE.BackSide, shadowSide: THREE.DoubleSide }));
    cab.rotation.x = Math.PI / 2; cab.position.set(POD.x, 1.3, (POD.z0 + POD.z1) / 2); cab.castShadow = true; cab.receiveShadow = true; pod.add(cab);
    const capBack = new THREE.Mesh(new THREE.CircleGeometry(1.8, 40), std(0xa4aab2, 0.5, 0.5, { map: podWallTex, side: THREE.DoubleSide })); capBack.position.set(POD.x, 1.3, POD.z1); capBack.rotation.y = Math.PI; capBack.castShadow = true; pod.add(capBack);
    const pfl = new THREE.Mesh(new THREE.PlaneGeometry(2.5, POD.z1 - POD.z0), std(0x4a4f56, 0.6, 0.4, { map: floorTex.clone() })); pfl.rotation.x = -Math.PI / 2; pfl.position.set(POD.x, 0.01, (POD.z0 + POD.z1) / 2); pfl.receiveShadow = true; pod.add(pfl);
    const ribM = std(0x40454c, 0.4, 0.7);
    for (let z = POD.z0 + 0.5; z < POD.z1; z += 0.8) { const rb = new THREE.Mesh(new THREE.TorusGeometry(1.76, 0.05, 8, 48), ribM); rb.position.set(POD.x, 1.3, z); pod.add(rb); }
    const benchM = std(0x2d4f7a, 0.7, 0.1);
    for (const s of [-1, 1]) {
      const bn = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.45, 2.6, 3, 0.06), benchM); bn.position.set(POD.x + s * 1.05, 0.25, 3.9); pod.add(bn);
      const bb = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.9, 2.6, 3, 0.04), benchM); bb.position.set(POD.x + s * 1.38, 0.95, 3.9); pod.add(bb);
      for (let k = 0; k < 4; k++) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.015, 6, 16), std(0xf2c200, 0.4, 0.3)); hd.position.set(POD.x + s * 1.0, 2.5, 2.4 + k * 0.85); hd.rotation.y = Math.PI / 2; pod.add(hd); }
      screen(POD.x + s * 1.55, 1.75, 4.6, 0.6, 0.38, -s * Math.PI / 2, 91 + s, pod);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, POD.z1 - POD.z0 - 0.4), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: new THREE.Color(0.95, 0.97, 1.0), emissiveIntensity: 2.2 }));
    strip.position.set(POD.x, 3.06, (POD.z0 + POD.z1) / 2); pod.add(strip); strip.material.emissiveIntensity = 1.2;
    const warnT = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2c200'; g.font = 'bold 54px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('ESCAPE POD', w / 2, 66); });
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.24), std(0xffffff, 0.5, 0, { map: warnT, emissive: 0xffffff, emissiveMap: warnT, emissiveIntensity: 0.4 })); wl.position.set(HATCH.x, 2.72, HATCH.z + 0.1); wl.rotation.y = Math.PI; pod.add(wl);
    const p1 = new THREE.PointLight(0xe8f0ff, 1.6, 6, 1.5); p1.position.set(POD.x, 2.75, 2.6); pod.add(p1);
    const p2 = new THREE.PointLight(0xe8f0ff, 1.3, 6, 1.5); p2.position.set(POD.x, 2.75, 4.5); pod.add(p2);
    const pa = new THREE.PointLight(0xff8a30, 0, 6, 1.5); pa.position.set(POD.x, 0.6, 3.6); pod.add(pa);
    pod.userData.lights = [p1, p2, pa];
    const front = new THREE.PointLight(0xfff0dc, 5.0, 9, 1.4); front.position.set(HATCH.x + 0.3, 2.7, HATCH.z - 1.3); pod.add(front);
    const glow = new THREE.PointLight(0xffe8c8, 3.0, 6, 1.5); glow.position.set(HATCH.x, 1.5, HATCH.z + 1.2); pod.add(glow);
    // the door: slides along the corridor side of the wall from beside the hatch (open) to over it (shut); a porthole in it
    const door = new THREE.Group(); pod.add(door); pod.userData.door = door;
    const dShape = new THREE.Shape(); dShape.absellipse(0, 0, HATCH.rx + 0.12, HATCH.ry + 0.12, 0, Math.PI * 2);
    const ph = new THREE.Path(); ph.absarc(0, 0.46, 0.33, 0, Math.PI * 2, true); dShape.holes.push(ph);
    const dg = new THREE.ExtrudeGeometry(dShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 40 });
    const dm = new THREE.Mesh(dg, std(0x8d939b, 0.45, 0.55)); dm.castShadow = true; door.add(dm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.04, 8, 32), std(0x30343a, 0.4, 0.6)); ring.position.set(0, 0.46, 0.13); door.add(ring);
    const ring2 = ring.clone(); ring2.position.z = -0.03; door.add(ring2);
    const pg = new THREE.Mesh(new THREE.CircleGeometry(0.33, 32), new THREE.MeshStandardMaterial({ color: 0xa8c8e0, roughness: 0.02, metalness: 0.5, transparent: true, opacity: 0.1, depthWrite: false })); pg.position.set(0, 0.46, 0.05); door.add(pg);
    const hzT = canvasTex(256, 64, (g, w, h) => stripes(g, 0, 0, w, h, 6));
    const st = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.16), std(0xffffff, 0.6, 0, { map: hzT })); st.position.set(0, -0.72, 0.14); door.add(st);
    const st2 = st.clone(); st2.position.z = -0.04; st2.rotation.y = Math.PI; door.add(st2);
    door.rotation.y = Math.PI;      // (its outside, with the ring and stripes, faces the corridor)
  }
  // the moon outside: grey dust and craters to the horizon
  {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uL: { value: new THREE.Vector3(0.55, 0.45, 0.7).normalize() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `varying vec3 vW; uniform vec3 uL;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec2 p = vW.xz; float s = 0.0, a = 0.5; vec2 q = p * 0.02; for (int i = 0; i < 6; i++) { s += a * n(q); q *= 2.1; a *= 0.5; }
          float cr = 0.0; for (int i = 0; i < 3; i++) { vec2 g = p * (0.01 * pow(2.6, float(i))); vec2 c = floor(g) + 0.5 + 0.3 * (vec2(h(floor(g)), h(floor(g) + 7.0)) - 0.5); float d = length(g - c);
            cr += (smoothstep(0.32, 0.25, d) * 0.5 - smoothstep(0.36, 0.32, d) * smoothstep(0.3, 0.33, d) * 0.6) * step(0.55, h(floor(g) + 3.0)); }
          vec3 col = vec3(0.42, 0.41, 0.4) * (0.65 + 0.5 * s) * (1.0 - cr * 0.5);
          float dist = length(vW.xz); col = mix(col, vec3(0.06), smoothstep(800.0, 2500.0, dist) * 0.6);
          gl_FragColor = vec4(col * 0.75, 1.0); }`,
    });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), mat); g.rotation.x = -Math.PI / 2; g.position.y = -0.05; scene.add(g);
  }

  return {
    group, booth, pod, sections, PL, beacons, redL, screens, joeHinge,
    frame(v, s) {
      // the ceiling lights go out once the swarm has passed a section
      const front = s.front;
      for (const sc of sections) {
        let k = 1 - smooth(4.0, 6.0, front - sc.z);
        const f = (k > 0.05 && k < 0.95) ? (Math.sin(v * 60 + sc.z) > 0 ? 1 : 0.3) : 1;
        sc.k = k * f;
        sc.mat.emissiveIntensity = 2.6 * sc.k + 0.02;
      }
      for (const L of PL) {
        let k = 0; for (const sc of sections) if (Math.abs(sc.z - L.z) < 4) k = Math.max(k, sc.k);
        L.p.intensity = 6.0 * k;
      }
      // the alarm: beacons switch on far to near and spin
      for (const b of beacons) {
        const t0 = B.alarm + (b.z - AIRLOCK_Z) / 62 * 1.0;
        const k = smooth(t0, t0 + 0.15, v);
        b.dome.material.emissive.setRGB(1.0, 0.1, 0.05); b.dome.material.emissiveIntensity = 3.0 * k;
        b.piv.rotation.y = v * 5.0 + b.z;
        b.beam.material.opacity = 0.09 * k;
      }
      for (const L of redL) { const t0 = B.alarm + (L.z - AIRLOCK_Z) / 62 * 1.0; L.p.intensity = 6.0 * smooth(t0, t0 + 0.2, v) * (0.55 + 0.45 * Math.sin(v * 5.0 + L.z)); }
      // the booth's window bursts
      booth.userData.pane.visible = v < B.burst; booth.userData.streak.visible = v < B.burst;
      booth.userData.crack.visible = v >= B.tap && v < B.burst;
      booth.userData.crack.material.uniforms.uR.value = 0.12 + 0.95 * smooth(B.tap, B.burst - 0.05, v) ** 0.7;
      // Kreek's door: open, then slammed shut (a little bounce)
      { const u = smooth(B.slam - 0.17, B.slam, v), bo = v > B.slam ? 0.06 * Math.sin((v - B.slam) * 30) * Math.exp(-(v - B.slam) * 9) : 0;
        booth.userData.door.rotation.y = 1.55 * (1 - u) + bo; }
      // Joe's locker door swings open toward you; the lamp inside goes with it
      joeHinge.rotation.y = 1.75 * smooth(B.door, B.door + 0.3, v) * (1 + 0.06 * Math.sin(Math.max(0, v - B.door - 0.3) * 14) * Math.exp(-Math.max(0, v - B.door - 0.3) * 5));
      joeHinge.userData.lamp.intensity = 1.6;
      // the airlock doors slide open
      for (const { d, s: sd } of airDoors) d.position.x = sd * (0.68 + 1.45);
      // the pod: the door slams shut over the hatch; then the whole pod launches
      const dd = pod.userData.door;
      // (the pod's door starts to slide shut over the hatch at the end)
      // (from your right, the gap narrowing as he reloads; it stops short of his gun)
      const sh = 0.12 * smooth(36.6, B.doorShut0, v) + 0.88 * clamp((v - B.doorShut0) / (T_SHOT - B.doorShut0));
      dd.position.set(lerp(HATCH.x - 1.95, HATCH.x - 0.8, sh), HATCH.y, HATCH.z - 0.12 - 0.02);
      const [p1, p2, pa] = pod.userData.lights;
      pa.intensity = 0; p1.intensity = 1.6; p2.intensity = 1.3;
    },
    airDoors,
  };
}
