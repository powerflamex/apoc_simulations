// The buildings and the tower: one instanced box each, their faces drawn in the shader. At story time 0 the wind hits
// every face at once: each window bursts (a two-frame white glint, then a dark open hole) between 0.004 and 0.03 s; the
// spandrels and cladding strip off cell by cell over the next second, leaving bare slab edges over dark floors. Blocks
// whose frames give way (failS) lean over, away from you, about their east foot, their top floors breaking off. The tower
// (kind 4) is a glass curtain wall that becomes a skeleton of slab edges, columns and its concrete core, and leans late.
import * as THREE from 'three';
import { BUILDINGS, TOWER } from './layout.js';

export const CU = {
  uS: { value: 0 }, uTime: { value: 0 },
  uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() },
  uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uHazeD: { value: 2500 }, uSunCol: { value: new THREE.Color(1, 0.8, 0.6) },
};

// the lean, shared by the shader (vertex) and JS (things attached to a building)
export const leanAngle = (s, failS, max) => { const t = Math.max(0, s - failS); return Math.min(max, 0.05 * t + 0.16 * t * t); };

const PARS = /* glsl */ `
uniform float uS; uniform float uTime;
uniform vec3 uSun; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uHaze; uniform float uHazeD; uniform vec3 uSunCol;
varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol; varying vec4 vL;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rect(vec2 f, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); return s.x * s.y; }
vec3 skyRefl(vec3 r) {
  float h = clamp(r.y, -0.3, 1.0);
  vec3 c = mix(uSkyLo, uSkyHi, pow(smoothstep(0.0, 0.8, h), 0.6));
  c += uSunCol * 1.6 * pow(max(dot(normalize(r), uSun), 0.0), 90.0);
  return mix(c, vec3(0.16, 0.15, 0.15), smoothstep(0.0, -0.15, r.y));
}
`;

