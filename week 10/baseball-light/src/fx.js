// Everything the pitches do to the picture, drawn from the shared clocks in events.js:
//   the ball (and its vapour cone / comet tail), the splinters of the bat, the glowing strip of turf, the plasma line, the
//   shock wall, flying seats, the suite glass bursting, the fireball and the flash front, embers and smoke.
import * as THREE from 'three';
import { FXU } from './fxfield.js';
import { STOPS, S, BALL, stopAt, ballS, laneF, tPass } from './timeline.js';
import { blastR, tOfR, blast6R, tOfR6, K6, K8, fireR, fireC, fireK, flashR, flashWash, laneBurn, ballPos, s1BallPos, S1_LAND, MOUND } from './events.js';
import { pitcherHand, trw } from './people.js';
import { smooth, clamp, lerp } from './util.js';
import { GLASS, SEATS, MOUND_Z, CAM, fenceR, standH, P } from './layout.js';

const hash = (i, salt = 0) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
const imp = (v, t, a, d) => (v < t ? 0 : a * Math.exp(-(v - t) / d));
const S1_LAND_POS = [-6, 24, -118];
const BALL_VIS = 2.4;                      // the ball is drawn 2.4x life size (it has to read on a phone)

function ballTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#c4271f'; g.lineWidth = 2.5;
  for (const x0 of [64, 192]) {
    g.beginPath();
    for (let y = 0; y <= 128; y += 2) { const x = x0 + 14 * Math.sin(y / 128 * Math.PI * 2); y === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
    for (let y = 0; y < 128; y += 7) { const x = x0 + 14 * Math.sin(y / 128 * Math.PI * 2); g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y + 4); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const NOISE = /* glsl */ `
  float hh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float nn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * nn(p); p = p * 2.03 + 3.1; a *= 0.5; } return s; }
`;

// a billowing sphere of fire (pal 0) or of light (pal 1), centre uC, radius uR; seen from outside, then from inside
function makeOrb(scene, pal) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uC: { value: new THREE.Vector3() }, uR: { value: 0 }, uT: { value: 0 }, uK: { value: 1 }, uA: { value: 1 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform vec3 uC; uniform float uR; uniform float uT; varying vec3 vN; varying vec3 vW; varying vec3 vD;
      ${NOISE}
      void main() {
        vD = normalize(position);
        float d = (fbm(vD * 2.4 + vec3(0.0, -uT * 0.7, 0.0)) - 0.5) * ${pal === 0 ? '0.34' : '0.12'};
        vec3 w = uC + vD * uR * (1.0 + d);
        vW = w; vN = normalize(vD);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uT; uniform float uK; uniform float uA; uniform vec3 uC; varying vec3 vN; varying vec3 vW; varying vec3 vD;
      ${NOISE}
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float facing = clamp(abs(dot(normalize(vW - uC), V)), 0.0, 1.0);
        float n1 = fbm(vD * 3.2 + vec3(0.0, -uT * 0.9, 0.0)), n2 = fbm(vD * 7.0 + vec3(uT * 0.5, 0.0, 3.0));
        ${pal === 0 ? `
        float t = clamp(0.12 + 0.34 * facing + 1.25 * (n1 - 0.5) + 0.3 * (n2 - 0.5), 0.0, 1.0) * uK;
        vec3 col = mix(vec3(0.12, 0.012, 0.0), vec3(1.7, 0.42, 0.05), smoothstep(0.0, 0.5, t));
        col = mix(col, vec3(3.0, 1.9, 0.7), smoothstep(0.55, 1.0, t));
        float a = clamp(0.55 + 0.45 * facing, 0.0, 1.0) * uA;
        // dark smoky patches
        col *= 1.0 - 0.7 * smoothstep(0.58, 0.8, n2) * (1.0 - uK * 0.5);` : `
        float t = 0.6 + 0.4 * (1.0 - facing) + 0.2 * (n1 - 0.5);
        vec3 col = mix(vec3(2.0, 3.0, 8.0), vec3(8.0, 8.6, 11.0), clamp(t, 0.0, 1.0));
        float a = pow(max(1.0 - facing, 0.0), 2.2) * 0.95 * uA;`}
        gl_FragColor = vec4(col * a, a);
      }`,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 40), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 9; mesh.visible = false;
  scene.add(mesh);
  return { mesh, mat };
}

// a ring (or a line's ripple) on the ground: the shock running over the dirt and the grass
function makeRing(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uR: { value: 0 }, uW: { value: 1 }, uAmp: { value: 0 }, uCol: { value: new THREE.Color(1, 1, 1) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec3 vWp; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWp = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uA, uB; uniform float uR, uW, uAmp; uniform vec3 uCol; varying vec3 vWp;
      ${NOISE}
      void main() {
        vec2 p = vWp.xz, ab = uB - uA;
        float t = dot(p - uA, ab) / max(dot(ab, ab), 1e-4);
        float d = length(p - (uA + ab * clamp(t, 0.0, 1.0)));
        float n = fbm(vec3(p * 0.35, 1.0));
        float ring = exp(-pow((d - uR) / uW, 2.0));
        float a = ring * uAmp * (0.5 + 1.0 * n);
        if (a < 0.003) discard;
        gl_FragColor = vec4(uCol * a, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), mat);
  mesh.position.y = 0.04; mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false;
  scene.add(mesh);
  return { mesh, mat, set(a, b, R, w, amp) { mat.uniforms.uA.value.set(a[0], a[1]); mat.uniforms.uB.value.set(b[0], b[1]); mat.uniforms.uR.value = R; mat.uniforms.uW.value = w; mat.uniforms.uAmp.value = amp; mesh.visible = amp > 0.004; } };
}

// the speed streak: a flat ribbon along the lane from a tail point to the pitch (always turned toward the lens), thin at the tail and
// bright at the head. Its length and brightness grow with every pitch, so even a still frame tells you which pitch is faster.
function makeStreak(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uP0: { value: new THREE.Vector3() }, uP1: { value: new THREE.Vector3() }, uW0: { value: 0.01 }, uW1: { value: 0.1 }, uCol: { value: new THREE.Color(1, 1, 1) }, uAmp: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform vec3 uP0; uniform vec3 uP1; uniform float uW0; uniform float uW1; varying vec2 vQ;
      void main() {
        float y = position.y + 0.5;
        vec3 c = mix(uP0, uP1, y);
        vec3 ax = normalize(uP1 - uP0);
        vec3 side = normalize(cross(ax, c - cameraPosition));
        float wmin = length(c - cameraPosition) * 0.0035 * (0.3 + 0.7 * y);        // (never thinner than a few pixels)
        vec3 w = c + side * position.x * max(mix(uW0, uW1, y), wmin);
        vQ = vec2(position.x * 2.0, y);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; uniform float uAmp; varying vec2 vQ;
      void main() {
        float across = exp(-vQ.x * vQ.x * 4.0), core = exp(-vQ.x * vQ.x * 26.0);
        float along = pow(clamp(vQ.y, 0.0, 1.0), 1.5);
        vec3 c = uCol * across * 0.8 + vec3(1.0) * core * 1.1;
        gl_FragColor = vec4(c * along * uAmp, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.visible = false;
  scene.add(mesh);
  return {
    mesh, mat,
    set(p0, p1, w0, w1, col, amp) {
      mat.uniforms.uP0.value.copy(p0); mat.uniforms.uP1.value.copy(p1); mat.uniforms.uW0.value = w0; mat.uniforms.uW1.value = w1;
      mat.uniforms.uCol.value.setRGB(col[0], col[1], col[2]); mat.uniforms.uAmp.value = amp; mesh.visible = amp > 0.01;
    },
    hide() { mesh.visible = false; },
  };
}
// per pitch: the streak's length behind the pitch (m), its brightness, its colour, the width at its head, the camera kick on the hit frame (degrees)
const STREAK = [
  { len: 1.0, amp: 0.7, col: [1.0, 0.95, 0.85], w: 0.09, kick: 0.5 },
  { len: 3.5, amp: 1.5, col: [0.7, 0.85, 1.0], w: 0.12, kick: 1.5 },
  { len: 5.0, amp: 2.2, col: [1.0, 0.65, 0.3], w: 0.15, kick: 2.0 },
  { len: 7.5, amp: 3.0, col: [1.0, 0.8, 0.4], w: 0.18, kick: 2.6 },
  { len: 10, amp: 3.8, col: [0.75, 0.5, 1.0], w: 0.21, kick: 3.2 },
  { len: 13, amp: 4.6, col: [0.5, 0.7, 1.0], w: 0.24, kick: 3.8 },
  { len: 16, amp: 5.5, col: [1.0, 0.75, 0.45], w: 0.28, kick: 4.4 },
  { len: 0, amp: 0, col: [0.5, 0.7, 1.0], w: 0, kick: 5.0 },
];

export function makeFX(scene, { parts, smoke: smoke0, fire: fire0, glows: glows0, stadium, you }) {
  // everything that gets drawn near the lens is capped by its distance from it (a glow, a flame or a puff right at the lens
  // would otherwise be half the frame: that was the white / orange haze)
  const cdist = (x, y, z) => Math.hypot(x - CAM.x, y - CAM.y, z - CAM.z);
  const glows = { begin: () => glows0.begin(), end: () => glows0.end(), add(x, y, z, size, r, g, b) { glows0.add(x, y, z, Math.min(size, 0.075 * cdist(x, y, z)), r, g, b); } };
  const smoke = { begin: () => smoke0.begin(), end: () => smoke0.end(), mat: smoke0.mat, puff(x, y, z, r, a, sh, gl, seed) { smoke0.puff(x, y, z, Math.min(r, 0.2 * cdist(x, y, z)), a, sh, gl, seed); } };
  const fire = { begin: () => fire0.begin(), end: () => fire0.end(), mat: fire0.mat, add(x, y, z, w, h, k, seed) { const d = cdist(x, y + 1, z); fire0.add(x, y, z, Math.min(w, 0.25 * d), Math.min(h, 0.3 * d), k, seed); } };
  // ---- the ball
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.6, emissive: 0x222222 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.037 * BALL_VIS, 16, 12), ballMat);
  ball.visible = false; scene.add(ball);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  cone.visible = false; scene.add(cone);
  // the plasma line (stops 5, 6): a glowing tube from the hand toward you
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), new THREE.ShaderMaterial({
    uniforms: { uAmp: { value: 1 }, uCool: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uAmp; uniform float uCool; varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV))); vec3 c0 = mix(vec3(0.5, 0.25, 1.6), vec3(0.25, 0.55, 2.4), uCool); vec3 c = mix(c0, vec3(5.0, 5.0, 6.0), pow(f, 1.4)); gl_FragColor = vec4(c * uAmp * (0.3 + 0.7 * f), 1.0); }`,
  }));
  tube.visible = false; scene.add(tube);
  const fireOrb = makeOrb(scene, 0), flashOrb = makeOrb(scene, 1);
  const streak = makeStreak(scene);
  const sP0 = new THREE.Vector3(), sP1 = new THREE.Vector3();
  const ringA = makeRing(scene), ringB = makeRing(scene);
  const bp = { x: 0, y: 0, z: 0 }, hp = { x: 0, y: 0, z: 0 }, hq = { x: 0, y: 0, z: 0 };
  const dirv = new THREE.Vector3(), Yv = new THREE.Vector3(0, 1, 0);
  const A = new THREE.Vector3(BALL.x0, BALL.y0, BALL.z0), B = new THREE.Vector3(BALL.x1, BALL.y1, BALL.z1);
  const lane = B.clone().sub(A).normalize();
  const LL = B.clone().sub(A).length();                      // the visible length of the path (about the lane)
  const at = (f, out) => { out.x = lerp(BALL.x0, BALL.x1, f); out.y = lerp(BALL.y0, BALL.y1, f); out.z = lerp(BALL.z0, BALL.z1, f); return out; };

  const acc = { shake: 0, blind: 0, haze: 0, ab: 0, bloom: 0.32, kick: { p: 0, y: 0, r: 0, f: 0 } };
  const nf = (x, y, z) => smooth(14, 48, Math.hypot(x - CAM.x, y - CAM.y, z - CAM.z));      // things right at the lens fade out (no brown fog on the camera)

  function glassTimes(i) {
    // when each suite window bursts at this stop (null: not at all)
    return GLASS.map((w, k) => {
      const j = hash(k, 3) * 0.18;
      if (i === 2) { const dz = w.z < -17 ? w.z + 17 : 0; const d = Math.hypot(w.x, dz); return STOPS[2].hit + 0.25 + Math.max(0, d - 92) / 22 + j; }
      if (i === 4) return STOPS[4].hit + tOfR(Math.hypot(w.x, w.z) - 4) + j;
      if (i === 5) return STOPS[5].hit + tOfR6(Math.hypot(w.x, w.z) - 4) + j;
      return null;
    });
  }
  const gt = [null, null, glassTimes(2), null, glassTimes(4), glassTimes(5), null, null];

  // ---- the release: the throw looks violent from 1,000 mph up (arm a blur, a shock ring off his hand, dirt blown off the mound)
  function release(i, v, tr) {
    const st = STOPS[i];
    const trk = trw(i, tr);                              // (the wind-up plays faster at each pitch: the whip is in wind-up time)
    if (trk > -0.14 && trk < 0.06) {                     // the arm: a fan of glows along where the hand has just been
      for (let k = 0; k < 9; k++) { pitcherHand(i, v - k * 0.011, hq); const f = 1 - k / 9; glows.add(hq.x, hq.y, hq.z, 0.55 * f + 0.15, 1.7 * f, 1.7 * f, 1.9 * f); }
    }
    if (tr > -0.03 && tr < 1.7) {
      pitcherHand(i, st.rel, hp);
      const tt = Math.max(tr, 0);
      const sz = [0, 1.2, 1.8, 3.5, 4.5, 5.5, 6.5, 7.5][i], k = Math.exp(-tt / (i >= 3 ? 0.2 : 0.12));
      glows.add(hp.x, hp.y, hp.z, 0.3 + sz * k, 6 * k, 5.6 * k, 5 * k);
      const R = 16 * (1 - Math.exp(-tt / 0.5));
      ringA.set([0, MOUND_Z], [0, MOUND_Z], R, 0.8 + R * 0.1, (0.5 + 0.08 * i) * Math.exp(-tt / 0.8) * smooth(-0.03, 0.02, tr));
      ringA.mat.uniforms.uCol.value.setRGB(1.5, 1.4, 1.2);
      for (let c = 0; c < 34; c++) {                       // dirt, kicked off the mound
        const a = hash(c, 61) * 6.2832, sp = 1.5 + hash(c, 62) * (3 + 1.2 * i), up = 1.2 + hash(c, 63) * (2 + i * 0.6);
        const x = Math.cos(a) * sp * tt * 0.9, z = MOUND_Z - 0.2 + Math.sin(a) * sp * tt * 0.9, y = 0.35 + up * tt - 3.5 * tt * tt;
        if (y < 0.1 || tt <= 0) continue;
        parts.add(x, y, z, 0.35 + 0.55 * hash(c, 64) + tt * 0.5, 0, 0, 0, 0, 0.42, 0.30, 0.2, 0.55 * (1 - tt / 1.7), c);
      }
    }
  }

  // the vapour / heat trail: puffs along the lane behind the pitch (from the hand to where it is now)
  function trail(f, n, rad, alpha, shade, glow, seed0) {
    const back = Math.min(f, 1.0);
    for (let k = 0; k < n; k++) {
      const d = (k + 0.5) / n;
      at(back * d, hq);
      smoke.puff(hq.x, hq.y, hq.z, rad * (0.5 + 0.9 * d) , alpha * (0.25 + 0.75 * d), shade, glow, hash(k, seed0));
    }
  }

  function frame(v) {
    const i = stopAt(v), st = STOPS[i];
    const tr = v - st.rel, ta = v - st.hit;
    acc.shake = 0; acc.blind = 0; acc.haze = 0; acc.ab = 0; acc.bloom = 0.32; acc.kick.p = 0; acc.kick.y = 0; acc.kick.r = 0; acc.kick.f = 0;
    parts.begin(); smoke.begin(); fire.begin();
    smoke.mat.uniforms.uLight.value.set(1, 1, 1);
    // reset the shared fields (each stop turns on only its own)
    FXU.uBlast.value.set(0, 0, 0, 10); FXU.uFire.value.w = 0; FXU.uFlash.value.w = 0; FXU.uFlashI.value = 0; FXU.uChar.value = 0; FXU.uFlashW.value = 0;
    FXU.uBlastCol.value.set(3.4, 1.3, 0.3); FXU.uCollapse.value.set(0, 0);
    stadium.ground.mat.uniforms.uLine.value = 0;
    for (let k = 0; k < stadium.towers.length; k++) if (stadium.towers[k].fall !== 0) stadium.fallTower(k, 0);
    ball.visible = false; cone.visible = false; tube.visible = false; fireOrb.mesh.visible = false; flashOrb.mesh.visible = false; streak.hide();
    ringA.set([0, 0], [0, 0], 0, 1, 0); ringB.set([0, 0], [0, 0], 0, 1, 0);
    let lampK = 1;
    const sw = you.out;     // the batter's bat points (contact, barrel...)
    ballMat.emissive.setRGB(0.13, 0.13, 0.13); ballMat.emissiveIntensity = 1; ball.scale.setScalar(1);
    fire0.mat.uniforms.uGain.value = i === 3 ? 0.3 : 1;
    if (i >= 1) release(i, v, tr);

    // ================= stop 1: 100 mph, a hit (real speed: 0.38 s from his hand to you) =================
    if (i === 0) {
      let u;
      if (v < st.hit) { u = ballPos(st, v, bp); }
      else { s1BallPos(v, bp); }
      ball.visible = v > st.rel && v < S1_LAND + 0.05; ball.position.set(bp.x, bp.y, bp.z);
      ball.rotation.set(v * 40, v * 20, 0);
      if (v < st.hit && v > st.rel) {                                          // a blur: the ball is drawn out along the lane (a 1/60 s shutter)
        glows.add(bp.x, bp.y, bp.z, 0.32, 1.4, 1.4, 1.5);
        for (let k = 1; k < 8; k++) { const f = 1 - k / 8; glows.add(bp.x - lane.x * k * 0.12, bp.y - lane.y * k * 0.12, bp.z - lane.z * k * 0.12, 0.22 * f + 0.1, 1.5 * f, 1.5 * f, 1.6 * f); }
      } else if (v >= st.hit) {
        for (let k = 1; k < 12; k++) { s1BallPos(v - k * 0.04, bp); const dd = Math.hypot(bp.x - CAM.x, bp.y - CAM.y, bp.z - CAM.z); glows.add(bp.x, bp.y, bp.z, (0.3 + 0.014 * dd) * (1 - k / 12), 3 * (1 - k / 12), 3 * (1 - k / 12), 3.2 * (1 - k / 12)); }
        s1BallPos(v, bp); const d0 = Math.hypot(bp.x - CAM.x, bp.y - CAM.y, bp.z - CAM.z); glows.add(bp.x, bp.y, bp.z, 0.5 + 0.03 * d0, 4, 4, 4.4);
      }
      const ct = v - st.hit;
      if (ct > -0.02 && ct < 0.35) {                                           // contact: a flash, wood dust, the crack
        const k = Math.exp(-Math.max(ct, 0) / 0.07);
        glows.add(sw.contact.x, sw.contact.y, sw.contact.z, 0.3 * k + 0.05, 4 * k, 4 * k, 3.6 * k);
        for (let c = 0; c < 14; c++) { const a = hash(c, 1) * 6.28, sp = 1.2 + hash(c, 2) * 2.5; parts.add(sw.contact.x + Math.cos(a) * sp * ct * 0.4, sw.contact.y + Math.sin(a) * sp * ct * 0.4, sw.contact.z - 0.2 * ct, 0.05, 0, 0, 0, 3, 3, 3, 2.6, 1.8, 0.9 * (1 - ct / 0.35), c); }
      }
      // the ball lands in the upper deck: a burst of light and sparks, fans scrambling
      const lt = v - S1_LAND;
      if (lt > -0.03 && lt < 0.7) {
        const lk = Math.exp(-Math.max(lt, 0) / 0.18);
        glows.add(S1_LAND_POS[0], S1_LAND_POS[1], S1_LAND_POS[2], 7 * lk + 0.5, 5 * lk, 4.6 * lk, 3.6 * lk);
        for (let c = 0; c < 18; c++) { const a = hash(c, 81) * 6.28, sp = 8 + 14 * hash(c, 82), tt = Math.max(lt, 0); parts.add(S1_LAND_POS[0] + Math.cos(a) * sp * tt, S1_LAND_POS[1] + Math.sin(a) * sp * tt - 4.9 * tt * tt, S1_LAND_POS[2] + 2, 0.5, 0, 0, 0, 3, 3, 2.6, 1.6, 1 - tt / 0.7, c); }
      }
      acc.shake = imp(v, st.hit, 0.3, 0.12);
      acc.ab = imp(v, st.hit, 0.25, 0.08);
    }

    // ================= stop 2: 1,000 mph, the bat snaps =================
    if (i === 1) {
      const s = ballPos(st, v, bp);
      ball.visible = s > 0 && v < st.hit - 0.005; ball.position.set(bp.x, bp.y, bp.z); ball.rotation.set(v * 6, v * 2.5, 0);
      ball.scale.setScalar(1.5 + 0.9 * s);
      if (s > 0 && v < st.hit) {
        // the vapour cone round the ball (the shock), a bright ring, a halo, and a white trail back to his hand
        dirv.copy(lane); cone.visible = true;
        cone.position.set(bp.x - lane.x * (1.0 + 0.5 * s), bp.y - lane.y * (1.0 + 0.5 * s), bp.z - lane.z * (1.0 + 0.5 * s));
        cone.quaternion.setFromUnitVectors(Yv, dirv);
        cone.scale.set(1 + 1.2 * s, 1 + 0.6 * s, 1 + 1.2 * s);
        glows.add(bp.x, bp.y, bp.z, 0.4 + 0.6 * s, 0.7, 0.8, 1.0);
        const rr = 0.3 + 0.7 * s;
        for (let c = 0; c < 10; c++) { const a = c / 10 * 6.2832 + v * 2; glows.add(bp.x + Math.cos(a) * rr, bp.y + Math.sin(a) * rr, bp.z, 0.18 + 0.2 * s, 0.7, 0.8, 1.0); }
        for (let k = 1; k < 16; k++) { const f = 1 - k / 16; glows.add(bp.x - lane.x * k * 0.4, bp.y - lane.y * k * 0.4, bp.z - lane.z * k * 0.4, (0.35 * f + 0.1) * (1 + s), 1.6 * f * f, 1.8 * f * f, 2.2 * f * f); }
        trail(s / 0.982, 18, 0.16 + 0.1 * s, 0.32, 0.95, 0.0, 17);
      }
      const t = v - st.hit;
      if (t > -1e-4) {
        const k = imp(v, st.hit, 1, 0.09);
        glows.add(sw.contact.x, sw.contact.y, sw.contact.z, 0.35 * k + 0.05, 5 * k, 4.6 * k, 4 * k);
        acc.blind = Math.max(acc.blind, 0.3 * Math.exp(-Math.max(t, 0) / 0.04) * smooth(-0.03, 0.0, t));
        acc.shake = imp(v, st.hit, 1.25, 0.34) + 0.22 * smooth(0, 0.3, t) * (1 - smooth(1.5, 3.0, t));
        acc.ab = imp(v, st.hit, 0.9, 0.2);
        acc.kick.p = imp(v, st.hit, 2.4, 0.2) * Math.sin(t * 40); acc.kick.y = imp(v, st.hit, 1.2, 0.2) * Math.cos(t * 33);
        // the sonic ring over the dirt, the chalk and dust jumping off it
        const R = 30 * (1 - Math.exp(-Math.max(t, 0) / 0.5));
        ringA.set([0.0, 0.0], [0.0, 0.0], R, 1.6 + R * 0.07, 1.6 * Math.exp(-Math.max(t, 0) / 1.4));
        ringA.mat.uniforms.uCol.value.setRGB(1.3, 1.3, 1.4);
        for (let c = 0; c < 22; c++) { const a = (-70 + 140 * (c + hash(c, 5)) / 22) * Math.PI / 180; const rr = R * 0.9; smoke.puff(Math.sin(a) * rr, 0.6 + 0.9 * Math.min(t, 1.5) + hash(c, 6), -Math.cos(a) * rr, 0.9 + R * 0.1, 0.16 * Math.exp(-Math.max(t, 0) / 1.2) * smooth(0, 0.14, t), 0.7, 0, c); }
        for (let c = 0; c < 8; c++) smoke.puff(-1.5 + 3.4 * hash(c, 7), 0.5 + 0.7 * t + 0.6 * hash(c, 8), -2.5 + 1.0 * hash(c, 9) * 4 - 1.5, 0.7 + 0.8 * Math.min(t, 1.5), 0.22 * Math.exp(-Math.max(t - 0.2, 0) / 1.0) * smooth(0, 0.16, t), 0.75, 0, c + 30);
        // splinters of the barrel, thrown toward the lens
        for (let c = 0; c < 46; c++) {
          const sp = 2 + hash(c, 1) * 7, ang = hash(c, 2) * 6.28, up = hash(c, 3) * 4 - 1;
          const px = sw.contact.x + (Math.cos(ang) * 1.5 - 1.0) * sp * Math.max(t, 0) * 0.45, py = sw.contact.y + up * Math.max(t, 0) - 4.9 * t * t * 0.7, pz = sw.contact.z + (3 + sp * hash(c, 4)) * Math.max(t, 0);
          if (t > 0 && py > 0.05) parts.add(px, py, pz, 0.025 + 0.05 * hash(c, 7), 0, 0, 0, 4, 0.8, 0.62, 0.4, 0.95, hash(c, 8));
        }
      }
    }

    // ================= stop 3: 10,000 mph, a meteor =================
    if (i === 2) {
      const s = ballPos(st, v, bp);
      const pass = st.hit;
      if (s > 0 && v < pass) {
        ball.visible = true; ball.position.set(bp.x, bp.y, bp.z); ball.scale.setScalar(1 + 0.6 * s); ballMat.emissive.setRGB(3, 1.6, 0.6);
        glows.add(bp.x, bp.y, bp.z, 1.4 + 1.4 * s, 14, 8, 3);
        glows.add(bp.x, bp.y, bp.z, 0.6 + 0.5 * s, 20, 18, 14);
        // the comet tail: white at the ball to red at the hand, a fiery sheath
        const back = Math.min(s * LL / 0.982, LL);
        for (let k = 1; k < 44; k++) {
          const d = k * back / 44, f = 1 - k / 44;
          glows.add(bp.x - lane.x * d, bp.y - lane.y * d, bp.z - lane.z * d, (0.8 * f + 0.25) * (1 + 0.6 * s), 7 * f * f + 0.3, 2.6 * f * f * f, 0.5 * f * f * f * f);
        }
        // glowing flakes shed along the lane, falling
        for (let c = 0; c < 36; c++) {
          const d = hash(c, 1) * back, age = v - tPass(st, Math.max(0, s / 0.982 - d / LL));
          if (age < 0) continue;
          const px = bp.x - lane.x * d + (hash(c, 2) - 0.5) * 0.5, py = bp.y - lane.y * d - 4.9 * age * age * 0.5 - age * 0.3, pz = bp.z - lane.z * d + (hash(c, 3) - 0.5) * 0.5;
          if (py > 0.04) parts.add(px, py, pz, 0.09, 0, 0, 0, 3, 5, 2.0, 0.5, Math.max(0, 1 - age * 0.9), c);
        }
      }
      stadium.ground.mat.uniforms.uLine.value = laneBurn(v, st);
      // sparks and a thin smoke where the strip has been scorched
      for (let k = 0; k < 10; k++) {
        const zk = -16.4 + k * 1.1, tk = tPass(st, (zk + 17) / 17) + 0.05, age = v - tk;
        if (age < 0) continue;
        smoke.puff((hash(k, 31) - 0.5) * 1.4, 0.6 + age * 0.55, zk, 0.5 + age * 0.22, 0.32 * Math.min(1, age * 1.5), 0.05, 0.4, hash(k, 32));
        if (age < 0.8) glows.add(0, 0.4, zk, 1.1, 1.3 * (1 - age / 0.8), 0.45 * (1 - age / 0.8), 0.1);
      }
      const t = v - pass;
      if (t > -1e-4) {
        const k = imp(v, pass, 1, 0.11);
        acc.blind = 0.5 * Math.exp(-Math.max(t, 0) / 0.07) * smooth(-0.03, 0.0, t);
        acc.shake = imp(v, pass, 1.6, 0.5) + 0.42 * smooth(0.2, 0.8, t) * (1 - smooth(1.8, 2.6, t));
        acc.ab = imp(v, pass, 1.4, 0.3); acc.bloom = 0.32 + 0.3 * k;
        acc.kick.p = imp(v, pass, 2.0, 0.25) * Math.sin(t * 36);
        glows.add(sw.contact.x, sw.contact.y, sw.contact.z, 1.2 * k + 0.2, 14 * k, 8 * k, 3 * k);
        // the shock sweeps out sideways from the lane, over the dirt
        ringA.set([0, -17], [0, 0], 55 * (1 - Math.exp(-Math.max(t, 0) / 0.6)), 1.4 + 3.0 * Math.min(t, 1), 0.7 * Math.exp(-Math.max(t, 0) / 1.1), 0.0);
        ringA.mat.uniforms.uCol.value.setRGB(1.2, 0.6, 0.22);
      }
      // smoky haze drifting over the field after the pass
      for (let c = 0; c < 14; c++) {
        const a0 = hash(c, 40), age = Math.max(0, t - 0.3);
        smoke.puff(-18 + 36 * a0, 2.5 + 5 * hash(c, 41) + age * 1.2, -12 - 70 * hash(c, 42), 7 + 5 * hash(c, 43) + age * 1.5, 0.14 * smooth(0.2, 1.6, t), 0.1, 0.05, c + 50);
      }
    }

    // ================= stop 4: 100,000 mph, a bolt of fire: the grass burns in a line toward you =================
    if (i === 3) {
      const s = ballPos(st, v, bp);
      const hit = st.hit;
      if (s > 0 && v < hit + 0.05) {
        const g = 1 + 0.9 * s;
        glows.add(bp.x, bp.y, bp.z, 1.3 * g, 5, 4.5, 2.6);
        glows.add(bp.x, bp.y, bp.z, 0.55 * g, 9, 9, 8);
        const back = Math.min(s * LL / 0.982, LL);
        for (let k = 1; k < 40; k++) {
          const d = k * back / 40, f = 1 - k / 40;
          glows.add(bp.x - lane.x * d, bp.y - lane.y * d, bp.z - lane.z * d, (0.8 * f + 0.2) * g, 4 * f * f + 0.2, 2.4 * f * f * f + 0.1, 0.5 * f * f * f * f);
        }
      }
      stadium.ground.mat.uniforms.uLine.value = laneBurn(v, st);
      // flames erupt along both edges of the lane behind the bolt: a corridor of fire running toward you (seen head-on, flames down
      // the middle would stack into one white column, so they stand to the sides)
      for (let k = 0; k < 16; k++) {
        const zk = -17.0 + k * 1.06, tk = tPass(st, (zk + 17) / 17) + 0.05, age = v - tk;
        if (age < 0) continue;
        const gr = smooth(0, 0.4, age), nearK = 1 + 0.5 * (zk + 17) / 17;
        for (let c = 0; c < 2; c++) {
          const side = c === 0 ? -1 : 1, x = side * (0.75 + 0.55 * hash(k, c + 20)) + (hash(k, c + 4) - 0.5) * 0.4;
          fire.add(x, 0, zk + (hash(k, c + 6) - 0.5) * 0.5, (0.8 + 0.4 * hash(k, c)) * nearK, (1.1 + 0.9 * hash(c, k + 11)) * nearK * (0.75 + 0.5 * gr), 0.5 * gr, hash(k, c + 30));
        }
        smoke.puff((hash(k, 31) - 0.5) * 3.0, 1.4 + age * 0.9, zk, 0.55 + age * 0.2, 0.16 * Math.min(1, age * 2), 0.0, 0.1, hash(k, 32));
      }
      const t = v - hit;
      if (t > -1e-4) {
        const k = imp(v, hit, 1, 0.12);
        acc.blind = 0.35 * Math.exp(-Math.max(t, 0) / 0.09) * smooth(-0.03, 0.0, t);
        acc.shake = imp(v, hit, 1.5, 0.45) + 0.35 * smooth(0.1, 0.6, t) * (1 - smooth(1.6, 2.4, t));
        acc.ab = imp(v, hit, 1.3, 0.3); acc.bloom = 0.32 + 0.3 * k;
        acc.kick.p = imp(v, hit, 2.0, 0.25) * Math.sin(t * 34);
        glows.add(0.05, 0.9, 0.0, 1.2 * k + 0.2, 6 * k, 4 * k, 1.5 * k);
        ringA.set([0, -17], [0, 0], 48 * (1 - Math.exp(-Math.max(t, 0) / 0.5)), 1.4 + 3.0 * Math.min(t, 1), 0.8 * Math.exp(-Math.max(t, 0) / 1.0), 0.0);
        ringA.mat.uniforms.uCol.value.setRGB(1.6, 0.8, 0.25);
        // burning chunks of turf thrown up along the lane
        for (let c = 0; c < 40; c++) {
          const zz = -16 + 16 * hash(c, 71), sp = 2 + 5 * hash(c, 72);
          if (t <= 0) break;
          const y = 0.2 + sp * t - 4.9 * t * t * 0.6;
          if (y > 0.05) parts.add((hash(c, 73) - 0.5) * 3 * (1 + t), y, zz + (hash(c, 74) - 0.5) * 2, 0.12 + 0.16 * hash(c, 75), 0, 0, 0, 4, 0.8, 0.35, 0.1, 1 - t / 2.2, hash(c, 76));
        }
      }
    }

    // ================= stop 5: 1,000,000 mph, a blast at the plate =================
    if (i === 4) {
      const hit = st.hit, t = v - hit;
      // the plasma line, hand toward you, swelling into a column
      if (tr > 0 && t < 1.3) {
        const grow = laneF(st, v);
        const L = LL * grow, mid = A.clone().addScaledVector(lane, L / 2);
        const rad = (0.1 + 1.3 * smooth(0, 1, grow) * grow + (t > 0 ? 5 * (1 - Math.exp(-t / 0.18)) : 0)) * (t > -1e-4 && t < 0.008 ? 0.5 : 1);
        tube.visible = true; tube.position.copy(mid); tube.scale.set(rad, Math.max(L, 0.01), rad);
        tube.quaternion.setFromUnitVectors(Yv, lane);
        tube.material.uniforms.uAmp.value = (t < 0 ? 1.1 * (1 - 0.7 * smooth(0.85, 1, grow)) : 0.3 * Math.exp(-t / 0.25)); tube.material.uniforms.uCool.value = 0;
        if (t < 0) {
          at(Math.min(grow, 0.982), hq);
          glows.add(hq.x, hq.y, hq.z, 2.4 * (0.4 + grow), 12, 9, 6);                     // its bright head
          glows.add(0, 1.2, -9, 10 * (0.2 + grow), 2.0, 0.8, 0.3);
        }
      }
      if (t > -1e-4) {
        acc.blind = Math.min(1, 1.15 * Math.exp(-Math.max(t, 0) / 0.2)) * smooth(-0.02, 0.0, t);
        acc.shake = imp(v, hit, 2.2, 0.55) + 0.9 * smooth(0, 0.6, t) * (1 - smooth(1.4, 2.4, t)) + 0.25;
        acc.ab = imp(v, hit, 2.0, 0.5); acc.bloom = 0.32 + 0.35 * Math.exp(-t / 0.5);
        acc.kick.p = imp(v, hit, 3.0, 0.3) * Math.sin(t * 30);
        const R = blastR(v);
        FXU.uBlast.value.set(0, 0, R, 14);
        FXU.uChar.value = smooth(0.5, 5, t);
        ringA.set([0, 0], [0, 0], Math.min(R, 120), 3 + R * 0.05, 1.3 * Math.exp(-t / 1.8));
        ringA.mat.uniforms.uCol.value.setRGB(1.6, 0.8, 0.3);
        // the wall: dark dust and smoke towers with fire at the foot, climbing the stands as it goes
        if (R > 3) {
          const NP = 34, rp = clamp(0.09 * R + 3, 3.5, 15);
          for (let L = 0; L < 3; L++) for (let k = 0; k < NP; k++) {
            const a = (-27 + 54 * (k + hash(k, L)) / NP) * Math.PI / 180;
            const RR = R * (1 - 0.05 * hash(k, L + 5)) - (L === 2 ? 0.12 * R : 0);
            const x = Math.sin(a) * RR, z = -Math.cos(a) * RR;
            const base = Math.max(0, standH(RR - fenceR(a)));
            const y = base + rp * [0.6, 1.7, 3.0][L] * (0.8 + 0.5 * hash(k, L + 9));
            smoke.puff(x, y, z, rp * (0.8 + 0.5 * hash(k, L + 13)) * (L === 1 ? 1.15 : 1), [0.3, 0.2, 0.14][L] * Math.min(1, R / 12) * nf(x, y, z) * (1 - 0.6 * smooth(1.2, 3.0, t)), [0.38, 0.22, 0.12][L], L === 0 ? 0.3 : 0.1, hash(k, L + 60));
          }
          for (let k = 0; k < 26; k++) {
            const a = (-27 + 54 * (k + hash(k, 77)) / 26) * Math.PI / 180, RR = R * 0.97;
            fire.add(Math.sin(a) * RR, Math.max(0, standH(RR - fenceR(a))), -Math.cos(a) * RR, clamp(0.1 * R + 3, 4, 18), clamp(0.17 * R + 4, 6, 30), 0.95 * nf(Math.sin(a) * RR, 2, -Math.cos(a) * RR), hash(k, 88));
          }
        }
        // seats and panels thrown out of the stands as the wall reaches them
        for (let c = 0; c < 240; c++) {
          const sj = SEATS[Math.floor(hash(c, 91) * SEATS.length)];
          const te = tOfR(sj.r - 2) + hash(c, 92) * 0.15, age = t - te;
          if (age < 0 || age > 2.2) continue;
          const ox = Math.sin(sj.th), oz = -Math.cos(sj.th), sp = 5 + 9 * hash(c, 93);
          const px = sj.x + ox * sp * age + (hash(c, 94) - 0.5) * 4 * age, py = sj.y + 1 + (6 + 9 * hash(c, 95)) * age - 4.9 * age * age, pz = sj.z + oz * sp * age + (hash(c, 96) - 0.5) * 4 * age;
          const col = hash(c, 97) < 0.6 ? [0.08, 0.22, 0.7] : [0.7, 0.7, 0.72];
          parts.add(px, py, pz, 0.9 + 2.2 * hash(c, 98), 0, 0, 0, 4, col[0], col[1], col[2], 1 - age / 2.4, hash(c, 99));
        }
        // columns of smoke over the stands afterwards
        for (let c = 0; c < 60; c++) {
          const sj = SEATS[Math.floor(hash(c, 101) * SEATS.length)];
          const age = t - tOfR(sj.r - 2);
          if (age < 0) continue;
          smoke.puff(sj.x, sj.y + 3 + age * 6, sj.z, 4 + age * 2.5 + 3 * hash(c, 102), 0.32 * Math.min(1, age * 1.5), 0.07, 0.15 * Math.exp(-age / 3), c + 120);
          if (c < 34) fire.add(sj.x, sj.y, sj.z, 3 + 4 * hash(c, 103), 5 + 7 * hash(c, 104), 0.9 * Math.min(1, age * 2) * (1 - 0.5 * smooth(5, 9, age)), c + 130);
        }
      }
    }

    // ================= stop 6: 10,000,000 mph, 350 tons of TNT: the far stands come down, a light tower falls =================
    if (i === 5) {
      const hit = st.hit, t = v - hit;
      if (tr > 0 && t < 1.3) {
        const grow = laneF(st, v);
        const L = LL * grow, mid = A.clone().addScaledVector(lane, L / 2);
        const rad = (0.2 + 1.7 * smooth(0, 1, grow) * grow + (t > 0 ? 6 * (1 - Math.exp(-t / 0.15)) : 0)) * (t > -1e-4 && t < 0.008 ? 0.5 : 1);
        tube.visible = true; tube.position.copy(mid); tube.scale.set(rad, Math.max(L, 0.01), rad);
        tube.quaternion.setFromUnitVectors(Yv, lane);
        tube.material.uniforms.uAmp.value = (t < 0 ? 1.2 * (1 - 0.7 * smooth(0.85, 1, grow)) : 0.3 * Math.exp(-t / 0.25)); tube.material.uniforms.uCool.value = 1;
        if (t < 0) {
          at(Math.min(grow, 0.982), hq);
          glows.add(hq.x, hq.y, hq.z, 3.2 * (0.4 + grow), 10, 12, 16);
          glows.add(0, 1.2, -9, 12 * (0.2 + grow), 1.0, 1.2, 2.4);
        }
      }
      if (t > -1e-4) {
        acc.blind = Math.min(1, 1.1 * Math.exp(-Math.max(t, 0) / 0.16)) * smooth(-0.02, 0.0, t);
        acc.shake = imp(v, hit, 2.6, 0.6) + 1.0 * smooth(0, 0.5, t) * (1 - smooth(1.5, 2.4, t)) + 0.25;
        acc.ab = imp(v, hit, 2.2, 0.5); acc.bloom = 0.32 + 0.35 * Math.exp(-t / 0.5);
        acc.kick.p = imp(v, hit, 3.2, 0.3) * Math.sin(t * 28); acc.kick.y = imp(v, hit, 1.6, 0.3) * Math.cos(t * 23);
        const R = blast6R(v);
        FXU.uBlast.value.set(0, 0, R, 18);
        FXU.uBlastCol.value.set(3.4, 2.7, 1.9);
        FXU.uChar.value = smooth(0.3, 2.5, t);
        FXU.uCollapse.value.set(t * K6, 1);
        ringA.set([0, 0], [0, 0], Math.min(R, 200), 4 + R * 0.05, 1.5 * Math.exp(-t / 1.4));
        ringA.mat.uniforms.uCol.value.setRGB(2.0, 1.7, 1.3);
        // the wall: pale dust and smoke, fire at its foot; bigger, whiter and faster than the last blast
        if (R > 3) {
          const NP = 34, rp = clamp(0.09 * R + 4, 5, 24);
          for (let L = 0; L < 3; L++) for (let k = 0; k < NP; k++) {
            const a = (-28 + 56 * (k + hash(k, L + 3)) / NP) * Math.PI / 180;
            const RR = R * (1 - 0.05 * hash(k, L + 5)) - (L === 2 ? 0.12 * R : 0);
            const x = Math.sin(a) * RR, z = -Math.cos(a) * RR;
            const base = Math.max(0, standH(RR - fenceR(a)));
            const y = base + rp * [0.6, 1.6, 2.7][L] * (0.8 + 0.5 * hash(k, L + 9));
            smoke.puff(x, y, z, rp * (0.8 + 0.5 * hash(k, L + 13)), [0.3, 0.22, 0.16][L] * Math.min(1, R / 12) * nf(x, y, z) * (1 - 0.6 * smooth(1.0, 2.6, t)), [0.62, 0.45, 0.3][L], L === 0 ? 0.35 : 0.12, hash(k, L + 160));
          }
          for (let k = 0; k < 28; k++) {
            const a = (-28 + 56 * (k + hash(k, 177)) / 28) * Math.PI / 180, RR = R * 0.97;
            fire.add(Math.sin(a) * RR, Math.max(0, standH(RR - fenceR(a))), -Math.cos(a) * RR, clamp(0.1 * R + 4, 5, 22), clamp(0.17 * R + 5, 7, 36), 0.95 * nf(Math.sin(a) * RR, 2, -Math.cos(a) * RR), hash(k, 188));
          }
        }
        // chunks of concrete and seats thrown out as the stands slump
        for (let c = 0; c < 320; c++) {
          const sj = SEATS[Math.floor(hash(c, 191) * SEATS.length)];
          const te = tOfR6(sj.r - 2) + hash(c, 192) * 0.12, age = t - te;
          if (age < 0 || age > 2.0) continue;
          const ox = Math.sin(sj.th), oz = -Math.cos(sj.th), sp = 4 + 10 * hash(c, 193);
          const px = sj.x + ox * sp * age * 0.6 + (hash(c, 194) - 0.5) * 4 * age, py = sj.y + 1 + (6 + 12 * hash(c, 195)) * age - 4.9 * age * age, pz = sj.z + oz * sp * age * 0.6 + (hash(c, 196) - 0.5) * 4 * age;
          const col = hash(c, 197) < 0.5 ? [0.08, 0.22, 0.7] : [0.62, 0.62, 0.64];
          parts.add(px, py, pz, 1.1 + 2.6 * hash(c, 198), 0, 0, 0, 4, col[0], col[1], col[2], 1 - age / 2.2, hash(c, 199));
        }
        // dust columns and fires where the stands have come down
        for (let c = 0; c < 60; c++) {
          const sj = SEATS[Math.floor(hash(c, 201) * SEATS.length)];
          const age = t - tOfR6(sj.r - 2);
          if (age < 0) continue;
          smoke.puff(sj.x, sj.y + 3 + age * 7, sj.z, 5 + age * 3 + 3 * hash(c, 202), 0.34 * Math.min(1, age * 2), 0.4, 0.1 * Math.exp(-age / 2), c + 220);
          if (c < 30) fire.add(sj.x, sj.y - 4, sj.z, 3 + 5 * hash(c, 203), 6 + 9 * hash(c, 204), 0.9 * Math.min(1, age * 2.5), c + 230);
        }
        // two light towers come down toward the field
        for (const k of [1, 2]) {
          const u = clamp((t - 0.2 - 0.1 * k) / 0.95);
          stadium.fallTower(k, 1.5 * Math.pow(u, 2.0));
        }
      }
    }

    // ================= stop 7: 100,000,000 mph, a fireball: a spark at his hand rides the pitch and swells; the snap; it engulfs the stadium =================
    if (i === 6) {
      const t = v - st.rel, tq = v - st.hit;
      const R = fireR(v), fc = fireC(v, hp), cy = fc.y;
      if (R > 0) {
        fireOrb.mesh.visible = true;
        fireOrb.mat.uniforms.uC.value.set(0, cy, fc.z); fireOrb.mat.uniforms.uR.value = R; fireOrb.mat.uniforms.uT.value = v; fireOrb.mat.uniforms.uK.value = fireK(v);
        const inside = smooth(2.4, 4.2, R);
        fireOrb.mat.uniforms.uA.value = 0.95 - 0.82 * inside + 0.12 * smooth(30, 60, R) * (1 - smooth(60, 120, R));
        FXU.uFire.value.set(0, cy, fc.z, R);
        FXU.uChar.value = smooth(0.9, 2.1, tq);
        glows.add(0, cy, fc.z, R * 0.5 + 1.5, 2.4, 0.9, 0.2);
        acc.haze = 0.16 * smooth(4, 40, R) * (1 - 0.35 * smooth(0.4, 1.2, tq));
        acc.blind = 0.35 * smooth(3.5, 6, R) * (1 - smooth(6, 26, R));
        // dark billows of smoke in the fireball's hot air, lit from inside, so it has depth and structure
        if (tq > 0.25) for (let c = 0; c < 34; c++) {
          const age = (v * 0.12 + hash(c, 301)) % 1;
          smoke.puff(-26 + 52 * hash(c, 302) + 4 * Math.sin(v + c), 2 + 26 * hash(c, 303) + age * 5, -14 - 80 * hash(c, 304), 8 + 9 * hash(c, 305), 0.3 * smooth(0.25, 0.7, tq), 0.04, 0.35 * fireK(v), c + 400);
        }
        acc.shake = 0.3 + 0.8 * smooth(-0.1, 0.8, tq) * (1 - 0.5 * smooth(1.1, 2.1, tq));
        acc.bloom = 0.32 + 0.1 * smooth(0, 0.5, t);
        // the ring of fire running ahead of it along the ground, the shock
        ringB.set([0, fc.z], [0, fc.z], R * 1.12, 2 + R * 0.06, 0.7 * (1 - smooth(0.7, 1.6, tq)) * smooth(0.1, 0.4, t));
        ringB.mat.uniforms.uCol.value.setRGB(1.6, 0.7, 0.2);
        // flames and sparks along the lane where it has been
        if (tq < 0.9) for (let k = 0; k < 8; k++) { const zk = lerp(MOUND_Z, fc.z, (k + 1) / 9); fire.add((hash(k, 505) - 0.5) * 1.6, 0, zk, 1.0, 1.4 + hash(k, 506), 0.6 * smooth(0.1, 0.4, t), k + 510); }
      }
      if (tq > 0.2) for (let c = 0; c < 44; c++) {
        const sj = SEATS[Math.floor(hash(c, 401) * SEATS.length)];
        const age = tq - (0.3 + sj.r / 90 * 0.45 + hash(c, 402) * 0.35);
        if (age < 0) continue;
        fire.add(sj.x, sj.y, sj.z, 3 + 4 * hash(c, 403), 5 + 8 * hash(c, 404), Math.min(1, age * 1.5) * (0.35 + 0.65 * fireK(v)), c + 410);
      }
      lampK = 1 - 0.7 * smooth(0.3, 1.2, tq);
    }

    // ================= stop 8: 99% of light: a white-blue dome grows at the mound (slow lead-in), the snap sweeps the whole picture, the stadium breaks =================
    if (i === 7) {
      const t = v - st.rel, tq = v - st.hit, R = flashR(v);
      FXU.uFlashW.value = flashWash(v);                                    // 0 in the lead-in; across the two snap frames it sweeps far to near
      if (tq < -1e-4) {
        // a point of blue-white light at his hand, then a hard-edged dome that eats him
        glows.add(MOUND[0], MOUND[1], MOUND[2], 0.5 + 1.5 * smooth(0, 1.2, t), 2.5, 3, 6 + 2 * smooth(0, 1.5, t));
        if (R > 0) {
          flashOrb.mesh.visible = R > 0.9;
          flashOrb.mat.uniforms.uC.value.set(0, MOUND[1], MOUND_Z); flashOrb.mat.uniforms.uR.value = R; flashOrb.mat.uniforms.uT.value = v; flashOrb.mat.uniforms.uK.value = 1;
          flashOrb.mat.uniforms.uA.value = 0.7 * (1 - smooth(3, 6, R));
          FXU.uFlash.value.set(0, MOUND[1], MOUND_Z, R); FXU.uFlashI.value = 0.3 + 0.25 * smooth(0, 1.2, t);
        }
        acc.shake = 0.1 + 0.3 * smooth(0.5, 1.5, t);
        acc.bloom = 0.1 + 0.08 * smooth(0, 1.5, t);
      } else {
        // after the snap: everything is inside the white-blue light, and the stadium breaks (the same collapse as pitch 6, 2.6x faster)
        const te = tq * K8;
        FXU.uCollapse.value.set(te, 1);
        smoke.mat.uniforms.uLight.value.set(0.9, 1.15, 1.7);
        acc.shake = 0.35 + 0.8 * Math.exp(-tq / 0.45);
        acc.bloom = 0.12;
        acc.blind = 0.4 * Math.exp(-tq / 0.05);
        acc.ab = 1.0 * Math.exp(-tq / 0.2);
        // chunks of concrete and seats thrown out as the stands slump
        for (let c = 0; c < 320; c++) {
          const sj = SEATS[Math.floor(hash(c, 191) * SEATS.length)];
          const age = tq - (tOfR6(sj.r - 2) / K8 + hash(c, 192) * 0.05);
          if (age < 0 || age > 1.2) continue;
          const ox = Math.sin(sj.th), oz = -Math.cos(sj.th), sp = (4 + 10 * hash(c, 193)) * 1.5;
          const px = sj.x + ox * sp * age * 0.6 + (hash(c, 194) - 0.5) * 6 * age, py = sj.y + 1 + (8 + 16 * hash(c, 195)) * age - 7 * age * age, pz = sj.z + oz * sp * age * 0.6 + (hash(c, 196) - 0.5) * 6 * age;
          const col = hash(c, 197) < 0.5 ? [0.5, 0.8, 2.0] : [1.2, 1.5, 2.2];
          parts.add(px, py, pz, 1.1 + 2.6 * hash(c, 198), 0, 0, 0, 4, col[0], col[1], col[2], 1 - age / 1.3, hash(c, 199));
        }
        // dust columns where the stands have come down
        for (let c = 0; c < 50; c++) {
          const sj = SEATS[Math.floor(hash(c, 201) * SEATS.length)];
          const age = tq - tOfR6(sj.r - 2) / K8;
          if (age < 0) continue;
          smoke.puff(sj.x, sj.y + 3 + age * 9, sj.z, 5 + age * 4 + 3 * hash(c, 202), 0.2 * Math.min(1, age * 3) * (1 - 0.5 * smooth(0.5, 1.0, age)), 0.45, 0.0, c + 220);
        }
        // every light tower comes down toward the field
        for (let k = 0; k < stadium.towers.length; k++) {
          const u = clamp((tq * 1.8 - 0.05 - 0.08 * k) / 0.9);
          stadium.fallTower(k, 1.5 * u * u);
        }
      }
      // the ring of light running out across the field and into the stands
      ringB.set([0, MOUND_Z], [0, MOUND_Z], R, 1.4 + R * 0.06, 0.9 * smooth(0.3, 1.0, t) * (1 - smooth(0.1, 0.8, tq)));
      ringB.mat.uniforms.uCol.value.setRGB(2.4, 2.8, 4.2);
      lampK = 1 + 0.25 * smooth(0, 1.5, t) - 0.5 * smooth(0, 0.3, tq);
    }

    // embers in the air from the first fire on
    const emb = i === 2 ? smooth(S.p10k.hit, S.p10k.hit + 1, v) * 0.5 : i === 3 ? smooth(S.p100k.tl - 0.3, S.p100k.hit + 0.4, v) * 0.7 : i === 4 ? smooth(S.p1m.hit, S.p1m.hit + 1, v) : i === 5 ? smooth(S.p10m.hit, S.p10m.hit + 0.6, v) : i === 6 ? smooth(S.p100m.rel + 0.3, S.p100m.rel + 0.9, v) : 0;
    if (emb > 0.02) {
      for (let c = 0; c < (i === 2 ? 220 : 110); c++) {
        if (hash(c, 200) > emb) continue;
        const age = (v * 0.35 + hash(c, 201) * 7) % 3.5;
        const x = (hash(c, 202) - 0.5) * 14 + 0.5, y = 1 + 7 * hash(c, 203) + age * 1.2, z = 1.0 - 6 - 30 * hash(c, 204);
        parts.add(x + Math.sin(age * 2 + c) * 0.6, y, z, 0.05 + 0.1 * hash(c, 205), 0, 0, 0, 3, 3.2, 1.3, 0.3, 0.9 * (1 - age / 3.5));
      }
    }

    if (i >= 1 && i <= 5 && v - st.hit > -1e-4 && v - st.hit < 0.008) acc.blind *= (i >= 4 ? 0.25 : 0.45);      // (the hit frame: streak + kick; the white builds on the next frames)
    // ---- the speed streak: a ribbon behind the pitch, longer and brighter every pitch; across the snap it is one long line to the plate
    {
      const sk = STREAK[i];
      if (sk.len > 0 && v > st.rel + 1e-4 && v < st.hit + 0.07) {
        const f1 = laneF(st, v), fprev = laneF(st, v - 1 / 60);
        const f0 = Math.max(0, Math.min(f1 - sk.len / LL, fprev));
        const fade = v < st.hit ? 1 : Math.exp(-(v - st.hit) / 0.03);
        at(f1 * 0.982, sP1); at(f0 * 0.982, sP0);
        streak.set(sP0, sP1, 0.012, sk.w * (1 + 0.5 * f1), sk.col, sk.amp * 1.8 * fade * (1 + 0.4 * smooth(0.3, 1, f1)));
      }
    }
    // ---- the hard kick on the hit frame: pitch, yaw, roll and a zoom punch, biggest on the hit frame itself and gone in ~8 frames
    {
      const t = v - st.hit, m = STREAK[i].kick;
      if (t > -1e-4 && t < 0.6) {
        const e = Math.exp(-t / 0.075);
        acc.kick.p = m * e * Math.cos(t * 42); acc.kick.y = 0.6 * m * e * Math.cos(t * 35 + 1.0); acc.kick.r = 0.9 * m * e * Math.cos(t * 38 + 2.0);
        acc.kick.f = (0.02 + 0.012 * i) * Math.exp(-t / 0.06);
      }
    }

    // ---- the suite glass: bursts when the shock reaches it, then falls as bright flakes
    const gtimes = gt[i];
    for (let k = 0; k < GLASS.length; k++) {
      const tb = gtimes ? gtimes[k] : null;
      const b = tb === null ? 0 : (v - tb) / 0.3;
      stadium.glass.set(k, b);
      if (tb !== null && v > tb) {
        const age = v - tb, w = GLASS[k];
        if (age < 0.12) glows.add(w.x, w.y, w.z, 7, 6 * (1 - age / 0.12), 6 * (1 - age / 0.12), 6 * (1 - age / 0.12));
        if (age < 1.6) {
          const ox = Math.sin(w.th), oz = -Math.cos(w.th);
          for (let c = 0; c < 5; c++) {
            const sp = 3 + 6 * hash(k * 7 + c, 301), px = w.x + ox * sp * age + (hash(k * 7 + c, 302) - 0.5) * w.w, py = w.y + (hash(k * 7 + c, 303) - 0.3) * 1.5 - 4.9 * age * age * 1.5, pz = w.z + oz * sp * age;
            parts.add(px, py, pz, 0.4 + 0.5 * hash(k * 7 + c, 304), 0, 0, 0, 5, 1.2, 1.5, 1.8, 0.9 * (1 - age / 1.7), hash(k * 7 + c, 305));
          }
        }
      }
    }
    stadium.glass.commit();

    parts.end(); smoke.end(); fire.end();
    smoke.mat.uniforms.uTime.value = v; fire.mat.uniforms.uTime.value = v; parts.mat.uniforms.uT.value = v;
    stadium.tick(glows0, lampK);
    return acc;
  }
  return { frame, ball, cone, tube, fireOrb, flashOrb, acc };
}
