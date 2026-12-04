// A thin deck of fair-weather cumulus at 1.8 km (sparse: the sky is mostly clear), seen from below: white tops lit by the low Sun,
// grey-blue undersides, warming red as Mars covers the sky and orange in its glowing air. In the last real second Mars's ground
// comes down through them: as it nears the deck the clouds are squashed flat and lit from above by the glow, then gone.
import * as THREE from 'three';

export const CLOUD_Y = 1800;
export function makeClouds(scene) {
  const U = { uT: { value: 0 }, uSun: { value: new THREE.Vector3(0, 0.1, 1) }, uWarm: { value: 0 }, uGlow: { value: 0 }, uCeil: { value: 1e9 }, uSunVis: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform vec3 uSun; uniform float uWarm; uniform float uGlow; uniform float uCeil; uniform float uSunVis; varying vec3 vW;
      float h12(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(h12(i), h12(i + vec2(1, 0)), u.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), u.x), u.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n2(p); p = p * 2.07 + 1.3; a *= 0.5; } return s; }
      void main(){
        vec2 q = vW.xz / 1400.0 + vec2(uT * 0.004, uT * 0.002);
        float n = fbm(q) * 0.75 + fbm(q * 3.1 + 7.0) * 0.25;
        // (clear straight down the avenue where Mars sits low on frame 0)
        float clearK = smoothstep(9000.0, 3000.0, abs(vW.x)) * smoothstep(-2500.0, -8000.0, vW.z) * 0.18;
        float cov = smoothstep(0.6 + clearK, 0.74 + clearK, n);
        // squashed as the ground of Mars comes down onto the deck, then gone
        float near = smoothstep(${(CLOUD_Y + 900).toFixed(1)}, ${(CLOUD_Y + 80).toFixed(1)}, uCeil);
        cov *= 1.0 - smoothstep(${(CLOUD_Y + 150).toFixed(1)}, ${(CLOUD_Y - 60).toFixed(1)}, uCeil + 200.0 * (n - 0.6));
        float d = length(vW.xz - cameraPosition.xz);
        cov *= smoothstep(42000.0, 20000.0, d);
        if (cov < 0.01) discard;
        float thick = smoothstep(0.62, 0.95, n);
        vec3 under = mix(vec3(0.62, 0.66, 0.74), vec3(0.95, 0.94, 0.92), 0.35 + 0.4 * (1.0 - thick));
        under *= 0.75 + 0.5 * uSunVis * (0.4 + 0.6 * smoothstep(0.7, 0.95, n));
        under = mix(under, under * vec3(1.15, 0.72, 0.55), uWarm);
        under += vec3(1.6, 0.7, 0.25) * (uGlow * 0.35 + near * 1.1 * uGlow);
        gl_FragColor = vec4(under, cov * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(90000, 90000).rotateX(Math.PI / 2), mat);
  mesh.position.set(0, CLOUD_Y, -20000);
  mesh.frustumCulled = false; mesh.renderOrder = -3;
  scene.add(mesh);
  return { mesh, U };
}
