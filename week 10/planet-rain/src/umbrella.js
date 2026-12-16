// Street umbrellas, instanced: an 8-panel canopy (radius 0.5 m) and its ribs + shaft. Each one's damage is an
// instance attribute aD = (acid, frost, holes, burn), its colour aCol:
//   acid  0..1  the fabric eaten away in growing holes with brown edges; at 1 only the bare ribs are left
//   frost 0..1  rime spreads from the drops' spots, then cracks run through it (the canopy shatters at 1+: hidden)
//   holes 0..1  punched through by stones (Neptune)
//   burn  0..1  burning from the rim inward, a glowing edge (iron; not used much)
// Built round the apex (local origin), the shaft down -y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LU } from './look.js';
import { GLSL_COMMON } from './street.js';

export const RAD = 0.5, SHAFT = 0.92;

export function makeUmbrellas(scene, n) {
  // canopy: polar grid, the dome drops 0.17 m at the rim, panels belly between ribs
  const NR = 6, NA = 48;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) {
    const r = i / NR, a = (j / NA) * Math.PI * 2;
    const pa = ((a / (Math.PI * 2 / 8)) % 1);
    const mid = Math.sin(pa * Math.PI);
    const rr = r * RAD * (1 - 0.06 * mid * r);
    const y = -0.17 * r * r * (1 + 0.1 * mid);
    pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
    uv.push(r, j / NA);
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + NA + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const cg0 = new THREE.BufferGeometry();
  cg0.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  cg0.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  cg0.setIndex(idx);
  cg0.computeVertexNormals();
  const cg = new THREE.InstancedBufferGeometry().copy(cg0);
  const aD = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  cg.setAttribute('aD', aD); cg.setAttribute('aCol', aCol);
  const cm = new THREE.ShaderMaterial({
    uniforms: { ...LU },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aD; attribute vec4 aCol;
      varying vec2 vUv; varying vec4 vD; varying vec4 vCol; varying vec3 vW; varying vec3 vN;
      void main() {
        vUv = uv; vD = aD; vCol = aCol;
        vec3 p = position;
        // eaten fabric sags between the ribs
        p.y -= aD.x * aD.x * 0.12 * uv.x * sin(fract(uv.y * 8.0) * 3.14159);
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      varying vec2 vUv; varying vec4 vD; varying vec4 vCol; varying vec3 vW; varying vec3 vN;
      void main() {
        if (vD.y > 1.0) discard;            // shattered
        vec2 q = vec2(cos(vUv.y * 6.2832), sin(vUv.y * 6.2832)) * vUv.x * 2.0 + vCol.a * 9.0;
        float nz = fb(q * 2.2) * 0.65 + vn(q * 9.0) * 0.35;
        float a = vD.x;
        // the acid works in from the rim and from spots, the panels go first, the rib lines last
        float rib = 1.0 - smoothstep(0.0, 0.06, abs(fract(vUv.y * 8.0 + 0.5) - 0.5));
        float eat = nz * 0.8 + 0.25 * (1.0 - vUv.x) + 0.25 * rib;
        if (a > 0.0 && eat < a * 1.3 - 0.12) discard;
        float burn = vD.w;
        if (burn > 0.0 && nz + 0.4 * (1.0 - vUv.x) < burn * 1.4 - 0.1) discard;
        // holes punched by stones
        if (vD.z > 0.0) {
          vec2 hp = q * 1.7; vec2 c = floor(hp);
          float hx = hh(c + 4.0);
          float hr = length(fract(hp) - 0.5 - 0.25 * (vec2(hh(c + 1.0), hh(c + 2.0)) - 0.5));
          if (hx < vD.z * 0.8 && hr < 0.18) discard;
        }
        vec3 alb = vCol.rgb;
        // a pale band at the rim, panel seams
        alb *= 0.88 + 0.12 * smoothstep(0.85, 1.0, vUv.x) + 0.08 * rib;
        float edge = a > 0.0 ? smoothstep(a * 1.3 - 0.02, a * 1.3 - 0.14, eat) : 0.0;
        alb = mix(alb, vec3(0.3, 0.2, 0.06), edge);
        // frost: white rime blooms from spots, then cracks
        float fr = vD.y;
        if (fr > 0.0) {
          float spots = smoothstep(1.0 - fr * 1.2, 1.0 - fr * 1.2 + 0.15, fb(q * 1.3 + 3.0));
          alb = mix(alb, vec3(0.9, 0.94, 1.0), clamp(spots + fr * 0.4, 0.0, 1.0));
          float cr = smoothstep(0.03, 0.0, abs(vn(q * 4.0) - 0.5)) * smoothstep(0.5, 0.9, fr);
          alb = mix(alb, vec3(0.15, 0.18, 0.22), cr);
        }
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 col = shade(alb, N);
        if (!gl_FrontFacing) col *= 0.55;
        if (burn > 0.0) col += vec3(3.0, 1.0, 0.2) * smoothstep(0.08, 0.0, abs(nz + 0.4 * (1.0 - vUv.x) - (burn * 1.4 - 0.1)));
        col = fogit(col, length(vW - cameraPosition));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const canopy = new THREE.InstancedMesh(cg, cm, n);
  canopy.frustumCulled = false;
  scene.add(canopy);
  // ribs (8, following the dome), the shaft and a hooked handle
  const parts = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const pts = [];
    for (let i = 0; i <= 6; i++) { const r = i / 6; pts.push(new THREE.Vector3(Math.cos(a) * r * RAD, -0.17 * r * r - 0.006, Math.sin(a) * r * RAD)); }
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, 0.006, 4, false));
  }
  parts.push(new THREE.CylinderGeometry(0.008, 0.008, SHAFT, 6).translate(0, -SHAFT / 2 + 0.03, 0));
  parts.push(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8).translate(0, -SHAFT + 0.06, 0));
  parts.push(new THREE.CylinderGeometry(0.01, 0.004, 0.06, 6).translate(0, 0.05, 0));
  const rg = mergeGeometries(parts.map((g) => g.toNonIndexed()));
  const ribs = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.4, metalness: 0.7 }), n);
  ribs.frustumCulled = false;
  scene.add(ribs);
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const C = new THREE.Color();
  return {
    color(i, c, seed) { C.set(c).convertSRGBToLinear(); aCol.array.set([C.r, C.g, C.b, seed], i * 4); aCol.needsUpdate = true; },
    set(i, m, d = [0, 0, 0, 0], visible = true) {
      canopy.setMatrixAt(i, visible ? m : hide); ribs.setMatrixAt(i, visible ? m : hide);
      aD.array.set(d, i * 4);
    },
    commit() { canopy.instanceMatrix.needsUpdate = true; ribs.instanceMatrix.needsUpdate = true; aD.needsUpdate = true; },
  };
}
