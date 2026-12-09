// What Jupiter does near you, beat by beat (timeline.js B), and the light it throws:
//   - the quakes (0:04.3, 0:17, a rumble from 0:13 that never stops): shake, the cafe's front glass bursts and rains on the quay
//   - 0:06.6 the crane goes over; its jib smashes into the mud (a burst of mud and spray)
//   - 0:08 the Earth tears into Jupiter's main ring: meteors stream from a point up to the left (thousands; the time-lapse squeezes
//     the 2-minute crossing into ~4 s), 0:09.8 a big one bursts overhead and its pieces thump into the mud (HITS)
//   - 0:19.8 the car drops into the harbour (mud)
//   - 0:26.4 the supertall breaks (dust far off); from 0:25 lightning flickers deep in Jupiter's belts low down
//   - 0:30.6 the air under its clouds starts burning on the horizon ahead and climbs (sky.js); the light on everything turns orange
//   - the last real second (slow motion): its burning cloud deck comes down (a plane in the world, so it hides what it has passed);
//     where it meets the ground the fire is white-hot; it crosses the bay to you
import * as THREE from 'three';
import { CAM0, EYE, CAFE, FOUNT, QUAY, LOW_Y, RULER, CRANE, CAR, STEP_TOP, STEP_RUN, STEP_N, SHED, SIDE_Y } from './layout.js';
import { CRACK_X } from './land.js';
import { B, HITS, V_SLOW, T_END, storyT, jupAt, TH } from './timeline.js';
import { bedY } from './bay.js';
import { SKY_GLSL } from './sky.js';
import { smooth, clamp, lerp, rng, DEG } from './util.js';

const G = 9.81;
const dirAE = (az, el, out = new THREE.Vector3()) => out.set(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));

