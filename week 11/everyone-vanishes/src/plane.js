// The jet: a wide-body twin (A350-900 size: 66.8 m long, 64.75 m span, 17 m to the top of the fin, ~200 t on landing) on its
// way in to land along the boulevard's line, gear down, landing lights on, ~72 m/s (140 kt, 160 mph). Its pilots are gone:
// nobody levels it off, flares or brakes. It comes down 230 m from you (T_TD) and rolls at you on its wheels, under the
// stopped train, through the jam (the cars are thrown aside), the gear folding in the last moment, to you (T_HIT).
// Path: sim.js planeAt (its nose). The model's origin is its main gear (it pitches about it), 35.4 m behind the nose.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { planeAt } from './sim.js';
import { V_JET, T_TD, T_HIT } from './timeline.js';
import { smooth, clamp } from './util.js';

const NOSE = 35.4, L = 66.8, R0 = 2.98, CY = 4.8;      // nose ahead of the main gear; fuselage radius; its centre over the wheels
const G = (g) => mergeGeometries(g.map((x) => (x.index ? x.toNonIndexed() : x)));
// (its materials skip most of the distance haze: at 1-3 km on a hazy evening it would fade into the sky; this keeps it a
// clear dark shape against the bright horizon. The one cheat in its look, not its size.)
function pmat(color, rough, extra = {}) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra }); }
function airliner(ctx) {
  // fuselage: a lathe along z (nose at -NOSE, tail at L - NOSE), the tail cone sweeping up
  const prof = [];
  for (let i = 0; i <= 60; i++) {
    const s = i / 60;
    let r = R0;
    if (s < 0.09) r = R0 * Math.pow(1 - Math.pow(1 - s / 0.09, 2.0), 0.55);
    if (s > 0.74) r = R0 * (1 - 0.82 * Math.pow((s - 0.74) / 0.26, 1.3));
    prof.push(new THREE.Vector2(Math.max(r, 0.08), -NOSE + s * L));
  }
  const fus = new THREE.LatheGeometry(prof, 28).rotateX(Math.PI / 2).toNonIndexed();
  {
    const a = fus.attributes.position, t0 = -NOSE + 0.7 * L;
    for (let i = 0; i < a.count; i++) { const z = a.getZ(i); if (z > t0) a.setY(i, a.getY(i) + Math.pow((z - t0) / (0.3 * L), 1.6) * 2.0); }
    fus.computeVertexNormals();
  }
  const plan = (pts, thick) => {
    const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z)));
    return new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, thick / 2, 0).toNonIndexed();
  };
  // wings: 31.9 degree sweep, root chord ~12 m, low on the fuselage, 6 degrees of dihedral, curved-up tips
  const wingR = plan([[2.4, -9.6], [32.0, 9.0], [32.0, 11.4], [2.4, 3.0]], 0.6);
  wingR.rotateZ(0.105).translate(0, -1.7, 0);
  const tipR = plan([[0, 0], [0.5, 2.6], [0.5, 4.0], [0, 2.4]], 0.25).rotateZ(-Math.PI / 2 + 0.3).translate(32.0, 1.7, 8.0);
  const wingL = wingR.clone().scale(-1, 1, 1), tipL = tipR.clone().scale(-1, 1, 1);
  const stabR = plan([[0.8, 21.5], [9.6, 27.6], [9.6, 29.4], [0.8, 27.4]], 0.32).translate(0, 1.0, 0);
  const stabL = stabR.clone().scale(-1, 1, 1);
  const finS = new THREE.Shape([[0, 18.5], [0, 30.6], [11.9, 31.2], [11.9, 28.3]].map(([y, z]) => new THREE.Vector2(z, y)));
  const fin = new THREE.ExtrudeGeometry(finS, { depth: 0.45, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.22, 1.6, 0).toNonIndexed();
  // engines (Trent XWB size: ~3 m fan), under the wings 15.9 m out, hung forward of the leading edge
  const ENG = [-15.9, 15.9];
  const nacelle = (x) => new THREE.CylinderGeometry(1.7, 1.45, 6.0, 24, 1, true).rotateX(Math.PI / 2).translate(x, -2.4, -2.6).toNonIndexed();
  const lip = (x) => new THREE.TorusGeometry(1.62, 0.16, 8, 28).translate(x, -2.4, -5.6).toNonIndexed();
  const fan = (x) => new THREE.CircleGeometry(1.55, 24).rotateY(Math.PI).translate(x, -2.4, -5.45).toNonIndexed();
  const core = (x) => new THREE.ConeGeometry(0.75, 2.2, 16).rotateX(-Math.PI / 2).translate(x, -2.4, 1.0).toNonIndexed();
  const pylon = (x) => new THREE.BoxGeometry(0.5, 1.5, 6.5).translate(x, -0.9, -0.6).toNonIndexed();
  const g = new THREE.Group();
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.frustumCulled = false; g.add(m); return m; };
  // (a dark navy fuselage, nose and fin read against the bright evening sky; light grey wings)
  add(G([fus, fin]), pmat(0x1d2850, 0.38, { metalness: 0.25 }));
  add(G([wingR, wingL, tipR, tipL, stabR, stabL, ...ENG.map(pylon)]), pmat(0x9aa0a8, 0.42, { metalness: 0.3 }));
  add(G(ENG.flatMap((x) => [nacelle(x), lip(x)])), pmat(0xb8bcc2, 0.35, { metalness: 0.35, side: THREE.DoubleSide }));
  add(G(ENG.flatMap((x) => [fan(x), core(x)])), pmat(0x0c0d10, 0.5, { metalness: 0.5 }));
  add(new THREE.SphereGeometry(R0 * 1.01, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 1.75).translate(0, 0, -NOSE + 5.2), pmat(0x8a909c, 0.35, { metalness: 0.3 }));
  // the cockpit windows and a band of cabin windows along each side
  add(G([
    // (the windscreen: four panes in a band across the top of the nose, tilted back)
    ...[-1.15, -0.4, 0.4, 1.15].map((x) => new THREE.BoxGeometry(0.66, 0.5, 0.12).rotateX(-0.95).rotateY(-x * 0.32).translate(x * 1.02, 1.62, -NOSE + 0.72 + Math.abs(x * 1.02) * 0.38)),
    new THREE.BoxGeometry(0.08, 0.38, 44).translate(R0 - 0.02, 0.55, -2),
    new THREE.BoxGeometry(0.08, 0.38, 44).translate(-R0 + 0.02, 0.55, -2),
  ]), pmat(0x0c1016, 0.2));
  return { g, ENG };
}
function gearParts(ctx) {
  // the nose gear (two wheels) and the two main gears (four-wheel bogies), from the fuselage's underside to the road
  const dark = pmat(0x2a2c30, 0.5, { metalness: 0.5 }), tyre = pmat(0x111111, 0.9);
  const mk = (x, z, bogie) => {
    const gg = new THREE.Group(); gg.position.set(x, -R0 + 0.3, z);
    const len = CY - R0 + 0.3 - 0.62;
    gg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, len, 10).translate(0, -len / 2, 0), dark));
    const wz = bogie ? [-0.85, 0.85] : [0];
    for (const dz of wz) for (const dx of [-0.42, 0.42]) gg.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.4, 18).rotateZ(Math.PI / 2).translate(dx, -len, dz), tyre));
    if (bogie) gg.add(new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 2.2).translate(0, -len, 0), dark));
    return gg;
  };
  return [mk(0, -NOSE + 5.4, false), mk(-5.3, 0, true), mk(5.3, 0, true)];
}

