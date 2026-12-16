// Procedural soundtrack for "What if Earth split in half?", synced to src/timeline.js (SLABS, BOMBS, B, T_END).
//   node audio.mjs  -> out/soundtrack.wav
// The bed: a deep drone of two notes a fifth apart, the crowd shouting (until they run), and from 0:02 the wind of your own air
// pouring into the gap, which never lets up. On top, in order: the split (a deep crack and a boom), the cars dragged to the edge
// (low metal groans), each block of the street breaking away (a tearing crack, then a long falling rumble, louder the nearer it
// is), the fire coming up out of the gap (a roar that grows), each piece of molten rock (a rising whistle as it comes in, then a
// boom, louder the nearer it lands), the pool going over the edge (rushing water, a hiss), the return (a tone climbing for ten
// seconds), and the last second in slow motion (everything drops and stretches, a deep throb) into the final boom and the white.
// The owner's clips (sfx/, one voice at a time): the scream on frame 0, a gasp as the first block goes, "oh my god" as the tower
// goes, "nooo" as the other half comes in. Every onset is soft (4 ms+), no clicks. The loop: the last 0.4 s fades over into the
// lead-in of frame 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, V_SLOW, B, SLABS, BOMBS, CAM_Z } from './src/timeline.js';
import { rng, smooth, clamp } from './src/util.js';

const SR = 48000;
const TAU = Math.PI * 2;
class OnePole { constructor(fc) { this.y = 0; this.set(fc); } set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); } run(x) { return (this.y += this.a * (x - this.y)); } }
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) {
    const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 8) / SR);
    this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h;
    return { lp: this.l, bp: this.b, hp: h };
  }
}
class Reverb {
  constructor(seed) {
    const r = rng(seed);
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.6)), i: 0, lp: 0 }));
    this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 }));
  }
  run(x, fb = 0.85, damp = 0.3) {
    let y = 0;
    for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; }
    y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; }
    return y;
  }
}
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

