// Stop 5, TSUNAMI: bright and clear again. The bay has pulled back: the quay is a wall above wet mud flats with boats lying on their
// sides, and a white line stands on the horizon; it rises into a wave 62 m high (taller than every building on the avenue: the
// rooftops are the ruler) and comes down the bay, over the quay and up the street at you. The wave is tsunami-sizes' breaking wall
// (wave.js: a steep face, a curling lip, foam), the water under it the bay's own sea (ground.js uLevel). Palms and lamp posts go over as
// the front passes, cars lift and are carried up the street, spray billows off the crest. The crowd runs up the street past you.
import * as THREE from 'three';
import { makeWave } from './wave.js';
import { CAM0, TREES, LAMPS, groundY, SEA_Y, QUAY } from './layout.js';
import { waveFront } from './timeline.js';
import { smooth, clamp, lerp, rng } from './util.js';

const bedY = (z) => Math.max(SEA_Y - 1.5 - 0.028 * Math.max(-z - 120, 0), -70);

export function makeTsunami(scene, sh) {
  const { smoke, glows, city, GU } = sh;
  const wave = makeWave(scene);
  wave.mesh.visible = false;
  // ---- boats stranded on the mud ----
  const R = rng(777);
  const boats = new THREE.Group();
  const COL = [0xf2efe8, 0x2f6fd0, 0xd8342c, 0xe8c030, 0x2e9a5a, 0xf2efe8];
  for (let i = 0; i < 11; i++) {
    const z = -150 - R() * 280, x = (R() - 0.5) * (60 + (-z - 120) * 0.7), L = 6 + R() * 7;
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(L * 0.3, L * 0.16, L), new THREE.MeshStandardMaterial({ color: COL[i % COL.length], roughness: 0.6 }));
    const cab = new THREE.Mesh(new THREE.BoxGeometry(L * 0.2, L * 0.12, L * 0.3), new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.7 }));
    cab.position.set(0, L * 0.14, -L * 0.1);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, L * 0.7, 5), new THREE.MeshStandardMaterial({ color: 0xcfcfcf }));
    mast.position.set(0, L * 0.4, L * 0.1);
    hull.castShadow = cab.castShadow = true;
    g.add(hull, cab, mast);
    g.position.set(x, bedY(z) + L * 0.06, z);
    g.rotation.set((R() - 0.5) * 0.2, R() * 6, (R() < 0.5 ? 1 : -1) * (0.35 + 0.6 * R()));
    boats.add(g);
  }
  boats.visible = false;
  scene.add(boats);
  const hv = new THREE.Vector3();

  return {
    frame(s, sh) {
      if (!s) { wave.mesh.visible = false; boats.visible = false; return; }
      const { lv } = s, L = s.L, hz = s.hz;
      const D = waveFront(lv);
      // the bay draws back and stays back
      GU.uLevel.value = -14 * smooth(-1.2, 1.4, lv);
      boats.visible = true;
      // the wave
      const H = 8 + 68 * Math.pow(smooth(0, 3.8, lv), 0.8);
      const curl = 0.15 + 0.75 * smooth(0.8, 5.0, lv);
      wave.set(H, Math.max(D, 3.5), curl, lv, 3.3, { cam: { x: CAM0.x, z: CAM0.z }, cap: true });
      wave.mesh.visible = true;
      const u = wave.u;
      u.uSun.value.copy(GU.uSun.value); u.uTop.value.copy(L.hi); u.uHor.value.copy(L.lo); u.uHaze.value.copy(L.haze); u.uHazeK.value = 0.00003;
      u.uSunC.value.set(1, 0.95, 0.85); u.uAmb.value.set(0.45, 0.55, 0.7);
      u.uFoamK.value = 1.0; u.uMud.value = 0.0;
      hz.camShake = 0.1 + 0.55 * smooth(3.5, 8.3, lv);
      L.ab = 0.2 * smooth(5, 8, lv);
      const zF = CAM0.z - D;
      hz.wave = { zFront: zF, depthAt: (z) => Math.min(H, Math.max(0, (zF - z) * 0.9)) };
      // palms and lamp posts go over (away from the sea) as the front passes; a push of air just ahead of it
      TREES.forEach((t, i) => {
        const dz = t.z - zF;
        const lean = smooth(26, 0, dz) * 0.18 + smooth(0, 15, -dz) * 1.35;
        if (lean > 0) { city.treeBend[2 * i + 1] = lean; city.treeBend[2 * i] = 0.2 * Math.sin(lv * 6 + t.seed * 9) * smooth(0, 10, -dz); }
      });
      LAMPS.forEach((l, k) => {
        const dz = l.z - zF, bz = smooth(26, 0, dz) * 0.06 + smooth(0, 12, -dz) * 1.3;
        if (bz > 0) city.lampBend[2 * k + 1] = bz;
      });
      // the last second: spray in the air
      L.fill = 0.25 * smooth(7.2, 8.4, lv); L.fillCol = new THREE.Color(0.85, 0.92, 0.95);
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s;
      // spray off the crest and foam at the toe
      for (let i = 0; i < wave.NL; i += 7) {
        const c = wave.crest[i];
        if (!c || Math.abs(c.x - CAM0.x) > 140 + 0.5 * Math.abs(c.z - CAM0.z)) continue;
        for (let k = 0; k < 3; k++) {
          const T = 1.6, age = ((lv + k * T / 3 + i * 0.13) % T) / T;
          smoke.puff(c.x + 2 * Math.sin(i + k), c.y + 1 + 12 * age, c.z + 6 * age, 2.5 + 7 * age, 0.5 * (1 - age) * smooth(0, 2, lv), 0.97, 0, (i * 0.37 + k * 0.21) % 1);
        }
        const tp = wave.toe[i];
        if (tp && Math.abs(tp.x - CAM0.x) < 90) smoke.puff(tp.x, tp.y + 1.5, tp.z, 3 + 0.04 * 62, 0.35, 0.95, 0, (i * 0.19) % 1);
      }
    },
  };
}
