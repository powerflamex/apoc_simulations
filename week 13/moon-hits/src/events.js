// What happens, frame by frame. Near you something moves or breaks every ~3 s:
//   0:03 the stand jolts: drinks and a phone fly out of the hands in front of you; the big screen cuts to the Moon.
//   0:04.6 the sea pours through the open end (water.js); the dugouts and ad boards are carried off; things afloat.
//   0:09 the floodlight mast at the near left corner buckles and falls across the pitch: lamps pop in sparks, it lands in the flood
//        (a wall of spray), that side goes dark.
//   0:19.2 the big quake: blue-white flashes across the city as the power lines snap; the far stand's lights and the city go out.
//   0:21.8 a quake breaks the big screen: it flickers, sparks, goes dark, its legs snap and it falls face down into the flood.
//   0:30 a quake tears the far stand's roof off in truss sections (lamps popping, columns buckling); they tumble onto the empty front
//        rows and the flood (dust, spray).
//   0:34.6 the mast over your section tips and falls past the lens onto the pitch (spray, sparks).
//   0:39 contact; from 0:40 the wall (billowing dust lit from inside, standing on the ground) comes in and takes the landmarks one at
//        a time; glowing boulders thrown ahead of it, a shock ring on the water, seat cushions and paper blown at the lens.
// (the glows, smoke and streaks lists are started in main.js BEFORE this runs: they used to be reset after it, so none of this showed)
import * as THREE from 'three';
import { B, V_C, V_WALL, V_FAR, T_END, wallD, wallTopDeg, wallTimeAt, smooth, clamp, lerp, keys } from './timeline.js';
import { MASTS, ROOF, SCREEN, farOut, FAR, NEAR, rowY, nearRowZ, farRowZ, CAM0, EAST, RIGHT, eastDist } from './layout.js';
import { rng, wobble, DEG } from './util.js';
import { frontAt, levelAt } from './water.js';
import { PEOPLE } from './people.js';

const QUAKES = [[B.quake1, 0.6, 1.6], [B.mast1, 0.75, 1.8], [B.quake3, 1.0, 2.6], [B.screenFall, 0.7, 1.6], [B.roof - 0.1, 0.95, 2.2], [B.mast2 - 1.4, 0.6, 1.6], [V_C, 1.3, 2.2]];
export function quakeAt(v) {
  let q = 0.06 * smooth(20, 30, v) + 0.12 * smooth(33, 38.5, v) + 0.5 * smooth(T_END - 2, T_END, v);
  for (const [t, k, L] of QUAKES) if (v > t) q = Math.max(q, k * Math.exp(-(v - t) / (L * 0.45)) * smooth(t, t + 0.08, v));
  return q;
}

