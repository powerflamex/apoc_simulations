// The end at the tower (rework, Dec 9): the cars in the right lanes and the blue coach reach the tower before you and burst
// against its base (vehicles.js stops them there). Here: the lobby's front columns (one breaks when the coach hits it, and
// the floor slab above it sags), and what every hit throws back toward you, wreckage and dust. A car hitting a wall at
// ~1,000 mph sprays its pieces back the way it came, so seen from you they fly out of the tower's face at a few hundred m/s,
// slow in the air, and then ride on with the face (the air there has piled up against the tower and stopped with it).
// The crowd ahead goes into that cloud (people.js hides them inside it). Everything here is drawn in pass 2 (with you), so
// the dust covers the people behind it.
import * as THREE from 'three';
import { CARS, COACH, COACH_HIT, TOWER } from './layout.js';
import { S, D_TOWER, vOf } from './timeline.js';
import { rng, smooth, clamp } from './util.js';

export function makeEnd(scene, ctx) {
  const group = new THREE.Group();
  scene.add(group);
  const face = (s) => S(s) - D_TOWER;                     // the tower's face in your frame (z)
  // ---- the impacts: [story s, x] ----
  const IMP = [...CARS.filter((c) => c.tower && c.hitS < 5).map((c) => ({ s: c.hitS, x: c.x, big: 0.7 })), { s: COACH_HIT, x: COACH.x, big: 1.6 }];
  // ---- the lobby's front columns and the slab over the broken one ----
  const colXs = [-26.25, -18.75, -11.25, -3.75, 3.75, 11.25, 18.75, 26.25];
  const BROKE = 11.25;
  const stone = ctx.plainMat(0x5a5856, 0.8), red = ctx.plainMat(0xb01a0e, 0.55);
  const colGeo = new THREE.BoxGeometry(1.3, TOWER.lobby, 1.3).translate(0, TOWER.lobby / 2, 0);
  const cols = colXs.map((x) => { const m = new THREE.Mesh(colGeo, x === BROKE ? stone : stone); m.castShadow = true; m.receiveShadow = true; group.add(m); return { m, x }; });
  const colTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, TOWER.lobby * 0.55, 1.3).translate(0, -TOWER.lobby * 0.275, 0), stone);
  colTop.castShadow = true; group.add(colTop);
  const slabGeo = new THREE.BoxGeometry(7.5, 1.4, 4).translate(3.75, 0, -1.6);
  const slabs = [0, 1].map((k) => { const m = new THREE.Mesh(slabGeo, red); m.castShadow = true; group.add(m); return m; });
  // ---- wreckage and dust ----
  const R = rng(4545);
  const BITS = [], PUFFS = [];
  for (const im of IMP) {
    const nb = Math.round(14 * im.big), np = Math.round(26 * im.big);
    for (let k = 0; k < nb; k++) BITS.push({ s0: im.s, x: im.x + (R() - 0.5) * 3, y: 0.3 + R() * 2.5, v0: 120 + R() * 260, L: 25 + R() * 60, vx: (R() - 0.5) * 30, vy: 4 + R() * 16, sz: 0.2 + R() * 0.9 * im.big, rx: R(), ry: R(), dark: R() < 0.7 });
    for (let k = 0; k < np; k++) PUFFS.push({ s0: im.s + R() * 0.05, x: im.x + (R() - 0.5) * 4, y: 0.5 + R() * 4, v0: 60 + R() * 320, L: 18 + R() * 50, vx: (R() - 0.5) * 50, vy: 2 + R() * 14, size: (3 + R() * 4) * Math.sqrt(im.big), grow: 10 + R() * 14, seed: R() });
  }
  // a wall of dust along the base from the first hit on (everything hitting the face, the slab coming down)
  const s1 = Math.min(...IMP.map((i) => i.s));
  for (let k = 0; k < 120; k++) PUFFS.push({ s0: s1 + R() * (5 - s1), x: (R() - 0.5) * 70, y: 0.5 + R() * 9, v0: 20 + R() * 120, L: 10 + R() * 40, vx: (R() - 0.5) * 20, vy: 1 + R() * 6, size: 5 + R() * 6, grow: 10 + R() * 10, seed: R() });
  const bitM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat(0xffffff, 0.7), BITS.length);
  BITS.forEach((b, k) => bitM.setColorAt(k, new THREE.Color(b.dark ? 0x1e1f22 : [0xb02020, 0xd8d8d4, 0x1f5fc0, 0x8a9096][k % 4])));
  bitM.castShadow = true; bitM.frustumCulled = false; group.add(bitM);
  const pGeo = new THREE.PlaneGeometry(1, 1);
  const pP = new Float32Array(PUFFS.length * 4), pA = new Float32Array(PUFFS.length * 2);
  pGeo.setAttribute('aP', new THREE.InstancedBufferAttribute(pP, 4));
  pGeo.setAttribute('aA', new THREE.InstancedBufferAttribute(pA, 2));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uSun: { value: new THREE.Vector3(-0.2, 0.52, 0.83).normalize() } },
    vertexShader: /* glsl */ `attribute vec4 aP; attribute vec2 aA; varying vec2 vUv; varying vec2 vA;
      void main() { vUv = uv; vA = aA; vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec2 vA;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main() {
        vec2 d = vUv - 0.5; float r = length(d) * 2.0;
        float lump = 0.65 + 0.35 * n(vUv * 4.0 + vA.y * 17.0);
        float a = (1.0 - smoothstep(0.25 * lump, 1.0 * lump, r)) * vA.x;
        if (a < 0.004) discard;
        // lit from behind you (the Sun) on the top, darker underneath
        float lit = 0.75 + 0.35 * (0.5 - d.y) * 0.0 + 0.3 * (d.y + 0.5);
        gl_FragColor = vec4(vec3(0.6, 0.55, 0.48) * lit * (0.85 + 0.2 * vA.y), a);
      }`,
  });
  const puffM = new THREE.InstancedMesh(pGeo, pMat, PUFFS.length);
  puffM.frustumCulled = false; puffM.renderOrder = 3; group.add(puffM);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const out = (b, t) => b.L * Math.log(1 + b.v0 * t / b.L);      // how far it has come out of the face (m)
  return {
    objects: [group],
    frame(v, s) {
      const zf = face(s);
      const vis = zf > -900;
      group.visible = vis;
      if (!vis) return;
      // columns (the broken one: its foot is knocked in at the coach's hit, its top half drops with the slab)
      const tb = Math.max(0, s - COACH_HIT);
      for (const c of cols) {
        c.m.position.set(c.x, 0, zf - 0.4);
        if (c.x === BROKE) { c.m.scale.set(1, 1 - 0.55 * smooth(0, 0.01, tb), 1); c.m.rotation.set(-0.5 * smooth(0, 0.03, tb), 0, 0.2 * smooth(0, 0.03, tb)); c.m.position.z -= 1.5 * smooth(0, 0.03, tb); }
      }
      colTop.position.set(BROKE, TOWER.lobby - 0.6 * smooth(0, 0.04, tb) - 2.2 * smooth(0.01, 0.12, tb), zf - 0.4);
      colTop.rotation.set(0.25 * smooth(0, 0.1, tb), 0, -0.15 * smooth(0, 0.1, tb));
      colTop.visible = tb > 0;
      // the slab over it sags: two halves hinged at the next columns, dropping in the middle
      const sag = 0.3 * smooth(0.005, 0.12, tb);
      slabs[0].position.set(BROKE - 7.5, TOWER.lobby + 0.7, zf + 1.6); slabs[0].rotation.set(0, 0, -sag);
      slabs[1].position.set(BROKE + 7.5, TOWER.lobby + 0.7, zf + 1.6); slabs[1].rotation.set(0, Math.PI, -sag);
      // wreckage
      BITS.forEach((b, k) => {
        const t = s - b.s0;
        const y = b.y + b.vy * t - 4.9 * t * t;
        if (t <= 0 || y < 0.05) { bitM.setMatrixAt(k, m4.makeScale(0, 0, 0)); return; }
        q.setFromEuler(e.set(b.rx * 30 * t, b.ry * 30 * t, 0));
        m4.compose(p.set(b.x + b.vx * t, y, zf + out(b, t)), q, sc.set(b.sz * 1.5, b.sz, b.sz * 0.8));
        bitM.setMatrixAt(k, m4);
      });
      bitM.instanceMatrix.needsUpdate = true;
      // dust
      PUFFS.forEach((b, k) => {
        const t = s - b.s0;
        if (t <= 0) { pP.set([0, -50, 0, 0], k * 4); pA.set([0, 0], k * 2); return; }
        const grow = 1 - Math.exp(-t / 0.08);
        pP.set([b.x + b.vx * t * (1 - grow * 0.5), b.y + b.vy * Math.min(t, 0.3), zf + out(b, t), b.size + b.grow * grow], k * 4);
        pA.set([0.55 * smooth(0, 0.015, t), b.seed], k * 2);
      });
      pGeo.attributes.aP.needsUpdate = true; pGeo.attributes.aA.needsUpdate = true;
      void vOf; void clamp;
    },
  };
}
