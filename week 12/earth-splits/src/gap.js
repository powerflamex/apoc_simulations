// What the gap does: the blade of light standing in the slit while it is narrow (the first moments, and the last), the white
// fog of your own air streaming down the street and over the edge, the wall of steam and glow that rises out of it, the molten
// rock fountaining up behind the edge and the pieces of it that land on your street (seen rising, then falling), the dust where
// a slab breaks off, the mist where the pools pour over, and the papers and leaves the wind carries into it.
import * as THREE from 'three';
import { BOMBS, B, CUT_Z, T_END, SLABS } from './timeline.js';
import { groundY, CUT_Y, POOL_X } from './layout.js';
import { GU } from './ground.js';
import { rng, smooth, clamp, lerp } from './util.js';

const G_ART = 20;                                // the lobbed rock's fall rate on screen (m/s2)
export const BOMB_FLY = 3.6;
// where bomb b is at video-motion time av: null before it leaves the gap or after it lands
export function bombAt(b, av, edgeAtLaunch) {
  const u = av - (b.t - BOMB_FLY);
  if (u < 0 || u > BOMB_FLY) return null;
  const sx = b.x * 0.35, sz = edgeAtLaunch - 24, sy = groundY(Math.max(edgeAtLaunch, CUT_Z)) - 22;
  const ty = groundY(b.z);
  const vx = (b.x - sx) / BOMB_FLY, vz = (b.z - sz) / BOMB_FLY, vy = (ty - sy) / BOMB_FLY + 0.5 * G_ART * BOMB_FLY;
  return { x: sx + vx * u, y: sy + vy * u - 0.5 * G_ART * u * u, z: sz + vz * u, vx, vy: vy - G_ART * u, vz, u };
}

