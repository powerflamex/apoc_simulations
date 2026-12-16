// The new things each stop needs, and what the wave does to them.
//   the pier (30 ft): palms in planters (snap), food stalls (swept off), a tour bus (thrown, tumbling)
//   the beach hotel (100 ft): a 9-floor block behind the boardwalk with a balcony on every floor (yours on the 8th: its
//     railing is your foreground) and a 6-floor wing out over the boardwalk on your right, people on its roof terrace
//   the town behind the beach (seen from the mountain): blocks of 2-12 floors up to the foot of the slope
//   the plane (30,000 ft): the cabin wall round your window, the wing and its engine outside, a hand holding up a phone
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALMS, STALLS, BUS, HOTEL, FLOOR, DECK, PIER, groundY, PLACES, PEAK } from './layout.js';
import { makeFleet } from './cars.js';
import { smooth, clamp, lerp, rng } from './util.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), sc = new THREE.Vector3();
const hide = new THREE.Matrix4().makeScale(0, 0, 0);

export function makePlaces(scene, { plainMat, shadowy, glowMat, facadeMat }) {
  // ---------------- the pier: palms, stalls, the bus ----------------
  const palms = PALMS.map((pm) => {
    const g = new THREE.Group();
    const trunk = [];
    for (let k = 0; k < 8; k++) {
      const y0 = (k / 8) * pm.h, y1 = ((k + 1) / 8) * pm.h;
      const bend = (y) => 0.35 * Math.pow(y / pm.h, 2);
      trunk.push(new THREE.CylinderGeometry(0.17 - 0.006 * k, 0.19 - 0.006 * k, y1 - y0 + 0.05, 7).translate(bend((y0 + y1) / 2), (y0 + y1) / 2, 0).toNonIndexed());
    }
    g.add(shadowy(new THREE.Mesh(mergeGeometries(trunk), plainMat(0x8a6e4d, 0.9))));
    const fr = [];
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2 + 0.3 * Math.sin(k * 2.3);
      // each frond: two segments, the outer one drooping
      const tilt = 0.15 + 0.25 * (k % 3) / 2;
      fr.push(new THREE.BoxGeometry(1.8, 0.04, 0.5).translate(0.9, 0, 0).rotateZ(tilt).rotateY(a).translate(0.35, pm.h, 0).toNonIndexed());
      const ex = 1.8 * Math.cos(tilt), ey = 1.8 * Math.sin(tilt);
      fr.push(new THREE.BoxGeometry(1.9, 0.04, 0.38).translate(0.95, 0, 0).rotateZ(-0.75).translate(ex, ey, 0).rotateY(a).translate(0.35, pm.h, 0).toNonIndexed());
    }
    g.add(shadowy(new THREE.Mesh(mergeGeometries(fr), plainMat(0x3f8a3a, 0.8, { side: THREE.DoubleSide }))));
    g.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.65, 0.8, 10).translate(0, 0.4, 0), plainMat(0xc9b9a0, 0.8))));
    scene.add(g);
    return { g, pm };
  });
  const stalls = STALLS.map((st) => {
    const g = new THREE.Group();
    g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.3, 2.2).translate(0, 1.15, 0), plainMat(0xf3efe6, 0.7))));
    g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 2.8).rotateX(0.18).translate(0, 2.55, -0.25), plainMat(st.col, 0.6))));
    g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.1).translate(0, 1.6, -1.12), plainMat(0x3a2a20, 0.6))));
    scene.add(g);
    return { g, st };
  });
  const bus = new THREE.Group();
  {
    const L = BUS.len;
    bus.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.6, L).translate(0, 1.75, 0), plainMat(BUS.col, 0.45, { metalness: 0.2 }))));
    bus.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, L - 1.2).translate(0, 2.35, 0.2), plainMat(0x1a2026, 0.15, { metalness: 0.5 }))));
    bus.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.0, 0.1).translate(0, 2.2, -L / 2 - 0.02), plainMat(0x1a2026, 0.15, { metalness: 0.5 }))));
    for (const z of [-L / 2 + 2.2, L / 2 - 2.6]) for (const sx of [-1, 1])
      bus.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 12).rotateZ(Math.PI / 2).translate(sx * 1.2, 0.5, z), plainMat(0x141414, 0.9))));
    scene.add(bus);
  }

  // ---------------- the hotel ----------------
  const hotel = new THREE.Group();
  {
    const H = HOTEL, mk = (x0, x1, z0, z1, floors, col) => {
      const h = floors * FLOOR + 1.2;
      const g = new THREE.BoxGeometry(x1 - x0, h, z1 - z0).translate((x0 + x1) / 2, DECK + h / 2, (z0 + z1) / 2);
      const n = g.attributes.position.count, k = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { k[i * 2] = 1; k[i * 2 + 1] = 0.3; }
      g.setAttribute('aK', new THREE.BufferAttribute(k, 2));
      const m = shadowy(new THREE.Mesh(g, facadeMat()));
      m.material.color.set(col);
      hotel.add(m);
    };
    // (the wing's ground floor is open: it stands on pillars over the boardwalk and the sand)
    mk(H.main.x0, H.main.x1, H.main.z0, H.main.z1, H.main.floors, 0xf4efe6);
    mk(H.wing.x0, H.wing.x1, H.wing.z0, H.wing.z1, H.wing.floors, 0xeee5d6);
    const slabs = [], rails = [];
    // the balconies along the main block's sea face, every floor; and along the wing's face toward you
    for (let f = 1; f < H.main.floors; f++) {
      const y = DECK + f * FLOOR;
      slabs.push(new THREE.BoxGeometry(H.main.x1 - H.main.x0 - 0.4, 0.22, 1.7).translate((H.main.x0 + H.main.x1) / 2, y, H.main.z0 - 0.85).toNonIndexed());
      rails.push(new THREE.BoxGeometry(H.main.x1 - H.main.x0 - 0.4, 0.06, 0.06).translate((H.main.x0 + H.main.x1) / 2, y + 1.1, H.main.z0 - 1.65).toNonIndexed());
      for (let x = H.main.x0 + 0.4; x < H.main.x1; x += 0.14) rails.push(new THREE.BoxGeometry(0.03, 1.1, 0.03).translate(x, y + 0.55, H.main.z0 - 1.65).toNonIndexed());
    }
    for (let f = 1; f <= H.wing.floors; f++) {
      const y = DECK + f * FLOOR;
      if (f < H.wing.floors) {
        slabs.push(new THREE.BoxGeometry(1.5, 0.22, H.wing.z1 - H.wing.z0 - 1).translate(H.wing.x0 - 0.75, y, (H.wing.z0 + H.wing.z1) / 2 - 0.5).toNonIndexed());
        rails.push(new THREE.BoxGeometry(0.06, 0.06, H.wing.z1 - H.wing.z0 - 1).translate(H.wing.x0 - 1.45, y + 1.1, (H.wing.z0 + H.wing.z1) / 2 - 0.5).toNonIndexed());
        for (let z = H.wing.z0; z < H.wing.z1 - 1; z += 0.4) rails.push(new THREE.BoxGeometry(0.03, 1.1, 0.03).translate(H.wing.x0 - 1.45, y + 0.55, z).toNonIndexed());
      } else {
        // the wing's roof terrace: a parapet round it
        const top = DECK + H.wing.floors * FLOOR + 1.2;
        for (const [w, d, x, z] of [[H.wing.x1 - H.wing.x0, 0.25, (H.wing.x0 + H.wing.x1) / 2, H.wing.z0 + 0.12], [0.25, H.wing.z1 - H.wing.z0, H.wing.x0 + 0.12, (H.wing.z0 + H.wing.z1) / 2], [0.25, H.wing.z1 - H.wing.z0, H.wing.x1 - 0.12, (H.wing.z0 + H.wing.z1) / 2]])
          slabs.push(new THREE.BoxGeometry(w, 1.0, d).translate(x, top + 0.5, z).toNonIndexed());
      }
    }
    // the wing's pillars
    for (let z = H.wing.z0 + 1; z < H.wing.z1; z += 5.5) for (const x of [H.wing.x0 + 0.6, H.wing.x1 - 0.6]) {
      const gy = groundY(x, z);
      slabs.push(new THREE.BoxGeometry(0.6, DECK + 0.4 - gy, 0.6).translate(x, (DECK + gy) / 2, z).toNonIndexed());
    }
    hotel.add(shadowy(new THREE.Mesh(mergeGeometries(slabs), plainMat(0xf7f4ee, 0.7))));
    hotel.add(shadowy(new THREE.Mesh(mergeGeometries(rails), plainMat(0x9aa3ab, 0.35, { metalness: 0.6 }))));
    // the hotel blocks the wing's open ground floor from below: hide it by filling the wing's underside
    scene.add(hotel);
  }

  // ---------------- the town behind the beach (blocks up to the foot of the mountain) ----------------
  const TOWN = [];
  {
    const R = rng(3300);
    for (let x = -1500; x < 1300; x += 48) for (let z = 70; z < 1700; z += 48) {
      if (R() < 0.18) continue;                                         // (squares, parks)
      if (x > -70 && x < 40 && z < 40) continue;
      const w = 18 + R() * 20, d = 18 + R() * 20;
      const near = smooth(1700, 200, z);
      TOWN.push({ x: x + (R() - 0.5) * 10, z: z + (R() - 0.5) * 10, w, d, h: 7 + R() * (12 + 30 * near), kind: R() < 0.4 ? 0 : 1, col: R(), seed: R() });
    }
  }
  const tGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const tK = new Float32Array(TOWN.length * 2);
  TOWN.forEach((b, i) => { tK[i * 2] = b.kind; tK[i * 2 + 1] = b.seed; });
  tGeo.setAttribute('aK', new THREE.InstancedBufferAttribute(tK, 2));
  const town = new THREE.InstancedMesh(tGeo, facadeMat(), TOWN.length);
  town.castShadow = false; town.receiveShadow = true; town.frustumCulled = false;
  const PAL = [0xf2e6cf, 0xe9d2b4, 0xf4f1ea, 0xd9c5a8, 0xcfd8de, 0xe7b9a3, 0xf0e0c0];
  const tc = new THREE.Color();
  TOWN.forEach((b, i) => {
    b.y = groundY(b.x, b.z) - 1;
    m4.compose(p.set(b.x, b.y, b.z), q.identity(), sc.set(b.w, b.h + 1, b.d));
    town.setMatrixAt(i, m4);
    town.setColorAt(i, tc.set(PAL[Math.floor(b.col * PAL.length)]));
  });
  scene.add(town);
  // a few streets of parked cars along the beachfront road behind the boardwalk (tossed by the 100 ft wave)

  // ---------------- the plane: cabin wall + window, the wing, the engine, a hand with a phone ----------------
  const plane = new THREE.Group();          // in the plane's own frame: +z toward the cabin, the window at z = -0.42
  {
    const wall = new THREE.Shape();
    wall.moveTo(-1.4, -1.4); wall.lineTo(1.4, -1.4); wall.lineTo(1.4, 1.4); wall.lineTo(-1.4, 1.4); wall.lineTo(-1.4, -1.4);
    const hole = new THREE.Path();
    const RX = 0.135, RY = 0.19, CR = 0.11;
    // a rounded rectangle (an airliner window)
    const sh = (path, rx, ry, r) => {
      path.moveTo(-rx + r, -ry); path.lineTo(rx - r, -ry); path.quadraticCurveTo(rx, -ry, rx, -ry + r); path.lineTo(rx, ry - r);
      path.quadraticCurveTo(rx, ry, rx - r, ry); path.lineTo(-rx + r, ry); path.quadraticCurveTo(-rx, ry, -rx, ry - r); path.lineTo(-rx, -ry + r);
      path.quadraticCurveTo(-rx, -ry, -rx + r, -ry);
    };
    sh(hole, RX, RY, CR);
    wall.holes.push(hole);
    const wg = new THREE.ShapeGeometry(wall, 24);
    const wallM = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0xc9c6bf }));
    wallM.position.set(0, 0, -0.42);
    plane.add(wallM);
    // the window's deep plastic surround (a tube from the wall out to the pane)
    const outer = new THREE.Shape(); sh(outer, RX + 0.035, RY + 0.035, CR + 0.03);
    const inner = new THREE.Path(); sh(inner, RX, RY, CR); outer.holes.push(inner);
    const rim = new THREE.ExtrudeGeometry(outer, { depth: 0.035, bevelEnabled: false, curveSegments: 24 });
    const rimM = new THREE.Mesh(rim, new THREE.MeshBasicMaterial({ color: 0xe7e4de }));
    rimM.position.set(0, 0, -0.455);
    plane.add(rimM);
    // a hand holding up a phone, filming (lower left of the window)
    const hand = new THREE.Group();
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.15, 0.009), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.3, metalness: 0.4 })));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.138), new THREE.MeshBasicMaterial({ color: 0x5f86a8 }));
    scr.position.z = 0.0055; scr.rotation.y = Math.PI;
    hand.add(scr);
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.06, 0.03).translate(0, -0.06, 0.012), new THREE.MeshStandardMaterial({ color: 0xd59b72, roughness: 0.7 })));
    hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.05).translate(0.01, -0.16, 0.03).rotateZ(0.2), new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.8 })));
    hand.scale.setScalar(0.62);
    hand.position.set(-0.105, -0.16, -0.36);
    hand.rotation.set(0.05, 0.12, 0.25);
    hand.visible = false;           // (left out: up close it read as a black block)
    plane.add(hand);
    plane.userData.hand = hand;
    scene.add(plane);
  }
  // the wing and engine (world scale, outside): root 2.4 m below your eye, sweeping out to sea and back
  const wing = new THREE.Group();
  {
    const sh = new THREE.Shape();
    // in the wing's plane: u along the span (out to sea, -z), w along the chord (+ = toward the plane's tail, -x)
    sh.moveTo(0, -1.5); sh.lineTo(0, 5.2); sh.lineTo(17, 8.6); sh.lineTo(17, 6.9); sh.lineTo(0, -1.5);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.38, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 });
    g.rotateX(Math.PI / 2);                   // shape x -> span, shape y -> chord (now along z), depth -> -y
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe1e5ea, roughness: 0.5, metalness: 0.05 }));
    m.rotation.y = Math.PI / 2;               // span out along -z, chord along +x (the plane flies toward -x, so it sweeps back)
    wing.add(m);
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.85, 4.2, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe9ebee, roughness: 0.4, metalness: 0.3 }));
    eng.position.set(0.5, -1.3, -6.2);
    wing.add(eng);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.25), new THREE.MeshStandardMaterial({ color: 0xd3d7dc, roughness: 0.4 }));
    pylon.position.set(0.6, -0.55, -6.2);
    wing.add(pylon);
    scene.add(wing);
  }

  // ---------------- what the waves do ----------------
  // W: { i (stop), H, c, v, reachT(z) }
  return {
    hotel, town, plane, wing,
    frame(W, cam) {
      const { v } = W;
      // the pier things: the 30 ft wave snaps the palms, sweeps the stalls off and throws the bus
      for (const { g, pm } of palms) {
        g.visible = true;
        g.position.set(pm.x, PIER.deck, pm.z); g.rotation.set(0, pm.i * 1.3, 0); g.scale.setScalar(1);
        const tp = W.reachT(pm.z);
        if (tp !== null) {
          const dt = v - tp;
          if (W.H < 3) continue;
          // snapped at the planter, falling toward the shore and carried along
          g.rotation.set(1.35 * smooth(0, 0.5, dt), pm.i * 1.3 * 0, 0.4 * (pm.i % 2 ? 1 : -1) * smooth(0, 0.8, dt), 'YXZ');
          g.position.z += W.c * 0.75 * Math.max(0, dt - 0.1);
          g.position.y += 2.5 * smooth(0, 0.6, dt);
          if (dt > 1.3) g.visible = false;
        }
      }
      for (const { g, st } of stalls) {
        g.visible = true;
        g.position.set(st.x, PIER.deck, st.z); g.rotation.set(0, 0, 0);
        const tp = W.reachT(st.z - 1.2);
        if (tp !== null && W.H > 3) {
          const dt = v - tp;
          g.position.z += W.c * 0.8 * dt; g.position.y += 3 * smooth(0, 0.5, dt) + 1.5 * dt;
          g.rotation.set(1.2 * dt, 0.7 * dt * (st.i % 2 ? 1 : -1), 0.9 * dt);
          if (dt > 1.2) g.visible = false;
        }
      }
      {
        bus.visible = true;
        bus.position.set(BUS.x, PIER.deck, BUS.z); bus.rotation.set(0, BUS.yaw, 0, 'YXZ');
        const tp = W.reachT(BUS.z - BUS.len / 2);
        if (tp !== null && W.H > 3) {
          const dt = v - tp;
          // picked up by the front and thrown end over end toward the shore, rising with the wall
          bus.position.z += W.c * 0.85 * dt; bus.position.y += W.H * 0.55 * smooth(0, 0.7, dt) + 1.5 * Math.sin(Math.min(dt, 1.2) * 2.4);
          bus.position.x += 2.5 * dt;
          bus.rotation.set(-2.2 * dt, BUS.yaw + 0.8 * dt, 1.1 * dt, 'YXZ');
          if (dt > 1.6) bus.visible = false;
        }
      }
      // the plane: only at its stop, riding with the camera
      const onPlane = W.i === 5;
      plane.visible = onPlane; wing.visible = onPlane;
      if (onPlane) {
        plane.position.copy(cam.position); plane.quaternion.copy(cam.quaternion);
        // the hand shakes a little; at the end it jerks up
        const hd = plane.userData.hand;
        hd.position.set(-0.105 + 0.002 * Math.sin(v * 9), -0.16 + 0.002 * Math.sin(v * 7.3) + 0.02 * smooth(W.hit - 1.2, W.hit - 0.4, v), -0.36);
        // the wing: from the fuselage under your window out to sea, swept back toward the tail (-x)
        wing.position.set(cam.position.x - 4.0, cam.position.y - 3.4, cam.position.z - 2.4);
        wing.rotation.set(-0.05, 0, 0.04 * Math.sin(v * 0.9) + 0.02);
      }
    },
    setVisible(i) {
      hotel.visible = i === 2 || i === 4;
      town.visible = i === 2 || i === 4;
      for (const pm of palms) pm.g.visible = i <= 2;
      for (const s of stalls) s.g.visible = i <= 2;
      bus.visible = i <= 2;
    },
  };
}
export { PLACES, PEAK };
