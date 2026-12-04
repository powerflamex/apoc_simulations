// The ground: the avenue at noon (the paved plaza down the middle, two lanes each way, sidewalks), the quay at its end and
// the bay beyond. The heat, in the order it comes: a mirage on the road (the hot air over it bends the sky's light up off
// the far asphalt, like water); the tar going soft and glossy; the asphalt smoking; then everything that faces the Sun
// glowing dull red through a net of cracks, then orange. The bay: blue water with the Sun's glitter path, then steam
// (uSteam), then a rolling boil (uBoil).
import * as THREE from 'three';
import { ROAD_X, PROM, QUAY, FX, groundGLSL, SEA_Y, DROP, TRACK_X } from './layout.js';
import { H, HEAT_GLSL } from './heat.js';

export const CRACK_X = 0.1;                    // (down the middle of the plaza, just to your right)
// the fault's centre line (matches the shader): a gentle wander about CRACK_X
export const crackXAt = (z) => CRACK_X + 0.9 * Math.sin(z * 0.045 + 1.3) + 0.35 * Math.sin(z * 0.13 + 0.4);
export const GU = {
  uTime: { value: 0 }, uMirage: { value: 0 }, uTar: { value: 0 }, uBoil: { value: 0 }, uSteam: { value: 0 }, uEnd: { value: 0 },
  uSkyHi: { value: new THREE.Color(0.1, 0.3, 0.78) }, uSkyLo: { value: new THREE.Color(0.62, 0.78, 0.95) }, uSun: { value: new THREE.Vector3(0.3, 0.6, 0.7) },
  uSunCol: { value: new THREE.Color(1, 0.9, 0.7) }, uSunA: { value: 0.02 },
  uHaze: { value: new THREE.Color(0.7, 0.8, 0.92) }, uHazeD: { value: 9000 },
  uQuake: { value: 0 }, uTilt: { value: 0 }, uShore: { value: 0 }, uFront: { value: 1e6 }, uRed: { value: 0 }, uLevel: { value: 0 }, uWet: { value: 0 }, uAsh: { value: 0 }, uCrackTip: { value: 1e5 }, uCrackW: { value: 0 }, uFlood: { value: 0 }, uFlash: { value: 0 }, uGlowBomb: { value: 0 }, uFbDir: { value: new THREE.Vector3(0, 0.05, -1) }, uFbCol: { value: new THREE.Color(0, 0, 0) },
};

const NOISE = /* glsl */ `
  float g21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(g21(i), g21(i + vec2(1, 0)), f.x), mix(g21(i + vec2(0, 1)), g21(i + vec2(1, 1)), f.x), f.y); }
  vec3 skyRef(vec3 r) { return mix(uSkyLo, uSkyHi, pow(clamp(r.y, 0.0, 1.0), 0.5)); }
  float vEdge(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 r = o + vec2(g21(i + o), g21(i + o + 31.0)) - f; float d = dot(r, r);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return sqrt(d2) - sqrt(d1); }
`;

