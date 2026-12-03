// Stop 1, THUNDERSTORM: three bolts, each nearer to you than the one before. The first is already hitting the lamp post down the
// street on frame 0 (a jagged channel from the cloud with branches, drawn as short bright segments; the clouds light up from inside;
// sparks, a flash on the post); the second splits a palm on the neutral ground (its crown goes up in flames); the third hits the
// palm 20 m from you. Hail bounces off the road all through (white streaks falling, bright bounces), cracks the windscreens of the
// cars on the road one by one (white star cracks, glass sparkling) and a dozen panes of the streetcar. Rain is in the post pass.
import * as THREE from 'three';
import { TREES, LAMPS, CAM0, YOU, groundY } from './layout.js';
import { BOLTS } from './timeline.js';
import { rng, smooth, clamp, lerp } from './util.js';

const T_STROKES = [[0, 1.0, 0.07], [0.11, 0.8, 0.06], [0.21, 0.55, 0.08], [0.33, 0.35, 0.1]];
export const boltI = (t) => {
  if (t < -0.03) return 0;
  let I = 0.22 * Math.exp(-Math.max(t, 0) / 0.3);
  for (const [ti, a, w] of T_STROKES) { const u = t - ti; if (u > -0.01) I = Math.max(I, a * Math.exp(-Math.max(u, 0) / w) * smooth(-0.01, 0.004, u)); }
  return I;
};

// a jagged channel from top to bottom: midpoint displacement, then a few branches
function makeBolt(top, bot, seed) {
  const R = rng(seed);
  let pts = [top.clone(), bot.clone()];
  let amp = 17;
  for (let lvl = 0; lvl < 6; lvl++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], m = a.clone().add(b).multiplyScalar(0.5);
      const k = lvl === 5 ? amp * 0.5 : amp;
      m.x += (R() - 0.5) * 2 * k; m.z += (R() - 0.5) * 2 * k * 0.6; m.y += (R() - 0.5) * k * 0.3;
      out.push(m, b);
    }
    pts = out; amp *= 0.5;
  }
  pts[pts.length - 1].copy(bot);
  const branches = [];
  for (let b = 0; b < 6; b++) {
    const i0 = Math.floor((0.08 + 0.7 * R()) * (pts.length - 1)), p0 = pts[i0];
    const dir = new THREE.Vector3((R() - 0.5) * 2, -0.35 - 0.5 * R(), (R() - 0.5) * 1.2).normalize();
    const n = 7 + Math.floor(R() * 4), len = 3 + R() * 3.2;
    const bp = [p0.clone()];
    for (let i = 1; i <= n; i++) {
      const p = bp[i - 1].clone().addScaledVector(dir, len);
      p.x += (R() - 0.5) * len * 0.9; p.z += (R() - 0.5) * len * 0.5; p.y += (R() - 0.5) * len * 0.3;
      bp.push(p);
    }
    branches.push(bp);
  }
  return { pts, branches };
}

