// The black sky over the moon: stars, and Jupiter huge and low ahead (straight down the corridor), drawn per pixel as a lit
// ball with the cloud face from jupiter-hits (jupface.js). Below the horizon a dark grey (the terrain mesh covers it).
import * as THREE from 'three';
import { JUP_GLSL } from './jupface.js';

export const JUP = { dir: new THREE.Vector3(0.18, Math.sin(27 * Math.PI / 180), -Math.cos(27 * Math.PI / 180)).normalize(), rho: 13 * Math.PI / 180 };

export function makeSky() {
  const uniforms = {
    uT: { value: 0 }, uPx: { value: 0.0006 }, uJD: { value: JUP.dir.clone() }, uRho: { value: JUP.rho },
    uSun: { value: new THREE.Vector3(0.55, 0.45, 0.7).normalize() }, uJI: { value: 1.0 }, uFlash: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false, side: THREE.BackSide,
    vertexShader: /* glsl */ `varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `
      ${JUP_GLSL}
      uniform float uPx; uniform vec3 uJD; uniform float uRho; uniform vec3 uSun; uniform float uJI; uniform float uFlash;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = vec3(0.0);
        // stars
        { vec3 q = d * 420.0; vec3 i = floor(q); float h = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          vec3 f = fract(q) - 0.5; float st = step(0.985, h) * smoothstep(0.18, 0.0, length(f)) * (0.4 + 2.0 * fract(h * 91.7));
          col += vec3(0.9, 0.95, 1.0) * st * smoothstep(-0.02, 0.05, d.y); }
        // Jupiter
        float R = 71492.0, D = R / sin(uRho);
        float b = dot(d, uJD) * D, c = D * D - R * R, disc = b * b - c;
        if (disc > 0.0) {
          float t = b - sqrt(disc);
          vec3 P = d * t - uJD * D;
          vec3 n = P / R;
          vec3 ax = normalize(vec3(0.12, 1.0, 0.25));
          vec3 ex = normalize(cross(ax, uJD)); vec3 ez = cross(ex, ax);
          float lat = degrees(asin(clamp(dot(n, ax), -1.0, 1.0)));
          float lon = degrees(atan(dot(n, ex), -dot(n, ez))) + uT * 0.6;
          vec2 Q = vec2(radians(lon) * R * cos(radians(lat)), radians(lat) * R);
          vec3 alb = jupAlb(lat, lon, Q, uPx * t, 0.0);
          float mu = max(dot(n, -d), 0.0);
          float lit = max(dot(n, uSun), 0.0);
          vec3 cJ = alb * (0.06 + 1.35 * pow(lit, 0.85)) * (0.55 + 0.45 * pow(mu, 0.35));
          cJ += vec3(0.25, 0.2, 0.15) * pow(1.0 - mu, 4.0) * lit * 0.4;
          float edge = smoothstep(0.0, 0.004, sqrt(disc) / D);
          col = mix(col, cJ * uJI, edge);
        }
        col += vec3(1.0, 0.85, 0.65) * uFlash;
        if (d.y < 0.0) col = mix(col, vec3(0.05, 0.05, 0.055), smoothstep(0.0, -0.02, d.y));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}