export function makeGround(scene) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, GU, H);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGW;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float z = (modelMatrix * vec4(position, 1.0)).z; transformed.y += ${groundGLSL('z')}; }`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGW;
        uniform float uTime; uniform float uMirage; uniform float uTar; uniform float uEnd; uniform float uWet; uniform float uAsh; uniform float uCrackTip; uniform float uCrackW; uniform float uFlash; uniform float uFlood;
        uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uHaze; uniform float uHazeD;
        ${HEAT_GLSL}
        ${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 P = vGW.xz;
        float aw = max(fwidth(P.x), fwidth(P.y));
        float bx = abs(P.x);
        bool road = bx > ${PROM.toFixed(1)} && bx < ${ROAD_X.toFixed(1)} && P.y > ${(QUAY + 12).toFixed(1)};
        bool quay = P.y <= ${(QUAY + 12).toFixed(1)};
        vec3 c;
        float paint = 0.0;
        float n = gn(P * 3.0) * 0.5 + gn(P * 11.0) * 0.5;
        if (road) {
          c = vec3(0.2, 0.2, 0.21) * (0.85 + 0.3 * n);
          float lane = abs(bx - ${((PROM + ROAD_X) / 2).toFixed(1)});
          paint = max(paint, (1.0 - smoothstep(0.07, 0.07 + aw, lane)) * step(0.5, fract(P.y / 8.0)));
          float zc = abs(P.y + 30.0);
          paint = max(paint, step(zc, 2.0) * step(0.5, fract(P.x / 1.1)));
          // the tar softens: darker, glossy, the paint sinking into it
          c = mix(c, vec3(0.07, 0.065, 0.065), uTar * 0.75);
          c = mix(c, vec3(0.86, 0.86, 0.82), paint * 0.9 * (1.0 - 0.45 * uTar));
        } else if (bx <= ${PROM.toFixed(1)} || quay) {
          vec2 t = fract(P / vec2(2.4, 1.2));
          float joint = min(min(t.x, 1.0 - t.x) * 2.4, min(t.y, 1.0 - t.y) * 1.2);
          c = vec3(0.70, 0.64, 0.56) * (0.86 + 0.26 * g21(floor(P / vec2(2.4, 1.2))));
          // the streetcar tracks: a strip of grey ballast with two rails each
          if (!quay) {
            float tx = min(abs(P.x - (${TRACK_X[0].toFixed(2)})), abs(P.x - (${TRACK_X[1].toFixed(2)})));
            float bed = 1.0 - smoothstep(1.25, 1.3 + aw, tx);
            c = mix(c, vec3(0.36, 0.34, 0.32) * (0.8 + 0.4 * gn(P * 6.0)), bed);
            float rail = 1.0 - smoothstep(0.035, 0.035 + aw * 1.5, abs(tx - 0.72));
            c = mix(c, vec3(0.62, 0.6, 0.58), rail);
            float tie = bed * step(0.62, fract(P.y / 0.65)) * (1.0 - smoothstep(1.0, 1.05, tx));
            c = mix(c, vec3(0.22, 0.2, 0.18), tie * 0.7);
          }
          c *= 0.8 + 0.2 * smoothstep(0.0, 0.05, joint);
        } else {
          vec2 t = fract(P / 0.6);
          float joint = min(min(t.x, 1.0 - t.x), min(t.y, 1.0 - t.y));
          c = vec3(0.62, 0.59, 0.55) * (0.88 + 0.24 * g21(floor(P / 0.6)));
          c *= 0.82 + 0.18 * smoothstep(0.0, 0.04, joint);
        }
        float cb = min(abs(bx - ${PROM.toFixed(1)}), abs(bx - ${ROAD_X.toFixed(1)}));
        if (!quay) c = mix(c, vec3(0.72, 0.7, 0.66), 1.0 - smoothstep(0.14, 0.17 + aw, cb));
        // scorch: dark where the heat has passed ~600 K (it stays)
        float Tp = surfTP(vec3(0.0, 1.0, 0.0), 1.0);
        float sc = smoothstep(620.0, 1000.0, Tp) * (0.6 + 0.4 * gn(P * 0.7));
        c = mix(c, c * 0.25 + vec3(0.02, 0.015, 0.012), sc * 0.85);
        // rain: the street goes dark and glossy; ash: a grey coat over everything
        c = mix(c, c * 0.5, uWet * 0.75);
        c = mix(c, vec3(0.27, 0.265, 0.26) * (0.75 + 0.5 * n), uAsh * (0.55 + 0.4 * n));
        // the fault: a crack from beside you down the avenue to the quay, jagged, widest at its start
        float crackX = ${CRACK_X.toFixed(2)} + 0.9 * sin(P.y * 0.045 + 1.3) + 0.35 * sin(P.y * 0.13 + 0.4) + 0.22 * (gn(vec2(P.y * 0.6, 3.0)) - 0.5);
        float cdx = abs(P.x - crackX - 0.15 * (gn(vec2(P.y * 1.7, 9.0)) - 0.5));
        float along = clamp((uCrackTip + 20.0 - P.y) / 20.0, 0.0, 1.0);          // the tip races on down the street
        float env = smoothstep(uCrackTip - 2.0, uCrackTip + 30.0, P.y) * 0.6 + 0.4 * smoothstep(${(QUAY).toFixed(0)}.0, 20.0, P.y);
        float cw = uCrackW * (0.35 + 0.65 * env) * (0.75 + 0.5 * gn(vec2(P.y * 0.9, 1.0))) * step(uCrackTip, P.y);
        float lip = smoothstep(cw + 0.55, cw, cdx) * step(0.01, cw);
        float hole = smoothstep(cw, cw - 0.08 - aw, cdx) * step(0.01, cw);
        c = mix(c, c * 0.45 + vec3(0.05, 0.04, 0.035), lip * 0.8);
        c = mix(c, vec3(0.006, 0.005, 0.005), hole);
        diffuseColor.rgb = c;
      `)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(road ? mix(0.75 + 0.15 * gn(P * 2.0) - paint * 0.1, 0.32, uTar) : 0.8, 0.18, uWet * (1.0 - uAsh));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 V = normalize(vGW - cameraPosition);
          // the mirage: at a grazing look the hot layer over the ground bends the sky up into your eye (shimmering)
          float graze = smoothstep(0.075, 0.012, -V.y);
          float wob = gn(vec2(P.x * 0.6, P.y * 0.08 + uTime * 1.7)) * 0.6 + gn(vec2(P.x * 1.7, P.y * 0.3 - uTime * 2.3)) * 0.4;
          float mir = uMirage * graze * smoothstep(0.25, 0.7, wob + graze * 0.4);
          vec3 Rf = reflect(V, vec3(0.0, 1.0, 0.0));
          totalEmissiveRadiance += skyRef(Rf + vec3(0.0, 0.02 * (wob - 0.5), 0.0)) * mir * 1.1;
          // wet street: the sky in the puddles, more at a glancing look (and the lightning in it)
          {
            float fr = pow(1.0 - clamp(-V.y, 0.0, 1.0), 4.0);
            float rip = gn(P * 9.0 + uTime * vec2(2.0, 3.0)) - 0.5;
            totalEmissiveRadiance += skyRef(reflect(V, normalize(vec3(rip * 0.08, 1.0, rip * 0.06)))) * uWet * (0.12 + 0.9 * fr) * (road ? 1.0 : 0.6) * (1.0 - uAsh) * (1.0 + 2.0 * uFlash);
          }
          diffuseColor.rgb *= 1.0 - mir * 0.8;
          // the glow: dull red through a net of cracks first, then the whole face
          float T = surfT(vec3(0.0, 1.0, 0.0), 1.0);
          float e = vEdge(P * 0.55 + vec2(3.0, 7.0)) + 0.4 * vEdge(P * 1.7);
          float cr = 1.0 - smoothstep(0.03, 0.12 + aw * 0.6, e);
          float whole = smoothstep(1050.0, 1500.0, T);
          totalEmissiveRadiance += heatGlow(T) * uGlowGain * (cr * 1.4 + whole * 0.6 + 0.15);
        }`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-length(vGW - cameraPosition) / uHazeD));`);
  };
  mat.customProgramCacheKey = () => 'heat-ground-v1';
  const geo = new THREE.PlaneGeometry(1400, 560, 1, 280).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0, QUAY + 280);
  mesh.receiveShadow = true;
  scene.add(mesh);
  // the curbs
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.8 });
  curbMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { float z = (modelMatrix * instanceMatrix * vec4(position, 1.0)).z; transformed.y += ${groundGLSL('z')}; }`);
  };
  const curbs = [];
  for (const s of [-1, 1]) for (const x of [ROAD_X, PROM]) for (let k = 0; k < 82; k++) curbs.push([s * x, 290 - (k + 0.5) * 5, 5]);
  const cg = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.16, 1).translate(0, 0.08, 0), curbMat, curbs.length);
  const m4 = new THREE.Matrix4();
  curbs.forEach((c, i) => cg.setMatrixAt(i, m4.makeScale(1, 1, c[2]).setPosition(c[0], 0, c[1])));
  cg.receiveShadow = true;
  scene.add(cg);

  // ---- the bay: open sea to the horizon ----
  const seaMat = new THREE.ShaderMaterial({
    uniforms: GU,
    vertexShader: /* glsl */ `
      uniform float uLevel; uniform float uTilt; uniform float uShore;
      varying vec3 vW; varying float vSlope;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        // the sea's surface: full (uShore 0) it lies at sea level; as Mars pulls it away the shoreline runs out (uShore, m
        // from the quay) and the water's edge sits on the seabed there; beyond it the surface climbs toward Mars at uTilt
        // (Mars's sideways pull / g, m per m); the Earth's curve drops the far sea
        float d = max(-w.z + ${QUAY.toFixed(1)}, 0.0);
        float bedS = max(${(SEA_Y - 6.0).toFixed(2)} - 0.022 * uShore, -72.0);
        float wl0 = mix(${SEA_Y.toFixed(2)} + uLevel, bedS + 0.6, smoothstep(0.0, 60.0, uShore));
        float y = wl0 + uTilt * max(d - uShore, 0.0) - d * d / 12742000.0;
        if (d < uShore - 2.0) y = -400.0;
        w.y = y; vW = w.xyz; vSlope = uTilt;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uSkyHi; uniform vec3 uSkyLo; uniform vec3 uSun; uniform vec3 uSunCol; uniform float uSunA;
      uniform float uBoil; uniform float uSteam; uniform float uEnd; uniform vec3 uHaze; uniform float uHazeD; uniform float uQuake;
      uniform float uRed; uniform vec3 uFbDir; uniform vec3 uFbCol; uniform float uFront; uniform float uFlash; uniform float uAsh;
      varying vec3 vW; varying float vSlope;
      ${NOISE}
      void main() {
        vec3 V = normalize(vW - cameraPosition);
        vec2 P = vW.xz;
        float dist = length(vW - cameraPosition);
        // ripples on the swell (faded out where they'd be smaller than a pixel)
        float fade = 1.0 - smoothstep(300.0, 2600.0, dist);
        vec2 rp = P * 0.35 + vec2(uTime * 0.6, uTime * 0.4);
        vec2 grad = vec2(gn(rp + vec2(0.1, 0.0)) - gn(rp - vec2(0.1, 0.0)), gn(rp + vec2(0.0, 0.1)) - gn(rp - vec2(0.0, 0.1))) * 2.5;
        vec2 rp2 = P * 0.045 + vec2(uTime * 0.12, -uTime * 0.09);
        vec2 gr2 = vec2(gn(rp2 + vec2(0.1, 0.0)) - gn(rp2 - vec2(0.1, 0.0)), gn(rp2 + vec2(0.0, 0.1)) - gn(rp2 - vec2(0.0, 0.1))) * 3.0;
        // the surface leans up toward Mars (its normal tips back toward you); white water streaming down the slope
        vec3 N = normalize(vec3(0.0, 1.0, vSlope) + vec3(grad.x, 0.0, grad.y) * 0.18 * fade + vec3(gr2.x, 0.0, gr2.y) * (0.1 + 1.2 * vSlope));
        vec3 R = reflect(V, N);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
        vec3 deep = vec3(0.04, 0.12, 0.17);
        vec3 c = mix(deep, skyRef(R), fres);
        // the Sun's glitter path
        float sp = max(dot(R, uSun), 0.0);
        float spread = 0.002 + uSunA * 0.9;
        c += uSunCol * (smoothstep(cos(spread * 3.0), cos(spread * 0.6), sp) * 2.2 + pow(sp, 600.0) * 3.0) * (0.4 + 0.6 * gn(P * 0.8 + uTime));
        // the fireball's glitter path
        float fp = max(dot(R, uFbDir), 0.0);
        c += uFbCol * (pow(fp, 30.0) * 0.6 + pow(fp, 400.0) * 1.5) * (0.5 + 0.5 * gn(P * 0.5 + uTime));
        // the heaped sea: a dark green-blue slope streaked with white water running down it
        float hill = smoothstep(0.008, 0.05, vSlope) * smoothstep(5000.0, 9000.0, -P.y);
        c = mix(c, vec3(0.03, 0.09, 0.12) + skyRef(R) * 0.08, hill * 0.75);
        float foam = smoothstep(0.55, 0.78, gn(vec2(P.x * 0.0035, P.y * 0.0009 + uTime * 0.5)) * 0.6 + gn(vec2(P.x * 0.016, P.y * 0.004 - uTime * 1.1)) * 0.4);
        c = mix(c, vec3(0.82, 0.84, 0.86), foam * hill * 0.6);
        c = mix(c, vec3(0.1, 0.1, 0.1), uAsh * 0.6);
        // where the heaped sea reaches up under Mars's glowing air: steam, lit orange
        c = mix(c, vec3(1.3, 0.7, 0.4), uSteam * smoothstep(8000.0, 40000.0, dist) * (0.5 + 0.5 * gn(P * 0.0004 + uTime * 0.3)));
        c = mix(c, uHaze, (1.0 - exp(-dist / uHazeD)) * (1.0 - 0.6 * smoothstep(0.008, 0.05, vSlope)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  // rows close together near the shore (where the water's edge runs out), wide far off
  const seaGeo = new THREE.BufferGeometry();
  {
    const NR = 420, xs = [-45000, -12000, -3000, -800, 0, 800, 3000, 12000, 45000], pos = [], idx = [];
    for (let r = 0; r <= NR; r++) { const d = 60000 * Math.pow(r / NR, 2.2); for (const x of xs) pos.push(x, 0, QUAY - d); }
    const nx = xs.length;
    for (let r = 0; r < NR; r++) for (let c = 0; c < nx - 1; c++) { const a = r * nx + c, b2 = a + 1, c2 = a + nx, d2 = c2 + 1; idx.push(a, b2, c2, b2, d2, c2); }
    seaGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); seaGeo.setIndex(idx);
  }
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.frustumCulled = false;
  scene.add(sea);
  // the sea floor, a shelf that rises toward the quay: it only shows when the water draws back (tsunami.js sets uLevel)
  const bedMat = new THREE.ShaderMaterial({
    uniforms: GU,
    vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); float d = max(-w.z - ${(-QUAY).toFixed(1)}, 0.0); w.y = ${(SEA_Y - 6.0).toFixed(2)} - 0.022 * d - 3.0 * sin(w.x * 0.004 + 1.0) * smoothstep(100.0, 600.0, d); w.y = max(w.y, -72.0) - d * d / 12742000.0; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uHaze; uniform float uHazeD; uniform vec3 uSkyLo; uniform vec3 uSkyHi; uniform float uTime; uniform float uLevel; uniform float uShore; varying vec3 vW; ${NOISE}
      void main(){
        float n = gn(vW.xz * 0.05) * 0.5 + gn(vW.xz * 0.3) * 0.35 + gn(vW.xz * 1.6) * 0.15;
        vec3 mud = mix(vec3(0.11, 0.085, 0.06), vec3(0.24, 0.19, 0.13), n);
        // wet and shining at the waterline, drier further up
        float bedS = max(${(SEA_Y - 6.0).toFixed(2)} - 0.022 * uShore, -72.0);
        float wl = smoothstep(2.5, 0.0, vW.y - mix(${SEA_Y.toFixed(2)} + uLevel, bedS, smoothstep(0.0, 60.0, uShore)));
        // the shining wet sand just behind the retreating edge, and pools left in the dips
        wl = max(wl, 0.6 * smoothstep(400.0, 0.0, abs(max(-vW.z + ${QUAY.toFixed(1)}, 0.0) - uShore)) * step(0.5, gn(vW.xz * 0.02)));
        mud = mix(mud, mud * 0.55 + skyRef(normalize(vec3(0.0, 0.2, -1.0))) * 0.18, wl);
        // channels and ripples
        mud *= 0.85 + 0.3 * step(0.55, gn(vec2(vW.x * 0.12, vW.z * 0.9)));
        float dist = length(vW - cameraPosition);
        mud = mix(mud, uHaze, 1.0 - exp(-dist / uHazeD));
        gl_FragColor = vec4(mud, 1.0);
      }`,
  });
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(14000, 9000, 140, 220).rotateX(-Math.PI / 2), bedMat);
  bed.position.set(0, 0, QUAY - 4500);
  bed.frustumCulled = false;
  scene.add(bed);
  // the quay's wall
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x8c8378, roughness: 0.9 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1400, 44, 1.2).translate(0, -21.0, 0), wallMat);
  wall.position.set(0, -DROP, QUAY);
  wall.receiveShadow = true;
  scene.add(wall);
  return { mesh, sea, GU, wallMat };
}
export const STREET_W = FX;
