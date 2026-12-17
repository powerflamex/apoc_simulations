// Rain you can see as things (fix pass, Dec 16): each world's drops as real 3D shapes, placed every frame as a pure
// function of the world's local time t, in the near street (2-25 m) where they land on things:
//   titan:   big see-through round drops (methane), wobbling as they fall slowly, far apart
//   neptune: faceted diamond stones, white-hot as they fall, that bounce, skitter and come to rest, piling up and
//            cooling to glitter (the pile stays until the wipe)
//   glass:   thin glass shards blown along the street at you, flashing as they turn
import * as THREE from 'three';
import { LU } from './look.js';
import { SHELTER as S, CAM, KERB, ROAD1 } from './layout.js';
import { GLSL_COMMON } from './street.js';

const h = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const gY = (x) => (x < KERB || x > ROAD1 ? 0.12 : 0);
const underRoof = (x, z) => x > S.x0 - 0.05 && x < S.x1 + 0.05 && z > S.z1 - 0.05 && z < S.z0;
// a ground spot in the view: depth d ahead of the camera, sideways fraction sx of the half-width (yaw-aware)
function spot(d, sx) {
  const yaw = CAM.yaw * Math.PI / 180, tanX = Math.tan(CAM.fov * Math.PI / 360) * (1080 / 1920);
  const fx = Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = Math.sin(yaw);
  return [CAM.x + fx * d + rx * sx * d * tanX * 1.1, CAM.z + fz * d + rz * sx * d * tanX * 1.1];
}

