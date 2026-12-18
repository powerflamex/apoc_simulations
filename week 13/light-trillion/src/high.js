// The sky and space (from 17.75 s, the change hidden inside the cloud). You stay at the origin (y = straight up); the world
// is placed round you: the Earth (NASA's day, night and cloud maps, with fields drawn in close up and the air's haze), a
// sea of cumulus 2 km up, the sky (blue thinning to black with height), the airliner 7 miles up with its contrails, a
// shooting star below you at 60 miles, then sunlight's push: the Space Station, the Earth falling away to a ball and a dot,
// the Moon sweeping past, the Sun's glare blooming to white. World frame: x = south, y = up, z = west (the low Sun).
import * as THREE from 'three';
import { makeFigure, FLAP, FILL, blend, alive } from './figure.js';
import { POSE } from './poses.js';
import { quatUF } from './choreo.js';
import { makeAirliner, makeISS, NOSE, PL } from './things.js';
import { B, altAt, storyT5, distOf, speedOf, T_END } from './timeline.js';
import { smooth, clamp, lerp, rng, wobble } from './util.js';

const R_E = 6.371e6, R_M = 1.7374e6, DEG = Math.PI / 180;
const LOGV = `
#include <common>\n#include <logdepthbuf_pars_vertex>\n`;
const LOGF = `
#include <logdepthbuf_pars_fragment>\n`;
const NOISE = /* glsl */ `
float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
`;
// keyed numbers (smoothstep between keys)
function keyed(K, v) {
  if (v <= K[0][0]) return K[0].slice(1);
  for (let i = 0; i < K.length - 1; i++) if (v <= K[i + 1][0]) {
    const s = smooth(K[i][0], K[i + 1][0], v);
    return K[i].slice(1).map((a, j) => a + (K[i + 1][j + 1] - a) * s);
  }
  return K[K.length - 1].slice(1);
}

// the Sun's height above your horizontal (deg) through the climb: it sinks to the Earth's edge
const SUN_K = [[17.7, 24], [24, 15], [28.4, 4], [33, 2.0], [46, 2.0]];
// where on Earth is under you (lat, lon deg): over Tuscany, drifting east with the winds (fast in the jet stream)
const GEO_K = [[17.7, 43.8, 11.2], [21.9, 43.8, 11.6], [23.5, 43.9, 13.4], [25, 44.0, 14.0], [33, 44.3, 16.5], [36.3, 44.6, 19.0]];

