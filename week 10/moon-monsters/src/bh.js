// The black hole's own light, as geometry placed far out along its direction (in front of the sky, behind everything
// on the pier): the dark middle (a black ball), the disc of gas spiralling into it (tilted, its near half in front of
// the ball and its far half behind), the bright thin ring of the disc's far side bent over the top (a camera-facing
// ring just outside the ball), and two streams rising from the sea at the horizon under it and winding into the disc:
// the air first (thin, violet-white), then the sea (broad, blue-white). All added light, except the ball.
import * as THREE from 'three';
import { CAM0, OBJ_DIR, OBJ_AZ, OBJ_EL, WATER } from './layout.js';

const L = 6000;   // how far out it is all drawn (m); sizes follow from the angles
const BASIS = (() => {
  const w = new THREE.Vector3(OBJ_DIR.x, OBJ_DIR.y, OBJ_DIR.z);
  const e1 = new THREE.Vector3().crossVectors(w, new THREE.Vector3(0, 1, 0)).normalize();
  const e2 = new THREE.Vector3().crossVectors(e1, w).normalize();
  return { w, e1, e2 };
})();

const glowVert = /* glsl */ `
varying vec2 vUv; varying vec3 vP;
void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const NOISE = /* glsl */ `
float bh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float bn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(bh(i), bh(i+vec2(1,0)), f.x), mix(bh(i+vec2(0,1)), bh(i+vec2(1,1)), f.x), f.y); }
float bf(vec2 p){ return bn(p) * 0.55 + bn(p * 2.3 + 7.0) * 0.3 + bn(p * 5.1 + 3.0) * 0.15; }`;

export function makeBH(scene) {
  const u = { uT: { value: 0 }, uDisk: { value: 0 }, uR0: { value: 1 }, uR1: { value: 3 }, uAir: { value: 0 }, uSea: { value: 0 }, uAirLen: { value: 0 }, uSeaLen: { value: 0 }, uHalo: { value: 0 } };
  const group = new THREE.Group();
  scene.add(group);
  // the disc: an annulus in its own plane (x, y), radius 1 = the dark middle's radius; built big, scaled per frame
  const diskGeo = new THREE.RingGeometry(1.25, 5.5, 160, 6);
  const diskMat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: glowVert,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform float uDisk; varying vec2 vUv; varying vec3 vP;
      ${NOISE}
      void main() {
        float r = length(vP.xy), a = atan(vP.y, vP.x);
        // the gas goes round faster near the middle (spiral arms wound by it)
        float sp = a + 3.2 * log(r) - uT * (2.6 / (r * r) + 0.15);
        float arms = 0.55 + 0.45 * sin(sp * 3.0) * bf(vec2(sp * 1.5, r * 2.0));
        float fine = bf(vec2(sp * 6.0, r * 9.0 - uT * 0.5));
        float fall = smoothstep(5.5, 2.0, r) * smoothstep(1.25, 1.6, r);
        float hot = smoothstep(3.2, 1.3, r);
        vec3 c = mix(vec3(1.0, 0.45, 0.2), vec3(0.75, 0.82, 1.0), hot) * (0.6 + 1.6 * hot);
        float I = fall * arms * (0.65 + 0.7 * fine) * uDisk;
        gl_FragColor = vec4(c * I, 1.0);
      }`,
  });
  const disk = new THREE.Mesh(diskGeo, diskMat);
  disk.frustumCulled = false;
  group.add(disk);
  // the far side of the disc, bent over the top and under the bottom: a thin bright ring hugging the dark middle
  const haloMat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: glowVert,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform float uHalo; varying vec3 vP;
      ${NOISE}
      void main() {
        float r = length(vP.xy), a = atan(vP.y, vP.x);
        float ring = exp(-pow((r - 1.18) / 0.06, 2.0)) * 1.6 + exp(-pow((r - 1.45) / 0.3, 2.0)) * 0.5;
        float lumpy = 0.6 + 0.5 * bf(vec2(a * 4.0 - uT * 1.5, r * 3.0));
        // brighter over the top (the far side seen over the hole), and on the side coming toward you
        float top = 0.55 + 0.45 * max(0.0, sin(a)) + 0.3 * cos(a);
        gl_FragColor = vec4(vec3(1.0, 0.85, 0.7) * ring * lumpy * top * uHalo, 1.0);
      }`,
  });
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.0, 2.4, 128, 2), haloMat);
  halo.frustumCulled = false;
  group.add(halo);
  // the dark middle
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  ball.frustumCulled = false;
  group.add(ball);
  // the streams: a ribbon along a path in the sky plane (e1 right, e2 up, in radians from the hole), from the horizon
  // under it, curving up and winding in round the disc
  function path(kind) {
    const pts = [];
    const N = 120;
    for (let k = 0; k <= N; k++) {
      const s = k / N;
      let x, y;
      const r0 = kind ? 0.092 : 0.104;      // where it meets the disc: its left edge
      if (s < 0.45) {                       // rising from the sea at the horizon under it, bending left into the disc's edge
        const u2 = s / 0.45;
        const bx = kind ? -0.03 : -0.012;
        x = bx + (-r0 - bx) * Math.pow(u2, 2.2);
        y = -OBJ_EL * (1 - u2);
      } else {                              // winding in round the disc (seen tilted, as flat as it), coming round in front first
        const u2 = (s - 0.45) / 0.55;
        const ang = Math.PI + u2 * Math.PI * 3.2;
        const r = r0 * Math.exp(-1.25 * u2);
        x = r * Math.cos(ang); y = r * Math.sin(ang) * 0.31;
      }
      pts.push([x, y]);
    }
    return pts;
  }
  function ribbon(kind) {
    const pts = path(kind);
    const pos = [], uv = [], idx = [];
    const n = pts.length;
    for (let k = 0; k < n; k++) {
      const [x, y] = pts[k];
      const [x2, y2] = pts[Math.min(n - 1, k + 1)], [x0, y0] = pts[Math.max(0, k - 1)];
      let tx = x2 - x0, ty = y2 - y0; const ln = Math.hypot(tx, ty) || 1; tx /= ln; ty /= ln;
      const s = k / (n - 1);
      const w = (kind ? 0.011 : 0.006) * (s < 0.45 ? 1.0 + 0.6 * (1 - s / 0.45) : Math.max(0.15, 1 - (s - 0.45) / 0.6));
      for (const sd of [-1, 1]) {
        const px = x - ty * w * sd, py = y + tx * w * sd;
        const p = new THREE.Vector3().addScaledVector(BASIS.e1, px).addScaledVector(BASIS.e2, py).add(BASIS.w).normalize().multiplyScalar(L);
        pos.push(p.x, p.y, p.z);
        uv.push(s, sd * 0.5 + 0.5);
      }
      if (k < n - 1) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { ...u, uKind: { value: kind } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: glowVert,
      fragmentShader: /* glsl */ `
        uniform float uT; uniform float uAir; uniform float uSea; uniform float uAirLen; uniform float uSeaLen; uniform float uKind; varying vec2 vUv;
        ${NOISE}
        void main() {
          float len = uKind > 0.5 ? uSeaLen : uAirLen;
          float K = uKind > 0.5 ? uSea : uAir;
          if (vUv.x > len) discard;
          float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
          float flow = bf(vec2(vUv.x * 40.0 - uT * 3.0, vUv.y * 3.0));
          float wisps = bf(vec2(vUv.x * 90.0 - uT * 6.0, vUv.y * 7.0));
          float body = smoothstep(0.0, 0.5, across) * (0.45 + 0.75 * flow) * (0.7 + 0.5 * wisps);
          float tip = smoothstep(len, len - 0.04, vUv.x);
          // hotter (whiter) as it winds in
          float hot = smoothstep(0.45, 1.0, vUv.x);
          vec3 c = uKind > 0.5 ? mix(vec3(0.45, 0.7, 1.0), vec3(0.9, 0.95, 1.0), hot) : mix(vec3(0.75, 0.6, 1.0), vec3(1.0, 0.9, 0.95), hot);
          float base = smoothstep(0.0, 0.05, vUv.x);
          gl_FragColor = vec4(c * body * tip * K * (0.7 + 1.3 * hot) * mix(0.6, 1.0, base), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    return mesh;
  }
  const air = ribbon(0), sea = ribbon(1);
  scene.add(air, sea);

  const q = new THREE.Quaternion();
  return {
    u, group, air, sea,
    // shadowR: the dark middle's angular radius (rad); diskK, haloK: brightness; camPos: the camera
    frame(t, { on, shadowR, diskK, haloK, airK, airLen, seaK, seaLen }, camPos) {
      group.visible = on; air.visible = on && airK > 0.001; sea.visible = on && seaK > 0.001;
      if (!on) return;
      u.uT.value = t; u.uDisk.value = diskK; u.uHalo.value = haloK; u.uAir.value = airK; u.uAirLen.value = airLen; u.uSea.value = seaK; u.uSeaLen.value = seaLen;
      const R = shadowR * L;
      const c = new THREE.Vector3(camPos.x, camPos.y, camPos.z).addScaledVector(BASIS.w, L);
      ball.position.copy(c); ball.scale.setScalar(R);
      // the disc: tilted 72 degrees from face-on, so you see it as a flat ellipse crossing in front of the hole
      disk.position.copy(c); disk.scale.setScalar(R * 1.0);
      q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), BASIS.w.clone().negate());
      const tilt = new THREE.Quaternion().setFromAxisAngle(BASIS.e1, -1.26);
      const roll = new THREE.Quaternion().setFromAxisAngle(BASIS.w, 0.18);
      disk.quaternion.copy(roll).multiply(tilt).multiply(q);
      // the halo faces you, a little further out (behind the ball)
      halo.position.copy(camPos).addScaledVector(BASIS.w, L * 1.04); halo.scale.setScalar(R * 1.04);
      halo.quaternion.copy(q);
      air.position.set(camPos.x, camPos.y, camPos.z); sea.position.copy(air.position);
    },
  };
}
