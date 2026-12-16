// Procedural soundtrack for "What if a baseball was pitched at you at the speed of light?", synced to src/timeline.js.
//   node audio.mjs  -> out/soundtrack.wav
//   - the crowd: a murmur that roars at the first hit, goes quiet as each pitch comes, dead quiet at the big cracks, screams as the
//     meteor passes, is gone after the blasts
//   - every release: the whip of his arm and a thump (harder at each stop); then a rising whine through the short slow-motion lead-in,
//     and at the SNAP back to real speed a sharp zip (brighter and longer at each stop) into the hit
//   - 100 mph: a soft whoosh, then the crack of the bat (real speed)
//   - 1,000 mph: a sharp sonic crack, the bat snapping, splinters, a ringing hush
//   - 10,000 mph: a rising sizzle as it ignites, the boom as it passes, glass bursting, the fire crackling
//   - 100,000 mph: a bright zip, a boom and a roaring line of fire
//   - 1,000,000 mph: a rising zip, a huge boom, the rumble of the wall rolling out and the stands tearing
//   - 10,000,000 mph: a deep swell, the biggest boom, concrete and glass crashing
//   - 100,000,000 mph: a rising whine, then a roar that swells and cools
//   - 99% of light: a shriek that climbs through the 1.5 s lead-in, the snap, a huge boom and the stands crashing down, then a thin ringing in the white; the loop: back into the roar
// The owner's own clips (sounds/, kept out of git): the scream as the crowd runs from the meteor, a gasp before the 1,000,000 mph blast.
// Every onset is soft (4 ms+); under the last white the first pitch starts again, so the sound runs over the seam.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, LOOP, T_SWITCH, STOPS, S, END_WHITE } from './src/timeline.js';
import { rng, smooth, clamp, lerp, keys } from './src/util.js';

const SR = 48000;
const TAU = Math.PI * 2;
class OnePole { constructor(fc) { this.y = 0; this.set(fc); } set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); } run(x) { return (this.y += this.a * (x - this.y)); } }
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) {
    const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 6) / SR);
    this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h;
    return { lp: this.l, bp: this.b, hp: h };
  }
}
class Reverb {
  constructor(seed) {
    const r = rng(seed);
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.8)), i: 0, lp: 0 }));
    this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 }));
  }
  run(x, fb = 0.86, damp = 0.3) {
    let y = 0;
    for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; }
    y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; }
    return y;
  }
}
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

// how loud the crowd is, over the video [time, level]
const H = STOPS.map((st) => st.hit), RL = STOPS.map((st) => st.rel);
const CROWD = [[-1.5, 0.9], [0.55, 0.95], [0.68, 1.0], [0.9, 1.0], [2.4, 0.9],
  [STOPS[1].t0 + 0.3, 0.75], [RL[1], 0.6], [H[1] - 0.03, 0.45], [H[1] + 0.05, 0.04], [H[1] + 1.4, 0.1],
  [STOPS[2].t0 + 0.2, 0.35], [RL[2], 0.3], [H[2] - 0.03, 0.25], [H[2] + 0.2, 0.9], [H[2] + 1.8, 0.85],
  [RL[3], 0.8], [H[3] - 0.03, 0.7], [H[3] + 0.15, 0.1], [H[3] + 1.5, 0.35],
  [RL[4], 0.45], [H[4] - 0.03, 0.55], [H[4] + 0.12, 0.0], [H[4] + 1.6, 0.2],
  [RL[5], 0.2], [H[5] - 0.03, 0.3], [H[5] + 0.12, 0.0],
  [RL[6], 0.05], [H[6] - 0.1, 0.3], [H[6] + 0.4, 0.0], [RL[7], 0.0], [60, 0.0]];
const crowdAt = (v) => { for (let i = 0; i < CROWD.length - 1; i++) if (v <= CROWD[i + 1][0]) { const [t0, a] = CROWD[i], [t1, b] = CROWD[i + 1]; return lerp(a, b, clamp((v - t0) / (t1 - t0))); } return 0; };

