// The things near you on the lower quay and the steps, and what happens to them:
//   lamps (double globes) along the railing and up on the promenade: they whip in the quakes (0:04.3, 0:17); one comes down
//     across the lower quay at 0:17.3; their light dies with the power (city.js powerOff)
//   the glass cafe pavilion on the right: its front bursts at 0:04.3 (events.js throws the glass); at 0:17 it folds (the roof
//     drops at the back, the frame racks over toward the harbour)
//   the fountain on the left: its jets die with the power; at 0:19.4 its basin's water tips toward the bay and spills over
//   cafe tables and chairs: they skitter toward the harbour at 0:19.4 (Jupiter pulls sideways with a fifth of your weight and
//     the ground shakes), fetch up against the railing or go over it; chairs on the steps slide down them
//   a parked car by the railing: it rolls through the railing at 0:19.8 and drops into the empty harbour
//   the railing along the quay's edge (it bends where the car goes through; it goes with the front strip at 0:28.2)
//   the tower crane on the harbour's left quay: it goes over across the harbour at 0:06.6
import * as THREE from 'three';
import { LAMPS, CAFE, FOUNT, CAR, RAIL_Z, TABLES, CRANE, LOW_Y, QUAY, STEP_TOP, STEP_RUN, STEP_RISE, groundY } from './layout.js';
import { B } from './timeline.js';
import { bedY, mudSlide } from './bay.js';
import { onStrip } from './land.js';
import { smooth, clamp, lerp, rng, wobble } from './util.js';

