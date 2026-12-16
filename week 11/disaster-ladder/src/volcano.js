// Stop 4, VOLCANO: the day goes dark. A volcano on an island 4.2 km across the bay is erupting (a black ash column and a roof of ash
// over the whole sky, red-orange glow from the vent), seen at the end of the avenue. Glowing rocks arc down out of the column and land
// around you (sparks, a lava glow, flames; the first lands ~10 m away at 1.5 s, the last 1.7 m from you), grey ash falls like snow
// and coats the street, the palms and cars catch fire from the rocks, and a wall of ash (the blast cloud) rolls over the bay and up the
// avenue at 300 mph (a billowing wall shader far out, rows of dark puffs lit orange from below when it is on you). Lit from the vent:
// the crowd is rim-lit against the glow.
import * as THREE from 'three';
import { CAM0, YOU, TREES, groundY, SEA_Y, QUAY } from './layout.js';
import { PEOPLE, posAt } from './people.js';
import { ashFront } from './timeline.js';
import { smooth, clamp, lerp, rng } from './util.js';

const NOISE = /* glsl */ `
  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
`;
export const ISLAND = { x: 250, z: -4200, h: 950 };

export function makeVolcano(scene, sh) {
  const { glows, smoke, fire, streaks, city, sky2 } = sh;
  // ---- the island ----
  const prof = [];
  const R0 = rng(41);
  for (let i = 0; i <= 26; i++) {
    const u = i / 26;
    const r = i < 24 ? lerp(2300, 170, Math.pow(u / (24 / 26), 0.82)) : lerp(170, 90, (u - 24 / 26) / (2 / 26));
    const y = i < 24 ? ISLAND.h * Math.pow(u / (24 / 26), 1.15) : ISLAND.h - 36 * (u - 24 / 26) / (2 / 26);
    prof.push(new THREE.Vector2(r, y));
  }
  prof.push(new THREE.Vector2(40, ISLAND.h - 60));
  const geo = new THREE.LatheGeometry(prof, 72);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x); const k = 1 + 0.1 * Math.sin(a * 5 + y * 0.01) + 0.06 * Math.sin(a * 11 + 2) + 0.03 * Math.sin(y * 0.03 + a * 3); p.setXYZ(i, x * k, y + 22 * Math.sin(a * 7 + y * 0.02) * Math.min(1, y / 200), z * k); } geo.computeVertexNormals(); }
  const IU = { uT: { value: 0 }, uGlow: { value: 1 }, uHaze: { value: new THREE.Color(0.3, 0.13, 0.07) } };
  const imesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: IU,
    vertexShader: /* glsl */ `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = position; vN = normalize(normalMatrix * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform float uGlow; uniform vec3 uHaze; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      ${NOISE}
      void main(){
        float a = atan(vP.z, vP.x), h = vP.y / ${ISLAND.h.toFixed(1)};
        float n = fbm(vec3(a * 5.0, h * 9.0, 2.0)), n2 = fbm(vec3(a * 18.0, h * 30.0, 6.0));
        vec3 rock = mix(vec3(0.035, 0.03, 0.028), vec3(0.12, 0.1, 0.09), n * 0.7 + n2 * 0.3);
        // lava running down the flanks from the crater: bright threads that cool lower down
        float thread = smoothstep(0.62, 0.8, fbm(vec3(a * 14.0 + sin(h * 6.0 + uT * 0.2) * 0.6, h * 3.0 - uT * 0.05, 9.0)));
        float lava = thread * smoothstep(0.25, 0.97, h) * (0.6 + 0.8 * n2);
        vec3 e = mix(vec3(1.5, 0.35, 0.05), vec3(3.2, 1.6, 0.4), smoothstep(0.7, 1.0, h)) * lava * uGlow;
        e += vec3(2.0, 0.7, 0.15) * smoothstep(0.93, 1.0, h) * uGlow;
        float dist = length(vW - cameraPosition);
        vec3 c = rock * 0.8 + e;
        c = mix(c, uHaze, (1.0 - exp(-dist / 9000.0)) * 0.5);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  imesh.position.set(ISLAND.x, SEA_Y, ISLAND.z);
  imesh.frustumCulled = false; imesh.visible = false;
  scene.add(imesh);

  // ---- the ash wall (far out) ----
  // an opaque billowing face across the street (cauliflower lumps lit from above by the orange sky, a ragged rounded top, a glowing
  // foot) just behind the rows of puffs at its front: whatever it has reached is gone behind it
  const WU = { uT: { value: 0 }, uB: { value: 10 }, uLight: { value: new THREE.Color(1.0, 0.45, 0.16) } };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms: WU, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform float uB; uniform vec3 uLight; varying vec2 vUv; varying vec3 vW;
      ${NOISE}
      float cauli(vec3 p) { float s = 0.0, a = 0.6; for (int i = 0; i < 4; i++) { float n = 1.0 - abs(2.0 * n3(p) - 1.0); s += a * n * n; p = p * 2.1 + 3.7; a *= 0.5; } return s; }
      void main(){
        float t = vUv.y;
        // billows rolling up its face
        vec3 P = vec3(vW.x / uB, vW.y / uB - uT * 0.35, uT * 0.15);
        float h = cauli(P);
        // the ragged, rounded top: big domes along it
        float topT = 0.8 + 0.14 * sin(vW.x / (uB * 3.1) + 1.0) * cos(vW.x / (uB * 5.3)) + 0.1 * (cauli(vec3(vW.x / (uB * 1.6), uT * 0.1, 4.0)) - 0.45);
        if (t > topT) discard;
        float e = 0.08;
        float hx = cauli(P + vec3(e, 0.0, 0.0)) - h, hy = cauli(P + vec3(0.0, e, 0.0)) - h;
        vec3 N = normalize(vec3(-hx * 15.0, -hy * 15.0 + 0.25 * smoothstep(topT - 0.15, topT, t) * 3.0, 1.0));
        float lit = max(dot(N, normalize(vec3(0.15, 0.85, 0.5))), 0.0);
        vec3 c = mix(vec3(0.018, 0.016, 0.015), vec3(0.4, 0.3, 0.22), pow(lit, 1.4) * (0.35 + 0.8 * h));
        c += uLight * 0.3 * lit * smoothstep(topT - 0.25, topT, t);
        // the fires in the street light its underside
        c += vec3(0.5, 0.2, 0.06) * max(-N.y, 0.0) * smoothstep(0.55, 0.0, t);
        // the glowing foot (hot ash and rock churning along the ground)
        c += vec3(1.5, 0.5, 0.12) * smoothstep(0.22, 0.0, t) * (0.25 + 0.75 * h) * 0.55;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  wall.frustumCulled = false; wall.visible = false;
  scene.add(wall);

  // ---- the rocks ----
  const CRATER = new THREE.Vector3(ISLAND.x, SEA_Y + ISLAND.h, ISLAND.z);
  const clearSpot = (tx, tz, t, minD = 1.5) => {
    // the nearest spot to (tx, tz) with nobody within minD at the moment of landing (nobody is hit)
    for (let r = 0; r < 9; r += 0.5) for (let a = 0; a < 6.283; a += 0.6) {
      const x = tx + Math.cos(a) * r, z = tz + Math.sin(a) * r;
      if (Math.hypot(x - YOU.x, z - YOU.z) < 1.5 || Math.hypot(x - CAM0.x, z - CAM0.z) < 3) continue;
      if (TREES.some((q) => Math.hypot(x - q.x, z - q.z) < 1.2)) continue;
      let ok = true;
      for (const p of PEOPLE) { const pa = posAt(p, 3, t); if (pa.vis && (pa.x - x) ** 2 + (pa.z - z) ** 2 < minD * minD) { ok = false; break; } }
      if (ok) return [x, z];
    }
    return [tx, tz];
  };
  const SPEC = [[0.55, -3.2, -7], [0.95, 3.4, -5], [1.5, 1.4, -9], [1.85, -2.6, -3], [2.3, -5.5, -26], [2.9, 4.0, -16], [3.6, -2.0, -40], [4.2, 1.9, -4], [4.8, -6.5, -12], [5.3, 6.2, -30], [5.9, 0.8, 0.2], [6.5, -3.4, -20], [7.0, 3.6, -8]];
  const BOMBS = SPEC.map(([t, x, z], i) => { const [bx, bz] = clearSpot(x, z, t); return { t, x: bx, z: bz, Tf: 2.2 + 0.2 * (i % 3), seed: i * 0.173 + 0.1, near: true }; });
  { const r = rng(606); for (let i = 0; i < 16; i++) BOMBS.push({ t: 0.6 + r() * 6.4, x: (r() - 0.5) * 60, z: -50 - r() * 80, Tf: 2.4 + r() * 0.6, seed: r(), near: false }); }
  const bombPath = (b, u, out) => {
    const L = new THREE.Vector3(b.x, groundY(b.z), b.z), P1 = new THREE.Vector3(b.x + 40, 1400, b.z - 330);
    const a = (1 - u) * (1 - u), c = 2 * u * (1 - u), d = u * u;
    return out.set(CRATER.x * a + P1.x * c + L.x * d, CRATER.y * a + P1.y * c + L.y * d, CRATER.z * a + P1.z * c + L.z * d);
  };
  const hit = new Set();
  BOMBS.forEach((b) => { if (!b.near) return; let best = -1, bd = 3.2; TREES.forEach((q, i) => { const d = Math.hypot(q.x - b.x, q.z - b.z); if (d < bd) { bd = d; best = i; } }); b.tree = best; });
  // ash falling past you
  const FLAKES = Array.from({ length: 300 }, () => { const r = Math.random; return null; });
  { const r = rng(61); for (let i = 0; i < FLAKES.length; i++) FLAKES[i] = { d: 3 + 46 * Math.pow(r(), 1.6), l: r() * 2 - 1, ph: r(), sw: r() * 6 }; }
  const A = new THREE.Vector3(), B = new THREE.Vector3();

  return {
    frame(s, sh) {
      if (!s) { imesh.visible = false; wall.visible = false; return; }
      const { lv } = s, L = s.L, hz = s.hz;
      const d = ashFront(lv);
      // the dark, the vent's red light from ahead, the ash on everything
      const dark = smooth(0, 2.5, lv);
      L.sunAz = 2; L.sunEl = 11; L.sunCol = new THREE.Color(1.0, 0.42, 0.14); L.sunI = (1.1 + 0.25 * Math.sin(lv * 7) * Math.sin(lv * 3.1)) * (1 - 0.3 * smooth(6.5, 8, lv));
      // (dark, but the street and the people stay readable: a warm fill and a higher exposure)
      L.hemiI = lerp(1.15, 0.95, dark); L.hemiSky = new THREE.Color(0.5, 0.36, 0.3); L.hemiGnd = new THREE.Color(0.36, 0.2, 0.14);
      L.exposure = 1.55;
      L.ash = 0.72 * smooth(1.2, 7.0, lv);
      L.smokeLight = new THREE.Color(0.8, 0.7, 0.65);
      L.hi = new THREE.Color(0.02, 0.018, 0.018); L.lo = new THREE.Color(0.35, 0.15, 0.07);
      // lightning in the ash
      const fl = Math.max(Math.exp(-Math.abs(lv - 2.6) / 0.07), 0.8 * Math.exp(-Math.abs(lv - 2.72) / 0.05), Math.exp(-Math.abs(lv - 4.5) / 0.08), 0.8 * Math.exp(-Math.abs(lv - 6.2) / 0.07));
      L.flash = 0.22 * fl; L.flashDir.set(0.1, 0.9, -0.4).normalize(); L.flashCol.set(0.8, 0.85, 1);
      L.blur = 0; L.bloom = 0.3;
      hz.camShake = 0.12 + 0.2 * smooth(5, 8, lv);
      // the sky: the column, the roof
      const u2 = sky2.uniforms;
      u2.uVolc.value = smooth(0, 1.5, lv); u2.uAsh.value = 0.5 + 0.5 * smooth(0.5, 5.5, lv); u2.uGlow.value = 1.0;
      u2.uVolcAz.value = Math.atan2(ISLAND.x - CAM0.x, ISLAND.z * -1 + CAM0.z) * 180 / Math.PI;
      u2.uVolcEl.value = Math.atan2(ISLAND.h - 2.75 - 23, Math.hypot(ISLAND.x - CAM0.x, ISLAND.z - CAM0.z)) * 180 / Math.PI;
      u2.uCov.value = 0.0; u2.uRainBand.value = 0;
      // the island
      imesh.visible = true; IU.uT.value = lv;
      // the wall: an opaque billowing face behind the rows of puffs at its front (late()); seen the whole way, bigger every second
      {
        const sp = Math.max(3.2, 0.075 * d), X = Math.max(24, 0.45 * d), Hc = 50 + 0.15 * d, dd = Math.max(d, 1.5);
        wall.visible = true;
        wall.position.set(CAM0.x, groundY(Math.min(CAM0.z - dd, CAM0.z)) - 1, CAM0.z - dd - 1.2 * sp);
        wall.scale.set(2 * X * 1.4, Hc, 1);
        WU.uT.value = lv; WU.uB.value = Math.max(4, 0.07 * d + 3);
      }
      // the last moment: the ash is on you (only the last ~0.3 s)
      const close = smooth(9, 0, d);
      L.fill = 0.7 * close; L.fillCol = new THREE.Color(0.22, 0.16, 0.12);
      L.dim = 0.1 * close;
      for (const b of BOMBS) if (b.near && b.tree >= 0) city.treeBurn[b.tree] = Math.max(city.treeBurn[b.tree], 0.9 * smooth(b.t + 0.2, b.t + 2.2, lv));
      hz.bombTimes = BOMBS.filter((b) => b.near).map((b) => b.t);
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s, d = ashFront(lv);
      // ---- rocks in the air, and where they land ----
      for (const b of BOMBS) {
        const age = lv - (b.t - b.Tf);
        if (age < 0) continue;
        const u = age / b.Tf;
        if (u < 1) {
          const p = bombPath(b, Math.pow(u, 1.25), A), q = bombPath(b, Math.max(0, Math.pow(u, 1.25) - 0.075), B);
          const dist = p.distanceTo(sh.camera.position);
          const w = clamp(4200 / dist, 3, 12), k = b.near ? 1 : 0.7;
          streaks.add(q, p, w * 0.3, w, 3.2 * k, 1.5 * k, 0.5 * k, 3, b.seed, 0);
          glows.add(p.x, p.y, p.z, clamp(dist * 0.012, 1.5, 14), 3.4 * k, 1.5 * k, 0.4 * k);
        } else {
          const t = lv - b.t;
          const gy = groundY(b.z);
          const fl = Math.exp(-t / 0.35);
          glows.add(b.x, gy + 0.6, b.z, b.near ? 9 : 14, 4 * fl, 2 * fl, 0.6 * fl);
          const lifeK = smooth(10, 3, t);
          glows.add(b.x, gy + 0.5, b.z, b.near ? 1.6 : 4, 3.2 * lifeK, 1.2 * lifeK, 0.25 * lifeK);
          if (b.near) {
            for (let k = 0; k < 28; k++) {
              const r = rng(1000 + k + Math.round(b.seed * 100)), a = r() * 6.283, sp = 2 + r() * 8, life = 0.6 + r() * 0.7;
              if (t > life) continue;
              const x = b.x + Math.cos(a) * sp * t, y = gy + 0.5 + (3 + r() * 8) * t - 4.9 * t * t, z = b.z + Math.sin(a) * sp * t;
              if (y < gy) continue;
              glows.add(x, y, z, 0.16, 3.2 * (1 - t / life), 1.4 * (1 - t / life), 0.4 * (1 - t / life));
            }
            const f = smooth(0, 0.4, t) * smooth(8, 3, t);
            fire.add(b.x, gy + 0.2, b.z, 1.3, 1.6 + 0.7 * Math.sin(lv * 9 + b.seed * 20), f, b.seed);
            for (let k = 0; k < 3; k++) { const T = 2.6, age2 = (t + k * T / 3) % T; smoke.puff(b.x + 0.3 * age2, gy + 1 + 2.4 * age2, b.z, 0.5 + 0.9 * age2, 0.5 * (1 - age2 / T) * smooth(0, 0.5, t), 0.12, 0.2, (b.seed + k * 0.3) % 1); }
          }
        }
        if (b.near && b.tree >= 0 && lv > b.t + 0.2) {
          const tr = TREES[b.tree], f = smooth(b.t + 0.2, b.t + 0.8, lv);
          for (let k = 0; k < 6; k++) { const a = k * 1.0 + tr.seed * 6, rr = tr.r * (k % 2 ? 0.8 : 0.35); fire.add(tr.topX + Math.cos(a) * rr, tr.topY - 0.5 - (k % 2) * 0.5, tr.topZ + Math.sin(a) * rr, tr.r * 1.3, (3.4 + 2.2 * f) * (0.8 + 0.3 * Math.sin(lv * 3 + k + tr.seed * 9)), f, tr.seed + k * 0.11); }
          glows.add(tr.topX, tr.topY, tr.topZ, 6, 2.4 * f, 0.9 * f, 0.2 * f);
        }
      }
      // ---- ash falling like snow ----
      const kA = smooth(0, 1.5, lv);
      for (const f of FLAKES) {
        const T = 5.5, u = ((lv / T + f.ph) % 1 + 1) % 1;
        const z = CAM0.z - f.d, x = CAM0.x + f.l * (0.42 * f.d + 0.8) + Math.sin(lv * 1.3 + f.sw) * 0.6, y = groundY(z) + 14 * (1 - u) + 0.1;
        glows.add(x, y, z, 0.05 + 0.02 * (f.sw % 1), 0.7 * kA, 0.62 * kA, 0.52 * kA);
      }
      // ---- the blast cloud: a billowing wall of grey-brown ash rolling at you, its foot glowing; rows of puffs sized to their
      // distance, so it reads at 500 m over the bay and at 10 m in the crowd; it covers whatever it has reached ----
      {
        const zf = CAM0.z - d;                                     // world z of its front
        const sp = Math.max(3.2, 0.075 * d);                       // puff spacing (m)
        const X = Math.max(24, 0.45 * d);                          // half-width it is drawn over
        const Hc = 50 + 0.15 * d;                                  // its height (its top in view until it is close)
        const cap = Math.min(Hc, 4 + Math.tan(42 * Math.PI / 180) * (d + 6));   // (no puffs above the top of the frame)
        const nx = Math.ceil(2 * X / sp), ny = Math.ceil(cap / (sp * 0.8));
        for (let row = 0; row < 2; row++) for (let iy = 0; iy < ny; iy++) for (let ix = 0; ix < nx; ix++) {
          const r = rng(5000 + row * 977 + iy * 131 + ix);
          const a = r(), b = r(), c = r(), e2 = r();
          const x = CAM0.x - X + (ix + 0.5 + 0.6 * (a - 0.5)) * (2 * X / nx);
          let y = (iy + 0.4 + 0.5 * b) * sp * 0.8;
          // the front billows: each puff rolls forward and up and back
          const roll = lv * (0.9 + 0.5 * c) + e2 * 6.283;
          let z = zf - row * sp * 0.75 - sp * 0.3 * (1 + Math.sin(roll)) + 0.25 * sp * Math.sin(x * 0.05 + iy);
          y += 0.25 * sp * Math.cos(roll);
          // its top is ragged and rounded (lower toward the sides)
          const topH = cap * (0.82 + 0.18 * Math.sin(x * 0.021 + 1.3) * Math.cos(x * 0.047)) * (1 - 0.25 * smooth(0.5, 1, Math.abs(x - CAM0.x) / X));
          if (y > topH || z > CAM0.z + 1) continue;
          const gy = groundY(Math.min(z, CAM0.z));
          const hy = y / Math.max(topH, 1);
          const rad = sp * (0.85 + 0.35 * c);
          // dark grey-brown (it reads as a wall against the orange sky and the lit street, not as fog), its foot glowing
          const shade = 0.1 + 0.08 * (1 - row / 3) + 0.06 * hy + 0.06 * (a - 0.5);
          const glow = 0.35 * smooth(0.3, 0, hy) * (0.6 + 0.4 * Math.sin(roll * 2));
          smoke.puff(x, gy + y + rad * 0.3, z, rad, 0.95 * smooth(0, 0.3, lv), shade, glow, (a + b) % 1);
        }
      }
    },
  };
}
