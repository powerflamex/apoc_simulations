// The cloud you shoot up through at the end of the street scene: soft camera-facing puffs in a layer 900-1,450 m up
// round your path, lit from the low Sun, and a short white-out inside it (under 0.35 s) that hides the change of scene.
import * as THREE from 'three';
import { rng, smooth } from './util.js';
import { B } from './timeline.js';

export function makePuffs(scene, n = 70) {
  const R = rng(515);
  const geo = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 }, uSun: { value: new THREE.Vector3(0, 0.5, 1).normalize() } },
    transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec4 aP; varying vec2 vUv; varying float vS; varying vec3 vWP;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vUv = uv * 2.0 - 1.0; vS = aP.w;
        vec4 mv = viewMatrix * vec4(aP.xyz, 1.0);
        mv.xy += position.xy * aP.w;
        vWP = aP.xyz;
        gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uA; varying vec2 vUv; varying float vS; varying vec3 vWP;
      #include <logdepthbuf_pars_fragment>
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        float r = length(vUv);
        float k = n(vUv * 2.5 + vWP.xz * 0.01) * 0.6 + n(vUv * 6.0 - vWP.xz * 0.02) * 0.4;
        float a = smoothstep(1.0, 0.25, r + 0.35 * (k - 0.5)) * uA;
        // lit from above and the Sun's side: bright tops, grey-blue bellies
        vec3 c = mix(vec3(0.68, 0.72, 0.8), vec3(1.05, 1.02, 0.98), smoothstep(-0.6, 0.6, vUv.y + 0.3 * k));
        // fade puffs that come near the lens
        float near = smoothstep(0.0, 0.6, length(vWP - cameraPosition) / vS);
        gl_FragColor = vec4(c, a * 0.85 * near);
      }`,
  });
  const aP = new Float32Array(n * 4);
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, r = 30 + 900 * Math.pow(R(), 0.8);
    list.push([Math.cos(a) * r, 950 + 520 * R(), Math.sin(a) * r, 120 + 260 * R()]);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.index = geo.index; g.setAttribute('position', geo.attributes.position); g.setAttribute('uv', geo.attributes.uv);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 5;
  scene.add(mesh);
  return {
    update(v, camera, youP) {
      // the layer sits over your drift path
      list.forEach((p, i) => aP.set([youP.x + p[0], p[1], youP.z + p[2], p[3]], i * 4));
      g.attributes.aP.needsUpdate = true;
      mat.uniforms.uA.value = smooth(16.6, 17.2, v);
    },
    // the full white-out inside the cloud (also used by the sky scene for its first frames)
    white(v) { return smooth(B.cloudIn, 17.7, v) * (1 - smooth(17.8, B.cloudOut, v)) * 0.97; },
  };
}
