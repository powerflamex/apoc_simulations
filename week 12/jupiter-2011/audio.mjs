// The soundtrack for "What if you were on the Jupiter 2011 mission?", synced to src/timeline.js. The video is cut to the voice
// lines (sounds/, cut from clip A's separated voice track and clip B's screams; A 27.5-36.0 is never used; the f-word in
// Speed's line is bleeped at the source). One voice at a time, loud and clear over a low bed: a deep hum, the alarm from
// 0:09, and the metal clinking of hundreds of keys that grows as they come nearer. Every other sound lands on a picture:
// Mateo's fall, the Kei gliding up to Joe, the faces tapping on the glass, the window bursting and the bulkhead slamming,
// Speed's backflip and landing, the locker, the gunfire (the clip's own), coins jingling and landing, the reload click,
// the hatch slam, the pod's launch, the last swell into the white. Every onset is soft (4 ms+). The loop: the last 0.4 s
// fades over into the lead-in of frame 0.
//   node audio.mjs  -> out/soundtrack.wav
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, B, SHOTS, frontZ } from './src/timeline.js';
import { rng, smooth, clamp } from './src/util.js';

const SR = 48000, TAU = Math.PI * 2;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
class OnePole { constructor(fc) { this.y = 0; this.set(fc); } set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); } run(x) { return (this.y += this.a * (x - this.y)); } }
class SVF { constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) { const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 8) / SR); this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h; return { lp: this.l, bp: this.b, hp: h }; } }
class Reverb {
  constructor(seed) { const r = rng(seed); this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.3)), i: 0, lp: 0 })); this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 })); }
  run(x, fb = 0.8, damp = 0.35) { let y = 0; for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; } y /= this.combs.length;
    for (const a of this.aps) { const o = a.buf[a.i]; const v = y + o * 0.5; a.buf[a.i] = v; a.i = (a.i + 1) % a.buf.length; y = o - v * 0.5; } return y; }
}
const env = (dt, att, dec) => (dt < 0 ? 0 : Math.min(dt / att, 1) * Math.exp(-dt / dec));

function readWav(file) {
  const b = fs.readFileSync(file);
  let o = 12, fmt = null, data = null;
  while (o < b.length - 8) { const id = b.toString('ascii', o, o + 4), sz = b.readUInt32LE(o + 4);
    if (id === 'fmt ') fmt = { ch: b.readUInt16LE(o + 10), sr: b.readUInt32LE(o + 12), bits: b.readUInt16LE(o + 22) };
    if (id === 'data') data = b.subarray(o + 8, o + 8 + sz); o += 8 + sz + (sz & 1); }
  if (!fmt || fmt.bits !== 16) throw new Error(`${file}: need 16-bit PCM`);
  const n = data.length / 2 / fmt.ch, out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let c = 0; c < fmt.ch; c++) s += data.readInt16LE((i * fmt.ch + c) * 2); out[i] = s / fmt.ch / 32768; }
  if (fmt.sr !== SR) throw new Error(`${file}: need ${SR} Hz`);
  return out;
}

// the voice lines: [file, video start (s), gain, pan]
const VOICE = [
  ['mateo', 0.0, 1.0, -0.05],
  ['mateo_yell', 8.05, 0.85, -0.05],
  ['joe', 11.8, 1.0, 0.1],
  ['joe_please', 15.0, 0.9, 0.1],
  ['kreek', 18.95, 1.0, -0.12],
  ['kreek_scream', 22.7, 0.85, -0.12],
  ['speed', 25.45, 1.0, 0.12],
  ['speed_no', 31.0, 0.9, 0.12],
  ['speed_scream', 33.9, 0.9, 0.12],
  ['caseoh_gun', 36.32, 1.0, -0.2],
  ['caseoh_yell', 37.76, 0.75, -0.2],
  ['caseoh_reload', 43.45, 1.0, -0.2],
];
// sound effects cut from the clip (not voices, so they don't duck the bed): the original gunfire under CaseOh's yell,
// clip A 37.76-43.45 (its background track), kept at the same level against the yell as in the clip
const SFX = [
  ['gunfire', 37.76, 0.75, 0.0],
];

