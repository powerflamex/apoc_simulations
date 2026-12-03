// Stop 6, ASTEROID (the one that killed the dinosaurs): the evening street. A burning rock the size of a mountain range comes straight
// down the avenue out of the sea (drawn art-directed: its apparent width grows from 9 degrees to 59 over the stop and it fills
// the avenue's gap at the end (any bigger and the camera is inside its lumps): true scale would be a dot, CAPTIONS.md). Its flames and its trail of shocked air are painted in the sky (sky.js),
// the rock itself is a cratered body (rock.js) hot on the side facing us. Its heat is felt first: the street shimmers, the palms smoke
// and burst into flame nearest first, the shop fronts and the cars catch, the windows crack and fall out, embers rain down; the sky
// goes red-hot and the crowd, who stared up at it, throw their arms over their eyes, turn away and crouch. Then white.
import * as THREE from 'three';
import { makeRock } from './rock.js';
import { CAM0, TREES, FX, groundY } from './layout.js';
import { smooth, lerp, clamp, rng, DEG } from './util.js';

export const rockSky = (lv) => {
  const g = smooth(0, 7.3, lv);
  return { az: 1.0 * (1 - smooth(0, 6, lv)), el: 9 - 2.5 * smooth(0, 7, lv), deg: 9 + 50 * Math.pow(g, 2.2), daz: 0.04, del: -0.9 };
};

