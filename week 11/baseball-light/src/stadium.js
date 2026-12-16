// The ballpark itself: the field (one shader), the bowl (rows built as strips), the fence with its ads, the suite glass,
// the light towers and the skyline behind. Everything reads the shared fx field (fxfield.js) so the blast, the fireball
// and the flash light and burn it all the same way. People and the ball live in people.js / ball.js.
import * as THREE from 'three';
import { FXU, FX_GLSL, patchPeople } from './fxfield.js';
import { FENCE_H, FENCE_CF, FENCE_LN, TH_MAX, LOWER, UPPER, CLUB, BACK, AISLE, SEAT_W, GLASS, TOWERS, SKY_BUILDINGS, MOUND_Z, rowOf, P, fenceR } from './layout.js';

const HAZE = 'vec3(0.10, 0.13, 0.22)';
const COMMON = /* glsl */ `
${FX_GLSL}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

// ---- the field ----
function makeGround() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FXU, uLine: { value: 0 }, uFenceCF: { value: FENCE_CF }, uFenceLN: { value: FENCE_LN } },
    vertexShader: /* glsl */ `varying vec3 vWp; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vWp; uniform float uLine; uniform float uFenceCF; uniform float uFenceLN;
      ${COMMON}
      float aaStripe(float x, float w) { float f = abs(fract(x) - 0.5) * 2.0; float aa = fwidth(x) * 1.5; return smoothstep(0.5 - aa, 0.5 + aa, f) ; }
      float boxLine(vec2 p, vec2 c, vec2 hs, float w) {
        vec2 q = abs(p - c) - hs; float d = abs(max(q.x, q.y));
        return 1.0 - smoothstep(w - fwidth(d), w + fwidth(d), d);
      }
      void main() {
        vec2 p = vWp.xz;
        float r = length(p), th = atan(p.x, -p.y);
        float fence = uFenceLN + (uFenceCF - uFenceLN) * pow(cos(2.0 * th), 2.0);
        float dist = length(vWp - cameraPosition);
        // grass: mown bands across the lane, a finer grain, a little patchiness
        float band = floor(p.y / 3.3);
        float alt = mod(band, 2.0);
        float fade = 1.0 - smoothstep(0.35, 1.2, fwidth(p.y / 3.3));
        float bandMix = mix(0.5, alt, fade);
        vec3 gA = vec3(0.058, 0.255, 0.050), gB = vec3(0.092, 0.335, 0.066);
        vec3 col = mix(gA, gB, bandMix);
        float g1 = n2(p * 2.6), g2 = n2(p * 11.0), g3 = n2(p * 0.18);
        col *= 0.86 + 0.18 * g1 * (1.0 - 0.5 * smoothstep(40.0, 120.0, dist)) + 0.10 * g2 * (1.0 - smoothstep(25.0, 70.0, dist)) + 0.16 * (g3 - 0.5);
        // dirt: the home circle, the mound, the arc beyond second base, the warning track
        vec3 dirt = vec3(0.27, 0.15, 0.085) * (0.82 + 0.3 * n2(p * 5.0) + 0.15 * n2(p * 21.0));
        float dm = length(p - vec2(0.0, ${MOUND_Z.toFixed(2)}));
        float home = 1.0 - smoothstep(4.0, 4.25, r);
        float mound = 1.0 - smoothstep(2.9, 3.1, dm);
        float arc = (1.0 - smoothstep(0.0, 0.5, abs(dm - 27.0) - 2.6)) * step(${(MOUND_Z - 6).toFixed(2)}, -p.y) ;
        arc *= step(p.y, ${(MOUND_Z - 5).toFixed(2)});
        float sb = 1.0 - smoothstep(4.0, 4.3, length(p - vec2(0.0, -38.8)));
        float track = smoothstep(fence - 5.6, fence - 5.2, r) * (1.0 - smoothstep(fence - 0.1, fence, r));
        float under = smoothstep(fence - 0.05, fence + 0.05, r);
        // the base paths and foul lines run out at 45 degrees
        float lineD = 1e3, pathD = 1e3;
        for (int k = 0; k < 2; k++) {
          float s = k == 0 ? -1.0 : 1.0;
          vec2 dir = vec2(s, -1.0) * 0.70711, nrm = vec2(-dir.y, dir.x);
          float along = dot(p, dir), across = abs(dot(p, nrm));
          float on = step(0.0, along) * step(along, 27.5);
          pathD = min(pathD, mix(1e3, across, on));
          float onl = step(0.0, along) * (1.0 - step(fence, along));
          lineD = min(lineD, mix(1e3, abs(across - 0.0), onl));
        }
        float path = 1.0 - smoothstep(0.9, 1.1, pathD);
        float dirtK = max(max(home, mound), max(max(arc, sb), max(track, path)));
        col = mix(col, dirt, dirtK);
        // chalk: the foul lines, the batter's boxes
        float chalk = 0.0;
        chalk = max(chalk, (1.0 - smoothstep(0.05, 0.05 + fwidth(lineD) * 1.5, lineD)) * step(5.0, r));
        chalk = max(chalk, boxLine(p, vec2(0.98, 0.0), vec2(0.61, 0.91), 0.035));
        chalk = max(chalk, boxLine(p, vec2(-0.98, 0.0), vec2(0.61, 0.91), 0.035));
        chalk = max(chalk, boxLine(p, vec2(0.0, 1.35), vec2(0.5, 0.45), 0.03));
        col = mix(col, vec3(0.86, 0.86, 0.82), chalk * 0.92);
        // under the stands: bare concrete
        col = mix(col, vec3(0.12, 0.12, 0.13), under);
        // S3: the strip the glowing flakes burn along the lane, mound to plate
        if (uLine > 0.0) {
          float z0 = ${(MOUND_Z + 1.4).toFixed(2)};
          float zf = z0 + uLine * 17.2;
          float inLane = (1.0 - smoothstep(0.55, 1.05, abs(p.x) + 0.3 * (n2(p * 3.0) - 0.5))) * step(z0, p.y) * (1.0 - smoothstep(zf - 0.2, zf + 0.3, p.y));
          // the strip's coals: a black bed with orange cracks
          float coal = n2(p * vec2(7.0, 4.0) + 3.0);
          vec3 bed = vec3(0.012, 0.008, 0.006) + vec3(2.2, 0.55, 0.08) * smoothstep(0.62, 0.9, coal) * (0.4 + 0.6 * n2(p * 2.0 + uT * 2.0));
          col = mix(col, bed, inLane);
        }
        // the floodlights: brighter near the middle of the field, softer toward the stands
        float flood = 1.15 - 0.35 * smoothstep(30.0, 130.0, r);
        col *= flood * 1.5;
        col = applyFX(col, vWp, 1.0);
        float fog = 1.0 - exp(-dist * 0.0021);
        col = mix(col, ${HAZE}, fog * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const g = new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  return { mesh: m, mat };
}

// ---- the bowl ----
function makeStands() {
  const pos = [], nor = [], inf = [], idx = [];
  const STEP = 0.012, NS = Math.round((2 * TH_MAX) / STEP);
  // a strip along the arc between (d0,h0) and (d1,h1) measured from the fence line; kind picks the surface
  const strip = (d0, h0, d1, h1, kind, seed = 0) => {
    const base = pos.length / 3;
    for (let j = 0; j <= NS; j++) {
      const th = -TH_MAX + j * STEP, r = fenceR(th);
      const a = P(r + d0, th, h0), b = P(r + d1, th, h1);
      pos.push(...a, ...b);
      let n;
      if (Math.abs(h1 - h0) < 1e-6) n = [0, 1, 0];
      else n = [-Math.sin(th), 0, Math.cos(th)];
      nor.push(...n, ...n);
      inf.push(th, kind, h0, seed, th, kind, h1, seed);
    }
    for (let j = 0; j < NS; j++) { const o = base + j * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  };
  strip(0, 0, 0, FENCE_H, 4);                                  // the wall
  strip(0, FENCE_H, LOWER.d0, FENCE_H, 0);                     // the walkway behind it
  strip(LOWER.d0, FENCE_H, LOWER.d0, LOWER.h0, 1);
  for (const [deck, hasClub] of [[LOWER, true], [UPPER, false]]) {
    for (let k = 0; k < deck.rows; k++) {
      const { d, h } = rowOf(deck, k);
      strip(d, h, d + deck.run, h, 0, k);
      strip(d + deck.run, h, d + deck.run, h + deck.rise, 1, k);
    }
  }
  const lastL = rowOf(LOWER, LOWER.rows - 1);
  strip(lastL.d + LOWER.run, CLUB.h0, CLUB.d, CLUB.h0, 0);     // the concourse
  strip(CLUB.d, CLUB.h0, CLUB.d, CLUB.h1, 2);                  // the glass suites
  strip(CLUB.d, CLUB.h1, UPPER.d0, CLUB.h1, 0);
  strip(UPPER.d0, CLUB.h1, UPPER.d0, UPPER.h0, 1);
  const lastU = rowOf(UPPER, UPPER.rows - 1);
  strip(lastU.d + UPPER.run, BACK.h0, BACK.d, BACK.h0, 0);
  strip(BACK.d, BACK.h0, BACK.d, BACK.h1, 3);                  // the tall back facade
  strip(BACK.d, BACK.h1, BACK.d + 6, BACK.h1, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aInf', new THREE.Float32BufferAttribute(inf, 4));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FXU, uWindow: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aInf; varying vec4 vInf; varying vec3 vWp; varying vec3 vN;
      uniform vec2 uCollapse;
      // stop 6: the stands sag and slump toward the field as the shock reaches them (people.js / events.js use the same curve)
      void main() {
        vInf = aInf; vN = normal;
        vec3 pos = position;
        if (uCollapse.y > 0.5) {
          float r = length(position.xz);
          float j = fract(sin(floor((aInf.x + 0.44) / 0.05) * 91.7) * 43758.5453);
          float tr = -0.9 * log(max(1.0e-4, 1.0 - max(r - 8.0, 0.0) / 300.0));
          float c = smoothstep(0.0, 1.5, uCollapse.x - tr - j * 0.25);
          pos.y -= c * mix(2.4, 7.7, smoothstep(18.0, 26.0, position.y));
          pos.xz -= normalize(position.xz) * c * 6.0;
        }
        vec4 w = modelMatrix * vec4(pos, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vInf; varying vec3 vWp; varying vec3 vN; uniform float uWindow;
      ${COMMON}
      void main() {
        float th = vInf.x, kind = vInf.y, hh = vInf.z;
        float r = length(vWp.xz);
        float u = th * r;                                      // metres along the row
        float a = (th + ${TH_MAX.toFixed(3)}) / ${AISLE.toFixed(3)};
        float fr = a - floor(a + 0.5);
        float aisle = 1.0 - smoothstep(0.6, 0.8, abs(fr) * ${AISLE.toFixed(3)} * r);
        vec3 N = normalize(vN);
        vec3 col;
        float dist = length(vWp - cameraPosition);
        if (kind < 0.5) {                                      // tread: concrete
          col = vec3(0.27, 0.27, 0.29) * (0.85 + 0.3 * n2(vWp.xz * 1.7));
          col = mix(col, vec3(0.5, 0.5, 0.52), aisle);
        } else if (kind < 1.5) {                               // riser: the seat backs
          float sec = floor(a);
          vec3 blue = mix(vec3(0.05, 0.16, 0.55), vec3(0.035, 0.12, 0.45), mod(sec, 2.0));
          float seatU = fract(u / ${SEAT_W.toFixed(2)});
          float gap = smoothstep(0.0, 0.12, seatU) * (1.0 - smoothstep(0.9, 1.0, seatU));
          col = blue * (0.55 + 0.55 * gap) * (0.9 + 0.2 * h21(vec2(floor(u / ${SEAT_W.toFixed(2)}), floor(hh * 2.0))));
          col = mix(col, vec3(0.5, 0.5, 0.52), aisle);
        } else if (kind < 2.5) {                               // the suite level: dark glass band, steel floors
          float fl = fract((hh - ${CLUB.h0.toFixed(2)}) / 3.8);
          col = vec3(0.02, 0.025, 0.04) + vec3(0.12) * smoothstep(0.93, 1.0, fl);
        } else if (kind < 3.5) {                               // the back facade: concrete piers, a lit LED band
          float pier = smoothstep(0.0, 0.1, fract(u / 7.5)) * (1.0 - smoothstep(0.88, 1.0, fract(u / 7.5)));
          col = vec3(0.30, 0.30, 0.33) * (0.55 + 0.45 * pier) * (0.9 + 0.2 * n2(vec2(u * 0.3, hh * 0.4)));
          float yb = (vWp.y - ${(BACK.h1 - 2.2).toFixed(2)});
          float band = smoothstep(0.0, 0.2, yb) * (1.0 - smoothstep(1.6, 1.8, yb));
          float wv = 0.5 + 0.5 * sin(floor(u / 1.5) * 0.9 + uT * 1.6);
          vec3 led = mix(vec3(0.25, 0.5, 2.2), vec3(2.2, 1.9, 1.5), step(0.55, wv));
          col = mix(col, led, band);
        } else {                                               // the outfield wall: padding, ad panels, a yellow top
          float panel = floor(u / 8.0);
          vec3 pc = 0.5 + 0.5 * cos(6.2832 * (h21(vec2(panel, 3.0)) + vec3(0.0, 0.33, 0.67)));
          pc = mix(pc, vec3(0.9, 0.1, 0.08), step(0.82, h21(vec2(panel, 7.0))));
          float inPanel = smoothstep(0.55, 0.65, vWp.y) * (1.0 - smoothstep(2.55, 2.65, vWp.y)) * smoothstep(0.0, 0.1, fract(u / 8.0)) * (1.0 - smoothstep(0.92, 1.0, fract(u / 8.0)));
          float word = step(0.45, h21(vec2(floor(u * 1.7), panel + 11.0))) * smoothstep(1.2, 1.3, vWp.y) * (1.0 - smoothstep(1.9, 2.0, vWp.y));
          vec3 panelCol = mix(pc * 0.8, vec3(0.95), word * 0.9);
          col = mix(vec3(0.02, 0.10, 0.05), panelCol, inPanel);
          col = mix(col, vec3(0.95, 0.75, 0.08), smoothstep(2.82, 2.9, vWp.y));
        }
        // the floodlights: the stands that face the field catch them, the higher and further rows a little less
        vec3 L = normalize(vec3(0.15, 0.55, 1.0));
        float lit = 0.55 + 0.6 * max(dot(N, L), 0.0);
        lit *= 1.0 - 0.28 * smoothstep(3.0, 48.0, vWp.y);
        col *= lit * 1.9;
        col = applyFX(col, vWp, 1.0);
        float fog = 1.0 - exp(-dist * 0.0018);
        col = mix(col, ${HAZE}, fog * 0.5);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// ---- the suite glass: one instanced pane per window, lit from inside; stop 3's shock bursts them ----
function makeGlass(scene) {
  const n = GLASS.length;
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FXU },
    vertexShader: /* glsl */ `
      attribute float aB; attribute float aS; varying vec2 vUv; varying float vB; varying float vS; varying vec3 vWp;
      void main() { vUv = uv; vB = aB; vS = aS; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying float vB; varying float vS; varying vec3 vWp;
      ${COMMON}
      void main() {
        // vB: 0 whole .. 1 the burst (white flash, then the cracks go to nothing)
        vec3 room = mix(vec3(1.7, 1.25, 0.7), vec3(0.7, 1.0, 1.7), step(0.8, vS)) * (0.35 + 0.9 * vS);
        float frame = smoothstep(0.0, 0.05, vUv.x) * (1.0 - smoothstep(0.95, 1.0, vUv.x)) * smoothstep(0.0, 0.06, vUv.y) * (1.0 - smoothstep(0.94, 1.0, vUv.y));
        vec3 col = mix(vec3(0.02), room * (0.8 + 0.3 * vUv.y), frame);
        float crack = smoothstep(0.02, 0.0, abs(fract((vUv.x + vUv.y * 0.7) * 6.0) - 0.5) - 0.46) * smoothstep(0.0, 0.5, vB);
        col = mix(col, vec3(2.5), clamp(vB * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.35, 0.6, vB)) + crack * 0.6);
        col = applyFX(col, vWp, 0.0);
        float dist = length(vWp - cameraPosition);
        col = mix(col, ${HAZE}, (1.0 - exp(-dist * 0.0018)) * 0.5);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const aB = new THREE.InstancedBufferAttribute(new Float32Array(n), 1), aS = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aB', aB); geo.setAttribute('aS', aS);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const seeds = GLASS.map((_, i) => { const x = Math.sin(i * 91.7) * 43758.5; return x - Math.floor(x); });
  GLASS.forEach((w, i) => { aS.setX(i, seeds[i] < 0.12 ? 0.0 : seeds[i] < 0.2 ? 0.88 : 0.35 + 0.65 * seeds[i]); });
  mesh.frustumCulled = false;
  scene.add(mesh);
  // each pane is placed once (a hair in front of the facade); a burst changes aB, and hides the pane once it is gone
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const whole = GLASS.map((w) => {
    e.set(0, -w.th, 0); q.setFromEuler(e);
    pv.set(w.x - Math.sin(w.th) * 0.06, w.y, w.z + Math.cos(w.th) * 0.06);
    return new THREE.Matrix4().compose(pv, q, sv.set(w.w, w.h, 1));
  });
  whole.forEach((m, i) => mesh.setMatrixAt(i, m));
  const gone = new Uint8Array(n), cur = new Float32Array(n).fill(-9);
  let dirty = true;
  return {
    mesh, mat,
    // b: the window's burst progress (<= 0 whole, 0..1 the flash and cracks, >= 1 gone)
    set(i, b) {
      b = Math.max(0, b);
      if (cur[i] === b) return;
      cur[i] = b; aB.setX(i, b); dirty = true;
      const g = b >= 1 ? 1 : 0;
      if (g !== gone[i]) { mesh.setMatrixAt(i, g ? hide : whole[i]); gone[i] = g; }
    },
    commit() { if (dirty) { mesh.instanceMatrix.needsUpdate = true; aB.needsUpdate = true; dirty = false; } },
  };
}

// ---- the skyline behind the bowl ----
function makeSkyline(scene) {
  const n = SKY_BUILDINGS.length;
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FXU },
    vertexShader: /* glsl */ `
      attribute float aSeed; varying vec3 vL; varying vec3 vN; varying float vSeed; varying vec3 vWp;
      void main() {
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vL = position * sc; vN = normal; vSeed = aSeed;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vWp = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vL; varying vec3 vN; varying float vSeed; varying vec3 vWp;
      ${COMMON}
      void main() {
        vec3 an = abs(vN);
        float across = an.x > 0.5 ? vL.z : vL.x;
        vec2 cell = vec2(floor(across / 2.6), floor(vL.y / 3.6));
        vec2 f = vec2(fract(across / 2.6), fract(vL.y / 3.6));
        float win = smoothstep(0.1, 0.2, f.x) * (1.0 - smoothstep(0.75, 0.85, f.x)) * smoothstep(0.15, 0.25, f.y) * (1.0 - smoothstep(0.7, 0.8, f.y));
        float on = step(0.42, h21(cell + vSeed * 91.0));
        vec3 base = vec3(0.045, 0.055, 0.085);
        vec3 lit = mix(vec3(1.8, 1.25, 0.65), vec3(0.8, 1.1, 1.8), step(0.8, h21(cell + vSeed * 37.0)));
        vec3 col = base + lit * win * on * 0.55 * (an.y > 0.5 ? 0.0 : 1.0);
        col = mix(col, vec3(0.1, 0.12, 0.2), step(0.5, an.y));
        float dist = length(vWp - cameraPosition);
        float fog = 1.0 - exp(-dist * 0.0013);
        col = mix(col, vec3(0.17, 0.15, 0.26), fog * 0.8);
        col = applyFX(col, vWp, 0.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const aSeed = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aSeed', aSeed);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3(), e = new THREE.Euler();
  SKY_BUILDINGS.forEach((b, i) => {
    e.set(0, -b.th, 0); q.setFromEuler(e);
    m4.compose(pv.set(b.x, 0, b.z), q, sv.set(b.w, b.h, b.d));
    mesh.setMatrixAt(i, m4);
    aSeed.setX(i, b.seed);
  });
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, mat };
}

// ---- the field's furniture: mound, rubber, plate, second base ----
function makeProps(scene) {
  const dirt = patchPeople(new THREE.MeshStandardMaterial({ color: 0x4a2a16, roughness: 1 }), 'dirt');
  const white = patchPeople(new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7 }), 'white');
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.75, 0.26, 28), dirt);
  mound.position.set(0, 0.13, MOUND_Z);
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.05, 0.15), white);
  rubber.position.set(0, 0.28, MOUND_Z);
  const sh = new THREE.Shape();
  sh.moveTo(-0.216, -0.216); sh.lineTo(0.216, -0.216); sh.lineTo(0.216, 0); sh.lineTo(0, 0.216); sh.lineTo(-0.216, 0);
  const plate = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI / 2), white);
  plate.position.set(0, 0.03, 0);
  const second = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.38), white);
  second.position.set(0, 0.05, -38.8);
  const g = new THREE.Group();
  g.add(mound, rubber, plate, second);
  scene.add(g);
  return { group: g, dirt, white };
}