export async function makeHigh(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, 1080 / 1920, 0.05, 1e13);
  scene.add(camera);
  const loader = new THREE.TextureLoader();
  const load = async (f) => { const t = await loader.loadAsync(f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const [dayT, nightT, cloudT, moonT] = await Promise.all(['textures/earth_day.jpg', 'textures/earth_night.jpg', 'textures/earth_clouds.jpg', 'textures/moon.jpg'].map(load));
  dayT.wrapS = nightT.wrapS = cloudT.wrapS = THREE.RepeatWrapping;

  const U = {
    uSun: { value: new THREE.Vector3(0, 0.3, 1).normalize() }, uC: { value: new THREE.Vector3(0, -R_E, 0) }, uRot: { value: new THREE.Matrix3() },
    uH: { value: 1000 }, uHaze: { value: new THREE.Color(0.7, 0.8, 0.95) }, uTexCloud: { value: 0 }, uDeckA: { value: 1 }, uT: { value: 0 },
    uSunCol: { value: new THREE.Color(1, 0.95, 0.88) }, uSunI: { value: 1 }, uStars: { value: 0 },
  };

  // ---- the sky dome ----
  const skyMat = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vDir; ${LOGV} void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uH; uniform vec3 uSunCol; uniform float uSunI; uniform float uStars;
      varying vec3 vDir; ${LOGF} ${NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        vec3 d = normalize(vDir);
        float R = 6371000.0;
        float hk = uH / 1000.0;
        float dip = acos(clamp(R / (R + uH), -1.0, 1.0));
        float e = asin(clamp(d.y, -1.0, 1.0));
        float t = (e + dip) / (1.5708 + dip);
        vec3 zen = mix(vec3(0.2, 0.4, 0.84), vec3(0.11, 0.25, 0.66), smoothstep(0.0, 10.0, hk));
        zen = mix(zen, vec3(0.03, 0.075, 0.24), smoothstep(10.0, 26.0, hk));
        zen = mix(zen, vec3(0.004, 0.009, 0.03), smoothstep(26.0, 48.0, hk));
        zen = mix(zen, vec3(0.0), smoothstep(48.0, 85.0, hk));
        vec3 hor = mix(vec3(0.74, 0.82, 0.94), vec3(0.58, 0.74, 0.96), smoothstep(0.0, 12.0, hk));
        hor = mix(hor, vec3(0.32, 0.54, 0.98), smoothstep(12.0, 40.0, hk));
        hor = mix(hor, vec3(0.16, 0.36, 0.95), smoothstep(40.0, 90.0, hk));
        float w = mix(0.5, 0.28, smoothstep(0.0, 12.0, hk));
        w = mix(w, 0.07, smoothstep(12.0, 45.0, hk));
        w = mix(w, 0.022, smoothstep(45.0, 96.0, hk));
        vec3 col = mix(hor, zen, pow(smoothstep(0.0, w, max(t, 0.0)), 0.6));
        float sunE = asin(clamp(uSun.y, -1.0, 1.0));
        float cs = dot(d, uSun);
        // a warm band toward the low Sun, the far side of the sky dimmer
        float low = smoothstep(0.35, 0.0, sunE);
        col *= 0.8 + 0.3 * max(cs, 0.0) - 0.15 * low * max(-cs, 0.0);
        col += vec3(1.0, 0.5, 0.22) * low * pow(max(cs, 0.0), 4.0) * exp(-max(t, 0.0) / (w * 1.2)) * 0.9;
        // the glow round the Sun
        col += uSunCol * (pow(max(cs, 0.0), 14.0) * 0.22 + pow(max(cs, 0.0), 300.0) * 1.2) * uSunI;
        // stars, once the sky is dark
        if (uStars > 0.0) {
          vec3 g = d * 400.0; vec3 id = floor(g);
          float st = step(0.9972, h3(id)) * smoothstep(0.45, 0.0, length(fract(g) - 0.5)) * (0.4 + 1.2 * h3(id + 7.0));
          vec3 g2 = d * 1100.0; vec3 id2 = floor(g2);
          st += step(0.9988, h3(id2)) * smoothstep(0.45, 0.0, length(fract(g2) - 0.5)) * 0.6;
          float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.55, -0.76))) / 0.15, 2.0)) * (0.4 + 0.8 * n3(d * 9.0));
          col += (vec3(1.0, 0.97, 0.92) * st + vec3(0.3, 0.28, 0.36) * band * 0.18) * uStars * smoothstep(-0.02, 0.05, t);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1e11, 64, 32), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -3;
  scene.add(sky);

  // ---- the Earth: one material for the close cap (fine near you) and the whole ball (from far) ----
  const EARTH_F = /* glsl */ `
    uniform sampler2D tDay; uniform sampler2D tNight; uniform sampler2D tCloud; uniform vec3 uSun; uniform vec3 uC; uniform mat3 uRot;
    uniform float uH; uniform vec3 uHaze; uniform float uTexCloud;
    varying vec3 vW; ${LOGF} ${NOISE}
    vec2 llUV(vec3 e) { float lat = asin(clamp(e.y, -1.0, 1.0)); float lon = atan(-e.z, e.x); return vec2((lon + 3.14159265) / 6.2831853, (lat + 1.5707963) / 3.14159265); }
    void main(){
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vW - uC);
      vec3 e = uRot * n;
      vec2 uv = llUV(e);
      vec3 day = texture2D(tDay, uv).rgb, night = texture2D(tNight, uv).rgb;
      float cl = texture2D(tCloud, uv).r * uTexCloud;
      float dist = length(vW - cameraPosition);
      // close up: fields, woods and villages over the map's colour (they fade out as they shrink under a pixel)
      vec3 q = e * 6371.0;   // km
      float px = dist / 1000.0 * 0.0011;
      float k1 = 1.0 - smoothstep(0.3, 1.2, px / 0.4);
      float f1 = n3(q * 2.5), f2 = n3(q * 9.0), f3 = n3(q * 0.6);
      vec3 det = day * (0.82 + 0.35 * f3) * mix(vec3(1.0), mix(vec3(0.85, 1.05, 0.75), vec3(1.15, 1.05, 0.8), step(0.5, f1)), k1 * 0.6);
      det *= 1.0 - 0.18 * k1 * step(0.62, f2);
      // clouds from the map, sharpened by a little noise
      float cn = clamp(cl * (0.75 + 0.5 * n3(q * 0.35)), 0.0, 1.0);
      vec3 l0 = mix(det, vec3(1.0), cn * 0.9);
      float l = dot(n, uSun);
      float lit = smoothstep(-0.06, 0.12, l);
      vec3 dayC = l0 * (0.12 + 1.05 * max(l, 0.0));
      // the warm light along the line of dusk
      dayC *= mix(vec3(1.0), vec3(1.25, 0.8, 0.55), smoothstep(0.35, 0.02, l) * lit);
      vec3 nightC = night * vec3(1.2, 1.0, 0.75) * (1.0 + 2.5 * step(0.35, night.r)) * 0.9 + vec3(0.004, 0.006, 0.014);
      vec3 col = mix(nightC, dayC, lit);
      // the air between you and the ground: haze rising with distance, thinner from high up
      float Hs = 8000.0;
      float avgD = uH > 10.0 ? (Hs / uH) * (1.0 - exp(-uH / Hs)) : 1.0;
      float tau = dist * avgD / (42000.0 * (1.0 + 1.5 * smoothstep(15000.0, 60000.0, uH)));
      float hz = 1.0 - exp(-tau);
      col = mix(col, uHaze * (0.2 + 0.8 * lit), hz * 0.92);
      // the thin blue edge seen from far
      vec3 V = normalize(cameraPosition - vW);
      float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0) * smoothstep(30000.0, 200000.0, uH);
      col = mix(col, vec3(0.35, 0.6, 1.0) * (0.3 + 0.9 * lit), rim * 0.6);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const earthMat = new THREE.ShaderMaterial({
    uniforms: { ...U, tDay: { value: dayT }, tNight: { value: nightT }, tCloud: { value: cloudT } },
    vertexShader: `varying vec3 vW; ${LOGV} void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: EARTH_F,
  });
  // a cap of the sphere round the point under you (rings packed close at the middle), in units of the radius
  function capGeo(thMax, rings = 150, segs = 200) {
    const pos = [], idx = [];
    for (let i = 0; i <= rings; i++) {
      const th = thMax * Math.pow(i / rings, 2.2);
      for (let j = 0; j <= segs; j++) { const ph = (j / segs) * Math.PI * 2; pos.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    return g;
  }
  const capG = capGeo(22 * DEG);
  const earthCap = new THREE.Mesh(capG, earthMat); earthCap.frustumCulled = false; scene.add(earthCap);
  const earthBall = new THREE.Mesh(new THREE.SphereGeometry(1, 256, 128), earthMat); earthBall.frustumCulled = false; scene.add(earthBall);
  // ---- the sea of clouds 1.4-2.4 km up (cumulus tops, lit from the low Sun, gaps down to the ground) ----
  const deckMat = new THREE.ShaderMaterial({
    uniforms: { ...U }, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vW; ${LOGV} void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform vec3 uC; uniform mat3 uRot; uniform float uH; uniform vec3 uHaze; uniform float uDeckA;
      varying vec3 vW; ${LOGF} ${NOISE}
      float cov(vec3 q, float fade) {
        float c = n3(q * 0.45) * 0.5 + n3(q * 1.1 + 3.0) * 0.28 + n3(q * 2.6 + 7.0) * 0.14 * fade + n3(q * 6.0 + 1.0) * 0.08 * fade;
        return c;
      }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vW - uC);
        vec3 q = (uRot * n) * 6371.0;
        float dist = length(vW - cameraPosition);
        float fade = 1.0 - smoothstep(20000.0, 90000.0, dist);
        float c = cov(q, fade);
        float a = smoothstep(0.43, 0.6, c);
        if (a < 0.01) discard;
        // light: the side of each puff toward the Sun is bright, the far side grey-blue
        vec3 sunT = normalize(uSun - n * dot(uSun, n));
        vec3 sunQ = uRot * sunT;
        float c2 = cov(q + sunQ * 0.35, fade);
        float lit = clamp(0.62 + (c - c2) * 3.5 + 0.35 * smoothstep(0.55, 0.8, c), 0.0, 1.2);
        float sunUp = smoothstep(-0.05, 0.25, dot(n, uSun));
        vec3 col = mix(vec3(0.55, 0.6, 0.72), vec3(1.0, 0.98, 0.95), lit) * (0.25 + 0.95 * sunUp);
        col *= mix(vec3(1.0), vec3(1.15, 0.85, 0.65), smoothstep(0.3, 0.05, dot(n, uSun)) * sunUp);
        float avgD = uH > 2500.0 ? (8000.0 / uH) * (1.0 - exp(-uH / 8000.0)) : 0.6;
        float hz = 1.0 - exp(-dist * avgD / 60000.0);
        col = mix(col, uHaze, hz * 0.85);
        gl_FragColor = vec4(col, a * uDeckA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const deck = new THREE.Mesh(capG, deckMat); deck.frustumCulled = false; deck.renderOrder = 1; scene.add(deck);

  // ---- the thin air round the Earth, seen from far (an additive shell) ----
  const atmoMat = new THREE.ShaderMaterial({
    uniforms: { uSun: U.uSun, uC: U.uC, uR: { value: R_E }, uA: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec3 vW; ${LOGV} void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun; uniform vec3 uC; uniform float uR; uniform float uA; varying vec3 vW; ${LOGF}
      void main(){
        #include <logdepthbuf_fragment>
        vec3 o = cameraPosition - uC, d = normalize(vW - cameraPosition);
        float tc = -dot(o, d); vec3 cp = o + d * max(tc, 0.0);
        float hgt = length(cp) - uR;
        float k = exp(-max(hgt, 0.0) / 9000.0);
        float lit = smoothstep(-0.3, 0.25, dot(normalize(cp), uSun));
        vec3 c = mix(vec3(0.18, 0.42, 1.0), vec3(0.6, 0.8, 1.0), k) * k * 1.7 * lit + vec3(1.0, 0.45, 0.15) * k * smoothstep(0.25, -0.05, dot(normalize(cp), uSun)) * lit * 0.8;
        gl_FragColor = vec4(c * uA * step(0.0, tc), 1.0);
      }`,
  });
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(R_E * 1.025, 192, 96), atmoMat);
  atmo.frustumCulled = false; atmo.renderOrder = 2; scene.add(atmo);

  // ---- the Moon ----
  const moonMat = new THREE.ShaderMaterial({
    uniforms: { uSun: U.uSun, tMoon: { value: moonT } },
    vertexShader: `varying vec3 vN; varying vec2 vUv; ${LOGV} void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 uSun; uniform sampler2D tMoon; varying vec3 vN; varying vec2 vUv; ${LOGF}
      void main(){
        #include <logdepthbuf_fragment>
        vec3 c = texture2D(tMoon, vUv).rgb;
        float l = dot(normalize(vN), uSun);
        vec3 col = c * (0.006 + 1.45 * pow(max(l, 0.0), 0.75)) ;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(R_M, 192, 96), moonMat);
  moon.frustumCulled = false; scene.add(moon);

  // ---- the Sun: a disc and its glare (a camera-facing quad) ----
  const sunMat = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 1 }, uDisc: { value: 0.05 }, uWide: { value: 0 } }, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; ${LOGV} void main(){ vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uI; uniform float uDisc; uniform float uWide; varying vec2 vUv; ${LOGF} void main(){
      #include <logdepthbuf_fragment>
      float r = length(vUv);
      float disc = 1.0 - smoothstep(uDisc * 0.9, uDisc, r);
      float glow = exp(-r * r / (uDisc * uDisc * 6.0)) * 0.7 + exp(-r / (uDisc * 2.5)) * 0.35 + 0.05 * exp(-r * 3.0) + uWide * exp(-r * 1.2) * 3.0;
      float rays = (0.5 + 0.5 * cos(atan(vUv.y, vUv.x) * 6.0)) * exp(-r / (uDisc * 6.0)) * 0.25;
      vec3 c = vec3(1.0, 0.96, 0.88) * (disc * 16.0 + (glow + rays) * 3.0) * uI;
      gl_FragColor = vec4(c * (1.0 - smoothstep(0.85, 1.0, r)), 1.0);
    }`,
  });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunMat);
  sun.frustumCulled = false; sun.renderOrder = 6; scene.add(sun);

  // ---- the airliner, its contrails, and the shooting star: soft camera-facing ribbons ----
  const jet = makeAirliner();
  scene.add(jet.g);
  const ribbonMat = (col, add) => new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(col) }, uA: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `attribute float aA; attribute float aU; varying float vA; varying float vU; ${LOGV} void main(){ vA = aA; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vA; varying float vU; ${LOGF} void main(){
      #include <logdepthbuf_fragment>
      float edge = 1.0 - pow(abs(vU * 2.0 - 1.0), 2.0);
      gl_FragColor = vec4(uCol, edge * vA * uA); }`,
  });
  function makeRibbon(n, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 2 * 3), 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 1));
    const au = new Float32Array(n * 2); for (let i = 0; i < n; i++) { au[i * 2] = 0; au[i * 2 + 1] = 1; }
    g.setAttribute('aU', new THREE.Float32BufferAttribute(au, 1));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m);
    const cam = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), toC = new THREE.Vector3();
    return {
      mesh: m,
      // pts: [{p: Vector3, w: half width, a: alpha}] along the ribbon
      set(pts, camPos) {
        const P = g.attributes.position.array, A = g.attributes.aA.array;
        for (let i = 0; i < n; i++) {
          const k = Math.min(i, pts.length - 1), q = pts[k];
          const nx = pts[Math.min(k + 1, pts.length - 1)].p, pv = pts[Math.max(k - 1, 0)].p;
          dir.subVectors(nx, pv).normalize();
          toC.subVectors(camPos, q.p).normalize();
          side.crossVectors(dir, toC).normalize().multiplyScalar(q.w);
          P.set([q.p.x - side.x, q.p.y - side.y, q.p.z - side.z, q.p.x + side.x, q.p.y + side.y, q.p.z + side.z], i * 6);
          const a = i < pts.length ? q.a : 0; A[i * 2] = a; A[i * 2 + 1] = a;
        }
        g.attributes.position.needsUpdate = true; g.attributes.aA.needsUpdate = true;
      },
    };
  }
  const contrails = [makeRibbon(120, ribbonMat(0xe6ebf4, false)), makeRibbon(120, ribbonMat(0xe6ebf4, false))];
  contrails.forEach((c) => { c.mesh.renderOrder = 3; });
  const meteorTrail = makeRibbon(80, ribbonMat(0x9fffb0, true));
  const meteorCore = makeRibbon(80, ribbonMat(0xfff2c0, true));
  meteorTrail.mesh.renderOrder = 4; meteorCore.mesh.renderOrder = 4;
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(1, 0.95, 0.8) }, uI: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; ${LOGV} void main(){ vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uI; varying vec2 vUv; ${LOGF} void main(){
      #include <logdepthbuf_fragment>
      float r = length(vUv); gl_FragColor = vec4(uCol * (exp(-r * r * 18.0) * 6.0 + exp(-r * 4.0) * 0.8) * uI * (1.0 - smoothstep(0.8, 1.0, r)), 1.0); }`,
  });
  const meteorHead = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat);
  meteorHead.frustumCulled = false; meteorHead.renderOrder = 4; scene.add(meteorHead);

  // ---- the Space Station ----
  const iss = makeISS();
  scene.add(iss.g);

  // ---- you ----
  const you = makeFigure(scene, { top: 0xff7a1a, pants: 0x283246, skin: 0xd8a27c, hair: 0x2a1a10, windK: 1 });
  you.shoeOff(0, true);
  const sunL = new THREE.DirectionalLight(0xfff4e6, 3.2);
  scene.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0x8ab0ff, 0xffffff, 1.0);
  scene.add(hemi);
  const camL = new THREE.DirectionalLight(0xffeedd, 0.6);
  scene.add(camL, camL.target);

  // ---- your keys up here: body up / face direction (world), pose ----
  const YK = [
    { v: 17.7, up: [-0.2, 0.9, 0.3], fwd: [1, 0.2, 0.1], pose: 'spread' },
    { v: 18.9, up: [0.1, 0.95, 0.2], fwd: [0.9, 0.1, -0.4], pose: 'wonder' },
    { v: 19.6, up: [0.0, 1, 0.0], fwd: [0.6, 0.0, -0.8], pose: 'shock' },
    { v: 20.7, up: [0.1, 1, 0.1], fwd: [0.9, 0.0, -0.4], pose: 'star' },
    { v: 22.1, up: [0.1, 0.6, 0.8], fwd: [0.9, 0.3, -0.1], pose: 'tuck' },
    { v: 23.4, up: [-0.2, 0.9, 0.3], fwd: [1, 0.1, 0.1], pose: 'tuck' },
    { v: 24.4, up: [0.0, 1, 0.1], fwd: [1, -0.1, -0.2], pose: 'star' },
    { v: 26.0, up: [0.15, 1, 0.0], fwd: [0.7, 0.0, -0.7], pose: 'spread' },
    { v: 28.6, up: [0.0, 1, -0.1], fwd: [0.35, -0.2, -0.95], pose: 'wonder' },
    { v: 29.8, up: [0.1, 1, 0.0], fwd: [0.5, -0.3, -0.8], pose: 'point' },
    { v: 31.6, up: [-0.1, 1, 0.0], fwd: [0.3, 0.0, -0.95], pose: 'wonder' },
    { v: 33.2, up: [0.0, 1, 0.1], fwd: [0.25, 0.0, -1], pose: 'brace' },
    { v: 35.0, up: [0.0, 0.85, 0.5], fwd: [0.2, -0.4, -0.9], pose: 'brace' },
    { v: 36.6, up: [0.1, 0.5, 0.85], fwd: [0.35, -0.85, -0.3], pose: 'spread' },
    { v: 39.0, up: [0.2, 0.3, 0.95], fwd: [0.8, -0.5, -0.2], pose: 'star' },
    { v: 41.0, up: [0.25, 0.45, 0.85], fwd: [0.9, -0.3, -0.25], pose: 'wonder' },
    { v: 43.0, up: [0.1, 0.6, 0.8], fwd: [0.6, -0.65, -0.4], pose: 'spread' },
    { v: 46.0, up: [0.1, 0.6, 0.8], fwd: [0.6, -0.65, -0.4], pose: 'spread' },
  ];
  // ---- the camera: round you at (az from +z toward +x, el, dist), looking at a point lookY above you ----
  const CK = [
    // v, az, el, dist, lookY, fov
    [17.7, 75, 24, 3.4, 0.55, 64],
    [18.9, 78, 4, 3.9, 0.75, 64],
    [19.4, 80, -4, 4.3, 0.8, 64],
    [20.8, 82, -3, 4.3, 0.8, 64],
    [22.0, 95, 18, 3.6, 0.5, 64],
    [23.5, 110, 12, 3.6, 0.55, 64],
    [25.0, 125, 4, 3.5, 0.6, 64],
    [28.4, 150, 6, 3.3, 0.55, 64],
    [31.5, 165, 4, 3.1, 0.55, 64],
    [33.2, 160, 3, 2.6, 0.45, 62],
    [35.0, 165, 6, 3.0, 0.5, 64],
    [36.4, 175, 8, 3.2, 0.55, 64],
    [38.3, 188, 6, 3.3, 0.5, 64],
    [39.85, 186, 5, 3.4, 0.5, 64],
    [40.45, 98, 3, 3.4, 0.45, 64],
    [41.2, 96, 3, 3.4, 0.45, 64],
    [41.8, 176, 3, 3.1, 0.5, 64],
    [44.4, 188, 2, 2.9, 0.45, 62],
    [45.6, 194, 1, 2.7, 0.4, 60],
  ];

  // ---- the world through time ----
  const tmp = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const R = rng(77);
  // the start of the last step: sunlight takes over at 96.8 km
  const H5 = 96800;
  function sunDir(v) { const [el] = keyed(SUN_K, v); return V3(0, Math.sin(el * DEG), Math.cos(el * DEG)); }
  function rotFor(lat, lon) {
    const p = lat * DEG, l = lon * DEG;
    const Uv = V3(Math.cos(p) * Math.cos(l), Math.sin(p), -Math.cos(p) * Math.sin(l));
    const E = V3(-Math.sin(l), 0, -Math.cos(l));
    const N = new THREE.Vector3().crossVectors(Uv, E);
    // world (x south, y up, z west) -> earth-fixed: columns -N, U, -E
    return new THREE.Matrix3().set(-N.x, Uv.x, -E.x, -N.y, Uv.y, -E.y, -N.z, Uv.z, -E.z);
  }

  function update(v, s) {
    U.uT.value = v;
    const S = sunDir(v);
    U.uSun.value.copy(S);
    // ---- where you are ----
    let h = v < 34.4 ? altAt(v) : H5;
    const [lat, lon] = keyed(GEO_K, v);
    U.uRot.value.copy(rotFor(lat, lon));
    // in the last step you move away along -S (the push): the world moves the other way
    const t5 = storyT5(v);
    let D = 0;
    if (v >= 34.4) D = v < 36.3 ? 3.0e5 * smooth(34.4, 36.3, v) * smooth(34.4, 36.3, v) : 3.0e5 + distOf(t5);
    const push = S.clone().negate();
    const C = V3(0, -(R_E + h), 0).addScaledVector(push, -D);
    U.uC.value.copy(C);
    const camH = C.length() - R_E;        // your height above the ground (the camera's, near enough)
    U.uH.value = Math.max(camH, 50);
    // ---- the Earth: the cap while you're close, the whole ball from far ----
    const close = camH < 1.5e6;
    earthCap.visible = close; earthBall.visible = !close;
    earthCap.position.copy(C); earthCap.scale.setScalar(R_E);
    // the cap points at you
    earthCap.quaternion.setFromUnitVectors(V3(0, 1, 0), C.clone().negate().normalize());
    earthBall.position.copy(C); earthBall.scale.setScalar(R_E);
    deck.position.copy(C); deck.scale.setScalar(R_E + 2000); deck.quaternion.copy(earthCap.quaternion);
    U.uDeckA.value = 1 - smooth(18000, 42000, camH);
    deck.visible = U.uDeckA.value > 0.001;
    U.uTexCloud.value = smooth(9000, 30000, camH);
    atmo.position.copy(C);
    atmoMat.uniforms.uA.value = smooth(20000, 70000, camH);
    // the haze colour: the horizon sky's
    U.uHaze.value.setRGB(0.66, 0.77, 0.93).lerp(new THREE.Color(0.35, 0.55, 0.95), smooth(8000, 40000, camH));
    U.uStars.value = smooth(28000, 70000, camH) * (1 - 0.6 * smooth(44.2, 45.4, v));
    // ---- the Moon (on your path: passed 6,500 km off at 0:40.8) ----
    const DM = 3.0e5 + distOf(storyT5(B.moon));
    const Mrel = push.clone().multiplyScalar(DM - D).add(V3(-6.5e6, 0.6e6, 0));
    moon.position.copy(Mrel);
    moon.rotation.set(0.2, -1.2, 0);
    moon.visible = v > 37;
    // ---- the Sun ----
    const sunDist = 1.496e11;
    sun.position.copy(S).multiplyScalar(sunDist * 0.5);
    // the Sun comes out from behind your head (from 44.3), then its glare blooms to white in the last half second
    const glareA = smooth(B.glare, T_END, v), glare = smooth(T_END - 0.55, T_END, v);
    sun.scale.setScalar(sunDist * 0.5 * (0.06 + 0.06 * glareA + 0.45 * glare));
    sunMat.uniforms.uDisc.value = 0.0093 / (0.06 + 0.06 * glareA + 0.45 * glare);
    sunMat.uniforms.uI.value = 1.0 + 0.6 * glareA + 8 * glare * glare;
    sunMat.uniforms.uWide.value = glare;
    sunMat.depthTest = glare < 0.35;
    U.uSunCol.value.setRGB(1, 0.95, 0.88);
    // ---- you ----
    let i = 0; while (i < YK.length - 2 && v >= YK[i + 1].v) i++;
    const a = YK[i], b = YK[i + 1], u = smooth(a.v, b.v, v);
    let q = quatUF(V3(...a.up), V3(...a.fwd)).slerp(quatUF(V3(...b.up), V3(...b.fwd)), u);
    // the jet's wake spins you head over heels (20.85-22.1)
    const spin = smooth(B.wake, B.wake + 1.25, v);
    if (spin > 0 && spin < 1) q = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0.3).normalize(), spin * Math.PI * 3).multiply(q);
    let P = blend(POSE[a.pose], POSE[b.pose], smooth(0.2, 0.8, u));
    P = alive(P, v, 0.11, 1.1, 5.0);
    P.t = v;
    // wind in your hair and hood: the jet stream, then sunlight's push from behind
    const windK = v < 34.4 ? (0.25 + 0.6 * smooth(21.8, 22.4, v) * (1 - smooth(23.3, 24.2, v))) : 0.35 + 0.4 * smooth(34.4, 36.5, v);
    P.hairBlow = [windK * 1.2, 0.2 * Math.sin(v * 2.3)];
    FLAP.uFT.value = v; FLAP.uFlap.value = windK;
    you.setPose(P);
    you.place(V3(0, 0, 0), q);
    // ---- the camera ----
    const [az, el, dist, lookY, fov] = keyed(CK, v);
    const cp = V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)).multiplyScalar(dist);
    camera.position.copy(cp);
    camera.up.set(0, 1, 0);
    camera.lookAt(0, lookY, 0);
    camera.fov = fov;
    // shakes: the wake, the push
    const shake = (0.002 + 0.02 * (spin > 0 && spin < 1 ? Math.sin(spin * Math.PI) : 0) + 0.006 * smooth(36.2, 36.6, v) * (1 - smooth(37.2, 38, v))) * fov / 60;
    camera.rotation.x += wobble(v * 9.3, 2) * shake; camera.rotation.y += wobble(v * 8.1, 5) * shake; camera.rotation.z += wobble(v * 6.7, 8) * shake * 0.6;
    camera.near = 0.05; camera.far = 1e13;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    // ---- light on you ----
    sunL.position.copy(S).multiplyScalar(50); sunL.target.position.set(0, 0, 0); sunL.target.updateMatrixWorld();
    sunL.intensity = 3.1;
    sunL.color.setRGB(1, 0.93, 0.82).lerp(new THREE.Color(1.0, 0.7, 0.45), smooth(26, 32, v) * (v < 34.4 ? 1 : 1 - smooth(34.4, 36.5, v)));
    const low = 1 - smooth(9000, 40000, camH);
    hemi.color.setRGB(0.55, 0.7, 1.0).multiplyScalar(0.3 + 0.7 * low);
    hemi.groundColor.setRGB(0.95, 0.95, 0.98).multiplyScalar(0.25 + 0.9 * low).lerp(new THREE.Color(0.25, 0.32, 0.45), 1 - low);
    hemi.intensity = v < 36.5 ? 1.1 : 1.1 - 0.5 * smooth(36.5, 40, v);
    camL.position.copy(camera.position).normalize().multiplyScalar(20); camL.target.position.set(0, 0, 0); camL.target.updateMatrixWorld();
    camL.intensity = 0.55 + 0.35 * smooth(34, 38, v);
    FILL.uFillCol.value.setRGB(0.04, 0.035, 0.03);
    FILL.uFillDir.value.copy(camera.position).normalize();
    // ---- the airliner (7 miles up): 12 m beyond you and 5 m above, so you see it against the sky and its wake sinks onto you ----
    {
      const JX = -20, JY = 8.0;
      const T0 = B.jet, T1 = B.jet + 1.6;
      const on = v > T0 - 0.8 && v < T1 + 2.5;
      jet.g.visible = on;
      const k = (v - T0) / (T1 - T0);
      // its nose goes from z +60 to z -150 (screen left to right), faster than you can follow
      const z = lerp(75, -95, k);
      jet.g.position.set(JX, JY, z + NOSE);
      jet.g.rotation.set(0.02, 0, -0.04);
      jet.winMat.uniforms.uLight.value = 1;
      // contrails from each engine: start ~25 m behind it, spread and fade back along its path; the wake curls them near you
      contrails.forEach((c, ci) => {
        const ex = JX + jet.ENG[ci], ey = JY - 2.4;
        const pts = [];
        const tail = z + NOSE + 2;
        for (let j = 0; j < 120; j++) {
          const back = 20 + j * 9;                 // metres behind the engine
          const zz = tail + back;
          if (!on || back > (k + 0.5) * 900) break;
          const age = back / 400;
          const curl = smooth(B.wake - 0.3, B.wake + 1.0, v) * Math.exp(-Math.pow((zz - 0) / 70, 2)) * 1.0;
          const sink = smooth(B.wake - 0.6, B.wake + 0.8, v) * Math.exp(-Math.pow(zz / 90, 2)) * 5.5;
          const ang = (zz * 0.05) + v * 3 * ci;
          const rr = 4 * curl + 1.5 * age;
          pts.push({ p: V3(ex + (ci ? 1 : -1) * 1.2 * age + Math.cos(ang) * rr + (ci ? -1 : 1) * 0.0, ey + Math.sin(ang) * rr - 0.8 * age - sink, zz), w: 0.8 + 1.5 * Math.sqrt(age) + 2 * curl, a: 0.85 * Math.exp(-age * 0.25) * smooth(15, 40, back) });
        }
        if (pts.length < 2) pts.push({ p: V3(0, -1e5, 0), w: 0, a: 0 }, { p: V3(0, -1e5, 1), w: 0, a: 0 });
        c.set(pts, camera.position);
        c.mesh.visible = on;
      });
    }
    // ---- the shooting star: 18-30 km below you, a bright head and a green-gold trail (1.2 s, real time) ----
    {
      const T0 = B.meteor, T1 = B.meteor + 1.25;
      const on = v > T0 && v < T1 + 0.6;
      meteorHead.visible = on; meteorTrail.mesh.visible = on; meteorCore.mesh.visible = on;
      if (on) {
        const k = clamp((v - T0) / (T1 - T0));
        const A = V3(-38000, -14000, 42000), Bp = V3(26000, -24000, 30000);
        const head = A.clone().lerp(Bp, k);
        const life = Math.sin(Math.PI * clamp(k * 1.05)) * (1 - smooth(T1, T1 + 0.5, v));
        meteorHead.position.copy(head); meteorHead.scale.setScalar(2600 * (0.6 + 0.6 * life));
        glowMat.uniforms.uI.value = 1.4 * life;
        const ptsT = [], ptsC = [];
        for (let j = 0; j < 80; j++) {
          const kk = k - j * 0.006; if (kk < 0) break;
          const p = A.clone().lerp(Bp, kk);
          const fade = Math.exp(-j / 30) * life;
          ptsT.push({ p, w: 700 + j * 25, a: 0.6 * fade });
          ptsC.push({ p, w: 220, a: 0.9 * Math.exp(-j / 12) * life });
        }
        if (ptsT.length < 2) { ptsT.push({ p: head, w: 0, a: 0 }, { p: head.clone().add(V3(1, 0, 0)), w: 0, a: 0 }); ptsC.push(...ptsT); }
        meteorTrail.set(ptsT, camera.position); meteorCore.set(ptsC, camera.position);
      }
    }
    // ---- the Space Station whips past (you pass its height, ~420 km, slowed right down) ----
    {
      const T0 = B.iss - 0.4, T1 = B.iss + 0.5;
      const on = v > T0 - 0.2 && v < T1 + 0.2;
      iss.g.visible = on;
      const k = (v - T0) / (T1 - T0);
      iss.g.position.set(lerp(-160, 160, k), -12, 70);
      iss.g.rotation.set(-0.95, 0.35, 0.15);
      iss.wingMat.uniforms.uSun.value.copy(S);
    }
    // the white at the end is the Sun's glare (overlay flash does the last of it)
    s.bloomBoost = glare;
    out.bloom = 0.28 + 0.9 * glare; out.bloomR = 0.35 + 0.3 * glare;
    out.exposure = 1.0;
  }
  const out = { scene, camera, update, you, moon, jet, iss, earthCap, earthBall, deck };
  return out;
}
