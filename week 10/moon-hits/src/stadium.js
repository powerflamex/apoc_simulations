// The stadium: the pitch (mown stripes, lines), the two side stands (stepped concrete, seats near you, the aisle you stand at the top
// of), the far stand's roof with its floodlight strip and the big screen on it, the four floodlight masts, the LED ad boards and the
// dugouts, and the city's towers behind the far stand. The far stand's crowd is drawn per row in crowdfar.js.
// The parts that move in events.js (the roof's sections, the masts, the screen, the dugouts) are returned as groups with pivots.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PITCH, APRON, ROWS, RUN, RISE, ROW1_Y, NEAR, FAR, rowY, nearRowZ, farRowZ, FAR_BACK_Z, NEAR_BACK_Z, ROOF, roofY, NROOF,
  AISLE, CAM_ROW, MASTS, SCREEN, DUGOUTS, BOARD_Z, TOWERS, farOut } from './layout.js';
import { rng } from './util.js';
import { SKY_GLSL } from './sky.js';

export const SU = {
  uTime: { value: 0 }, uFarLights: { value: 1 }, uMoonL: { value: 0 }, uSkyL: { value: 0 }, uV: { value: 0 },
  uScreen: { value: 0 }, uScreenOn: { value: 1 }, uScreenGlitch: { value: 0 }, uBoards: { value: 1 }, uCityK: { value: 1 },
  uWall: { value: 1e9 },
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
uniform float uV; uniform float uMoonL; uniform float uSkyL; uniform float uCityK; uniform float uWall;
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
  // the blast: it glows, then is gone
  float dw = length(vP.xz) - uWall * 1000.0;
  if (dw > 0.0) discard;
  c += vec3(2.0, 0.8, 0.25) * exp(dw / 250.0) * step(uWall, 50.0);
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
  vec3 match = mix(vec3(0.12, 0.42, 0.12), vec3(0.16, 0.5, 0.16), step(0.5, fract(q.x * 7.0 + q.y * 0.6)));
  for (int i = 0; i < 6; i++) { vec2 pp = vec2(fract(0.17 + float(i) * 0.31 + uT * 0.02 * float(i - 2)), 0.3 + 0.08 * float(i)); match = mix(match, i < 3 ? vec3(0.8, 0.1, 0.1) : vec3(0.95), step(length((q - pp) * vec2(1.8, 1.0)), 0.03)); }
  match = mix(match, vec3(0.05, 0.05, 0.1), step(0.86, q.y) * step(q.x, 0.4));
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

export function makeStadium(scene, ctx) {
  const parts = { roofSecs: [], masts: [], screen: null, dugouts: [], boards: null, lamps: [] };
  const conc = new THREE.MeshStandardMaterial({ color: 0x8e8b86, roughness: 0.92 });
  const concD = new THREE.MeshStandardMaterial({ color: 0x5f5d5a, roughness: 0.95 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.5, metalness: 0.4 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e8e4, roughness: 0.6 });
  // ---- the pitch and the ground round it ----
  {
    const g = new THREE.PlaneGeometry(128, 84).rotateX(-Math.PI / 2).translate(0, 0, -70);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.95 }));
    m.receiveShadow = true; scene.add(m);
    // concrete beyond (the left end, open to the quay; the right end under its stand)
    const g2 = new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2).translate(0, -0.02, -70);
    const m2 = new THREE.Mesh(g2, concD); m2.receiveShadow = true; scene.add(m2);
  }
  // ---- the two side stands ----
  {
    const nearG = standGeometry(NEAR.z1, 1, NEAR.x0, NEAR.x1, rowY(ROWS) + 2.5);
    const farG = standGeometry(FAR.z1, -1, FAR.x0, FAR.x1, rowY(ROWS) + 4.5);
    for (const g of [nearG, farG]) { const m = new THREE.Mesh(g, conc); m.receiveShadow = true; m.castShadow = true; scene.add(m); }
    // the far stand's back wall (up to the roof) and its end walls
    const bw = new THREE.Mesh(new THREE.BoxGeometry(FAR.x1 - FAR.x0 + 4, 30, 1.2), new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.95 }));
    bw.position.set(0, 15, FAR_BACK_Z - 1.4); scene.add(bw);
    for (const sd of [-1, 1]) {
      const ew = new THREE.Mesh(new THREE.BoxGeometry(1.2, 22, ROWS * RUN + 2), conc);
      ew.position.set(sd * (FAR.x1 + 0.6), 11, FAR.z1 - ROWS * RUN / 2 - 0.5); ew.castShadow = true; scene.add(ew);
      const nw = new THREE.Mesh(new THREE.BoxGeometry(1.2, 22, ROWS * RUN + 2), conc);
      nw.position.set(sd * (NEAR.x1 + 0.6), 11, NEAR.z1 + ROWS * RUN / 2 + 0.5); scene.add(nw);
    }
    // the right end's stand (closed end), low and dark, mostly out of the picture
    const re = new THREE.Mesh(new THREE.BoxGeometry(30, 20, 150), concD);
    re.position.set(82, 10, -70); scene.add(re);
  }
  // ---- seats: the near stand round you (the far stand's are under its crowd) ----
  {
    const sg = mergeGeometries([new THREE.BoxGeometry(0.44, 0.08, 0.4).translate(0, 0.42, 0.05), new THREE.BoxGeometry(0.44, 0.42, 0.06).translate(0, 0.62, 0.26)]);
    const list = [];
    for (let k = CAM_ROW - 12; k <= ROWS; k++) for (let x = -14.75; x <= 14.75; x += 0.5) { if (x > AISLE.x0 - 0.2 && x < AISLE.x1 + 0.2) continue; list.push([x, rowY(k), nearRowZ(k) + 0.12]); }
    const im = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: 0x1d4f9a, roughness: 0.6 }), list.length);
    const m4 = new THREE.Matrix4();
    list.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); im.setMatrixAt(i, m4); });
    im.receiveShadow = true; scene.add(im);
    // the aisle: a half step on each row's back half, handrails down both sides
    const steps = [];
    for (let k = 1; k <= ROWS; k++) steps.push(new THREE.BoxGeometry(AISLE.x1 - AISLE.x0, RISE / 2, RUN / 2).translate(0, rowY(k) + RISE / 4, nearRowZ(k) + RUN / 4));
    const st = new THREE.Mesh(mergeGeometries(steps), new THREE.MeshStandardMaterial({ color: 0x9c9890, roughness: 0.9 }));
    st.receiveShadow = true; scene.add(st);
    // yellow step edges
    const edges = [];
    for (let k = 1; k <= ROWS; k++) for (const dz of [-RUN / 2, 0]) edges.push(new THREE.BoxGeometry(AISLE.x1 - AISLE.x0, 0.02, 0.06).translate(0, rowY(k) + (dz < 0 ? 0 : RISE / 2) + 0.011, nearRowZ(k) + dz + 0.03));
    scene.add(new THREE.Mesh(mergeGeometries(edges), new THREE.MeshStandardMaterial({ color: 0xd8b020, roughness: 0.7 })));
    const rails = [];
    for (const x of [AISLE.x0 - 0.05, AISLE.x1 + 0.05]) {
      const z0 = nearRowZ(CAM_ROW - 14), z1 = nearRowZ(CAM_ROW - 1), y0 = rowY(CAM_ROW - 14) + 0.95, y1 = rowY(CAM_ROW - 1) + 0.95;
      const L = Math.hypot(z1 - z0, y1 - y0);
      const rail = new THREE.CylinderGeometry(0.025, 0.025, L, 6).rotateX(Math.PI / 2 - Math.atan2(y1 - y0, z1 - z0)).translate(x, (y0 + y1) / 2, (z0 + z1) / 2);
      rails.push(rail);
      for (let k = CAM_ROW - 14; k < CAM_ROW; k += 3) rails.push(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 5).translate(x, rowY(k) + 0.475, nearRowZ(k)));
    }
    scene.add(new THREE.Mesh(mergeGeometries(rails), steel));
  }
  // ---- the far stand's front wall and the ad boards (LED, scrolling) ----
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
    const grp = new THREE.Group();
    const segs = [];
    for (let x = -51; x <= 51; x += 6) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.95, 0.15), bm);
      b.position.set(x, 0.48, BOARD_Z); grp.add(b); segs.push(b);
    }
    scene.add(grp);
    parts.boards = segs;
  }
  // ---- the dugouts in front of the far stand (perspex shells over two rows of seats) ----
  for (const d of DUGOUTS) {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, d.w, 16, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xa8c8e8, roughness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
    shell.position.set(0, 0.2, 0); shell.rotation.y = 0; g.add(shell);
    const base = new THREE.Mesh(new THREE.BoxGeometry(d.w, 0.2, 2.6), concD); base.position.set(0, 0.1, -0.1); g.add(base);
    const seats = new THREE.Mesh(new THREE.BoxGeometry(d.w - 0.4, 0.5, 0.6), new THREE.MeshStandardMaterial({ color: 0xc02020, roughness: 0.6 }));
    seats.position.set(0, 0.45, -0.6); g.add(seats);
    g.position.set(d.x, 0, d.z);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    scene.add(g);
    parts.dugouts.push({ g, d });
  }
  // ---- the far stand's roof: 8 sections (they come down one by one at 0:30), each pivoting on the back wall ----
  {
    const NS = 8, W = (ROOF.x1 - ROOF.x0) / NS;
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x5a5e64, roughness: 0.8, metalness: 0.2 });
    const underMat = new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.85 });
    const fasciaMat = new THREE.MeshStandardMaterial({ color: 0xd8dade, roughness: 0.5, metalness: 0.3 });
    const L = Math.hypot(ROOF.zf - ROOF.zb, ROOF.yf - ROOF.yb), tilt = Math.atan2(ROOF.yb - ROOF.yf, ROOF.zf - ROOF.zb);
    for (let i = 0; i < NS; i++) {
      const x0 = ROOF.x0 + i * W;
      const pivot = new THREE.Group();
      pivot.position.set(x0 + W / 2, ROOF.yb, ROOF.zb);
      const inner = new THREE.Group();
      inner.rotation.x = -tilt;                                        // (the slab slopes down toward the pitch)
      pivot.add(inner);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.9, L), roofMat);
      slab.position.set(0, 0, L / 2); slab.castShadow = true; slab.receiveShadow = true; inner.add(slab);
      const und = new THREE.Mesh(new THREE.BoxGeometry(W - 0.15, 0.1, L), underMat);
      und.position.set(0, -0.52, L / 2); inner.add(und);
      const fas = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, ROOF.fascia, 0.5), fasciaMat);
      fas.position.set(0, -ROOF.fascia / 2 + 0.45, L); fas.castShadow = true; inner.add(fas);
      // the floodlight strip under the front edge (lamps: small bright boxes, their glows added in main.js)
      for (let k = 0; k < 4; k++) {
        const lx = -W / 2 + (k + 0.5) * W / 4;
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        lamp.position.set(lx, -ROOF.fascia + 0.2, L - 1.2); inner.add(lamp);
        parts.lamps.push({ mesh: lamp, sec: i, x: x0 + W / 2 + lx });
      }
      // trusses on top
      for (const tx of [-W / 2 + 0.5, W / 2 - 0.5]) {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(0.35, 2.2, L * 0.98), steel);
        tr.position.set(tx, 1.4, L / 2); tr.castShadow = true; inner.add(tr);
      }
      scene.add(pivot);
      parts.roofSecs.push({ pivot, inner, i, x: x0 + W / 2, W, L, tilt, y0: ROOF.yb });
    }
  }
  // ---- the floodlight masts: a tapered pole with a tilted bank of lamps; each pivots at its base (or at a kink) ----
  {
    for (const M of MASTS) {
      const lampFace = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const pivot = new THREE.Group();
      pivot.position.set(M.x, 0, M.z);
      const kink = M.falls === 'mast1' ? 22 : 0;                       // mast 1 buckles 22 m up
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, kink || 0.01, 10).translate(0, (kink || 0.01) / 2, 0), steel);
      pivot.add(lower);
      const top = new THREE.Group(); top.position.set(0, kink, 0); pivot.add(top);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.55, kink ? 0.7 : 1.1, M.h - kink, 10).translate(0, (M.h - kink) / 2, 0), steel);
      pole.castShadow = true; top.add(pole);
      // the head faces the pitch's centre
      const head = new THREE.Group();
      head.position.set(0, M.h - kink + 1, 0);
      head.lookAt(new THREE.Vector3(-M.x * 0.6, -40, -70 - M.z).add(head.position));
      top.add(head);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(13, 7, 1.2), steel);
      head.add(frame);
      const lamps = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.85, 12), lampFace);
        l.position.set(-5.4 + c * 2.16, -2.2 + r * 2.2, 0.62); head.add(l); lamps.push(l);
      }
      scene.add(pivot);
      parts.masts.push({ M, pivot, top, head, lamps, kink });
    }
  }
  // ---- the big screen on the roof ----
  {
    const g = new THREE.Group();
    const pivot = new THREE.Group();
    pivot.position.set(SCREEN.x, SCREEN.y0 - 1.4, SCREEN.z + 1.2);
    g.position.set(0, 1.4, -1.2);
    pivot.add(g);
    const back = new THREE.Mesh(new THREE.BoxGeometry(SCREEN.w + 1.2, SCREEN.h + 1.2, 1.0), new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.7 }));
    back.position.set(0, SCREEN.h / 2, -0.55); back.castShadow = true; g.add(back);
    const sm = new THREE.ShaderMaterial({
      uniforms: { ...ctx.skyU, ...SU, uCamDir: { value: new THREE.Vector3(0, 0.5, -1).normalize() }, uCamUp: { value: new THREE.Vector3(0, 1, 0) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: screenFrag,
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.w, SCREEN.h), sm);
    face.position.set(0, SCREEN.h / 2, 0.01); g.add(face);
    for (const sx of [-SCREEN.w * 0.3, SCREEN.w * 0.3]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), steel); leg.position.set(sx, -0.6, -0.5); g.add(leg);
    }
    scene.add(pivot);
    parts.screen = { pivot, g, mat: sm };
  }
  // ---- the near stand's roof (behind and above you) and the walkway behind the top row ----
  {
    const L = Math.hypot(NROOF.zf - NROOF.zb, NROOF.yf - NROOF.yb);
    const r = new THREE.Mesh(new THREE.BoxGeometry(132, 0.9, L), new THREE.MeshStandardMaterial({ color: 0x3c4046, roughness: 0.85 }));
    r.position.set(0, (NROOF.yf + NROOF.yb) / 2, (NROOF.zf + NROOF.zb) / 2); r.rotation.x = -Math.atan2(NROOF.yb - NROOF.yf, NROOF.zb - NROOF.zf);
    scene.add(r);
  }
  // ---- the city's towers behind the far stand ----
  {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const aT = new THREE.InstancedBufferAttribute(new Float32Array(TOWERS.length * 4), 4);
    geo.setAttribute('aT', aT);
    const mat = new THREE.ShaderMaterial({ uniforms: SU, vertexShader: towerVert, fragmentShader: towerFrag, extensions: { derivatives: true } });
    const im = new THREE.InstancedMesh(geo, mat, TOWERS.length);
    const m4 = new THREE.Matrix4();
    TOWERS.forEach((t, i) => {
      m4.makeScale(t.w, t.h, t.d).setPosition(t.x, t.h / 2 - 2, t.z);
      im.setMatrixAt(i, m4);
      aT.setXYZW(i, t.out, t.ph, t.ph * 13.1 % 1, t.kind);
    });
    im.frustumCulled = false;
    scene.add(im);
  }
  return parts;
}
