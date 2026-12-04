// The jet: a twin-engine airliner (37.6 m long, 34 m wingspan, ~70 t) on its way in to land along the avenue's line, gear
// down, landing lights on, ~72 m/s (140 kt). Its pilots are gone: nobody levels it off, flares or brakes. It comes down 230 m
// from you (T_TD), rolls at you on its wheels, the gear folds in the wrecks and it slides on its belly in a fan of sparks,
// under the stopped train, through the burning tanker (a fireball) and the pile-up, to you (T_HIT). Path: sim.js planeAt.
// Also here: the tanker's fire (spilled fuel, from V_FIRE: flames and a black smoke column up past the railway bridge).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planeAt, BODIES, bodyAt } from './sim.js';
import { V_JET, V_FIRE, T_TD, T_HIT } from './timeline.js';
import { YOU } from './layout.js';
import { smooth, clamp } from './util.js';

function airliner(ctx) {
  // fuselage: a lathe along the axis (front = -z)
  const prof = [];
  const L = 37.6, R0 = 2.0;
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;   // 0 nose .. 1 tail
    let r = R0;
    if (s < 0.1) r = R0 * Math.sqrt(1 - Math.pow(1 - s / 0.1, 2.2));
    if (s > 0.72) r = R0 * (1 - 0.8 * Math.pow((s - 0.72) / 0.28, 1.4));
    prof.push(new THREE.Vector2(Math.max(r, 0.05), -L / 2 + s * L));
  }
  const fus = new THREE.LatheGeometry(prof, 20).rotateX(Math.PI / 2).toNonIndexed();
  // (the tail end sweeps up: lift the rear vertices)
  {
    const a = fus.attributes.position;
    for (let i = 0; i < a.count; i++) { const z = a.getZ(i); if (z > L * 0.22) a.setY(i, a.getY(i) + Math.pow((z - L * 0.22) / (L * 0.28), 2) * 1.1); }
    fus.computeVertexNormals();
  }
  const plan = (pts, thick) => {
    const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    return new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, thick / 2, 0).toNonIndexed();
  };
  // wings (swept back ~25°), a little dihedral
  const wingR = plan([[1.8, -3.5], [17, 3.6], [17, 5.0], [1.8, 3.8]], 0.45);
  wingR.rotateZ(0.08).translate(0, -1.0, 1.5);
  const wingL = wingR.clone().scale(-1, 1, 1);
  const stabR = plan([[0.5, 13.6], [6.2, 16.7], [6.2, 17.7], [0.5, 17.4]], 0.25).translate(0, 1.6, 0);
  const stabL = stabR.clone().scale(-1, 1, 1);
  const finS = new THREE.Shape([[0, 12.0], [0, 18.6], [7.2, 18.9], [7.2, 17.7]].map(([y, z]) => new THREE.Vector2(z, y)));
  const fin = new THREE.ExtrudeGeometry(finS, { depth: 0.3, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.15, 1.6, 0).toNonIndexed();
  // engines under the wings
  const eng = (x) => new THREE.CylinderGeometry(1.0, 0.9, 4.2, 14).rotateX(Math.PI / 2).translate(x, -1.9, -1.2).toNonIndexed();
  const pylon = (x) => new THREE.BoxGeometry(0.3, 1.1, 2.6).translate(x, -1.3, -0.4).toNonIndexed();
  const body = mergeGeometries([fus, fin, pylon(5.8), pylon(-5.8)]);
  const wings = mergeGeometries([wingR, wingL, stabR, stabL]);
  const blue = mergeGeometries([eng(5.8), eng(-5.8)]);
  // a dark band of windows along each side, the cockpit glass
  const winG = mergeGeometries([
    new THREE.BoxGeometry(0.06, 0.32, 25).translate(1.98, 0.45, 0.5).toNonIndexed(),
    new THREE.BoxGeometry(0.06, 0.32, 25).translate(-1.98, 0.45, 0.5).toNonIndexed(),
    new THREE.BoxGeometry(2.4, 0.5, 0.9).translate(0, 0.75, -16.4).toNonIndexed(),
  ]);
  const g = new THREE.Group();
  const mB = new THREE.Mesh(body, ctx.plainMat(0x27355a, 0.4, { metalness: 0.2 }));     // (a dark navy livery: it reads against the bright evening sky)
  const mT = new THREE.Mesh(blue, ctx.plainMat(0x1a1d24, 0.45, { metalness: 0.3 }));
  const mW = new THREE.Mesh(winG, ctx.plainMat(0x101418, 0.2));
  const mG = new THREE.Mesh(wings, ctx.plainMat(0xc4c8cc, 0.45, { metalness: 0.25 }));
  // a white nose cone and a white band under the windows, so it reads head-on
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.02, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 1.6).translate(0, 0, -15.3), ctx.plainMat(0xeceae6, 0.4));
  for (const m of [mB, mT, mW, mG, nose]) { m.castShadow = false; m.frustumCulled = false; g.add(m); }
  return g;
}


