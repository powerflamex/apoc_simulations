// The buildings, shop signs, big screens, street lamps, traffic signals (the south-west one is shoved over at V_SIGNAL),
// street trees (autumn) and the elevated railway's steel bridge. One instanced box per building with its front drawn in the shader (window grids that
// mirror the sky, glass towers, older brick blocks, shop fronts at street level). After dark the windows light up; when
// the grid fails (uPowerP: the share of blocks still powered, uFlick: the whole grid flickering) they go out block by
// block; in the weeks after (uDecay) the shops stand dark and empty.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const mergeG = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
import { BLD, SIGNS, LAMPS, TREES, SIGNALS, BIN, AV, FX, FXN, CZ, CR, RAIL, SCREENS, CAFE, SIG_FALL } from './layout.js';
import { V_SIGNAL } from './timeline.js';
import { smooth } from './util.js';

export const CU = {
  uTime: { value: 0 }, uPowerP: { value: 1 }, uFlick: { value: 1 }, uDecay: { value: 0 }, uNight: { value: 0 },
  uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() },
  uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uHazeD: { value: 2500 }, uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
};

const PARS = /* glsl */ `
uniform float uTime; uniform float uPowerP; uniform float uFlick; uniform float uDecay; uniform float uNight;
uniform vec3 uSun; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uHaze; uniform float uHazeD; uniform vec3 uSunCol;
varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rect(vec2 f, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); return s.x * s.y; }
vec3 skyRefl(vec3 r) {
  float h = clamp(r.y, -0.3, 1.0);
  vec3 c = mix(uSkyLo, uSkyHi, pow(smoothstep(0.0, 0.8, h), 0.6));
  c += uSunCol * 1.6 * pow(max(dot(normalize(r), uSun), 0.0), 90.0) * step(0.0, uSun.y + 0.02);
  return mix(c, vec3(0.16, 0.15, 0.15) * (1.0 - 0.8 * uNight), smoothstep(0.0, -0.15, r.y));
}
`;