export function makeGap(scene, sh) {
  const { glows, smoke, fire, streaks } = sh;

  // ---------------- the blade of light in the slit ----------------
  const bladeU = { uI: { value: 0 }, uT: { value: 0 }, uW: { value: 20 } };
  const blade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: bladeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uI; uniform float uT; varying vec2 vUv; varying vec3 vW;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      void main() {
        float y = vUv.y;
        // shafts of light: bright at the slit, thinning with height, in streaks that drift
        float rays = 0.25 + 0.75 * smoothstep(0.3, 0.8, n2(vec2(vW.x * 0.42, uT * 0.9))) + 0.3 * n2(vec2(vW.x * 1.7 + 4.0, uT * 2.1 + y * 2.0));
        float up = exp(-y * 26.0) * 5.0 + exp(-y * 8.0) * 1.1 + 0.2 * exp(-y * 2.6);
        float side = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        float a = uI * up * rays * side * smoothstep(0.0, 0.03, y);
        vec3 c = mix(vec3(1.0, 0.36, 0.07), vec3(1.0, 0.72, 0.36), exp(-y * 14.0));
        gl_FragColor = vec4(c * a, 1.0);
      }`,
  }));
  blade.frustumCulled = false; blade.renderOrder = 3;
  scene.add(blade);

  // ---------------- the wall of steam and glow that stands in the gap ----------------
  const veilU = { uA: { value: 0 }, uT: { value: 0 }, uH: { value: 1 }, uGlow: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uThin: { value: 0 } };
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: veilU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uA; uniform float uT; uniform float uH; uniform float uGlow; uniform float uThin; varying vec2 vUv; varying vec3 vW;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
      void main() {
        // towers of steam rolling upward out of the gap, each its own height, clear sky between them
        vec2 q = vec2(vW.x / 70.0, vUv.y * uH / 70.0 - uT * 0.13);
        float w1 = fb(q), w2 = fb(q * 1.9 + vec2(w1 * 1.6, -uT * 0.08) + 5.0);
        float tower = 0.25 + 0.75 * smoothstep(0.3, 0.75, fb(vec2(vW.x / 260.0 + 3.0, uT * 0.02)));
        float body = fb(q * 0.9 + vec2(w2, w1) * 0.8);
        float topK = vUv.y / tower + (w1 - 0.5) * 0.5;
        float dens = smoothstep(1.0, 0.6, topK) * smoothstep(0.38 + 0.3 * uThin, 0.56 + 0.3 * uThin, body + 0.22 * (1.0 - topK));
        // cauliflower shading: sunlit heads, grey-blue hollows, the fire's orange only at the foot
        float bulge = fb(q * 3.3 + vec2(w2 * 2.0, 0.0));
        vec3 steam = mix(vec3(0.3, 0.32, 0.4), vec3(1.0, 0.98, 0.94), smoothstep(0.32, 0.68, bulge + 0.25 * topK));
        vec3 fire = mix(vec3(1.2, 0.3, 0.04), vec3(1.5, 0.7, 0.2), smoothstep(0.45, 0.8, bulge));
        float low = smoothstep(0.3, 0.0, vUv.y) * uGlow * 0.7;
        vec3 c = mix(steam, fire, clamp(low * (0.5 + 0.7 * w2), 0.0, 1.0));
        float side = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x);
        gl_FragColor = vec4(c, clamp(dens * uA * side, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  veil.frustumCulled = false; veil.renderOrder = 2;
  scene.add(veil);

  // ---------------- your own air, as fog, streaming down the street and over the edge ----------------
  const fogU = { uT: { value: 0 }, uA: { value: 0 }, uEdge: { value: new THREE.Vector3(CUT_Z, CUT_Z, CUT_Z) }, uGlow: { value: 0 } };
  let fogMesh;
  {
    const pos = [], idx = [];
    const zs = []; for (let z = 6; z >= CUT_Z - 0.01; z -= 0.5) zs.push(z);
    const xs = [-30, -8.5, 8.5, 30];
    const yAt = (z) => (z > 0 ? 0 : z > -12 ? -2.5 * (-z) / 12 : groundY(z)) + 0.35;
    zs.forEach((z) => xs.forEach((x) => pos.push(x, yAt(z), z)));
    for (let r = 0; r < zs.length - 1; r++) for (let c = 0; c < xs.length - 1; c++) { const a = r * xs.length + c, b = a + 1, d = a + xs.length, e = d + 1; idx.push(a, d, e, a, e, b); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    fogMesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: fogU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uT; uniform float uA; uniform vec3 uEdge; uniform float uGlow; varying vec3 vP;
        float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        void main() {
          float e = vP.x < -8.5 ? uEdge.x : vP.x > 8.5 ? uEdge.z : uEdge.y;
          float d = vP.z - e;
          if (d < 0.0) discard;
          // long streaks racing to the edge, thicker and faster the nearer it is
          float sp = 5.0 + 9.0 * exp(-d / 9.0);
          float n = n2(vec2(vP.x * 1.4, vP.z * 0.16 + uT * sp * 0.16)) * 0.6 + n2(vec2(vP.x * 4.0 + 3.0, vP.z * 0.5 + uT * sp * 0.5)) * 0.4;
          float a = smoothstep(0.5, 0.9, n + 0.35 * exp(-d / 5.0)) * exp(-d / 7.0) * smoothstep(22.0, 10.0, d);
          vec3 c = mix(vec3(0.96, 0.98, 1.0), vec3(1.0, 0.62, 0.3), clamp(uGlow * exp(-d / 10.0), 0.0, 0.7));
          gl_FragColor = vec4(c, a * uA * 0.75);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    fogMesh.frustumCulled = false; fogMesh.renderOrder = 1;
    scene.add(fogMesh);
  }

  // ---------------- papers and leaves on the wind ----------------
  const NP = 240;
  const paperG = new THREE.PlaneGeometry(1, 1);
  const paper = new THREE.InstancedMesh(paperG, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide }), NP);
  paper.frustumCulled = false; paper.castShadow = true;
  scene.add(paper);
  const papers = [];
  { const R = rng(606); const tc = new THREE.Color();
    for (let i = 0; i < NP; i++) {
      const leaf = R() < 0.4;
      papers.push({ x: (R() - 0.5) * 19, z: 4 - R() * 40, t0: R() * 3.2, per: 2.2 + R() * 1.6, s: leaf ? 0.12 + R() * 0.08 : 0.22 + R() * 0.12, ph: R() * 6.28, lift: 0.3 + R() * 2.2, k: R() });
      paper.setColorAt(i, leaf ? tc.setRGB(0.25 + R() * 0.2, 0.42 + R() * 0.2, 0.08) : tc.setRGB(0.9 + R() * 0.1, 0.9 + R() * 0.1, 0.86 + R() * 0.1));
    } }

  // ---------------- the fire fountains behind the edge ----------------
  // jets: each a fan of glowing lumps thrown up from one spot down in the gap; [x, how far beyond the edge, strength]
  const JETS = [[-150, 60, 0.8], [-78, 42, 1.0], [-30, 52, 0.75], [9, 34, 1.15], [46, 46, 0.9], [96, 58, 1.0], [170, 70, 0.8], [-240, 80, 0.7], [260, 90, 0.7]];
  const NF = 450;
  const founts = [];
  { const R = rng(4242);
    for (let i = 0; i < NF; i++) { const j = i % JETS.length; founts.push({ j, h: 0.35 + R() * R() * 0.9, ph: R(), sx: (R() - 0.5) * 17, sz: (R() - 0.5) * 6, w: 0.6 + R() * 0.9, k: R() }); } }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const A = new THREE.Vector3(), Bv = new THREE.Vector3();
  const edgeCols = (v) => {
    let l = CUT_Z, c = CUT_Z, r = CUT_Z;
    for (const s of SLABS) { if (v < s.t + 0.3) continue; if (s.x1 <= -8) l = Math.max(l, s.z1); else if (s.x0 >= 8) r = Math.max(r, s.z1); else if (s.x0 < -0.85 && s.x1 > -0.85) c = Math.max(c, s.z1); }
    return [l, c, r];
  };
  // the edge each bomb leaves from: the one standing when it is thrown
  const bombEdge = BOMBS.map((b) => { let z = CUT_Z; for (const s of SLABS) if (s.x0 < -0.85 && s.x1 > -0.85 && b.t - BOMB_FLY >= s.t + 0.25) z = Math.max(z, s.z1); return z; });

  function frame(v, s, camera, ground, wind) {
    const av = s.av, edge = s.edge, lipY = groundY(Math.max(edge, CUT_Z) + 0.01);
    // ---- the blade: brightest while the slit is narrow ----
    {
      const I = 1 / (1 + s.lip / 42);
      const zc = edge - s.lip / 2;
      const hgt = 150;
      blade.position.set(0, lipY - 6 + hgt / 2, zc);
      blade.scale.set(900, hgt, 1);
      bladeU.uI.value = (v < 20 ? I * 1.25 : Math.min(I, 0.45) * 0.4 * smooth(10, 80, s.lip));
      bladeU.uT.value = av;
      blade.visible = I > 0.004;
      s.bladeI = I;
    }
    // ---- the wall of steam and glow ----
    {
      // a low bank of mist down in the gap, drifting: its top stays below your edge, so it never rises in front of the far half's top
      const grow = smooth(4.5, 10.0, v);
      const H = 46;
      const thin = smooth(30.0, 37.5, v);
      veil.position.set(0, lipY - 2 - H / 2, edge - 130);
      veil.scale.set(5000, H, 1);
      veilU.uH.value = H; veilU.uA.value = 0.5 * grow * (1 - smooth(33, 38.5, v)); veilU.uT.value = av; veilU.uThin.value = thin;
      veilU.uGlow.value = smooth(B.glow - 1, B.glow + 3, v);
      veil.visible = veilU.uA.value > 0.01;
    }
    // ---- the fog on the street ----
    { const [l, c, r] = edgeCols(v); fogU.uEdge.value.set(l, c, r); fogU.uT.value = av; fogU.uA.value = wind * (1 - 0.5 * smooth(20, 34, v)) * (1 - smooth(40, 44, v)); fogU.uGlow.value = smooth(B.glow, B.glow + 4, v); }
    // ---- papers and leaves ----
    for (let i = 0; i < NP; i++) {
      const pp = papers[i];
      const tt = av - B.wind + 0.4 - pp.t0;
      if (tt < 0 || wind <= 0) { paper.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
      const u = (tt % pp.per), cyc = Math.floor(tt / pp.per);
      const z0 = pp.z - ((cyc * 7.31 + pp.ph) % 1) * 6;
      const z = z0 - (1.5 * u + 7.5 * u * u) * (0.6 + 0.4 * wind);
      const x = pp.x * (1 - 0.1 * u) + Math.sin(u * 5 + pp.ph) * 0.5;
      let y = groundY(Math.max(z, edge + 0.01)) + 0.15 + pp.lift * Math.abs(Math.sin(u * 2.4 + pp.ph)) * Math.min(1, u * 2);
      if (z < edge) y -= 0.9 * (edge - z);
      if (z0 < edge + 1 || z < edge - 14 || z > camera.position.z - 1.5) { paper.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
      const sA = smooth(0, 0.25, u);
      paper.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromEuler(e.set(u * 9 + pp.ph, u * 7 * (pp.k - 0.5), u * 11 * pp.k)), sc.set(pp.s * sA, pp.s * 1.35 * sA, pp.s * sA)));
    }
    paper.instanceMatrix.needsUpdate = true;

    // ---- the fountains: molten rock thrown up behind the edge, arcing and falling back, higher as the minutes pass ----
    {
      const hK = smooth(B.fount, B.fount + 5, v) * (1 + 0.7 * smooth(14, 26, v)) * (1 - 0.8 * smooth(32, 39, v)) * (1 - 0.7 * smooth(39.5, 43, v));
      if (hK > 0.01) {
        for (let i = 0; i < NF; i++) {
          const f = founts[i], J = JETS[f.j];
          const Hm = (26 + 100 * f.h) * hK * J[2] + 24;              // metres above where it starts (24 m down in the gap)
          const vy = Math.sqrt(2 * 9.8 * Hm), per = 2 * vy / 9.8 + 0.2;
          const tt = av / per + f.ph, u = (tt - Math.floor(tt)) * per;
          const x0 = J[0], z0 = edge - J[1], y0 = lipY - 24;
          const pos = (uu, out) => out.set(x0 + f.sx * uu, y0 + vy * uu - 4.9 * uu * uu, z0 + f.sz * uu);
          if (u > 2 * vy / 9.8) continue;
          pos(u, Bv); pos(Math.max(0, u - 0.13), A);
          if (Bv.y < lipY - 16) continue;
          const cool = clamp(u / (2 * vy / 9.8));
          const hot = 1 - cool;
          const d = Math.max(20, camera.position.distanceTo(Bv));
          const wpx = clamp(330 * f.w / d, 1.8, 11);
          streaks.add(A, Bv, wpx * 0.4, wpx, 3.4 * (0.5 + hot), 1.7 * (0.22 + hot * 0.9), 0.2 + 0.7 * hot * hot, 2, f.k, 0);
          if (f.w > 1.2) glows.add(Bv.x, Bv.y, Bv.z, 2.6 * f.w, 1.4 * (0.4 + hot), 0.45 * (0.3 + hot), 0.06);
        }
        // a glow at the foot of each jet, at the edge's own level
        JETS.forEach((J, j) => { const k = Math.min(hK, 1.2) * J[2] * (0.75 + 0.25 * Math.sin(av * 3.1 + j * 2.1)); glows.add(J[0], lipY - 3, edge - J[1], 26, 1.5 * k, 0.55 * k, 0.1 * k); });
      }
    }
    // ---- the pieces that land on your street ----
    s.bombFlash = 0; s.bombDir = null; s.bombShake = 0;
    BOMBS.forEach((b, i) => {
      const fl = bombAt(b, av, bombEdge[i]);
      const R0 = i === 1 ? 0 : 1.35 * b.big;
      if (fl) {
        // a glowing lump with a tail of fire and smoke behind it
        const sp = Math.hypot(fl.vx, fl.vy, fl.vz) || 1, L = 0.16;
        Bv.set(fl.x, fl.y, fl.z); A.set(fl.x - fl.vx * L, fl.y - fl.vy * L, fl.z - fl.vz * L);
        const d = Math.max(3, camera.position.distanceTo(Bv));
        const rpx = clamp(1100 * 0.8 * b.big / d, 7, 70);
        streaks.add(A, Bv, rpx * 0.35, rpx, 3.4, 2.2, 0.9, 2, i * 0.37, 0);
        A.set(fl.x - fl.vx * 0.5, fl.y - fl.vy * 0.5, fl.z - fl.vz * 0.5);
        streaks.add(A, Bv, rpx * 0.2, rpx * 0.8, 1.6, 0.5, 0.06, 3, i * 0.37, 0);
        glows.add(fl.x, fl.y, fl.z, Math.min(2.4 * b.big, d * 0.09), 3.2, 1.9, 0.6);
        for (let k = 1; k <= 9; k++) { const uu = fl.u - k * 0.1; if (uu < 0) break; const pb = bombAt(b, b.t - BOMB_FLY + uu, bombEdge[i]); if (pb) smoke.puff(pb.x, pb.y, pb.z, 0.45 + 0.2 * k, 0.75 - 0.07 * k, 0.1, 0.7 - 0.08 * k, i + k * 0.13); }
        void sp;
      }
      const u = av - b.t;
      const U = GU.uBomb.value[i];
      if (u >= 0) {
        const ty = groundY(b.z);
        U.set(b.x, b.z, R0, 0);
        // the pool of it: wide at once, then crusting over from the rim in (it shrinks; it never fades as a veil)
        GU.uBombHeat.value[i] = (0.95 - 0.8 * smooth(0.4, 11, u)) * smooth(0, 0.12, u);
        const fk = Math.exp(-u / 0.22);
        if (u < 1.2) { s.bombFlash = Math.max(s.bombFlash, fk * b.big); s.bombDir = new THREE.Vector3(b.x - camera.position.x, 2, b.z - camera.position.z).normalize(); s.bombShake = Math.max(s.bombShake, Math.exp(-u / 0.35) * clamp(14 / Math.hypot(b.x, b.z - camera.position.z), 0.25, 1.4)); }
        glows.add(b.x, ty + 0.8, b.z, 5 * b.big * fk + 1.6 * GU.uBombHeat.value[i], 3.0 * fk + 0.8, 1.6 * fk + 0.25, 0.5 * fk + 0.03);
        // a burst of sparks, flames for a few seconds, black smoke for longer
        const R = rng(900 + i * 17);
        if (u < 1.5) for (let k = 0; k < 46; k++) {
          const a = R() * 6.283, sp2 = 3 + R() * 9, up = 5 + R() * 9;
          const pt = (uu, out) => out.set(b.x + Math.cos(a) * sp2 * uu, ty + 0.2 + up * uu - 9.8 * uu * uu, b.z + Math.sin(a) * sp2 * uu);
          const u1 = u * (0.8 + 0.4 * R()); if (u1 > 2 * up / 9.8) continue;
          pt(u1, Bv); pt(Math.max(0, u1 - 0.05), A);
          const dd = Math.max(3, camera.position.distanceTo(Bv));
          streaks.add(A, Bv, 1, clamp(70 / dd, 1.2, 6), 2.4, 1.0, 0.25, 3, k * 0.1, 0);
        }
        const flame = i === 1 ? 0 : smooth(0, 0.15, u) * (1 - smooth(2.5, 7, u));
        for (let k = 0; k < 4; k++) fire.add(b.x + (R() - 0.5) * R0 * 1.5, ty, b.z + (R() - 0.5) * R0 * 1.5, 0.8 + R() * 0.6, (1.0 + R() * 1.0) * b.big * (0.5 + 0.5 * flame), flame, i * 0.3 + k * 0.17);
        for (let k = 0; k < 7; k++) {
          const age = (u * 0.5 + k / 7) % 1, life = i === 1 ? 0 : smooth(0, 0.3, u) * (1 - smooth(6, 12, u));
          smoke.puff(b.x + (R() - 0.5) * 1.2 - age * 0.5, ty + 0.8 + age * 4.5, b.z + (R() - 0.5) * 1.2 - age * 7 * wind, 0.5 + age * 1.3, 0.36 * life * (1 - age), 0.12, 0.5 * (1 - age) * life, i * 3.1 + k);
        }
      } else { U.set(0, 0, 0, 0); GU.uBombHeat.value[i] = 0; }
    });
    // the one that lands in the pool: a burst of steam
    { const b = BOMBS[1], u = av - b.t;
      if (u > 0 && u < 6) { const R = rng(31); for (let k = 0; k < 16; k++) { const a = R() * 6.28, rr = R() * 2.2, age = clamp(u / (2.5 + R() * 3));
        smoke.puff(b.x + Math.cos(a) * rr * (0.4 + age), groundY(b.z) + 0.5 + age * (2 + R() * 3), b.z + Math.sin(a) * rr * 0.6 - age * 7 * wind, 0.7 + age * 1.6, 0.6 * (1 - age) * smooth(0, 0.1, u), 1.0, 0, k * 1.7); } } }

    // ---- dust where a slab breaks away, puffing out along the crack and from under it as it goes ----
    for (const sl of ground.slabs) {
      const ss = sl.s; if (ss.t > 1e8) continue;
      const u = sl.u;
      if (u < -1.0 || u > 3.2) continue;
      const R = rng(100 + sl.i * 7);
      const x0 = Math.max(ss.x0, -17), x1 = Math.min(ss.x1, 17);
      const n = Math.max(4, Math.round((x1 - x0) * 0.9));
      for (let k = 0; k < n; k++) {
        const x = x0 + (x1 - x0) * (k + R()) / n, born = -0.9 + R() * 1.3, age = (u - born) / (1.6 + R() * 1.4);
        if (age < 0 || age > 1) { R(); R(); continue; }
        const z = ss.z1 + 0.3 - 2.5 * age * wind - R() * 0.6, y = groundY(Math.min(ss.z1 + 0.01, 60)) + 0.2 + age * (1.2 + R() * 2.4);
        const nearK = ss.z1 > -3.5 ? 0.3 : 1;                 // (the last slabs go right in front of the people: little dust)
        smoke.puff(x, y, z, (0.5 + age * 1.7) * (0.6 + 0.4 * nearK), 0.5 * nearK * (1 - age) * smooth(0, 0.15, age), 0.72, 0, sl.i * 9 + k);
      }
    }
    // ---- the mist where the third pool goes over the edge: it boils away in the vacuum ----
    {
      const u = av - B.pool;
      if (u > 0.15 && u < 7.5) {
        const R = rng(77); const life = smooth(0.15, 0.6, u) * (1 - smooth(3.6, 6.0, u));
        for (let k = 0; k < 40; k++) {
          const per = 1.6 + R() * 1.4, age = ((u / per + R()) % 1);
          const x = (R() - 0.5) * (POOL_X * 2 + 1.5), z = -21.2 - age * (3 + R() * 5), y = groundY(-20.6) - 0.8 + age * (1.5 + R() * 3.0) - 1.5 * (1 - age);
          smoke.puff(x + (R() - 0.5) * age * 5, y, z, 0.8 + age * 1.6, 0.6 * life * (1 - age) * smooth(0, 0.15, age), 1.0, 0, 300 + k);
        }
      }
      // and where the pool the cut went through empties in the first second
      const u0 = av;
      if (u0 < 2.4) { const R = rng(78); const life = smooth(0.05, 0.4, u0) * (1 - smooth(1.4, 2.4, u0));
        for (let k = 0; k < 10; k++) { const age = ((u0 / 1.2 + R()) % 1); smoke.puff((R() - 0.5) * 4, CUT_Y - 0.8 + age * 3.5, CUT_Z - 0.8 - age * 3, 0.5 + age * 1.5, 0.6 * life * (1 - age), 1.0, 0, 400 + k); } }
    }
    void lerp;
  }
  return { frame, veilU, bladeU, fogU, bombEdge };
}
