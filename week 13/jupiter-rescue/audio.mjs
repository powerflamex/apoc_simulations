// The soundtrack for "What if you went back to save the Jupiter 2011 crew?", synced to src/timeline.js. The voice lines are the
// first video's clips (sounds/, cut from clip A's separated voice track and clip B's screams), placed one voice at a time where
// they land on the picture; every gun burst is a slice of the clip's own gunfire (sounds/gunfire.wav), never a made-up zap.
// Under them: a low hum, the keys' metal clinking that grows louder as the nearest Kei comes nearer, the alarm from 0:14, and a
// sound for every picture: coins at each shot, Kreek's hand slapping the glass, the window bursting and the jackpot of coins,
// the one big clank when every Kei turns to you, the locker door, Mateo's fall, the reload clicks, the
// hatch slam, the launch roar and a short cheer (cut from the crew's own yells), then silence while Joe turns, and the clink
// swelling into the white. Every onset is soft (4 ms+). The loop: the last 0.4 s fades over into the lead-in of frame 0
// (Mateo's "Help!", which starts 0.08 s into the video).
//   node audio.mjs  -> out/soundtrack.wav
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, B, SHOTS } from './src/timeline.js';
import { rng, smooth, clamp, keys } from './src/util.js';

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

// the voice lines: [file, video start (s), gain, pan, (use only the first n seconds, fading out)]
// (mateo_help2: "Help! The Keis are chasing me! Keis! Keis! Keis!" with its two pauses shortened; kreek2: two of the three
// "Hello?"s; mateo_algo: "O algo! O algo!", cut from mateo.wav 4.6-6.98)
const VOICE = [
  ['mateo_help2', -0.12, 1.0, 0.0],
  ['speed_no', 3.8, 1.0, 0.1],
  ['caseoh_gun', 4.52, 1.0, -0.15],
  ['kreek2', B.hello, 1.0, -0.12],
  ['kreek_scream', B.burst + 0.08, 0.8, -0.12, 1.35],
  ['joe', 15.7, 1.0, 0.12],
  ['mateo_algo', B.mateoBack + 0.15, 1.0, 0.0],
  ['caseoh_yell', 28.3, 0.75, -0.15],
  ['caseoh_reload', 34.05, 1.0, -0.15],
  ['mateo_yell', 35.2, 0.85, 0.0],
];
// the cheer at the launch: short pieces of the crew's own yells, layered (a group moment, not a line)
const CHEER = [['speed_scream', 0.0, 0.85, 41.32, 0.55, 0.25], ['caseoh_yell', 0.25, 1.15, 41.38, 0.4, -0.25], ['kreek_scream', 0.35, 1.1, 41.45, 0.35, 0.1]];
// the clip's own gunfire, sliced for each burst: [src start, src end, video start, gain]
const GUNFIRE = [[0.0, 2.45, B.ring0 - 0.05, 0.62], [2.6, 3.25, B.windowShot - 0.05, 0.62], [3.4, 3.8, 18.9, 0.62], [0.0, 5.69, 28.3, 0.75], [0.8, 3.2, 36.3, 0.6]];

