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
const easeOut = (u) => { u = Math.min(1, Math.max(0, u)); return 1 - (1 - u) * (1 - u); };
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
const SUN_K = [[21.7, 24], [26, 16], [30, 6], [33, 2.5], [36, 2.0], [47, 2.0]];
// where on Earth is under you (lat, lon deg): over Tuscany, drifting east with the winds (fast in the jet stream)
const GEO_K = [[21.7, 43.8, 11.2], [25.5, 43.8, 11.6], [27, 43.9, 13.0], [30, 44.1, 14.5], [34.8, 44.3, 16.5], [37.1, 44.6, 19.0]];

const V3c = (x, y, z) => new THREE.Vector3(x, y, z);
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
        zen = mix(zen, vec3(0.012, 0.03, 0.1), smoothstep(26.0, 50.0, hk));
        zen = mix(zen, vec3(0.0), smoothstep(55.0, 90.0, hk));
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
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(1, 0.95, 0.8) }, uI: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; ${LOGV} void main(){ vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform vec3 uCol; uniform float uI; varying vec2 vUv; ${LOGF} void main(){
      #include <logdepthbuf_fragment>
      float r = length(vUv); gl_FragColor = vec4(uCol * (exp(-r * r * 18.0) * 6.0 + exp(-r * 4.0) * 0.8) * uI * (1.0 - smoothstep(0.8, 1.0, r)), 1.0); }`,
  });

  // ---- the Space Station ----
  const iss = makeISS();
  scene.add(iss.g);

  // ---- a weather balloon at 34 km: 8.4 m of stretched latex, a folded parachute, its box 28 m below on a string ----
  const balloon = new THREE.Group(); scene.add(balloon);
  const latexMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.35, metalness: 0, transparent: true, opacity: 0.82, emissive: 0x3a3630 });
  const bBall = new THREE.Mesh(new THREE.SphereGeometry(4.2, 48, 32).scale(1, 1.08, 1), latexMat); balloon.add(bBall);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 1.2, 12).translate(0, -4.9, 0), latexMat); balloon.add(neck);
  const chute = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.7, side: THREE.DoubleSide }));
  balloon.add(chute);
  const boxM = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.9 }));
  scene.add(boxM);
  const boxAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.35, 4).translate(0, -0.28, 0), new THREE.MeshStandardMaterial({ color: 0x888888 }));
  boxM.add(boxAnt);
  const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3c(0, 0, 0), V3c(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0xdedad0 }));
  string.frustumCulled = false; scene.add(string);
  const NSH = 90;
  const shreds = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshStandardMaterial({ color: 0xf0ebe0, roughness: 0.5, side: THREE.DoubleSide, emissive: 0x2a2620 }), NSH);
  shreds.frustumCulled = false; scene.add(shreds);
  const shredDir = [];
  { const r = rng(909); for (let k = 0; k < NSH; k++) { const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1); shredDir.push([Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th), 0.6 + 0.8 * r(), r()]); } }
  balloon.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  boxM.frustumCulled = false;

  // ---- a rocket climbing through 96 km (an upper stage, 4 m wide, ~45 m long), its flame and its exhaust plume, which
  // spreads wide in the thin air ----
  const rocket = new THREE.Group(); scene.add(rocket);
  {
    const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.45, metalness: 0.15 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x222428, roughness: 0.5, metalness: 0.4 });
    rocket.add(new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 32, 32).translate(0, 16, 0), white));
    rocket.add(new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.85, 5, 32).translate(0, 34.5, 0), white));
    rocket.add(new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2.6, 1).translate(0, 37, 0), white));
    rocket.add(new THREE.Mesh(new THREE.CylinderGeometry(1.87, 1.87, 1.2, 32).translate(0, 30.5, 0), dark));
    rocket.add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.6, 3.2, 24, 1, true).translate(0, -1.6, 0), new THREE.MeshStandardMaterial({ color: 0x3a3030, roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide })));
    rocket.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  }
  const flameMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vP; ${LOGV} void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uT; uniform float uA; varying vec3 vP; ${LOGF} ${NOISE}
      void main(){
        #include <logdepthbuf_fragment>
        float d = clamp(-vP.y / 60.0, 0.0, 1.0);
        float r = length(vP.xz) / (1.6 + 30.0 * d);
        float n = n3(vec3(vP.xz * 0.5, vP.y * 0.2 - uT * 20.0));
        float core = exp(-r * r * 4.0) * (1.0 - d);
        vec3 c = mix(vec3(1.6, 1.25, 0.8), vec3(1.4, 0.55, 0.15), d) * core * 2.2 + vec3(0.5, 0.65, 1.0) * exp(-r * r * 1.5) * (0.35 + 0.4 * n) * (1.0 - d * d) * 0.6;
        gl_FragColor = vec4(c * uA, 1.0);
      }`,
  });
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(32, 1.6, 60, 32, 12, true).translate(0, -33, 0), flameMat);
  flame.frustumCulled = false; flame.renderOrder = 5; rocket.add(flame);
  // the plume left behind: a widening sunlit cloud along the rocket's path (a camera-facing ribbon) and a few glowing billows
  // (billows: camera-facing glows along the path it has flown, widening with age: orange-white near the engine, then the
  // sunlit gas, pale blue)
  const NPL = 48;
  const plumeG = new THREE.InstancedBufferGeometry();
  { const qd = new THREE.PlaneGeometry(2, 2); plumeG.index = qd.index; plumeG.setAttribute('position', qd.attributes.position); plumeG.setAttribute('uv', qd.attributes.uv); }
  const plP = new Float32Array(NPL * 4), plC = new Float32Array(NPL * 4);
  plumeG.setAttribute('aP', new THREE.InstancedBufferAttribute(plP, 4)); plumeG.setAttribute('aC', new THREE.InstancedBufferAttribute(plC, 4));
  plumeG.instanceCount = NPL;
  const plumeMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aP; attribute vec4 aC; varying vec2 vUv; varying vec4 vC; ${LOGV}
      void main(){ vUv = uv * 2.0 - 1.0; vC = aC; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); vC.a *= smoothstep(0.6, 2.5, -mv.z / max(aP.w, 1.0)); mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `varying vec2 vUv; varying vec4 vC; ${LOGF}
      void main(){
        #include <logdepthbuf_fragment>
        float r = length(vUv); float a = (exp(-r * r * 3.0) - 0.05) * vC.a; if (a <= 0.0) discard;
        gl_FragColor = vec4(vC.rgb * a, 1.0); }`,
  });
  const plume = { mesh: new THREE.Mesh(plumeG, plumeMat) };
  plume.mesh.frustumCulled = false; plume.mesh.renderOrder = 4; scene.add(plume.mesh);
  const headGlow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { uI: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; ${LOGV} void main(){ vUv = uv * 2.0 - 1.0; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = length(modelMatrix[0].xyz); mv.xy += position.xy * s; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uI; varying vec2 vUv; ${LOGF} void main(){
      #include <logdepthbuf_fragment>
      float r = length(vUv); gl_FragColor = vec4(vec3(1.0, 0.72, 0.4) * (exp(-r * r * 20.0) * 5.0 + exp(-r * 4.0) * 0.6) * uI * (1.0 - smoothstep(0.8, 1.0, r)), 1.0); }`,
  }));
  headGlow.frustumCulled = false; headGlow.renderOrder = 5; scene.add(headGlow);
  const burnL = new THREE.PointLight(0xff8a3a, 0, 60, 1.6);
  scene.add(burnL);

  // ---- you ----
  const you = makeFigure(scene, { top: 0xff7a1a, pants: 0x283246, skin: 0xd8a27c, hair: 0x2a1a10, windK: 1 });
  you.shoeOff(0, true);
  const sunL = new THREE.DirectionalLight(0xfff4e6, 3.2);
  scene.add(sunL, sunL.target);
  const hemi = new THREE.HemisphereLight(0x8ab0ff, 0xffffff, 1.0);
  scene.add(hemi);
  const camL = new THREE.DirectionalLight(0xffeedd, 0.6);
  scene.add(camL, camL.target);

  // ---- your keys up here: body up (world), how far you face away from the camera (rad), pose. You change pose at least
  // every ~2.5 s and mostly face the camera. ----
  const YK = [
    { v: 21.7, up: [-0.2, 0.9, 0.3], turn: 0.4, pose: 'spread' },
    { v: 22.6, up: [0.05, 1, 0.1], turn: -0.6, pose: 'wonder' },
    { v: 23.4, up: [0.0, 1, 0.0], turn: -0.3, pose: 'shock' },
    { v: 24.0, up: [0.0, 1, 0.0], turn: -0.2, pose: 'brace' },
    { v: 25.6, up: [0.1, 0.9, 0.3], turn: 0.3, pose: 'star' },
    { v: 26.6, up: [0.0, 1, 0.1], turn: -0.5, pose: 'wonder' },
    { v: 27.4, up: [0.05, 1, 0.0], turn: 0.2, pose: 'reach' },
    { v: 28.2, up: [0.0, 1, 0.0], turn: 0.1, pose: 'shock' },
    { v: 29.0, up: [0.1, 1, 0.1], turn: 0.3, pose: 'spread' },
    { v: 30.0, up: [0.0, 1, 0.0], turn: -0.2, pose: 'star' },
    { v: 31.3, up: [0.0, 1, 0.1], turn: 0.2, pose: 'wonder' },
    { v: 32.3, up: [0.1, 1, 0.0], turn: 0.4, pose: 'brace' },
    { v: 32.9, up: [0.1, 1, 0.0], turn: 0.3, pose: 'star' },
    { v: 34.6, up: [0.2, 0.9, 0.2], turn: 0.2, pose: 'tuck' },
    { v: 35.8, up: [0.0, 0.85, 0.5], turn: 0.3, pose: 'brace' },
    { v: 37.2, up: [0.1, 0.5, 0.85], turn: 0.5, pose: 'spread' },
    { v: 38.7, up: [0.2, 0.3, 0.95], turn: 0.4, pose: 'star' },
    { v: 40.3, up: [0.25, 0.45, 0.85], turn: 0.3, pose: 'reach' },
    { v: 41.6, up: [0.25, 0.45, 0.85], turn: 0.4, pose: 'wonder' },
    { v: 42.8, up: [0.1, 0.6, 0.8], turn: 0.2, pose: 'tuck' },
    { v: 43.9, up: [0.1, 0.6, 0.8], turn: -0.3, pose: 'star' },
    { v: 45.0, up: [0.1, 0.6, 0.8], turn: 0.3, pose: 'spread' },
    { v: 46.6, up: [0.1, 0.6, 0.8], turn: 0.3, pose: 'reach' },
  ];
  // ---- the camera: round you at (az from +z toward +x, el, dist), looking at a point lookY above you ----
  const CK = [
    // v, az, el, dist, lookY, fov
    [21.7, 250, 20, 3.4, 0.45, 64],
    [22.35, 266, 4, 3.3, 0.5, 64],
    [23.9, 270, 1, 3.4, 0.45, 64],
    [24.5, 282, 6, 3.9, 0.35, 64],
    [25.5, 300, 8, 3.7, 0.5, 64],
    [26.3, 282, -4, 4.6, 0.9, 64],
    [27.55, 272, -8, 4.5, 2.2, 64],
    [28.4, 270, -8, 4.5, 2.4, 64],
    [29.0, 300, -2, 4.0, 1.0, 64],
    [29.7, 345, 2, 3.4, 0.6, 64],
    [30.9, 5, 8, 3.6, 0.3, 64],
    [31.5, 20, 15, 4.5, -0.6, 64],
    [32.9, 22, 14, 4.6, -0.7, 64],
    [33.7, 30, 10, 4.6, -0.4, 64],
    [34.8, 120, 6, 3.2, 0.45, 62],
    [36.0, 165, 6, 3.0, 0.5, 64],
    [37.2, 175, 8, 3.2, 0.55, 64],
    [39.1, 188, 6, 3.3, 0.5, 64],
    [40.55, 186, 5, 3.4, 0.5, 64],
    [41.05, 100, 3, 3.4, 0.45, 64],
    [42.15, 94, 3, 3.4, 0.45, 64],
    [42.7, 176, 3, 3.1, 0.5, 64],
    [45.1, 188, 2, 2.9, 0.45, 62],
    [46.3, 194, 1, 2.7, 0.4, 60],
  ];
  // the airliner's own clock: real speed while it comes at you, slowed 5x for the 0.6 s round the pass, then real again
  const jetRate = (v) => 1 - 0.8 * smooth(23.55, 23.85, v) * (1 - smooth(24.45, 24.75, v));
  function jetTau(v) { let t = 22.0, tau = 22.0; const dt = 0.01; while (t < v) { tau += jetRate(t) * dt; t += dt; } return tau; }
  const TAU0 = jetTau(B.jetBlast);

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
    let h = v < B.push ? altAt(v) : H5;
    const [lat, lon] = keyed(GEO_K, v);
    U.uRot.value.copy(rotFor(lat, lon));
    // in the last step you move away along -S (the push): the world moves the other way
    const t5 = storyT5(v);
    let D = 0;
    if (v >= B.push) D = v < B.away ? 3.0e5 * Math.pow(smooth(B.push, B.away, v), 2) : 3.0e5 + distOf(t5);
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
    U.uStars.value = smooth(60000, 90000, camH) * (1 - 0.6 * smooth(44.9, 46.0, v));
    // ---- the Moon (on your path: passed 6,500 km off at 0:40.8) ----
    const DM = 3.0e5 + distOf(storyT5(B.moon));
    const Mrel = push.clone().multiplyScalar(DM - D).add(V3(-6.5e6, 0.6e6, 0));
    moon.position.copy(Mrel);
    moon.rotation.set(0.2, -1.2, 0);
    moon.visible = v > 38;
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
    // ---- the camera (first: you face it) ----
    const [az, el, dist, lookY, fov] = keyed(CK, v);
    const cp = V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)).multiplyScalar(dist);
    // ---- you ----
    let i = 0; while (i < YK.length - 2 && v >= YK[i + 1].v) i++;
    const a = YK[i], b = YK[i + 1], u = smooth(a.v, b.v, v);
    const up = V3(...a.up).lerp(V3(...b.up), u).normalize();
    const toCam = cp.clone().normalize().applyAxisAngle(up, lerp(a.turn, b.turn, u));
    let q = quatUF(up, toCam);
    let off = V3(0, 0, 0);
    // the jet's blast: as its engine passes you are flung away from it and spun head over heels (fast, then settling; the
    // swirl behind it keeps you turning)
    const tau = jetTau(v);
    let spinK = 0;
    if (v > B.jetBlast - 0.01 && v < 26.0) {
      const ts = Math.max(0, tau - TAU0);
      const k = 1 - Math.exp(-ts / 0.12);
      spinK = k;
      const ang = 2.6 * Math.PI * k + 0.9 * Math.PI * smooth(24.6, 25.9, v);
      q = new THREE.Quaternion().setFromAxisAngle(V3(0.2, 0, 1).normalize(), ang).multiply(q);
      off.set(-2.6 * k, 0.6 * k, 2.8 * k).multiplyScalar(1 - smooth(25.0, 25.9, v));
    }
    // the rocket's exhaust: as its flame passes you are blown away tumbling, lit orange
    if (v > B.rocketBlast - 0.01 && v < 35.5) {
      const tr = v - B.rocketBlast;
      const k = 1 - Math.exp(-tr / 0.4);
      const ang = 3.2 * Math.PI * k + 0.6 * Math.PI * smooth(33.5, 35.3, v);
      q = new THREE.Quaternion().setFromAxisAngle(V3(1, 0.3, -0.2).normalize(), ang).multiply(q);
      off.set(-1.2 * k, -2.6 * k, -3.4 * k).multiplyScalar(1 - smooth(34.2, 35.3, v));
    }
    // from 0:42 you tumble (slowly, never still)
    if (v > B.tumble) { const tt = v - B.tumble; q = new THREE.Quaternion().setFromAxisAngle(V3(0.6, 0.3, 0.75).normalize(), 0.9 * tt * smooth(0, 1.2, tt) + 0.25 * Math.sin(tt * 1.7)).multiply(q); }
    let P = blend(POSE[a.pose], POSE[b.pose], smooth(0.2, 0.8, u));
    P = alive(P, v, 0.12, 1.2, 5.0);
    P.t = v;
    const windK = v < B.push ? (0.25 + 0.7 * spinK * (1 - smooth(24.8, 25.8, v)) + 0.7 * smooth(32.9, 33.1, v) * (1 - smooth(33.8, 34.8, v))) : 0.35 + 0.4 * smooth(B.push, B.away + 0.5, v);
    P.hairBlow = [windK * 1.2, 0.2 * Math.sin(v * 2.3)];
    FLAP.uFT.value = v; FLAP.uFlap.value = windK;
    you.setPose(P);
    you.place(off, q);
    // ---- the camera follows a little behind when you're flung ----
    camera.position.copy(cp).addScaledVector(off, 0.55);
    camera.up.set(0, 1, 0);
    camera.lookAt(off.x * 0.8, lookY + off.y * 0.8, off.z * 0.8);
    camera.fov = fov;
    const shake = (0.002 + 0.02 * Math.sin(Math.PI * clamp(spinK * 1.2)) * (v < 25.5 ? 1 : 0) + 0.018 * Math.exp(-Math.max(0, v - B.rocketBlast) / 0.5) * (v > B.rocketBlast ? 1 : 0) + 0.006 * smooth(B.away - 0.1, B.away + 0.3, v) * (1 - smooth(B.away + 0.8, B.away + 1.6, v))) * fov / 60;
    camera.rotation.x += wobble(v * 9.3, 2) * shake; camera.rotation.y += wobble(v * 8.1, 5) * shake; camera.rotation.z += wobble(v * 6.7, 8) * shake * 0.6;
    camera.near = 0.05; camera.far = 1e13;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    // ---- light on you ----
    sunL.position.copy(S).multiplyScalar(50); sunL.target.position.set(0, 0, 0); sunL.target.updateMatrixWorld();
    sunL.intensity = 3.1;
    sunL.color.setRGB(1, 0.93, 0.82).lerp(new THREE.Color(1.0, 0.7, 0.45), smooth(28, 33, v) * (v < B.push ? 1 : 1 - smooth(B.push, B.away + 0.4, v)));
    const low = 1 - smooth(9000, 40000, camH);
    hemi.color.setRGB(0.55, 0.7, 1.0).multiplyScalar(0.3 + 0.7 * low);
    hemi.groundColor.setRGB(0.95, 0.95, 0.98).multiplyScalar(0.25 + 0.9 * low).lerp(new THREE.Color(0.25, 0.32, 0.45), 1 - low);
    hemi.intensity = v < 38 ? 1.1 : 1.1 - 0.5 * smooth(38, 41.5, v);
    camL.position.copy(camera.position).normalize().multiplyScalar(20); camL.target.position.set(0, 0, 0); camL.target.updateMatrixWorld();
    camL.intensity = 0.55 + 0.35 * smooth(35.5, 39.5, v);
    FILL.uFillCol.value.setRGB(0.04, 0.035, 0.03);
    FILL.uFillDir.value.copy(camera.position).normalize();
    // ---- the airliner, 7 miles up: it comes straight at you from the horizon (real speed, 250 m/s past you), its left
    // engine passes 2 m from you (its wing 1.4 m over your head): the blast. Its clock is slowed 5x for the pass. ----
    {
      const JZ = -18, JY = 2.0;
      const on = v > B.jetSeen - 0.3 && v < 25.6;
      jet.g.visible = on;
      // its origin (mid-fuselage) along x; the engine fans sit 5.45 m ahead of it
      const X = 5.45 - 250 * (tau - TAU0);
      jet.g.position.set(X, JY, JZ);
      jet.g.rotation.set(0, Math.PI / 2, 0.03);
      jet.winMat.uniforms.uLight.value = 1;
      contrails.forEach((c, ci) => {
        const ez = JZ - jet.ENG[ci], ey = JY - 2.4, ex = X + 3.0;
        const pts = [];
        for (let j = 0; j < 120; j++) {
          const back = 30 + j * 12;
          const xx = ex + back;
          if (!on) break;
          const age = back / 500;
          const near = Math.exp(-Math.pow(xx / 60, 2));
          const curl = smooth(B.jetBlast, B.jetBlast + 0.8, v) * near;
          const ang = xx * 0.06 + v * 4 * (ci ? 1 : -1);
          const rr = 3.5 * curl + 1.2 * age;
          pts.push({ p: V3(xx, ey + Math.sin(ang) * rr - 0.6 * age - 2.5 * curl, ez + (ci ? 1 : -1) * 1.0 * age + Math.cos(ang) * rr), w: 0.7 + 1.4 * Math.sqrt(age) + 1.5 * curl, a: 0.85 * Math.exp(-age * 0.3) * smooth(25, 60, back) });
        }
        if (pts.length < 2) pts.push({ p: V3(0, -1e5, 0), w: 0, a: 0 }, { p: V3(0, -1e5, 1), w: 0, a: 0 });
        c.set(pts, camera.position);
        c.mesh.visible = on;
      });
    }
    // ---- the weather balloon at 34 km: rising past you (faster than you), its box comes up past you, you grab it, the
    // balloon bursts into shreds above, the box falls away on its parachute; you keep rising ----
    {
      const on = v > B.balloonSeen - 0.4 && v < 30.2;
      balloon.visible = on; boxM.visible = on; string.visible = on && v < B.burst + 0.05; shreds.visible = on && v > B.burst;
      // the box rises up past you (faster than you rise) to your hand; the balloon rides 9 m above it and 8.5 m out (the
      // wind up here leans the train over), so it sweeps up past you first, as big as a house
      const boxY = v < B.balloonBox ? lerp(-24, 0.6, easeOut((v - (B.balloonSeen - 0.4)) / (B.balloonBox - B.balloonSeen + 0.4))) : 0.6 + 4.5 * (v - B.balloonBox);
      const OFF = V3(8.5, 9.0, -3.0);
      let box = V3(0.62, boxY, -0.35);
      const bc = box.clone().add(OFF);
      const BX = bc.x, BZ = bc.z, by = bc.y;
      bBall.visible = v < B.burst;
      neck.visible = v < B.burst;
      balloon.position.copy(bc);
      if (v > B.burst) { const tf = v - B.burst; box.y = 0.6 + 4.5 * (B.burst - B.balloonBox) - 18 * tf * tf - 6 * tf; box.x += 3.5 * tf; box.z -= 2.5 * tf; }
      boxM.position.copy(box); boxM.rotation.set(0.1 * Math.sin(v * 3), v * 0.5, 0.15 * Math.sin(v * 2.1));
      // the parachute: folded under the balloon; after the burst it opens over the falling box
      if (v <= B.burst) { chute.visible = true; chute.position.set(0, -5.6, 0); chute.rotation.set(Math.PI, 0, 0); chute.scale.set(0.3, 0.9, 0.3); }
      else { const k = smooth(B.burst + 0.35, B.burst + 0.8, v); chute.visible = v > B.burst + 0.35; chute.position.set(box.x - BX, box.y - by + 1.3, box.z - BZ); chute.rotation.set(0, 0, 0); chute.scale.set(0.25 + 0.4 * k, 0.4 + 0.2 * k, 0.25 + 0.4 * k); }
      const sp = string.geometry.attributes.position;
      sp.setXYZ(0, box.x, box.y + 0.12, box.z); sp.setXYZ(1, BX, by - 5.4, BZ); sp.needsUpdate = true;
      if (v > B.burst) {
        const tb = v - B.burst, m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler();
        shredDir.forEach(([dx, dy, dz, sp2, r], k) => {
          const d = (1 - Math.exp(-tb / 0.25)) * 7 * sp2;
          const pp = V3(BX + dx * (4.2 + d), by + dy * (4.2 + d) - 4 * tb * tb, BZ + dz * (4.2 + d));
          e.set(tb * 8 * r + r * 6, tb * 5 + r * 3, tb * 6 * (1 - r)); qq.setFromEuler(e);
          m4.compose(pp, qq, V3(1, 1, 1).multiplyScalar(0.7 + 0.6 * r)); shreds.setMatrixAt(k, m4);
        });
        shreds.instanceMatrix.needsUpdate = true;
      }
      out.boxHand = (v > B.balloonBox - 0.25 && v < B.burst + 0.08) ? { p: box.clone().add(V3(-0.05, 0.08, 0.06)), w: smooth(B.balloonBox - 0.25, B.balloonBox, v) * (1 - smooth(B.burst, B.burst + 0.08, v)) } : null;
    }
    // ---- the rocket: up from far below (real speed, ~2 km/s), past you 5 m away; its exhaust blows you away ----
    {
      const on = v > B.rocketSeen - 0.4 && v < 35.2;
      rocket.visible = on; plume.mesh.visible = on;
      const dirR = V3(0.25, 0.5, 0.83).normalize();
      const pass = V3(6.0, -2.0, -6.0);
      const tr = v - B.rocketBlast;
      const nose = 40;
      // the flame's root passes you at rocketBlast
      const root = pass.clone().addScaledVector(dirR, 2000 * tr);
      rocket.position.copy(root);
      rocket.quaternion.setFromUnitVectors(V3(0, 1, 0), dirR);
      flameMat.uniforms.uT.value = v;
      // the plume: billows where it has been, widening with age (it spreads fast in air this thin)
      for (let j = 0; j < NPL; j++) {
        const age = j * 0.045;
        const tt = tr - age;
        if (tt < -1.7 || !on) { plP.set([0, -1e6, 0, 0], j * 4); plC.set([0, 0, 0, 0], j * 4); continue; }
        const pp = pass.clone().addScaledVector(dirR, 2000 * tt - 30);
        const wob = Math.sin(j * 2.1) * 40 * age;
        pp.add(V3(wob, Math.cos(j * 1.3) * 30 * age, -wob * 0.5));
        const hot = Math.exp(-age / 0.04);
        plP.set([pp.x, pp.y, pp.z, 14 + 520 * age], j * 4);
        plC.set([0.75 + 0.9 * hot, 0.82 + 0.3 * hot, 1.0 - 0.6 * hot, (0.07 + 0.8 * hot) * Math.exp(-age * 1.1)], j * 4);
      }
      plumeG.attributes.aP.needsUpdate = true; plumeG.attributes.aC.needsUpdate = true;
      // its light on you as the flame goes by
      const fl = Math.exp(-Math.pow(tr / 0.25, 2)) + 0.35 * Math.exp(-Math.max(tr, 0) / 0.8) * (tr > 0 ? 1 : 0);
      burnL.position.copy(pass).addScaledVector(dirR, Math.max(-30, Math.min(30, 2000 * tr)) - 8);
      burnL.intensity = on ? 900 * fl : 0;
      // the engine's glow: seen from km away as a bright point that grows as it comes
      headGlow.visible = on && tr < 0.6;
      headGlow.position.copy(root).addScaledVector(dirR, -6);
      const dcam = headGlow.position.distanceTo(camera.position);
      headGlow.scale.setScalar(Math.max(5, dcam * 0.03));
      headGlow.material.uniforms.uI.value = 1.2 * (1 - smooth(0.0, 0.6, tr)) * (0.35 + 0.65 * smooth(150, 900, dcam));
    }
    // your right hand on the balloon's box while you have it
    if (out.boxHand) you.armTo(0, out.boxHand.p, { grip: 0.95, w: out.boxHand.w });
    // ---- the Space Station whips past (you pass its height, ~420 km, slowed right down) ----
    {
      const T0 = B.iss - 0.45, T1 = B.iss + 0.45;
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
  const out = { scene, camera, update, you, moon, jet, iss, earthCap, earthBall, deck, balloon, rocket, boxHand: null };
  return out;
}
