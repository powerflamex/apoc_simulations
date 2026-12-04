// Stop 6, ASTEROID (the one that killed the dinosaurs): the evening street. ONE rock on ONE path, seen from its first frame to the
// hit: a straight slanted line from high over the sea (top right of the picture) down to you (the middle of the picture). The rock
// is a cratered stone body (rock.js) with a burning front (its leading edge white-orange, the bow of fire round it and the tongues
// streaming back, sky.js) and its trail behind it along the same line. It grows every frame (its distance falls as 1/size), slides
// down the line, comes in front of the far buildings and fills the picture; then the white.
// Drawn art-directed (CAPTIONS.md): its apparent size runs 5 -> 84 degrees over the stop; a real 6-mile rock would be a dot until the
// last moment. Everything it does to the street comes from ITS light: the flash light points at it and grows with the area it
// covers, the street and the crowd turn orange, the palms smoke and burst into flame (the far ones, nearer to it, first), the shop
// fronts and cars catch, the windows crack, embers rain; the crowd stare up, throw an arm over their eyes, turn away and crouch.
import * as THREE from 'three';
import { makeRock } from './rock.js';
import { CAM0, TREES, FX, groundY } from './layout.js';
import { smooth, lerp, clamp, rng, DEG } from './util.js';

// the path in the sky (degrees: az 0 straight down the avenue, + right; el up) and the rock's distance
// (from the top LEFT: on the right it would sit behind the bar's highlighted ASTEROID box for its first seconds)
// (the open sky between the towers at the end of the avenue is only ~12 degrees wide up there: it starts at its top-left corner)
const S0 = { az: -6, el: 36 }, S1 = { az: 0.5, el: -1 };
// (it ends 30 m off with its near face ~12 m from you: in front of everything but the people right round you)
const D0 = 330, DA = 30, RR = 20, TL = 7.5;   // art distance at the start and at the hit (m), art radius (m), time to the hit (s)
export const rockSky = (lv) => {
  const g = clamp(lv / TL);
  const d = DA + (D0 - DA) * Math.pow(1 - g, 1.7);   // 7 degrees wide at the start, 21 at 4 s, 60 at 6.5 s, 84 at the hit
  // how far down the line: mostly steady, partly as 1/distance (a thing coming at you swings across the sky fastest at the end)
  const inv = (1 / d - 1 / D0) / (1 / DA - 1 / D0);
  const w = 0.7 * g + 0.3 * inv;
  return {
    az: lerp(S0.az, S1.az, w), el: lerp(S0.el, S1.el, w), d, w,
    deg: 2 * Math.asin(Math.min(0.72, RR / d)) / DEG,           // apparent diameter (degrees)
    daz: S1.az - S0.az, del: S1.el - S0.el,
  };
};
// the lv at which the rock first looks at least `deg` wide
const lvAtDeg = (deg) => { for (let lv = 0; lv < 8; lv += 0.01) if (rockSky(lv).deg >= deg) return lv; return 8; };

