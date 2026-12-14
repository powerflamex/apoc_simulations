// The harbour beyond the open end (still, mirroring the night and the Moon) and the flood: at 0:04.6 a white churning wave pours
// over the quay through the open end and races right across the pitch (~25 m/s); behind it the flood rises over the pitch (1 m at
// 0:07, the lowest rows of both stands under by 0:24, 3 m at contact). Its surface mirrors the sky: the Moon shimmers in it. Before
// the wall (0:41) a shock ring races across it toward you and the water ahead of the wall is blown flat and whipped to spray.
import * as THREE from 'three';
import { keys, smooth } from './util.js';
import { SKY_GLSL } from './sky.js';
import { EAST, CAM0, QUAY_X, SEA_Y } from './layout.js';

export const WU = {
  uFront: { value: -200 }, uLevel: { value: -3 }, uBore: { value: 0 }, uWT: { value: 0 }, uLightW: { value: 1 }, uFireW: { value: 0 },
  uWallM: { value: 1e9 }, uEastW: { value: new THREE.Vector2(EAST[0], EAST[2]) }, uCamW: { value: new THREE.Vector2(CAM0.x, CAM0.z) }, uHarbour: { value: 0 },
};

// where the front is (x, m) and how high the flood stands (y, m) at video time v
export const frontAt = (v) => keys([[4.6, -95], [5.3, -64], [6.0, -40], [6.8, -15], [7.8, 15], [9.0, 50], [10.5, 100]], v);
export const levelAt = (v) => (v < 4.6 ? -3 : keys([[4.6, 0.0], [7.0, 1.0], [12, 1.4], [18, 1.8], [24, 2.4], [30, 2.8], [39, 3.2], [46.6, 3.4]], v));

