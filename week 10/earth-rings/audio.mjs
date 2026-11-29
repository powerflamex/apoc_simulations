// Procedural soundtrack for "What if Earth had Saturn's rings?", synced to src/timeline.js (video clock).
//   node audio.mjs  -> out/soundtrack.wav
// Music for a sky topic (the black hole's style): a warm major chord over the summer plaza with soft bell tones as the
// rings light the night, a cold minor chord in winter under gusty wind, a tense chord at the harbour that climbs with the
// boulder. On frame 0 the crowd round you gasps "oh my god" (the owner's clips, at the hits' level). Trailer braams on
// the cuts and beats; a long falling whoosh when the winter Sun goes out at 2:52 PM; low rumbles for the fireballs; a
// boom and crashing water for the piece in the bay; the boulder's roar swelling into a riser and the burst under the
// white. The loop: under the white the plaza starts again, so the sound runs on across the seam. Soft onsets: no clacks.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, LOOP, T_SWITCH, HITS, A_END, B0, T2_FLY0, T2_FLY1, C0, V_OUT, V_SPLASH, V_BURST, V_BOULDER } from './src/timeline.js';
const CUT1 = (A_END + B0) / 2, CUT2 = (T2_FLY0 + T2_FLY1) / 2;
import { rng, smooth, clamp } from './src/util.js';

const SR = 48000;
const TAU = Math.PI * 2;

class OnePole {
  constructor(fc) { this.y = 0; this.set(fc); }
  set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); }
  run(x) { return (this.y += this.a * (x - this.y)); }
}
class SVF {
  constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) {
    const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 8) / SR);
    this.l += f * this.b;
    const h = x - this.l - q * this.b;
    this.b += f * h;
    return { lp: this.l, bp: this.b, hp: h };
  }
}
class Reverb {
  constructor(seed) {
    const r = rng(seed);
    this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.6)), i: 0, lp: 0 }));
    this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 }));
  }
  run(x, fb = 0.86, damp = 0.3) {
    let y = 0;
    for (const c of this.combs) {
      const o = c.buf[c.i];
      c.lp = o * (1 - damp) + c.lp * damp;
      c.buf[c.i] = x + c.lp * fb;
      c.i = (c.i + 1) % c.buf.length;
      y += o;
    }
    y /= this.combs.length;
    for (const a of this.aps) {
      const o = a.buf[a.i];
      const v = y + o * 0.5;
      a.buf[a.i] = v;
      a.i = (a.i + 1) % a.buf.length;
      y = o - v * 0.5;
    }
    return y;
  }
}
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

// a clip from sounds/ as stereo float PCM at SR (ss: where in the file to start, d: how long)
function clip(name, ss = 0, d = 4, rate = 1) {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sounds', name);
  if (!fs.existsSync(file)) return null;
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-ss', String(ss), '-i', file, '-t', String(d), '-af', `aresample=${SR},asetrate=${Math.round(SR * rate)},aresample=${SR}`, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 26 });
  return new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length >> 2);
}

