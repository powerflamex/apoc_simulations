// Procedural soundtrack for "What if everyone disappeared except you?", synced to src/timeline.js (video clock).
//   node audio.mjs  -> out/soundtrack.wav
// What you hear: rush hour at the crossing (traffic, a crowd talking, footsteps, a horn). At V_EVENT the voices stop dead,
// the owner's gasp (sfx/gasp.mp3), then near silence: engines idling, soft thumps of phones and bags landing, a little
// wind. A crunch for every crash you can see (nearest loudest), car alarms after, the bus into the shop (a crunch and a soft
// spray of glass). Phones buzz and play soft alarm chimes. The jet: a far rumble from 0:12 that grows with every second, the
// engines' whine over it; on the ground a heavy thump and a grinding roar. The train's brakes: a soft metallic sigh that
// dies with it, an air-brake hiss as it stops. The tanker's fire: a deep whump and a low roar. The traffic signal: a creak
// and a heavy metal thud. Under it all a low drone that rises toward the end. The loop: under the white the rush hour starts
// again, so the sound runs on across the seam. Every onset is soft (8 ms+): no clacks.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, LOOP, T_SWITCH, HITS, V_EVENT, V_TANKER, V_BUS, V_DOGS, V_JET, V_TRAIN, V_FIRE, V_TRAIN_STOP, V_SIGNAL, V_CAR, V_WAVE0, V_WAVE1, T_COUNT, V_BLAST, SLAMS, T_TD, T_HIT } from './src/timeline.js';
import { CRASHES, planeAt, trainAt, bodyAt, ROLLER } from './src/sim.js';
import { camAt } from './src/campath.js';
import { fuelFrontAt } from './src/burn.js';
import { CAM0 } from './src/layout.js';
import { rng, smooth, clamp } from './src/util.js';

const SR = 48000;
const TAU = Math.PI * 2;
const ROOT = path.dirname(fileURLToPath(import.meta.url));

class OnePole { constructor(fc) { this.y = 0; this.set(fc); } set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); } run(x) { return (this.y += this.a * (x - this.y)); } }
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) { const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 8) / SR); this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h; return { lp: this.l, bp: this.b, hp: h }; }
}
class Reverb {
  constructor(seed) {
    const r = rng(seed);
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.6)), i: 0, lp: 0 }));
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
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

