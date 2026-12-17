// The stadium: the pitch (mown stripes, lines), the two side stands (stepped concrete, seats near you, the aisle you stand at the top
// of), the far stand's roof with its floodlight strip and the big screen on it, the four floodlight masts, the LED ad boards and the
// dugouts, and the city's towers behind the far stand. The far stand's crowd is drawn per row in crowdfar.js.
// The parts that move in events.js (the roof's sections, the masts, the screen, the dugouts) are returned as groups with pivots.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PITCH, APRON, ROWS, RUN, RISE, ROW1_Y, NEAR, FAR, rowY, nearRowZ, farRowZ, FAR_BACK_Z, NEAR_BACK_Z, ROOF, roofY, NROOF,
  AISLE, CAM_ROW, CAM0, MASTS, SCREEN, DUGOUTS, BOARD_Z, TOWERS, farOut, EAST, QUAY_X, SEA_Y } from './layout.js';
import { rng } from './util.js';
import { SKY_GLSL } from './sky.js';

export const SU = {
  uTime: { value: 0 }, uFarLights: { value: 1 }, uMoonL: { value: 0 }, uSkyL: { value: 0 }, uV: { value: 0 },
  uScreen: { value: 0 }, uScreenOn: { value: 1 }, uScreenGlitch: { value: 0 }, uBoards: { value: 1 }, uCityK: { value: 1 },
  uWall: { value: 1e9 }, uEast: { value: new THREE.Vector2(EAST[0], EAST[2]) }, uCam0: { value: new THREE.Vector2(CAM0.x, CAM0.z) },
};

// the stand's side profile (z, y) for row 1 at zFront, rows going toward dir (+1 near stand, -1 far stand)
function standGeometry(zFront, dir, x0, x1, backH) {
  const pts = [];
  pts.push([zFront, 0]);
  for (let k = 1; k <= ROWS; k++) {
    const za = zFront + dir * (k - 1) * RUN, zb = zFront + dir * k * RUN, y = rowY(k);
    pts.push([za, y], [zb, y]);
  }
  const zBack = zFront + dir * ROWS * RUN;
  pts.push([zBack, backH], [zBack + dir * 0.6, backH], [zBack + dir * 0.6, 0]);
  const shape = new THREE.Shape();
  // (the shape must wind the same way for both stands)
  const P = dir > 0 ? pts : pts.slice().reverse();
  shape.moveTo(P[0][0], P[0][1]);
  for (let i = 1; i < P.length; i++) shape.lineTo(P[i][0], P[i][1]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false });
  g.rotateY(-Math.PI / 2);
  g.translate(x1, 0, 0);
  return g;
}

