// The NASA base: one 62 m corridor (x -4..4, floor y = 0, from z = 1.5 behind you to the airlock bulkhead at z = -62) under a
// glass roof on steel arches, Jupiter through the glass. Busy on purpose: crates, consoles with screens, pipes, wall screens,
// warning beacons, hazard stripes; Joe's supply lockers, the half bulkhead with the big window and Kreek's radio, the
// emergency locker and the escape pod's hatch beside you. The ceiling lights are in 4 m sections that go out as the Keis
// pass; from 0:09 the red beacons spin, switching on far to near.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth, clamp, lerp, rng } from './util.js';
import { B, AIRLOCK_Z, LOCKERS, BULK, HATCH } from './timeline.js';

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
  const lightsK = [];                    // per 4 m section: 0..1
  const group = new THREE.Group(); scene.add(group);
  const add = (m, cast = false, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; group.add(m); return m; };
  const Z0 = 1.5, Z1 = AIRLOCK_Z, L = Z0 - Z1;

  // ---- the floor: deck plates, a walkway line, hazard stripes at both ends ----
  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#5d6168'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#646870' : '#595d64'; g.fillRect(i * 256 + 3, j * 256 + 3, 250, 250); }
    g.fillStyle = '#3a3d42'; for (let i = 0; i < 3; i++) { g.fillRect(i * 256 - 2, 0, 4, h); g.fillRect(0, i * 256 - 2, w, 4); }
    g.fillStyle = '#7a7e86'; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (const [a, b] of [[14, 14], [242, 14], [14, 242], [242, 242]]) { g.beginPath(); g.arc(i * 256 + a, j * 256 + b, 5, 0, 6.3); g.fill(); }
    // tread dots
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 30; y < h; y += 22) for (let x = 30; x < w; x += 22) { g.fillRect(x, y, 8, 3); }
  }, [4, L / 2]);
  const floor = add(new THREE.Mesh(new THREE.PlaneGeometry(8, L), std(0xffffff, 0.45, 0.35, { map: floorTex })));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (Z0 + Z1) / 2);
  const lineM = std(0x2a7bd6, 0.5, 0, { emissive: new THREE.Color(0x1a5aaa), emissiveIntensity: 0.6 });
  for (const x of [-1.6, 1.6]) { const l = add(new THREE.Mesh(new THREE.PlaneGeometry(0.08, L), lineM)); l.rotation.x = -Math.PI / 2; l.position.set(x, 0.004, (Z0 + Z1) / 2); }
  const hazTex = canvasTex(512, 64, (g, w, h) => stripes(g, 0, 0, w, h, 12));
  for (const z of [AIRLOCK_Z + 1.2, -6.8]) { const hz = add(new THREE.Mesh(new THREE.PlaneGeometry(8, 0.5), std(0xffffff, 0.6, 0, { map: hazTex }))); hz.rotation.x = -Math.PI / 2; hz.position.set(0, 0.005, z); }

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
    const t = wallM.map; // (one texture; repeat by eye)
    add(m, false, true); void t;
  }
  const windowsZ = [];
  for (let z = -8; z > AIRLOCK_Z + 4; z -= 8) windowsZ.push(z);
  for (const x of [-4, 4]) {
    let zc = Z0;
    const holes = [];
    for (const z of windowsZ) holes.push([z + 0.9, z - 0.9, 1.15, 2.55]);
    if (x < 0) holes.push([HATCH.z + 0.8, HATCH.z - 0.8, 0, 2.5]);
    holes.sort((a, b) => b[0] - a[0]);
    for (const [za, zb, y0, y1] of holes) {
      wallStrip(x, zc, za, 0, WH);
      wallStrip(x, za, zb, 0, y0); wallStrip(x, za, zb, y1, WH);
      if (y0 > 0) {
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(za - zb, y1 - y0), glassM); gl.rotation.y = Math.PI / 2; gl.position.set(x + Math.sign(x) * 0.12, (y0 + y1) / 2, (za + zb) / 2); add(gl);
        for (const [w, h, px, py] of [[0.1, y1 - y0 + 0.1, za, (y0 + y1) / 2], [0.1, y1 - y0 + 0.1, zb, (y0 + y1) / 2]]) {
          const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, w), winFrameM); f.position.set(x, py, px); add(f); }
        for (const yy of [y0, y1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, za - zb), winFrameM); f.position.set(x, yy, (za + zb) / 2); add(f); }
      }
      zc = zb;
    }
    wallStrip(x, zc, Z1, 0, WH);
    // pipes along the wall: two high, one low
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
  // a few real lights along the corridor (they go out with their sections)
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
  function screen(x, y, z, w, h, ry, seed) {
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: screenTex(seed), emissiveIntensity: 1.3, roughness: 0.2 });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); s.position.set(x, y, z); s.rotation.y = ry; add(s);
    const f = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, h + 0.08, 0.05), archM); f.position.set(x, y, z); f.rotation.y = ry; f.translateZ(-0.03); add(f);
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
  // along the left wall (x < 0) and right wall, avoiding the stations
  const busy = [
    ['crate', -3.3, -7.5], ['console', -3.25, -12, Math.PI / 2], ['crate', -3.3, -17], ['crate', -3.4, -19.5], ['console', -3.25, -32, Math.PI / 2],
    ['crate', -3.3, -36], ['crate', -3.3, -44], ['console', -3.25, -49, Math.PI / 2], ['crate', -3.3, -54], ['crate', -3.4, -57.5],
    ['console', 3.25, -6, -Math.PI / 2], ['crate', 3.3, -13.5], ['crate', 3.4, -16], ['console', 3.25, -21, -Math.PI / 2], ['crate', 3.3, -25],
    ['console', 3.25, -30.5, -Math.PI / 2], ['crate', 3.3, -34.5], ['crate', 3.3, -47], ['console', 3.25, -52, -Math.PI / 2], ['crate', 3.3, -56.5],
  ];
  for (const b of busy) {
    if (b[0] === 'crate') { const s = 0.8 + R() * 0.35; crate(b[1], 0, b[2], s, R() < 0.5 ? 0 : 1); if (R() < 0.6) crate(b[1] + (R() - 0.5) * 0.2, s, b[2] + (R() - 0.5) * 0.2, 0.55 + R() * 0.2, R() < 0.5 ? 0 : 1); }
    else console1(b[1], b[2], b[3], Math.round(R() * 100));
  }
  // wall screens high on the walls, between windows
  for (let z = -4; z > AIRLOCK_Z + 3; z -= 8) { screen(-3.84, 2.15, z, 1.2, 0.7, Math.PI / 2, Math.round(z * 7)); screen(3.84, 2.15, z - 4, 1.2, 0.7, -Math.PI / 2, Math.round(z * 3)); }
  // cable trays hanging under the roof
  for (const x of [-3.3, 3.3]) { const tr = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, L), std(0x50565e, 0.5, 0.5)); tr.position.set(x, 3.6, (Z0 + Z1) / 2); add(tr); }

  // ---- the far bulkhead and the airlock (open: the Keis pour out of it) ----
  {
    const bh = new THREE.Group(); group.add(bh);
    const bm = std(0xbfc3c9, 0.5, 0.2);
    const parts = [[-4, -1.35, 0, WH], [1.35, 4, 0, WH], [-1.35, 1.35, 2.9, WH]];
    for (const [x0, x1, y0, y1] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.5), bm); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, AIRLOCK_Z); m.receiveShadow = true; bh.add(m); }
    const doorFrame = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.12, 8, 4, Math.PI), std(0x2b2e33, 0.4, 0.5)); doorFrame.rotation.z = 0; doorFrame.scale.set(1, 1.95, 1); doorFrame.position.set(0, 0, AIRLOCK_Z + 0.26); bh.add(doorFrame);
    const hz = canvasTex(512, 64, (g, w, h) => stripes(g, 0, 0, w, h, 12));
    for (const [x, w] of [[-1.55, 0.3], [1.55, 0.3]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.9), std(0xffffff, 0.6, 0, { map: hz })); s.position.set(x, 1.45, AIRLOCK_Z + 0.26); bh.add(s); }
    const inner = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.9, 6), new THREE.MeshStandardMaterial({ color: 0x1a1410, roughness: 0.8, side: THREE.BackSide, emissive: new THREE.Color(0.5, 0.3, 0.05), emissiveIntensity: 0.25 }));
    inner.position.set(0, 1.45, AIRLOCK_Z - 3.2); bh.add(inner);
    const sign = canvasTex(1024, 192, (g, w, h) => { g.fillStyle = '#0b3d91'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 104px Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('JUPITER 2011', w / 2, h / 2 + 4); g.fillStyle = '#fc3d21'; g.fillRect(0, h - 14, w, 14); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), new THREE.MeshStandardMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.55, roughness: 0.4 }));
    sg.position.set(0, 2.55 + 0.5, AIRLOCK_Z + 0.27); sg.position.y = 2.95 - 0.0; sg.scale.setScalar(0.62); bh.add(sg);
    const gable = new THREE.Mesh(new THREE.CircleGeometry(4.0, 40, 0, Math.PI), glassM); gable.scale.set(1, RISE / 4, 1); gable.position.set(0, WH, AIRLOCK_Z); add(gable);
  }
  // ---- Joe's supply lockers: a bank out from the right wall ----
  {
    const lt = canvasTex(512, 256, (g, w, h) => { g.fillStyle = '#4f6f8f'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6; i++) { g.strokeStyle = '#2d4258'; g.lineWidth = 6; g.strokeRect(i * w / 6 + 4, 6, w / 6 - 8, h - 12);
        g.fillStyle = '#2d4258'; for (let k = 0; k < 5; k++) g.fillRect(i * w / 6 + 18, 20 + k * 9, w / 6 - 36, 4);
        g.fillStyle = '#d8dde3'; g.fillRect(i * w / 6 + w / 6 - 22, h / 2 - 16, 8, 32);
        g.fillStyle = '#ffffff'; g.font = 'bold 18px Arial'; g.fillText('S-' + (11 + i), i * w / 6 + 16, h - 30); } });
    const lm = std(0xffffff, 0.45, 0.4, { map: lt });
    const lk = new THREE.Mesh(new THREE.BoxGeometry(LOCKERS.x1 - LOCKERS.x0, 2.2, 0.6), [std(0x3d5670, 0.5, 0.4), std(0x3d5670, 0.5, 0.4), std(0x3d5670, 0.5, 0.4), std(0x3d5670, 0.5, 0.4), lm, lm]);
    lk.position.set((LOCKERS.x0 + LOCKERS.x1) / 2, 1.1, LOCKERS.z); add(lk, true);
    // (no box in front of the lockers: Joe dives and crouches there and the Kei comes round that end)
  }
  // ---- the half bulkhead with the big window, Kreek's radio under it (it slams down when the window bursts) ----
  const bulk = new THREE.Group(); bulk.position.set(0, 0, BULK.z + 0.12); group.add(bulk);
  const WX0 = BULK.x0 + 0.25, WX1 = BULK.x1 - 0.22, WY0 = 1.3, WY1 = 3.05, BH = 3.4;
  {
    const bm = std(0xc4c8ce, 0.5, 0.25, { map: wallTex });
    for (const [x0, x1, y0, y1] of [[BULK.x0, WX0, 0, BH], [WX1, BULK.x1, 0, BH], [WX0, WX1, 0, WY0], [WX0, WX1, WY1, BH]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.24), bm); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0); m.castShadow = true; m.receiveShadow = true; bulk.add(m); }
    const fr = std(0x22252a, 0.4, 0.6);
    for (const [w, h, x, y] of [[WX1 - WX0 + 0.16, 0.12, (WX0 + WX1) / 2, WY0], [WX1 - WX0 + 0.16, 0.12, (WX0 + WX1) / 2, WY1], [0.12, WY1 - WY0, WX0, (WY0 + WY1) / 2], [0.12, WY1 - WY0, WX1, (WY0 + WY1) / 2], [0.06, WY1 - WY0, (WX0 + WX1) / 2, (WY0 + WY1) / 2]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.32), fr); f.position.set(x, y, 0); bulk.add(f); }
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(WX1 - WX0, WY1 - WY0), new THREE.MeshStandardMaterial({ color: 0xa8c8e0, roughness: 0.03, metalness: 0.9, transparent: true, opacity: 0.22, depthWrite: false }));
    pane.position.set((WX0 + WX1) / 2, (WY0 + WY1) / 2, 0.05); bulk.add(pane); bulk.userData.pane = pane;
    const lab = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#c4c8ce'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b2430'; g.font = 'bold 56px Arial'; g.textAlign = 'center'; g.fillText('COMMS', w / 2, 64); });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.26), std(0xffffff, 0.6, 0, { map: lab })); lb.position.set((WX0 + WX1) / 2, 3.22, 0.13); bulk.add(lb);
  }
  // the radio console (stays put)
  {
    const rc = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1.0, 0.6, 3, 0.05), std(0x9aa0a8, 0.5, 0.3)); rc.position.set((WX0 + WX1) / 2, 0.5, BULK.z + 0.55); add(rc, true);
    const s1 = screen((WX0 + WX1) / 2 - 0.5, 1.22, BULK.z + 0.7, 0.7, 0.4, 0, 77); s1.rotation.x = -0.6; s1.position.y = 1.08;
    const s2 = screen((WX0 + WX1) / 2 + 0.5, 1.22, BULK.z + 0.7, 0.7, 0.4, 0, 78); s2.rotation.x = -0.6; s2.position.y = 1.08;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), archM); ant.position.set(WX0 + 0.1, 1.4, BULK.z + 0.5); add(ant);
  }
  // ---- beside you: the emergency locker (the blaster) and the escape pod's hatch ----
  const emer = new THREE.Group(); group.add(emer);
  {
    const et = canvasTex(256, 384, (g, w, h) => { g.fillStyle = '#c8241c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 30px Arial Black, Arial'; g.textAlign = 'center';
      g.fillText('EMERGENCY', w / 2, 60); g.fillText('ONLY', w / 2, 100); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28); stripes(g, 30, h - 80, w - 60, 40, 5); });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, 0.9), std(0x8a1812, 0.5, 0.2)); box.position.set(-3.85, 1.4, -5.6); emer.add(box);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.3), std(0xffffff, 0.5, 0.1, { map: et })); door.position.set(-3.69, 1.4, -5.6); door.rotation.y = Math.PI / 2;
    const hinge = new THREE.Group(); hinge.position.set(-3.69, 0, -5.15); door.position.set(0, 1.4, -0.45); hinge.add(door); emer.add(hinge); emer.userData.hinge = hinge;
  }
  const pod = new THREE.Group(); group.add(pod);
  {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.12, 12, 40), std(0xf2c200, 0.5, 0.3)); frame.rotation.y = Math.PI / 2; frame.position.set(HATCH.x + 0.02, 1.25, HATCH.z); frame.scale.set(1, 1.45, 1); pod.add(frame);
    const hzT = canvasTex(256, 64, (g, w, h) => stripes(g, 0, 0, w, h, 6));
    const lab = canvasTex(512, 96, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2c200'; g.font = 'bold 54px Arial Black, Arial'; g.textAlign = 'center'; g.fillText('ESCAPE POD', w / 2, 66); });
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.26), std(0xffffff, 0.5, 0, { map: lab, emissive: 0xffffff, emissiveMap: lab, emissiveIntensity: 0.4 })); lb.rotation.y = Math.PI / 2; lb.position.set(HATCH.x + 0.13, 2.75, HATCH.z); pod.add(lb);
    // the pod's lit inside (a short white cylinder going out from the wall)
    const inside = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.2, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.6, side: THREE.BackSide, emissive: new THREE.Color(0.35, 0.45, 0.6), emissiveIntensity: 0.6 }));
    inside.rotation.z = Math.PI / 2; inside.position.set(HATCH.x - 1.2, 1.3, HATCH.z); inside.scale.set(1, 1, 1.2); pod.add(inside);
    const back = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshStandardMaterial({ color: 0x9fb0c4, emissive: new THREE.Color(0.2, 0.3, 0.45), emissiveIntensity: 0.6 })); back.rotation.y = Math.PI / 2; back.position.set(HATCH.x - 2.3, 1.3, HATCH.z); pod.add(back);
    const podL = new THREE.PointLight(0xcfe0ff, 3.0, 4, 1.5); podL.position.set(HATCH.x - 1.2, 2.0, HATCH.z); pod.add(podL); pod.userData.light = podL;
    // the round door: slides along the wall from beside the hatch (open) to over it (shut); a porthole in it
    const door = new THREE.Group(); pod.add(door); pod.userData.door = door;
    const dShape = new THREE.Shape(); dShape.absellipse(0, 0, 0.82, 1.2, 0, Math.PI * 2);
    const hole = new THREE.Path(); hole.absarc(0, 0.5, 0.36, 0, Math.PI * 2, true); dShape.holes.push(hole);
    const dg = new THREE.ExtrudeGeometry(dShape, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 32 });
    const dm = new THREE.Mesh(dg, std(0xd6d9de, 0.45, 0.4)); dm.castShadow = true; door.add(dm);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.045, 8, 28), std(0x30343a, 0.4, 0.6)); ring.position.set(0, 0.5, 0.12); door.add(ring);
    const pg = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), new THREE.MeshStandardMaterial({ color: 0xa8c8e0, roughness: 0.02, metalness: 0.9, transparent: true, opacity: 0.12, depthWrite: false })); pg.position.set(0, 0.5, 0.06); door.add(pg);
    const st = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.18), std(0xffffff, 0.6, 0, { map: hzT })); st.position.set(0, -0.75, 0.14); door.add(st);
    door.rotation.y = Math.PI / 2;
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
    group, bulk, pod, emer, sections, PL, beacons, redL, screens,
    frame(v, s) {
      // the ceiling lights go out once the swarm has passed a section (the far third goes dark 3-5 s, then on as they come)
      const front = s.front;
      for (const sc of sections) {
        // (dark once the front is ~5 m past it: the front itself stays lit, the river behind it goes dark)
        let k = 1 - smooth(4.0, 6.0, front - sc.z);
        // a flicker as it dies
        const f = (k > 0.05 && k < 0.95) ? (Math.sin(v * 60 + sc.z) > 0 ? 1 : 0.3) : 1;
        sc.k = k * f;
        sc.mat.emissiveIntensity = 2.6 * sc.k + 0.02;
      }
      for (const L of PL) {
        let k = 0; for (const sc of sections) if (Math.abs(sc.z - L.z) < 4) k = Math.max(k, sc.k);
        L.p.intensity = 6.0 * k;
      }
      // the alarm: beacons switch on far to near (9.0 -> 10.0) and spin
      for (const b of beacons) {
        const on = smooth(B.alarm + (b.z - AIRLOCK_Z) / -62 * -1.0 + 1.0 - 1.0, B.alarm + (b.z - AIRLOCK_Z) / 62 * 1.0 + 0.15, v);
        const t0 = B.alarm + (b.z - AIRLOCK_Z) / 62 * 1.0;
        const k = smooth(t0, t0 + 0.15, v);
        b.dome.material.emissive.setRGB(1.0, 0.1, 0.05); b.dome.material.emissiveIntensity = 3.0 * k;
        b.piv.rotation.y = v * 5.0 + b.z;
        b.beam.material.opacity = 0.09 * k;
        void on;
      }
      for (const L of redL) { const t0 = B.alarm + (L.z - AIRLOCK_Z) / 62 * 1.0; L.p.intensity = 6.0 * smooth(t0, t0 + 0.2, v) * (0.55 + 0.45 * Math.sin(v * 5.0 + L.z)); }
      // the bulkhead slams down when the window bursts
      const fall = smooth(B.burst, B.burst + 0.55, v);
      bulk.rotation.x = (Math.PI / 2 - 0.08) * fall * fall;
      bulk.userData.pane.visible = v < B.burst;
      // the emergency locker's door swings open (36.0)
      emer.userData.hinge.rotation.y = -1.9 * smooth(35.85, 36.15, v);
      // the hatch door: open (beside the hatch) until 45.2, then it slams over the hatch
      const d = pod.userData.door;
      const sh = smooth(B.slam - 0.18, B.slam, v);
      d.position.set(HATCH.x + 0.14, 1.25, lerp(HATCH.z + 1.75, HATCH.z, sh));
      // the launch: the pod's light flares white-orange, then is gone
      const L = pod.userData.light;
      L.intensity = 3.0 + 60 * smooth(B.launch - 0.05, B.launch + 0.05, v) * (1 - smooth(B.launch + 0.25, B.launch + 0.6, v));
      L.color.setRGB(1, lerp(0.9, 0.7, smooth(B.launch, B.launch + 0.1, v)), lerp(1.0, 0.5, smooth(B.launch, B.launch + 0.1, v)));
    },
  };
}
