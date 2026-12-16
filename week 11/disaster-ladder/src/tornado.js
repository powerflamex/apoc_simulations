// Stop 2, TORNADO: a wedge funnel already on the avenue 36 m from the camera (left of the middle), coming up the street toward you
// (14 m from the camera, 7 m from you, at the end). Drawn as a real object in the street: a lathe funnel with a swirling dark
// condensation skin (translucent at its edge), a dusty skirt of dark puffs at its foot, and a cloud of debris orbiting it (boards,
// roof sheets, signs, trash cans, cartons) with a few pieces flung over your head. It takes the palms on the neutral ground (they
// bend toward it, crowns whipping), folds the lamp posts, throws the streetcar round it and four cars (traffic.js FLIGHTS).
// The light is green-grey, the rain thin and slanted; two flashes of lightning show it from inside.
import * as THREE from 'three';
import { CAM0, TREES, LAMPS, STREETCAR, groundY } from './layout.js';
import { funnelAt } from './traffic.js';
import { smooth, clamp, lerp, rng } from './util.js';

const HF = 80;
const NOISE = /* glsl */ `
  float h13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h13(i), h13(i + vec3(1,0,0)), f.x), mix(h13(i + vec3(0,1,0)), h13(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h13(i + vec3(0,0,1)), h13(i + vec3(1,0,1)), f.x), mix(h13(i + vec3(0,1,1)), h13(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
`;

