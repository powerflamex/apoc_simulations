// The city: one instanced box per building with its front drawn in the shader (window grids that mirror the sky, glass
// lobbies and shop fronts at street level, roofs with plant, gravel and gardens since you look down on them), the
// numbered tower's painted floor numbers, roof huts, street trees, lamp posts, the statue column, the footbridge, the
// tram, the far quay's cranes and container stacks, the harbour bridge and the hills behind it.
// uPowerZ: buildings farther than this line have lost power (it runs toward you); uBurstZ: the same for the glass
// lobbies bursting in; uLevel: the water line (a wet, foamy band just above it).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BLD, NUM, TREES, LAMPS, CRANES, STACKS, STATUE, FOOTBR, CLOCK, TRAM, BRIDGE, AV, TERMINAL_Z, byTag, hutOf } from './layout.js';
import { FH } from './timeline.js';
import { rng } from './util.js';

const mergeG = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));

export const CU = {
  uTime: { value: 0 }, uPowerZ: { value: -1e5 }, uBurstZ: { value: -1e5 }, uLamp: { value: 1 }, uLevel: { value: 0 },
  uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() },
  uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uHazeD: { value: 2500 }, uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
};

const PARS = /* glsl */ `
uniform float uTime; uniform float uPowerZ; uniform float uBurstZ; uniform float uLamp; uniform float uLevel;
uniform vec3 uSun; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uHaze; uniform float uHazeD; uniform vec3 uSunCol;
varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float rect(vec2 f, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); return s.x * s.y; }
vec3 skyRefl(vec3 r) {
  float h = clamp(r.y, -0.3, 1.0);
  vec3 c = mix(uSkyLo, uSkyHi, pow(smoothstep(0.0, 0.8, h), 0.6));
  c += uSunCol * 1.6 * pow(max(dot(normalize(r), uSun), 0.0), 90.0);
  return mix(c, vec3(0.1, 0.11, 0.1), smoothstep(0.0, -0.15, r.y));
}
`;

