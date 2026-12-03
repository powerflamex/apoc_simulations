// Procedural soundtrack for "What if a baseball was pitched at you faster and faster?", synced to src/timeline.js.
//   node audio.mjs  -> out/soundtrack.wav
//   - the crowd: a murmur that roars at the first hit, goes dead quiet at the sonic crack, screams as the meteor passes, is gone after
//   - 100 mph: a soft whoosh, then the crack of the bat
//   - 1,000 mph: a sharp sonic crack, the bat snapping, splinters, a ringing hush
//   - 10,000 mph: a rising sizzle as it ignites, the boom as it passes, glass bursting, the fire crackling
//   - 1,000,000 mph: a rising zip, a huge boom, the rumble of the wall rolling out and the stands tearing
//   - 100,000,000 mph: a rising whine, then a roar that swells and cools
//   - 99% of light: a shriek that climbs for seven seconds, then a hush and a thin ringing; the loop: back into the roar
// The owner's own clips (sounds/, kept out of git): the scream as the crowd runs from the meteor, a gasp before the blast.
// Every onset is soft (4 ms+); under the last white the first pitch starts again, so the sound runs over the seam.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, LOOP, T_SWITCH, STOPS, S, EV } from './src/timeline.js';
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

// how loud the crowd is, over the video
const CROWD = [[-1.5, 0.9], [0.9, 0.95], [1.02, 1.0], [1.8, 0.95], [3.8, 0.8], [4.12, 0.7], [4.4, 0.04], [6.0, 0.08], [7.0, 0.28], [8.9, 0.32], [9.7, 0.12], [10.0, 0.95], [12.0, 0.85], [16.8, 0.7], [17.45, 0.75], [17.6, 0.0], [19.0, 0.0], [20.5, 0.08], [24.0, 0.05], [26.1, 0.45], [26.6, 0.0], [35.4, 0.0], [35.6, 0.4], [36.2, 0.05], [40, 0.0]];
const crowdAt = (v) => { for (let i = 0; i < CROWD.length - 1; i++) if (v <= CROWD[i + 1][0]) { const [t0, a] = CROWD[i], [t1, b] = CROWD[i + 1]; return lerp(a, b, clamp((v - t0) / (t1 - t0))); } return 0; };

