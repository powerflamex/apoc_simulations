// The buildings at dusk: one instanced box per building, its front drawn in the shader. Walls in shade (the Sun has set and
// Jupiter lights them from behind), windows lit at random (warm rooms, cool offices), shop fronts glowing at street level, dark
// glass mirroring the afterglow. The power dies at 0:13.5 building by building, far to near (aPow.x: when; they flicker first).
// The supertall on the skyline (the ruler) is its own set of boxes: at 0:26.4 it leans away toward Jupiter and breaks at
// 45% of its height; its top goes over behind the skyline.
import * as THREE from 'three';
import { BLD, RULER, CAM0, SHED, SIDE_Y } from './layout.js';
import { B } from './timeline.js';
import { smooth, clamp, rng } from './util.js';

export const CU = {
  uTime: { value: 0 }, uV: { value: 0 }, uHaze: { value: new THREE.Color(0.2, 0.2, 0.3) }, uHazeD: { value: 20000 },
  uGlowLo: { value: new THREE.Color(0.9, 0.45, 0.2) }, uSkyHi: { value: new THREE.Color(0.04, 0.07, 0.2) }, uFireL: { value: 0 }, uAurL: { value: 0 },
  uGone: { value: new THREE.Vector4(0, 0, 0, 0) },
};

const PARS = /* glsl */ `
uniform float uTime; uniform float uV; uniform vec3 uHaze; uniform float uHazeD; uniform vec3 uGlowLo; uniform vec3 uSkyHi; uniform float uFireL; uniform float uAurL;
varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol; varying vec4 vPow;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rect(vec2 f, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); return s.x * s.y; }
// dusk in a mirror: the afterglow low in the west, deep blue higher up, the dark ground below
vec3 skyRefl(vec3 r) {
  float h = clamp(r.y, -0.3, 1.0);
  vec3 c = mix(uGlowLo * 0.35, uSkyHi, smoothstep(0.0, 0.5, h));
  c += uGlowLo * 0.6 * max(r.z, 0.0) * exp(-max(h, 0.0) * 8.0);
  return mix(c, vec3(0.03, 0.03, 0.035), smoothstep(0.0, -0.12, r.y));
}
// is the power still on in this building (0..1, with a flicker before it goes)
float power(vec4 pw) {
  float t = uV - pw.x;
  if (t < -0.9) return 1.0;
  float fl = step(0.45, h21(vec2(floor(uV * 14.0), pw.z * 91.0)));
  return t < 0.0 ? mix(1.0, fl, smoothstep(-0.9, -0.1, t)) : 0.0;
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
    float g0 = 5.0;
    float colW = kind > 0.5 && kind < 1.5 ? 1.8 : kind > 1.5 && kind < 2.5 ? 3.1 : 2.6;
    if (kind > 3.5) colW = 2.0;
    float nCol = max(1.0, floor(W / colW + 0.5)); colW = W / nCol;
    vec2 g = vec2(u / colW, (y - g0) / FH);
    vec2 id = floor(g), f = fract(g);
    vec2 fw = max(fwidth(g), vec2(1e-4));
    float far = smoothstep(0.2, 0.6, max(fw.x, fw.y));
    float ok = step(0.0, g.y) * step(y, H - 1.2);
    float pw = power(vPow);
    if (abs(vON.y) < 0.5) {
      vec3 N = normalize(vWN);
      vec3 refl = skyRefl(reflect(V, N));
      float fres = 0.15 + 0.85 * pow(1.0 - abs(dot(V, N)), 4.0);
      // which windows are lit: by room (and whole floors of offices), fewer far off
      float litP = vPow.y * mix(1.0, 0.8, far);
      float floorOn = step(0.25, h21(vec2(id.y, seed * 1.7 + face)));
      float lit = step(h21(id + vec2(seed * 0.173, face * 1.37)), litP) * mix(1.0, floorOn, step(3.5, kind));
      vec3 warm = mix(vec3(1.0, 0.68, 0.36), vec3(0.95, 0.9, 0.78), step(0.6, h21(id * 1.3 + seed)));
      if (kind > 0.5 && kind < 1.5 || kind > 3.5) warm = mix(warm, vec3(0.82, 0.9, 1.0), 0.45);
      float bright = 0.55 + 0.9 * h21(id * 2.7 + seed);
      float win;
      vec3 col;
      if (kind > 0.5 && kind < 1.5 || kind > 3.5) {
        win = rect(f, vec2(0.05, 0.12), vec2(0.95, 0.96), fw) * ok;
        col = mix(base * 0.35, base * 0.12 + refl * 0.3, win);
      } else if (kind > 1.5 && kind < 2.5) {
        win = rect(f, vec2(0.3, 0.2), vec2(0.7, 0.82), fw) * ok;
        col = mix(base * 0.55, vec3(0.04) + refl * 0.25, win);
      } else {
        win = rect(f, vec2(0.16, 0.22), vec2(0.84, 0.86), fw) * ok;
        col = mix(base * 0.5, vec3(0.04) + refl * 0.25, win);
      }
      // far off: the average of the front (with floors and columns of light still showing as a speckle)
      // (far off a lit room is a dot: whole windows lit or not, at a lower share, on a dark front)
      float farLit = step(h21(floor(vec2(u / colW, (y - g0) / FH)) + vec2(seed * 0.31, face)), litP * 0.55);
      vec3 em = warm * bright * lit * win * 1.25;
      em = mix(em, warm * 0.9 * farLit * ok * (0.6 + 0.8 * h21(id + 3.0)), far);
      col = mix(col, base * 0.14 + refl * 0.08, far * 0.85);
      // street level: shop fronts, lit
      if (y < g0 && y > 0.3) {
        float nb = max(1.0, floor(W / 6.0));
        float bay = fract(u / (W / nb));
        float bid = floor(u / (W / nb));
        float pane = step(0.4, y) * step(y, g0 - 1.4) * step(0.06, bay) * step(bay, 0.94);
        vec3 inside = mix(vec3(1.0, 0.75, 0.45), vec3(0.85, 0.9, 1.0), step(0.6, h21(vec2(bid, seed)))) * (0.6 + 0.5 * h21(vec2(bid, seed + 3.0)));
        col = mix(base * 0.4, vec3(0.05), pane);
        em = mix(em, inside * 1.4 * pane, 1.0 - far * 0.5);
        float band = step(g0 - 1.3, y) * step(y, g0 - 0.3);
        vec3 bc = 0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h21(vec2(bid, seed * 2.1))));
        em += bc * band * 0.8 * step(0.5, h21(vec2(bid + 7.0, seed)));
      }
      // aviation lights on the tall ones' roofs (blinking red: they have their own batteries, they stay on)
      em += vec3(1.0, 0.05, 0.02) * 6.0 * step(H - 1.2, y) * step(80.0, H) * step(0.5, fract(uTime * 0.7 + seed * 0.37)) * rect(fract(vec2(u / 6.0, 0.5)), vec2(0.4, 0.0), vec2(0.6, 1.0), fw);
      totalEmissiveRadiance += em * pw;
      // the fire's light at the end on the fronts that face it (none here face east, so only a little)
      diffuseColor.rgb = col;
    } else {
      diffuseColor.rgb = base * 0.4;
    }
    totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.5, 0.18) * uFireL + vec3(0.15, 0.6, 0.3) * uAurL);
  }
`;