export function makeStadium(scene, glows) {
  const ground = makeGround();
  scene.add(ground.mesh);
  const stands = makeStands();
  scene.add(stands.mesh);
  const glass = makeGlass(scene);
  const skyline = makeSkyline(scene);
  const props = makeProps(scene);
  // light towers: a pole and a bank of lamps (the lamps are drawn as glows: the brightest things in the frame); stop 6 brings
  // two of them down toward the field (a group per tower, turned about its foot)
  const poleMat = new THREE.MeshBasicMaterial({ color: 0x14161c });
  const bankMat = new THREE.MeshBasicMaterial({ color: 0x0c0d12 });
  const towers = TOWERS.map((t) => {
    const [x, , z] = P(t.r, t.th, 0);
    const grp = new THREE.Group(); grp.position.set(x, 0, z);
    const toward = new THREE.Vector3(-x, 0, -z).normalize();         // toward the plate: the way it falls
    const pole = new THREE.Mesh(new THREE.BoxGeometry(2.6, t.h, 2.6).translate(0, t.h / 2, 0), poleMat);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(19, 11, 1.2), bankMat);
    bank.position.set(0, t.h + 4.5, 0);
    bank.lookAt(0, t.h + 4.5, 0);
    grp.add(pole, bank);
    scene.add(grp);
    return { x, z, h: t.h + 4.5, th: t.th, grp, toward, axis: new THREE.Vector3(toward.z, 0, -toward.x), fall: 0 };
  });
  const lamps = [];
  const L = new THREE.Vector3();
  for (const t of towers) {
    const side = new THREE.Vector3(t.toward.z, 0, -t.toward.x);
    for (let a = 0; a < 6; a++) for (let b = 0; b < 4; b++) {
      L.set(0, t.h, 0).addScaledVector(side, (a - 2.5) * 3.0).addScaledVector(t.toward, 0.9); L.y += (b - 1.5) * 2.4;
      lamps.push({ t, local: L.clone() });
    }
  }
  const _w = new THREE.Vector3(), _q = new THREE.Quaternion();
  // tilt tower i by angle psi (radians) toward the field
  function fallTower(i, psi) {
    const t = towers[i];
    t.fall = psi;
    t.grp.quaternion.setFromAxisAngle(t.axis, psi);
    t.grp.position.set(t.x, -Math.sin(Math.min(psi, 1.5)) * 0.0, t.z);
    t.grp.updateMatrixWorld(true);
  }
  return {
    ground, stands, glass, skyline, props, towers, lamps, fallTower,
    tick(glowsApi, k = 1) { for (const { t, local } of lamps) { _w.copy(local).applyQuaternion(t.grp.quaternion).add(t.grp.position); glowsApi.add(_w.x, _w.y, _w.z, 7, 1.3 * k, 1.25 * k, 1.1 * k); } },
  };
}
