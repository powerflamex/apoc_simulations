// Things that travel with you (people, cars, the bus, the train, debris, sparks) are drawn sharp in a second pass over the
// motion-blurred world. To be hidden correctly behind the world (a post passing in front of someone, the pier in front of
// the bus), each of their materials discards a fragment where the world's depth (from pass 1) is nearer.
// In pass 1 they are drawn only into the shadow map (colour and depth writes off) with a dummy texture bound (the real
// depth texture is the render target there: sampling it would be a feedback loop).
import * as THREE from 'three';

export const WD = {
  uWD: { value: new THREE.DataTexture(new Float32Array([1, 1, 1, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType) },
  uRes: { value: new THREE.Vector2(1080, 1920) },
};
WD.uWD.value.needsUpdate = true;
export const LATE = { dummy: WD.uWD.value, mats: new Set() };

export function late(mat) {
  if (!mat || mat.userData.late) return mat;
  mat.userData.late = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    if (prev) prev(sh, r);
    sh.uniforms.uWD = WD.uWD; sh.uniforms.uRes = WD.uRes;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `uniform sampler2D uWD; uniform vec2 uRes;
void main() {
  if (texture2D(uWD, gl_FragCoord.xy / uRes).x < gl_FragCoord.z - 2e-7) discard;`);
  };
  const key = mat.customProgramCacheKey ? mat.customProgramCacheKey.bind(mat) : () => '';
  mat.customProgramCacheKey = () => `late-${key()}`;
  LATE.mats.add(mat);
  return mat;
}
// put an object tree in layer 1 (and 0, so it casts shadows in pass 1) and patch its materials
export function lateObj(o) {
  o.traverse((c) => {
    c.layers.enable(0); c.layers.enable(1);
    if (c.isMesh || c.isPoints || c.isLine) for (const m of [].concat(c.material)) late(m);
  });
  return o;
}
export function ghost(on) {
  for (const m of LATE.mats) {
    if (on) { m.userData.cw = m.colorWrite; m.userData.dw = m.depthWrite; m.colorWrite = false; m.depthWrite = false; }
    else { m.colorWrite = m.userData.cw ?? true; m.depthWrite = m.userData.dw ?? true; }
  }
}
