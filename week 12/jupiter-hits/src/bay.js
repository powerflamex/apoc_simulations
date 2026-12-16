// The harbour, the bay and the sea: one seabed and one water surface (polar grids round the camera, out to 150 km).
// Jupiter's sideways pull tilts the water up toward it (east): the harbour slides out from under the boats and empties toward the
// far shore, which floods; past the far shore and through the bay's mouth the sea climbs toward it into a hill (drawn at the
// slope its pull asks for, its height capped and growing with time: the water takes time to pile up). Beyond is the curve of
// the Earth. The water mirrors the sky and Jupiter (SKY_GLSL); the bare seabed is wet mud with puddles that mirror it too.
import * as THREE from 'three';
import { QUAY, WATER_Y, HARB_X, HARB_END, FAR_Z, MOUTH_X, PONT_X, CAM0 } from './layout.js';
import { SKY_GLSL, SKY_UNIFORMS } from './sky.js';
import { rng, smooth, clamp, lerp, keys } from './util.js';
import { B } from './timeline.js';

const RE_M = 6371000;
export const farShoreZ = (x) => FAR_Z + 60 * Math.sin(x * 0.0021 + 0.7) + 40 * Math.sin(x * 0.0057 + 2.0);
// the seabed (m), the same in GLSL below
export function bedY(x, z) {
  const d = Math.max(-z + QUAY, 0);
  let y = -13 - 3 * smooth(0, 200, d) - 6 * smooth(600, 1500, d);
  if (z > HARB_END) y += 5 * smooth(95, 130, Math.abs(x));
  if (x > MOUTH_X) y = lerp(y, -3, smooth(450, 0, z - farShoreZ(x)));
  else y -= 20 * smooth(0, 900, MOUTH_X - x) * smooth(1200, 2400, d);
  if (z < farShoreZ(x) - 1500) y = -45;
  return y - (x * x + z * z) / (2 * RE_M);
}
const BED_GLSL = /* glsl */ `
float farShoreZ(float x) { return ${FAR_Z.toFixed(1)} + 60.0 * sin(x * 0.0021 + 0.7) + 40.0 * sin(x * 0.0057 + 2.0); }
float bedY(float x, float z) {
  float d = max(-z + ${QUAY.toFixed(1)}, 0.0);
  float y = -13.0 - 3.0 * smoothstep(0.0, 200.0, d) - 6.0 * smoothstep(600.0, 1500.0, d);
  if (z > ${HARB_END.toFixed(1)}) y += 5.0 * smoothstep(95.0, 130.0, abs(x));
  if (x > ${MOUTH_X.toFixed(1)}) y = mix(y, -3.0, smoothstep(450.0, 0.0, z - farShoreZ(x)));
  else y -= 20.0 * smoothstep(0.0, 900.0, ${MOUTH_X.toFixed(1)} - x) * smoothstep(1200.0, 2400.0, d);
  if (z < farShoreZ(x) - 1500.0) y = -45.0;
  return y - (x * x + z * z) / ${(2 * RE_M).toFixed(1)};
}
// the water's surface: uLv (the level dropping at the quay), then a plane through the seabed at the shoreline uS (m beyond the
// quay), rising toward Jupiter at uSl (m per m), softly capped uHill over that; minus the Earth's curve
float waterY(float x, float z) {
  float d = max(-z + ${QUAY.toFixed(1)}, 0.0);
  float b0 = -13.0 - 3.0 * smoothstep(0.0, 200.0, uS) - 6.0 * smoothstep(600.0, 1500.0, uS);
  float rise = uSl * max(d - uS, 0.0);
  float rr = rise / max(uHill, 1.0);
  float y = b0 + uHill * (1.0 - 2.0 / (exp(2.0 * min(rr, 15.0)) + 1.0));
  y = max(y, uLv);
  return y - (x * x + z * z) / ${(2 * RE_M).toFixed(1)} + uSwell * sin(d * 0.08 - uTime * 1.1 + x * 0.01) * smoothstep(0.0, 30.0, d - uS);
}
`;
// from 0:23 the grounded boats (and the crane, the car) slide away over the wet mud toward Jupiter (m), at watching speed
export const mudSlide = (v) => (v <= B.boats ? 0 : Math.min(0.5 * 2.4 * (v - B.boats) ** 2, 400));
export const NTRAIL = 16;
export const BU = {
  uTrail: { value: Array.from({ length: NTRAIL }, () => new THREE.Vector4(0, 0, 0, 0)) },
  uTime: { value: 0 }, uS: { value: 0 }, uSl: { value: 0 }, uHill: { value: 1 }, uLv: { value: WATER_Y }, uSwell: { value: 0.05 },
  uJupL: { value: new THREE.Vector3(0, 0.7, -0.7) }, uJupCol: { value: new THREE.Color(1, 0.9, 0.75) }, uAmb: { value: new THREE.Color(0.1, 0.12, 0.2) },
  uHaze: { value: new THREE.Color(0.2, 0.2, 0.3) }, uHazeD: { value: 20000 }, uWall: { value: new THREE.Vector4(0, 0, 0, 0) },
};
// the same water level in JS (for the boats)
export function waterAt(x, z, s) {
  const d = Math.max(-z + QUAY, 0);
  const S = s.S;
  const b0 = -13 - 3 * smooth(0, 200, S) - 6 * smooth(600, 1500, S);
  const rise = s.Sl * Math.max(d - S, 0);
  let y = b0 + s.Hill * Math.tanh(rise / Math.max(s.Hill, 1));
  y = Math.max(y, s.Lv);
  return y - (x * x + z * z) / (2 * RE_M);
}

