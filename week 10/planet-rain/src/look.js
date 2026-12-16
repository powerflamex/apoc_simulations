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
// (fix pass: the sky keeps the world's colour, but the light on the street is near-white so the red bus, the yellow taxi,
// the signs and skin keep their own colours; thin fog)
export const LOOKS = {
  venus: { top: c(0xb08a38), hor: c(0xe8cc84), cloud: c(0xd8b468), sun: c(0xfff2d4), sunK: 1.15, sky: c(0xc4beb0), gnd: c(0x5a5650), fog: c(0xd4c290), fogD: 0.0042, exp: 1.0, night: 0 },
  titan: { top: c(0x6a3e1c), hor: c(0xc89058), cloud: c(0xa87444), sun: c(0xffe0c0), sunK: 0.95, sky: c(0xb4aa9c), gnd: c(0x4a4440), fog: c(0xbc9a78), fogD: 0.006, exp: 1.12, night: 0 },
  neptune: { top: c(0x0c2a70), hor: c(0x5a88d8), cloud: c(0x2a4a9a), sun: c(0xf0f4ff), sunK: 1.2, sky: c(0xa8b4cc), gnd: c(0x44464e), fog: c(0x7090c8), fogD: 0.0035, exp: 1.0, night: 0 },
  iron: { top: c(0x160406), hor: c(0x5a1a08), cloud: c(0x3a1008), sun: c(0xfff0e0), sunK: 0.5, sky: c(0x6a6260), gnd: c(0x8a5a40), fog: c(0x2a1008), fogD: 0.0045, exp: 1.25, night: 1 },
  glass: { top: c(0x0a2a8a), hor: c(0x6aa8ff), cloud: c(0x2a5ac8), sun: c(0xf4f8ff), sunK: 1.3, sky: c(0xb0bccc), gnd: c(0x484c56), fog: c(0x90acdc), fogD: 0.003, exp: 1.0, night: 0 },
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
    LU.uSkyGlow.value.setRGB(0.4, 0.12, 0.03).multiplyScalar(k);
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
