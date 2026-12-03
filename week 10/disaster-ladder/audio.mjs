// Procedural soundtrack for "What if every natural disaster hit your city, weakest to strongest?", synced to src/timeline.js.
//   node audio.mjs  -> out/soundtrack.wav
// Six stops over one street; each has its own bed, and every white between them has a rising whoosh and a boom:
//   0 storm    rain hiss, a patter of hail on cars and road, thunder (crack + rolling boom) at each bolt, the crowd's shouting
//   1 tornado  a rising roar with a howl in it, a siren winding up and down, crashes as the cars are thrown, a flash of thunder
//   2 quake    a deep shaking rumble from the first frame, the road's tearing crack, walls coming down (rumble + thump + glass), alarms
//   3 volcano  a deep eruption roar, thunder in the ash, a whistle-then-thump for every rock, the ash wall's growing rumble
//   4 tsunami  a sucking hiss as the bay drains, the wave's roar growing as it comes, the crash as it reaches you
//   5 asteroid a rising shriek and a heavy roar, fire crackling from the palms, a drone climbing to the white
// The owner's own clips (sfx/, one voice at a time): the scream on frame 0, a gasp as the funnel shows, "oh my god" as the wave stands
// up, "nooo" under the rock. Every onset is soft (5 ms+). The loop: the last white fades over into the lead-in of frame 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T0, DUR, T_END, stopOf } from './src/timeline.js';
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

