// Procedural soundtrack for "What if Earth had other planets' rain?", synced to src/timeline.js (STOPS, B, T_END).
//   node audio.mjs  -> out/soundtrack.wav
// Each world has its own rain: Venus a hissing downpour that fizzes and sizzles (a busy street that turns to screams and
// running feet); Titan near-silence, slow heavy plops, frost crackling, a deep whump and roar when the fog lights; Neptune
// hard pings and clinks, glass bursting at the volley, a sharp crack over your head; the iron world a sizzling roar of
// fire with pops; the glass storm a howling wind that climbs, tinkling glass, the bus crashing over, a scream of metal as
// the roof goes, a roar up to the white. A whoosh at every wipe. The owner's clips (sfx/, one voice at a time): the scream
// on frame 0, a gasp at the caught drop, "oh my god" at the roof crack, "nooo" as the storm comes.
// Every onset is soft (4 ms+). The loop: the last 0.4 s fades over into the lead-in of frame 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, STOPS, LAND, B, WIPE } from './src/timeline.js';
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
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.4)), i: 0, lp: 0 }));
    this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 }));
  }
  run(x, fb = 0.84, damp = 0.3) {
    let y = 0;
    for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; }
    y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; }
    return y;
  }
}
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

// how much of world i is heard at v (a short crossfade at each wipe)
const W = STOPS.map((s, i) => (v) => {
  const a = i === 0 ? -1e9 : s.land, b = i + 1 < STOPS.length ? STOPS[i + 1].land : 1e9;
  return smooth(a, a + WIPE * 0.8, v) * (1 - smooth(b, b + WIPE * 0.8, v));
});

