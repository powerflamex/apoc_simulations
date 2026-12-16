// The shared "what the pitch is doing to the world" field, read by every shader (ground, stands, fence, skyline, people):
//   uBlast  (x, z, R, width): the stop-4 shock wall racing out from the plate: scorched behind it, a glowing front
//   uFire   (x, y, z, R):     the stop-5 fireball at the mound: everything inside burns, light thrown on what's outside
//   uFlash  (x, y, z, R):     the stop-6 flash front: white-hot inside, hard blue-white light outside (uFlashI = how much)
//   uChar: soot over everything the fire has been through; uT: time for the flicker
import * as THREE from 'three';

export const FXU = {
  uBlast: { value: new THREE.Vector4(0, 0, 0, 10) },
  uFire: { value: new THREE.Vector4(0, 9, -18.44, 0) },
  uFlash: { value: new THREE.Vector4(0, 8, -18.44, 0) },
  uFlashI: { value: 0 },
  uChar: { value: 0 },
  uT: { value: 0 },
  uFlashW: { value: 0 },                                  // stop 8: how far the white-blue wash has come (far things first)
  uBlastCol: { value: new THREE.Vector3(3.4, 1.3, 0.3) }, // the colour of the shock wall's front
  uCollapse: { value: new THREE.Vector2(0, 0) },          // stop 6: (seconds since the blast, active): the stands sag and slump
};

export const FX_GLSL = /* glsl */ `
uniform vec4 uBlast; uniform vec4 uFire; uniform vec4 uFlash; uniform float uFlashI; uniform float uChar; uniform float uT; uniform float uFlashW; uniform vec3 uBlastCol;
float fxH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float fxN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fxH(i), fxH(i + vec3(1,0,0)), f.x), mix(fxH(i + vec3(0,1,0)), fxH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(fxH(i + vec3(0,0,1)), fxH(i + vec3(1,0,1)), f.x), mix(fxH(i + vec3(0,1,1)), fxH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// col: the surface colour (linear, lit); wp: world position; soot: how far this surface can blacken (0 glass/sky .. 1 stands, ground)
vec3 applyFX(vec3 col, vec3 wp, float soot) {
  if (uBlast.z > 0.0) {
    float d = length(wp.xz - uBlast.xy);
    float n = fxN(wp * 0.3);
    float inside = 1.0 - smoothstep(uBlast.z - uBlast.w, uBlast.z, d);
    vec3 burnt = vec3(0.03, 0.022, 0.018) * (0.5 + 1.1 * n) + col * 0.05 + vec3(1.6, 0.4, 0.05) * smoothstep(0.72, 0.9, fxN(wp * 1.3 + 7.0)) * exp(-(uBlast.z - d) / 25.0) * 0.8;
    col = mix(col, burnt * 1.8 + col * 0.12, inside * soot * 0.62);
    float fr = exp(-pow((d - uBlast.z) / (uBlast.w * 0.5), 2.0));
    col += uBlastCol * fr * (0.55 + 0.9 * n) * (0.35 + 0.65 * step(wp.y, 4.0));
    col += vec3(0.55, 0.16, 0.03) * inside * exp(-(uBlast.z - d) / 20.0) * (0.4 + n);
  }
  if (uFire.w > 0.0) {
    float d = length(wp - uFire.xyz);
    float n = fxN(wp * 0.2 + vec3(0.0, -uT * 0.9, 0.0));
    float inside = 1.0 - smoothstep(uFire.w * 0.8, uFire.w, d);
    vec3 fireCol = mix(vec3(1.3, 0.28, 0.04), vec3(2.2, 1.1, 0.35), n);
    col = mix(col, col * vec3(1.05, 0.7, 0.42) + fireCol * (0.02 + 0.11 * n), inside * 0.8);
    float outer = exp(-max(d - uFire.w, 0.0) / (uFire.w * 0.45 + 10.0)) * (1.0 - inside) * min(uFire.w / 12.0, 1.0);
    col += vec3(1.3, 0.44, 0.08) * outer * 0.6 * (soot * 0.8 + 0.2);
    col = mix(col, col * vec3(0.5, 0.42, 0.38), uChar * soot * (1.0 - inside));
  }
  if (uFlash.w > 0.0) {
    float d = length(wp - uFlash.xyz);
    float ew = clamp(uFlash.w * 0.045, 0.3, 3.0);
    float inside = 1.0 - smoothstep(uFlash.w - ew, uFlash.w, d);
    float amp = 1.0 + 3.0 * smoothstep(60.0, 220.0, uFlash.w);
    col = mix(col, col * 0.45 + vec3(0.6, 0.75, 1.05) * min(amp, 1.6) * (0.65 + 0.35 * fxN(wp * 0.5)), inside * 0.9);
    col += vec3(2.4, 2.9, 5.0) * exp(-pow((d - uFlash.w) / ew, 2.0));
    float lk = uFlashI * exp(-max(d - uFlash.w, 0.0) / 140.0) * (1.0 - inside) * (0.3 + 0.7 * soot);
    col = col * mix(vec3(1.0), vec3(0.78, 0.94, 1.55), lk) * (1.0 + 0.25 * lk);
  }
  if (uFlashW > 0.0) {
    // a hard white-blue edge sweeps from the far stands down the stands and then along the field toward the lens; behind it everything is
    // overexposed to a glowing white-blue (the shapes still read through it), in front of it nothing has changed yet
    float dc = length(wp - cameraPosition);
    float T = 0.15 + 0.8 * (1.0 - clamp(dc / 150.0, 0.0, 1.0));
    float b = smoothstep(T - 0.004, T + 0.014, uFlashW);
    float n = fxN(wp * 0.35);
    // behind the edge everything is lit by a blue-white flash: brighter and bluer, with the shapes and shadows still reading (no pale veil)
    vec3 lit = col * vec3(1.25, 1.55, 2.4); lit = lit * lit * 1.15 + vec3(0.02, 0.05, 0.13) * (0.7 + 0.3 * n);
    col = mix(col, lit, b * 0.95);
    col += vec3(2.4, 3.0, 4.8) * exp(-pow((uFlashW - T - 0.006) / 0.02, 2.0)) * (0.7 + 0.5 * n);
  }
  return col;
}
`;

// patch a MeshStandardMaterial (people) so the field reaches it too
export function patchPeople(mat, key = 'ppl') {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, FXU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 fw = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            fw = instanceMatrix * fw;
          #endif
          vWp = (modelMatrix * fw).xyz; }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\n${FX_GLSL}`)
      .replace('#include <opaque_fragment>', 'outgoingLight = applyFX(outgoingLight, vWp, 0.7);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => `fx-${key}`;
  return mat;
}
