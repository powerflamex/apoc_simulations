// The cars on your half of the avenue. They stand where their drivers left them. From 0:03.5 the air pouring into the gap drags
// the lowest ones down the street to the edge and over it, one after another (the wind is what takes them: your half is braking,
// which on its own would tip everything the other way). The rest go when the slab under them goes.
import * as THREE from 'three';
import { makeFleet } from './cars.js';
import { CARS, groundY, GRADE } from './layout.js';
import { CUT_Z, BOMBS } from './timeline.js';
import { smooth, clamp, rng } from './util.js';

export function makeTraffic(scene, ctx, ground) {
  const fleet = makeFleet(scene, CARS.length, ctx);
  CARS.forEach((c, i) => fleet.color(i, c.col, c.kind));
  const slabOf = CARS.map((c) => ground.slabAt(c.x, c.z));
  const m4 = new THREE.Matrix4(), loc = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  const pitch0 = Math.atan(GRADE);
  // the edge a sliding car goes over: the cut, or (for the ones that start above the first block, once it has gone) the new edge
  const lipOf = (c, av) => (c.z > -22 && av >= 6.3 ? -22 : CUT_Z);
  // where each car is in the street's rest frame: { x, z, yaw, drop, tip }
  function carAt(c, i, av) {
    const face = c.x < 0 ? Math.PI : 0;                     // (the left lane comes up the hill toward you)
    if (!c.go || av < c.go) {
      // a shudder as the wind gets hold of it
      const k = c.go ? smooth(c.go - 0.7, c.go, av) : 0;
      return { x: c.x, z: c.z + 0.04 * k * Math.sin(av * 40), yaw: face + 0.03 * k * Math.sin(av * 23), drop: 0, tip: 0, roll: 0.02 * k * Math.sin(av * 31) };
    }
    const u = av - c.go;
    const d = 0.35 * u + 3.4 * u * u;                       // dragged faster and faster
    let z = c.z - d;
    const slew = (i % 2 ? 1 : -1) * Math.min(1.1, 0.5 * u * u);
    let drop = 0, tip = 0;
    const lip = lipOf(c, av);
    if (z < lip + 1.2) {
      // over the edge: nose down and gone
      const o = lip + 1.2 - z;
      tip = Math.min(1.5, o * 0.28); drop = 0.11 * o * o;
    }
    return { x: c.x * (1 - 0.12 * smooth(0, 2, u)), z, yaw: face + slew, drop, tip, roll: 0.05 * Math.sin(u * 9) * Math.min(1, u) };
  }
  return {
    carAt,
    frame(av, s, glows, smoke, fire) {
      CARS.forEach((c, i) => {
        const a = carAt(c, i, av);
        const sl = slabOf[i];
        if (sl.gone || a.z < lipOf(c, av) - 30 || a.drop > 60) { fleet.set(i, hide, false); return; }
        const lip = lipOf(c, av), zc = Math.max(a.z, lip);
        p.set(a.x, groundY(zc) - a.drop, a.z);
        q.setFromEuler(e.set((Math.cos(a.yaw) > 0 ? -1 : 1) * pitch0 * Math.abs(Math.cos(a.yaw)) - a.tip * Math.cos(a.yaw) * 0 - a.tip, a.yaw, a.roll, 'YXZ'));
        if (a.tip > 0) q.setFromEuler(e.set(-a.tip, 0, a.roll, 'XYZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a.yaw, 0)));
        const k = c.bus ? [1.18, 1.3, 1.5] : [1, 1, 1];
        loc.compose(p, q, sc.set(...k));
        // riding its slab while the slab is still there
        const under = a.z >= lip ? ground.slabAt(a.x, Math.max(a.z, CUT_Z + 0.01)) : null;
        if (under && under.moving) m4.multiplyMatrices(under.M, loc); else m4.copy(loc);
        if (under && under.gone) { fleet.set(i, hide, false); return; }
        fleet.set(i, m4, false);
        // the car the first piece of molten rock lands beside: it burns
        if (c.burn) {
          const u = av - BOMBS[0].t;
          if (u > 0) {
            const R = rng(55 + i);
            const k2 = smooth(0, 0.6, u);
            p.set(c.x, groundY(c.z) + 1.0, c.z - 0.8).applyMatrix4(sl.moving ? sl.M : m4.identity());
            for (let j = 0; j < 4; j++) fire.add(p.x + (R() - 0.5) * 1.6, p.y - 0.4, p.z + (R() - 0.5) * 2.4, 1.0 + R() * 0.6, (1.6 + R() * 1.5) * k2, k2, i + j * 0.21);
            for (let j = 0; j < 6; j++) { const age = (u * 0.45 + j / 6) % 1; smoke.puff(p.x + (R() - 0.5), p.y + 0.6 + age * 4, p.z - age * 8, 0.6 + age * 1.3, 0.4 * k2 * (1 - age), 0.1, 0.45 * (1 - age), i * 5 + j); }
            glows.add(p.x, p.y, p.z, 3.2, 1.6 * k2, 0.7 * k2, 0.15 * k2);
          }
        }
      });
      fleet.commit();
      void clamp;
    },
  };
}
