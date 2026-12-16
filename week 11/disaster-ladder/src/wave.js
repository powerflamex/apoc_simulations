// The wave and the sea. One water material for both.
//   The wave: a breaking wall, an extruded cross-section (in units of its height H) swept across the view: a long high
//   plateau of water behind, the crest, a lip that curls over (curl 0: a tumbling bore of white water, as at 3 ft; 1: a
//   plunging lip, as the big ones), a concave face and a churning white toe that runs over the ground. Rebuilt on the
//   CPU every frame (rows of vertices fanned out from the camera, so the frame is always covered), riding on the
//   ground / sea under it. A little lower toward the frame's edges, so its shape reads (timeline.js says so honestly).
//   The sea: the drawn-back water out past the flats, a flat plane at SEA with small waves.
import * as THREE from 'three';
import { groundY as groundZ, SEA_Y, QUAY } from './layout.js';
// this street: the avenue's ground in z, and past the quay the sea floor (a shelf falling away from the quay; ground.js draws it)
const bedY = (z) => Math.max(SEA_Y - 1.5 - 0.028 * Math.max(-z - 120, 0), -70);
const groundY = (x, z) => (z > QUAY + 0.5 ? groundZ(z) : bedY(z));
const SEA = SEA_Y, WALL_Z = 1e9;
import { lerp, clamp, smooth } from './util.js';

// cross-section control points [along (toward you, H units; the toe at 0.42), up (H units), foam]
const BORE = [[-1.6, 0.66, 0.55], [-1.0, 0.76, 0.6], [-0.5, 0.9, 0.75], [-0.2, 0.98, 0.9], [0.0, 1.0, 1], [0.08, 0.93, 1], [0.13, 0.82, 1],
  [0.17, 0.7, 1], [0.2, 0.58, 1], [0.24, 0.42, 1], [0.3, 0.24, 1], [0.37, 0.1, 1], [0.42, 0.0, 1], [0.5, -0.08, 1]];
const PLUNGE = [[-1.6, 0.7, 0.3], [-1.0, 0.8, 0.35], [-0.55, 0.93, 0.5], [-0.22, 1.0, 0.75], [0.04, 0.985, 0.9], [0.24, 0.9, 0.95], [0.36, 0.78, 1],
  [0.24, 0.69, 0.5], [0.05, 0.6, 0.1], [0.06, 0.42, 0.06], [0.15, 0.22, 0.2], [0.29, 0.08, 0.8], [0.42, 0.0, 1], [0.5, -0.08, 1]];
const NF = 72, NB = 26, NL = 230;
const NP = NB + NF;
const BETA = 0.62;                      // the rows fan out this far either side of straight ahead (rad)