export function makeStorm(scene, sh) {
  const { glows, smoke, fire, streaks, city, traffic } = sh;
  // ---- where the bolts hit ----
  const lamp = LAMPS.find((l) => l.x === 3.4 && l.z === -58);
  const lampHead = new THREE.Vector3(lamp.x - 2.4, groundY(lamp.z) + 9.35, lamp.z);
  const treeAt = (wantD, side) => {
    let best = 0, bd = 1e9;
    TREES.forEach((t, i) => { if (side && Math.sign(t.x) !== side) return; const d = Math.abs(Math.hypot(t.x - YOU.x, t.z - YOU.z) - wantD); if (d < bd) { bd = d; best = i; } });
    return best;
  };
  const t1 = treeAt(38, -1), t2 = treeAt(21, 1);
  const crown = (i) => new THREE.Vector3(TREES[i].topX, TREES[i].topY + 0.4, TREES[i].topZ);
  const TARGET = [lampHead, crown(t1), crown(t2)];
  BOLTS[1].tree = t1; BOLTS[2].tree = t2;
  TARGET.forEach((p, i) => { BOLTS[i].t = [-0.01, 3.1, 5.6][i]; BOLTS[i].d = Math.round(Math.hypot(p.x - YOU.x, p.z - YOU.z)); BOLTS[i].p = p; });
  const BOLT = TARGET.map((p, i) => makeBolt(new THREE.Vector3(p.x + (i === 1 ? 10 : -9), p.y + 240, p.z - 25), p, 300 + i * 17));
  // sparks: planned once per bolt
  const SPARKS = TARGET.map((_, i) => { const R = rng(900 + i); return Array.from({ length: 46 }, () => { const a = R() * 6.283, sp = 3 + R() * 12; return { v: [Math.cos(a) * sp, 3 + R() * 9, Math.sin(a) * sp * 0.7], life: 0.5 + R() * 0.7, size: 0.1 + R() * 0.14 }; }); });
  // hail
  const HAIL = Array.from({ length: 420 }, () => { const R = Math.random; return null; });
  { const R = rng(4455); for (let i = 0; i < HAIL.length; i++) HAIL[i] = { r: R(), r2: R(), ph: R(), r3: R(), sl: (R() - 0.5) * 0.4 }; }
  // windscreen cracks: a star pattern drawn once
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  {
    const g = cv.getContext('2d'); g.clearRect(0, 0, 256, 128);
    const R = rng(77); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round';
    const cx = 120 + R() * 20, cy = 54 + R() * 20;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283 + R() * 0.3; let x = cx, y = cy; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, y);
      const n = 5 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) { const l = 12 + R() * 22; x += Math.cos(a + (R() - 0.5) * 0.5) * l; y += Math.sin(a + (R() - 0.5) * 0.5) * l * 0.55; g.lineTo(x, y); g.lineWidth = Math.max(0.7, g.lineWidth * 0.82); }
      g.stroke();
    }
    g.lineWidth = 1; for (let r = 18; r < 70; r += 17) { g.beginPath(); g.ellipse(cx, cy, r, r * 0.55, 0, 0, 6.283); g.globalAlpha = 0.5; g.stroke(); g.globalAlpha = 1; }
  }
  const tex = new THREE.CanvasTexture(cv);
  const decal = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.35, 0.68), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false }), 8);
  decal.frustumCulled = false; decal.visible = false; decal.renderOrder = 3;
  scene.add(decal);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qn = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const NORM = new THREE.Vector3(0, 0.82, -0.57).normalize();
  const nq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), NORM);
  const CRACK_T = [-0.4, -0.15, 0.55, 1.25, 2.0, 2.9, 3.8, 4.6];
  let chosen = [];

  return {
    frame(s, sh) {
      if (!s) { decal.visible = false; return; }
      const { lv } = s, L = s.L;
      // the light of whichever bolt is on: the clouds from inside, a flash from its side
      let I = 0, which = 0;
      BOLTS.forEach((b, i) => { const v = boltI(lv - b.t); if (v > I) { I = v; which = i; } });
      const weight = [0.4, 0.65, 0.9][which];
      L.flash = I * weight;
      const p = TARGET[which];
      L.flashDir.set(p.x - CAM0.x, 0.9 * 60, 0.4 * (p.z - CAM0.z)).normalize();
      L.boltAz = Math.atan2(p.x - CAM0.x, -(p.z - CAM0.z)) * 180 / Math.PI;
      L.boltEl = Math.atan2(p.y - 2.75, Math.hypot(p.x - CAM0.x, p.z - CAM0.z)) * 180 / Math.PI + 8;
      L.boltK = I * 1.2;
      L.blur = 0; L.ab = 0.35 * I; L.bloom = 0.28 + 0.2 * I;
      s.hz.camShake = 0.15 + 0.5 * (which === 2 ? boltI(lv - BOLTS[2].t) : 0);
      // the palms that were hit burn
      for (const b of BOLTS) if (b.tree !== undefined) city.treeBurn[b.tree] = 0.9 * smooth(b.t + 0.15, b.t + 1.6, lv);
      L.rain = 0.9 - 0.5 * smooth(5.8, 7.0, lv) * 0;
      // the streetcar and the cars: which windscreens crack
      decal.visible = true;
      chosen = [];
      for (const c of traffic.cracked) { const dz = CAM0.z - c.z, dx = c.x - CAM0.x; if (Math.abs(dx) / dz < 0.42 && dz > 14) chosen.push(c); }
      chosen.sort((a, b) => (CAM0.z - a.z) - (CAM0.z - b.z));
      chosen = chosen.slice(0, 8);
      chosen.forEach((c, i) => {
        const t = lv - CRACK_T[i];
        if (t < 0) { decal.setMatrixAt(i, zero); return; }
        // the windscreen: 0.6 m back from the nose along the car, a little above the bonnet
        const yaw = c.c.yaw;
        e.set(0, yaw, 0); q.setFromEuler(e);
        const off = new THREE.Vector3(0, 1.15, -0.62).applyQuaternion(q);
        const qq = q.clone().multiply(nq);
        m4.compose(pos.set(c.x + off.x, c.y + off.y, c.z + off.z), qq, one);
        decal.setMatrixAt(i, m4);
      });
      for (let i = chosen.length; i < 8; i++) decal.setMatrixAt(i, zero);
      decal.instanceMatrix.needsUpdate = true;
    },
    late(s, sh) {
      if (!s) return;
      const { lv } = s;
      // ---- the bolts ----
      BOLT.forEach((bolt, bi) => {
        const t = lv - BOLTS[bi].t, I = boltI(t);
        if (I <= 0.01) return;
        const c = 4.5 * I;
        for (let i = 0; i < bolt.pts.length - 1; i++) {
          const w = 4.6 * (0.7 + 0.5 * (i / bolt.pts.length));
          streaks.add(bolt.pts[i], bolt.pts[i + 1], w, w, c, c, c, 5, bi * 0.3, 0);
          streaks.add(bolt.pts[i], bolt.pts[i + 1], w * 2.4, w * 2.4, c * 0.13, c * 0.13, c * 0.18, 5, bi * 0.3, 0);
        }
        for (const br of bolt.branches) for (let i = 0; i < br.length - 1; i++) {
          const w = 1.9 * (1 - 0.6 * i / br.length);
          streaks.add(br[i], br[i + 1], w, w * 0.8, c * 0.6, c * 0.6, c * 0.6, 5, bi * 0.3, 0);
        }
        // the flash where it lands
        const p = BOLTS[bi].p;
        glows.add(p.x, p.y, p.z, 2.4 + 3 * I, 3 * I, 3 * I, 3.6 * I);
      });
      // ---- sparks and smoke at each strike, the palms on fire ----
      BOLTS.forEach((b, bi) => {
        const t = lv - b.t;
        if (t < 0) return;
        const p = b.p;
        for (const sp of SPARKS[bi]) {
          if (t > sp.life) continue;
          const u = t / sp.life, x = p.x + sp.v[0] * t, y = p.y + sp.v[1] * t - 4.9 * t * t, z = p.z + sp.v[2] * t;
          if (y < groundY(z)) continue;
          glows.add(x, y, z, sp.size, 3.2 * (1 - u), 1.6 * (1 - u), 0.5 * (1 - u));
        }
        if (bi === 0) {
          // the lamp: a fireball on the head, smoke after
          glows.add(p.x, p.y, p.z, 4, 3 * Math.exp(-t / 0.5), 1.6 * Math.exp(-t / 0.5), 0.5 * Math.exp(-t / 0.5));
          for (let k = 0; k < 4; k++) { const T = 2.6, age = (t + k * T / 4) % T; if (t < age) continue; smoke.puff(p.x - 0.4 * age, p.y + 0.8 + 2.2 * age, p.z, 0.5 + 0.8 * age, 0.5 * (1 - age / T), 0.35, 0, (k * 0.27 + 0.1) % 1); }
        } else {
          const tr = TREES[b.tree], f = smooth(0, 0.5, t);
          for (let k = 0; k < 7; k++) {
            const a = k * 0.9 + tr.seed * 6, rr = tr.r * (k % 2 ? 0.8 : 0.35);
            fire.add(tr.topX + Math.cos(a) * rr, tr.topY - 0.5 - (k % 2) * 0.5, tr.topZ + Math.sin(a) * rr, tr.r * 1.3, (3.6 + 2.4 * f) * (0.8 + 0.3 * Math.sin(lv * 3 + k + tr.seed * 9)), f, tr.seed + k * 0.11);
          }
          glows.add(tr.topX, tr.topY, tr.topZ, 6 + 3 * f, 2.6 * f, 1.0 * f, 0.2 * f);
          for (let k = 0; k < 4; k++) { const T = 3.2, age = (t + k * T / 4 + tr.seed * T) % T; if (t < age) continue; smoke.puff(tr.topX + 0.5 * age, tr.topY + 2 + 3 * age, tr.topZ, 1.0 + 1.2 * age, 0.55 * f * (1 - age / T), 0.2, 0, (tr.seed + k * 0.23) % 1); }
        }
      });
      // ---- hail ----
      const dens = 0.5 + 0.5 * smooth(0, 1.5, lv);
      const P = 0.62, Tq = new THREE.Vector3(), Hq = new THREE.Vector3();
      for (const h of HAIL) {
        if (h.r3 > dens) continue;
        const d = 3.5 + 56 * Math.pow(h.r, 1.8);
        const x = CAM0.x + (h.r2 * 2 - 1) * (0.42 * d + 0.8), z = CAM0.z - d, gy = groundY(z);
        const u = ((lv / P + h.ph) % 1 + 1) % 1;
        if (u < 0.78) {
          const f = u / 0.78, y = gy + 16 * (1 - f) + 0.15, xx = x + h.sl * (1 - f) * 4;
          Hq.set(xx, y, z); Tq.set(xx + h.sl * 0.3, y + 0.75 + 0.2 * (1 - f), z);
          const w = clamp(26 / d, 0.8, 3.0);
          streaks.add(Tq, Hq, w, w, 1.7, 1.7, 1.9, 6, h.ph, 0);
        } else {
          const b = (u - 0.78) / 0.22, hh = 0.5 * 4 * b * (1 - b);
          glows.add(x + h.sl * b * 1.2, gy + 0.08 + hh, z, 0.16 + 0.05 * (1 - b), 2.2 * (1 - b * 0.6), 2.3 * (1 - b * 0.6), 2.5 * (1 - b * 0.6));
        }
      }
      // ---- glass: sparkle where a windscreen has just cracked ----
      chosen.forEach((c, i) => {
        const t = lv - CRACK_T[i];
        if (t < 0 || t > 0.5) return;
        const R = rng(2000 + i);
        for (let k = 0; k < 14; k++) {
          const a = R() * 6.283, sp = 1 + R() * 3;
          glows.add(c.x + Math.cos(a) * sp * t * 0.6, c.y + 1.3 + Math.sin(a) * sp * t * 0.4 - 4.9 * t * t * 0.5, c.z + (R() - 0.5), 0.1, 2.4 * (1 - t / 0.5), 2.6 * (1 - t / 0.5), 2.8 * (1 - t / 0.5));
        }
      });
    },
  };
}
