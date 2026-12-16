// What Mars does to the street, beat by beat (timeline.js B / HITS), and the light it throws:
//   - 0:06 the ground jolts: a crack bursts open down the middle of the plaza just in front of you and races down the street,
//     glass rains from the fronts and towers on both sides, lamp posts sway
//   - 0:12 the waterfront tower's top snaps and goes over into the square (city.js uFall), dust rolls up the street
//   - 0:09.5 PHOBOS, Mars's moon, a dark lumpy rock (drawn 8x its true size), comes out past Mars's left edge and crosses its face,
//     growing; 0:15 Earth's pull tears it into a string of pieces; one by one pieces leave the string and fly their own paths
//     down the sky, catching fire in the air, to their own landing spots: far out at sea and over the land on both sides, and the
//     five you see land, each nearer (HITS): the seabed, the pier, the bottom of the street, 60 m, 25 m
//   - from 0:39 the air under Mars glows; the heat sets the palms and shop fronts alight
//   - 0:40.7 Mars covers the Sun behind you; the light is the glowing air and the fires
//   - the last real second (slow motion): Mars's ground comes down through the clouds onto the city: the tallest towers' roofs
//     first, then everything, crushed from the top down (city.js uCeil), dust bursting out along the line where it touches
import * as THREE from 'three';
import { CAM0, TREES, LAMPS, FX, QUAY, SEA_Y, HERO, BLD, groundY } from './layout.js';
import { B, HITS, V_SLOW, T_END } from './timeline.js';
import { crackXAt } from './ground.js';
import { makeRock } from './rock.js';
import { smooth, clamp, lerp, rng, DEG } from './util.js';

// the crack: where its tip is (world z) and how wide it is (half-width, m)
export const crackTip = (v) => (v < B.crack ? 1e5 : lerp(CAM0.z - 3.5, -170, smooth(B.crack, B.crack + 1.3, v)));
export const crackW = (v) => (v < B.crack ? 0 : 0.12 + 0.55 * smooth(B.crack, B.crack + 2.0, v) + 0.35 * smooth(B.tower, B.tower + 1.5, v) + 0.25 * smooth(29.0, 30.0, v));

// sky direction (az right of the avenue, el up; degrees) -> unit vector
const dirAE = (az, el, out = new THREE.Vector3()) => out.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));
// Phobos: where it is in the sky (an art path across Mars's face) and how big it is drawn (8x its true 22 km, at its true distance)
export const PHOBOS_X = 8;
const phobosAt = (v, m) => {
  const u = clamp((v - B.phobos) / (B.breakup - B.phobos));
  // (across the lower half of Mars's face, below the captions)
  const az = lerp(-12.5, 3.5, smooth(0, 1, u) * 0.8 + 0.2 * u), el = lerp(13.2, 11.6, u) + 0.5 * Math.sin(u * 3);
  const dist = Math.max(m.D - 9376, 1200);                          // km: it rides 9,376 km ahead of Mars
  const deg = PHOBOS_X * 2 * Math.atan(11 / dist) / DEG;            // drawn diameter
  return { az, el, deg, dist };
};