const LOOK = /* glsl */ `
  #include <emissivemap_fragment>
  {
    float kind = floor(vS.y + 0.5);
    float seed = floor(vS.x * 1009.0 + 0.5);
    float bz = vS.z, H = vS.w;
    vec3 base = vCol;
    vec3 V = normalize(vWP - cameraPosition);
    float FHt = ${FH.toFixed(3)};
    float powered = step(uPowerZ, bz);
    float y = vWP.y;
    if (abs(vON.y) < 0.5) {
      bool sx = abs(vON.x) > 0.5;
      float W = sx ? vSc.z : vSc.x;
      float u = ((sx ? vLoc.z : vLoc.x) + 0.5) * W;
      float face = floor(vON.x + 0.5) * 2.0 + floor(vON.z + 0.5) + 3.0;
      bool glassy = (kind > 0.5 && kind < 1.5) || kind > 4.5;
      float colW = glassy ? 1.9 : kind > 1.5 && kind < 2.5 ? 3.1 : 2.5 + 0.6 * h21(vec2(seed, 2.0));
      float nCol = max(1.0, floor(W / colW + 0.5)); colW = W / nCol;
      vec2 g = vec2(u / colW, y / FHt);
      vec2 id = floor(g), f = fract(g);
      vec2 fw = max(fwidth(g), vec2(1e-4));
      float far = smoothstep(0.15, 0.45, max(fw.x, fw.y));
      float lobbyH = glassy ? 2.0 * FHt : FHt;
      float ok = step(lobbyH, y) * step(y, H - 1.3);
      float litW = step(h21(id * 1.37 + vec2(seed * 0.71, face)), 0.3) * powered * uLamp * (kind > 4.5 && kind < 5.5 ? 0.0 : 1.0);
      vec3 lamp = mix(vec3(1.0, 0.78, 0.5), vec3(0.85, 0.92, 1.0), step(0.7, h21(id + seed))) * (0.7 + 0.6 * h21(id * 3.1 + seed));
      vec3 N = normalize(vWN);
      vec3 refl = skyRefl(reflect(V, N));
      float fres = 0.2 + 0.8 * pow(1.0 - abs(dot(V, N)), 3.0);
      vec3 col = base; float win = 0.0;
      vec3 room = vec3(0.12, 0.115, 0.11) * (0.6 + 0.8 * h21(id * 2.1 + seed));
      if (kind > 4.5 && kind < 5.5) {
        // the numbered tower: dark glass, a pale band at every floor line so the floors can be counted
        win = rect(f, vec2(0.05, 0.2), vec2(0.95, 0.98), fw) * ok;
        vec3 glass = mix(base * 0.5, refl * vec3(0.5, 0.6, 0.75), 0.35 + 0.4 * fres);
        col = mix(vec3(0.34, 0.37, 0.42), glass, mix(win, 0.85 * ok, far));
        totalEmissiveRadiance += refl * 0.08 * fres * mix(win, 0.85 * ok, far);
      } else if (glassy) {
        win = rect(f, vec2(0.04, 0.14), vec2(0.96, 0.97), fw) * ok;
        vec3 glass = mix(base * 0.25, refl * mix(vec3(1.0), base * 1.5, 0.35), 0.5 + 0.5 * fres);
        col = mix(base * 0.55, glass, mix(win, 0.9 * ok, far));
        totalEmissiveRadiance += refl * (0.1 + 0.25 * fres) * mix(win, 0.9 * ok, far) * 0.8;
      } else if (kind > 1.5 && kind < 2.5) {
        win = rect(f, vec2(0.3, 0.2), vec2(0.7, 0.8), fw) * ok;
        vec3 glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        col = mix(base, glass, win * (1.0 - far));
        col = mix(col, base * 0.8 + glass * 0.2, far * ok * 0.5);
        col = mix(col, base * 1.12, step(0.86, f.y) * step(f.y, 0.92) * ok * (1.0 - far));
        totalEmissiveRadiance += refl * 0.1 * fres * win * (1.0 - far);
      } else {
        win = rect(f, vec2(0.16, 0.22), vec2(0.84, 0.86), fw) * ok;
        vec3 glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        col = mix(base, glass, win * (1.0 - far));
        col = mix(col, base * 0.78 + glass * 0.22, far * ok * 0.55);
        col = mix(col, base * 0.88, step(f.y, 0.2) * ok * (1.0 - far));
        totalEmissiveRadiance += refl * 0.1 * fres * win * (1.0 - far);
      }
      float wk = mix(win, 0.55 * ok, far);
      totalEmissiveRadiance += lamp * litW * wk * 0.8;
      // street level: glass lobbies (towers) and shop fronts, lit inside until the power goes or the glass bursts in
      if (y < lobbyH) {
        float nb = max(1.0, floor(W / (glassy ? 3.4 : 5.5)));
        float bay = fract(u / (W / nb)), bid = floor(u / (W / nb));
        float pane = step(0.25, y) * step(y, lobbyH - 0.9) * step(0.05, bay) * step(bay, 0.95);
        vec3 inside = mix(vec3(0.75, 0.6, 0.42), vec3(0.5, 0.56, 0.62), step(0.55, h21(vec2(bid, seed)))) * (0.55 + 0.4 * h21(vec2(floor(bay * 5.0), seed)));
        float burst = step(bz, uBurstZ);
        vec3 shopGlass = mix(inside * 0.5, refl * 0.6, 0.45 * fres * (1.0 - burst));
        shopGlass = mix(shopGlass, vec3(0.03, 0.035, 0.035), burst * 0.85);
        col = mix(base * 0.72, shopGlass, pane);
        totalEmissiveRadiance += pane * inside * (0.5 + 0.9 * uLamp) * powered * (1.0 - burst);
      }
      // wet and foam-flecked just above the water line
      float wn = vn2(vec2(u * 0.9, uTime * 0.6)) * 0.6 + vn2(vec2(u * 3.1, uTime * 1.3 + 7.0)) * 0.4;
      float wet = smoothstep(uLevel + 1.6 + wn, uLevel + 0.1, y);
      col *= 1.0 - 0.32 * wet;
      col = mix(col, vec3(0.86, 0.88, 0.86), smoothstep(uLevel + 0.2 + 0.5 * wn, uLevel, y) * 0.8);
      diffuseColor.rgb = col;
    } else {
      // the roof, seen from above: a parapet edge, gravel / membrane / a roof garden, plant boxes with their shadows
      vec2 m = (vLoc.xz + 0.5) * vSc.xz;                 // metres from the corner
      vec2 e = min(m, vSc.xz - m);
      float edge = min(e.x, e.y);
      float rk = h21(vec2(seed, 5.0));
      vec3 roof = rk < 0.45 ? vec3(0.42, 0.41, 0.4) : rk < 0.7 ? vec3(0.62, 0.63, 0.64) : rk < 0.85 ? vec3(0.3, 0.2, 0.16) : vec3(0.27, 0.4, 0.2);
      roof *= 0.86 + 0.28 * vn2(m * 0.6) ;
      vec2 cg = m / 7.0; vec2 ci = floor(cg), cf = fract(cg);
      float has = step(0.55, h21(ci + seed * 0.37)) * step(2.5, edge);
      vec2 bs = vec2(0.25 + 0.3 * h21(ci + 3.0), 0.25 + 0.3 * h21(ci + 9.0));
      float box = rect(cf, vec2(0.5) - bs * 0.5, vec2(0.5) + bs * 0.5, vec2(0.02)) * has;
      float sh = rect(cf - vec2(0.07, 0.06) * sign(vec2(-uSun.x, -uSun.z)), vec2(0.5) - bs * 0.5, vec2(0.5) + bs * 0.5, vec2(0.03)) * has;
      roof = mix(roof, roof * 0.55, sh * (1.0 - box));
      roof = mix(roof, vec3(0.7, 0.71, 0.72) * (0.8 + 0.4 * h21(ci)), box);
      // solar panels on some
      float sp = step(0.8, h21(vec2(seed, 11.0))) * rect(fract(m / vec2(2.4, 5.0)), vec2(0.08), vec2(0.92), vec2(0.03)) * step(3.0, edge) * (1.0 - box);
      roof = mix(roof, vec3(0.05, 0.08, 0.16), sp * 0.85);
      roof = mix(roof, base * 0.6, 1.0 - smoothstep(0.5, 0.75, edge));
      // a helipad circle on the tall ones
      if (H > 85.0) { float r = length(m - vSc.xz * 0.5); roof = mix(roof, vec3(0.85, 0.8, 0.2), smoothstep(0.5, 0.2, abs(r - 6.5))); }
      float wet = smoothstep(uLevel + 0.9, uLevel + 0.1, y);
      diffuseColor.rgb = roof * (1.0 - 0.35 * wet);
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
  m.customProgramCacheKey = () => 'ice-facade-v1';
  return m;
}
// a plain material with the same distance haze and the wet band at the water line
export function hazed(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.uniforms.uHaze = CU.uHaze; shader.uniforms.uHazeD = CU.uHazeD; shader.uniforms.uLevel = CU.uLevel;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 hw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          hw = instanceMatrix * hw;
          #endif
          vHW = (modelMatrix * hw).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform vec3 uHaze; uniform float uHazeD; uniform float uLevel;')
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vHW - cameraPosition) / uHazeD));`);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.customProgramCacheKey = () => `hazed-${key}`;
  return m;
}

