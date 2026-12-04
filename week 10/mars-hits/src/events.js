// What Mars does to the street, beat by beat (timeline.js B / HITS), and the light it all throws:
//   - the bay runs out toward Mars (uLevel), the far sea tilts up toward it (uTilt: Mars's sideways pull / g, from physics)
//   - 0:06 the ground jolts: a crack bursts across the plaza beside you and races down the avenue (ground.js draws it),
//     glass rains from the fronts and towers on both sides (glints falling from the windows), lamp posts sway
//   - 0:12 the waterfront tower's top snaps and goes over into the square (city.js uFall), dust rolls up the avenue; the crack widens
//   - 0:14.2 on, the pieces of Phobos: streaks that fan out from under Mars (they all come along its path, so they share one
//     radiant low in the sky straight down the avenue), most landing far off (flashes and plumes on the horizon), five landing
//     where you can see, each nearer (HITS): a white flash, a fireball, a column of dust, chunks thrown out, sparks, fires
//   - 0:30.5 the touch: a flash along the whole horizon, the hot zone on Mars's lower face, the band of fire rising over the sea
//   - the heat: palms smoke then burn, shop fronts and awnings catch, the paint and glass go (heat.js), embers fly
//   - 0:38.5 on, the wall of fire itself crosses the bare seabed, the quay, and comes up the avenue at you (a fire curtain)
import * as THREE from 'three';
import { CAM0, YOU, TREES, LAMPS, FX, QUAY, SEA_Y, HERO, groundY } from './layout.js';
import { B, HITS, V_HIT, T_END, frontKm, U_PATH } from './timeline.js';
import { crackXAt } from './ground.js';
import { smooth, clamp, lerp, rng } from './util.js';

const NOISE = /* glsl */ `
  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
`;
// the crack: where its tip is (world z) and how wide it is (half-width, m)
export const crackTip = (v) => (v < B.crack ? 1e5 : lerp(CAM0.z - 2, -170, smooth(B.crack, B.crack + 1.3, v)));
export const crackW = (v) => (v < B.crack ? 0 : 0.15 + 0.9 * smooth(B.crack, B.crack + 2.0, v) + 0.7 * smooth(B.tower, B.tower + 1.5, v) + 0.4 * smooth(27.0, 28.0, v));
// the radiant: the pieces come in along Mars's path, steepened by Earth's pull to ~20 degrees at the ground
const RAD = new THREE.Vector3(0, Math.sin(20 * Math.PI / 180), -Math.cos(20 * Math.PI / 180));

