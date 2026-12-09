// Procedural soundtrack for "What if Jupiter crashed into Earth?" (built on mars-hits'), synced to src/timeline.js (B, HITS, T_END).
//   node audio.mjs  -> out/soundtrack.wav
// The bed: the crowd shouting (swelling with the danger) and a deep drone of two notes a fifth apart that climbs and thickens
// as Jupiter comes in. On top, in order: the harbour running out (a sucking, rushing hiss), the first jolt (a deep shake, the
// cafe's glass bursting and raining), the crane going over (a long crash into the mud), the ring's meteors (whooshes, far thuds),
// the burst overhead and its pieces in the mud (booms), the blackout (transformers popping), the second quake (the cafe
// folding), the pull (chairs scraping, the police car crashing into the harbour), the tower breaking far off, the burning sky
// (a roar that grows to the end with fire crackling in it; in the slow motion it drops and stretches), a final boom into the
// white. The owner's clips (sfx/, one voice at a time): the scream on frame 0, a gasp at the burst, "oh my god" as it hits the
// Earth, "nooo" as the fire comes down.
// Every onset is soft (4 ms+), no clicks. The loop: the last 0.4 s fades over into the lead-in of frame 0.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, V_SLOW, B, HITS } from './src/timeline.js';
const V_HIT = T_END, V_LIN0 = T_END - 3.4;
import { CAM0 } from './src/layout.js';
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

// ---- the events (video seconds) ----
const HIT_D = HITS.map((h) => Math.hypot(h.x - CAM0.x, h.z - CAM0.z));
const FARHITS = (() => { const r = rng(515); return Array.from({ length: 46 }, () => ({ t: B.ring + 0.3 + Math.pow(r(), 0.8) * 4.8, k: 0.25 + 0.75 * r(), pan: r() * 1.6 - 0.8, d: 0.6 + r() * 1.8 })); })();
// the transformers popping as the grid dies (far to near)
const POPS = (() => { const r = rng(616); return Array.from({ length: 14 }, (_, i) => ({ t: B.blackout + 0.1 + i * 0.16 + r() * 0.12, k: 0.3 + 0.7 * (i / 13), pan: r() * 1.6 - 0.8 })); })();

