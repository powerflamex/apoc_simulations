// The roof terrace you stand on: paving, a low kerb with a glass rail on it (posts, a steel top rail, clear panels: you
// see down through it), planters, a coin viewer at the rail, a bench. At the end the sea comes over the kerb: a sheet of
// foamy water that runs across the paving toward the camera in pulses, then stays (flood()).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OWN, RAIL_Z, YOU } from './layout.js';
import { Y_T, KERB, V_SPILL, V_SURGE, T_HIT } from './timeline.js';
import { smooth } from './util.js';

const mergeG = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));

export function makeTerrace(scene, ctx) {
  const W = OWN.x1 - OWN.x0, D = OWN.z1 - OWN.z0, cx = (OWN.x0 + OWN.x1) / 2;
  // paving: large slabs with a darker joint, a little worn; darker and shinier once wet
  const wet = { value: 0 };
  const pave = new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 0.85 });
  pave.onBeforeCompile = (sh) => {
    sh.uniforms.uWet = wet;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPW; uniform float uWet;
      float ph(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 g = vPW.xz / vec2(1.2, 0.6); g.x += 0.5 * floor(g.y); vec2 id = floor(g), f = fract(g);
          float joint = smoothstep(0.0, 0.03, min(min(f.x, 1.0 - f.x) * 1.2, min(f.y, 1.0 - f.y) * 0.6));
          diffuseColor.rgb *= (0.82 + 0.26 * ph(id)) * mix(0.55, 1.0, joint) * (1.0 - 0.4 * uWet); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.25, uWet);');
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2), pave);
  floor.position.set(cx, Y_T, (OWN.z0 + OWN.z1) / 2);
  floor.receiveShadow = true; floor.frustumCulled = false;
  scene.add(floor);
  // kerb, posts, top rail
  const steel = ctx.plainMat(0x30343a, 0.4, { metalness: 0.6 }), conc = ctx.plainMat(0x9a958c, 0.8);
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(W, KERB, 0.34).translate(cx, Y_T + KERB / 2, RAIL_Z - 0.02), conc);
  const parts = [new THREE.BoxGeometry(W, 0.07, 0.09).translate(cx, Y_T + 1.14, RAIL_Z)];
  for (let x = OWN.x0 + 0.4; x < OWN.x1; x += 1.6) parts.push(new THREE.BoxGeometry(0.06, 1.14 - KERB, 0.07).translate(x, Y_T + KERB + (1.14 - KERB) / 2, RAIL_Z));
  const rail = new THREE.Mesh(mergeG(parts), steel);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.82).translate(cx, Y_T + KERB + 0.43, RAIL_Z),
    new THREE.MeshStandardMaterial({ color: 0xbfe6ee, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
  glass.renderOrder = 4;
  for (const m of [kerb, rail]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; }
  glass.frustumCulled = false;
  scene.add(kerb, rail, glass);
  // planters either side of where you all stand, a coin viewer at the rail, a bench behind you
  const wood = ctx.plainMat(0x6b4a2e, 0.8), leaf = ctx.plainMat(0x3e6b33, 0.9), grey = ctx.plainMat(0x7d8288, 0.45, { metalness: 0.6 });
  const pl = [], lv = [];
  for (const [x, z, w] of [[YOU.x - 4.6, 0.95, 1.5], [YOU.x + 2.6, 0.95, 1.6]]) {
    pl.push(new THREE.BoxGeometry(w, 0.55, 0.6).translate(x, Y_T + 0.275, z));
    for (let k = 0; k < 5; k++) lv.push(new THREE.IcosahedronGeometry(0.3 + 0.12 * ((k * 7) % 3), 1).translate(x + (k - 2) * w * 0.2, Y_T + 0.78 + 0.1 * (k % 2), z + 0.08 * ((k * 3) % 3 - 1)));
  }
  const vx = YOU.x - 3.35;
  const viewer = mergeG([new THREE.CylinderGeometry(0.05, 0.09, 1.25, 10).translate(vx, Y_T + 0.625, 0.62), new THREE.CylinderGeometry(0.2, 0.26, 0.05, 12).translate(vx, Y_T + 0.03, 0.62),
    new THREE.BoxGeometry(0.34, 0.24, 0.5).translate(vx, Y_T + 1.36, 0.6), new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10).rotateX(Math.PI / 2).translate(vx - 0.09, Y_T + 1.38, 0.3),
    new THREE.CylinderGeometry(0.07, 0.07, 0.16, 10).rotateX(Math.PI / 2).translate(vx + 0.09, Y_T + 1.38, 0.3)]);
  const bench = mergeG([new THREE.BoxGeometry(1.7, 0.07, 0.45).translate(YOU.x + 3.6, Y_T + 0.46, 3.3), new THREE.BoxGeometry(0.08, 0.46, 0.4).translate(YOU.x + 2.85, Y_T + 0.23, 3.3), new THREE.BoxGeometry(0.08, 0.46, 0.4).translate(YOU.x + 4.35, Y_T + 0.23, 3.3)]);
  for (const [g, m] of [[mergeG(pl), wood], [mergeG(lv), leaf], [viewer, grey], [bench, wood]]) {
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  }

  // ---- the sea coming over the kerb: a sheet on the paving. uFront = how far from the rail it has run (m), uDepth ----
  const fu = { uTime: { value: 0 }, uFront: { value: 0 }, uDepth: { value: 0 }, uSkyHi: { value: new THREE.Color() }, uSkyLo: { value: new THREE.Color() },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() } };
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, 16, 2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: fu, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform float uFront; uniform float uDepth; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uSun; uniform vec3 uSunCol; varying vec3 vW;
      float h1(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 s = f * f * (3.0 - 2.0 * f);
        return mix(mix(h1(i), h1(i + vec2(1, 0)), s.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), s.x), s.y); }
      void main() {
        vec2 p = vW.xz;
        float run = p.y - ${RAIL_Z.toFixed(2)};                          // metres in from the rail
        float edge = uFront + 0.5 * (n2(vec2(p.x * 0.8, uTime * 0.7)) - 0.5) + 0.25 * (n2(vec2(p.x * 3.0, uTime * 1.5)) - 0.5);
        float a = smoothstep(edge, edge - 0.12, run);
        if (a < 0.01) discard;
        vec2 pf = p - vec2(0.0, uTime * 1.6);
        // lacy foam: noise bent by a slower noise, four sizes, soft-edged
        vec2 wq = pf + 0.6 * vec2(n2(pf * 0.9 + uTime * 0.3), n2(pf * 0.9 + 7.0 - uTime * 0.25));
        float lace = n2(wq * 2.3) * 0.36 + n2(wq * 5.1 + 3.0) * 0.28 + n2(wq * 11.0 - 5.0) * 0.22 + n2(wq * 23.0 + 1.0) * 0.14;
        float cells = abs(lace - 0.5) * 2.0;                             // thin bright lines where the noise crosses its middle
        float foam = smoothstep(edge - 1.1, edge - 0.05, run) * 0.9 + (1.0 - smoothstep(0.0, 0.22, cells)) * 0.55 * (1.0 - smoothstep(0.3, 1.0, uDepth) * 0.5) + smoothstep(0.62, 0.8, lace) * 0.5;
        vec3 V = normalize(cameraPosition - vW);
        vec2 g = vec2(n2(pf * 3.0 + 0.3) - n2(pf * 3.0 - 0.3), n2(pf * 3.0 + vec2(0.0, 0.3)) - n2(pf * 3.0 - vec2(0.0, 0.3)));
        vec3 N = normalize(vec3(-g.x * 0.5, 1.0, -g.y * 0.5));
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        vec3 refl = mix(uSkyLo, uSkyHi, pow(clamp(R.y, 0.0, 1.0), 0.45));
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 body = vec3(0.04, 0.13, 0.13);
        vec3 col = mix(body, refl, fres);
        col += uSunCol * pow(max(dot(N, normalize(uSun + V)), 0.0), 200.0) * 6.0;
        col = mix(col, vec3(0.86, 0.88, 0.86) * (0.5 + 0.5 * clamp(uSun.y * 3.0 + 0.3, 0.0, 1.0)), clamp(foam, 0.0, 1.0) * 0.9);
        float alpha = a * mix(0.5, 0.95, clamp(uDepth * 3.0, 0.0, 1.0) + clamp(foam, 0.0, 1.0) * 0.5);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sheet.position.set(cx, Y_T + 0.02, RAIL_Z + 8);
  sheet.frustumCulled = false; sheet.renderOrder = 3;
  scene.add(sheet);
  // how far the water has run in from the rail and how deep it is on the terrace, at v
  function flood(v) {
    // two slops that run in and drain back, then the bow wave that stays and deepens
    const s1 = Math.max(0, Math.sin(Math.PI * smooth(V_SPILL, V_SPILL + 1.0, v))) * 1.5 * (v < V_SPILL + 1.0 ? 1 : 0);
    const s2 = Math.max(0, Math.sin(Math.PI * smooth(V_SPILL + 0.7, V_SPILL + 1.6, v))) * 2.6 * (v < V_SPILL + 1.6 ? 1 : 0);
    const surge = smooth(V_SURGE - 0.15, V_SURGE + 1.0, v);
    const front = Math.max(s1, s2, surge * 16);
    const depth = 0.02 + 0.5 * smooth(V_SURGE, T_HIT, v);
    return { front, depth, wet: Math.max(smooth(V_SPILL, V_SPILL + 0.5, v), 0) };
  }
  return {
    fu, flood,
    frame(v) {
      const f = flood(v);
      fu.uTime.value = v; fu.uFront.value = f.front; fu.uDepth.value = f.depth;
      sheet.visible = f.front > 0.01;
      sheet.position.y = Y_T + f.depth;
      wet.value = f.wet * 0.9;
    },
  };
}