// ---- events (video seconds) ----
const R0 = rng(4242);
const many = (t0, t1, rate, f) => { const out = []; for (let t = t0; t < t1; t += -Math.log(1 - R0() * 0.999) / rate(t)) out.push(f(t)); return out; };
// Venus: fizz crackles; running footsteps after the run
const FIZZ = many(-0.6, LAND.titan, () => 26, (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8, f: 2500 + 5000 * R0() }));
const STEPS = many(B.venusRun - 0.2, B.venusRun + 3.6, () => 9, (t) => ({ t, k: 0.4 + 0.6 * R0(), pan: R0() * 1.2 - 0.6 }));
// Titan: heavy slow plops, frost crackles
const PLOP = many(LAND.titan, LAND.neptune, () => 7, (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8, f: 140 + 160 * R0() }));
const FROST = many(LAND.titan + 0.4, LAND.neptune, () => 5, (t) => ({ t, k: 0.4 + 0.6 * R0(), pan: R0() * 1.4 - 0.7 }));
// Neptune: pings (denser after the volley)
const PING = many(LAND.neptune, LAND.iron, (t) => (t < B.nepVolley ? 16 : 40), (t) => ({ t, k: 0.25 + 0.75 * R0(), pan: R0() * 1.8 - 0.9, f: 1800 + 4200 * R0() }));
const SHATTER = Array.from({ length: 7 }, (_, i) => ({ t: B.nepVolley + 0.05 + i * 0.09 + R0() * 0.06, k: 0.5 + 0.5 * R0(), pan: R0() * 1.4 - 0.7 }));
// iron: fire pops, splashes
const POP = many(LAND.iron, LAND.glass, () => 14, (t) => ({ t, k: 0.3 + 0.7 * R0(), pan: R0() * 1.6 - 0.8 }));
// glass: tinkles
const TINK = many(LAND.glass, T_END, (t) => 20 + 40 * smooth(LAND.glass, T_END, t), (t) => ({ t, k: 0.2 + 0.8 * R0(), pan: R0() * 1.8 - 0.9, f: 3000 + 6000 * R0() }));
const WIPES = STOPS.slice(1).map((s) => s.land);

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const Rn = rng(1958);
  const white = () => Rn() * 2 - 1;
  const F = {}; const f = (k) => (F[k] || (F[k] = new SVF()));
  const P = {}; const p = (k, fc) => (P[k] || (P[k] = new OnePole(fc)));
  const revL = new Reverb(11), revR = new Reverb(12);
  const ph = new Float64Array(16);
  // pointers into the sorted event lists
  const ev = (list, v, span) => { const out = []; for (const e of list) if (v >= e.t && v < e.t + span) out.push(e); return out; };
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
    const w0 = W[0](v), w1 = W[1](v), w2 = W[2](v), w3 = W[3](v), w4 = W[4](v);
    const nz = white(), nz2 = white();
    // a city under everything (traffic rumble), quieter in the later worlds
    const city = p('city', 120).run(nz) * 2.2 * (0.6 * w0 + 0.35 * w1 + 0.5 * w2 + 0.3 * w3 + 0.2 * w4);
    l += city; r += city;
    // ---- VENUS: a hissing downpour, fizz, screams of the crowd ----
    if (w0 > 0) {
      const hiss = f('vh').run(nz, 4200, 0.7).bp * 0.32 + f('vh2').run(nz2, 1500, 0.9).bp * 0.12;
      const hissR = f('vhR').run(nz2, 4300, 0.7).bp * 0.32 + f('vh2R').run(nz, 1450, 0.9).bp * 0.12;
      l += hiss * w0; r += hissR * w0;
      let eL = 0, eR = 0;
      for (const e of active('fizz', FIZZ, v, 0.08)) { const a = env(v - e.t, 0.004, 0.025) * e.k * 0.35 * w0; eL += a * (1 - e.pan) * 0.6; eR += a * (1 + e.pan) * 0.6; }
      const fzn = f('fz').run(white(), 5000, 0.4).hp;
      l += fzn * eL; r += fzn * eR;
      eL = 0; eR = 0; let tone = 0;
      for (const e of active('steps', STEPS, v, 0.12)) { const a = env(v - e.t, 0.004, 0.03) * e.k * 0.5 * w0; eL += a * (1 - e.pan * 0.5); eR += a * (1 + e.pan * 0.5); tone += Math.sin(TAU * 90 * (v - e.t)) * a * 0.3; }
      const stn = f('st').run(white(), 600, 1.2).bp;
      l += stn * eL + tone; r += stn * eR + tone;
      // the crowd: a murmur that turns to shouting as they run
      const crowdK = (0.25 + 0.75 * smooth(B.venusRun - 0.5, B.venusRun + 0.5, v)) * (1 - smooth(B.venusRun + 2.5, B.venusRun + 4.5, v) * 0.85);
      const cr = f('crowd').run(nz, 700 + 500 * Math.sin(v * 3.1) + 300 * Math.sin(v * 7.3), 2.5).bp * 0.35 * crowdK * w0;
      l += cr; r += cr * 0.9;
      // the roof pitting: a close sizzle overhead
      const pz = smooth(B.venusPits - 0.4, B.venusPits + 0.3, v) * w0;
      if (pz > 0) { const s = f('pz').run(white(), 6500, 0.5).hp * 0.18 * pz * (0.6 + 0.4 * Math.sin(v * 37)); l += s; r += s; wet += s * 0.2; }
    }
    // ---- TITAN: quiet, heavy slow plops, frost crackles, the flash fire ----
    if (w1 > 0) {
      const air = f('tw').run(nz, 260 + 60 * Math.sin(v * 0.7), 3).bp * 0.12 * w1;
      l += air; r += air;
      for (const e of active('plop', PLOP, v, 0.25)) {
        const dt = v - e.t, a = env(dt, 0.005, 0.07) * e.k * 0.55 * w1;
        const s = Math.sin(TAU * e.f * dt * (1 + 2 * Math.exp(-dt * 40))) * a;
        l += s * (1 - e.pan * 0.6); r += s * (1 + e.pan * 0.6); wet += s * 0.25;
      }
      let fL = 0, fR = 0;
      for (const e of active('frost', FROST, v, 0.35)) { const dt = v - e.t, a = env(dt, 0.004, 0.12) * e.k * 0.16 * w1 * (Math.sin(dt * 900) > 0.6 ? 1 : 0.2); fL += a * (1 - e.pan); fR += a * (1 + e.pan); }
      const frn = f('fr').run(white(), 7000, 0.6).hp;
      l += frn * fL; r += frn * fR;
      // the windscreen cracking
      const dc = v - (B.titanCatch + 0.25);
      if (dc > 0 && dc < 0.8) { const s = f('wc').run(white(), 3500, 0.3).bp * env(dc, 0.003, 0.15) * 0.5 * w1; l += s * 1.2; r += s * 0.8; }
      // the flash fire: a deep whump, then a roar that runs at you and dies
      const df = v - B.titanFire;
      if (df > -0.02 && df < 4) {
        const wh = env(df + 0.02, 0.01, 0.35);
        ph[0] += (55 + 40 * Math.exp(-df * 6)) / SR;
        const boom = Math.sin(TAU * ph[0]) * wh * 0.7 + p('wsub', 90).run(white()) * 5 * wh;
        const roar = f('roar').run(white(), 500 + 900 * Math.exp(-df), 0.8).bp * 0.9 * smooth(-0.02, 0.2, df) * Math.exp(-Math.max(0, df - 0.3) / 0.9);
        l += (boom + roar) * w1; r += (boom + roar * 0.95) * w1; wet += roar * 0.2 * w1;
      }
    }
    // ---- NEPTUNE: hard pings, glass bursting, the crack overhead ----
    if (w2 > 0) {
      const hail = f('nh').run(nz, 2600, 0.6).bp * 0.12 * (1 + smooth(B.nepVolley - 0.1, B.nepVolley + 0.3, v)) * w2;
      l += hail; r += hail;
      const ptn = f('pt').run(white(), 4000, 0.5).hp;
      for (const e of active('ping', PING, v, 0.3)) {
        const dt = v - e.t, a = env(dt, 0.002, 0.06) * e.k * 0.22 * w2;
        const s = (Math.sin(TAU * e.f * dt) * 0.7 + Math.sin(TAU * e.f * 2.76 * dt) * 0.3) * a + ptn * env(dt, 0.001, 0.008) * e.k * 0.4 * w2;
        l += s * (1 - e.pan * 0.7); r += s * (1 + e.pan * 0.7); wet += s * 0.15;
      }
      let sL = 0, sR = 0;
      for (const e of SHATTER) { const dt = v - e.t; if (dt < 0 || dt > 1.2) continue; const a = env(dt, 0.003, 0.25) * e.k * 0.5 * w2; sL += a * (1 - e.pan); sR += a * (1 + e.pan); }
      const shn = f('sh').run(white(), 4800, 0.4).bp;
      l += shn * sL; r += shn * sR; wet += shn * (sL + sR) * 0.15;
      const dk = v - B.nepCrack;
      if (dk > -0.01 && dk < 2) {
        const a = env(dk + 0.01, 0.002, 0.18);
        ph[1] += (70 + 30 * Math.exp(-dk * 10)) / SR;
        const s = f('ck').run(white(), 2500, 0.3).bp * a * 1.3 + Math.sin(TAU * ph[1]) * a * 0.6 + f('ck2').run(white(), 7000, 0.4).hp * env(dk, 0.01, 0.6) * 0.25;
        l += s * w2; r += s * w2; wet += s * 0.3 * w2;
      }
    }
    // ---- IRON: a sizzling roar of fire, pops, the roof burning through ----
    if (w3 > 0) {
      const t3 = v - LAND.iron;
      const roarK = 0.5 + 0.5 * smooth(0, 4, t3);
      const sz = f('is').run(nz, 5200, 0.6).bp * 0.22 + f('is2').run(nz2, 300 + 80 * Math.sin(v * 2.3), 1.2).bp * 0.5 * roarK;
      const szR = f('isR').run(nz2, 5300, 0.6).bp * 0.22 + f('is2R').run(nz, 320 + 70 * Math.sin(v * 2.1), 1.2).bp * 0.5 * roarK;
      l += sz * w3; r += szR * w3; wet += sz * 0.1 * w3;
      let pL = 0, pR = 0;
      for (const e of active('pop', POP, v, 0.06)) { const a = env(v - e.t, 0.002, 0.012) * e.k * 0.9 * w3; pL += a * (1 - e.pan); pR += a * (1 + e.pan); }
      const ppn = f('pp').run(white(), 1800, 0.5).bp;
      l += ppn * pL; r += ppn * pR;
      // the bus's windows blowing out (a crack and a spray of glass), the cart's gas bottle going up (a boom)
      for (const [tb, k0, f0] of [[B.ironBus, 0.8, 70], [B.ironGas, 1.3, 48]]) {
        const d = v - tb;
        if (d > -0.01 && d < 2.5) {
          const e = env(d + 0.01, 0.004, 0.45);
          ph[6 + (f0 === 70 ? 0 : 1)] += (f0 + 30 * Math.exp(-d * 5)) / SR;
          const bm = Math.sin(TAU * ph[6 + (f0 === 70 ? 0 : 1)]) * e * 0.6 * k0 + f(f0 === 70 ? 'bwb' : 'gsb').run(white(), f0 === 70 ? 3500 : 600, 0.5).bp * env(d, 0.003, f0 === 70 ? 0.3 : 0.6) * 0.8 * k0;
          l += bm * w3; r += bm * w3; wet += bm * 0.3 * w3;
        }
      }
      const dt = v - B.ironTaxi;
      if (dt > 0 && dt < 3) { const s = f('tx').run(white(), 400, 0.9).bp * env(dt, 0.15, 1.2) * 0.7 * w3; l += s * 0.8; r += s * 1.2; }
      const dr = v - B.ironRoof;
      if (dr > -0.3 && dr < 3) {
        const s = f('rf').run(white(), 6000, 0.4).hp * smooth(-0.3, 0.1, dr) * Math.exp(-Math.max(0, dr - 0.5) / 1.2) * 0.35;
        // the post gives: a metal groan and a clang as the roof drops
        ph[2] += (90 + 25 * Math.sin(dr * 3)) / SR;
        const gr = Math.sin(TAU * ph[2]) * Math.sin(TAU * ph[2] * 1.51) * smooth(0.7, 1.0, dr) * Math.exp(-Math.max(0, dr - 1.1) / 0.5) * 0.35;
        const cl = f('cl').run(white(), 900, 0.15).bp * env(dr - 1.12, 0.003, 0.3) * 0.8;
        l += (s + gr + cl) * w3; r += (s + gr + cl) * w3; wet += (gr + cl) * 0.3 * w3;
      }
    }
    // ---- GLASS: a howling wind that climbs, tinkles, the bus going over, the roof screaming off, the roar to white ----
    if (w4 > 0) {
      const t4 = v - LAND.glass;
      const k = 0.35 + 0.65 * smooth(0, 9.5, t4);
      const howl = f('gw').run(nz, 380 + 500 * k + 120 * Math.sin(v * 1.7) + 80 * Math.sin(v * 4.3), 0.35).bp * 0.32 * k
        + f('gw2').run(nz2, 900 + 300 * Math.sin(v * 2.9), 1.2).bp * 0.25 * k + p('gwl', 200).run(nz) * 3.5 * k * k;
      const howlR = f('gwR').run(nz2, 420 + 520 * k + 110 * Math.sin(v * 1.5), 0.35).bp * 0.32 * k + f('gw2R').run(nz, 950 + 280 * Math.sin(v * 3.3), 1.2).bp * 0.25 * k + p('gwlR', 200).run(nz2) * 3.5 * k * k;
      l += howl * w4; r += howlR * w4;
      for (const e of active('tink', TINK, v, 0.25)) {
        const dt = v - e.t, a = env(dt, 0.002, 0.05) * e.k * 0.12 * w4;
        const s = Math.sin(TAU * e.f * dt) * a;
        l += s * (1 - e.pan); r += s * (1 + e.pan); wet += s * 0.3;
      }
      const db = v - (B.glassBus + 0.55);
      if (db > -0.01 && db < 2.5) {
        const a = env(db + 0.01, 0.006, 0.5);
        ph[3] += (45 + 25 * Math.exp(-db * 4)) / SR;
        const s = Math.sin(TAU * ph[3]) * a * 0.7 + f('bc').run(white(), 700, 0.6).bp * a * 0.9 + f('bs').run(white(), 2600, 0.3).bp * env(db, 0.05, 0.8) * 0.3;
        l += s * 0.8 * w4; r += s * 1.2 * w4; wet += s * 0.3 * w4;
      }
      const dw = v - B.glassCarry;
      if (dw > -0.3 && dw < 1.5) { const s = f('wo').run(white(), 300 + 1500 * smooth(-0.3, 0.8, dw), 0.7).bp * Math.sin(Math.PI * clamp((dw + 0.3) / 1.8)) * 0.6; l += s * w4; r += s * w4; }
      const dr = v - B.glassRoof;
      if (dr > -0.2 && dr < 1.6) {
        ph[4] += (520 + 380 * smooth(0, 0.8, dr)) / SR;
        const s = (Math.sin(TAU * ph[4]) * 0.5 + Math.sin(TAU * ph[4] * 1.37) * 0.3) * f('scr').run(white(), 1200, 2).bp * 3 * smooth(-0.2, 0.05, dr) * Math.exp(-Math.max(0, dr - 0.4) / 0.4) * 0.6;
        l += s * w4; r += s * w4; wet += s * 0.3 * w4;
      }
      // the roar up to the white, a hit at full white
      const rr = smooth(T_END - 3, T_END - 0.1, v) * (1 - smooth(T_END + 0.2, T_END + 0.6, v));
      const roar = (f('gr').run(white(), 200 + 300 * rr, 0.7).bp * 1.1 + p('grl', 80).run(white()) * 6) * rr;
      l += roar; r += roar;
      const de = v - T_END;
      if (de > -0.02 && de < 1.5) { const e = env(de + 0.02, 0.006, 0.6); ph[5] += (38 + 20 * Math.exp(-de * 2)) / SR; const bv = Math.sin(TAU * ph[5]) * e * 0.5 + p('esub', 70).run(white()) * 5 * e; l += bv; r += bv; wet += bv * 0.2; }
    }
    // a whoosh at every wipe
    for (const tw of WIPES) {
      const d = v - (tw - 0.12);
      if (d > 0 && d < 0.6) {
        const e = Math.sin(Math.PI * clamp(d / 0.5)) ** 2;
        const s = f('wp' + tw).run(white(), 400 + 3500 * clamp(d / 0.5), 0.8).bp * e * 0.55;
        l += s * (0.6 + d); r += s * (1.4 - d);
      }
    }
    const rl = revL.run(wet * 0.5), rr2 = revR.run(wet * 0.5);
    L[n] = l + rl * 0.8; R[n] = r + rr2 * 0.8;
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
      const fd = Math.min(1, q / (0.01 * SR), (cl - q) / (0.25 * SR));
      L[n0 + q] += sc[2 * q] * g * fd; R[n0 + q] += sc[2 * q + 1] * g * fd;
    }
    console.log(`audio: ${name} at ${at}s, gain ${g.toFixed(2)}`);
  };
  clip('scream.mp3', 0.08, 2.4, B.scream, 0.6, 0.3, 3.0);
  clip('gasp.mp3', 0.23, 0.42, B.titanCatch + 0.12, 0.7, B.titanCatch, B.titanCatch + 2);
  clip('omg.mp3', 0.0, 0.9, B.nepCrack + 0.35, 0.6, B.nepCrack, B.nepCrack + 2);
  clip('nooo.mp3', 0.13, 2.4, B.glassCarry - 0.6, 0.5, B.glassCarry - 0.8, B.glassCarry + 1.5);

  // the video's track: [0, VIDEO_DURATION) as made; the last 0.4 s fades over into the lead-in of frame 0 (the loop)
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