function polarGrid(nA, nR, r0, r1, a0, a1) {
  const pos = [], idx = [];
  for (let j = 0; j <= nR; j++) {
    const r = r0 * Math.pow(r1 / r0, j / nR);
    for (let i = 0; i <= nA; i++) {
      const a = a0 + (a1 - a0) * i / nA;
      pos.push(CAM0.x + Math.sin(a) * r, 0, CAM0.z - Math.cos(a) * r);
    }
  }
  for (let j = 0; j < nR; j++) for (let i = 0; i < nA; i++) {
    const a = j * (nA + 1) + i, b = a + 1, c = a + nA + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function makeBay(scene, ctx) {
  const SU = SKY_UNIFORMS();
  const U = { ...BU, ...SU };
  // ---- the seabed: wet mud and sand, ripples, puddles that mirror the sky; lit by three's lights (Jupiter, the lamps) ----
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0 });
  bedMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    const decl = `uniform float uTime; uniform float uS; uniform float uSl; uniform float uHill; uniform float uLv; uniform float uSwell;
      uniform vec3 uHaze; uniform float uHazeD; varying vec3 vBW; uniform vec4 uTrail[${NTRAIL}];
      ${BED_GLSL}`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${decl}`)
      .replace('#include <beginnormal_vertex>', `
        vec3 wp0 = (modelMatrix * vec4(position, 1.0)).xyz;
        float e = 0.5 + length(wp0.xz) * 0.01;
        float yc = bedY(wp0.x, wp0.z), yx = bedY(wp0.x + e, wp0.z), yz = bedY(wp0.x, wp0.z + e);
        vec3 objectNormal = normalize(vec3(-(yx - yc) / e, 1.0, -(yz - yc) / e));`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x, yc, position.z);`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vBW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        ${decl}
        ${SKY_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 P = vBW.xz;
        float aw = max(fwidth(P.x), fwidth(P.y));
        float n = vn(P * 0.35, 3) * 0.5 + vn(P * 1.7, 4) * 0.3 + vn(P * 0.05, 5) * 0.2;
        vec3 mud = mix(vec3(0.2, 0.13, 0.07), vec3(0.4, 0.28, 0.15), n);
        mud *= 0.75 + 0.5 * vn(P * 0.02, 10);
        // ripple marks across the flow, fading out far off
        float rip = sin(P.y * 2.2 + 3.0 * vn(P * 0.1, 6)) * (1.0 - smoothstep(0.2, 0.8, aw * 2.2));
        mud *= 0.92 + 0.08 * rip;
        // weed and shells near the old waterline, darker in the harbour's middle
        mud = mix(mud, vec3(0.16, 0.18, 0.1), smoothstep(0.62, 0.8, vn(P * 0.6, 7)) * 0.5);
        // the furrows the sliding boats plough (dark, wet, with lighter churned lips)
        for (int i = 0; i < ${NTRAIL}; i++) {
          vec4 tr = uTrail[i];
          if (tr.w <= 0.0) continue;
          float dx = abs(P.x - tr.x);
          float inZ = smoothstep(tr.z - 0.5, tr.z + 2.0, P.y) * smoothstep(tr.y + 3.0, tr.y - 1.0, P.y);
          mud = mix(mud, vec3(0.07, 0.05, 0.035), smoothstep(tr.w, tr.w * 0.6, dx) * inZ * 0.9);
          mud = mix(mud, vec3(0.42, 0.33, 0.22), smoothstep(tr.w * 1.35, tr.w, dx) * smoothstep(tr.w * 0.85, tr.w, dx) * inZ * 0.7);
        }
        diffuseColor.rgb = mud;
        float puddle = smoothstep(0.66, 0.7, vn(P * 0.08, 8) * 0.7 + vn(P * 0.4, 9) * 0.3) * (1.0 - smoothstep(0.3, 1.5, aw));
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.6, 0.08, puddle);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 V = normalize(vBW - cameraPosition);
          vec3 Rf = reflect(V, vec3(0.0, 1.0, 0.0));
          float hd, bo;
          vec3 sk = skyCol(normalize(Rf), 1.0, hd, bo);
          float fr = 0.03 + 0.97 * pow(1.0 - max(-V.y, 0.0), 5.0);
          totalEmissiveRadiance += sk * mix(0.025 * fr, 0.6 * fr + 0.03, puddle);
          diffuseColor.rgb *= mix(1.0, 0.4, puddle);
        }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        { float dd = length(vBW - cameraPosition); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-dd / uHazeD)); }`);
  };
  const bed = new THREE.Mesh(polarGrid(200, 300, 8, 150000, -0.62, 0.62), bedMat);
  bed.frustumCulled = false; bed.receiveShadow = true;
  scene.add(bed);

  // ---- the water: dark, mirroring the sky and Jupiter, rippled; a pale line of foam where it runs thin ----
  const waterMat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uS; uniform float uSl; uniform float uHill; uniform float uLv; uniform float uSwell;
      varying vec3 vW; varying float vDepth;
      ${BED_GLSL}
      void main() {
        vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
        float y = waterY(wp.x, wp.z), b = bedY(wp.x, wp.z);
        vDepth = y - b;
        wp.y = y;
        vW = wp;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uS; uniform float uSl; uniform float uHill; uniform float uLv; uniform float uSwell;
      uniform vec3 uJupL; uniform vec3 uJupCol; uniform vec3 uAmb; uniform vec3 uHaze; uniform float uHazeD; uniform vec4 uWall;
      varying vec3 vW; varying float vDepth;
      ${SKY_GLSL}
      void main() {
        if (vDepth < 0.05) discard;
        vec3 V = normalize(vW - cameraPosition);
        float dist = length(vW - cameraPosition);
        // ripples: small near you, smoothed out far off (no shimmering)
        vec2 P = vW.xz;
        float fade = 1.0 - smoothstep(200.0, 4000.0, dist);
        vec3 g1 = vnd(P * 0.18 + vec2(uT * 0.25, uT * 0.12), 21), g2 = vnd(P * 0.6 - vec2(uT * 0.4, -uT * 0.3), 22);
        vec2 sl = (g1.yz * 0.18 + g2.yz * 0.6 * 0.06) * fade;
        vec3 N = normalize(vec3(-sl.x, 1.0, -sl.y));
        // the far sea climbing toward Jupiter: its surface tilts up (the normal leans back toward you)
        N = normalize(N + vec3(0.0, 0.0, uSl) * smoothstep(uS + 300.0, uS + 3000.0, -vW.z - 30.0) * 0.8);
        vec3 Rf = reflect(V, N);
        if (Rf.y < 0.003) Rf.y = 0.003;
        float hd, bo;
        vec3 sk = skyCol(normalize(Rf), 1.0, hd, bo);
        float fr = 0.025 + 0.975 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        vec3 body = vec3(0.02, 0.05, 0.06) * (uAmb * 2.0 + uJupCol * max(uJupL.y, 0.0) * 0.4);
        vec3 c = mix(body, sk, fr);
        // the hill of sea: a darker, rougher face with foam streaks running down it toward you, whitecaps on top
        float hillK = smoothstep(uS + 200.0, uS + 2500.0, -vW.z - 30.0) * smoothstep(150.0, 600.0, uHill);
        if (hillK > 0.0) {
          float st = smoothstep(0.55, 0.85, vn(vec2(P.x / 90.0, P.y / 1400.0 + uT * 0.12), 24) * 0.7 + vn(vec2(P.x / 25.0, P.y / 300.0 + uT * 0.3), 25) * 0.3);
          c = mix(c, c * 0.35 + body * 2.0, hillK * 0.6);
          c = mix(c, vec3(0.62, 0.6, 0.58) * (uAmb * 1.6 + uJupCol * 0.5), st * hillK * 0.65);
        }
        // foam where it runs thin over the mud, and along the edge of the pile against the far shore
        float foam = smoothstep(1.4, 0.1, vDepth) * (0.5 + 0.5 * vn(P * 0.7 + uT, 23));
        c = mix(c, vec3(0.55, 0.55, 0.52) * (uAmb * 1.5 + uJupCol * 0.35), foam * 0.6);
        c = mix(c, uHaze, 1.0 - exp(-dist / uHazeD));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const water = new THREE.Mesh(polarGrid(200, 300, 8, 150000, -0.62, 0.62), waterMat);
  water.frustumCulled = false;
  scene.add(water);

  // ---- the boats ----
  const { plainMat } = ctx;
  const R = rng(2025);
  const group = new THREE.Group();
  scene.add(group);
  const COL = [0xf6f4ee, 0xf6f4ee, 0x2f6fd0, 0xd8342c, 0xf6f4ee, 0x1d2a44, 0xe8c030, 0x2e9a5a, 0xf6f4ee];
  const BOATS = [];
  const mk = (L, col, kind) => {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.32, L * 0.15, L * 0.8), plainMat(col, 0.5));
    const bow = new THREE.Mesh(new THREE.ConeGeometry(L * 0.226, L * 0.22, 4, 1).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4).scale(1, 0.47, 1), plainMat(col, 0.5));
    bow.position.set(0, 0, -L * 0.51);
    const keel = new THREE.Mesh(new THREE.BoxGeometry(L * 0.3, L * 0.07, L * 0.78), plainMat(0x2a2f3a, 0.7));
    keel.position.y = -L * 0.1;
    g.add(hull, bow, keel);
    if (kind === 3) {
      // the tour boat: two decks of windows, lit
      const d1 = new THREE.Mesh(new THREE.BoxGeometry(L * 0.28, L * 0.1, L * 0.6), plainMat(0xf2efe8, 0.6, { emissive: 0xffc070, emissiveIntensity: 0.0 }));
      d1.position.set(0, L * 0.12, L * 0.02);
      const d2 = new THREE.Mesh(new THREE.BoxGeometry(L * 0.24, L * 0.07, L * 0.36), plainMat(0xe8e4da, 0.6));
      d2.position.set(0, L * 0.2, L * 0.06);
      g.add(d1, d2); g.userData.lit = d1.material;
    } else {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(L * 0.22, L * 0.1, L * 0.3), plainMat(0xe8e4da, 0.6));
      cab.position.set(0, L * 0.12, kind === 1 ? 0.0 : L * 0.05);
      g.add(cab);
      if (kind === 1) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, L * 1.25, 5), plainMat(0xdedede, 0.5));
        mast.position.set(0, L * 0.68, -L * 0.08);
        g.add(mast);
      }
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.rotation.order = 'YXZ';
    group.add(g);
    return g;
  };
  // yachts along the pontoons on both sides of the harbour, bows to the middle
  for (const side of [-1, 1]) for (let z = -70; z > HARB_END + 40; z -= 13 + R() * 6) {
    const kind = R() < 0.45 ? 1 : 0, L = 9 + R() * 8;
    const g = mk(L, COL[Math.floor(R() * COL.length)], kind);
    BOATS.push({ g, x: side * (PONT_X - L * 0.4), z, L, yaw0: side * Math.PI / 2 + (R() - 0.5) * 0.12, roll: side * (0.35 + 0.35 * R()), drift: 3 + R() * 5, ph: R() * 10 });
  }
  // the tour boat on a mooring mid-harbour on the left (broadside to you), and boats on moorings in the middle
  {
    const g = mk(24, 0xf4f2ec, 3);
    BOATS.push({ g, x: -26, z: -125, L: 24, yaw0: Math.PI / 2, roll: -0.45, drift: 6, ph: 1.3, tour: true, slideK: 1.1 });
  }
  for (const [x, z] of [[22, -95], [-30, -130], [48, -175], [-12, -215], [30, -260], [-55, -300], [8, -340], [62, -420], [-38, -470], [20, -540]]) {
    const kind = R() < 0.5 ? 1 : R() < 0.5 ? 2 : 0, L = 8 + R() * 9;
    const g = mk(L, COL[Math.floor(R() * COL.length)], kind);
    BOATS.push({ g, x, z, L, yaw0: (R() - 0.5) * 0.6, roll: (R() < 0.5 ? -1 : 1) * (0.45 + 0.4 * R()), drift: 20 + R() * 40, ph: R() * 10 });
  }
  // sailing boats and a ferry out in the bay
  for (let i = 0; i < 26; i++) {
    const z = -900 - R() * 2000, x = MOUTH_X + 200 + R() * 2600;
    const kind = R() < 0.6 ? 1 : 0, L = 10 + R() * 12;
    const g = mk(L, COL[Math.floor(R() * COL.length)], kind);
    BOATS.push({ g, x, z, L, yaw0: R() * 6, roll: (R() < 0.5 ? -1 : 1) * (0.4 + 0.4 * R()), drift: 80 + R() * 300, ph: R() * 10, far: true });
  }
  // the pontoons (floating walkways along both sides: they go down with the water)
  const pont = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 0.5, 30), plainMat(0x8a7a66, 0.8), 60);
  pont.frustumCulled = false; pont.receiveShadow = true; scene.add(pont);
  const PONTS = [];
  for (const side of [-1, 1]) for (let z = -60; z > HARB_END + 30; z -= 30.5) PONTS.push({ x: side * PONT_X, z: z - 15 });
  pont.count = PONTS.length;
  const m4 = new THREE.Matrix4();

  const place = (b, s, v) => {
    const w = waterAt(b.x, b.z, s), bed = bedY(b.x, b.z);
    const draft = b.L * 0.09;
    const afloat = w - bed > draft;
    let x = b.x, z = b.z, y, r = 0, p = 0, yaw = b.yaw0;
    // dragged toward Jupiter by the outflow while they still float (the ones on moorings swing and strain)
    const pull = smooth(B.drain, B.drain + 7.0, v);
    z -= b.drift * pull;
    yaw = lerp(b.yaw0, b.far ? b.yaw0 : Math.PI * 0.0 + (b.x > 0 ? -0.15 : 0.15), b.far ? 0 : pull * 0.5);
    const w2 = waterAt(x, z, s), bed2 = bedY(x, z);
    if (w2 - bed2 > draft) { y = w2 + b.L * 0.02 + 0.03 * Math.sin(v * 1.3 + b.ph); r = 0.03 * Math.sin(v * 1.1 + b.ph); p = 0.02 * Math.sin(v * 0.9 + b.ph * 2); }
    else {
      y = bed2 + b.L * 0.05; r = b.roll * smooth(0, 1, clamp((draft - (w2 - bed2)) / (b.L * 0.12)));
      // aground: from 0:23 it slides away over the mud toward Jupiter, ploughing a furrow; the tour boat rolls over as it goes
      const sd = mudSlide(v) * (b.slideK || (0.75 + 0.05 * (b.ph % 10)));
      if (sd > 0) {
        b.z0 = z;
        z -= sd; y = bedY(x, z) + b.L * 0.05;
        yaw += 0.004 * sd * (b.ph > 5 ? 1 : -1);
        if (b.tour) { r = b.roll - 1.9 * smooth(2, 30, sd); y += b.L * 0.12 * smooth(2, 30, sd); }
        b.trail = [x, b.z0, z, b.L * 0.17];
      } else b.trail = null;
    }
    b.g.position.set(x, y, z);
    b.g.rotation.set(p, yaw, r);
    return afloat;
  };
  return {
    U, BOATS, bed, water,
    frame(v, s) {
      for (const b of BOATS) {
        if (s.gone && s.gone(b.x, b.z)) { b.g.visible = false; continue; }
        b.g.visible = true;
        place(b, s.sea, v);
        if (b.g.userData.lit) { b.g.userData.lit.emissiveIntensity = 0.9 * s.power(b.x, b.z); }
      }
      // the furrows (the boats you can see in the harbour)
      let ti = 0;
      for (const b of BOATS) { if (ti >= NTRAIL) break; if (!b.trail || b.far || b.z < -560 || Math.abs(b.x) > 0.45 * -b.z + 30) continue; BU.uTrail.value[ti++].set(...b.trail); }
      for (; ti < NTRAIL; ti++) BU.uTrail.value[ti].set(0, 0, 0, 0);
      PONTS.forEach((p, i) => {
        const w = Math.max(waterAt(p.x, p.z, s.sea), bedY(p.x, p.z) + 0.3);
        m4.makeTranslation(p.x, w + 0.2, p.z);
        pont.setMatrixAt(i, m4);
      });
      pont.instanceMatrix.needsUpdate = true;
    },
  };
}
