// Everything on wheels, and the market: all of it keeps going with you when the ground stops (physics.mjs).
//  - cars: the road grabs the tyres (the east end dips), the tread is ground off and the tyres burst within a few
//    hundredths of a second; they slide on their rims and bellies (sparks from every wheel), slowly turning. One in the
//    left lanes hits a traffic island at B.flip and flips end over end. At the end of the avenue every car hits the bollard
//    line: it shears the bollards, loses a third of its speed and cartwheels back past you.
//  - the red bus: edging right as it pulled away, the station's stair tower takes its front off at B.bus (it folds back,
//    the windows burst, the pieces stay with the tower and race past): it loses most of its lead and slides back past you.
//  - the blue coach far ahead and the cars in the right lanes slide all the way and burst against the tower's base first.
//  - the train (bright yellow): skids along the viaduct beside you (sparks under every wheel); the line ends at a terminus
//    wall: its cars burst through it one by one, fly on over the right lanes and land ahead in plain view, skidding on.
//  - the market stalls and the rental scooters slide with you until the planters and the bike rack stop them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFleet } from './cars.js';
import { makeBus } from './bus.js';
import { CARS, BUS, BUS_HIT, busPath, COACH, coachZ, COACH_HIT, TRAIN, trainFront, trainCarFree, TRAIN_BRIDGE, BRIDGE, D_END, VIA, STALLS, SCOOT, TRAIN_LEAVE, TRAIN_FALL, STALL_HIT, SCOOT_HIT } from './layout.js';
import { S, drift, DEC, V0, D_TOWER, speed } from './timeline.js';
import { rng, clamp, smooth, lerp } from './util.js';

const G = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler(0, 0, 0, 'YXZ');
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// ---------------- sparks: short glowing streaks, additive, billboarded along their direction ----------------
export function makeSparks(scene, n) {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const off = new Float32Array(n * 4), dir = new Float32Array(n * 4);
  geo.setAttribute('aP', new THREE.InstancedBufferAttribute(off, 4));     // xyz, width
  geo.setAttribute('aD', new THREE.InstancedBufferAttribute(dir, 4));     // xyz (length included), brightness
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aP; attribute vec4 aD; varying float vB; varying vec2 vU;
      void main() {
        vec3 a = aP.xyz, d = aD.xyz;
        vec3 mid = a + d * position.y;
        vec3 toCam = normalize(cameraPosition - mid);
        vec3 side = normalize(cross(d + vec3(1e-5), toCam));
        vec3 wp = mid + side * position.x * aP.w;
        vB = aD.w; vU = vec2(position.x * 2.0, position.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vB; varying vec2 vU;
      void main() {
        float a = (1.0 - vU.x * vU.x) * (1.0 - vU.y * 0.85);
        gl_FragColor = vec4(vec3(1.0, 0.62, 0.22) * vB * a + vec3(1.0, 0.9, 0.7) * vB * a * a * 0.8, 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false; mesh.castShadow = false;
  scene.add(mesh);
  let k = 0;
  return {
    mesh,
    begin() { k = 0; },
    // one streak from (x, y, z) along (dx, dy, dz), width w, brightness b
    add(x, y, z, dx, dy, dz, w, b) { if (k >= n) return; off.set([x, y, z, w], k * 4); dir.set([dx, dy, dz, b], k * 4); k++; },
    // a spray of sparks thrown back from a grinding contact (seeded flicker)
    spray(id, v, x, y, z, I = 1, count = 4, back = 1) {
      for (let j = 0; j < count; j++) {
        const ph = (v * (5.3 + (j % 3)) + id * 0.618 + j * 0.37) % 1;
        const h = Math.sin(id * 12.9898 + j * 78.233 + Math.floor(v * 5.3 + id * 0.618 + j * 0.37) * 3.1) * 43758.5453 % 1;
        const r = (h + 1) % 1;
        const L = (0.4 + 1.6 * r) * back * (1 - ph * 0.6);
        this.add(x + (r - 0.5) * 0.3, y + 0.1 + ph * 0.45, z + ph * 1.6 * back, (r - 0.5) * 0.7, 0.15 + 0.8 * r * (1 - ph), L * 2.2, 0.08 + 0.09 * r, I * (1 - ph) * (5 + 6 * r));
      }
    },
    commit() { for (let i = k; i < n; i++) { off.set([0, -100, 0, 0], i * 4); dir.set([0, 0, 0, 0], i * 4); } geo.attributes.aP.needsUpdate = true; geo.attributes.aD.needsUpdate = true; mesh.count = n; },
  };
}

// ---------------- the train cars ----------------
function makeTrainMesh(scene, ctx) {
  const L = TRAIN.carL - 0.6, H = 3.6, W = 2.9;
  const body = G([new THREE.BoxGeometry(W, H - 0.5, L).translate(0, 0.55 + (H - 0.5) / 2, 0), new THREE.BoxGeometry(W - 0.3, 0.3, L - 0.4).translate(0, H + 0.2, 0)]);
  const stripe = G([...[-1, 1].map((s) => new THREE.BoxGeometry(0.04, 0.22, L).translate(s * (W / 2 + 0.01), 1.15, 0))]);
  const wins = G([...[-1, 1].map((s) => new THREE.BoxGeometry(0.04, 1.05, L - 2.2).translate(s * (W / 2 + 0.015), 2.45, 0)), new THREE.BoxGeometry(W - 0.6, 1.2, 0.04).translate(0, 2.5, -L / 2 - 0.02)]);
  const under = G([new THREE.BoxGeometry(W - 0.5, 0.6, L - 1).translate(0, 0.45, 0), ...[-1, 1].flatMap((s) => [-1, 1].map((sd) => new THREE.CylinderGeometry(0.42, 0.42, W - 0.4, 12).rotateZ(Math.PI / 2).translate(0, 0.42, s * (L / 2 - 2.6) + sd * 1.1)))]);
  const n = TRAIN.cars;
  const mk = (g, mat) => { const m = new THREE.InstancedMesh(g, mat, n); ctx.shadowy(m); scene.add(m); return m; };
  const winMat = new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.1, metalness: 0.3 });
  const nose = G([new THREE.BoxGeometry(W + 0.02, 0.5, 0.05).translate(0, 1.05, -L / 2 - 0.03), ...[-0.9, 0.9].map((x) => new THREE.BoxGeometry(0.35, 0.2, 0.05).translate(x, 1.6, -L / 2 - 0.04))]);
  const stripe2 = G([...[-1, 1].map((s) => new THREE.BoxGeometry(0.045, 0.5, L).translate(s * (W / 2 + 0.012), 1.75, 0))]);
  return { L, H, W, parts: [mk(body, ctx.plainMat(0xf2c418, 0.4, { metalness: 0.15 })), mk(stripe, ctx.plainMat(0xd0241a, 0.5)), mk(stripe2, ctx.plainMat(0xd0241a, 0.5)), mk(wins, winMat), mk(under, ctx.plainMat(0x1c1d20, 0.8)), mk(nose, new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5.6, 4.8) }))], winMat };
}