export function makeAsteroid(scene, sh) {
  const { glows, smoke, fire, sky, H, CU, GU, dirAE, camera } = sh;
  const rock = makeRock(scene);
  rock.mesh.visible = false;
  const R0 = rng(31);
  // the palms catch from the rock's light: the far ones (nearer to it) when it is ~13 degrees wide, the ones by you at ~36
  const TF = TREES.map((t, i) => {
    const far = clamp((CAM0.z - t.z) / 130);
    return { i, tIgn: lvAtDeg(36 - 23 * far + 5 * (R0() - 0.5)), seed: R0() };
  });
  const SHOPS = [];
  for (const side of [-1, 1]) for (let z = 20; z > -70; z -= 9 + R0() * 7) {
    const far = clamp((CAM0.z - z) / 80);
    SHOPS.push({ x: side * (FX - 0.15), z, tIgn: lvAtDeg(40 - 18 * far + 6 * (R0() - 0.5)), seed: R0(), w: 2 + R0() * 2.5 });
  }
  const EMBERS = Array.from({ length: 220 }, () => ({ x: (R0() - 0.5) * 40, z: CAM0.z - 4 - R0() * 70, ph: R0() * 10, sp: 0.6 + R0() * 1.6, dr: (R0() - 0.5) * 2 }));
  const GRIT = Array.from({ length: 120 }, () => ({ x: (R0() - 0.5) * 50, z: CAM0.z - 4 - R0() * 70, ph: R0(), sp: 0.7 + R0() * 0.6 }));
  const LV_EMBER = lvAtDeg(20), LV_GRIT = lvAtDeg(32), LV_CRACK = lvAtDeg(26);
  const rd = new THREE.Vector3(), rd2 = new THREE.Vector3(), tan = new THREE.Vector3(), tmp = new THREE.Vector3(), tC = new THREE.Color();
  const toCam = new THREE.Vector3(), side = new THREE.Vector3();
  let rs = rockSky(0), kL = 0;

  return {
    frame(s, sh) {
      if (!s) { rock.mesh.visible = false; return; }
      const { lv } = s, L = s.L, hz = s.hz;
      rs = rockSky(lv);
      // its light: grows with the area of sky it covers (0 at 5 degrees, 1 at the hit)
      kL = clamp(Math.pow(rs.deg / 84, 2) * 1.05);
      const warm = smooth(8, 40, rs.deg), end = smooth(46, 84, rs.deg);
      dirAE(rs.az, rs.el, rd);
      L.flashDir.copy(rd); L.flashDir.y = Math.max(L.flashDir.y, 0.08);
      L.sunI = 2.8 * (1 - 0.75 * warm);
      L.hemiI = 1.2 + 0.4 * warm;
      L.hemiSky = new THREE.Color(0.66, 0.77, 1.0).lerp(tC.setRGB(1.0, 0.45, 0.2), warm * 0.8);
      L.hemiGnd = new THREE.Color(0.6, 0.54, 0.47).lerp(tC.setRGB(0.5, 0.2, 0.1), warm);
      L.hi = new THREE.Color(0.09, 0.26, 0.66).lerp(tC.setRGB(0.3, 0.07, 0.03), warm);
      L.lo = new THREE.Color(0.62, 0.72, 0.86).lerp(tC.setRGB(1.0, 0.3, 0.06), warm);
      L.haze = new THREE.Color(0.7, 0.8, 0.92).lerp(tC.setRGB(0.5, 0.2, 0.1), warm * 0.8);
      L.hazeD = lerp(16000, 6000, warm);
      L.exposure = 1.0 - 0.12 * end;
      L.flashCol = new THREE.Color(1.0, 0.68, 0.36);
      L.flash = 0.08 + 0.9 * kL;                              // the rock's own light, from where it is
      L.shim = 0.8 * smooth(14, 40, rs.deg);
      L.bloom = 0.26 + 0.25 * end;
      hz.camShake = 0.04 + 0.45 * smooth(20, 80, rs.deg);
      hz.kick = 0;
      L.smokeLight = new THREE.Color(1.5, 1.45, 1.4).lerp(tC.setRGB(1.8, 0.8, 0.4), warm * 0.8);
      // the heat on everything that faces it
      H.uSunW.value.copy(rd);
      const heat = 300 + 560 * smooth(12, 70, rs.deg);
      H.uTK.value = heat; H.uAmbK.value = 300 + 200 * warm; H.uTKP.value = heat; H.uAmbKP.value = H.uAmbK.value; H.uGlowGain.value = 2.0;
      CU.uCrack.value = smooth(LV_CRACK, LV_CRACK + 1.2, lv) * 0.95;
      // (the sea mirrors it; no glow of its own on the street)
      GU.uFbDir.value.copy(rd); GU.uFbCol.value.setRGB(1.0, 0.6 + 0.3 * warm, 0.3).multiplyScalar(0.2 + 1.4 * kL);
      for (const t of TF) city_burn(sh, t, lv);
      // the sky: the rock's fire and its trail along the same line, the sky going red-hot round it
      const u = sky.uniforms;
      u.uRock.value.set(rs.az, rs.el); u.uRockR.value = rs.deg * 0.5; u.uRockM.value.set(rs.daz, rs.del);
      u.uHot.value = 1; u.uEntry.value.set(S0.az - 1.1 * rs.daz, S0.el - 1.1 * rs.del); u.uTrail.value = 1; u.uTrailAge.value = 2.5 + 0.3 * lv; u.uT.value = s.v;
      u.uRed.value = 0.72 * smooth(10, 55, rs.deg); u.uSmoke.value = 0; u.uUnder.value = 0; u.uFbR.value = 0; u.uFlash.value = 0.3 * end;
      u.uDust.value = 0;
      s.noMirage = true;
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s;
      // ---- the rock: at its art distance in its direction, drawn before the city so whatever is nearer covers it ----
      rock.mesh.visible = true;
      dirAE(rs.az, rs.el, rd);
      const RS = rs.d, rr = RS * Math.sin(rs.deg * 0.5 * DEG);
      rock.mesh.position.copy(rd).multiplyScalar(RS).add(camera.position);
      rock.mesh.scale.setScalar(Math.min(rr * 0.9, 0.56 * RS));     // (bigger and the camera is inside its lumps)
      rock.mesh.rotation.set(0.4 + lv * 0.05, 1.1 + lv * 0.035, 0.3 - lv * 0.025);
      rock.mesh.updateMatrixWorld();
      // its burning front faces down the line (toward you, a little): the leading edge white-hot, the middle stone
      dirAE(rs.az + rs.daz * 0.02, rs.el + rs.del * 0.02, rd2);
      tan.copy(rd2).sub(rd).normalize();
      toCam.copy(rd).multiplyScalar(-1);
      rock.uniforms.uFront.value.copy(tan).add(tmp.copy(toCam).multiplyScalar(0.45)).normalize();
      rock.uniforms.uNear.value = smooth(40, 82, rs.deg);
      rock.uniforms.uHot.value = 1.0; rock.uniforms.uSunC.value.setRGB(0.5, 0.4, 0.3).multiplyScalar(1 - 0.75 * smooth(8, 40, rs.deg)); rock.uniforms.uTime.value = s.v; rock.uniforms.uSun.value.copy(sh.GU.uSun.value);
      rock.uniforms.uSky.value.setRGB(0.35, 0.18, 0.1);
      // the fire on its leading edge, in front of the buildings once it is near: a ring of glows along the front half of its outline
      side.crossVectors(rd, tan).normalize();
      const nG = 26, gk = (0.35 + 0.65 * smooth(6, 30, rs.deg)) * (1 - 0.92 * smooth(22, 50, rs.deg));
      for (let i = 0; i < nG; i++) {
        const a = (i / (nG - 1) - 0.5) * Math.PI * 1.15;                 // -100..100 degrees round the front
        const ca = Math.cos(a), sa = Math.sin(a), wob = 0.9 + 0.12 * Math.sin(lv * 13 + i * 2.1);
        tmp.copy(tan).multiplyScalar(ca).addScaledVector(side, sa).multiplyScalar(rr * 1.02 * wob)
          .addScaledVector(rd, RS - rr * 0.6).add(camera.position);
        const sz = rr * (0.55 + 0.35 * ca);
        glows.add(tmp.x, tmp.y, tmp.z, sz, 1.4 * gk * ca * ca, 0.75 * gk * ca * ca, 0.22 * gk * ca * ca);
      }
      // ---- the palms: smoke from the fronds facing it, then flames in the crowns, then embers ----
      for (const t of TF) {
        const tr = TREES[t.i];
        const sm = smooth(t.tIgn - 1.0, t.tIgn, lv), f = smooth(t.tIgn, t.tIgn + 0.6, lv);
        const cy = tr.topY - 0.6;
        if (sm > 0 && f < 0.5) for (let k = 0; k < 3; k++) {
          const T = 3.0, age = ((lv + k * T / 3 + t.seed * T) % T + T) % T;
          smoke.puff(tr.topX + 0.4 * age, cy + 1 + 2.5 * age, tr.topZ, 0.5 + 0.8 * age, 0.45 * sm * (1 - age / T), 0.6, 0, (t.seed + k * 0.23) % 1);
        }
        if (f <= 0) continue;
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + t.seed * 6, rr2 = tr.r * (k % 2 ? 0.75 : 0.35);
          fire.add(tr.topX + Math.cos(a) * rr2, cy - (k % 2) * 0.5, tr.topZ + Math.sin(a) * rr2, tr.r * 1.3, (3.2 + 2.4 * f) * (0.8 + 0.3 * Math.sin(lv * 3 + k + t.seed * 9)), f, t.seed + k * 0.11);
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
        const f = smooth(b.tIgn, b.tIgn + 1.0, lv);
        if (f <= 0) continue;
        const gy = groundY(b.z);
        fire.add(b.x, gy + 0.3, b.z, b.w, (2.6 + 1.5 * f) * (0.85 + 0.25 * Math.sin(lv * 3 + b.seed * 10)), f, b.seed);
        glows.add(b.x - Math.sign(b.x) * 1.0, gy + 2, b.z, 5, 2.4 * f, 0.8 * f, 0.15 * f);
      }
      // ---- embers drifting up, grit raining down ----
      {
        const k = smooth(LV_EMBER, LV_EMBER + 1.0, lv);
        if (k > 0.01) for (const em of EMBERS) {
          const T = 4.5, age = ((lv * em.sp + em.ph) % T + T) % T, tw = 0.5 + 0.5 * Math.sin(lv * 9 + em.ph * 5);
          glows.add(em.x + em.dr * age + Math.sin(age * 2 + em.ph), groundY(em.z) + 1 + 3.2 * age, em.z, 0.1, 3.0 * k * tw, 1.0 * k * tw, 0.2 * k * tw);
        }
        const k2 = smooth(LV_GRIT, LV_GRIT + 0.8, lv);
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
