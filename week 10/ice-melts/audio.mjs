// Procedural soundtrack for "What if all the ice on Earth melted in one day?", synced to src/timeline.js (video clock).
//   node audio.mjs  -> out/soundtrack.wav
// What you hear: the flooded avenue far below (a river's rush, car alarms and horns that die as the cars go down, voices from
// the street), your neighbour's scream in the first second (sfx/scream.mp3), each glass front bursting in (a rush and a spray
// of glass, the last one nearest), the power dying (an arc's buzz for every flash coming up the avenue, then the city's hum
// gone), outboard motors, the ferry grinding into the side street, a soft swallow as each roof goes under. The rush deepens
// into open sea: slow surging waves, wind. The ship's horn, far and small at first, deeper and louder each time; its hull's
// rumble; spray slapping the wall below you, then over the rail; the bow wave's roar across the roof and the hit.
// Under it a low drone that rises to the end. The loop: under the white the flooded street starts again.
// Every onset is soft (8 ms+): no clacks.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, LOOP, T_SWITCH, HITS, V_LOBBY, V_BUSHIT, V_POWER, POWER_RUN, V_SINK0, V_SINK1, V_BOATS, V_FERRY, V_WAVES, V_BRIDGE, V_REAL, V_SPILL, V_SURGE, T_HIT,
  floorsAt, vAtLevel } from './src/timeline.js';
