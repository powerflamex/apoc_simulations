// Your bus shelter: four aluminium posts, a frame round a glass roof over your head, a glass back wall. The roof is the
// finish line and KEEPS its damage from world to world (a function of video time v, not of the world on screen):
//   pits   (Venus)   the acid eats smoking frosted pits into the glass
//   crack  (Neptune) a spider-web crack right above you
//   burn   (iron)    a glowing hole burnt through near the front-right corner; the post burns through and the roof sags
//   torn   (glass)   the storm rips the roof off over your head
import * as THREE from 'three';
import { LU } from './look.js';
import { SHELTER as S, CAM } from './layout.js';
import { B } from './timeline.js';
import { smooth, clamp } from './util.js';
import { GLSL_COMMON } from './street.js';

export const RU = { uPits: { value: 0 }, uCrack: { value: 0 }, uBurn: { value: 0 }, uWetK: { value: 1 }, uLT: { value: 0 }, uKind: { value: 0 } };
// where the crack starts (right above the lens) and where the iron burns through
export const CRACK_C = new THREE.Vector2(CAM.x + 0.05, -1.05);
export const BURN_C = new THREE.Vector2(0.78, -0.8);

const GLASS_F = /* glsl */ `
${GLSL_COMMON}
uniform float uPits, uCrack, uBurn, uLT, uKind, uWetK;
varying vec3 vW; varying vec3 vL;
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
void main() {
  vec2 p = vL.xz;                  // roof-local metres (x across, z along; the same frame as the world before it moves)
  float dist = length(vW - cameraPosition);
  vec3 V = normalize(vW - cameraPosition);
  // the iron's hole: gone inside, a glowing rim, sooty round it
  vec2 bc = vec2(${BURN_C.x.toFixed(3)}, ${BURN_C.y.toFixed(3)});
  float br = length(p - bc) + 0.06 * vn(p * 14.0) - 0.03;
  float hole = uBurn * 0.42;
  if (uBurn > 0.0 && br < hole) discard;
  // glass: a faint grey-green tint, the sky reflected at a glance, grime and drips
  float grime = fb(p * 3.0) * 0.5 + fb(p * 11.0) * 0.5;
  vec3 col = vec3(0.55, 0.62, 0.6) * 0.18 * (uHemiSky + 0.2);
  float a = 0.16 + 0.12 * grime;
  vec3 R = reflect(V, vec3(0.0, -1.0, 0.0));
  col += skyRef(vec3(R.x, abs(R.y), R.z)) * 0.08;
  // raindrops sitting on the glass (bright dots), more where it's wet
  vec2 dc = floor(p * 26.0); float dh = hh(dc);
  float drop = (1.0 - smoothstep(0.0, 0.012 + 0.012 * dh, length(fract(p * 26.0) - 0.5 - 0.3 * (vec2(hh(dc + 1.0), hh(dc + 2.0)) - 0.5)) / 26.0)) * step(0.8, dh) * uWetK;
  col += drop * (uHemiSky * 0.9 + 0.15); a += drop * 0.45;
  // the frame's shadow line and a sealing strip along each edge
  float edge = min(min(p.x - ${S.x0.toFixed(2)}, ${S.x1.toFixed(2)} - p.x), min(p.y - ${S.z1.toFixed(2)}, ${S.z0.toFixed(2)} - p.y));
  a += 0.35 * (1.0 - smoothstep(0.0, 0.05, edge));
  // Venus's pits: frosted spots, brown at the heart, a fizzing rim; they grow and multiply
  if (uPits > 0.0) {
    for (int k = 0; k < 2; k++) {
      float cs = k == 0 ? 0.2 : 0.11;
      vec2 c = floor(p / cs); float h1 = hh(c + float(k) * 7.0), h2 = hh(c * 1.3 + 3.0);
      vec2 ctr = (c + 0.25 + 0.5 * vec2(h2, hh(c + 9.0))) * cs;
      float when = h1;                               // 0..1: when in the growth it appears
      float g = clamp((uPits - when) / 0.35, 0.0, 1.0);
      float rr = length(p - ctr) + 0.012 * vn(p * 90.0);
      float rad = g * cs * (0.1 + 0.1 * h2) * step(0.3, hh(c + 21.0));
      float on = step(0.001, g) * step(0.001, rad);
      float halo = (1.0 - smoothstep(rad, rad * 1.4, rr)) * on;
      float pit = (1.0 - smoothstep(rad * 0.85, rad, rr)) * on;
      float ring = (1.0 - smoothstep(0.0, rad * 0.25, abs(rr - rad * 0.8))) * on;
      col = mix(col, vec3(0.85, 0.84, 0.7) * (uHemiSky + 0.3), halo * 0.55);
      col = mix(col, vec3(0.38, 0.26, 0.08), pit * 0.85);
      col = mix(col, vec3(0.1, 0.06, 0.02), ring * 0.8);
      a = max(a, max(halo * 0.3, pit * 0.85));
    }
  }
  // Neptune's crack: radial cracks from the hit point, rings between them, frosted round the centre
  if (uCrack > 0.0) {
    vec2 cc = vec2(${CRACK_C.x.toFixed(3)}, ${CRACK_C.y.toFixed(3)});
    vec2 d = p - cc; float r = length(d), ang = atan(d.y, d.x);
    float reach = uCrack * 1.7;
    float NR = 17.0;
    float sect = floor((ang + 3.14159) / 6.28318 * NR);
    float aw = (ang + 3.14159) / 6.28318 * NR - sect;
    float wob = 0.12 * (vn(vec2(r * 9.0, sect * 3.1)) - 0.5);
    float rad = abs(aw - 0.5 - wob) * 6.28318 / NR * r;            // distance to this sector's crack line
    float lenK = 0.5 + 0.5 * hh(vec2(sect, 2.0));
    float radial = (1.0 - smoothstep(0.0, 0.0045 + 0.002 * (1.0 - r), rad)) * step(r, reach * lenK);
    // rings: at a few radii, jagged, only part way round
    float ringR = 0.0;
    for (int k = 1; k < 6; k++) {
      float rk = float(k) * 0.12 + 0.04 * hh(vec2(float(k), sect));
      float on = step(0.3, hh(vec2(sect, float(k) * 5.0))) * step(rk, reach * 0.8);
      ringR = max(ringR, on * (1.0 - smoothstep(0.0, 0.004, abs(r - rk - 0.02 * (aw - 0.5)))));
    }
    float frost = (1.0 - smoothstep(0.02, 0.12, r)) * step(0.001, uCrack);
    float cr = max(radial, ringR * 0.9);
    col = mix(col, vec3(0.95, 0.97, 1.0) * (uHemiSky * 0.9 + 0.35), cr);
    a = max(a, cr * 0.95);
    col = mix(col, vec3(0.85, 0.88, 0.9) * (uHemiSky + 0.3), frost); a = max(a, frost * 0.95);
    // the panes between the cracks catch the light differently
    float facet = hh(vec2(sect, floor(r / 0.12)));
    col += (facet - 0.5) * 0.08 * step(r, reach) * (uHemiSky + 0.2); a += 0.06 * step(r, reach * 0.8);
  }
  // the burn: a sooty ring and a glowing rim
  if (uBurn > 0.0) {
    float rim = 1.0 - smoothstep(hole, hole + 0.05, br);
    float soot = 1.0 - smoothstep(hole, hole + 0.35, br);
    col = mix(col, vec3(0.02), soot * 0.85); a = max(a, soot * 0.9);
    col += vec3(3.5, 1.3, 0.25) * rim * (0.6 + 0.4 * sin(uLT * 9.0 + p.x * 30.0)) * step(2.5, uKind) * step(uKind, 3.5);
    col = mix(col, vec3(0.03), rim * step(3.5, uKind));
    a = max(a, rim);
  }
  col = fogit(col, dist);
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

export function makeShelter(scene) {
  const g = new THREE.Group();
  scene.add(g);
  const alu = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.35, metalness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.5, metalness: 0.5 });
  const Y = S.y, pw = 0.085;
  const posts = [[S.x0 + 0.05, S.z0 - 0.05], [S.x0 + 0.05, S.z1 + 0.05], [S.x1 - 0.05, S.z0 - 0.05]];
  for (const [x, z] of posts) { const m = new THREE.Mesh(new THREE.BoxGeometry(pw, Y - 0.12, pw).translate(x, 0.12 + (Y - 0.12) / 2, z), alu); g.add(m); }
  // the front-right post: in two parts so the iron can burn it through (the top part rides with the roof)
  const PX = S.post.x, PZ = S.post.z, CUT = 1.35;
  const postLo = new THREE.Mesh(new THREE.BoxGeometry(pw, CUT - 0.12, pw).translate(PX, 0.12 + (CUT - 0.12) / 2, PZ), alu);
  g.add(postLo);
  // the burning band on the post (glows, then the gap)
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.1, 0.25), transparent: true, opacity: 0 });
  const postGlow = new THREE.Mesh(new THREE.BoxGeometry(pw * 1.08, 0.36, pw * 1.08).translate(PX, CUT, PZ), glowM);
  g.add(postGlow);
  // the roof: its own group, pivoting on its back-left corner (it sags, then is torn away)
  const pivot = new THREE.Group();
  pivot.position.set(S.x0, Y, S.z0);
  g.add(pivot);
  const roof = new THREE.Group();
  roof.position.set(-S.x0, -Y, -S.z0);
  pivot.add(roof);
  const postHi = new THREE.Mesh(new THREE.BoxGeometry(pw, Y - CUT, pw).translate(PX, CUT + (Y - CUT) / 2, PZ), alu);
  roof.add(postHi);
  const W = S.x1 - S.x0, D = S.z0 - S.z1;
  const beams = [
    new THREE.BoxGeometry(W + 0.1, 0.12, 0.1).translate((S.x0 + S.x1) / 2, Y + 0.02, S.z1),
    new THREE.BoxGeometry(W + 0.1, 0.12, 0.1).translate((S.x0 + S.x1) / 2, Y + 0.02, S.z0),
    new THREE.BoxGeometry(0.1, 0.12, D).translate(S.x0, Y + 0.02, (S.z0 + S.z1) / 2),
    new THREE.BoxGeometry(0.1, 0.12, D).translate(S.x1, Y + 0.02, (S.z0 + S.z1) / 2),
    new THREE.BoxGeometry(0.05, 0.06, D).translate((S.x0 + S.x1) / 2, Y + 0.05, (S.z0 + S.z1) / 2),
  ];
  for (const b of beams) roof.add(new THREE.Mesh(b, alu));
  // a lit bus-stop sign on top at the front-right corner
  const signM = new THREE.MeshStandardMaterial({ color: 0x1a3a8a, emissive: 0x2050c0, emissiveIntensity: 0.6, roughness: 0.4 });
  const glassM = new THREE.ShaderMaterial({
    uniforms: { ...LU, ...RU },
    vertexShader: /* glsl */ `varying vec3 vW; varying vec3 vL; void main(){ vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLASS_F, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const glassG = new THREE.PlaneGeometry(W, D, 1, 1).rotateX(-Math.PI / 2).translate((S.x0 + S.x1) / 2, Y + 0.03, (S.z0 + S.z1) / 2);
  const glass = new THREE.Mesh(glassG, glassM);
  glass.renderOrder = 8; glass.frustumCulled = false;
  roof.add(glass);
  // the glass back wall (left, mostly out of frame) with a lit advert at its front end
  const backM = new THREE.MeshStandardMaterial({ color: 0x9fb0b0, transparent: true, opacity: 0.18, roughness: 0.1, metalness: 0.2, depthWrite: false });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.0, D - 0.2).translate(S.x0 + 0.05, 1.25, (S.z0 + S.z1) / 2), backM));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.7, 1.15).translate(S.x0 + 0.05, 1.2, S.z1 + 0.65), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff0e0, emissiveIntensity: 0.9 })));

  const tmpV = new THREE.Vector3();
  return {
    group: g, roof, pivot, glassM,
    // the roof's damage at video time v (it keeps its damage); kind/lt only drive the wet look and the glow's flicker
    update(v, kind, lt) {
      RU.uKind.value = kind; RU.uLT.value = lt;
      RU.uPits.value = v < -0.5 ? 0 : smooth(B.venusPits - 0.7, B.venusPits + 0.9, v);
      RU.uCrack.value = Math.pow(smooth(B.nepCrack, B.nepCrack + 0.5, v), 0.6);
      RU.uBurn.value = smooth(B.ironRoof, B.ironRoof + 1.6, v);
      RU.uWetK.value = kind === 3 ? 0.2 : 1;
      // the post burns through: glows from ironRoof + 0.3, gone at + 1.1; the roof sags from there
      const pg = smooth(B.ironRoof + 0.2, B.ironRoof + 0.8, v);
      const cut = v > B.ironRoof + 1.1;
      glowM.opacity = cut ? 0 : pg;
      postGlow.scale.set(1, cut ? 0 : 1, 1);
      const sag = smooth(B.ironRoof + 1.1, B.ironRoof + 2.3, v) + 0.12 * Math.max(0, Math.sin((v - B.ironRoof - 1.1) * 9)) * Math.exp(-Math.max(0, v - B.ironRoof - 1.1) * 2) * (v > B.ironRoof + 1.1 ? 1 : 0);
      // front-right corner drops ~0.35 m: about the back edge (x axis) and the left edge (z axis)
      let rx = -0.13 * sag, rz = -0.12 * sag, py = 0, pz = 0, ry = 0;
      // the storm: the front edge lifts, then it's ripped off up and back over your head
      const tt = v - B.glassRoof;
      if (tt > -0.6) {
        const shake = tt < 0 ? 0.02 * Math.sin(tt * 60) * (1 + tt / 0.6) : 0;
        const lift = smooth(0, 0.45, tt);
        rx += 0.9 * lift + shake;
        if (tt > 0.3) { const f = tt - 0.3; py = 4.5 * f * f + 2 * f; pz = 14 * f * f + 3 * f; rx += 2.2 * f; ry = 0.6 * f; }
      }
      pivot.rotation.set(rx, ry, rz);
      pivot.position.set(S.x0, Y + py, S.z0 + pz);
      postHi.visible = true;
      return { roofGone: tt > 0.3 };
    },
    // a point on the roof (roof-local x, z) in world space, after update
    roofPoint(x, z, out = tmpV) { roof.updateMatrixWorld(true); return out.set(x, Y + 0.03, z).applyMatrix4(roof.matrixWorld); },
  };
}
