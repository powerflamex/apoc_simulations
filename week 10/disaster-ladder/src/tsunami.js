// Stop 5, TSUNAMI: bright and clear again. The bay has pulled back: the quay is a wall above wet mud flats with boats lying on their
// sides, and a white line stands on the horizon; it rises into a wave 76 m high (taller than every building on the avenue: the
// rooftops are the ruler) and comes down the bay, over the quay and up the street at you. The wave is tsunami-sizes' breaking wall
// (wave.js: a steep face, a curling lip, foam), the water under it the bay's own sea (ground.js uLevel).
// It breaks what it reaches, front to back, seen happening: the glass bursts floor by floor from the street up just ahead of it
// (city.js), the buildings go over toward you, are carried and sink (city.js), the palms snap, are carried and go under one by
// one, the lamp posts fold, the awnings, signs and screens are torn off, the cars and the streetcar are picked up and tumble up the
// face, and the face is full of debris (boards, roof sheets, crates, pieces of the buildings it has knocked down). Nothing it has
// passed is left standing. The crowd runs up the street past you. The last picture is the face and its lip over you, then the white.
import * as THREE from 'three';
import { makeWave } from './wave.js';
import { CAM0, TREES, LAMPS, groundY, SEA_Y, QUAY, STREETCAR, BLD } from './layout.js';
import { waveFront } from './timeline.js';
import { smooth, clamp, lerp, rng } from './util.js';

const bedY = (z) => Math.max(SEA_Y - 1.5 - 0.028 * Math.max(-z - 120, 0), -70);
const BETA_OF = (x, z) => Math.atan2(x - CAM0.x, CAM0.z - z + 18);

