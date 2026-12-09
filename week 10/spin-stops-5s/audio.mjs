// Procedural soundtrack for "What if Earth stopped spinning for 5 seconds?", synced to src/timeline.js and the hit times in
// src/layout.js (the same numbers the picture uses).   node audio.mjs  -> out/soundtrack.wav
// Everything is heard in slow motion (9x): low, stretched, with a big room on it.
// The bed: the ground streaming under you (a deep rushing rumble that never lets up), the wind of the whole sky hitting the
// stopped city (a broad roar with slow booming swells: every wall has a shock wave in front of it), and from 0:01 the grinding
// of every car, the bus and the train on their rims (metal scrape). On top, in order: every window bursting at once (a long
// slowed-down cascade of glass), tyres popping, people hitting the road (soft thuds), the car that flips, the bus clipped
// (crash, glass), the air swell, the market stalls, the train's wheels screaming and each car leaving the curve, the scooters,
// a block giving way, the airliner crossing left to right (engines), the train cars landing, the tower groaning, every car
// hitting the bollards and the bus the statue, a rising rush, and the hit at 0:45: the boom under the white.
// The owner's clips (sfx/, one voice at a time): the scream on frame 0, "oh my god" as the train flies, "nooo" near the end.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, V_END, B, SLOW, drift } from './src/timeline.js';
import { CARS, FLIP, TRAIN_LEAVE, STALL_HIT, SCOOT_HIT, BUS_HIT, TRAIN } from './src/layout.js';
import { PLANE, planeAt } from './src/plane.js';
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
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 2.2)), i: 0, lp: 0 }));
    this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 }));
  }
  run(x, fb = 0.87, damp = 0.35) {
    let y = 0;
    for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; }
    y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; }
    return y;
  }
}
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

