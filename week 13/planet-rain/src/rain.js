// The rain: one instanced streak system per world, every drop's place a pure function of time, spread through the
// camera's view (near drops dense, so they read at the lens). mode 0: falling (from the top of the view at that depth
// to the ground, then again); mode 1: blown along the street at you (the glass storm).
import * as THREE from 'three';
import { LU } from './look.js';
import { SHELTER } from './layout.js';

const V = /* glsl */ `
attribute vec4 aR;
uniform vec4 uRoof; uniform float uRoofY;
uniform float uT, uDmin, uDmax, uExpo, uW, uMode, uDens, uTanX, uTanY, uStormD, uAhead, uWGrow, uGround;
uniform vec3 uCam, uFwd, uRight, uUp, uVel;
uniform vec2 uRes;
varying vec2 vUv; varying float vA; varying float vSeed; varying float vDepth;
void main() {
  vSeed = aR.w;
  vA = step(aR.w, uDens);
  float d; vec3 p;
  float spd = length(uVel);
  if (uMode < 0.5) {
    d = mix(uDmin, uDmax, pow(aR.x, 2.2));
    float sx = (aR.y * 2.0 - 1.0) * 1.2;
    vec3 b = uCam + uFwd * d + uRight * sx * d * uTanX;
    float yTop = (uCam + uFwd * d + uUp * 1.25 * d * uTanY).y + 1.0;
    float range = max(yTop - uGround, 1.0);
    float fall = abs(uVel.y);
    float s = fract(aR.z + uT * fall / range) * range;
    float tt = s / max(fall, 0.01);
    p = vec3(b.x + uVel.x * (tt - range / fall * 0.5), yTop - s, b.z + uVel.z * (tt - range / fall * 0.5));
  } else {
    float span = uDmax - uDmin;
    d = uDmax - fract(aR.x + uT * spd / span) * span;
    float sx = (aR.y * 2.0 - 1.0) * 1.25, sy = (aR.z * 2.0 - 1.0) * 1.25;
    p = uCam + uFwd * d + uRight * sx * d * uTanX + uUp * sy * d * uTanY;
    p.y = max(p.y, uGround + 0.05 + aR.z * 0.4);
    // light sideways rain ahead of the storm, thick inside it
    float inside = smoothstep(uStormD - 6.0, uStormD + 2.0, -p.z);
    vA *= mix(uAhead, 1.0, inside);
    // and nothing right at the lens (it would cover the frame)
    vA *= smoothstep(0.4, 1.4, d);
  }
  if (uMode < 0.5 && p.x > uRoof.x && p.x < uRoof.y && p.z > uRoof.z && p.z < uRoof.w && p.y < uRoofY + 30.0) vA = 0.0;
  vDepth = d;
  vec3 tail = p - uVel * uExpo;
  vec4 ca = projectionMatrix * viewMatrix * vec4(tail, 1.0);
  vec4 cb = projectionMatrix * viewMatrix * vec4(p, 1.0);
  if (ca.w < 0.05) ca = mix(cb, ca, (cb.w - 0.05) / max(cb.w - ca.w, 1e-4));
  vec2 sa = ca.xy / ca.w * uRes * 0.5, sb = cb.xy / cb.w * uRes * 0.5;
  vec2 dir = sb - sa; float L = length(dir);
  dir = L > 1e-3 ? dir / L : vec2(0.0, 1.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float w = uW * (1.0 + uWGrow * aR.y * aR.z * 3.0);
  float wpx = w * uRes.y * 0.5 * projectionMatrix[1][1] / max(mix(ca.w, cb.w, position.y), 0.05);
  vA *= min(1.0, wpx / 0.9);
  wpx = max(wpx, 0.9);
  vec4 c = mix(ca, cb, position.y);
  vec2 s = mix(sa, sb, position.y) + nrm * position.x * wpx + dir * (position.y * 2.0 - 1.0) * wpx;
  c.xy = s / (uRes * 0.5) * c.w;
  gl_Position = c;
  vUv = vec2(position.x, position.y);
}`;
const F = /* glsl */ `
uniform vec3 uCol; uniform float uAlpha, uGlow, uT; uniform vec3 uFogCol; uniform float uFogD;
uniform vec3 uHemiSky;
varying vec2 vUv; varying float vA; varying float vSeed; varying float vDepth;
void main() {
  if (vA < 0.01) discard;
  float across = clamp(1.0 - vUv.x * vUv.x, 0.0, 1.0);
  float along = vUv.y;
  float fog = 1.0 - exp(-pow(uFogD * vDepth, 1.5));
  if (uGlow > 0.5) {
    // glowing: a hot head, a fading trail; glass and diamonds twinkle
    float head = smoothstep(0.75, 1.0, along);
    float tw = uGlow > 1.5 ? 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uT * 37.0 + vSeed * 91.0), 3.0) : 1.0;
    float a = across * (0.25 + 0.75 * along) * (0.6 + 1.4 * head) * uAlpha * vA * tw;
    vec3 c = mix(uCol, uFogCol, fog * 0.7);
    gl_FragColor = vec4(c * a, a);
  } else {
    // a drop: see-through, a bright edge
    float a = pow(across, 0.6) * (0.35 + 0.65 * along) * uAlpha * vA;
    float rim = smoothstep(0.35, 0.9, min(abs(vUv.x), 1.0));
    vec3 c = uCol * (0.6 + 0.7 * rim) + uHemiSky * 0.15;
    c = mix(c, uFogCol, fog);
    gl_FragColor = vec4(c, a * (1.0 - fog * 0.6));
  }
}`;