// ---------------- a market stall: a wooden table with crates of fruit and a striped canopy ----------------
function makeStallMesh(ctx, canopy) {
  const g = new THREE.Group();
  const wood = ctx.plainMat(0x7a5634, 0.85), fruitC = [0xe8a020, 0xd23a20, 0x5aa02a, 0xf0d040][canopy % 4];
  g.add(new THREE.Mesh(G([new THREE.BoxGeometry(2.0, 0.08, 1.2).translate(0, 0.85, 0), ...[-0.9, 0.9].flatMap((x) => [-0.5, 0.5].map((z) => new THREE.BoxGeometry(0.07, 0.85, 0.07).translate(x, 0.42, z))),
    ...[-0.9, 0.9].map((x) => new THREE.BoxGeometry(0.06, 1.5, 0.06).translate(x, 1.6, -0.5))]), wood));
  g.add(new THREE.Mesh(G([0, 1, 2].map((i) => new THREE.BoxGeometry(0.55, 0.22, 0.45).translate(-0.62 + i * 0.62, 1.0, 0.05))), ctx.plainMat(0x9a7a4a, 0.8)));
  g.add(new THREE.Mesh(G([0, 1, 2].flatMap((i) => [0, 1, 2, 3].map((j) => new THREE.SphereGeometry(0.075, 6, 5).translate(-0.8 + i * 0.62 + (j % 2) * 0.2, 1.14, -0.08 + Math.floor(j / 2) * 0.18)))), ctx.plainMat(fruitC, 0.6)));
  const can = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.6, 6, 1).rotateX(-Math.PI / 2 + 0.25).translate(0, 2.25, 0), new THREE.MeshStandardMaterial({ color: [0xd82a2a, 0x2a6ad8, 0x2aa04a][canopy % 3], roughness: 0.8, side: THREE.DoubleSide }));
  g.add(can);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  return { g, can };
}
function makeScootMesh(ctx, bike) {
  const g = new THREE.Group();
  const frame = ctx.plainMat(bike ? 0x2a8a4a : 0x1a1a1c, 0.5, { metalness: 0.4 });
  const parts = bike ? [
    new THREE.TorusGeometry(0.34, 0.035, 6, 16).rotateY(Math.PI / 2).translate(0, 0.36, -0.52), new THREE.TorusGeometry(0.34, 0.035, 6, 16).rotateY(Math.PI / 2).translate(0, 0.36, 0.52),
    new THREE.BoxGeometry(0.05, 0.05, 1.0).rotateX(0.4).translate(0, 0.7, 0), new THREE.BoxGeometry(0.05, 0.6, 0.05).translate(0, 0.7, -0.45), new THREE.BoxGeometry(0.5, 0.04, 0.04).translate(0, 1.0, -0.45),
    new THREE.BoxGeometry(0.16, 0.06, 0.25).translate(0, 0.95, 0.25),
  ] : [
    new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10).rotateZ(Math.PI / 2).translate(0, 0.1, -0.45), new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10).rotateZ(Math.PI / 2).translate(0, 0.1, 0.4),
    new THREE.BoxGeometry(0.16, 0.06, 0.9).translate(0, 0.14, 0), new THREE.BoxGeometry(0.04, 1.0, 0.04).rotateX(-0.15).translate(0, 0.62, -0.48), new THREE.BoxGeometry(0.46, 0.04, 0.04).translate(0, 1.1, -0.55),
  ];
  g.add(new THREE.Mesh(G(parts), frame));
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return g;
}