// ---- the hits (video s), each with how loud (near = louder) and a pan (-1 left .. 1 right) ----
const HITS = [];
const hit = (t, size, pan, kind) => HITS.push({ t, size, pan, kind });
hit(FLIP.car.hitS * SLOW, 0.7, -0.6, 'car');
hit(BUS_HIT * SLOW, 1.1, 0.55, 'bus');
STALL_HIT.forEach((s, i) => hit(s * SLOW, 0.45 - i * 0.04, -0.45, 'wood'));
TRAIN_LEAVE.forEach((s, i) => hit(s * SLOW, 0.55, 0.6, 'metal'));
SCOOT_HIT.forEach((s) => hit(s * SLOW, 0.22, 0.4, 'clank'));
TRAIN_LEAVE.forEach((s, i) => hit((s + Math.sqrt(TRAIN.y / 4.9)) * SLOW, 0.9 - 0.1 * i, 0.45, 'land'));
CARS.filter((c) => !c.flip && c.hitS < 5).forEach((c) => {
  // how far ahead it is when it hits (nearer = louder)
  const ahead = Math.max(5, -(c.z + drift(c.hitS, c.a, c.u0)));
  hit(c.hitS * SLOW, clamp(22 / (ahead + 15), 0.12, 0.6), Math.sign(c.x) * 0.5, 'car');
});
hit(36.0, 1.3, 0.4, 'bus');                       // the statue takes the bus
hit(B.block, 0.8, -0.5, 'rumble');
hit(B.bend + 2.0, 0.7, 0, 'groan'); hit(B.bend + 6.5, 0.8, 0.1, 'groan'); hit(B.bend + 11, 0.9, -0.1, 'groan'); hit(B.bend + 14.6, 1.0, 0, 'groan');
const POPS = Array.from({ length: 12 }, (_, i) => ({ t: 0.18 + 0.07 * i + 0.05 * Math.sin(i * 7.1), pan: Math.sin(i * 3.3) * 0.7, size: 0.35 + 0.25 * ((i * 0.37) % 1) }));
const THUDS = Array.from({ length: 9 }, (_, i) => ({ t: 2.35 + 0.12 * i + 0.08 * Math.sin(i * 5.7), pan: Math.sin(i * 2.1) * 0.6 }));

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(9401);
  const white = () => R0() * 2 - 1;
  const rumLP = [new OnePole(55), new OnePole(55)], rumF = [new SVF(), new SVF()];
  const windF = [new SVF(), new SVF(), new SVF(), new SVF()], windLP = [new OnePole(160), new OnePole(160)], gustLP = new OnePole(0.5);
  const scrF = [new SVF(), new SVF(), new SVF()], scrE = new OnePole(6);
  const glassF = Array.from({ length: 10 }, () => new SVF()), glassLP = new OnePole(30);
  const hitF = HITS.map(() => new SVF()), hitF2 = HITS.map(() => new SVF()), hitLP = HITS.map(() => new OnePole(70)), hitPh = new Float64Array(HITS.length);
  const popLP = POPS.map(() => new OnePole(90)), thLP = THUDS.map(() => new OnePole(60));
  const airF = [new SVF(), new SVF()];
  const jetF = [new SVF(), new SVF(), new SVF()], jetLP = new OnePole(120);
  const shriekF = [new SVF(), new SVF()];
  const riseF = [new SVF(), new SVF()], endLP = [new OnePole(45), new OnePole(45)], endF = new SVF();
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(16);
  // glass grains: thousands of tiny high pings, slowed (lower), most in the first half second
  const GR = rng(77);
  const grains = Array.from({ length: 900 }, () => ({ t: 0.02 + Math.pow(GR(), 1.7) * 2.6, f: 900 + GR() * 3800, pan: GR() * 2 - 1, a: 0.3 + GR() * 0.7, d: 0.03 + GR() * 0.12 }));
  grains.sort((a, b) => a.t - b.t);
  let gi = 0;
  const live = [];

  for (let n = 0; n < N; n++) {
    const v = Tt0 + n / SR;
    const vv = Math.max(v, 0);
    let l = 0, r = 0, wet = 0;
    const end = smooth(V_END - 0.02, V_END + 0.06, v);
    const mute = 1 - end;
    // --- the ground streaming under you: deep rush, steady from frame 0 ---
    {
      const g = smooth(-0.3, 0.05, v) * mute;
      const a = rumLP[0].run(white()) * 5.5 + rumF[0].run(white(), 140 + 30 * Math.sin(v * 0.8), 0.7).bp * 0.6;
      const b = rumLP[1].run(white()) * 5.5 + rumF[1].run(white(), 150 + 30 * Math.sin(v * 0.7 + 1), 0.7).bp * 0.6;
      ph[0] += 31 / SR;
      const sub = Math.sin(TAU * ph[0]) * 0.12;
      l += (a + sub) * 0.42 * g; r += (b + sub) * 0.42 * g; wet += a * 0.05 * g;
    }
    // --- the sky hitting the city: a broad roar with booming swells (shock waves off every wall) ---
    {
      const g = smooth(0.0, 0.5, vv) * (0.8 + 0.3 * smooth(30, 44, vv)) * mute;
      const gust = 0.7 + 0.6 * gustLP.run(white() * 7);
      const w = white(), fc = 260 + 90 * Math.sin(v * 0.45) + 50 * Math.sin(v * 1.7);
      const a = windF[0].run(w, fc, 0.4).bp * 0.5 + windF[1].run(w, fc * 2.7, 0.7).bp * 0.15 + windLP[0].run(white()) * 2.2;
      const b = windF[2].run(white(), fc * 1.06, 0.4).bp * 0.5 + windF[3].run(w, fc * 2.4, 0.7).bp * 0.15 + windLP[1].run(white()) * 2.2;
      l += a * g * gust * 0.22; r += b * g * gust * 0.22; wet += a * g * 0.06;
    }
    // --- rims, belly and side grinding on the road: a metal scrape that waxes and wanes ---
    {
      const g = smooth(0.7, 2.2, vv) * (0.75 + 0.25 * Math.sin(v * 1.3)) * mute;
      if (g > 0.001) {
        const amp = 0.6 + 0.8 * scrE.run(Math.max(0, white()) * 2);
        const w = white();
        const x = scrF[0].run(w, 1900 + 300 * Math.sin(v * 2.1), 0.08).bp * 0.35 + scrF[1].run(w, 3100 + 400 * Math.sin(v * 1.6), 0.1).bp * 0.2 + scrF[2].run(white(), 700, 0.3).bp * 0.3;
        l += x * g * amp * 0.05; r += x * g * amp * 0.045; wet += x * g * 0.02;
      }
    }
    // --- every window at once: a crack, then a long slowed cascade of glass ---
    {
      const d = v - 0.03;
      if (d > -0.01 && d < 3) {
        const cr = glassF[0].run(white(), 1500, 0.7).bp * env(d + 0.01, 0.012, 0.2) * 0.4;
        const body = glassLP.run(white()) * 0 + glassF[1].run(white(), 5200, 0.5).bp * env(d, 0.05, 0.9) * 0.25;
        l += cr + body; r += cr * 0.95 + body; wet += (cr + body) * 0.5;
      }
      while (gi < grains.length && grains[gi].t <= v) live.push({ ...grains[gi++], ph: 0, age: 0 });
      for (let k = live.length - 1; k >= 0; k--) {
        const g = live[k];
        g.age += 1 / SR; g.ph += g.f / SR;
        const e = Math.min(1, g.age / 0.002) * Math.exp(-g.age / g.d);
        const x = Math.sin(TAU * g.ph) * e * g.a * 0.03 * (1.3 - 0.4 * Math.min(1, g.t));
        l += x * (1 - g.pan) * 0.7; r += x * (1 + g.pan) * 0.7; wet += x * 0.6;
        if (g.age > g.d * 6) live.splice(k, 1);
      }
    }
    // --- tyres bursting: low pops ---
    POPS.forEach((p, i) => {
      const d = v - p.t;
      if (d > -0.01 && d < 0.6) { const e = env(d, 0.003, 0.08); const x = popLP[i].run(white()) * 14 * e * p.size + Math.sin(TAU * 60 * d) * e * 0.3 * p.size; l += x * (1 - p.pan * 0.6); r += x * (1 + p.pan * 0.6); wet += x * 0.3; }
    });
    // --- people hitting the road: soft, heavy thuds ---
    THUDS.forEach((p, i) => {
      const d = v - p.t;
      if (d > -0.01 && d < 0.8) { const e = env(d, 0.008, 0.14); const x = thLP[i].run(white()) * 10 * e + Math.sin(TAU * 48 * d) * e * 0.25; l += x * 0.32 * (1 - p.pan * 0.5); r += x * 0.32 * (1 + p.pan * 0.5); wet += x * 0.15; }
    });
    // --- the hits ---
    HITS.forEach((h, i) => {
      const d = v - h.t;
      if (d < -0.05 || d > 5) return;
      const pl = 1 - h.pan * 0.6, pr = 1 + h.pan * 0.6;
      let x = 0;
      if (h.kind === 'groan') {
        // the tower's frame: a deep bending groan, rising and falling
        const a = smooth(-0.05, 0.8, d) * (1 - smooth(2.4, 4.2, d));
        hitPh[i] += (38 + 9 * Math.sin(d * 1.3) + 6 * Math.sin(d * 3.7)) / SR;
        x = (Math.sin(TAU * hitPh[i]) * 0.5 + hitF[i].run(white(), 120 + 40 * Math.sin(d * 2.2), 0.15).bp * 0.6) * a * 0.35 * h.size;
      } else if (h.kind === 'rumble') {
        const a = env(d, 0.15, 1.8);
        x = hitLP[i].run(white()) * 8 * a * h.size + hitF[i].run(white(), 300 + 200 * Math.exp(-d), 0.6).bp * env(d, 0.01, 0.4) * 0.5 * h.size;
      } else {
        // a crash: a deep boom, a body of crunching metal (or wood), and debris after it
        const big = h.kind === 'bus' || h.kind === 'land';
        const e = env(d + 0.004, 0.004, big ? 0.55 : 0.32), tail = env(d - 0.05, 0.08, big ? 1.6 : 0.8);
        hitPh[i] += (big ? 36 : 52) * (1 + 0.8 * Math.exp(-Math.max(d, 0) * 4)) / SR;
        const boom = Math.sin(TAU * hitPh[i]) * e * 0.55 + hitLP[i].run(white()) * 7 * e;
        const fc = h.kind === 'wood' ? 700 : h.kind === 'clank' ? 2400 : 1100;
        const crunch = hitF[i].run(white(), fc * (0.6 + 0.4 * Math.abs(Math.sin(d * 31))), 0.45).bp * (env(d, 0.012, big ? 0.6 : 0.3) + 0.3 * tail) * 0.55;
        const deb = hitF2[i].run(white(), 2600 + 800 * Math.sin(d * 17), 0.6).bp * tail * (h.kind === 'bus' ? 0.3 : 0.12) * (0.5 + 0.5 * Math.max(0, Math.sin(d * 47)));
        x = (boom * (h.kind === 'clank' ? 0.2 : 1) + crunch + deb) * h.size * 0.7;
      }
      l += x * pl; r += x * pr; wet += x * 0.45;
    });
    // --- the air keeps going: a swell of rushing air and fluttering paper ---
    {
      const a = smooth(B.air - 1.0, B.air, vv) * (1 - smooth(B.air + 1.0, B.air + 4.5, vv)) * mute;
      if (a > 0.001) {
        const x = airF[0].run(white(), 900 + 600 * smooth(B.air - 1, B.air + 2, vv), 0.4).bp * 0.5 + airF[1].run(white(), 4200, 0.6).bp * 0.15 * (0.5 + 0.5 * Math.sin(v * 61) * Math.sin(v * 23));
        l += x * a * 0.22; r += x * a * 0.2; wet += x * a * 0.1;
      }
    }
    // --- the train's wheels screaming on the rails as it reaches the curve ---
    {
      const a = smooth(B.train - 1.6, B.train - 0.1, vv) * (1 - smooth(B.train + 1.4, B.train + 2.6, vv)) * mute;
      if (a > 0.001) {
        const fc = 1500 + 300 * Math.sin(v * 9) + 200 * Math.sin(v * 23);
        const x = shriekF[0].run(white(), fc, 0.03).bp * 0.35 + shriekF[1].run(white(), fc * 1.52, 0.04).bp * 0.15;
        l += x * a * 0.14; r += x * a * 0.2; wet += x * a * 0.12;
      }
    }
    // --- the airliner: engines, panned left to right as it crosses ---
    {
      const a = smooth(17, 21, vv) * (1 - smooth(41, 44, vv)) * mute;
      if (a > 0.001) {
        const p = planeAt(vv / SLOW);
        const pan = clamp(p.x / 120, -1, 1);
        ph[5] += 72 / SR; ph[6] += 143.5 / SR;
        const tone = Math.sin(TAU * ph[5]) * 0.1 + Math.sin(TAU * ph[6]) * 0.05;
        const x = jetF[0].run(white(), 480, 0.25).bp * 0.6 + jetF[1].run(white(), 2200, 0.3).bp * 0.12 + jetLP.run(white()) * 2.2 + tone;
        l += x * a * 0.18 * (1 - pan * 0.7); r += x * a * 0.18 * (1 + pan * 0.7); wet += x * a * 0.08;
      }
    }
    // --- the last seconds: a rush climbing toward the hit; then the hit under the white ---
    {
      const g = smooth(38, 44.9, vv) ** 1.6 * mute;
      if (g > 0.001) {
        const fc = 250 + 1600 * smooth(38, 45, vv) ** 2;
        const a = riseF[0].run(white(), fc, 0.3).bp * 0.18 * g, b = riseF[1].run(white(), fc * 1.04, 0.3).bp * 0.18 * g;
        l += a; r += b; wet += a * 0.4;
      }
      const d2 = v - V_END;
      if (d2 > -0.02 && d2 < 3) {
        const e = env(d2 + 0.02, 0.005, 0.8);
        ph[11] += (34 + 30 * Math.exp(-Math.max(d2, 0) * 3)) / SR;
        const bv = Math.sin(TAU * ph[11]) * e * 0.9 + endLP[0].run(white()) * 12 * e + endF.run(white(), 900 * Math.exp(-Math.max(d2, 0) * 3) + 200, 0.5).bp * env(d2, 0.003, 0.2) * 0.7;
        const br = Math.sin(TAU * ph[11]) * e * 0.9 + endLP[1].run(white()) * 12 * e;
        l += bv; r += br; wet += bv * 0.3;
      }
    }
    const rl = revL.run(wet * 0.45), rr = revR.run(wet * 0.45);
    L[n] = l + rl * 0.9; R[n] = r + rr * 0.9;
  }
  // ---- the owner's voice clips, each set against the mix around it (one voice at a time) ----
  const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sfx');
  const clip = (name, skip, len, at, vol, refFrom, refTo, rate = 1) => {
    const file = path.join(DIR, name);
    if (!fs.existsSync(file)) { console.warn(`audio: no sfx/${name}: left out`); return; }
    const af = rate !== 1 ? ['-af', `asetrate=${Math.round(SR * rate)},aresample=${SR}`] : [];
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-nostdin', '-ss', String(skip), '-i', file, '-t', String(len), ...af, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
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
  clip('scream.mp3', 0.08, 2.4, 0.08, 0.6, 0.3, 2.5);
  clip('omg.mp3', 0.0, 0.9, B.train + 0.5, 0.55, B.train, B.train + 2.5);
  clip('nooo.mp3', 0.13, 2.6, 41.2, 0.45, 40.5, 43.5);

  // the video's track: [0, VIDEO_DURATION) as made; the last 0.3 s (inside the white) fades over into the lead-in of frame 0
  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(LEAD * SR), xf = Math.round(0.3 * SR);
  const OL = new Float32Array(M), OR = new Float32Array(M);
  for (let n = 0; n < M; n++) {
    let l = L[o0 + n], r = R[o0 + n];
    if (n >= M - xf) {
      const q = (n - (M - xf)) / xf, wi = Math.sin(q * Math.PI / 2), wo = Math.cos(q * Math.PI / 2);
      const j = n - M + o0;
      l = l * wo + L[j] * wi; r = r * wo + R[j] * wi;
    }
    OL[n] = l; OR[n] = r;
  }
  let peak = 0;
  for (let n = 0; n < M; n++) {
    OL[n] = Math.tanh(OL[n] * 1.3); OR[n] = Math.tanh(OR[n] * 1.3);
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