function pitchTexture() {
  const cv = document.createElement('canvas');
  const W = 2048, H = 1344;                                  // 128 x 84 m: x -64..64, z -112..-28
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const sx = W / 128, sz = H / 84;
  const X = (x) => (x + 64) * sx, Z = (z) => (z + 112) * sz;
  // grass: mown stripes across the pitch (5.25 m bands along x)
  for (let i = 0; i < 26; i++) {
    g.fillStyle = i % 2 ? '#3f8a2e' : '#4f9c38';
    g.fillRect(X(-64 + i * 5.25), 0, 5.25 * sx + 1, H);
  }
  // a little mottling
  const R = rng(4);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,50,10' : '120,170,80'},${0.05 + R() * 0.06})`; g.fillRect(R() * W, R() * H, 2 + R() * 6, 2 + R() * 6); }
  // the lines
  g.strokeStyle = 'rgba(245,245,235,0.95)'; g.lineWidth = 0.12 * sx * 1.4;
  g.strokeRect(X(PITCH.x0), Z(PITCH.z0), (PITCH.x1 - PITCH.x0) * sx, (PITCH.z1 - PITCH.z0) * sz);
  g.beginPath(); g.moveTo(X(0), Z(PITCH.z0)); g.lineTo(X(0), Z(PITCH.z1)); g.stroke();
  g.beginPath(); g.ellipse(X(0), Z(-70), 9.15 * sx, 9.15 * sz, 0, 0, Math.PI * 2); g.stroke();
  for (const sd of [-1, 1]) {
    const gx = sd > 0 ? PITCH.x1 : PITCH.x0;
    g.strokeRect(Math.min(X(gx), X(gx - sd * 16.5)), Z(-70 - 20.16), 16.5 * sx, 40.32 * sz);
    g.strokeRect(Math.min(X(gx), X(gx - sd * 5.5)), Z(-70 - 9.16), 5.5 * sx, 18.32 * sz);
  }
  // the apron round it: darker, worn
  g.fillStyle = '#2f5a26';
  g.fillRect(0, 0, W, Z(PITCH.z0) - 2 * sz); g.fillRect(0, Z(PITCH.z1) + 2 * sz, W, H);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

const towerVert = /* glsl */ `
attribute vec4 aT; varying vec3 vP; varying vec3 vN; varying vec4 vT; varying vec3 vLoc; varying vec3 vScale;
void main() {
  vT = aT;
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vP = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
  vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLoc = (position + vec3(0.0, 0.5, 0.0)) * vScale;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const towerFrag = /* glsl */ `
uniform float uV; uniform float uMoonL; uniform float uSkyL; uniform float uCityK; uniform float uWall; uniform vec2 uEast; uniform vec2 uCam0;
varying vec3 vP; varying vec3 vN; varying vec4 vT; varying vec3 vLoc; varying vec3 vScale;
float h21(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
void main() {
  // windows: 3.6 m floors, 3 m bays on each face
  vec3 n = abs(vN);
  float u = n.x > 0.5 ? vLoc.z : vLoc.x;
  vec2 cell = vec2(u / 3.0, vLoc.y / 3.6);
  vec2 ci = floor(cell), f = fract(cell);
  float lit = step(0.42, h21(ci + vT.z * 91.0));
  float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.85);
  // (far off a window is under a pixel: blend to the average)
  float fw = max(fwidth(cell.x), fwidth(cell.y));
  float wk = mix(win * lit, 0.38 * 0.42 + 0.2, smoothstep(0.35, 0.9, fw));
  float on = 1.0 - step(vT.x, uV);
  vec3 wc = mix(vec3(1.0, 0.78, 0.5), vec3(0.75, 0.85, 1.0), step(0.6, h21(ci * 1.7 + 3.0)));
  vec3 wall = mix(vec3(0.05, 0.06, 0.08), vec3(0.09, 0.1, 0.12), vT.y);
  vec3 c = wall * (0.12 + 0.9 * uSkyL + 0.25 * uMoonL * max(-vN.z, 0.0) * 0.4);
  c += wc * wk * 1.4 * on * uCityK;
  // the wall: each tower lit orange as it comes, then gone
  float dw = dot(vP.xz - uCam0, uEast) - uWall * 1000.0;
  if (dw > 0.0) discard;
  c += vec3(2.2, 0.85, 0.25) * exp(dw / 350.0) * step(uWall, 40.0) * (0.6 + 0.4 * smoothstep(0.0, 40.0, vLoc.y));
  gl_FragColor = vec4(c, 1.0);
}`;

// the big screen: the match feed, then (0:03) the broadcast close-up of the Moon, glitching as it falls
const screenFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform float uScreen; uniform float uScreenOn; uniform float uScreenGlitch; uniform vec3 uCamDir; uniform vec3 uCamUp;
${SKY_GLSL}
void main() {
  vec2 q = vUv;
  vec3 c;
  // the match: green pitch, a few players, the score bar
  vec2 pq = vec2(q.x + uT * 0.04, q.y);
  vec3 match = mix(vec3(0.16, 0.5, 0.14), vec3(0.22, 0.6, 0.18), step(0.5, fract(pq.x * 6.0)));
  match = mix(match, vec3(0.95), (1.0 - smoothstep(0.004, 0.008, abs(fract(pq.x * 1.5) - 0.5) * 0.3)) * step(q.y, 0.85));
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    vec2 pp = vec2(fract(0.08 + fi * 0.103 + 0.05 * sin(uT * (0.7 + fi * 0.13) + fi)), 0.18 + 0.06 * fi + 0.03 * sin(uT * 1.1 + fi * 2.0));
    float body = step(abs(q.x - pp.x), 0.012) * step(abs(q.y - pp.y - 0.03), 0.035);
    match = mix(match, i < 5 ? vec3(0.85, 0.08, 0.08) : vec3(0.97), body);
  }
  match = mix(match, vec3(1.0), step(length((q - vec2(fract(0.5 + 0.2 * sin(uT * 0.9)), 0.45)) * vec2(1.78, 1.0)), 0.012));
  match = mix(match, vec3(0.04, 0.05, 0.12), step(0.87, q.y) * step(0.04, q.x) * step(q.x, 0.42) * step(q.y, 0.95));
  match = mix(match, vec3(1.0), step(0.9, q.y) * step(q.y, 0.92) * step(0.06, q.x) * step(q.x, 0.4) * step(0.5, fract(q.x * 40.0)));
  // the Moon close-up: a camera aimed at it with a long lens
  vec3 rt = normalize(cross(uCamDir, uCamUp)), up = cross(rt, uCamDir);
  vec2 s = (q - 0.5) * vec2(1.78, 1.0) * 0.13;
  vec3 v = normalize(uCamDir + rt * s.x + up * s.y);
  float hd;
  vec3 moon = skyCol(v, 1.0, hd);
  c = mix(match, moon * 1.1, uScreen);
  // LED pixels and scan lines
  vec2 px = fract(q * vec2(260.0, 146.0));
  c *= 0.75 + 0.25 * step(0.2, px.x) * step(0.2, px.y);
  // the glitch as it tears off
  if (uScreenGlitch > 0.0) {
    float band = step(0.6, fract(sin(floor(q.y * 18.0) * 43.1 + floor(uT * 20.0) * 7.3) * 4375.5));
    c = mix(c, vec3(band * 0.9, band * 0.3, 0.9 * (1.0 - band)), uScreenGlitch * 0.7 * band);
  }
  gl_FragColor = vec4(c * uScreenOn * 1.6, 1.0);
}`;


// ---- a lattice beam along local +z (length L, depth H, width W): two chords top and bottom on each side, posts and diagonals ----
function latticeGeo(L, H, W, n, t = 0.16) {
  const g = [];
  const bar = (a, b) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = new THREE.BoxGeometry(t, t, len);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize());
    m.applyQuaternion(q); m.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    g.push(m);
  };
  for (const x of W > 0 ? [-W / 2, W / 2] : [0]) {
    const P = (z, y) => new THREE.Vector3(x, y, z);
    bar(P(0, 0), P(L, 0)); bar(P(0, -H), P(L, -H));
    for (let i = 0; i <= n; i++) { const z = L * i / n; bar(P(z, 0), P(z, -H)); if (i < n) bar(P(z, (i % 2) ? 0 : -H), P(L * (i + 1) / n, (i % 2) ? -H : 0)); }
  }
  if (W > 0) for (let i = 0; i <= n; i += 2) { const z = L * i / n; bar(new THREE.Vector3(-W / 2, 0, z), new THREE.Vector3(W / 2, 0, z)); }
  return mergeGeometries(g);
}
// ---- a lattice tower: 4 legs tapering from b0 to b1, braced every `step` m; height h ----
function towerGeo(h, b0, b1, step, t = 0.18) {
  const g = [];
  const bar = (a, b) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const m = new THREE.BoxGeometry(t, len, t);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    m.applyQuaternion(q); m.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    g.push(m);
  };
  const half = (y) => (b0 + (b1 - b0) * y / h) / 2;
  const C = (sx, sz, y) => new THREE.Vector3(sx * half(y), y, sz * half(y));
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of corners) bar(C(sx, sz, 0), C(sx, sz, h));
  for (let y = 0; y < h - 0.01; y += step) {
    const y1 = Math.min(h, y + step);
    for (let k = 0; k < 4; k++) {
      const [ax, az] = corners[k], [bx, bz] = corners[(k + 1) % 4];
      bar(C(ax, az, y1), C(bx, bz, y1));
      bar(C(ax, az, y), C(bx, bz, y1)); bar(C(bx, bz, y), C(ax, az, y1));
    }
  }
  return mergeGeometries(g);
}

