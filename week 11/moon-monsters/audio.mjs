// Procedural soundtrack, synced to the same timeline as the picture.
//   node audio.mjs            -> out/soundtrack.wav
// A cosmic topic, so music carries it (like the black hole's and the pickers'): a minor drone whose chord darkens with
// each thing, a trailer "braam" at every flare (deepest for the black hole), sub-bass. Under it the pier: the sea
// lapping at the legs, the crowd, and during each calm night a little fairground organ that stops dead at the flare.
// Each stop's own sound:
//   white dwarf: the owner's scream (sfx/scream.mp3) in the first second, the crowd yelling, a bright hiss of light,
//     fires whooshing up and roaring;
//   neutron star: a deep slam as everyone's weight triples (a gasp), a low groan of timber, the deck cracking (deep
//     splits, low-passed: no clacks), the sea rushing out;
//   magnetar: an electric hum swelling, a shimmer for the aurora, deep bangs as the lamps blow from the far end to
//     you, the power dying with a falling whine, then a roar as the sky glows white;
//   black hole: the deepest hit and a sub drop, the slam, the air roaring out to sea, the disc's roar growing, the sea
//     draining, the ground tearing loose ("nooo"), a riser into the white;
//   the Sun: a roar of fire growing, the sea boiling, the crowd screaming ("oh my god"), a final riser into the white.
// Every reset: a whoosh up into the white flash, and the night's lapping sea and voices come back.
// The loop: the whole track is made in one run that starts before frame 0; under the white at the end it fades over
// into the moments just before frame 0, so the last sample runs straight into the first.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_SWITCH, LOOP, STOPS, ST, T_END } from './src/timeline.js';
import * as S from './src/sched.js';
import { STALLS, LAMPS, CANOPIES, frameOf } from './src/layout.js';
import { rng, smooth, clamp } from './src/util.js';

const SR = 48000;
const TAU = Math.PI * 2;
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sfx');
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) {
    const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 6) / SR);
    this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h;
    return { lp: this.l, bp: this.b, hp: h };
  }
}
class OnePole { constructor(fc) { this.y = 0; this.set(fc); } set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); } run(x) { return (this.y += this.a * (x - this.y)); } }
class Reverb {
  constructor(seed) {
    const r = rng(seed);
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.7)), i: 0, lp: 0 }));
    this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 }));
  }
  run(x, fb = 0.86, damp = 0.4) {
    let y = 0;
    for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; }
    y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; }
    return y;
  }
}
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));
const env = (t, a, d) => (t < 0 ? 0 : t < a ? t / a : Math.exp(-(t - a) / d));
// a deep hit: a falling sine (no noise burst)
const thump = (t, f0, f1, k, d) => (t > 0 && t < d * 8 ? Math.sin(TAU * (f0 * t + (f1 / k) * (1 - Math.exp(-k * t)))) * Math.min(1, t / 0.008) * Math.exp(-t / d) : 0);

