// Everything the pitches do to the picture, drawn from the shared clocks in events.js:
//   the ball (and its vapour cone / comet tail), the splinters of the bat, the glowing strip of turf, the plasma line, the
//   shock wall, flying seats, the suite glass bursting, the fireball and the flash front, embers and smoke.
import * as THREE from 'three';
import { FXU } from './fxfield.js';
import { STOPS, S, EV, BALL, stopAt, ballS } from './timeline.js';
import { blastR, fireR, fireK, flashR, flashI, laneBurn, ballPos, s1BallPos, MOUND } from './events.js';
import { smooth, clamp, lerp } from './util.js';
import { GLASS, SEATS, MOUND_Z, fenceR, standH, P } from './layout.js';

const hash = (i, salt = 0) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };
const imp = (v, t, a, d) => (v < t ? 0 : a * Math.exp(-(v - t) / d));
const BALL_VIS = 2.0;                      // the ball is drawn twice life size (it has to read on a phone)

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

export function makeFX(scene, { parts, smoke, fire, glows, stadium, you }) {
  // ---- the ball
  const ballMat = new THREE.MeshStandardMaterial({ map: ballTexture(), roughness: 0.6, emissive: 0x222222 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.037 * BALL_VIS, 16, 12), ballMat);
  ball.visible = false; scene.add(ball);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.0, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  cone.visible = false; scene.add(cone);
  // the plasma line (stop 4): a glowing tube from the hand to the plate
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), new THREE.ShaderMaterial({
    uniforms: { uAmp: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uAmp; varying vec3 vN; varying vec3 vV; void main() { float f = abs(dot(normalize(vN), normalize(vV))); vec3 c = mix(vec3(0.5, 0.25, 1.6), vec3(5.0, 5.0, 6.0), pow(f, 1.4)); gl_FragColor = vec4(c * uAmp * (0.3 + 0.7 * f), 1.0); }`,
  }));
  tube.visible = false; scene.add(tube);
  const fireOrb = makeOrb(scene, 0), flashOrb = makeOrb(scene, 1);
  const ringA = makeRing(scene), ringB = makeRing(scene);
  const bp = { x: 0, y: 0, z: 0 }, dirv = new THREE.Vector3(), Yv = new THREE.Vector3(0, 1, 0), qv = new THREE.Quaternion();
  const A = new THREE.Vector3(BALL.x0, BALL.y0, BALL.z0), B = new THREE.Vector3(BALL.x1, BALL.y1, BALL.z1);
  const lane = B.clone().sub(A).normalize();

  const acc = { shake: 0, blind: 0, haze: 0, ab: 0, bloom: 0.32, kick: { p: 0, y: 0 } };

  // time (after the hit) the blast wall reaches radius R
  const nf = (x, y, z) => smooth(14, 48, Math.hypot(x - 0.62, y - 1.6, z - 2.25));      // things right at the lens fade out (no brown fog on the camera)
  const tOfR = (R) => -2.1 * Math.log(Math.max(1e-4, 1 - (R - 0.5) / 175));

  function glassTimes(i) {
    // when each suite window bursts at this stop (null: not at all)
    return GLASS.map((w, k) => {
      const j = hash(k, 3) * 0.18;
      if (i === 2) { const dz = w.z < -17 ? w.z + 17 : 0; const d = Math.hypot(w.x, dz); return S.p10k.hit + 0.25 + Math.max(0, d - 92) / 22 + j; }
      if (i === 3) return S.p1m.hit + tOfR(Math.hypot(w.x, w.z) - 4) + j;
      return null;
    });
  }
  const gt = [null, null, glassTimes(2), glassTimes(3), null, null];

  function frame(v) {
    const i = stopAt(v), st = STOPS[i];
    const tr = v - st.rel;
    acc.shake = 0; acc.blind = 0; acc.haze = 0; acc.ab = 0; acc.bloom = 0.32; acc.kick.p = 0; acc.kick.y = 0;
    parts.begin(); smoke.begin(); fire.begin();
    // reset the shared fields (each stop turns on only its own)
    FXU.uBlast.value.set(0, 0, 0, 10); FXU.uFire.value.w = 0; FXU.uFlash.value.w = 0; FXU.uFlashI.value = 0; FXU.uChar.value = 0;
    stadium.ground.mat.uniforms.uLine.value = 0;
    ball.visible = false; cone.visible = false; tube.visible = false; fireOrb.mesh.visible = false; flashOrb.mesh.visible = false;
    ringA.set([0, 0], [0, 0], 0, 1, 0); ringB.set([0, 0], [0, 0], 0, 1, 0);
    let lampK = 1;
    const sw = you.out;     // the batter's bat points (contact, barrel...)

    // ================= stop 1: 100 mph, a hit =================
    if (i === 0) {
      let u;
      if (v < st.hit) { u = ballPos(st, v, bp); }
      else { s1BallPos(v, bp); }
      ball.visible = v < EV.s1Land + 0.05; ball.position.set(bp.x, bp.y, bp.z);
      ball.rotation.set(v * 18, v * 9, 0);
      if (v < st.hit) { glows.add(bp.x, bp.y, bp.z, 0.3, 1.2, 1.2, 1.3); for (let k = 1; k < 9; k++) { const f = 1 - k / 9; glows.add(bp.x - lane.x * k * 0.3, bp.y - lane.y * k * 0.3, bp.z - lane.z * k * 0.3, 0.3 * f + 0.1, 1.5 * f * f, 1.5 * f * f, 1.6 * f * f); } }
      else { for (let k = 1; k < 12; k++) { s1BallPos(v - k * 0.04, bp); const dd = Math.hypot(bp.x - 0.62, bp.y - 1.6, bp.z - 2.25); glows.add(bp.x, bp.y, bp.z, (0.3 + 0.014 * dd) * (1 - k / 12), 3 * (1 - k / 12), 3 * (1 - k / 12), 3.2 * (1 - k / 12)); } s1BallPos(v, bp); const d0 = Math.hypot(bp.x - 0.62, bp.y - 1.6, bp.z - 2.25); glows.add(bp.x, bp.y, bp.z, 0.5 + 0.03 * d0, 4, 4, 4.4); }
      const ct = v - st.hit;
      if (ct > -0.02 && ct < 0.35) {                                           // contact: a flash, wood dust, the crack
        const k = Math.exp(-Math.max(ct, 0) / 0.07);
        glows.add(sw.contact.x, sw.contact.y, sw.contact.z, 0.3 * k + 0.05, 4 * k, 4 * k, 3.6 * k);
        for (let c = 0; c < 14; c++) { const a = hash(c, 1) * 6.28, sp = 1.2 + hash(c, 2) * 2.5; parts.add(sw.contact.x + Math.cos(a) * sp * ct * 0.4, sw.contact.y + Math.sin(a) * sp * ct * 0.4, sw.contact.z - 0.2 * ct, 0.05, 0, 0, 0, 3, 3, 2.6, 1.8, 0.9 * (1 - ct / 0.35), c); }
      }
      acc.shake = imp(v, st.hit, 0.35, 0.12);
      acc.ab = imp(v, st.hit, 0.25, 0.08);
    }

    // ================= stop 2: 1,000 mph, the bat snaps =================
    if (i === 1) {
      const s = ballPos(st, v, bp);
      ball.visible = s < 1.25; ball.position.set(bp.x, bp.y, bp.z); ball.rotation.set(v * 30, v * 12, 0);
      if (s > 0 && s < 1.3) {
        // the vapour cone round the ball, a bright streak behind it, a halo
        dirv.copy(lane); cone.visible = true;
        cone.position.set(bp.x - lane.x * 1.0, bp.y - lane.y * 1.0, bp.z - lane.z * 1.0);
        cone.quaternion.setFromUnitVectors(Yv, dirv);
        cone.scale.set(1, 1, 1);
        glows.add(bp.x, bp.y, bp.z, 0.9, 2.2, 2.4, 2.8);
        for (let k = 1; k < 16; k++) { const f = 1 - k / 16; glows.add(bp.x - lane.x * k * 0.35, bp.y - lane.y * k * 0.35, bp.z - lane.z * k * 0.35, 0.35 * f + 0.1, 1.6 * f * f, 1.8 * f * f, 2.2 * f * f); }
      }
      const t = v - S.p1k.hit;
      if (t > -0.03) {
        const k = imp(v, S.p1k.hit, 1, 0.09);
        glows.add(sw.contact.x, sw.contact.y, sw.contact.z, 0.35 * k + 0.05, 5 * k, 4.6 * k, 4 * k);
        acc.blind = Math.max(acc.blind, 0.3 * Math.exp(-Math.max(t, 0) / 0.04) * smooth(-0.03, 0.0, t));
        acc.shake = imp(v, S.p1k.hit, 1.25, 0.34) + 0.22 * smooth(0, 0.3, t) * (1 - smooth(1.5, 3.0, t));
        acc.ab = imp(v, S.p1k.hit, 0.9, 0.2);
        acc.kick.p = imp(v, S.p1k.hit, 2.4, 0.2) * Math.sin(t * 40); acc.kick.y = imp(v, S.p1k.hit, 1.2, 0.2) * Math.cos(t * 33);
        // the sonic ring over the dirt, the chalk and dust jumping off it
        const R = 30 * (1 - Math.exp(-Math.max(t, 0) / 0.5));
        ringA.set([0.0, 0.0], [0.0, 0.0], R, 1.6 + R * 0.07, 1.6 * Math.exp(-Math.max(t, 0) / 1.4));
        for (let c = 0; c < 22; c++) { const a = (-70 + 140 * (c + hash(c, 5)) / 22) * Math.PI / 180; const rr = R * 0.9; smoke.puff(Math.sin(a) * rr, 0.6 + 0.9 * Math.min(t, 1.5) + hash(c, 6), -Math.cos(a) * rr, 0.9 + R * 0.1, 0.3 * Math.exp(-Math.max(t, 0) / 1.6), 0.7, 0, c); }
        for (let c = 0; c < 8; c++) smoke.puff(-1.5 + 3.4 * hash(c, 7), 0.5 + 0.7 * t + 0.6 * hash(c, 8), -2.5 + 1.0 * hash(c, 9) * 4 - 1.5, 0.7 + 0.8 * Math.min(t, 1.5), 0.5 * Math.exp(-Math.max(t - 0.2, 0) / 1.5), 0.75, 0, c + 30);
        // splinters of the barrel, thrown toward the lens
        for (let c = 0; c < 46; c++) {
          const sp = 2 + hash(c, 1) * 7, ang = hash(c, 2) * 6.28, up = hash(c, 3) * 4 - 1;
          const px = sw.contact.x + (Math.cos(ang) * 1.5 - 1.0) * sp * Math.max(t, 0) * 0.45, py = sw.contact.y + up * Math.max(t, 0) - 4.9 * t * t * 0.7, pz = sw.contact.z + (3 + sp * hash(c, 4)) * Math.max(t, 0);
          if (t > 0 && py > 0.05) parts.add(px, py, pz, 0.025 + 0.05 * hash(c, 7), 0, 0, 0, 4, 0.8, 0.62, 0.4, 0.95, hash(c, 8));
        }
      }
      // a few dust puffs hanging around the plate for the rest of the stop
    }

    // ================= stop 3: 10,000 mph, a meteor =================
    if (i === 2) {
      const s = ballPos(st, v, bp);
      const pass = S.p10k.hit;
      if (s > 0 && s < 1.25) {
        ball.visible = true; ball.position.set(bp.x, bp.y, bp.z); ballMat.emissive.setRGB(3, 1.6, 0.6); ballMat.emissiveIntensity = 1;
        glows.add(bp.x, bp.y, bp.z, 2.0, 14, 8, 3);
        glows.add(bp.x, bp.y, bp.z, 0.8, 20, 18, 14);
        // the comet tail: white at the ball to red at the hand, a fiery sheath
        const back = Math.min(s * 17, 17);
        for (let k = 1; k < 44; k++) {
          const d = k * back / 44, f = 1 - k / 44;
          glows.add(bp.x - lane.x * d, bp.y - lane.y * d, bp.z - lane.z * d, 1.1 * f + 0.25, 7 * f * f + 0.3, 2.6 * f * f * f, 0.5 * f * f * f * f);
        }
        // glowing flakes shed along the lane, falling
        for (let c = 0; c < 36; c++) {
          const d = hash(c, 1) * back, age = (s * 17 - d) / 17 * (st.hit - st.rel);
          if (age < 0) continue;
          const px = bp.x - lane.x * d + (hash(c, 2) - 0.5) * 0.5, py = bp.y - lane.y * d - 4.9 * age * age * 3 - age * 0.6, pz = bp.z - lane.z * d + (hash(c, 3) - 0.5) * 0.5;
          if (py > 0.04) parts.add(px, py, pz, 0.09, 0, 0, 0, 3, 5, 2.0, 0.5, Math.max(0, 1 - age * 2.2), c);
        }
      } else ballMat.emissive.setRGB(0.13, 0.13, 0.13);
      stadium.ground.mat.uniforms.uLine.value = laneBurn(v);
      // flames and black smoke along the strip as the ball passes
      for (let k = 0; k < 10; k++) {
        const zk = -16.4 + k * 1.1, tk = st.rel + (zk + 17) / 17 * (pass - st.rel) + 0.05, age = v - tk;
        if (age < 0) continue;
        const gr = smooth(0, 0.35, age), nearK = 1 + 0.8 * (zk + 17) / 17;
        for (let c = 0; c < 2; c++) {
          const x = (hash(k * 2 + c, 9) - 0.5) * 1.1;
          fire.add(x, 0, zk + (hash(k, c + 4) - 0.5) * 0.6, (0.55 + 0.5 * hash(k, c)) * nearK, (1.0 + 0.8 * hash(c, k + 11)) * nearK * (0.75 + 0.5 * gr), 0.9 * gr, hash(k, c + 20));
        }
        smoke.puff((hash(k, 31) - 0.5) * 1.4, 1.6 + age * 1.7, zk, 0.9 + age * 0.55, 0.55 * Math.min(1, age * 2), 0.0, 0.5, hash(k, 32));
        if (age < 1.2) glows.add(0, 1.0, zk, 1.6 * nearK, 1.5 * gr * (1 - age / 1.2), 0.5 * gr * (1 - age / 1.2), 0.1);
      }
      const t = v - pass;
      if (t > -0.03) {
        const k = imp(v, pass, 1, 0.11);
        acc.blind = 0.55 * Math.exp(-Math.max(t, 0) / 0.07) * smooth(-0.03, 0.0, t);
        acc.shake = imp(v, pass, 1.6, 0.5) + 0.42 * smooth(0.2, 0.8, t) * (1 - smooth(5, 6.5, t));
        acc.ab = imp(v, pass, 1.4, 0.3); acc.bloom = 0.32 + 0.3 * k;
        acc.kick.p = imp(v, pass, 2.0, 0.25) * Math.sin(t * 36);
        // the shock sweeps out sideways from the lane, over the dirt
        ringA.set([0, -17], [0, 0], 55 * (1 - Math.exp(-Math.max(t, 0) / 0.6)), 1.4 + 3.0 * Math.min(t, 1), 0.7 * Math.exp(-Math.max(t, 0) / 1.1), 0.0);
        ringA.mat.uniforms.uCol.value.setRGB(1.2, 0.6, 0.22);
        lampK = 1;
      }
      // smoky haze drifting over the field
      for (let c = 0; c < 14; c++) {
        const a0 = hash(c, 40), age = Math.max(0, t - 0.3);
        smoke.puff(-18 + 36 * a0, 2.5 + 5 * hash(c, 41) + age * 1.2, -12 - 70 * hash(c, 42), 7 + 5 * hash(c, 43) + age * 1.5, 0.16 * smooth(0.2, 1.6, t), 0.1, 0.05, c + 50);
      }
    } else { ballMat.emissive.setRGB(0.13, 0.13, 0.13); }

    // ================= stop 4: 1,000,000 mph, a blast at the plate =================
    if (i === 3) {
      const hit = S.p1m.hit, t = v - hit;
      // the plasma line, hand to plate, swelling into a column
      const tr4 = v - st.rel;
      if (tr4 > 0 && t < 1.3) {
        const grow = Math.min(1, tr4 / (hit - st.rel));
        const L = 17 * grow, mid = A.clone().addScaledVector(lane, L / 2);
        const rad = 0.1 + 2.4 * smooth(0, 1, grow) * grow + (t > 0 ? 8 * (1 - Math.exp(-t / 0.18)) : 0);
        tube.visible = true; tube.position.copy(mid); tube.scale.set(rad, Math.max(L, 0.01), rad);
        tube.quaternion.setFromUnitVectors(Yv, lane);
        tube.material.uniforms.uAmp.value = (t < 0 ? 1.4 : 1.4 * Math.exp(-t / 0.4));
        if (t < 0) glows.add(0, 1.2, -9, 12 * (0.2 + grow), 2.2, 0.9, 0.3);
      }
      if (t > -0.02) {
        acc.blind = Math.min(1, 1.15 * Math.exp(-Math.max(t, 0) / 0.2)) * smooth(-0.02, 0.0, t) + 0.0;
        acc.shake = imp(v, hit, 2.2, 0.55) + 0.9 * smooth(0, 0.6, t) * (1 - smooth(3.0, 6.0, t)) + 0.25;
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
            smoke.puff(x, y, z, rp * (0.8 + 0.5 * hash(k, L + 13)) * (L === 1 ? 1.15 : 1), [0.6, 0.45, 0.35][L] * Math.min(1, R / 12) * nf(x, y, z), [0.38, 0.22, 0.12][L], L === 0 ? 0.3 : 0.1, hash(k, L + 60));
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
          smoke.puff(sj.x, sj.y + 3 + age * 6, sj.z, 5 + age * 3.5 + 4 * hash(c, 102), 0.7 * Math.min(1, age * 1.5), 0.07, 0.15 * Math.exp(-age / 3), c + 120);
          if (c < 34) fire.add(sj.x, sj.y, sj.z, 3 + 4 * hash(c, 103), 5 + 7 * hash(c, 104), 0.9 * Math.min(1, age * 2) * (1 - 0.5 * smooth(5, 9, age)), c + 130);
        }
      }
      lampK = 1;
    }

    // ================= stop 5: 100,000,000 mph, a fireball =================
    if (i === 4) {
      const t = v - S.p100m.rel;
      const R = fireR(v), cy = Math.max(MOUND[1], R * 0.32);
      if (R > 0) {
        fireOrb.mesh.visible = true;
        fireOrb.mat.uniforms.uC.value.set(0, cy, MOUND_Z); fireOrb.mat.uniforms.uR.value = R; fireOrb.mat.uniforms.uT.value = v; fireOrb.mat.uniforms.uK.value = fireK(v);
        const inside = smooth(14, 22, R);
        fireOrb.mat.uniforms.uA.value = 0.95 - 0.8 * inside + 0.4 * smooth(30, 60, R) * (1 - smooth(120, 200, R));
        FXU.uFire.value.set(0, cy, MOUND_Z, R);
        FXU.uChar.value = smooth(4.0, 9.5, t);
        glows.add(0, cy, MOUND_Z, R * 0.5 + 3, 2.4, 0.9, 0.2);
        acc.haze = 0.32 * smooth(16, 70, R) * (1 - 0.35 * smooth(4, 9, t));
        acc.blind = 0.4 * smooth(14, 20, R) * (1 - smooth(20, 46, R));
        // dark billows of smoke in the fireball's hot air, lit from inside, so it has depth and structure
        if (t > 3.0) for (let c = 0; c < 34; c++) {
          const age = (v * 0.12 + hash(c, 301)) % 1;
          smoke.puff(-26 + 52 * hash(c, 302) + 4 * Math.sin(v + c), 2 + 26 * hash(c, 303) + age * 5, -14 - 80 * hash(c, 304), 8 + 9 * hash(c, 305), 0.34 * smooth(3.0, 4.5, t), 0.04, 0.35 * fireK(v), c + 400);
        }
        acc.shake = 0.5 + 0.7 * smooth(0, 2.0, t) * (1 - 0.5 * smooth(5, 9, t));
        acc.bloom = 0.32 + 0.1 * smooth(0, 1.5, t);
        // the ring of fire running ahead of it along the ground, the shock
        ringB.set([0, MOUND_Z], [0, MOUND_Z], R * 1.12, 2 + R * 0.06, 0.8 * (1 - smooth(2.5, 5, t)));
        ringB.mat.uniforms.uCol.value.setRGB(1.6, 0.7, 0.2);
      }
      if (t > 3.2) for (let c = 0; c < 44; c++) {
        const sj = SEATS[Math.floor(hash(c, 401) * SEATS.length)];
        const age = t - (3.6 + sj.r / 90 * 1.1 + hash(c, 402) * 0.8);
        if (age < 0) continue;
        fire.add(sj.x, sj.y, sj.z, 3 + 4 * hash(c, 403), 5 + 8 * hash(c, 404), Math.min(1, age * 1.5) * (0.35 + 0.65 * fireK(v)), c + 410);
      }
      // a spark at the hand before it swells
      if (t > -0.1 && t < 0.4) glows.add(MOUND[0], MOUND[1], MOUND[2], 1.2 + 6 * t, 12, 10, 8);
      lampK = 1 - 0.7 * smooth(3.0, 5.0, t);
    }

    // ================= stop 6: 99% of light, one flash =================
    if (i === 5) {
      const t = v - EV.s6Flash, R = flashR(v);
      // a point of blue-white light at the mound that cannot be looked at
      if (v > S.c99.rel + 0.1 && R < 18) glows.add(MOUND[0], MOUND[1], MOUND[2], 0.5 + 2.5 * smooth(0, 3, t), 5, 6, 12 + 6 * smooth(0, 3, t));
      if (R > 0) {
        flashOrb.mesh.visible = R > 1;
        flashOrb.mat.uniforms.uC.value.set(0, MOUND[1], MOUND_Z); flashOrb.mat.uniforms.uR.value = R; flashOrb.mat.uniforms.uT.value = v; flashOrb.mat.uniforms.uK.value = 1;
        flashOrb.mat.uniforms.uA.value = 1 - 0.6 * smooth(14, 22, R);
        FXU.uFlash.value.set(0, MOUND[1], MOUND_Z, R); FXU.uFlashI.value = flashI(v);
        acc.blind = 0.1 * smooth(40.8, 44.3, v) * smooth(14, 24, R);
        acc.shake = 0.18 + 0.6 * smooth(2.0, 5.4, t);
        acc.bloom = 0.32 + 0.12 * smooth(1, 5, t);
        ringB.set([0, MOUND_Z], [0, MOUND_Z], R * 1.0, 2 + R * 0.05, 0.9 * smooth(1.0, 2.5, t) * (1 - smooth(5.5, 7.5, t)));
        ringB.mat.uniforms.uCol.value.setRGB(2.4, 2.8, 4.2);
      }
      lampK = 1 + 1.5 * smooth(0, 3, t);
    }

    // embers in the air from the first fire on
    const emb = i === 2 ? smooth(S.p10k.hit, S.p10k.hit + 1, v) * 0.5 : i === 3 ? smooth(S.p1m.hit, S.p1m.hit + 1, v) : i === 4 ? smooth(S.p100m.rel + 0.5, S.p100m.rel + 1.5, v) : 0;
    if (emb > 0.02) {
      for (let c = 0; c < 110; c++) {
        if (hash(c, 200) > emb) continue;
        const age = (v * 0.35 + hash(c, 201) * 7) % 3.5;
        const x = (hash(c, 202) - 0.5) * 14 + 0.5, y = 1 + 7 * hash(c, 203) + age * 1.2, z = 1.0 - 6 - 30 * hash(c, 204);
        parts.add(x + Math.sin(age * 2 + c) * 0.6, y, z, 0.05 + 0.1 * hash(c, 205), 0, 0, 0, 3, 3.2, 1.3, 0.3, 0.9 * (1 - age / 3.5));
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
    stadium.tick(glows, lampK);
    return acc;
  }
  return { frame, ball, cone, tube, fireOrb, flashOrb, acc };
}