const DROP_F = /* glsl */ `
${GLSL_COMMON}
uniform float uKind;
varying vec3 vW; varying vec3 vN; varying float vHeat; varying float vSeed;
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float ndv = abs(dot(N, V));
  float dist = length(vW - cameraPosition);
  if (uKind < 0.5) {
    // a methane drop: see-through, a bright rim and a highlight, the street bent through it
    float rim = pow(1.0 - ndv, 2.5);
    vec3 R = reflect(-V, N);
    float hl = pow(max(dot(R, normalize(vec3(0.3, 1.0, 0.4))), 0.0), 40.0);
    vec3 c = mix(uHemiGnd * 0.6, uHemiSky * 1.3, N.y * 0.5 + 0.5) * (0.35 + 1.1 * rim) + hl * 2.5;
    gl_FragColor = vec4(fogit(c, dist), clamp(0.18 + 0.75 * rim + hl, 0.0, 1.0));
  } else if (uKind < 1.5) {
    // a diamond: hard facets catching the sky, a white-hot glow while it is hot, a sparkle now and then
    vec3 R = reflect(-V, N);
    vec3 c = skyRef(R) * (0.6 + 0.8 * pow(1.0 - ndv, 1.5));
    float spark = pow(max(dot(R, normalize(vec3(0.2, 0.9, 0.6))), 0.0), 24.0) * (0.6 + 0.4 * sin(uT * 30.0 + vSeed * 50.0));
    c += vec3(1.6, 1.7, 2.0) * spark * 2.5;
    c = mix(c, vec3(3.2, 3.0, 2.8), vHeat);
    gl_FragColor = vec4(fogit(c, dist), 1.0);
  } else {
    // a glass shard: almost invisible edge-on, a flash when its face turns to you
    float flash = pow(ndv, 6.0);
    vec3 c = mix(uHemiSky * 0.5, vec3(2.6, 2.9, 3.3), flash);
    gl_FragColor = vec4(fogit(c, dist * 0.5), clamp(0.25 + 0.75 * flash, 0.0, 1.0));
  }
}`;
const DROP_V = /* glsl */ `
attribute vec2 aExtra;
varying vec3 vW; varying vec3 vN; varying float vHeat; varying float vSeed;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vHeat = aExtra.x; vSeed = aExtra.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

function mkSet(scene, geo, n, kind, opts = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const extra = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aExtra', extra);
  const m = new THREE.ShaderMaterial({ uniforms: { ...LU, uKind: { value: kind } }, vertexShader: DROP_V, fragmentShader: DROP_F,
    transparent: kind !== 1, depthWrite: kind === 1, side: kind === 2 ? THREE.DoubleSide : THREE.FrontSide });
  const mesh = new THREE.InstancedMesh(g, m, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = kind === 1 ? 0 : 9;
  scene.add(mesh);
  return { mesh, extra, n };
}

export function makeDrops(scene) {
  const titan = mkSet(scene, new THREE.IcosahedronGeometry(1, 2), 260, 0);
  const dia = mkSet(scene, new THREE.OctahedronGeometry(1, 0).scale(1, 1.25, 1), 520, 1);
  const shard = mkSet(scene, new THREE.PlaneGeometry(1, 0.6), 520, 2);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), SC = new THREE.Vector3();
  const put = (set, x, y, z, rx, ry, rz, sx, sy, sz, heat = 0, seed = 0) => {
    if (set.mesh.count >= set.n) return;
    const i = set.mesh.count++;
    Q.setFromEuler(E.set(rx, ry, rz));
    M4.compose(P.set(x, y, z), Q, SC.set(sx, sy, sz));
    set.mesh.setMatrixAt(i, M4);
    set.extra.array[i * 2] = heat; set.extra.array[i * 2 + 1] = seed;
  };

  // diamond k: when it is thrown, where it lands, how it bounces. Returns its position at local time t, or null.
  function diamond(k, t, rate0, rate1, tv) {
    // born on a schedule that thickens at the volley
    const born = k < rate0 * tv ? k / rate0 : tv + (k - rate0 * tv) / rate1;
    const H = 14, vfall = 17;
    const tl = born + H / vfall;                   // landing
    if (t < born) return null;
    const [lx, lz] = spot(2.2 + Math.pow(h(k, 1), 1.3) * 20, h(k, 2) * 2 - 1);
    if (underRoof(lx, lz)) return null;
    const gy = gY(lx), r = 0.016 + 0.03 * Math.pow(h(k, 3), 1.6);
    const spin = h(k, 4) * 6;
    if (t < tl) {
      const f = (tl - t) * vfall;
      return { x: lx + 0.03 * f, y: gy + r + f, z: lz + 0.05 * f, r, heat: 1, rot: spin + t * 9, moving: 2 };
    }
    // bounces: up speed 2.2..4 m/s, each bounce keeps 45%; sideways skitter 1-3 m/s keeps 55%; then a short slide
    let tt = t - tl, x = lx, z = lz, vu = 2.2 + 1.8 * h(k, 5), vs = 1 + 2 * h(k, 6);
    const ang = h(k, 7) * 6.283, dx = Math.cos(ang), dz = Math.sin(ang);
    for (let b = 0; b < 3; b++) {
      const T = 2 * vu / 9.81;
      if (tt < T) return { x: x + dx * vs * tt, y: gy + r + vu * tt - 4.905 * tt * tt, z: z + dz * vs * tt, r, heat: Math.exp(-(t - tl) / 2.2), rot: spin + t * 12, moving: 1 };
      x += dx * vs * T; z += dz * vs * T; tt -= T; vu *= 0.45; vs *= 0.55;
    }
    const slide = Math.min(tt, vs / 4), d = vs * slide - 2 * slide * slide;
    return { x: x + dx * d, y: gy + r * 0.8, z: z + dz * d, r, heat: Math.exp(-(t - tl) / 2.2), rot: spin + Math.min(tt, 0.5) * 6, moving: 0 };
  }

  return {
    hide() { for (const s of [titan, dia, shard]) s.mesh.count = 0; },
    // returns the diamonds' fresh landings (for sparks) so the world can add them
    update(key, t, v, opts = {}) {
      for (const s of [titan, dia, shard]) s.mesh.count = 0;
      const out = { landings: [] };
      if (key === 'titan') {
        // ~1 cm drops falling 1.6 m/s, one every ~40 cm across the near street, wobbling
        for (let k = 0; k < 260; k++) {
          const [x, z] = spot(1.8 + Math.pow(h(k, 11), 1.4) * 22, h(k, 12) * 2 - 1.05);
          const top = 9, ph = (h(k, 13) + t * 1.6 / top) % 1;
          const y = gY(x) + top * (1 - ph);
          if (underRoof(x, z) && y < S.y) continue;
          const r = 0.012 + 0.014 * h(k, 14);
          const w = 1 + 0.18 * Math.sin(t * 9 + k);
          put(titan, x + 0.15 * Math.sin(t * 0.8 + k), y, z, 0, 0, 0, r * w, r / w * 1.05, r * w, 0, h(k, 15));
        }
      } else if (key === 'neptune') {
        const tv = opts.volley;
        for (let k = 0; k < 520; k++) {
          const d = diamond(k, t, 22, 55, tv);
          if (!d) continue;
          if (d.moving === 2 && d.y > 9) continue;
          put(dia, d.x, d.y, d.z, d.rot, d.rot * 0.7, d.rot * 0.3, d.r, d.r, d.r, Math.min(1, d.heat), h(k, 9));
          if (d.moving === 1 && d.y < gY(d.x) + d.r + 0.02) out.landings.push(d);
        }
      } else if (key === 'glass') {
        // shards blown along the street at you, few ahead of the storm, thick inside it
        const D = opts.stormD;
        for (let k = 0; k < 520; k++) {
          const span = 60, ph = (h(k, 21) + t * (28 + 14 * h(k, 22)) / span) % 1;
          const d = 1.2 + (1 - ph) * span;
          const [x, z] = spot(d, h(k, 23) * 2.4 - 1.2);
          const inside = -z > D - 4;
          if (!inside && h(k, 24) > 0.18) continue;
          const y = gY(x) + 0.2 + h(k, 25) * (2.5 + d * 0.15);
          const s = 0.03 + 0.05 * h(k, 26);
          put(shard, x - (1 - ph) * 3, y, z, t * (6 + 8 * h(k, 27)) + k, t * (5 + 7 * h(k, 28)), t * 4 + k * 0.3, s, s, s, 0, h(k, 29));
        }
      }
      for (const s of [titan, dia, shard]) { s.mesh.instanceMatrix.needsUpdate = true; s.extra.needsUpdate = true; }
      return out;
    },
  };
}
