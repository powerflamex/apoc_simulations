// Shared light uniforms (custom shaders read these; the three.js lights are set from the same values) and each
// world's look: sky colours, light, fog, exposure. setLook(key, t) fills LU for the world on screen at local time t.
import * as THREE from 'three';
import { smooth, clamp } from './util.js';

export const LU = {
  uSunDir: { value: new THREE.Vector3(0.3, 0.8, 0.4).normalize() }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uHemiSky: { value: new THREE.Color(0.6, 0.65, 0.7) }, uHemiGnd: { value: new THREE.Color(0.3, 0.3, 0.3) },
  uFogCol: { value: new THREE.Color(0.6, 0.6, 0.6) }, uFogD: { value: 0.004 }, uT: { value: 0 }, uV: { value: 0 },
  uSkyTop: { value: new THREE.Color() }, uSkyHor: { value: new THREE.Color() }, uSkyGlow: { value: new THREE.Color(0, 0, 0) },
  uCloud: { value: 0.5 }, uCloudCol: { value: new THREE.Color() }, uNight: { value: 0 }, uWet: { value: 1 },
};
const c = (h) => new THREE.Color(h);
export const LOOKS = {
  venus: { top: c(0xb8933a), hor: c(0xf0d48a), cloud: c(0xe6c070), sun: c(0xffe7a8), sunK: 1.25, sky: c(0xd8c088), gnd: c(0x6a5a30), fog: c(0xd9bf7a), fogD: 0.0075, exp: 1.0, night: 0 },
  titan: { top: c(0x6a3c16), hor: c(0xc0844a), cloud: c(0xa8703a), sun: c(0xffc890), sunK: 0.8, sky: c(0xb07a48), gnd: c(0x4a3424), fog: c(0xb88050), fogD: 0.011, exp: 1.18, night: 0 },
  neptune: { top: c(0x0a2266), hor: c(0x5a88dc), cloud: c(0x2a4a9a), sun: c(0xdde8ff), sunK: 1.25, sky: c(0x6a88c8), gnd: c(0x2a3044), fog: c(0x4a70c0), fogD: 0.0045, exp: 1.0, night: 0 },
  iron: { top: c(0x140406), hor: c(0x6a1c08), cloud: c(0x3a1008), sun: c(0xff9a50), sunK: 0.35, sky: c(0x5a2a20), gnd: c(0xe06020), fog: c(0x4a1608), fogD: 0.008, exp: 1.5, night: 1 },
  glass: { top: c(0x0a2a8a), hor: c(0x6aa8ff), cloud: c(0x2a5ac8), sun: c(0xeaf2ff), sunK: 1.4, sky: c(0x7aa0e8), gnd: c(0x34405a), fog: c(0x7aa8f0), fogD: 0.004, exp: 1.0, night: 0 },
};

export function setLook(key, t, lights) {
  const L = LOOKS[key];
  LU.uSkyTop.value.copy(L.top); LU.uSkyHor.value.copy(L.hor); LU.uCloudCol.value.copy(L.cloud);
  LU.uSunCol.value.copy(L.sun).multiplyScalar(L.sunK);
  LU.uHemiSky.value.copy(L.sky); LU.uHemiGnd.value.copy(L.gnd);
  LU.uFogCol.value.copy(L.fog); LU.uFogD.value = L.fogD;
  LU.uNight.value = L.night;
  LU.uSkyGlow.value.setRGB(0, 0, 0);
  LU.uSunDir.value.set(-0.25, 0.75, 0.6).normalize();
  if (key === 'iron') {
    // the street burns: an orange glow from below that grows as more drops land
    const k = 0.6 + 0.4 * smooth(0, 4, t);
    LU.uHemiGnd.value.copy(L.gnd).multiplyScalar(k);
    LU.uSkyGlow.value.setRGB(0.55, 0.16, 0.04).multiplyScalar(k);
    LU.uSunDir.value.set(0.2, 0.25, -0.95).normalize();     // the orange light comes off the burning street ahead
  }
  if (key === 'glass') {
    // the storm darkens the light as it comes
    const k = smooth(0, 9.5, t);
    LU.uSunCol.value.multiplyScalar(1 - 0.35 * k);
    LU.uFogD.value = L.fogD;
  }
  if (lights) {
    lights.sun.color.copy(LU.uSunCol.value);
    lights.sun.position.copy(LU.uSunDir.value).multiplyScalar(100);
    lights.hemi.color.copy(LU.uHemiSky.value); lights.hemi.groundColor.copy(LU.uHemiGnd.value);
    lights.hemi.intensity = Math.PI;
  }
  return L;
}
export { clamp };
