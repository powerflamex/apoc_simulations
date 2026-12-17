// The street: pavements and road (one shader with each world's marks on it), the shop buildings (one instanced box each,
// their street faces drawn in the shader: lit shop windows, a sign band, flats above), the cloth awnings, the lamp posts,
// the tower at the end. Damage keys (set per world by world.js through SU):
//   uKind 0 venus .. 4 glass; uLT local time; uAcid awnings dissolving; uBurn awnings burning; uStormD the glass storm's
//   front (things farther than it are stripped); uBurst shop windows burst (Neptune); uTowerStrip the tower's glass gone.
import * as THREE from 'three';
import { LU } from './look.js';
import { SHOPS, TOWER, LAMPS, KERB, ROAD1, FRONT_L, FRONT_R, LANE } from './layout.js';

export const SU = {
  uKind: { value: 0 }, uLT: { value: 0 }, uAcid: { value: 0 }, uBurn: { value: 0 }, uStormD: { value: 1e4 }, uBurst: { value: -1 },
  uTowerStrip: { value: 0 }, uFaces: { value: 0 }, uFrostN: { value: 0 }, uChipN: { value: 0 }, uIronN: { value: 0 }, uGlitN: { value: 0 },
  uFireRoad: { value: new THREE.Vector4(0, 0, 0, 0) }, uAcidN: { value: 0 }, uDrip: { value: 0 },
  // lights mirrored in the wet street (xyz, strength) and their colours; soft shadows under people and cars (x, z, r, k)
  uLights: { value: Array.from({ length: 24 }, () => new THREE.Vector4(0, -100, 0, 0)) }, uLightCol: { value: Array.from({ length: 24 }, () => new THREE.Color()) },
  uShadows: { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

export const GLSL_COMMON = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uHemiSky, uHemiGnd, uFogCol, uSkyTop, uSkyHor, uSkyGlow; uniform float uFogD, uT, uNight;
float hh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hh3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1, 0)), f.x), mix(hh(i + vec2(0, 1)), hh(i + vec2(1, 1)), f.x), f.y); }
float fb(vec2 p) { return vn(p) * 0.55 + vn(p * 2.1 + 5.3) * 0.3 + vn(p * 4.7 + 1.7) * 0.15; }
vec3 shade(vec3 alb, vec3 N) {
  float up = N.y * 0.5 + 0.5;
  vec3 amb = mix(uHemiGnd, uHemiSky, up);
  float d = max(dot(N, uSunDir), 0.0);
  return alb * (amb + uSunCol * d * 0.55);
}
vec3 fogit(vec3 c, float dist) { return mix(c, uFogCol, 1.0 - exp(-pow(uFogD * dist, 1.5))); }
vec3 skyRef(vec3 r) { float e = clamp(r.y, 0.0, 1.0); return mix(uSkyHor, uSkyTop, pow(e, 0.6)) + uSkyGlow * (1.0 - e); }
`;

function groundMat() {
  return new THREE.ShaderMaterial({
    uniforms: { ...LU, ...SU },
    vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uKind, uLT, uFrostN, uChipN, uIronN, uGlitN, uStormD, uAcidN; uniform vec4 uFireRoad;
      uniform vec4 uLights[24]; uniform vec3 uLightCol[24]; uniform vec4 uShadows[48];
      varying vec3 vW;
      // one mark per cell: does a drop land here, when, and how big (cell size cs, how many cells get one n)
      vec4 mark(vec2 p, float cs, float n, float span, float seed) {
        vec2 c = floor(p / cs);
        float h1 = hh(c + seed), h2 = hh(c * 1.7 + seed + 3.1), h3 = hh(c * 2.3 + seed + 7.7);
        vec2 ctr = (c + 0.2 + 0.6 * vec2(h2, h3)) * cs;
        float t0 = h1 * span;
        float on = step(h3, n);
        return vec4(length(p - ctr), uLT - t0, on, h2);
      }
      void main() {
        vec3 P = vW;
        float dist = length(P - cameraPosition);
        vec2 p = P.xz;
        bool pave = P.x < ${KERB.toFixed(2)} || P.x > ${ROAD1.toFixed(2)};
        vec3 alb;
        float rough = 0.0;
        if (pave) {
          // concrete slabs 0.6 m, joints dark, a little colour variation
          vec2 g = p / 0.6; vec2 f = fract(g); vec2 id = floor(g);
          float j = smoothstep(0.0, 0.04, f.x) * smoothstep(1.0, 0.96, f.x) * smoothstep(0.0, 0.04, f.y) * smoothstep(1.0, 0.96, f.y);
          alb = vec3(0.42, 0.41, 0.39) * (0.86 + 0.2 * hh(id)) * (0.55 + 0.45 * j) * (0.9 + 0.2 * fb(p * 3.0));
          // the kerb stones: lighter granite
          float kd = min(abs(P.x - ${KERB.toFixed(2)}), abs(P.x - ${ROAD1.toFixed(2)}));
          alb = mix(alb, vec3(0.55, 0.54, 0.52) * (0.9 + 0.15 * vn(p * 4.0)), step(kd, 0.25));
          rough = 0.55;
        } else {
          alb = vec3(0.16, 0.16, 0.17) * (0.85 + 0.3 * fb(p * 1.3)) * (0.9 + 0.2 * vn(p * 31.0));
          // lane lines: dashed white between the lanes, solid edge lines, the parking bay line
          float lx = P.x;
          float dash = step(fract(p.y / 6.0), 0.5);
          float w1 = 1.0 - smoothstep(0.06, 0.08, abs(lx - 7.0));
          float w2 = (1.0 - smoothstep(0.05, 0.07, abs(lx - 3.8))) * step(fract(p.y / 5.5), 0.08) + (1.0 - smoothstep(0.05, 0.07, abs(lx - 3.8)));
          float w3 = (1.0 - smoothstep(0.06, 0.08, abs(lx - 10.2)));
          float line = max(w1 * dash, max(w2 * 0.8, w3 * 0.8));
          alb = mix(alb, vec3(0.75, 0.74, 0.7), line * 0.85);
          rough = 0.3;
        }
        vec3 N = vec3(0.0, 1.0, 0.0);
        vec3 col = shade(alb, N);
        // wet: the sky in the street, strongest at a grazing look, puddles in the dips
        vec3 V = normalize(P - cameraPosition);
        vec3 R = reflect(V, N);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        float puddle = smoothstep(0.55, 0.7, fb(p * 0.45 + 11.0));
        float wetK = clamp(fres * (0.55 - rough * 0.4) + puddle * 0.35, 0.0, 0.85);
        col = mix(col, skyRef(R) * 0.75, wetK);
        // soft shadows under people, cars, the cart (overcast: wide and faint)
        float sh = 0.0;
        for (int i = 0; i < 48; i++) {
          vec4 S = uShadows[i];
          if (S.z <= 0.0) continue;
          float d = length((p - S.xy) * vec2(1.0, 1.0));
          sh = max(sh, S.w * (1.0 - smoothstep(S.z * 0.25, S.z, d)));
        }
        col *= 1.0 - 0.62 * sh;
        // lights mirrored in the wet street: long streaks under headlights, shop windows, fires
        vec3 Vd = normalize(P - cameraPosition);
        vec3 refl = vec3(0.0);
        for (int i = 0; i < 24; i++) {
          vec4 L = uLights[i];
          if (L.w <= 0.0) continue;
          vec3 Lm = vec3(L.x, 2.0 * P.y - L.y, L.z);
          vec3 Ld = normalize(Lm - cameraPosition);
          float dl = length(Lm - cameraPosition);
          float wh = 0.004 + 0.18 / dl;
          float dh = (Vd.x * Ld.z - Vd.z * Ld.x);
          float dv = Vd.y - Ld.y;
          float k = exp(-pow(dh / wh, 2.0)) * exp(-pow(dv / (wh * 7.0 + 0.02), 2.0));
          refl += uLightCol[i] * L.w * k;
        }
        col += refl * (0.25 + 0.75 * puddle) * (0.5 + 0.5 * (1.0 - rough));
        // rain rings in the puddles (Venus, Titan: big slow ones)
        if (uKind < 1.5) {
          float cs = uKind < 0.5 ? 0.35 : 0.9;
          vec2 c = floor(p / cs); float ph = hh(c);
          float per = uKind < 0.5 ? 0.55 : 1.8;
          float age = fract(uLT / per + ph) * per;
          vec2 ctr = (c + 0.5 + 0.3 * (vec2(hh(c + 2.0), hh(c + 5.0)) - 0.5)) * cs;
          float rr = length(p - ctr), rad = age * (uKind < 0.5 ? 0.45 : 0.25);
          float ring = exp(-pow((rr - rad) / 0.012, 2.0)) * (1.0 - age / per);
          col += ring * (puddle * 0.7 + 0.15) * mix(uSkyHor, vec3(1.0), 0.3) * 0.6 * smoothstep(40.0, 5.0, dist);
        }
        if (uKind < 0.5) {
          // the acid: every drop that lands eats a pit that stays: dark brown, a yellow-stained rim
          vec4 m = mark(p, 0.42, uAcidN, 9.0, 13.0);
          float on = m.z * step(0.0, m.y);
          float sz = (0.025 + 0.05 * m.w) * clamp(m.y / 0.8, 0.25, 1.0);
          float pit = (1.0 - smoothstep(sz * 0.7, sz, m.x + 0.01 * vn(p * 60.0))) * on;
          float rimA = (1.0 - smoothstep(sz, sz * 1.8, m.x)) * on;
          col = mix(col, vec3(0.55, 0.5, 0.15) * (uHemiSky + 0.2), rimA * 0.6);
          col = mix(col, vec3(0.07, 0.045, 0.02), pit * 0.9);
          // and the puddles shine a sickly yellow-green and fizz
          float fz = step(0.985, hh(floor(p * 40.0) + floor(uLT * 12.0)));
          col = mix(col, vec3(0.75, 0.72, 0.25) * (uHemiSky + 0.3), puddle * 0.25);
          col += fz * puddle * vec3(0.9, 0.9, 0.6) * 0.5 * smoothstep(20.0, 3.0, dist);
        } else if (uKind < 1.5) {
          // frost stars where the big drops land: white rime spreading from each, a few spikes
          vec4 m = mark(p, 0.8, uFrostN, 9.0, 1.0);
          float g = clamp(m.y / 0.6, 0.0, 1.0);
          float ang = atan(p.y - floor(p.y / 0.8) * 0.8, p.x - floor(p.x / 0.8) * 0.8);
          float spikes = 0.7 + 0.3 * sin(ang * 7.0 + m.w * 20.0);
          float fr = (1.0 - smoothstep(0.05, 0.28 * g * spikes, m.x)) * m.z * step(0.0, m.y);
          col = mix(col, vec3(0.88, 0.92, 1.0) * (uHemiSky * 0.8 + 0.45), fr * 0.9);
          // the flash fire's scorch: a dark sooty band along the road and pavement after the fire passes
          float burnt = uFireRoad.x * smoothstep(uFireRoad.y + 1.0, uFireRoad.y - 1.0, -P.z) * smoothstep(-0.5, 1.0, -P.z - 1.9);
          col *= 1.0 - 0.45 * burnt * (0.6 + 0.4 * fb(p * 2.0));
        } else if (uKind < 2.5) {
          // chips: pale chipped craters, a glowing stone in some
          vec4 m = mark(p, 0.55, uChipN, 9.0, 4.0);
          float hit = m.z * step(0.0, m.y);
          float cr = (1.0 - smoothstep(0.03, 0.09 + 0.06 * m.w, m.x)) * hit;
          col = mix(col, vec3(0.7, 0.7, 0.72) * (uHemiSky + 0.2), cr * 0.75);
          col = mix(col, vec3(0.05), (1.0 - smoothstep(0.0, 0.035, m.x)) * hit * 0.8);
          float glowS = (1.0 - smoothstep(0.0, 0.03, m.x)) * hit * exp(-max(m.y, 0.0) / 2.5);
          col += glowS * vec3(2.5, 2.4, 2.2);
        } else if (uKind < 3.5) {
          // iron: glowing pools where the drops land, cooling from yellow to red to black
          vec4 m = mark(p, 0.6, uIronN, 9.0, 8.0);
          float hit = m.z * step(0.0, m.y);
          float sz = 0.06 + 0.12 * m.w;
          float pool = (1.0 - smoothstep(sz * 0.6, sz, m.x + 0.03 * vn(p * 30.0))) * hit;
          float heat = exp(-max(m.y, 0.0) / 1.8);
          vec3 glow = mix(vec3(1.4, 0.18, 0.02), vec3(3.0, 1.6, 0.4), heat);
          col = mix(col, vec3(0.03, 0.025, 0.02), pool * 0.9);
          col += pool * glow * (0.25 + 0.95 * heat);
          // scorch round each pool
          col *= 1.0 - 0.5 * (1.0 - smoothstep(sz, sz * 2.2, m.x)) * hit;
        } else {
          // glass: sparkling grit piling up
          float g = hh(floor(p * 55.0));
          float tw = step(0.992 - 0.01 * uGlitN, g) * (0.5 + 0.5 * sin(uLT * 20.0 + g * 60.0));
          col += tw * vec3(1.4, 1.6, 2.0) * smoothstep(30.0, 3.0, dist);
          col = mix(col, vec3(0.6, 0.7, 0.85) * uHemiSky, 0.12 * uGlitN * smoothstep(0.5, 0.8, vn(p * 2.0)));
        }
        col = fogit(col, dist);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// the buildings: each box's street face drawn here (shop front, sign band, flats above); tower = kind 1
function facadeMat() {
  return new THREE.ShaderMaterial({
    uniforms: { ...LU, ...SU },
    vertexShader: /* glsl */ `
      attribute vec3 aSize; attribute vec4 aInfo; attribute vec3 aWall; attribute vec3 aSign;
      varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec4 vInfo; varying vec3 vWall; varying vec3 vSign; varying vec3 vSize;
      void main() {
        vec4 w = instanceMatrix * vec4(position, 1.0);
        w = modelMatrix * w;
        vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vL = position * aSize; vInfo = aInfo; vWall = aWall; vSign = aSign; vSize = aSize;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uKind, uLT, uStormD, uBurst, uTowerStrip, uFaces, uDrip;
      varying vec3 vW; varying vec3 vN; varying vec3 vL; varying vec4 vInfo; varying vec3 vWall; varying vec3 vSign; varying vec3 vSize;
      float box(vec2 f, vec2 a, vec2 b) { vec2 s = step(a, f) * step(f, b); return s.x * s.y; }
      void main() {
        vec3 N = normalize(vN);
        float dist = length(vW - cameraPosition);
        float seed = vInfo.x, side = vInfo.y, kind = vInfo.z;
        bool street = abs(N.x) > 0.5 && N.x * side < 0.0;       // the face toward the street
        bool tower = kind > 0.5;
        float y = vL.y + vSize.y * 0.5;
        float u = tower ? (abs(N.x) > 0.5 ? vL.z : vL.x) : -vL.z;
        float W = tower ? (abs(N.x) > 0.5 ? vSize.z : vSize.x) : vSize.z;
        vec3 alb = vWall;
        vec3 emis = vec3(0.0);
        vec3 V = normalize(vW - cameraPosition);
        float stripped = step(uStormD + 4.0 * hh(vec2(seed, floor(y / 3.0))), -vW.z);
        if (tower) {
          // a glass curtain wall: mullions every 1.5 m, floors every 3.6 m; stripped cells show slab edges and dark floors
          vec2 g = vec2(u / 1.5, y / 3.6); vec2 f = fract(g); vec2 id = floor(g);
          float mull = 1.0 - box(f, vec2(0.05, 0.08), vec2(0.95, 0.97));
          vec3 R = reflect(V, N);
          vec3 glass = skyRef(R) * vec3(0.55, 0.65, 0.8) * (0.8 + 0.3 * hh(id)) + uNight * vec3(0.9, 0.7, 0.4) * step(0.7, hh(id + 3.0)) * 0.6;
          alb = mix(glass, vec3(0.55, 0.56, 0.58), mull);
          float gone = step(hh(id * 1.31 + 2.0), uTowerStrip * 1.15 - 0.15 + 0.3 * (y / ${TOWER.h.toFixed(1)}));
          vec3 skel = mix(vec3(0.06, 0.065, 0.075), vec3(0.42, 0.42, 0.44), step(0.82, f.y) + step(f.x, 0.06) * 0.6);
          alb = mix(alb, skel, gone);
          vec3 col = shade(alb, N) * (1.0 - mull * 0.0);
          if (!(N.y > 0.5)) col = mix(col, alb * 0.9 + shade(alb, N) * 0.2, (1.0 - gone) * (1.0 - mull) * 0.6);
          col = fogit(col, dist);
          gl_FragColor = vec4(col, 1.0);
          return;
        }
        float dMask = 0.0;
        if (street) {
          // Venus: the sign's letters run, dripping down over the shop windows
          float dcol = floor(u * 9.0);
          float dOn = step(0.18, u / W) * step(u / W, 0.82) * step(0.5, hh(vec2(dcol, seed)));
          float dLen = uDrip * (0.4 + 1.5 * hh(vec2(dcol, seed + 1.0)));
          dMask = dOn * step(abs(fract(u * 9.0) - 0.5), 0.1 + 0.06 * step(y, 3.2 - dLen + 0.12)) * step(3.2 - dLen, y) * step(y, 3.6) * step(0.001, uDrip);
          if (y < 0.35) alb = vec3(0.3, 0.29, 0.28);
          else if (y < 3.2) {
            // the shop window band: bays 1.9 m, mullions, a door in one bay, warm light inside with shelves
            float bw = W / max(1.0, floor(W / 1.9));
            vec2 f = vec2(fract(u / bw), (y - 0.35) / 2.85);
            float bay = floor(u / bw);
            float door = step(abs(bay - floor(hh(vec2(seed, 1.0)) * W / bw)), 0.1);
            float glassA = box(f, vec2(0.04, 0.03), vec2(0.96, door > 0.5 ? 0.97 : 0.95));
            vec3 inside = vec3(1.0, 0.82, 0.55) * (0.55 + 0.45 * f.y) * (0.75 + 0.5 * hh(vec2(seed, bay)));
            float shelf = step(0.82, fract(f.y * 3.0 + 0.1)) * (1.0 - door);
            inside *= 1.0 - 0.6 * shelf;
            // silhouettes of people sheltering inside (after they run in), against the light
            float pp = hh(vec2(bay, seed * 9.0));
            vec2 hp = vec2(f.x - (0.3 + 0.4 * pp), f.y - 0.62);
            float head = 1.0 - smoothstep(0.08, 0.1, length(hp * vec2(1.0, 0.7)));
            float body = box(f, vec2(0.3 + 0.4 * pp - 0.17, 0.0), vec2(0.3 + 0.4 * pp + 0.17, 0.55));
            inside *= 1.0 - 0.85 * uFaces * step(0.35, pp) * max(head, body);
            vec3 R = reflect(V, N);
            vec3 gl = inside * (1.1 - 0.3 * uNight) + skyRef(R) * 0.18;
            // burst (Neptune): the pane is gone, jagged teeth round the frame, dark inside
            float bt = uBurst + 0.25 * hh(vec2(seed, bay + 4.0)) + max(0.0, 70.0 - (-vW.z)) * 0.015;   // far ones first, coming toward you
            float broke = step(0.0, uBurst) * step(bt, uLT);
            float teeth = step(0.88 + 0.08 * vn(vec2(u * 9.0, y * 9.0)), max(abs(f.x - 0.5), abs(f.y - 0.5)) * 2.0);
            gl = mix(gl, mix(inside * 0.25, vec3(0.75, 0.8, 0.85) * uHemiSky, teeth), broke);
            alb = mix(vec3(0.12, 0.12, 0.13), vec3(0.0), glassA);
            emis = gl * glassA * (1.0 - stripped * 0.92);
          } else if (y < 4.1) {
            // the sign band: a dark fascia, bright lettering
            float lx = u / W;
            float txt = step(0.18, lx) * step(lx, 0.82) * step(0.2, (y - 3.2) / 0.9) * step((y - 3.2) / 0.9, 0.8);
            float letters = step(0.35, vn(vec2(u * 3.2, seed * 50.0))) * step(0.15, fract(u * 1.7));
            alb = vec3(0.08, 0.08, 0.09);
            emis = vSign * 1.6 * txt * letters * (1.0 - stripped);

          } else {
            // flats above: punched windows on a 2.6 m x 3.3 m grid, a cornice at the top
            vec2 g = vec2(u / 2.6, (y - 4.3) / 3.3); vec2 f = fract(g); vec2 id = floor(g);
            float win = box(f, vec2(0.25, 0.22), vec2(0.75, 0.82)) * step(y, vSize.y - 1.0);
            vec3 R = reflect(V, N);
            vec3 wcol = skyRef(R) * 0.35 + vec3(0.04, 0.045, 0.05);
            float lit = step(0.72 - 0.35 * uNight, hh(id + seed * 13.0));
            emis = win * lit * vec3(1.0, 0.78, 0.5) * (0.35 + 0.7 * uNight) * (1.0 - stripped);
            alb = mix(vWall * (0.9 + 0.12 * vn(vec2(u, y) * 3.0)), wcol, win);
            float sill = box(f, vec2(0.22, 0.17), vec2(0.78, 0.22));
            alb = mix(alb, vWall * 1.25 + 0.1, sill);
            alb = mix(alb, vWall * 0.7, step(vSize.y - 0.8, y));
          }
        } else {
          alb = vWall * 0.85;
        }
        emis = mix(emis, vSign * 1.4, dMask);
        // stripped by the glass storm: raw concrete, the glass gone
        alb = mix(alb, vec3(0.2, 0.21, 0.24), stripped * 0.7);
        vec3 col = shade(alb, N) + emis;
        col = fogit(col, dist);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// awnings: sloped cloth over each shop front (instanced), with a front flap; striped
function awningMat() {
  return new THREE.ShaderMaterial({
    uniforms: { ...LU, ...SU },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aAw; attribute vec3 aC1; attribute vec3 aC2;
      uniform float uAcid, uBurn, uLT, uKind;
      varying vec3 vW; varying vec2 vUv; varying vec4 vAw; varying vec3 vC1; varying vec3 vC2; varying vec3 vN;
      float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      void main() {
        vUv = uv; vAw = aAw; vC1 = aC1; vC2 = aC2;
        vec3 p = position;
        // the cloth sags between its frame, more as the acid eats it: strips hang down (Venus) or curl (fire)
        float wid = aAw.x;
        float x = p.x * wid;
        float k = clamp(uAcid - aAw.w, 0.0, 1.0);
        float strip = 0.5 + 0.5 * sin(x * 6.5 + aAw.y * 40.0) * sin(x * 2.3 + 1.0);
        p.y -= k * k * uv.y * (0.25 + 1.1 * strip);
        p.z -= k * uv.y * 0.15;
        vec4 w = modelMatrix * instanceMatrix * vec4(p.x * wid, p.y, p.z, 1.0);
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${GLSL_COMMON}
      uniform float uAcid, uBurn, uLT, uKind, uStormD;
      varying vec3 vW; varying vec2 vUv; varying vec4 vAw; varying vec3 vC1; varying vec3 vC2; varying vec3 vN;
      void main() {
        float wid = vAw.x;
        vec2 q = vec2(vUv.x * wid, vUv.y * 2.2);
        float nz = fb(q * 3.0 + vAw.y * 10.0) * 0.7 + vn(q * 11.0) * 0.3;
        // the acid: holes open and grow, brown scorched edges
        float a = clamp(uAcid - vAw.w, 0.0, 1.0);
        if (a > 0.0 && nz < a * 1.05 - 0.08) discard;
        float b = clamp(uBurn - vAw.w, 0.0, 1.2);
        if (b > 0.0 && nz < b - 0.15) discard;
        if (-vW.z > uStormD - 2.0) discard;
        float stripe = step(0.5, fract(vUv.x * wid / 0.9));
        vec3 alb = mix(vC1, vC2, stripe);
        alb *= 0.85 + 0.2 * vn(q * 20.0);
        float edgeA = a > 0.0 ? smoothstep(a * 1.05 + 0.04, a * 1.05 - 0.08, nz) : 0.0;
        alb = mix(alb, vec3(0.25, 0.17, 0.06), edgeA);
        float edgeB = b > 0.0 ? smoothstep(b + 0.08, b - 0.15, nz) : 0.0;
        alb = mix(alb, vec3(0.03, 0.02, 0.015), edgeB);
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        vec3 col = shade(alb, N) * (gl_FrontFacing ? 1.0 : 0.6);
        // underneath: lit by the shop window glow
        col += alb * vec3(1.0, 0.8, 0.55) * 0.35 * (gl_FrontFacing ? 0.0 : 1.0);
        if (b > 0.0) col += vec3(3.0, 1.1, 0.25) * smoothstep(0.06, 0.0, abs(nz - (b - 0.15))) * 1.5;
        if (a > 0.0) col += vec3(0.7, 0.65, 0.2) * smoothstep(0.03, 0.0, abs(nz - (a * 1.05 - 0.08))) * 0.5;
        col = fogit(col, length(vW - cameraPosition));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export function makeStreet(scene) {
  // ---- ground: pavements raised 0.12 m, the road at 0 ----
  const gm = groundMat();
  const plane = (x0, x1, z0, z1, y) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z0 - z1, 1, 1).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const m = new THREE.Mesh(g, gm); m.frustumCulled = false; scene.add(m); return m;
  };
  plane(-40, KERB, 40, -330, 0.12);
  plane(KERB, ROAD1, 40, -330, 0);
  plane(ROAD1, 60, 40, -330, 0.12);
  plane(-200, 200, -330, -900, 0.0);
  // kerb faces
  const kerbM = new THREE.MeshStandardMaterial({ color: 0x8a8884, roughness: 0.7 });
  for (const x of [KERB, ROAD1]) { const k = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 370).translate(x, 0.06, -145), kerbM); scene.add(k); }

  // ---- shops ----
  const n = SHOPS.length + 1;
  const bg = new THREE.InstancedBufferGeometry().copy(new THREE.BoxGeometry(1, 1, 1));
  const aSize = new Float32Array(n * 3), aInfo = new Float32Array(n * 4), aWall = new Float32Array(n * 3), aSign = new Float32Array(n * 3);
  const C = new THREE.Color();
  const bm = new THREE.InstancedMesh(bg, facadeMat(), n);
  const M = new THREE.Matrix4();
  SHOPS.forEach((s, i) => {
    const cx = s.x + (s.side < 0 ? -s.d / 2 : s.d / 2);
    M.makeTranslation(cx, s.h / 2, s.z); M.scale(new THREE.Vector3(s.d, s.h, s.w));
    bm.setMatrixAt(i, M);
    aSize.set([s.d, s.h, s.w], i * 3); aInfo.set([s.seed, s.side, 0, 0], i * 4);
    C.set(s.wall).convertSRGBToLinear(); aWall.set([C.r, C.g, C.b], i * 3);
    C.set(s.sign).convertSRGBToLinear(); aSign.set([C.r, C.g, C.b], i * 3);
  });
  {
    const i = SHOPS.length, T = TOWER;
    M.makeTranslation(T.x, T.h / 2, T.z); M.scale(new THREE.Vector3(T.w, T.h, T.d));
    bm.setMatrixAt(i, M);
    aSize.set([T.w, T.h, T.d], i * 3); aInfo.set([0.5, 1, 1, 0], i * 4);
    aWall.set([0.4, 0.42, 0.45], i * 3); aSign.set([0, 0, 0], i * 3);
  }
  bg.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 3));
  bg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(aInfo, 4));
  bg.setAttribute('aWall', new THREE.InstancedBufferAttribute(aWall, 3));
  bg.setAttribute('aSign', new THREE.InstancedBufferAttribute(aSign, 3));
  bm.frustumCulled = false;
  scene.add(bm);
  // a plaza block behind the tower, and far blocks so the street doesn't end in sky
  {
    const far = new THREE.Mesh(new THREE.BoxGeometry(400, 60, 30).translate(0, 30, -330), new THREE.MeshStandardMaterial({ color: 0x8a8a90, roughness: 0.9 }));
    scene.add(far);
  }

  // ---- awnings: 2 m deep, from 3.15 m at the wall down to 2.6 m, a 0.32 m flap at the front ----
  const AW = SHOPS.filter((s) => s.hasAwn);
  const ag0 = new THREE.PlaneGeometry(1, 1, 24, 10);
  {
    // reshape: x across (-0.5..0.5 of the width), v 0..1: slope 0..0.82, flap 0.82..1
    const p = ag0.attributes.position, uv = ag0.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i), v = 1 - uv.getY(i);
      const sl = Math.min(v / 0.82, 1), fl = Math.max(0, (v - 0.82) / 0.18);
      const out = 2.0 * sl, y = 3.15 - 0.55 * sl - 0.32 * fl;
      p.setXYZ(i, u - 0.5, y, out);
      uv.setXY(i, u, v);
    }
    ag0.computeVertexNormals();
  }
  const ag = new THREE.InstancedBufferGeometry().copy(ag0);
  const aAw = new Float32Array(AW.length * 4), aC1 = new Float32Array(AW.length * 3), aC2 = new Float32Array(AW.length * 3);
  const am = new THREE.InstancedMesh(ag, awningMat(), AW.length);
  AW.forEach((s, i) => {
    // local +z points out from the wall toward the street
    M.makeRotationY(s.side < 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(s.x, 0, s.z);
    am.setMatrixAt(i, M);
    aAw.set([s.w - 0.6, s.seed, s.side, 0], i * 4);
    C.set(s.awn[0]).convertSRGBToLinear(); aC1.set([C.r, C.g, C.b], i * 3);
    C.set(s.awn[1]).convertSRGBToLinear(); aC2.set([C.r, C.g, C.b], i * 3);
  });
  const awA = new THREE.InstancedBufferAttribute(aAw, 4);
  ag.setAttribute('aAw', awA);
  ag.setAttribute('aC1', new THREE.InstancedBufferAttribute(aC1, 3));
  ag.setAttribute('aC2', new THREE.InstancedBufferAttribute(aC2, 3));
  am.frustumCulled = false;
  scene.add(am);
  // each awning's delay (its .w): how long after the street-wide value it starts to go (set per world)
  function setAwningDelay(fn) { AW.forEach((s, i) => { awA.array[i * 4 + 3] = fn(s, i); }); awA.needsUpdate = true; }

  // ---- lamp posts ----
  const lampM = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, metalness: 0.6 });
  const headM = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd8a0, emissiveIntensity: 0.4 });
  for (const L of LAMPS) {
    const side = L.x < 6 ? 1 : -1;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 7.5, 8).translate(0, 3.75, 0), lampM));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.08).translate(side * 0.7, 7.4, 0), lampM));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.3).translate(side * 1.35, 7.3, 0), headM));
    g.position.set(L.x, L.x < 6 ? 0.12 : 0.12, L.z);
    scene.add(g);
  }

  return {
    awnings: AW, setAwningDelay, lampHead: headM,
    // the awning's centre front edge in world space (for smoke, flames, debris)
    awnFront(s) { return { x: s.x + (s.side < 0 ? 1.9 : -1.9), y: 2.6, z: s.z }; },
  };
}
