// What happens, frame by frame: the quakes (0:03, 0:09, 0:18, 0:30, 0:36, contact) shake the camera and the crowd; drinks fly;
// the big screen cuts to the Moon, then tears off and falls (0:20.5); the mast behind the far stand buckles onto its roof (0:09);
// the stand's lights and the city go out (0:18); the roof comes down section by section (0:30); the mast over you falls past the lens
// (0:36); the Moon cracks (0:12), splits (0:15), sheds rock (0:33), touches down (0:39); then the blast: a wall of molten rock and fire
// rises over the horizon and comes in (a cylinder of fire round you, radius = its distance), takes the city, lifts the far stand,
// crosses the pitch, white.
import * as THREE from 'three';
import { B, V_C, V_FAR, T_END, blastD, smooth, clamp, lerp, keys } from './timeline.js';
import { MASTS, ROOF, SCREEN, farOut, FAR, rowY, nearRowZ, CAM_ROW } from './layout.js';
import { rng, wobble, DEG } from './util.js';
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
import { frontAt, levelAt } from './water.js';

// the quakes: [start, peak strength, length]
const QUAKES = [[B.quake1, 0.55, 1.6], [B.mast1, 0.8, 1.8], [B.quake3, 1.0, 2.6], [B.roof - 0.1, 0.9, 2.2], [B.mast2 - 0.7, 0.7, 1.6], [V_C, 1.3, 2.2]];
export function quakeAt(v) {
  let q = 0.06 * smooth(20, 30, v) + 0.12 * smooth(33, 38.5, v);                // (a rumble that never stops once it is close)
  for (const [t, k, L] of QUAKES) if (v > t) q = Math.max(q, k * Math.exp(-(v - t) / (L * 0.45)) * smooth(t, t + 0.08, v));
  return q;
}

const wallVert = /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const wallFrag = /* glsl */ `
precision highp float;
uniform float uT; uniform float uD; uniform float uTop; uniform vec3 uCam; uniform float uK;
varying vec3 vW;
uvec2 pcg2(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u;
  v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
float hi2(vec2 c, int sd) { ivec2 i = ivec2(floor(c)) + ivec2(sd * 7919, sd * 104729); return float(pcg2(uvec2(i)).x) / 4294967295.0; }
float vn(vec2 p, int sd) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hi2(i, sd), hi2(i + vec2(1, 0), sd), u.x), mix(hi2(i + vec2(0, 1), sd), hi2(i + vec2(1, 1), sd), u.x), u.y); }
mat2 rot2(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
float fbmF(vec2 p, int sd) { float s = 0.0, a = 0.5, w = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(rot2(float(i) * 1.7 + 0.4) * p + float(i) * 7.1, sd + i); w += a; p *= 2.03; a *= 0.5; } return s / w; }
void main() {
  vec3 r = vW - uCam;
  float az = degrees(atan(r.x, -r.z));
  float el = degrees(atan(r.y, length(r.xz)));
  // turbulence in sky angles, scaled up as it comes (its billows grow), boiling upward
  // (billows a fixed size in the sky far off, growing as it comes)
  vec2 q = vec2(az, el) / mix(2.6, 16.0, uK) + vec2(0.0, -uT * 0.5);
  vec2 wq = vec2(fbmF(q * 0.9 + vec2(0.0, -uT * 0.3), 600), fbmF(q * 0.9 + vec2(5.2, 1.3 - uT * 0.25), 610));
  float n = fbmF(q * 1.5 + 2.4 * wq + vec2(0.0, -uT * 0.35), 620);
  n = clamp((n - 0.5) * 2.1 + 0.5, 0.0, 1.0);
  // its ragged top: tongues and gaps; a smoke crest above the fire
  float topE = uTop + 3.5 * (n - 0.5) + 2.0 * (vn(vec2(az * 0.15, uT * 0.3), 9) - 0.5);
  float g = (topE - el) / max(uTop + 6.0, 6.0);
  if (g < -0.04) discard;
  // molten rock and fire: deep red and orange, yellow-white only in the swirls' cores, black soot in the folds
  float fold = 1.0 - smoothstep(0.2, 0.45, n);
  float heat = clamp(0.2 + 0.75 * n + 0.15 * smoothstep(0.0, 0.25, g), 0.0, 1.0);
  vec3 c = mix(vec3(0.22, 0.03, 0.01), vec3(0.95, 0.25, 0.03), smoothstep(0.2, 0.55, heat));
  c = mix(c, vec3(1.25, 0.6, 0.12), smoothstep(0.6, 0.85, heat));
  c = mix(c, vec3(1.7, 1.3, 0.75), smoothstep(0.9, 1.0, heat));
  c = mix(c, vec3(0.05, 0.02, 0.012), fold * 0.75);
  // the crest: dark rolling smoke, lit from below
  float crest = smoothstep(0.12, 0.0, g);
  c = mix(c, vec3(0.08, 0.045, 0.03) + vec3(0.5, 0.15, 0.04) * n * 0.5, crest * 0.85);
  gl_FragColor = vec4(c * 1.25, 1.0);
}`;

