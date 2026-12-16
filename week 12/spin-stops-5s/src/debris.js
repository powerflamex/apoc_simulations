// What the wind tears off (physics.mjs point 4): everything starts at rest on its building, palm or post, coming at you at
// 1,040 mph, and the air (moving with you) drags it along: with quadratic drag it covers g(t) = V0 t - L ln(1 + V0 t / L)
// eastward on the ground, so seen from you it comes L ln(1 + V0 t / L) metres your way and then hangs, drifting ahead as
// you slow down. L = 2 m / (rho Cd A): a frond or a sheet of paper ~0.2-1 m (it hangs where it was torn off), a glass shard
// ~18 m (comes ~50-90 m), a cladding panel ~600 m (keeps coming at you, slowing, and falls).
// All on the GPU: per-instance origin (D, x, y), tear time, L, fall speed, size; the shader places it at story time uS.
import * as THREE from 'three';
import { BUILDINGS, CENTRE, KERB, FRONT, CROSS, CROSS_W } from './layout.js';
import { V0, S } from './timeline.js';
import { rng } from './util.js';

export const DU = { uS: { value: 0 }, uSS: { value: 0 }, uSun: { value: new THREE.Vector3(-0.2, 0.52, 0.83).normalize() }, uSunC: { value: new THREE.Color(1, 0.95, 0.85) }, uAmb: { value: new THREE.Color(0.35, 0.4, 0.5) } };

const VERT = /* glsl */ `
  attribute vec4 aA;   // D, x0, y0, s0 (tear time)
  attribute vec4 aB;   // L (drag length), fall (m/s; < 0 = free fall), size, seed
  attribute vec4 aC;   // dx (sideways pop), dy (upward pop), tumble rate, tint
  uniform float uS; uniform float uSS;
  varying vec3 vN; varying vec3 vW; varying float vSeed; varying float vTint; varying vec2 vUv;
  mat3 rotAxis(vec3 a, float t) { float c = cos(t), s = sin(t), k = 1.0 - c; return mat3(c + a.x*a.x*k, a.y*a.x*k + a.z*s, a.z*a.x*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.z*a.y*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
  void main() {
    float t = uS - aA.w;
    float seed = aB.w;
    vSeed = seed; vTint = aC.w; vUv = uv;
    if (t <= 0.0) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
    float L = aB.x;
    float g = L < 0.05 ? ${V0.toFixed(2)} * t : ${V0.toFixed(2)} * t - L * log(1.0 + ${V0.toFixed(2)} * t / L);
    vec3 c;
    c.z = -aA.x - g + uSS;
    c.x = aA.y + aC.x * (1.0 - exp(-t / 0.06));
    float up = aC.y * t;
    c.y = aB.y < 0.0 ? aA.z + up - 4.9 * t * t : aA.z + up * exp(-t * 3.0) - aB.y * t + 0.25 * sin(t * 7.0 + seed * 40.0);
    if (c.y < -0.1) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
    vec3 ax = normalize(vec3(sin(seed * 91.0), cos(seed * 37.0), sin(seed * 53.0 + 1.0)) + 1e-3);
    mat3 R = rotAxis(ax, seed * 6.28 + aC.z * t);
    vec3 ps = position * aB.z;
#ifdef GLASS
    ps.y *= 0.8 + 2.2 * fract(seed * 17.3);           // slivers: some long and thin, some chunky
    ps.x *= 0.6 + 0.7 * fract(seed * 29.1);
#endif
    vec3 p = R * ps;
    vN = normalize(R * normal);
    vec4 wp = modelMatrix * vec4(c + p, 1.0);
    vW = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const FRAG = (kind) => /* glsl */ `
  uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uAmb;
  varying vec3 vN; varying vec3 vW; varying float vSeed; varying float vTint; varying vec2 vUv;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vW);
    if (dot(N, V) < 0.0) N = -N;
    float dif = max(dot(N, uSun), 0.0);
    vec3 col; float alpha = 1.0;
    ${kind === 'glass' ? `
      vec3 H = normalize(uSun + V);
      float gl = pow(max(dot(N, H), 0.0), 220.0) * smoothstep(0.25, 0.5, vTint);
      float fr = pow(1.0 - abs(dot(N, V)), 2.5);
      float edge = smoothstep(0.72, 0.98, vUv.x);                    // the broken edges (thick glass looks green there)
      vec3 sky = mix(vec3(0.42, 0.55, 0.68), vec3(0.75, 0.82, 0.88), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
      col = mix(vec3(0.16, 0.24, 0.25), sky, 0.25 + 0.6 * fr) + vec3(0.25, 0.5, 0.42) * edge * 0.8 + uSunC * gl * 5.0;
      alpha = clamp(0.28 + 0.55 * fr + 0.5 * edge + gl, 0.0, 0.95);
    ` : kind === 'frond' ? `
      vec3 base = mix(vec3(0.16, 0.32, 0.08), vec3(0.34, 0.42, 0.12), vTint);
      col = base * (uAmb + uSunC * dif * 1.1);
    ` : kind === 'paper' ? `
      vec3 base = mix(vec3(0.92, 0.91, 0.88), vec3(0.85, 0.82, 0.7), step(0.7, vTint));
      col = base * (uAmb + uSunC * dif * 1.0);
    ` : kind === 'awning' ? `
      vec3 base = 0.36 + 0.3 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + vTint));
      float stripe = step(0.5, fract(vUv.x * 6.0));
      base = mix(base, vec3(0.75, 0.73, 0.68), stripe * step(0.5, fract(vTint * 7.0)));
      col = base * (uAmb + uSunC * dif * 1.0);
    ` : `
      // cladding panels and roof gear: stone, metal, painted concrete
      vec3 base = vTint < 0.33 ? vec3(0.42, 0.4, 0.37) : vTint < 0.66 ? vec3(0.3, 0.31, 0.33) : vec3(0.52, 0.46, 0.38);
      // broken edges and grime
      base *= 0.75 + 0.35 * fract(sin(dot(floor(vUv * 5.0), vec2(12.9, 78.2)) + vSeed * 30.0) * 43758.5);
      col = base * (uAmb + uSunC * dif * 1.2);
    `}
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