// ---- the events (video seconds) ----
const FALLS = SLABS.filter((s) => s.t < 1e8).map((s) => ({ t: s.t, near: clamp(22 / (CAM_Z - s.z1 + 6), 0.3, 1.5) * (s.tag === 'L1' || s.tag === 'R1' ? 1.25 : s.tag === 'C1b' ? 0.5 : 1), big: s.tag === 'L1' || s.tag === 'R1' }));
const BOMB_D = BOMBS.map((b) => Math.hypot(b.x, b.z - CAM_Z));
const CARS_GO = [3.0, 3.5, 4.0, 5.3];

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(4407);
  const white = () => R0() * 2 - 1;
  const talkF = Array.from({ length: 7 }, () => new SVF()), talkE = Array.from({ length: 7 }, () => new OnePole(4));
  const windF = [new SVF(), new SVF(), new SVF(), new SVF()], windLP = [new OnePole(180), new OnePole(180)], gustLP = new OnePole(0.7);
  const droneLP = [new OnePole(500), new OnePole(500)];
  const crF = FALLS.map(() => new SVF()), fallLP = FALLS.map(() => [new OnePole(70), new OnePole(70)]), fallPh = new Float64Array(FALLS.length);
  const groanF = CARS_GO.map(() => new SVF());
  const fireF = [new SVF(), new SVF()], fireLP = [new OnePole(110), new OnePole(110)], crackF = new SVF();
  const whF = BOMBS.map(() => new SVF()), bmLP = BOMBS.map(() => new OnePole(85)), bmF = BOMBS.map(() => new SVF()), bmPh = new Float64Array(BOMBS.length);
  const waterF = [new SVF(), new SVF()], waterLP = new OnePole(900);
  const splitLP = [new OnePole(60), new OnePole(60)], splitF = new SVF();
  const riseF = [new SVF(), new SVF()], endLP = new OnePole(80);
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(16);

  for (let n = 0; n < N; n++) {
    const v = Tt0 + n / SR;
    const vv = Math.max(v, 0);
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    const slow = smooth(V_SLOW, V_SLOW + 1.6, vv);
    // --- the crowd: shouting that swells; it thins as they run (0:26.4) ---
    {
      let cv = 0;
      for (let q = 0; q < 7; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.3 + q * 0.7) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), 380 + q * 240 + 110 * Math.sin(v * (1.1 + q * 0.3)), 0.22).bp * amp;
      }
      const talk = (1.6 + 0.6 * smooth(0, 6, vv)) * (1 - 0.92 * smooth(B.run, B.run + 3.5, vv));
      l += cv * 0.05 * talk; r += cv * 0.047 * talk;
    }
    // --- the drone: two notes a fifth apart; it sinks as the halves part and climbs as they come back ---
    {
      const g = smooth(-0.6, 0.5, v) * (0.6 + 0.4 * smooth(28, 40, vv));
      const f0 = (46 - 8 * smooth(0, 18, vv) + 22 * smooth(26, 40, vv) ** 1.5) * (1 - 0.35 * slow);
      ph[0] += f0 / SR; ph[1] += f0 * 1.5 / SR; ph[2] += f0 * 2.003 / SR;
      const x = saw(ph[0]) + 0.6 * saw(ph[1]) + 0.35 * saw(ph[2]);
      const xl = droneLP[0].run(x) * 0.115 * g, xr = droneLP[1].run(x) * 0.115 * g;
      dl += xl; dr += xr; wet += xl * 0.4;
    }
    // --- the split: a crack like a rifle the size of the world, softened, and a boom under it ---
    {
      const d = v - 0.0;
      if (d > -0.05 && d < 3) {
        const e = env(d + 0.05, 0.02, 0.7), tail = env(d, 0.2, 1.4);
        ph[3] += (38 + 30 * Math.exp(-Math.max(d, 0) * 3)) / SR;
        const bm = Math.sin(TAU * ph[3]) * e * 0.5 + splitLP[0].run(white()) * 6 * tail;
        const tear = splitF.run(white(), 500 + 1400 * Math.exp(-Math.max(d, 0) * 2.5), 0.55).bp * env(d + 0.05, 0.03, 0.5) * 0.4;
        dl += bm + tear * 0.4; dr += Math.sin(TAU * ph[3]) * e * 0.5 + splitLP[1].run(white()) * 6 * tail + tear * 0.36; wet += bm * 0.3 + tear * 0.3;
      }
    }
    // --- the wind: your air pouring into the gap: a broad rush with a moaning band that wanders, gusting ---
    {
      const g = smooth(B.wind - 0.4, B.wind + 2.2, vv) * (0.75 + 0.25 * smooth(4, 10, vv)) * (1 - 0.3 * smooth(30, 40, vv));
      if (g > 0.001) {
        const gust = 0.72 + 0.6 * gustLP.run(white() * 6);
        const w = white(), fc = (420 + 180 * Math.sin(v * 0.7) + 90 * Math.sin(v * 2.9)) * (1 - 0.45 * slow);
        const a = windF[0].run(w, fc, 0.35).bp * 0.5 + windF[1].run(w, fc * 2.6, 0.6).bp * 0.22 + windLP[0].run(white()) * 1.6;
        const b = windF[2].run(white(), fc * 1.08, 0.35).bp * 0.5 + windF[3].run(w, fc * 2.3, 0.6).bp * 0.22 + windLP[1].run(white()) * 1.6;
        l += a * g * gust * 0.2; r += b * g * gust * 0.2; wet += a * g * 0.05;
      }
    }
    // --- the cars dragged down the street: a low metal groan each ---
    CARS_GO.forEach((t0, i) => {
      const d = vv - t0;
      if (d > -0.3 && d < 2.2) { const a = smooth(-0.3, 0.3, d) * (1 - smooth(1.2, 2.2, d)); const gr = groanF[i].run(white(), 210 + 50 * i + 70 * Math.sin(v * (5 + i)), 0.85).bp * 0.085 * a; l += gr * (i % 2 ? 0.7 : 1); r += gr * (i % 2 ? 1 : 0.7); wet += gr * 0.3; }
    });
    // --- the street breaking away, block by block: a tearing crack, then a long falling rumble ---
    FALLS.forEach((f, i) => {
      const d = vv - f.t;
      if (d > -1.2 && d < 5) {
        const pre = smooth(-1.2, -0.1, d) * (1 - smooth(-0.05, 0.3, d));           // the cracks opening: a dry creak
        const e = env(d, 0.012, 0.5), tail = env(d - 0.1, 0.35, f.big ? 2.0 : 1.4);
        fallPh[i] += (34 + 22 * Math.exp(-Math.max(d, 0) * 2)) / SR;
        const cr = crF[i].run(white(), d < 0 ? 900 + 500 * Math.sin(v * 31) : 380 + 1300 * Math.exp(-d * 3), 0.5).bp * (0.07 * pre * (0.5 + 0.5 * Math.sin(v * 43)) + 0.5 * e) * f.near;
        const ru = (Math.sin(TAU * fallPh[i]) * 0.3 * e + fallLP[i][0].run(white()) * 6.5 * tail) * f.near;
        dl += cr * 0.4 + ru; dr += cr * 0.36 + (Math.sin(TAU * fallPh[i]) * 0.3 * e + fallLP[i][1].run(white()) * 6.5 * tail) * f.near; wet += cr * 0.3 + ru * 0.25;
      }
    });
    // --- the fire coming up out of the gap: a roar that grows, crackling in it ---
    {
      const g = smooth(B.fount - 0.5, B.fount + 5, vv) * (0.7 + 0.5 * smooth(14, 26, vv)) * (1 - 0.4 * smooth(33, 40, vv));
      if (g > 0.001) {
        const w = white(), fc = (130 + 60 * Math.sin(v * 0.9)) * (1 - 0.4 * slow);
        const a = fireF[0].run(w, fc, 0.5).bp * 0.8 + fireLP[0].run(white()) * 2.4, b = fireF[1].run(w, fc * 1.07, 0.5).bp * 0.8 + fireLP[1].run(white()) * 2.4;
        dl += a * g * 0.34; dr += b * g * 0.34; wet += a * g * 0.1;
        const ck = crackF.run(white(), 1500, 0.5).bp * (0.4 + 0.6 * Math.max(0, Math.sin(v * 83) * Math.sin(v * 37))) * 0.035 * g * (1 - 0.7 * slow);
        l += ck; r += ck * 0.9;
      }
    }
    // --- the pieces that land on your street: a rising whistle as each comes in, then a boom (nearer = louder) ---
    BOMBS.forEach((b, i) => {
      const d = v - b.t, near = Math.min(1.5, 5.5 / Math.sqrt(BOMB_D[i]));
      if (d > -2.0 && d < 0) { const u = 1 + d / 2.0; const g = u * u * near * 0.07; const s = whF[i].run(white(), 500 + 2400 * u, 0.5).bp * g; l += s; r += s; wet += s * 0.4; }
      if (d > 0 && d < 4) {
        const e = env(d, 0.004, 0.32 + 0.12 * near), tail = env(d - 0.08, 0.15, 1.4);
        bmPh[i] += (46 + 30 * Math.exp(-d * 3)) / SR;
        const bm = Math.sin(TAU * bmPh[i]) * e * 0.36 * near + bmLP[i].run(white()) * 7 * (e + 0.5 * tail) * near;
        const deb = bmF[i].run(white(), 500 + 900 * Math.exp(-d * 2), 0.5).bp * env(d - 0.1, 0.05, 0.8) * 0.35 * near;
        dl += bm + deb * 0.5; dr += bm + deb * 0.45; wet += bm * 0.25 + deb * 0.3;
      }
    });
    // --- the pools going over the edge: rushing water and a hiss as it boils away ---
    {
      const a = smooth(0.0, 0.2, vv) * (1 - smooth(1.2, 2.2, vv)) * 0.6 + smooth(B.pool, B.pool + 0.5, vv) * (1 - smooth(B.pool + 4.2, B.pool + 6.5, vv));
      if (a > 0.001) {
        const w = waterLP.run(white()) * 1.4 + waterF[0].run(white(), 2600 + 600 * Math.sin(v * 3.1), 0.8).bp * 0.5;
        const h = waterF[1].run(white(), 5200, 0.7).bp * 0.28 * (0.6 + 0.4 * Math.sin(v * 5.3));
        l += (w + h) * a * 0.09; r += (w * 0.9 + h) * a * 0.09; wet += w * a * 0.03;
      }
    }
    // --- the return: a tone climbing as the other half comes in; in the slow motion everything drops and a deep throb grows ---
    {
      const g = smooth(30, 39, vv) ** 1.5;
      if (g > 0.001) {
        const fc = (300 + 1500 * smooth(30, 44, vv) ** 2) * (1 - 0.5 * slow);
        const a = riseF[0].run(white(), fc, 0.25).bp * 0.11 * g, b = riseF[1].run(white(), fc * 1.03, 0.25).bp * 0.11 * g;
        l += a; r += b; wet += a * 0.5;
      }
      ph[12] += (27 + 8 * (1 - slow) + 14 * smooth(T_END - 1.5, T_END, vv)) / SR;
      const th = Math.sin(TAU * ph[12]) * 0.24 * slow * (0.5 + 0.5 * smooth(V_SLOW, T_END, vv));
      dl += th; dr += th; wet += th * 0.3;
      const d2 = v - T_END;
      if (d2 > -0.03 && d2 < 2) { const e = env(d2 + 0.03, 0.006, 0.9); ph[11] += (40 + 22 * Math.exp(-Math.max(d2, 0) * 2)) / SR; const bv = Math.sin(TAU * ph[11]) * e * 0.6 + endLP.run(white()) * 8 * e; dl += bv; dr += bv; wet += bv * 0.2; }
    }
    const rl = revL.run(wet * 0.5), rr = revR.run(wet * 0.5);
    L[n] = l + dl + rl * 0.8; R[n] = r + dr + rr * 0.8;
  }
  // ---- the owner's voice clips, each set against the mix around it (one voice at a time) ----
  const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sfx');
  const clip = (name, skip, len, at, vol, refFrom, refTo) => {
    const file = path.join(DIR, name);
    if (!fs.existsSync(file)) { console.warn(`audio: no sfx/${name}: left out`); return; }
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-ss', String(skip), '-i', file, '-t', String(len), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
    const sc = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length >> 2);
    const n0 = Math.round((at - Tt0) * SR), cl = sc.length >> 1;
    let mix = 0, own = 0;
    const h0 = Math.round((refFrom - Tt0) * SR), h1 = Math.round((refTo - Tt0) * SR);
    for (let q = h0; q < h1; q++) mix += L[q] ** 2 + R[q] ** 2;
    mix /= (h1 - h0);
    for (let q = 0; q < cl; q++) own += sc[2 * q] ** 2 + sc[2 * q + 1] ** 2;
    own /= cl;
    const g = vol * Math.sqrt(mix / own);
    for (let q = 0; q < cl && n0 + q < N; q++) {
      const f = Math.min(1, q / (0.01 * SR), (cl - q) / (0.25 * SR));
      L[n0 + q] += sc[2 * q] * g * f; R[n0 + q] += sc[2 * q + 1] * g * f;
    }
    console.log(`audio: ${name} at ${at}s, gain ${g.toFixed(2)}`);
  };
  clip('scream.mp3', 0.08, 2.4, 0.12, 0.55, 0.6, 3.0);
  clip('gasp.mp3', 0.23, 0.42, SLABS[0].t + 0.15, 0.5, SLABS[0].t, SLABS[0].t + 2.5);
  clip('omg.mp3', 0.0, 0.9, B.tower + 0.35, 0.6, B.tower, B.tower + 2.5);
  clip('nooo.mp3', 0.13, 2.6, 36.3, 0.5, 36.0, 38.6);

  // the video's track: [0, VIDEO_DURATION) as made; the last 0.4 s fades over into the lead-in of frame 0 (the loop)
  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(LEAD * SR), xf = Math.round(0.4 * SR);
  const OL = new Float32Array(M), OR = new Float32Array(M);
  for (let n = 0; n < M; n++) {
    let l = L[o0 + n], r = R[o0 + n];
    if (n >= M - xf) {
      const q = (n - (M - xf)) / xf, wi = Math.sin(q * Math.PI / 2), wo = Math.cos(q * Math.PI / 2);
      const j = n - M + o0;                           // (the lead-in, -0.6 s .. 0)
      l = l * wo + L[j] * wi; r = r * wo + R[j] * wi;
    }
    OL[n] = l; OR[n] = r;
  }
  let peak = 0;
  for (let n = 0; n < M; n++) {
    OL[n] = Math.tanh(OL[n] * 1.4); OR[n] = Math.tanh(OR[n] * 1.4);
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
