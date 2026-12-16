// Soft dark ellipses on the ground under people and the ball: the floodlights' shadows, cheaply.
//   blobs.begin(); blobs.add(x, z, rx, rz, alpha); blobs.end()
import * as THREE from 'three';

export function makeBlobs(scene, max = 24) {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const aA = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  geo.setAttribute('aA', aA);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `attribute float aA; varying vec2 vUv; varying float vA; void main() { vUv = uv * 2.0 - 1.0; vA = aA; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vA; void main() { float r = length(vUv); if (r > 1.0) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, vA * pow(1.0 - r, 1.3)); }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false; mesh.renderOrder = 3;
  scene.add(mesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  let n = 0;
  return {
    begin() { n = 0; },
    add(x, z, rx, rz, alpha, y = 0.03) {
      if (n >= max || alpha <= 0.003) return;
      m4.compose(pv.set(x, y, z), q, sv.set(rx, 1, rz));
      mesh.setMatrixAt(n, m4); aA.setX(n, alpha); n++;
    },
    end() { mesh.count = n; mesh.instanceMatrix.needsUpdate = true; aA.needsUpdate = true; },
  };
}