export function makePlane(scene, ctx) {
  const { g: jet, ENG } = airliner(ctx);
  const gears = gearParts(ctx);
  for (const gg of gears) { gg.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } }); jet.add(gg); }
  scene.add(jet);
  const tmp = new THREE.Vector3(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    jet,
    frame(v, s, glows, fire, smoke) {
      const a = planeAt(v);
      const vis = v > V_JET - 14 && v < T_HIT + 1.0;
      jet.visible = vis;
      if (!vis) return;
      // ---- place it: the main gear behind the nose, the fuselage's centre CY over the wheels (3 m once they fold) ----
      const yaw = Math.PI + a.yaw;
      // the model's nose is local -z; turned by yaw it points to world (-sin yaw, -cos yaw)
      const nx = -Math.sin(yaw), nz = -Math.cos(yaw);
      e.set(a.pitch, yaw, a.roll);          // (nose up for a positive pitch)
      jet.quaternion.setFromEuler(e);
      const cy = a.y + (CY * a.gear + 3.05 * (1 - a.gear));
      jet.position.set(a.x - nx * NOSE, cy, a.z - nz * NOSE);
      for (const gg of gears) gg.rotation.x = -1.5 * (1 - a.gear);
      jet.updateMatrixWorld();
      const wl = (x, y, z, sz, r, g2, b) => { tmp.set(x, y, z).applyMatrix4(jet.matrixWorld); glows.add(tmp.x, tmp.y, tmp.z, sz, r, g2, b); };
      // landing lights (wing roots, nose gear): the first thing you see of it far off, blazing as it nears
      const far = clamp(a.d / 2600);
      const ll = (3.5 + 13 * far) * clamp(a.d / 60, 0.45, 1);
      // (bright far off; up close they'd blow the whole nose out, so they ease down in the last 120 m)
      const lb = (1 + 0.6 * (1 - far)) * clamp(a.d / 120, 0.18, 1);
      wl(-4.2, -1.9, -8.6, ll, 10 * lb, 9.4 * lb, 8.6 * lb); wl(4.2, -1.9, -8.6, ll, 10 * lb, 9.4 * lb, 8.6 * lb);
      if (a.gear > 0.5) wl(0, -CY + 1.6, -NOSE + 5.0, ll * 0.7, 6 * lb, 5.6 * lb, 5 * lb);
      // wingtip lights (red left, green right), strobes, the red beacon
      wl(-32.3, 1.9, 10.2, 1.5 + 6 * far, 6, 0.3, 0.2);
      wl(32.3, 1.9, 10.2, 1.5 + 6 * far, 0.2, 6, 1.0);
      // the strobes: a double flash every second; while you point at it (0:12-0:20) they are what the eye catches, big and bright
      const ph = (v * 1.0) % 1, flash = ph < 0.05 || (ph > 0.14 && ph < 0.19);
      const big = smooth(V_JET - 0.5, V_JET + 0.3, v) * (1 - smooth(19, 21, v));
      if (flash) { const sz = (2.5 + 8 * far) * (1 + 2.2 * big), I = 9 * (1 + 1.2 * big); wl(-32.4, 2.0, 10.8, sz, I, I, I); wl(32.4, 2.0, 10.8, sz, I, I, I); wl(0, R0 + 0.2, 26, sz * 0.8, I, I, I); }
      const bea = 0.5 + 0.5 * Math.sin(v * 7);
      wl(0, -R0 - 0.1, -4, 1.5 + 5 * far, 5 * bea, 0.4 * bea, 0.2 * bea);
      wl(0, R0 + 0.1, 6, 1.5 + 5 * far, 5 * bea, 0.4 * bea, 0.2 * bea);
      // on the ground: tyre smoke at the touchdown, then dust kicked up by the wheels; sparks once the gear folds
      const gt = v - T_TD;
      if (gt > 0 && smoke) {
        for (let k = 0; k < 12; k++) {
          const age = (gt + k * 0.11) % 1.3;
          if (gt < age) continue;
          const p = planeAt(v - age), pn = { x: -Math.sin(Math.PI + p.yaw), z: -Math.cos(Math.PI + p.yaw) };
          for (const sx of [-5.3, 5.3]) {
            const rx = -pn.z, rz = pn.x;
            smoke.puff(p.x - pn.x * NOSE + rx * sx, 0.7 + age * 1.6, p.z - pn.z * NOSE + rz * sx + age * 2, 1.0 + age * 2.6, 0.38 * (1 - age / 1.3), 0.75, 0, (k * 0.31) % 1);
          }
        }
      }
      const slide = 1 - a.gear;
      if (slide > 0.05) for (let k = 0; k < 50; k++) {
        const sx = [ENG[0], ENG[1], 0, -2, 2][k % 5], age = ((v * 3 + k * 0.137) % 1) * 0.35;
        const back = age * a.sp * 0.55, lat = ((k * 0.71) % 1 - 0.5) * (2 + 18 * age);
        tmp.set(sx + lat, -CY + 0.5 + 3 * age - 14 * age * age, (sx === 0 || Math.abs(sx) < 3 ? -10 : -2) + back).applyMatrix4(jet.matrixWorld);
        if (tmp.y > 0) glows.add(tmp.x, tmp.y, tmp.z, 0.3, 6 * slide * (1 - age / 0.35), 3.6 * slide * (1 - age / 0.35), 1.0 * slide);
      }
    },
  };
}