export function makeVehicles(scene, ctx) {
  const group = new THREE.Group();
  scene.add(group);
  const sparks = makeSparks(group, 2600);
  // ---- cars ----
  const fleet = makeFleet(group, CARS.length, ctx);
  CARS.forEach((c, i) => fleet.color(i, c.col, c.kind));
  // a car's state in your frame at story time s
  const carAt = (c, s) => {
    let z = c.z + drift(s, c.a, c.u0);
    let x = c.x, y = 0, yaw = (c.dir === -1 ? 0 : Math.PI) + c.yawRate * s, pitch = 0, roll = 0;
    // the east end dips as the road grabs the tyres; they burst; it settles on its rims
    const burst = 0.02 + 0.05 * c.seed;
    const dive = 0.08 * smooth(0, 0.03, s) * (1 - 0.6 * smooth(burst, burst + 0.08, s));
    y -= 0.17 * smooth(burst, burst + 0.04, s);
    pitch = c.dir === -1 ? dive : -dive;    // (rotation about x: east end down)
    let hit = -1;
    if (c.tower && s > c.hitS) {
      // it bursts against the tower's base: stopped dead there (it now comes at you with the tower), folded up
      const t = s - c.hitS;
      hit = t;
      z = S(s) - D_TOWER + c.len * 0.3;
      y += 0.4 * Math.sin(Math.min(Math.PI, t * 40)) + 0.6 * smooth(0, 0.02, t);
      pitch += (c.dir === -1 ? -1 : 1) * 0.5 * smooth(0, 0.03, t);
      roll += (c.seed - 0.5) * 0.8 * smooth(0, 0.04, t);
      return { x, y, z, yaw, pitch, roll, hit, crushed: 1 };
    }
    let dent = 0;
    if (s > c.hitS) {
      let t = s - c.hitS;
      hit = t;
      const dv = c.prom ? 20 + 8 * c.seed : c.island ? 26 + 4 * c.seed : 40 + 40 * c.seed;   // speed lost in the hit (m/s): it shears what it hits and flies on
      // (a van on the promenade: it snaps the steel post, its front folds, and it goes up, end over end, out to the right)
      z += dv * t;
      if (c.prom) x = Math.min(9.4, x + (5 + 3 * c.seed) * t);
      const up = c.prom ? 8 + 3 * c.seed : c.island ? 10 + 3 * c.seed : 8 + 5 * c.seed;      // (high enough to show over the crowd)
      const T = 2 * up / 9.81;                                     // time in the air
      const rate = c.prom ? 3.4 + c.seed : c.island ? 3.8 + c.seed : 3 + 3 * c.seed;
      if (c.prom) dent = 1;
      const sgn = c.dir === -1 ? -1 : 1;
      if (t < T) {
        y += up * t - 4.9 * t * t;
        pitch += sgn * rate * t;                                   // end over end (its east end comes up first)
        roll += (c.seed - 0.5) * 2.5 * t;
      } else {
        // down again on its roof (or back on its wheels), sliding back at the same speed, sparks from it
        const flips = Math.round(rate * T / Math.PI);
        pitch += sgn * flips * Math.PI;
        roll += Math.round((c.seed - 0.5) * 2.5 * T / Math.PI) * Math.PI;
        y += (flips % 2 ? 1.45 : 0.17) + 0.25 * Math.max(0, Math.sin(Math.min(Math.PI, (t - T) * 9))) * Math.exp(-(t - T) * 4);
      }
    }
    return { x, y, z, yaw, pitch, roll, hit, dent };
  };
  // ---- the red bus, and the blue coach far ahead ----
  const bus = makeBus(group);
  const coach = makeBus(group, { color: 0x1f5fc0 });
  // pieces: the bus's front (left with the stair tower, racing past), wreckage thrown off at the tower
  const BR = rng(717);
  const BITS = [];
  for (let k = 0; k < 26; k++) BITS.push({ s0: BUS_HIT, x: BUS.x + BUS.vx * BUS_HIT + 0.8 + BR() * 1.4, y: 0.4 + BR() * 2.6, zf: -1, vx: (BR() - 0.3) * 6, vy: 1 + BR() * 5, vz: (BR() - 0.5) * 8, sz: 0.25 + BR() * 0.6, col: BR() < 0.5 ? 0 : 1, rx: BR(), ry: BR(), pin: 1 });
  const bitM = [new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat(0xb81c20, 0.5), BITS.length), new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat(0x18191c, 0.6), BITS.length)];
  for (const m of bitM) { ctx.shadowy(m); group.add(m); }
  // ---- the terminus wall at the end of the line (fixed: it comes at you like the ground) ----
  const wallM = ctx.plainMat(0xbdb8ae, 0.85);
  const wallWhole = new THREE.Mesh(G([new THREE.BoxGeometry(VIA.w, 4.6, 1.2).translate(0, VIA.y1 + 2.3, 0), new THREE.BoxGeometry(VIA.w + 0.6, 0.4, 1.5).translate(0, VIA.y1 + 4.8, 0)]), wallM);
  const wallBroken = new THREE.Mesh(G([new THREE.BoxGeometry(2.2, 1.6, 1.2).translate(-3.4, VIA.y1 + 0.8, 0), new THREE.BoxGeometry(2.6, 3.4, 1.2).translate(3.2, VIA.y1 + 1.7, 0), new THREE.BoxGeometry(1.0, 0.7, 1.2).translate(0.2, VIA.y1 + 0.35, 0)]), wallM);
  const buffers = new THREE.Mesh(G([-2.1, 2.1].map((x) => new THREE.BoxGeometry(1.6, 1.1, 0.8).translate(x, VIA.y1 + 0.6, 1.0))), ctx.plainMat(0xe0b020, 0.5));
  for (const m of [wallWhole, wallBroken, buffers]) { ctx.shadowy(m); group.add(m); }
  // ---- fruit from the stalls ----
  const FR = rng(909);
  const FRUIT = []; STALLS.forEach((st, i) => { for (let k = 0; k < 14; k++) FRUIT.push({ i, dx: (FR() - 0.5) * 1.6, vy: 2 + FR() * 6, vx: (FR() - 0.5) * 3, vz: 20 + FR() * 60, col: [0xe8a020, 0xd23a20, 0x5aa02a, 0xf0d040][(i + k) % 4] }); });
  const fruitM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), ctx.plainMat(0xffffff, 0.6), FRUIT.length);
  FRUIT.forEach((f, k) => fruitM.setColorAt(k, new THREE.Color(f.col)));
  ctx.shadowy(fruitM); group.add(fruitM);
  // ---- the train ----
  const train = makeTrainMesh(group, ctx);
  const carLeave = TRAIN_LEAVE;
  const trainCar = (k, s) => {
    const sl = carLeave[k], sb = TRAIN_BRIDGE[k];
    const L = train.L;
    if (s <= sl) { const f = trainCarFree(k, s); return { x: TRAIN.x, y: TRAIN.y, z: f.z, pitch: 0, roll: 0, yaw: 0, air: 0, land: -1, sz: 1 }; }
    if (s <= sb) {
      // flying on, falling: it bursts through the wall (a jolt: it banks and dips its nose), then glides
      const f = trainCarFree(k, s), t = f.t;
      return { x: TRAIN.x + (k % 2 ? 0.3 : -0.3) * smooth(0, 1, t), y: f.y, z: f.z, pitch: -0.06 * smooth(0, 0.1, t) - 0.02 * t, roll: (k % 2 ? 1 : -1) * (0.14 * smooth(0, 0.07, t) + 0.04 * t), yaw: (k % 2 ? 1 : -1) * 0.04 * t, air: 1, land: -1, sz: 1 };
    }
    // the road bridge stops it dead: crushed against its face (or the wreck before it), it now comes at you with the bridge,
    // sagging and dropping to the road
    const f = trainCarFree(k, sb), t = s - sb;
    const face = S(s) - (BRIDGE.D - k * TRAIN.carL * 0.55);
    const yd = Math.max(0, f.y - 4.905 * t * t);
    return { x: TRAIN.x + (k % 2 ? 0.6 : -0.5), y: yd, z: face + L * 0.55 / 2, pitch: -0.22 * smooth(0, 0.08, t) * (k === 0 ? 1 : 0.5), roll: (k % 2 ? 1 : -1) * 0.25 * smooth(0, 0.1, t), yaw: (k % 2 ? 1 : -1) * 0.3 * smooth(0, 0.06, t), air: 0, land: t, sz: 0.55, hitT: t };
  };
  // chunks of the curve's parapet, thrown on with the cars (they keep most of the train's speed)
  const CR = rng(313);
  const CHUNKS = Array.from({ length: 48 }, (_, i) => ({ k: i % TRAIN.cars, vx: -2 - CR() * 6, vy: 1 + CR() * 6, uz: 10 + CR() * 25, sz: 0.3 + CR() * 0.7, rx: CR() - 0.5, ry: CR() - 0.5, rz: CR() - 0.5 }));
  const chunkM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat(0xa9a69e, 0.9), CHUNKS.length);
  ctx.shadowy(chunkM); group.add(chunkM);
  // chunks of the bridge's deck and parapet knocked off by each car (they stay with the bridge: they come at you with it)
  // pieces off each van at its pole: panels in its colour, dark parts (bumper, wheels, seats), its load (boxes)
  const VR = rng(4242), VANC = CARS.filter((c) => c.prom);
  const VCH = VANC.flatMap((c, vi) => Array.from({ length: 20 }, (_, k) => ({ c, col: k % 3, x: c.x + (VR() - 0.5) * 1.8, y: 0.4 + VR() * 1.6, vy: 1 + VR() * 4, vx: 1 + VR() * 6, back: 18 + VR() * 30, sz: 0.15 + Math.pow(VR(), 1.5) * 0.45, rx: VR() - 0.5, ry: VR() - 0.5 })));
  const vchM = [0, 1, 2].map((k) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat([0xe4e2dc, 0x1c1d20, 0xb08850][k], [0.5, 0.8, 0.9][k]), VCH.length); ctx.shadowy(m); group.add(m); return m; });
  const postG = new THREE.CylinderGeometry(0.25, 0.25, 2.95, 16);
  const postBG = G([0.35, 1.15, 1.95].map((y) => new THREE.CylinderGeometry(0.256, 0.256, 0.28, 16).translate(0, y - 1.475, 0)).concat([new THREE.CylinderGeometry(0.2, 0.256, 0.14, 16).translate(0, 1.54, 0)]));
  const postM = [new THREE.InstancedMesh(postG, ctx.plainMat(0xf0c020, 0.45, { metalness: 0.3 }), VANC.length), new THREE.InstancedMesh(postBG, ctx.plainMat(0x141414, 0.6), VANC.length)];
  for (const m of postM) { ctx.shadowy(m); group.add(m); }
  const BCH = Array.from({ length: 60 }, (_, i) => ({ k: i % TRAIN.cars, x: TRAIN.x - 2.5 + CR() * 5, y: 7 + CR() * 2.2, vy: -1 + CR() * 6, vx: (CR() - 0.5) * 8, back: 8 + CR() * 30, sz: 0.35 + CR() * 0.9, rx: CR() - 0.5, ry: CR() - 0.5 }));
  const bchM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), ctx.plainMat(0xa8a296, 0.9), BCH.length);
  ctx.shadowy(bchM); group.add(bchM);
  // ---- stalls and scooters ----
  const stalls = STALLS.map((st) => ({ ...st, ...makeStallMesh(ctx, st.canopy) }));
  for (const st of stalls) group.add(st.g);
  const stallHitS = STALL_HIT;
  const scoots = SCOOT.map((sc) => ({ ...sc, g: makeScootMesh(ctx, sc.bike) }));
  for (const sc of scoots) group.add(sc.g);
  const scootHitS = SCOOT_HIT;

  const busEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const state = { busHit: false };
  return {
    objects: [group],
    sparks, carAt, trainCar, carLeave, stallHitS, scootHitS,
    frame(v, s) {
      sparks.begin();
      // ---- cars ----
      CARS.forEach((c, i) => {
        const r = carAt(c, s);
        e.set(r.pitch, r.yaw, r.roll, 'YXZ');
        q.setFromEuler(e);
        m4.compose(p.set(r.x, r.y, r.z), q, one.set(1, r.crushed ? 0.75 : r.dent ? 0.9 : 1, r.crushed ? 0.42 : r.dent ? 0.72 : 1));
        one.set(1, 1, 1);
        fleet.set(i, m4, s < 0.05);
        if (r.crushed && r.hit < 0.05) for (let j = 0; j < 6; j++) sparks.spray(1200 + i * 7 + j, v, r.x + (j - 2.5) * 0.4, 0.4 + j * 0.25, r.z - 1.5, 3 * (1 - r.hit / 0.05), 4, 3);
        // sparks from the rims while it slides on the road (none while it flies)
        if (s > 0.03 && r.y < 0.05 && r.z > -160 && !r.crushed) {
          const half = c.len / 2 - 0.8, I = smooth(0.02, 0.08, s);
          for (const [sx, sz] of [[-0.8, -half], [0.8, -half], [-0.8, half], [0.8, half]]) {
            const cy = Math.cos(r.yaw), sy = Math.sin(r.yaw);
            sparks.spray(i * 4 + (sx > 0 ? 1 : 0) + (sz > 0 ? 2 : 0), v, r.x + sx * cy + sz * sy, 0.05, r.z - sx * sy + sz * cy, I * 0.8, 2, 1);
          }
        }
        if (!r.crushed && r.hit >= 0 && r.hit < 0.06) for (let j = 0; j < 3; j++) sparks.spray(900 + i * 7 + j, v, r.x, 0.5 + j * 0.2, r.z - c.len / 2, 1.1 * (1 - r.hit / 0.06), 3, 1.8);
      });
      fleet.commit();
      // ---- the red bus ----
      {
        const b = busPath(s);
        const t = b.hit > 0 ? b.hit : 0;
        // after the hit it tips a little toward the way it is thrown, sliding on its belly
        let y = 3.15 - 0.2 * smooth(0.03, 0.08, Math.max(0, s)), roll = 0.12 * smooth(0, 0.3, t), pitch = 0.035 * smooth(0, 0.03, s) * (1 - smooth(0.05, 0.12, s)) - 0.06 * smooth(0, 0.05, t);
        const yaw = b.yaw, z = b.z, x = b.x;
        bus.group.position.set(x, y, z);
        busEuler.set(pitch, yaw, roll, 'YXZ');
        bus.group.quaternion.setFromEuler(busEuler);
        bus.uCrush.value = smooth(0, 0.012, t);
        const hitNow = s > BUS_HIT;
        if (hitNow !== state.busHit) { state.busHit = hitNow; bus.glassM.color.setHex(hitNow ? 0x050607 : 0x141b22); bus.glassM.emissiveIntensity = hitNow ? 0 : 0.02; bus.glassM.roughness = hitNow ? 0.9 : 0.08; }
        if (s > 0.04) {
          const cy = Math.cos(yaw), sy = Math.sin(yaw);
          for (const [sx, sz] of [[-1.15, -3.7], [1.15, -3.7], [-1.15, 3.5], [1.15, 3.5]]) sparks.spray(500 + sx * 3 + sz, v, x + sx * cy + sz * sy, 0.05, z - sx * sy + sz * cy, 0.8 + 0.4 * smooth(0, 0.1, t), 2, 1.2);
        }
        if (t > 0 && t < 0.06) for (let j = 0; j < 8; j++) sparks.spray(540 + j, v, x + 1.4, 0.4 + (j % 4) * 0.6, z - 6.6, 1.6 * (1 - t / 0.06), 2, 2);
      }
      // ---- the blue coach: it slides the whole way and bursts against the tower's base ----
      {
        const hit = s > COACH_HIT, t = hit ? s - COACH_HIT : 0;
        const z = hit ? S(s) - D_TOWER + COACH.L / 2 * 0.85 : coachZ(s);
        const y = 3.15 - 0.2 * smooth(0.03, 0.08, Math.max(0, s)) + 0.5 * smooth(0, 0.02, t);
        coach.group.position.set(COACH.x, y, z);
        busEuler.set(-0.08 * smooth(0, 0.03, t), 0.1 * smooth(0, 0.05, t), 0.06 * smooth(0, 0.05, t), 'YXZ');
        coach.group.quaternion.setFromEuler(busEuler);
        coach.uCrush.value = smooth(0, 0.015, t);
        coach.glassM.color.setHex(s > 0.004 ? 0x050607 : 0x141b22);
        if (s > 0.04 && !hit) for (const [sx, sz] of [[-1.15, -3.7], [1.15, -3.7], [-1.15, 3.5], [1.15, 3.5]]) sparks.spray(560 + sx * 3 + sz, v, COACH.x + sx, 0.05, z + sz, 1.0, 3, 1.2);
        if (hit && t < 0.06) for (let j = 0; j < 20; j++) sparks.spray(580 + j, v, COACH.x - 1.2 + (j % 5) * 0.6, 0.4 + (j % 7) * 0.45, z - 4, 5 * (1 - t / 0.06), 4, 3.5);
      }
      // the bus's front pieces: left with the stair tower (fixed), so they race past you like the ground
      BITS.forEach((bt, k) => {
        const t = s - bt.s0;
        for (const m of bitM) m.setMatrixAt(k, m4.makeScale(0, 0, 0));
        if (t <= 0) return;
        const y = bt.y + bt.vy * t - 4.9 * t * t;
        if (y < 0.05) return;
        const zf = busPath(bt.s0).z - BUS.L / 2 + 1.0;
        const z = zf + (S(s) - S(bt.s0)) + bt.vz * t;
        q.setFromEuler(e.set(bt.rx * 20 * t, bt.ry * 20 * t, 0));
        m4.compose(p.set(bt.x + bt.vx * t, y, z), q, one.set(bt.sz * 1.6, bt.sz, bt.sz * 0.4));
        one.set(1, 1, 1);
        bitM[bt.col].setMatrixAt(k, m4);
      });
      for (const m of bitM) m.instanceMatrix.needsUpdate = true;
      // the terminus wall: whole until the front car reaches it, broken after
      {
        const zw = S(s) - D_END - 0.6, broken = s > TRAIN_LEAVE[0];
        wallWhole.visible = !broken; wallBroken.visible = broken; buffers.visible = !broken;
        for (const m of [wallWhole, wallBroken, buffers]) m.position.set(VIA.x, 0, zw);
      }
      // ---- the train ----
      for (let k = 0; k < TRAIN.cars; k++) {
        const r = trainCar(k, s);
        e.set(r.pitch, r.yaw, r.roll, 'YXZ');
        q.setFromEuler(e);
        m4.compose(p.set(r.x, r.y, r.z), q, one.set(1, r.sz < 1 ? 0.85 : 1, r.sz));
        one.set(1, 1, 1);
        for (const part of train.parts) part.setMatrixAt(k, m4);
        if (r.hitT !== undefined && r.hitT < 0.07) for (let j = 0; j < 16; j++) sparks.spray(1400 + k * 20 + j, v, r.x - 1.4 + (j % 4) * 0.9, r.y + 0.3 + (j % 5) * 0.7, r.z - train.L * 0.27, 4 * (1 - r.hitT / 0.07), 4, 3);
        // wheels skidding on the rails, then the belly on the road
        if ((r.air === 0 && r.land < 0) || (r.land >= 0 && r.y < 0.2)) {
          for (const dz of [-train.L / 2 + 2.6, train.L / 2 - 2.6]) for (const sx of [-1.2, 1.2]) sparks.spray(700 + k * 8 + (dz > 0 ? 4 : 0) + (sx > 0 ? 1 : 0), v, r.x + sx, r.y + 0.1, r.z + dz, r.land >= 0 ? 2.2 : 1.0, r.land >= 0 ? 5 : 2, r.land >= 0 ? 2 : 1);
        }
      }
      for (const part of train.parts) part.instanceMatrix.needsUpdate = true;
      // the burst at each car leaving the track: sparks and chunks of the parapet thrown on with it
      for (let k = 0; k < TRAIN.cars; k++) {
        const t = s - carLeave[k];
        if (t > -0.005 && t < 0.09) { const r = trainCar(k, s); for (let j = 0; j < 10; j++) sparks.spray(760 + k * 12 + j, v, r.x - 1.5 + (j % 3) * 1.5, r.y + 0.2, r.z - train.L / 2 + j * 1.7, 4 * (1 - t / 0.09), 3, 2.5); }
      }
      CHUNKS.forEach((c, i) => {
        const t = s - carLeave[c.k];
        if (t < 0) { chunkM.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
        const z0 = trainFront(carLeave[c.k]) + c.k * TRAIN.carL + 2;
        const y = TRAIN.y - 0.3 + c.vy * t - 4.9 * t * t;
        if (y < 0.1) { chunkM.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
        q.setFromEuler(e.set(c.rx * t * 10, c.ry * t * 10, c.rz * t * 10));
        m4.compose(p.set(TRAIN.x - 2.2 + c.vx * t, y, z0 - c.uz * t - 0.5 * DEC * t * t), q, one.set(c.sz, c.sz * 0.6, c.sz * 1.4));
        chunkM.setMatrixAt(i, m4);
      });
      chunkM.instanceMatrix.needsUpdate = true;
      BCH.forEach((c, i) => {
        const t = s - TRAIN_BRIDGE[c.k];
        const y = c.y + c.vy * t - 4.9 * t * t;
        if (t <= 0 || y < 0.1) { bchM.setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
        q.setFromEuler(e.set(c.rx * 14 * t, c.ry * 14 * t, 0));
        m4.compose(p.set(c.x + c.vx * t, y, S(s) - BRIDGE.D + c.back * t), q, one.set(c.sz * 1.4, c.sz * 0.7, c.sz));
        one.set(1, 1, 1);
        bchM.setMatrixAt(i, m4);
      });
      bchM.instanceMatrix.needsUpdate = true;
      for (const m of vchM) m.count = VCH.length;
      VCH.forEach((d, i) => {
        const t = s - d.c.hitS;
        const y = d.y + d.vy * t - 4.9 * t * t;
        for (let k = 0; k < 3; k++) if (k !== d.col) vchM[k].setMatrixAt(i, m4.makeScale(0, 0, 0));
        if (t <= 0 || y < 0.05) { vchM[d.col].setMatrixAt(i, m4.makeScale(0, 0, 0)); return; }
        q.setFromEuler(e.set(d.rx * 16 * t, d.ry * 16 * t, 0));
        m4.compose(p.set(d.x + d.vx * t, y, S(d.c.hitS) - d.c.poleD + d.back * t), q, one.set(d.sz * 1.3, d.sz * 0.5, d.sz));
        one.set(1, 1, 1);
        vchM[d.col].setMatrixAt(i, m4);
      });
      for (const m of vchM) m.instanceMatrix.needsUpdate = true;
      VANC.forEach((c, i) => {
        // standing until the van reaches it; then the top (above its stump) is snapped off and thrown back with the van, tumbling
        const t = s - c.hitS;
        if (t <= 0) { q.identity(); m4.compose(p.set(c.x, 0.45 + 1.475, S(s) - c.poleD), q, one); }
        else {
          const T = 2 * 6 / 9.81, ty = Math.min(t, T);
          const y = Math.max(0.3, 1.92 + 6 * ty - 4.9 * ty * ty);
          q.setFromEuler(e.set(-Math.min(Math.PI / 2 + 0.6 * Math.min(1, t * 3), 7 * t), 0, (c.seed - 0.5) * 2 * Math.min(t, 0.4)));
          m4.compose(p.set(c.x + 3 * Math.min(t, 1.2), y, S(c.hitS) - c.poleD + (16 + 6 * c.seed) * t), q, one);
        }
        for (const m of postM) m.setMatrixAt(i, m4);
      });
      for (const m of postM) m.instanceMatrix.needsUpdate = true;
      train.winMat.color.setHex(s > 0.004 ? 0x0a0c0e : 0x223040);
      // ---- stalls ----
      stalls.forEach((st, i) => {
        const hs = stallHitS[i];
        let z = st.z + drift(s, 0.55 * 9.81), y = 0, rx = 0, rz = 0, yaw = st.yaw;
        const tip = smooth(0, 0.25, s) * 0.12;           // the table's legs catch: it leans east a little
        rx = -tip;
        if (s > hs) {
          const t = s - hs;
          z += 140 * t;
          y = Math.max(0, 8 * t - 4.9 * t * t);
          rx -= 6 * t; rz = (st.seed - 0.5) * 6 * t;
          yaw += (st.seed - 0.5) * 3 * t;
        }
        st.g.position.set(st.x, y, z);
        st.g.rotation.set(rx, yaw, rz, 'YXZ');
        // the canopy: torn off at the hit, gone with the wind
        st.can.visible = s < hs + 0.01;
        if (s > hs && s < hs + 0.06) for (let j = 0; j < 4; j++) sparks.spray(800 + i * 5 + j, v, st.x, 0.9, z - 1, 0.6, 2, 0.5);
      });
      FRUIT.forEach((f, k) => {
        const hs = stallHitS[f.i], st = stalls[f.i], t = s - hs;
        if (t <= 0) { m4.compose(p.set(st.g.position.x + f.dx * 0.6, 1.14, st.g.position.z + (k % 2) * 0.15), q.identity(), one); fruitM.setMatrixAt(k, m4); return; }
        const y = 1.1 + f.vy * t - 4.9 * t * t;
        if (y < 0.05) { fruitM.setMatrixAt(k, m4.makeScale(0, 0, 0)); return; }
        m4.compose(p.set(st.x + f.dx + f.vx * t, y, st.z + drift(hs, 0.55 * 9.81) + f.vz * t), q.identity(), one);
        fruitM.setMatrixAt(k, m4);
      });
      fruitM.instanceMatrix.needsUpdate = true;
      // ---- scooters ----
      scoots.forEach((sc, i) => {
        const hs = scootHitS[i];
        let z = sc.z + drift(s, 0.5 * 9.81), y = 0, rx = 0.0, rz = 0.25 * smooth(0.02, 0.2, s) * (sc.seed > 0.5 ? 1 : -1), yaw = sc.yaw;
        if (s > hs) {
          const t = s - hs;
          z += 120 * t;
          y = Math.max(0, 9 * t - 4.9 * t * t);
          rx -= 9 * t; rz += (sc.seed - 0.5) * 8 * t;
        }
        sc.g.position.set(sc.x, y, z);
        sc.g.rotation.set(rx, yaw, rz, 'YXZ');
        if (s > 0.03 && s < hs) sparks.spray(850 + i, v, sc.x, 0.03, z + 0.4, 0.5, 1, 0.8);
      });
      sparks.commit();
    },
  };
}