export function makeSoundtrack(outFile) {
  const LEAD = 0.6;
  const Tt0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - Tt0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(1958);
  const white = () => R0() * 2 - 1;
  const talkF = Array.from({ length: 7 }, () => new SVF()), talkE = Array.from({ length: 7 }, () => new OnePole(4));
  const seaF = [new SVF(), new SVF()], seaLP = new OnePole(300);
  const qLP = new OnePole(34), qLP2 = new OnePole(34), qHF = new SVF(), thLP = new OnePole(90), thLP2 = new OnePole(90);
  const crF = new SVF(), glassF = [new SVF(), new SVF()], thumpLP = new OnePole(120), thumpLP2 = new OnePole(120), groanF = new SVF();
  const whF = [new SVF(), new SVF()], roarF = [new SVF(), new SVF(), new SVF()], roarLP = new OnePole(70), roarLP2 = new OnePole(70);
  const fireF = new SVF(), fireF2 = new SVF(), subLP = new OnePole(80), droneLP = [new OnePole(500), new OnePole(500)], farLP = new OnePole(60);
  const shriekF = new SVF();
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(16);
  // glass: a glitter of soft pings (each its own phase and envelope)
  const PINGS = []; { const r = rng(77); for (let i = 0; i < 260; i++) PINGS.push({ t: (r() < 0.7 ? B.quake1 + 0.05 + Math.pow(r(), 1.6) * 2.2 : B.quake2 + 0.2 + Math.pow(r(), 1.4) * 2.0), f: 2400 + r() * 4200, a: 0.3 + 0.7 * r(), pan: 0.2 + r() * 0.7, ph: 0 }); }

  for (let n = 0; n < N; n++) {
    const v = Tt0 + n / SR;
    const vv = Math.max(v, 0);
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    const before = v < V_HIT ? 1 : 0;
    // --- the crowd: shouting that swells with the danger; it thins as they run and the roar takes over ---
    {
      let cv = 0;
      for (let q = 0; q < 7; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.3 + q * 0.7) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), 380 + q * 240 + 110 * Math.sin(v * (1.1 + q * 0.3)), 0.22).bp * amp;
      }
      const talk = (1.5 + 0.5 * smooth(0, 6, vv) + 0.4 * smooth(14, 22, vv)) * (1 - 0.6 * smooth(40, T_END, vv));
      l += cv * 0.05 * talk; r += cv * 0.047 * talk;
    }
    // --- the drone: two notes a fifth apart, climbing and thickening as Mars comes in ---
    {
      const g = smooth(-0.6, 0.5, v) * (0.6 + 0.5 * smooth(0, V_HIT, vv)) * (1 - 0.5 * smooth(V_HIT, V_HIT + 3, vv));
      const f0 = 41 + 14 * smooth(0, V_HIT, vv);
      ph[0] += f0 / SR; ph[1] += f0 * 1.5 / SR; ph[2] += f0 * 2.003 / SR;
      const x = saw(ph[0]) + 0.6 * saw(ph[1]) + 0.35 * saw(ph[2]);
      const xl = droneLP[0].run(x) * 0.12 * g, xr = droneLP[1].run(x) * 0.12 * g;
      dl += xl; dr += xr; wet += xl * 0.4;
    }
    // --- the bay runs out: a sucking, rushing hiss ---
    {
      const a = smooth(B.drain - 0.2, B.drain + 0.6, vv) * (1 - smooth(B.empty + 0.5, B.empty + 3.5, vv));
      const sk = (seaF[0].run(white(), 700 + 400 * Math.sin(v * 1.3), 0.7).bp * 0.6 + seaLP.run(white()) * 0.9) * a * 0.38;
      l += sk; r += seaF[1].run(white(), 900, 0.7).bp * 0.6 * a * 0.38 + seaLP.y * 0.9 * a * 0.34;
    }
    // --- the ground: the jolt at 0:06, then a tremor that never stops ---
    {
      let a = 0;
      if (vv > B.quake1) a = 0.15 + 0.85 * Math.exp(-(vv - B.quake1) / 1.4) + 0.25 * smooth(12, 16, vv) + (vv > B.quake2 ? 1.0 * Math.exp(-(vv - B.quake2) / 2.0) : 0) + 0.25 * smooth(B.fire, B.fire + 5, vv);
      const am = 0.7 + 0.3 * Math.sin(v * 7.3) * Math.sin(v * 3.1);
      const qv = qLP.run(white()) * 7 * a * am, qr = qLP2.run(white()) * 7 * a * am;
      ph[3] += (28 + 4 * Math.sin(v * 2.3)) / SR;
      const sv = Math.sin(TAU * ph[3]) * 0.13 * a * am;
      dl += qv + sv; dr += qr + sv; wet += qv * 0.25;
      const rt = qHF.run(white(), 1400 + 400 * Math.sin(v * 9), 0.5).bp * 0.035 * a * (0.5 + 0.5 * Math.sin(v * 31));
      l += rt; r += rt * 0.9;
      // the street tearing open
      for (const tq of [B.quake1, B.quake2]) { const d = vv - tq;
      if (d > 0 && d < 1.6) { const e = env(d, 0.005, 0.55); const rp = crF.run(white(), 600 + 1500 * Math.exp(-d * 3), 0.5).bp * 0.6 * e; dl += rp * 0.35 + thumpLP.run(white()) * 5 * env(d, 0.01, 0.45); dr += rp * 0.33 + thumpLP2.run(white()) * 5 * env(d, 0.01, 0.45); wet += rp * 0.3; } }
    }
    // --- glass coming down: soft glittering pings ---
    for (const p of PINGS) {
      const d = v - p.t;
      if (d < 0 || d > 0.5) continue;
      p.ph += p.f / SR;
      const s = Math.sin(TAU * p.ph) * env(d, 0.004, 0.09) * p.a * 0.012;
      l += s * (1 - p.pan) * 0.5; r += s * (1 + p.pan) * 0.5; wet += s * 0.6;
    }
    { const a = smooth(B.quake1, B.quake1 + 0.2, vv) * (1 - smooth(B.quake1 + 1.5, B.quake1 + 3.5, vv)) + 0.6 * Math.exp(-((vv - B.quake2 - 1) ** 2) / 1.0);
      const gl = glassF[0].run(white(), 5200, 0.6).bp * 0.025 * a * (0.5 + 0.5 * Math.sin(v * 47) * Math.sin(v * 13));
      l += gl; r += glassF[1].run(white(), 6100, 0.6).bp * 0.022 * a; wet += gl; }
    // --- the cars sliding: a low metal groan ---
    // the furniture scraping to the railing (0:19.4-0:23.5), then the boats ploughing off over the mud (from 0:23)
    { const a = smooth(B.slide, B.slide + 0.5, vv) * (1 - smooth(B.slide + 3.8, B.slide + 4.6, vv)) + 0.8 * smooth(B.boats, B.boats + 1, vv) * (1 - smooth(B.boats + 6, B.boats + 9, vv));
      const gr = groanF.run(white(), 900 + 500 * Math.sin(v * 23) * Math.sin(v * 7), 0.6).bp * 0.07 * a * (0.5 + 0.5 * Math.abs(Math.sin(v * 13)));
      l += gr; r += gr * 0.9; wet += gr * 0.3; }
    // --- the towers' tops (0:12 and 0:33.6): a long crash each ---
    for (const [tt, kk] of [[B.crane + 1.8, 0.9], [B.fireball + 0.05, 1.0], [B.quake2 + 0.6, 0.6], [B.slide + 3.6, 0.6], [B.block + 1.9, 1.0], [B.tower + 1.6, 0.35], [B.split + 0.1, 0.75], [B.split + 2.1, 0.7]]) { const d = vv - tt;
      if (d > 0 && d < 5) { const e = env(d, 0.05, 1.6), tail = env(d - 0.2, 0.3, 2.2);
        const th = (thLP.run(white()) * 7 * tail + crF.run(white(), 260 + 500 * Math.exp(-d * 2), 0.5).bp * 0.6 * e) * kk;
        dl += th * 0.55; dr += (thLP2.run(white()) * 7 * tail * 0.55 + crF.b * 0.25 * e) * kk; wet += th * 0.3; } }
    // transformers popping as the power dies: sharp electric cracks and low thumps, far to near
    for (const p of POPS) { const d = v - p.t; if (d < 0 || d > 0.6) continue;
      const e = env(d, 0.002, 0.06), e2 = env(d, 0.01, 0.25);
      const s = (white() * e * 0.25 + thumpLP.run(white()) * 3 * e2) * p.k;
      l += s * (1 - p.pan) * 0.5; r += s * (1 + p.pan) * 0.5; wet += s * 0.5; }
    // --- the far pieces of Phobos: whooshes and distant thuds ---
    {
      let wh = 0, far = 0;
      for (const f of FARHITS) {
        const d = v - f.t;
        if (d > -1.0 && d < 0) wh += smooth(-1.0, -0.05, d) * f.k;
        if (d > 0 && d < 3.5) far += env(d - f.d, 0.04, 0.8) * f.k;
      }
      if (wh > 0.001) { const w = whF[0].run(white(), 600 + 1600 * Math.min(1, wh), 0.5).bp * wh * 0.05; l += w; r += whF[1].run(white(), 700 + 1500 * Math.min(1, wh), 0.5).bp * wh * 0.05; wet += w * 0.5; }
      if (far > 0.001) { const f = farLP.run(white()) * 6 * far * 0.25; dl += f; dr += f; wet += f * 0.4; }
    }
    // --- the five near pieces: a rising roar as each comes in, then a boom (nearer = louder) ---
    HITS.forEach((h, i) => {
      const Tf = 1.25 + 0.15 * i;
      const d = v - h.t, near = Math.min(0.9, 25 / Math.sqrt(HIT_D[i]));
      if (d > -Tf && d < 0) { const u = 1 + d / Tf; const g = u * u * near * 0.06; const s = shriekF.run(white(), 400 + 2200 * u, 0.6).bp * g; l += s; r += s; wet += s * 0.4; }
      if (d > 0 && d < 4) {
        const e = env(d, 0.004, 0.35 + 0.15 * near), tail = env(d - 0.08, 0.15, 1.6);
        ph[4 + i] += (44 + 30 * Math.exp(-d * 3)) / SR;
        const bm = Math.sin(TAU * ph[4 + i]) * e * 0.35 * near + subLP.run(white()) * 5 * e * near + thLP.run(white()) * 4 * tail * near * 0.6;
        const deb = crF.run(white(), 500 + 900 * Math.exp(-d * 2), 0.5).bp * env(d - 0.1, 0.05, 0.9) * 0.4 * near;
        dl += bm + deb * 0.5; dr += bm + deb * 0.45; wet += bm * 0.25 + deb * 0.3;
      }
    });
    // --- the end: the air under Mars roars as it glows, fire crackles, a shriek climbs; in the slow motion everything drops
    //     an octave and stretches (the roar's filter falls), then the biggest boom into the white ---
    {
      const slow = smooth(V_SLOW, V_SLOW + 0.4, vv);
      const g = smooth(B.fire - 1, B.fire + 5, vv) * (0.5 + 0.5 * smooth(B.fire + 3, V_SLOW, vv)) * (1 + 0.5 * slow);
      if (g > 0.001) {
        const w = white(), fc = (110 + 240 * smooth(B.fire, V_SLOW, vv)) * (1 - 0.55 * slow);
        const rv = (roarF[0].run(w, fc, 0.5).bp * 0.9 + roarF[1].run(w, fc * 2.5, 0.7).bp * 0.45 + roarLP.run(white()) * 3.0) * g * 0.95;
        dl += rv; dr += roarF[2].run(w, fc * 1.06, 0.5).bp * 0.9 * g * 0.95 + roarLP2.run(white()) * 3.0 * g * 0.95; wet += rv * 0.3;
        const fk = smooth(B.fire + 2, B.fire + 4, vv) * (1 - 0.5 * slow) + 0.8 * smooth(V_LIN0, T_END, vv);
        const fcr = (fireF.run(white(), 1700, 0.5).bp * (0.4 + 0.6 * Math.max(0, Math.sin(v * 83) * Math.sin(v * 37))) + fireF2.run(white(), 900, 0.6).bp * 0.4) * 0.09 * fk;
        l += fcr; r += fcr * 0.92; wet += fcr * 0.2;
        const sg = smooth(V_SLOW - 2, V_SLOW, vv) ** 2 * (1 - 0.5 * slow);
        const sh = shriekF.run(white(), (900 + 3500 * sg) * (1 - 0.6 * slow), 0.5).bp * 0.05 * sg;
        l += sh; r += sh; wet += sh * 0.4;
        // the slowed rumble: a deep throb that grows as the ground of Mars comes down
        ph[12] += (26 + 10 * (1 - slow)) / SR;
        const th = Math.sin(TAU * ph[12]) * 0.22 * slow * (0.6 + 0.4 * smooth(V_SLOW, T_END, vv));
        dl += th; dr += th; wet += th * 0.3;
      }
      const d2 = v - T_END;
      if (d2 > -0.02 && d2 < 2) { const e = env(d2 + 0.02, 0.006, 0.9); ph[11] += (40 + 20 * Math.exp(-d2 * 2)) / SR; const bv = Math.sin(TAU * ph[11]) * e * 0.55 + subLP.run(white()) * 7 * e; dl += bv; dr += bv; wet += bv * 0.2; }
    }
    void before;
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
  clip('scream.mp3', 0.08, 2.4, 0.15, 0.55, 0.5, 3.0);
  clip('gasp.mp3', 0.23, 0.42, B.fireball + 0.12, 0.5, B.fireball, B.fireball + 2.5);
  clip('omg.mp3', 0.0, 0.9, B.touch + 0.3, 0.6, B.touch, B.touch + 2.5);
  clip('nooo.mp3', 0.13, 2.6, B.fire + 3.4, 0.5, B.fire + 3, B.fire + 5.5);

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