// per stop: the drone's chord (Hz) and level, the braam's strength
const MUSIC = {
  night: { ch: [110, 164.81, 220, 261.63], dg: 0.02 },
  wd: { ch: [82.41, 123.47, 164.81, 196], dg: 0.07, braam: 1.25 },
  ns: { ch: [73.42, 110, 146.83, 174.61], dg: 0.075, braam: 1.2 },
  mag: { ch: [77.78, 116.54, 155.56, 185], dg: 0.075, braam: 1.15 },
  bh: { ch: [55, 82.41, 110, 130.81], dg: 0.1, braam: 1.6 },
  sun: { ch: [65.41, 98, 130.81, 155.56], dg: 0.09, braam: 1.4 },
};
// the fairground organ's tune (a slow waltz in A minor): [beat, midi note, beats long]
const TUNE = [[0, 69, 1], [1, 72, 1], [2, 76, 1], [3, 74, 2], [5, 72, 1], [6, 71, 1], [7, 72, 1], [8, 74, 1], [9, 76, 3], [12, 77, 1], [13, 76, 1], [14, 74, 1], [15, 72, 2], [17, 71, 1], [18, 69, 3], [21, 64, 3]];
const BEAT = 0.36;
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function makeSoundtrack(outFile) {
  const T0 = -LOOP - 2.5;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(77), R1 = rng(91), R2 = rng(123), R3 = rng(311);
  const evts = (t0, t1, rate, rr) => { const o = []; let t = t0; while (t < t1) { t += -Math.log(1 - rr() * 0.999) / rate; if (t < t1) o.push([t, rr(), rr()]); } return o; };
  const stopOf = (v) => { let i = 0; while (i + 1 < STOPS.length && v >= STOPS[i + 1].start) i++; return i; };
  // how much of stop k is in the mix (a quick crossfade inside each white flash)
  const gainOf = (k, v) => {
    const a = k === 0 ? -1e9 : STOPS[k].start, b = k < STOPS.length - 1 ? STOPS[k].end : 1e9;
    return smooth(a - 0.04, a + 0.06, v) * (1 - smooth(b - 0.04, b + 0.06, v));
  };
  // events
  const wd = ST.wd, ns = ST.ns, mag = ST.mag, bh = ST.bh, sun = ST.sun;
  const sf = (st) => frameOf(-3.4, st.z).f;
  // fires going up: the canopies beside you (big), then the stalls' awnings near you
  const awnIgn = [...S.WD_CAN.map((t) => wd.flare + t), ...STALLS.filter((st) => st.k < 7).map((st) => wd.flare + S.WD_FIRE + 0.035 * sf(st) + 0.5 * st.seed)];
  const sunIgn = [...[0, 1, 2].map((i) => sun.flare + S.SUN_FIRE - 0.4 + 0.45 * i), ...STALLS.filter((st) => st.k < 7).map((st) => sun.flare + S.SUN_FIRE + 0.025 * sf(st) + 0.5 * st.seed)];
  // things breaking: [time, size] -> a deep thump and a short low-passed crunch (no clacks)
  const crashes = [
    [ns.flare + S.NS_SNAP, 0.6], [ns.flare + S.NS_SNAP + 0.9, 0.5],
    ...CANOPIES.map((c, i) => [ns.flare + S.NS_SNAP + 0.25 + 0.5 * i + 0.3, 0.55]),
    ...STALLS.filter((st) => st.k < 6).map((st) => [ns.flare + S.NS_AWN + 0.02 * sf(st) + 0.4 * st.seed + 0.35, 0.35]),
    ...CANOPIES.map((c, i) => [mag.flare + S.MAG_DOWN + 0.9 + 0.4 * i + 0.3, 0.4]),
    [mag.flare + S.MAG_BOX, 1.6],
    [bh.flare + S.BH_CRUSH + 0.15, 0.9],
    ...STALLS.filter((st) => st.k < 10).map((st) => [bh.flare + S.BH_STALLS + 1.6 * Math.min(1, sf(st) / 120) + 0.3, 0.6]),
    ...LAMPS.filter((l, k) => k < 4).map((l) => [bh.flare + S.BH_LAMPS + 1.6 * Math.min(1, frameOf(l.x, l.z).f / 120) + 0.55, 0.45]),
    [bh.flare + S.BH_WHEEL + 1.3, 1.3], [bh.flare + S.BH_WHEEL + 1.75, 0.9],
  ];
  // the bulbs popping as the power dies, far end of the pier to you (soft low pops)
  const pops = []; for (let f = 180; f > 4; f -= 9) pops.push(mag.flare + S.magCut(f));
  const crackT = [0, 0.35, 0.8, 1.4, 2.1, 2.7].map((d) => ns.flare + S.NS_CRACK0 + d);
  const bangs = LAMPS.filter((l, k) => k < 9).map((l) => mag.flare + S.magCut(-l.z));
  const crackles = [...evts(wd.flare + S.WD_FIRE - 0.2, wd.end, 50, rng(7)), ...evts(sun.flare + S.SUN_FIRE - 0.2, T_END, 60, rng(8))];
  const zaps = evts(mag.flare + 0.3, mag.flare + S.MAG_CUT1 + 0.4, 18, rng(9));
  const tears = evts(bh.flare + S.BH_GROUND, bh.end, 6, rng(11));
  const bubbles = evts(sun.flare + S.SUN_BOIL, T_END, 30, rng(6));
  const FL = new Map();
  const flt = (name) => { let f = FL.get(name); if (!f) { f = new SVF(); FL.set(name, f); } return f; };
  const op = (name, fc) => { let f = FL.get(name); if (!f) { f = new OnePole(fc); FL.set(name, f); } return f; };
  const ph = new Float64Array(16), braamPh = [0, 0, 0, 0];
  const revL = new Reverb(1), revR = new Reverb(2);
  let orgPh = [0, 0, 0], humPh = 0, whinePh = 0;
  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    const w1 = R0() * 2 - 1, w2 = R1() * 2 - 1, w3 = R2() * 2 - 1, w4 = R3() * 2 - 1;
    const i = stopOf(v), st = STOPS[i], tt = v - st.flare;
    const fade = 1 - smooth(T_END - 0.05, T_SWITCH - 0.05, v);          // dies away under the last white
    // how "night" it is: from each reset until that stop's flare
    const nightK = 1 - smooth(st.flare - 0.05, st.flare + 0.15, v);
    // ---------- the pier: the sea lapping, the crowd ----------
    const lap = op('lap', 380).run(w1) * (0.55 + 0.45 * Math.sin(v * 1.3) * Math.sin(v * 0.41 + 1)) * 0.9;
    const vox = (flt('v1').run(w2, 700 + 260 * Math.sin(v * 3.1), 2.2).bp * 0.07 + flt('v2').run(w3, 1150 + 200 * Math.sin(v * 2.3), 2.5).bp * 0.045)
      * (0.5 + 0.5 * Math.abs(Math.sin(v * 5.3 + Math.sin(v * 1.7))));
    // the crowd's alarm: a stir at every flare, yelling through the white dwarf and the Sun
    const alarm = smooth(-0.1, 0.5, tt) * (st.key === 'wd' || st.key === 'sun' ? 1.6 : 0.9) * (st.key === 'bh' ? 1 - 0.7 * smooth(1, 3, tt) : 1);
    const crowd = vox * (0.9 + 2.0 * alarm) * fade;
    // ---------- the fairground organ (only in the calm night; stops dead at the flare) ----------
    let organ = 0;
    if (nightK > 0.001) {
      const beat = (v + 50) / BEAT, bar = beat % 24;
      for (const [b0, m, len] of TUNE) {
        const d = (bar - b0) * BEAT;
        if (d < 0 || d > len * BEAT + 0.3) continue;
        const f = midi(m);
        const e = Math.min(1, d / 0.02) * Math.exp(-Math.max(0, d - len * BEAT) / 0.08) * (0.75 + 0.25 * Math.exp(-d / 0.3));
        const pq = TAU * f * d + 0.02 * Math.sin(TAU * 5.5 * d);
        organ += (Math.sin(pq) * 0.6 + Math.sin(2 * pq) * 0.25 + Math.sin(3 * pq) * 0.12) * e;
      }
      const bassF = midi([45, 41, 43, 40][Math.floor(bar / 6) % 4]);
      const bd = ((bar % 3) * BEAT);
      organ += Math.sin(TAU * bassF * v) * Math.exp(-bd / 0.25) * 0.35;
      organ *= 0.05 * nightK;
    }
    // ---------- music: the drone and the braams ----------
    const mN = MUSIC.night, mS = MUSIC[st.key];
    const kk = smooth(st.flare - 0.1, st.flare + 0.4, v);
    const dg = (mN.dg + (mS.dg - mN.dg) * kk) * fade;
    let dl = 0, dr = 0;
    for (let k = 0; k < 4; k++) {
      const f = mN.ch[k] + (mS.ch[k] - mN.ch[k]) * kk;
      ph[k] += (f * 0.997) / SR; ph[k + 4] += (f * 1.003) / SR;
      dl += saw(ph[k]) * (k === 0 ? 0.9 : 0.6); dr += saw(ph[k + 4]) * (k === 0 ? 0.9 : 0.6);
    }
    const cut = 280 + 500 * kk + 900 * (st.key === 'bh' ? smooth(S.BH_GROUND, S.BH_YOU + 0.8, tt) : 0);
    dl = op('dL', 400).run(op('dL2', 400).run(dl)) ; dr = op('dR', 400).run(op('dR2', 400).run(dr));
    FL.get('dL').set(cut); FL.get('dL2').set(cut); FL.get('dR').set(cut * 1.07); FL.get('dR2').set(cut * 1.07);
    dl *= dg; dr *= dg;
    let braam = 0;
    for (const s2 of STOPS) {
      const d = v - s2.flare - (s2.key === 'wd' ? 0.25 : 0.05);
      if (d < -0.01 || d > 6) continue;
      const mm = MUSIC[s2.key];
      const e = env(d, 0.04, 1.5) * mm.braam;
      const hf = mm.ch[0] / 2;
      for (let j = 0; j < 4; j++) braamPh[j] += (hf * [1, 1.004, 2, 3.01][j]) / SR;
      braam += (saw(braamPh[0]) + saw(braamPh[1]) + 0.5 * saw(braamPh[2]) + 0.25 * saw(braamPh[3])) * e;
      braam += thump(d, 32, 40, 6, 0.6) * 0.9 * mm.braam;
    }
    braam = flt('braam').run(braam, 850, 0.6).lp * 0.2 * fade;
    // every reset: a whoosh rising into the white flash
    let whoosh = 0;
    for (let k = 1; k < STOPS.length; k++) {
      const d = v - STOPS[k].start;
      if (d < -0.5 || d > 0.4) continue;
      const up = smooth(-0.5, 0, d) * (1 - smooth(0, 0.35, d));
      whoosh += flt('wh' + k).run(w4, 300 + 1500 * smooth(-0.5, 0, d), 0.6).bp * up * 0.45;
    }
    if (v > T_END - 0.7 && v < T_SWITCH) { const d = v - T_END; whoosh += flt('whEnd').run(w4, 300 + 1400 * smooth(-0.7, 0, d), 0.55).bp * smooth(-0.7, 0, d) * (1 - smooth(0, 0.08, d)) * 0.45; }
    let l = lap * 0.7 * fade + crowd + organ + dl + braam + whoosh, r = lap * 0.7 * fade + crowd * 0.9 + organ * 0.95 + dr + braam + whoosh;
    let wet = (dl + dr) * 0.5 + braam * 0.8 + organ * 0.6;
    // ================= the white dwarf =================
    const gW = gainOf(0, v);
    if (gW > 0.001) {
      const t = v - wd.flare;
      // a bright hiss of light swelling with the day
      const hiss = (flt('wH1').run(w1, 3000, 1.4).bp * 0.1 + flt('wH2').run(w2, 2600, 1.2).bp * 0.08) * smooth(0, 2.2, t);
      const heat = flt('wHeat').run(w3, 230, 0.7).lp * 1.1 * smooth(0.5, 3, t);
      // fire: a crackle bed, a roar, a whoosh as each awning goes up
      let cr = 0;
      for (const [te, a] of crackles) { const d = v - te; if (te > wd.end) break; if (d >= 0 && d < 0.03) cr += w4 * env(d, 0.003, 0.006) * (0.1 + 0.3 * a); }
      const fireK = smooth(S.WD_CAN[0] - 0.2, S.WD_FIRE + 1.5, t) + 0.8 * smooth(S.WD_STALL, S.WD_STALL + 1.5, t);
      const fire = flt('wCr').run(cr, 1500, 0.8).lp * 0.8 * fireK + flt('wFire').run(w1, 260, 0.7).lp * 1.6 * fireK;
      let wh = 0;
      awnIgn.forEach((te, k) => { const d = v - te; if (d > -0.05 && d < 1.6) wh += flt('wIg' + k).run(w2, 280 + 900 * env(d, 0.15, 0.4), 0.6).lp * env(d, 0.12, 0.5) * 1.1; });
      const sag = thump(t - S.WD_SAG, 40, 30, 5, 0.4) * 0.5;
      l += gW * (hiss + heat + fire + wh + sag); r += gW * (hiss * 0.9 + heat + fire * 1.1 + wh * 0.9 + sag);
    }
    // ================= the neutron star, the magnetar: the slam =================
    for (const [k, s2, T] of [[1, ns, S.NS_DOWN], [2, mag, S.MAG_DOWN]]) {
      const g = gainOf(k, v);
      if (g < 0.001) continue;
      const t = v - s2.flare;
      const slam = thump(t - T, 36, 70, 9, 0.5) * 1.3 + flt('slam' + k).run(w1, 160, 0.7).lp * env(t - T, 0.01, 0.35) * 2.0;
      const groan = flt('groan' + k).run(w2, 85 + 20 * Math.sin(t * 2.3), 1.6).bp * 0.55 * smooth(T, T + 0.5, t);
      const rumble = op('rum' + k, 70).run(w3) * 2.2 * smooth(T, T + 0.8, t);
      l += g * (slam + groan + rumble); r += g * (slam + groan * 0.9 + rumble);
      if (k === 1) {
        // the deck splitting: deep cracks (a low thump and a short low-passed tear), the sea rushing out
        let cks = 0;
        crackT.forEach((te, j) => { const d = v - te; if (d > 0 && d < 1.0) cks += thump(d, 45, 60, 10, 0.18) * 0.7 + flt('ck' + j).run(w4, 600, 0.9).lp * env(d, 0.01, 0.12) * 1.4; });
        const sea = flt('nsSea').run(w1, 320 + 200 * smooth(2.7, 6, t), 0.4).bp * 0.6 * smooth(0.6, 3.0, t);
        l += g * (cks + sea); r += g * (cks * 0.9 + sea * 1.1);
      } else {
        // the magnetar: an electric hum swelling, crackling zaps, a shimmer for the aurora, bangs as the lamps blow,
        // the power dying with a falling whine, the sky's roar to white
        humPh += (60 + 0.3 * Math.sin(t * 3)) / SR;
        const hum = (Math.sin(TAU * humPh) + 0.5 * Math.sin(TAU * 3 * humPh) + 0.3 * Math.sin(TAU * 5 * humPh)) * 0.12 * smooth(0, 1.2, t) * (1 - smooth(S.MAG_CUT1, S.MAG_CUT1 + 0.4, t));
        let zp = 0;
        for (const [te, a] of zaps) { const d = v - te; if (d >= 0 && d < 0.05) zp += w2 * env(d, 0.004, 0.014) * (0.2 + 0.4 * a); }
        const zap = flt('zap').run(zp, 1700, 0.8).bp * 0.6;
        const shim = (Math.sin(TAU * 880 * v + 2 * Math.sin(v * 0.7)) + Math.sin(TAU * 1318.5 * v + 2 * Math.sin(v * 0.5)) + Math.sin(TAU * 1760 * v)) * 0.012 * smooth(S.MAG_AUR0, S.MAG_AUR1, t);
        let bg = 0;
        pops.forEach((te) => { const d = v - te; if (d > 0 && d < 0.2) bg += Math.sin(TAU * (90 + 160 * Math.exp(-d / 0.02)) * d) * env(d, 0.004, 0.04) * 0.35; });
        const wd2 = t - S.MAG_CUT0;
        if (wd2 > 0 && wd2 < 2.5) whinePh += (700 * Math.exp(-wd2 / 0.6) + 60) / SR;
        const whine = wd2 > 0 && wd2 < 2.5 ? Math.sin(TAU * whinePh) * 0.08 * Math.exp(-wd2 / 0.9) : 0;
        const glow = flt('mGlow').run(w4, 350 + 1100 * smooth(S.MAG_GLOW0, S.MAG_GLOW1, t), 0.5).bp * 0.5 * Math.pow(smooth(S.MAG_GLOW0, S.MAG_GLOW1, t), 1.6);
        l += g * (hum + zap + shim + bg + whine + glow); r += g * (hum + zap * 0.8 + shim * 1.1 + bg * 0.9 + whine + glow);
        wet += g * (shim * 2 + bg * 0.4);
      }
    }
    // ================= the black hole =================
    const gB = gainOf(3, v);
    if (gB > 0.001) {
      const t = v - bh.flare;
      const slam = thump(t - S.BH_DOWN, 30, 80, 8, 0.7) * 1.6 + flt('bSlam').run(w1, 140, 0.7).lp * env(t - S.BH_DOWN, 0.01, 0.5) * 2.6;
      const sub = op('bSub', 55).run(w2) * 3.2 * smooth(0, 1.5, t);
      const wind = (flt('bW1').run(w3, 500 + 150 * Math.sin(t * 1.3), 0.5).bp * 0.7 + flt('bW2').run(w4, 900 + 200 * Math.sin(t * 0.9 + 1), 0.6).bp * 0.4) * smooth(S.BH_WIND, S.BH_WIND + 1, t) * (1 - 0.4 * smooth(S.BH_SEA0, S.BH_SEA1, t));
      const disc = flt('bDisc').run(w1, 120 + 260 * smooth(S.BH_AIR0, S.BH_GROUND + 2, t), 0.35).bp * 1.1 * smooth(S.BH_AIR0, S.BH_SEA1, t);
      const sea = flt('bSea').run(w2, 380, 0.35).bp * 0.9 * smooth(S.BH_SEA0, S.BH_SEA0 + 1, t) * (1 - 0.6 * smooth(S.BH_SEA1, S.BH_SEA1 + 1.5, t));
      let tr = 0;
      tears.forEach(([te], j) => { const d = v - te; if (d > 0 && d < 1.2) tr += thump(d, 40, 50, 8, 0.25) * 0.6 + flt('tr' + j).run(w3, 450, 0.8).lp * env(d, 0.03, 0.3) * 1.2; });
      const k2 = smooth(S.BH_GROUND, bh.end - bh.flare, t);
      const riser = flt('bRise').run(w4, 250 + 1300 * k2 * k2, 0.5).bp * k2 * k2 * 0.5;
      l += gB * (slam + sub + wind + disc + sea + tr + riser); r += gB * (slam + sub + wind * 0.9 + disc + sea * 1.1 + tr * 0.9 + riser);
    }
    // ================= the Sun =================
    const gS = gainOf(4, v);
    if (gS > 0.001) {
      const t = v - sun.flare;
      const big = smooth(0, 9, t);
      const roar = (flt('sR1').run(w1, 180 + 150 * big, 0.6).lp * 1.6 + flt('sR2').run(w2, 500 + 350 * big, 0.6).bp * 0.35) * (0.3 + 0.9 * big) * smooth(0, 1.2, t);
      let cr = 0;
      for (const [te, a] of crackles) { if (te < sun.flare) continue; const d = v - te; if (d >= 0 && d < 0.03) cr += w3 * env(d, 0.003, 0.006) * (0.1 + 0.3 * a); }
      const fire = flt('sCr').run(cr, 1500, 0.8).lp * 0.7 * smooth(S.SUN_FIRE, S.SUN_FIRE + 1.5, t);
      let wh = 0;
      sunIgn.forEach((te, k) => { const d = v - te; if (d > -0.05 && d < 1.6) wh += flt('sIg' + k).run(w4, 280 + 900 * env(d, 0.15, 0.4), 0.6).lp * env(d, 0.12, 0.5) * 1.0; });
      let bub = 0;
      for (const [te, a, b] of bubbles) { const d = v - te; if (d >= 0 && d < 0.12) bub += Math.sin(TAU * (90 + 160 * a) * (1 + 2 * d) * d) * env(d, 0.004, 0.035) * 0.14 * (0.5 + b); }
      const k2 = smooth(S.SUN_INSIDE0 - 2, T_END - sun.flare, t);
      const riser = flt('sRise').run(w2, 280 + 1300 * k2 * k2, 0.5).bp * k2 * k2 * 0.45;
      l += gS * (roar + fire + wh + bub + riser); r += gS * (roar * 0.95 + fire * 1.1 + wh * 0.9 + bub * 0.8 + riser);
    }
    // things breaking (all stops)
    let crash = 0;
    crashes.forEach(([te, sz], j) => { const d = v - te; if (d > -0.01 && d < 1.6) crash += (thump(d, 34, 55 * sz, 7, 0.25 + 0.2 * sz) * 0.9 + flt('cr' + j).run(sz > 1 ? w1 : w2, 380 + 250 * sz, 0.7).lp * env(d, 0.008, 0.12 + 0.15 * sz) * 1.6) * sz * fade; });
    l += crash; r += crash * 0.95;
    const rl = revL.run(wet * 0.6), rr = revR.run(wet * 0.6);
    L[n] = l + rl * 0.9; R[n] = r + rr * 0.9;
  }
  // the owner's clips (sfx/): each one's level follows the mix around it
  const clip = (name, skip, len, at, vol, refFrom, refTo) => {
    const file = path.join(DIR, name);
    if (!fs.existsSync(file)) { console.warn(`audio: no sfx/${name}: left out`); return; }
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
  // the scream right at the start (it also plays on every loop: the run starts before frame 0)
  clip('scream.mp3', 0.08, 1.8, 0.02, 0.85, -0.3, 1.8);
  clip('gasp.mp3', 0.23, 0.42, ns.flare + S.NS_DOWN + 0.05, 0.55, ns.flare, ns.flare + 1.5);
  clip('nooo.mp3', 0.13, 2.2, bh.flare + S.BH_GROUND + 0.6, 0.45, bh.flare + S.BH_GROUND, bh.flare + S.BH_GROUND + 2.2);
  clip('omg.mp3', 0.0, 0.9, sun.flare + 1.2, 0.8, sun.flare + 0.8, sun.flare + 2.8);

  // the video's track: [0, T_SWITCH) as made; from T_SWITCH on it fades over into the run's own lead-in to frame 0
  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(-T0 * SR), sw = Math.round(T_SWITCH * SR), xf = Math.round(0.35 * SR);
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
  {
    // a gentle squeeze on the loudest moments so the quieter stretches sit closer to them
    const hop = Math.round(0.01 * SR), win = Math.round(0.06 * SR), nb = Math.ceil(M / hop), lev = new Float32Array(nb);
    for (let b = 0; b < nb; b++) {
      let e = 0, c = 0;
      for (let n = Math.max(0, b * hop - win / 2); n < Math.min(M, b * hop + win / 2); n++) { e += OL[n] * OL[n] + OR[n] * OR[n]; c++; }
      lev[b] = 10 * Math.log10(e / Math.max(1, c) / 2 + 1e-12);
    }
    const sorted = Array.from(lev).sort((a, b) => a - b), thr = sorted[Math.floor(nb * 0.55)] + 3;
    const gdb = new Float32Array(nb);
    let gs = 0, gmin = 0;
    for (let b = 0; b < nb; b++) { const want = lev[b] > thr ? -(lev[b] - thr) * (1 - 1 / 2.5) : 0; gs += (want - gs) * (want < gs ? 0.5 : 0.04); gdb[b] = gs; gmin = Math.min(gmin, gs); }
    for (let n = 0; n < M; n++) { const g = Math.pow(10, gdb[Math.min(nb - 1, Math.floor(n / hop))] / 20); OL[n] *= g; OR[n] *= g; }
    console.log(`audio: squeeze above ${thr.toFixed(1)} dB, at most ${gmin.toFixed(1)} dB`);
  }
  let peak = 0;
  for (let n = 0; n < M; n++) { OL[n] = Math.tanh(OL[n] * 1.2); OR[n] = Math.tanh(OR[n] * 1.2); peak = Math.max(peak, Math.abs(OL[n]), Math.abs(OR[n])); }
  const g = 0.89 / peak;
  const buf = Buffer.alloc(44 + M * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + M * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(M * 4, 40);
  for (let n = 0; n < M; n++) {
    buf.writeInt16LE(Math.round(clamp(OL[n] * g, -1, 1) * 32767), 44 + n * 4);
    buf.writeInt16LE(Math.round(clamp(OR[n] * g, -1, 1) * 32767), 46 + n * 4);
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, buf);
  return outFile;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ROOT = path.dirname(fileURLToPath(import.meta.url));
  console.log('wrote', makeSoundtrack(path.join(ROOT, 'out', 'soundtrack.wav')));
}
