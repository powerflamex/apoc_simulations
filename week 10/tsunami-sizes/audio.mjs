// Procedural soundtrack for "What if tsunamis of every size hit your beach?", synced to src/timeline.js.
//   node audio.mjs  -> out/soundtrack.wav
// Every stop starts over on the beach: a soft breeze, gulls, the crowd chattering. Then:
//   - the wave's roar, growing as it comes in (louder and deeper for each bigger one), a ground-shaking rumble from
//     1,720 ft up;
//   - the crowd: chatter that turns to shouting as it nears (the 3 ft one: a moment of laughter-like chatter first);
//   - the 3 ft bore: white water rushing up the beach, then the slap and spray off the seawall;
//   - each hit: a deep crash as the wall reaches you, the rushing foam, then the whoosh into the white;
//   - a low drone that steps up a note with each size.
// The owner's own clips (sounds/, kept out of git): the scream in the first second, a gasp as the 1,720 ft wall
// appears, "oh my god" at the mile-high one, "nooo" under the last.
// Every onset is soft (5 ms+); the loop: under the last white the beach starts again, so the sound runs over the seam.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, LOOP, T_SWITCH, STOPS, S, frontD, stopAt } from './src/timeline.js';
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

export function makeSoundtrack(outFile) {
  const T0 = -LOOP - 0.6;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(1958);
  const white = () => R0() * 2 - 1;
  // gull calls now and then (a falling, nasal squeal)
  const GULL = [];
  for (let t = T0; t < VIDEO_DURATION; t += 1.6 + R0() * 2.2) GULL.push({ t, f: 1500 + R0() * 500, d: 0.35 + R0() * 0.25, g: 0.012 + R0() * 0.01, pan: R0() * 1.6 - 0.8, ph: 0, fl: new SVF() });
  // the hits: each wall reaching you
  const HITS = STOPS.map((st, i) => ({ t: st.hit - 0.12, k: 0.55 + 0.11 * i, root: 55 * Math.pow(2, -i / 12) }));
  const cabinLP = new OnePole(160);
  const windF = [new SVF(), new SVF()], surfF = [new SVF(), new SVF()], surfLP = new OnePole(300);
  const talkF = Array.from({ length: 7 }, () => new SVF()), talkE = Array.from({ length: 7 }, () => new OnePole(4));
  const roarF = [new SVF(), new SVF(), new SVF()], roarLP = new OnePole(70), roarLP2 = new OnePole(70);
  const rushF = [new SVF(), new SVF()], foamF = [new SVF(), new SVF()], foamLP = new OnePole(220);
  const quakeLP = new OnePole(38), quakeLP2 = new OnePole(38), whooshF = new SVF();
  const braamLP = new SVF(), subLP = new OnePole(80), droneLP = [new OnePole(400), new OnePole(400)];
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(64);

  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    const i = stopAt(v), st = STOPS[i];
    const dt0 = v - st.t0, th = v - st.hit;
    const D = Math.max(0, frontD(st, v));
    const size = i / 5;
    // how close the wall is, 0 far .. 1 on you (in its own heights)
    const near = clamp(1 - Math.log10(1 + D / (st.H * 3 + 8)) / 2.2);
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    const fresh = i === 0 ? 1 : smooth(0.0, 0.3, dt0);
    // --- the beach: breeze, a far hiss of surf, gulls, the crowd ---
    {
      const calm = fresh * (1 - 0.8 * smooth(st.hit - 1.5, st.hit, v));
      // (the wind stronger up on the roof and the mountain; in the plane, the cabin's roar instead)
      const wk = [1, 1.2, 1.6, 3.2, 3.6, 0.6][i];
      l += windF[0].run(white(), 520 + 140 * Math.sin(v * 0.7), 0.9).bp * 0.02 * wk;
      r += windF[1].run(white(), 580 + 140 * Math.sin(v * 0.6 + 1), 0.9).bp * 0.02 * wk;
      if (i === 5) { const hv = cabinLP.run(white()) * 0.55 * fresh; ph[30] += 118 / SR; l += hv + Math.sin(TAU * ph[30]) * 0.012 * fresh; r += cabinLP.y * 0.55 * fresh + Math.sin(TAU * ph[30]) * 0.012 * fresh; }
      const sf = surfLP.run(white()) * 0.06 * calm * (i <= 2 ? 1 : 0.2);
      l += surfF[0].run(white(), 1800, 0.7).bp * 0.012 * calm + sf; r += surfF[1].run(white(), 2100, 0.7).bp * 0.012 * calm + sf;
      let cv = 0;
      for (let q = 0; q < 7; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.3 + q * 0.7) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), 380 + q * 240 + 110 * Math.sin(v * (1.1 + q * 0.3)), 0.22).bp * amp;
      }
      // chatter, rising to shouting as it comes (the 3 ft one: lively, like laughing, until it knocks them over)
      const shout = smooth(0.25, 0.85, near) * (1 - smooth(st.hit - 0.4, st.hit, v));
      const talk = fresh * (0.7 + (i === 0 ? 0.9 * smooth(0.3, 1.0, v) : 0) + 2.2 * shout) * [1, 0.8, 0.75, 0.3, 0.22, 0.35][i];
      l += cv * 0.045 * talk; r += cv * 0.042 * talk;
    }
    for (const g of GULL) {
      const d = v - g.t;
      if (d < 0 || d > g.d) continue;
      const f = g.f * (1.15 - 0.4 * d / g.d);
      g.ph += f / SR;
      const e = smooth(0, 0.03, d) * (1 - smooth(g.d * 0.6, g.d, d)) * fresh * (1 - smooth(st.hit - 2, st.hit - 1, v)) * (i <= 2 ? 1 : 0);
      const gv = g.fl.run(saw(g.ph), f * 2.2, 0.5).bp * e * g.g;
      l += gv * (1 - g.pan) * 0.5; r += gv * (1 + g.pan) * 0.5; wet += gv * 0.5;
    }
    // --- the wave's roar: grows as it comes in, bigger and deeper for each size ---
    {
      const g = (0.05 + 0.32 * size) * near * near * (th < 0 ? 1 : 1 - smooth(0, 0.3, th)) * fresh;
      if (g > 0.0005) {
        const w = white();
        const fc = (1100 - 800 * size) * (0.6 + 0.6 * near);
        const rv = (roarF[0].run(w, fc, 0.55).bp * 0.8 + roarF[1].run(w, fc * 2.3, 0.7).bp * 0.35 + roarLP.run(white()) * (1.2 + 3 * size)) * g;
        dl += rv; dr += roarF[2].run(w, fc * 1.07, 0.55).bp * 0.8 * g + roarLP2.run(white()) * (1.2 + 3 * size) * g; wet += rv * 0.35;
      }
    }
    // --- the ground shaking under the big ones ---
    {
      const g = i >= 3 ? smooth(0.2, 0.9, near) * (0.5 + 0.15 * (i - 3)) * (th < 0 ? 1 : 1 - smooth(0, 0.3, th)) * fresh : 0;
      if (g > 0) {
        const am = 0.7 + 0.3 * Math.sin(v * 7.3) * Math.sin(v * 3.1);
        const qv = quakeLP.run(white()) * 8 * g * am, qr = quakeLP2.run(white()) * 8 * g * am;
        ph[25] += (31 + 4 * Math.sin(v * 2.3)) / SR;
        const sv = Math.sin(TAU * ph[25]) * 0.2 * g * am;
        dl += qv + sv; dr += qr + sv; wet += qv * 0.3;
      }
    }
    // --- the 3 ft bore: white water rushing up the beach, the slap and spray off the wall ---
    if (i === 0) {
      const k = smooth(80, 10, D) * (1 - smooth(st.hit + 0.2, st.hit + 0.8, v));
      if (k > 0.001) {
        const rv = rushF[0].run(white(), 2200 + 900 * k, 0.6).bp * 0.09 * k, rr = rushF[1].run(white(), 2500 + 900 * k, 0.6).bp * 0.09 * k;
        dl += rv; dr += rr; wet += (rv + rr) * 0.4;
      }
    }
    // --- the foam: rushing white water over you after each hit ---
    {
      const g = smooth(-0.3, 0.1, th) * (0.35 + 0.1 * i) * (i === 0 ? 0.7 : 1);
      if (g > 0.001 && th < 1.5) {
        const fv = (foamF[0].run(white(), 900, 0.5).bp * 0.5 + foamLP.run(white()) * 1.4) * 0.22 * g;
        dl += fv; dr += foamF[1].run(white(), 1100, 0.5).bp * 0.11 * g + foamLP.y * 0.3 * g; wet += fv * 0.5;
      }
    }
    // --- the whoosh into each white ---
    {
      let k = 0;
      for (let q = 1; q <= STOPS.length; q++) { const t = q < STOPS.length ? STOPS[q].t0 : T_SWITCH; const d = v - t; if (d > -0.6 && d < 0.3) k = Math.max(k, smooth(-0.6, -0.05, d) * (1 - smooth(0.0, 0.3, d))); }
      if (k > 0.001) { const wv = whooshF.run(white(), 300 + 3600 * k * k, 0.4).bp * k * k * 0.12; dl += wv; dr += wv; wet += wv * 0.5; }
    }
    // --- the crash as each wall reaches you ---
    {
      let braam = 0, sub = 0;
      for (const h of HITS) {
        const d = v - h.t;
        if (d < -0.02 || d > 4) continue;
        const e = env(d + 0.02, 0.03, 0.9 + 0.8 * h.k) * h.k * (1 - smooth(1.0, 1.4, d));
        const hf = h.root * (1 - 0.04 * Math.min(d, 1));
        ph[10] += hf / SR; ph[11] += hf * 1.006 / SR; ph[12] += hf * 2 / SR; ph[13] += hf * 3.01 / SR;
        braam += (saw(ph[10]) + saw(ph[11]) + 0.5 * saw(ph[12]) + 0.25 * saw(ph[13])) * e;
        ph[14] += (30 + 40 * Math.exp(-Math.max(d, 0) * 5)) / SR;
        sub += Math.sin(TAU * ph[14]) * env(d + 0.02, 0.012, 0.6 + 0.5 * h.k) * h.k * (1 - smooth(1.0, 1.4, d));
      }
      const bf = braamLP.run(braam, 1100, 0.6).lp * 0.07;
      const sv = subLP.run(sub) * 0.34 + sub * 0.16;
      dl += bf + sv; dr += bf * 0.97 + sv; wet += bf * 0.6;
    }
    // --- a tense drone that steps up with each size ---
    {
      const roots = [110, 116.5, 123.5, 130.8, 138.6, 146.8];
      const f0 = roots[i];
      const ch = [f0, f0 * 1.26, f0 * 1.5];
      const dg = (0.03 + 0.01 * i) * fresh;
      let a = 0, b = 0;
      ch.forEach((f, q) => { ph[40 + q] += f / SR; ph[44 + q] += f * 1.004 / SR; a += saw(ph[40 + q]); b += saw(ph[44 + q]); });
      const cutf = 300 + 100 * i + 500 * near;
      droneLP[0].set(cutf); droneLP[1].set(cutf * 1.07);
      const xl = droneLP[0].run(a) * dg, xr = droneLP[1].run(b) * dg;
      dl += xl; dr += xr; wet += (xl + xr) * 0.6;
    }
    const rl = revL.run(wet * 0.5), rr = revR.run(wet * 0.5);
    L[n] = l + dl + rl * 0.8; R[n] = r + dr + rr * 0.8;
  }
  // ---- the owner's voice clips, each set relative to the mix around it ----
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
  // (the scream is set against the 3 ft hit's level, so it is no louder than the action that follows)
  clip('scream.mp3', 0.08, 2.4, 0.2, 0.5, S.ft3.hit - 0.3, S.ft3.hit + 0.6);
  clip('gasp.mp3', 0.23, 0.42, S.lituya.t0 + 0.55, 0.5, S.lituya.t0 + 0.4, S.lituya.hit - 2);
  clip('omg.mp3', 0.0, 0.9, S.mile.t0 + 0.6, 0.6, S.mile.t0 + 0.4, S.mile.hit - 2);
  clip('nooo.mp3', 0.13, 2.6, S.everest.t0 + 1.4, 0.55, S.everest.t0 + 0.5, S.everest.hit - 1);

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
