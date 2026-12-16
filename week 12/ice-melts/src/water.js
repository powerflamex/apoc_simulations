// The sea in the city: one surface that rides the water level. A fan of rings centred behind the camera (fine cells near
// the terrace, coarse far out) with real swell once the low city is under (uAmp). In the shader: the sky and the Sun's
// glitter mirrored in it, muddy brown while it is a street flood and sea green once it is deep (uDeep), the buildings'
// shadows and dark reflections on it, a foam edge round everything that stands in it, foam closing over a roof as it goes
// under, streaks drifting inland with the current, white caps, and the wakes of the boats and the ship (uWake).
// The roofs come from a height map of the buildings (layout.makeHeightMap), so every effect follows the water level.
import * as THREE from 'three';
import { HM, makeHeightMap, OWN, CAM0 } from './layout.js';

export const NW = 14;
// the swell: [direction (radians from +z, toward the camera), wavelength m, relative height]
const WAVES = [[0.12, 61, 0.5], [-0.35, 37, 0.34], [0.5, 23, 0.26], [-0.1, 14, 0.2], [0.8, 9, 0.12]];
const WGLSL = WAVES.map(([a, L, h], i) => {
  const k = (2 * Math.PI) / L, w = Math.sqrt(9.81 * k);
  return `{ vec2 d = vec2(${Math.sin(a).toFixed(4)}, ${Math.cos(a).toFixed(4)}); float ph = dot(d, p) * ${k.toFixed(5)} - t * ${w.toFixed(4)} + ${(i * 1.7).toFixed(2)};
    float fd = FADE(${L.toFixed(1)}); h += ${h.toFixed(3)} * sin(ph) * fd; g += d * (${(h * k).toFixed(5)} * cos(ph) * fd); }`;
}).join('\n');
// the same swell in JS (floating things ride it)
export function swellAt(x, z, t, amp) {
  let h = 0;
  WAVES.forEach(([a, L, hh], i) => { const k = (2 * Math.PI) / L, w = Math.sqrt(9.81 * k); h += hh * Math.sin((Math.sin(a) * x + Math.cos(a) * z) * k - t * w + i * 1.7); });
  return h * amp;
}