export function makeTornado(scene, sh) {
  const { smoke, glows, city, streetcar } = sh;
  // ---- the funnel ----
  const prof = [];
  for (let i = 0; i <= 40; i++) { const h = (i / 40) * HF; prof.push(new THREE.Vector2(5.5 + 22 * Math.pow(h / HF, 1.3) + 0.0, h)); }
  const geo = new THREE.LatheGeometry(prof, 56);
  const U = { uT: { value: 0 }, uLight: { value: new THREE.Color(0.5, 0.55, 0.45) }, uFlash: { value: 0 }, uHF: { value: HF } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `uniform float uT; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      void main() {
        vec3 p = position; float k = p.y / ${HF.toFixed(1)};
        p.xz += vec2(sin(uT * 0.6 + p.y * 0.045), cos(uT * 0.5 + p.y * 0.05)) * k * k * 7.0;
        vP = p; vN = normalMatrix * normal;
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uLight; uniform float uFlash; uniform float uHF; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      ${NOISE}
      void main() {
        float a = atan(vP.z, vP.x), h = vP.y;
        float spin = uT * (5.5 - 3.5 * h / uHF);
        float n1 = fbm(vec3(cos(a + spin) * 2.2 + 3.0, sin(a + spin) * 2.2, h * 0.08 - uT * 0.9));
        float n2 = fbm(vec3(cos(a * 2.0 - spin * 1.4) * 1.8, sin(a * 2.0 - spin * 1.4) * 1.8, h * 0.15 + 7.0 + uT * 0.3));
        float body = n1 * 0.6 + n2 * 0.4;
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float rim = pow(1.0 - abs(dot(N, V)), 1.3);
        float alpha = clamp(0.95 - 0.62 * rim * (0.4 + 0.9 * body) + 0.15 * (body - 0.5), 0.0, 1.0);
        alpha *= smoothstep(0.0, 5.0, h) * (1.0 - smoothstep(uHF - 14.0, uHF, h)) * smoothstep(1.5, 6.0, distance(vW, cameraPosition));
        // (when it is close, its near wall thins so the street and the people show through it; seen from inside, thinner still)
        alpha *= mix(0.28, 1.0, smoothstep(12.0, 36.0, distance(vW, cameraPosition))) * (gl_FrontFacing ? 1.0 : 0.6);
        // dark grey-green, paler in the lit folds and at the rim, streaked by the spin
        vec3 c = mix(vec3(0.045, 0.05, 0.045), vec3(0.34, 0.37, 0.32), smoothstep(0.3, 0.75, body) * (0.35 + 0.65 * rim));
        c *= 0.6 + 0.8 * smoothstep(0.25, 0.8, n2);
        c = c * (0.45 + uLight) + vec3(0.55, 0.62, 0.8) * uFlash * (0.2 + 0.6 * body);
        c += vec3(0.1, 0.09, 0.06) * smoothstep(14.0, 0.0, h) * (0.5 + body);     // dust up its foot
        gl_FragColor = vec4(c, alpha);
      }`,
  });
  const funnel = new THREE.Mesh(geo, mat);
  funnel.frustumCulled = false; funnel.renderOrder = 4; funnel.visible = false;
  scene.add(funnel);

  // ---- the debris ----
  const R = rng(5150);
  const N = 240;
  const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), N);
  bits.frustumCulled = false; bits.castShadow = false; bits.visible = false;
  scene.add(bits);
  const BCOL = [0x4a4038, 0x6a5a4a, 0x8a7a66, 0xd8d2c4, 0xa8a8a8, 0x9a3a2a, 0x5a6a7a, 0xe8e2d2, 0x7a6a50, 0x3a3a3c];
  const BITS = Array.from({ length: N }, (_, i) => {
    const kind = R();
    const s = kind < 0.35 ? [1.6 + R() * 2.6, 0.14, 0.3 + R() * 0.3]                       // boards
      : kind < 0.6 ? [1.6 + R() * 2.4, 1.2 + R() * 2.2, 0.08]                               // sheets of roofing and signs
        : kind < 0.8 ? [0.5 + R() * 0.5, 0.5 + R() * 0.6, 0.5 + R() * 0.5]                  // cartons, cans
          : [0.25, 0.25, 0.25];
    return { r0: 4 + R() * 17, h0: Math.pow(R(), 1.5) * 52 + 0.5, th0: R() * 6.283, w: 2.4 + R() * 1.8, s, rot: [R() * 6, R() * 6, R() * 6], spin: [(R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 9],
      tOn: R() * 2.6, flung: i < 48, tFling: 2.4 + R() * 5.0, dir: [(R() - 0.5) * 7 - 1.5, 4 + R() * 6, 17 + R() * 14], y0: 9 + R() * 14 };
  });
  { const c = new THREE.Color(); BITS.forEach((b, i) => bits.setColorAt(i, c.set(BCOL[i % BCOL.length]))); bits.instanceColor.needsUpdate = true; }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // where the funnel's axis is at height h (it leans with the same sway as the skin)
  const axis = (lv, h, out) => {
    const f = funnelAt(lv), k = h / HF;
    out.x = f.x + Math.sin(lv * 0.6 + h * 0.045) * k * k * 7.0; out.z = f.z + Math.cos(lv * 0.5 + h * 0.05) * k * k * 7.0; out.y = groundY(f.z) + h; return out;
  };
  const ax = { x: 0, y: 0, z: 0 };
  const SC = STREETCAR;

  return {
    frame(s, sh) {
      if (!s) { funnel.visible = false; bits.visible = false; return; }
      const { lv } = s, L = s.L, hz = s.hz;
      const f = funnelAt(lv);
      funnel.visible = true; bits.visible = true;
      funnel.position.set(f.x, groundY(f.z), f.z);
      U.uT.value = lv + 3.0;
      // lightning twice, to show the funnel from inside the cloud
      const fl = Math.max(Math.exp(-Math.abs(lv - 2.2) / 0.09) * 0.8, Math.exp(-Math.abs(lv - 4.9) / 0.1), Math.exp(-Math.abs(lv - 4.98) / 0.05) * 0.8);
      L.flash = 0.28 * fl; L.flashDir.set(-0.3, 0.8, -0.5).normalize();
      U.uFlash.value = fl; U.uLight.value.set(0.55, 0.62, 0.5).multiplyScalar(0.8 + 0.4 * smooth(0, 3, lv));
      sh.sky2.uniforms.uGreen.value = 0.85;
      L.rain = 0.32; L.ab = 0.1 * smooth(2, 7, lv);
      L.smokeLight = new THREE.Color(1.2, 1.3, 1.1);
      L.hemiI = 1.35; L.sunI = 0.8;
      hz.camShake = 0.12 + 0.45 * smooth(1, 7.5, lv);
      // the wind: palms and lamp posts lean toward the funnel, crowns whipping
      TREES.forEach((t, i) => {
        const dx = f.x - t.x, dz = f.z - t.z, d = Math.hypot(dx, dz), w = smooth(44, 7, d) * smooth(0, 1.5, lv);
        if (w <= 0) return;
        const flut = 0.07 * Math.sin(lv * 9 + t.seed * 20) * w;
        city.treeBend[2 * i] = (dx / d) * (0.22 + 0.95 * w) * w + flut; city.treeBend[2 * i + 1] = (dz / d) * (0.22 + 0.95 * w) * w + flut * 0.6;
      });
      LAMPS.forEach((l, k) => {
        const dx = f.x - l.x, dz = f.z - l.z, d = Math.hypot(dx, dz), w = smooth(40, 8, d) * smooth(0, 1.2, lv);
        if (w <= 0) return;
        city.lampBend[2 * k] = (dx / d) * (0.1 + 1.05 * w) * w; city.lampBend[2 * k + 1] = (dz / d) * (0.1 + 1.05 * w) * w;
      });
      // the streetcar: rocks, then goes up round the funnel
      {
        const t = lv - 0.7, gy = groundY(SC.z) + 0.1, rx0 = Math.atan((groundY(SC.z - 1) - groundY(SC.z + 1)) / 2);
        if (t > 0) {
          const lift = Math.max(0, t - 0.8), k = smooth(0, 1.3, t);
          const toX = (f.x - SC.x) * 0.85 * smooth(0.6, 3.4, t), toZ = (f.z - SC.z) * 0.5 * smooth(0.6, 3.4, t) + 2.5 * lift;
          hz.sc = { x: SC.x + toX, y: gy + 3.4 * lift * lift, z: SC.z + toZ, rx: rx0 + 0.22 * k * Math.sin(lv * 5) + 0.35 * lift, ry: 0.55 * lift, rz: 0.25 * k + 0.95 * lift };
          if (lift > 3.5) hz.sc.y = -400;
        }
      }
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s;
      const f = funnelAt(lv);
      // ---- the dusty skirt at the foot: dark puffs turning round it ----
      const on = smooth(0, 0.8, lv);
      for (let k = 0; k < 34; k++) {
        const a = k * 2.399 + lv * (2.2 - 0.04 * (k % 7)), r = 6 + 8 * ((k * 0.37) % 1), hh = 1 + 9 * ((k * 0.61) % 1);
        smoke.puff(f.x + Math.cos(a) * r, groundY(f.z) + hh, f.z + Math.sin(a) * r * 0.8, 3.2 + 3.6 * ((k * 0.29) % 1), 0.8 * on, 0.1 + 0.2 * ((k * 0.43) % 1), 0, (k * 0.173) % 1);
      }
      // ---- the debris ----
      BITS.forEach((b, i) => {
        const age = lv - b.tOn;
        if (age < 0) { bits.setMatrixAt(i, zero); return; }
        let x, y, z;
        if (b.flung && lv > b.tFling) {
          // flung out of the top of the cloud and over your head
          const t = lv - b.tFling;
          axis(b.tFling, b.y0, ax);
          x = ax.x + b.dir[0] * t; z = ax.z + b.dir[2] * t; y = ax.y + b.dir[1] * t - 3.0 * t * t;
          if (y < groundY(z) + 5.5 && z > CAM0.z - 30) y = Math.max(y, groundY(z) + 5.5);     // (nothing passes through people)
          if (z > CAM0.z + 25 || y < groundY(z) + 0.2) { bits.setMatrixAt(i, zero); return; }
        } else {
          const rise = smooth(0, 2.2, age);
          const h = b.h0 * rise + 0.5;
          const th = b.th0 + b.w * (lv + 3) * (1.0 - 0.4 * (h / HF));
          const r = (b.r0 + 20 * (h / HF)) * (0.85 + 0.15 * Math.sin(lv + i));
          axis(lv, h, ax);
          x = ax.x + Math.cos(th) * r; z = ax.z + Math.sin(th) * r * 0.85; y = ax.y;
          if (z > CAM0.z - 3.5) z = CAM0.z - 3.5 - 0.0 * i;
        }
        e4.set(b.rot[0] + lv * b.spin[0], b.rot[1] + lv * b.spin[1], b.rot[2] + lv * b.spin[2]);
        const sz = (b.flung && lv > b.tFling ? 0.4 : 1) * (z > CAM0.z - 16 ? 0.7 : 1);
        m4.compose(p4.set(x, y, z), q4.setFromEuler(e4), s4.set(b.s[0] * sz, b.s[1] * sz, b.s[2] * sz));
        bits.setMatrixAt(i, m4);
      });
      bits.instanceMatrix.needsUpdate = true;
    },
  };
}
