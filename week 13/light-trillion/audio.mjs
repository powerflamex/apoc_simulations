// Procedural soundtrack for "What if you were 1 trillion times lighter?", synced to src/timeline.js (B) and src/wind.js.
//   node audio.mjs  -> out/soundtrack.wav
// The street: a busy market (murmur, voices), and the wind in gusts and lulls: each gust is heard coming (a rush building
// as its front rolls down the street), roars round you while it lasts (canopies and flags slapping), and drops away in the
// lull. The scream on frame 0. Floating up: still air, the crowd below, a puff; the roof gust comes over the tiles (a tile
// clatters, the weathervane squeaks), the aerial creaks and twangs. The climb: a rush up through the cloud. Up high: wind;
// the airliner's roar growing as it comes at you, its blast as the engine passes (deep, slowed with the picture), the
// swirl; a soft pop and flutter as the balloon bursts; a slow music pad that swells from the edge of space (black-hole
// style); the Space Station's deep, slowed rush as it comes at you, a soft thump as the astronaut catches
// you, a whoosh as he lets go; a deep swell as the Sun comes up and its light pushes you; the Moon's sweep, a rising tone to the white. The owner's clips (sfx/, one voice at a time): the scream, a gasp when your sneaker comes off,
// "nooo" as the aerial slips, "oh my god" as the jet comes at you. The loop: the last 0.4 s fades into the lead-in of frame 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, B, SCENE_SWITCH } from './src/timeline.js';
import { gust, roofGust } from './src/wind.js';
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
// where you are along the street (for the gust you are in) and the gust there
const ZK = [[-1, 2.4], [0, 1.4], [1.3, -0.85], [2.0, -1.05], [2.45, -1.5], [4.05, -5.0], [4.95, -4.9], [5.65, -6.2], [7, -6.0], [20, -6.0]];
function youZ(v) { for (let i = 0; i < ZK.length - 1; i++) if (v <= ZK[i + 1][0]) return ZK[i][1] + (ZK[i + 1][1] - ZK[i][1]) * clamp((v - ZK[i][0]) / (ZK[i + 1][0] - ZK[i][0])); return -6; }
function gustNear(v) { return v < 7 ? gust(youZ(v), v) : 0; }
// scuffs and bumps as you tumble along the cobbles (0 .. 1.5)
const SCUFF = many(-0.2, 1.5, () => 7, (t) => ({ t, k: 0.4 + 0.6 * R0(), pan: R0() * 0.8 - 0.4 }));
// canopy and flag flaps in the gusts
const FLAPS = many(-1.2, 6.4, (t) => 3 + 14 * gustNear(t), (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8, f: 300 + 500 * R0() }));
const FLAPS2 = many(16.8, 19.0, () => 10, (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8, f: 300 + 500 * R0() }));
// market voices: little formant blips in the murmur
const VOICE = many(-1.2, 19.5, (t) => (t > 6 && t < 16 ? 9 : 6), (t) => ({ t, k: 0.4 + 0.6 * R0(), pan: R0() * 1.6 - 0.8, f: 180 + 200 * R0(), d: 0.15 + 0.3 * R0() }));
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
    const street = 1 - smooth(20.4, 21.6, v);
    // ---- the market: a murmur of voices, a busy bed ----
    if (street > 0) {
      const near = 1 - 0.45 * smooth(9, 15, v) - 0.4 * smooth(18.5, 20.5, v);        // it drops away below you as you rise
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
      // the wind: the gust you are in (roaring), plus the next one heard coming up the street (a rush 1 s ahead)
      const gw = gustNear(v), ahead = v < 7 ? gust(youZ(v) + 9, v) : 0;
      const puff = gust(-5.5, v) * (v > 10 && v < 13 ? 1 : 0);
      const roof = roofGust(v, -7.05, B) * (1 - smooth(18.6, 19.6, v));
      const w = Math.max(gw, puff) + 0.16 + 0.35 * ahead * (1 - gw) + 0.9 * roof;
      const wd = f('wd').run(nz, 240 + 520 * Math.min(w, 1.4), 0.45).bp * 0.5 * w + p('wl', 150).run(nz2) * 2.0 * w;
      const wdR = f('wdR').run(nz2, 260 + 500 * Math.min(w, 1.4), 0.45).bp * 0.5 * w + p('wlR', 150).run(nz) * 2.0 * w;
      l += wd; r += wdR;
      // canopies and flags slapping (soft thumps, no clicks)
      for (const e of active('flap', v < 10 ? FLAPS : FLAPS2, v, 0.14)) {
        const a = env(v - e.t, 0.008, 0.035) * e.k * 0.26 * street;
        const s2 = f('fl').run(white(), e.f, 1.6).bp * a;
        l += s2 * (1 - e.pan); r += s2 * (1 + e.pan);
      }
      // you scuffing along the cobbles
      for (const e of active('scuff', SCUFF, v, 0.2)) {
        const a = env(v - e.t, 0.006, 0.06) * e.k * 0.45;
        const s2 = f('sc').run(white(), 900, 0.9).bp * a + Math.sin(TAU * 80 * (v - e.t)) * a * 0.3;
        l += s2 * (1 - e.pan); r += s2 * (1 + e.pan);
      }
      // the roof tile: it lifts and clatters over the ridge; the weathervane squeaks as it whips round
      const tt = v - (B.roofWind - (-4.4 + 7.05) / 7.5);
      if (tt > 0 && tt < 1.8) { for (const d of [0.0, 0.35, 1.45]) { const a = env(tt - d, 0.006, 0.05) * 0.35; if (a > 0) { const s2 = f('tile' + d).run(white(), 1300, 1.2).bp * a; l += s2 * 0.8; r += s2 * 1.2; } } }
      const vt = v - (B.roofWind - (-3.0 + 7.05) / 7.5);
      if (vt > 0 && vt < 2) { ph[3] += (700 + 250 * Math.sin(vt * 21)) / SR; const s2 = Math.sin(TAU * ph[3]) * 0.04 * Math.sin(Math.PI * clamp(vt / 2)); l += s2 * 1.2; r += s2 * 0.8; }
      // the aerial: a metal creak as it bends, a twang as your hands slip off
      const cr = bump(v, B.roofWind - 0.1, B.roofWind + 0.2, B.aerialSlip - 0.05, B.aerialSlip + 0.1);
      if (cr > 0) { ph[1] += (160 + 60 * Math.sin(v * 7)) / SR; const s2 = f('cr').run(Math.sin(TAU * ph[1]) * (0.5 + 0.5 * Math.sin(v * 31)) + white() * 0.2, 900, 4).bp * cr * 0.9; l += s2; r += s2; wet += s2 * 0.2; }
      const tw = v - B.aerialSlip;
      if (tw > 0 && tw < 1.2) { ph[2] += 220 / SR; const s2 = (Math.sin(TAU * ph[2]) + 0.5 * Math.sin(TAU * ph[2] * 2.76)) * env(tw, 0.004, 0.35) * 0.22; l += s2; r += s2; wet += s2 * 0.3; }
    }
    // ---- the time-lapse rush up through the cloud ----
    const rush = bump(v, B.lapse - 0.2, B.lapse + 0.8, 22.3, 23.0);
    if (rush > 0) {
      const k = smooth(B.lapse, 21.6, v) * (1 - 0.5 * smooth(21.9, 22.6, v));
      const s = f('ru').run(nz, 300 + 1500 * k, 0.7).bp * 0.6 * rush + p('rul', 120).run(nz2) * 2.5 * rush;
      const sR = f('ruR').run(nz2, 320 + 1450 * k, 0.7).bp * 0.6 * rush + p('rulR', 120).run(nz) * 2.5 * rush;
      l += s; r += sR;
      // the cloud: a soft roar inside
      const cl = bump(v, B.cloudIn - 0.1, 21.7, 21.85, 22.2);
      const sc = f('cl').run(white(), 600, 0.5).bp * cl * 0.9; l += sc; r += sc;
    }
    // ---- up high: wind round you, howling in the jet stream, thinning out with height ----
    const highW = smooth(21.7, 22.3, v) * (1 - smooth(29.0, 31.0, v)) * (0.35 + 0.65 * bump(v, 24.0, 24.2, 25.0, 25.8));
    if (highW > 0) {
      const how = f('hw').run(nz, 500 + 400 * Math.sin(v * 1.3) + 300 * bump(v, 24.0, 24.2, 25.0, 25.8), 0.25).bp * 0.4 * highW + p('hwl', 200).run(nz2) * 2 * highW;
      const howR = f('hwR').run(nz2, 520 + 380 * Math.sin(v * 1.1), 0.25).bp * 0.4 * highW + p('hwlR', 200).run(nz) * 2 * highW;
      l += how; r += howR;
    }
    // ---- the airliner: its roar grows as it comes straight at you, peaks as the engine passes (pitched down while the
    // picture is slowed), then the blast (a deep thump and a tearing rush) and the swirl after it ----
    const jt = v - B.jetBlast;
    if (jt > -1.9 && jt < 2.2) {
      const slow = smooth(-0.45, -0.15, jt) * (1 - smooth(0.55, 0.75, jt));
      const come = jt < 0 ? Math.pow(clamp((jt + 1.9) / 1.9), 2.2) : Math.exp(-jt / 0.5);
      const dop = (1 + 0.18 * (jt < 0 ? 1 : 0) - 0.18 * (jt > 0 ? 1 : 0)) * (1 - 0.45 * slow);
      ph[4] += (310 * dop) / SR; ph[5] += (1850 * dop) / SR;
      const whine = (Math.sin(TAU * ph[4]) * 0.25 + Math.sin(TAU * ph[5]) * 0.08) * come;
      const roar = (f('jr').run(nz, 200 * dop, 0.6).bp * 1.2 + p('jrl', 90).run(nz2) * 4) * come;
      const pan = clamp(-jt * 0.8, -0.9, 0.9);
      const s2 = (whine + roar) * 0.9;
      l += s2 * (1 - 0.5 * pan); r += s2 * (1 + 0.5 * pan); wet += s2 * 0.12;
    }
    if (jt > -0.02 && jt < 2.0) {
      const a = env(jt + 0.02, 0.01, 0.45);
      ph[6] += (42 + 30 * Math.exp(-jt * 3)) / SR;
      const s2 = Math.sin(TAU * ph[6]) * a * 0.7 + f('wk').run(white(), 300 + 900 * Math.sin(jt * 7) ** 2, 0.5).bp * env(jt + 0.02, 0.02, 0.9) * 0.9;
      l += s2 * (1 + 0.4 * Math.sin(jt * 10)); r += s2 * (1 - 0.4 * Math.sin(jt * 10)); wet += s2 * 0.2;
    }
    // ---- the balloon bursts: a soft deep pop, then shreds fluttering ----
    const bt = v - B.burst;
    if (bt > -0.01 && bt < 1.8) {
      const a = env(bt + 0.01, 0.006, 0.09);
      ph[7] += (95 + 60 * Math.exp(-bt * 20)) / SR;
      const s2 = Math.sin(TAU * ph[7]) * a * 0.8 + f('pop').run(white(), 700, 0.8).bp * a * 0.6 + f('flut').run(white(), 2400 + 600 * Math.sin(bt * 30), 1.5).bp * 0.08 * Math.sin(Math.PI * clamp(bt / 1.8));
      l += s2; r += s2; wet += s2 * 0.4;
    }
    // ---- the Space Station: a deep rush growing as it comes at you (slowed with the picture), a soft thump as the
    // astronaut takes your wrist, a low hum while he holds you, a whoosh as he lets go ----
    const st = v - B.catch;
    if (st > -1.8 && st < 2.2) {
      const come = st < 0 ? Math.pow(clamp((st + 1.8) / 1.8), 2.4) : Math.exp(-st / 0.7);
      const s2 = (f('isr').run(nz, 160 + 120 * come, 0.5).bp * 1.1 + p('isl', 60).run(nz2) * 4.5) * come * 0.8;
      const pan = clamp(-st * 0.6, -0.7, 0.7);
      l += s2 * (1 - 0.5 * pan); r += s2 * (1 + 0.5 * pan); wet += s2 * 0.2;
      if (st > -0.02) { const a = env(st + 0.02, 0.01, 0.35); ph[8] += (58 + 30 * Math.exp(-st * 6)) / SR; const b2 = Math.sin(TAU * ph[8]) * a * 0.9 + f('ith').run(white(), 380, 0.7).bp * a * 0.5; l += b2; r += b2; wet += b2 * 0.3; }
    }
    const lt = v - B.release;
    if (lt > -0.1 && lt < 1.4) { const a = Math.exp(-Math.pow((lt - 0.35) / 0.3, 2)); const s2 = f('rel').run(white(), 300 + 2400 * smooth(-0.1, 0.9, lt), 0.7).bp * a * 0.8; l += s2 * (1 + lt * 0.5); r += s2 * (1 - lt * 0.5); wet += s2 * 0.3; }
    // ---- the music: a slow pad from the time-lapse, swelling from the edge of space ----
    const mus = smooth(19.0, 22.0, v) * (0.35 + 0.65 * smooth(28.5, 31.5, v)) * (1 + 0.5 * smooth(35.5, 41.0, v)) * (1 - smooth(T_END + 0.1, T_END + 0.5, v));
    if (mus > 0) {
      const ci = Math.floor(Math.max(0, v - 19.0) / 3.2) % CHORDS.length;
      const cf = (Math.max(0, v - 19.0) / 3.2) % 1;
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
      const bright = 500 + 1400 * smooth(29, 45, v);
      const pl = f('pad').run(pad, bright, 0.7).lp * 0.12 * mus, pr = f('padR').run(padR, bright, 0.7).lp * 0.12 * mus;
      // a high shimmer once you're in space
      ph[20] += (ch[2] * 4) / SR; ph[21] += (ch[1] * 8.01) / SR;
      const sh = (Math.sin(TAU * ph[20]) * 0.5 + Math.sin(TAU * ph[21]) * 0.3) * 0.05 * mus * smooth(29.5, 32, v) * (0.6 + 0.4 * Math.sin(v * 2.1));
      // a low drone under it
      ph[22] += (ch[0] / 2) / SR;
      const dr = Math.sin(TAU * ph[22]) * 0.18 * mus * smooth(30, 35, v);
      l += pl + sh + dr; r += pr + sh * 0.8 + dr; wet += (pl + pr) * 0.6 + sh * 1.5;
    }
    // a quiet hum of thin air up high (never silence)
    const hum = smooth(27.5, 30, v) * (1 - smooth(T_END + 0.1, T_END + 0.4, v));
    if (hum > 0) { const s = p('hum', 90).run(nz) * 1.2 * hum + f('hum2').run(nz2, 1600, 0.3).bp * 0.03 * hum; l += s; r += s; }
    // ---- sunlight's push: a deep swell; the Space Station's whoosh; the Moon's sweep; the rise to the white ----
    const pushK = smooth(B.sunrise - 0.2, B.sunrise + 1.2, v) * (1 - smooth(T_END + 0.1, T_END + 0.5, v));
    if (pushK > 0) {
      ph[23] += (36 + 10 * smooth(B.sunrise, T_END, v)) / SR;
      const s = Math.sin(TAU * ph[23]) * 0.22 * pushK + p('pr', 140).run(nz) * 1.0 * pushK * (0.5 + 0.5 * smooth(39.5, 47, v));
      l += s; r += s;
    }
    const mo = v - B.moon;
    if (mo > -0.9 && mo < 1.4) { const a = Math.exp(-Math.pow(mo / 0.45, 2)); ph[24] += (55 + 20 * Math.exp(-Math.max(mo, 0) * 2)) / SR; const s = (Math.sin(TAU * ph[24]) * 0.5 + f('mo').run(white(), 200 + 500 * smooth(-0.9, 0.9, mo), 0.5).bp * 1.0) * a * 0.8; l += s * (1 + mo * 0.5); r += s * (1 - mo * 0.5); wet += s * 0.3; }
    const rise = smooth(B.glare - 0.8, T_END - 0.05, v) * (1 - smooth(T_END + 0.05, T_END + 0.35, v));
    if (rise > 0) { ph[25] += (220 + 660 * rise * rise) / SR; const s = Math.sin(TAU * ph[25]) * 0.18 * rise + f('rs').run(white(), 900 + 2100 * rise, 0.9).bp * 0.3 * rise * rise; l += s; r += s; wet += s * 0.5; }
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
  clip('omg.mp3', 0.0, 0.9, B.jetSeen + 0.55, 0.45, B.jetSeen, B.jetSeen + 2);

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
