// The sky and space (from 17.75 s, the change hidden inside the cloud). You stay at the origin (y = straight up); the world
// is placed round you: the Earth (NASA's day, night and cloud maps, with fields drawn in close up and the air's haze), a
// sea of cumulus 2 km up, the sky (blue thinning to black with height), the airliner 7 miles up with its contrails, a
// shooting star below you at 60 miles, then sunlight's push: the Space Station, the Earth falling away to a ball and a dot,
// the Moon sweeping past, the Sun's glare blooming to white. World frame: x = south, y = up, z = west (the low Sun).
import * as THREE from 'three';
import { makeFigure, FLAP, FILL, blend, alive, poseAt } from './figure.js';
import { POSE } from './poses.js';
import { quatUF } from './choreo.js';
import { makeAirliner, NOSE, PL } from './things.js';
import { makeStation } from './station.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { B, altAt, storyT5, distOf, speedOf, T_END } from './timeline.js';
import { smooth, clamp, lerp, rng, wobble, monoRows } from './util.js';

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
// keyed numbers: a monotone cubic through the keys (the motion carries on through each key, never stop-and-go)
const keyed = monoRows;

// the Sun's height above your horizontal (deg) through the climb: it sinks to the Earth's edge
const SUN_K = [[21.7, 24], [26, 16], [30, 9], [32.5, 14], [33.6, 22], [37.2, 22], [37.7, -25], [38.5, -140], [39.0, -160], [39.6, -168], [50, -170]];
// (from 37.2 the time-lapse turns the Earth: the Sun sets behind it (west, +z), night, and comes up over its east edge (-z)
// at 39.0; past -90 the angle keeps going round under you)
// where on Earth is under you (lat, lon deg): over Tuscany, drifting east with the winds (fast in the jet stream)
const GEO_K = [[21.7, 43.8, 11.2], [25.5, 43.8, 11.6], [27, 43.9, 13.0], [30, 44.1, 14.5], [32.5, 44.3, 16.5], [33.6, 44.6, 19.0], [37.2, 44.62, 19.1], [38.5, 44.8, 21.0]];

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

  // ---- the Space Station (week 5/iss-jump's model, real size) and the astronaut on the foot plate at the end of its
  // robot arm. Station frame (x right, y up, z back: it flies toward -z) -> world: x -> -z (east), y -> y, z -> +x: it
  // flies north, its left side (-x) toward the low Sun ----
  const station = makeStation({ crewPane: 3 });
  scene.add(station.group);
  station.group.visible = false;
  station.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const astro = makeFigure(scene, { top: 0xeeede8, kind: 'shirt', pants: 0xe8e7e1, skin: 0xf4f3ee, hair: 0xe8e7e1, hairStyle: 'cap', stripe: 0xe8e7e1, shoe: 0xd6d6d2, windK: 0, scale: 1.08 });
  {
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f1ec, roughness: 0.62 });
    const grey = new THREE.MeshStandardMaterial({ color: 0x8e9096, roughness: 0.5, metalness: 0.45 });
    const visor = new THREE.MeshStandardMaterial({ color: 0xe0ac48, roughness: 0.1, metalness: 1.0, emissive: 0x3a2408 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc23a2a, roughness: 0.6 });
    // the helmet: a white shell, the gold visor over the face
    astro.head.add(new THREE.Mesh(new THREE.SphereGeometry(0.178, 30, 22).translate(0, 0.1, -0.005), white));
    astro.head.add(new THREE.Mesh(new THREE.SphereGeometry(0.182, 30, 22, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.2, Math.PI * 0.44).translate(0, 0.1, -0.005), visor));
    astro.neck.add(new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 10, 28).rotateX(Math.PI / 2).translate(0, 0.0, 0), grey));
    // the backpack, the chest unit, a red stripe on one leg (as real crews wear)
    astro.torso.add(new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.64, 0.26, 3, 0.05).translate(0, 0.3, -0.22), white));
    astro.torso.add(new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.15, 0.1, 2, 0.02).translate(0, 0.33, 0.16), grey));
    astro.torso.add(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(0.2, 0.26, 0.16).translate(0, 0.28, 0.02), white));
    astro.legs[1].hip.add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.3, 14, 1, true).translate(0, -0.2, 0), red));
    astro.root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
  }
  astro.root.visible = false;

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
    { v: 32.4, up: [0.1, 1, 0.0], turn: 0.3, pose: 'spread' },
    { v: 33.4, up: [0.0, 1, 0.05], turn: 0.1, pose: 'brace' },
    { v: 34.2, up: [0.05, 1, 0.0], turn: 0.25, pose: 'wonder' },
    { v: 34.75, up: [0.15, 1, 0.0], turn: -0.3, pose: 'shock' },
    { v: 35.2, up: [0.5, 0.85, -0.1], turn: 0.6, pose: 'reach' },
    { v: 37.6, up: [-0.6, 0.6, -0.3], turn: 0.3, pose: 'star' },
    // (night: you float still over the city lights; at sunrise the light hits you and you are blown away from it)
    { v: 38.5, up: [0.0, 1, 0.1], turn: 0.2, pose: 'wonder' },
    { v: 39.1, up: [0.0, 1, 0.0], turn: -0.2, pose: 'shock' },
    { v: 40.7, up: [0.2, 0.3, -0.95], turn: 0.4, pose: 'star' },
    { v: 42.3, up: [0.25, 0.45, -0.85], turn: 0.3, pose: 'reach' },
    { v: 43.6, up: [0.25, 0.45, -0.85], turn: 0.4, pose: 'wonder' },
    { v: 44.8, up: [0.1, 0.6, -0.8], turn: 0.2, pose: 'tuck' },
    { v: 45.9, up: [0.1, 0.6, -0.8], turn: -0.3, pose: 'star' },
    { v: 47.0, up: [0.1, 0.6, -0.8], turn: 0.3, pose: 'spread' },
    { v: 48.6, up: [0.1, 0.6, -0.8], turn: 0.3, pose: 'reach' },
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
    [30.9, 365, 8, 3.6, 0.3, 64],
    [31.8, 380, 13, 4.2, -0.3, 64],
    [32.6, 340, 8, 4.0, 0.1, 64],
    // (the station comes from behind you: the camera north of you, looking south)
    [33.5, 285, 4, 3.8, 0.55, 64],
    [34.6, 270, 2, 3.6, 0.7, 64],
    [35.2, 280, 4, 3.6, 0.7, 64],
    // (from 35 the camera rides with the station; back with you from 37.9, then round to face the Sun)
    [37.7, 304, 15, 4.1, 0.3, 64],
    // (night: looking east over you and the dark Earth to where the Sun will come up; then the Sun stays behind you)
    [38.6, 345, 14, 3.8, -0.1, 64],
    [39.4, 360, 8, 3.5, 0.2, 64],
    [42.0, 360, 5, 3.3, 0.5, 64],
    [42.45, 366, 5, 3.4, 0.5, 64],
    // (round to see the Moon go by, and back)
    [43.05, 460, 3, 3.4, 0.45, 64],
    [44.15, 454, 3, 3.4, 0.45, 64],
    [44.85, 366, 3, 3.1, 0.5, 64],
    [47.1, 368, 2, 2.9, 0.45, 62],
    [48.3, 374, 1, 2.7, 0.4, 60],
  ];
  // the airliner's own clock: real speed while it comes at you, slowed 5x for the 0.6 s round the pass, then real again
  const jetRate = (v) => 1 - 0.8 * smooth(23.55, 23.85, v) * (1 - smooth(24.45, 24.75, v));
  function jetTau(v) { let t = 22.0, tau = 22.0; const dt = 0.01; while (t < v) { tau += jetRate(t) * dt; t += dt; } return tau; }
  const TAU0 = jetTau(B.jetBlast);

  // ---- the world through time ----
  const tmp = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const TAU = Math.PI * 2;
  const R = rng(77);
  // the start of the last step: sunlight takes over at 96.8 km
  const H5 = 96800;
  // ---- the station's catch, in its own frame ----
  const QS = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3(0, 0, -1), V3(0, 1, 0), V3(1, 0, 0)));
  const AST = V3(-0.2, 0.4, -0.5);                    // the astronaut's hips over the foot plate
  const HC = V3(-0.95, 1.15, -1.0);                    // where his hands take your wrist (out to his left, chest high)
  // how far you still are from his hands as the station comes (slow motion: the closer, the slower; 1 m at the catch)
  const D_TAU = (B.catch - B.issSeen) / Math.log(2500);
  const dOf = (v) => 2500 * Math.exp(-(v - B.issSeen) / D_TAU);
  const DIR0 = V3(-0.5, -0.3, -0.6), LEN0 = DIR0.length(); DIR0.normalize();
  // his hands (tugged back a little by you, then still where he let go)
  function issHands(v) {
    const t = Math.min(v, B.release) - B.catch;
    if (t <= 0) return HC.clone();
    return HC.clone().add(V3(-0.04 * Math.sin(t * 1.7), 0.04 * Math.sin(t * 1.3), 0.05 * Math.sin(t * 1.1) + 0.1 * smooth(0, 0.6, t)));
  }
  // the direction you stream from his hands: back along the station (the thin air it flies through), flapping slowly
  function issFlag(v) {
    const t = v - B.catch;
    return V3(-0.45 + 0.1 * Math.sin(TAU * 0.3 * t + 0.3), 0.1 + 0.2 * Math.sin(TAU * 0.4 * t + 0.4) + 0.05 * Math.sin(TAU * 0.85 * t), 1).normalize();
  }
  // your hips in the station's frame: coming straight at his hands, then (caught) swung round them out to his left and
  // streaming back; after he lets go you fall behind, slowly, then (time-lapse again) the station is gone in a moment
  function issYou(v) {
    if (v <= B.catch) return HC.clone().addScaledVector(DIR0, LEN0).add(V3(0, 0, -(dOf(v) - 1)));
    const t = v - B.catch;
    const u = clamp(t / 0.8), th = 2.6 * (1 - (1 - u) * (1 - u));
    const dir = DIR0.clone().applyAxisAngle(V3(0, 1, 0), th).lerp(issFlag(v), smooth(0.45, 0.95, t)).normalize();
    const p = issHands(v).addScaledVector(dir, lerp(LEN0, 1.12, smooth(0, 0.5, t)));
    if (v > B.release) {
      const tr = v - B.release;
      p.add(V3(0.12 * tr * tr, 0.08 * tr * tr, 0.3 * tr + 0.8 * tr * tr + 30 * (Math.exp(Math.max(0, v - 37.8) / 0.35) - 1)));
    }
    return p;
  }
  // your body in the station's frame: head toward his hands, facing out toward the camera (his left)
  function issYouQ(v) {
    const up = issHands(v).sub(issYou(Math.min(v, B.release + 0.4))).normalize();
    return quatUF(up, V3(-1, 0.45, -0.9));
  }
  // the camera while you are held: in the station's frame, out to his left, a little above, looking down at the two of
  // you with the Earth behind (v, camera xyz, look xyz, fov)
  const CS = [
    [34.9, -2.0, 1.5, -5.4, -0.7, 0.85, -1.3, 64],
    [35.6, -2.4, 1.8, -4.8, -0.8, 0.9, -0.7, 64],
    [36.4, -3.0, 2.0, -4.0, -0.95, 0.95, -0.25, 64],
    [37.2, -3.5, 2.2, -3.2, -1.1, 1.0, 0.25, 64],
    [37.95, -3.8, 2.4, -2.4, -1.2, 1.1, 0.85, 64]  ];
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
    const h = altAt(v);
    const [lat, lon] = keyed(GEO_K, v);
    U.uRot.value.copy(rotFor(lat, lon));
    // in the last step you move away along -S (the push): the world moves the other way
    const t5 = storyT5(v);
    let D = 0;
    if (v >= B.away) D = distOf(t5) - distOf(1);
    const push = S.clone().negate();
    const C = V3(0, -(R_E + h), 0).addScaledVector(push, -D);
    U.uC.value.copy(C);
    const camH = C.length() - R_E;        // your height above the ground (the camera's, near enough)
    U.uH.value = Math.max(camH, 50);
    // ---- the Earth: the cap while you're close, the whole ball from far ----
    const close = camH < 4.7e5;          // (the cap reaches the horizon up to ~500 km; past that the whole ball, which looks the same there)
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
    U.uStars.value = smooth(60000, 90000, camH) * (1 - 0.6 * smooth(B.glare - 0.1, T_END, v));
    // ---- the Moon (on your path: passed 6,500 km off at 0:40.8) ----
    const DM = distOf(storyT5(B.moon)) - distOf(1);
    const Mrel = push.clone().multiplyScalar(DM - D).add(V3(-6.5e6, 0.6e6, 0));
    moon.position.copy(Mrel);
    moon.rotation.set(0.2, -1.2, 0);
    moon.visible = v > 40;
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
    if (!YK.rows) { YK.rows = YK.map((k) => [k.v, ...k.up, k.turn]); YK.ts = YK.map((k) => k.v); YK.ps = YK.map((k) => POSE[k.pose]); }
    const [ux, uy, uz, turn] = keyed(YK.rows, v);
    const up = V3(ux, uy, uz).normalize();
    const toCam = cp.clone().normalize().applyAxisAngle(up, turn);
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
      const ang = 2.6 * Math.PI * k + 1.4 * Math.PI * smooth(24.6, 25.9, v);   // (4 pi in all: back where it started)
      q = new THREE.Quaternion().setFromAxisAngle(V3(0.2, 0, 1).normalize(), ang).multiply(q);
      off.set(-2.6 * k, 0.6 * k, 2.8 * k).multiplyScalar(1 - smooth(25.0, 25.9, v));
    }
    // the Space Station: from the catch your body is set in its frame (head toward the astronaut's hands)
    const wq = smooth(B.catch - 0.12, B.catch + 0.28, v) * (1 - smooth(B.release + 0.3, B.away + 0.3, v));
    if (wq > 0) q.slerp(QS.clone().multiply(issYouQ(v)), wq);
    // from 0:42 you tumble (slowly, never still)
    if (v > B.tumble) { const tt = v - B.tumble; q = new THREE.Quaternion().setFromAxisAngle(V3(0.6, 0.3, -0.75).normalize(), 0.9 * tt * smooth(0, 1.2, tt) + 0.25 * Math.sin(tt * 1.7)).multiply(q); }
    let P = blend(poseAt(YK.ts, YK.ps, v), POSE.flag, wq);
    P = alive(P, v, 0.12, 1.2, 5.0);
    P.t = v;
    const windK = (v < B.push ? (0.25 + 0.7 * spinK * (1 - smooth(24.8, 25.8, v))) : 0.35 + 0.4 * smooth(B.push, B.away + 0.5, v)) + 0.55 * smooth(B.catch, B.catch + 0.4, v) * (1 - smooth(B.release, B.away, v));
    P.hairBlow = [windK * 1.2, 0.2 * Math.sin(v * 2.3)];
    FLAP.uFT.value = v; FLAP.uFlap.value = windK;
    you.setPose(P);
    you.place(off, q);
    // ---- the camera follows a little behind when you're flung ----
    camera.position.copy(cp).addScaledVector(off, 0.55);
    camera.up.set(0, 1, 0);
    camera.lookAt(off.x * 0.8, lookY + off.y * 0.8, off.z * 0.8);
    camera.fov = fov;
    const shake = (0.002 + 0.02 * Math.sin(Math.PI * clamp(spinK * 1.2)) * (v < 25.5 ? 1 : 0) + 0.006 * smooth(B.away - 0.1, B.away + 0.3, v) * (1 - smooth(B.away + 0.8, B.away + 1.6, v))) * fov / 60;
    camera.rotation.x += wobble(v * 9.3, 2) * shake; camera.rotation.y += wobble(v * 8.1, 5) * shake; camera.rotation.z += wobble(v * 6.7, 8) * shake * 0.6;
    camera.near = 0.05; camera.far = 1e13;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    // ---- light on you ----
    sunL.position.copy(S).multiplyScalar(50); sunL.target.position.set(0, 0, 0); sunL.target.updateMatrixWorld();
    // in the Earth's shadow (the Sun below the Earth's edge as seen from your height) no sunlight reaches you
    const dipS = -Math.sin(Math.acos(R_E / (R_E + Math.max(camH, 1000))));
    const lit = smooth(dipS - 0.025, dipS + 0.04, S.y);
    out.lit = lit;
    sunL.intensity = 3.1 * lit;
    sunL.color.setRGB(1, 0.93, 0.82).lerp(new THREE.Color(1.0, 0.66, 0.4), Math.max(smooth(28, 33, v) * (1 - smooth(32.5, 33.6, v)), smooth(37.0, 37.5, v) * (1 - smooth(39.3, 40.6, v))));
    const low = 1 - smooth(9000, 40000, camH);
    hemi.color.setRGB(0.55, 0.7, 1.0).multiplyScalar(0.3 + 0.7 * low);
    hemi.groundColor.setRGB(0.95, 0.95, 0.98).multiplyScalar(0.25 + 0.9 * low).lerp(new THREE.Color(0.25, 0.32, 0.45), 1 - low);
    hemi.intensity = (1.1 - 0.5 * smooth(40, 43.5, v)) * (0.4 + 0.6 * Math.max(lit, smooth(40.5, 42, v)));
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
    // your right hand on the balloon's box while you have it
    if (out.boxHand) you.armTo(0, out.boxHand.p, { grip: 0.95, w: out.boxHand.w });
    // ---- the Space Station: it comes at you (slow motion; really 16,000 mph), its astronaut catches your wrist, you
    // stream out behind his hands in the thin air it flies through, he lets go and you fall behind ----
    {
      const on = v > B.issSeen - 0.3 && v < 39.3;
      station.group.visible = on; astro.root.visible = on;
      if (on) {
        const pS = issYou(v);
        // the station placed so that your hips (pS in its frame) are where you are in the world
        const Ps = off.clone().sub(pS.clone().applyQuaternion(QS));
        station.group.position.copy(Ps); station.group.quaternion.copy(QS);
        station.group.updateMatrixWorld(true);
        station.update(v, smooth(B.catch + 0.2, B.catch + 0.8, v) * (1 - smooth(B.release + 0.6, B.release + 1.2, v)));
        const toW = (p) => p.clone().applyQuaternion(QS).add(Ps);
        // the astronaut: feet in the foot plate, watching you come, leaning out to catch you
        const lean = smooth(34.5, B.catch, v);
        const AP = { ...POSE.stand, torso: [0.12 + 0.22 * lean, -0.25 * lean, 0], head: [-0.35 + 0.15 * lean, 0.25 - 0.2 * lean, 0], hipR: [-0.25, 0, -0.06], hipL: [-0.1, 0, 0.06], kneeR: 0.35, kneeL: 0.25, ankR: 0.1, ankL: 0.1 };
        astro.setPose(alive(AP, v, 0.035, 0.8, 11));
        astro.place(toW(AST), QS.clone().multiply(quatUF(V3(0, 1, 0), V3(-0.4, 0, -1))));
        astro.groundFix(Ps.y - 0.6);
        // his hands: reaching toward where your wrist will be, then holding it; after he lets go, open
        const hw = toW(issHands(v));
        const holdK = smooth(B.catch - 0.05, B.catch + 0.05, v) * (1 - smooth(B.release, B.release + 0.3, v));
        const reachK = smooth(34.4, 35.0, v);
        out.issHold = { p: hw, w: holdK, reach: reachK };
        // the camera: in the station's frame round the catch
        const wc = smooth(34.95, 35.7, v) * (1 - smooth(37.05, 37.85, v));
        if (wc > 0) {
          const [cx, cy, cz, lx, ly, lz, cf] = monoRows(CS, v);
          camera.position.lerp(toW(V3(cx, cy, cz)), wc);
          const lookNow = V3(off.x * 0.8, lookY + off.y * 0.8, off.z * 0.8);
          camera.up.set(0, 1, 0);
          camera.lookAt(lookNow.lerp(toW(V3(lx, ly, lz)), wc));
          camera.fov = lerp(camera.fov, cf, wc);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          sky.position.copy(camera.position);
        }
        camL.position.copy(camera.position).normalize().multiplyScalar(20);
        FILL.uFillDir.value.copy(camera.position).normalize();
      } else out.issHold = null;
    }
    // your left hand reaches for his hands as you come, he holds your wrist in both of his, then lets go
    if (out.issHold) {
      const h = out.issHold;
      const yk = smooth(34.85, B.catch - 0.02, v) * (1 - smooth(B.release, B.release + 0.4, v));
      if (yk > 0.001) you.armTo(1, h.p, { grip: lerp(0.3, 0.95, h.w), w: yk });
      you.root.updateMatrixWorld(true);
      const wrist = V3(); you.arms[1].wr.getWorldPosition(wrist);
      const c = h.p.clone().lerp(wrist, h.w);
      const along = h.p.clone().sub(wrist); if (along.lengthSq() < 1e-6) along.set(0, 0, 1); along.normalize();
      const aw = Math.max(h.w, h.reach * (1 - smooth(B.release + 0.2, B.release + 0.9, v)));
      if (aw > 0.001) {
        astro.armTo(1, c.clone().addScaledVector(along, 0.05).add(V3(0, 0.03, 0)), { grip: lerp(0.25, 0.95, h.w), w: aw });
        astro.armTo(0, c.clone().addScaledVector(along, -0.06).add(V3(0, -0.03, 0)), { grip: lerp(0.25, 0.95, h.w), w: aw });
      }
    }
    // the white at the end is the Sun's glare (overlay flash does the last of it)
    s.bloomBoost = glare;
    out.bloom = 0.28 + 0.9 * glare; out.bloomR = 0.35 + 0.3 * glare;
    out.exposure = 1.0;
  }
  const out = { scene, camera, update, you, moon, jet, station, astro, earthCap, earthBall, deck, balloon, boxHand: null, issHold: null };
  return out;
}