export function makeSoundtrack(outFile) {
  const T0 = -LOOP - 0.6;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(1962);
  const white = () => R0() * 2 - 1;
  const talkF = Array.from({ length: 6 }, () => new SVF()), talkE = Array.from({ length: 6 }, () => new OnePole(5));
  const roarF = [new SVF(), new SVF()], roarLP = new OnePole(900), roarLPb = new OnePole(900);
  const crackF = [new SVF(), new SVF()], woodF = new SVF(), whooshF = new SVF(), sizzF = [new SVF(), new SVF()];
  const subLP = new OnePole(60), rumLP = [new OnePole(90), new OnePole(90)], rumLP2 = [new OnePole(260), new OnePole(260)];
  const glassF = new SVF(), crackleF = new SVF(), fireLP = new OnePole(700), whineF = new SVF();
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(16);
  // glass bursts, splinter ticks, fire pops: fixed random times
  const GLASS = Array.from({ length: 46 }, () => ({ t: S.p10k.hit + 0.5 + R0() * 2.2, g: 0.02 + R0() * 0.05, f: 2500 + R0() * 5000 }));
  const GLASS4 = Array.from({ length: 70 }, () => ({ t: S.p1m.hit + 1.2 + R0() * 2.2, g: 0.02 + R0() * 0.05, f: 2500 + R0() * 5000 }));
  const TICKS = Array.from({ length: 40 }, () => ({ t: S.p1k.hit + 0.15 + R0() * 1.6, g: 0.02 + R0() * 0.04, f: 1500 + R0() * 3000 }));
  const hitsAt = (list, v, fl, dur = 0.05) => { let s = 0; for (const e of list) { const d = v - e.t; if (d < 0 || d > dur * 4) continue; s += white() * env(d, 0.002, dur) * e.g; } return s; };

  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    // ---- the crowd: a murmur of voices, a roar when it is loud, higher and rougher when it screams
    {
      const c = crowdAt(v);
      const scream = smooth(9.9, 10.4, v) * (1 - smooth(17.3, 17.5, v));
      let cv = 0;
      for (let q = 0; q < 6; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.1 + q * 0.8) + q * 1.7) + white() * 0.3 + 0.5));
        cv += talkF[q].run(white(), 400 + q * 260 + scream * 700 + 120 * Math.sin(v * (1.3 + q * 0.4)), 0.2).bp * amp;
      }
      const rr = roarLP.run(white()), rb = roarLPb.run(white());
      const bed = (cv * 0.1 + roarF[0].run(white(), 700 + 300 * c + 800 * scream, 0.5).bp * 0.05 * c) * c;
      l += bed + rr * 0.07 * c * c; r += bed * 0.97 + rb * 0.07 * c * c; wet += bed * 0.5;
    }
    // ---- stop 1: the pitch's whoosh and the crack of the bat
    {
      const st = STOPS[0];
      const k = smooth(st.rel, st.hit, v) * (1 - smooth(st.hit, st.hit + 0.1, v));
      const w = whooshF.run(white(), 700 + 2500 * k, 0.5).bp * 0.07 * k * k;
      dl += w; dr += w * 0.9;
      const d = v - S.p100.hit;
      if (d > -0.003 && d < 0.5) {
        const c1 = crackF[0].run(white(), 4200, 0.4).hp * env(d + 0.003, 0.002, 0.03) * 0.5;
        const wd = woodF.run(white(), 1100 + 300 * Math.exp(-d * 30), 0.1).bp * env(d + 0.003, 0.002, 0.08) * 1.3;
        ph[0] += (95 * Math.exp(-Math.max(d, 0) * 12) + 70) / SR;
        const th = Math.sin(TAU * ph[0]) * env(d + 0.003, 0.003, 0.09) * 0.6;
        dl += c1 + wd + th; dr += c1 * 0.9 + wd + th; wet += (c1 + wd) * 0.4;
      }
    }
    // ---- stop 2: a faster whoosh, the sonic crack, the bat snapping, splinters, then a hush and a ringing
    {
      const st = STOPS[1];
      const k = smooth(st.rel, st.hit, v) * (1 - smooth(st.hit, st.hit + 0.05, v));
      const w = whooshF.run(white(), 1500 + 5000 * k, 0.4).bp * 0.12 * k * k;
      dl += w; dr += w;
      const d = v - st.hit;
      if (d > -0.003 && d < 2.5) {
        const c1 = crackF[1].run(white(), 6000, 0.3).hp * env(d + 0.003, 0.0015, 0.022) * 1.2;
        const wd = woodF.run(white(), 800 + 500 * Math.exp(-d * 25), 0.1).bp * env(d + 0.003, 0.002, 0.1) * 1.5;
        ph[1] += (60 + 80 * Math.exp(-Math.max(d, 0) * 7)) / SR;
        const bm = Math.sin(TAU * ph[1]) * env(d + 0.003, 0.004, 0.5) * 0.9;
        ph[2] += 5200 / SR;
        const ring = Math.sin(TAU * ph[2]) * 0.03 * smooth(0.1, 0.6, d) * (1 - smooth(1.2, 2.5, d));          // a ringing in the ears
        dl += c1 + wd + bm + ring; dr += c1 + wd * 0.9 + bm + ring; wet += (c1 + wd) * 0.5;
      }
      dl += hitsAt(TICKS, v, 0); dr += hitsAt(TICKS, v, 0) * 0.8;
    }
    // ---- stop 3: a sizzle that climbs as it ignites, a boom as it passes, glass, fire
    {
      const st = STOPS[2];
      const k = smooth(st.rel, st.hit, v) * (1 - smooth(st.hit, st.hit + 0.12, v));
      if (k > 0.001) { const sz = sizzF[0].run(white(), 800 + 5000 * k, 0.3).bp * 0.16 * k + sizzF[1].run(white(), 2000 + 4000 * k, 0.5).hp * 0.04 * k * k; dl += sz; dr += sz * 0.95; wet += sz * 0.3; }
      const d = v - st.hit;
      if (d > -0.003 && d < 5) {
        const bo = env(d + 0.003, 0.004, 0.6);
        ph[3] += (45 + 40 * Math.exp(-Math.max(d, 0) * 5)) / SR;
        const sub = Math.sin(TAU * ph[3]) * bo * 0.9;
        const nz = crackF[0].run(white(), 1500, 0.5).bp * env(d + 0.003, 0.004, 0.25) * 0.9;
        dl += sub + nz; dr += sub + nz; wet += nz * 0.5;
      }
      const gl = hitsAt(GLASS, v, 0, 0.06);
      const gv = glassF.run(gl * 6, 4800, 0.25).bp;
      dl += gv; dr += gv * 0.85; wet += gv * 0.5;
      // the fire: a low crackling roar from the pass until the white
      const fk = smooth(st.hit, st.hit + 0.6, v) * (1 - smooth(S.p1m.t0 - 0.5, S.p1m.t0 - 0.1, v));
      if (fk > 0.001) { const f = fireLP.run(white()) * 0.8 + (R0() < 0.012 ? white() * 0.5 : 0); dl += f * 0.09 * fk; dr += f * 0.09 * fk; }
    }
    // ---- stop 4: a zip, then a huge boom, the wall rolling out, the stands tearing
    {
      const st = STOPS[3];
      const z = smooth(st.rel, st.hit, v) * (1 - smooth(st.hit, st.hit + 0.01, v));
      if (z > 0.001) { ph[4] += (3000 + 7000 * z) / SR; const zv = Math.sin(TAU * ph[4]) * 0.18 * z; dl += zv; dr += zv; }
      const d = v - st.hit;
      if (d > -0.002 && d < 8) {
        const e = env(d + 0.002, 0.004, 2.4);
        ph[5] += (34 - 10 * Math.min(d, 2) / 2) / SR;
        const sub = Math.sin(TAU * ph[5]) * e * 1.3 + subLP.run(white()) * 5 * env(d + 0.002, 0.005, 1.2);
        const rm = rumLP[0].run(white()) * 5 * env(d - 0.1, 0.5, 3.2) * (1 - smooth(5, 8, d)), rm2 = rumLP[1].run(white()) * 5 * env(d - 0.1, 0.5, 3.2) * (1 - smooth(5, 8, d));
        const hiss = rumLP2[0].run(white()) * 2.5 * env(d, 0.3, 2.2);
        const cr = crackF[1].run(white(), 2500, 0.4).bp * env(d + 0.002, 0.002, 0.2) * 1.2;
        dl += sub + rm + hiss + cr; dr += sub + rm2 + hiss * 0.9 + cr; wet += (hiss + cr) * 0.4;
      }
      const gl = hitsAt(GLASS4, v, 0, 0.07);
      const gv = glassF.run(gl * 6, 4200, 0.25).bp;
      dl += gv; dr += gv * 0.85;
      // the stands tearing: crashes while the wall passes them
      const sk = smooth(st.hit + 1.2, st.hit + 1.8, v) * (1 - smooth(st.hit + 4.5, st.hit + 7, v));
      if (sk > 0.001) { const cc = (R0() < 0.004 ? white() : 0) * 1.2 * sk; const q = fireLP.run(cc); dl += q * 0.6 + fireLP.y * 0.1; dr += q * 0.5; }
      const fk = smooth(st.hit + 1, st.hit + 2, v) * (1 - smooth(S.p100m.t0 - 0.5, S.p100m.t0 - 0.1, v));
      if (fk > 0.001) { const f = fireLP.run(white()) * 0.8 + (R0() < 0.01 ? white() * 0.6 : 0); dl += f * 0.1 * fk; dr += f * 0.1 * fk; }
    }
    // ---- stop 5: a rising whine, then a roar that swells, rolls and cools
    {
      const st = STOPS[4];
      const t = v - st.rel;
      const wz = smooth(0, 0.7, t) * (1 - smooth(0.7, 1.0, t));
      if (wz > 0.001) { ph[6] += (150 + 2400 * wz) / SR; const wv = Math.sin(TAU * ph[6]) * 0.14 * wz; dl += wv; dr += wv; }
      const rk = smooth(0.3, 2.2, t) * (1 - smooth(5, 9.0, t) * 0.7) * (v < S.c99.t0 - 0.1 ? 1 : 0);
      if (rk > 0.001) {
        const a = rumLP2[1].run(white()) * 9 * rk, b = rumLP[0].run(white()) * 6 * rk;
        ph[7] += (27 + 6 * rk) / SR;
        const sb = Math.sin(TAU * ph[7]) * 0.7 * rk;
        dl += a + b + sb; dr += a * 0.9 + b + sb; wet += a * 0.2;
        const f = fireLP.run(white()) * 0.8 + (R0() < 0.014 ? white() * 0.6 : 0); dl += f * 0.1 * rk; dr += f * 0.1 * rk;
      }
      const bo = env(t + 0.01, 0.05, 1.0) * smooth(0, 0.2, t);
      ph[8] += (50 - 20 * Math.min(t, 2) / 2) / SR;
      if (t > 0 && t < 5) { const bm = Math.sin(TAU * ph[8]) * bo * 0.9; dl += bm; dr += bm; }
    }
    // ---- stop 6: a shriek that climbs, then a hush and a thin ringing
    {
      const t = v - EV.s6Flash;
      if (t > -0.2 && v < 44.4) {
        const k = smooth(0, 7.5, t);
        ph[9] += (300 * Math.pow(40, k)) / SR;
        const sh = Math.sin(TAU * ph[9]) * (0.03 + 0.13 * k * k) * smooth(-0.2, 0.3, t);
        ph[10] += (300 * Math.pow(40, k) * 1.5) / SR;
        const sh2 = Math.sin(TAU * ph[10]) * 0.05 * k;
        const wh = whineF.run(white(), 1500 + 9000 * k, 0.4).bp * 0.07 * k;
        dl += sh + sh2 + wh; dr += sh + sh2 * 0.9 + wh; wet += (sh + wh) * 0.4;
      }
      if (v > 44.3) { ph[11] += 6200 / SR; const rg = Math.sin(TAU * ph[11]) * 0.05 * (1 - smooth(45.0, 46.3, v)) * smooth(44.3, 44.6, v); dl += rg; dr += rg; }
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
  clip('scream.mp3', 0.08, 2.2, S.p10k.hit + 0.35, 0.55, S.p10k.hit + 0.3, S.p10k.hit + 2.5);
  clip('gasp.mp3', 0.23, 0.42, S.p1m.t0 + 0.12, 0.5, S.p1m.t0 + 0.1, S.p1m.t0 + 0.5);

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