// ---- the events (stop-local times lv; world time = T0[k] + lv) ----
const S0 = T0;
const BOLT = [[0.0, 0.5], [3.1, 0.8], [5.6, 1.0]];                         // (lv, loudness) in the storm
const TORN_FLASH = [2.2, 4.9];
const THROWS = [1.3, 2.5, 4.0, 5.5];                                      // cars thrown
const BOMBS = [1.5, 2.3, 2.9, 3.6, 4.2, 4.8, 5.3, 5.9, 6.5, 7.0];         // volcano rocks landing
const ASH_FLASH = [2.6, 4.5, 6.2];
const WALLS = (() => { const r = rng(808); return Array.from({ length: 14 }, (_, i) => ({ lv: 2.4 + i * 0.36 + r() * 0.3, k: 0.5 + 0.5 * r(), pan: r() * 1.6 - 0.8 })); })();
const TOWER = 2.4 + 0.55 * 5.0 + 0.8;

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(1958);
  const white = () => R0() * 2 - 1;
  const rainF = [new SVF(), new SVF()], rainLP = new OnePole(900), windF = [new SVF(), new SVF(), new SVF()], windLP = new OnePole(180);
  const talkF = Array.from({ length: 7 }, () => new SVF()), talkE = Array.from({ length: 7 }, () => new OnePole(4));
  const thF = [new SVF(), new SVF()], thLP = new OnePole(90), thLP2 = new OnePole(90), crF = new SVF();
  const roarF = [new SVF(), new SVF(), new SVF()], roarLP = new OnePole(70), roarLP2 = new OnePole(70);
  const qLP = new OnePole(34), qLP2 = new OnePole(34), qHF = new SVF(), glassF = new SVF(), thumpLP = new OnePole(120);
  const volLP = new OnePole(60), volLP2 = new OnePole(60), volF = new SVF(), whistF = new SVF(), crackF = new SVF(), sizzleF = new SVF();
  const seaF = [new SVF(), new SVF()], seaLP = new OnePole(300), foamF = [new SVF(), new SVF()];
  const shriekF = new SVF(), shriekF2 = new SVF(), heatLP = [new OnePole(200), new OnePole(200)], fireF = new SVF(), whooshF = new SVF();
  const droneLP = [new OnePole(400), new OnePole(400)], subLP = new OnePole(80);
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(80);
  // hail: random clicks on the road and cars
  const hailAt = new Float64Array(2400);
  { const r = rng(55); let t = -1; for (let i = 0; i < hailAt.length; i++) { t += 0.004 + r() * 0.022 * (1 + t / 3); hailAt[i] = t; } }
  let hailI = 0, hailClick = 0, hailF = new SVF();
  // the siren
  const sirenPh = [0, 0];

  for (let n = 0; n < N; n++) {
    const v = Tt0 + n / SR;
    const { k, lv } = stopOf(Math.max(v, 0));
    const lvv = v < 0 ? v : lv;                       // (the lead-in is stop 0 before its start)
    const fresh = k === 0 ? 1 : smooth(0.0, 0.25, lv);
    const dur = DUR[k];
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    const toEnd = dur - lvv;
    // --- the crowd, in every stop: shouting that swells with the danger ---
    {
      let cv = 0;
      for (let q = 0; q < 7; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.3 + q * 0.7) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), 380 + q * 240 + 110 * Math.sin(v * (1.1 + q * 0.3)), 0.22).bp * amp;
      }
      const talk = fresh * [1.1, 1.2, 1.3, 1.1, 0.9, 1.0][k] * (0.55 + 0.9 * smooth(0, 3, lvv));
      l += cv * 0.05 * talk; r += cv * 0.047 * talk;
    }
    // --- 0 the storm ---
    if (k === 0) {
      const g = 1 - smooth(dur - 0.3, dur, lvv) * 0.0;
      const rh = rainF[0].run(white(), 5200, 0.6).bp * 0.5 + rainLP.run(white()) * 0.7;
      l += rh * 0.06 * g; r += rainF[1].run(white(), 6200, 0.6).bp * 0.03 * g + rainLP.y * 0.04 * g; wet += rh * 0.03;
      // hail: clicks, thicker as it goes
      while (hailI < hailAt.length && hailAt[hailI] <= lvv) { hailClick = 0.5 + 0.9 * R0(); hailI++; }
      const hc = hailF.run((hailClick > 0.01 ? white() : 0), 3200 + 1500 * R0(), 0.7).bp * hailClick; hailClick *= 0.985;
      const hd = 0.4 + 0.6 * smooth(0, 1.5, lvv);
      l += hc * 0.05 * hd; r += hc * 0.05 * hd;
      // the bolts: a crack (almost at once, the post is 55 m off), then rolling thunder
      for (const [t, lk] of BOLT) {
        const d = lvv - t - 0.0;
        if (d < 0 || d > 5) continue;
        const e1 = env(d, 0.008, 0.07 + 0.08 * lk), e2 = env(d - 0.12, 0.08, 0.9 + 1.2 * lk);
        const cr = crF.run(white(), 1500, 0.5).bp * e1 * 0.5 * (0.5 + lk);
        const bm = (thLP.run(white()) * 5 + thF[0].run(white(), 60 + 30 * Math.sin(d * 6), 0.8).bp * 0.6) * e2;
        dl += cr * 0.18 + bm * 0.75 * (0.5 + lk); dr += cr * 0.17 + (thLP2.run(white()) * 5) * e2 * 0.75 * (0.5 + lk); wet += (cr + bm) * 0.25;
      }
    }
    // --- 1 the tornado ---
    if (k === 1) {
      const a = smooth(0, 3, lvv) * (0.7 + 0.5 * smooth(3, 7.5, lvv));
      const w = white();
      const fc = 160 + 140 * smooth(0, 7.5, lvv) + 60 * Math.sin(v * 2.1);
      const rv = (roarF[0].run(w, fc, 0.5).bp * 0.9 + roarF[1].run(w, fc * 2.6, 0.7).bp * 0.5 + roarLP.run(white()) * 2.2) * a * 0.55;
      const how = windF[0].run(white(), 640 + 320 * Math.sin(v * 0.9) + 280 * smooth(0, 7.5, lvv), 0.97).bp * 0.5 * a;
      dl += rv + how * 0.5; dr += roarF[2].run(w, fc * 1.05, 0.5).bp * 0.8 * a * 0.55 + roarLP2.run(white()) * 2.2 * a * 0.55 + how * 0.5; wet += rv * 0.3;
      // the siren: a tone winding up and down
      const sf = 520 + 160 * Math.sin(v * 0.9), sg = 0.014 * smooth(0, 1, lvv) * (1 - 0.5 * smooth(5, 7.5, lvv));
      sirenPh[0] += sf / SR; sirenPh[1] += sf * 1.004 / SR;
      l += saw(sirenPh[0]) * sg * 0.55; r += saw(sirenPh[1]) * sg * 0.55; wet += sg;
      // crashes as the cars and the streetcar go
      for (const t of THROWS.concat([0.9])) {
        const d = lvv - t;
        if (d < 0 || d > 1.4) continue;
        const e = env(d, 0.004, 0.18);
        const cr = (crF.run(white(), 1100, 0.5).bp * 0.9 + glassF.run(white(), 3600, 0.5).bp * 0.25) * e;
        const th = thumpLP.run(white()) * 4 * env(d, 0.006, 0.28);
        dl += cr * 0.2 + th * 0.4; dr += cr * 0.2 + th * 0.4; wet += cr * 0.3;
      }
      for (const t of TORN_FLASH) { const d = lvv - t - 0.25; if (d > 0 && d < 3) { const e2 = env(d, 0.08, 0.8); dl += thLP.run(white()) * 3.5 * e2 * 0.5; dr += thLP2.run(white()) * 3.5 * e2 * 0.5; } }
    }
    // --- 2 the quake ---
    if (k === 2) {
      const a = (0.75 + 0.25 * smooth(0, 1, lvv)) * (1 - 0.3 * smooth(5.5, 8, lvv));
      const am = 0.7 + 0.3 * Math.sin(v * 7.3) * Math.sin(v * 3.1);
      const qv = qLP.run(white()) * 7 * a * am, qr = qLP2.run(white()) * 7 * a * am;
      ph[25] += (28 + 4 * Math.sin(v * 2.3)) / SR;
      const sv = Math.sin(TAU * ph[25]) * 0.16 * a * am;
      dl += qv + sv; dr += qr + sv; wet += qv * 0.3;
      // rattling windows and a groan
      const rt = qHF.run(white(), 1400 + 400 * Math.sin(v * 9), 0.5).bp * 0.05 * a * (0.5 + 0.5 * Math.sin(v * 31));
      l += rt; r += rt * 0.9;
      // the road tears: a ripping crack that runs away
      { const d = lvv - 0.95; if (d > 0 && d < 1.4) { const e = env(d, 0.005, 0.5); const rp = (crF.run(white(), 700 + 1500 * Math.exp(-d * 3), 0.5).bp * 0.6) * e; dl += rp * 0.35 + thumpLP.run(white()) * 5 * env(d, 0.01, 0.4); dr += rp * 0.35; wet += rp * 0.3; } }
      // the walls
      for (const w of WALLS.concat([{ lv: TOWER, k: 2.2, pan: 0 }])) {
        const d = lvv - w.lv;
        if (d < 0 || d > 3.6) continue;
        const big = w.k > 1.5, e = env(d, 0.01, big ? 1.8 : 0.5), tail = env(d - 0.1, 0.25, big ? 2.4 : 0.9);
        const th = thLP.run(white()) * 6 * tail * w.k * 0.5 + crF.run(white(), 200 + 600 * Math.exp(-d * 2), 0.5).bp * 0.5 * e * w.k;
        const gl = glassF.run(white(), 3800, 0.5).bp * 0.14 * env(d - 0.05, 0.012, 0.4) * w.k * (big ? 0.5 : 1);
        l += (th + gl) * (1 - w.pan) * 0.5 * 0.5; r += (th + gl) * (1 + w.pan) * 0.5 * 0.5; dl += thLP2.y * tail * w.k * 1.5; dr += thLP2.y * tail * w.k * 1.5; wet += th * 0.3;
      }
      // car alarms
      const al = Math.sin(v * 5.5) > 0 ? 1 : 0.3; ph[26] += (1180 + 280 * Math.sin(v * 3)) / SR;
      l += Math.sign(Math.sin(TAU * ph[26])) * 0.006 * al * smooth(1, 2, lvv); r += Math.sign(Math.sin(TAU * ph[26])) * 0.004 * al * smooth(1, 2, lvv);
    }
    // --- 3 the volcano ---
    if (k === 3) {
      const a = smooth(0, 1.5, lvv) * (0.8 + 0.4 * smooth(3, 8, lvv));
      const vr = (volLP.run(white()) * 5 + volF.run(white(), 110 + 40 * Math.sin(v * 1.7), 0.6).bp * 0.9) * a;
      dl += vr * 0.7; dr += volLP2.run(white()) * 5 * a * 0.7 + volF.b * 0.1; wet += vr * 0.3;
      // the sky cracks (lightning in the ash)
      for (const t of ASH_FLASH) { const d = lvv - t; if (d > 0 && d < 3) { const e1 = env(d, 0.008, 0.09), e2 = env(d - 0.1, 0.07, 1.0); dl += crF.run(white(), 1400, 0.5).bp * e1 * 0.3 + thLP.run(white()) * 4 * e2 * 0.5; dr += thLP2.run(white()) * 4 * e2 * 0.5; } }
      // each rock: a whistle falling in, then a thump and a crackle
      for (const t of BOMBS) {
        const d = lvv - t;
        const dw = lvv - (t - 0.9);
        if (dw > 0 && dw < 0.9) { const f = 3400 - 2400 * (dw / 0.9); const wv = whistF.run(white(), f, 0.9).bp * env(dw, 0.2, 0.5) * 0.5 * smooth(0.0, 0.8, dw); l += wv * 0.04; r += wv * 0.04; wet += wv * 0.02; }
        if (d > 0 && d < 1.5) {
          const e = env(d, 0.004, 0.22), th = thumpLP.run(white()) * 7 * e;
          const cz = (sizzleF.run(white(), 3000, 0.5).bp * 0.5 + crackF.run(white(), 900, 0.6).bp * 0.5) * env(d, 0.006, 0.4) * (0.5 + 0.5 * Math.sin(d * 60));
          dl += th * 0.55 + cz * 0.09; dr += th * 0.55 + cz * 0.09; wet += th * 0.2;
        }
      }
      // the ash wall: a growing hiss-roar
      const aw = smooth(2.5, 8.2, lvv) * smooth(2.5, 8.2, lvv);
      const ar = (seaLP.run(white()) * 1.6 + seaF[0].run(white(), 700, 0.5).bp * 0.5) * aw * 0.45;
      dl += ar; dr += ar * 0.95; wet += ar * 0.3;
    }
    // --- 4 the tsunami ---
    if (k === 4) {
      const drain = (1 - smooth(1.4, 2.6, lvv)) * smooth(0, 0.4, lvv);
      const sk = (seaF[0].run(white(), 800 + 500 * Math.sin(v * 1.3), 0.7).bp * 0.5 + seaLP.run(white()) * 0.8) * drain * 0.22;
      l += sk; r += sk * 0.9;
      const near = Math.pow(smooth(0.3, 8.3, lvv), 1.6);
      const g = (0.14 + 0.9 * near) * smooth(0.3, 2.0, lvv);
      const w = white(), fc = 380 * (0.6 + 0.6 * near);
      const rv = (roarF[0].run(w, fc, 0.55).bp * 0.8 + roarF[1].run(w, fc * 2.3, 0.7).bp * 0.35 + roarLP.run(white()) * (1.6 + 3 * near)) * g;
      dl += rv * 1.0; dr += roarF[2].run(w, fc * 1.07, 0.55).bp * 0.8 * g * 1.0 + roarLP2.run(white()) * (1.6 + 3 * near) * g * 0.8; wet += rv * 0.35;
      // the ground shakes as it comes, rushing white water at the end
      const qa = smooth(0.4, 1, near) * 0.7;
      dl += qLP.run(white()) * 10 * qa; dr += qLP2.run(white()) * 10 * qa;
      const rush = smooth(6.6, 8.3, lvv);
      const fv = (foamF[0].run(white(), 1100, 0.5).bp * 0.5 + seaLP.run(white()) * 1.4) * rush * 0.2;
      dl += fv; dr += foamF[1].run(white(), 1300, 0.5).bp * 0.5 * rush * 0.2; wet += fv * 0.4;
      const cs = env(lvv - 8.0, 0.02, 0.5) * 0.0;
      dl += cs;
    }
    // --- 5 the asteroid ---
    if (k === 5) {
      const g = smooth(0, 7.4, lvv), g2 = g * g;
      const sf = 700 + 4200 * g2;
      const sh1 = shriekF.run(white(), sf, 0.45).bp * 0.5 + shriekF2.run(white(), sf * 1.7, 0.5).bp * 0.3;
      l += sh1 * 0.07 * (0.15 + g2); r += sh1 * 0.065 * (0.15 + g2); wet += sh1 * 0.03 * g2;
      const hr = heatLP[0].run(white()) * 5 * (0.25 + g2 * 1.4), hr2 = heatLP[1].run(white()) * 5 * (0.25 + g2 * 1.4);
      dl += hr * 0.26; dr += hr2 * 0.26; wet += hr * 0.08;
      // the fire: a crackle from the palms
      const fk = smooth(3.0, 5, lvv);
      const fc = fireF.run(white(), 1800, 0.5).bp * (0.4 + 0.6 * Math.max(0, Math.sin(v * 83) * Math.sin(v * 37))) * 0.1 * fk;
      l += fc; r += fc * 0.9;
      // a drone climbing
      ph[50] += (55 + 40 * g2) / SR; ph[51] += (55 * 1.5 + 60 * g2) / SR;
      const dg = (0.04 + 0.1 * g2);
      const xl = droneLP[0].run(saw(ph[50]) + saw(ph[51]) * 0.5) * dg * 3; dl += xl; dr += xl; wet += xl * 0.5;
    }
    // --- the whoosh into each white, and the boom as it comes (stops 1-5 and the loop) ---
    {
      let kw = 0, boom = 0;
      for (let q = 1; q <= 6; q++) {
        const t = q < 6 ? S0[q] : T_END + 0.1;
        const d = v - t;
        if (d > -0.7 && d < 0.3) kw = Math.max(kw, smooth(-0.7, -0.04, d) * (1 - smooth(0.0, 0.3, d)));
        if (d > -0.02 && d < 2) boom += env(d + 0.02, 0.006, 0.45 + (q === 6 ? 0.9 : 0)) * (q === 6 ? 1.3 : 0.6);
      }
      if (kw > 0.001) { const wv = whooshF.run(white(), 300 + 3600 * kw * kw, 0.4).bp * kw * kw * 0.12; dl += wv; dr += wv; wet += wv * 0.5; }
      if (boom > 0.001) { ph[60] += (48 + 20 * Math.exp(-Math.max(boom, 0) * 2)) / SR; const bv = Math.sin(TAU * ph[60]) * boom * 0.3 + subLP.run(white()) * 4 * boom; dl += bv; dr += bv; wet += bv * 0.2; }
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
  clip('scream.mp3', 0.08, 2.4, 0.2, 0.55, 0.5, 3.0);
  clip('gasp.mp3', 0.23, 0.42, S0[1] + 0.5, 0.5, S0[1] + 0.3, S0[1] + 3);
  clip('omg.mp3', 0.0, 0.9, S0[4] + 1.9, 0.6, S0[4] + 1.5, S0[4] + 5);
  clip('nooo.mp3', 0.13, 2.6, S0[5] + 3.3, 0.5, S0[5] + 2.5, S0[5] + 6);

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
