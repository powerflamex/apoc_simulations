// The asteroid's body: a lumpy, cratered rock (a displaced sphere: lumps from noise, bowl craters with raised rims),
// placed in the sky in its (art-directed) direction and scaled to its drawn size there. Before it hits the air it is
// grey-brown stone lit by the evening Sun from the right (one side bright, the other dark, a thin crescent of sky light);
// as it ploughs in, the face toward its path turns white-orange hot, glowing cracks run back into the dark side and a warm
// rim of the flames streaming past it lights its back. It tumbles slowly.
import * as THREE from 'three';
import { rng } from './util.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export function makeRockGeometry() {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, 6));
  const R = rng(66066);
  const craters = Array.from({ length: 16 }, () => {
    const v = new THREE.Vector3(R() * 2 - 1, R() * 2 - 1, R() * 2 - 1).normalize();
    return { v, r: 0.14 + R() * 0.3, d: 0.05 + R() * 0.07 };
  });
  const H = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const N3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(H(xi, yi, zi), H(xi + 1, yi, zi), u), L(H(xi, yi + 1, zi), H(xi + 1, yi + 1, zi), u), v),
      L(L(H(xi, yi, zi + 1), H(xi + 1, yi, zi + 1), u), L(H(xi, yi + 1, zi + 1), H(xi + 1, yi + 1, zi + 1), u), v), w);
  };
  const p = g.attributes.position, q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i).normalize();
    let r = 1 + 0.24 * (N3(q.x * 1.3 + 3, q.y * 1.3, q.z * 1.3) - 0.5) * 2 + 0.09 * (N3(q.x * 4 + 9, q.y * 4, q.z * 4) - 0.5) * 2 + 0.03 * (N3(q.x * 11, q.y * 11 + 5, q.z * 11) - 0.5) * 2;
    for (const c of craters) {
      const a = q.angleTo(c.v) / c.r;
      if (a < 1.35) r += a < 1 ? -c.d * (1 - a * a) : c.d * 0.5 * Math.sin((a - 1) / 0.35 * Math.PI);
    }
    q.multiplyScalar(r);
    q.x *= 1.18; q.z *= 0.9;
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  return g;
}

