// Everything that stands in the bay, and what each wave does to it.
//   the town on the left headland: beach shops, hotels, downtown towers, the Empire State-size tower (windows drawn in
//     the shader from world position); the water simply rises over them (the wave mesh hides what it covers), and
//     white water bursts up their fronts as the wall hits (world.js)
//   the pier on the right: deck, piles, railings, an arcade, the Ferris wheel (turning); a wave 25 m+ tears the wheel
//     over toward the beach and the water carries it in
//   boats stranded on the wet sand; trucks parked on the beach; umbrellas; lifeguard huts. When a front reaches one:
//     a small bore (3 ft) floats it / shoves it a few metres / knocks it over; a big one picks it up onto its face and
//     carries it in until the foam takes it
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILDINGS, DECO, PIER, WHEEL, BOATS, VEHICLES, LIFEGUARD, UMBRELLAS, groundY, SEA } from './layout.js';
import { makeFleet } from './cars.js';
import { smooth, clamp, lerp, rng } from './util.js';

const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), p = new THREE.Vector3(), sc = new THREE.Vector3();
const hide = new THREE.Matrix4().makeScale(0, 0, 0);
const tmpC = new THREE.Color();

export function facadeMat(plainMat) {
  const m = plainMat(0xffffff, 0.75);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aK;\nvarying vec2 vK;\nvarying vec3 vWp;\nvarying vec3 vWn;')
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        { vec4 wq = vec4(transformed, 1.0); vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
          wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
          #endif
          vWp = (modelMatrix * wq).xyz; vWn = normalize(mat3(modelMatrix) * wn); vK = aK; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vK;\nvarying vec3 vWp;\nvarying vec3 vWn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float kind = vK.x, sd = vK.y;
        if (abs(vWn.y) < 0.5) {
          float hz = abs(vWn.x) > 0.5 ? vWp.z : vWp.x;
          float fl = kind < 0.5 ? 3.6 : kind < 1.5 ? 3.1 : 3.8;
          float fy = fract(vWp.y / fl), fx = fract(hz / (kind < 1.5 ? 3.2 : 2.6));
          float floorN = floor(vWp.y / fl);
          float rnd = fract(sin(floor(hz / 3.2) * 17.3 + floorN * 7.1 + sd * 91.0) * 4375.5);
          vec3 glass = mix(vec3(0.16, 0.22, 0.3), vec3(0.42, 0.56, 0.7), 0.3 + 0.4 * rnd);
          if (kind < 0.5) {
            // shops: a storefront of glass and an awning on the ground floor, windows above
            float win = step(0.18, fx) * step(fx, 0.82) * step(0.3, fy) * step(fy, 0.8);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass, win * 0.9);
          } else if (kind < 1.5) {
            // hotels: white balcony bands, dark glass between
            float band = step(0.62, fy);
            float win = step(0.08, fx) * step(fx, 0.92) * (1.0 - band);
            diffuseColor.rgb = mix(diffuseColor.rgb, glass * 0.85, win);
            diffuseColor.rgb *= 0.92 + 0.12 * band;
          } else if (kind < 2.5) {
            // towers: glass curtain wall with a mullion grid
            float mull = step(0.06, fx) * step(fy, 0.9);
            diffuseColor.rgb = mix(diffuseColor.rgb * 0.7, glass * 1.1 + vec3(0.06, 0.08, 0.1), mull);
          } else {
            // the art-deco tower: stone piers with tall strips of windows
            float strip = step(0.35, fract(hz / 3.0)) * step(0.15, fy) * step(fy, 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.24, 0.3), strip * 0.85);
          }
        } else diffuseColor.rgb *= 0.75;
      }`);
  };
  return m;
}

export function makeTown(scene, { plainMat, shadowy, glowMat }) {
  // ---------- buildings ----------
  const bGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const aK = new Float32Array(BUILDINGS.length * 2);
  BUILDINGS.forEach((b, i) => { aK[i * 2] = b.kind; aK[i * 2 + 1] = b.seed; });
  bGeo.setAttribute('aK', new THREE.InstancedBufferAttribute(aK, 2));
  const fMat = facadeMat(plainMat);
  const blds = shadowy(new THREE.InstancedMesh(bGeo, fMat, BUILDINGS.length));
  const SHOP = [0xf2d7a0, 0xe9867a, 0x8fc6d8, 0xf5f0e6, 0xb9dca3, 0xf0b35e, 0xd99bc2];
  const HOTEL = [0xf6f3ec, 0xeae3d6, 0xf3e6cf, 0xdfe8ee, 0xf5efe9];
  const TOWER = [0x8fa4b8, 0x6f8aa3, 0xa9b6c2, 0x7d93a6, 0xb7c3cc];
  BUILDINGS.forEach((b, i) => {
    b.y = groundY(b.x, b.z) - 1;
    m4.compose(p.set(b.x, b.y, b.z), q.identity(), sc.set(b.w, b.h + 1, b.d));
    blds.setMatrixAt(i, m4);
    const pal = b.kind === 0 ? SHOP : b.kind === 1 ? HOTEL : TOWER;
    blds.setColorAt(i, tmpC.set(pal[Math.floor(b.col * pal.length)]));
  });
  scene.add(blds);
  // ---------- the art-deco tower: tiers stepping in, a crown and a spire ----------
  {
    // tiers stepping in to a roof terrace at 381 m (1,250 ft) with a parapet; the crown and spire at its back, the tip
    // at 443 m (1,454 ft)
    const tiers = [[60, 50, 0, 25], [48, 40, 25, 110], [40, 32, 110, 250], [32, 26, 250, 320], [26, 22, 320, 381]];
    const gs = tiers.map(([w, d, y0, y1]) => new THREE.BoxGeometry(w, y1 - y0, d).translate(0, (y0 + y1) / 2, 0).toNonIndexed());
    // (the crown at the back left, so its shadow falls off the terrace, not across it)
    gs.push(new THREE.BoxGeometry(10, 15, 9).translate(-7, 388.5, 6).toNonIndexed());
    gs.push(new THREE.CylinderGeometry(3.0, 4.4, 16, 8).translate(-7, 404, 6).toNonIndexed());
    gs.push(new THREE.CylinderGeometry(0.4, 1.5, 31, 6).translate(-7, 427.5, 6).toNonIndexed());
    // a low curb and a see-through metal railing round the terrace's edge (so you can see down past it)
    for (const [w, d, x, z] of [[26, 0.5, 0, -10.75], [0.5, 22, -12.75, 0], [0.5, 22, 12.75, 0]]) gs.push(new THREE.BoxGeometry(w, 0.25, d).translate(x, 381.12, z).toNonIndexed());
    for (let x = -12.6; x <= 12.6; x += 1.4) gs.push(new THREE.BoxGeometry(0.06, 1.1, 0.06).translate(x, 381.55, -10.75).toNonIndexed());
    gs.push(new THREE.BoxGeometry(26, 0.08, 0.08).translate(0, 382.12, -10.75).toNonIndexed());
    const g = mergeGeometries(gs);
    const n = g.attributes.position.count;
    const k = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { k[i * 2] = 3; k[i * 2 + 1] = 0.4; }
    g.setAttribute('aK', new THREE.BufferAttribute(k, 2));
    const deco = shadowy(new THREE.Mesh(g, facadeMat(plainMat)));
    deco.material.color.set(0xd9cfbd);
    deco.position.set(DECO.x, groundY(DECO.x, DECO.z), DECO.z);
    scene.add(deco);
  }

  // ---------- the pier ----------
  const pier = new THREE.Group();
  {
    const L = PIER.z0 - PIER.z1, W = PIER.x1 - PIER.x0, xm = (PIER.x0 + PIER.x1) / 2, zm = (PIER.z0 + PIER.z1) / 2;
    const deck = [new THREE.BoxGeometry(W, 0.6, L).translate(xm, PIER.deck - 0.3, zm)];
    const piles = [], rails = [];
    for (let z = PIER.z0 - 4; z > PIER.z1; z -= 8) for (let x = PIER.x0 + 1.2; x < PIER.x1; x += 4.2) {
      const gy = groundY(x, z), h = PIER.deck - 0.6 - Math.max(gy, -12);
      if (h > 0.2) piles.push(new THREE.CylinderGeometry(0.3, 0.34, h, 6).translate(x, PIER.deck - 0.6 - h / 2, z));
    }
    for (const x of [PIER.x0 + 0.15, PIER.x1 - 0.15]) {
      rails.push(new THREE.BoxGeometry(0.08, 0.08, L).translate(x, PIER.deck + 1.05, zm));
      for (let z = PIER.z0; z > PIER.z1; z -= 2.5) rails.push(new THREE.BoxGeometry(0.06, 1.05, 0.06).translate(x, PIER.deck + 0.52, z));
    }
    pier.add(shadowy(new THREE.Mesh(mergeGeometries(deck.map((g) => g.toNonIndexed())), plainMat(0x8f7a60, 0.9))));
    pier.add(shadowy(new THREE.Mesh(mergeGeometries(piles.map((g) => g.toNonIndexed())), plainMat(0x5d4f40, 0.95))));
    pier.add(shadowy(new THREE.Mesh(mergeGeometries(rails.map((g) => g.toNonIndexed())), plainMat(0xe8e4dc, 0.7))));
    // the arcade and a restaurant on the deck
    for (const [z, len, h, c] of [[-205, 30, 7, 0xf2f0ea], [-240, 22, 9, 0x3a6ea8], [-268, 18, 6, 0xd5463c], [-400, 34, 6.5, 0xf3eee2]]) {
      pier.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(W - 3, h, len).translate(xm, PIER.deck + h / 2, z), plainMat(c, 0.75))));
      pier.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(W - 1.6, 0.4, len + 1).translate(xm, PIER.deck + h + 0.2, z), plainMat(0xffffff, 0.6))));
    }
    scene.add(pier);
  }
  // ---------- the Ferris wheel ----------
  const wheel = new THREE.Group();          // pivots at its base (on the deck)
  const rotor = new THREE.Group();
  const gond = [];
  let legsM;
  {
    const R = WHEEL.r, hub = WHEEL.hub - PIER.deck;
    const steel = plainMat(0xf4f4f2, 0.45, { metalness: 0.3 });
    const rimG = [];
    for (const dz of [-1.1, 1.1]) {
      rimG.push(new THREE.TorusGeometry(R, 0.22, 6, 72).translate(0, 0, dz).toNonIndexed());
      rimG.push(new THREE.TorusGeometry(R * 0.93, 0.1, 5, 72).translate(0, 0, dz).toNonIndexed());
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        rimG.push(new THREE.BoxGeometry(0.09, R, 0.09).translate(0, R / 2, 0).rotateZ(a).translate(0, 0, dz).toNonIndexed());
      }
    }
    rimG.push(new THREE.CylinderGeometry(0.8, 0.8, 2.6, 10).rotateX(Math.PI / 2).toNonIndexed());
    rotor.add(shadowy(new THREE.Mesh(mergeGeometries(rimG), steel)));
    rotor.position.y = hub;
    const COLS = [0xe74c3c, 0xf1c40f, 0x2ecc71, 0x3498db, 0x9b59b6, 0xe67e22];
    for (let k = 0; k < 20; k++) {
      const g = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.7, 1.5).translate(0, -1.0, 0), plainMat(COLS[k % COLS.length], 0.6)));
      rotor.add(g);
      gond.push({ g, a: (k / 20) * Math.PI * 2 });
    }
    const legs = [];
    for (const dz of [-2.6, 2.6]) for (const sx of [-1, 1]) {
      const len = Math.hypot(hub, 7.5);
      legs.push(new THREE.BoxGeometry(0.5, len, 0.5).translate(0, len / 2, 0).rotateZ(sx * Math.atan2(7.5, hub)).translate(-sx * 7.5, 0, dz).toNonIndexed());
    }
    legsM = shadowy(new THREE.Mesh(mergeGeometries(legs), steel));
    wheel.add(legsM);
    wheel.add(rotor);
    wheel.position.set(WHEEL.x, PIER.deck, WHEEL.z);
    wheel.rotation.y = 0.12;
    scene.add(wheel);
  }

  // ---------- boats ----------
  const boats = BOATS.map((b) => {
    const g = new THREE.Group();
    const L = b.len, Wd = L * 0.34, Hh = L * 0.16;
    const hull = new THREE.BoxGeometry(L, Hh, Wd, 8, 3, 3).translate(0, Hh / 2, 0);
    const pa = hull.attributes.position;
    const cols = [];
    for (let i = 0; i < pa.count; i++) {
      let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
      const bow = smooth(0.1 * L, 0.5 * L, x);
      z *= 1 - 0.92 * bow; z *= 0.55 + 0.45 * (y / Hh);           // pointed bow, a V under
      y += 0.18 * Hh * bow * (y / Hh);
      pa.setXYZ(i, x, y, z);
      const red = y < Hh * 0.3;
      cols.push(...(red ? [0.62, 0.12, 0.1] : b.kind === 2 ? [0.18, 0.32, 0.55] : [0.95, 0.95, 0.93]));
    }
    hull.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    hull.computeVertexNormals();
    g.add(shadowy(new THREE.Mesh(hull, plainMat(0xffffff, 0.5, { vertexColors: true }))));
    if (b.kind !== 1) g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(L * (b.kind === 2 ? 0.28 : 0.35), Hh * (b.kind === 2 ? 1.3 : 0.7), Wd * 0.7).translate(-L * 0.05, Hh * (b.kind === 2 ? 1.6 : 1.3), 0), plainMat(b.kind === 2 ? 0xf2f2f2 : 0xe9eef2, 0.4))));
    if (b.kind === 1) {
      g.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, L * 1.3, 5).translate(0.05 * L, Hh + L * 0.65, 0), plainMat(0xdddddd, 0.4))));
      g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(L * 0.3, Hh * 0.45, Wd * 0.55).translate(-L * 0.12, Hh * 1.2, 0), plainMat(0xf5f5f5, 0.5))));
    }
    if (b.kind === 2) g.add(shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, L * 0.5, 4).translate(-L * 0.3, Hh + L * 0.25, 0), plainMat(0x444444, 0.6))));
    scene.add(g);
    return { g, b, y0: groundY(b.x, b.z) };
  });
  // ---------- trucks on the sand ----------
  const fleet = makeFleet(scene, VEHICLES.length, { plainMat, glowMat, shadowy });
  VEHICLES.forEach((v, i) => fleet.color(i, v.col, v.kind));
  // ---------- umbrellas ----------
  const canopy = shadowy(new THREE.InstancedMesh(new THREE.ConeGeometry(1.15, 0.38, 12, 1, true).translate(0, -0.19, 0), plainMat(0xffffff, 0.75, { side: THREE.DoubleSide }), UMBRELLAS.length));
  const pole = shadowy(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5).translate(0, 0.5, 0), plainMat(0xdedede, 0.4, { metalness: 0.5 }), UMBRELLAS.length));
  UMBRELLAS.forEach((u, i) => canopy.setColorAt(i, tmpC.set(u.col)));
  scene.add(canopy, pole);
  // ---------- lifeguard huts ----------
  const huts = LIFEGUARD.map((lg) => {
    const g = new THREE.Group();
    g.add(shadowy(new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.3, 2.6).translate(0, 2.75, 0), plainMat(lg.col, 0.75))));
    const fr = mergeGeometries([
      ...[[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]].map(([x, z]) => new THREE.BoxGeometry(0.16, 1.7, 0.16).translate(x, 0.85, z).toNonIndexed()),
      new THREE.BoxGeometry(3.5, 0.12, 3.1).translate(0, 4.1, 0).toNonIndexed(),
      new THREE.BoxGeometry(1.0, 0.08, 4.2).rotateX(-0.36).translate(0, 0.8, 3.2).toNonIndexed(),
      new THREE.CylinderGeometry(0.035, 0.035, 2.4, 5).translate(1.5, 5.2, 1.0).toNonIndexed(),
    ]);
    g.add(shadowy(new THREE.Mesh(fr, plainMat(0xf2efe8, 0.8))));
    const flag = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55).translate(0.45, 0, 0), plainMat(0xe23a2a, 0.8, { side: THREE.DoubleSide })));
    flag.position.set(1.5, 6.1, 1.0);
    g.add(flag);
    scene.add(g);
    return { g, lg, y0: groundY(lg.x, lg.z) };
  });

  // how a thing at (x, z) fares under the front (H, D, its speed c) at video time v; tp: when the toe got there
  // returns { dz (pushed toward you), dy (lifted), pitch, roll, yaw, gone }
  const fate = (x, z, W, small) => {
    const { H, D, c, v, tp, curl } = W;
    if (tp === null || v < tp) return null;
    const dt = v - tp;
    if (small) {
      // the 3 ft bore: shoved along a few metres, floated up a little, turned
      const push = Math.min(5.5, 3.2 * (1 - Math.exp(-dt / 0.9)) + 0.6 * dt);
      return { dz: push, dy: 0.45 * smooth(0, 0.5, dt), pitch: 0, roll: 0.15 * smooth(0, 0.8, dt), yaw: 0.5 * smooth(0, 1.4, dt), gone: false };
    }
    // a big one: picked up by the toe and swept up its face, tumbling, then the foam takes it
    const ride = Math.min(dt, 1.4);
    return { dz: c * ride * 0.92, dy: H * 0.42 * smooth(0, 1.1, ride), pitch: -0.9 * smooth(0, 0.8, ride), roll: 0.8 * Math.sin(dt * 2.3), yaw: 0.6 * dt, gone: dt > 1.25 };
  };
  const tReach = (z, W) => W.reachT(z);

  return {
    blds, pier, wheel, rotor,
    // W: { H, D, c, v, small, reachT(z) -> video time the toe reached z }
    frame(W) {
      const v = W.v;
      // the wheel turns; a wave over ~25 m tears it over toward the beach and carries it in
      rotor.rotation.z = -v * 0.06;
      for (const gd of gond) { gd.g.rotation.z = -rotor.rotation.z; const a = gd.a; gd.g.position.set(Math.sin(a) * WHEEL.r, Math.cos(a) * WHEEL.r, 0); }
      wheel.position.set(WHEEL.x, PIER.deck, WHEEL.z); wheel.rotation.set(0, 0.12, 0); wheel.visible = true; legsM.visible = true;
      if (W.H > 20 && W.H < 200) {
        // torn off its legs, turned side-on and rolling in toward the beach on the water, spinning as it goes
        const tp = tReach(WHEEL.z - 3, W);
        if (tp !== null) {
          const dt = v - tp, k = smooth(0, 0.7, dt);
          legsM.visible = dt < 0.25;
          const run = W.c * 0.55 * Math.max(0, dt - 0.2);
          wheel.rotation.set(0.12 * Math.sin(dt * 3), lerp(0.12, Math.PI / 2, k), 0.15 * k);
          wheel.position.set(WHEEL.x - 4 * k, PIER.deck + 4 * k + 0.25 * W.H * smooth(0, 1.2, dt) - (WHEEL.hub - PIER.deck) * 0, WHEEL.z + run);
          rotor.rotation.z = -v * 0.06 - run / WHEEL.r;
        }
      }
      // the towers: when the wall reaches one it snaps near its base and goes over toward the shore
      blds.instanceMatrix.needsUpdate = false;
      if (W.H > 300) BUILDINGS.forEach((b, k) => {
        if (b.kind !== 2) return;
        const tp = tReach(b.z - b.d / 2, W);
        let th = 0, sink = 0;
        if (tp !== null) { const dt = v - tp; th = 1.25 * Math.pow(smooth(0, 3.2, dt + 0.35), 1.6); sink = 0.12 * b.h * smooth(0.5, 3, dt); }
        e.set(th, 0, 0.25 * th * (b.seed - 0.5), 'YXZ'); q.setFromEuler(e);
        m4.compose(p.set(b.x, b.y - sink, b.z), q, sc.set(b.w, b.h + 1, b.d));
        blds.setMatrixAt(k, m4);
        blds.instanceMatrix.needsUpdate = true;
      });
      // boats
      for (const bt of boats) {
        const { b, g } = bt;
        const f = fate(b.x, b.z, { ...W, tp: tReach(b.z, W) }, W.small);
        g.visible = true;
        e.set(b.roll, b.yaw, 0, 'YXZ');
        g.position.set(b.x, bt.y0 - 0.15, b.z);
        g.rotation.set(0, b.yaw, b.roll, 'YXZ');
        if (f) {
          if (f.gone) g.visible = false;
          g.position.z += f.dz; g.position.y = Math.max(groundY(g.position.x, g.position.z), SEA) + (W.small ? 0.5 + f.dy * 0.6 : f.dy);
          g.rotation.set(f.pitch, b.yaw + f.yaw, b.roll * (W.small ? 1 - smooth(0, 0.6, v - (W.reachT(b.z) || 0)) : 1) + f.roll, 'YXZ');
        }
      }
      // trucks
      VEHICLES.forEach((veh, i) => {
        const f = fate(veh.x, veh.z, { ...W, tp: tReach(veh.z, W) }, W.small);
        let x = veh.x, z = veh.z, y = groundY(veh.x, veh.z), yaw = veh.yaw, pitch = 0, roll = 0;
        if (f) {
          if (f.gone) { fleet.set(i, hide, false); return; }
          z += f.dz; yaw += f.yaw; roll += f.roll; pitch += f.pitch;
          y = groundY(x, z) + f.dy;
        }
        e.set(pitch, yaw, roll, 'YXZ'); q.setFromEuler(e);
        m4.compose(p.set(x, y, z), q, sc.set(1, 1, 1));
        fleet.set(i, m4, false);
      });
      fleet.commit();
      // umbrellas: knocked flat and carried
      UMBRELLAS.forEach((u, i) => {
        const tp = tReach(u.z, W);
        let x = u.x, z = u.z, tilt = u.tilt, rz = 0, y = groundY(u.x, u.z);
        if (tp !== null) {
          const dt = v - tp;
          if (!W.small && dt > 0.5) { canopy.setMatrixAt(i, hide); pole.setMatrixAt(i, hide); return; }
          tilt = u.tilt - 1.45 * smooth(0, 0.35, dt); z += (W.small ? 2.5 : 8) * smooth(0, 1.2, dt); y += 0.5 * smooth(0, 0.5, dt);
          rz = 0.4 * smooth(0, 0.6, dt) * (u.seed - 0.5);
        }
        e.set(tilt, u.seed * 6.28, rz, 'YXZ'); q.setFromEuler(e);
        m4.compose(p.set(x, y, z), q, sc.set(1, u.h, 1));
        pole.setMatrixAt(i, m4);
        const top = new THREE.Vector3(0, u.h, 0).applyQuaternion(q);
        m4.compose(p.set(x + top.x, y + top.y + 0.02, z + top.z), q, sc.set(1, 1, 1));
        canopy.setMatrixAt(i, m4);
      });
      canopy.instanceMatrix.needsUpdate = true; pole.instanceMatrix.needsUpdate = true;
      // huts
      for (const h of huts) {
        const f = fate(h.lg.x, h.lg.z, { ...W, tp: tReach(h.lg.z, W) }, W.small);
        h.g.visible = true;
        h.g.position.set(h.lg.x, h.y0, h.lg.z); h.g.rotation.set(0, h.lg.yaw, 0);
        h.flagWave = Math.sin(v * 7) * 0.3;
        if (f && !W.small) {
          if (f.gone) h.g.visible = false;
          h.g.position.z += f.dz; h.g.position.y += f.dy; h.g.rotation.set(f.pitch, h.lg.yaw + f.yaw, f.roll);
        }
      }
    },
  };
}