export function makeAsteroid(scene, sh) {
  const { glows, smoke, fire, sky, H, CU, GU, dirAE, camera } = sh;
  const rock = makeRock(scene);
  rock.mesh.visible = false;
  const R0 = rng(31);
  const TF = TREES.map((t, i) => ({ i, tIgn: 3.0 + Math.min(2.4, Math.max(0, (Math.hypot(t.x - CAM0.x, t.z - CAM0.z) - 8) / 30)) + 0.35 * R0(), seed: R0() }));
  const SHOPS = [];
  for (const side of [-1, 1]) for (let z = 20; z > -70; z -= 9 + R0() * 7) SHOPS.push({ x: side * (FX - 0.15), z, tIgn: 4.2 + R0() * 2.2, seed: R0(), w: 2 + R0() * 2.5 });
  const EMBERS = Array.from({ length: 220 }, () => ({ x: (R0() - 0.5) * 40, z: CAM0.z - 4 - R0() * 70, ph: R0() * 10, sp: 0.6 + R0() * 1.6, dr: (R0() - 0.5) * 2 }));
  const GRIT = Array.from({ length: 120 }, () => ({ x: (R0() - 0.5) * 50, z: CAM0.z - 4 - R0() * 70, ph: R0(), sp: 0.7 + R0() * 0.6 }));
  const rd = new THREE.Vector3(), rd2 = new THREE.Vector3(), tmp = new THREE.Vector3(), tC = new THREE.Color();
  let rs = rockSky(0);

  return {
    frame(s, sh) {
      if (!s) { rock.mesh.visible = false; return; }
      const { lv } = s, L = s.L, hz = s.hz;
      rs = rockSky(lv);
      const warm = smooth(2.0, 6.5, lv), end = smooth(6.0, 7.4, lv);
      // light: the evening Sun fades behind the glare; the rock's light comes from straight ahead
      dirAE(rs.az * 0.5, rs.el * 0.5 + 2, rd);
      L.flashDir.copy(rd).multiplyScalar(1).add(tmp.set(0, 0.0, 0)).normalize();
      L.flashDir.y = Math.max(L.flashDir.y, 0.1);
      L.sunI = 2.8 * (1 - 0.8 * warm);
      L.hemiI = 1.2 + 0.5 * warm;
      L.hemiSky = new THREE.Color(0.66, 0.77, 1.0).lerp(tC.setRGB(1.0, 0.45, 0.2), warm * 0.8);
      L.hemiGnd = new THREE.Color(0.6, 0.54, 0.47).lerp(tC.setRGB(0.5, 0.2, 0.1), warm);
      L.hi = new THREE.Color(0.09, 0.26, 0.66).lerp(tC.setRGB(0.3, 0.07, 0.03), warm);
      L.lo = new THREE.Color(0.62, 0.72, 0.86).lerp(tC.setRGB(1.0, 0.3, 0.06), warm);
      L.haze = new THREE.Color(0.7, 0.8, 0.92).lerp(tC.setRGB(0.5, 0.2, 0.1), warm * 0.8);
      L.hazeD = lerp(16000, 6000, warm);
      L.exposure = 1.0 - 0.1 * end;
      L.flashCol = new THREE.Color(1.0, 0.72, 0.4);
      L.flash = 0.35 * smooth(0.5, 4, lv) + 0.5 * end;       // (the rock's own light, through the flash light and the hemisphere)
      L.shim = 0.8 * smooth(1.5, 5, lv);
      L.bloom = 0.26 + 0.3 * end;
      hz.camShake = 0.05 + 0.4 * smooth(3.5, 7.4, lv);
      hz.kick = 0;
      L.smokeLight = new THREE.Color(1.5, 1.45, 1.4).lerp(tC.setRGB(1.8, 0.8, 0.4), warm * 0.8);
      // the heat on everything that faces it
      H.uSunW.value.copy(rd);
      const heat = 300 + 560 * smooth(1.8, 6.6, lv);
      H.uTK.value = heat; H.uAmbK.value = 300 + 200 * warm; H.uTKP.value = heat; H.uAmbKP.value = H.uAmbK.value; H.uGlowGain.value = 2.0;
      CU.uCrack.value = smooth(3.6, 6.2, lv) * 0.95;
      GU.uFbDir.value.copy(rd); GU.uFbCol.value.setRGB(1.0, 0.6 + 0.3 * warm, 0.3).multiplyScalar(0.3 + 1.6 * smooth(0, 6, lv));
      for (const t of TF) city_burn(sh, t, lv);
      // the sky: the rock's fire and trail, the red-hot sky
      const u = sky.uniforms;
      u.uRock.value.set(rs.az, rs.el); u.uRockR.value = rs.deg * 0.5; u.uRockM.value.set(rs.daz, rs.del);
      u.uHot.value = 1; u.uEntry.value.set(4, 78); u.uTrail.value = 1; u.uTrailAge.value = lv + 9; u.uT.value = s.v;
      u.uRed.value = 0.75 * smooth(2.5, 6.5, lv); u.uSmoke.value = 0; u.uUnder.value = 0; u.uFbR.value = 0; u.uFlash.value = 0.3 * end;
      u.uDust.value = 0;
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s;
      // ---- the rock ----
      const RS = 4000, vis = lv < 7.6;
      rock.mesh.visible = vis;
      if (vis) {
        dirAE(rs.az, rs.el, rd);
        rock.mesh.position.copy(rd).multiplyScalar(RS).add(camera.position);
        rock.mesh.scale.setScalar(Math.tan(rs.deg * 0.5 * DEG) * RS * 0.92);
        rock.mesh.rotation.set(0.4 + lv * 0.06, 1.1 + lv * 0.04, 0.3 - lv * 0.03);
        rock.mesh.updateMatrixWorld();
        dirAE(rs.az + rs.daz * 0.1, rs.el + rs.del * 0.1, rd2);
        rock.uniforms.uFront.value.copy(rd2).sub(rd).normalize().multiplyScalar(0.8).add(tmp.copy(rd).multiplyScalar(-0.6)).normalize();
        rock.uniforms.uHot.value = 1.0; rock.uniforms.uSunC.value.setRGB(0.22, 0.17, 0.12); rock.uniforms.uTime.value = s.v; rock.uniforms.uSun.value.copy(sh.GU.uSun.value);
      }
      // ---- the palms: smoke from the fronds facing it, then flames in the crowns, then embers ----
      for (const t of TF) {
        const tr = TREES[t.i];
        const sm = smooth(t.tIgn - 1.2, t.tIgn, lv), f = smooth(t.tIgn, t.tIgn + 0.7, lv) * (1 - 0.5 * smooth(t.tIgn + 3, t.tIgn + 6, lv));
        const cy = tr.topY - 0.6;
        if (sm > 0 && f < 0.5) for (let k = 0; k < 3; k++) {
          const T = 3.0, age = ((lv + k * T / 3 + t.seed * T) % T + T) % T;
          smoke.puff(tr.topX + 0.4 * age, cy + 1 + 2.5 * age, tr.topZ, 0.5 + 0.8 * age, 0.45 * sm * (1 - age / T), 0.6, 0, (t.seed + k * 0.23) % 1);
        }
        if (f <= 0) continue;
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + t.seed * 6, rr = tr.r * (k % 2 ? 0.75 : 0.35);
          fire.add(tr.topX + Math.cos(a) * rr, cy - (k % 2) * 0.5, tr.topZ + Math.sin(a) * rr, tr.r * 1.3, (3.2 + 2.4 * f) * (0.8 + 0.3 * Math.sin(lv * 3 + k + t.seed * 9)), f, t.seed + k * 0.11);
        }
        glows.add(tr.topX, cy + 1.5, tr.topZ, 5 + 4 * f, 2.8 * f, 1.0 * f, 0.2 * f);
        for (let k = 0; k < 4; k++) {
          const T = 3.4, age = ((lv - t.tIgn) + k * T / 4 + t.seed * T) % T;
          if (lv - t.tIgn < age) continue;
          smoke.puff(tr.topX + 0.5 * age, cy + 3.5 + 3 * age, tr.topZ, 1.0 + 1.3 * age, 0.6 * f * (1 - age / T), 0.18, 0, (t.seed + k * 0.23) % 1);
        }
      }
      // ---- shop fronts ----
      for (const b of SHOPS) {
        const f = smooth(b.tIgn, b.tIgn + 1.2, lv);
        if (f <= 0) continue;
        const gy = groundY(b.z);
        fire.add(b.x, gy + 0.3, b.z, b.w, (2.6 + 1.5 * f) * (0.85 + 0.25 * Math.sin(lv * 3 + b.seed * 10)), f, b.seed);
        glows.add(b.x - Math.sign(b.x) * 1.0, gy + 2, b.z, 5, 2.4 * f, 0.8 * f, 0.15 * f);
      }
      // ---- embers drifting up, grit raining down ----
      {
        const k = smooth(3.4, 4.6, lv);
        if (k > 0.01) for (const em of EMBERS) {
          const T = 4.5, age = ((lv * em.sp + em.ph) % T + T) % T, tw = 0.5 + 0.5 * Math.sin(lv * 9 + em.ph * 5);
          glows.add(em.x + em.dr * age + Math.sin(age * 2 + em.ph), groundY(em.z) + 1 + 3.2 * age, em.z, 0.1, 3.0 * k * tw, 1.0 * k * tw, 0.2 * k * tw);
        }
        const k2 = smooth(4.4, 5.6, lv);
        if (k2 > 0.01) for (const g of GRIT) {
          const T = 1.6 / g.sp, age = ((lv + g.ph * T) % T + T) % T, y = groundY(g.z) + 40 * (1 - age / T);
          glows.add(g.x - 8 * (age / T), y, g.z + 14 * (age / T), 0.16, 3.2 * k2, 1.3 * k2, 0.4 * k2);
        }
      }
    },
  };
}
function city_burn(sh, t, lv) {
  sh.city.treeBurn[t.i] = Math.max(sh.city.treeBurn[t.i], 0.95 * smooth(t.tIgn + 1.0, t.tIgn + 4.0, lv));
}