export function makeSoundtrack(outFile) {
  const T0 = -LOOP - 0.6;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(1962);
  const white = () => R0() * 2 - 1;
  const talkF = Array.from({ length: 6 }, () => new SVF()), talkE = Array.from({ length: 6 }, () => new OnePole(5));
  const roarF = [new SVF(), new SVF()], roarLP = new OnePole(900), roarLPb = new OnePole(900);
  const crackF = [new SVF(), new SVF()], woodF = new SVF(), whooshF = new SVF(), sizzF = [new SVF(), new SVF()], whipF = new SVF();
  const subLP = new OnePole(60), rumLP = [new OnePole(90), new OnePole(90)], rumLP2 = [new OnePole(260), new OnePole(260)];
  const glassF = new SVF(), crackleF = new SVF(), fireLP = new OnePole(700), whineF = new SVF();
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(24);
  // glass bursts, splinter ticks, debris crashes: fixed random times
  const GLASS = Array.from({ length: 46 }, () => ({ t: H[2] + 0.3 + R0() * 1.5, g: 0.02 + R0() * 0.05, f: 2500 + R0() * 5000 }));
  const GLASS4 = Array.from({ length: 70 }, () => ({ t: H[4] + 0.3 + R0() * 1.4, g: 0.02 + R0() * 0.05, f: 2500 + R0() * 5000 }));
  const GLASS5 = Array.from({ length: 90 }, () => ({ t: H[5] + 0.2 + R0() * 1.6, g: 0.03 + R0() * 0.06, f: 1800 + R0() * 5000 }));
  const TICKS = Array.from({ length: 40 }, () => ({ t: H[1] + 0.1 + R0() * 1.5, g: 0.02 + R0() * 0.04, f: 1500 + R0() * 3000 }));
  const GLASS8 = Array.from({ length: 110 }, () => ({ t: H[7] + 0.05 + R0() * 0.8, g: 0.03 + R0() * 0.07, f: 1800 + R0() * 5000 }));
  const hitsAt = (list, v, fl, dur = 0.05) => { let s = 0; for (const e of list) { const d = v - e.t; if (d < 0 || d > dur * 4) continue; s += white() * env(d, 0.002, dur) * e.g; } return s; };

  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    // ---- the crowd: a murmur of voices, a roar when it is loud, higher and rougher when it screams
    {
      const c = crowdAt(v);
      const scream = smooth(H[2] + 0.2, H[2] + 0.7, v) * (1 - smooth(H[3] + 0.05, H[3] + 0.15, v));
      let cv = 0;
      for (let q = 0; q < 6; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.1 + q * 0.8) + q * 1.7) + white() * 0.3 + 0.5));
        cv += talkF[q].run(white(), 400 + q * 260 + scream * 700 + 120 * Math.sin(v * (1.3 + q * 0.4)), 0.2).bp * amp;
      }
      const rr = roarLP.run(white()), rb = roarLPb.run(white());
      const bed = (cv * 0.1 + roarF[0].run(white(), 700 + 300 * c + 800 * scream, 0.5).bp * 0.05 * c) * c;
      l += bed + rr * 0.07 * c * c; r += bed * 0.97 + rb * 0.07 * c * c; wet += bed * 0.5;
    }
    // ---- every release: the whip of his arm and a thump (harder at each stop), then the slowed-down approach
    for (let i = 1; i < STOPS.length; i++) {
      const d = v - RL[i];
      if (d > -0.12 && d < 0.6) {
        const k = env(d + 0.12, 0.02, 0.09) * Math.min(1, 0.5 + 0.12 * i);
        const wh = whipF.run(white(), 2500 + 500 * i, 0.4).hp * k * 0.5;
        ph[16] += (60 + 90 * Math.exp(-Math.max(d, 0) * 8)) / SR;
        const th = Math.sin(TAU * ph[16]) * env(d + 0.02, 0.004, 0.18) * (0.15 + 0.1 * i) * smooth(-0.04, 0.0, d);
        dl += wh + th; dr += wh * 0.9 + th; wet += wh * 0.3;
      }
    }
    // ---- the SNAP back to real speed: a bright zip across the last stretch of the lane, brighter and longer at each pitch (the picture's streak)
    for (let i = 1; i < 7; i++) {
      const st = STOPS[i], d = v - (st.tl - 0.012);
      const dur = 0.05 + 0.012 * i;
      if (d > 0 && d < dur + 0.12) {
        const e = Math.min(d / 0.004, 1) * Math.exp(-Math.max(d - dur, 0) / 0.03);
        const u = Math.min(d / dur, 1);
        ph[21] += (900 + (5000 + 900 * i) * u * u) / SR;
        const zz = Math.sin(TAU * ph[21]) * 0.12 * e + whineF.run(white(), 1800 + 8000 * u, 0.4).bp * (0.14 + 0.03 * i) * e;
        dl += zz; dr += zz * 0.95; wet += zz * 0.2;
      }
    }
    // ---- stop 1: the pitch's whoosh and the crack of the bat (real speed)
    {
      const st = STOPS[0];
      const k = smooth(st.rel, st.hit, v) * (1 - smooth(st.hit, st.hit + 0.05, v));
      const w = whooshF.run(white(), 700 + 2500 * k, 0.5).bp * 0.12 * k * k;
      dl += w; dr += w * 0.9;
      const d = v - st.hit;
      if (d > -0.003 && d < 0.5) {
        const c1 = crackF[0].run(white(), 4200, 0.4).hp * env(d + 0.003, 0.002, 0.03) * 0.5;
        const wd = woodF.run(white(), 1100 + 300 * Math.exp(-d * 30), 0.1).bp * env(d + 0.003, 0.002, 0.08) * 1.3;
        ph[0] += (95 * Math.exp(-Math.max(d, 0) * 12) + 70) / SR;
        const th = Math.sin(TAU * ph[0]) * env(d + 0.003, 0.003, 0.09) * 0.6;
        dl += c1 + wd + th; dr += c1 * 0.9 + wd + th; wet += (c1 + wd) * 0.4;
      }
    }
    // ---- stop 2: a rising sonic whine, the crack, the bat snapping, splinters, then a hush and a ringing
    {
      const st = STOPS[1];
      const a = smooth(st.rel, st.tl, v) * (1 - smooth(st.tl, st.tl + 0.015, v));
      if (a > 0.001) {
        ph[1] += (250 + 1600 * a * a) / SR;
        const w = whooshF.run(white(), 600 + 5000 * a, 0.4).bp * 0.07 * a + Math.sin(TAU * ph[1]) * 0.05 * a;
        dl += w; dr += w;
      }
      const d = v - st.hit;
      if (d > -0.003 && d < 2.5) {
        const c1 = crackF[1].run(white(), 6000, 0.3).hp * env(d + 0.003, 0.0015, 0.022) * 1.2;
        const wd = woodF.run(white(), 800 + 500 * Math.exp(-d * 25), 0.1).bp * env(d + 0.003, 0.002, 0.1) * 1.5;
        ph[2] += (60 + 80 * Math.exp(-Math.max(d, 0) * 7)) / SR;
        const bm = Math.sin(TAU * ph[2]) * env(d + 0.003, 0.004, 0.5) * 0.9;
        ph[3] += 5200 / SR;
        const ring = Math.sin(TAU * ph[3]) * 0.03 * smooth(0.1, 0.6, d) * (1 - smooth(1.2, 2.2, d));          // a ringing in the ears
        dl += c1 + wd + bm + ring; dr += c1 + wd * 0.9 + bm + ring; wet += (c1 + wd) * 0.5;
      }
      dl += hitsAt(TICKS, v, 0); dr += hitsAt(TICKS, v, 0) * 0.8;
    }
    // ---- stop 3: a sizzle that climbs as it ignites, a boom as it passes, glass, fire
    {
      const st = STOPS[2];
      const k = smooth(st.rel, st.tl, v) * (1 - smooth(st.tl, st.tl + 0.015, v));
      if (k > 0.001) { const sz = sizzF[0].run(white(), 800 + 5000 * k, 0.3).bp * 0.16 * k + sizzF[1].run(white(), 2000 + 4000 * k, 0.5).hp * 0.04 * k * k; dl += sz; dr += sz * 0.95; wet += sz * 0.3; }
      const d = v - st.hit;
      if (d > -0.003 && d < 3) {
        const bo = env(d + 0.003, 0.004, 0.6);
        ph[4] += (45 + 40 * Math.exp(-Math.max(d, 0) * 5)) / SR;
        const sub = Math.sin(TAU * ph[4]) * bo * 0.9;
        const nz = crackF[0].run(white(), 1500, 0.5).bp * env(d + 0.003, 0.004, 0.25) * 0.9;
        dl += sub + nz; dr += sub + nz; wet += nz * 0.5;
      }
      const gl = hitsAt(GLASS, v, 0, 0.06);
      const gv = glassF.run(gl * 6, 4800, 0.25).bp;
      dl += gv; dr += gv * 0.85; wet += gv * 0.5;
      const fk = smooth(st.hit, st.hit + 0.5, v) * (1 - smooth(STOPS[3].t0 - 0.4, STOPS[3].t0 - 0.1, v));
      if (fk > 0.001) { const f = fireLP.run(white()) * 0.8 + (R0() < 0.012 ? white() * 0.5 : 0); dl += f * 0.09 * fk; dr += f * 0.09 * fk; }
    }
    // ---- stop 4: a bright zip that climbs, then the line of fire roaring along the lane
    {
      const st = STOPS[3];
      const z = smooth(st.rel, st.tl, v) * (1 - smooth(st.tl, st.tl + 0.015, v));
      if (z > 0.001) { ph[5] += (500 + 6500 * z * z) / SR; const zv = Math.sin(TAU * ph[5]) * 0.1 * z + whineF.run(white(), 2000 + 6000 * z, 0.4).bp * 0.05 * z; dl += zv; dr += zv; }
      const d = v - st.hit;
      if (d > -0.003 && d < 3) {
        const e = env(d + 0.003, 0.004, 0.9);
        ph[6] += (40 - 10 * Math.min(d, 1)) / SR;
        const sub = Math.sin(TAU * ph[6]) * e * 1.0;
        const cr = crackF[1].run(white(), 3000, 0.4).bp * env(d + 0.003, 0.002, 0.14) * 1.1;
        dl += sub + cr; dr += sub + cr; wet += cr * 0.4;
      }
      const fk = smooth(st.tl - 0.3, st.hit + 0.3, v) * (1 - smooth(STOPS[4].t0 - 0.4, STOPS[4].t0 - 0.1, v));
      if (fk > 0.001) { const f = fireLP.run(white()) * 0.8 + (R0() < 0.014 ? white() * 0.6 : 0); dl += f * 0.12 * fk; dr += f * 0.12 * fk; }
    }
    // ---- stop 5: a rising zip, a huge boom, the wall rolling out, the stands tearing
    {
      const st = STOPS[4];
      const z = smooth(st.rel, st.tl, v) * (1 - smooth(st.tl, st.tl + 0.015, v));
      if (z > 0.001) { ph[7] += (1500 + 7000 * z * z) / SR; const zv = Math.sin(TAU * ph[7]) * 0.15 * z; dl += zv; dr += zv; }
      const d = v - st.hit;
      if (d > -0.002 && d < 3.5) {
        const e = env(d + 0.002, 0.004, 2.0);
        ph[8] += (34 - 10 * Math.min(d, 2) / 2) / SR;
        const sub = Math.sin(TAU * ph[8]) * e * 1.3 + subLP.run(white()) * 5 * env(d + 0.002, 0.005, 1.0);
        const rm = rumLP[0].run(white()) * 5 * env(d - 0.1, 0.4, 2.2) * (1 - smooth(2.4, 3.4, d)), rm2 = rumLP[1].run(white()) * 5 * env(d - 0.1, 0.4, 2.2) * (1 - smooth(2.4, 3.4, d));
        const hiss = rumLP2[0].run(white()) * 2.5 * env(d, 0.3, 1.8);
        const cr = crackF[1].run(white(), 2500, 0.4).bp * env(d + 0.002, 0.002, 0.2) * 1.2;
        dl += sub + rm + hiss + cr; dr += sub + rm2 + hiss * 0.9 + cr; wet += (hiss + cr) * 0.4;
      }
      const gl = hitsAt(GLASS4, v, 0, 0.07);
      const gv = glassF.run(gl * 6, 4200, 0.25).bp;
      dl += gv; dr += gv * 0.85;
      const sk = smooth(st.hit + 0.5, st.hit + 1.0, v) * (1 - smooth(st.hit + 1.8, st.hit + 2.2, v));
      if (sk > 0.001) { const cc = (R0() < 0.004 ? white() : 0) * 1.2 * sk; const q = fireLP.run(cc); dl += q * 0.6 + fireLP.y * 0.1; dr += q * 0.5; }
    }
    // ---- stop 6: a deep swell that climbs, then the biggest boom, the stands coming down, a tower falling
    {
      const st = STOPS[5];
      const z = smooth(st.rel, st.tl, v) * (1 - smooth(st.tl, st.tl + 0.015, v));
      if (z > 0.001) {
        ph[9] += (30 + 70 * z * z) / SR; ph[10] += (800 + 5000 * z * z * z) / SR;
        const zv = Math.sin(TAU * ph[9]) * 0.35 * z + Math.sin(TAU * ph[10]) * 0.07 * z * z; dl += zv; dr += zv;
        const nz = whineF.run(white(), 300 + 2500 * z, 0.5).bp * 0.07 * z; dl += nz; dr += nz;
      }
      const d = v - st.hit;
      if (d > -0.002 && d < 3.5) {
        const e = env(d + 0.002, 0.005, 2.4);
        ph[11] += (28 - 8 * Math.min(d, 2) / 2) / SR;
        const sub = Math.sin(TAU * ph[11]) * e * 1.5 + subLP.run(white()) * 6 * env(d + 0.002, 0.005, 1.4);
        const rm = rumLP[0].run(white()) * 6 * env(d - 0.05, 0.3, 2.4) * (1 - smooth(2.4, 3.4, d)), rm2 = rumLP[1].run(white()) * 6 * env(d - 0.05, 0.3, 2.4) * (1 - smooth(2.4, 3.4, d));
        const hiss = rumLP2[1].run(white()) * 3 * env(d, 0.2, 1.8);
        const cr = crackF[1].run(white(), 2000, 0.4).bp * env(d + 0.002, 0.002, 0.25) * 1.4;
        dl += sub + rm + hiss + cr; dr += sub + rm2 + hiss * 0.9 + cr; wet += (hiss + cr) * 0.4;
      }
      const gl = hitsAt(GLASS5, v, 0, 0.08);
      const gv = glassF.run(gl * 6, 3600, 0.25).bp;
      dl += gv; dr += gv * 0.85;
      const fk = smooth(st.hit + 0.5, st.hit + 1.2, v) * (1 - smooth(STOPS[6].t0 - 0.4, STOPS[6].t0 - 0.1, v));
      if (fk > 0.001) { const f = fireLP.run(white()) * 0.8 + (R0() < 0.012 ? white() * 0.7 : 0); dl += f * 0.1 * fk; dr += f * 0.1 * fk; }
    }
    // ---- stop 7: a rising whine, then a roar that swells, rolls and cools
    {
      const st = STOPS[6];
      const t = v - st.rel, tq = v - st.hit;
      const wz = smooth(0, st.L, t) * (1 - smooth(st.L, st.L + 0.015, t));
      if (wz > 0.001) { ph[12] += (150 + 2200 * wz * wz) / SR; const wv = Math.sin(TAU * ph[12]) * 0.12 * wz; dl += wv; dr += wv; }
      const rk = smooth(-0.05, 0.4, tq) * (1 - smooth(1.2, 2.0, tq) * 0.7) * (v < STOPS[7].t0 - 0.1 ? 1 : 0);
      if (rk > 0.001) {
        const a = rumLP2[1].run(white()) * 9 * rk, b = rumLP[0].run(white()) * 6 * rk;
        ph[13] += (27 + 6 * rk) / SR;
        const sb = Math.sin(TAU * ph[13]) * 0.7 * rk;
        dl += a + b + sb; dr += a * 0.9 + b + sb; wet += a * 0.2;
        const f = fireLP.run(white()) * 0.8 + (R0() < 0.014 ? white() * 0.6 : 0); dl += f * 0.1 * rk; dr += f * 0.1 * rk;
      }
      const bo = env(tq, 0.01, 0.6) * smooth(-0.003, 0.003, tq);
      ph[14] += (50 - 20 * Math.min(Math.max(tq, 0), 2) / 2) / SR;
      if (tq > -0.003 && tq < 3) { const bm = Math.sin(TAU * ph[14]) * bo * 0.9; dl += bm; dr += bm; }
    }
    // ---- stop 8: a shriek that climbs through the lead-in, the snap, the biggest boom, the stands crashing down, a thin ringing in the white
    {
      const st = STOPS[7];
      const t = v - st.rel, tq = v - st.hit;
      if (t > -0.2 && tq < 0.02) {
        const k = smooth(0, st.L, t), cut = 1 - smooth(st.hit - 0.004, st.hit + 0.016, v);
        ph[15] += (300 * Math.pow(40, k)) / SR;
        const sh = Math.sin(TAU * ph[15]) * (0.06 + 0.3 * k * k) * smooth(-0.2, 0.3, t) * cut;
        ph[17] += (300 * Math.pow(40, k) * 1.5) / SR;
        const sh2 = Math.sin(TAU * ph[17]) * 0.1 * k * cut;
        const wh = whineF.run(white(), 1500 + 9000 * k, 0.4).bp * 0.14 * k * cut;
        ph[19] += (24 + 50 * k) / SR; const sw8 = Math.sin(TAU * ph[19]) * 0.5 * k * k * cut; dl += sw8; dr += sw8;
        dl += sh + sh2 + wh; dr += sh + sh2 * 0.9 + wh; wet += (sh + wh) * 0.4;
      }
      if (tq > -0.003 && tq < 1.4) {
        const e = env(tq + 0.003, 0.004, 0.5);
        ph[20] += (30 - 8 * Math.min(tq, 1)) / SR;
        const sub = Math.sin(TAU * ph[20]) * e * 1.7 + subLP.run(white()) * 6 * env(tq + 0.003, 0.005, 0.5);
        const rm = rumLP[0].run(white()) * 6 * env(tq - 0.03, 0.15, 0.7), rm2 = rumLP[1].run(white()) * 6 * env(tq - 0.03, 0.15, 0.7);
        const cr = crackF[1].run(white(), 2200, 0.4).bp * env(tq + 0.003, 0.002, 0.2) * 1.5;
        dl += sub + rm + cr; dr += sub + rm2 + cr; wet += cr * 0.4;
      }
      const gl8 = hitsAt(GLASS8, v, 0, 0.08);
      const gv8 = glassF.run(gl8 * 6, 3400, 0.25).bp;
      dl += gv8; dr += gv8 * 0.85;
      if (v > END_WHITE[0]) { ph[18] += 6200 / SR; const rg = Math.sin(TAU * ph[18]) * 0.05 * (1 - smooth(END_WHITE[1] + 0.5, T_SWITCH + 1.6, v)) * smooth(END_WHITE[0], END_WHITE[1], v); dl += rg; dr += rg; }
    }
    // ---- the white between pitches: a short airy swell
    for (let i = 1; i < STOPS.length; i++) {
      const d = v - STOPS[i].t0;
      if (d > -0.14 && d < 0.3) { const k = env(d + 0.14, 0.1, 0.12) * 0.5; const w = whooshF.run(white(), 900 + 1800 * k, 0.5).bp * 0.1 * k; dl += w; dr += w; }
    }
    const rl = revL.run(wet * 0.5), rr = revR.run(wet * 0.5);
    L[n] = l + dl + rl * 0.7; R[n] = r + dr + rr * 0.7;
  }
  // ---- the owner's voice clips, each set relative to the mix around it
  const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sounds');
  const clip = (name, skip, len, at, vol, refFrom, refTo) => {
    const file = path.join(DIR, name);
    if (!fs.existsSync(file)) { console.warn(`audio: no sounds/${name}: left out`); return; }
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(skip), '-i', file, '-t', String(len), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
    const sc = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length >> 2);
    const n0 = Math.round((at - T0) * SR), cl = sc.length >> 1;
    let mix = 0, own = 0;
    const h0 = Math.round((refFrom - T0) * SR), h1 = Math.round((refTo - T0) * SR);
    for (let k = h0; k < h1; k++) mix += L[k] ** 2 + R[k] ** 2;
    mix /= (h1 - h0);
    for (let k = 0; k < cl; k++) own += sc[2 * k] ** 2 + sc[2 * k + 1] ** 2;
    own /= cl;
    const g = vol * Math.sqrt(mix / own);
    for (let k = 0; k < cl && n0 + k < N; k++) {
      const f = Math.min(1, k / (0.01 * SR), (cl - k) / (0.25 * SR));
      L[n0 + k] += sc[2 * k] * g * f; R[n0 + k] += sc[2 * k + 1] * g * f;
    }
    console.log(`audio: ${name} at ${at}s, gain ${g.toFixed(2)}`);
  };
  clip('scream.mp3', 0.08, 2.2, S.p10k.hit + 0.35, 0.55, S.p10k.hit + 0.3, S.p10k.hit + 2.0);
  clip('gasp.mp3', 0.23, 0.42, S.p1m.rel + 0.32, 0.5, S.p1m.rel + 0.3, S.p1m.rel + 0.8);

  // the video's track: [0, T_SWITCH) as made; from T_SWITCH on it fades over into the run's own lead-in to frame 0
  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(-T0 * SR), sw = Math.round(T_SWITCH * SR), xf = Math.round(0.3 * SR);
  const OL = new Float32Array(M), OR = new Float32Array(M);
  for (let n = 0; n < M; n++) {
    let l = L[o0 + n], r = R[o0 + n];
    if (n >= sw) {
      const k = Math.min(1, (n - sw) / xf), wi = Math.sin(k * Math.PI / 2), wo = Math.cos(k * Math.PI / 2);
      const j = o0 + n - M;
      l = l * wo + L[j] * wi; r = r * wo + R[j] * wi;
    }
    OL[n] = l; OR[n] = r;
  }
  let peak = 0;
  for (let n = 0; n < M; n++) {
    OL[n] = Math.tanh(OL[n] * 1.2); OR[n] = Math.tanh(OR[n] * 1.2);
    if (!Number.isFinite(OL[n]) || !Number.isFinite(OR[n])) throw new Error(`soundtrack went NaN at ${(n / SR).toFixed(3)} s`);
    peak = Math.max(peak, Math.abs(OL[n]), Math.abs(OR[n]));
  }
  const gn = 0.89 / peak;
  const buf = Buffer.alloc(44 + M * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + M * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(M * 4, 40);
  for (let n = 0; n < M; n++) {
    buf.writeInt16LE(Math.round(clamp(OL[n] * gn, -1, 1) * 32767), 44 + n * 4);
    buf.writeInt16LE(Math.round(clamp(OR[n] * gn, -1, 1) * 32767), 46 + n * 4);
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, buf);
  return outFile;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ROOT = path.dirname(fileURLToPath(import.meta.url));
  console.log('wrote', makeSoundtrack(path.join(ROOT, 'out', 'soundtrack.wav')));
}
