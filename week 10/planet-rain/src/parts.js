// Immediate-mode particles, filled from scratch every frame (everything is a pure function of time):
//   puff(x,y,z, size, r,g,b,a, kind)   soft billboards: kind 0 smoke (lit), 1 fire (glows), 2 fog/haze (flat), 3 glint (glows)
//   streak(x0,y0,z0, x1,y1,z1, width, r,g,b,a)   glowing capsules between two points (sparks, glowing drops' trails)
//   piece(matrix-ish: x,y,z, rx,ry,rz, sx,sy,sz, color, glow)   small lit boxes (chips, shards, rags, panels)
import * as THREE from 'three';
import { LU } from './look.js';

const MAXP = 9000, MAXS = 5000, MAXD = 3000;

const PUFF_V = /* glsl */ `
attribute vec4 iPos; attribute vec4 iCol; attribute vec2 iK;
varying vec4 vCol; varying vec2 vUv; varying float vKind; varying float vSeed; varying float vFog; varying vec3 vWP;
uniform float uFogD;
void main() {
  vUv = position.xy;
  vCol = iCol; vKind = iK.x; vSeed = iK.y;
  vec4 mv = modelViewMatrix * vec4(iPos.xyz, 1.0);
  float a = iK.x > 4.5 ? 0.0 : iK.y * 6.2831;
  vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
  if (iK.x > 4.5) q.y = q.y * 1.9 + 0.9;      // flame tongues: tall, standing on their foot
  mv.xy += q * iPos.w;
  vWP = iPos.xyz;
  float d = -mv.z;
  vFog = 1.0 - exp(-pow(uFogD * d, 1.5));
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_F = /* glsl */ `
uniform vec3 uFogCol; uniform vec3 uHemiSky; uniform vec3 uHemiGnd; uniform vec3 uSunCol; uniform float uT; uniform float uAdd;
varying vec4 vCol; varying vec2 vUv; varying float vKind; varying float vSeed; varying float vFog; varying vec3 vWP;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  vec2 p = vUv * 2.2 + vSeed * 17.0;
  float nz = n2(p) * 0.55 + n2(p * 2.3 + 3.1) * 0.3 + n2(p * 5.1) * 0.15;
  float a;
  vec3 c;
  if (vKind < 0.5) {            // smoke: lumpy, lit from above
    a = smoothstep(1.0, 0.25, r + (nz - 0.5) * 0.75) * vCol.a;
    float up = clamp(0.5 + vUv.y * 0.5 + (nz - 0.5) * 0.6, 0.0, 1.0);
    c = vCol.rgb * mix(uHemiGnd, uHemiSky, up) * 1.3 + vCol.rgb * uSunCol * 0.25 * up;
    c = mix(c, uFogCol, vFog);
  } else if (vKind < 1.5) {     // fire: bright core, ragged edge
    float e = r + (nz - 0.5) * 0.9;
    a = smoothstep(1.0, 0.35, e) * vCol.a;
    float core = smoothstep(0.75, 0.0, e);
    c = vCol.rgb * (0.55 + 1.1 * core);
    c = mix(c, uFogCol, vFog * 0.5);
  } else if (vKind < 2.5) {     // fog / haze: very soft, flat-lit
    a = smoothstep(1.0, 0.0, r) * (0.6 + 0.4 * nz) * vCol.a;
    c = vCol.rgb * mix(uHemiGnd, uHemiSky, 0.6) * 1.2;
    c = mix(c, uFogCol, vFog);
  } else if (vKind > 4.5) {     // a flame tongue: wide at the foot, licking up to a ragged tip, hot core
    float yy = vUv.y * 0.5 + 0.5;                    // 0 at the foot .. 1 at the top
    float sway = (n2(vec2(yy * 3.0 - uT * 4.0, vSeed * 13.0)) - 0.5) * 0.5 * yy;
    float w = 0.62 * pow(1.0 - yy, 0.8) * (0.85 + 0.3 * n2(vec2(yy * 6.0 - uT * 9.0, vSeed * 7.0)));
    float dx = abs(vUv.x - sway);
    if (dx > w || yy > 0.98) discard;
    float core = 1.0 - dx / max(w, 1e-3);
    float tip = smoothstep(0.55, 0.95, yy);
    a = smoothstep(0.0, 0.25, core) * (1.0 - tip * 0.7) * vCol.a;
    c = mix(vec3(1.0, 0.28, 0.03), vec3(1.7, 1.25, 0.5), core * (1.0 - yy)) * vCol.rgb * 1.2;
    c = mix(c, vec3(0.9, 0.15, 0.02) * vCol.rgb, tip);
  } else if (vKind > 3.5) {     // unlit billow: its own colour, lumpy edge, little fog (the storm wall)
    a = smoothstep(1.0, 0.3, r + (nz - 0.5) * 0.8) * vCol.a;
    c = vCol.rgb * (0.85 + 0.3 * nz);
    c = mix(c, uFogCol, vFog * 0.35);
  } else {                      // glint: a bright point with a little star
    float star = max(0.0, 1.0 - abs(vUv.x) * 9.0) * max(0.0, 1.0 - abs(vUv.y) * 1.2) + max(0.0, 1.0 - abs(vUv.y) * 9.0) * max(0.0, 1.0 - abs(vUv.x) * 1.2);
    a = (exp(-r * r * 18.0) + 0.6 * star) * vCol.a;
    c = vCol.rgb;
  }
  if (a < 0.003) discard;
  gl_FragColor = uAdd > 0.5 ? vec4(c * a, 1.0) : vec4(c, a);
}`;

const STREAK_V = /* glsl */ `
attribute vec3 iA; attribute vec3 iB; attribute vec4 iCol; attribute float iW;
varying vec4 vCol; varying vec2 vUv; varying float vFog;
uniform vec2 uRes; uniform float uFogD;
void main() {
  vec4 ca = projectionMatrix * modelViewMatrix * vec4(iA, 1.0);
  vec4 cb = projectionMatrix * modelViewMatrix * vec4(iB, 1.0);
  // keep both ends in front of the camera
  if (ca.w < 0.05) ca = mix(cb, ca, (cb.w - 0.05) / max(cb.w - ca.w, 1e-4));
  if (cb.w < 0.05) cb = mix(ca, cb, (ca.w - 0.05) / max(ca.w - cb.w, 1e-4));
  vec2 sa = ca.xy / ca.w * uRes * 0.5, sb = cb.xy / cb.w * uRes * 0.5;
  vec2 dir = sb - sa; float L = length(dir);
  dir = L > 1e-3 ? dir / L : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float wpx = max(1.2, iW * uRes.y * 0.5 * projectionMatrix[1][1] / max(mix(ca.w, cb.w, position.y), 0.05));
  vec4 c = mix(ca, cb, position.y);
  vec2 s = mix(sa, sb, position.y) + nrm * position.x * wpx + dir * (position.y * 2.0 - 1.0) * wpx;
  c.xy = s / (uRes * 0.5) * c.w;
  gl_Position = c;
  vUv = vec2(position.x, position.y);
  vCol = iCol;
  vCol.a *= min(1.0, wpx / 1.2) * min(1.0, 1.6 / max(1.0, wpx * 0.12));
  vFog = 1.0 - exp(-pow(uFogD * c.w, 1.5));
}`;
const STREAK_F = /* glsl */ `
varying vec4 vCol; varying vec2 vUv; varying float vFog;
uniform vec3 uFogCol;
void main() {
  float a = clamp(1.0 - vUv.x * vUv.x, 0.0, 1.0) * (0.35 + 0.65 * vUv.y) * vCol.a;
  vec3 c = mix(vCol.rgb, uFogCol * 0.6, vFog * 0.6);
  gl_FragColor = vec4(c * a, 1.0);
}`;

export function makeParts(scene) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const common = () => ({ uFogCol: LU.uFogCol, uFogD: LU.uFogD, uHemiSky: LU.uHemiSky, uHemiGnd: LU.uHemiGnd, uSunCol: LU.uSunCol, uT: LU.uT });
  const mkPuffs = (add) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const col = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 4), 4).setUsage(THREE.DynamicDrawUsage);
    const k = new THREE.InstancedBufferAttribute(new Float32Array(MAXP * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', pos); g.setAttribute('iCol', col); g.setAttribute('iK', k);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ uniforms: { ...common(), uAdd: { value: add ? 1 : 0 } }, vertexShader: PUFF_V, fragmentShader: PUFF_F,
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, premultipliedAlpha: false });
    if (add) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; }
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.renderOrder = add ? 6 : 5;
    scene.add(mesh);
    return { g, pos, col, k, n: 0 };
  };
  const soft = mkPuffs(false), glow = mkPuffs(true);

  const sg = new THREE.InstancedBufferGeometry();
  const sq = new THREE.BufferGeometry();
  sq.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  sq.setIndex([0, 1, 2, 0, 2, 3]);
  sg.index = sq.index; sg.setAttribute('position', sq.attributes.position);
  const sA = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const sB = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const sC = new THREE.InstancedBufferAttribute(new Float32Array(MAXS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const sW = new THREE.InstancedBufferAttribute(new Float32Array(MAXS), 1).setUsage(THREE.DynamicDrawUsage);
  sg.setAttribute('iA', sA); sg.setAttribute('iB', sB); sg.setAttribute('iCol', sC); sg.setAttribute('iW', sW);
  sg.instanceCount = 0;
  const sm = new THREE.ShaderMaterial({ uniforms: { uRes: { value: new THREE.Vector2(1080, 1920) }, uFogCol: LU.uFogCol, uFogD: LU.uFogD },
    vertexShader: STREAK_V, fragmentShader: STREAK_F, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const smesh = new THREE.Mesh(sg, sm);
  smesh.frustumCulled = false; smesh.renderOrder = 7;
  scene.add(smesh);
  let ns = 0;

  // pieces: lit boxes, and glowing ones
  const box = new THREE.BoxGeometry(1, 1, 1);
  const mkD = (glowing) => {
    const mat = glowing ? new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: true }) : new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.15 });
    const m = new THREE.InstancedMesh(box, mat, MAXD);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.frustumCulled = false; m.count = 0;
    scene.add(m);
    return m;
  };
  const dLit = mkD(false), dGlow = mkD(true);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();

  const putPuff = (P, x, y, z, s, r, g, b, a, kind, seed) => {
    if (P.n >= MAXP || a <= 0.002 || s <= 0) return;
    const i = P.n++;
    P.pos.array.set([x, y, z, s], i * 4); P.col.array.set([r, g, b, a], i * 4); P.k.array.set([kind, seed], i * 2);
  };
  return {
    begin() { soft.n = 0; glow.n = 0; ns = 0; dLit.count = 0; dGlow.count = 0; },
    puff(x, y, z, s, r, g, b, a, kind = 0, seed = 0) { putPuff(kind === 1 || kind === 3 || kind === 5 ? glow : soft, x, y, z, s, r, g, b, a, kind, seed); },
    streak(x0, y0, z0, x1, y1, z1, w, r, g, b, a) {
      if (ns >= MAXS || a <= 0.002) return;
      const i = ns++;
      sA.array.set([x0, y0, z0], i * 3); sB.array.set([x1, y1, z1], i * 3); sC.array.set([r, g, b, a], i * 4); sW.array[i] = w;
    },
    piece(x, y, z, rx, ry, rz, sx, sy, sz, color, glowing = false) {
      const m = glowing ? dGlow : dLit;
      if (m.count >= MAXD) return;
      const i = m.count++;
      Q.setFromEuler(E.set(rx, ry, rz));
      M4.compose(V.set(x, y, z), Q, S.set(sx, sy, sz));
      m.setMatrixAt(i, M4);
      if (typeof color === 'number') C.set(color); else C.setRGB(color[0], color[1], color[2]);
      m.setColorAt(i, C);
    },
    end() {
      for (const P of [soft, glow]) {
        P.g.instanceCount = P.n;
        for (const a of [P.pos, P.col, P.k]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, P.n * a.itemSize); }
      }
      sg.instanceCount = ns;
      for (const a of [sA, sB, sC, sW]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, ns * a.itemSize); }
      for (const m of [dLit, dGlow]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    },
  };
}