export function makeWater(scene) {
  const hm = makeHeightMap();
  const half = new Uint16Array(hm.length);
  for (let i = 0; i < hm.length; i++) half[i] = THREE.DataUtils.toHalfFloat(hm[i]);
  const tex = new THREE.DataTexture(half, HM.n, HM.n, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const u = {
    uTime: { value: 0 }, uLevel: { value: 0 }, uAmp: { value: 0 }, uChop: { value: 0 }, uDeep: { value: 0 }, uFlowV: { value: 3 },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color() }, uHazeD: { value: 4000 }, uHM: { value: tex }, uHMBox: { value: new THREE.Vector3(HM.x0, HM.z0, 1 / HM.n) },
    uWake: { value: Array.from({ length: NW }, () => new THREE.Vector4()) }, uWakeS: { value: Array.from({ length: NW }, () => new THREE.Vector4()) },
    uShip: { value: new THREE.Vector4(0, -900, 0, 1) }, uShipS: { value: new THREE.Vector4(16, 110, 0, 0) },
    uOwn: { value: new THREE.Vector4(OWN.x0, OWN.x1, OWN.z0, OWN.z1) }, uBore: { value: 1e5 }, uBoreH: { value: 0 }, uGlint: { value: 1 }, uOrigin: { value: new THREE.Vector2(CAM0.x, 10) }, uSunI: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uLevel; uniform float uAmp; uniform vec2 uOrigin; uniform vec4 uOwn; uniform float uBore; uniform float uBoreH;
      varying vec3 vW; varying float vWh;
      void main() {
        vec2 p = position.xz + uOrigin; float t = uTime;
        float r = length(position.xz);
        #define FADE(L) (1.0 - smoothstep(0.2 * L, 0.42 * L, r * 0.045))
        float h = 0.0; vec2 g = vec2(0.0);
        ${WGLSL}
        // (against your own tower the swell is held down: the sea meets the wall at its level, it does not stand over the roof)
        float own = length(vec2(max(max(uOwn.x - p.x, p.x - uOwn.y), 0.0), max(-p.y, 0.0)));
        h *= mix(0.07, 1.0, smoothstep(0.0, 30.0, own));
        vWh = h;
        // (the opening's front: the water ahead of it is shallower)
        vW = vec3(p.x, uLevel + h * uAmp - uBoreH * smoothstep(uBore - 3.0, uBore + 7.0, p.y), p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime; uniform float uLevel; uniform float uAmp; uniform float uChop; uniform float uDeep; uniform float uFlowV; uniform float uHazeD; uniform float uSunI;
      uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uHaze;
      uniform float uBore; uniform float uBoreH; uniform float uGlint; uniform sampler2D uHM; uniform vec3 uHMBox; uniform vec4 uWake[${NW}]; uniform vec4 uWakeS[${NW}]; uniform vec4 uShip; uniform vec4 uShipS; uniform vec4 uOwn;
      varying vec3 vW; varying float vWh;
      float h1(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 s = f * f * (3.0 - 2.0 * f);
        return mix(mix(h1(i), h1(i + vec2(1, 0)), s.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), s.x), s.y); }
      vec2 grad(vec2 p) { float e = 0.12; return vec2(n2(p + vec2(e, 0.0)) - n2(p - vec2(e, 0.0)), n2(p + vec2(0.0, e)) - n2(p - vec2(0.0, e))) / (2.0 * e); }
      float roof(vec2 p) { vec2 uv = (p - uHMBox.xy) * uHMBox.z; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return 0.0; return texture2D(uHM, uv).r; }
      vec3 sky(vec3 r) {
        float h = clamp(r.y, 0.0, 1.0);
        vec3 c = mix(uSkyLo, uSkyHi, pow(h, 0.45));
        c += uSunCol * pow(max(dot(r, uSun), 0.0), 12.0) * 0.5 * uGlint;
        return c;
      }
      void main() {
        if (vW.x > uOwn.x && vW.x < uOwn.y && vW.z > uOwn.z - 0.02 && vW.z < uOwn.w) discard;
        vec2 p = vW.xz; float t = uTime;
        vec3 toC = cameraPosition - vW; float dist = length(toC); vec3 V = toC / dist;
        float px = max(length(fwidth(p)), 1e-4);
        // ---- the surface's slope: the swell (same waves as the mesh), then chop at three scales, each faded out where
        // a pixel covers more than a ripple (no shimmer far off) ----
        float r = 0.0;
        #define FADE(L) (1.0 - smoothstep(0.25 * L, 0.6 * L, px))
        float h = 0.0; vec2 g = vec2(0.0);
        ${WGLSL}
        g *= uAmp * mix(0.07, 1.0, smoothstep(0.0, 30.0, length(vec2(max(max(uOwn.x - p.x, p.x - uOwn.y), 0.0), max(-p.y, 0.0)))));
        float chop = 0.35 + 0.65 * uChop;
        vec2 fl = vec2(0.0, t * uFlowV);
        g += grad((p - fl) * 0.9 + vec2(t * 0.6, 0.0)) * 0.16 * chop * (1.0 - smoothstep(0.25, 0.9, px));
        g += grad((p - fl * 0.8) * 0.28 + vec2(-t * 0.21, t * 0.1)) * 0.3 * chop * (1.0 - smoothstep(0.8, 3.0, px));
        g += grad((p - fl * 0.6) * 0.075 + vec2(t * 0.05, -t * 0.04)) * 0.34 * chop * (1.0 - smoothstep(3.0, 11.0, px));
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        // ---- what stands in the water round this point ----
        float here = roof(p);
        float jit = n2(p * 0.7 + t * 0.3) * 6.2831;
        float wall = 0.0, wall2 = 0.0;
        for (int i = 0; i < 8; i++) { float a = jit + float(i) * 0.7854; wall += step(uLevel + 0.4, roof(p + vec2(cos(a), sin(a)) * 2.4)); }
        for (int i = 0; i < 4; i++) { float a = jit * 0.5 + float(i) * 1.5708; wall2 += step(uLevel + 0.4, roof(p + vec2(cos(a), sin(a)) * 6.5)); }
        wall /= 8.0; wall2 /= 4.0;
        // shadow of the buildings on the water (a march toward the Sun through the roof map)
        float shade = 1.0;
        {
          vec2 sd = normalize(uSun.xz + 1e-5); float tanEl = uSun.y / max(length(uSun.xz), 1e-3);
          float s = 3.0;
          // (each step a little longer or shorter from place to place, so a roof line's shadow has a soft, broken edge;
          // under a very low Sun the shadows are so long they merge, so they fade out: no dark blocks lying on the water)
          float jit2 = 0.75 + 0.5 * n2(p * 0.23 + 4.0);
          for (int i = 0; i < 7; i++) { float hh = roof(p + sd * s * jit2); shade = min(shade, 1.0 - smoothstep(-4.0, 4.0, hh - (uLevel + s * jit2 * tanEl))); s *= 1.95; }
          shade = mix(1.0, shade, smoothstep(0.07, 0.34, uSun.y));
        }
        // ---- the water's own colour ----
        vec2 pf = p - fl;
        float silt = n2(pf * 0.05) * 0.6 + n2(pf * 0.21 + 9.0) * 0.4;
        vec3 mud = mix(vec3(0.2, 0.12, 0.045), vec3(0.34, 0.215, 0.095), silt);
        vec3 sea = mix(vec3(0.015, 0.085, 0.1), vec3(0.03, 0.15, 0.15), silt);
        vec3 body = mix(mud, sea, uDeep);
        float sunUp = clamp(uSun.y * 3.0 + 0.25, 0.0, 1.0);
        body *= (0.32 + 0.68 * shade * sunUp) * (0.55 + 0.45 * uSunI) ;
        body += uSkyHi * mix(0.03, 0.12, uDeep);
        // a roof just under the surface shows pale through it
        float under = uLevel - here;
        float shallow = step(2.5, here) * step(0.0, under) * (1.0 - smoothstep(0.0, 3.2, under));
        body = mix(body, vec3(0.42, 0.5, 0.46) * (0.4 + 0.6 * shade), shallow * 0.55);
        // ---- reflection: the sky, or a building if the mirrored ray meets one ----
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02; R = normalize(R);
        vec3 refl = sky(R);
        {
          vec2 rd = normalize(R.xz + 1e-5); float slope = R.y / max(length(R.xz), 1e-3);
          float s = 4.0, hit = 0.0;
          for (int i = 0; i < 6; i++) { float hh = roof(p + rd * s); hit = max(hit, smoothstep(-1.0, 2.0, hh - (uLevel + s * slope))); s *= 2.1; }
          refl = mix(refl, vec3(0.1, 0.105, 0.11) + uSkyLo * 0.2, hit * 0.7);
        }
        // (a wet sheen even looking steeply down: the flood mirrors the sky and the walls round it)
        float fres = mix(0.11, 0.06, uDeep) + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        fres = min(fres, 1.0);
        vec3 col = mix(body, refl, fres);
        // the Sun's glitter
        vec3 Hs = normalize(uSun + V);
        float nh = max(dot(N, Hs), 0.0);
        col += uSunCol * (pow(nh, 420.0) * 16.0 + pow(nh, 60.0) * 0.5 * uGlint) * shade * uGlint * step(0.0, uSun.y);
        // ---- foam ----
        float lace = n2(pf * 1.6 + vec2(t * 0.2, 0.0)) * 0.55 + n2(pf * 4.3 - vec2(0.0, t * 0.5)) * 0.45;
        float lace2 = n2(pf * 0.5 + 3.0) * 0.6 + n2(pf * 1.3 + vec2(t * 0.1, 7.0)) * 0.4;
        float foam = 0.0;
        foam += smoothstep(0.02, 0.5, wall) * (0.55 + 0.45 * lace);
        foam += smoothstep(0.0, 0.7, wall2) * smoothstep(0.48, 0.72, lace2) * 0.55;
        foam += shallow * smoothstep(0.3, 0.6, lace * 0.6 + lace2 * 0.4 + 0.3 * (1.0 - under / 3.2)) * 0.95;
        // streaks drifting inland with the current
        vec2 sq = pf + 5.0 * vec2(n2(pf * 0.06 + 2.0), 0.0);
        float st = smoothstep(0.55, 0.8, n2(vec2(sq.x * 0.5, sq.y * 0.12))) * smoothstep(0.4, 0.7, lace2);
        foam += st * (0.3 + 0.6 * lace) * 0.5 * (1.0 - 0.5 * uDeep) * (1.0 - smoothstep(3.0, 9.0, px));
        // the opening's front: a roller of white water, churned brown-white for a long way behind it
        if (uBoreH > 0.0) {
          float db = p.y - uBore;
          float wob = 7.0 * (n2(vec2(p.x * 0.11, t * 1.3)) - 0.5) + 2.5 * (n2(vec2(p.x * 0.5, t * 2.4)) - 0.5);
          float roll = exp(-pow((db - 6.0 + wob) / 15.0, 2.0));
          float churn = step(db + wob, 0.0) * exp((db + wob) / 95.0) * smoothstep(0.3, 0.6, lace * 0.55 + lace2 * 0.45);
          foam += (roll * (0.9 + 0.1 * lace) + churn * 0.65) * clamp(uBoreH * 3.0, 0.0, 1.0);
        }
        // white caps on the swell's crests
        foam += uChop * smoothstep(0.52, 0.9, vWh * 0.75 + (lace2 - 0.5) * 0.9) * smoothstep(0.35, 0.65, lace) * 0.8;
        // wakes: churned water behind each boat and its two arms
        for (int i = 0; i < ${NW}; i++) {
          vec4 Wk = uWake[i], S = uWakeS[i];
          if (S.z <= 0.0) continue;
          vec2 q = p - Wk.xy; float al = dot(q, Wk.zw), ac = dot(q, vec2(-Wk.w, Wk.z));
          float back = -al;
          if (back < -S.x * 2.0 || back > S.y) continue;
          float tt = clamp(back / S.y, 0.0, 1.0);
          float arm = abs(abs(ac) - (S.x * 0.6 + max(back, 0.0) * 0.3));
          float armW = 0.35 * S.x + max(back, 0.0) * 0.045;
          float armF = exp(-arm * arm / (armW * armW)) * (1.0 - tt) * step(0.0, back + S.x);
          float core = exp(-ac * ac / (S.x * S.x * 0.8)) * exp(-max(back, 0.0) / (S.y * 0.3)) * smoothstep(-S.x * 2.0, 0.0, back);
          foam += S.z * (armF * (0.35 + 0.65 * lace) + core * (0.6 + 0.4 * lace));
        }
        // the ship: foam along its hull, a heaped bow wave, a long churned wake
        if (uShipS.z > 0.0) {
          vec2 q = p - uShip.xy; float al = dot(q, uShip.zw), ac = dot(q, vec2(-uShip.w, uShip.z));
          float taper = 1.0 - pow(clamp((al - uShipS.y * 0.45) / (uShipS.y * 0.55), 0.0, 1.0), 2.0);
          float e = abs(ac) - uShipS.x * max(taper, 0.0);
          float along = smoothstep(uShipS.y + 3.0, uShipS.y - 6.0, al) * smoothstep(-uShipS.y - 260.0, -uShipS.y + 10.0, al);
          float side = exp(-max(e, 0.0) / 4.0) * along;
          float bow = exp(-pow((al - uShipS.y - 1.0) / 5.0, 2.0)) * exp(-ac * ac / 90.0);
          float arms = exp(-pow((abs(ac) - (6.0 + max(uShipS.y - al, 0.0) * 0.42)) / (4.0 + max(uShipS.y - al, 0.0) * 0.05), 2.0)) * step(al, uShipS.y + 4.0) * exp(-max(uShipS.y - al, 0.0) / 240.0);
          foam += uShipS.z * (side * (0.3 + 0.7 * lace) + bow * (0.45 + 0.55 * lace) + arms * (0.25 + 0.75 * lace) * 0.8);
        }
        foam = clamp(foam, 0.0, 1.0);
        vec3 foamC = vec3(0.86, 0.88, 0.86) * (0.42 + 0.58 * shade * sunUp) * (0.6 + 0.4 * uSunI) + uSkyHi * 0.12;
        foamC = mix(foamC, foamC * vec3(0.9, 0.84, 0.72), (1.0 - uDeep) * 0.6);
        col = mix(col, foamC, foam * 0.92);
        col = mix(col, uHaze, 1.0 - exp(-dist / uHazeD));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // the fan: rings from 3 m to 12 km, +-84 degrees round the view direction
  const NR = 230, NA = 210, R0 = 3, R1 = 12000, A = 84 * Math.PI / 180;
  const pos = new Float32Array((NR + 1) * (NA + 1) * 3), idx = [];
  for (let i = 0; i <= NR; i++) {
    const r = R0 * Math.pow(R1 / R0, i / NR);
    for (let j = 0; j <= NA; j++) {
      const a = -A + (2 * A * j) / NA, k = (i * (NA + 1) + j) * 3;
      pos[k] = Math.sin(a) * r; pos[k + 1] = 0; pos[k + 2] = -Math.cos(a) * r;
    }
  }
  for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) {
    const a = i * (NA + 1) + j, b = a + 1, c = a + NA + 1, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let nw = 0;
  return {
    u, mesh, hm,
    begin() { nw = 0; for (let i = 0; i < NW; i++) u.uWakeS.value[i].set(0, 0, 0, 0); },
    // a boat's wake: at (x, z), heading (dx, dz), half width w, length len, strength k
    wake(x, z, dx, dz, w, len, k) {
      if (nw >= NW || k <= 0.001) return;
      u.uWake.value[nw].set(x, z, dx, dz); u.uWakeS.value[nw].set(w, len, k, 0); nw++;
    },
  };
}