// ---- the wall: a front of billowing dust and rock, lit from inside by fire, standing on the ground. Three layers (front, middle,
// back) at 1, 1.25 and 1.6 times its distance, each a field of round lumps (three sizes, the small ones fading in by pixel size)
// rolling up and over; fire glows in the folds between the lumps and along its foot. The lumps are sized to the wall's height, and
// the wall's top climbs the sky steadily, so on screen they grow ~20x between first sight and arrival ----
const wallVert = /* glsl */ `uniform vec2 uSz; varying vec2 vL; void main(){ vL = vec2(position.x * uSz.x, position.y * uSz.y - 60.0); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`;
const wallFrag = /* glsl */ `
precision highp float;
uniform float uT; uniform float uTop; uniform float uL; uniform float uPxM; uniform float uHeat; uniform float uLayer; uniform float uBlaze;
varying vec2 vL;
uvec2 pcg2(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
float hi2(vec2 c, int sd) { ivec2 i = ivec2(floor(c)) + ivec2(sd * 7919, sd * 104729); return float(pcg2(uvec2(i)).x) / 4294967295.0; }
float vn(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hi2(i, sd), hi2(i + vec2(1, 0), sd), u.x), mix(hi2(i + vec2(0, 1), sd), hi2(i + vec2(1, 1), sd), u.x), u.y); }
// round lumps: p in cells; a smooth union of domes (rounded folds, no hard seams). Returns (height, slope xy, 1)
vec4 lumps(vec2 p, int sd) {
  vec2 c0 = floor(p); float S = 0.0; vec2 G = vec2(0.0); float hm = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = c0 + vec2(float(i), float(j));
    vec2 ce = c + 0.2 + 0.6 * vec2(hi2(c, sd), hi2(c, sd + 1));
    float r = 0.7 + 0.4 * hi2(c, sd + 2);
    vec2 d = p - ce; float q = 1.0 - dot(d, d) / (r * r);
    float h = q > 0.0 ? sqrt(q) : -0.6 * sqrt(-q);
    h += 0.2 * hi2(c, sd + 3);
    float w = exp(7.0 * h);
    S += w; G += w * (-(d / (r * r)) / max(abs(h), 0.12)); hm = max(hm, h);
  }
  float h = log(S) / 7.0;
  return vec4(clamp(h, -0.3, 1.3), G / S, 1.0);
}
// the crest: a row of round tops along x (cells of 1.3 L)
float crest(float x, int sd) {
  float c0 = floor(x), best = 0.0;
  for (int i = -1; i <= 1; i++) { float c = c0 + float(i); float ce = c + 0.2 + 0.6 * hi2(vec2(c, 0.0), sd); float r = 0.55 + 0.4 * hi2(vec2(c, 1.0), sd);
    float d = x - ce; best = max(best, sqrt(max(r * r - d * d, 0.0)) * (0.6 + 0.7 * hi2(vec2(c, 2.0), sd))); }
  return best;
}
void main() {
  int sd = 10 + int(uLayer) * 17;
  float L = uL * (1.0 + 0.35 * uLayer);
  // the crest: big round tops, slowly boiling up
  float top = uTop * (1.0 + 0.12 * uLayer) + L * (1.1 * crest(vL.x / (1.3 * L) + uLayer * 3.1, sd) - 0.4)
            + 0.25 * L * (vn(vec2(vL.x / L * 2.2, uT * 0.5), sd + 5) - 0.5);
  if (vL.y > top) discard;
  // three sizes of lumps rolling up and over (the face churns upward)
  vec2 P = vec2(vL.x, vL.y) / L;
  vec4 a = lumps(P + vec2(0.0, -uT * 0.22), sd);
  float px1 = 0.42 * L / uPxM, px2 = 0.18 * L / uPxM;
  float k2 = smoothstep(4.0, 10.0, px1), k3 = smoothstep(4.0, 10.0, px2);
  vec4 b = lumps(P / 0.42 + vec2(7.3, -uT * 0.6), sd + 7);
  vec4 c = lumps(P / 0.18 + vec2(3.1, -uT * 1.3), sd + 11);
  vec2 g = a.yz + 0.5 * k2 * b.yz + 0.25 * k3 * c.yz;
  vec3 N = normalize(vec3(-g * 0.55, 1.0));
  // how deep in a fold (low between the big lumps and between the medium ones on them)
  float fold = smoothstep(0.55, -0.1, a.x) * 0.8 + smoothstep(0.45, -0.1, b.x) * 0.4 * k2;
  float ao = clamp(0.25 + 0.75 * smoothstep(-0.2, 0.8, a.x) * (0.6 + 0.4 * smoothstep(-0.2, 0.7, b.x * k2 + (1.0 - k2))), 0.0, 1.0);
  float hy = clamp(vL.y / max(uTop, 1.0), 0.0, 1.2);
  float flick = 0.6 + 0.4 * vn(P * 0.6 + vec2(uT * 0.7, -uT * 0.9), sd + 20);
  float inner = smoothstep(0.3, 0.75, vn(P * 0.32 + vec2(-uT * 0.25, -uT * 0.4), sd + 21));
  float heat = uHeat * (0.55 + 0.45 * smoothstep(1.1, 0.0, hy));
  // dark ash and rock, its tops catching the twilight sky a little
  vec3 dust = mix(vec3(0.018, 0.015, 0.013), vec3(0.05, 0.042, 0.036), c.x * k3 * 0.5 + 0.5 * b.x * k2);
  vec3 col = dust * ao * (0.5 + 0.9 * max(N.y, 0.0));
  // the underside of every lump lit orange by the fire below and inside it
  col += vec3(0.95, 0.32, 0.06) * pow(max(-N.y, 0.0), 1.2) * ao * heat * (0.35 + 0.65 * inner) * 0.9;
  // fire showing through the folds
  col += vec3(1.5, 0.5, 0.09) * pow(fold, 2.2) * inner * flick * heat * 1.1;
  col += vec3(2.6, 1.5, 0.55) * pow(fold, 5.0) * inner * flick * heat;
  // the foot: a band of fire and glowing rock along the ground
  float foot = (1.0 - smoothstep(0.0, 0.18 * uTop + 0.6 * L, vL.y)) * (0.55 + 0.45 * vn(vec2(vL.x / L * 1.5, uT * 1.5), sd + 30));
  col = mix(col, vec3(2.2, 0.85, 0.18) * (0.7 + 0.5 * fold), foot * clamp(uHeat, 0.0, 1.0) * 0.85);
  // the last metres: it is all fire and glowing rock
  {
    // (fire bursting through it: patches of flame between the lumps, white-hot at their cores)
    float fp = vn(P * 1.3 + vec2(uT * 0.6, -uT * 1.6), sd + 40) * 0.65 + vn(P * 3.1 - vec2(0.0, uT * 2.5), sd + 41) * 0.35;
    float ex = max(uBlaze - 1.0, 0.0);
    float fm = smoothstep(0.55 - 0.2 * ex, 0.63 - 0.2 * ex, fp + 0.3 * fold - 0.3 * max(a.x - 0.5, 0.0));
    vec3 fc = mix(vec3(1.6, 0.42, 0.06), vec3(2.8, 1.6, 0.6), smoothstep(0.65, 0.9, fp + 0.3 * fold));
    col = mix(col, fc * flick, fm * min(uBlaze, 1.0));
  }
  // the back layers darker (deeper in the smoke)
  col *= uLayer < 0.5 ? 1.0 : (uLayer < 1.5 ? 0.7 : 0.5);
  gl_FragColor = vec4(col, 1.0);
}`;