const vert = /* glsl */ `
uniform float uFront; uniform float uLevel; uniform float uBore; uniform float uWT; uniform float uHarbour;
uniform float uWallM; uniform vec2 uEastW; uniform vec2 uCamW;
varying vec3 vW; varying float vFr; varying float vAhead;
void main() {
  vec3 p = position;
  float dx = p.x - uFront;
  float bore = uBore * (smoothstep(4.0, -1.5, dx) * smoothstep(-22.0, -3.0, dx)) * (1.0 + 0.3 * sin(p.z * 0.31 + uWT * 3.0));
  float waves = 0.18 * sin(p.x * 0.35 - uWT * 5.0 + p.z * 0.12) + 0.1 * sin(p.x * 0.9 + p.z * 0.6 - uWT * 7.0);
  p.y = uLevel + bore + waves * smoothstep(0.0, -12.0, dx) * (1.0 - uHarbour * 0.85);
  float de = dot(p.xz - uCamW, uEastW);
  vAhead = de - uWallM;
  float ring = exp(-pow((vAhead + 0.12 * uWallM + min(30.0, 0.3 * uWallM)) / max(1.0, min(18.0, 0.15 * uWallM)), 2.0)) * step(uWallM, 30000.0);
  p.y += 0.8 * ring;
  vFr = uHarbour > 0.5 ? -100.0 : dx;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
precision highp float;
uniform float uFront; uniform float uLevel; uniform float uBore; uniform float uWT; uniform float uLightW; uniform float uFireW; uniform float uHarbour;
uniform float uWallM; uniform vec2 uEastW;
varying vec3 vW; varying float vFr; varying float vAhead;
${SKY_GLSL}
void main() {
  if (vFr > 3.0) discard;
  if (uHarbour > 0.5 && vW.x > ${QUAY_X.toFixed(1)}) discard;
  if (vAhead > 0.0) discard;
  vec3 V = normalize(vW - cameraPosition);
  vec2 q = vW.xz + vec2(-uWT * 6.0 * (1.0 - uHarbour), 0.0);
  float e = 0.35;
  float amp = mix(0.9, 0.35, uHarbour);
  float n0 = vn(q * 0.45, 3) * 0.6 + vn(q * 1.3, 4) * 0.3 + vn(q * 3.1 + uWT, 5) * 0.1;
  float nx = vn((q + vec2(e, 0.0)) * 0.45, 3) * 0.6 + vn((q + vec2(e, 0.0)) * 1.3, 4) * 0.3 + vn((q + vec2(e, 0.0)) * 3.1 + uWT, 5) * 0.1;
  float nz = vn((q + vec2(0.0, e)) * 0.45, 3) * 0.6 + vn((q + vec2(0.0, e)) * 1.3, 4) * 0.3 + vn((q + vec2(0.0, e)) * 3.1 + uWT, 5) * 0.1;
  vec3 N = normalize(vec3(-(nx - n0) / e * amp, 1.0, -(nz - n0) / e * amp));
  vec3 R = reflect(V, N); R.y = abs(R.y);
  float hd;
  vec3 sky = skyCol(R, 1.0, hd);
  sky += vec3(1.0, 0.93, 0.8) * 0.5 * uLightW * smoothstep(0.16, 0.03, R.y) * (0.6 + 0.4 * vn(vW.xz * vec2(0.08, 0.5) + uWT, 12));
  sky = mix(sky, vec3(1.3, 0.48, 0.1), clamp(uFireW * 1.2, 0.0, 0.85));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-V, N), 0.0), 5.0);
  vec3 body = vec3(0.03, 0.045, 0.04) * (0.4 + 0.8 * uLightW) + vec3(0.12, 0.05, 0.02) * uFireW;
  vec3 c = mix(body, sky, clamp(fres, 0.0, 0.85));
  float fk = smoothstep(-30.0, 0.0, vFr) * clamp(uBore, 0.0, 1.0);
  float fn = vn(q * vec2(0.5, 1.6) + vec2(uWT * 2.0, 0.0), 6) * 0.55 + vn(q * 2.7, 7) * 0.3 + vn(q * 7.0, 9) * 0.15;
  float foam = smoothstep(0.66 - 0.2 * fk, 0.8 - 0.12 * fk, fn) * (0.25 + 0.75 * fk);
  foam += smoothstep(0.7, 0.82, vn(q * vec2(0.18, 1.9), 8)) * 0.3 * (1.0 - uHarbour);
  // the shock ring (a bright line racing at you) and the whipped water between it and the wall
  float ring = exp(-pow((vAhead + 0.12 * uWallM + min(30.0, 0.3 * uWallM)) / max(0.8, min(10.0, 0.08 * uWallM)), 2.0)) * step(uWallM, 30000.0);
  // ahead of the wall the water is blown flat toward you in long streaks (along the wind)
  float whip = smoothstep(-0.25 * uWallM - 40.0, -0.02 * uWallM, vAhead) * step(uWallM, 30000.0);
  vec2 rw = vec2(-uEastW.y, uEastW.x);
  float al = dot(vW.xz, uEastW), ac = dot(vW.xz, rw);
  float streak = smoothstep(0.55, 0.85, vn(vec2(al * 0.03 + uWT * 3.0, ac * 0.9), 13)) * (0.5 + 0.5 * vn(vec2(al * 0.2, ac * 2.5), 14));
  foam = max(foam * (1.0 - 0.6 * whip), max(ring * 0.6, whip * streak * 0.45));
  c = mix(c, mix(vec3(0.6, 0.63, 0.66) * (0.35 + 0.7 * uLightW), vec3(0.5, 0.2, 0.06), clamp(uFireW * 2.5, 0.0, 0.8)) + vec3(1.0, 0.4, 0.1) * uFireW * 0.5, clamp(foam, 0.0, 0.9));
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
  // the harbour beyond the quay (always there)
  const HU = { ...WU, uFront: { value: 1e9 }, uLevel: { value: SEA_Y }, uBore: { value: 0 }, uHarbour: { value: 1 } };
  const hgeo = new THREE.PlaneGeometry(4000, 4000, 200, 200).rotateX(-Math.PI / 2).translate(QUAY_X - 2000, 0, -900);
  const hmesh = new THREE.Mesh(hgeo, new THREE.ShaderMaterial({ uniforms: { ...skyU, ...HU }, vertexShader: vert, fragmentShader: frag }));
  hmesh.frustumCulled = false;
  scene.add(hmesh);
  return {
    mesh,
    frame(v, av, wallM) {
      WU.uFront.value = frontAt(v);
      WU.uLevel.value = levelAt(v);
      WU.uBore.value = 2.6 * smooth(4.6, 5.1, v) * (1 - 0.6 * smooth(10, 14, v));
      WU.uWT.value = av;
      WU.uWallM.value = wallM;
      HU.uLevel.value = SEA_Y + Math.max(0, levelAt(v) + 2.0) * smooth(4.0, 6.0, v);
      mesh.visible = v >= 4.6;
    },
  };
}