// presets per world: count, depths, velocity (m/s), streak exposure (s), width (m), colour, alpha, glow
// (fix pass: thin, see-through, mostly behind the close things; the drops you notice are drops.js and what they do)
const PRESETS = {
  venus: { n: 4200, dmin: 3.0, dmax: 60, vel: [0.6, -8.5, 0.9], expo: 0.03, w: 0.0022, col: [1.2, 1.1, 0.55], a: 0.32, glow: 0 },
  titan: { n: 10, dmin: 3.0, dmax: 55, vel: [0.15, -1.6, 0.2], expo: 0.018, w: 0.001, col: [0.85, 0.75, 0.55], a: 0.0, glow: 0 },
  neptune: { n: 700, dmin: 4.0, dmax: 60, vel: [0.5, -17, 0.8], expo: 0.008, w: 0.004, col: [2.0, 2.0, 2.3], a: 0.6, glow: 2 },
  iron: { n: 600, dmin: 3.0, dmax: 70, vel: [0.3, -9, 0.4], expo: 0.014, w: 0.007, col: [2.8, 1.0, 0.2], a: 0.85, glow: 1, grow: 0.5 },
  glass: { n: 2600, dmin: 2.5, dmax: 120, vel: [-1.5, -2.5, 34], expo: 0.012, w: 0.0025, col: [1.2, 1.45, 1.9], a: 0.45, glow: 2 },
};

export function makeRain(scene) {
  const sq = new THREE.BufferGeometry();
  sq.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  sq.setIndex([0, 1, 2, 0, 2, 3]);
  const sys = {};
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const [key, P] of Object.entries(PRESETS)) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = sq.index; g.setAttribute('position', sq.attributes.position);
    const a = new Float32Array(P.n * 4);
    for (let i = 0; i < P.n * 4; i++) a[i] = rnd();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = P.n;
    const u = {
      uT: { value: 0 }, uDmin: { value: P.dmin }, uDmax: { value: P.dmax }, uExpo: { value: P.expo }, uW: { value: P.w }, uMode: { value: key === 'glass' ? 1 : 0 },
      uDens: { value: 1 }, uTanX: { value: 0.35 }, uTanY: { value: 0.6 }, uStormD: { value: 1e4 }, uAhead: { value: 1 }, uWGrow: { value: P.grow || 0 }, uGround: { value: 0 },
      uCam: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() },
      uVel: { value: new THREE.Vector3(...P.vel) }, uRoof: { value: new THREE.Vector4(SHELTER.x0, SHELTER.x1, SHELTER.z1, SHELTER.z0) }, uRoofY: { value: SHELTER.y }, uRes: { value: new THREE.Vector2(1080, 1920) },
      uCol: { value: new THREE.Vector3(...P.col) }, uAlpha: { value: P.a }, uGlow: { value: P.glow }, uFogCol: LU.uFogCol, uFogD: LU.uFogD, uHemiSky: LU.uHemiSky,
    };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: F, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    if (P.glow) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; }
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false;
    scene.add(mesh);
    sys[key] = { mesh, u, P };
  }
  return {
    sys,
    update(key, t, camera, opts = {}) {
      const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
      camera.matrixWorld.extractBasis(right, up, fwd); fwd.negate();
      const tanY = Math.tan(camera.fov * Math.PI / 360), tanX = tanY * camera.aspect;
      for (const [k, s] of Object.entries(sys)) {
        s.mesh.visible = k === key && (opts.visible ?? true);
        if (!s.mesh.visible) continue;
        const u = s.u;
        u.uT.value = t; u.uCam.value.copy(camera.position); u.uFwd.value.copy(fwd); u.uRight.value.copy(right); u.uUp.value.copy(up);
        u.uTanX.value = tanX; u.uTanY.value = tanY;
        u.uDens.value = opts.dens ?? 1;
        if (opts.stormD !== undefined) u.uStormD.value = opts.stormD;
        if (opts.ahead !== undefined) u.uAhead.value = opts.ahead;
      }
    },
  };
}
