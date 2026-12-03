// The sky over the stadium: a late-dusk gradient (violet at the city's edge, deep blue overhead), a few stars, a layer of
// cloud lit from below by the city, and what the pitches do to it (the fireball's orange, the flash's blue-white).
import * as THREE from 'three';
import { FXU } from './fxfield.js';

export function makeSky(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...FXU, uBurn: { value: 0 } },
    side: THREE.BackSide, depthWrite: false,
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir; uniform vec4 uFire; uniform vec4 uFlash; uniform float uFlashI; uniform float uT; uniform float uBurn; uniform float uFlashW;
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fb(vec2 p) { return n2(p) * 0.5 + n2(p * 2.1 + 3.0) * 0.3 + n2(p * 4.3 + 7.0) * 0.2; }
      void main() {
        vec3 d = normalize(vDir);
        float e = d.y;
        vec3 horizon = vec3(0.50, 0.26, 0.30), mid = vec3(0.075, 0.085, 0.27), top = vec3(0.012, 0.022, 0.085);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.32, e));
        col = mix(col, top, smoothstep(0.28, 0.9, e));
        // stars
        vec2 sp = d.xz / max(e + 0.2, 0.2) * 70.0;
        float st = step(0.9965, h2(floor(sp))) * smoothstep(0.25, 0.5, e);
        col += vec3(0.8, 0.85, 1.0) * st * 0.9;
        // cloud, underlit by the city
        vec2 cp = d.xz / max(e, 0.05) * 1.7 + vec2(uT * 0.004, 0.0);
        float c = smoothstep(0.52, 0.8, fb(cp)) * smoothstep(0.05, 0.3, e) * (1.0 - smoothstep(0.6, 0.9, e));
        col = mix(col, vec3(0.20, 0.15, 0.27) + vec3(0.25, 0.12, 0.10) * (1.0 - e), c * 0.7);
        // the fireball's glow and its burnt sky, then the flash
        if (uFire.w > 0.0) {
          vec3 to = normalize(uFire.xyz - cameraPosition);
          float g = pow(max(dot(d, to), 0.0), 3.0) * min(uFire.w / 30.0, 1.6);
          col = mix(col, col * vec3(0.55, 0.4, 0.35), uBurn);
          col += vec3(2.4, 0.85, 0.2) * g * 0.5 + vec3(1.0, 0.3, 0.05) * min(uFire.w / 60.0, 1.0) * 0.35 * smoothstep(-0.1, 0.6, e + 0.2);
        }
        if (uFlash.w > 0.0) col += vec3(0.5, 0.6, 0.9) * uFlashI * 0.25 * (0.4 + 0.6 * (1.0 - e));
        if (uFlashW > 0.0) col = mix(col, vec3(1.0, 1.15, 1.7), smoothstep(0.08, 0.32, uFlashW) * 0.95);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4500, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  scene.add(mesh);
  return { mesh, mat };
}
