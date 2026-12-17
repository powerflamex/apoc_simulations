// The sky: a dome round the camera, a gradient from the horizon colour up to the top colour under a deck of rain clouds
// drifting overhead (their lumps darker underneath), plus a glow from below at night (the burning street).
import * as THREE from 'three';
import { LU } from './look.js';

export function makeSky(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...LU },
    vertexShader: /* glsl */ `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w * 0.9999; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkyTop, uSkyHor, uCloudCol, uSkyGlow; uniform float uT, uNight;
      varying vec3 vD;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int k = 0; k < 5; k++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vD);
        float e = max(d.y, 0.0);
        vec3 col = mix(uSkyHor, uSkyTop, pow(smoothstep(0.0, 0.9, e), 0.55));
        // a cloud deck: project onto a plane overhead, drifting toward you
        vec2 q = d.xz / max(d.y, 0.04) * 1.2 + vec2(0.0, uT * 0.05);
        float c = fbm(q);
        float c2 = fbm(q * 2.6 + 4.0);
        float cov = smoothstep(0.35, 0.75, c * 0.7 + c2 * 0.3);
        vec3 cc = uCloudCol * (0.75 + 0.45 * c2);
        float hz = smoothstep(0.0, 0.25, e);
        col = mix(col, cc, cov * 0.75 * hz);
        col += uSkyGlow * (1.0 - smoothstep(0.0, 0.35, e)) * (0.7 + 0.3 * c);
        if (d.y < 0.0) col = mix(uSkyHor, uSkyHor * 0.6, smoothstep(0.0, -0.2, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh };
}