const LOOK = /* glsl */ `
  #include <emissivemap_fragment>
  {
    float kind = floor(vS.y + 0.5);
    float seed = floor(vS.x * 1009.0 + 0.5);
    float H = vS.w;
    vec3 base = vCol;
    vec3 V = normalize(vWP - cameraPosition);
    bool sx = abs(vON.x) > 0.5;
    float W = sx ? vSc.z : vSc.x;
    float u = ((sx ? vLoc.z : vLoc.x) + 0.5) * W;
    float y = (vLoc.y + 0.5) * vSc.y;
    float face = floor(vON.x + 0.5) * 2.0 + floor(vON.z + 0.5) + 3.0;
    float FH = kind > 1.5 && kind < 2.5 ? 3.7 : 3.5;
    float g0 = kind > 1.5 && kind < 2.5 ? 5.0 : 5.6;
    float colW = kind > 0.5 && kind < 1.5 || kind > 3.5 ? 1.7 : kind > 1.5 && kind < 2.5 ? 3.1 : 2.5 + 0.6 * h21(vec2(seed, 2.0));
    float nCol = max(1.0, floor(W / colW + 0.5)); colW = W / nCol;
    vec2 g = vec2(u / colW, (y - g0) / FH);
    vec2 id = floor(g), f = fract(g);
    vec2 fw = max(fwidth(g), vec2(1e-4));
    float far = smoothstep(0.15, 0.45, max(fw.x, fw.y));
    float ok = step(0.0, g.y) * step(y, H - 1.5);
    // which blocks still have power (each building its own share), and which windows are lit tonight
    float powered = step(h21(vec2(seed, 9.1)), uPowerP) * uFlick;
    float litW = step(h21(id * 1.37 + vec2(seed * 0.71, face)), mix(0.62, 0.42, step(3.5, kind))) * powered * uNight;
    vec3 lamp = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.92, 1.0), step(0.7, h21(id + seed))) * (0.7 + 0.6 * h21(id * 3.1 + seed));
    if (abs(vON.y) < 0.5) {
      float r = h21(id + vec2(seed * 0.173, face * 1.37));
      vec3 N = normalize(vWN);
      vec3 refl = skyRefl(reflect(V, N));
      float fres = 0.2 + 0.8 * pow(1.0 - abs(dot(V, N)), 3.0);
      vec3 col = base; float win = 0.0;
      vec3 room = vec3(0.13, 0.12, 0.11) * (0.6 + 0.8 * h21(id * 2.1 + seed));
      if (kind > 0.5 && kind < 1.5 || kind > 3.5) {
        win = rect(f, vec2(0.04, 0.14), vec2(0.96, 0.97), fw) * ok;
        vec3 glass = mix(base * 0.25, refl * mix(vec3(1.0), base * 1.5, 0.35), 0.5 + 0.5 * fres);
        col = mix(base * 0.55, glass, mix(win, 0.9 * ok, far));
        totalEmissiveRadiance += refl * (0.12 + 0.3 * fres) * mix(win, 0.9 * ok, far) * 0.9 * (1.0 - 0.85 * uNight);
      } else if (kind > 1.5 && kind < 2.5) {
        win = rect(f, vec2(0.3, 0.2), vec2(0.7, 0.8), fw) * ok;
        vec3 glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        col = mix(base, glass, win * (1.0 - far));
        col = mix(col, base * 0.8 + glass * 0.2, far * ok * 0.5);
        float course = step(0.86, f.y) * step(f.y, 0.92) * ok;
        col = mix(col, base * 1.12, course * (1.0 - far));
        col = mix(col, base * 0.9, smoothstep(H - 2.6, H - 2.3, y) * (1.0 - smoothstep(H - 0.5, H - 0.2, y)));
        totalEmissiveRadiance += refl * 0.12 * fres * win * (1.0 - far) * (1.0 - 0.85 * uNight);
      } else {
        win = rect(f, vec2(0.16, 0.22), vec2(0.84, 0.86), fw) * ok;
        vec3 glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        col = mix(base, glass, win * (1.0 - far));
        col = mix(col, base * 0.78 + glass * 0.22, far * ok * 0.55);
        col = mix(col, base * 0.88, step(f.y, 0.2) * ok * (1.0 - far));
        totalEmissiveRadiance += refl * 0.12 * fres * win * (1.0 - far) * (1.0 - 0.85 * uNight);
      }
      // the lit windows after dark
      float wk = mix(win, 0.55 * ok, far);
      totalEmissiveRadiance += lamp * litW * wk * 1.3;
      // street level: shop fronts (lit glass, a fascia band); dark and empty in the weeks after
      if (y < g0 && kind < 2.5) {
        float nb = max(1.0, floor(W / 5.5));
        float bw = W / nb;
        float bay = fract(u / bw);
        float bid = floor(u / bw);
        float pane = step(0.3, y) * step(y, g0 - 1.7) * step(0.06, bay) * step(bay, 0.94);
        vec3 inside = mix(vec3(0.6, 0.48, 0.36), vec3(0.42, 0.47, 0.52), step(0.55, h21(vec2(bid, seed)))) * (0.5 + 0.4 * h21(vec2(floor(bay * 6.0), seed)));
        // shelves and goods inside (stripes), gone when the shops are emptied
        float goods = step(0.5, fract(y * 1.6)) * step(0.1, fract(bay * 9.0)) * (1.0 - uDecay);
        inside = mix(inside, inside * vec3(1.3, 0.9, 0.7) * (0.6 + 0.8 * h21(vec2(floor(bay * 9.0), bid))), goods * 0.6);
        vec3 shopGlass = mix(inside * 0.5, refl * 0.6, 0.45 * fres);
        col = mix(base * 0.75, shopGlass, pane);
        float band = step(g0 - 1.6, y) * step(y, g0 - 0.3);
        vec3 bc = mix(0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h21(vec2(bid, seed * 2.1)))), vec3(0.25, 0.22, 0.2), 0.4);
        col = mix(col, bc, band * step(0.4, h21(vec2(bid + 7.0, seed))));
        // (a metal shutter pulled down over the emptied ones)
        float shut = step(h21(vec2(bid, seed + 3.0)), 0.6) * uDecay;
        col = mix(col, vec3(0.32, 0.32, 0.33) * (0.85 + 0.15 * step(0.5, fract(y * 6.0))), pane * shut);
        float shopLit = powered * (1.0 - uDecay);
        totalEmissiveRadiance += pane * inside * (0.3 + 1.4 * uNight) * shopLit * (1.0 - shut);
        win = max(win, pane);
      }
      diffuseColor.rgb = col * (1.0 + 0.12 * uDecay * (h21(floor(vWP.xz * 0.3)) - 1.0));
    } else {
      diffuseColor.rgb = base * 0.5 + 0.04 * h21(floor(vWP.xz * 0.5));
      // red aircraft lights on the tall roofs
      if (H > 90.0) totalEmissiveRadiance += vec3(3.0, 0.1, 0.05) * uNight * rect(fract(vWP.xz * 0.12), vec2(0.45), vec2(0.55), vec2(0.02)) * step(0.5, fract(uTime * 0.7 + seed * 0.1));
    }
  }
`;

