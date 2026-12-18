// Procedural soundtrack for "What if you were 1 trillion times lighter?", synced to src/timeline.js (B, beats, T_END).
//   node audio.mjs  -> out/soundtrack.wav
// The street: a busy market (crowd murmur, voices, a gusty wind that slaps the stall canopies and flags), the scream on
// frame 0, scuffs as you tumble, the wind dropping to a calm as you float, a creak and twang as the aerial bends, the
// wind above the roofs. The time-lapse: a rushing whoosh up through the cloud, a high wind; the airliner's roar sweeping
// past (left to right) and its wake's thump and spin; the jet stream's howl; then thinning to a quiet hum with a slow
// music pad that swells from the edge of space on (cosmic, black-hole style). The shooting star: a soft fizz. Sunlight's
// push: a deep swell; the Space Station's whoosh; the Moon's low sweep; a rising tone to the white. The owner's clips (sfx/,
// one voice at a time): the scream, a gasp when your sneaker comes off, "nooo" as the aerial slips, "oh my god" at the jet.
// The loop: the last 0.4 s fades over into the lead-in of frame 0 (the market and the gust).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, B, SCENE_SWITCH } from './src/timeline.js';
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
  run(x, fb = 0.86, damp = 0.35) {
    let y = 0;
    for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; }
    y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; }
    return y;
  }
}
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));
const bump = (v, a, b, c, d) => smooth(a, b, v) * (1 - smooth(c, d, v));

// ---- events ----
const R0 = rng(4242);
const many = (t0, t1, rate, f) => { const out = []; for (let t = t0; t < t1; t += -Math.log(1 - R0() * 0.999) / rate(t)) out.push(f(t)); return out; };
// scuffs and bumps as you tumble along the cobbles (0 .. 2.4)
const SCUFF = many(-0.2, 2.4, () => 7, (t) => ({ t, k: 0.4 + 0.6 * R0(), pan: R0() * 0.8 - 0.4 }));
// canopy and flag flaps in the gusts
const FLAPS = many(-1.2, 5.8, () => 9, (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8, f: 300 + 500 * R0() }));
const FLAPS2 = many(14.2, 16.2, () => 10, (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8, f: 300 + 500 * R0() }));
// market voices: little formant blips in the murmur
const VOICE = many(-1.2, 16.5, (t) => (t > 6 && t < 14 ? 9 : 6), (t) => ({ t, k: 0.4 + 0.6 * R0(), pan: R0() * 1.6 - 0.8, f: 180 + 200 * R0(), d: 0.15 + 0.3 * R0() }));
// music: a slow minor progression (Hz roots), one chord every 3.2 s from the time-lapse on
const CHORDS = [[110, 130.81, 164.81], [87.31, 110, 130.81], [98, 123.47, 146.83], [82.41, 98, 123.47]];

