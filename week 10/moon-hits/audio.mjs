// Procedural soundtrack for "What if the Moon crashed into Earth?" (built on jupiter-hits'), synced to src/timeline.js (B, V_C, T_END).
//   node audio.mjs  -> out/soundtrack.wav
// The bed: a packed stadium (a roaring crowd that turns to screaming) and a deep drone of two notes a fifth apart that climbs and
// thickens as the Moon comes in. On top, in order: the quakes (deep shakes and rumbles, each bigger), the sea pouring in (a roar of
// water that never stops), the mast crashing onto the roof, the Moon cracking (a low groan you feel), the power dying (transformers
// popping), the big screen falling, the roof coming down, the rock streaming off it (whooshes), the mast over you falling past,
// contact (the biggest boom), then the blast: a roar that rises to the white. The owner's clips (sfx/, one voice at a time): the
// scream on frame 0, a gasp as it splits, "oh my god" at contact, "nooo" as the wall comes.
// Every onset is soft (4 ms+), no clicks. The loop: the last 0.4 s fades over into the lead-in of frame 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, V_C, V_FAR, B } from './src/timeline.js';
import { rng, smooth, clamp } from './src/util.js';
const V_HIT = T_END;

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
const QUAKES = [[B.quake1, 0.6], [B.mast1, 0.75], [B.quake3, 1.0], [B.screenFall, 0.7], [B.roof - 0.1, 0.9], [B.mast2 - 1.4, 0.6], [V_C, 1.4]];
// crashes: [time, strength, length]
const CRASH = [[B.mast1 + 1.75, 1.0, 1.0], [B.screenFall + 1.4, 0.8, 0.8], [B.roof + 1.5, 0.8, 1.2], [B.roof + 1.85, 0.7, 1.2], [B.roof + 2.2, 0.8, 1.4], [B.mast2 + 0.6, 1.0, 1.0], [B.rubble + 4.83, 0.5, 1.2], [B.rubble + 5.1, 0.6, 1.2], [B.rubble + 5.38, 0.5, 1.2]];
const POPS = (() => { const r = rng(616); return Array.from({ length: 14 }, (_, i) => ({ t: B.quake3 + 0.05 + i * 0.06 + r() * 0.08, k: 0.3 + 0.7 * r(), pan: r() * 1.6 - 0.8 })); })();
const WHOOSH = (() => { const r = rng(515); return Array.from({ length: 22 }, () => ({ t: B.rubble + 0.5 + Math.pow(r(), 0.8) * 5.5, k: 0.25 + 0.75 * r(), pan: r() * 1.6 - 0.8 })); })();

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(1958);
  const white = () => R0() * 2 - 1;
  const talkF = Array.from({ length: 9 }, () => new SVF()), talkE = Array.from({ length: 9 }, () => new OnePole(4));
  const seaF = [new SVF(), new SVF()], seaLP = new OnePole(240), seaLP2 = new OnePole(240);
  const qLP = new OnePole(34), qLP2 = new OnePole(34), qHF = new SVF(), thLP = new OnePole(90), thLP2 = new OnePole(90);
  const crF = new SVF(), crF2 = new SVF(), thumpLP = new OnePole(120), thumpLP2 = new OnePole(120), groanF = new SVF(), groanF2 = new SVF();
  const whF = [new SVF(), new SVF()], roarF = [new SVF(), new SVF(), new SVF()], roarLP = new OnePole(70), roarLP2 = new OnePole(70);
  const fireF = new SVF(), fireF2 = new SVF(), subLP = new OnePole(80), droneLP = [new OnePole(500), new OnePole(500)];
  const shriekF = new SVF(), metalF = new SVF();
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(16);

  for (let n = 0; n < N; n++) {
    const v = Tt0 + n / SR;
    const vv = Math.max(v, 0);
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    // --- the stadium: a big crowd's roar, rising to screaming; it thins under the blast's roar ---
    {
      let cv = 0;
      for (let q = 0; q < 9; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.0 + q * 0.55) + q * 1.3) + white() * 0.25));
        cv += talkF[q].run(white(), 420 + q * 230 + 120 * Math.sin(v * (1.1 + q * 0.3)), 0.25).bp * amp;
      }
      const crowd = (1.8 + 0.7 * smooth(0, 5, vv) + 0.5 * smooth(14, 20, vv)) * (1 - 0.7 * smooth(V_C + 1, T_END, vv));
      l += cv * 0.05 * crowd; r += cv * 0.048 * crowd; wet += cv * 0.03 * crowd;
    }
    // --- the drone ---
    {
      const g = smooth(-0.6, 0.5, v) * (0.6 + 0.5 * smooth(0, V_C, vv)) * (1 - 0.5 * smooth(V_C, V_C + 3, vv));
      const f0 = 38 + 16 * smooth(0, V_C, vv);
      ph[0] += f0 / SR; ph[1] += f0 * 1.5 / SR; ph[2] += f0 * 2.003 / SR;
      const x = saw(ph[0]) + 0.6 * saw(ph[1]) + 0.35 * saw(ph[2]);
      const xl = droneLP[0].run(x) * 0.12 * g, xr = droneLP[1].run(x) * 0.12 * g;
      dl += xl; dr += xr; wet += xl * 0.4;
    }
    // --- the sea pouring in from the left: a roar of water, foam hissing, never stops ---
    {
      const a = smooth(B.sea - 0.3, B.sea + 0.8, vv) * (1.1 - 0.5 * smooth(B.sea + 4, B.sea + 9, vv)) * (1 - 0.5 * smooth(V_C, T_END, vv));
      const hiss = seaF[0].run(white(), 900 + 500 * Math.sin(v * 1.7), 0.7).bp * 0.5, low = seaLP.run(white()) * 1.6;
      l += (hiss + low) * a * 0.42; r += (seaF[1].run(white(), 1100, 0.7).bp * 0.5 + seaLP2.run(white()) * 1.6) * a * 0.3;
      wet += hiss * a * 0.2;
    }
    // --- the ground: each quake a deep shake, then a tremor that never stops once it is close ---
    {
      let a = 0.12 * smooth(20, 30, vv) + 0.25 * smooth(33, 38.5, vv);
      for (const [t, k] of QUAKES) if (vv > t) a += k * Math.exp(-(vv - t) / 1.2) * smooth(t, t + 0.06, vv);
      const am = 0.7 + 0.3 * Math.sin(v * 7.3) * Math.sin(v * 3.1);
      const qv = qLP.run(white()) * 7 * a * am, qr = qLP2.run(white()) * 7 * a * am;
      ph[3] += (27 + 4 * Math.sin(v * 2.3)) / SR;
      const sv = Math.sin(TAU * ph[3]) * 0.14 * a * am;
      dl += qv + sv; dr += qr + sv; wet += qv * 0.25;
      const rt = qHF.run(white(), 1300 + 400 * Math.sin(v * 9), 0.5).bp * 0.035 * a * (0.5 + 0.5 * Math.sin(v * 31));
      l += rt; r += rt * 0.9;
      for (const [t, k] of QUAKES) { const d = vv - t;
        if (d > 0 && d < 1.6) { const e = env(d, 0.005, 0.55); const rp = crF.run(white(), 500 + 1400 * Math.exp(-d * 3), 0.5).bp * 0.6 * e * k; dl += rp * 0.35 + thumpLP.run(white()) * 5 * env(d, 0.01, 0.45) * k; dr += rp * 0.33 + thumpLP2.run(white()) * 5 * env(d, 0.01, 0.45) * k; wet += rp * 0.3; } }
    }
    // --- the Moon cracking (0:12) and splitting (0:15): a low groan you feel more than hear ---
    for (const [t, k, len] of [[B.crack, 0.6, 2.5], [B.split, 1.0, 3.5]]) { const d = vv - t;
      if (d > 0 && d < len + 1) { const e = env(d, 0.25, len * 0.5);
        ph[5] += (22 + 6 * Math.sin(d * 3)) / SR;
        const gq = groanF.run(white(), 120 + 60 * Math.sin(d * 5), 0.3).bp * 0.5 * e * k + Math.sin(TAU * ph[5]) * 0.18 * e * k;
        dl += gq; dr += gq * 0.95; wet += gq * 0.4; } }
    // --- crashes: the mast onto the roof, the screen, the roof sections, the mast over you ---
    for (const [tt, kk, len] of CRASH) { const d = vv - tt;
      if (d > -0.02 && d < 4) { const e = env(d, 0.01, 0.5 * len), tail = env(d - 0.15, 0.25, 1.6 * len);
        const th = (thLP.run(white()) * 7 * tail + crF.run(white(), 300 + 600 * Math.exp(-d * 2), 0.5).bp * 0.7 * e) * kk;
        const mt = metalF.run(white(), 1800 + 900 * Math.sin(d * 37), 0.15).bp * 0.12 * env(d, 0.005, 0.35) * kk;
        dl += th * 0.55 + mt; dr += (thLP2.run(white()) * 7 * tail * 0.55 + crF.b * 0.25 * e) * kk + mt * 0.8; wet += th * 0.3 + mt * 0.5; } }
    // --- the power dying (0:18): transformers popping ---
    for (const p of POPS) { const d = v - p.t; if (d < 0 || d > 0.6) continue;
      const e = env(d, 0.002, 0.06), e2 = env(d, 0.01, 0.25);
      const s = (white() * e * 0.25 + thumpLP.run(white()) * 3 * e2) * p.k;
      l += s * (1 - p.pan) * 0.5; r += s * (1 + p.pan) * 0.5; wet += s * 0.5; }
    // --- rock streaming off it (0:33): whooshes ---
    {
      let wh = 0;
      for (const f of WHOOSH) { const d = v - f.t; if (d > -0.9 && d < 0.3) wh += smooth(-0.9, -0.05, d) * (1 - smooth(0, 0.3, d)) * f.k; }
      if (wh > 0.001) { const w = whF[0].run(white(), 500 + 1500 * Math.min(1, wh), 0.5).bp * wh * 0.05; l += w; r += whF[1].run(white(), 600 + 1400 * Math.min(1, wh), 0.5).bp * wh * 0.05; wet += w * 0.5; }
    }
    // --- contact: the biggest boom; then the blast's roar climbs to the white, fire crackling in it, a final boom ---
    {
      const d = vv - V_C;
      if (d > -0.02 && d < 5) { const e = env(d, 0.006, 1.4); ph[11] += (34 + 20 * Math.exp(-d * 2)) / SR; const bv = Math.sin(TAU * ph[11]) * e * 0.5 + subLP.run(white()) * 7 * e; dl += bv; dr += bv; wet += bv * 0.3; }
      const g = smooth(V_C + 0.5, V_C + 2.5, vv) * (0.45 + 0.55 * smooth(V_C + 2, T_END, vv)) * 1.15;
      if (g > 0.001) {
        const w = white(), fc = 90 + 260 * smooth(V_C + 1, T_END, vv);
        const rv = (roarF[0].run(w, fc, 0.5).bp * 0.9 + roarF[1].run(w, fc * 2.5, 0.7).bp * 0.45 + roarLP.run(white()) * 3.0) * g;
        dl += rv; dr += roarF[2].run(w, fc * 1.06, 0.5).bp * 0.9 * g + roarLP2.run(white()) * 3.0 * g; wet += rv * 0.3;
        const fk = smooth(V_C + 3, V_FAR, vv);
        const fcr = (fireF.run(white(), 1700, 0.5).bp * (0.4 + 0.6 * Math.max(0, Math.sin(v * 83) * Math.sin(v * 37))) + fireF2.run(white(), 900, 0.6).bp * 0.4) * 0.1 * fk;
        l += fcr; r += fcr * 0.92; wet += fcr * 0.2;
        const sg = smooth(V_FAR - 2, T_END, vv) ** 2;
        const sh = shriekF.run(white(), 900 + 3000 * sg, 0.5).bp * 0.05 * sg;
        l += sh; r += sh; wet += sh * 0.4;
      }
      const d2 = v - T_END;
      if (d2 > -0.02 && d2 < 2) { const e = env(d2 + 0.02, 0.006, 0.9); ph[12] += (40 + 20 * Math.exp(-d2 * 2)) / SR; const bv = Math.sin(TAU * ph[12]) * e * 0.55 + subLP.run(white()) * 7 * e; dl += bv; dr += bv; wet += bv * 0.2; }
    }
    const rl = revL.run(wet * 0.5), rr = revR.run(wet * 0.5);
    L[n] = l + dl + rl * 0.8; R[n] = r + dr + rr * 0.8;
  }
  // ---- the owner's voice clips, each set against the mix around it (one voice at a time) ----
  const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sfx');
  const clip = (name, skip, len, at, vol, refFrom, refTo) => {
    const file = path.join(DIR, name);
    if (!fs.existsSync(file)) { console.warn(`audio: no sfx/${name}: left out`); return; }
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(skip), '-i', file, '-t', String(len), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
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
  clip('scream.mp3', 0.08, 2.4, 0.1, 0.55, 0.5, 3.0);
  clip('gasp.mp3', 0.23, 0.42, B.split + 0.15, 0.5, B.split, B.split + 2.5);
  clip('omg.mp3', 0.0, 0.9, V_C + 0.35, 0.6, V_C, V_C + 2.5);
  clip('nooo.mp3', 0.13, 2.6, 42.6, 0.5, 42.2, 44.6);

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