function system(scene, geo, kind, list) {
  const n = list.length;
  const aA = new Float32Array(n * 4), aB = new Float32Array(n * 4), aC = new Float32Array(n * 4);
  list.forEach((d, i) => { aA.set(d.A, i * 4); aB.set(d.B, i * 4); aC.set(d.C, i * 4); });
  const g = geo.clone();
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 4));
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4));
  g.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 4));
  const glassy = kind === 'glass';
  const mat = new THREE.ShaderMaterial({ uniforms: DU, vertexShader: VERT, fragmentShader: FRAG(kind), side: THREE.DoubleSide,
    defines: glassy ? { GLASS: 1 } : {}, transparent: glassy, depthWrite: !glassy });
  const mesh = new THREE.InstancedMesh(g, mat, n);
  mesh.frustumCulled = false; mesh.castShadow = false;
  scene.add(mesh);
  return mesh;
}

export function makeDebris(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const R = rng(5150);
  const front = BUILDINGS.filter((b) => !b.back && Math.abs(b.x) < 30);
  const inCross = (D) => CROSS.some((c) => Math.abs(c - D) < CROSS_W / 2);
  const onFacade = (Dmin, Dmax) => {
    for (let k = 0; k < 20; k++) {
      const b = front[Math.floor(R() * front.length)];
      const D = b.D + (R() - 0.5) * b.w;
      if (D < Dmin || D > Dmax || inCross(D)) continue;
      return { b, D, side: b.side, x: b.side * (Math.abs(b.x) - 0.2), y: 4 + R() * (b.h - 5) };
    }
    return null;
  };
  // ---- glass: every window at once (0.004-0.03 s). Each window pane breaks into a cluster of 8-26 pieces that leave it
  // together (same moment, the same push, a little spread), most of them small, a few big jagged plates ----
  const glass = [];
  for (let w = 0; w < 760; w++) {
    const near = w < 520;
    const f = onFacade(near ? -40 : 150, near ? 230 : 900);
    if (!f) continue;
    const yW = 4.6 + Math.floor((f.y - 4) / 3.4) * 3.4;                 // on a floor's window band
    const t0 = 0.004 + 0.026 * R(), L0 = 10 + R() * 18, push = 0.8 + 5 * R(), n = near ? 10 + Math.floor(R() * 16) : 6 + Math.floor(R() * 8);
    for (let k = 0; k < n; k++) {
      const big = R() < 0.14, sz = big ? 0.5 + 0.5 * R() : 0.1 + 0.25 * Math.pow(R(), 1.5);
      glass.push({
        A: [f.D + (R() - 0.5) * 2.2, f.x - f.side * R() * 0.15, yW + (R() - 0.5) * 1.6, t0 + R() * 0.003],
        B: [L0 * (big ? 1.6 : 0.6 + 0.6 * R()), 2 + R() * 6 + (big ? 3 : 0), sz, R()],
        C: [-f.side * push * (0.6 + 0.8 * R()), (R() - 0.3) * 2, 4 + R() * 16, big ? 0.6 + 0.4 * R() : 0.5 * R()],
      });
    }
  }
  // a jagged sliver: a fan of 7 rim points round a centre (uv.x = 1 on the rim: the broken edge)
  const shard = (() => {
    const rim = [[0, 0.62], [0.2, 0.18], [0.42, -0.1], [0.12, -0.48], [-0.16, -0.36], [-0.34, 0.02], [-0.1, 0.3]];
    const pos = [], nor = [], uv = [];
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i], b = rim[(i + 1) % rim.length];
      pos.push(0, 0, 0, a[0], a[1], 0, b[0], b[1], 0); nor.push(0, 0, 1, 0, 0, 1, 0, 0, 1); uv.push(0, 0, 1, 0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g;
  })();
  // (rework 4, owner: the glass pieces looked bad: gone. The windows bursting shows on the buildings themselves: city.js)
  void shard; const mGlass = null; glass.length = 0;
  // ---- palm fronds and lamp heads (centre line and kerbs, the stretch you see them hang in) ----
  const fronds = [], gear = [];
  for (const p of [...CENTRE, ...KERB]) {
    // (fronds from the palms right round the camera would hang over the lens and the counter: only those from 30 m on)
    if (p.D > 420 || (p.kind === 'palm' && p.D < 30)) continue;
    const x = p.x ?? 0;
    // (rework 3: owner: the whole hanging fronds looked like an overlay. The wind shreds them: small scraps, spinning fast,
    // falling, thrown out from the crown)
    if (p.kind === 'palm') for (let k = 0; k < 26; k++) {
      const a = R() * 6.28;
      fronds.push({ A: [p.D + Math.cos(a) * 1.8 * R(), x + Math.sin(a) * 1.8 * R(), 8.4 + R() * 1.2, 0.002 + 0.006 * p.seed + R() * 0.006], B: [0.3 + R() * 0.8, 3 + R() * 4, 0.16 + 0.2 * R(), R()], C: [Math.sin(a) * (1 + 3 * R()), 1 + R() * 3, 20 + R() * 35, R()] });
    } else for (const sx of [-1.25, 1.25]) gear.push({ A: [p.D, x + sx, 9.1, 0.005 + 0.008 * p.seed], B: [25 + R() * 20, -1, 0.75, R()], C: [sx * 0.3, 2, 4 + R() * 6, 0.4] });
  }
  const leaf = (() => {
    const pos = [], nor = [], uv = [];
    const quad = (a, b, c, d) => { for (const p of [a, b, c, a, c, d]) { pos.push(...p); nor.push(0, 0, 1); } uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
    const n = 16, Lr = 3.2;
    for (let i = 0; i < n; i++) {
      const y0 = (i / n) * Lr, y1 = ((i + 1) / n) * Lr, bend = (y) => -0.12 * y * y;
      quad([-0.025, y0, bend(y0)], [0.025, y0, bend(y0)], [0.025, y1, bend(y1)], [-0.025, y1, bend(y1)]);   // the rib
      if (i < 2) continue;
      const len = 0.55 * Math.sin(Math.PI * (i / n)) + 0.08, yl = (y0 + y1) / 2;
      for (const sx of [-1, 1]) quad([0, yl - 0.03, bend(yl)], [0, yl + 0.03, bend(yl)], [sx * len, yl + 0.18 + 0.03, bend(yl) - 0.12], [sx * len, yl + 0.18 - 0.03, bend(yl) - 0.12]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return g.translate(0, -1.0, 0);
  })();
  // (rework 4: no torn-off leaves either: the palms keep their crowns, blown flat: props.js)
  void leaf; const mFr = null; fronds.length = 0;
  // ---- awnings and shop signs (street level, at once) ----
  const awn = [];
  for (let i = 0; i < 170; i++) {
    const f = onFacade(-40, 1000);
    if (!f) continue;
    awn.push({ A: [f.D, f.x - f.side * 0.8, 3.4 + R() * 1.2, 0.004 + 0.012 * R()], B: [2 + R() * 10, 0.6 + R() * 1.2, 0.7 + R() * 0.7, R()], C: [-f.side * (0.5 + 2 * R()), 0.5, 1 + R() * 3, R()] });
  }
  // (crumpled canvas: a plane bent along both axes)
  const awG = new THREE.PlaneGeometry(1.6, 0.9, 6, 3);
  { const a = awG.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i); a.setZ(i, 0.25 * Math.sin(x * 3.1 + y * 2.0) + 0.18 * Math.cos(y * 5.0 - x)); } awG.computeVertexNormals(); }
  const mAw = system(group, awG, 'awning', awn);
  // ---- paper, ceiling tiles, files: the insides blown out of every floor through the first second and a half ----
  const paper = [];
  for (let i = 0; i < 5200; i++) {
    const f = onFacade(-40, 1700);
    if (!f) continue;
    const s0 = 0.05 + Math.pow(R(), 0.8) * 1.6;
    paper.push({ A: [f.D, f.x, f.y, s0], B: [0.1 + R() * 0.4, 0.5 + R() * 1.2, 0.2 + R() * 0.35, R()], C: [-f.side * (0.5 + 4 * R()), 0.3 + R() * 1.5, 2 + R() * 8, R()] });
  }
  // (rework 4: the paper hung in the air like snow: gone)
  const mPa = null; paper.length = 0;
  // ---- cladding panels, roof gear: heavy, they keep coming at you and fall (only from above the third floor) ----
  const pan = [];
  for (let i = 0; i < 260; i++) {
    const f = onFacade(20, 700);
    if (!f || f.y < 11) continue;
    pan.push({ A: [f.D, f.x, f.y, 0.03 + Math.pow(R(), 1.5) * 0.9], B: [300 + R() * 500, -1, 1.0, R()], C: [-f.side * (0.3 + 1.2 * R()), 1 + R() * 3, 2 + R() * 5, R()] });
  }
  pan.push(...gear);
  const panG = new THREE.BoxGeometry(1.8, 0.9, 0.14);
  const mPan = system(group, panG, 'panel', pan);
  void FRONT;
  return {
    objects: [group],
    counts: { glass: glass.length, fronds: fronds.length, awn: awn.length, paper: paper.length, panels: pan.length },
    frame(v, s) {
      DU.uS.value = s; DU.uSS.value = S(s);
      void mGlass; void mFr; void mAw; void mPa; void mPan;
    },
  };
}