export function makeEvents(scene, sh) {
  const { glows, smoke, fire, streaks, city, GU, CU, H, camera } = sh;
  const R0 = rng(7711);
  // ---------------- glass from the windows (only fronts more than ~55 m down the street are in the picture) ----------------
  const GLASS = Array.from({ length: 760 }, () => {
    const side = R0() < 0.5 ? -1 : 1, z = -52 - R0() * 62;
    return { x: side * (FX + 0.2), z, y0: 6 + R0() * 70, t0: B.crack + 0.05 + Math.pow(R0(), 1.4) * 6.5, side, ph: R0(), vx: -side * (1.0 + R0() * 4.0), s: 0.3 + R0() * 0.35 };
  });
  // ---------------- chunks thrown out by the hits ----------------
  const NC = 260;
  const chunks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0x5a4a40, roughness: 0.95 }), NC);
  chunks.frustumCulled = false; chunks.castShadow = true;
  chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(chunks);
  const CH = [];
  HITS.forEach((h, hi) => {
    const R = rng(300 + hi);
    for (let k = 0; k < 52; k++) {
      const a = R() * 6.283, up = 0.35 + R() * 0.9;
      const sp = (5 + R() * 15) * Math.sqrt(h.big);
      CH.push({ h, hi, v: [Math.cos(a) * sp * Math.cos(up), sp * Math.sin(up) + 4, Math.sin(a) * sp * Math.cos(up)], s: (0.15 + R() * 0.7) * h.big, w: [R() * 9, R() * 9, R() * 9], hot: R() < 0.4 });
    }
  });
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // ---------------- Phobos, and the pieces it breaks into ----------------
  // 0:14.2-0:15.0 fractures glow across it; 0:15.0 it stretches along a line; 0:15.4 it splits in two, 0:15.9 into more, dust and
  // sparks between them; from 0:16.3 the pieces (pale grey, faceted, tumbling, different sizes) spread across the sky and grow as
  // they come nearer; one by one each leaves on its own slanted path, catches fire in the air and lands at its own spot.
  const phobos = makeRock(scene);
  phobos.mesh.visible = false;
  phobos.uniforms.uK.value = 1; phobos.uniforms.uPale.value = 1;
  const chunkGeo = (seed) => {
    const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
    const R = rng(seed), p = g.attributes.position, q = new THREE.Vector3();
    const bump = Array.from({ length: 5 }, () => ({ v: new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize(), k: 0.15 + R() * 0.3 }));
    const sq = [0.75 + R() * 0.5, 0.6 + R() * 0.4, 0.75 + R() * 0.5];
    const key = (x) => Math.round(x * 1000);
    const cache = new Map();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i);
      const k = `${key(q.x)},${key(q.y)},${key(q.z)}`;
      if (!cache.has(k)) { let r = 1; for (const b of bump) r -= b.k * Math.max(0, q.clone().normalize().dot(b.v) - 0.4); cache.set(k, r); }
      const r = cache.get(k);
      p.setXYZ(i, q.x * r * sq[0], q.y * r * sq[1], q.z * r * sq[2]);
    }
    g.computeVertexNormals();
    return g;
  };
  const CU2 = { uSun: { value: new THREE.Vector3(0, 0.2, 1) }, uTime: { value: 0 } };
  const chunkMat = () => new THREE.ShaderMaterial({
    uniforms: { ...CU2, uHot: { value: 0 }, uFront: { value: new THREE.Vector3(0, -1, 0) }, uCrack: { value: 0 } },
    vertexShader: /* glsl */ `varying vec3 vP; varying vec3 vObj; void main(){ vObj = position; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uSun; uniform float uTime; uniform float uHot; uniform vec3 uFront; uniform float uCrack; varying vec3 vP; varying vec3 vObj;
      float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        // flat facets (sharp sunlit faces), pale grey stone, a fresh pale face where it broke
        vec3 N = normalize(cross(dFdx(vP), dFdy(vP)));
        float m = n3(vObj * 4.0) * 0.6 + n3(vObj * 13.0) * 0.4;
        vec3 stone = mix(vec3(0.2, 0.2, 0.2), vec3(0.48, 0.47, 0.46), m);
        // the Sun from behind you lights the faces turned to you; faces turned away are in their own shade (sharp facets)
        vec3 V = normalize(cameraPosition - vP);
        float ndl = max(dot(N, normalize(uSun + vec3(0.35, 0.25, 0.0))), 0.0);
        float face = max(dot(N, V), 0.0);
        vec3 col = stone * (vec3(1.0, 0.94, 0.86) * (0.08 + 2.2 * ndl * ndl) + vec3(0.42, 0.2, 0.12) * 0.25) * (0.35 + 0.65 * face);
        // the fractures still glowing a moment after the break
        col += vec3(2.6, 1.3, 0.45) * uCrack * smoothstep(0.62, 0.8, n3(vObj * 6.0 + 3.0));
        // in the air: its front white-hot, the rest flushed orange
        float facing = dot(N, uFront);
        float heat = smoothstep(0.1, 0.8, facing + 0.3 * (n3(vObj * 8.0 + uTime) - 0.5)) * uHot;
        col = mix(col, mix(vec3(1.6, 0.45, 0.08), vec3(2.8, 1.8, 0.7), heat), heat * 0.9);
        col += stone * vec3(1.2, 0.5, 0.15) * uHot * 0.5;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // the pieces: where each sits in the broken moon (along its long axis s, across it c), its size, where it lands and when
  const PIECES = [];
  {
    const R = rng(4040);
    const far = [[-4200, -9000], [6500, -14000], [-11000, -6000], [2600, -26000], [-7000, -21000], [14000, -9000], [-16000, -15000], [9000, -31000], [-2500, -38000], [4800, -5200], [-6000, -4000], [11000, -18000], [-13000, -27000], [17000, -22000]];
    const farT = [17.4, 18.1, 19.9, 20.4, 22.3, 22.9, 24.6, 25.2, 27.0, 27.6, 29.6, 30.4, 31.2, 31.8];
    const HS = [0.92, 0.75, 0.12, 0.02, 0.5];                         // (each of the five from its own part of the moon: paths from right, left, middle)
    HITS.forEach((h, i) => PIECES.push({ s: HS[i], size: 1.1 + 0.3 * R(), land: new THREE.Vector3(h.x, 0, h.z), ground: true, t: h.t, F: 3.0, hit: i }));
    far.forEach(([x, z], i) => PIECES.push({ s: R(), size: 0.55 + 0.6 * R(), land: new THREE.Vector3(CAM0.x + x, SEA_Y, CAM0.z + z), ground: false, t: farT[i], F: Math.min(2.8 + 1.2 * R(), farT[i] - (B.breakup + 1.6)), hit: -1 }));
    PIECES.forEach((p, i) => {
      p.c = (R() - 0.5) * 0.7; p.w = [R() * 3 - 1.5, R() * 3 - 1.5, R() * 3 - 1.5]; p.seed = R(); p.i = i;
      p.mesh = new THREE.Mesh(chunkGeo(700 + i), chunkMat());
      p.mesh.frustumCulled = false; p.mesh.visible = false; p.mesh.renderOrder = -4;
      scene.add(p.mesh);
    });
  }
  const ART = 3000;
  // the broken moon's cloud: its centre drifts down Mars's face toward you, and grows; each piece's place in it
  const cloudAt = (v, m) => {
    const p = phobosAt(Math.min(v, B.breakup), m);
    const g = smooth(B.breakup + 1.3, 27, v);
    return { az: p.az - 2 * g, el: p.el + 2.5 * g, deg: p.deg * (1 + 1.6 * g) };
  };
  const placeIn = (p, v, m, out) => {
    const cl = cloudAt(v, m);
    const L = cl.deg;                                                 // the moon's length (degrees)
    // it splits in two (0:15.4), each half stays one chunk a moment, then breaks into its pieces (0:15.9), then they spread
    const half = p.s < 0.5 ? -1 : 1, within = p.s - (half > 0 ? 0.75 : 0.25);
    const s1 = smooth(B.breakup + 0.4, B.breakup + 1.0, v), s2 = smooth(B.breakup + 0.9, B.breakup + 1.6, v), s3 = smooth(B.breakup + 1.3, 25, v);
    const along = half * L * (0.24 + 0.32 * s1) + within * L * (0.3 + 1.1 * s2) + (p.s - 0.5) * 30 * s3;
    const across = p.c * L * (0.12 + 0.4 * s2) + p.c * 9 * s3;
    // the line it stretches along: slanting down to the right (toward the Earth's pull)
    const az = cl.az + along * 0.94 + across * 0.34, el = cl.el - along * 0.34 + across * 0.94;
    return dirAE(az, el, out);
  };
  // its size in the sky (degrees): its share of the moon, growing as the cloud comes nearer
  const pieceDeg = (p, v, m) => cloudAt(v, m).deg * 0.26 * p.size * (1 + 0.55 * (1 - smooth(B.breakup + 0.9, B.breakup + 1.6, v)));
  // a piece's place while it flies: its direction slides from its spot in the cloud to its landing, its distance falls from the
  // cloud's (drawn at 3 km) to the landing's; it keeps growing until it is in the air, then it is its fire
  const flyAt = (p, v, m, out) => {
    const u = clamp((v - (p.t - p.F)) / p.F);
    const d0 = placeIn(p, p.t - p.F, m, new THREE.Vector3());
    const L = p.land, gy = !p.ground ? L.y : (L.z < QUAY ? sh.bedAt(L.x, L.z) : groundY(L.z));
    const toL = new THREE.Vector3(L.x - camera.position.x, gy - camera.position.y, L.z - camera.position.z);
    const dL = toL.length(); toL.normalize();
    const w = Math.pow(u, 1.9);
    const dir = d0.clone().lerp(toL, w).normalize();
    const dist = Math.exp(lerp(Math.log(ART), Math.log(dL), Math.pow(u, 1.5)));
    return { pos: out.copy(dir).multiplyScalar(dist).add(camera.position), u, dist };
  };

  // palms, shop fronts: lit by the hits near them, then by the glowing air at the end (the far ones first)
  const TF = TREES.map((t, i) => ({ i, tIgn: 39.3 + clamp((t.z - (-110)) / 120) * 2.2 + 0.4 * R0(), seed: R0() }));
  // (the palms right in front of you only scorch: a burning crown 20 m away would fill the middle of the picture)
  HITS.forEach((h) => TREES.forEach((t, i) => { const d = Math.hypot(t.x - h.x, t.z - h.z); if (d < 10 * h.big && CAM0.z - t.z > 34) TF[i].tIgn = Math.min(TF[i].tIgn, h.t + 0.4 + 0.05 * d); }));
  const SHOPS = [];
  for (const side of [-1, 1]) for (let z = 20; z > -100; z -= 8 + R0() * 7) SHOPS.push({ x: side * (FX - 0.15), z, tIgn: 39.8 + clamp((z + 100) / 120) * 2.0 + 0.5 * R0(), seed: R0(), w: 2 + R0() * 2.5 });
  const EMBERS = Array.from({ length: 220 }, () => ({ x: (R0() - 0.5) * 44, z: CAM0.z - 4 - R0() * 90, ph: R0() * 10, sp: 0.6 + R0() * 1.6, dr: (R0() - 0.5) * 2 }));
  // the tops the ceiling reaches: the towers and the fronts you see at the end (for the dust bursting out where it touches)
  const TALL = BLD.filter((b) => b.y + b.h > 14 && Math.abs(b.x) < 80 && b.z < 20 && b.z > -140).map((b) => ({ x: b.x, z: b.z, top: b.y + b.h, w: b.w, d: b.d, seed: R0() }));
  const rd = new THREE.Vector3(), tmp = new THREE.Vector3();
  let ceil = null;            // the ceiling this frame (metres): Mars's lowest point { x, y, z } and radius R

  const ceilAt = (x, z) => { if (!ceil) return 1e9; const dx = x - ceil.x, dz = z - ceil.z; return ceil.y + (dx * dx + dz * dz) / (2 * ceil.R); };
  return {
    ceilAt,
    // anything at (x, z) the hits have taken by v
    gone(x, z, v) {
      for (const h of HITS) if (v > h.t + 0.05 && Math.hypot(x - h.x, z - h.z) < 22 * h.big) return true;
      return false;
    },
    frame(s) {
      const v = s.v, L = s.L, hz = s.hz, m = s.m;
      // ---- the shaking ----
      let shake = 0;
      if (v > B.crack) shake = 0.25 + 0.75 * Math.exp(-(v - B.crack) / 1.2);
      if (v > B.tower) shake += 0.35 * Math.exp(-((v - B.tower - 1.5) ** 2) / 0.8);
      let kick = 0;
      for (const h of HITS) { const t = v - h.t; if (t > 0) { const k = Math.exp(-t / 0.35) * (1.4 - 0.25 * Math.log(Math.hypot(h.x - CAM0.x, h.z - CAM0.z) / 20)); shake += 0.6 * k; kick = Math.max(kick, k); } }
      shake += 0.3 * smooth(38, V_SLOW, v);
      hz.shake = Math.min(1.4, shake) * (v > V_SLOW ? 0.35 : 1); hz.camShake = 0.45 * hz.shake; hz.kick = kick;
      // ---- the crack ----
      GU.uCrackTip.value = crackTip(v); GU.uCrackW.value = crackW(v);
      hz.crackX = crackXAt(CAM0.z - 8);
      // ---- the windows crack and fall out; the tower's top goes ----
      CU.uCrack.value = 0.95 * smooth(B.crack, B.crack + 4, v);
      CU.uFall.value = smooth(B.tower, B.tower + 3.2, v) + smooth(B.tower2, B.tower2 + 3.0, v);
      // ---- the ceiling: Mars's lowest point, once it is within 60 km of the ground ----
      ceil = m.P[1] - 3389.5 < 60 ? { x: m.P[0] * 1000, y: (m.P[1] - 3389.5) * 1000, z: m.P[2] * 1000, R: 3389500 } : null;
      CU.uCeil.value.set(ceil ? ceil.x : 0, ceil ? ceil.y : 1e9, ceil ? ceil.z : 0, 3389500);
      s.ceil = ceil;
      // palms and lamp posts sway with the ground; under the ceiling they are pressed down
      TREES.forEach((t, i) => {
        const sw = 0.06 * hz.shake * Math.sin(s.av * 8 + t.seed * 20);
        city.treeBend[2 * i] = sw; city.treeBend[2 * i + 1] = sw * 0.5;
        if (ceil) { const hc = ceilAt(t.x, t.z) - groundY(t.z); const top = (t.H || 8) + 1.5; if (hc < top) { city.treeMove[2 * i] = Math.min(top - hc, top); city.treeBend[2 * i] += 0.6 * clamp((top - hc) / top); } }
      });
      LAMPS.forEach((l, k) => {
        const sw = 0.05 * hz.shake * Math.sin(s.av * 8.5 + k * 1.7);
        let bx = sw, bz = 0.5 * sw;
        if (l.x < 0 && l.z < CAM0.z - 30 && l.z > -112) bx = 0.4 * smooth(B.crack + 0.5 + ((k * 0.37) % 1), B.crack + 1.8 + ((k * 0.37) % 1), v) + sw;
        if (ceil) { const hc = ceilAt(l.x, l.z) - groundY(l.z); if (hc < 10) bz += 1.5 * clamp((10 - hc) / 8); }
        city.lampBend[2 * k] = bx; city.lampBend[2 * k + 1] = bz;
      });
      // ---- the heat of the glowing air ----
      H.uSunW.value.set(0, 0.6, -0.8).normalize();
      const heat = 300 + 600 * smooth(39.5, V_SLOW + 1.5, v);
      H.uTK.value = heat; H.uAmbK.value = 300 + 200 * smooth(40, T_END, v); H.uTKP.value = heat; H.uAmbKP.value = H.uAmbK.value; H.uGlowGain.value = 2.0;
      for (const t of TF) city.treeBurn[t.i] = Math.max(city.treeBurn[t.i], 0.95 * smooth(t.tIgn + 1.0, t.tIgn + 4.0, v));
      // ---- the sky ----
      const u = sh.sky.uniforms;
      u.uFlash.value = 0;
      u.uGlow.value = smooth(38.5, 41.0, v) * (1 + 0.6 * smooth(V_SLOW, T_END, v));
      u.uSmoke.value = 0.15 * smooth(21, 28, v) * (1 - smooth(33, 37, v));
      // ---- the light the hits throw ----
      let fl = 0;
      for (const h of HITS) {
        const t = v - h.t;
        if (t < -0.02 || t > 3) continue;
        const d = Math.hypot(h.x - CAM0.x, h.z - CAM0.z);
        const k = (t < 0 ? 0 : Math.exp(-t / 0.18) + 0.25 * Math.exp(-t / 1.2)) * clamp(60 / d, 0.3, 2.2) * h.big;
        if (k > fl) { fl = k; rd.set(h.x - CAM0.x, 6, h.z - CAM0.z).normalize(); }
      }
      if (fl > 0.01) { L.hitFlash = fl; L.hitDir = rd.clone(); }
      // the glowing air's light, from above and ahead
      L.fireI = 2.2 * smooth(38.5, 41.5, v) + 1.4 * smooth(V_SLOW, T_END, v);
    },
    late(s) {
      const v = s.v, av = s.av, m = s.m;
      // ---------------- glass ----------------
      for (const g of GLASS) {
        const t = v - g.t0;
        if (t < 0 || t > 4) continue;
        const y = g.y0 - 4.9 * t * t;
        const z = g.z, gy = groundY(z);
        if (y < gy) continue;
        const tw = 0.5 + 0.5 * Math.sin(v * 31 + g.ph * 60);
        glows.add(g.x + g.vx * t, y, z, g.s * (0.6 + 0.6 * tw), 2.2 * tw + 0.3, 2.3 * tw + 0.35, 2.5 * tw + 0.45);
      }
      // ---------------- the tower's top: dust where it lands ----------------
      {
        const a = v - (B.tower + 2.0);
        if (a > -0.2 && a < 7) for (let k = 0; k < 26; k++) {
          const r = rng(900 + k), uu = clamp(a / 3.0), y0 = 6 + 34 * r() * uu, rad = 6 + 8 * r() * (0.4 + uu);
          smoke.puff(HERO.x + 4 + (r() - 0.5) * 30 * (0.4 + uu), groundY(-108) + y0, -108 + (r() - 0.5) * 18, rad, 0.5 * smooth(-0.2, 0.6, a) * (1 - smooth(2.5, 6.0, a)), 0.62 + 0.2 * r(), 0, r());
        }
      }
      // ---------------- the second tower (0:34): dust where its top lands in the street ----------------
      {
        const a2 = v - (B.tower2 + 1.8);
        const t2 = BLD.find((b) => b.second);
        if (t2 && a2 > -0.2 && a2 < 7) for (let k = 0; k < 24; k++) {
          const r = rng(2900 + k), uu = clamp(a2 / 3.0), y0 = 4 + 26 * r() * uu, rad = 5 + 7 * r() * (0.4 + uu);
          smoke.puff(t2.x - 14 - r() * 24, groundY(t2.z) + y0, t2.z + (r() - 0.5) * 30, rad, 0.5 * smooth(-0.2, 0.5, a2) * (1 - smooth(2.5, 6.0, a2)), 0.62 + 0.2 * r(), 0, r());
        }
      }
      // ---------------- dust jets out of the crack ----------------
      if (v > B.crack && v < B.crack + 8) {
        const tip = crackTip(v), W = crackW(v);
        for (let k = 0; k < 22; k++) {
          const z = CAM0.z - 4 - k * 3.4 - 1.4 * ((k * 0.61) % 1);
          if (z < tip + 2) continue;
          const T = 1.9, age = ((v + k * 0.37) % T), uu = age / T;
          const k2 = smooth(B.crack, B.crack + 0.4, v) * (1 - smooth(B.crack + 2.0, B.crack + 4.5, v)) + 0.5 * Math.exp(-((v - B.tower - 0.3) ** 2) / 0.6);
          smoke.puff(crackXAt(z) + 0.4 * Math.sin(k * 3 + v * 3), groundY(z) + 0.2 + 3.0 * uu, z, 0.4 + 0.9 * uu + 0.3 * W, 0.4 * (1 - uu) * k2, 0.62, 0, (k * 0.137 + 0.3) % 1);
        }
      }
      // ---------------- Phobos ----------------
      const ph = phobosAt(Math.min(v, B.breakup), m);
      const whole = v > B.phobos - 0.3 && v < B.breakup + 0.42;
      phobos.mesh.visible = whole;
      const crackK = smooth(B.breakup - 0.8, B.breakup + 0.2, v);
      if (whole) {
        dirAE(ph.az, ph.el, rd);
        const rr = ART * Math.tan(ph.deg * 0.5 * DEG);
        // it stretches along the line it will break on
        const st = 1 + 0.45 * smooth(B.breakup, B.breakup + 0.42, v);
        phobos.mesh.position.copy(rd).multiplyScalar(ART).add(camera.position);
        phobos.mesh.scale.set(rr * 1.25 * st, rr * 0.82 / Math.sqrt(st), rr);
        phobos.mesh.rotation.set(0.3, 0.2, -0.35);
        phobos.mesh.updateMatrixWorld();
        const pu = phobos.uniforms;
        pu.uSun.value.copy(GU.uSun.value); pu.uSunC.value.setRGB(1.0, 0.9, 0.78); pu.uSky.value.setRGB(0.9, 0.45, 0.25);
        pu.uHot.value = 0; pu.uTime.value = v; pu.uCrack.value = crackK;
        pu.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      }
      // the pieces
      const brk = v > B.breakup + 0.38;
      CU2.uSun.value.copy(GU.uSun.value); CU2.uTime.value = v;
      for (const p of PIECES) {
        const msh = p.mesh;
        if (!brk || v > p.t) { msh.visible = false; continue; }
        msh.visible = true;
        const flying = v > p.t - p.F;
        let pos, dist, u = 0;
        if (!flying) { placeIn(p, v, m, rd); dist = ART; pos = tmp.copy(rd).multiplyScalar(ART).add(camera.position); }
        else { const f = flyAt(p, v, m, tmp); pos = f.pos; dist = f.dist; u = f.u; }
        // its size: its share of the moon, growing as it comes; on the way down it grows on until the air takes it (then the fire
        // is what you see), and it is never drawn smaller than a few pixels
        const deg = pieceDeg(p, flying ? p.t - p.F : v, m) * (1 + 2.2 * smooth(0, 0.6, u)) * (1 - 0.7 * smooth(0.7, 0.97, u));
        const sz = Math.max(dist * Math.tan(deg * 0.5 * DEG), dist * 0.0022 * p.size);
        msh.position.copy(pos);
        msh.scale.setScalar(sz);
        msh.rotation.set(p.w[0] * v * 0.6, p.w[1] * v * 0.6, p.w[2] * v * 0.6);
        msh.updateMatrixWorld();
        const mu = msh.material.uniforms;
        mu.uCrack.value = 1 - smooth(B.breakup + 0.4, B.breakup + 2.2, v);
        const fire2 = smooth(0.35, 0.7, u);
        mu.uHot.value = fire2;
        if (flying) {
          // its fire: the trail runs back along its own path
          const back = flyAt(p, Math.max(p.t - p.F, v - 0.12), m, new THREE.Vector3()).pos;
          mu.uFront.value.copy(pos).sub(back).normalize();
          const pts = [];
          for (let k = 0; k < 9; k++) { const vv = v - k * 0.05 * p.F; if (vv < p.t - p.F) break; pts.push(flyAt(p, vv, m, new THREE.Vector3()).pos); }
          const w = clamp(9000 * (p.hit >= 0 ? HITS[p.hit].big : 0.8) / Math.max(dist, 1), 4, 42) * (0.25 + 0.75 * fire2);
          for (let k = 0; k + 1 < pts.length; k++) {
            const a1 = 1 - k / pts.length;
            streaks.add(pts[k + 1], pts[k], w * a1 * 0.7, w * a1, 3.2 * fire2 + 0.3, 1.8 * fire2 + 0.25, 0.8 * fire2 + 0.2, 4, p.seed + k * 0.07, w);
          }
          glows.add(pos.x, pos.y, pos.z, Math.max(sz * 3, dist * 0.004) * (0.3 + fire2), 3.2 * fire2, 2.2 * fire2, 1.1 * fire2);
        }
      }
      // dust and sparks between the pieces as it comes apart
      if (v > B.breakup - 0.1 && v < B.breakup + 3.5) {
        const k = smooth(B.breakup - 0.1, B.breakup + 0.4, v) * (1 - smooth(B.breakup + 1.5, B.breakup + 3.5, v));
        for (let j = 0; j < 40; j++) {
          const r = rng(6000 + j);
          const q = { s: r(), c: (r() - 0.5) * 0.9 };
          placeIn(q, v, m, rd);
          const d2 = ART * (0.98 + 0.04 * r());
          const P = tmp.copy(rd).multiplyScalar(d2).add(camera.position);
          const tw = 0.5 + 0.5 * Math.sin(v * 23 + j * 7);
          if (j < 30) glows.add(P.x + (r() - 0.5) * 60, P.y + (r() - 0.5) * 60, P.z, 5 + 8 * r(), 3.0 * k * tw, 1.7 * k * tw, 0.6 * k * tw);
          else smoke.puff(P.x, P.y, P.z, 14 + 18 * r() * smooth(B.breakup, B.breakup + 2, v), 0.28 * k, 0.3, 0.1, r());
        }
      }
      // where the far ones land near the horizon: a flash and a plume
      for (const p of PIECES) {
        if (p.hit >= 0 || !p.land) continue;
        const tt = v - p.t;
        if (tt < 0 || tt > 3) continue;
        const k = Math.exp(-tt / 0.3);
        glows.add(p.land.x, p.land.y + 60, p.land.z, 400 + 300 * tt, 3 * k, 2.2 * k, 1.3 * k);
        for (let j = 0; j < 3; j++) smoke.puff(p.land.x + (j - 1) * 60, p.land.y + 60 + 140 * tt * (0.6 + 0.2 * j), p.land.z, 80 + 60 * tt, 0.4 * smooth(0, 0.3, tt) * (1 - tt / 3), 0.85, 0.15 * k, (p.seed + j * 0.3) % 1);
      }
      // ---------------- the five hits you see ----------------
      HITS.forEach((h, hi) => {
        const tt = v - h.t;
        if (tt < 0) return;
        const gyy = h.z < QUAY ? sh.bedAt(h.x, h.z) : groundY(h.z);
        const kf = Math.exp(-tt / 0.15);
        glows.add(h.x, gyy + 4, h.z, 30 * h.big * (0.6 + tt), 4 * kf, 3.6 * kf, 3.0 * kf);
        const fb = smooth(0, 0.08, tt) * (1 - smooth(0.6, 1.6, tt));
        const rB = (2.5 + 9 * Math.sqrt(Math.min(tt, 1.6))) * h.big * clamp(Math.hypot(h.x - CAM0.x, h.z - CAM0.z) / 60, 0.5, 1);   // (the near ones smaller: a 25 m fireball 25 m away fills the picture)
        for (let k = 0; k < 12; k++) {
          const r = rng(40 + hi * 13 + k), a = r() * 6.283, el2 = r() * 1.4, rr = rB * (0.3 + 0.6 * r());
          fire.add(h.x + Math.cos(a) * Math.cos(el2) * rr, gyy + rB * 0.6 + Math.sin(el2) * rr * 0.8 + 3 * tt * h.big, h.z + Math.sin(a) * Math.cos(el2) * rr, rB * 0.8, rB * 0.9, fb, (hi * 0.17 + k * 0.11) % 1);
        }
        glows.add(h.x, gyy + rB * 0.7, h.z, rB * 2.2, 2.6 * fb, 1.3 * fb, 0.35 * fb);
        for (let k = 0; k < 16; k++) {
          const r = rng(700 + hi * 31 + k), T = 6.0, age = Math.min(tt, T) * (0.3 + 0.7 * r());
          const y = gyy + 2 + (5 + 26 * r()) * h.big * smooth(0, 3, age), sp = (3 + 12 * r()) * h.big * smooth(0, 2, age);
          const a = r() * 6.283;
          smoke.puff(h.x + Math.cos(a) * sp, y, h.z + Math.sin(a) * sp * 0.6, (2.0 + 4.5 * r()) * h.big * (0.5 + 0.5 * smooth(0, 2, age)), 0.55 * smooth(0, 0.2, tt) * (1 - smooth(2.0, 4.5, tt)), 0.35 + 0.3 * r(), 0.5 * Math.exp(-tt / 0.6), r());
        }
        const lk = smooth(12, 4, tt);
        glows.add(h.x, gyy + 0.6, h.z, 3.5 * h.big, 3.0 * lk, 1.0 * lk, 0.2 * lk);
        fire.add(h.x, gyy + 0.2, h.z, 3.0 * h.big, (2.2 + 0.6 * Math.sin(av * 7 + hi)) * h.big, smooth(0.5, 1.5, tt) * lk, hi * 0.21);
        if (tt < 1.4) for (let k = 0; k < 30; k++) {
          const r = rng(1000 + hi * 50 + k), a = r() * 6.283, sp = (6 + r() * 18) * h.big, life = 0.6 + r() * 0.8;
          if (tt > life) continue;
          const x = h.x + Math.cos(a) * sp * tt, y = gyy + 0.5 + (6 + r() * 14) * tt - 4.9 * tt * tt, z = h.z + Math.sin(a) * sp * tt;
          if (y < gyy) continue;
          glows.add(x, y, z, 0.25, 3.4 * (1 - tt / life), 1.6 * (1 - tt / life), 0.5 * (1 - tt / life));
        }
      });
      CH.forEach((c, i) => {
        const t = v - c.h.t;
        if (t < 0 || t > 4.5) { chunks.setMatrixAt(i, zero); return; }
        const gyy = c.h.z < QUAY ? sh.bedAt(c.h.x, c.h.z) : groundY(c.h.z);
        const x = c.h.x + c.v[0] * t, z = c.h.z + c.v[2] * t;
        let y = gyy + 0.5 + c.v[1] * t - 4.9 * t * t;
        const g2 = z < QUAY ? sh.bedAt(x, z) : groundY(z);
        if (y < g2 + c.s * 0.3) y = g2 + c.s * 0.3;
        if (Math.hypot(x - CAM0.x, z - CAM0.z) < 3) { chunks.setMatrixAt(i, zero); return; }
        e4.set(c.w[0] * t, c.w[1] * t, c.w[2] * t);
        m4.compose(p4.set(x, y, z), q4.setFromEuler(e4), s4.setScalar(c.s));
        chunks.setMatrixAt(i, m4);
        if (c.hot && t < 3) { const k = 1 - t / 3; glows.add(x, y, z, c.s * 1.6, 3 * k, 1.2 * k, 0.3 * k); }
      });
      chunks.instanceMatrix.needsUpdate = true;
      // ---------------- the heat: palms, shop fronts, embers ----------------
      for (const t of TF) {
        const tr = TREES[t.i];
        const smk = smooth(t.tIgn - 1.0, t.tIgn, v), f = smooth(t.tIgn, t.tIgn + 0.6, v);
        const cy = tr.topY - 0.6;
        if (smk > 0 && f < 0.5) for (let k = 0; k < 3; k++) {
          const T = 3.0, age = ((av + k * T / 3 + t.seed * T) % T + T) % T;
          smoke.puff(tr.topX + 0.4 * age, cy + 1 + 2.5 * age, tr.topZ, 0.5 + 0.8 * age, 0.45 * smk * (1 - age / T), 0.6, 0, (t.seed + k * 0.23) % 1);
        }
        if (f <= 0) continue;
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + t.seed * 6, rr2 = tr.r * (k % 2 ? 0.75 : 0.35);
          const nearK = 0.55 + 0.45 * smooth(25, 70, CAM0.z - tr.z);
          fire.add(tr.topX + Math.cos(a) * rr2, cy - (k % 2) * 0.5, tr.topZ + Math.sin(a) * rr2, tr.r * 1.3 * nearK, (3.2 + 2.4 * f) * nearK * (0.8 + 0.3 * Math.sin(av * 3 + k + t.seed * 9)), f, t.seed + k * 0.11);
        }
        glows.add(tr.topX, cy + 1.5, tr.topZ, 5 + 4 * f, 2.8 * f, 1.0 * f, 0.2 * f);
      }
      for (const b of SHOPS) {
        const f = smooth(b.tIgn, b.tIgn + 1.0, v);
        if (f <= 0) continue;
        const gy = groundY(b.z);
        fire.add(b.x, gy + 0.3, b.z, b.w, (2.6 + 1.5 * f) * (0.85 + 0.25 * Math.sin(av * 3 + b.seed * 10)), f, b.seed);
        glows.add(b.x - Math.sign(b.x) * 1.0, gy + 2, b.z, 5, 2.4 * f, 0.8 * f, 0.15 * f);
      }
      {
        const k = smooth(40, 41.5, v);
        if (k > 0.01) for (const em of EMBERS) {
          const T = 4.5, age = ((av * em.sp + em.ph) % T + T) % T, tw = 0.5 + 0.5 * Math.sin(av * 9 + em.ph * 5);
          glows.add(em.x + em.dr * age + Math.sin(age * 2 + em.ph), groundY(em.z) + 1 + 3.2 * age, em.z, 0.1, 3.0 * k * tw, 1.0 * k * tw, 0.2 * k * tw);
        }
      }
      // ---------------- the ceiling touching: dust and debris bursting out where it meets the towers' roofs ----------------
      if (ceil) for (const b of TALL) {
        const hc = ceilAt(b.x, b.z);
        const over = b.top - hc;
        if (over < -2) continue;
        const k = clamp(over / 25);
        for (let j = 0; j < 6; j++) {
          const r = rng(5000 + Math.round(b.seed * 1000) + j), a = r() * 6.283, spread = (b.w * 0.5 + 4 + 14 * k * r());
          smoke.puff(b.x + Math.cos(a) * spread, Math.min(hc - 2, b.top) - 1 - 3 * r(), b.z + Math.sin(a) * spread * 0.7, 2 + 4 * k * r(), 0.4 * smooth(-2, 4, over), 0.3 + 0.15 * r(), 0.35, r());
        }
        glows.add(b.x, hc - 2, b.z, b.w * 1.4, 1.6 * smooth(-2, 6, over), 0.7 * smooth(-2, 6, over), 0.25 * smooth(-2, 6, over));
        // the crush line on the walls you see (the street face and the face toward you): white-hot where the floors are being
        // pressed flat, with dark dust squirting out of it
        if (over > -1) {
          const kk = smooth(-1, 2.5, over), sx = Math.sign(b.x) || 1;
          for (let j = 0; j < 7; j++) {
            const r = rng(9000 + Math.round(b.seed * 1000) + j), u = (j + 0.5) / 7 - 0.5, fl = 0.7 + 0.3 * Math.sin(av * 23 + j * 2.1);
            const onStreet = j < 4;
            const px = onStreet ? b.x - sx * (b.w / 2 + 0.6) : b.x + u * b.w, pz = onStreet ? b.z + u * 1.7 * b.d : b.z + b.d / 2 + 0.6;
            glows.add(px, hc - 0.8 - 0.6 * r(), pz, 2.2 + 1.5 * r(), 3.2 * kk * fl, 1.7 * kk * fl, 0.6 * kk * fl);
            smoke.puff(px - (onStreet ? sx * (2 + 5 * r()) : 0), hc - 1.5 - 2 * r(), pz + (onStreet ? 0 : 2 + 5 * r()), 1.5 + 3 * r() * kk, 0.5 * kk, 0.18 + 0.1 * r(), 0.5, r());
          }
        }
        // glass and pieces of the crushed floors raining down its faces (falling further the deeper it is crushed)
        if (over > 0) for (let j = 0; j < 26; j++) {
          const r = rng(7000 + Math.round(b.seed * 1000) + j), side = r() < 0.5 ? -1 : 1, along = (r() - 0.5);
          const fall = (4 + 18 * r()) * clamp(over / 30) , px = b.x + (r() < 0.5 ? side * b.w * 0.5 : along * b.w), pz = b.z + (r() < 0.5 ? along * b.d : side * b.d * 0.5);
          const tw = 0.5 + 0.5 * Math.sin(av * 30 + j);
          glows.add(px + side * fall * 0.15, hc - 3 - fall, pz, 0.5 + 0.6 * r(), 1.8 * tw + 0.4, 1.5 * tw + 0.35, 1.2 * tw + 0.3);
        }
      }
    },
  };
}