import { shipAt, boatAt, BOATS, heliAt } from './src/floaters.js';
import { FLASHES, RAIL_SPRAY } from './src/events.js';
import { PATHS } from './src/people.js';
import { byTag } from './src/layout.js';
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
  const R0 = rng(7741);
  const white = () => R0() * 2 - 1;

  // car alarms and horns down in the avenue: each dies when its car goes under
  const ALARMS = Array.from({ length: 6 }, (_, i) => ({ f0: 560 + 150 * i, rate: 1.3 + 0.4 * i, pan: -0.6 + 0.24 * i, die: V_SINK0 + (i / 6) * (V_SINK1 - V_SINK0), ph: 0, lp: new OnePole(1700), g: 0.0065 }));
  const HORNS = [{ t: -0.7, f: 410, d: 0.5 }, { t: 0.5, f: 370, d: 0.35 }, { t: 1.6, f: 440, d: 0.8 }, { t: 2.9, f: 330, d: 0.4 }].map((h) => ({ ...h, ph: 0, lp: new OnePole(1500) }));
  const BURSTS = [...V_LOBBY, V_BUSHIT].map((t, i) => ({ t, g: [0.2, 0.25, 0.3, 0.4, 1.0, 0.9][i], pan: [0.2, -0.2, 0.3, -0.3, -0.45, 0.45][i], f: new SVF(), f2: new SVF() }));
  const ZAPS = FLASHES.filter((f) => !f.far).map((f, i) => ({ t: f.t, g: clamp(70 / Math.hypot(f.x - 5, f.z - 7), 0.12, 1), pan: clamp(f.x / 30, -0.8, 0.8), f: new SVF(), ph: 0, i }));
  const ROOFS = ['hall', 'A5', 'R1', 'A8', 'R2', 'R3', 'A13'].map((tag, i) => ({ t: vAtLevel(byTag(tag).h), pan: byTag(tag).x < 0 ? -0.4 : 0.5, f: new SVF(), lp: new OnePole(140), i }));
  // the ship's horn: [time, length]; loudness follows its distance
  const BLASTS = [[26.6, 1.5], [33.4, 1.4], [38.7, 1.3], [41.6, 1.5], [43.9, 1.9]];
  const SLAPS = [...RAIL_SPRAY.map(([t, x, k]) => ({ t, k: k * 0.8 })), { t: V_SPILL, k: 0.9 }, { t: V_SPILL + 0.7, k: 1.1 }].map((s) => ({ ...s, f: new SVF(), lp: new OnePole(240) }));
  // the neighbours' running feet on the paving (the planner's own footfalls)
  const FEET = [];
  PATHS.forEach((p, i) => { if (i === 0) return; for (const [, , te, x, z, kind] of p.STEPS) if ((kind === 'run' || kind === 'walk') && te > 26 && z < 8.5) FEET.push({ t: te, f: 95 + 40 * R0(), g: kind === 'run' ? 0.05 : 0.02, pan: clamp((x - 5) / 4, -0.8, 0.8), ph: 0 }); });
  const BEATS = HITS.map((t, n) => ({ t, k: t === V_SURGE ? 0.9 : t === V_POWER ? 0.75 : t === V_FERRY ? 0.7 : 0.4, root: 54 * Math.pow(2, -n / 30) }));

  const rushF = [new SVF(), new SVF()], rushLP = [new OnePole(500), new OnePole(520)], seaLP = [new OnePole(170), new OnePole(190)], seaF = [new SVF(), new SVF()];
  const windF = [new SVF(), new SVF()], humLP = new OnePole(300);
  const talkF = Array.from({ length: 6 }, () => new SVF()), talkE = Array.from({ length: 6 }, () => new OnePole(3));
  const heliLP = new OnePole(260), heliF = new SVF();
  const motF = [new SVF(), new SVF(), new SVF()], ferryF = [new SVF(), new SVF()], ferryLP = new OnePole(90);
  const hornLP = [new OnePole(420), new OnePole(420)], shipLP = [new OnePole(70), new OnePole(80)], shipF = new SVF();
  const surgeF = [new SVF(), new SVF()], surgeLP = new OnePole(200), hitLP = new OnePole(90), hitF = new SVF(), bridgeLP = new OnePole(60);
  const droneLP = [new OnePole(300), new OnePole(300)], beatLP = new OnePole(120), riserF = new SVF(), pdLP = new OnePole(900);
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(32);
  let brownL = 0, brownR = 0;

  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    const wL = white(), wR = white();
    brownL = clamp(brownL + wL * 0.02, -1, 1) * 0.998;
    brownR = clamp(brownR + wR * 0.02, -1, 1) * 0.998;
    const fl = floorsAt(Math.max(v, 0)), deep = smooth(2, 11, fl), near = smooth(13, 20, fl);      // how far up the sea is
    const real = smooth(V_REAL - 0.3, V_REAL + 0.4, v);
    // --- the water: a river's rush in the street far below, deepening into open sea with slow surges, nearer every floor ---
    {
      const surge = 0.75 + 0.25 * Math.sin(v * 1.9) * Math.sin(v * 0.63 + 1) + 0.2 * smooth(V_WAVES - 2, V_WAVES + 5, v) * Math.sin(v * 2.6 + Math.sin(v * 0.9));
      const rg = (0.1 + 0.04 * smooth(0, 4, v) + 0.14 * smooth(-0.6, 1.9, v) * (1 - smooth(2.2, 3.6, v))) * (1 - 0.55 * deep) * (0.9 + 0.1 * Math.sin(v * 5.1));   // (+ the front sweeping up the avenue)
      l += rushLP[0].run(rushF[0].run(wL, 700 + 200 * Math.sin(v * 0.4), 0.9).bp) * rg * 6; r += rushLP[1].run(rushF[1].run(wR, 760 + 180 * Math.sin(v * 0.33 + 2), 0.9).bp) * rg * 6;
      const sg = (0.55 * deep + 0.9 * near) * surge * (1 - 0.25 * real);
      l += (seaLP[0].run(wL) * 2.6 + seaF[0].run(wL, 520 + 260 * near, 1.1).bp * 0.11 * (0.4 + near)) * sg; r += (seaLP[1].run(wR) * 2.6 + seaF[1].run(wR, 560 + 240 * near, 1.1).bp * 0.11 * (0.4 + near)) * sg;
      const wind = 0.012 + 0.03 * smooth(V_WAVES - 4, 40, v);
      l += windF[0].run(wL, 420 + 180 * Math.sin(v * 0.23), 0.7).bp * wind; r += windF[1].run(wR, 480 + 160 * Math.sin(v * 0.19 + 1), 0.7).bp * wind;
    }
    // --- the city while it still has power: a low hum, voices from the street, alarms, horns ---
    {
      const pw = 1 - smooth(V_POWER, V_POWER + POWER_RUN, v);
      ph[0] += 100 / SR;
      const hum = humLP.run(saw(ph[0]) * 0.5 + Math.sin(TAU * ph[0] * 2) * 0.5) * 0.012 * pw;
      l += hum; r += hum;
      // the hum dropping out: a short falling tone as the grid goes
      const pt = v - V_POWER;
      if (pt > 0 && pt < 1.8) { ph[1] += (240 * Math.exp(-pt * 1.6) + 40) / SR; const pv = pdLP.run(saw(ph[1])) * 0.03 * env(pt, 0.05, 0.7); l += pv; r += pv; wet += pv; }
      let cv = 0;
      for (let q = 0; q < 6; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.6 + q * 0.8) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), 500 + q * 190 + 90 * Math.sin(v * (1.3 + q * 0.3)), 0.22).bp * amp;
      }
      const talk = (1 - smooth(1.5, 4.5, v)) * 0.022;
      dl += cv * talk; dr += cv * talk * 0.9; wet += cv * talk * 1.5;
    }
    for (const a of ALARMS) {
      if (v > a.die + 0.5) continue;
      const f = a.f0 * (1 + 0.25 * Math.sign(Math.sin(TAU * a.rate * v + a.pan * 9)));
      a.ph += f / SR;
      const av = a.lp.run(saw(a.ph)) * a.g * (1 - smooth(a.die, a.die + 0.5, v));
      dl += av * (1 - a.pan) * 0.5; dr += av * (1 + a.pan) * 0.5; wet += av * 0.9;
    }
    for (const h of HORNS) {
      const dt = v - h.t;
      if (dt < 0 || dt > h.d + 0.1) continue;
      h.ph += h.f / SR;
      const hv = h.lp.run(saw(h.ph) * 0.6 + saw(h.ph * 1.26) * 0.4) * 0.014 * smooth(0, 0.02, dt) * (1 - smooth(h.d, h.d + 0.08, dt));
      dl += hv; dr += hv * 0.7; wet += hv * 0.9;
    }
    // --- the glass fronts: a rush of water and a spray of glass, nearer each time ---
    for (const b of BURSTS) {
      const dt = v - b.t;
      if (dt < 0 || dt > 1.6) continue;
      const rush = b.f.run(white(), 500 + 900 * Math.exp(-dt * 3), 0.8).bp * env(dt, 0.03, 0.45) * 0.5;
      const glass = b.f2.run(white(), 5200 + 1500 * Math.sin(dt * 31), 0.45).bp * env(dt - 0.02, 0.025, 0.3) * 0.16;
      const thump = Math.sin(TAU * (52 + 30 * Math.exp(-dt * 9)) * dt) * env(dt, 0.01, 0.2) * 0.5;
      const bv = (rush + glass + thump) * b.g * 0.5;
      dl += bv * (1 - b.pan); dr += bv * (1 + b.pan); wet += bv * 0.7;
    }
    // --- the power dying: each arc a buzzing crackle (mains hum torn up), louder as they come up the avenue ---
    for (const z of ZAPS) {
      const dt = v - z.t;
      if (dt < 0 || dt > 0.5) continue;
      z.ph += 100 / SR;
      const buzz = (0.55 + 0.45 * Math.sin(TAU * z.ph)) * z.f.run(white(), 1900 + 700 * Math.sin(dt * 60 + z.i), 0.5).bp;
      const zv = buzz * env(dt, 0.012, 0.11) * 0.17 * z.g + Math.sin(TAU * 70 * dt) * env(dt, 0.008, 0.1) * 0.25 * z.g;
      dl += zv * (1 - z.pan); dr += zv * (1 + z.pan); wet += zv * 0.5;
    }
    // --- outboard motors: the rescue boats ---
    for (let bi = 0; bi < 3; bi++) {
      const b = boatAt([3, 4, 0][bi], Math.max(v, 0));
      if (!b.on || b.speed < 1) continue;
      const d = Math.hypot(b.x - 5, b.z - 7, 60 - Math.min(fl, 18) * 3.2);
      ph[4 + bi] += (92 + 14 * bi + 2.2 * b.speed) / SR;
      const mv = motF[bi].run(saw(ph[4 + bi]) + 0.3 * white(), 700 + 20 * b.speed, 0.6).bp * clamp(b.speed / 30) * Math.min(1, 60 / d) * 0.03;
      const pan = clamp(b.x / 40, -0.8, 0.8);
      dl += mv * (1 - pan); dr += mv * (1 + pan); wet += mv * 0.4;
    }
    // --- the helicopter: the blades' beat and a turbine's whine, loud as it passes low over your heads ---
    {
      const hl = heliAt(v);
      if (hl) {
        const d = Math.hypot(hl.x - 5, hl.y - 68, hl.z - 7), g = Math.min(1, 34 / d) * smooth(20.2, 21.5, v) * (1 - smooth(28.5, 28.9, v));
        ph[20] += 21.5 / SR;
        const beat = Math.pow(0.5 + 0.5 * Math.sin(TAU * ph[20]), 3);
        const hv = (heliLP.run(white()) * 2.4 * beat + heliF.run(white(), 1700, 0.25).bp * 0.07) * g * 0.5;
        const pan = clamp((hl.x - 5) / 60, -0.7, 0.7);
        dl += hv * (1 - pan); dr += hv * (1 + pan); wet += hv * 0.3;
      }
    }
    // --- the ferry: a deep crunch and a long steel groan as it jams between the buildings ---
    {
      const dt = v - V_FERRY;
      if (dt > -0.02 && dt < 3.2) {
        const t = Math.max(dt, 0);
        ph[8] += (58 + 16 * Math.sin(t * 2.2) + 30 * Math.exp(-t * 3)) / SR;
        const groan = ferryF[0].run(saw(ph[8]), 240 + 120 * Math.sin(t * 3.1), 0.25).bp * env(t, 0.05, 1.1) * 0.22;
        const crunch = ferryF[1].run(white(), 600 + 700 * Math.exp(-t * 5), 0.7).bp * env(t, 0.01, 0.25) * 0.4 + ferryLP.run(white()) * 2.2 * env(t, 0.015, 0.4);
        const fv = (groan + crunch) * 0.4;
        dl += fv * 1.25; dr += fv * 0.8; wet += fv * 0.6;
      }
    }
    // --- a roof going under: a soft swallow ---
    for (const rf of ROOFS) {
      const dt = v - rf.t + 0.3;
      if (dt < 0 || dt > 1.6) continue;
      const sv = (rf.lp.run(white()) * 1.6 + rf.f.run(white(), 420 - 180 * dt, 0.9).bp * 0.12) * Math.sin(Math.PI * clamp(dt / 1.6)) ** 2 * 0.22;
      dl += sv * (1 - rf.pan); dr += sv * (1 + rf.pan); wet += sv * 0.5;
    }
    // --- the bridge: a far, deep rumble as the sea breaks over its road ---
    { const dt = v - V_BRIDGE + 0.6; if (dt > 0 && dt < 3) { const bv = bridgeLP.run(white()) * 3.0 * Math.sin(Math.PI * dt / 3) ** 2 * 0.3; l += bv; r += bv; wet += bv * 0.5; } }
    // --- the ship: its horn (deeper and louder each time), the hull's rumble growing with every metre ---
    {
      const sh = shipAt(Math.max(v, 0)), d = sh.dBow > 5000 ? Math.hypot(sh.x - 5, sh.z) : sh.dBow + 30;
      for (let k = 0; k < BLASTS.length; k++) {
        const [t, len] = BLASTS[k], dt = v - t;
        if (dt < 0 || dt > len + 0.4) continue;
        ph[10] += 87 / SR; ph[11] += 130.5 / SR; ph[12] += 174.6 / SR;
        const hv = saw(ph[10]) * 0.5 + saw(ph[11]) * 0.35 + saw(ph[12]) * 0.2;
        const g = clamp(26 / Math.sqrt(d), 0.6, 4.2) * 0.03 * smooth(0, 0.12, dt) * (1 - smooth(len, len + 0.35, dt));
        const hl = hornLP[0].run(hv) * g, hr = hornLP[1].run(hv * 0.97) * g;
        dl += hl; dr += hr; wet += (hl + hr) * (0.9 - 0.5 * smooth(400, 40, d));
      }
      if (v > 30) {
        const g = clamp(34 / d, 0, 1.6) * smooth(30, 34, v);
        const rv = shipLP[0].run(wL) * 3.2 + shipF.run(white(), 150 + 40 * Math.sin(v * 3), 0.5).bp * 0.25;
        l += rv * g * 0.5; r += (shipLP[1].run(wR) * 3.2) * g * 0.5 + rv * g * 0.1;
      }
    }
    // --- water against the wall below you and over the rail: slaps, then the slops over the kerb ---
    for (const sp of SLAPS) {
      const dt = v - sp.t;
      if (dt < -0.05 || dt > 1.3) continue;
      const t = Math.max(dt, 0);
      const sv = (sp.f.run(white(), 1500 + 1300 * Math.exp(-t * 4), 0.9).bp * 0.3 + sp.lp.run(white()) * 1.4) * env(t, 0.03, 0.35) * 0.3 * sp.k;
      dl += sv; dr += sv * 0.9; wet += sv * 0.3;
    }
    // --- the bow wave over the roof: a roar that does not let up, then the hit ---
    {
      const dt = v - V_SURGE;
      if (dt > -0.3 && v < T_HIT + 0.5) {
        const k = smooth(-0.3, 0.5, dt) * (1 + 0.8 * smooth(T_HIT - 1, T_HIT, v));
        const sv = (surgeF[0].run(wL, 900 + 300 * Math.sin(v * 7), 1.2).bp * 0.22 + surgeLP.run(wR) * 1.7) * k * 0.45;
        l += sv; r += sv * 0.95 + surgeF[1].run(wR, 1300, 1.2).bp * 0.08 * k;
      }
    }
    for (const f of FEET) {
      const dt = v - f.t;
      if (dt < 0 || dt > 0.12) continue;
      f.ph += f.f / SR;
      const fv = Math.sin(TAU * f.ph) * env(dt, 0.008, 0.03) * f.g;
      l += fv * (1 - f.pan); r += fv * (1 + f.pan);
    }
    // --- a low drone, rising toward the end; a deep hit on every beat; a riser into the white; the hit itself ---
    {
      const rise = smooth(20, T_HIT, v);
      const dg = 0.045 * smooth(0.5, 4, v) * (0.5 + 0.9 * rise);
      const f0 = 55 * (1 + 0.12 * rise);
      ph[14] += f0 / SR; ph[15] += f0 * 1.5 / SR; ph[16] += f0 * 2.01 / SR;
      const dv = droneLP[0].run(saw(ph[14]) * 0.6 + saw(ph[15]) * 0.3 + saw(ph[16]) * 0.2) * dg;
      l += dv; r += droneLP[1].run(dv);
      for (const b of BEATS) {
        const dt = v - b.t;
        if (dt < 0 || dt > 2.2) continue;
        const hv = beatLP.run(Math.sin(TAU * b.root * dt * (1 + 0.5 * Math.exp(-dt * 8)))) * env(dt, 0.008, 0.5) * b.k * 0.5;
        l += hv; r += hv;
      }
      const rt = v - (T_HIT - 3.4);
      if (rt > 0 && v < T_HIT + 0.1) { const rv = riserF.run(white(), 300 + 3000 * smooth(0, 3.4, rt), 0.5).bp * 0.1 * smooth(0, 3.4, rt); l += rv; r += rv; }
      const ht = v - T_HIT;
      if (ht > -0.02) {
        const t = Math.max(ht, 0);
        const bv = Math.sin(TAU * (32 + 30 * Math.exp(-t * 6)) * t) * env(ht + 0.02, 0.02, 0.9) * 1.1 + hitLP.run(white()) * 2.6 * env(ht + 0.02, 0.02, 0.7)
          + hitF.run(white(), 380 + 200 * Math.sin(t * 9), 0.15).bp * 0.3 * env(ht + 0.02, 0.03, 0.6);
        l += bv; r += bv; wet += bv * 0.2;
      }
    }
    const rl = revL.run(wet + dl * 0.15), rr = revR.run(wet + dr * 0.15);
    L[n] = l + dl + rl * 0.5; R[n] = r + dr + rr * 0.5;
  }
  // the owner's clips, one voice at a time, each set against the mix around it: the scream as the video opens, a gasp when the
  // nearest glass front goes, the scream again as the bow wave comes over the rail
  const clip = (name, ss, dur, at, vol, rate = 1) => {
    const file = path.join(ROOT, 'sfx', name);
    if (!fs.existsSync(file)) { console.log(`audio: ${name} missing`); return; }
    const af = rate === 1 ? [] : ['-af', `asetrate=${Math.round(44100 * rate)},aresample=${SR}`];      // (only the 44.1 kHz scream is re-pitched)
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file, '-t', String(dur), ...af, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
    const sc = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length >> 2);
    const len = sc.length >> 1, n0 = Math.round((at - T0) * SR);
    let mix = 0, own = 0;
    const h0 = Math.max(0, n0 - Math.round(0.5 * SR)), h1 = n0 + len;
    for (let i = h0; i < h1 && i < N; i++) mix += L[i] ** 2 + R[i] ** 2;
    mix /= h1 - h0;
    for (let i = 0; i < len; i++) own += sc[2 * i] ** 2 + sc[2 * i + 1] ** 2;
    own /= len;
    void mix;
    const g = vol * 0.085 / Math.sqrt(own);                       // (a set loudness: the bed under the first scream is quiet)
    for (let i = 0; i < len && n0 + i < N; i++) {
      const f = Math.min(1, i / (0.012 * SR), (len - i) / (0.15 * SR));
      L[n0 + i] += sc[2 * i] * g * f; R[n0 + i] += sc[2 * i + 1] * g * f;
    }
    console.log(`audio: ${name} at ${at}s, gain ${g.toFixed(2)}`);
  };
  clip('scream.mp3', 0.0, 1.9, 0.04, 1.25);
  clip('gasp.mp3', 0, 1.0, V_LOBBY[4] + 0.08, 0.75);
  clip('omg.mp3', 0, 0.9, V_FERRY + 0.25, 0.85);
  clip('scream.mp3', 0.0, 1.6, V_SURGE + 0.05, 1.5, 0.94);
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
void BOATS; void V_BOATS;
