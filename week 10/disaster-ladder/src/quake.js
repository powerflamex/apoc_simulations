// Stop 3, EARTHQUAKE: a bright afternoon and the whole street shaking from the first frame. At 1 s the road splits 3 m to the left of
// you: a black crack races away down the avenue to the quay, widening (ground.js draws it from uCrackTip / uCrackW), asphalt flies up
// out of it, the palms beside it lean into it and go over, lamp posts fold, the crowd steps back from its edge and drops to a crouch.
// The windows blow out and the tops of the buildings along the far end of the avenue lean into the street and sink (city.js: uFall,
// each building its own moment), dust rolling up the street at you, and last the waterfront tower's top goes over in a giant cloud.
import * as THREE from 'three';
import { CAM0, TREES, LAMPS, groundY } from './layout.js';
import { crackTip, crackW } from './timeline.js';
import { crackXAt } from './ground.js';
import { smooth, clamp, lerp, rng } from './util.js';

export function makeQuake(scene, sh) {
  const { smoke, glows, city, GU, CU } = sh;
  // asphalt thrown out of the crack
  const N = 44, R = rng(3030);
  const rocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x8a8782, roughness: 0.9 }), N);
  rocks.frustumCulled = false; rocks.visible = false; rocks.castShadow = true;
  scene.add(rocks);
  const ROCKS = Array.from({ length: N }, () => ({ z: CAM0.z - 9 - R() * 50, t0: 1.0 + R() * 1.5, v: [(R() - 0.5) * 5, 3 + R() * 5, (R() - 0.5) * 3], s: 0.12 + R() * 0.32, rot: [R() * 6, R() * 6, R() * 6], sp: [(R() - 0.5) * 8, (R() - 0.5) * 8, (R() - 0.5) * 8] }));
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  // the far buildings that shed their tops: where their dust comes from
  const COLS = Array.from({ length: 16 }, (_, i) => { const r = rng(88 + i); return { side: i % 2 ? 1 : -1, z: -30 - r() * 52, t0: 2.4 + r() * 3.6, ph: r() }; });

  return {
    frame(s, sh) {
      if (!s) { rocks.visible = false; return; }
      const { lv } = s, L = s.L, hz = s.hz;
      const shake = (0.7 + 0.3 * smooth(0, 0.8, lv)) * (1 - 0.35 * smooth(5.0, 7.6, lv));
      hz.shake = shake; hz.crackX = crackXAt(CAM0.z - 8);
      hz.camShake = 0.62 * shake;
      L.ab = 0.35 * shake; L.fill = 0.05 * smooth(2.0, 6.5, lv); L.fillCol.set(0.62, 0.52, 0.42);
      L.smokeLight = new THREE.Color(1.9, 1.75, 1.55);
      // the crack, the glass, the tops of the buildings
      GU.uCrackTip.value = crackTip(lv); GU.uCrackW.value = crackW(lv);
      CU.uCrack.value = smooth(1.4, 4.2, lv) * 0.95;
      CU.uFall.value = smooth(2.4, 7.4, lv);
      // palms: the row beside the crack goes over into it, nearest first; the far row sways
      TREES.forEach((t, i) => {
        const ti = 1.0 + Math.max(0, (CAM0.z - t.z)) / 160 + 0.3 * t.seed;
        const sway = 0.07 * shake * Math.sin(lv * 9 + t.seed * 20);
        if (t.x < 0) { const fall = smooth(ti, ti + 1.0, lv); city.treeBend[2 * i] = 1.35 * fall + sway; city.treeBend[2 * i + 1] = sway * 0.6; }
        else { city.treeBend[2 * i] = -0.25 * smooth(ti + 0.5, ti + 2.5, lv) + sway; city.treeBend[2 * i + 1] = sway * 0.7; }
      });
      // lamp posts: they sway, the one in the middle and the ones at the end of the avenue fold into the street
      LAMPS.forEach((l, k) => {
        const sway = 0.06 * shake * Math.sin(lv * 8.5 + k * 1.7);
        let bx = sway, bz = 0.5 * sway;
        if (l.x === 3.4) bx = -1.45 * smooth(2.5, 3.5, lv) + sway;
        else if (l.z < -30 && l.z > -112) bx = -Math.sign(l.x) * 1.2 * smooth(2.8 + 0.8 * ((k * 0.37) % 1), 4.0 + 0.8 * ((k * 0.37) % 1), lv) + sway;
        city.lampBend[2 * k] = bx; city.lampBend[2 * k + 1] = bz;
      });
      rocks.visible = true;
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s, shake = s.hz.shake;
      const tip = crackTip(lv), W = crackW(lv);
      // ---- dust jets up out of the crack ----
      if (lv > 0.9) for (let k = 0; k < 30; k++) {
        const z = CAM0.z + 14 - k * 3.0 - 1.4 * ((k * 0.61) % 1);
        if (z < tip + 2) continue;
        const T = 1.9, age = (lv * 1.0 + k * 0.37) % T, u = age / T;
        smoke.puff(crackXAt(z) + 0.5 * Math.sin(k * 3 + lv * 3), groundY(z) + 0.2 + 5.5 * u, z, 0.7 + 1.8 * u + 0.6 * W, 0.62 * (1 - u) * smooth(0.9, 1.4, lv) * (k < 4 ? 0.5 : 1), 0.62, 0, (k * 0.137 + 0.3) % 1);
      }
      // ---- the tops come down: dust from where each one sits, rolling up the street ----
      for (const c of COLS) {
        const a = lv - c.t0;
        if (a < 0) continue;
        const x = c.side * 24, T = 4.0;
        for (let k = 0; k < 6; k++) {
          const u = Math.min(1, a / 3.5) * ((k + 1) / 6), age = ((a + k * 0.6) % T) / T;
          smoke.puff(x - c.side * (6 + 10 * u) * (0.4 + age), groundY(c.z) + 6 + 26 * u * (0.5 + 0.5 * age), c.z + (k - 3) * 2.5, 7 + 7 * u, 0.55 * smooth(0, 0.6, a) * (1 - 0.5 * age), 0.66, 0, (c.ph + k * 0.31) % 1);
        }
      }
      // the great cloud that rolls up the avenue (it stays in the far half so the street shows)
      {
        const a = lv - 3.0;
        if (a > 0) for (let k = 0; k < 44; k++) {
          const r = rng(500 + k), front = -100 + 11 * a, z = front - r() * 60, x = (r() - 0.5) * 46, rad = 3.5 + 4.5 * r();
          smoke.puff(x, groundY(z) + 2 + 20 * r() * smooth(0, 2.5, a), z + 5 * Math.sin(lv + k), rad, 0.34 * smooth(0, 1.2, a), 0.62 + 0.2 * r(), 0, r());
        }
      }
      // the waterfront tower: its top goes over in a cloud
      {
        const a = lv - (2.4 + 0.55 * 5.0);
        if (a > -0.3) for (let k = 0; k < 40; k++) {
          const r = rng(900 + k), u = clamp(a / 3.4), y0 = 52 + 34 * r() * u, rad = 7 + 11 * r() * (0.4 + u);
          smoke.puff(-30 + (r() - 0.35) * 34 * (0.4 + u), y0, -96 + (r() - 0.5) * 22, rad, 0.62 * smooth(-0.3, 0.8, a), 0.58 + 0.2 * r(), 0, r());
        }
      }
      // ---- asphalt out of the crack ----
      ROCKS.forEach((k, i) => {
        const t = lv - k.t0;
        if (t < 0 || t > 3.0) { rocks.setMatrixAt(i, zero); return; }
        const x0 = crackXAt(k.z), x = x0 + k.v[0] * t, z = k.z + k.v[2] * t, y = groundY(k.z) + 0.3 + k.v[1] * t - 4.9 * t * t;
        if (y < groundY(z) + 0.1) { rocks.setMatrixAt(i, zero); return; }
        e4.set(k.rot[0] + t * k.sp[0], k.rot[1] + t * k.sp[1], k.rot[2] + t * k.sp[2]);
        m4.compose(p4.set(x, y, z), q4.setFromEuler(e4), s4.set(k.s, k.s * 0.6, k.s));
        rocks.setMatrixAt(i, m4);
      });
      rocks.instanceMatrix.needsUpdate = true;
      // ---- sparks where the power lines snap ----
      for (const [t0, x, z] of [[2.7, 10, -34], [3.4, -9, -52], [4.5, 8, -70]]) {
        const t = lv - t0;
        if (t > 0 && t < 1.2) for (let k = 0; k < 14; k++) {
          const r = rng(70 + k + Math.round(t0 * 10)), a = r() * 6.28, sp = 2 + r() * 7;
          glows.add(x + Math.cos(a) * sp * t, groundY(z) + 7 + 5 * r() * t - 4.9 * t * t * 0.5, z + Math.sin(a) * sp * t * 0.4, 0.2, 3.2 * (1 - t / 1.2), 1.8 * (1 - t / 1.2), 0.6 * (1 - t / 1.2));
        }
      }
    },
  };
}