export function makeSoundtrack(outFile) {
  const LEAD = 0.6, T0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const VL = new Float32Array(N), VR = new Float32Array(N), VE = new Float32Array(N);
  const idx = (t) => Math.round((t - T0) * SR);
  const put = (x, i0, g, pan, a, b, fi = 0.004, fo = 0.08) => {
    const n = b - a;
    for (let i = 0; i < n && i0 + i < N; i++) { if (i0 + i < 0) continue;
      const t = i / SR, tt = (n - i) / SR; const k = Math.min(1, t / fi, tt / fo);
      const s = x[a + i] * g * k; VL[i0 + i] += s * (1 - pan); VR[i0 + i] += s * (1 + pan); }
  };
  // ---- the voices (and how loud they are, to duck the bed) ----
  for (const [f, t0, g, pan, dur] of VOICE) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    put(x, idx(t0), g, pan, 0, dur ? Math.min(x.length, Math.round(dur * SR)) : x.length, 0.004, dur ? 0.25 : 0.02);
  }
  for (const [f, a, b, t0, g, pan] of CHEER) { const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`)); put(x, idx(t0), g, pan, Math.round(a * SR), Math.round(b * SR), 0.01, 0.3); }
  { let e = 0; const a = 1 - Math.exp(-1 / (0.01 * SR)), d = 1 - Math.exp(-1 / (0.25 * SR));
    for (let n = 0; n < N; n++) { const x = Math.abs(VL[n] + VR[n]) * 0.5; e += (x > e ? a : d) * (x - e); VE[n] = Math.min(1, e * 3); } }
  // ---- the gunfire (not a voice: it doesn't duck the bed) ----
  { const x = readWav(path.join(ROOT, 'sounds', 'gunfire.wav'));
    for (const [a, b, t0, g] of GUNFIRE) put(x, idx(t0), g, 0.15, Math.round(a * SR), Math.min(x.length, Math.round(b * SR)), 0.006, 0.12); }

  // ---- events ----
  const R0 = rng(2013);
  const CL = [];
  const addClink = (t, g, pan, f = 2400 + R0() * 2600) => CL.push({ t, f, g, pan });
  // how near the nearest Kei is (m): the ring, the idle ones, the swarm, the door, gone with the launch; Joe's face at the end
  const nearD = (v) => keys([[0, 9], [B.ring0 + 2.3, 9.5], [B.ring0 + 2.7, 14], [B.turn, 14], [20, 11], [24, 10], [30, 9], [34.3, 8], [37.3, 6.5], [38.6, 4], [B.podIn, 2.5], [B.slam, 1.2],
    [B.launch, 1.5], [B.launch + 0.8, 40], [B.lunge, 40], [B.lunge + 0.5, 1.0], [T_END, 0.3]], v);
  for (let t = -LEAD; t < VIDEO_DURATION; ) {
    const d = nearD(Math.max(0, Math.min(t, T_END)));
    const near = clamp(1.2 / Math.pow(d / 8, 0.9), 0.04, 1.4);
    const rate = 8 + 75 * clamp(near, 0, 1);
    const quiet = t > B.quiet && t < B.lunge ? 0.12 : 1;      // (silence while Joe turns)
    addClink(t, (0.05 + 0.16 * near) * quiet, R0() * 1.6 - 0.8);
    t += -Math.log(1 - R0() * 0.999) / rate;
  }
  // coins: a jingle at each shot, then ticks as they land
  for (const S of SHOTS) { if (S.kind === 'window') continue;
    for (let i = 0; i < 12; i++) addClink(S.t + 0.01 + R0() * 0.12, 0.15 * (0.4 + R0()), R0() * 1.2 - 0.6, 3000 + R0() * 3500);
    for (let i = 0; i < 10; i++) addClink(S.t + 0.35 + R0() * 0.7, 0.11 * (0.4 + R0()), R0() * 1.2 - 0.6, 4500 + R0() * 2500); }
  // the jackpot: a pouring cascade of coins out of the window
  for (let i = 0; i < 520; i++) { const t = B.burst + 0.04 + 1.3 * Math.pow(R0(), 1.5); addClink(t, 0.2 * (0.4 + R0()), -0.5 + R0() * 0.6, 2600 + R0() * 4200); }
  // the turn: a sharp clash of hundreds of keys at once
  for (let i = 0; i < 90; i++) addClink(B.turn + R0() * 0.09, 0.3 * (0.5 + R0()), R0() * 1.8 - 0.9, 1800 + R0() * 3000);
  // the swarm pressing on the door, and the swell into the white
  for (let i = 0; i < 120; i++) addClink(B.slam + 0.05 + R0() * 1.2, 0.22 * (0.4 + R0()), R0() * 1.6 - 0.8);
  for (let i = 0; i < 240; i++) addClink(B.lunge + 0.3 + 1.1 * Math.pow(R0(), 0.6), 0.3 * (0.4 + R0()), R0() * 1.6 - 0.8, 2200 + R0() * 3800);
  CL.sort((a, b) => a.t - b.t);
  // Kreek's hand slapping the glass (the peaks of his slap, 1.6 a second)
  const SLAPS = []; for (let n = 0; n < 40; n++) { const t = (0.25 + n) / 1.6; if (t > B.hello + 0.05 && t < B.burst - 0.05) SLAPS.push(t); }
  // thuds: [t, gain, fc]
  const THUDS = [[B.land, 0.55, 100], [B.burst + 0.02, 0.6, 80], [B.slideEnd, 0.45, 110], [B.door + 0.33, 0.45, 160], [B.stumble + 0.45, 0.55, 95],
    [B.slam, 1.0, 60], [B.launch, 0.9, 45]];
  // whooshes: [t, dur, gain]
  const WH = [[B.whip, 0.45, 0.35], [B.flip, 0.75, 0.4], [9.25, 0.45, 0.35], [B.slide, 0.75, 0.3], [B.turn - 0.05, 0.35, 0.5], [15.55, 0.6, 0.3], [B.mateoBack, 0.6, 0.3], [B.step, 0.5, 0.35], [B.lunge, 0.9, 0.45]];
  const clinkPh = new Float64Array(CL.length * 4);
  const reL = new Reverb(31), reR = new Reverb(32);
  const humLP = new OnePole(90), humLP2 = new OnePole(90), whF = new SVF(), glF = new SVF(), roarLP = new OnePole(260), roarLP2 = new OnePole(180), alF = new SVF();
  let ci0 = 0, ph1 = 0, ph2 = 0, phA = 0;
  const PART = [1, 1.62, 2.31, 3.17];
  const white = () => R0() * 2 - 1;
  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0;
    const duck = 1 - 0.5 * VE[n];
    const hush = 1 - 0.85 * smooth(B.quiet - 0.05, B.quiet + 0.25, v) * (1 - smooth(B.lunge - 0.1, B.lunge + 0.3, v));
    // --- the bed: a deep hum, a little louder as they come ---
    {
      const k = (0.5 + 0.5 * smooth(0, T_END, v)) * hush;
      ph1 += 55 / SR; ph2 += 82.6 / SR;
      const h = Math.sin(TAU * ph1) * 0.6 + Math.sin(TAU * ph2) * 0.35 + humLP2.run(humLP.run(white())) * 3.0;
      const s = h * 0.09 * k * duck;
      l += s; r += s;
    }
    // --- the alarm (from 0:14): a two-tone klaxon, ducked under the voices; muffled once the hatch is shut, gone after the launch ---
    if (v > B.alarm) {
      const k = smooth(B.alarm, B.alarm + 0.05, v) * (0.55 + 0.45 * (1 - smooth(16, 19, v))) * (1 - 0.55 * smooth(B.slam - 0.05, B.slam + 0.1, v)) * (1 - smooth(B.launch, B.launch + 0.6, v));
      const f = ((v - B.alarm) % 1.0) < 0.5 ? 620 : 830;
      phA += f / SR;
      const sq = Math.tanh(Math.sin(TAU * phA) * 3) * 0.6 + Math.sin(TAU * phA * 2) * 0.2;
      const o = alF.run(sq, v > B.slam ? 700 : 1800, 0.7).lp * 0.1 * k * (1 - 0.65 * VE[n]);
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
    // --- the slaps on the glass ---
    for (const t of SLAPS) { const dt = v - t; if (dt >= 0 && dt < 0.25) { const s = (Math.sin(TAU * 140 * dt) * env(dt, 0.003, 0.05) * 0.4 + white() * env(dt, 0.001, 0.012) * 0.25 + Math.sin(TAU * 1100 * dt) * env(dt, 0.002, 0.025) * 0.12) * 0.8; l += s * 1.1; r += s * 0.9; wet += s * 0.2; } }
    // --- thuds (the hatch slam rings) ---
    for (const [t, g, fc] of THUDS) { const dt = v - t; if (dt >= 0 && dt < 1.5) {
      const s = (Math.sin(TAU * fc * dt * (1 - 0.3 * dt)) * env(dt, 0.004, 0.12) + white() * env(dt, 0.002, 0.025) * 0.5) * g * 0.6;
      l += s; r += s; wet += s * 0.4;
      if (t === B.slam || t === B.door + 0.33) { const m = (Math.sin(TAU * 183 * dt) * 0.5 + Math.sin(TAU * 431 * dt) * 0.35 + Math.sin(TAU * 772 * dt) * 0.25) * env(dt, 0.003, t === B.slam ? 0.45 : 0.2) * g * 0.35; l += m; r += m; wet += m * 0.5; } } }
    // --- whooshes ---
    { let w = 0; for (const [t, d, g] of WH) { const u = (v - t) / d; if (u >= 0 && u < 1) w += Math.sin(Math.PI * u) ** 2 * g; }
      if (w > 0) { const s = whF.run(white(), 500 + 1500 * w, 0.6).bp * w * 0.9; l += s; r += s; } else whF.run(0, 500, 0.6); }
    // --- the window bursting: a shatter ---
    { const dt = v - B.burst; if (dt >= 0 && dt < 1.6) { const s = glF.run(white(), 6000, 0.4).hp * env(dt, 0.003, 0.25) * 0.6; l += s; r += s * 0.9; wet += s * 0.4;
      for (let k = 0; k < 6; k++) { const t2 = dt - k * 0.07; if (t2 > 0) { const p = Math.sin(TAU * (3000 + k * 700) * t2) * env(t2, 0.001, 0.04) * 0.15; l += p; r += p; } } } else glF.run(0, 6000, 0.4); }
    // --- the reload: two clicks and a slap; the locker latch ---
    for (const [t, g] of [[B.reload + 0.15, 0.55], [B.reload + 0.32, 0.65], [B.reload + 0.5, 0.45], [B.door, 0.4]]) { const dt = v - t; if (dt >= 0 && dt < 0.08) { const s = white() * env(dt, 0.0008, 0.008) * g + Math.sin(TAU * 1600 * dt) * env(dt, 0.001, 0.015) * g * 0.5; l += s; r += s; } }
    // --- the launch: a roar that cuts out when the cheering stops ---
    { const dt = v - B.launch; if (dt > -0.1 && dt < B.quiet - B.launch + 0.4) { const k = smooth(-0.1, 0.1, dt) * (1 - 0.45 * smooth(0.4, 1.4, dt)) * (1 - smooth(B.quiet - B.launch - 0.1, B.quiet - B.launch + 0.25, dt)); const s = roarLP2.run(roarLP.run(white())) * 6.5 * k; l += s; r += s; wet += s * 0.25; } }
    // --- the last swell into the white: a bright metal shimmer, cut short by the loop ---
    { const dt = v - (T_END - 0.3); if (dt >= 0 && dt < 0.7) { const s = (Math.sin(TAU * 1320 * dt) + Math.sin(TAU * 1980 * dt) * 0.6 + Math.sin(TAU * 2960 * dt) * 0.4) * env(dt, 0.15, 0.25) * 0.22; l += s; r += s; wet += s * 0.5; } }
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