function catmull(P, n) {
  // resample a polyline of [a, y, f] with Catmull-Rom by arc length into n points (also returns arc length in H units)
  const dense = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    for (let k = 0; k < 24; k++) {
      const t = k / 24, t2 = t * t, t3 = t2 * t;
      const c = (j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3);
      dense.push([c(0), c(1), lerp(p1[2], p2[2], t)]);
    }
  }
  dense.push(P[P.length - 1].slice());
  const L = [0];
  for (let i = 1; i < dense.length; i++) L.push(L[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const out = [];
  for (let k = 0; k < n; k++) {
    const s = (k / (n - 1)) * L[L.length - 1];
    let j = 1;
    while (j < L.length - 1 && L[j] < s) j++;
    const u = (s - L[j - 1]) / Math.max(1e-9, L[j] - L[j - 1]);
    out.push([lerp(dense[j - 1][0], dense[j][0], u), lerp(dense[j - 1][1], dense[j][1], u), lerp(dense[j - 1][2], dense[j][2], u), s]);
  }
  return out;
}

const NOISE = /* glsl */ `
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
  float fbm2(vec2 p) { float a = 0.5, s = 0.0; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = m * p + 3.7; a *= 0.5; } return s; }
`;

export function makeWaterMaterial() {
  const C = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
  const uniforms = {
    uSun: { value: new THREE.Vector3(0, 0.6, 0.8).normalize() }, uSunC: C(1, 0.96, 0.9), uAmb: C(0.45, 0.55, 0.7),
    uTop: C(0.2, 0.42, 0.8), uHor: C(0.7, 0.8, 0.9), uHaze: C(0.78, 0.84, 0.9), uHazeK: { value: 0.00003 },
    uT: { value: 0 }, uH: { value: 1 }, uFoamK: { value: 1 }, uMud: { value: 0 }, uSea: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aW;                 // foam, along-profile metres, height in the wave (H units), lateral metres
      attribute vec2 aFl;                // (cap) how far the surface is pressed flat onto the street, metres behind the sheet's front edge
      varying vec4 vW; varying vec3 vP; varying vec3 vN; varying vec2 vFl;
      void main() {
        vW = aW; vFl = aFl;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun, uSunC, uAmb, uTop, uHor, uHaze; uniform float uHazeK, uT, uH, uFoamK, uMud, uSea;
      varying vec4 vW; varying vec3 vP; varying vec3 vN; varying vec2 vFl;
      ${NOISE}
      void main() {
        // where the cap presses the foot of the wave flat onto the street (high above the sea) it was a white sheet with a straight
        // front edge: it is lace instead, ragged tongues at its front, holes the street shows through, solid only toward the face
        if (vFl.x > 0.02) {
          float lace = fbm2(vec2(vP.x, vP.z) * 0.32 + vec2(uT * 0.7, -uT * 1.1)) * 0.75 + fbm2(vec2(vP.x, vP.z) * 1.3 - uT * 0.9) * 0.25;
          float thr = mix(0.4, 0.82, 1.0 - smoothstep(0.0, 18.0, vFl.y)) * vFl.x;
          if (lace < thr) discard;
        }
        vec3 V = normalize(cameraPosition - vP);
        float dist = length(cameraPosition - vP);
        vec3 n = normalize(vN);
        if (!gl_FrontFacing) n = -n;
        float sc = 0.6 + 0.05 * uH;                                      // detail scale grows with the wave
        // small ripples on the surface (fading out with distance so they never shimmer)
        float rk = exp(-dist / (60.0 + 40.0 * sc));
        vec2 rp = vec2(vP.x, vP.z) / (1.2 * sc) + vec2(uT * 0.4, -uT * 0.6);
        float rx = vnoise(rp) - vnoise(rp + vec2(0.37, 0.0)), rz = vnoise(rp) - vnoise(rp + vec2(0.0, 0.37));
        n = normalize(n + vec3(rx, 0.0, rz) * 1.6 * rk * (uSea > 0.5 ? 1.0 : 0.6));
        float ndv = max(dot(n, V), 0.0);
        float fres = (0.025 + 0.975 * pow(1.0 - ndv, 5.0)) * (uSea > 0.5 ? 0.55 : 1.0);
        vec3 r = reflect(-V, n);
        vec3 sky = mix(uHor, uTop, smoothstep(0.0, 0.55, r.y));
        if (r.y < 0.0) sky = uHor * 0.7;
        float dif = max(dot(n, uSun), 0.0);
        // the water's own colour: deep blue-green, lit through near the top of the wave (thin water glows green)
        float up = clamp(vW.z, 0.0, 1.0);
        vec3 deep = mix(vec3(0.01, 0.07, 0.12), vec3(0.06, 0.075, 0.06), uMud);
        vec3 lit = mix(vec3(0.05, 0.42, 0.42), vec3(0.34, 0.3, 0.2), uMud);
        float thin = smoothstep(0.45, 0.95, up) * (1.0 - uSea);
        vec3 body = deep * (0.6 + 0.8 * dif) + lit * thin * (0.35 + 0.9 * max(dot(-V, uSun) * 0.5 + 0.5, 0.0)) * 0.9;
        vec3 col = mix(body, sky, fres * 0.85);
        // the sun's glint
        vec3 hv = normalize(uSun + V);
        col += uSunC * pow(max(dot(n, hv), 0.0), 220.0) * 2.0 * rk;
        // foam: white water churned up (the toe, the lip), streaks running down the face
        float f = vW.x * uFoamK;
        vec2 fp = vec2(vW.w / (0.32 * uH + 1.2), vW.y / (0.16 * uH + 0.6));
        float tumble = fbm2(fp * vec2(1.0, 1.0) + vec2(0.0, uT * (2.5 / sc + 0.4)));
        float streak = fbm2(vec2(vW.w / (0.09 * uH + 0.5), vW.y / (0.8 * uH + 3.0) + uT * (0.9 / sc + 0.15)));
        float fa = smoothstep(0.45, 0.75, f * 0.85 + (tumble - 0.5) * 0.9 + 0.15);
        fa = max(fa, smoothstep(0.62, 0.8, streak) * (1.0 - uSea) * 0.75 * min(uFoamK, 1.0) * smoothstep(0.05, 0.25, up));
        float bub = fbm2(fp * 3.1 + 7.0 + uT * 0.8);
        vec3 foam = vec3(0.93, 0.95, 0.96) * (0.5 + 0.55 * max(dot(n, uSun) * 0.7 + 0.3, 0.0)) * (0.82 + 0.3 * bub) + uAmb * 0.12;
        foam = mix(foam, foam * vec3(0.92, 0.86, 0.74), uMud * 0.6);
        col = mix(col, foam, clamp(fa, 0.0, 1.0));
        // haze, thinner higher up
        float hk = 1.0 - exp(-dist * uHazeK * exp(-max(vP.y, 0.0) / 3000.0));
        col = mix(col, uHaze, hk);
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.DoubleSide,
  });
  return { mat, u: uniforms };
}

export function makeWave(scene) {
  const water = makeWaterMaterial();
  const pos = new Float32Array(NL * NP * 3), aw = new Float32Array(NL * NP * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aW', new THREE.BufferAttribute(aw, 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(NL * NP * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const afl = new Float32Array(NL * NP * 2);
  geo.setAttribute('aFl', new THREE.BufferAttribute(afl, 2).setUsage(THREE.DynamicDrawUsage));
  const idx = [];
  for (let i = 0; i < NL - 1; i++) for (let j = 0; j < NP - 1; j++) {
    const a = i * NP + j, b = a + 1, c = a + NP, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, water.mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  const cache = new Map();
  function profile(curl) {
    const key = curl.toFixed(3);
    if (!cache.has(key)) {
      const P = BORE.map((p, i) => [lerp(p[0], PLUNGE[i][0], curl), lerp(p[1], PLUNGE[i][1], curl), lerp(p[2], PLUNGE[i][2], curl)]);
      cache.set(key, catmull(P, NF));
    }
    return cache.get(key);
  }
  const BETAS = Array.from({ length: NL }, (_, i) => {
    const u = (i / (NL - 1)) * 2 - 1;
    return Math.sign(u) * Math.pow(Math.abs(u), 1.25) * BETA;
  });
  // the crest line (for the spray): per lateral row, the crest's world position
  const crest = Array.from({ length: NL }, () => new THREE.Vector3());
  const toe = Array.from({ length: NL }, () => new THREE.Vector3());

  // lat: how much of H this row gets (lower toward the frame's edges; gentle peaks along the front)
  const latK = (beta, x, H, seed) => {
    const edge = 1 - 0.3 * smooth(0.2, 0.6, Math.abs(beta));
    const lump = 1 + 0.06 * Math.sin(x / (1.4 * H + 4) + seed) + 0.04 * Math.sin(x / (0.55 * H + 2) + seed * 2.7);
    return edge * lump;
  };

  return {
    mesh, u: water.u, crest, toe, NL, BETAS,
    // how far the toe runs ahead of the face at height hRel (in H units; the outermost point of the face or lip there)
    lead(curl, hRel) {
      const P = profile(curl);
      let best = -1e9;
      for (let j = 1; j < P.length; j++) {
        const [a0, y0] = P[j - 1], [a1, y1] = P[j];
        if ((y0 - hRel) * (y1 - hRel) <= 0 && y0 !== y1) best = Math.max(best, a0 + (a1 - a0) * (hRel - y0) / (y1 - y0));
      }
      return best > -1e8 ? 0.42 - best : 0;
    },
    // H metres high, its toe D metres out from the camera (cam: { x, z }, looking down -z); curl 0..1; v video time;
    // stopAtWall: the 3 ft bore stops at the seawall; cap: the water's surface can't rise above sea level + the wave
    // (it runs up a mountain only as high as the wave itself, it doesn't ride up the slope)
    set(H, D, curl, v, seed, { stopAtWall = false, cam = { x: 0, z: 0 }, cap = false } = {}) {
      mesh.visible = true;
      const P = profile(curl);
      const toeA = 0.42;
      const Dt = stopAtWall ? Math.max(D, -WALL_Z + 0.25) : D;
      const back = 6000 + 4 * H;
      for (let i = 0; i < NL; i++) {
        const beta = BETAS[i], tb = Math.tan(beta);
        // the rows: rays fanned out from just behind the camera
        const cx = cam.x, cz = cam.z;
        const xAt = (z) => cx + tb * (Math.max(cz - z, 0) + 18);
        const lk = latK(beta, xAt(cz - Dt), H, seed);
        const Hl = H * lk;
        let crestY = -1e9;
        for (let j = 0; j < NP; j++) {
          let a, y, f, s;
          if (j < NB) {
            // the plateau far behind, out to the horizon (closer rows near the crest)
            const u = 1 - j / NB;                                  // 1 far .. ~0 near
            const extra = back * Math.pow(u, 2.2);
            a = -(P[0][0] * -1) * 0 + P[0][0];
            y = lerp(P[0][1], 0.55, Math.pow(u, 0.6));
            f = lerp(P[0][2], 0.25, u) * (curl < 0.2 ? 0.55 : 1);
            s = -extra;
            const z = cz - Dt + (a - toeA) * Hl - extra;
            const x = xAt(z);
            let yy = Math.max(groundY(x, z), SEA) + y * Hl;
            if (cap) yy = Math.min(yy, SEA + 1.05 * y * Hl);
            const k = (i * NP + j) * 3;
            pos[k] = x; pos[k + 1] = yy; pos[k + 2] = z;
            const q = (i * NP + j) * 4;
            aw[q] = f; aw[q + 1] = s; aw[q + 2] = y; aw[q + 3] = x;
            continue;
          }
          const p = P[j - NB];
          a = p[0]; y = p[1]; f = p[2]; s = p[3] * Hl;
          const z = cz - Dt + (a - toeA) * Hl;
          const x = xAt(z);
          let base = Math.max(groundY(x, z), SEA);
          if (stopAtWall && z > WALL_Z - 0.3) base = Math.max(groundY(x, WALL_Z - 0.4), SEA);
          let yy = base + y * Hl;
          if (cap) yy = Math.max(Math.min(yy, SEA + 1.05 * y * Hl), base + 0.004 * H * y);
          {
            const qf = (i * NP + j) * 2;
            // (lying on the street: within ~0.3-1 m of it, on land well above the sea)
            afl[qf] = cap && base > SEA + 2 ? 1 - smooth(0.3, 1.0, yy - base) : 0;
            afl[qf + 1] = Math.max(0, (P[NF - 1][0] - a) * Hl);
          }
          const k = (i * NP + j) * 3;
          pos[k] = x; pos[k + 1] = yy; pos[k + 2] = z;
          const q = (i * NP + j) * 4;
          aw[q] = f; aw[q + 1] = s; aw[q + 2] = y; aw[q + 3] = x;
          if (yy > crestY) { crestY = yy; crest[i].set(x, yy, z); }
          if (j === NB + NF - 2) toe[i].set(x, yy, z);
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.aW.needsUpdate = true;
      geo.attributes.aFl.needsUpdate = true;
      geo.computeVertexNormals();
      water.u.uH.value = H; water.u.uT.value = v;
    },
    hide() { mesh.visible = false; },
  };
}

export function makeSea(scene, material) {
  // a flat fan out to the horizon at the drawn-back level (only where the ground is lower does it show)
  const NA = 90, NR = 120;
  const pos = [], aw = [], idx = [];
  for (let i = 0; i < NA; i++) {
    const b = (i / (NA - 1) * 2 - 1) * 0.75;
    for (let j = 0; j < NR; j++) {
      const r = 20 * Math.pow(200000 / 20, j / (NR - 1));
      pos.push(Math.sin(b) * r, SEA, -Math.cos(b) * r);
      aw.push(0, 0, 0, 0);
    }
  }
  for (let i = 0; i < NA - 1; i++) for (let j = 0; j < NR - 1; j++) {
    const a = i * NR + j, b2 = a + 1, c = a + NR, d = c + 1;
    idx.push(a, b2, c, b2, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 4));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh };
}