export function makeEvents(scene, sh) {
  const { glows, smoke, fire, streaks, props, people, city, sky, bay } = sh;
  const R0 = rng(7711);
  // ---------------- the cafe's front glass ----------------
  const NG = 260;
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xa8c4d8, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.75, side: THREE.DoubleSide, emissive: 0x8090a0, emissiveIntensity: 0.15 });
  const shards = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), glassMat, NG);
  shards.frustumCulled = false; shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(shards);
  const SH = Array.from({ length: NG }, () => {
    const u = R0(), hgt = 0.3 + R0() * 4.0;
    return { x: CAFE.x0 + u * (CAFE.x1 - CAFE.x0), y: hgt, z: CAFE.z1 + 0.1, t0: B.quake1 + 0.04 + R0() * 0.25 + (hgt > 3.6 ? 0.05 : 0), vx: (R0() - 0.5) * 2.5, vz: 0.8 + R0() * 3.5, vy: R0() * 1.5, s: 0.15 + R0() * 0.5, w: [R0() * 14, R0() * 14, R0() * 14] };
  });
  // ---------------- meteors from the ring ----------------
  // the radiant: on Jupiter's equator line, ~35 degrees to the left of its centre (the ring's own orbit adds ~30 km/s sideways)
  const RAD = dirAE(-38, 34).normalize();
  const MET = Array.from({ length: 2600 }, () => ({ t: B.ring + Math.pow(R0(), 0.7) * 5.4, a: R0() * 6.283, d: 6 + R0() * 60, len: 4 + R0() * 9, b: Math.pow(R0(), 3), dur: 0.2 + R0() * 0.5, seed: R0() }));
  const Q1 = new THREE.Vector3(), Q2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  // ---------------- chunks thrown up by the hits (mud clods) ----------------
  const NC = 300;
  const clods = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0x3a2c20, roughness: 0.9 }), NC);
  clods.frustumCulled = false; clods.castShadow = true; clods.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(clods);
  // splashes: [video s, x, z, size]
  const hitY = (h) => (h.kind === 'mud' ? bedY(h.x, h.z) : h.kind === 'bld' ? SIDE_Y + h.y : h.y);
  const SPL = HITS.filter((h) => h.kind !== 'air').map((h) => ({ ...h, y0: hitY(h), big: 1.4 * h.big }));
  // the shock rings: a flat ring of dust and air racing out over the ground (or the sky, for the airburst)
  const ringMat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uW: { value: 0.08 }, uC: { value: new THREE.Color(1, 0.8, 0.6) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uA; uniform float uW; uniform vec3 uC; varying vec2 vUv;
      void main(){ float r = length(vUv); float a = exp(-pow((r - 0.92) / uW, 2.0)) + 0.25 * smoothstep(0.95, 0.3, r) * (1.0 - smoothstep(0.0, 0.5, r)) * 0.0; gl_FragColor = vec4(uC * a * uA, 1.0); }`,
  });
  const RINGS = HITS.map((h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ringMat.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m; });
  const CL = [];
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const addSplash = (sp) => { const R = rng(Math.floor(sp.t * 1000 + sp.x)); for (let k = 0; k < 48; k++) { const a = R() * 6.283, upA = 0.45 + R() * 0.9, v = (8 + R() * 22) * Math.sqrt(sp.big); CL.push({ sp, v: [Math.cos(a) * v * Math.cos(upA), v * Math.sin(upA), Math.sin(a) * v * Math.cos(upA)], s: (0.1 + R() * 0.45) * sp.big, w: [R() * 9, R() * 9, R() * 9] }); } };
  SPL.forEach(addSplash);
  // ---------------- the burning cloud deck (the last real second): a plane in the world, drawn with the sky's own colours ----------------
  const deckMat = new THREE.ShaderMaterial({
    uniforms: sky.uniforms,
    vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `precision highp float; varying vec3 vW;
      ${SKY_GLSL}
      void main() {
        vec3 v = normalize(vW - cameraPosition);
        float hd, bo;
        vec3 c = skyCol(v, 0.0, hd, bo);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), deckMat);
  deck.frustumCulled = false; deck.visible = false;
  scene.add(deck);
  const W0 = new THREE.Vector3();
  // ---------------- lightning on Jupiter ----------------
  const LIT = Array.from({ length: 60 }, (_, i) => ({ t: 25.0 + i * 0.24 + R0() * 0.2, az: -18 + R0() * 36, el: 3 + R0() * 22, k: 0.7 + R0() * 0.9 }));
  // concrete chunks off the shedding front, thrown when it lands
  const NK = 160;
  const chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xa8a094, roughness: 0.9 }), NK);
  chunks.frustumCulled = false; chunks.castShadow = true; chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(chunks);
  const CK = Array.from({ length: NK }, () => ({ u: R0(), vx: 2 + R0() * 14, vy: 4 + R0() * 14, vz: -2 - R0() * 10, s: 1.5 + R0() * 4.5, w: [R0() * 4, R0() * 4, R0() * 4] }));

  // how far (m, along the ground straight ahead) the deck has reached at video time v
  const deckLine = (v) => { const T = storyT(v); const h = jupAt(v).cloud * 1000; return h / Math.sin(TH); };
  const api = {
    deckLine,
    frame(s) {
      const v = s.v, av = s.av, L = s.L, hz = s.hz;
      // ---- the ground shaking ----
      const q1 = v > B.quake1 ? Math.exp(-(v - B.quake1) / 1.4) * smooth(B.quake1, B.quake1 + 0.08, v) : 0;
      const q2 = v > B.quake2 ? 1.3 * Math.exp(-(v - B.quake2) / 2.0) * smooth(B.quake2, B.quake2 + 0.08, v) : 0;
      const rumble = 0.12 * smooth(12, 16, v) + 0.15 * smooth(26, 30, v) + 0.25 * smooth(B.fire, B.fire + 5, v) + (v > B.block + 1.9 ? 0.45 * Math.exp(-(v - B.block - 1.9) / 0.6) : 0) + (v > B.split ? 0.35 * Math.exp(-(v - B.split) / 0.8) : 0);
      const crane = v > B.crane + 1.8 ? 0.5 * Math.exp(-(v - B.crane - 1.8) / 0.5) : 0;
      const car = v > B.slide + 2.3 ? 0.25 * Math.exp(-(v - B.slide - 2.3) / 0.4) : 0;
      let hitShake = 0;
      for (const h of HITS) {
        const t = v - h.t, d = Math.hypot(h.x, h.z);
        const near = clamp(160 / d, 0.15, 1.6) * Math.sqrt(h.big / 2);
        if (t > -0.05 && t < 0.8) { const f = Math.exp(-Math.max(t, 0) / 0.12) * (h.kind === 'air' ? 1.8 : 1.4 * near); if (f > L.hitFlash) { L.hitFlash = f; L.hitPos = [h.x, hitY(h) + 30, h.z]; } }
        // the ground shock arrives with the near ones (drawn at once: the time-lapse squeezes everything)
        if (t > 0 && t < 2.5 && h.kind !== 'air') hitShake = Math.max(hitShake, near * 0.9 * Math.exp(-t / 0.45));
      }
      const quake = clamp(q1 + q2 + rumble + crane + car + hitShake, 0, 1.8);
      hz.quake = quake; hz.shake = 0.8 * quake; hz.camShake = 0.9 * quake * (v < V_SLOW ? 1 : 0.3);
      // the hits' flashes
      if (v > B.fireball && v < B.fireball + 0.8) L.hitFlash = Math.max(L.hitFlash, 1.6 * Math.exp(-(v - B.fireball) / 0.18));
      L.exposure = 1.0 - 0.12 * smooth(B.fire, B.fire + 6, v);
      L.bloom = 0.3 + 0.12 * L.hitFlash;
      // the burning sky's light on everything
      L.fireI = 0.6 * smooth(B.fire - 1, B.fire + 7, v) + 0.6 * smooth(V_SLOW, T_END, v);
      // (no smeared fill at the end: the wall itself fills the frame, then the white)
      L.fill = 0;
      // it touches the Earth: a flash on the horizon ahead (under 0.3 s), then a glow that stays
      L.touch = v > B.touch ? Math.exp(-(v - B.touch) / 0.07) * smooth(B.touch, B.touch + 0.03, v) : 0;
      L.hitFlash = Math.max(L.hitFlash, 0.0);
      // lightning
      sky.uniforms.uLit.value.w = 0;
      for (const f of LIT) { const t = v - f.t; if (t > 0 && t < 0.25) { const k = f.k * (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / 0.05)) * (0.6 + 0.4 * Math.sin(t * 90)); if (k > sky.uniforms.uLit.value.w) { const d = dirAE(f.az, f.el); sky.uniforms.uLit.value.set(d.x, d.y, d.z, k * 0.9); } } }
      // the deck: what it has passed is gone (boats)
      const line = v > V_SLOW - 1 ? deckLine(v) : 1e9;
      s.gone = (x, z) => -z > line + 20;
      s.deckLine = line;
    },
    late(s) {
      const v = s.v, av = s.av;
      const pw = (x, z) => s.power(x, z);
      // ---- lamp globes, the cafe's windows, the torches ----
      for (const g of props.globes) glows.add(g.x, g.y, g.z, 1.1, 1.6, 1.1, 0.6);
      const cpw = pw(10, -20) * (1 - 0.7 * smooth(B.quake2, B.quake2 + 0.6, v));
      if (cpw > 0) for (const [x, y, z] of [[7, -1.2, -15.4], [10, -1.2, -15.4], [13, -1.2, -15.4], [7, 2.2, -15.4], [10, 2.2, -15.4], [13, 2.2, -15.4]]) glows.add(x, y, z, 2.4, 0.45 * cpw, 0.3 * cpw, 0.14 * cpw);
      for (const [x, y, z] of people.torches) glows.add(x, y, z, 0.3, 1.6, 1.6, 1.5);
      // the police car's lights (battery: they keep flashing in the mud)
      if (props.car) { const b = props.car.userData.bar; b.getWorldPosition(tmp); const ph = Math.floor(av * 5) % 2; glows.add(tmp.x - 0.4, tmp.y + 0.1, tmp.z, 0.9, ph ? 0.05 : 1.2, 0.05, ph ? 1.4 : 0.1); glows.add(tmp.x + 0.4, tmp.y + 0.1, tmp.z, 0.9, ph ? 1.2 : 0.05, 0.05, ph ? 0.1 : 1.4); }
      // the ruler's aviation light, blinking (on its own battery)
      if (Math.sin(av * 4.4) > 0.2) glows.add(city.rulerTop.x, city.rulerTop.y, city.rulerTop.z, 22, 2.5, 0.1, 0.05);
      // ---- the fountain's jets (until the power goes; they lean a little toward the bay as the pull grows) ----
      {
        const fp = pw(FOUNT.x, FOUNT.z) * (1 - smooth(B.quake2, B.quake2 + 0.3, v));
        const g = G, side = (s.j ? s.j.side : 0) * G;
        if (fp > 0) for (let jn = 0; jn < 9; jn++) {
          const a = jn === 0 ? 0 : (jn - 1) * Math.PI / 4, r = jn === 0 ? 0 : 1.5;
          const v0 = jn === 0 ? 8.5 : 5.0, vr = jn === 0 ? 0 : -0.9;
          for (let k = 0; k < 22; k++) {
            const tt = ((k / 22) + av * 0.9 + jn * 0.13) % 1 * (2 * v0 / g) * 0.98;
            const x = FOUNT.x + Math.sin(a) * (r + vr * tt), z = FOUNT.z + Math.cos(a) * (r + vr * tt) - 0.5 * side * tt * tt;
            const y = LOW_Y + 0.6 + v0 * tt - 0.5 * g * tt * tt;
            if (y < LOW_Y + 0.5) continue;
            smoke.puff(x, y, z, 0.16 + 0.05 * (k % 3), 0.5 * fp, 0.95, 0, k * 0.1 + jn);
          }
        }
      }
      // ---- the cafe's glass ----
      const tg = v - B.quake1;
      for (let i = 0; i < NG; i++) {
        const g = SH[i], t = v - g.t0;
        if (t <= 0 || t > 3.0) { shards.setMatrixAt(i, zero); continue; }
        let x = g.x + g.vx * t, z = g.z + g.vz * t, y = g.y + g.vy * t - 0.5 * G * t * t;
        if (y < 0.03) { y = 0.03; }
        e4.set(g.w[0] * t, g.w[1] * t, g.w[2] * t); q4.setFromEuler(e4);
        p4.set(x, LOW_Y + y, z);
        m4.compose(p4, q4, s4.set(g.s, g.s * 0.7, 1));
        shards.setMatrixAt(i, m4);
      }
      shards.instanceMatrix.needsUpdate = true;
      // a sparkle as it bursts
      if (tg > 0 && tg < 0.5) for (let k = 0; k < 18; k++) glows.add(CAFE.x0 + ((k * 0.61) % 1) * (CAFE.x1 - CAFE.x0), LOW_Y + 0.5 + ((k * 0.37) % 1) * 6.5, CAFE.z1 + 0.3, 0.6, 1.5 * Math.exp(-tg / 0.15), 1.6 * Math.exp(-tg / 0.15), 1.8 * Math.exp(-tg / 0.15));
      // ---- dust off the cafe as it folds, off the crack ----
      {
        const t = v - B.quake2 - 0.2;
        if (t > 0 && t < 5) for (let k = 0; k < 16; k++) { const R = rng(500 + k); const a = clamp(t / 0.4) * Math.exp(-t / 2.2); smoke.puff(CAFE.x0 + R() * 10, LOW_Y + 0.5 + t * 0.6 + R() * 2, CAFE.z1 + R() * 2 - 1, 0.9 + t * 0.4 + R(), 0.35 * a, 0.55, 0, R()); }
        // the steps' crack: dust bursting up along it, down the steps
        const t2 = v - B.quake2;
        if (t2 > 0 && t2 < 3) for (let k = 0; k < 26; k++) { const R = rng(600 + k); const z = STEP_TOP - 0.3 - R() * (STEP_N * STEP_RUN); const y0 = -Math.ceil((STEP_TOP - z) / STEP_RUN - 1e-6) * 0.45; smoke.puff(CRACK_X + (R() - 0.5) * 0.5, y0 + 0.2 + t2 * (0.4 + R()), z, 0.25 + t2 * 0.35, 0.45 * Math.exp(-t2 / 0.9) * clamp(t2 / 0.12), 0.6, 0, R()); }
      }
      // ---- the crane's jib in the mud ----
      {
        const t = v - (B.crane + 1.9);
        if (t > 0 && t < 4 && props.craneTip) {
          const p = props.craneTip;
          for (let k = 0; k < 26; k++) { const R = rng(700 + k); const a = clamp(t / 0.15) * Math.exp(-t / 1.4); smoke.puff(p.x + (R() - 0.5) * 30, bedY(p.x, p.z) + 2 + t * (4 + R() * 6), p.z + (R() - 0.5) * 12, 2 + t * 2.5 + R() * 2, 0.55 * a, 0.35, 0, R()); }
        }
      }
      // ---- the car in the mud ----
      {
        const t = v - (B.slide + 2.3);
        if (t > 0 && t < 3) for (let k = 0; k < 14; k++) { const R = rng(800 + k); const a = clamp(t / 0.1) * Math.exp(-t / 1.0); smoke.puff(CAR.x + (R() - 0.5) * 4, bedY(CAR.x, QUAY - 3) + 0.5 + t * 3 * R(), QUAY - 3 + (R() - 0.5) * 3, 0.8 + t * 1.2, 0.5 * a, 0.3, 0, R()); }
      }
      // ---- the meteors ----
      if (v > B.ring - 0.2 && v < B.ring + 6) {
        const side = tmp.crossVectors(RAD, up).normalize(), up2 = tmp2.crossVectors(side, RAD).normalize();
        for (const m of MET) {
          const t = v - m.t;
          if (t < 0 || t > m.dur) continue;
          // each one a path down the sky away from the radiant, drawn 30 km out
          const dir = new THREE.Vector3().copy(RAD).multiplyScalar(Math.cos(m.d * DEG)).addScaledVector(side, Math.sin(m.d * DEG) * Math.cos(m.a)).addScaledVector(up2, Math.sin(m.d * DEG) * Math.sin(m.a));
          if (dir.y < 0.02) continue;
          const u = t / m.dur;
          const away = dir.clone().sub(RAD).normalize();
          Q2.copy(dir).addScaledVector(away, m.len * DEG * (u + 0.2)).normalize().multiplyScalar(30000);
          Q1.copy(dir).addScaledVector(away, m.len * DEG * Math.max(0, u - 0.5)).normalize().multiplyScalar(30000);
          Q1.y += EYE; Q2.y += EYE;
          const k = (1.6 + 5.0 * m.b) * Math.sin(Math.PI * u) * smooth(B.ring - 0.2, B.ring + 0.6, v) * (1 - smooth(B.ring + 4.5, B.ring + 6, v));
          streaks.add(Q1, Q2, 1.2 + 2.6 * m.b, 1.8 + 3.6 * m.b, 1.0 * k, 0.95 * k, 0.85 * k, 0, m.seed, 0);
        }
        // the fireball: down from the radiant, overhead, then it bursts (0:09.8)
        const t = v - (B.fireball - 1.2);
        if (t > 0 && t < 1.25) {
          const u = clamp(t / 1.2);
          const a1 = dirAE(lerp(-30, -6, u), lerp(42, 30, u)), a0 = dirAE(lerp(-34, -14, Math.max(0, u - 0.25)), lerp(45, 36, Math.max(0, u - 0.25)));
          Q1.copy(a0).multiplyScalar(30000); Q2.copy(a1).multiplyScalar(30000);
          streaks.add(Q1, Q2, 6, 14, 2.4, 2.0, 1.6, 2, 0.3, 0);
        }
        const tb = v - B.fireball;
        if (tb > 0 && tb < 1.6) {
          const c = dirAE(-6, 30).multiplyScalar(30000);
          glows.add(c.x, c.y, c.z, 9000 * (0.5 + tb), 3.5 * Math.exp(-tb / 0.25), 2.8 * Math.exp(-tb / 0.25), 2.0 * Math.exp(-tb / 0.25));
        }
      }
      // ---- the ring boulders: each streaks in from the radiant on fire, hits (a flash, a fireball, a shock ring racing out, a
      //      fountain of mud or concrete, a smoke column), and leaves fires burning ----
      HITS.forEach((h, hi) => {
        const t = v - h.t, y0 = hitY(h);
        const R = rng(900 + hi * 37);
        // the way in: a burning streak down the sky (the last 1.1 s), from the radiant's side
        if (t > -1.1 && t < 0.02) {
          const u = clamp((t + 1.1) / 1.1), back = 2600 * (h.kind === 'air' ? 3 : 1);
          const dir = tmp.copy(RAD).multiplyScalar(-1).add(new THREE.Vector3(0, -0.25, 0)).normalize();
          const P1 = new THREE.Vector3(h.x, y0, h.z).addScaledVector(dir, -back * (1 - u));
          const P0 = P1.clone().addScaledVector(dir, -back * 0.35 - 60);
          const wpx = h.kind === 'air' ? 10 : 8 + 22 * clamp(120 / P1.length(), 0, 1);
          streaks.add(P0, P1, wpx * 0.5, wpx, 2.0, 1.4, 0.8, 4, hi * 0.37, 0);
          streaks.add(P0, P1, wpx * 0.2, wpx * 0.45, 2.6, 2.3, 1.9, 2, hi * 0.37, 0);
          glows.add(P1.x, P1.y, P1.z, (h.kind === 'air' ? 260 : 18) * h.big * (0.6 + u), 2.2, 1.6, 0.9);
        }
        if (t < 0 || t > 40) { RINGS[hi].visible = false; return; }
        const S = h.big;
        // the flash, then the fireball: a ball of burning puffs that swells, boils up and turns to smoke
        if (t < 0.6) glows.add(h.x, y0 + 8 * S, h.z, (h.kind === 'air' ? 900 : 60) * S * (0.4 + t * 2), 2.6 * Math.exp(-t / 0.08), 2.0 * Math.exp(-t / 0.08), 1.2 * Math.exp(-t / 0.08));
        if (t < 3.5) {
          const fb = h.kind === 'air' ? 120 : 7;
          for (let k = 0; k < 22; k++) {
            const R2 = rng(2200 + hi * 53 + k);
            const dirx = R2() * 2 - 1, diry = R2(), dirz = R2() * 2 - 1, L0 = Math.hypot(dirx, diry, dirz) || 1;
            const grow = 1 - Math.exp(-t / 0.25);
            const rr = fb * S * (0.5 + 0.8 * R2()) * grow;
            const x = h.x + dirx / L0 * rr * 1.1 + (h.kind === 'bld' ? h.nx * fb * S * 0.8 * grow : 0);
            const y = y0 + (h.kind === 'air' ? (diry / L0 - 0.3) * rr : diry / L0 * rr * 0.8 + fb * S * 0.4 * grow) + t * t * (h.kind === 'air' ? 25 : 2.5) * S;
            const z = h.z + dirz / L0 * rr * 0.9;
            const heat = 1.5 * Math.exp(-t / (0.55 + 0.3 * R2()));
            smoke.puff(x, y, z, fb * S * (0.45 + 0.35 * R2()) * (0.5 + 0.9 * grow), 0.95 * clamp(t / 0.04) * Math.exp(-Math.max(0, t - 1.5) / 1.2), 0.2, heat, R2());
          }
        }
        // the cloud: glowing at first, then dark smoke rising and drifting toward Jupiter (-z)
        for (let k = 0; k < (h.kind === 'air' ? 30 : 26); k++) {
          const R2 = rng(1700 + hi * 101 + k), born = R2() * 1.2, a0 = t - born;
          if (a0 < 0) continue;
          const life = Math.min(a0, 9);
          const ang = R2() * 6.283, sp = (h.kind === 'air' ? 90 : 6) * S * (0.4 + R2());
          const px = h.x + Math.cos(ang) * sp * Math.sqrt(life) * 0.6 + (h.kind === 'bld' ? h.nx * 4 * life : 0);
          const py = y0 + (h.kind === 'air' ? 0 : 4 * S) + (h.kind === 'air' ? -20 : 7 + 3 * R2()) * S * Math.sqrt(life) * 1.6;
          const pz = h.z + Math.sin(ang) * sp * Math.sqrt(life) * 0.4 - life * (h.kind === 'air' ? 30 : 3);
          const rad = (h.kind === 'air' ? 70 : 4.5) * S * (0.5 + life * 0.35) * (0.7 + 0.6 * R2());
          smoke.puff(px, py, pz, rad, 0.75 * clamp(a0 / 0.15) * Math.exp(-life / (h.kind === 'air' ? 5 : 9)) * (1 - smooth(8, 13, t)), 0.22, 1.1 * Math.exp(-a0 / 0.7), R2());
        }
        // the shock ring
        {
          const m = RINGS[hi], rT = 0.9;
          m.visible = t < rT;
          if (m.visible) {
            const rr = (h.kind === 'air' ? 2500 : 140 * S) * Math.sqrt(t / rT);
            m.position.set(h.x, (h.kind === 'air' ? y0 : y0 + 0.6), h.z); m.scale.set(rr, rr, 1);
            if (h.kind === 'bld') { m.rotation.set(0, h.nx * Math.PI / 2, 0); m.position.x += h.nx * 2; } else m.rotation.set(-Math.PI / 2, 0, 0);
            m.material.uniforms.uA.value = 0.9 * (1 - t / rT) * (h.kind === 'air' ? 0.6 : 1.0);
          }
        }
        // what keeps burning: the building fronts it hit, the debris in the mud, the skyline's roofs under the airburst
        if (t > 0.4) {
          const fk = smooth(0.4, 1.4, t) * (v < V_SLOW ? 1 : 0.6);
          if (h.kind === 'bld') for (let k = 0; k < 9; k++) { const R3 = rng(1800 + hi * 31 + k); fire.add(h.x + h.nx * (1 + R3() * 2), y0 - 8 + R3() * 22, h.z + (R3() - 0.5) * 30, 3 + 3 * R3(), 5 + 6 * R3(), 1.0 * fk, R3()); smoke.puff(h.x + h.nx * 4, y0 + 18 + ((t * 7 + k * 9) % 70), h.z - ((t * 4 + k * 5) % 40), 8 + ((t * 2 + k) % 10), 0.35 * fk * (1 - smooth(14, 18, t)), 0.18, 0.25, R3()); }
          if (h.kind === 'mud') for (let k = 0; k < 5; k++) { const R3 = rng(1900 + hi * 31 + k); const x = h.x + (R3() - 0.5) * 24 * S, z = h.z + (R3() - 0.5) * 16 * S; fire.add(x, bedY(x, z), z, 2.5 + 3 * R3(), 4 + 6 * R3(), 0.9 * fk, R3()); }
          if (h.kind === 'air') for (let k = 0; k < 14; k++) { const R3 = rng(2000 + k); const x = h.x - 900 + R3() * 1800, z = h.z - 200 - R3() * 600; fire.add(x, 2 + 40 + R3() * 120, z, 14 + 16 * R3(), 22 + 28 * R3(), 0.8 * fk, R3()); }
        }
        // the airburst rains burning pieces onto the skyline
        if (h.kind === 'air' && t < 3) for (let k = 0; k < 30; k++) {
          const R3 = rng(2100 + k), tt = t - R3() * 0.6; if (tt < 0) continue;
          const a = R3() * 6.283, sp = 300 + 500 * R3();
          const p1 = new THREE.Vector3(h.x + Math.cos(a) * sp * tt, h.y - 250 * tt * tt, h.z + Math.sin(a) * sp * tt * 0.5);
          if (p1.y < 0) continue;
          const p0 = p1.clone().add(new THREE.Vector3(-Math.cos(a) * 60, 60, -Math.sin(a) * 30));
          streaks.add(p0, p1, 1.5, 3, 1.6, 0.8, 0.3, 3, R3(), 0);
        }
      });
      let ci = 0;
      for (const c of CL) {
        const t = v - c.sp.t;
        if (t <= 0 || t > 5 || ci >= NC) continue;
        const yg = c.sp.kind === 'bld' ? SIDE_Y : bedY(c.sp.x, c.sp.z);
        const y = Math.max(yg + 0.2, c.sp.y0 + 0.5 + c.v[1] * t - 0.5 * G * t * t);
        e4.set(c.w[0] * t, c.w[1] * t, c.w[2] * t); q4.setFromEuler(e4);
        p4.set(c.sp.x + (c.sp.kind === 'bld' ? Math.abs(c.v[0]) * c.sp.nx : c.v[0]) * t, y, c.sp.z + c.v[2] * t);
        m4.compose(p4, q4, s4.setScalar(c.s));
        clods.setMatrixAt(ci++, m4);
      }
      for (let i = ci; i < NC; i++) clods.setMatrixAt(i, zero);
      clods.instanceMatrix.needsUpdate = true;
      // ---- the supertall breaking: dust off the break, far off ----
      {
        const t = v - (B.tower + 0.9);
        if (t > 0 && t < 10) for (let k = 0; k < 18; k++) { const R = rng(1000 + k); const a = clamp(t / 0.4) * Math.exp(-t / 4); smoke.puff(RULER.x + (R() - 0.5) * 80, 0.45 * RULER.h + (R() - 0.5) * 40 + t * 6, RULER.z + (R() - 0.5) * 60, 30 + t * 10, 0.45 * a, 0.4, 0, R()); }
      }
      // ---- the shedding front: dust off it as it goes, then a burst where it lands, streaming away toward Jupiter (-z) ----
      {
        const sh = city.shed, tl = sh.land;
        const t = v - B.block;
        if (t > 0 && t < 12) {
          for (let k = 0; k < 30; k++) {
            const R = rng(1300 + k), u = R();
            const born = B.block + 0.3 + u * 1.6, a0 = v - born;
            if (a0 < 0) continue;
            const hgt = SHED.h * (0.2 + 0.8 * R());
            const ang = sh.ang * clamp(a0 / 1.0);
            const x = SHED.x1 + Math.sin(ang) * hgt, y = SIDE_Y + Math.cos(ang) * hgt;
            smoke.puff(x + a0 * 3, y - a0 * 2, SHED.z0 + R() * (SHED.z1 - SHED.z0) - a0 * 9, 4 + a0 * 4, 0.35 * Math.exp(-a0 / 3), 0.55, 0, R());
          }
          const ta = v - tl;
          if (ta > 0) for (let k = 0; k < 46; k++) {
            const R = rng(1400 + k), u = R();
            const x = SHED.x1 + 10 + u * (SHED.h - 10), z = SHED.z0 + R() * (SHED.z1 - SHED.z0);
            smoke.puff(x + ta * 4 * (R() - 0.3), -14 + 6 + ta * (3 + 5 * R()), z - ta * (10 + 8 * R()), 6 + ta * 6 + 4 * R(), 0.6 * clamp(ta / 0.15) * Math.exp(-ta / 4.5), 0.5, 0.0, R());
          }
          let ki = 0;
          for (const c of CK) {
            const tt = v - tl - 0.05;
            if (tt <= 0 || tt > 6) { chunks.setMatrixAt(ki++, zero); continue; }
            const x0 = SHED.x1 + 8 + c.u * (SHED.h - 8), z0 = SHED.z0 + c.w[2] / 4 * (SHED.z1 - SHED.z0);
            const y = Math.max(-15, -12 + c.vy * tt - 0.5 * G * tt * tt);
            e4.set(c.w[0] * tt * 2, c.w[1] * tt * 2, c.w[2] * tt); q4.setFromEuler(e4);
            p4.set(x0 + c.vx * tt * (c.u > 0.5 ? 1 : -0.4), y, z0 + c.vz * tt);
            m4.compose(p4, q4, s4.setScalar(c.s));
            chunks.setMatrixAt(ki++, m4);
          }
          chunks.instanceMatrix.needsUpdate = true;
        } else { for (let i = 0; i < NK; i++) chunks.setMatrixAt(i, zero); chunks.instanceMatrix.needsUpdate = true; }
      }
      // ---- the boats ploughing over the mud: a spray of mud off each one's bow ----
      if (v > B.boats && v < B.boats + 20) for (const b of bay.BOATS) {
        if (!b.trail || b.far || !b.g.visible) continue;
        const R = rng(1500 + Math.floor(b.ph * 100));
        const sp = Math.min(1, (v - B.boats) / 2);
        for (let k = 0; k < 3; k++) smoke.puff(b.g.position.x + (R() - 0.5) * b.L * 0.4, b.g.position.y + 0.5 + R() * b.L * 0.15, b.g.position.z - b.L * 0.45 - R() * 2, b.L * (0.12 + 0.1 * R()), 0.45 * sp, 0.3, 0, R());
      }
      // ---- the quay's front edge tearing off: dust out of the crack, then off its fall onto the mud ----
      {
        const t = v - B.split;
        if (t > 0 && t < 6) for (let k = 0; k < 30; k++) {
          const R = rng(1600 + k), x = -16 + 32 * R();
          smoke.puff(x, LOW_Y + 0.3 + t * (1 + R()), QUAY + 8 + (R() - 0.5) * 1.5 - (k > 15 ? t * t * 1.6 : 0), 0.5 + t * 0.8, 0.5 * clamp(t / 0.15) * Math.exp(-t / 1.6), 0.55, 0, R());
        }
      }
      // ---- the last second: the deck ----
      const line = s.deckLine;
      if (line < 120000) {
        const j = s.j;
        W0.set(...j.C).normalize();
        const hM = j.cloud * 1000;
        deck.visible = true;
        // a big square in its plane, centred under the camera's view
        deck.position.copy(sh.camera.position).addScaledVector(W0, hM);
        deck.lookAt(sh.camera.position);
        const S = Math.max(4 * hM, 6000);
        deck.scale.set(S * 3, S * 3, 1);
        deck.renderOrder = 2;
      } else deck.visible = false;
      // the burning foot of the wall: rows of boiling fire-cloud puffs along the line where its deck meets the ground, on the side
      // toward you, hottest low down, smoke on top, rolling in toward you; taller than anything they reach
      if (false && line < 30000) {
        const H = 0.3 * line + 25, rows = 6, per = 44;
        for (let r = 0; r < rows; r++) for (let k = 0; k < per; k++) {
          const R = rng(1200 + r * 97 + k);
          const zz = -Math.max(line - 2 - (0.03 * line + 4) * R() - r * 0.01 * line, 3), xx = (k / (per - 1) * 2 - 1) * (-zz) * 0.55 + (R() - 0.5) * 0.05 * line;
          const base = Math.max(bedY(xx, zz), -zz < 32 ? LOW_Y : -16);
          const yy = base + H * (r + 0.4 * R()) / rows + 0.05 * line * Math.sin(av * 1.3 + k);
          const rad = (0.11 + 0.06 * R()) * line + 6;
          // (some of them dark smoke boiling up through the fire, so it has shape)
          const dark = R() < 0.28 + 0.1 * r;
          const heat = dark ? 0.12 : (1.6 - r * 0.28) * (0.75 + 0.45 * R());
          smoke.puff(xx, yy, zz, rad, 0.92 * smooth(30000, 14000, line) * smooth(40, 160, line), dark ? 0.08 : 0.15, Math.max(heat, 0.08), R() + av * 0.05);
        }
      }
    },
  };
  return api;
}