export function makeTsunami(scene, sh) {
  const { smoke, glows, city, GU, CU } = sh;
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
    g.userData.z0 = z;
    boats.add(g);
  }
  boats.visible = false;
  scene.add(boats);

  // ---- debris in the face: boards, roof sheets, crates, signs; and once the street's buildings go over, pieces of them ----
  const ND = 240;
  const deb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), ND);
  deb.frustumCulled = false; deb.castShadow = false;
  deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(deb);
  const DC = [0x8a6a48, 0x6e5238, 0xb08a5a, 0xd8d4cc, 0x9aa0a8, 0x5a5e66, 0xc83a2a, 0x2f6fd0, 0xe8c030, 0xf2efe8, 0x3a8a5a, 0x7a3a2a];
  // the avenue's front buildings near the street: their colours go into the water as they are knocked down
  const NEAR_B = BLD.filter((b) => Math.abs(b.x) < 60 && b.z > QUAY - 10 && b.z < CAM0.z - 6 && b.h < 70);
  const DEB = Array.from({ length: ND }, (_, i) => {
    const big = i < 50;                                   // pieces of buildings (only once some have gone over)
    const src = big ? NEAR_B[i % NEAR_B.length] : null;
    const s = big ? 3 + R() * 5 : 0.4 + R() * 2.4;
    return {
      beta: big ? clamp(BETA_OF(src.x * 0.75, src.z), -0.5, 0.5) + (R() - 0.5) * 0.12 : (R() * 2 - 1) * 0.5,
      ph: R(), sp: 0.22 + 0.25 * R(), side: R() < 0.5 ? -1 : 1,
      sx: s * (big ? 1.4 : 0.5 + R() * 2.5), sy: s * (big ? 0.8 : 0.08 + R() * 0.5), sz: s * (big ? 1.1 : 0.4 + R() * 1.2),
      w: [1 + R() * 3, 1 + R() * 3, 1 + R() * 3], big, src,
    };
  });
  const dcol = new THREE.Color();
  DEB.forEach((d, i) => { deb.setColorAt(i, d.big ? dcol.set(d.src.col) : dcol.set(DC[i % DC.length])); });
  deb.instanceColor.needsUpdate = true;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);

  // the palms and lamp posts break in turn as the front reaches them (TREES / LAMPS z)
  const TS = TREES.map((t) => ({ seed: t.seed, side: Math.sign(t.x) || 1 }));
  let st = { H: 8, curl: 0.15, zF: -1e5, D: 640, lv: 0 };
  const faceZ = (y) => st.zF - wave.lead(st.curl, clamp(y / Math.max(st.H, 1), 0.02, 0.85)) * st.H;

  return {
    frame(s, sh) {
      if (!s) { wave.mesh.visible = false; boats.visible = false; deb.visible = false; return; }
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
      const zF = CAM0.z - Math.max(D, 3.5);
      st = { H, curl, zF, D, lv };
      hz.wave = { zFront: zF, H, sea: SEA_Y, faceZ, depthAt: (z) => Math.min(H, Math.max(0, (zF - z) * 0.9)) };
      // the buildings: glass bursting ahead of the front, knocked over and carried behind it (city.js); signs etc. torn off
      CU.uWaveZ.value = zF; CU.uWaveH.value = H;
      city.stripPast(zF);
      // the boats on the mud are taken as it passes
      for (const b of boats.children) b.visible = b.userData.z0 < zF - 30 ? false : true;
      // the palms: a push of air just ahead; at the front they snap over toward you, then are carried and go under
      TREES.forEach((t, i) => {
        const pass = zF - t.z;                                   // m the front has run past it (< 0: still to come)
        if (pass < -26) return;
        const snap = smooth(-1, 7, pass);
        city.treeBend[2 * i + 1] = smooth(-26, 0, pass) * 0.2 + snap * 1.35;
        city.treeBend[2 * i] = TS[i].side * 0.25 * snap * Math.sin(TS[i].seed * 9) + 0.15 * Math.sin(lv * 6 + t.seed * 9) * snap;
        city.treeMove[2 * i] = 14 * smooth(5, 28, pass);           // under
        city.treeMove[2 * i + 1] = 0.5 * Math.max(0, pass - 3);    // carried
      });
      LAMPS.forEach((l, k) => {
        const pass = zF - l.z;
        if (pass < -26) return;
        city.lampBend[2 * k + 1] = smooth(-26, 0, pass) * 0.06 + smooth(-1, 6, pass) * 1.45;
        city.lampBend[2 * k] = 0.3 * smooth(0, 8, pass) * (l.x < 0 ? -1 : 1);
      });
      // the streetcar: picked up and rolled up the face
      {
        const pass = zF - (STREETCAR.z - STREETCAR.len / 2);
        if (pass > 0) {
          const rt = pass / 26;
          const up = (0.06 + 0.3 * smooth(0, 1.4, rt)) * H;
          const zz = Math.max(STREETCAR.z, faceZ(up) + 5 - 20 * smooth(1.6, 2.5, rt));
          hz.sc = { x: STREETCAR.x + 3 * smooth(0, 1.5, rt), y: Math.max(groundY(zz), SEA_Y) + up, z: zz, rx: 1.9 * rt, ry: 0.5 * rt, rz: 0.35 * Math.sin(rt * 2) };
        }
      }
      // the last moments: no grey wall of spray; just a quick white-out as it reaches the lens
      L.fill = 0.35 * smooth(8.22, 8.4, lv); L.fillCol = new THREE.Color(0.85, 0.92, 0.95);
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s;
      const { H, curl, zF, D } = st;
      // ---- the debris in the face ----
      deb.visible = true;
      const broken = smooth(0, 3, zF - (-110));                 // the buildings' pieces show once the front is in the street
      DEB.forEach((d, i) => {
        // cycle up the face: born in the foam at the toe, carried up, taken in near the lip
        const a = ((lv * d.sp + d.ph) % 1 + 1) % 1;
        const hr = 0.04 + 0.62 * a;
        const vis = (d.big ? broken * (d.src.z > zF - 4 ? 0 : 1) : 1) * smooth(0, 0.06, a) * (1 - smooth(0.86, 1, a)) * smooth(1.2, 2.6, lv);
        if (vis < 0.02 || D > 700) { deb.setMatrixAt(i, zero); return; }
        const y0 = hr * H;
        const z = faceZ(y0) + 1.0 + 0.6 * d.sy;
        const x = CAM0.x + Math.tan(d.beta) * (CAM0.z - z + 18);
        const yy = Math.max(groundY(z), SEA_Y) + y0 * (1 - 0.3 * smooth(0.2, 0.6, Math.abs(d.beta)));
        const t = lv + d.ph * 7;
        e.set(d.w[0] * t, d.w[1] * t, d.w[2] * t);
        q.setFromEuler(e);
        m4.compose(p.set(x, yy, z), q, sc.set(d.sx * vis, d.sy * vis, d.sz * vis));
        deb.setMatrixAt(i, m4);
      });
      deb.instanceMatrix.needsUpdate = true;
      // ---- spray off the crest; foam bursting at the toe (not right at the lens: the last picture is the face, not a grey fog) ----
      for (let i = 0; i < wave.NL; i += 7) {
        const c = wave.crest[i];
        if (!c || Math.abs(c.x - CAM0.x) > 140 + 0.5 * Math.abs(c.z - CAM0.z)) continue;
        for (let k = 0; k < 3; k++) {
          const T = 1.6, age = ((lv + k * T / 3 + i * 0.13) % T) / T;
          smoke.puff(c.x + 2 * Math.sin(i + k), c.y + 1 + 12 * age, c.z + 6 * age, 2.5 + 7 * age, 0.5 * (1 - age) * smooth(0, 2, lv), 0.97, 0, (i * 0.37 + k * 0.21) % 1);
        }
        const tp = wave.toe[i];
        const dc = tp ? Math.hypot(tp.x - CAM0.x, tp.z - CAM0.z) : 0;
        if (tp && Math.abs(tp.x - CAM0.x) < 90 && dc > 34) smoke.puff(tp.x, tp.y + 1.5, tp.z, 3 + 0.04 * 62, 0.35 * smooth(34, 60, dc), 0.95, 0, (i * 0.19) % 1);
      }
      // ---- bursts where it hits things: white spray thrown up off each palm, lamp and building front as the front reaches it ----
      for (const t of TREES) {
        const pass = zF - t.z;
        if (pass < -2 || pass > 14) continue;
        const k2 = smooth(-2, 1, pass) * (1 - smooth(6, 14, pass));
        if (CAM0.z - t.z < 22) continue;
        for (let j = 0; j < 3; j++) smoke.puff(t.x + (j - 1) * 2.2, groundY(t.z) + 1.5 + 0.8 * j + 0.3 * pass, t.z + 1 + j, 2.0 + 0.25 * pass, 0.45 * k2, 0.96, 0, (t.seed + j * 0.3) % 1);
      }
      for (const side of [-1, 1]) {
        // along both building fronts, the water bursting up the walls as it hits them
        for (let j = 0; j < 4; j++) {
          const zz = zF - 2 - j * 4, dcam = CAM0.z - zz;
          if (dcam < 30) continue;
          smoke.puff(side * 20.5, groundY(zz) + 4 + 7 * j, zz, 5 + 2 * j, 0.5 * smooth(0.5, 2.5, lv), 0.96, 0, (j * 0.29 + (side > 0 ? 0.5 : 0)) % 1);
        }
      }
    },
  };
}
