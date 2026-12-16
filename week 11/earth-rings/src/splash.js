// The piece landing in the bay: a soft column of water thrown straight up, a crown of spray round its top, then the
// whole thing falling back as a spreading curtain, with a ring of foam on the water. One quad that turns to face you
// round the vertical, the shape drawn in the shader (soft, noisy edges; no hard blobs).
import * as THREE from 'three';

export function makeSplash(scene) {
  const uniforms = { uT: { value: -1 }, uLight: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 0 }, uH: { value: 105 }, uW: { value: 80 } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uH; uniform float uW;
      varying vec2 vP;
      void main() {
        vP = vec2(position.x * uW, (position.y + 0.5) * uH);           // metres across, up from the water
        vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 toC = cameraPosition - c; toC.y = 0.0; toC = normalize(toC);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toC));
        vec3 w = c + right * vP.x + vec3(0.0, vP.y, 0.0);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform vec3 uLight; uniform float uGlow; uniform float uH;
      varying vec2 vP;
      float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float fb(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p = p * 2.1 + 1.7; a *= 0.5; } return s; }
      void main() {
        float t = uT;
        if (t < 0.0 || t > 7.0) discard;
        float x = vP.x, y = vP.y;
        // the column: up at ~40 m/s, its top slowing under gravity (max ~80 m at 4 s), then the water falls back
        float top = max(0.0, 40.0 * min(t, 4.0) - 4.9 * min(t, 4.0) * min(t, 4.0));
        float fall = max(t - 2.2, 0.0);
        float bottom = 9.81 * 0.5 * fall * fall * 0.0;                        // (the base stays on the water)
        float curtain = max(top - 4.9 * fall * fall, 0.0);                     // the falling top
        float H = max(top - fall * fall * 6.0, 0.0);
        // width: narrow at the base, flaring into a crown; the falling water spreads out
        float yy = y / max(top, 1.0);
        float w = 6.0 + 14.0 * yy * yy + fall * 6.0 * (1.0 - yy) + fall * 3.0;
        float n = fb(vec2(x * 0.18, y * 0.12 - t * 1.4)) * 0.7 + fb(vec2(x * 0.5 + 3.0, y * 0.4 - t * 3.0)) * 0.3;
        float body = smoothstep(w, w * 0.35, abs(x) + (n - 0.5) * w * 0.9);
        body *= smoothstep(H + 6.0 * n, H - 6.0, y) * step(0.0, y);
        // spray: a fine mist round the column, thickest at the crown and drifting down as it falls
        float mist = smoothstep(w * 2.6, w * 0.8, abs(x)) * smoothstep(H + 18.0, H - 10.0, y) * smoothstep(0.0, 6.0, y);
        mist *= 0.35 * smoothstep(0.35, 0.7, fb(vec2(x * 0.3, y * 0.25 + t * 2.0)));
        // the foam ring on the water at the base
        float base = smoothstep(4.0 + t * 7.0, 0.0, abs(abs(x) - t * 5.0)) * smoothstep(3.0, 0.0, y) * 0.8;
        float a = clamp(body * (0.75 + 0.25 * n) + mist + base, 0.0, 1.0) * (1.0 - smoothstep(5.0, 7.0, t));
        if (a < 0.003) discard;
        vec3 c = mix(vec3(0.62, 0.7, 0.78), vec3(0.97, 0.98, 1.0), 0.4 + 0.6 * n) * uLight + vec3(1.0, 0.55, 0.25) * uGlow * smoothstep(0.0, 30.0, y);
        gl_FragColor = vec4(c, a * 0.92);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false;
  scene.add(mesh);
  return { mesh, uniforms };
}