export function makeRock(scene) {
  const uniforms = {
    uFront: { value: new THREE.Vector3(0, -1, 0) }, uHot: { value: 0 }, uTime: { value: 0 }, uNear: { value: 0 },
    uK: { value: 1 }, uVP: { value: new THREE.Matrix4() }, uPale: { value: 0 }, uCrack: { value: 0 },
    uSun: { value: new THREE.Vector3(1, 0.3, 0.3).normalize() }, uSunC: { value: new THREE.Color(1, 0.9, 0.75) }, uSky: { value: new THREE.Color(0.2, 0.28, 0.4) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vP; varying vec3 vObj;
      void main() {
        vObj = position;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uK; uniform mat4 uVP; uniform float uPale; uniform float uCrack;
      uniform vec3 uFront; uniform float uHot; uniform float uTime; uniform float uNear; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky;
      varying vec3 vN; varying vec3 vP; varying vec3 vObj;
      float h3(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vP);
        float facing = dot(N, uFront);
        // stone: grey-brown, mottled, with paler dust in the craters' rims
        float m = n3(vObj * 5.0) * 0.55 + n3(vObj * 16.0) * 0.3 + n3(vObj * 40.0) * 0.15;
        vec3 stone = mix(vec3(0.07, 0.06, 0.055), vec3(0.26, 0.22, 0.19), m);
        stone = mix(stone, mix(vec3(0.1, 0.1, 0.1), vec3(0.26, 0.255, 0.25), m), uPale);
        // the evening Sun from one side: a hard terminator, the dark side lit only by the sky
        float ndl = dot(N, uSun);
        float sun = smoothstep(-0.05, 0.25, ndl) * (0.4 + 0.6 * max(ndl, 0.0));
        vec3 col = stone * (uSunC * sun * 2.6 + uSky * (0.12 + 0.1 * N.y) + 0.01);
        // hot: the flames' warm rim on the trailing side, the stone flushing orange
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        col += vec3(1.0, 0.45, 0.12) * rim * smoothstep(0.4, -0.6, facing) * 0.9 * uHot;
        col += stone * vec3(1.0, 0.6, 0.3) * 0.35 * smoothstep(-0.6, 0.4, facing) * uHot;
        float boil = n3(vObj * 9.0 + vec3(0.0, uTime * 1.5, 0.0));
        // (only the leading edge is white-hot: the face toward you stays stone, flushed by its fire)
        // (as it closes in, the heat spreads from the leading edge over the whole face toward you: the last picture is a burning face)
        float heat = smoothstep(0.3 - 0.4 * uNear, 0.85 - 0.3 * uNear, facing + (0.25 + 0.35 * uNear) * (boil - 0.5)) * uHot;
        vec3 hot = mix(vec3(1.5, 0.38, 0.06), vec3(2.6, 1.6, 0.5), smoothstep(0.55, 1.0, heat));
        col = mix(col, hot, heat * heat);
        // (no glowing crack lines: they read as squiggles) its own fire lights it from the burning edge, so every lump and crater
        // rim shows; molten spots where the stone has melted through
        col += stone * vec3(3.4, 1.4, 0.4) * pow(max(dot(N, uFront), 0.0), 3.0) * uHot;
        // deep shade in the crater bowls and between the lumps (it reads as rock, not a wall of smoke)
        col *= 0.55 + 0.45 * smoothstep(0.2, 0.7, m);
        // (small and few: up close big ones read as a leopard pattern)
        float spot = smoothstep(0.76, 0.8, n3(vObj * 30.0 + 11.0)) * smoothstep(0.55, 0.75, n3(vObj * 4.0 + 3.0)) * smoothstep(-0.3, 0.4, facing);
        col = mix(col, vec3(2.2, 0.7, 0.12) * (0.7 + 0.6 * boil), spot * 0.8 * uHot);
        // fractures opening across it: a few big cells, their seams glowing white-orange, widening
        if (uCrack > 0.0) {
          vec3 cq = vObj * 0.95 + 3.3; vec3 ci = floor(cq); float f1 = 9.0, f2 = 9.0;
          for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec3 o = vec3(float(x), float(y), float(z));
            vec3 r = o + vec3(h3(ci + o), h3(ci + o + 17.0), h3(ci + o + 41.0)) - fract(cq);
            float dd = dot(r, r); if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
          }
          float e = sqrt(f2) - sqrt(f1);
          float seam = 1.0 - smoothstep(0.004 + 0.022 * uCrack, 0.012 + 0.035 * uCrack, e);
          col = mix(col, vec3(3.2, 1.9, 0.8) * (0.7 + 0.5 * n3(vObj * 12.0 + uTime * 3.0)), seam * smoothstep(0.0, 0.3, uCrack));
        }
        gl_FragColor = vec4(col, 1.0);
        // its depth is written as if it were uK times further away along the same ray (the order along each ray is kept, so it still
        // hides its own far side): the asteroid stop pushes it behind every building still standing, and once the blast front has
        // passed them, behind nothing but what is between the front and you (asteroid.js)
        {
          vec4 cp = uVP * vec4(cameraPosition + (vP - cameraPosition) * uK, 1.0);
          gl_FragDepth = clamp((cp.z / cp.w) * 0.5 + 0.5, 0.0, 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(makeRockGeometry(), mat);
  // (its depth: see uK above) drawn right after the sky and before everything else: it is depth-tested only against itself, and whatever is nearer than its
  // surface (the crowd, the near buildings, the near street) covers it; the street beyond it does not cut it off at the horizon
  mesh.frustumCulled = false; mesh.renderOrder = -5;
  scene.add(mesh);
  return { mesh, uniforms };
}