function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, CU);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aS; attribute vec3 aCol; attribute vec4 aPow;
        varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol; varying vec4 vPow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLoc = position - vec3(0.0, 0.5, 0.0); vON = normal; vS = aS; vCol = aCol; vPow = aPow;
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
  m.customProgramCacheKey = () => 'dusk-facade-v1';
  return m;
}

// when each building's power dies: the skyline first, then the harbour fronts from the far end toward you (a front running
// ~60 m/s along the harbour), the cafe and the lamps by you last
export const powerOff = (x, z) => {
  const d = Math.hypot(x - CAM0.x, z - CAM0.z);
  if (d > 2500) return B.blackout + Math.min(0.5, (d - 2500) / 4000) + 0.2 * Math.sin(x * 0.01);
  return B.blackout + 0.6 + Math.max(0, 700 - d) / 300;
};

export function makeCity(scene) {
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  const geo = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1).translate(0, 0.5, 0);
  // the ruler: three setbacks and a crown, its own instances (index 0..3) so it can lean and break
  const RB = [
    { w: RULER.w, h: 0.45 * RULER.h }, { w: RULER.w * 0.8, h: 0.35 * RULER.h }, { w: RULER.w * 0.6, h: 0.17 * RULER.h }, { w: RULER.w * 0.36, h: 0.03 * RULER.h },
  ];
  const all = [...BLD.map((b) => ({ ...b })), ...RB.map((r, i) => ({ x: RULER.x, y: 2, z: RULER.z, w: r.w, d: r.w, h: r.h, kind: 4, col: 0x6f8aa8, ruler: i }))];
  const n = all.length;
  const aS = new Float32Array(n * 4), aCol = new Float32Array(n * 3), aPow = new Float32Array(n * 4);
  const mesh = new THREE.InstancedMesh(geo, facadeMaterial(), n);
  const R = rng(9);
  all.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z);
    mesh.setMatrixAt(i, m4);
    aS.set([(i * 0.6180339) % 1, b.kind, 0, b.h], i * 4);
    const lp = b.kind === 4 ? 0.55 + 0.25 * R() : 0.45 + 0.35 * R();
    aPow.set([powerOff(b.x, b.z), lp, R(), 0], i * 4);
    col.set(b.col).convertSRGBToLinear();
    aCol.set([col.r, col.g, col.b], i * 3);
  });
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  geo.setAttribute('aPow', new THREE.InstancedBufferAttribute(aPow, 4));
  mesh.frustumCulled = false;
  mesh.receiveShadow = true; mesh.castShadow = false;
  scene.add(mesh);
  const i0 = BLD.length;
  // its spire (a thin mast with a light at the tip)
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 3.2, RULER.spire, 6).translate(0, RULER.spire / 2, 0), new THREE.MeshStandardMaterial({ color: 0xb8c4d0, roughness: 0.4, metalness: 0.5 }));
  scene.add(spire);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), piv = new THREE.Vector3();
  // ---- the shedding front: a 1.6 m concrete slab with dark windows, in two pieces (it breaks at 45% of its height as it goes) ----
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  { const g = cv.getContext('2d'); g.fillStyle = '#b8b0a4'; g.fillRect(0, 0, 512, 512);
    const nx = 30, ny = 30;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const r = Math.random; g.fillStyle = `rgb(${20 + 20 * ((i * 7 + j * 13) % 5) / 5},${24 + 18 * ((i * 3 + j * 5) % 7) / 7},${30})`; g.fillRect(i * 512 / nx + 3, j * 512 / ny + 4, 512 / nx - 6, 512 / ny - 9); }
    g.fillStyle = 'rgba(0,0,0,0.12)'; for (let j = 0; j < ny; j++) g.fillRect(0, j * 512 / ny, 512, 2); }
  const slabTex = new THREE.CanvasTexture(cv); slabTex.colorSpace = THREE.SRGBColorSpace; slabTex.anisotropy = 8;
  const slabMat = new THREE.MeshStandardMaterial({ map: slabTex, roughness: 0.85 });
  const SL = SHED.z1 - SHED.z0, HB = 0.45 * SHED.h;
  const mkPiece = (h0, h1) => {
    const g = new THREE.BoxGeometry(1.6, h1 - h0, SL).translate(0.8, (h0 + h1) / 2, 0);
    // (texture the piece's part of the facade on its +x face)
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, (h0 + uv.getY(i) * (h1 - h0)) / SHED.h);
    const m = new THREE.Mesh(g, slabMat); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m;
  };
  const slabLo = mkPiece(0, HB), slabHi = mkPiece(HB, SHED.h);
  const shed = { ang: 0, angHi: 0, land: B.block + 1.9, hinge: new THREE.Vector3(SHED.x1, SIDE_Y, (SHED.z0 + SHED.z1) / 2), topPos: new THREE.Vector3() };
  return {
    mesh,
    // the ruler's top (for the glows: its aviation light), and where it is
    rulerTop: new THREE.Vector3(),
    shed,
    frame(v, s) {
      CU.uV.value = v;
      // the shedding front: it peels off its block at 0:26.5 and goes over into the harbour (+x), its top half breaking away and
      // turning further; it lands across the mud at ~0:28.4
      {
        const f = smooth(B.block, B.block + 1.9, v);
        const ang = (Math.PI / 2 - 0.05) * f * f;
        shed.ang = ang;
        slabLo.position.copy(shed.hinge); slabLo.rotation.set(0, 0, -ang);
        // the top piece: hinged at the break, it turns further and drops
        const brk = smooth(B.block + 0.6, B.block + 1.9, v);
        const a2 = ang + 0.35 * brk;
        const hp = new THREE.Vector3(0, HB, 0).applyEuler(slabLo.rotation).add(shed.hinge);
        slabHi.position.copy(hp).add(new THREE.Vector3(6 * brk, -4 * brk, 0)); slabHi.rotation.set(0, 0, -a2);
        slabHi.position.sub(new THREE.Vector3(0, HB, 0).applyEuler(slabHi.rotation));
        shed.topPos.set(0, SHED.h, 0).applyEuler(slabHi.rotation).add(slabHi.position);
        // (from 0:23 the harbour's mud slides; the slab, landed, stays where it hits)
        slabLo.visible = slabHi.visible = v > B.block - 3 || true;
      }
      // the ruler leans away (toward Jupiter, -z) from 0:26.4, and at 0:27.3 breaks at 45% of its height; its top goes over
      const lean = 0.05 * smooth(B.tower, B.tower + 0.9, v);
      const brk = smooth(B.tower + 0.9, B.tower + 3.6, v);
      const fallA = lean + 1.25 * brk * brk;
      const hBrk = 0.45 * RULER.h;
      let y = 2;
      const tops = [];
      RB.forEach((r, k) => {
        const y0 = y, y1 = y + r.h; y = y1;
        // the part above the break turns about the break's far edge; the part below leans only
        const above = y0 >= hBrk - 1e-3;
        const ang = above ? fallA : lean;
        piv.set(RULER.x, 2 + (above ? hBrk : 0), RULER.z - RULER.w / 2);
        e.set(-ang, 0, 0.12 * brk * (above ? 1 : 0)); q.setFromEuler(e);
        // this block's base centre, relative to the pivot, turned
        p.set(RULER.x, y0 + (above ? -1.2 * brk * brk * 40 : 0), RULER.z).sub(piv).applyQuaternion(q).add(piv);
        m4.compose(p, q, sc.set(r.w, r.h, r.w));
        mesh.setMatrixAt(i0 + k, m4);
        tops.push(p.clone().add(new THREE.Vector3(0, r.h, 0).applyQuaternion(q)));
      });
      mesh.instanceMatrix.needsUpdate = true;
      // the spire on the top block
      const top = tops[tops.length - 1];
      spire.position.copy(top);
      e.set(-fallA, 0, 0.12 * brk); spire.quaternion.setFromEuler(e);
      this.rulerTop.copy(top).add(new THREE.Vector3(0, RULER.spire, 0).applyQuaternion(spire.quaternion));
    },
  };
}