const LOOK = /* glsl */ `
  #include <emissivemap_fragment>
  {
    float kind = floor(vS.y + 0.5);
    float seed = floor(vS.x * 1009.0 + 0.5);
    float H = vS.w;
    vec3 base = vCol;
    vec3 V = normalize(vWP - cameraPosition);
    bool sx = abs(vON.x) > 0.5;
    float W = sx ? vSc.z : vSc.x;
    float u = ((sx ? vLoc.z : vLoc.x) + 0.5) * W;
    float y = (vLoc.y + 0.5) * vSc.y;
    float face = floor(vON.x + 0.5) * 2.0 + floor(vON.z + 0.5) + 3.0;
    bool tower = kind > 3.5;
    float FH = kind > 1.5 && kind < 2.5 ? 3.9 : tower ? 4.2 : 3.6;
    float g0 = tower ? ${TOWER.lobby.toFixed(1)} : kind > 1.5 && kind < 2.5 ? 4.6 : 5.0;
    float colW = tower ? 3.0 : kind < 0.5 ? 1.6 : kind < 1.5 ? 2.6 : kind < 2.5 ? 3.1 : 3.3;
    float nCol = max(1.0, floor(W / colW + 0.5)); colW = W / nCol;
    vec2 g = vec2(u / colW, (y - g0) / FH);
    vec2 id = floor(g), f = fract(g);
    vec2 fw = max(fwidth(g), vec2(1e-4));
    float far = smoothstep(0.2, 0.55, max(fw.x, fw.y));
    float ok = step(0.0, g.y) * step(y, H - 1.2);
    float s = uS;
    // when this cell's glass bursts, and when its cladding is stripped
    float bt = 0.004 + 0.026 * h21(id * 0.71 + vec2(seed, face));
    float burst = step(bt, s);
    float glint = step(bt, s) * (1.0 - step(bt + 0.0045, s));
    float ct = 0.03 + 0.95 * pow(h21(id * 1.37 + vec2(face, seed * 0.3)), 1.6) * (1.0 - 0.35 * clamp(y / 60.0, 0.0, 1.0));
    float strip = step(ct, s) * (1.0 - step(abs(kind - 2.0), 0.5));
    vec3 room = vec3(0.045, 0.04, 0.037) * (0.7 + 0.6 * h21(id * 2.1 + seed));
    vec3 slab = vec3(0.62, 0.6, 0.56);
    if (abs(vON.y) < 0.5) {
      vec3 N = normalize(vWN);
      vec3 refl = skyRefl(reflect(V, N));
      float fres = 0.2 + 0.8 * pow(1.0 - abs(dot(V, N)), 3.0);
      vec3 col = base; float win = 0.0;
      vec3 glass = vec3(0.0);
      if (tower) {
        // curtain wall: mullions every 1.5 m, spandrel band at each floor; after: slab edges, columns every 9 m, the core
        float mull = 1.0 - rect(fract(vec2(u / 1.5, 0.5)), vec2(0.06, -1.0), vec2(0.94, 2.0), vec2(fw.x * 2.0));
        float spand = 1.0 - smoothstep(0.78 - fw.y, 0.82 + fw.y, f.y);
        glass = mix(base * 0.3, refl * base * 1.4, 0.35 + 0.3 * fres);
        vec3 pre = mix(glass, base * 0.5, mull * 0.6);
        pre = mix(pre, base * 0.42 + refl * 0.15, (1.0 - spand) * 0.7);
        // skeleton: the slab edge (bottom 14% of each floor), columns, the core's grey seen through the open floors
        float slabE = (1.0 - smoothstep(0.16 - fw.y, 0.2 + fw.y, f.y)) * (1.0 - far * 0.5);
        float colm = 1.0 - smoothstep(0.035, 0.05 + fw.x * 3.0, abs(fract(u / 9.0 + 0.5) - 0.5));
        float core = smoothstep(0.3, 0.33, u / W) * (1.0 - smoothstep(0.67, 0.7, u / W));
        vec3 inside = mix(room * 0.8, vec3(0.12, 0.115, 0.11) * (0.75 + 0.25 * h21(id + 3.0)), core * 0.85);
        // the sky through the floors near the edges (the far side's glass is gone too)
        inside = mix(inside, mix(uSkyLo, uSkyHi, 0.4) * 0.35, (1.0 - core) * smoothstep(0.42, 0.5, abs(u / W - 0.5)) * 0.6);
        vec3 bare = mix(inside, vec3(0.5, 0.48, 0.45) * (0.8 + 0.2 * h21(id)), max(slabE, colm * 0.35));
        // a few panels still hang on (blue glass), most are gone
        float keep = step(0.86, h21(id * 2.7 + 11.0)) * (1.0 - smoothstep(1.0, 4.0, s));
        bare = mix(bare, glass * 0.8, keep * (1.0 - slabE));
        float gone = max(burst, 0.0);
        col = mix(pre, bare, gone) * ok + base * 0.5 * (1.0 - ok);
        // some spandrels hang on a while
        col = mix(col, base * 0.45, (1.0 - strip) * gone * (1.0 - spand) * 0.8 * ok);
        totalEmissiveRadiance += refl * base * (0.25 + 0.5 * fres) * (1.0 - gone) * ok;
        // the lobby: tall open bays between columns
        if (y < g0) {
          float bay = fract((u - 3.75) / 7.5);           // (columns at x = +-3.75, +-11.25...: you go in between two)
          float colL = smoothstep(0.86, 0.88 + fw.x * 4.0, abs(bay - 0.5) * 2.0);
          // (inside: dark, the core's grey wall deep in the middle, the light from the far side's open bays)
          float cw = smoothstep(0.32, 0.34, u / W) * (1.0 - smoothstep(0.66, 0.68, u / W));
          vec3 deep = mix(vec3(0.012, 0.011, 0.01), vec3(0.06, 0.058, 0.055), cw) + mix(uSkyLo, uSkyHi, 0.3) * 0.08 * (1.0 - cw) * smoothstep(1.5, 6.0, y);
          vec3 lob = mix(mix(refl * 0.8, room * 2.0, 0.3), deep, burst);
          col = mix(lob, vec3(0.36, 0.35, 0.33), max(colL, step(g0 - 1.2, y)));
        }
        win = 1.0;
      } else if (kind < 0.5 || kind > 2.5 || (kind > 0.5 && kind < 1.5)) {
        // glass offices (ribbon windows), concrete offices (window grid), hotels / flats (windows + balcony slabs)
        vec2 a0 = kind < 0.5 ? vec2(0.04, 0.3) : kind < 1.5 ? vec2(0.14, 0.28) : vec2(0.12, 0.2);
        vec2 a1 = kind < 0.5 ? vec2(0.96, 0.97) : kind < 1.5 ? vec2(0.86, 0.9) : vec2(0.88, 0.94);
        win = rect(f, a0, a1, fw) * ok;
        glass = mix(base * 0.25, refl * mix(vec3(1.0), base * 1.5, 0.35), 0.5 + 0.5 * fres);
        vec3 wall = kind < 0.5 ? base * 0.5 : base;
        float slabE = 1.0 - smoothstep(0.1 - fw.y, 0.14 + fw.y, f.y);
        vec3 hole = mix(room, room * 2.2, smoothstep(0.75, 0.98, f.y));
        vec3 openC = mix(hole, slab * 0.85, slabE);
        vec3 c0 = mix(wall, glass, mix(win, 0.85 * ok, far));
        vec3 c1 = mix(wall, hole, mix(win, 0.8 * ok, far));
        col = mix(c0, c1, burst);
        col = mix(col, openC, strip * ok * (1.0 - far * 0.3));
        if (kind > 2.5) col = mix(col, slab * 0.95, (1.0 - smoothstep(0.08, 0.12, f.y)) * ok * (1.0 - far));     // balcony slabs
        totalEmissiveRadiance += refl * (0.12 + 0.3 * fres) * mix(win, 0.9 * ok, far) * (1.0 - burst) * 0.9;
      } else {
        // old stucco blocks: punched windows with shutters; the windows burst, the walls take hits
        win = rect(f, vec2(0.3, 0.2), vec2(0.7, 0.82), fw) * ok;
        glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        vec3 hole = room * (0.8 + 0.4 * f.y);
        col = mix(base, mix(glass, hole, burst), win * (1.0 - far));
        col = mix(col, base * 0.78 + mix(glass, hole, burst) * 0.22, far * ok * 0.55);
        // shutters torn off: the band either side of each window turns darker (bare plaster)
        float sh = rect(f, vec2(0.18, 0.2), vec2(0.82, 0.82), fw) * (1.0 - win) * ok;
        col = mix(col, base * 0.7, sh * step(0.5, h21(id + seed)) * burst);
        // chunks of wall knocked out over the first seconds
        float knock = step(h21(id * 3.3 + seed), 0.35 * smoothstep(0.1, 1.5, s)) * ok;
        col = mix(col, room * 1.3, knock * (1.0 - far * 0.5));
        totalEmissiveRadiance += refl * 0.12 * fres * win * (1.0 - far) * (1.0 - burst);
      }
      // the shattering glint (two frames per pane)
      totalEmissiveRadiance += vec3(1.6, 1.65, 1.7) * glint * max(win, 0.5) * ok;
      // street level: shop fronts (glass bursts, the shops' insides dark)
      if (y < g0 && !tower) {
        float nb = max(1.0, floor(W / 5.5));
        float bw = W / nb;
        float bay = fract(u / bw);
        float bid = floor(u / bw);
        float pane = step(0.3, y) * step(y, g0 - 1.6) * step(0.06, bay) * step(bay, 0.94);
        vec3 inside = mix(vec3(0.6, 0.48, 0.36), vec3(0.42, 0.47, 0.52), step(0.55, h21(vec2(bid, seed)))) * (0.5 + 0.4 * h21(vec2(floor(bay * 6.0), seed)));
        float sbt = 0.004 + 0.02 * h21(vec2(bid, seed + 7.0));
        vec3 shop = mix(mix(inside * 0.5, refl * 0.6, 0.45 * fres), inside * 0.18, step(sbt, s));
        col = mix(base * 0.75, shop, pane);
        float bandF = step(g0 - 1.5, y) * step(y, g0 - 0.3);
        vec3 bc = mix(0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h21(vec2(bid, seed * 2.1)))), vec3(0.25, 0.22, 0.2), 0.4);
        // the signs over the shops tear off at once (bare fascia left)
        col = mix(col, mix(bc, base * 0.55, step(0.008 + 0.01 * h21(vec2(bid, 2.0)), s)), bandF * step(0.4, h21(vec2(bid + 7.0, seed))));
        totalEmissiveRadiance += vec3(1.5) * step(sbt, s) * (1.0 - step(sbt + 0.0045, s)) * pane;
      }
      diffuseColor.rgb = col;
    } else {
      diffuseColor.rgb = base * 0.42 + 0.05 * h21(floor(vWP.xz * 0.5));
    }
    // the floors breaking off the top of a block that has given way (jagged, top first)
    if (vS.z < 50.0) {
      float t = max(0.0, s - vS.z);
      float cut = H * (1.0 - 0.32 * smoothstep(0.0, 1.6, t)) - 4.0 * h21(vec2(floor(u / 4.0), seed)) * step(0.05, t);
      if (y > cut && abs(vON.y) < 0.5) discard;
    }
  }
`;

function facadeMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  const VERT = /* glsl */ `
    // lean: the whole box tips over about its east foot, the top going along vL.zw (east, a little north for the tower)
    {
      vec4 wi = instanceMatrix * vec4(transformed, 1.0);
      if (aL.x < 50.0) {
        float t = max(0.0, uS - aL.x);
        float th = min(aL.y, 0.05 * t + 0.16 * t * t);
        vec2 d = normalize(aL.zw);
        vec3 c = vec3(instanceMatrix[3].xyz);
        float hd = length(vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz))) * 0.5;
        vec2 p0 = c.xz + d * hd * 0.7;                  // the pivot line passes through the foot on the far side
        vec2 rel = wi.xz - p0;
        float hh = dot(rel, d);
        vec2 perp = rel - d * hh;
        float nh = hh + wi.y * sin(th);
        float ny = wi.y * cos(th);
        wi.xz = p0 + perp + d * nh; wi.y = ny;
      }
      transformed = (inverse(instanceMatrix) * wi).xyz;
    }`;
  const patchV = (vs) => vs
    .replace('#include <common>', `#include <common>
      attribute vec4 aS; attribute vec3 aCol; attribute vec4 aL; uniform float uS;
      varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol; varying vec4 vL;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLoc = position - vec3(0.0, 0.5, 0.0); vON = normal; vS = aS; vCol = aCol; vL = aL;
      vSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      ${VERT}
      { vec4 wpp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWP = wpp.xyz; }
      vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / (vSc * vSc)));`);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, CU);
    shader.vertexShader = patchV(shader.vertexShader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${PARS}`)
      .replace('#include <emissivemap_fragment>', LOOK)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vWP - cameraPosition) * (vS.y > 3.5 ? 0.55 : 1.0) / uHazeD));`);
  };
  m.customProgramCacheKey = () => 'spin-facade-v1';
  // the shadow pass leans the boxes too
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uS = CU.uS;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aL; uniform float uS;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${VERT}`);
  };
  depth.customProgramCacheKey = () => 'spin-facade-depth-v1';
  return { m, depth };
}

// a plain material with the same distance haze
export function hazed(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader, r) => {
    if (prev) prev(shader, r);
    shader.uniforms.uHaze = CU.uHaze; shader.uniforms.uHazeD = CU.uHazeD;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 hw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          hw = instanceMatrix * hw;
          #endif
          vHW = (modelMatrix * hw).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHW; uniform vec3 uHaze; uniform float uHazeD;')
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vHW - cameraPosition) / uHazeD));`);
  };
  const key = m.customProgramCacheKey ? m.customProgramCacheKey() : '';
  m.customProgramCacheKey = () => `hazed-${key}`;
  return m;
}