const G = 9.81;
export function makeProps(scene, ctx) {
  const { plainMat } = ctx;
  const shadowy = (m) => { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; return m; };
  const dark = plainMat(0x22262c, 0.45, { metalness: 0.4 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);

  // ---------------- lamps ----------------
  const globeMat = new THREE.MeshStandardMaterial({ color: 0xfff2dc, emissive: 0xffc890, emissiveIntensity: 2.0, roughness: 0.4 });
  const lamps = LAMPS.map((l, i) => {
    const g = new THREE.Group();
    const post = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, l.h, 8).translate(0, l.h / 2, 0), dark));
    const arm = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.06).translate(0, l.h - 0.25, 0), dark));
    const g1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8).translate(-0.72, l.h - 0.45, 0), globeMat.clone());
    const g2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8).translate(0.72, l.h - 0.45, 0), g1.material);
    g.add(post, arm, g1, g2);
    g.position.set(l.x, l.y, l.z);
    scene.add(g);
    return { g, l, glob: g1.material, ph: i * 1.7, falls: i === 2, falls2: i === 3 };
  });

  // ---------------- the railing along the quay's edge ----------------
  const railMat = plainMat(0x30353c, 0.4, { metalness: 0.5 });
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1.1, 0.06).translate(0, 0.55, 0), railMat, 70);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(2.0, 0.05, 0.05), railMat, 140);
  shadowy(posts); shadowy(rails);
  scene.add(posts, rails);
  const RX = []; for (let x = -68; x <= 68; x += 2) RX.push(x);

  // ---------------- the cafe pavilion ----------------
  const cafe = new THREE.Group();
  const cw = CAFE.x1 - CAFE.x0, cd = CAFE.z0 < CAFE.z1 ? CAFE.z1 - CAFE.z0 : CAFE.z0 - CAFE.z1;
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8aa4b8, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.28, emissive: 0xffb870, emissiveIntensity: 0.0, depthWrite: false });
  const insideMat = new THREE.MeshStandardMaterial({ color: 0x302018, emissive: 0xffa860, emissiveIntensity: 1.2, roughness: 0.8 });
  const slabMat = plainMat(0xe8e2d6, 0.7);
  // the lit room (a box just inside the glass: warm back wall, a counter, people-shaped dark blobs)
  const room = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.6, CAFE.h - 0.3, cd - 0.6).translate(0, (CAFE.h - 0.3) / 2, 0), insideMat);
  room.material.side = THREE.BackSide;
  const roof = shadowy(new THREE.Mesh(new THREE.BoxGeometry(cw + 1.6, 0.4, cd + 1.6).translate(0, CAFE.h, 0), slabMat));
  const floor2 = new THREE.Object3D();
  const glassF = new THREE.Mesh(new THREE.PlaneGeometry(cw, CAFE.h - 0.2).translate(0, (CAFE.h - 0.2) / 2, cd / 2), glassMat);          // the front (toward you)
  const glassL = new THREE.Mesh(new THREE.PlaneGeometry(cd, CAFE.h - 0.2).rotateY(-Math.PI / 2).translate(-cw / 2, (CAFE.h - 0.2) / 2, 0), glassMat);   // the side toward the steps
  // mullions
  const mull = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, CAFE.h, 0.08).translate(0, CAFE.h / 2, 0), dark, 30);
  let mi = 0;
  for (let k = 0; k <= 6; k++) { mull.setMatrixAt(mi++, m4.makeTranslation(-cw / 2 + cw * k / 6, 0, cd / 2)); }
  for (let k = 1; k <= 6; k++) { mull.setMatrixAt(mi++, m4.makeTranslation(-cw / 2, 0, cd / 2 - cd * k / 6)); }
  mull.count = mi; shadowy(mull);
  cafe.add(room, roof, floor2, glassF, glassL, mull);
  // its sign over the door
  const signC = document.createElement('canvas'); signC.width = 512; signC.height = 96;
  { const g = signC.getContext('2d'); g.fillStyle = '#1c2a3a'; g.fillRect(0, 0, 512, 96); g.font = '700 62px Georgia, serif'; g.fillStyle = '#ffe2a8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HARBOUR CAFE', 256, 52); }
  const signTex = new THREE.CanvasTexture(signC); signTex.colorSpace = THREE.SRGBColorSpace;
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.9 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.8).translate(0, CAFE.h + 0.62, cd / 2 + 0.82), signMat);
  cafe.add(sign);
  cafe.position.set((CAFE.x0 + CAFE.x1) / 2, LOW_Y, (CAFE.z0 + CAFE.z1) / 2);
  scene.add(cafe);
  const cafeHinge = new THREE.Vector3(CAFE.x0, LOW_Y, CAFE.z0);

  // ---------------- the fountain ----------------
  const basin = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(FOUNT.r, FOUNT.r + 0.1, 0.6, 32, 1, true).translate(0, 0.3, 0), plainMat(0xb8b0a4, 0.7)));
  basin.material.side = THREE.DoubleSide;
  const rim = shadowy(new THREE.Mesh(new THREE.TorusGeometry(FOUNT.r, 0.14, 6, 40).rotateX(Math.PI / 2).translate(0, 0.6, 0), plainMat(0xd4ccc0, 0.6)));
  const pool = new THREE.Mesh(new THREE.CircleGeometry(FOUNT.r - 0.05, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c1c24, roughness: 0.05, metalness: 0.3 }));
  pool.position.y = 0.5;
  const fount = new THREE.Group(); fount.add(basin, rim, pool);
  fount.position.set(FOUNT.x, LOW_Y, FOUNT.z);
  scene.add(fount);

  // ---------------- tables and chairs ----------------
  const tableMat = plainMat(0xe8e4dc, 0.5), chairMat = plainMat(0x2a5a7a, 0.6);
  const tGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.04, 16).translate(0, 0.74, 0);
  const tLeg = new THREE.CylinderGeometry(0.04, 0.2, 0.74, 8).translate(0, 0.37, 0);
  const tops = shadowy(new THREE.InstancedMesh(tGeo, tableMat, 40)), legs = shadowy(new THREE.InstancedMesh(tLeg, dark, 40));
  const chairGeo = (() => {
    const a = new THREE.BoxGeometry(0.44, 0.05, 0.42).translate(0, 0.45, 0);
    const b = new THREE.BoxGeometry(0.44, 0.45, 0.04).translate(0, 0.7, 0.2);
    const l = [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].map(([x, z]) => new THREE.BoxGeometry(0.035, 0.45, 0.035).translate(x, 0.225, z));
    return mergeGeos([a, b, ...l]);
  })();
  const chairs = shadowy(new THREE.InstancedMesh(chairGeo, chairMat, 120));
  scene.add(tops, legs, chairs);
  const R = rng(4242);
  const ITEMS = [];          // { kind: 0 table / 1 chair, x, z, y0, yaw, ... }
  for (const t of TABLES) {
    ITEMS.push({ kind: 0, x: t.x, z: t.z, yaw: t.yaw, mu: 0.3 + 0.15 * R(), ph: R() * 6 });
    for (let c = 0; c < t.chairs; c++) {
      const a = t.yaw + c * (Math.PI * 2 / t.chairs) + (R() - 0.5) * 0.4;
      ITEMS.push({ kind: 1, x: t.x + Math.sin(a) * 0.85, z: t.z + Math.cos(a) * 0.85, yaw: a + Math.PI + (R() - 0.5) * 0.5, mu: 0.25 + 0.2 * R(), ph: R() * 6 });
    }
  }
  // where each one fetches up in the pile against the railing (ranked by how near the railing it starts, in 1.1 m lanes)
  {
    const lanes = new Map();
    [...ITEMS].sort((a, b) => a.z - b.z).forEach((it) => { const k = Math.round(it.x / 1.1); const r = lanes.get(k) || 0; it.rank = r; lanes.set(k, r + 1); });
  }
  // the fountain's water pouring across the quay to the harbour in a sheet (0:19.6-0:27)
  const sheetMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uK; varying vec2 vUv;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float w = 0.25 + 0.75 * vUv.y;                       // it fans out as it runs (vUv.y: 1 at the basin, 0 at the edge)
        float x = (vUv.x - 0.5) * 2.0;
        float edge = 1.0 - smoothstep(w * 0.7, w, abs(x + 0.15 * sin(vUv.y * 9.0 + uT * 3.0)));
        float st = n(vec2(vUv.x * 18.0, vUv.y * 4.0 + uT * 5.0)) * 0.6 + n(vec2(vUv.x * 40.0, vUv.y * 9.0 + uT * 8.0)) * 0.4;
        float front = smoothstep(0.0, 0.05, vUv.y - (1.0 - clamp(uK * 1.6, 0.0, 1.0)));
        float a = edge * front * (0.35 + 0.45 * st) * clamp(uK * 3.0, 0.0, 1.0) * (1.0 - clamp((uK - 0.75) * 4.0, 0.0, 1.0));
        gl_FragColor = vec4(mix(vec3(0.35, 0.45, 0.55), vec3(0.85, 0.9, 0.95), smoothstep(0.6, 0.85, st)) * 0.8, a);
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sheetMat);
  sheet.renderOrder = 3; sheet.frustumCulled = false;
  const SZ0 = FOUNT.z - FOUNT.r, SZ1 = RAIL_Z - 0.4;
  sheet.position.set(FOUNT.x + 0.4, LOW_Y + 0.03, (SZ0 + SZ1) / 2); sheet.scale.set(5.5, 1, SZ0 - SZ1);
  scene.add(sheet);

  // ---------------- the car ----------------
  const car = new THREE.Group();
  {
    const body = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.72, 4.6).translate(0, 0.64, 0), plainMat(0xf2f2f0, 0.35, { metalness: 0.2 })));
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 4.62).translate(0, 0.66, 0), plainMat(0x1a3a9a, 0.4));
    const cab = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.6, 2.3).translate(0, 1.28, 0.2), plainMat(0x1a2228, 0.1, { metalness: 0.4 })));
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.3).translate(0, 1.65, 0.25), new THREE.MeshStandardMaterial({ color: 0x2040ff, emissive: 0x3050ff, emissiveIntensity: 2.5 }));
    car.add(stripe, bar);
    car.userData.bar = bar;
    const wh = new THREE.CylinderGeometry(0.32, 0.32, 0.25, 12).rotateZ(Math.PI / 2);
    for (const [x, z] of [[-0.82, -1.35], [0.82, -1.35], [-0.82, 1.35], [0.82, 1.35]]) { const w = shadowy(new THREE.Mesh(wh, dark)); w.position.set(x, 0.32, z); car.add(w); }
    car.add(body, cab);
  }
  car.rotation.order = 'YXZ';
  scene.add(car);

  // ---------------- the tower crane (its jib out over the harbour, +x) ----------------
  const crane = new THREE.Group();
  {
    const yel = plainMat(0xe8b020, 0.6);
    const lat = (L, w) => new THREE.BoxGeometry(w, L, w);
    const mast = shadowy(new THREE.Mesh(lat(CRANE.h, 2.0).translate(0, CRANE.h / 2, 0), yel));
    const jib = shadowy(new THREE.Mesh(new THREE.BoxGeometry(CRANE.jib, 1.6, 1.4).translate(CRANE.jib / 2, CRANE.h + 0.8, 0), yel));
    const cj = shadowy(new THREE.Mesh(new THREE.BoxGeometry(CRANE.counter, 1.4, 1.6).translate(-CRANE.counter / 2, CRANE.h + 0.7, 0), yel));
    const cw2 = shadowy(new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.4, 2.6).translate(-CRANE.counter + 2, CRANE.h - 0.6, 0), plainMat(0x7a7a78, 0.8)));
    const cab = shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 2.2).translate(0, CRANE.h - 1.4, 1.6), plainMat(0xf0ece4, 0.6)));
    const top = shadowy(new THREE.Mesh(new THREE.ConeGeometry(1.0, 7, 4).translate(0, CRANE.h + 4.5, 0), yel));
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 30, 4).translate(CRANE.jib * 0.7, CRANE.h - 15, 0), dark);
    // its red light on the top
    crane.add(mast, jib, cj, cw2, cab, top, hook);
  }
  crane.position.set(CRANE.x, -3.0, CRANE.z);
  scene.add(crane);
  // (it stops when the jib's tip hits the mud: about 55 degrees over)
  const CR_MAX = (() => { for (let a = 0; a < 1.5; a += 0.005) { const y = -CRANE.jib * Math.sin(a) + (CRANE.h + 0.8) * Math.cos(a) - 3.0; if (y < bedY(CRANE.x + 80, CRANE.z) + 1) return a; } return 1.0; })();

  // ---------------- the tour boat's lines (it hangs on them as the water drops, then they snap) ----------------
  const api = {
    lamps, cafe, car, crane, ITEMS, fount,
    cafeFold: 0, craneFall: 0,
    // where each lamp's globes are this frame (for the glows)
    globes: [],
    frame(v, s) {
      const hz = s.hz || {};
      const quake = hz.quake || 0;
      // ---- lamps: they whip in the quakes, one falls at 0:17.3; their light goes with the power ----
      api.globes.length = 0;
      for (const L of lamps) {
        let rx = 0.06 * quake * Math.sin(v * 9.0 + L.ph) + 0.03 * quake * Math.sin(v * 15 + L.ph * 2);
        let rz = 0.05 * quake * Math.sin(v * 7.3 + L.ph * 1.3);
        let dy = 0;
        if (L.falls) { const f = smooth(B.quake2 + 0.3, B.quake2 + 1.3, v); rz += -f * f * 1.5; }
        // the one by the cafe goes over the railing toward the harbour at 0:23.6 (the pull and the shaking)
        if (L.falls2) { const f = smooth(23.6, 24.6, v); rx += -f * f * 1.75; }
        L.g.position.set(L.l.x, L.l.y, L.l.z);
        // the ones on the front strip go with it when it tears off at 0:28
        if (L.l.z < QUAY + 8.1 && L.l.y < -1) { const T = onStrip(L.l.x, L.l.y, L.l.z, v, L.g.position); rx += T.rx; }
        L.g.rotation.set(rx, 0, rz);
        const pw = s.power(L.l.x, L.l.z);
        L.glob.emissiveIntensity = 2.0 * pw;
        if (pw > 0) {
          for (const sx of [-0.72, 0.72]) {
            p.set(sx, L.l.h - 0.45, 0).applyEuler(L.g.rotation).add(L.g.position);
            api.globes.push(p.clone());
          }
        }
      }
      // ---- the railing (the stretch the police car goes through bends out; all of it goes with the front strip at 0:28) ----
      const carT = clamp((v - (B.slide + 2.2)) / 1.0);
      let pi = 0, ri = 0;
      const W = { x: 0, y: 0, z: 0 };
      for (let i = 0; i < RX.length; i++) {
        const x = RX[i];
        const bend = carT > 0 ? smooth(2.4, 0.4, Math.abs(x - CAR.x)) * smooth(0, 0.4, carT) : 0;
        const T = onStrip(x, LOW_Y, RAIL_Z, v, W);
        e.set(T.rx - 1.1 * bend, 0, 0); q.setFromEuler(e);
        p.set(W.x, W.y - 0.3 * bend, W.z);
        posts.setMatrixAt(pi++, m4.compose(p, q, sc.set(1, 1, 1)));
        if (i < RX.length - 1) for (const h of [0.55, 1.08]) {
          onStrip(x + 1.0, LOW_Y + h * Math.cos(1.1 * bend), RAIL_Z - h * Math.sin(1.1 * bend), v, W);
          p.set(W.x, W.y, W.z);
          rails.setMatrixAt(ri++, m4.compose(p, q, sc.set(1, 1, 1)));
        }
      }
      posts.count = pi; rails.count = ri;
      posts.instanceMatrix.needsUpdate = true; rails.instanceMatrix.needsUpdate = true;
      // ---- the cafe: lit until the power goes; its front glass bursts at 0:04.3 (the panes go dark: holes); at 0:17 it folds ----
      const pw = s.power(10, -20);
      insideMat.emissiveIntensity = 1.2 * pw;
      signMat.emissiveIntensity = 0.9 * pw;
      glassF.visible = v < B.quake1 + 0.05;
      glassMat.emissiveIntensity = 0.12 * pw;
      const fold = smooth(B.quake2 + 0.1, B.quake2 + 1.4, v);
      api.cafeFold = fold;
      e.set(-0.32 * fold * fold, 0, -0.06 * fold); q.setFromEuler(e);
      cafe.quaternion.copy(q);
      p.set((CAFE.x0 + CAFE.x1) / 2, LOW_Y - 1.6 * fold * fold, (CAFE.z0 + CAFE.z1) / 2 - 0.9 * fold);
      cafe.position.copy(p);
      roof.position.y = -2.0 * fold; roof.rotation.x = 0.14 * fold;
      cafe.position.x += 0.05 * quake * Math.sin(v * 11);
      // ---- the fountain: the jets die with the power (events draws them); at 0:19.4 its water tips toward the bay and pours out ----
      const tilt = (s.j ? s.j.tilt : 0) * smooth(B.slide - 0.5, B.slide + 0.6, v);
      pool.rotation.set(-Math.PI / 2 - tilt, 0, 0);
      pool.position.y = 0.5 - 0.3 * smooth(B.slide, B.slide + 5, v);
      sheetMat.uniforms.uT.value = v; sheetMat.uniforms.uK.value = clamp((v - B.slide - 0.2) / 7.0, 0, 1) * (v < B.split ? 1 : 0);
      // ---- tables and chairs: from 0:19.4 they slide in one mass to the railing and pile against it (the pull, the shaking) ----
      let ti = 0, ci = 0;
      const S = { x: 0, y: 0, z: 0 };
      for (const it of ITEMS) {
        let x = it.x, z = it.z, y = groundY(x, z), yaw = it.yaw, rx = 0, rz = 0;
        x += 0.03 * quake * Math.sin(v * 13 + it.ph); z += 0.03 * quake * Math.sin(v * 11 + it.ph * 2);
        const t = v - B.slide - (it.ph % 1) * 0.25;
        if (t > 0) {
          const a = 1.6;
          const stop = RAIL_Z + 0.45 + it.rank * 0.55 + (it.kind === 0 ? 0.3 : 0);
          const d = Math.min(0.5 * a * t * t, it.z - stop);
          z = it.z - d;
          x += 0.25 * Math.sin(it.ph * 3) * Math.min(d / 4, 1);
          yaw = it.yaw + d * 0.25 * (it.ph > 3 ? 1 : -1);
          // they skitter and tip: some go over on their backs, the rest jolt as they hit the pile
          const tip = it.ph > 2.2 ? smooth(1.0, 4.0, d) : 0;
          rx = -(it.kind === 0 ? 1.35 : 1.55) * tip + 0.08 * Math.sin(d * 3.0) * (1 - tip);
          y += (it.kind === 1 ? 0.12 : 0.05) * Math.abs(Math.sin(d * 2.2)) * (d < it.z - stop - 0.01 ? 1 : 0);
          if (d >= it.z - stop - 0.01) y += 0.22 * Math.min(it.rank, 2) * 0;
        }
        // on the front strip when it tears off: they go with it
        if (z < QUAY + 8.0) { const T = onStrip(x, y, z, v, S); x = S.x; y = S.y; z = S.z; rx += T.rx; }
        e.set(rx, yaw, rz, 'YXZ'); q.setFromEuler(e);
        p.set(x, y, z);
        m4.compose(p, q, sc.set(1, 1, 1));
        if (it.kind === 0) { tops.setMatrixAt(ti, m4); legs.setMatrixAt(ti, m4); ti++; } else chairs.setMatrixAt(ci++, m4);
      }
      tops.count = legs.count = ti; chairs.count = ci;
      for (const m of [tops, legs, chairs]) m.instanceMatrix.needsUpdate = true;
      // ---- the police car: it rolls from 0:19.4, through the railing (~0:21.9) and drops onto the mud; from 0:23 it slides away ----
      {
        const t = v - B.slide;
        let x = CAR.x, z = CAR.z, y = LOW_Y, rx = 0, rz = 0;
        const a = 1.9;
        if (t > 0) {
          const d = 0.5 * a * t * t;
          z = CAR.z - d;
          const edgeT = Math.sqrt(2 * (CAR.z - (QUAY + 1.6)) / a);
          if (t > edgeT) {
            const tf = t - edgeT, vz = a * edgeT;
            z = QUAY + 1.6 - vz * tf - 0.5 * a * tf * tf * 0.3;
            rx = -Math.min(tf * 2.2, 1.25);
            y = LOW_Y - 0.5 * G * tf * tf;
            const bed = bedY(x, z) + 0.6;
            const tl = Math.sqrt(2 * (LOW_Y - bed) / G);
            if (tf > tl) { y = bed; z = QUAY + 1.6 - vz * tl - 1.2 * smooth(0, 0.5, tf - tl); rx = -1.25 + 1.0 * smooth(0, 0.5, tf - tl); rz = 0.35 * smooth(0, 0.5, tf - tl); }
          }
        }
        if (y < LOW_Y - 1) z -= mudSlide(v) * 0.8;
        car.position.set(x, y, z);
        car.rotation.set(rx, Math.PI, rz);
      }
      // ---- the crane: it goes over at 0:06.6 toward the harbour (+x) till its jib hits the mud; from 0:23 it is dragged away ----
      {
        const f = smooth(B.crane, B.crane + 1.9, v);
        const ang = CR_MAX * f * f;
        api.craneFall = f; api.craneAng = ang;
        crane.rotation.set(0.15 * ang, -0.25 * f, -ang, 'YXZ');
        crane.position.z = CRANE.z - 0.7 * mudSlide(v);
        api.craneTip = new THREE.Vector3(CRANE.jib, CRANE.h + 0.8, 0).applyEuler(crane.rotation).add(crane.position);
      }
    },
  };
  return api;
}

function mergeGeos(geos) {
  const pos = [], nor = [], idx = [];
  let off = 0;
  for (const g of geos) {
    const gi = g.index ? g : g.toIndexed?.() || g;
    const P = gi.attributes.position, N = gi.attributes.normal;
    for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); }
    const I = gi.index;
    for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + off);
    off += P.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}