export function makeSoundtrack(outFile) {
  const T0 = -LOOP;                                   // the run starts LOOP s before frame 0 (the loop's lead-in)
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const R0 = rng(5151);
  const white = () => R0() * 2 - 1;

  // ---- the beats: braams (bigger each time), the last one the burst ----
  const BEATS = HITS.map((t, n) => ({ t, k: clamp(0.4 + 0.07 * n, 0, 0.9), root: 55 * Math.pow(2, -n / 24) }));
  BEATS.push({ t: V_BURST, k: 1.3, root: 30, deep: true });
  // ---- the fireballs' rumbles (each piece, soft, rising and falling with it) ----
  const RUMB = Array.from({ length: 16 }, (_, i) => ({ t: C0 + 0.3 + i * 1.3 + R0() * 0.8, d: 2.5 + R0() * 2.5, g: 0.12 + 0.1 * R0(), pan: R0() * 1.2 - 0.6, f: new SVF() }));
  // ---- crackles round the boulder as it comes in ----
  const CRK = Array.from({ length: 500 }, () => ({ t: V_BOULDER + Math.pow(R0(), 0.6) * (V_BURST - V_BOULDER), d: 0.015 + R0() * 0.04, f: 900 + R0() * 3000, g: 0.02 * (0.4 + R0()), pan: R0() * 1.6 - 0.8, fl: new SVF() }));
  // ---- the shimmer at night: soft high bell tones (the sky full of light) ----
  const BELLS = Array.from({ length: 12 }, (_, i) => ({ t: 3.2 + i * 0.36 + R0() * 0.2, f: [880, 1108.7, 1318.5, 1760, 1661.2][i % 5] * (R0() < 0.5 ? 1 : 0.5), g: 0.012 + 0.01 * R0(), pan: R0() * 1.6 - 0.8, ph: 0 }));

  const cityLP = new OnePole(220), cityLP2 = new OnePole(260);
  const talkF = Array.from({ length: 6 }, () => new SVF()), talkE = Array.from({ length: 6 }, () => new OnePole(3));
  const windF = [new SVF(), new SVF()], windE = new OnePole(0.6), waveF = new SVF(), waveLP = new OnePole(400), splashF = [new SVF(), new SVF()];
  const swF = [new SVF(), new SVF()];
  const roarF = [new SVF(), new SVF()], roarLP = new OnePole(60), riserF = new SVF(), outF = new SVF(), fountF = new SVF();
  const braamLP = new SVF(), subLP = new OnePole(80), droneLP = [new OnePole(400), new OnePole(400)];
  const revL = new Reverb(31), revR = new Reverb(32);
  const ph = new Float64Array(64);
  let brownL = 0, brownR = 0;

  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    const sc = v < CUT1 ? 0 : v < CUT2 ? 1 : 2;
    let l = 0, r = 0, wet = 0, dl = 0, dr = 0;
    brownL = clamp(brownL + white() * 0.02, -1, 1) * 0.998;
    brownR = clamp(brownR + white() * 0.02, -1, 1) * 0.998;
    // --- the city and the crowd (plaza: a packed summer evening; winter: thin, muffled; harbour: a crowd by the water) ---
    {
      const traffic = sc === 0 ? 0.16 : sc === 1 ? 0.07 * (1 - smooth(V_OUT, V_OUT + 2, v) * 0.5) : 0.04;
      l += cityLP.run(brownL) * traffic; r += cityLP2.run(brownR) * traffic;
      let cv = 0;
      for (let q = 0; q < 6; q++) {
        const amp = talkE[q].run(Math.max(0, Math.sin(v * (2.3 + q * 0.7) + q * 1.3) + white() * 0.2));
        cv += talkF[q].run(white(), 360 + q * 230 + 90 * Math.sin(v * (1.1 + q * 0.3)), 0.25).bp * amp;
      }
      const talk = sc === 0 ? 1.3 : sc === 1 ? 0.35 * (1 - smooth(V_OUT + 1, V_OUT + 3, v) * 0.7) : 1.1 + 0.9 * smooth(V_SPLASH, V_SPLASH + 0.6, v) * (1 - smooth(V_SPLASH + 3, V_SPLASH + 6, v));
      l += cv * 0.05 * talk; r += cv * 0.046 * talk;
    }
    // --- the fountain splashing (plaza, summer) ---
    if (sc === 0) { const fv = fountF.run(white(), 2600, 0.8).bp * 0.035; l += fv * 0.5; r += fv; }
    // --- winter wind: gusty, cold ---
    if (sc === 1) {
      const gust = 0.5 + 0.5 * Math.sin(v * 1.3) * Math.sin(v * 0.47 + 1);
      const g = 0.16 * (0.5 + 0.5 * gust) * smooth(CUT1, CUT1 + 0.3, v) * (1 - smooth(CUT2 - 0.3, CUT2, v));
      const w = white();
      const wl = windF[0].run(w, 380 + 500 * gust, 0.35).bp * g, wr = windF[1].run(w, 420 + 520 * gust, 0.35).bp * g;
      l += wl; r += wr; wet += (wl + wr) * 0.3;
    }
    // --- the harbour: small waves on the quay wall ---
    if (sc === 2) {
      const wv = waveF.run(white(), 600 + 300 * Math.sin(v * 0.8), 0.6).bp * 0.05 * (0.6 + 0.4 * Math.sin(v * 1.7)) + waveLP.run(brownL) * 0.08;
      l += wv; r += wv * 0.9;
    }
    // --- the music: a warm major chord in the summer (awe), a cold minor one in winter, tense and rising at the harbour ---
    {
      const ch = sc === 0 ? [110, 138.6, 164.8, 220] : sc === 1 ? [110, 130.8, 164.8, 196] : (v < V_BOULDER ? [116.5, 138.6, 174.6, 233] : [123.5, 146.8, 185, 246.9]);
      const dg = 1.4 * (sc === 0 ? 0.035 + 0.02 * smooth(2, 6, v) : sc === 1 ? 0.04 : 0.04 + 0.05 * smooth(V_BOULDER - 2, V_BURST, v)) * (1 - smooth(V_BURST, V_BURST + 0.2, v));
      let a = 0, b = 0;
      ch.forEach((f, q) => { ph[40 + q] += f / SR; ph[44 + q] += f * 1.004 / SR; a += saw(ph[40 + q]) * (q === 3 ? 0.5 : 1); b += saw(ph[44 + q]) * (q === 3 ? 0.5 : 1); });
      const cutf = sc === 0 ? 500 + 500 * smooth(2, 8, v) : sc === 1 ? 380 : 450 + 900 * smooth(V_SPLASH, V_BURST, v);
      droneLP[0].set(cutf); droneLP[1].set(cutf * 1.07);
      const xl = droneLP[0].run(a) * dg, xr = droneLP[1].run(b) * dg;
      dl += xl; dr += xr; wet += (xl + xr) * 0.7;
    }
    for (const b of BELLS) {
      const dt = v - b.t;
      if (dt < 0 || dt > 2.5) continue;
      b.ph += b.f / SR;
      const bv = Math.sin(TAU * b.ph) * env(dt, 0.01, 0.7) * b.g;
      l += bv * (1 - b.pan) * 0.5; r += bv * (1 + b.pan) * 0.5; wet += bv * 1.2;
    }
    // --- the winter Sun going out: a long falling whoosh ---
    {
      const dt = v - V_OUT;
      const g = smooth(-0.6, 0, dt) * Math.exp(-Math.max(dt, 0) / 1.2) * (sc === 1 ? 1 : 0);
      if (g > 0.001) { const ov = outF.run(white(), 1400 * Math.exp(-Math.max(dt + 0.6, 0) * 1.2) + 90, 0.5).bp * 0.3 * g; dl += ov; dr += ov; wet += ov * 0.8; }
    }
    // --- the two jumps (six months; the flight to the equator): a whoosh that sweeps up and away ---
    for (const [a, b, q] of [[A_END - 0.2, B0 + 0.2, 0], [T2_FLY0 - 0.2, T2_FLY1 + 0.2, 1]]) {
      if (v < a || v > b) continue;
      const k = (v - a) / (b - a), e = Math.sin(Math.PI * k) ** 1.5;
      const w = swF[q].run(white(), 250 + 2600 * k * k, 0.45).bp * e * 0.32;
      dl += w * (1 - 0.6 * (k - 0.5)); dr += w * (1 + 0.6 * (k - 0.5)); wet += w * 0.6;
    }
    // --- the fireballs' rumbles ---
    for (const q of RUMB) {
      const dt = v - q.t;
      if (dt < 0 || dt > q.d) continue;
      const e = Math.sin(Math.PI * dt / q.d) ** 2;
      const rv = q.f.run(white(), 90 + 60 * e, 0.5).bp * e * q.g;
      l += rv * (1 - q.pan) * 0.5; r += rv * (1 + q.pan) * 0.5; wet += rv * 0.5;
    }
    // --- the piece in the bay: a deep boom and the water crashing down ---
    {
      const dt = v - V_SPLASH;
      if (dt > -0.02 && dt < 5) {
        ph[20] += (45 - 20 * Math.min(dt, 1)) / SR;
        const bv = Math.sin(TAU * ph[20]) * env(dt + 0.02, 0.015, 0.6) * 0.5;
        const cr = splashF[0].run(white(), 900 + 900 * Math.exp(-dt), 0.6).bp * env(dt - 0.25, 0.3, 1.4) * 0.35 + splashF[1].run(white(), 3200, 0.7).bp * env(dt - 0.4, 0.4, 1.6) * 0.15;
        dl += bv + cr; dr += bv + cr * 0.9; wet += (bv + cr) * 0.6;
      }
    }
    // --- the boulder: a roar from far off, swelling as it comes over, a riser, then the burst ---
    {
      const k = sc === 2 ? smooth(V_BOULDER - 1, V_BURST, v) : 0;
      const cut = 1 - smooth(V_BURST, V_BURST + 0.06, v);
      if (k > 0 && cut > 0) {
        const g = (0.04 + 0.5 * Math.pow(k, 3)) * cut;
        const w = white();
        const fc = 70 + 260 * k * k;
        const rv = (roarF[0].run(w, fc, 0.6).bp * 0.9 + roarLP.run(white()) * 2.0) * g;
        dl += rv; dr += roarF[1].run(w, fc * 1.15, 0.6).bp * 0.9 * g + roarLP.y * 2.0 * g; wet += rv * 0.3;
        const rk = smooth(V_BURST - 4, V_BURST, v);
        if (rk > 0) { const rs = riserF.run(white(), 200 + 4200 * rk * rk, 0.35).bp * rk * rk * 0.16 * cut; dl += rs; dr += rs; wet += rs * 0.5; }
      }
    }
    for (const c of CRK) {
      const dt = v - c.t;
      if (dt > 0 && dt < c.d) {
        const e = smooth(0, 0.008, dt) * (1 - smooth(c.d - 0.01, c.d, dt));
        const cv = c.fl.run(white(), c.f, 0.5).bp * e * c.g * 2.0 * smooth(V_BOULDER, V_BURST, c.t);
        l += cv * (1 - c.pan) * 0.5; r += cv * (1 + c.pan) * 0.5;
      }
    }
    // --- the beats ---
    {
      let braam = 0, sub = 0;
      for (const h of BEATS) {
        const dt = v - h.t;
        if (dt < -0.02 || dt > 5) continue;
        const e = env(dt + 0.02, 0.025, (0.8 + 0.8 * h.k) * (h.deep ? 1.6 : 1)) * h.k * (1 - smooth(3.5, 5, dt));
        const hf = h.root * (1 - 0.04 * Math.min(dt, 1));
        ph[10] += hf / SR; ph[11] += hf * 1.006 / SR; ph[12] += hf * 2 / SR; ph[13] += hf * 3.01 / SR;
        braam += (saw(ph[10]) + saw(ph[11]) + 0.5 * saw(ph[12]) + 0.25 * saw(ph[13])) * e;
        ph[14] += (28 + 40 * Math.exp(-Math.max(dt, 0) * 5)) / SR;
        sub += Math.sin(TAU * ph[14]) * env(dt + 0.02, 0.012, (0.7 + 0.4 * h.k) * (h.deep ? 2 : 1)) * h.k;
      }
      const bf = braamLP.run(braam, 1300, 0.6).lp * 0.08;
      const sv = subLP.run(sub) * 0.38 + sub * 0.19;
      dl += bf + sv; dr += bf * 0.97 + sv; wet += bf * 0.6;
    }
    const rl = revL.run(wet * 0.5), rr = revR.run(wet * 0.5);
    L[n] = l + dl + rl * 0.8; R[n] = r + dr + rr * 0.8;
  }
  // the crowd on frame 0: "oh my god" and a gasp from people round you (the owner's clips), a few voices layered
  {
    const add = (pcm, at, g, pan) => {
      if (!pcm) return;
      const n0 = Math.round((at - T0) * SR), len = pcm.length >> 1;
      for (let i = 0; i < len && n0 + i < N; i++) {
        const f = Math.min(1, i / (0.01 * SR), (len - i) / (0.15 * SR));
        L[n0 + i] += pcm[2 * i] * g * f * (1 - pan * 0.5); R[n0 + i] += pcm[2 * i + 1] * g * f * (1 + pan * 0.5);
      }
    };
    // (levels from the mix: the hits' level, not above it)
    let mix = 0;
    const h0 = Math.round((CUT1 - T0) * SR), h1 = Math.round((CUT1 + 1.5 - T0) * SR);
    for (let i = h0; i < h1; i++) mix += L[i] ** 2 + R[i] ** 2;
    mix = Math.sqrt(mix / (h1 - h0));
    const lvl = (pcm) => { if (!pcm) return 1; let s = 0; for (let i = 0; i < pcm.length; i++) s += pcm[i] ** 2; return Math.sqrt(2 * s / pcm.length); };
    const omg = clip('omg.mp3', 0, 0.9), gasp = clip('gasp.mp3', 0, 1.05), gaspHi = clip('gasp.mp3', 0, 1.05, 1.12);
    add(gasp, 0.02, 0.55 * mix / lvl(gasp), -0.3);
    add(omg, 0.2, 0.75 * mix / lvl(omg), 0.25);
    add(gaspHi, 0.55, 0.3 * mix / lvl(gaspHi), 0.6);
    // the harbour crowd when the piece hits the bay
    add(gasp, V_SPLASH + 0.12, 0.45 * mix / lvl(gasp), 0.1);
    console.log('audio: crowd clips added');
  }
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
  // a slow leveller: lift the quiet stretches toward the hits' neighbourhood (0.4 s windows, up to +9 dB, never down)
  {
    const win = Math.round(0.4 * SR), hop = Math.round(0.05 * SR), nW = Math.ceil(M / hop);
    const rms = new Float32Array(nW);
    let ref = 0, cnt = 0;
    for (let k = 0; k < nW; k++) {
      let e = 0, c = 0;
      for (let i = Math.max(0, k * hop - win / 2); i < Math.min(M, k * hop + win / 2); i += 4) { e += OL[i] ** 2 + OR[i] ** 2; c++; }
      rms[k] = Math.sqrt(e / Math.max(c, 1) / 2); ref = Math.max(ref, rms[k]); cnt++;
    }
    const target = ref * Math.pow(10, -10 / 20);           // the bed sits ~10 dB under the loudest moment
    const gk = new Float32Array(nW);
    for (let k = 0; k < nW; k++) gk[k] = clamp(target / Math.max(rms[k], 1e-6), 1, Math.pow(10, 9 / 20));
    // (smooth the gain so it never pumps)
    for (let pass = 0; pass < 6; pass++) for (let k = 1; k < nW - 1; k++) gk[k] = Math.min(gk[k], (gk[k - 1] + gk[k] + gk[k + 1]) / 3 + 0.02);
    for (let n = 0; n < M; n++) { const f = n / hop, k = Math.min(Math.floor(f), nW - 2), u = f - k; const g = gk[k] * (1 - u) + gk[k + 1] * u; OL[n] *= g; OR[n] *= g; }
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