function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, CU);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aS; attribute vec3 aCol;
        varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLoc = position - vec3(0.0, 0.5, 0.0); vON = normal; vS = aS; vCol = aCol;
        vSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        { vec4 wpp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWP = wpp.xyz; }
        vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / (vSc * vSc)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${PARS}`)
      .replace('#include <emissivemap_fragment>', LOOK)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vWP - cameraPosition) / uHazeD));`);
  };
  m.customProgramCacheKey = () => 'men-facade-v1';
  return m;
}
// a plain material with the same distance haze
export function hazed(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.uniforms.uHaze = CU.uHaze; shader.uniforms.uHazeD = CU.uHazeD;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 hw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          hw = instanceMatrix * hw;
          #endif
          vHW = (modelMatrix * hw).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform vec3 uHaze; uniform float uHazeD;')
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vHW - cameraPosition) / uHazeD));`);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.customProgramCacheKey = () => `hazed-${key}`;
  return m;
}

// ---- painted shop signs: 8, 1024 x 128 each (2 columns x 4 rows in a 2048 x 512 atlas) ----
const SHOPS = [['COFFEE', '#4a2a1a', '#f6e8d0'], ['PHARMACY', '#1a6a3a', '#ffffff'], ['DELI', '#b03020', '#ffffff'], ['BOOKS', '#2a3a6a', '#f0e0b0'],
  ['GROCERY', '#2a7a3a', '#ffffff'], ['PIZZA', '#d8c030', '#201010'], ['BANK', '#1a2a4a', '#e8d080'], ['SHOES', '#7a1a4a', '#ffffff']];
function makeSignAtlas() {
  const cv = document.createElement('canvas');
  cv.width = 2048; cv.height = 512;
  const g = cv.getContext('2d');
  SHOPS.forEach(([word, bg, fg], i) => {
    const x0 = (i % 2) * 1024, y0 = Math.floor(i / 2) * 128;
    g.fillStyle = bg; g.fillRect(x0 + 4, y0 + 4, 1016, 120);
    g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x0 + 14, y0 + 14, 996, 100);
    g.font = '900 84px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = fg; g.fillText(word, x0 + 512, y0 + 66);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function makeCity(scene, ctx) {
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  // ---- buildings (the finished tower on the building site is the last one: shown only in 2046) ----
  const ALL = BLD;
  const geo = new THREE.BoxGeometry(1, 1, 1, 1, 24, 1).translate(0, 0.5, 0);
  const n = ALL.length;
  const aS = new Float32Array(n * 4), aCol = new Float32Array(n * 3);
  const mesh = new THREE.InstancedMesh(geo, facadeMaterial(), n);
  ALL.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z);
    mesh.setMatrixAt(i, m4);
    aS.set([(i * 0.6180339) % 1, b.kind, 0, b.h], i * 4);
    col.set(b.col).convertSRGBToLinear();
    aCol.set([col.r, col.g, col.b], i * 3);
  });
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true; mesh.castShadow = true;
  scene.add(mesh);

  // ---- shop signs (lit after dark while there's power) ----
  const signTex = makeSignAtlas();
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.25 });
  const signGeo = new THREE.PlaneGeometry(1, 1);
  const signs = new THREE.InstancedMesh(signGeo, signMat, SIGNS.length);
  const aCell = new Float32Array(SIGNS.length);
  SIGNS.forEach((s, i) => {
    m4.makeRotationY(s.yaw).scale(sc.set(s.w, s.h, 1)).setPosition(s.x, s.y, s.z);
    signs.setMatrixAt(i, m4);
    aCell[i] = s.cell;
  });
  signGeo.setAttribute('aCell', new THREE.InstancedBufferAttribute(aCell, 1));
  signMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv = vec2((mod(aCell, 2.0) + uv.x) / 2.0, 1.0 - (floor(aCell / 2.0) + 1.0 - uv.y) / 4.0);
        vEmissiveMapUv = vMapUv;`);
  };
  signMat.customProgramCacheKey = () => 'men-sign-v1';
  signs.frustumCulled = false;
  scene.add(signs);

  // ---- street lamps: pole, arm over the road, head (its glow is added in main.js) ----
  const poleMat = ctx.plainMat(0x2e3136, 0.55, { metalness: 0.4 });
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.13, 1, 8).translate(0, 0.5, 0), poleMat, LAMPS.length);
  const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 0.1), poleMat, LAMPS.length);
  const headMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.18, 0.34), headMat, LAMPS.length);
  LAMP_HEADS.length = 0;
  LAMPS.forEach((l, k) => {
    poles.setMatrixAt(k, m4.makeScale(1, 9, 1).setPosition(l.x, 0, l.z));
    const hx = l.axis === 'x' ? l.x + l.dir * 2.4 : l.x, hz = l.axis === 'z' ? l.z + l.dir * 2.4 : l.z;
    const ax = l.axis === 'x' ? l.x + l.dir * 1.2 : l.x, az = l.axis === 'z' ? l.z + l.dir * 1.2 : l.z;
    e.set(0, l.axis === 'x' ? 0 : Math.PI / 2, 0); q.setFromEuler(e);
    arms.setMatrixAt(k, m4.compose(p.set(ax, 8.85, az), q, sc.set(2.4, 1, 1)));
    heads.setMatrixAt(k, m4.compose(p.set(hx, 8.75, hz), q, sc.set(1, 1, 1)));
    LAMP_HEADS.push({ x: hx, y: 8.6, z: hz });
  });
  for (const m of [poles, arms, heads]) { m.frustumCulled = false; m.castShadow = true; scene.add(m); }

  // ---- traffic signals: a pole, a mast arm over the road, two signal heads on it (the lamps' glows in main.js) ----
  const sigPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 1, 8).translate(0, 0.5, 0), poleMat, SIGNALS.length);
  const sigArm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.14, 0.14), poleMat, SIGNALS.length);
  const sigHead = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 1.05, 0.3), ctx.plainMat(0x1d1f14, 0.6), SIGNALS.length * 3);
  SIG_LAMPS.length = 0;
  SIGNALS.forEach((s, i) => {
    sigPole.setMatrixAt(i, m4.makeScale(1, 6.6, 1).setPosition(s.x, 0, s.z));
    const L = s.group === 'av' ? 10.0 : 9.5;
    if (s.arm === 'x') sigArm.setMatrixAt(i, m4.makeScale(L, 1, 1).setPosition(s.x + s.dir * L / 2, 6.3, s.z));
    else sigArm.setMatrixAt(i, m4.makeRotationY(Math.PI / 2).scale(sc.set(L, 1, 1)).setPosition(s.x, 6.3, s.z + s.dir * L / 2));
    // heads: two on the arm (over the lanes) and one on the pole
    (s.group === 'av' ? [5.0, 8.7, 0] : [3.0, 6.8, 0]).forEach((d, k) => {
      const hx = s.arm === 'x' ? s.x + s.dir * d : s.x + (k === 2 ? 0.35 * s.face : 0), hz = s.arm === 'z' ? s.z + s.dir * d : s.z + (k === 2 ? 0.35 * s.face : 0);
      const hy = k === 2 ? 3.4 : 5.6;
      sigHead.setMatrixAt(i * 3 + k, m4.makeRotationY(s.arm === 'x' ? 0 : Math.PI / 2).setPosition(hx, hy, hz));
      // the lamps face the traffic they control: avenue lights face along z, cross street lights along x
      // (the lamps face the traffic they control)
      const nx = s.group === 'cr' ? 0.17 * s.face : 0, nz = s.group === 'av' ? 0.17 * s.face : 0;
      SIG_LAMPS.push({ x: hx + nx, z: hz + nz, y: hy, group: s.group, sig: i, face: s.face });
    });
  });
  for (const m of [sigPole, sigArm, sigHead]) { m.frustumCulled = false; m.castShadow = true; scene.add(m); }

  // ---- street trees in late October: a trunk and a lumpy crown of yellow and orange ----
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.16, 1, 7).translate(0, 0.5, 0), ctx.plainMat(0x4a3a2c, 0.95), TREES.length);
  const crownGeo = new THREE.IcosahedronGeometry(1, 2);
  {
    const a = crownGeo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      const k = 1 + 0.18 * Math.sin(x * 5.1 + y * 3.3) * Math.sin(z * 4.7 + x * 2.1) + 0.1 * Math.sin(y * 9 + z * 7);
      a.setXYZ(i, x * k, y * k * 0.85, z * k);
    }
    crownGeo.computeVertexNormals();
  }
  const crowns = new THREE.InstancedMesh(crownGeo, ctx.plainMat(0xffffff, 0.9), TREES.length * 2);
  const AUT = [0xd8a030, 0xe0b040, 0xc8702a, 0xb85a28, 0xd89838, 0x9a8a30, 0xe8c050];
  TREES.forEach((t, i) => {
    trunks.setMatrixAt(i, m4.makeScale(1, t.h, 1).setPosition(t.x, 0, t.z));
    for (let k = 0; k < 2; k++) {
      const r = t.r * (k ? 0.75 : 1);
      crowns.setMatrixAt(i * 2 + k, m4.makeScale(r, r * 0.9, r).setPosition(t.x + (k ? 0.6 : 0) * Math.cos(t.seed * 9), t.h + (k ? 0.9 : 0), t.z + (k ? 0.6 : 0) * Math.sin(t.seed * 9)));
      crowns.setColorAt(i * 2 + k, col.set(AUT[Math.floor(((t.seed * 7 + k * 0.37) % 1) * AUT.length)]));
    }
  });
  for (const m of [trunks, crowns]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); }

  // ---- a litter bin ----
  { const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.95, 12).translate(0, 0.475, 0), ctx.plainMat(0x2a4a3a, 0.6)); bin.position.set(BIN.x, 0, BIN.z); ctx.shadowy(bin); scene.add(bin); }

  // ---- the cafe in the east plaza: a one-storey glass pavilion with a flat roof, its glass front facing you (the bus goes in) ----
  {
    const w = CAFE.x1 - CAFE.x0, d = CAFE.z1 - CAFE.z0, cx = (CAFE.x0 + CAFE.x1) / 2, cz = (CAFE.z0 + CAFE.z1) / 2;
    const frame = ctx.plainMat(0x2a2c30, 0.5, { metalness: 0.5 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.45, d + 1.2).translate(cx, CAFE.h + 0.2, cz), ctx.plainMat(0xe8e2d6, 0.7));
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, CAFE.h, 0.3).translate(cx, CAFE.h / 2, CAFE.z0 + 0.15), ctx.plainMat(0xb07a5c, 0.85));
    const sides = new THREE.Mesh(new THREE.BoxGeometry(0.3, CAFE.h, d).translate(CAFE.x1 - 0.15, CAFE.h / 2, cz), ctx.plainMat(0xb07a5c, 0.85));
    // the lit room inside (warm), seen through the glass
    const inside = new THREE.Mesh(new THREE.BoxGeometry(w - 0.8, CAFE.h - 0.4, d - 0.8).translate(cx, CAFE.h / 2, cz), new THREE.MeshStandardMaterial({ color: 0x6a4a34, roughness: 0.9, emissive: 0xffc890, emissiveIntensity: 0.35, side: THREE.BackSide }));
    const mullions = [];
    for (let k = 0; k <= 6; k++) mullions.push(new THREE.BoxGeometry(0.14, CAFE.h, 0.14).translate(CAFE.x0 + (k / 6) * w, CAFE.h / 2, CAFE.z1));
    for (let k = 0; k <= 4; k++) mullions.push(new THREE.BoxGeometry(0.14, CAFE.h, 0.14).translate(CAFE.x0, CAFE.h / 2, CAFE.z0 + (k / 4) * d));
    mullions.push(new THREE.BoxGeometry(w, 0.16, 0.16).translate(cx, CAFE.h - 0.05, CAFE.z1));
    const mul = new THREE.Mesh(mergeG(mullions), frame);
    // its sign over the front
    const sign = new THREE.Mesh(new THREE.BoxGeometry(6, 0.8, 0.12).translate(cx, CAFE.h + 0.95, CAFE.z1 + 0.3), new THREE.MeshStandardMaterial({ color: 0x1d5a3a, roughness: 0.6, emissive: 0x2a8a5a, emissiveIntensity: 0.4 }));
    for (const m of [roof, back, sides, inside, mul, sign]) { ctx.shadowy(m); scene.add(m); }
  }

  // ---- the elevated railway: a steel box-girder deck on piers (none in the avenue: one span crosses it), rails, a parapet ----
  {
    const steel = ctx.plainMat(0x4a5058, 0.55, { metalness: 0.45 }), conc = ctx.plainMat(0x8c877e, 0.9);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1400, RAIL.t, RAIL.w).translate(0, RAIL.y + RAIL.t / 2, RAIL.z), steel);
    const ribs = [];
    for (let x = -600; x <= 600; x += 3) ribs.push(x);
    const rib = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, RAIL.t * 0.8, RAIL.w + 0.1), steel, ribs.length);
    ribs.forEach((x, i) => rib.setMatrixAt(i, m4.makeTranslation(x, RAIL.y + RAIL.t * 0.45, RAIL.z)));
    const par = [-1, 1].map((sd) => new THREE.Mesh(new THREE.BoxGeometry(1400, 1.1, 0.25).translate(0, RAIL.y + RAIL.t + 0.55, RAIL.z + sd * (RAIL.w / 2 - 0.12)), steel));
    const xs = [];
    for (let x = -600; x <= 600; x += 36) if (Math.abs(x) > FXN + 8) xs.push(x);
    xs.push(-FXN - 4, FXN + 4);
    const piers = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, RAIL.y, 2.2).translate(0, RAIL.y / 2, 0), conc, xs.length * 2);
    xs.forEach((x, i) => { for (const k of [0, 1]) piers.setMatrixAt(i * 2 + k, m4.makeTranslation(x, 0, RAIL.z + (k ? 3.2 : -3.2))); });
    const railsM = new THREE.InstancedMesh(new THREE.BoxGeometry(1400, 0.16, 0.08), ctx.plainMat(0x9a9ca0, 0.35, { metalness: 0.7 }), 4);
    let k = 0; for (const tz of RAIL.tracks) for (const g of [-0.72, 0.72]) railsM.setMatrixAt(k++, m4.makeTranslation(0, RAIL.y + RAIL.t + 0.25, RAIL.z + tz + g));
    for (const m of [deck, rib, ...par, piers, railsM]) { ctx.shadowy(m); scene.add(m); }
  }

  // ---- big screens on the corner buildings: still running their ads (the power lasts hours) ----
  const SU = { uTime: CU.uTime };
  const screenMat = new THREE.ShaderMaterial({
    uniforms: SU,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      float h(float n){ return fract(sin(n * 91.7) * 43758.5); }
      void main(){
        float slot = floor(uTime / 4.0), u = fract(uTime / 4.0);
        float seed = floor(vUv.x * 0.0) + slot;
        vec3 a = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h(seed)));
        vec3 b = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h(seed + 3.1)));
        vec3 c = mix(a, b, smoothstep(0.2, 0.8, vUv.y + 0.15 * sin(vUv.x * 6.0 + uTime)));
        float band = step(0.38, vUv.y) * step(vUv.y, 0.56) * step(0.1, vUv.x) * step(vUv.x, 0.9);
        c = mix(c, vec3(1.0), band * 0.85 * step(0.5, fract(vUv.x * 7.0 - uTime * 0.6)));
        float circle = smoothstep(0.22, 0.2, length((vUv - vec2(0.3 + 0.4 * u, 0.75)) * vec2(1.6, 1.0)));
        c = mix(c, vec3(1.0, 0.95, 0.8), circle);
        float edge = step(0.02, vUv.x) * step(vUv.x, 0.98) * step(0.03, vUv.y) * step(vUv.y, 0.97);
        gl_FragColor = vec4(c * 2.2 * edge + vec3(0.02) * (1.0 - edge), 1.0);
      }`,
  });
  const screens = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), screenMat, SCREENS.length);
  SCREENS.forEach((sc0, i) => screens.setMatrixAt(i, m4.makeRotationY(sc0.yaw).scale(sc.set(sc0.w, sc0.h, 1)).setPosition(sc0.x, sc0.y, sc0.z)));
  screens.frustumCulled = false; scene.add(screens);

  // the signal that falls: a wreck knocks its pole at V_SIGNAL; the pole shudders and leans, the mast arm's bracket snaps and
  // the arm swings down off the pole (hinged at the pole for a moment), slams its far end onto the road right in front of you,
  // then drops flat across the lanes
  const SIG = SIG_FALL, sg = SIGNALS[SIG];
  const sigMats = { pole: new THREE.Matrix4(), arm: new THREE.Matrix4(), heads: [0, 1, 2].map(() => new THREE.Matrix4()) };
  sigPole.getMatrixAt(SIG, sigMats.pole); sigArm.getMatrixAt(SIG, sigMats.arm); for (let k = 0; k < 3; k++) sigHead.getMatrixAt(SIG * 3 + k, sigMats.heads[k]);
  const AJ = new THREE.Vector3(sg.x, 6.3, sg.z);        // the arm's joint on the pole
  const ARM_L = 10.0, PHI_HIT = -Math.asin(6.2 / ARM_L);   // (the angle at which its far end meets the road)
  const rotM = new THREE.Matrix4(), tmpM = new THREE.Matrix4(), tr = new THREE.Matrix4(), tb = new THREE.Matrix4();
  return {
    mesh, signMat, headMat, sigFall: 0,
    frame(v, s) {
      const t = v - V_SIGNAL;
      // the pole: a shudder and a lean to the north-west (shoved at its foot)
      const lean = t > 0 ? 0.1 * smooth(0, 0.35, t) + 0.025 * Math.exp(-t * 4) * Math.sin(t * 40) : 0;
      const P = tmpM.makeTranslation(sg.x, 0, sg.z).multiply(rotM.makeRotationAxis(new THREE.Vector3(1, 0, 0.4).normalize(), lean)).multiply(tr.makeTranslation(-sg.x, 0, -sg.z));
      sigPole.setMatrixAt(SIG, m4.multiplyMatrices(P, sigMats.pole));
      sigHead.setMatrixAt(SIG * 3 + 2, m4.multiplyMatrices(P, sigMats.heads[2]));
      // the arm: hinged swing (gravity on a 10 m arm: ~0.75 s down), a bounce off the road, then the joint end drops
      let phi = 0, drop = 0;
      const ts = t - 0.3;                                  // (the bracket gives way 0.3 s after the knock)
      if (ts > 0) {
        const swing = Math.min(1, (ts / 0.75) ** 2);
        phi = PHI_HIT * swing;
        if (ts > 0.75) { const b = ts - 0.75; phi = PHI_HIT + 0.07 * Math.exp(-b * 7) * Math.abs(Math.sin(b * 16)); drop = smooth(0.12, 0.42, b); }
      }
      // (once it drops, the joint end comes down too: the arm ends up flat on the road)
      const jy = AJ.y * (1 - drop) + 1.3 * drop;              // (it ends propped on its signal heads)
      const ang = phi * (1 - drop) + (-0.01) * drop;
      const A = tb.makeTranslation(AJ.x, jy, AJ.z).multiply(rotM.makeRotationZ(ang)).multiply(tr.makeTranslation(-AJ.x, -AJ.y, -AJ.z));
      if (t <= 0.3) A.copy(P);
      sigArm.setMatrixAt(SIG, m4.multiplyMatrices(A, sigMats.arm));
      for (let k = 0; k < 2; k++) sigHead.setMatrixAt(SIG * 3 + k, m4.multiplyMatrices(A, sigMats.heads[k]));
      for (const m of [sigPole, sigArm, sigHead]) m.instanceMatrix.needsUpdate = true;
      this.sigFall = Math.max(0, -phi) + drop;
      const lit = 1;
      signMat.emissiveIntensity = (0.2 + 1.1 * CU.uNight.value) * lit;
      headMat.emissiveIntensity = 3.5 * CU.uNight.value * lit;
    },
  };
}
export const LAMP_HEADS = [], SIG_LAMPS = [];
