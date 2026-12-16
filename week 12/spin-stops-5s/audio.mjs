// Procedural soundtrack for "What if Earth stopped spinning for 5 seconds?" (rework, Dec 9), synced to src/timeline.js's clock
// (normal speed for 1.2 s, the stop, slow motion easing off) and the hit times in src/layout.js (the picture's own numbers).
//   node audio.mjs  -> out/soundtrack.wav
// 0:00-0:01.2 the street at normal speed: traffic, the bus pulling away, the crowd, the train overhead. 0:01.2 THE STOP: a
// bang, the scream, every window bursting (a long cascade of glass). Then the roar of the ground streaming under you, which
// grows louder and higher as the slow motion eases off (it follows how fast the ground passes on screen), the grinding of
// every rim and belly on the road, people landing, and a crash for every hit: the island flips, the scooters, the market
// stalls, the bus's front, the train through the terminus wall and coming down, the bridge pier rushing past, the bollards,
// the cars and the coach bursting on the tower, a rising rush, and the last hit under the white.
// The owner's clips (sfx/, one voice at a time): the scream at the stop, "oh my god" at the train, "nooo" near the end.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, V_END, V_STOP, B, vOf, sOf, rateAt, speed, drift } from './src/timeline.js';
import { CARS, TRAIN_LEAVE, TRAIN_BRIDGE, STALL_HIT, SCOOT_HIT, BUS_HIT, COACH_HIT, PEOPLE, HEROES, POLES } from './src/layout.js';
import { planPerson } from './src/people.js';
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
for (const c of CARS) {
  if (c.hitS >= 5) continue;
  if (c.prom) { hit(vOf(c.hitS), 1.15, 0.45, 'bus'); hit(vOf(c.hitS) + 0.02, 0.6, 0.45, 'pole'); continue; }   // a van snaps its post
  const ahead = Math.max(5, -(c.z + drift(c.hitS, c.a, c.u0)));
  hit(vOf(c.hitS), clamp((c.tower ? 40 : 24) / (ahead + 15), 0.12, c.tower ? 0.9 : 0.6), Math.sign(c.x) * 0.5, 'car');
}
SCOOT_HIT.forEach((s) => hit(vOf(s), 0.25, 0.45, 'clank'));
STALL_HIT.forEach((s, i) => hit(vOf(s), 0.5 - i * 0.04, -0.35, 'wood'));
hit(vOf(BUS_HIT), 1.2, 0.6, 'bus');
TRAIN_LEAVE.forEach((s, i) => hit(vOf(s), 0.75, 0.55, 'metal'));
TRAIN_BRIDGE.forEach((s, i) => s < 5 && hit(vOf(s), 1.25 - 0.15 * i, 0.5, 'land'));      // the train cars smash into the road bridge
// people slammed into the street poles: a metal clang and a body thud each (the near ones loud, a cascade of far ones)
{
  const pl = [
    ...PEOPLE.map((p) => planPerson({ ...p, faceYaw: p.yaw + Math.PI, walkV: 0.9 + p.seed * 0.7 }, p.seed, { xr: p.xr, poles: POLES })),
    ...HEROES.map((h, i) => planPerson({ x: h.x, z: h.z, faceYaw: h.yaw + Math.PI, walkV: 0.9 + 0.15 * i, mu: 0.6, bounce: 0.5 + 0.1 * i }, 0.137 + i * 0.173, {
      xr: h.x > 0 ? [Math.max(1.3, h.x - 0.8), Math.min(5.4, h.x + 0.8)] : [Math.max(-2.4, h.x - 0.6), Math.min(-1.3, h.x + 0.6)], poles: POLES })),
  ];
  const ph = pl.map((a, i) => a.pole && a.pole.s < 5 ? { t: vOf(a.pole.s), near: i >= PEOPLE.length ? 1 : 0.45, x: a(a.pole.s).x } : null).filter(Boolean).sort((a, b) => a.t - b.t);
  let last = -9;
  for (const h of ph) { if (h.t - last < 0.07) continue; last = h.t; hit(h.t, 0.55 * h.near, clamp(h.x / 6, -0.8, 0.8), 'pole'); }
}
hit(vOf(COACH_HIT), 1.4, 0.4, 'bus');
const PIER = B.pier;                                  // the bridge pier rushing past (a huge low whoosh)
const POPS = Array.from({ length: 12 }, (_, i) => ({ t: V_STOP + 0.25 + 0.16 * i + 0.1 * Math.sin(i * 7.1), pan: Math.sin(i * 3.3) * 0.7, size: 0.35 + 0.25 * ((i * 0.37) % 1) }));
const THUDS = Array.from({ length: 10 }, (_, i) => ({ t: 8.1 + 0.18 * i + 0.12 * Math.sin(i * 5.7), pan: Math.sin(i * 2.1) * 0.6 }));

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(9401);
  const white = () => R0() * 2 - 1;
  const rumLP = [new OnePole(55), new OnePole(55)], rumF = [new SVF(), new SVF()];
  const howlF = [new SVF(), new SVF(), new SVF(), new SVF()], windF = [new SVF(), new SVF(), new SVF(), new SVF()], windLP = [new OnePole(160), new OnePole(160)], gustLP = new OnePole(0.5);
  const scrF = [new SVF(), new SVF(), new SVF()], scrE = new OnePole(6);
  const glassF = Array.from({ length: 4 }, () => new SVF());
  const hitF = HITS.map(() => new SVF()), hitF2 = HITS.map(() => new SVF()), hitLP = HITS.map(() => new OnePole(70)), hitPh = new Float64Array(HITS.length);
  const popLP = POPS.map(() => new OnePole(90)), thLP = THUDS.map(() => new OnePole(60));
  const cityLP = [new OnePole(300), new OnePole(300)], talkF = Array.from({ length: 6 }, () => new SVF()), talkE = Array.from({ length: 6 }, () => new OnePole(5));
  const busF = new SVF(), trainF = new SVF();
  const shriekF = [new SVF(), new SVF()], pierLP = new OnePole(60), pierF = new SVF();
  const riseF = [new SVF(), new SVF()], endLP = [new OnePole(45), new OnePole(45)], endF = new SVF(), bangLP = [new OnePole(50), new OnePole(50)], bangF = new SVF();
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(16);
  // glass grains: thousands of tiny pings, slowed (lower), spread over the first few seconds after the stop
  const GR = rng(77);
  const grains = Array.from({ length: 1100 }, () => ({ t: V_STOP + 0.05 + Math.pow(GR(), 1.6) * 3.4, f: 800 + GR() * 3400, pan: GR() * 2 - 1, a: 0.3 + GR() * 0.7, d: 0.03 + GR() * 0.14 }));
  grains.sort((a, b) => a.t - b.t);
  let gi = 0;
  const live = [];

  for (let n = 0; n < N; n++) {
    let v = Tt0 + n / SR;
    // (the lead-in before frame 0 is the street, as the loop's end fades into it)
    const vv = Math.max(v, 0);
    let l = 0, r = 0, wet = 0;
    const end = smooth(V_END - 0.02, V_END + 0.06, v);
    const mute = 1 - end;
    const pre = 1 - smooth(V_STOP - 0.02, V_STOP + 0.04, v);           // the street, before the stop
    const post = 1 - pre;
    // how fast the ground passes on screen (m per video s), 0..1 over the video
    const flow = v < V_STOP ? 0 : clamp(speed(sOf(v)) * rateAt(v) / 85, 0, 1.2);
    // --- the street at normal speed: traffic hum, a bus engine pulling away, voices, the train rumbling overhead ---
    if (pre > 0.001) {
      const hum = cityLP[0].run(white()) * 2.4, hum2 = cityLP[1].run(white()) * 2.4;
      ph[1] += (52 + 8 * Math.sin(v * 2)) / SR;
      const eng = Math.sin(6.2832 * ph[1]) * 0.12 + busF.run(white(), 180, 0.3).bp * 0.4;
      ph[2] += 41 / SR;
      const tr = trainF.run(white(), 260, 0.4).bp * 0.5 + Math.sin(6.2832 * ph[2]) * 0.08;
      let talk = 0;
      for (let q = 0; q < 6; q++) talk += talkF[q].run(white(), 420 + q * 260 + 120 * Math.sin(v * (1.3 + q * 0.4)), 0.25).bp * talkE[q].run(Math.max(0, Math.sin(v * (2.6 + q * 0.8) + q)) );
      l += (hum * 0.12 + eng * 0.5 + tr * 0.25 + talk * 0.05) * pre; r += (hum2 * 0.12 + eng * 0.8 + tr * 0.5 + talk * 0.05) * pre;
    }
    // --- THE STOP: a bang the size of the city ---
    {
      const d = v - V_STOP;
      if (d > -0.01 && d < 4) {
        const e = env(d, 0.003, 0.7), tail = env(d, 0.05, 1.6);
        ph[3] += (34 + 40 * Math.exp(-Math.max(d, 0) * 3)) / SR;
        const b = Math.sin(6.2832 * ph[3]) * e * 0.9 + bangLP[0].run(white()) * 10 * (e + 0.4 * tail) + bangF.run(white(), 900 * Math.exp(-Math.max(d, 0) * 4) + 150, 0.5).bp * env(d, 0.002, 0.15) * 0.8;
        const b2 = Math.sin(6.2832 * ph[3]) * e * 0.9 + bangLP[1].run(white()) * 10 * (e + 0.4 * tail);
        l += b; r += b2; wet += b * 0.3;
      }
    }
    // --- the ground streaming under you: a deep rush that grows and climbs as the slow motion eases off ---
    {
      const g = post * mute * (0.55 + 0.75 * Math.pow(flow, 0.8));
      const fc = 120 + 220 * flow;
      const a = rumLP[0].run(white()) * 5.5 + rumF[0].run(white(), fc + 30 * Math.sin(v * 0.8), 0.6).bp * (0.5 + 0.6 * flow);
      const b = rumLP[1].run(white()) * 5.5 + rumF[1].run(white(), fc * 1.07 + 30 * Math.sin(v * 0.7 + 1), 0.6).bp * (0.5 + 0.6 * flow);
      ph[0] += (28 + 18 * flow) / SR;
      const sub = Math.sin(6.2832 * ph[0]) * 0.12;
      l += (a + sub) * 0.4 * g; r += (b + sub) * 0.4 * g; wet += a * 0.05 * g;
    }
    // --- the sky hitting the stopped city: a broad roar with booming swells ---
    {
      const g = post * smooth(V_STOP, V_STOP + 1.5, vv) * (0.75 + 0.45 * flow) * mute;
      const gust = 0.7 + 0.6 * gustLP.run(white() * 7);
      const w = white(), fc = 240 + 160 * flow + 70 * Math.sin(v * 0.45);
      const a = windF[0].run(w, fc, 0.4).bp * 0.5 + windF[1].run(w, fc * 2.7, 0.7).bp * 0.15 + windLP[0].run(white()) * 2.2;
      const b = windF[2].run(white(), fc * 1.06, 0.4).bp * 0.5 + windF[3].run(w, fc * 2.4, 0.7).bp * 0.15 + windLP[1].run(white()) * 2.2;
      const buff = 0.75 + 0.25 * Math.sin(6.2832 * (9 + 5 * flow) * v + 2 * Math.sin(v * 3.1));     // the wind buffeting you
      l += a * g * gust * buff * 1.0; r += b * g * gust * buff * 1.0; wet += a * g * 0.1;
      // the howl: whistles round every corner, lamp post and railing, bending in pitch as the gusts swell
      let hl = 0, hr = 0;
      for (let q = 0; q < 4; q++) {
        const f0 = [480, 690, 1020, 1460][q] * (0.85 + 0.35 * flow) * (1 + 0.12 * Math.sin(v * (0.7 + 0.37 * q) + q * 2) + 0.08 * gustLP.y);
        const hv = howlF[q].run(white(), f0, 0.025).bp * (0.6 + 0.4 * Math.sin(v * (0.9 + 0.5 * q) + q));
        if (q % 2) hr += hv; else hl += hv;
      }
      const hg = g * (0.35 + 0.65 * Math.min(1, flow)) * gust * 0.4;
      l += (hl + hr * 0.4) * hg; r += (hr + hl * 0.4) * hg; wet += (hl + hr) * hg * 0.3;
    }
    // --- rims, bellies and the bus's side grinding on the road ---
    {
      const g = smooth(V_STOP + 1, V_STOP + 3, vv) * (0.75 + 0.25 * Math.sin(v * 1.3)) * mute;
      if (g > 0.001) {
        const amp = 0.6 + 0.8 * scrE.run(Math.max(0, white()) * 2);
        const w = white();
        const x = scrF[0].run(w, 1700 + 300 * Math.sin(v * 2.1) + 600 * flow, 0.08).bp * 0.35 + scrF[1].run(w, 2900 + 400 * Math.sin(v * 1.6), 0.1).bp * 0.18 + scrF[2].run(white(), 700, 0.3).bp * 0.3;
        l += x * g * amp * 0.05; r += x * g * amp * 0.045; wet += x * g * 0.02;
      }
    }
    // --- every window at once: a crack, then a long slowed cascade of glass ---
    {
      const d = v - V_STOP - 0.05;
      if (d > -0.01 && d < 4) {
        const cr = glassF[0].run(white(), 1500, 0.7).bp * env(d + 0.01, 0.012, 0.3) * 0.4;
        const body = glassF[1].run(white(), 4800, 0.5).bp * env(d, 0.08, 1.4) * 0.22;
        l += cr + body; r += cr * 0.95 + body; wet += (cr + body) * 0.5;
      }
      while (gi < grains.length && grains[gi].t <= v) live.push({ ...grains[gi++], ph: 0, age: 0 });
      for (let k = live.length - 1; k >= 0; k--) {
        const g = live[k];
        g.age += 1 / SR; g.ph += g.f / SR;
        const e = Math.min(1, g.age / 0.002) * Math.exp(-g.age / g.d);
        const x = Math.sin(6.2832 * g.ph) * e * g.a * 0.03;
        l += x * (1 - g.pan) * 0.7; r += x * (1 + g.pan) * 0.7; wet += x * 0.6;
        if (g.age > g.d * 6) live.splice(k, 1);
      }
    }
    // --- tyres bursting: low pops ---
    POPS.forEach((p, i) => {
      const d = v - p.t;
      if (d > -0.01 && d < 0.6) { const e = env(d, 0.003, 0.08); const x = popLP[i].run(white()) * 14 * e * p.size + Math.sin(6.2832 * 60 * d) * e * 0.3 * p.size; l += x * (1 - p.pan * 0.6); r += x * (1 + p.pan * 0.6); wet += x * 0.3; }
    });
    // --- people landing on the road: soft, heavy thuds ---
    THUDS.forEach((p, i) => {
      const d = v - p.t;
      if (d > -0.01 && d < 0.8) { const e = env(d, 0.008, 0.14); const x = thLP[i].run(white()) * 10 * e + Math.sin(6.2832 * 48 * d) * e * 0.25; l += x * 0.32 * (1 - p.pan * 0.5); r += x * 0.32 * (1 + p.pan * 0.5); wet += x * 0.15; }
    });
    // --- the hits ---
    HITS.forEach((h, i) => {
      const d = v - h.t;
      if (d < -0.05 || d > 5) return;
      const pl = 1 - h.pan * 0.6, pr = 1 + h.pan * 0.6;
      const big = h.kind === 'bus' || h.kind === 'land';
      const e = env(d + 0.004, 0.004, big ? 0.55 : 0.32), tail = env(d - 0.05, 0.08, big ? 1.6 : 0.8);
      hitPh[i] += (big ? 36 : 52) * (1 + 0.8 * Math.exp(-Math.max(d, 0) * 4)) / 48000;
      const boom = Math.sin(6.2832 * hitPh[i]) * e * 0.55 + hitLP[i].run(white()) * 7 * e;
      const fc = h.kind === 'wood' ? 700 : h.kind === 'clank' || h.kind === 'pole' ? 2200 : 1100;
      if (h.kind === 'pole' && d > 0) { const ring = (Math.sin(6.2832 * 612 * d) * 0.6 + Math.sin(6.2832 * 1544 * d) * 0.35 + Math.sin(6.2832 * 2731 * d) * 0.2) * env(d, 0.002, 0.35) * h.size * 0.5; l += ring * pl; r += ring * pr; wet += ring * 0.4; }
      const crunch = hitF[i].run(white(), fc * (0.6 + 0.4 * Math.abs(Math.sin(d * 31))), 0.45).bp * (env(d, 0.012, big ? 0.6 : 0.3) + 0.3 * tail) * 0.55;
      const deb = hitF2[i].run(white(), 2600 + 800 * Math.sin(d * 17), 0.6).bp * tail * (big ? 0.3 : 0.12) * (0.5 + 0.5 * Math.max(0, Math.sin(d * 47)));
      const x = (boom * (h.kind === 'clank' ? 0.2 : 1) + crunch + deb) * h.size * 0.7;
      l += x * pl; r += x * pr; wet += x * 0.45;
    });
    // --- the train's wheels screaming on the rails before the wall ---
    {
      const a = smooth(B.train - 2.5, B.train - 0.1, vv) * (1 - smooth(B.train + 1.2, B.train + 2.4, vv)) * mute;
      if (a > 0.001) {
        const fc = 1500 + 300 * Math.sin(v * 9) + 200 * Math.sin(v * 23);
        const x = shriekF[0].run(white(), fc, 0.03).bp * 0.35 + shriekF[1].run(white(), fc * 1.52, 0.04).bp * 0.15;
        l += x * a * 0.12; r += x * a * 0.2; wet += x * a * 0.12;
      }
    }
    // --- the bridge pier rushing past inches away: a huge, low whoosh ---
    {
      const d = v - PIER;
      if (d > -0.6 && d < 1.2) {
        const a = Math.exp(-(d * d) / 0.02) * 1.0 + env(d, 0.01, 0.4) * 0.5;
        const x = pierLP.run(white()) * 9 * a + pierF.run(white(), 300 + 900 * Math.exp(-d * d / 0.01), 0.5).bp * 0.6 * a;
        l += x * 0.5; r += x * 0.35; wet += x * 0.2;
      }
    }
    // --- the last seconds: a rush climbing toward the hit; then the hit under the white ---
    {
      const g = Math.pow(smooth(38, 44.9, vv), 1.6) * mute;
      if (g > 0.001) {
        const fc = 250 + 1600 * Math.pow(smooth(38, 45, vv), 2);
        const a = riseF[0].run(white(), fc, 0.3).bp * 0.18 * g, b = riseF[1].run(white(), fc * 1.04, 0.3).bp * 0.18 * g;
        l += a; r += b; wet += a * 0.4;
      }
      const d2 = v - V_END;
      if (d2 > -0.02 && d2 < 3) {
        const e = env(d2 + 0.02, 0.005, 0.8);
        ph[11] += (34 + 30 * Math.exp(-Math.max(d2, 0) * 3)) / SR;
        const bv = Math.sin(6.2832 * ph[11]) * e * 0.9 + endLP[0].run(white()) * 12 * e + endF.run(white(), 900 * Math.exp(-Math.max(d2, 0) * 3) + 200, 0.5).bp * env(d2, 0.003, 0.2) * 0.7;
        const br = Math.sin(6.2832 * ph[11]) * e * 0.9 + endLP[1].run(white()) * 12 * e;
        l += bv; r += br; wet += bv * 0.3;
      }
    }
    const rl = revL.run(wet * 0.45), rr = revR.run(wet * 0.45);
    L[n] = l + rl * 0.9; R[n] = r + rr * 0.9;
    void v;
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
  clip('scream.mp3', 0.08, 2.4, V_STOP + 0.04, 0.6, V_STOP, V_STOP + 2.5);
  clip('omg.mp3', 0.0, 0.9, B.train + 0.6, 0.55, B.train, B.train + 2.5);
  clip('nooo.mp3', 0.13, 2.6, 41.4, 0.45, 40.5, 43.5);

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
  const gn = 0.89 / peak; if (process.env.SND_DBG) console.log("peak", peak.toFixed(2));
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