// the pieces of the Moon land beyond the horizon (sky.js draws the same times: 0:38.2-0:38.9)
export const LANDS = Array.from({ length: 8 }, (_, i) => B.rubble + 4.75 + 0.75 * ((i * 0.37 + 0.1) % 1));

export function makeEvents(scene, sh) {
  const { glows, smoke, stadium: P, camera } = sh;
  const R = rng(2468);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const sparks = (x, y, z, n, k, spread = 3, rise = 4, av = 0, seed = 0) => {
    for (let i = 0; i < n; i++) { const a = ((i * 0.618 + seed) % 1), b = ((i * 0.379 + seed * 1.7) % 1), ph = (av * 1.7 + a) % 1;
      glows.add(x + (b - 0.5) * spread, y + rise * ph - 4.9 * ph * ph * 0.5, z + (a - 0.5) * spread, 0.35, 3.4 * k, 2.3 * k, 0.9 * k); }
  };
  // ---- the drinks and a phone flying out of the hands in front of you at the jolt ----
  const NC = 14;
  const cups = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.035, 0.13, 8), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 }), NC);
  cups.frustumCulled = false; scene.add(cups);
  const phoneM = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.01), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(0.5, 0.6, 0.9), emissiveIntensity: 1 }));
  scene.add(phoneM);
  const fans = PEOPLE.filter((p) => p.kind === 'fan' && p.d < 6.5 && Math.abs(p.az) < 22).sort((a, b) => a.d - b.d);
  const CUPS = [];
  for (let i = 0; i < NC; i++) {
    const f = fans[(i * 3) % Math.max(fans.length, 1)] || { x: CAM0.x - 3, z: CAM0.z - 3, row: 5 };
    CUPS.push({ x: f.x + 0.2, y: rowY(f.row) + 1.25, z: f.z, vx: (R() - 0.5) * 2.0, vy: 2.0 + R() * 2.0, vz: (R() - 0.5) * 2.0, t0: B.quake1 + 0.05 + R() * 0.35, spin: R() * 10, beer: R() < 0.6 });
  }
  const PH = { ...(fans[1] || { x: CAM0.x - 3, z: CAM0.z - 3, row: 5 }) };
  // ---- seat cushions and paper blown at the lens ahead of the wall ----
  const NB = 70;
  const blown = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), NB);
  blown.frustumCulled = false; scene.add(blown);
  const BL = [];
  const BC = [0x1d4f9a, 0xd02020, 0xf0f0ea, 0xf0f0ea, 0xd8b020, 0x2a2a2e];
  for (let i = 0; i < NB; i++) {
    const d0 = 25 + R() * 70, w = (R() - 0.5) * 50;
    BL.push({ d0, w, y0: 2 + R() * 6, t0: wallTimeAt(d0) - 0.15, sp: 20 + R() * 25, s: R() < 0.5 ? [0.45, 0.08, 0.4] : [0.3, 0.005, 0.22], spin: R() * 12 });
    blown.setColorAt(i, new THREE.Color(BC[Math.floor(R() * BC.length)]));
  }
  // ---- truss pieces and the far stand flung at you ----
  const NDB = 120;
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.6, metalness: 0.3 }), NDB);
  debris.frustumCulled = false; scene.add(debris);
  const DB = [];
  // (a) truss and sheet pieces off the roof sections in the picture at 0:30 (sections 0-2)
  for (let i = 0; i < 60; i++) { const sec = i % 3; DB.push({ kind: 'roof', sec, x: ROOF.x0 + (sec + R()) * (ROOF.x1 - ROOF.x0) / 8, y: ROOF.yf - 1 + R() * 3, z: ROOF.zf - R() * 30, s: [0.3 + R() * 0.5, 0.3 + R() * 0.4, 2 + R() * 5], vx: (R() - 0.5) * 6, vy: 2 + R() * 6, vz: 3 + R() * 8, sp: R() * 4, t0: B.roof + 0.35 * sec + R() * 0.3 }); }
  // (b) the far stand thrown when the wall reaches it
  for (let i = 0; i < 60; i++) { DB.push({ kind: 'far', x: -64 + R() * 60, y: 3 + R() * 24, z: FAR.z1 - 3 - R() * 34, s: [0.8 + R() * 3, 0.5 + R() * 2, 0.8 + R() * 3], vx: -EAST[0] * (40 + R() * 60), vy: 8 + R() * 25, vz: -EAST[2] * (40 + R() * 60), sp: R() * 6, t0: V_FAR - 0.1 + R() * 0.2 }); }
  // ---- the wall: three layers ----
  const WALLS = [0, 1, 2].map((k) => {
    const U = { uT: { value: 0 }, uTop: { value: 1000 }, uL: { value: 300 }, uPxM: { value: 1 }, uHeat: { value: 0 }, uBlaze: { value: 0 }, uLayer: { value: k }, uSz: { value: new THREE.Vector2(1, 1) } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({ uniforms: U, vertexShader: wallVert, fragmentShader: wallFrag, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 1 + k; scene.add(m);
    m.rotation.y = Math.atan2(-EAST[0], -EAST[2]);
    return { m, U, f: [1, 1.25, 1.6][k] };
  });
  const wallU = WALLS[0].U;
  // ---- glowing boulders thrown out of it, landing ahead of it ----
  const NBO = 90;
  const boGeo = new THREE.DodecahedronGeometry(1, 0).toNonIndexed();
  { const n = boGeo.attributes.position.count, col = new Float32Array(n * 3);
    for (let f = 0; f < n / 3; f++) { const hot = (f * 0.618) % 1 < 0.28; const c = hot ? [3.0, 1.15, 0.25] : [0.09 + 0.08 * ((f * 0.37) % 1), 0.035, 0.015];
      for (let k = 0; k < 3; k++) col.set(c, (f * 3 + k) * 3); }
    boGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const boMesh = new THREE.InstancedMesh(boGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true }), 90);
  boMesh.frustumCulled = false; scene.add(boMesh);
  const BO = Array.from({ length: NBO }, (_, i) => ({ t0: V_WALL - 0.7 + 5.6 * Math.sqrt((i * 0.618034) % 1), life: 0.6 + 0.5 * ((i * 0.4142) % 1), w: ((i * 0.7548777) % 1 - 0.5) * 1.6, h: 0.35 + 0.5 * ((i * 0.5698403) % 1), r: 0.04 + 0.06 * ((i * 0.8191) % 1), ahead: 0.25 + 0.35 * ((i * 0.4302) % 1) }));
  const mastAxis = (M) => new THREE.Vector3().crossVectors(Y, new THREE.Vector3(M.dir[0], 0, M.dir[1]).normalize()).normalize();
  const popLamps = (m, t0, v, av, dur = 0.6) => {
    m.lamps.forEach((l, i) => { const tp = t0 + (i * 0.618 % 1) * dur; const on = v < tp ? 1 : 0; l.mat.color.setScalar(on ? 2.4 * (m.flick || 1) : 0.02); l.on = on;
      if (v > tp && v < tp + 0.35) { l.mesh.getWorldPosition(tmp); sparks(tmp.x, tmp.y, tmp.z, 10, 1 - (v - tp) / 0.35, 2.0, 3, av, i * 0.1); } });
  };

  return {
    wallU,
    frame(s) {
      const v = s.v, av = s.av;
      const L = s.L, hz = s.hz;
      const qk = quakeAt(v);
      hz.quake = qk; hz.camShake = qk * 1.1; hz.shake = qk;
      const dW = wallD(v), dWm = dW * 1000;
      L.wallM = v >= V_WALL - 1.0 ? dWm : 1e9;
      const gone = (x, z) => v >= V_WALL - 1.0 && eastDist(x, z) > dWm;
      // ---- the Moon's surface events ----
      s.moon = {
        crack: smooth(B.crack, B.crack + 0.9, v),
        split: smooth(B.split, B.split + 1.6, v),
        dust: smooth(B.split, B.split + 0.8, v) * (1 - smooth(B.split + 3, B.split + 7, v)),
        rubble: smooth(B.rubble, B.rubble + 0.5, v),
        touch: v >= V_C - 1e-6 ? Math.exp(-(v - V_C) / 0.14) : 0,
        glow: smooth(37.6, V_C - 0.1, v) * 0.35 + (v >= V_C - 1e-6 ? 0.55 + 0.35 * smooth(V_C, V_C + 0.4, v) : 0) * (1 - 0.6 * smooth(41.5, 43.5, v)),
        glowW: 6 + 18 * smooth(V_C - 0.02, V_C + 2.5, v),
        hit: LANDS.reduce((m, t) => Math.max(m, v > t ? Math.exp(-(v - t) / 0.18) : 0), 0) * (v < V_C ? 1 : 0),
      };
      // ---- the big screen: the Moon feed from 0:03; at 0:21 it flickers, sparks, goes dark, a leg buckles, it falls face down ----
      {
        const S = P.screen, tf = B.screenFall;
        L.screen = smooth(B.screen, B.screen + 0.15, v);
        const fl = v > tf && v < tf + 0.45 ? (Math.sin(v * 70) * Math.sin(v * 23) > -0.1 ? 1 : 0.15) : 1;
        L.screenOn = v < tf + 0.45 ? fl : 0;
        L.screenGlitch = smooth(tf - 0.1, tf + 0.2, v) * (v < tf + 0.45 ? 1 : 0);
        const u = clamp((v - tf - 0.3) / 1.1);
        S.g.rotation.x = 1.45 * u * u;
        S.g.rotation.z = 0.12 * u;
        S.g.position.y = -1.5 * u * u;
        S.pivot.visible = !gone(SCREEN.x, SCREEN.z);
        if (v > tf && v < tf + 1.2) { const k = 1 - (v - tf) / 1.2; for (let i = 0; i < 4; i++) { tmp.set(SCREEN.x + 0.5, SCREEN.legH + (i % 2) * SCREEN.h, SCREEN.z + (i < 2 ? -1 : 1) * SCREEN.w / 2); sparks(tmp.x, tmp.y, tmp.z, 14, k, 2.5, 3, av, i * 0.2); } }
        const tl = tf + 1.4;
        if (v > tl - 0.05 && v < tl + 4) { const w = v - tl, k = Math.exp(-w / 1.0); const ly = levelAt(v);
          for (let i = 0; i < 18; i++) { const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1; smoke.puff(SCREEN.x + 5 + b2 * 10, ly + 1 + a * (3 + 9 * Math.min(w, 0.7)), SCREEN.z + (a - 0.5) * 22, 2 + w * 3 + b2 * 2, 0.8 * k, 0.95, 0.0, i * 0.53); }
          sparks(SCREEN.x + 6, ly + 1, SCREEN.z, 30, k, 14, 5, av, 0.3); }
      }
      // ---- the masts ----
      for (const m of P.masts) {
        const M = m.M;
        let on = 1;
        m.flick = qk > 0.5 ? (Math.sin(av * 60 + M.x) > -0.3 ? 1 : 0.3) : 1;
        if (M.falls === 'mast1') {
          // 0:09: it shudders, buckles at 24 m and goes over across the pitch, lamps popping, into the flood
          const t0 = B.mast1 + 0.2;
          const u = clamp((v - t0) / 1.55);
          const ax = m.ax || (m.ax = mastAxis(M));
          m.pivot.quaternion.setFromAxisAngle(ax, 1.5 * Math.pow(u, 2.3) + 0.03 * Math.sin(av * 20) * smooth(B.mast1 - 0.1, t0, v) * (1 - u));
          m.top.rotation.x = 0;
          popLamps(m, t0 + 0.25, v, av, 0.9);
          const tl = t0 + 1.55;
          if (v > tl - 0.05 && v < tl + 4) {
            const w = v - tl, k = Math.exp(-w / 1.1), ly = levelAt(v);
            tmp.set(M.x + M.dir[0] * (M.h - 6), ly, M.z + M.dir[1] * (M.h - 6));
            for (let i = 0; i < 28; i++) { const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1, f = a * 0.7 + 0.3; smoke.puff(M.x + M.dir[0] * M.h * f + (b2 - 0.5) * 4, ly + 1 + b2 * (3 + 12 * Math.min(w, 0.8)), M.z + M.dir[1] * M.h * f, 2.2 + w * 3.5 + b2 * 2, 0.85 * k, 0.96, 0.0, i * 0.53); }
            sparks(tmp.x, tmp.y + 1, tmp.z, 40, k, 12, 6, av, 0.7);
          }
          on = 0;
        } else if (M.falls === 'mast2') {
          // 0:34.6: over your section: it tips, then falls past the lens onto the pitch
          const t0 = B.mast2 - 1.4, u = clamp((v - t0) / 2.0);
          const ax = m.ax || (m.ax = mastAxis(M));
          m.pivot.quaternion.setFromAxisAngle(ax, 1.62 * Math.pow(u, 2.4));
          m.top.rotation.x = 0;
          popLamps(m, t0 + 1.3, v, av, 0.6);
          const tl = t0 + 2.0;
          if (v > tl - 0.05 && v < tl + 4) {
            const w = v - tl, k = Math.exp(-w / 1.1), ly = Math.max(levelAt(v), 0);
            for (let i = 0; i < 26; i++) { const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1, f = 0.55 + a * 0.45; smoke.puff(M.x + M.dir[0] * M.h * f, ly + 1 + b2 * (3 + 12 * Math.min(w, 0.8)), M.z + M.dir[1] * M.h * f, 2 + w * 3.5 + b2 * 2, 0.85 * k, 0.95, 0.0, i * 0.53); }
            sparks(M.x + M.dir[0] * M.h, ly + 1, M.z + M.dir[1] * M.h, 40, k, 12, 6, av, 0.2);
          }
          on = 1;
        } else {
          // the others: the power fails (the quay one and the far ones at 0:18)
          popLamps(m, 19.4 + (M.x > 0 ? 0.4 : 0) + (M.z > -100 ? -0.1 : 0.2), v, av, 0.5);
          on = 0;
        }
        m.pivot.visible = !gone(M.x, M.z);
        m.on = on;
      }
      // ---- the far stand's lamp strip: out in a wave at 0:19.2 ----
      for (const lp of P.lamps) {
        const tOut = Math.min(farOut(lp.x), B.roof + 0.35 * lp.sec);
        lp.on = v < tOut ? 1 : 0;
        lp.mesh.material.color.setScalar(lp.on ? 2.2 * (qk > 0.5 ? (Math.sin(av * 50 + lp.x) > -0.4 ? 1 : 0.2) : 1) : 0.03);
        if (v > tOut && v < tOut + 0.3) { lp.mesh.getWorldPosition(tmp); sparks(tmp.x, tmp.y, tmp.z, 8, 1 - (v - tOut) / 0.3, 1.5, 2, av, lp.x * 0.01); }
      }
      // ---- the roof: at 0:30 torn off in truss sections that tumble onto the empty front rows and the flood ----
      for (const r of P.roofSecs) {
        const t0 = B.roof + 0.35 * r.i;
        const u = clamp((v - t0) / 1.5);
        const fall = u * u;
        r.pivot.position.set(r.x + (r.i % 2 ? 1 : -1) * 2 * u, r.y0 - 21 * fall, ROOF.zb + 16 * u);
        r.pivot.rotation.set(1.05 * fall + 0.04 * Math.sin(av * 9 + r.i) * u, 0, (0.25 + 0.15 * (r.i % 3)) * fall * (r.i % 2 ? 1 : -1));
        r.pivot.visible = !gone(r.x, ROOF.zf - 10);
        if (v > t0 + 1.4 && v < t0 + 9) {
          const w = v - t0 - 1.4, k = Math.exp(-w / 2.2);
          for (let i = 0; i < 9; i++) smoke.puff(r.x + (i - 4) * 2.2, 3 + w * 2.0 + (i % 2) * 2.5, FAR.z1 - 2 - (i % 3) * 4, 3.5 + w * 2.2, 0.75 * k, 0.55, 0.0, r.i + i * 0.3);
          if (w < 1.2) { sparks(r.x, 4, FAR.z1 - 3, 26, 1 - w / 1.2, 14, 6, av, r.i * 0.3); for (let i = 0; i < 6; i++) smoke.puff(r.x + (i - 3) * 3, levelAt(v) + 1 + w * 6, FAR.z1 + 2, 2 + w * 4, 0.6 * (1 - w / 1.2), 0.95, 0, i * 0.7 + r.i); }
        }
      }
      for (const c of P.columns) {
        const t0 = B.roof + 0.2 + 0.35 * Math.min(c.i, 7);
        const u = clamp((v - t0) / 0.9);
        c.g.rotation.x = 1.25 * u * u; c.g.rotation.z = 0.2 * u * (c.i % 2 ? 1 : -1);
        c.g.visible = !gone(c.x, FAR.z1);
      }
      // ---- the dugouts and the ad boards: torn off by the front and carried ----
      for (const d of P.dugouts) {
        let tHit = 4.6; while (tHit < 14 && frontAt(tHit) < d.d.x - 3) tHit += 0.02;
        const u = Math.max(0, v - tHit);
        d.g.position.set(d.d.x + u * 9 * (1 - Math.exp(-u / 1.5)) + u * 4, u > 0 ? Math.min(levelAt(v) - 0.3, 0.4 + u * 0.6) : 0, d.d.z + Math.sin(u * 1.3) * 1.2);
        d.g.rotation.set(0.25 * Math.sin(u * 2.1), u * 0.5, 0.3 * Math.sin(u * 1.7));
        d.g.visible = u < 7;
      }
      for (const b of P.boards) {
        if (b.userData.x0 === undefined) { b.userData.x0 = b.position.x; b.userData.z0 = b.position.z; }
        let tHit = 4.6; while (tHit < 14 && frontAt(tHit) < b.userData.x0 - 3) tHit += 0.02;
        const u = Math.max(0, v - tHit);
        b.rotation.x = -1.4 * smooth(0, 0.4, u);
        b.position.set(b.userData.x0 + u * 6, u > 0 ? Math.max(0.2, levelAt(v) - 0.1) : 0.48, b.userData.z0);
        b.visible = u < 6;
      }
      L.boards = v < farOut(0) ? 1 : 0.0;
      // ---- the drinks and a phone ----
      for (let i = 0; i < CUPS.length; i++) {
        const c = CUPS[i], u = v - c.t0;
        if (u < 0 || u > 1.6) { m4.makeScale(0, 0, 0); cups.setMatrixAt(i, m4); continue; }
        pos.set(c.x + c.vx * u, c.y + c.vy * u - 4.9 * u * u, c.z + c.vz * u);
        e.set(c.spin * u, 0, c.spin * u * 0.7); q.setFromEuler(e);
        m4.compose(pos, q, sc.setScalar(1)); cups.setMatrixAt(i, m4);
        for (let j = 0; j < 9; j++) {
          const w = u - j * 0.03; if (w < 0) continue;
          const jx = ((j * 0.618) % 1 - 0.5) * 0.5, jz = ((j * 0.379) % 1 - 0.5) * 0.4;
          glows.add(c.x + (c.vx + jx) * w, c.y + 0.05 + (c.vy + 0.6 - j * 0.15) * w - 4.9 * w * w, c.z + (c.vz + jz) * w, 0.05, c.beer ? 0.9 : 0.6, c.beer ? 0.65 : 0.6, c.beer ? 0.2 : 0.6);
        }
      }
      cups.instanceMatrix.needsUpdate = true;
      { const u = v - B.quake1 - 0.15; phoneM.visible = u > 0 && u < 1.5;
        if (phoneM.visible) { phoneM.position.set(PH.x + 0.3 + 0.8 * u, rowY(PH.row) + 1.5 + 3.2 * u - 4.9 * u * u, PH.z + 0.6 * u); phoneM.rotation.set(u * 9, u * 4, u * 6); } }
      // ---- spray along the sea's front as it races across ----
      if (v > 4.6 && v < 11.5) {
        const fx = frontAt(v), lv = levelAt(v), k = 1 - smooth(9.0, 11.5, v);
        for (let i = 0; i < 40; i++) {
          const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1, zz = -109 + a * 78;
          const ph2 = (av * 1.3 + b2) % 1;
          const hitW = smooth(-100, -106, zz) + smooth(-37, -32, zz);
          smoke.puff(fx - 1.5 - b2 * 5 - ph2 * 3, lv + 1.3 + ph2 * (3 + 5 * hitW) + (i % 3) * 0.6, zz, 2.4 + ph2 * 2.8 + hitW * 1.5, 0.8 * k * (1 - ph2 * 0.6), 0.97, 0.0, i * 0.37);
        }
      }
      // ---- sparks where the power fails ----
      if (v > B.quake3 && v < B.quake3 + 1.6) {
        const k = 1 - (v - B.quake3) / 1.6;
        for (let i = 0; i < 24; i++) { const a = (i * 0.618 + av * 1.7) % 1, x = -60 + ((i * 0.379) % 1) * 120; if (v < farOut(x) - 0.1 || v > farOut(x) + 0.5) continue; glows.add(x, ROOF.yf - 2.5 - a * 8, ROOF.zf + 1 + a * 2, 0.5, 3.2 * k, 2.2 * k, 0.9 * k); }
      }
      // ---- debris: roof trusses (0:30), the far stand thrown at you (the wall) ----
      for (let i = 0; i < NDB; i++) {
        const b = DB[i], u = v - b.t0;
        if (u < 0 || v > T_END + 0.2) { m4.makeScale(0, 0, 0); debris.setMatrixAt(i, m4); continue; }
        if (b.kind === 'roof') {
          const tt = Math.min(u, 1.5);
          pos.set(b.x + b.vx * tt, Math.max(levelAt(v) + 0.2, b.y + b.vy * tt - 4.9 * tt * tt), b.z + b.vz * tt);
          if (gone(pos.x, pos.z)) { m4.makeScale(0, 0, 0); debris.setMatrixAt(i, m4); continue; }
          e.set(b.sp * tt, b.sp * tt * 0.6, b.sp * tt * 0.3);
        } else {
          // lifted apart and carried just ahead of the wall
          const e0 = eastDist(b.x, b.z), w0 = (b.x - CAM0.x) * RIGHT[0] + (b.z - CAM0.z) * RIGHT[2];
          const de = Math.min(e0, dWm * (0.72 + 0.22 * ((i * 0.618) % 1)));
          if (de < 4) { m4.makeScale(0, 0, 0); debris.setMatrixAt(i, m4); continue; }
          pos.set(CAM0.x + EAST[0] * de + RIGHT[0] * w0 * (0.6 + 0.4 * de / e0), b.y + b.vy * u * 0.6 + 3 * u * u, CAM0.z + EAST[2] * de + RIGHT[2] * w0 * (0.6 + 0.4 * de / e0));
          e.set(b.sp * u, b.sp * u * 0.6, b.sp * u * 0.3);
        }
        q.setFromEuler(e); m4.compose(pos, q, sc.set(b.s[0], b.s[1], b.s[2])); debris.setMatrixAt(i, m4);
      }
      debris.instanceMatrix.needsUpdate = true;
      // ---- the wall ----
      {
        const show = v >= V_WALL - 1.0 && v < T_END + 0.12;
        const d = Math.max(dWm, 0.9);
        const fovR = camera.fov * DEG;
        const topY = CAM0.y + d * Math.tan(wallTopDeg(v) * DEG);
        // (lump size: a third of its height, but never more than ~0.4 of its distance, so several always show)
        const Lb = Math.min((topY + 2) / 3.2, 0.32 * d + 0.12);
        for (const Wl of WALLS) {
          Wl.m.visible = show;
          if (!show) continue;
          const dd = d * Wl.f, U = Wl.U;
          const width = 3.2 * dd + 400;
          Wl.m.position.set(CAM0.x + EAST[0] * dd, -60, CAM0.z + EAST[2] * dd);
          const hgt = topY * Wl.f * 1.3 + 3 * Lb + 80;
          Wl.m.scale.set(width, hgt, 1);
          U.uSz.value.set(width, hgt);
          U.uTop.value = topY * Wl.f; U.uL.value = Lb * Wl.f; U.uT.value = av;
          U.uPxM.value = dd * fovR / 1920;
          U.uHeat.value = 0.55 + 0.45 * smooth(30000, 300, dd);
          U.uBlaze.value = smooth(9, 1.6, dd) + smooth(1.6, 0.95, dd);
        }
        // glowing boulders arcing out of its upper face and landing ahead of it, trailing fire
        for (let i = 0; i < NBO; i++) { m4.makeScale(0, 0, 0); boMesh.setMatrixAt(i, m4); }
        if (show) for (let i = 0; i < NBO; i++) {
          const bo = BO[i], u = (v - bo.t0) / bo.life;
          if (u < 0 || u > 1) continue;
          const at = (uu) => { const dd = d * (1 - bo.ahead * uu); const y = topY * (bo.h + 0.5 * uu * (1 - uu) * 2 - bo.h * uu * uu);
            const ww = bo.w * d * 0.4 * (1 + 0.6 * uu);
            return tmp.set(CAM0.x + EAST[0] * dd + RIGHT[0] * ww, y, CAM0.z + EAST[2] * dd + RIGHT[2] * ww).clone(); };
          const hd = at(u), tl = at(Math.max(0, u - 0.07));
          const rad = bo.r * Lb * (1 - 0.3 * u), dist = Math.max(1, hd.distanceTo(camera.position)), px = rad / (dist * fovR / 1920);
          const k = Math.min(1, u * 8) * (1 - smooth(0.85, 1, u));
          if (hd.distanceTo(camera.position) < rad * 2 + 0.5) continue;
          e.set(u * 7 + i, u * 5, u * 3); q.setFromEuler(e);
          m4.compose(hd, q, sc.set(rad, rad * 0.8, rad * 0.9)); boMesh.setMatrixAt(i, m4);
          glows.add(hd.x, hd.y, hd.z, rad * 2.2, 0.9 * k, 0.4 * k, 0.1 * k);
          sh.streaks.add(tl, hd, 1.0, Math.min(5, Math.max(2, px * 0.35)), 1.6 * k, 0.6 * k, 0.15 * k, 4, i * 0.37, u);
        }
        boMesh.instanceMatrix.needsUpdate = true;
        // spray thrown ahead of it over the water, and its foot's dust
        if (show && d < 4000) {
          for (let i = 0; i < 26; i++) { const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1; const dd = d * (0.86 + 0.1 * b2), ww = (a - 0.5) * 2.4 * Math.max(dd, 40);
            const px = CAM0.x + EAST[0] * dd + RIGHT[0] * ww, pz = CAM0.z + EAST[2] * dd + RIGHT[2] * ww;
            smoke.puff(px, Math.max(levelAt(v), 0) + 2 + b2 * 0.03 * dd, pz, Math.max(1.5, 0.012 * dd) * (1 + b2), 0.35, 0.3, 0.0, i * 0.47); }
        }
        L.fireI = show ? clamp(0.25 + 1.1 * smooth(30000, 200, dWm), 0, 1.35) : (v > V_C ? 0.25 * smooth(V_C, V_C + 1.0, v) : 0);
      }
      // ---- seat cushions and paper blown at the lens in the last second ----
      for (let i = 0; i < NB; i++) {
        const b = BL[i], u = v - b.t0;
        if (u < 0 || v > T_END + 0.1) { m4.makeScale(0, 0, 0); blown.setMatrixAt(i, m4); continue; }
        const dd = b.d0 - b.sp * u;
        pos.set(CAM0.x + EAST[0] * dd + RIGHT[0] * b.w * (dd / b.d0), b.y0 + 2 * Math.sin(u * 3 + i), CAM0.z + EAST[2] * dd + RIGHT[2] * b.w * (dd / b.d0));
        if (dd < 1.5) { m4.makeScale(0, 0, 0); blown.setMatrixAt(i, m4); continue; }
        e.set(b.spin * u, b.spin * u * 0.7, b.spin * u * 0.4); q.setFromEuler(e);
        m4.compose(pos, q, sc.set(b.s[0], b.s[1], b.s[2])); blown.setMatrixAt(i, m4);
      }
      blown.instanceMatrix.needsUpdate = true;
      void lerp; void keys; void wobble; void tmp2; void NEAR; void nearRowZ; void farRowZ;
    },
  };
}