// the painted floor numbers: a tick at every floor line, a long line and a number at 5, 10, 15, 20, 25
function numberTexture() {
  const cv = document.createElement('canvas');
  const W = 512, PX = 52;                        // 52 px per floor
  cv.width = W; cv.height = NUM.floors * PX;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, W, cv.height);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let n = 1; n < NUM.floors; n++) {
    const yy = cv.height - n * PX;
    if (n % 5 === 0) {
      g.fillRect(18, yy - 5, W - 36, 10);
      g.font = `900 ${Math.round(PX * 2.75)}px Arial, Helvetica, sans-serif`;
      g.fillText(String(n), W / 2, yy - 16);
    } else g.fillRect(18, yy - 2, 44, 4);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function makeCity(scene, ctx) {
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const R = rng(2025);
  // ---- buildings ----
  const geo = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).translate(0, 0.5, 0);
  const n = BLD.length;
  const aS = new Float32Array(n * 4), aCol = new Float32Array(n * 3);
  const mesh = new THREE.InstancedMesh(geo, facadeMaterial(), n);
  BLD.forEach((b, i) => {
    m4.makeScale(b.w, b.h + 0.5, b.d).setPosition(b.x, -0.5, b.z);
    mesh.setMatrixAt(i, m4);
    aS.set([(i * 0.6180339) % 1, b.kind, b.z, b.h], i * 4);
    col.set(b.col).convertSRGBToLinear();
    aCol.set([col.r, col.g, col.b], i * 3);
  });
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = true;
  scene.add(mesh);

  // ---- roof huts and tanks on the nearer buildings (stair heads, lift rooms, water tanks) ----
  {
    const near = BLD.filter((b) => b.z > -520 && Math.abs(b.x) < 200 && b.tag !== 'own' && b.kind !== 6 && b.tag !== 'clock');
    const huts = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), ctx.plainMat(0xffffff, 0.85), near.length * 2);
    const tanks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0), ctx.plainMat(0xffffff, 0.6), near.length);
    near.forEach((b, i) => {
      for (let k = 0; k < 2; k++) {
        const w = 4 + R() * 5, d = 4 + R() * 5, h = 2.6 + R() * 1.6;
        m4.makeScale(w, h, d).setPosition(b.x + (R() - 0.5) * (b.w - w - 5), b.h, b.z + (R() - 0.5) * (b.d - d - 5));
        // (the roofs people are taken off: one stair head at a known spot, the other kept to the far half)
        if (b.tag && /^(A5|A8|A13|R1|R2|R3)$/.test(b.tag)) {
          const hh = hutOf(b);
          if (k === 0) m4.makeScale(hh.w, hh.h, hh.d).setPosition(hh.x, b.h, hh.z);
          else m4.makeScale(w, h, d).setPosition(b.x - Math.sign(b.x) * (b.w / 2 - 6 - w / 2), b.h, b.z + b.d / 2 - 4 - d / 2);
        }
        huts.setMatrixAt(i * 2 + k, m4);
        huts.setColorAt(i * 2 + k, col.set(b.col).multiplyScalar(0.8 + 0.25 * R()));
      }
      const r = 1.3 + R() * 0.9;
      m4.makeScale(r, 2.4 + R() * 1.4, r).setPosition(b.x + (R() - 0.5) * (b.w - 8), b.h + 1.2, b.z + (R() - 0.5) * (b.d - 8));
      tanks.setMatrixAt(i, R() < 0.6 ? m4 : m4.makeScale(0, 0, 0));
      tanks.setColorAt(i, col.set(R() < 0.5 ? 0x7a5a40 : 0xb8bcc0));
    });
    for (const m of [huts, tanks]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  }

  // ---- the floor numbers on the numbered tower's face (toward you) and on its avenue side ----
  const numTex = numberTexture();
  const numMat = new THREE.MeshStandardMaterial({ map: numTex, color: 0xd9d9d9, transparent: true, roughness: 0.9, emissive: 0xffffff, emissiveMap: numTex, emissiveIntensity: 0.5, depthWrite: false });
  hazed(numMat);
  {
    const hgt = NUM.floors * FH;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(NUM.x1 - NUM.x0 - 1, hgt), numMat);
    front.position.set((NUM.x0 + NUM.x1) / 2, hgt / 2, NUM.z1 + 0.12);
    const side = new THREE.Mesh(new THREE.PlaneGeometry(NUM.z1 - NUM.z0 - 1, hgt), numMat);
    side.position.set(NUM.x1 + 0.12, hgt / 2, (NUM.z0 + NUM.z1) / 2); side.rotation.y = Math.PI / 2;
    for (const m of [front, side]) { m.renderOrder = 1; m.frustumCulled = false; scene.add(m); }
  }

  // ---- two big advertising screens (they die with the power) ----
  const screenMat = new THREE.ShaderMaterial({
    uniforms: { uTime: CU.uTime, uOn: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float uTime; uniform float uOn; varying vec2 vUv;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main(){ float t = floor(uTime * 0.8); vec2 g = floor(vUv * vec2(6.0, 3.0));
        vec3 c = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h(g + t) + vUv.x * 0.3));
        c *= 0.6 + 0.6 * step(0.5, h(g * 1.7 + t * 0.37));
        gl_FragColor = vec4(mix(vec3(0.015), c * 2.2, uOn), 1.0); }`,
  });
  {
    const L1 = byTag('L1'), hall = byTag('ferryhall');
    const s1 = new THREE.Mesh(new THREE.PlaneGeometry(20, 9), screenMat);
    s1.position.set(L1.x + 2, 10.5, L1.z + L1.d / 2 + 0.2);
    const s2 = new THREE.Mesh(new THREE.PlaneGeometry(34, 7), screenMat);
    s2.position.set(hall.x, 9.2, hall.z + hall.d / 2 + 0.25);
    scene.add(s1, s2);
  }

  // ---- street trees: a trunk and a leafy crown ----
  {
    const trunkMat = ctx.plainMat(0x4a3626, 0.9), leafMat = ctx.plainMat(0xffffff, 0.85);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.24, 1, 6).translate(0, 0.5, 0), trunkMat, TREES.length);
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), leafMat, TREES.length);
    TREES.forEach((t, i) => {
      trunks.setMatrixAt(i, m4.makeScale(1, t.h - t.r * 0.8, 1).setPosition(t.x, 0, t.z));
      e.set(t.seed * 3, t.seed * 7, 0); q.setFromEuler(e);
      crowns.setMatrixAt(i, m4.compose(p.set(t.x, t.h - t.r * 0.55, t.z), q, sc.set(t.r, t.r * 0.85, t.r)));
      crowns.setColorAt(i, col.setHSL(0.27 + 0.06 * t.seed, 0.5, 0.2 + 0.1 * ((t.seed * 7) % 1)));
    });
    for (const m of [trunks, crowns]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
  }
  // ---- lamp posts ----
  {
    const poleMat = ctx.plainMat(0x2e3136, 0.55, { metalness: 0.4 });
    const g = mergeG([new THREE.CylinderGeometry(0.1, 0.15, 1, 6).translate(0, 0.5, 0), new THREE.BoxGeometry(2.2, 0.012, 0.02).translate(0.9, 0.985, 0), new THREE.BoxGeometry(0.8, 0.02, 0.04).translate(1.8, 0.975, 0)]);
    const poles = new THREE.InstancedMesh(g, poleMat, LAMPS.length);
    LAMPS.forEach((l, i) => { e.set(0, l.x > 0 ? Math.PI : 0, 0); q.setFromEuler(e); poles.setMatrixAt(i, m4.compose(p.set(l.x, 0, l.z), q, sc.set(1, l.h, 1))); });
    poles.frustumCulled = false; poles.castShadow = true; scene.add(poles);
  }
  // ---- the statue column, the footbridge, the tram ----
  {
    const stone = ctx.plainMat(0xcfc8b8, 0.8), bronze = ctx.plainMat(0x3f6a58, 0.5, { metalness: 0.5 });
    const col1 = new THREE.Mesh(mergeG([
      new THREE.CylinderGeometry(7, 8, 1.6, 20).translate(0, 0.8, 0), new THREE.BoxGeometry(5, 5, 5).translate(0, 4, 0),
      new THREE.CylinderGeometry(1.5, 1.9, STATUE.h - 13, 16).translate(0, 6.5 + (STATUE.h - 13) / 2, 0), new THREE.BoxGeometry(4.2, 1.2, 4.2).translate(0, STATUE.h - 6.2, 0)]), stone);
    const fig = new THREE.Mesh(mergeG([
      new THREE.CylinderGeometry(0.75, 1.0, 3.6, 10).translate(0, STATUE.h - 3.8, 0), new THREE.SphereGeometry(0.62, 12, 10).translate(0, STATUE.h - 1.5, 0),
      new THREE.BoxGeometry(0.4, 0.4, 2.6).rotateX(-0.9).translate(0.7, STATUE.h - 1.6, 0.9)]), bronze);
    for (const m of [col1, fig]) { m.position.set(STATUE.x, 0, STATUE.z); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    const steel = ctx.plainMat(0x8b9199, 0.5, { metalness: 0.4 }), glass = ctx.plainMat(0x9cc6d6, 0.2, { metalness: 0.3 });
    const fb = [new THREE.BoxGeometry(AV * 2, 0.7, 4).translate(0, FOOTBR.y - 0.35, 0)];
    for (const sz of [-1, 1]) fb.push(new THREE.BoxGeometry(AV * 2, 0.12, 0.12).translate(0, FOOTBR.y + 1.15, sz * 1.9));
    for (let x = -AV + 2; x <= AV - 2; x += 4) for (const sz of [-1, 1]) fb.push(new THREE.BoxGeometry(0.1, 1.2, 0.1).translate(x, FOOTBR.y + 0.6, sz * 1.9));
    for (const x of [-13, 13]) fb.push(new THREE.BoxGeometry(1.2, FOOTBR.y, 1.6).translate(x, FOOTBR.y / 2, 0));
    const fbm = new THREE.Mesh(mergeG(fb), steel);
    fbm.position.z = FOOTBR.z; fbm.castShadow = true; fbm.receiveShadow = true; fbm.frustumCulled = false; scene.add(fbm);
    // the tram: three cars, cream over red, dark windows
    const tr = new THREE.Group();
    const body = ctx.plainMat(0xd9cdb0, 0.5), red = ctx.plainMat(0xb3261e, 0.5), dark = ctx.plainMat(0x15191d, 0.2, { metalness: 0.5 });
    for (let k = 0; k < 3; k++) {
      const z = (k - 1) * 10.2;
      tr.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, 9.8).translate(0, 1.0, z), red));
      tr.add(new THREE.Mesh(new THREE.BoxGeometry(2.62, 1.2, 9.3).translate(0, 2.2, z), dark));
      tr.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 9.8).translate(0, 3.05, z), body));
    }
    tr.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.08).rotateX(0.5).translate(0, 3.7, 0), steel));
    tr.position.set(TRAM.x, 0, TRAM.z); tr.rotation.y = TRAM.yaw;
    tr.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    scene.add(tr);
    void glass;
  }
  // ---- the container terminal on the far quay: gantry cranes, stacks of boxes ----
  {
    const cg = [];
    const H = 62, legW = 22, legD = 26;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cg.push(new THREE.BoxGeometry(1.8, H, 1.8).translate(sx * legW / 2, H / 2, sz * legD / 2));
    for (const sz of [-1, 1]) cg.push(new THREE.BoxGeometry(legW, 2, 1.6).translate(0, H * 0.45, sz * legD / 2), new THREE.BoxGeometry(legW, 2.4, 2).translate(0, H, sz * legD / 2));
    cg.push(new THREE.BoxGeometry(4.5, 3.2, 122).translate(0, H + 1.5, 26));                       // the boom, out over the water (toward you)
    cg.push(new THREE.BoxGeometry(2, 22, 2).translate(0, H + 12, -legD / 2 + 2));                   // the A-frame
    cg.push(new THREE.BoxGeometry(0.6, 0.6, 66).rotateX(-0.32).translate(0, H + 13, 18));            // its stays
    cg.push(new THREE.BoxGeometry(6, 5, 8).translate(0, H - 3.5, -4));                             // the machine house
    const geoC = mergeG(cg);
    const cranes = new THREE.InstancedMesh(geoC, ctx.plainMat(0xffffff, 0.6), CRANES.length);
    CRANES.forEach((c, i) => { cranes.setMatrixAt(i, m4.makeTranslation(c.x, 0, c.z)); cranes.setColorAt(i, col.set(i % 2 ? 0x2b62a8 : 0xd8642a)); });
    cranes.frustumCulled = false; cranes.castShadow = false; scene.add(cranes);
    const BOXC = [0xb3361f, 0x1f5fa8, 0x2c8a55, 0xd9a326, 0xc9c9c4, 0x7a4a2a];
    let nb = 0; for (const s of STACKS) nb += s.n;
    const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(12.2, 2.6, 2.44).translate(0, 1.3, 0), ctx.plainMat(0xffffff, 0.7), nb * 2);
    let k = 0;
    for (const s of STACKS) for (let j = 0; j < s.n; j++) for (const dz of [-1.3, 1.3]) {
      boxes.setMatrixAt(k, m4.makeTranslation(s.x, j * 2.6, s.z + dz));
      boxes.setColorAt(k, col.set(BOXC[(s.col + j * 5 + (dz > 0 ? 2 : 0)) % 6]));
      k++;
    }
    boxes.frustumCulled = false; scene.add(boxes);
  }
  // ---- the harbour bridge: a suspension bridge across the harbour mouth, its road ~160 ft up ----
  {
    const B = BRIDGE, paint = ctx.plainMat(0xb5432c, 0.6), deckMat = ctx.plainMat(0x565b62, 0.8);
    const g = [], d = [];
    d.push(new THREE.BoxGeometry(3200, 4.5, 26).translate(0, B.deck - 2.2, 0));
    for (const px of B.pylons) {
      for (const sz of [-1, 1]) g.push(new THREE.BoxGeometry(9, B.top + 20, 7).translate(px, (B.top - 20) / 2, sz * 12));
      for (const yy of [B.deck + 22, B.deck + 58, B.top - 6]) g.push(new THREE.BoxGeometry(8, 7, 24).translate(px, yy, 0));
    }
    // main cables: a parabola between the pylon tops, straight back-stays to the shores
    const [xa, xb] = B.pylons, mid = (xa + xb) / 2, half = (xb - xa) / 2;
    const cable = (x0, y0, x1, y1, sz) => {
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
      return new THREE.BoxGeometry(L, 2.4, 2.4).rotateZ(Math.atan2(dy, dx)).translate((x0 + x1) / 2, (y0 + y1) / 2, sz * 12);
    };
    const yAt = (x) => B.deck + 7 + (B.top - 6 - B.deck - 7) * Math.pow((x - mid) / half, 2);
    for (const sz of [-1, 1]) {
      for (let k = 0; k < 24; k++) { const x0 = xa + (k / 24) * (xb - xa), x1 = xa + ((k + 1) / 24) * (xb - xa); g.push(cable(x0, yAt(x0), x1, yAt(x1), sz)); }
      g.push(cable(xa - 520, B.deck + 3, xa, B.top - 6, sz), cable(xb, B.top - 6, xb + 520, B.deck + 3, sz));
      // hangers (drawn wide enough to read at this distance)
      for (let x = xa + 20; x < xb; x += 20) g.push(new THREE.BoxGeometry(1.0, yAt(x) - B.deck, 1.0).translate(x, (yAt(x) + B.deck) / 2, sz * 12));
      for (let k = 1; k < 13; k++) { const x = xa - k * 40, y = B.deck + 3 + (B.top - 9 - B.deck) * (1 - k / 13); g.push(new THREE.BoxGeometry(1.0, y - B.deck, 1.0).translate(x, (y + B.deck) / 2, sz * 12)); }
      for (let k = 1; k < 13; k++) { const x = xb + k * 40, y = B.deck + 3 + (B.top - 9 - B.deck) * (1 - k / 13); g.push(new THREE.BoxGeometry(1.0, y - B.deck, 1.0).translate(x, (y + B.deck) / 2, sz * 12)); }
    }
    const steel = new THREE.Mesh(mergeG(g), paint), deck = new THREE.Mesh(mergeG(d), deckMat);
    for (const m of [steel, deck]) { m.position.z = B.z; m.frustumCulled = false; scene.add(m); }
  }
  // ---- the hills: headlands at the bridge's ends and a far range (bare rock and tundra: the snow is gone) ----
  {
    const hillMat = ctx.plainMat(0x5d6b52, 0.95);
    const mk = (x, z, rx, ry, rz, c) => {
      const g = new THREE.IcosahedronGeometry(1, 4);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const a = pos.getX(i), b = pos.getY(i), c2 = pos.getZ(i);
        const k = 1 + 0.16 * Math.sin(a * 5.1 + c2 * 3.3) + 0.1 * Math.sin(a * 11.3 - c2 * 7.7 + b * 3.0) + 0.05 * Math.sin(a * 23.0 + c2 * 19.0);
        pos.setXYZ(i, a * k, Math.max(b, 0) * k, c2 * k);
      }
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, ctx.plainMat(c, 0.95));
      m.position.set(x, -4, z); m.scale.set(rx, ry, rz); m.frustumCulled = false; scene.add(m);
    };
    mk(-1650, BRIDGE.z - 150, 900, 260, 600, 0x56664c);
    mk(1500, BRIDGE.z - 100, 900, 220, 600, 0x5d6b52);
    mk(-2600, -5200, 2600, 760, 900, 0x6b7166);
    mk(900, -6000, 3000, 900, 900, 0x70766c);
    mk(4200, -5000, 2200, 620, 900, 0x687064);
    mk(-300, TERMINAL_Z - 700, 1400, 70, 420, 0x64705a);          // the low hill behind the terminal's town
    void hillMat;
  }
  return { mesh, numMat, screenMat };
}
