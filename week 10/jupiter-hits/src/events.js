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
import { CAM0, EYE, CAFE, FOUNT, QUAY, LOW_Y, RULER, CRANE, CAR, STEP_TOP } from './layout.js';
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
  const SPL = [...HITS.map((h) => ({ t: h.t, x: h.x, z: h.z, big: 1.4 * h.big, hot: true }))];
  const CL = [];
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const addSplash = (sp) => { const R = rng(Math.floor(sp.t * 1000 + sp.x)); for (let k = 0; k < 36; k++) { const a = R() * 6.283, upA = 0.5 + R() * 0.9, v = (4 + R() * 12) * Math.sqrt(sp.big); CL.push({ sp, v: [Math.cos(a) * v * Math.cos(upA), v * Math.sin(upA), Math.sin(a) * v * Math.cos(upA)], s: (0.1 + R() * 0.45) * sp.big, w: [R() * 9, R() * 9, R() * 9] }); } };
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
        // where it meets the ground and the buildings: white-hot, boiling
        float hgt = vW.y;
        float edge = exp(-max(hgt, 0.0) / 60.0);
        float n = vn(vW.xz * 0.02 + vec2(0.0, uT * 3.0), 81) * 0.6 + vn(vW.xz * 0.07 - uT * 5.0, 82) * 0.4;
        c = mix(c, fireCol(clamp(0.55 + 0.5 * n, 0.0, 1.0)) * 1.1, edge * 0.85);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), deckMat);
  deck.frustumCulled = false; deck.visible = false;
  scene.add(deck);
  const W0 = new THREE.Vector3();
  // ---------------- lightning on Jupiter ----------------
  const LIT = Array.from({ length: 40 }, (_, i) => ({ t: 25.0 + i * 0.36 + R0() * 0.3, az: -16 + R0() * 32, el: 2 + R0() * 14, k: 0.6 + R0() * 0.8 }));

  // how far (m, along the ground straight ahead) the deck has reached at video time v
  const deckLine = (v) => { const T = storyT(v); const h = jupAt(v).cloud * 1000; return h / Math.sin(TH); };
  const api = {
    deckLine,
    frame(s) {
      const v = s.v, av = s.av, L = s.L, hz = s.hz;
      // ---- the ground shaking ----
      const q1 = v > B.quake1 ? Math.exp(-(v - B.quake1) / 1.4) * smooth(B.quake1, B.quake1 + 0.08, v) : 0;
      const q2 = v > B.quake2 ? 1.3 * Math.exp(-(v - B.quake2) / 2.0) * smooth(B.quake2, B.quake2 + 0.08, v) : 0;
      const rumble = 0.12 * smooth(12, 16, v) + 0.15 * smooth(26, 30, v) + 0.25 * smooth(B.fire, B.fire + 5, v);
      const crane = v > B.crane + 1.8 ? 0.5 * Math.exp(-(v - B.crane - 1.8) / 0.5) : 0;
      const car = v > B.slide + 2.3 ? 0.25 * Math.exp(-(v - B.slide - 2.3) / 0.4) : 0;
      const quake = clamp(q1 + q2 + rumble + crane + car, 0, 1.6);
      hz.quake = quake; hz.shake = 0.8 * quake; hz.camShake = 0.9 * quake * (v < V_SLOW ? 1 : 0.3);
      // the hits' flashes
      for (const h of HITS) { const t = v - h.t + 0.12; if (t > 0 && t < 0.6) L.hitFlash = Math.max(L.hitFlash, Math.exp(-t / 0.15) * 0.8); }
      if (v > B.fireball && v < B.fireball + 0.8) L.hitFlash = Math.max(L.hitFlash, 1.6 * Math.exp(-(v - B.fireball) / 0.18));
      L.exposure = 1.0 - 0.12 * smooth(B.fire, B.fire + 6, v);
      L.bloom = 0.3 + 0.12 * L.hitFlash;
      // the burning sky's light on everything
      L.fireI = 0.8 * smooth(B.fire - 1, B.fire + 7, v) + 0.9 * smooth(V_SLOW, T_END, v);
      // the last instant: the fire reaches the lens
      L.fill = smooth(T_END - 0.35, T_END + 0.02, v);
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
      if (props.car) { const b = props.car.userData.bar; b.getWorldPosition(tmp); const ph = Math.floor(av * 5) % 2; glows.add(tmp.x - 0.4, tmp.y + 0.1, tmp.z, 1.6, ph ? 0.1 : 2.2, 0.1, ph ? 2.6 : 0.2); glows.add(tmp.x + 0.4, tmp.y + 0.1, tmp.z, 1.6, ph ? 2.2 : 0.1, 0.1, ph ? 0.2 : 2.6); }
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
        const t2 = v - B.quake2;
        if (t2 > 0 && t2 < 3) for (let k = 0; k < 20; k++) { const R = rng(600 + k); const x = -10 + R() * 20; smoke.puff(x, -2.4 + t2 * 0.3, -9.6 + (R() - 0.5), 0.4 + t2 * 0.3, 0.3 * Math.exp(-t2 / 1.0) * clamp(t2 / 0.2), 0.55, 0, R()); }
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
          // its pieces fanning out and falling, glowing
          for (const h of HITS) {
            const tt = clamp(tb / (h.t - B.fireball));
            const a = new THREE.Vector3(h.x, LOW_Y - 8, h.z);
            const p = c.clone().lerp(a, Math.pow(tt, 0.8));
            const p0 = c.clone().lerp(a, Math.pow(Math.max(0, tt - 0.12), 0.8));
            if (tt < 1) streaks.add(p0, p, 2, 4, 1.6, 0.9, 0.4, 3, h.x, 0);
          }
        }
      }
      // ---- the hits in the mud: a flash, a fountain of mud, clods ----
      for (const sp of SPL) {
        const t = v - sp.t;
        if (t < 0 || t > 6) continue;
        const y0 = bedY(sp.x, sp.z);
        if (t < 0.5) glows.add(sp.x, y0 + 3, sp.z, 30 * sp.big, 2.4 * Math.exp(-t / 0.12), 1.5 * Math.exp(-t / 0.12), 0.7 * Math.exp(-t / 0.12));
        for (let k = 0; k < 22; k++) { const R = rng(900 + k + Math.floor(sp.x)); const a = clamp(t / 0.1) * Math.exp(-t / 1.6); const rr = (1.5 + t * 4 * R()) * sp.big; smoke.puff(sp.x + (R() - 0.5) * 6 * sp.big, y0 + rr * 0.6 + t * 3 * R() * sp.big, sp.z + (R() - 0.5) * 6 * sp.big, rr, 0.6 * a, 0.28, 0.3 * Math.exp(-t / 0.3), R()); }
      }
      let ci = 0;
      for (const c of CL) {
        const t = v - c.sp.t;
        if (t <= 0 || t > 5 || ci >= NC) continue;
        const y0 = bedY(c.sp.x, c.sp.z);
        const y = Math.max(y0 + 0.2, y0 + 0.5 + c.v[1] * t - 0.5 * G * t * t);
        e4.set(c.w[0] * t, c.w[1] * t, c.w[2] * t); q4.setFromEuler(e4);
        p4.set(c.sp.x + c.v[0] * t, y, c.sp.z + c.v[2] * t);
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
      // fires where the burning air has touched (along the deck's line, the last ~1.5 km before it reaches you)
      if (line < 4000) {
        for (let k = 0; k < 40; k++) {
          const R = rng(1200 + k);
          const zz = -(line - 8 - R() * 50), xx = (R() - 0.5) * (-zz) * 0.95;
          fire.add(xx, bedY(xx, zz), zz, 30 + R() * 40, 40 + R() * 80, 1.2, R());
        }
      }
    },
  };
  return api;
}
