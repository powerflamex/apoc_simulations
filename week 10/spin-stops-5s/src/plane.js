// The airliner (a wide-body twin, A350 size: 66.8 m long, 64.75 m span) on its way in to land, gear down, lights on,
// ~77 m/s (150 kt). It rides the air, and the air never stopped: it feels nothing. Seen from you (moving with the air too)
// it simply flies its own course across the avenue, 300 m ahead and 50 m up (just over the roofs), while the stopped city streams under it at
// 1,040 mph. In 9x slow motion it moves 8.6 m each second. (Model from everyone-vanishes/plane.js.)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drift, SLOW } from './timeline.js';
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

export const PLANE = { z0: -300, y: 50, x0: -60, v0: 22, speed: 77 };
export function planeAt(s) {
  const v = s * SLOW;
  // it keeps the air's speed: you slow down, so it pulls ahead of you (drift with no friction)
  return { x: PLANE.x0 + PLANE.speed * (s - PLANE.v0 / SLOW), y: PLANE.y - 0.9 * (s - PLANE.v0 / SLOW), z: PLANE.z0 + drift(s, 0) - drift(PLANE.v0 / SLOW, 0), v };
}

export function makePlane(scene, ctx) {
  const { g: jet } = airliner(ctx);
  const gears = gearParts(ctx);
  for (const gg of gears) { gg.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } }); jet.add(gg); }
  // its lights: landing lights at the wing roots, red and green wingtips, white strobes, the red beacon
  const glow = (c, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: c })); jet.add(m); return m; };
  const lights = [
    [glow(new THREE.Color(9, 8.6, 7.8), 0.6), -4.2, -1.9, -8.6], [glow(new THREE.Color(9, 8.6, 7.8), 0.6), 4.2, -1.9, -8.6],
    [glow(new THREE.Color(7, 6.6, 6), 0.45), 0, -CY + 1.6, -NOSE + 5.0],
    [glow(new THREE.Color(6, 0.3, 0.2), 0.35), -32.3, 1.9, 10.2], [glow(new THREE.Color(0.2, 6, 1), 0.35), 32.3, 1.9, 10.2],
  ];
  for (const [m, x, y, z] of lights) m.position.set(x, y, z);
  const strobes = [glow(new THREE.Color(12, 12, 12), 0.5), glow(new THREE.Color(12, 12, 12), 0.5)];
  strobes[0].position.set(-32.4, 2.0, 10.8); strobes[1].position.set(32.4, 2.0, 10.8);
  const beacon = glow(new THREE.Color(8, 0.6, 0.3), 0.45); beacon.position.set(0, -R0 - 0.1, -4);
  scene.add(jet);
  const e = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    objects: [jet],
    jet,
    frame(v, s) {
      const a = planeAt(s);
      jet.visible = v > 14 && v < 47;
      // heading +x (south, across the avenue): the model's nose (-z) turned to +x; a slight descent, wings level
      e.set(0.035, -Math.PI / 2, 0.0);
      jet.quaternion.setFromEuler(e);
      jet.position.set(a.x, a.y, a.z);
      const ph = (v / SLOW * 1.0) % 1;
      const fl = ph < 0.05 || (ph > 0.14 && ph < 0.19);
      for (const m of strobes) m.visible = fl;
      beacon.material.color.setRGB(8 * (0.5 + 0.5 * Math.sin(s * 7)), 0.6, 0.3);
      void smooth; void clamp;
    },
  };
}
