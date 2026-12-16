// The buildings: one instanced box per building with its front drawn in the shader (window grids that mirror the sky, glass
// towers, older blocks with cornices, shop fronts at street level). A face that lies on the cut (aS.z = 1, the face toward +z)
// shows what the cut went through: floor slabs, rooms with their back walls and lamps, like an open doll's house.
// Works inside a scaled group (the far half): uK is that scale, so the haze uses true distances.
import * as THREE from 'three';

export function makeFacadeUniforms() {
  return {
    uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uHazeD: { value: 9000 }, uK: { value: 1 }, uGlow: { value: 0 }, uVeil: { value: 0 }, uVeilCol: { value: new THREE.Color(1, 0.6, 0.3) },
  };
}

const PARS = /* glsl */ `
uniform float uTime; uniform vec3 uSun; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uHaze; uniform float uHazeD; uniform float uK; uniform float uGlow;
uniform float uVeil; uniform vec3 uVeilCol;
varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rect(vec2 f, vec2 a, vec2 b, vec2 w) { vec2 s = smoothstep(a - w, a + w, f) * (1.0 - smoothstep(b - w, b + w, f)); return s.x * s.y; }
vec3 skyRefl(vec3 r) {
  float h = clamp(r.y, -0.3, 1.0);
  vec3 c = mix(uSkyLo, uSkyHi, pow(smoothstep(0.0, 0.8, h), 0.6));
  c += vec3(1.0, 0.95, 0.85) * 1.5 * pow(max(dot(normalize(r), uSun), 0.0), 120.0);
  return mix(c, vec3(0.32, 0.31, 0.3), smoothstep(0.0, -0.15, r.y));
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
    if (vS.z > 0.5 && vON.z > 0.5) {
      // the cut: an open doll's house. Floors every 3.4 m, rooms 4-6 m wide, each with its own wall colour and a lamp
      float FH = 3.4;
      float fl = y / FH, fid = floor(fl), fy = fract(fl);
      float rw = 4.2 + 1.6 * h21(vec2(fid, seed));
      float rx = u / rw + 0.37 * h21(vec2(fid * 3.1, seed)), rid = floor(rx), fx = fract(rx);
      float r1 = h21(vec2(rid + fid * 17.0, seed + 3.0)), r2 = h21(vec2(rid * 1.7 + fid * 5.0, seed + 9.0));
      vec3 wall = mix(vec3(0.78, 0.7, 0.58), 0.5 + 0.45 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + r1)), 0.55) * (0.45 + 0.35 * fy);
      // a lamp glow on the ceiling, furniture as dark blocks on the floor
      float lamp = exp(-(pow((fx - 0.5) * 3.0, 2.0) + pow((fy - 0.86) * 5.0, 2.0)));
      float furn = step(fy, 0.3 + 0.2 * r2) * step(0.12, fx) * step(fx, 0.2 + 0.5 * r2) + step(fy, 0.22) * step(0.62, fx) * step(fx, 0.9);
      vec3 col = wall * (1.0 - 0.55 * clamp(furn, 0.0, 1.0));
      float lit = step(0.35, r2);
      // the slabs and the walls between rooms: pale broken concrete with the steel showing
      float slab = max(step(fy, 0.07), step(0.965, fy));
      float part = step(fx, 0.035) + step(0.975, fx);
      float edge = clamp(slab + part, 0.0, 1.0);
      col = mix(col, vec3(0.72, 0.7, 0.66) * (0.8 + 0.3 * h21(floor(vec2(u, y) * 4.0))), edge);
      diffuseColor.rgb = col;
      totalEmissiveRadiance += vec3(1.0, 0.82, 0.55) * lamp * lit * 0.9 * (1.0 - edge) + wall * 0.16 * lit * (1.0 - edge);
    } else if (abs(vON.y) < 0.5) {
      float FH = kind > 1.5 && kind < 2.5 ? 3.7 : 3.4;
      float g0 = kind > 1.5 && kind < 2.5 ? 4.8 : 5.4;
      float colW = kind > 0.5 && kind < 1.5 ? 1.7 : kind > 1.5 && kind < 2.5 ? 3.1 : 2.5 + 0.6 * h21(vec2(seed, 2.0));
      float nCol = max(1.0, floor(W / colW + 0.5)); colW = W / nCol;
      vec2 g = vec2(u / colW, (y - g0) / FH);
      vec2 id = floor(g), f = fract(g);
      vec2 fw = max(fwidth(g), vec2(1e-4));
      float far = smoothstep(0.15, 0.45, max(fw.x, fw.y));
      float ok = step(0.0, g.y) * step(y, H - 1.5);
      vec3 N = normalize(vWN);
      vec3 refl = skyRefl(reflect(V, N));
      float fres = 0.2 + 0.8 * pow(1.0 - abs(dot(V, N)), 3.0);
      vec3 col = base; float win = 0.0;
      vec3 room = vec3(0.16, 0.15, 0.14) * (0.6 + 0.8 * h21(id * 2.1 + seed));
      if (kind > 0.5 && kind < 1.5) {
        win = rect(f, vec2(0.04, 0.14), vec2(0.96, 0.97), fw) * ok;
        vec3 glass = mix(base * 0.25, refl * mix(vec3(1.0), base * 1.5, 0.35), 0.5 + 0.5 * fres);
        col = mix(base * 0.55, glass, mix(win, 0.9 * ok, far));
        totalEmissiveRadiance += refl * (0.12 + 0.3 * fres) * mix(win, 0.9 * ok, far) * 0.9;
      } else if (kind > 1.5 && kind < 2.5) {
        win = rect(f, vec2(0.3, 0.2), vec2(0.7, 0.8), fw) * ok;
        vec3 glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        col = mix(base, glass, win * (1.0 - far));
        col = mix(col, base * 0.8 + glass * 0.2, far * ok * 0.5);
        float course = step(0.86, f.y) * step(f.y, 0.92) * ok;
        col = mix(col, base * 1.12, course * (1.0 - far));
        col = mix(col, base * 0.9, smoothstep(H - 2.6, H - 2.3, y) * (1.0 - smoothstep(H - 0.5, H - 0.2, y)));
        totalEmissiveRadiance += refl * 0.12 * fres * win * (1.0 - far);
      } else {
        win = rect(f, vec2(0.16, 0.22), vec2(0.84, 0.86), fw) * ok;
        vec3 glass = mix(room, refl * 0.7, 0.45 * fres + 0.2);
        col = mix(base, glass, win * (1.0 - far));
        col = mix(col, base * 0.78 + glass * 0.22, far * ok * 0.55);
        col = mix(col, base * 0.88, step(f.y, 0.2) * ok * (1.0 - far));
        totalEmissiveRadiance += refl * 0.12 * fres * win * (1.0 - far);
      }
      if (y < g0 && kind < 2.5) {
        float nb = max(1.0, floor(W / 5.5));
        float bw = W / nb;
        float bay = fract(u / bw);
        float bid = floor(u / bw);
        float pane = step(0.3, y) * step(y, g0 - 1.7) * step(0.06, bay) * step(bay, 0.94);
        vec3 inside = mix(vec3(0.55, 0.45, 0.35), vec3(0.4, 0.45, 0.5), step(0.55, h21(vec2(bid, seed)))) * (0.5 + 0.4 * h21(vec2(floor(bay * 6.0), seed)));
        vec3 shopGlass = mix(inside * 0.5, refl * 0.6, 0.45 * fres);
        col = mix(base * 0.75, shopGlass, pane);
        float band = step(g0 - 1.6, y) * step(y, g0 - 0.3);
        vec3 bc = mix(0.5 + 0.5 * cos(6.2831 * (vec3(0.0, 0.33, 0.67) + h21(vec2(bid, seed * 2.1)))), vec3(0.25, 0.22, 0.2), 0.4);
        col = mix(col, bc, band * step(0.4, h21(vec2(bid + 7.0, seed))));
        totalEmissiveRadiance += pane * inside * 0.35;
      }
      diffuseColor.rgb = col;
    } else {
      diffuseColor.rgb = base * 0.55 + 0.04 * h21(floor(vLoc.xz * vSc.xz * 0.5));
    }
    // the gap's glow on everything that faces it
    totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.42, 0.14) * uGlow * (0.35 + 0.65 * max(normalize(vWN).z * -1.0, 0.0));
  }
`;

