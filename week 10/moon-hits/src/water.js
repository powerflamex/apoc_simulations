// The sea comes in (0:04.4): a churning bore pours through the open end on the left and races right across the pitch (~20 m/s),
// a white foaming front a metre and a half high; behind it the flood rises (1 m at 0:06, 5 m at 0:24 up the lower rows, 12 m at
// contact). Its surface mirrors the sky: the Moon's reflection shimmers on it. Foam streaks ride the current.
import * as THREE from 'three';
import { keys, smooth } from './util.js';
import { SKY_GLSL } from './sky.js';

export const WU = { uFront: { value: -200 }, uLevel: { value: -3 }, uBore: { value: 0 }, uWT: { value: 0 }, uLightW: { value: 1 }, uFireW: { value: 0 } };

// where the front is (x, m) and how high the flood stands (y, m) at video time v
export const frontAt = (v) => keys([[4.0, -90], [4.6, -46], [5.2, -26], [6.0, 0], [7.0, 30], [8.2, 66], [9.6, 110]], v);
export const levelAt = (v) => (v < 4.0 ? -3 : keys([[4.0, 0.0], [6.0, 0.9], [9.0, 1.5], [14, 2.2], [20, 3.4], [24, 5.2], [30, 7.4], [36, 9.6], [39, 11.5], [46.4, 13]], v));

const vert = /* glsl */ `
uniform float uFront; uniform float uLevel; uniform float uBore; uniform float uWT;
varying vec3 vW; varying float vFr;
void main() {
  vec3 p = position;
  float dx = p.x - uFront;
  // the bore: a steep foaming step at the front, a train of waves behind it
  float bore = uBore * (smoothstep(4.0, -1.5, dx) * smoothstep(-22.0, -3.0, dx)) * (1.0 + 0.25 * sin(p.z * 0.31 + uWT * 3.0));
  float waves = 0.18 * sin(p.x * 0.35 - uWT * 5.0 + p.z * 0.12) + 0.1 * sin(p.x * 0.9 + p.z * 0.6 - uWT * 7.0);
  p.y = uLevel + bore + waves * smoothstep(0.0, -12.0, dx);
  vFr = dx;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
precision highp float;
uniform float uFront; uniform float uLevel; uniform float uBore; uniform float uWT; uniform float uLightW; uniform float uFireW;
varying vec3 vW; varying float vFr;
${SKY_GLSL}
void main() {
  if (vFr > 3.0) discard;
  vec3 V = normalize(vW - cameraPosition);
  // ripples carried right by the current
  vec2 q = vW.xz + vec2(-uWT * 6.0, 0.0);
  float e = 0.35;
  float n0 = vn(q * 0.45, 3) * 0.6 + vn(q * 1.3, 4) * 0.3 + vn(q * 3.1 + uWT, 5) * 0.1;
  float nx = vn((q + vec2(e, 0.0)) * 0.45, 3) * 0.6 + vn((q + vec2(e, 0.0)) * 1.3, 4) * 0.3 + vn((q + vec2(e, 0.0)) * 3.1 + uWT, 5) * 0.1;
  float nz = vn((q + vec2(0.0, e)) * 0.45, 3) * 0.6 + vn((q + vec2(0.0, e)) * 1.3, 4) * 0.3 + vn((q + vec2(0.0, e)) * 3.1 + uWT, 5) * 0.1;
  vec3 N = normalize(vec3(-(nx - n0) / e * 0.9, 1.0, -(nz - n0) / e * 0.9));
  vec3 R = reflect(V, N); R.y = abs(R.y);
  float hd;
  vec3 sky = skyCol(R, 1.0, hd);
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 body = vec3(0.03, 0.045, 0.04) * (0.4 + 0.8 * uLightW) + vec3(0.12, 0.05, 0.02) * uFireW;
  // the far stand's lights and the floodlights mirrored low in it
  sky += vec3(1.0, 0.93, 0.8) * 0.5 * uLightW * smoothstep(0.16, 0.03, R.y) * (0.6 + 0.4 * vn(vW.xz * vec2(0.08, 0.5) + uWT, 12));
  sky = mix(sky, vec3(1.3, 0.48, 0.1), clamp(uFireW * 1.2, 0.0, 0.85));
  vec3 c = mix(body, sky, clamp(fres, 0.0, 0.85));
  // foam: thick at the front, streaks behind it riding the current, and round anything it hits
  float fk = smoothstep(-30.0, 0.0, vFr) * clamp(uBore, 0.0, 1.0);
  float fn = vn(q * vec2(0.5, 1.6) + vec2(uWT * 2.0, 0.0), 6) * 0.55 + vn(q * 2.7, 7) * 0.3 + vn(q * 7.0, 9) * 0.15;
  // foam: churned near the front (broken, not a sheet), long streaks riding the current behind it
  float foam = smoothstep(0.66 - 0.2 * fk, 0.8 - 0.12 * fk, fn) * (0.25 + 0.75 * fk);
  foam += smoothstep(0.7, 0.82, vn(q * vec2(0.18, 1.9), 8)) * 0.3;
  c = mix(c, vec3(0.6, 0.63, 0.66) * (0.35 + 0.7 * uLightW) + vec3(0.9, 0.35, 0.1) * uFireW, clamp(foam, 0.0, 0.85));
  // the front's lip: brightest white
  c = mix(c, vec3(0.95) * (0.5 + 0.7 * uLightW), smoothstep(-2.5, 0.5, vFr) * smoothstep(3.0, 1.0, vFr) * 0.8);
  float a = smoothstep(3.0, 1.2, vFr);
  gl_FragColor = vec4(c, a);
}`;

export function makeWater(scene, skyU) {
  const geo = new THREE.PlaneGeometry(300, 190, 600, 95).rotateX(-Math.PI / 2).translate(-40, 0, -70);
  const mat = new THREE.ShaderMaterial({ uniforms: { ...skyU, ...WU }, vertexShader: vert, fragmentShader: frag, transparent: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return {
    mesh,
    frame(v, av) {
      WU.uFront.value = frontAt(v);
      WU.uLevel.value = levelAt(v);
      WU.uBore.value = 2.4 * smooth(4.0, 4.6, v) * (1 - 0.6 * smooth(10, 14, v));
      WU.uWT.value = av;
      mesh.visible = v >= 4.0;
    },
  };
}