export function makeEvents(scene, sh) {
  const { glows, smoke, fire, streaks, city, GU, CU, H, camera } = sh;
  const R0 = rng(7711);
  // ---------------- glass from the windows ----------------
  // (only the fronts more than ~55 m down the street are in the picture, so that is where it falls)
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
  // ---------------- the far shower: pieces landing out of sight, or on the horizon ----------------
  const FAR = [];
  {
    const R = rng(515);
    for (let i = 0; i < 260; i++) {
      const t = B.phobos + Math.pow(R(), 0.8) * (V_HIT - B.phobos + 1.5);
      const az = (R() - 0.5) * 2.6, dist = 1500 + Math.pow(R(), 1.5) * 60000;
      FAR.push({ t, x: CAM0.x + Math.sin(az) * dist, z: CAM0.z - Math.cos(az) * dist, Tf: 1.0 + R() * 0.8, w: 0.6 + R() * 1.2, seed: R(), dist });
    }
  }
  // ---------------- the wall of fire (a curtain across the bay, then the street) ----------------
  const WU = { uT: { value: 0 }, uD: { value: 3000 }, uK: { value: 1 } };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: WU, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform float uD; uniform float uK; varying vec2 vUv; varying vec3 vW;
      ${NOISE}
      vec3 ramp(float T) {
        vec3 c = mix(vec3(0.05, 0.02, 0.015), vec3(0.7, 0.1, 0.01), smoothstep(0.08, 0.34, T));
        c = mix(c, vec3(2.4, 0.7, 0.08), smoothstep(0.3, 0.58, T));
        c = mix(c, vec3(3.6, 2.3, 0.7), smoothstep(0.54, 0.8, T));
        return mix(c, vec3(4.4, 4.2, 3.8), smoothstep(0.78, 1.08, T));
      }
      void main(){
        float t = vUv.y;
        float s0 = 0.02 * (300.0 / clamp(uD, 30.0, 6000.0));
        vec3 P = vec3(vW.x * s0, (vW.y * s0 - uT * 1.4), uT * 0.5);
        float n = fbm(P + 11.0) * 0.65 + fbm(P * 2.7 + 3.0) * 0.35;
        // white-hot at its foot, yellow and orange above, a ragged top licking up
        // tongues of flame: bright crests, dark red troughs between them, rising
        float tong = fbm(vec3(vW.x * s0 * 2.2, vW.y * s0 * 0.7 - uT * 2.4, uT * 0.4 + 5.0));
        float T = 0.9 - 0.6 * t + 0.75 * (n - 0.5) + 0.35 * (tong - 0.5);
        float top = 0.9 + 0.12 * (n - 0.5);
        float a = smoothstep(top, top - 0.1, t) * uK;
        vec3 c = ramp(clamp(T, 0.0, 0.9)) * (0.25 + 0.11 * smoothstep(60.0, 600.0, uD));
        // black smoke rolling off its top
        c = mix(c, vec3(0.05, 0.03, 0.025), smoothstep(0.62, 0.9, t + 0.3 * (n - 0.5)) * 0.85);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  wall.frustumCulled = false; wall.visible = false; wall.renderOrder = 6;
  scene.add(wall);

  // palms, shop fronts: when the heat sets them alight (the far ones, nearer the fire, first)
  const TF = TREES.map((t, i) => ({ i, tIgn: B.heat + 1.0 + clamp((t.z - (-110)) / 120) * 5.5 + 0.8 * R0(), seed: R0() }));
  // and the palms the hits set alight
  HITS.forEach((h) => TREES.forEach((t, i) => { const d = Math.hypot(t.x - h.x, t.z - h.z); if (d < 10 * h.big) TF[i].tIgn = Math.min(TF[i].tIgn, h.t + 0.4 + 0.05 * d); }));
  const SHOPS = [];
  for (const side of [-1, 1]) for (let z = 20; z > -100; z -= 8 + R0() * 7) SHOPS.push({ x: side * (FX - 0.15), z, tIgn: B.heat + 1.6 + clamp((z + 100) / 120) * 6 + R0(), seed: R0(), w: 2 + R0() * 2.5 });
  const EMBERS = Array.from({ length: 260 }, () => ({ x: (R0() - 0.5) * 44, z: CAM0.z - 4 - R0() * 90, ph: R0() * 10, sp: 0.6 + R0() * 1.6, dr: (R0() - 0.5) * 2 }));
  const rd = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3(), P2 = new THREE.Vector3(), tC = new THREE.Color();

  // where a falling piece is: d metres back along its path from where it lands
  const along = (x, z, y, d, out) => out.set(x + RAD.x * d, y + RAD.y * d, z - RAD.z * -d);
  const fall = (Tf, t) => 9000 * Math.pow(1 - clamp(t / Tf), 2.2);    // distance left to go (m), slowing at the end

  return {
    // anything at (x, z) the hits or the wall have taken by v
    gone(x, z, v) {
      for (const h of HITS) if (v > h.t + 0.05 && Math.hypot(x - h.x, z - h.z) < 22 * h.big) return true;
      if (v > B.wall - 1.5 && CAM0.z - z > frontKm(v) * 1000) return true;
      return false;
    },
    frame(s) {
      const v = s.v, L = s.L, hz = s.hz, m = s.m;
      // ---- the shaking: the jolt at 0:06, a steady tremor after, a kick at every hit, the touch ----
      let shake = 0;
      if (v > B.crack) shake = 0.25 + 0.75 * Math.exp(-(v - B.crack) / 1.2);
      if (v > B.tower) shake += 0.35 * Math.exp(-((v - B.tower - 1.5) ** 2) / 0.8);
      let kick = 0;
      for (const h of HITS) { const t = v - h.t; if (t > 0) { const k = Math.exp(-t / 0.35) * (1.4 - 0.25 * Math.log(Math.hypot(h.x - CAM0.x, h.z - CAM0.z) / 20)); shake += 0.6 * k; kick = Math.max(kick, k); } }
      if (v > V_HIT) shake += 0.6 * Math.exp(-(v - V_HIT) / 0.8) + 0.25 * smooth(B.wall, T_END, v);
      hz.shake = Math.min(1.4, shake); hz.camShake = 0.45 * hz.shake; hz.kick = kick;
      // ---- the crack ----
      GU.uCrackTip.value = crackTip(v); GU.uCrackW.value = crackW(v);
      hz.crackX = crackXAt(CAM0.z - 8);
      // ---- the windows crack and fall out; the tower's top goes ----
      CU.uCrack.value = 0.95 * smooth(B.crack, B.crack + 4, v) + 0.05 * smooth(B.heat, B.heat + 5, v);
      CU.uFall.value = smooth(B.tower, B.tower + 3.2, v);
      // palms and lamps sway with the ground; at the end the blast ahead of the fire bends them toward you
      const blast = smooth(T_END - 2.5, T_END, v);
      TREES.forEach((t, i) => {
        const sw = 0.06 * hz.shake * Math.sin(v * 8 + t.seed * 20);
        city.treeBend[2 * i] = sw; city.treeBend[2 * i + 1] = sw * 0.5 + 0.9 * blast * smooth(-120, -20, t.z - (CAM0.z - frontKm(v) * 1000) * 0);
      });
      LAMPS.forEach((l, k) => {
        const sw = 0.05 * hz.shake * Math.sin(v * 8.5 + k * 1.7);
        let bx = sw;
        // the lamps beside the crack lean into it
        if (l.x < 0 && l.z < CAM0.z - 30 && l.z > -112) bx = 0.5 * smooth(B.crack + 0.5 + ((k * 0.37) % 1), B.crack + 1.8 + ((k * 0.37) % 1), v) + sw;
        city.lampBend[2 * k] = bx; city.lampBend[2 * k + 1] = 0.5 * sw + 0.8 * blast;
      });
      // ---- the heat ----
      H.uSunW.value.set(0, 0.2, -1).normalize();
      const heat = 300 + 650 * smooth(B.heat, T_END, v) + 300 * smooth(T_END - 2.5, T_END, v);
      H.uTK.value = heat; H.uAmbK.value = 300 + 250 * smooth(B.heat + 3, T_END, v); H.uTKP.value = heat; H.uAmbKP.value = H.uAmbK.value; H.uGlowGain.value = 2.0;
      for (const t of TF) city.treeBurn[t.i] = 0.95 * smooth(t.tIgn + 1.0, t.tIgn + 4.0, v);
      // ---- the sky: the flash at the touch, the band of fire, the fires' red ----
      const u = sh.sky.uniforms;
      u.uFlash.value = v > V_HIT ? 1.6 * Math.exp(-(v - V_HIT) / 0.35) : 0;
      u.uHotI.value = smooth(V_HIT, V_HIT + 0.4, v);
      u.uHotA.value = v > V_HIT ? Math.sqrt(m.after * 2 * 2212.5 * 17.76) / 3389.5 : 0;
      const band = v < V_HIT ? 0 : lerp(0, 1, smooth(V_HIT, V_HIT + 1.2, v)) * 0.8 + 25 * smooth(V_HIT + 0.8, B.wall, v) ** 1.3 + 8 * smooth(B.wall, T_END, v);
      u.uBand.value = band; u.uBandI.value = smooth(V_HIT, V_HIT + 2.5, v) * (0.6 + 0.6 * smooth(B.heat, B.wall, v));
      u.uRed.value = 0.12 * smooth(18, 27, v) * (1 - smooth(V_HIT, V_HIT + 1.5, v));
      u.uSmoke.value = 0.15 * smooth(21, 28, v) * (1 - smooth(V_HIT, V_HIT + 1.5, v));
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
      // the fire's light from ahead and low, growing to everything at the end
      if (v > V_HIT) {
        L.fireI = 0.4 * smooth(V_HIT, V_HIT + 1.5, v) + 1.6 * smooth(B.heat, T_END, v) + 2.2 * Math.exp(-(v - V_HIT) / 0.3);
      }
      // ---- the last moment: the fire is on you ----
      L.fill = 0.9 * smooth(T_END - 0.9, T_END - 0.05, v); L.fillCol.setRGB(1.0, 0.55, 0.18);
    },
    late(s) {
      const v = s.v;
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
      // ---------------- the tower's top: dust where it lands, rolling up the avenue ----------------
      {
        const a = v - (B.tower + 2.0);
        // (kept to the left half and the far end, and gone in ~5 s: the street must stay readable)
        if (a > -0.2) for (let k = 0; k < 26; k++) {
          const r = rng(900 + k), uu = clamp(a / 3.0), y0 = 6 + 34 * r() * uu, rad = 6 + 8 * r() * (0.4 + uu);
          smoke.puff(HERO.x + 4 + (r() - 0.5) * 30 * (0.4 + uu), groundY(-104) + y0, -104 + (r() - 0.5) * 18, rad, 0.5 * smooth(-0.2, 0.6, a) * (1 - smooth(2.5, 6.0, a)), 0.62 + 0.2 * r(), 0, r());
        }
      }
      // ---------------- dust jets out of the crack ----------------
      if (v > B.crack) {
        const tip = crackTip(v), W = crackW(v);
        for (let k = 0; k < 26; k++) {
          const z = CAM0.z + 6 - k * 3.4 - 1.4 * ((k * 0.61) % 1);
          if (z < tip + 2) continue;
          const T = 1.9, age = ((v + k * 0.37) % T), uu = age / T;
          const k2 = smooth(B.crack, B.crack + 0.5, v) * (1 - smooth(B.crack + 2.5, B.crack + 5, v)) + 0.6 * Math.exp(-((v - B.tower - 0.3) ** 2) / 0.6);
          smoke.puff(crackXAt(z) + 0.5 * Math.sin(k * 3 + v * 3), groundY(z) + 0.2 + 3.5 * uu, z, 0.5 + 1.1 * uu + 0.3 * W, 0.42 * (1 - uu) * k2 * smooth(6, 18, CAM0.z - z), 0.62, 0, (k * 0.137 + 0.3) % 1);
        }
      }
      // ---------------- the pieces of Phobos ----------------
      // the far shower: streaks fanning out from the radiant; a flash and a plume where the near-horizon ones land
      for (const f of FAR) {
        const t = v - (f.t - f.Tf);
        if (t < 0 || t > f.Tf + 2.5) continue;
        const gy = SEA_Y;
        if (t < f.Tf) {
          // from ~150 km up its path (by the radiant, just under Mars's middle) down to where it lands; a burning trail
          // behind the head and a long fading train behind that
          const u = t / f.Tf;
          const dl = 160000 * Math.pow(1 - u, 1.3), dl2 = dl + 22000 + 8000 * f.w, dl3 = dl2 + 70000 * Math.min(1, u * 2);
          along(f.x, f.z, gy, dl, A); along(f.x, f.z, gy, dl2, Bv);
          const dist = A.distanceTo(camera.position);
          const w = clamp(300000 / dist, 3, 14) * f.w;
          streaks.add(Bv, A, w * 0.5, w, 3.2, 1.9, 0.9, 4, f.seed, w);
          along(f.x, f.z, gy, dl3, P2);
          streaks.add(P2, Bv, w * 0.15, w * 0.45, 0.9, 0.45, 0.25, 4, f.seed + 0.5, w);
          glows.add(A.x, A.y, A.z, Math.min(clamp(dist * 0.008, 6, 900) * f.w, dist * 0.03), 3.2, 2.3, 1.3);
        } else if (f.dist < 9000 && Math.abs(Math.atan2(f.x - CAM0.x, CAM0.z - f.z)) < 0.5) {
          const tt = t - f.Tf, k = Math.exp(-tt / 0.3);
          glows.add(f.x, gy + 30, f.z, 300 + 200 * tt, 3 * k, 2.2 * k, 1.3 * k);
          for (let j = 0; j < 3; j++) smoke.puff(f.x + (j - 1) * 40, gy + 40 + 90 * tt * (0.6 + 0.2 * j), f.z, 50 + 40 * tt, 0.4 * smooth(0, 0.3, tt) * (1 - tt / 2.5), 0.85, 0.15 * k, (f.seed + j * 0.3) % 1);
        }
      }
      // the five you can see land, each nearer
      HITS.forEach((h, hi) => {
        const Tf = 1.25 + 0.15 * hi;
        const t = v - (h.t - Tf);
        if (t < 0) return;
        const gy = groundY(h.z) + (h.z < QUAY ? SEA_Y + 6 - groundY(h.z) - 6 * 0 : 0);
        const gyy = h.z < QUAY ? sh.bedAt(h.x, h.z) : groundY(h.z);
        if (t < Tf) {
          const dl = fall(Tf, t), dl2 = dl + 2500 + 4000 * (1 - t / Tf);
          along(h.x, h.z, gyy, dl, A); along(h.x, h.z, gyy, dl2, Bv);
          const dist = A.distanceTo(camera.position);
          const w = clamp(12000 * h.big / dist, 7, 48);
          streaks.add(Bv, A, w * 0.35, w, 3.4, 1.8, 0.8, 4, 0.2 + hi * 0.17, w);
          glows.add(A.x, A.y, A.z, clamp(dist * 0.02, 3, 120) * h.big, 3.4, 2.3, 1.2);
          return;
        }
        const tt = t - Tf;
        const d = Math.hypot(h.x - CAM0.x, h.z - CAM0.z);
        // the flash and the fireball
        const kf = Math.exp(-tt / 0.15);
        glows.add(h.x, gyy + 4, h.z, 30 * h.big * (0.6 + tt), 4 * kf, 3.6 * kf, 3.0 * kf);
        // the fireball: a ball of flame swelling and lifting off the ground, gone in ~1.5 s
        const fb = smooth(0, 0.08, tt) * (1 - smooth(0.6, 1.6, tt));
        const rB = (2.5 + 9 * Math.sqrt(Math.min(tt, 1.6))) * h.big;
        for (let k = 0; k < 12; k++) {
          const r = rng(40 + hi * 13 + k), a = r() * 6.283, el2 = r() * 1.4, rr = rB * (0.3 + 0.6 * r());
          fire.add(h.x + Math.cos(a) * Math.cos(el2) * rr, gyy + rB * 0.6 + Math.sin(el2) * rr * 0.8 + 3 * tt * h.big, h.z + Math.sin(a) * Math.cos(el2) * rr, rB * 0.8, rB * 0.9, fb, (hi * 0.17 + k * 0.11) % 1);
        }
        glows.add(h.x, gyy + rB * 0.7, h.z, rB * 2.2, 2.6 * fb, 1.3 * fb, 0.35 * fb);
        // the column of dust and smoke, rising and spreading
        for (let k = 0; k < 16; k++) {
          const r = rng(700 + hi * 31 + k), T = 6.0, age = Math.min(tt, T) * (0.3 + 0.7 * r());
          const y = gyy + 2 + (5 + 26 * r()) * h.big * smooth(0, 3, age), sp = (3 + 12 * r()) * h.big * smooth(0, 2, age);
          const a = r() * 6.283;
          smoke.puff(h.x + Math.cos(a) * sp, y, h.z + Math.sin(a) * sp * 0.6, (2.0 + 4.5 * r()) * h.big * (0.5 + 0.5 * smooth(0, 2, age)), 0.55 * smooth(0, 0.2, tt) * (1 - smooth(2.0, 4.5, tt)), 0.35 + 0.3 * r(), 0.5 * Math.exp(-tt / 0.6), r());
        }
        // the crater glows, burning
        const lk = smooth(12, 4, tt);
        glows.add(h.x, gyy + 0.6, h.z, 3.5 * h.big, 3.0 * lk, 1.0 * lk, 0.2 * lk);
        fire.add(h.x, gyy + 0.2, h.z, 3.0 * h.big, (2.2 + 0.6 * Math.sin(v * 7 + hi)) * h.big, smooth(0.5, 1.5, tt) * lk, hi * 0.21);
        // sparks
        if (tt < 1.4) for (let k = 0; k < 30; k++) {
          const r = rng(1000 + hi * 50 + k), a = r() * 6.283, sp = (6 + r() * 18) * h.big, life = 0.6 + r() * 0.8;
          if (tt > life) continue;
          const x = h.x + Math.cos(a) * sp * tt, y = gyy + 0.5 + (6 + r() * 14) * tt - 4.9 * tt * tt, z = h.z + Math.sin(a) * sp * tt;
          if (y < gyy) continue;
          glows.add(x, y, z, 0.25, 3.4 * (1 - tt / life), 1.6 * (1 - tt / life), 0.5 * (1 - tt / life));
        }
        void d; void gy;
      });
      // the chunks thrown out (glowing ones stay hot as they fly)
      CH.forEach((c, i) => {
        const Tf = 1.25 + 0.15 * c.hi;
        const t = v - c.h.t;
        if (t < 0 || t > 4.5) { chunks.setMatrixAt(i, zero); return; }
        const gyy = c.h.z < QUAY ? sh.bedAt(c.h.x, c.h.z) : groundY(c.h.z);
        let x = c.h.x + c.v[0] * t, z = c.h.z + c.v[2] * t, y = gyy + 0.5 + c.v[1] * t - 4.9 * t * t;
        const g2 = z < QUAY ? sh.bedAt(x, z) : groundY(z);
        if (y < g2 + c.s * 0.3) { y = g2 + c.s * 0.3; }
        if (Math.hypot(x - CAM0.x, z - CAM0.z) < 3) { chunks.setMatrixAt(i, zero); return; }
        e4.set(c.w[0] * t, c.w[1] * t, c.w[2] * t);
        m4.compose(p4.set(x, y, z), q4.setFromEuler(e4), s4.setScalar(c.s));
        chunks.setMatrixAt(i, m4);
        if (c.hot && t < 3) { const k = 1 - t / 3; glows.add(x, y, z, c.s * 1.6, 3 * k, 1.2 * k, 0.3 * k); }
        void Tf;
      });
      chunks.instanceMatrix.needsUpdate = true;
      // ---------------- the heat: palms, shop fronts, embers ----------------
      for (const t of TF) {
        const tr = TREES[t.i];
        const smk = smooth(t.tIgn - 1.0, t.tIgn, v), f = smooth(t.tIgn, t.tIgn + 0.6, v);
        const cy = tr.topY - 0.6;
        if (smk > 0 && f < 0.5) for (let k = 0; k < 3; k++) {
          const T = 3.0, age = ((v + k * T / 3 + t.seed * T) % T + T) % T;
          smoke.puff(tr.topX + 0.4 * age, cy + 1 + 2.5 * age, tr.topZ, 0.5 + 0.8 * age, 0.45 * smk * (1 - age / T), 0.6, 0, (t.seed + k * 0.23) % 1);
        }
        if (f <= 0) continue;
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + t.seed * 6, rr2 = tr.r * (k % 2 ? 0.75 : 0.35);
          fire.add(tr.topX + Math.cos(a) * rr2, cy - (k % 2) * 0.5, tr.topZ + Math.sin(a) * rr2, tr.r * 1.3, (3.2 + 2.4 * f) * (0.8 + 0.3 * Math.sin(v * 3 + k + t.seed * 9)), f, t.seed + k * 0.11);
        }
        glows.add(tr.topX, cy + 1.5, tr.topZ, 5 + 4 * f, 2.8 * f, 1.0 * f, 0.2 * f);
        for (let k = 0; k < 3; k++) {
          const T = 3.4, age = ((v - t.tIgn) + k * T / 3 + t.seed * T) % T;
          if (v - t.tIgn < age) continue;
          smoke.puff(tr.topX + 0.5 * age, cy + 3.5 + 3 * age, tr.topZ, 1.0 + 1.3 * age, 0.55 * f * (1 - age / T), 0.18, 0, (t.seed + k * 0.23) % 1);
        }
      }
      for (const b of SHOPS) {
        const f = smooth(b.tIgn, b.tIgn + 1.0, v);
        if (f <= 0) continue;
        const gy = groundY(b.z);
        fire.add(b.x, gy + 0.3, b.z, b.w, (2.6 + 1.5 * f) * (0.85 + 0.25 * Math.sin(v * 3 + b.seed * 10)), f, b.seed);
        glows.add(b.x - Math.sign(b.x) * 1.0, gy + 2, b.z, 5, 2.4 * f, 0.8 * f, 0.15 * f);
      }
      {
        const k = smooth(B.heat + 1.5, B.heat + 3, v);
        if (k > 0.01) for (const em of EMBERS) {
          const T = 4.5, age = ((v * em.sp + em.ph) % T + T) % T, tw = 0.5 + 0.5 * Math.sin(v * 9 + em.ph * 5);
          glows.add(em.x + em.dr * age + Math.sin(age * 2 + em.ph), groundY(em.z) + 1 + 3.2 * age, em.z + 2.5 * age * smooth(T_END - 3, T_END, v), 0.1, 3.0 * k * tw, 1.0 * k * tw, 0.2 * k * tw);
        }
      }
      // ---------------- the wall of fire ----------------
      const dKm = frontKm(v);
      const d = dKm * 1000;
      wall.visible = v > B.wall - 1.2 && d > 0.5;
      if (wall.visible) {
        WU.uD.value = d; WU.uT.value = v;
        const Hh = d * Math.tan(30 * Math.PI / 180) + 60, Wd = Math.max(600, d * 3.2);
        wall.position.set(CAM0.x, (d > 140 ? SEA_Y - 30 : groundY(CAM0.z - d) - 2), CAM0.z - d);
        wall.scale.set(Wd, Hh + 40, 1);
        WU.uK.value = smooth(B.wall - 1.2, B.wall - 0.2, v);
        // its glare in front of it, smoke and embers blown ahead
        if (d < 400) for (let k = 0; k < 40; k++) {
          const r = rng(4000 + k), zz = CAM0.z - d + 6 + r() * 30, xx = (r() - 0.5) * 70;
          smoke.puff(xx, groundY(zz) + 2 + 20 * r(), zz, 6 + 8 * r(), 0.32 * smooth(400, 120, d), 0.06, 0.45, r());
        }
      }
    },
  };
}