function gearParts(ctx) {
  // the nose gear (under the cockpit) and the two main gears (under the wing roots): a strut, a brace, the wheels
  const dark = ctx.plainMat(0x2a2c30, 0.5, { metalness: 0.5 }), tyre = ctx.plainMat(0x111111, 0.9);
  const mk = (x, z, n) => {
    const g = new THREE.Group(); g.position.set(x, -1.75, z);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.1, 8).translate(0, -1.05, 0), dark));
    for (let k = 0; k < n; k++) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 16).rotateZ(Math.PI / 2).translate((k - (n - 1) / 2) * 0.5, -2.1, 0), tyre));
    return g;
  };
  return [mk(0, -14.2, 2), mk(-3.8, 1.8, 2), mk(3.8, 1.8, 2)];
}

export function makePlane(scene, ctx) {
  const jet = airliner(ctx);
  const gears = gearParts(ctx);
  for (const g of gears) { g.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; } }); jet.add(g); }
  jet.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  scene.add(jet);
  const tmp = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const tank = BODIES.find((b) => b.kind === 'tanker');
  const at = {};
  const COL = Array.from({ length: 70 }, (_, i) => ({ ph: i / 70, a: (i * 2.39) % 6.28, r: (i * 0.618) % 1 }));
  return {
    jet,
    frame(v, s, glows, fire, smoke) {
      const a = planeAt(v);
      const vis = v > V_JET - 3 && v < T_HIT + 1.0;
      jet.visible = vis;
      // ---- the tanker's fire ----
      bodyAt(tank, v, at);
      const ft = v - V_FIRE;
      const hitT = T_TD + 2.62;                            // when the jet reaches it
      if (ft > -0.05) {
        const grow = smooth(-0.05, 1.2, ft);
        const fx = -Math.sin(at.yaw), fz = -Math.cos(at.yaw);
        // flames along the tank and on the pool of fuel spreading round it
        for (let k = 0; k < 16; k++) {
          const u = (k / 15 - 0.5) * 14, side = ((k * 0.618) % 1) * (2.0 + 4 * grow);      // (the pool spreads west, off the line to the jet)
          const x = at.x + fx * u - fz * side, z = at.z + fz * u + fx * side;
          const h = (2.2 + 2.6 * ((k * 0.37) % 1)) * grow * (0.8 + 0.25 * Math.sin(v * 3 + k));
          fire.add(x, 0.05, z, 2.6 + 1.4 * ((k * 0.71) % 1), h, 0.95 * grow, (k * 0.13) % 1);
        }
        glows.add(at.x - 1, 2, at.z, 9 * grow, 2.6 * grow, 1.1 * grow, 0.3 * grow);
        if (smoke) for (const c of COL) {
          const T = 9, age = (ft + c.ph * T) % T;
          if (ft < age) continue;
          // (a narrow black column, leaning west on the wind, so the end of the avenue stays clear)
          const h = 3.5 + age * 6.5, r = 1.1 + age * 1.0;
          smoke.puff(at.x - 1.5 + Math.cos(c.a) * r * 0.3 - age * age * 0.9 - h * 0.45, h, at.z - 2 + Math.sin(c.a) * r * 0.3, r, 0.9 * Math.min(1, age / 0.6) * (1 - age / T) * grow, 0.04, 0.5 * Math.exp(-h / 8), c.r);
        }
      }
      // the fireball when the jet ploughs through it
      const fb = v - hitT;
      if (fb > -0.02 && fb < 3) {
        const k1 = smooth(-0.02, 0.18, fb);
        for (let k = 0; k < 18; k++) {
          const ang = k * 0.349, rr = (4 + 22 * smooth(0, 0.9, fb)) * (0.6 + 0.4 * ((k * 0.37) % 1));
          fire.add(at.x + Math.cos(ang) * rr, 0, at.z - 6 + Math.sin(ang) * rr * 0.6, 9 + 6 * ((k * 0.61) % 1), (10 + 26 * smooth(0, 0.8, fb)) * (0.75 + 0.3 * Math.sin(k * 3.1)), k1, (k * 0.13) % 1);
        }
        glows.add(at.x, 8, at.z - 8, 40 * k1, 3 * k1, 1.5 * k1, 0.4 * k1);
      }
      if (!vis) return;
      // ---- the jet ----
      e.set(-a.pitch, Math.PI + a.yaw, a.roll);          // (the model's nose is -z: turned to face you)
      jet.quaternion.setFromEuler(e);
      jet.position.set(a.x, a.y + 2.1, a.z);
      for (const g of gears) g.rotation.x = -1.45 * (1 - a.gear);
      jet.updateMatrixWorld();
      const wl = (x, y, z, sz, r, g, bb) => { tmp.set(x, y, z).applyMatrix4(jet.matrixWorld); glows.add(tmp.x, tmp.y, tmp.z, sz, r, g, bb); };
      // landing lights (on the wing roots and the nose gear): the first thing you see of it, far off
      const far = clamp(a.d / 2400);
      const ll = 4 + 34 * far;
      wl(-4.5, -1.2, -1.0, ll, 10, 9.4, 8.6); wl(4.5, -1.2, -1.0, ll, 10, 9.4, 8.6);
      if (a.gear > 0.5) wl(0, -3.6, -14.6, ll * 0.7, 6, 5.6, 5);
      wl(-17, -0.4, 4.5, 1.2 + 6 * far, 6, 0.3, 0.2);
      wl(17, -0.4, 4.5, 1.2 + 6 * far, 0.2, 6, 1.0);
      if ((v * 1.1) % 1 < 0.06) { wl(-17.2, -0.3, 5.0, 2 + 8 * far, 9, 9, 9); wl(17.2, -0.3, 5.0, 2 + 8 * far, 9, 9, 9); }
      const bea = 0.5 + 0.5 * Math.sin(v * 7);
      wl(0, -2.1, 0, 1.5 + 5 * far, 5 * bea, 0.4 * bea, 0.2 * bea);
      // on the ground: tyre smoke at the touchdown, then sparks and dust from the belly and the engines
      const g = v - T_TD;
      if (g > 0) {
        if (smoke) for (let k = 0; k < 10; k++) {
          const age = ((g + k * 0.12) % 1.2);
          if (g < age) continue;
          const p = planeAt(v - age);
          for (const sx of [-3.8, 3.8]) smoke.puff(p.x + sx, 0.6 + age * 1.5, p.z + 3 + age * 2, 0.8 + age * 2.2, 0.35 * (1 - age / 1.2), 0.75, 0, (k * 0.31) % 1);
        }
        const slide = 1 - a.gear;
        if (slide > 0.05) for (let k = 0; k < 40; k++) {
          const sx = [-5.8, 5.8, 0, -1, 1][k % 5], age = ((v * 3 + k * 0.137) % 1) * 0.35;
          const back = age * a.sp * 0.55, lat = ((k * 0.71) % 1 - 0.5) * (2 + 18 * age);
          tmp.set(sx + lat, -2.4 + 3 * age - 14 * age * age, 2 + back).applyMatrix4(jet.matrixWorld);
          if (tmp.y > 0) glows.add(tmp.x, tmp.y, tmp.z, 0.25, 6 * slide * (1 - age / 0.35), 3.6 * slide * (1 - age / 0.35), 1.0 * slide);
        }
      }
    },
  };
}