export function makeEvents(scene, sh) {
  const { glows, smoke, streaks, stadium: P, people, camera } = sh;
  const R = rng(2468);
  // ---- the flying drinks at the first jolt ----
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 });
  const NC = 14;
  const cups = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.035, 0.13, 8), cupMat, NC);
  cups.frustumCulled = false; scene.add(cups);
  const CUPS = [];
  for (let i = 0; i < NC; i++) {
    const row = CAM_ROW - 2 - Math.floor(R() * 5), sd = R() < 0.5 ? -1 : 1;
    CUPS.push({ x: sd * (0.9 + R() * 3.5), y: rowY(row) + 1.15, z: nearRowZ(row) - 0.25, vx: (R() - 0.5) * 2.2, vy: 2.2 + R() * 2.0, vz: (R() - 0.4) * 1.6, t0: B.quake1 + 0.05 + R() * 0.35, spin: R() * 10, beer: R() < 0.6 });
  }
  // ---- the blast wall ----
  const wallU = { uT: { value: 0 }, uD: { value: 1e6 }, uTop: { value: 0 }, uCam: { value: new THREE.Vector3() }, uK: { value: 0 } };
  const wallGeo = new THREE.CylinderGeometry(1, 1, 1, 96, 1, true, -Math.PI * 0.42, Math.PI * 0.84).translate(0, 0.5, 0);
  const wall = new THREE.Mesh(wallGeo, new THREE.ShaderMaterial({ uniforms: wallU, vertexShader: wallVert, fragmentShader: wallFrag, side: THREE.DoubleSide }));
  wall.frustumCulled = false; wall.visible = false; wall.rotation.y = Math.PI; scene.add(wall);
  // ---- the debris flung off the far stand when the wall reaches it ----
  const NDB = 90;
  const dbMat = new THREE.MeshStandardMaterial({ color: 0x777370, roughness: 0.9, emissive: new THREE.Color(0.6, 0.18, 0.04), emissiveIntensity: 1 });
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), dbMat, NDB);
  debris.frustumCulled = false; scene.add(debris);
  const DB = [];
  for (let i = 0; i < NDB; i++) DB.push({ x: (R() - 0.5) * 110, y: 4 + R() * 24, z: FAR.z1 - 4 - R() * 34, s: 0.6 + R() * R() * 5, vx: (R() - 0.5) * 30, vy: 12 + R() * 30, vz: 40 + R() * 70, sp: R() * 6, t0: V_FAR - 0.2 + R() * 0.3 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const roofOff = new Array(P.roofSecs.length).fill(0);
  // ---- things afloat on the flood: seats, ad-board pieces, coolers, kit bags, the odd ball, drifting right with the current ----
  const NF = 90;
  const flo = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), NF);
  flo.frustumCulled = false; scene.add(flo);
  const FL = [];
  const FC = [0x1d4f9a, 0x1d4f9a, 0xe8e8e4, 0xd8b020, 0xc02020, 0x2a2a2e, 0x3a8a3a, 0xf08020];
  for (let i = 0; i < NF; i++) {
    const f = { x0: -60 + R() * 115, z: -106 + R() * 58, s: [0.5 + R() * 1.6, 0.25 + R() * 0.4, 0.4 + R() * 0.9], sp: 1.2 + R() * 2.2, ph: R() * 6, yaw: R() * 6 };
    FL.push(f); flo.setColorAt(i, new THREE.Color(FC[Math.floor(R() * FC.length)]));
  }
  const mast2Dir = new THREE.Vector3(0.75, 0, -0.66).normalize();
  const mast2Axis = new THREE.Vector3().crossVectors(Y, mast2Dir).normalize();

  return {
    wallU,
    frame(s) {
      const v = s.v, av = s.av;
      const L = s.L, hz = s.hz;
      const qk = quakeAt(v);
      hz.quake = qk; hz.camShake = qk * 1.2; hz.shake = qk;
      // ---- the Moon's surface events ----
      s.moon = {
        crack: smooth(B.crack, B.crack + 0.9, v),
        split: smooth(B.split, B.split + 1.6, v),
        dust: smooth(B.split, B.split + 0.8, v) * (1 - smooth(B.split + 3, B.split + 7, v)),
        rubble: smooth(B.rubble, B.rubble + 1.5, v),
        touch: v > V_C ? Math.exp(-(v - V_C) / 0.1) * smooth(V_C, V_C + 0.03, v) : 0,
        glow: smooth(B.rubble + 1.0, V_C - 0.2, v) * 0.25 + smooth(V_C, V_C + 0.4, v) * 0.9 * (1 - 0.5 * smooth(42.5, 44, v)),
        glowW: 6 + 18 * smooth(V_C, V_C + 2.5, v) + 14 * smooth(V_C + 2.5, 44, v),
      };
      // ---- the big screen: the Moon feed from 0:03; it tears off at 0:20.5 and falls into the stand ----
      {
        const S = P.screen;
        const tf = B.screenFall;
        const u = clamp((v - tf) / 1.6);
        S.pivot.rotation.x = 1.5 * u * u;
        S.pivot.position.set(SCREEN.x, SCREEN.y0 - 1.4 - 26 * Math.max(0, u - 0.35) ** 2 * 1.9, SCREEN.z + 1.2 + 16 * Math.max(0, u - 0.2) ** 1.5);
        if (S.pivot.position.y < 1.5) S.pivot.position.y = 1.5;
        L.screen = smooth(B.screen, B.screen + 0.15, v);
        L.screenOn = v < tf + 0.9 ? 1 - 0.85 * smooth(farOut(SCREEN.x) - 0.05, farOut(SCREEN.x) + 0.05, v) * (0.5 + 0.5 * Math.sin(v * 40)) * smooth(17.9, 18.2, v) * 0 : 0;
        L.screenOn = v < tf + 0.9 ? 1 : 0;
        L.screenGlitch = smooth(tf - 0.3, tf, v);
        // sparks off its base as it goes, and where it lands
        if (v > tf - 0.2 && v < tf + 3) {
          const k = Math.exp(-(v - tf) / 0.9);
          for (let i = 0; i < 40 * k; i++) {
            const sd = (i * 0.618) % 1, a = ((av * 7 + i * 0.37) % 1);
            glows.add(SCREEN.x + (sd - 0.5) * SCREEN.w, SCREEN.y0 + 0.5 - a * 6, SCREEN.z + 2 + a * 3, 0.5, 2.5 * k, 1.6 * k, 0.6 * k);
          }
        }
        if (v > tf + 1.4 && v < tf + 5) {
          const k = Math.exp(-(v - tf - 1.4) / 1.4);
          for (let i = 0; i < 10; i++) smoke.puff(SCREEN.x + (i - 5) * 2.6, 3 + (v - tf - 1.4) * 2 + (i % 3), FAR.z1 - 3 - (i % 2) * 2, 3 + (v - tf - 1.4) * 2.5, 0.55 * k, 0.45, 0.0, i * 0.37);
          for (let i = 0; i < 30 * k; i++) { const a = (i * 0.618 + av * 3) % 1; glows.add(SCREEN.x + (a - 0.5) * 24, 1 + a * 5, FAR.z1 - 1, 0.45, 3 * k, 1.8 * k, 0.6 * k); }
        }
      }
      // ---- the masts ----
      for (const m of P.masts) {
        let on = 1;
        if (m.M.falls === 'mast1') {
          // buckles at 22 m and folds forward onto the far stand's roof
          const u = clamp((v - B.mast1) / 1.35);
          m.top.rotation.x = 1.38 * u * u * u + 0.05 * smooth(B.mast1 - 0.3, B.mast1, v);
          m.top.rotation.z = 0.12 * u;
          on = v < B.mast1 + 0.15 ? 1 : 0;
          if (v > B.mast1 + 1.3 && v < B.mast1 + 5) {
            const k = Math.exp(-(v - B.mast1 - 1.3) / 1.2);
            const hx = m.M.x - 6, hz2 = ROOF.zf - 6;
            for (let i = 0; i < 12; i++) smoke.puff(hx + (i - 6) * 2.2, 26 + (v - B.mast1 - 1.3) * 3 + (i % 3) * 1.5, hz2 - (i % 4) * 2, 2.5 + (v - B.mast1 - 1.3) * 3, 0.6 * k, 0.5, 0.0, i * 0.71);
            for (let i = 0; i < 60 * k; i++) { const a = (i * 0.618 + av * 2.3) % 1, b2 = (i * 0.379) % 1; glows.add(hx + (b2 - 0.5) * 14, 27 - a * 26, hz2 + 2 + a * 4, 0.45, 3 * k, 2 * k, 0.7 * k); }
          }
          // the roof section it lands on sags
          roofOff[1] = Math.max(roofOff[1], 0.09 * smooth(B.mast1 + 1.25, B.mast1 + 1.5, v));
        } else if (m.M.falls === 'mast2') {
          // over your section: tips, then falls past the lens onto the rows below you
          const t0 = B.mast2 - 1.6, u = clamp((v - t0) / 2.3);
          const th = 1.5 * Math.pow(u, 2.4);
          m.pivot.quaternion.setFromAxisAngle(mast2Axis, th);
          on = v < B.mast2 + 0.7 ? 1 : 0;
          if (v > t0 + 2.3 && v < t0 + 6) {
            const w = v - t0 - 2.3, k = Math.exp(-w / 1.2);
            tmp.set(0, m.M.h, 0).applyAxisAngle(mast2Axis, 1.5).add(m.pivot.position);
            const ly = levelAt(v);
            // it slams into the flood: a wall of white water, then spray falling back
            for (let i = 0; i < 26; i++) { const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1; smoke.puff(tmp.x + (a - 0.5) * 22 * (0.4 + w), ly + 1 + b2 * (4 + 14 * Math.min(w, 0.8)), tmp.z + (b2 - 0.5) * 10, 2.5 + w * 4 + b2 * 2, 0.85 * k, 0.95, 0.0, i * 0.53); }
            for (let i = 0; i < 40 * k; i++) { const a = (i * 0.618 + av * 2) % 1, b2 = (i * 0.379) % 1; glows.add(tmp.x + (b2 - 0.5) * 12, ly + 0.5 + a * 7, tmp.z + (a - 0.5) * 6, 0.5, 3.2 * k, 2.1 * k, 0.8 * k); }
          }
        } else if (m.M.z < 0) {
          on = v < 18.45 ? 1 : 0;                                        // the far right one: the power
        }
        if (v > V_FAR - 0.05 && m.M.z < 0) m.pivot.visible = false;
        m.on = on * (1 - 0.6 * (qk > 0.5 ? 0.5 + 0.5 * Math.sin(av * 60 + m.M.x) : 0));
        for (const l of m.lamps) l.material.color.setScalar(m.on > 0.01 ? 2.4 * m.on : 0.02);
        // (the lamp material is shared by all masts' lamps: set per mast below in main via glows)
      }
      // ---- the far stand's roof: lights out (0:18); it comes down section by section (0:30) ----
      for (const r of P.roofSecs) {
        const t0 = B.roof + 0.16 * r.i;
        const u = clamp((v - t0) / 1.4);
        const amt = 0.26 + 0.2 * ((r.i * 0.618) % 1);
        const drop = Math.max(roofOff[r.i], amt * u * u) + 0.03 * Math.sin(av * 9 + r.i) * u * (1 - u);
        r.pivot.rotation.x = drop;
        r.pivot.rotation.z = (0.1 + 0.08 * ((r.i * 0.379) % 1)) * u * (r.i % 2 ? 1 : -1);
        r.pivot.position.y = r.y0 - 3.5 * u * u;
        r.pivot.visible = v < V_FAR - 0.1;
        if (v > t0 + 0.8 && v < t0 + 9) {
          const w = v - t0 - 0.8, k = Math.exp(-w / 3.0);
          for (let i = 0; i < 7; i++) smoke.puff(r.x + (i - 3) * 2.6, 12 + w * 2.2 + (i % 2) * 2.5, FAR.z1 - 4 - (i % 3) * 4, 4 + w * 2.2, 0.7 * k, 0.5, 0.0, r.i + i * 0.3);
        }
      }
      for (const lp of P.lamps) { const on = v < farOut(lp.x) && v < B.roof + 0.16 * lp.sec ? 1 : 0; lp.on = on; lp.mesh.material.color.setScalar(on ? 2.2 : 0.03); }
      // ---- the dugouts: torn off and carried right by the water ----
      for (const d of P.dugouts) {
        const tHit = (() => { let t = 4.4; while (t < 14 && frontAt(t) < d.d.x - 3) t += 0.02; return t; })();
        const u = Math.max(0, v - tHit);
        d.g.position.set(d.d.x + u * 9 * (1 - Math.exp(-u / 1.5)) + u * 4, u > 0 ? Math.min(levelAt(v) - 0.3, 0.4 + u * 0.6) : 0, d.d.z + Math.sin(u * 1.3) * 1.2);
        d.g.rotation.set(0.25 * Math.sin(u * 2.1), u * 0.5, 0.3 * Math.sin(u * 1.7));
        d.g.visible = u < 7;
        if (u > 0 && u < 2.5) for (let i = 0; i < 4; i++) smoke.puff(d.g.position.x - 2 + i, 0.8 + i * 0.3, d.d.z + 1, 1.2 + u, 0.35 * (1 - u / 2.5), 0.9, 0, i * 0.41 + 5);
      }
      // the ad boards: knocked flat by the front, then carried
      for (const b of P.boards) {
        const tHit = (() => { let t = 4.4; while (t < 14 && frontAt(t) < b.position.x - 3) t += 0.02; return t; })();
        const u = Math.max(0, v - tHit);
        b.rotation.x = -1.4 * smooth(0, 0.4, u);
        b.position.x = b.userData.x0 ?? (b.userData.x0 = b.position.x);
        b.position.x = b.userData.x0 + u * 6;
        b.position.y = u > 0 ? Math.max(0.2, levelAt(v) - 0.1) : 0.48;
        b.visible = u < 6;
      }
      L.boards = v < farOut(0) ? 1 : 0.0;
      for (let i = 0; i < NF; i++) {
        const f = FL[i];
        let tIn = 4.0; while (tIn < 12 && frontAt(tIn) < f.x0) tIn += 0.05;
        const u = v - tIn;
        if (u < 0 || tIn >= 12 || v > V_FAR + 0.4) { m4.makeScale(0, 0, 0); flo.setMatrixAt(i, m4); continue; }
        const x = f.x0 + f.sp * u + 2.5 * (1 - Math.exp(-u / 1.5)) * 4;
        pos.set(x > 70 ? x - 130 : x, levelAt(v) + 0.05 * Math.sin(av * 2 + f.ph) - f.s[1] * 0.25, f.z + 0.6 * Math.sin(u * 0.4 + f.ph));
        e.set(0.25 * Math.sin(av * 1.7 + f.ph), f.yaw + u * 0.3, 0.25 * Math.sin(av * 1.3 + f.ph)); q.setFromEuler(e);
        m4.compose(pos, q, sc.set(f.s[0], f.s[1], f.s[2])); flo.setMatrixAt(i, m4);
      }
      flo.instanceMatrix.needsUpdate = true;
      // ---- the drinks at the first jolt ----
      for (let i = 0; i < CUPS.length; i++) {
        const c = CUPS[i];
        const u = v - c.t0;
        if (u < 0 || u > 1.6) { m4.makeScale(0, 0, 0); cups.setMatrixAt(i, m4); continue; }
        pos.set(c.x + c.vx * u, c.y + c.vy * u - 4.9 * u * u, c.z + c.vz * u);
        e.set(c.spin * u, 0, c.spin * u * 0.7); q.setFromEuler(e);
        m4.compose(pos, q, sc.setScalar(1)); cups.setMatrixAt(i, m4);
        // the drink leaving it: a spray of droplets
        for (let j = 0; j < 9; j++) {
          const w = u - j * 0.03; if (w < 0) continue;
          const jx = ((j * 0.618) % 1 - 0.5) * 0.5, jz = ((j * 0.379) % 1 - 0.5) * 0.4;
          glows.add(c.x + (c.vx + jx) * w, c.y + 0.05 + (c.vy + 0.6 - j * 0.15) * w - 4.9 * w * w, c.z + (c.vz + jz) * w, 0.05, c.beer ? 0.9 : 0.6, c.beer ? 0.65 : 0.6, c.beer ? 0.2 : 0.6);
        }
      }
      cups.instanceMatrix.needsUpdate = true;
      // ---- the blast ----
      {
        const d = blastD(v);
        const show = v > V_C + 0.6 && v < T_END + 0.2;
        wall.visible = show;
        if (show) {
          const R0 = d * 1000;
          // its top: a curtain h km tall (rising with it), minus the Earth's curve
          const h = Math.min(40 + 0.35 * d, 900);
          const top = Math.atan(h / Math.max(d, 1e-3)) - d / (2 * 6371);
          const topDeg = clamp(top / DEG, -5, 85) * smooth(V_C + 0.6, V_C + 2.4, v);
          const H = R0 * Math.tan(clamp(topDeg + 8, 2, 86) * DEG) + 2000;
          wall.scale.set(R0, H + d * d / (2 * 6371) * 1000 + 50, R0);
          wall.position.set(camera.position.x, -(d * d / (2 * 6371)) * 1000 - 50, camera.position.z);
          wallU.uTop.value = topDeg;
          wallU.uCam.value.copy(camera.position);
          wallU.uT.value = av;
          wallU.uK.value = smooth(400, 0.2, d);
        }
        L.wallD = d;
        L.fireI = show ? clamp(0.25 + 2.2 * smooth(300, 0.3, d), 0, 3) * smooth(V_C + 0.6, V_C + 2, v) : 0;
        // the far stand flung at us when it hits
        for (let i = 0; i < NDB; i++) {
          const b = DB[i]; const u = v - b.t0;
          if (u < 0 || v > T_END + 0.2) { m4.makeScale(0, 0, 0); debris.setMatrixAt(i, m4); continue; }
          pos.set(b.x + b.vx * u, b.y + b.vy * u - 4.9 * u * u, b.z + b.vz * u);
          e.set(b.sp * u, b.sp * u * 0.6, b.sp * u * 0.3); q.setFromEuler(e);
          m4.compose(pos, q, sc.set(b.s, b.s * 0.6, b.s * 0.8)); debris.setMatrixAt(i, m4);
        }
        debris.instanceMatrix.needsUpdate = true;
        if (v > V_FAR - 0.3) {
          const u = v - (V_FAR - 0.3);
          for (let i = 0; i < 18; i++) {
            const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1;
            smoke.puff((a - 0.5) * 130, 4 + b2 * 24 + u * 8, FAR.z1 - 6 + u * 70 * (0.5 + b2), 5 + u * 6 + b2 * 4, 0.85, 0.2, 0.85, i * 0.77);
          }
          // the flood flashes to steam as it crosses
          for (let i = 0; i < 12; i++) { const a = (i * 0.618) % 1; smoke.puff((a - 0.5) * 120, levelAt(v) + 2 + (i % 4) * 2, FAR.z1 + 4 + u * 110 * ((i * 0.379) % 1), 4 + u * 5, 0.5, 0.95, 0.25, i * 0.41 + 2); }
        }
      }
      // ---- spray along the sea's front as it races across ----
      if (v > 4.0 && v < 11.5) {
        const fx = frontAt(v), lv = levelAt(v), k = 1 - smooth(9.0, 11.5, v);
        // a churning white wall of spray riding the front, thrown highest where it hits the stand's front and the boards
        for (let i = 0; i < 34; i++) {
          const a = (i * 0.618) % 1, b2 = (i * 0.379) % 1, zz = -109 + a * 76;
          const ph2 = (av * 1.3 + b2) % 1;
          const hit = smoothstep(-100, -106, zz);
          smoke.puff(fx - 1.5 - b2 * 5 - ph2 * 3, lv + 1.2 + ph2 * (2.5 + 5 * hit) + (i % 3) * 0.5, zz, 2.2 + ph2 * 2.5 + hit * 1.5, 0.75 * k * (1 - ph2 * 0.6), 0.97, 0.0, i * 0.37);
        }
      }
      // ---- sparks where the power fails (the stand's front, 0:18) ----
      if (v > B.quake3 && v < B.quake3 + 1.6) {
        const k = 1 - (v - B.quake3) / 1.6;
        for (let i = 0; i < 24; i++) { const a = (i * 0.618 + av * 1.7) % 1, x = -60 + ((i * 0.379) % 1) * 120; if (v < farOut(x) - 0.1 || v > farOut(x) + 0.5) continue; glows.add(x, ROOF.yf - 2.5 - a * 8, ROOF.zf + 1 + a * 2, 0.5, 3.2 * k, 2.2 * k, 0.9 * k); }
      }
      void people; void tmp2; void lerp; void keys; void wobble;
    },
  };
}