export function makeCity(world) {
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  // the tower: shaft, a set-back crown, a spire (all lean together)
  const T = TOWER, tz = -(T.D + T.d / 2);
  const towerParts = [
    { x: 0, z: tz, w: T.w, d: T.d, h: T.h, y: 0, kind: 4, col: 0x2c5878 },
    { x: -6, z: tz, w: T.w * 0.78, d: T.d * 0.86, h: 26, y: T.h, kind: 4, col: 0x2c5878 },
    { x: -12, z: tz, w: T.w * 0.48, d: T.d * 0.6, h: 22, y: T.h + 26, kind: 4, col: 0x2c5878 },
  ];
  const ALL = [...BUILDINGS.map((b) => ({ x: b.x + b.side * b.dep / 2, z: -b.D, w: b.dep, d: b.w, h: b.h, y: 0, kind: b.kind, col: b.col, failS: b.failS, lean: b.lean, side: b.side })),
    ...towerParts.map((p) => ({ ...p, failS: 2.9, lean: 0.11, tower: true }))];
  const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const n = ALL.length;
  const aS = new Float32Array(n * 4), aCol = new Float32Array(n * 3), aL = new Float32Array(n * 4);
  const { m, depth } = facadeMaterial();
  const mesh = new THREE.InstancedMesh(geo, m, n);
  ALL.forEach((b, i) => {
    m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z);
    mesh.setMatrixAt(i, m4);
    aS.set([(i * 0.6180339) % 1, b.kind, b.tower ? 99 : (b.failS < 50 ? b.failS : 99), b.h], i * 4);
    col.set(b.col).convertSRGBToLinear();
    aCol.set([col.r, col.g, col.b], i * 3);
    // lean: failS, max angle, direction (east; the tower east and a little north so the lean shows head-on)
    if (b.tower) aL.set([b.failS, b.lean, -0.45, -1], i * 4);
    else aL.set([b.failS < 50 ? b.failS : 99, 0.62, 0, -1], i * 4);
  });
  // (the tower's parts share one pivot: the shader leans each box about its own foot, so the crown and spire are moved
  // in JS each frame to ride on the shaft's top instead; see frame())
  geo.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 4));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  geo.setAttribute('aL', new THREE.InstancedBufferAttribute(aL, 4));
  mesh.customDepthMaterial = depth;
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  world.add(mesh);
  const iT = BUILDINGS.length;
  // the crown and the spire: leaned rigidly with the shaft (their own lean switched off, their matrices set here)
  for (const k of [1, 2]) aL[(iT + k) * 4] = 99;
  const shaftTop = new THREE.Vector3();
  return {
    mesh, towerIndex: iT,
    frame(s) {
      CU.uS.value = s;
      // the shaft's lean (same formula as the shader): pivot on its far foot line, toward (-0.45, -1)
      const th = Math.min(0.11, (() => { const t = Math.max(0, s - 2.9); return 0.05 * t + 0.16 * t * t; })());
      const d = new THREE.Vector2(-0.45, -1).normalize();
      const P = towerParts[0];
      const hd = Math.hypot(P.w, P.d) * 0.5;
      const p0 = new THREE.Vector2(P.x, P.z).addScaledVector(d, hd * 0.7);
      const lean = (x, y, z, out) => {
        const rx = x - p0.x, rz = z - p0.y, hh = rx * d.x + rz * d.y;
        const px = rx - d.x * hh, pz = rz - d.y * hh;
        const nh = hh + y * Math.sin(th), ny = y * Math.cos(th);
        return out.set(p0.x + px + d.x * nh, ny, p0.y + pz + d.y * nh);
      };
      for (const k of [1, 2]) {
        const Q = towerParts[k];
        lean(Q.x, Q.y, Q.z, shaftTop);
        // rotation: about the axis perpendicular to d, by th
        const axis = new THREE.Vector3(d.y, 0, -d.x).normalize();
        const q = new THREE.Quaternion().setFromAxisAngle(axis, -th);
        m4.compose(shaftTop, q, new THREE.Vector3(Q.w, Q.h, Q.d));
        mesh.setMatrixAt(iT + k, m4);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return th;
    },
  };
}