export function makeSoundtrack(outFile) {
  const T0 = -LOOP - 0.5;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(5153);
  const white = () => R0() * 2 - 1;

  // crashes you can see (one per place and moment), nearest loudest
  const CR = [];
  for (const c of CRASHES) {
    if (c.jet || c.rel < 2.6 || c.t > T_TD + 0.5) continue;           // (once the jet is down its roar covers everything)
    const cp = camAt(c.t), d = Math.hypot(c.x - cp.x, c.z - cp.z);
    if (d > 90) continue;
    if (CR.some((o) => Math.abs(o.t - c.t) < 0.35 && Math.hypot(o.x - c.x, o.z - c.z) < 12)) continue;
    CR.push({ t: c.t, x: c.x, z: c.z, g: Math.min(1, 16 / d) * clamp(c.rel / 9, 0.3, 1.2), pan: clamp((c.x - cp.x) / 22, -0.8, 0.8), f: new SVF(), f2: new SVF(), lp: new OnePole(500) });
  }
  // the big ones by hand
  CR.push({ t: V_BUS - 0.05, g: 0.75, pan: 0.45, f: new SVF(), f2: new SVF(), lp: new OnePole(500), glass: true });
  // the wreck knocking the signal's pole, the arm's bracket snapping, the arm slamming down in front of you, then dropping flat
  CR.push({ t: V_SIGNAL, g: 0.45, pan: -0.6, f: new SVF(), f2: new SVF(), lp: new OnePole(500) });
  const METAL = [{ t: V_SIGNAL + 0.3, g: 0.35, f: 1300 }, { t: V_SIGNAL + 1.05, g: 1.0, f: 700 }, { t: V_SIGNAL + 1.27, g: 0.55, f: 520 }].map((m) => ({ ...m, pan: -0.25, f1: new SVF(), ph: 0 }));
  const ALARMS = CR.filter((c) => c.g > 0.35).slice(0, 4).map((c, i) => ({ t: c.t + 0.7 + i * 0.5, f0: 620 + 190 * i, rate: 1.4 + 0.45 * i, pan: c.pan, g: 0.011, ph: 0, lp: new OnePole(1800) }));
  const FEET = Array.from({ length: 260 }, () => ({ t: T0 + R0() * (V_WAVE1 - T0) * (1 - 0.0 * R0()), f: 110 + R0() * 70, g: 0.012 + 0.014 * R0(), pan: R0() * 1.6 - 0.8, ph: 0 }));
  for (const f of FEET) { f.foot = true; f.gone = V_WAVE0 + (V_WAVE1 - V_WAVE0) * ((f.pan + 0.8) / 1.6); }
  const THUMPS = Array.from({ length: 34 }, () => ({ t: V_WAVE0 + 0.3 + R0() * (V_WAVE1 - V_WAVE0), f: 90 + R0() * 90, g: 0.025 + 0.03 * R0(), pan: R0() * 1.6 - 0.8, ph: 0 }));
  const PAWS = Array.from({ length: 40 }, (_, i) => ({ t: V_DOGS + 1.6 + i * 0.05 + R0() * 0.02, f: 140 + R0() * 60, g: 0.01 * Math.exp(-Math.pow((i - 20) / 10, 2)), pan: -0.1 + 0.4 * (i / 40), ph: 0 }));
  const HORNS = [{ t: -0.9, f: 420, d: 0.3 }, { t: 0.15, f: 380, d: 0.22 }].map((h) => ({ ...h, ph: 0, lp: new OnePole(1600) }));
  // phones: alarm chimes (a soft marimba figure) from a few of them, and buzzing
  const CHIMES = [];
  for (let k = 0; k < 5; k++) {
    const t0 = 9.0 + k * 0.9 + R0() * 0.5, pan = R0() * 1.4 - 0.7, g = 0.012 * (k === 0 ? 1.6 : 1) / (1 + k * 0.3);
    const notes = [[0, 784], [0.18, 988], [0.36, 1175], [0.72, 784], [0.9, 988], [1.08, 1175]];
    for (let rep = 0; rep < 5; rep++) for (const [dt, f] of notes) CHIMES.push({ t: t0 + rep * 1.8 + dt, f: f * (k % 2 ? 0.75 : 1), g: g * Math.exp(-rep * 0.25), pan, ph: 0 });
  }
  const BEATS = HITS.map((t, n) => ({ t, k: t === T_TD ? 0.85 : t === V_BLAST ? 0.8 : 0.55, root: 52 * Math.pow(2, -n / 24) }));

  const cityLP = new OnePole(220), cityLP2 = new OnePole(260), idleLP = new OnePole(70);
  const talkF = Array.from({ length: 8 }, () => new SVF()), talkE = Array.from({ length: 8 }, () => new OnePole(3));
  const windF = [new SVF(), new SVF()], jetF = [new SVF(), new SVF()], jetLP = [new OnePole(140), new OnePole(160)], whineF = new SVF(), grindF = [new SVF(), new SVF()];
  const tankLP = new OnePole(80), blastLP = new OnePole(90), blastF = new SVF(),
    rollLP = new OnePole(90), rollF = new SVF(), whooshF = new SVF(), landF = new SVF(), flameF = new SVF();
  const squealF = new SVF(), hissF = new SVF(), fireF = [new SVF(), new SVF()], fireLP = new OnePole(60), creakF = new SVF(), sigF = new SVF();
  const gaspDuck = { v: 0 };
  const droneLP = [new OnePole(300), new OnePole(300)], subLP = new OnePole(70), beatLP = new OnePole(120), riserF = new SVF();
  const revL = new Reverb(21), revR = new Reverb(22);
  const ph = new Float64Array(64);
  let brownL = 0, brownR = 0;
  void gaspDuck;

  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    brownL = clamp(brownL + white() * 0.02, -1, 1) * 0.998;
    brownR = clamp(brownR + white() * 0.02, -1, 1) * 0.998;
    const live = v < V_EVENT ? 1 : 0;
    // --- rush hour: traffic and voices, cut dead at V_EVENT ---
    {
      const traffic = 0.32 * live;
      l += cityLP.run(brownL) * traffic; r += cityLP2.run(brownR) * traffic;
      let cv = 0;
      for (let q = 0; q < 8; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.3 + q * 0.7) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), (q < 4 ? 180 + q * 90 : 360 + q * 160) + 70 * Math.sin(v * (1.1 + q * 0.3)), 0.25).bp * amp;
      }
      const talk = 1 - smooth(V_WAVE0 - 0.05, V_WAVE1, v);              // (the voices go with the wave: far ones first)
      l += cv * 0.055 * talk; r += cv * 0.05 * talk;
      // after: the engines left idling all round (a low purr), a little wind between the buildings
      const after = smooth(V_EVENT, V_EVENT + 1.5, v);
      const idle = idleLP.run(brownL) * 0.22 * after * (1 + 0.1 * Math.sin(v * 31));
      l += idle; r += idle;
      const wind = 0.016 * after;
      l += windF[0].run(white(), 420 + 160 * Math.sin(v * 0.21), 0.7).bp * wind; r += windF[1].run(white(), 470 + 150 * Math.sin(v * 0.17 + 1), 0.7).bp * wind;
    }
    for (const f of [...FEET, ...THUMPS, ...PAWS]) {
      const dt = v - f.t;
      if (f.foot && f.t > f.gone) continue;
      if (dt < 0 || dt > 0.12) continue;
      f.ph += f.f / SR;
      const fv = Math.sin(TAU * f.ph) * env(dt, 0.008, 0.028) * f.g;
      l += fv * (1 - f.pan) * 0.5; r += fv * (1 + f.pan) * 0.5;
    }
    for (const h of HORNS) {
      const dt = v - h.t;
      if (dt < 0 || dt > h.d + 0.1) continue;
      h.ph += h.f / SR;
      const hv = h.lp.run(saw(h.ph) * 0.6 + saw(h.ph * 1.26) * 0.4) * 0.03 * smooth(0, 0.02, dt) * (1 - smooth(h.d, h.d + 0.08, dt));
      dl += hv * 0.7; dr += hv; wet += hv * 0.5;
    }
    // --- crashes: a deep thump and a filtered crunch; the bus adds a soft spray of glass ---
    for (const c of CR) {
      const dt = v - c.t;
      if (dt < 0 || dt > 1.6) continue;
      const crunch = c.f.run(white(), 700 + 900 * Math.exp(-dt * 6), 0.6).bp * env(dt, 0.008, 0.16) * 0.55;
      const thump = Math.sin(TAU * (48 + 30 * Math.exp(-dt * 10)) * dt) * env(dt, 0.008, 0.18) * 0.7;
      let cv = (crunch + thump) * c.g;
      if (c.glass) cv += c.f2.run(white(), 4200 + 1200 * Math.sin(dt * 40), 0.5).bp * env(dt - 0.05, 0.03, 0.45) * 0.1;
      dl += cv * (1 - c.pan) * 0.6; dr += cv * (1 + c.pan) * 0.6; wet += cv * 0.4;
    }
    for (const a of ALARMS) {
      const dt = v - a.t;
      if (dt < 0 || v > T_HIT) continue;
      const f = a.f0 * (1 + 0.25 * Math.sign(Math.sin(TAU * a.rate * dt)));
      a.ph += f / SR;
      const av = a.lp.run(saw(a.ph)) * a.g * smooth(0, 0.1, dt);
      dl += av * (1 - a.pan) * 0.5; dr += av * (1 + a.pan) * 0.5; wet += av * 0.6;
    }
    // --- phones: soft alarm chimes and buzzes ---
    for (const c of CHIMES) {
      const dt = v - c.t;
      if (dt < 0 || dt > 0.6) continue;
      c.ph += c.f / SR;
      const cv = (Math.sin(TAU * c.ph) + 0.25 * Math.sin(TAU * c.ph * 4)) * env(dt, 0.006, 0.12) * c.g;
      dl += cv * (1 - c.pan) * 0.5; dr += cv * (1 + c.pan) * 0.5; wet += cv * 0.5;
    }
    if (v > 9.0 && v < T_HIT) {
      const bz = (Math.sin(v * TAU * 0.45) > 0.3 ? 1 : 0) * smooth(9.0, 9.4, v);
      ph[0] += 170 / SR;
      const bv = saw(ph[0]) * 0.006 * bz * (1 - smooth(30, 36, v));
      l += bv; r += bv * 0.8;
    }
    // --- the jet: a far rumble that grows as 1/distance, the engines' whine over it ---
    if (v > T_COUNT - 1 && v < T_HIT + 0.2) {
      const pa = planeAt(v), d = Math.max(pa.d, 18);
      const g = Math.min(1.0, 110 / d) * smooth(T_COUNT - 1, T_COUNT + 1.5, v);
      const rum = jetLP[0].run(brownL) * 1.4 + jetF[0].run(white(), 260 + 900 * Math.min(1, 60 / d), 0.5).bp * 0.35;
      const rum2 = jetLP[1].run(brownR) * 1.4 + jetF[1].run(white(), 280 + 900 * Math.min(1, 60 / d), 0.5).bp * 0.35;
      ph[1] += (2400 + 60 * Math.sin(v * 0.7)) / SR;
      const whine = Math.sin(TAU * ph[1]) * 0.05 * Math.min(1, 40 / d);
      l += (rum + whine) * g * 0.9; r += (rum2 + whine) * g * 0.9;
    }
    // on the ground: a heavy thump at the touchdown, a grinding roar as it slides
    {
      const dt = v - T_TD;
      if (dt > 0 && v < T_HIT + 0.4) {
        const thump = Math.sin(TAU * (40 + 25 * Math.exp(-dt * 8)) * dt) * env(dt, 0.01, 0.35) * 0.7;
        const gk = smooth(0, 1.8, dt) * (1 + 1.6 * smooth(T_HIT - 2, T_HIT, v));
        const gr = (grindF[0].run(white(), 900 + 300 * Math.sin(v * 9), 0.4).bp * 0.4 + grindF[1].run(white(), 160, 0.6).bp * 0.6) * 0.6 * gk;
        l += thump + gr; r += thump + gr * 0.95; wet += gr * 0.3;
      }
    }
    // --- the empty car rolling at you: tyres on the road and its idling engine, louder as it comes, a rush as it passes ---
    if (v > 9.4 && v < V_CAR + 3.5) {
      const rb = bodyAt(ROLLER, v, {}), cp = camAt(v), d = Math.max(1.2, Math.hypot(rb.x - cp.x, rb.z - cp.z));
      const g = Math.min(1, 3.5 / d) * smooth(9.4, 11, v) * clamp(rb.sp / 2);
      const rv = (rollLP.run(brownL) * 1.6 + rollF.run(white(), 240 + 40 * Math.sin(v * 8), 0.5).bp * 0.12) * g * 0.5;
      const pan = clamp((rb.x - cp.x) / 4, -0.9, 0.9);
      dl += rv * (1 - pan); dr += rv * (1 + pan);
      const wt = v - (V_CAR + 0.55);
      if (wt > -0.4 && wt < 0.8) { const wv = whooshF.run(white(), 900 + 600 * Math.exp(-Math.abs(wt) * 4), 0.6).bp * Math.exp(-wt * wt * 10) * 0.18; dl += wv * 1.3; dr += wv * 0.6; }
    }
    // the tanker coming in (its diesel and tyres, louder for the second before it hits)
    { const dt = v - (V_TANKER - 1.4); if (dt > 0 && v < V_TANKER + 0.1) { const tv = tankLP.run(brownL) * 1.6 * smooth(0, 1.4, dt); dl += tv * 1.2; dr += tv * 0.8; } }
    // the tanker blows: a deep boom, a roar rolling out, crackle
    { const bt = v - V_BLAST; if (bt > -0.01 && bt < 4) {
      const bv = Math.sin(TAU * (28 + 40 * Math.exp(-Math.max(bt, 0) * 5)) * Math.max(bt, 0)) * env(bt, 0.01, 0.7) * 1.1 + blastLP.run(white()) * 3.0 * env(bt, 0.02, 1.2) + blastF.run(white(), 1400, 0.6).bp * 0.25 * env(bt, 0.01, 0.5);
      dl += bv * 1.1; dr += bv * 0.8; wet += bv * 0.35; } }
    // you land from the jump: two quick scuffs
    { const lt = v - 16.36; if (lt > 0 && lt < 0.3) { const lv = landF.run(white(), 380, 0.7).bp * (env(lt, 0.004, 0.05) + env(lt - 0.05, 0.004, 0.04)) * 0.35; l += lv; r += lv; } }
    // the signal's arm: metal on metal, then on the road
    for (const m of METAL) {
      const dt = v - m.t;
      if (dt < 0 || dt > 1.2) continue;
      m.ph += (m.f * (1 + 0.3 * Math.exp(-dt * 20))) / SR;
      const mv = (Math.sin(TAU * m.ph) * 0.35 + Math.sin(TAU * m.ph * 2.76) * 0.25 + m.f1.run(white(), m.f * 1.8, 0.4).bp * 0.5) * env(dt, 0.003, 0.22) * m.g * 0.6
        + Math.sin(TAU * (60 + 30 * Math.exp(-dt * 12)) * dt) * env(dt, 0.005, 0.15) * m.g * 0.5;
      dl += mv * (1 - m.pan) * 0.6; dr += mv * (1 + m.pan) * 0.6; wet += mv * 0.35;
    }
    // the burning fuel running at you: a crackling hiss that grows as its front nears
    if (v > V_FIRE + 0.5 && v < T_HIT + 0.2) {
      const ff = fuelFrontAt(v), cp = camAt(v), d = Math.max(3, Math.hypot(ff.x - cp.x, ff.z - cp.z));
      const crk = (R0() < 0.0009 ? 1 : 0) * (0.5 + R0());
      const fv = (flameF.run(white(), 1800 + 600 * Math.sin(v * 3), 0.5).bp * 0.08 + crk * 0.5) * Math.min(1, 9 / d) * smooth(V_FIRE + 0.5, V_FIRE + 3, v);
      dl += fv * 1.1; dr += fv * 0.8;
    }
    // --- the train: brakes from V_EVENT (far off at first), an air hiss as it stops ---
    {
      const tr = trainAt(v);
      if (v > V_EVENT && tr.sp > 0) {
        const near = smooth(-250, -40, tr.x), g = 0.012 * (0.25 + 0.75 * near) * clamp(tr.sp / 8);
        const sq = squealF.run(white(), 1500 + 250 * Math.sin(v * 2.1) + 30 * tr.sp, 0.06).bp * g;
        dl += sq * 0.8; dr += sq; wet += sq * 0.6;
      }
      const ht = v - V_TRAIN_STOP;
      if (ht > 0 && ht < 2.5) { const hs = hissF.run(white(), 3200, 0.8).bp * env(ht, 0.04, 0.6) * 0.05; dl += hs; dr += hs * 0.9; wet += hs * 0.5; }
    }
    // --- the tanker's fire: a whump, then a low roar ---
    {
      const dt = v - V_FIRE;
      if (dt > 0) {
        const wh = Math.sin(TAU * (36 + 20 * Math.exp(-dt * 6)) * dt) * env(dt, 0.03, 0.5) * 0.6 + fireF[0].run(white(), 300, 0.8).bp * env(dt, 0.05, 0.5) * 0.5;
        const roar = fireLP.run(white()) * 2.2 * smooth(0, 1.5, dt) * (0.8 + 0.2 * Math.sin(v * 5.3)) + fireF[1].run(white(), 500, 0.9).bp * 0.06 * smooth(0, 1.5, dt);
        l += wh + roar * 0.5; r += wh + roar * 0.45;
      }
    }
    // --- the traffic signal: a creak as it leans, a heavy metal thud as it lands ---
    {
      const dt = v - V_SIGNAL;
      if (dt > 0 && dt < 0.9) { const cr = creakF.run(white(), 380 + 140 * dt, 0.08).bp * env(dt, 0.08, 0.4) * 0.05; dl += cr; dr += cr * 0.7; }

    }
    // --- a low drone, rising toward the end; a deep hit on every beat; a riser into the white ---
    {
      const rise = smooth(V_JET, T_HIT, v);
      const dg = 0.05 * smooth(V_EVENT, V_EVENT + 3, v) * (0.5 + 0.9 * rise);
      const f0 = 55 * (1 + 0.12 * rise);
      ph[2] += f0 / SR; ph[3] += f0 * 1.5 / SR; ph[4] += f0 * 2.01 / SR;
      const dv = droneLP[0].run(saw(ph[2]) * 0.6 + saw(ph[3]) * 0.3 + saw(ph[4]) * 0.2) * dg;
      l += dv; r += droneLP[1].run(dv);
      for (const b of BEATS) {
        const dt = v - b.t;
        if (dt < 0 || dt > 2.2) continue;
        const hv = beatLP.run(Math.sin(TAU * b.root * dt * (1 + 0.5 * Math.exp(-dt * 8)))) * env(dt, 0.008, 0.5) * b.k * 0.5;
        l += hv; r += hv;
      }
      const rt = v - (T_HIT - 3.5);
      if (rt > 0 && v < T_HIT + 0.1) { const rv = riserF.run(white(), 300 + 3000 * smooth(0, 3.5, rt), 0.5).bp * 0.12 * smooth(0, 3.5, rt); l += rv; r += rv; }
      // the hit: a huge, soft-onset boom into the white
      const ht = v - T_HIT;
      if (ht > -0.02) { const bv = Math.sin(TAU * (34 + 30 * Math.exp(-Math.max(ht, 0) * 6)) * Math.max(ht, 0)) * env(ht + 0.02, 0.02, 0.9) * 1.1 + subLP.run(white()) * 2.5 * env(ht + 0.02, 0.02, 0.7); l += bv; r += bv; wet += bv * 0.2; }
    }
    // reverb for the distant things
    const rl = revL.run(wet + dl * 0.15), rr = revR.run(wet + dr * 0.15);
    L[n] = l + dl + rl * 0.5; R[n] = r + dr + rr * 0.5;
  }
  // the owner's clips: the gasp right as everyone goes (its silent head cut), set against the mix around it
  const clip = (name, ss, dur, at, vol) => {
    const file = path.join(ROOT, 'sfx', name);
    if (!fs.existsSync(file)) return;
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file, '-t', String(dur), '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
    const sc = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length >> 2);
    const len = sc.length >> 1, n0 = Math.round((at - T0) * SR);
    let mix = 0, own = 0;
    const h0 = Math.round((V_EVENT - 0.6 - T0) * SR), h1 = Math.round((V_EVENT - T0) * SR);
    for (let i = h0; i < h1; i++) mix += L[i] ** 2 + R[i] ** 2;
    mix /= h1 - h0;
    for (let i = 0; i < len; i++) own += sc[2 * i] ** 2 + sc[2 * i + 1] ** 2;
    own /= len;
    const g = vol * Math.sqrt(mix / own);
    for (let i = 0; i < len && n0 + i < N; i++) {
      const f = Math.min(1, i / (0.01 * SR), (len - i) / (0.08 * SR));
      L[n0 + i] += sc[2 * i] * g * f; R[n0 + i] += sc[2 * i + 1] * g * f;
    }
    console.log(`audio: ${name} at ${at}s, gain ${g.toFixed(2)}`);
  };
  clip('gasp.mp3', 0.21, 0.5, V_EVENT + 0.08, 1.6);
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
  console.log('wrote', makeSoundtrack(path.join(ROOT, 'out', 'soundtrack.wav')));
}