export function makeSoundtrack(outFile) {
  const LEAD = 0.6, T0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const VL = new Float32Array(N), VR = new Float32Array(N), VE = new Float32Array(N);
  const idx = (t) => Math.round((t - T0) * SR);
  // ---- the voices (and how loud they are, to duck the bed) ----
  for (const [f, t0, g, pan] of VOICE) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    const i0 = idx(t0);
    for (let i = 0; i < x.length && i0 + i < N; i++) { const s = x[i] * g; VL[i0 + i] += s * (1 - pan); VR[i0 + i] += s * (1 + pan); }
  }
  { let e = 0; const a = 1 - Math.exp(-1 / (0.01 * SR)), d = 1 - Math.exp(-1 / (0.25 * SR));
    for (let n = 0; n < N; n++) { const x = Math.abs(VL[n] + VR[n]) * 0.5; e += (x > e ? a : d) * (x - e); VE[n] = Math.min(1, e * 3); } }
  for (const [f, t0, g, pan] of SFX) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    const i0 = idx(t0);
    for (let i = 0; i < x.length && i0 + i < N; i++) { const s = x[i] * g; VL[i0 + i] += s * (1 - pan); VR[i0 + i] += s * (1 + pan); }
  }

  // ---- events ----
  const R0 = rng(2011);
  const white = () => R0() * 2 - 1;
  // clinks: { t, f (Hz), g, pan } — the keys; their partials ring for tens of ms
  const CL = [];
  const addClink = (t, g, pan, f = 2400 + R0() * 2600) => CL.push({ t, f, g, pan });
  // the swarm's steady jingle: denser and louder as the front comes nearer
  for (let t = -LEAD; t < VIDEO_DURATION; ) {
    const d = Math.max(1.5, -frontZ(Math.max(0, Math.min(t, T_END))));
    const near = clamp(1.2 / Math.pow(d / 8, 0.9), 0.05, 1.3);
    const rate = 10 + 70 * clamp(near, 0, 1);
    addClink(t, 0.06 + 0.16 * near, R0() * 1.6 - 0.8);
    t += -Math.log(1 - R0() * 0.999) / rate;
  }
  // swells: Mateo engulfed, Joe folded over, the window, the ring closing, the surge, the end
  for (const [t0, t1, n, g] of [[7.4, 8.8, 120, 0.25], [16.5, 17.4, 90, 0.22], [23.6, 24.6, 120, 0.25], [34.4, 35.4, 100, 0.25], [44.8, 45.6, 110, 0.28], [46.3, 47.0, 160, 0.34]])
    for (let i = 0; i < n; i++) addClink(t0 + (t1 - t0) * Math.pow(R0(), 0.8), g * (0.5 + R0()), R0() * 1.6 - 0.8);
  // the faces tapping on the glass (19.6 -> 23)
  const TAPS = [19.6, 20.6, 20.85, 21.1]; for (let k = 3; k < 20; k++) TAPS.push(B.faces + 1.9 + k * 0.09);
  // coins: a jingle at each shot, then ticks as they land
  for (const t of SHOTS) { for (let i = 0; i < 12; i++) addClink(t + 0.01 + R0() * 0.12, 0.15 * (0.4 + R0()), R0() * 1.2 - 0.6, 3000 + R0() * 3500);
    for (let i = 0; i < 10; i++) addClink(t + 0.35 + R0() * 0.6, 0.12 * (0.4 + R0()), R0() * 1.2 - 0.6, 4500 + R0() * 2500); }
  CL.sort((a, b) => a.t - b.t);
  // thuds: [t, gain, fc]
  const THUDS = [[B.stumble + 0.25, 0.5, 90], [B.stumble + 0.55, 0.35, 120], [B.joeDive + 0.6, 0.35, 110], [16.9, 0.6, 140], [B.burst + 0.5, 0.95, 70], [B.flip + 0.86, 0.5, 100],
    [35.95, 0.35, 220], [B.slam, 1.0, 60], [B.launch, 0.9, 45]];
  // whooshes: [t, dur, gain]
  const WH = [[B.kei1 - 0.1, 1.5, 0.25], [B.joeDive, 0.6, 0.3], [B.charge - 0.05, 0.7, 0.4], [B.flip, 0.85, 0.45], [B.ring - 0.6, 1.4, 0.3], [B.pod - 0.05, 0.45, 0.3], [B.turnBack - 0.05, 0.4, 0.35], [B.surge - 0.1, 0.8, 0.4]];
  const clinkPh = new Float64Array(CL.length * 4);
  const reL = new Reverb(31), reR = new Reverb(32);
  const humLP = new OnePole(90), humLP2 = new OnePole(90), whF = new SVF(), whF2 = new SVF(), glF = new SVF(), roarLP = new OnePole(300), roarLP2 = new OnePole(200), alF = new SVF(), shotF = new SVF();
  let ci0 = 0, ph1 = 0, ph2 = 0, phA = 0, phS = 0;
  const PART = [1, 1.62, 2.31, 3.17];
  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0;
    const duck = 1 - 0.5 * VE[n];
    // --- the bed: a deep hum, a little louder as they come ---
    {
      const k = 0.5 + 0.5 * smooth(0, T_END, v);
      ph1 += 55 / SR; ph2 += 82.6 / SR;
      const h = Math.sin(TAU * ph1) * 0.6 + Math.sin(TAU * ph2) * 0.35 + humLP2.run(humLP.run(white())) * 3.0;
      const s = h * 0.09 * k * duck;
      l += s; r += s;
    }
    // --- the alarm (from 0:09): a two-tone klaxon, ducked under the voices ---
    if (v > B.alarm) {
      const k = smooth(B.alarm, B.alarm + 0.05, v) * (0.55 + 0.45 * (1 - smooth(12, 16, v))) * (1 - 0.6 * smooth(36, 37, v)) * (v > 47.0 ? Math.max(0, 1 - (v - 47.0) / 0.3) : 1);
      const f = ((v - B.alarm) % 1.0) < 0.5 ? 620 : 830;
      phA += f / SR;
      const sq = Math.tanh(Math.sin(TAU * phA) * 3) * 0.6 + Math.sin(TAU * phA * 2) * 0.2;
      const o = alF.run(sq, 1800, 0.7).lp * 0.11 * k * (1 - 0.65 * VE[n]);
      l += o * 0.8; r += o; wet += o * 0.5;
    }
    // --- clinks ---
    while (ci0 < CL.length && CL[ci0].t < v - 0.25) ci0++;
    for (let i = ci0; i < CL.length && CL[i].t <= v; i++) {
      const c = CL[i], dt = v - c.t;
      let s = 0;
      for (let p = 0; p < 4; p++) { clinkPh[i * 4 + p] += c.f * PART[p] / SR; s += Math.sin(TAU * clinkPh[i * 4 + p]) * env(dt, 0.0015, 0.05 / (1 + p * 0.6)) / (1 + p * 0.7); }
      s *= c.g * 0.5 * (1 - 0.35 * VE[n]);
      l += s * (1 - c.pan) * 0.7; r += s * (1 + c.pan) * 0.7; wet += s * 0.3;
    }
    // --- taps on the glass ---
    for (const t of TAPS) { const dt = v - t; if (dt >= 0 && dt < 0.2) { const s = Math.sin(TAU * 900 * dt) * env(dt, 0.002, 0.03) * 0.25 + Math.sin(TAU * 2300 * dt) * env(dt, 0.001, 0.015) * 0.12; l += s * 1.2; r += s * 0.8; } }
    // --- thuds (and the hatch slam's ring) ---
    for (const [t, g, fc] of THUDS) { const dt = v - t; if (dt >= 0 && dt < 1.5) {
      const s = (Math.sin(TAU * fc * dt * (1 - 0.3 * dt)) * env(dt, 0.004, 0.12) + white() * env(dt, 0.002, 0.025) * 0.5) * g * 0.6;
      l += s; r += s; wet += s * 0.4;
      if (t === B.slam || t === 16.9) { const m = (Math.sin(TAU * 183 * dt) * 0.5 + Math.sin(TAU * 431 * dt) * 0.35 + Math.sin(TAU * 772 * dt) * 0.25) * env(dt, 0.003, 0.35) * g * 0.35; l += m; r += m; wet += m * 0.5; } } }
    // --- whooshes ---
    { let w = 0; for (const [t, d, g] of WH) { const u = (v - t) / d; if (u >= 0 && u < 1) w += Math.sin(Math.PI * u) ** 2 * g; }
      if (w > 0) { const s = whF.run(white(), 500 + 1500 * w, 0.6).bp * w * 0.9; l += s; r += s; } else whF.run(0, 500, 0.6); }
    // --- the window bursting: a shatter ---
    { const dt = v - B.burst; if (dt >= 0 && dt < 1.6) { const s = glF.run(white(), 6000, 0.4).hp * env(dt, 0.003, 0.25) * 0.6; l += s; r += s * 0.9; wet += s * 0.4;
      for (let k = 0; k < 6; k++) { const t2 = dt - k * 0.07; if (t2 > 0) { const p = Math.sin(TAU * (3000 + k * 700) * t2) * env(t2, 0.001, 0.04) * 0.15; l += p; r += p; } } } else glF.run(0, 6000, 0.4); }
    // --- the blaster: the clip's own gunfire (SFX above); no made-up zaps ---
    // --- the reload: two clicks; the locker door; the gun picked up ---
    for (const [t, g] of [[43.62, 0.5], [43.78, 0.6], [44.05, 0.4], [36.3, 0.45], [36.42, 0.35]]) { const dt = v - t; if (dt >= 0 && dt < 0.08) { const s = white() * env(dt, 0.0008, 0.008) * g + Math.sin(TAU * 1600 * dt) * env(dt, 0.001, 0.015) * g * 0.5; l += s; r += s; } }
    // --- the launch: a roar ---
    { const dt = v - B.launch; if (dt > -0.1 && dt < 1.3) { const k = smooth(-0.1, 0.08, dt) * (1 - smooth(0.25, 1.2, dt)); const s = roarLP2.run(roarLP.run(white())) * 6 * k; l += s; r += s; wet += s * 0.3; } }
    // --- the last swell into the white: a bright metal shimmer, cut short by the loop ---
    { const dt = v - (T_END - 0.05); if (dt >= 0 && dt < 0.5) { const s = (Math.sin(TAU * 1320 * dt) + Math.sin(TAU * 1980 * dt) * 0.6 + Math.sin(TAU * 2960 * dt) * 0.4) * env(dt, 0.004, 0.12) * 0.25; l += s; r += s; wet += s * 0.5; } }
    const rv = 0.35;
    l += reL.run(wet) * rv; r += reR.run(wet) * rv;
    L[n] = l + VL[n] * 0.95; R[n] = r + VR[n] * 0.95;
  }
  // the video's track: [0, VIDEO_DURATION); the last 0.4 s fades over into the lead-in of frame 0 (the loop)
  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(LEAD * SR), xf = Math.round(0.4 * SR);
  const OL = new Float32Array(M), OR = new Float32Array(M);
  for (let n = 0; n < M; n++) {
    let l = L[o0 + n], r = R[o0 + n];
    if (n >= M - xf) { const q = (n - (M - xf)) / xf, wi = Math.sin(q * Math.PI / 2), wo = Math.cos(q * Math.PI / 2); const j = n - M + o0; l = l * wo + L[j] * wi; r = r * wo + R[j] * wi; }
    OL[n] = l; OR[n] = r;
  }
  let peak = 0;
  for (let n = 0; n < M; n++) { OL[n] = Math.tanh(OL[n] * 1.2); OR[n] = Math.tanh(OR[n] * 1.2);
    if (!Number.isFinite(OL[n]) || !Number.isFinite(OR[n])) throw new Error(`soundtrack went NaN at ${(n / SR).toFixed(3)} s`);
    peak = Math.max(peak, Math.abs(OL[n]), Math.abs(OR[n])); }
  const gn = 0.89 / peak;
  const buf = Buffer.alloc(44 + M * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + M * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(M * 4, 40);
  for (let n = 0; n < M; n++) { buf.writeInt16LE(Math.round(clamp(OL[n] * gn, -1, 1) * 32767), 44 + n * 4); buf.writeInt16LE(Math.round(clamp(OR[n] * gn, -1, 1) * 32767), 46 + n * 4); }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, buf);
  return outFile;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log('wrote', makeSoundtrack(path.join(ROOT, 'out', 'soundtrack.wav')));
}
