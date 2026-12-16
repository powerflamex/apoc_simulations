// The sky: a clear afternoon with fair-weather clouds, the Sun behind you. Over the gap the low sky warms with its glow.
import * as THREE from 'three';

export function makeSky() {
  const uniforms = {
    uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uHi: { value: new THREE.Color(0.1, 0.27, 0.62) }, uLo: { value: new THREE.Color(0.62, 0.74, 0.9) },
    uGlow: { value: 0 }, uWind: { value: 0 },
  };
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 20), new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: /* glsl */ `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uSun; uniform vec3 uHi; uniform vec3 uLo; uniform float uGlow; uniform float uWind; varying vec3 vD;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vD);
        float h = max(d.y, 0.0);
        vec3 c = mix(uLo, uHi, pow(smoothstep(0.0, 0.75, h), 0.55));
        c += vec3(1.0, 0.9, 0.75) * 0.25 * pow(max(dot(d, uSun), 0.0), 8.0);
        // cumulus on a flat layer 1.4 km up, drifting toward the gap once the air starts to go
        if (d.y > 0.02) {
          vec2 q = d.xz / d.y * 1.4 + vec2(0.0, -uT * (0.012 + 0.05 * uWind));
          float cov = fb(q * 0.9 + 3.0);
          float cl = smoothstep(0.5, 0.72, cov + 0.15 * fb(q * 3.7));
          float shade = fb(q * 2.3 + vec2(0.15, 0.1));
          vec3 cc = mix(vec3(0.7, 0.74, 0.82), vec3(1.0, 0.99, 0.96), smoothstep(0.3, 0.7, shade));
          cc = mix(cc, vec3(1.0, 0.72, 0.5), uGlow * 0.45 * smoothstep(0.35, 0.0, d.y) * step(d.z, 0.0));
          c = mix(c, cc, cl * smoothstep(0.02, 0.14, d.y) * 0.92);
        }
        // the gap's glow low in the sky ahead
        c = mix(c, vec3(1.0, 0.62, 0.36), uGlow * 0.55 * smoothstep(0.3, 0.0, d.y) * smoothstep(0.2, -0.6, d.z));
        c = mix(c, uLo, smoothstep(0.06, -0.02, d.y) * (1.0 - 0.6 * uGlow));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, uniforms };
}