export function makeSoundtrack(outFile) {
  const LEAD = 1.2;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const Rn = rng(1958);
  const white = () => Rn() * 2 - 1;
  const F = {}; const f = (k) => (F[k] || (F[k] = new SVF()));
  const P = {}; const p = (k, fc) => (P[k] || (P[k] = new OnePole(fc)));
  const revL = new Reverb(11), revR = new Reverb(12);
  const ph = new Float64Array(32);
  const idx = {};
  const active = (name, list, v, span) => {
    let i = idx[name] || 0;
    while (i < list.length && list[i].t + span < v) i++;
    idx[name] = i;
    const out = [];
    for (let j = i; j < list.length && list[j].t <= v; j++) if (v - list[j].t < span) out.push(list[j]);
    return out;
  };

  for (let n = 0; n < N; n++) {
    const v = Tt0 + n / SR;
    let l = 0, r = 0, wet = 0;
    const nz = white(), nz2 = white();
    const street = 1 - smooth(16.2, 17.4, v);
    // ---- the market: a murmur of voices, a busy bed ----
    if (street > 0) {
      const near = 1 - 0.45 * smooth(9, 15, v);        // it drops away below you as you rise
      const mur = (f('m1').run(nz, 520 + 180 * Math.sin(v * 2.3) + 90 * Math.sin(v * 5.9), 2.2).bp * 0.5 + f('m2').run(nz2, 1100 + 200 * Math.sin(v * 3.1), 2.8).bp * 0.25) * near * street;
      const murR = (f('m1r').run(nz2, 560 + 170 * Math.sin(v * 2.7) + 80 * Math.sin(v * 6.3), 2.2).bp * 0.5 + f('m2r').run(nz, 1050 + 220 * Math.sin(v * 2.6), 2.8).bp * 0.25) * near * street;
      l += mur; r += murR;
      // voices: short vowel blips (a crowd that turns to shouts at the start)
      for (const e of active('voice', VOICE, v, 0.5)) {
        const dt = v - e.t; if (dt > e.d) continue;
        const a = Math.sin(Math.PI * dt / e.d) * e.k * 0.2 * near * street * (v < 6 ? 1.6 : 1.4);
        ph[0] += e.f / SR;
        const s = f('vf' + (e.t * 1000 | 0) % 7).run(Math.sin(TAU * ph[0]) + 0.3 * white(), 700 + 900 * Math.sin(dt * 9), 3).bp * a;
        l += s * (1 - e.pan * 0.6); r += s * (1 + e.pan * 0.6); wet += s * 0.3;
      }
      // the gust: wind rush that dies at 5.6, the calm, then the steady wind above the roofs from 14.3
      const gust = (1 - smooth(5.0, 5.9, v)) * (0.7 + 0.3 * Math.sin(v * 2.1) * Math.sin(v * 0.7 + 1)) + 0.9 * bump(v, 14.1, 14.5, 16.0, 17.2);
      const calm = 0.34 * bump(v, 5.6, 6.4, 14.0, 14.4);
      const w = gust + calm;
      const wd = f('wd').run(nz, 260 + 420 * gust, 0.45).bp * 0.55 * w + p('wl', 150).run(nz2) * 2.2 * w;
      const wdR = f('wdR').run(nz2, 280 + 400 * gust, 0.45).bp * 0.55 * w + p('wlR', 150).run(nz) * 2.2 * w;
      l += wd; r += wdR;
      // canopies and flags slapping
      for (const e of active('flap', v < 10 ? FLAPS : FLAPS2, v, 0.12)) {
        const a = env(v - e.t, 0.003, 0.03) * e.k * 0.32 * street;
        const s = f('fl').run(white(), e.f, 1.4).bp * a;
        l += s * (1 - e.pan); r += s * (1 + e.pan);
      }
      // you scuffing along the cobbles
      for (const e of active('scuff', SCUFF, v, 0.2)) {
        const a = env(v - e.t, 0.004, 0.06) * e.k * 0.5;
        const s = f('sc').run(white(), 900, 0.9).bp * a + Math.sin(TAU * 80 * (v - e.t)) * a * 0.3;
        l += s * (1 - e.pan); r += s * (1 + e.pan);
      }
      // your friend's grab (a slap of hands) and the ankle grab
      for (const tg of [B.friendCatch, B.ankle, B.win1, B.win2]) {
        const d = v - tg; if (d > -0.01 && d < 0.25) { const a = env(d + 0.01, 0.002, 0.03) * 0.7; const s = f('slap').run(white(), 1800, 0.7).bp * a; l += s; r += s; }
      }
      // the aerial: a metal creak as it bends, a twang as your hands slip off
      const cr = bump(v, B.roofWind - 0.1, B.roofWind + 0.2, B.aerialSlip - 0.05, B.aerialSlip + 0.1);
      if (cr > 0) { ph[1] += (160 + 60 * Math.sin(v * 7)) / SR; const s = f('cr').run(Math.sin(TAU * ph[1]) * (0.5 + 0.5 * Math.sin(v * 31)) + white() * 0.2, 900, 4).bp * cr * 0.9; l += s; r += s; wet += s * 0.2; }
      const tw = v - B.aerialSlip;
      if (tw > 0 && tw < 1.2) { ph[2] += 220 / SR; const s = (Math.sin(TAU * ph[2]) + 0.5 * Math.sin(TAU * ph[2] * 2.76)) * env(tw, 0.002, 0.35) * 0.25; l += s; r += s; wet += s * 0.3; }
    }
    // ---- the time-lapse rush up through the cloud ----
    const rush = bump(v, B.lapse - 0.2, B.lapse + 0.6, 18.4, 19.2);
    if (rush > 0) {
      const k = smooth(B.lapse, 17.6, v);
      const s = f('ru').run(nz, 300 + 2500 * k, 0.6).bp * 0.6 * rush + p('rul', 120).run(nz2) * 2.5 * rush;
      const sR = f('ruR').run(nz2, 320 + 2400 * k, 0.6).bp * 0.6 * rush + p('rulR', 120).run(nz) * 2.5 * rush;
      l += s; r += sR;
      // the cloud: a soft roar inside
      const cl = bump(v, B.cloudIn - 0.1, 17.7, 17.85, 18.2);
      const sc = f('cl').run(white(), 600, 0.5).bp * cl * 0.9; l += sc; r += sc;
    }
    // ---- up high: wind round you, howling in the jet stream, thinning out with height ----
    const highW = smooth(17.7, 18.3, v) * (1 - smooth(24.0, 27.5, v)) * (0.35 + 0.65 * bump(v, 21.6, 22.2, 23.4, 24.2));
    if (highW > 0) {
      const how = f('hw').run(nz, 500 + 400 * Math.sin(v * 1.3) + 300 * bump(v, 21.6, 22.2, 23.4, 24.2), 0.25).bp * 0.4 * highW + p('hwl', 200).run(nz2) * 2 * highW;
      const howR = f('hwR').run(nz2, 520 + 380 * Math.sin(v * 1.1), 0.25).bp * 0.4 * highW + p('hwlR', 200).run(nz) * 2 * highW;
      l += how; r += howR;
    }
    // ---- the airliner: a jet roar and whine sweeping past left to right, its wake's thump ----
    const jt = v - B.jet;
    if (jt > -1.5 && jt < 3.5) {
      const x = clamp((jt - 0.3) / 1.4, -1, 1.4);           // its pan position
      const loud = Math.exp(-Math.pow((jt - 0.75) / 0.9, 2));
      const dop = 1 + 0.25 * (1 - smooth(0.2, 1.4, jt));     // pitch falls as it passes
      ph[3] += (310 * dop) / SR; ph[4] += (1850 * dop) / SR;
      const whine = (Math.sin(TAU * ph[3]) * 0.3 + Math.sin(TAU * ph[4]) * 0.12) * loud;
      const roar = (f('jr').run(nz, 180 * dop, 0.6).bp * 1.2 + p('jrl', 90).run(nz2) * 4) * loud;
      const s = (whine + roar) * 0.9;
      l += s * (1 - 0.7 * x); r += s * (1 + 0.7 * x); wet += s * 0.15;
    }
    const wk = v - B.wake;
    if (wk > -0.05 && wk < 1.6) {
      const a = env(wk + 0.05, 0.02, 0.5);
      ph[5] += (48 + 30 * Math.exp(-wk * 3)) / SR;
      const s = Math.sin(TAU * ph[5]) * a * 0.6 + f('wk').run(white(), 250 + 600 * Math.sin(wk * 9) ** 2, 0.5).bp * a * 0.8;
      l += s * (1 + 0.5 * Math.sin(wk * 12)); r += s * (1 - 0.5 * Math.sin(wk * 12)); wet += s * 0.2;
    }
    // ---- the shooting star: a soft rising fizz ----
    const mt = v - B.meteor;
    if (mt > 0 && mt < 1.9) {
      const a = Math.sin(Math.PI * clamp(mt / 1.5)) * (1 - smooth(1.4, 1.9, mt));
      const s = f('mt').run(white(), 2500 + 3000 * clamp(mt / 1.5), 1.5).bp * a * 0.22;
      l += s * (1 - mt * 0.6); r += s * (0.4 + mt * 0.6); wet += s * 0.6;
    }
    // ---- the music: a slow pad from the time-lapse, swelling from the edge of space ----
    const mus = smooth(16.0, 19.0, v) * (0.35 + 0.65 * smooth(24.5, 28.5, v)) * (1 + 0.5 * smooth(34.0, 40.0, v)) * (1 - smooth(T_END + 0.1, T_END + 0.5, v));
    if (mus > 0) {
      const ci = Math.floor(Math.max(0, v - 16.0) / 3.2) % CHORDS.length;
      const cf = (Math.max(0, v - 16.0) / 3.2) % 1;
      const ch = CHORDS[ci], nx = CHORDS[(ci + 1) % CHORDS.length];
      const xf = smooth(0.85, 1.0, cf);
      let pad = 0, padR = 0;
      for (let k = 0; k < 3; k++) {
        const fr = ch[k] * (1 - xf) + nx[k] * xf;
        for (let d = 0; d < 2; d++) {
          const j = 6 + k * 2 + d;
          ph[j] += fr * (d ? 1.004 : 0.996) * 2 / SR;
          const saw = (ph[j] % 1) * 2 - 1;
          if (d) padR += saw; else pad += saw;
        }
      }
      const bright = 500 + 1400 * smooth(26, 44, v);
      const pl = f('pad').run(pad, bright, 0.7).lp * 0.12 * mus, pr = f('padR').run(padR, bright, 0.7).lp * 0.12 * mus;
      // a high shimmer once you're in space
      ph[20] += (ch[2] * 4) / SR; ph[21] += (ch[1] * 8.01) / SR;
      const sh = (Math.sin(TAU * ph[20]) * 0.5 + Math.sin(TAU * ph[21]) * 0.3) * 0.05 * mus * smooth(26, 30, v) * (0.6 + 0.4 * Math.sin(v * 2.1));
      // a low drone under it
      ph[22] += (ch[0] / 2) / SR;
      const dr = Math.sin(TAU * ph[22]) * 0.18 * mus * smooth(27, 33, v);
      l += pl + sh + dr; r += pr + sh * 0.8 + dr; wet += (pl + pr) * 0.6 + sh * 1.5;
    }
    // a quiet hum of thin air up high (never silence)
    const hum = smooth(23.5, 26, v) * (1 - smooth(T_END + 0.1, T_END + 0.4, v));
    if (hum > 0) { const s = p('hum', 90).run(nz) * 1.2 * hum + f('hum2').run(nz2, 1600, 0.3).bp * 0.03 * hum; l += s; r += s; }
    // ---- sunlight's push: a deep swell; the Space Station's whoosh; the Moon's sweep; the rise to the white ----
    const pushK = smooth(B.push - 0.3, B.push + 1.5, v) * (1 - smooth(T_END + 0.1, T_END + 0.5, v));
    if (pushK > 0) {
      ph[23] += (36 + 10 * smooth(B.push, T_END, v)) / SR;
      const s = Math.sin(TAU * ph[23]) * 0.22 * pushK + p('pr', 140).run(nz) * 1.0 * pushK * (0.5 + 0.5 * smooth(36, 44, v));
      l += s; r += s;
    }
    const it = v - B.iss;
    if (it > -0.6 && it < 0.9) { const a = Math.exp(-Math.pow(it / 0.3, 2)); const s = f('is').run(white(), 400 + 3000 * smooth(-0.6, 0.6, it), 0.7).bp * a * 0.9; l += s * (1 - it); r += s * (1 + it); }
    const mo = v - B.moon;
    if (mo > -0.9 && mo < 1.4) { const a = Math.exp(-Math.pow(mo / 0.45, 2)); ph[24] += (55 + 20 * Math.exp(-Math.max(mo, 0) * 2)) / SR; const s = (Math.sin(TAU * ph[24]) * 0.5 + f('mo').run(white(), 200 + 500 * smooth(-0.9, 0.9, mo), 0.5).bp * 1.0) * a * 0.8; l += s * (1 + mo * 0.5); r += s * (1 - mo * 0.5); wet += s * 0.3; }
    const rise = smooth(B.glare - 0.8, T_END - 0.05, v) * (1 - smooth(T_END + 0.05, T_END + 0.35, v));
    if (rise > 0) { ph[25] += (220 + 660 * rise * rise) / SR; const s = Math.sin(TAU * ph[25]) * 0.18 * rise + f('rs').run(white(), 1000 + 5000 * rise, 0.6).bp * 0.5 * rise * rise; l += s; r += s; wet += s * 0.5; }
    const rl = revL.run(wet * 0.5), rr2 = revR.run(wet * 0.5);
    L[n] = l + rl * 0.9; R[n] = r + rr2 * 0.9;
  }
  const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sfx');
  const clip = (name, skip, len, at, vol, refFrom, refTo) => {
    const file = path.join(DIR, name);
    if (!fs.existsSync(file)) { console.warn(`audio: no sfx/${name}: left out`); return; }
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(skip), '-i', file, '-t', String(len), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] });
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
      const fd = Math.min(1, q / (0.01 * SR), (cl - q) / (0.25 * SR));
      L[n0 + q] += sc[2 * q] * g * fd; R[n0 + q] += sc[2 * q + 1] * g * fd;
    }
    console.log(`audio: ${name} at ${at}s, gain ${g.toFixed(2)}`);
  };
  clip('scream.mp3', 0.08, 2.3, B.scream, 0.7, 0.3, 3.0);
  clip('gasp.mp3', 0.23, 0.42, B.shoeOff + 0.08, 0.6, B.shoeOff, B.shoeOff + 2);
  clip('nooo.mp3', 0.13, 1.6, B.aerialSlip - 0.1, 0.5, B.aerialSlip - 0.5, B.aerialSlip + 1.5);
  clip('omg.mp3', 0.0, 0.9, B.jet + 0.55, 0.45, B.jet, B.jet + 2);

  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(LEAD * SR), xf = Math.round(0.4 * SR);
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