export function makeStadium(scene, ctx) {
  const parts = { roofSecs: [], masts: [], screen: null, dugouts: [], boards: null, lamps: [], columns: [] };
  const conc = new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 0.92 });
  const concD = new THREE.MeshStandardMaterial({ color: 0x5f5d5a, roughness: 0.95 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.45, metalness: 0.5 });
  const steelD = new THREE.MeshStandardMaterial({ color: 0x6c7076, roughness: 0.55, metalness: 0.4 });
  // ---- the pitch, the ground round it (up to the quay's edge at the open end) ----
  {
    const g = new THREE.PlaneGeometry(128, 84).rotateX(-Math.PI / 2).translate(0, 0, -70);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.95 }));
    m.receiveShadow = true; scene.add(m);
    const g2 = new THREE.PlaneGeometry(500, 600).rotateX(-Math.PI / 2).translate(QUAY_X + 250, -0.02, -70);
    const m2 = new THREE.Mesh(g2, concD); m2.receiveShadow = true; scene.add(m2);
    // the quay's edge down to the harbour
    const qe = new THREE.Mesh(new THREE.BoxGeometry(1.2, 4, 600), new THREE.MeshStandardMaterial({ color: 0x4a4844, roughness: 0.95 }));
    qe.position.set(QUAY_X - 0.6, SEA_Y + 0.5, -70); scene.add(qe);
    // bollards and a railing along the quay
    const rl = [];
    for (let z = -170; z < 30; z += 2.5) rl.push(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 5).translate(QUAY_X + 0.4, 0.55, z));
    rl.push(new THREE.BoxGeometry(0.06, 0.06, 200).translate(QUAY_X + 0.4, 1.1, -70));
    scene.add(new THREE.Mesh(mergeGeometries(rl), steel));
  }
  // ---- the two side stands ----
  {
    const nearG = standGeometry(NEAR.z1, 1, NEAR.x0, NEAR.x1, rowY(ROWS) + 2.5);
    const farG = standGeometry(FAR.z1, -1, FAR.x0, FAR.x1, rowY(ROWS) + 4.5);
    for (const g of [nearG, farG]) { const m = new THREE.Mesh(g, conc); m.receiveShadow = true; m.castShadow = true; scene.add(m); }
    const bw = new THREE.Mesh(new THREE.BoxGeometry(FAR.x1 - FAR.x0 + 4, 30, 1.2), new THREE.MeshStandardMaterial({ color: 0x1c1c20, roughness: 0.95 }));
    bw.position.set(0, 15, FAR_BACK_Z - 1.4); scene.add(bw);
    for (const sd of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.BoxGeometry(1.2, 24, ROWS * RUN + 6), conc);
      ew.position.set(sd * (FAR.x1 + 0.6), 12, FAR.z1 - ROWS * RUN / 2 - 2); ew.castShadow = true; scene.add(ew);
      const nw = new THREE.Mesh(new THREE.BoxGeometry(1.2, 22, ROWS * RUN + 2), conc);
      nw.position.set(sd * (NEAR.x1 + 0.6), 11, NEAR.z1 + ROWS * RUN / 2 + 0.5); scene.add(nw);
    }
    const re = new THREE.Mesh(new THREE.BoxGeometry(30, 20, 150), concD);
    re.position.set(82, 10, -70); scene.add(re);
    // a stair tower and a sign on the far stand's open end (so its end reads as a stand)
    const st = new THREE.Mesh(new THREE.BoxGeometry(6, 24, 8), new THREE.MeshStandardMaterial({ color: 0x3d4148, roughness: 0.8 }));
    st.position.set(FAR.x0 - 4, 12, FAR.z1 - 20); scene.add(st);
  }
  // ---- seats round you (blue, rows 1-16) and empty seats along the far stand's front (they show when people move) ----
  {
    const sg = mergeGeometries([new THREE.BoxGeometry(0.44, 0.08, 0.4).translate(0, 0.42, 0.05), new THREE.BoxGeometry(0.44, 0.42, 0.06).translate(0, 0.62, 0.26)]);
    const list = [];
    for (let k = 1; k <= 18; k++) for (let x = 4.25; x <= 56; x += 0.5) { if (x > AISLE.x0 - 0.2 && x < AISLE.x1 + 0.2) continue; list.push([x, rowY(k), nearRowZ(k) + 0.12, 0]); }
    for (let k = 1; k <= 6; k++) for (let x = -63.5; x <= -10; x += 0.5) list.push([x, rowY(k), farRowZ(k) - 0.12, 1]);
    const im = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: 0x1d4f9a, roughness: 0.6 }), list.length);
    const m4 = new THREE.Matrix4(), rY = new THREE.Matrix4().makeRotationY(Math.PI);
    list.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); if (p[3]) m4.multiply(rY); im.setMatrixAt(i, m4); });
    im.receiveShadow = true; scene.add(im);
    // the aisle beside you: a half step on each row's back half, yellow edges, handrails
    const steps = [], edges = [];
    const ax = (AISLE.x0 + AISLE.x1) / 2, aw = AISLE.x1 - AISLE.x0;
    for (let k = 1; k <= ROWS; k++) {
      steps.push(new THREE.BoxGeometry(aw, RISE / 2, RUN / 2).translate(ax, rowY(k) + RISE / 4, nearRowZ(k) + RUN / 4));
      for (const dz of [-RUN / 2, 0]) edges.push(new THREE.BoxGeometry(aw, 0.02, 0.06).translate(ax, rowY(k) + (dz < 0 ? 0 : RISE / 2) + 0.011, nearRowZ(k) + dz + 0.03));
    }
    const stm = new THREE.Mesh(mergeGeometries(steps), new THREE.MeshStandardMaterial({ color: 0x9c9890, roughness: 0.9 })); stm.receiveShadow = true; scene.add(stm);
    scene.add(new THREE.Mesh(mergeGeometries(edges), new THREE.MeshStandardMaterial({ color: 0xd8b020, roughness: 0.7 })));
    const rails = [];
    for (const x of [AISLE.x0 - 0.05]) {
      const z0 = nearRowZ(1), z1 = nearRowZ(16), y0 = rowY(1) + 0.95, y1 = rowY(16) + 0.95;
      const L = Math.hypot(z1 - z0, y1 - y0);
      rails.push(new THREE.CylinderGeometry(0.025, 0.025, L, 6).rotateX(Math.PI / 2 - Math.atan2(y1 - y0, z1 - z0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2));
      for (let k = 1; k < 16; k += 3) rails.push(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5).translate(x, rowY(k) + 0.475, nearRowZ(k)));
    }
    scene.add(new THREE.Mesh(mergeGeometries(rails), steel));
    // the near stand's front wall and a glass barrier along it
    const fw = new THREE.Mesh(new THREE.BoxGeometry(NEAR.x1 - NEAR.x0, 1.0, 0.3), concD);
    fw.position.set(0, 0.5, NEAR.z1 - 0.15); scene.add(fw);
  }
  // ---- the far stand's front wall and the LED ad boards ----
  {
    const fw = new THREE.Mesh(new THREE.BoxGeometry(FAR.x1 - FAR.x0, 1.0, 0.3), concD);
    fw.position.set(0, 0.5, FAR.z1 + 0.15); scene.add(fw);
    const bm = new THREE.ShaderMaterial({
      uniforms: SU,
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform float uTime; uniform float uBoards; varying vec2 vUv; varying vec3 vW;
        void main(){ float x = vW.x * 0.12 - uTime * 0.9; float seg = floor(x / 3.0);
          vec3 a = vec3(0.9, 0.12, 0.1), b = vec3(1.0, 0.85, 0.2), c = vec3(0.15, 0.4, 1.0), d = vec3(0.95);
          float k = fract(sin(seg * 12.9) * 437.5); vec3 col = k < 0.25 ? a : k < 0.5 ? b : k < 0.75 ? c : d;
          float txt = step(0.5, fract(vW.x * 1.3 - uTime * 0.9 * 8.0)) * step(0.3, vUv.y) * step(vUv.y, 0.7) * step(0.4, fract(x / 3.0)) * step(fract(x / 3.0), 0.9);
          col = mix(col * 0.55, vec3(1.0), txt * 0.6);
          gl_FragColor = vec4(col * 1.5 * uBoards, 1.0); }`,
    });
    const segs = [];
    for (let x = -51; x <= 51; x += 6) { const b = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.95, 0.15), bm); b.position.set(x, 0.48, BOARD_Z); scene.add(b); segs.push(b); }
    for (let x = -51; x <= 51; x += 6) { const b = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.95, 0.15), bm); b.position.set(x, 0.48, NEAR.z1 - 3.5); scene.add(b); segs.push(b); }
    parts.boards = segs;
  }
  // ---- the dugouts ----
  for (const d of DUGOUTS) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, d.w, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xa8c8e8, roughness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
    shell.position.set(0, 0.2, 0); g.add(shell);
    const base = new THREE.Mesh(new THREE.BoxGeometry(d.w, 0.2, 2.6), concD); base.position.set(0, 0.1, -0.1); g.add(base);
    const seats = new THREE.Mesh(new THREE.BoxGeometry(d.w - 0.4, 0.5, 0.6), new THREE.MeshStandardMaterial({ color: 0xc02020, roughness: 0.6 }));
    seats.position.set(0, 0.45, -0.6); g.add(seats);
    g.position.set(d.x, 0, d.z);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    parts.dugouts.push({ g, d });
  }
  // ---- the far stand's roof: 8 sections, each a sheet on two lattice trusses (seen from below), a fascia with a lamp strip,
  //      held up by a column at each section's front corner; at 0:30 they tear off in truss sections and tumble ----
  {
    const NS = 8, W = (ROOF.x1 - ROOF.x0) / NS;
    const sheetMat = new THREE.MeshStandardMaterial({ color: 0x7a7f86, roughness: 0.7, metalness: 0.3, side: THREE.DoubleSide });
    const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xe4e6ea, roughness: 0.45, metalness: 0.3 });
    const L = Math.hypot(ROOF.zf - ROOF.zb, ROOF.yf - ROOF.yb), tilt = Math.atan2(ROOF.yb - ROOF.yf, ROOF.zf - ROOF.zb);
    const trussG = latticeGeo(L, 2.6, 0, 9, 0.22);
    for (let i = 0; i < NS; i++) {
      const x0 = ROOF.x0 + i * W;
      const pivot = new THREE.Group();
      pivot.position.set(x0 + W / 2, ROOF.yb, ROOF.zb);
      const inner = new THREE.Group();
      inner.rotation.x = -tilt;
      pivot.add(inner);
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.35, L), sheetMat);
      sheet.position.set(0, 0.2, L / 2); sheet.castShadow = true; inner.add(sheet);
      // corrugation lines on the underside (dark stripes front to back)
      for (let k = 0; k < 6; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, L), steelD); r.position.set(-W / 2 + (k + 0.5) * W / 6, -0.02, L / 2); inner.add(r); }
      for (const tx of [-W / 2 + 0.6, W / 2 - 0.6]) { const tr = new THREE.Mesh(trussG, steel); tr.position.set(tx, 0, 0); tr.castShadow = true; inner.add(tr); }
      // cross purlins between the trusses
      for (let k = 0; k <= 4; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(W - 1.2, 0.25, 0.25), steel); p.position.set(0, -2.6, L * k / 4); inner.add(p); }
      const fas = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, ROOF.fascia, 0.5), fasciaMat);
      fas.position.set(0, -ROOF.fascia / 2 + 0.3, L); fas.castShadow = true; inner.add(fas);
      const lampsHere = [];
      for (let k = 0; k < 4; k++) {
        const lx = -W / 2 + (k + 0.5) * W / 4;
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.6, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        lamp.position.set(lx, -ROOF.fascia - 0.1, L - 1.0); inner.add(lamp);
        const L2 = { mesh: lamp, sec: i, x: x0 + W / 2 + lx, on: 1 };
        parts.lamps.push(L2); lampsHere.push(L2);
      }
      scene.add(pivot);
      parts.roofSecs.push({ pivot, inner, i, x: x0 + W / 2, W, L, tilt, y0: ROOF.yb, lamps: lampsHere });
    }
    // the columns: one at each section boundary, from the front rows up to the roof's front edge
    for (let i = 0; i <= NS; i++) {
      const x = ROOF.x0 + i * W;
      const c = new THREE.Group();
      const zc = ROOF.zf + 0.6, yTop = ROOF.yf - 0.4;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.7, yTop - rowY(2), 0.7), steel);
      col.position.set(0, (yTop - rowY(2)) / 2, 0); col.castShadow = true; c.add(col);
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 9), steel);
      brace.position.set(0, yTop - rowY(2) - 3, -4.2); brace.rotation.x = 0.6; c.add(brace);
      c.position.set(x, rowY(2), zc - 1.6);
      scene.add(c);
      parts.columns.push({ g: c, x, i });
    }
  }
  // ---- the floodlight masts: lattice towers with a bank of lamps; mast 1 buckles at 24 m, mast 2 falls from its base ----
  {
    for (const M of MASTS) {
      const pivot = new THREE.Group();
      pivot.position.set(M.x, 0, M.z);
      const kink = M.falls === 'mast1' ? 24 : 0;
      const b0 = 4.2, b1 = 1.6, half = (y) => b0 + (b1 - b0) * y / M.h;
      if (kink) { const low = new THREE.Mesh(towerGeo(kink, b0, half(kink), 3.0), steel); low.castShadow = true; pivot.add(low); }
      const top = new THREE.Group(); top.position.set(0, kink, 0); pivot.add(top);
      const up = new THREE.Mesh(towerGeo(M.h - kink, half(kink), b1, 3.0), steel); up.castShadow = true; top.add(up);
      // the head: a steel frame with a platform and 4 x 6 lamps, tilted down at the pitch
      const head = new THREE.Group();
      head.position.set(0, M.h - kink + 3.2, 0);
      head.lookAt(new THREE.Vector3(-M.x * 0.5, -60, -70 - M.z).add(head.position).add(new THREE.Vector3(M.x, 0, M.z)));
      top.add(head);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(12, 6.6, 0.8), steelD); head.add(frame);
      const plat = new THREE.Mesh(new THREE.BoxGeometry(12, 0.25, 2.2), steel); plat.position.set(0, -3.6, 0.9); head.add(plat);
      const lamps = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
        const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), lm);
        l.position.set(-5.0 + c * 2.0, -2.25 + r * 1.5, 0.42); head.add(l);
        const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.5, 14, 1, true), steelD);
        hood.rotation.x = Math.PI / 2; hood.position.copy(l.position).add(new THREE.Vector3(0, 0, 0.2)); head.add(hood);
        lamps.push({ mesh: l, mat: lm, popT: 1e9 });
      }
      scene.add(pivot);
      parts.masts.push({ M, pivot, top, head, lamps, kink, on: 1 });
    }
  }
  // ---- the big screen: a framed screen on two lattice legs at the open end, facing the pitch ----
  {
    const pivot = new THREE.Group();
    pivot.position.set(SCREEN.x, 0, SCREEN.z);
    pivot.rotation.y = Math.PI / 2;                                    // (facing +x, the pitch)
    const g = new THREE.Group(); pivot.add(g);
    for (const sx of [-SCREEN.w * 0.3, SCREEN.w * 0.3]) {
      const leg = new THREE.Mesh(towerGeo(SCREEN.legH + 1, 2.0, 1.4, 2.0, 0.16), steelD);
      leg.position.set(sx, 0, -0.8); g.add(leg);
    }
    const y0 = SCREEN.legH;
    const back = new THREE.Mesh(new THREE.BoxGeometry(SCREEN.w + 1.6, SCREEN.h + 1.6, 1.4), new THREE.MeshStandardMaterial({ color: 0x23252a, roughness: 0.6, metalness: 0.3 }));
    back.position.set(0, y0 + SCREEN.h / 2, -0.75); back.castShadow = true; g.add(back);
    // a bevelled silver frame round the face
    const fr = new THREE.MeshStandardMaterial({ color: 0xb0b4ba, roughness: 0.35, metalness: 0.6 });
    for (const [w, h, x, y] of [[SCREEN.w + 1.6, 0.8, 0, y0 + SCREEN.h + 0.4], [SCREEN.w + 1.6, 0.8, 0, y0 - 0.4], [0.8, SCREEN.h, -SCREEN.w / 2 - 0.4, y0 + SCREEN.h / 2], [0.8, SCREEN.h, SCREEN.w / 2 + 0.4, y0 + SCREEN.h / 2]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), fr); b.position.set(x, y, 0.05); g.add(b);
    }
    const sm = new THREE.ShaderMaterial({
      uniforms: { ...ctx.skyU, ...SU, uCamDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() }, uCamUp: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: screenFrag,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), sm);
    face.position.set(0, y0 + SCREEN.h / 2, 0.12); g.add(face);
    // a sign bar on top
    const bar = new THREE.Mesh(new THREE.BoxGeometry(SCREEN.w * 0.5, 1.4, 0.6), new THREE.MeshBasicMaterial({ color: 0xd02020 }));
    bar.position.set(0, y0 + SCREEN.h + 1.5, 0); g.add(bar);
    scene.add(pivot);
    parts.screen = { pivot, g, mat: sm, face };
  }
  // ---- the near stand's roof (behind and above you) ----
  {
    const L = Math.hypot(NROOF.zf - NROOF.zb, NROOF.yf - NROOF.yb);
    const r = new THREE.Mesh(new THREE.BoxGeometry(132, 0.9, L), new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.85 }));
    r.position.set(0, (NROOF.yf + NROOF.yb) / 2, (NROOF.zf + NROOF.zb) / 2); r.rotation.x = -Math.atan2(NROOF.yb - NROOF.yf, NROOF.zb - NROOF.zf);
    scene.add(r);
  }
  // ---- the city's towers ----
  {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const aT = new THREE.InstancedBufferAttribute(new Float32Array(TOWERS.length * 4), 4);
    geo.setAttribute('aT', aT);
    const mat = new THREE.ShaderMaterial({ uniforms: SU, vertexShader: towerVert, fragmentShader: towerFrag, extensions: { derivatives: true } });
    const im = new THREE.InstancedMesh(geo, mat, TOWERS.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.87), sc = new THREE.Vector3();
    TOWERS.forEach((t, i) => {
      m4.compose(new THREE.Vector3(t.x, t.h / 2 - 3, t.z), q, sc.set(t.w, t.h, t.d));
      im.setMatrixAt(i, m4);
      aT.setXYZW(i, t.out, t.ph, t.ph * 13.1 % 1, t.kind);
    });
    im.frustumCulled = false;
    scene.add(im);
  }
  return parts;
}