export function facadeMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aS; attribute vec3 aCol;
        varying vec3 vLoc; varying vec3 vSc; varying vec3 vWP; varying vec3 vWN; varying vec4 vS; varying vec3 vON; varying vec3 vCol;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLoc = position; vON = normal; vS = aS; vCol = aCol;
        vSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        { vec4 wpp = modelMatrix * instanceMatrix * vec4(transformed, 1.0); vWP = wpp.xyz; }
        vWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / (vSc * vSc)));`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        ${PARS}`)
      .replace('#include <emissivemap_fragment>', LOOK)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        { float dTrue = length(vWP - cameraPosition) / uK;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-dTrue / uHazeD));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uVeilCol, uVeil); }`);
  };
  m.customProgramCacheKey = () => 'split-facade-v1';
  return m;
}

// an instanced set of buildings from a list ({ x, y, z, w, d, hh, h, kind, col, cut })
export function makeBuildings(list, U, seed0 = 0) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const n = list.length;
  const aS = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), aCol = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  geo.setAttribute('aS', aS); geo.setAttribute('aCol', aCol);
  const mesh = new THREE.InstancedMesh(geo, facadeMaterial(U), n);
  const c = new THREE.Color(), m4 = new THREE.Matrix4(), base = [];
  list.forEach((b, i) => {
    m4.compose(new THREE.Vector3(b.x, b.y + b.hh / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.hh, b.d));
    mesh.setMatrixAt(i, m4); base.push(m4.clone());
    aS.setXYZW(i, ((i + seed0) * 0.6180339) % 1, b.kind, b.cut ? 1 : 0, b.hh);
    c.set(b.col); aCol.setXYZ(i, c.r, c.g, c.b);
  });
  mesh.frustumCulled = false;
  return { mesh, base };
}
