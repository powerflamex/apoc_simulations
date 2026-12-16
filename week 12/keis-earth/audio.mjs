// The soundtrack for "What if the Keis from Jupiter 2011 came to Earth?", synced to src/timeline.js.
// One voice at a time: CaseOh's lines (from jupiter-2011's clip) and the clip's own gunfire under his yell. (Dec 12: the
// news-report voice and the crash are gone with the new opening.) The rest is made here: from frame 0 the crowd's screams
// and the keys' clinking, loud; the night plaza's murmur, car alarms, steam, the keys' clinking (nearer = louder and denser),
// the dive at your lens, the screen flips, the bus, running feet, coins, the reload clicks, the hatch slam, the swell into the
// white. The scene sounds run on the story clock (sceneT). Every onset is soft (2 ms+). The loop: the last 0.4 s fades over
// into the lead-in of frame 0.
//   node audio.mjs  -> out/soundtrack.wav
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, B, SHOTS, frontZ, podPos, sceneT, OFF, LS } from './src/timeline.js';
import { rng, smooth, clamp } from './src/util.js';

const SR = 48000, TAU = Math.PI * 2;
const ROOT = path.dirname(fileURLToPath(import.meta.url));
class OnePole { constructor(fc) { this.y = 0; this.set(fc); } set(fc) { this.a = 1 - Math.exp(-TAU * fc / SR); } run(x) { return (this.y += this.a * (x - this.y)); } }
class SVF { constructor() { this.l = 0; this.b = 0; }
  run(x, fc, q) { const f = 2 * Math.sin(Math.PI * Math.min(Math.max(fc, 20), SR / 8) / SR); this.l += f * this.b; const h = x - this.l - q * this.b; this.b += f * h; return { lp: this.l, bp: this.b, hp: h }; } }
class Reverb {
  constructor(seed) { const r = rng(seed); this.combs = [1557, 1617, 1491, 1422, 1277, 1356].map((n) => ({ buf: new Float32Array(Math.round(n * (1 + r() * 0.05) * 1.4)), i: 0, lp: 0 })); this.aps = [556, 441, 341].map((n) => ({ buf: new Float32Array(n), i: 0 })); }
  run(x, fb = 0.82, damp = 0.35) { let y = 0; for (const c of this.combs) { const o = c.buf[c.i]; c.lp = o * (1 - damp) + c.lp * damp; c.buf[c.i] = x + c.lp * fb; c.i = (c.i + 1) % c.buf.length; y += o; } y /= this.combs.length;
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

// the voices: [file, video start (s), gain, pan, ducks the bed?]
const V = (o) => o - OFF;           // story time -> video time
const VOICE = [
  ['caseoh_gun', V(B.gun + 0.25), 1.0, -0.15, 1],
  ['caseoh_yell', V(B.fire0), 0.75, -0.15, 1],
  ['caseoh_reload', V(B.reload), 1.0, -0.15, 1],
];
// the clip's own gunfire under the yell (jupiter-2011's clip A 37.76-43.45, its background track): [file, video start, gain,
// pan, from (s into the file), length]. It stops while the one in front of you comes close, comes back with that shot, and a
// second pass of its middle covers the longer gun stretch.
const GAP0 = V(SHOTS.filter((t) => t < B.burstLens).pop() + 0.12), GAP1 = V(B.burstLens);
const SFX = [['gunfire', V(B.fire0), 0.75, 0.05, 0, GAP0 - V(B.fire0)], ['gunfire', GAP1, 0.75, 0.05, GAP0 - V(B.fire0), 5.69 - (GAP0 - V(B.fire0))]];
SFX.push(['gunfire', GAP1 + SFX[1][5] - 0.08, 0.75, 0.05, 1.0, V(B.fire1) + 0.25 - (GAP1 + SFX[1][5] - 0.08)]);

export function makeSoundtrack(outFile) {
  const LEAD = 0.6, T0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const VL = new Float32Array(N), VR = new Float32Array(N), VE = new Float32Array(N), DK = new Float32Array(N);
  const idx = (t) => Math.round((t - T0) * SR);
  for (const [f, t0, g, pan, dk] of VOICE) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    const i0 = idx(t0);
    for (let i = 0; i < x.length && i0 + i < N; i++) {
      const tv = t0 + i / SR;
      // (the news dips under the crash, so the crash hits)
      const gg = g;
      const s = x[i] * gg; VL[i0 + i] += s * (1 - pan); VR[i0 + i] += s * (1 + pan); DK[i0 + i] = Math.max(DK[i0 + i], dk); }
  }
  { let e = 0; const a = 1 - Math.exp(-1 / (0.01 * SR)), d = 1 - Math.exp(-1 / (0.3 * SR));
    for (let n = 0; n < N; n++) { const x = Math.abs(VL[n] + VR[n]) * 0.5; e += (x > e ? a : d) * (x - e); VE[n] = Math.min(1, e * 3) * (DK[n] || 0.5); } }
  for (const [f, t0, g, pan, from, len] of SFX) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    const i0 = idx(t0), j0 = Math.round(from * SR), n = Math.min(Math.round(len * SR), x.length - j0), fd = Math.round(0.03 * SR);
    for (let i = 0; i < n && i0 + i < N; i++) { const s = x[j0 + i] * g * Math.min(1, i / fd, (n - i) / fd); VL[i0 + i] += s * (1 - pan); VR[i0 + i] += s * (1 + pan); }
  }

  const R0 = rng(4242);
  const white = () => R0() * 2 - 1;
  // ---- clinks (the keys): { t, f, g, pan } ----
  const CL = [];
  const addClink = (t, g, pan, f = 2400 + R0() * 2600) => CL.push({ t, f, g, pan });
  const S_END = T_END + OFF;
  for (let t = OFF - 0.7; t < S_END + 0.1; ) {
    const tt = Math.min(t, S_END);
    const d = tt < B.wave0 ? 40 : Math.max(2, -frontZ(tt));
    const near = clamp(1.4 / Math.pow(d / 8, 0.8), 0.08, 1.3) + (tt < B.pour ? 0.35 : 0);      // (frame 0: loud from the start)
    const rate = 18 + 80 * clamp(near, 0, 1);
    addClink(t, 0.05 + 0.15 * near, R0() * 1.6 - 0.8);
    t += -Math.log(1 - R0() * 0.999) / rate;
  }
  // swells: the pour, the stalls, the bus, the wave, the lens Kei (one, close), the surge, the end
  for (const [t0, t1, n, g] of [[OFF - 0.7, OFF + 1.9, 150, 0.2], [B.pour, B.pour + 1.8, 260, 0.26], [13.2, 14.6, 90, 0.16], [B.swoop - 0.5, B.swoop + 0.4, 50, 0.22], [20.6, 21.6, 80, 0.16], [22.8, 25.5, 160, 0.2],
    [LS(45.9), LS(46.6), 160, 0.3], [LS(46.6), LS(47.4), 200, 0.34]])
    for (let i = 0; i < n; i++) addClink(t0 + (t1 - t0) * Math.pow(R0(), 0.8), g * (0.5 + R0()), R0() * 1.6 - 0.8);
  for (const t of [26.05, 26.4, 27.1, 27.8, B.lens2 - 0.2, B.lens2 + 0.15, B.lens2 + 0.9, B.lens2 + 1.5]) addClink(t, 0.22, t > B.lens2 - 0.3 ? 0.3 : 0.0, 1800 + R0() * 400);
  // the dive at your lens: one key, very close, ringing past from right to left
  for (const [t, pan] of [[B.swoop - 0.25, 0.1], [B.swoop - 0.05, 0.0], [B.swoop + 0.15, -0.2], [B.swoop + 0.3, -0.6]]) addClink(t, 0.34, pan, 1700 + R0() * 300);
  // the one blasted in front of you: its coins hit the lens
  for (let i = 0; i < 26; i++) addClink(B.burstLens + 0.22 + Math.pow(R0(), 1.4) * 0.45, 0.2 * (0.5 + R0()), R0() * 1.0 - 0.5, 4200 + R0() * 3000);
  // coins at each shot, then landing ticks
  for (const t of SHOTS) { for (let i = 0; i < 12; i++) addClink(t + 0.01 + R0() * 0.12, 0.13 * (0.4 + R0()), R0() * 1.2 - 0.6, 3000 + R0() * 3500);
    for (let i = 0; i < 10; i++) addClink(t + 0.35 + R0() * 0.6, 0.1 * (0.4 + R0()), R0() * 1.2 - 0.6, 4500 + R0() * 2500); }
  // the screen flips: digital blips
  const BLIPS = []; for (let k = 0; k < 24; k++) BLIPS.push(B.screen + (k === 0 ? 0 : 0.08 + R0() * 2.3));
  CL.sort((a, b) => a.t - b.t);
  // thuds: [t, gain, fc]
  const THUDS = [[B.hatch, 0.7, 120], [B.busStop - 0.05, 0.35, 70], [B.slam, 1.0, 70], [B.dive + 0.3, 0.4, 110]];
  for (let k = 0; k < 40; k++) THUDS.push([B.hit + 0.35 + Math.pow(R0(), 1.5) * 1.6, 0.15 + R0() * 0.3, 90 + R0() * 120]);    // debris landing
  // running feet: [t, gain, pan]
  const STEPS = [];
  for (let t = B.wave0 + 0.3; t < 27.5; t += 0.045 + R0() * 0.06) STEPS.push([t, 0.12 + 0.18 * R0() * smooth(22.7, 24.5, t) * (1 - smooth(26.0, 27.5, t)), R0() * 1.6 - 0.8]);
  for (let t = B.run2; t < B.arrive; t += 0.3) STEPS.push([t, 0.08 + 0.25 * smooth(B.run2, B.arrive, t), -0.4]);
  for (let t = B.run3; t < B.dive; t += 0.24) STEPS.push([t, 0.35 * (1 - smooth(B.run3, B.dive, t)) + 0.05, 0.0]);
  // whooshes: [t, dur, gain]
  const WH = [[B.pour - 0.05, 1.6, 0.5], [13.0, 1.2, 0.3], [B.swoop - 0.6, 1.05, 0.75], [20.5, 0.9, 0.3], [B.lens - 0.6, 1.0, 0.35], [B.lens2 - 0.6, 0.9, 0.25], [B.lensOff, 0.9, 0.25],
    [B.burstLens - 0.02, 0.5, 0.4], [B.pull - 0.1, 0.6, 0.45]];
  const clinkPh = new Float64Array(CL.length * 4);
  const reL = new Reverb(31), reR = new Reverb(32);
  const humLP = new OnePole(80), humLP2 = new OnePole(80), roarLP = new OnePole(500), roarLP2 = new OnePole(260), boomLP = new OnePole(140), splF = new SVF(), hissF = new SVF();
  const mF1 = new SVF(), mF2 = new SVF(), mF3 = new SVF(), sF = new SVF(), whF = new SVF(), busLP = new OnePole(120), alF = new SVF();
  let phA = 0, phA2 = 0, phB = 0, phW = 0, ci0 = 0, lastVt = -1e9;
  const PART = [1, 1.62, 2.31, 3.17];
  // the screams: many voices gliding up and down, each a vowel-ish buzz through a formant
  const SCR = [];
  // frame 0: one loud scream right away, others joining (it also plays under the loop's white, into frame 0)
  SCR.push({ t: OFF - 0.08, d: 1.7, f: 1050, pan: -0.15, g: 2.6, ph: 0, F: new SVF() });
  for (let k = 0; k < 7; k++) SCR.push({ t: OFF - 0.5 + R0() * 2.2, d: 0.8 + R0() * 1.0, f: 750 + R0() * 550, pan: R0() * 1.6 - 0.8, g: 0.9 + R0() * 0.6, ph: 0, F: new SVF() });
  for (let k = 0; k < 26; k++) SCR.push({ t: B.pour + 0.2 + Math.pow(R0(), 1.3) * 15.5, d: 0.6 + R0() * 1.1, f: 700 + R0() * 600, pan: R0() * 1.6 - 0.8, g: 0.5 + R0() * 0.5, ph: 0, F: new SVF() });
  for (let k = 0; k < 18; k++) SCR.push({ t: 22.8 + R0() * 4.2, d: 0.5 + R0() * 0.9, f: 750 + R0() * 650, pan: R0() * 1.6 - 0.8, g: 0.6 + R0() * 0.5, ph: 0, F: new SVF() });
  // the cheer: whoops
  const WHOOP = []; for (let k = 0; k < 14; k++) WHOOP.push({ t: B.cheer + 0.1 + R0() * 1.9, d: 0.35 + R0() * 0.5, f: 500 + R0() * 500, pan: R0() * 1.6 - 0.8, ph: 0, F: new SVF() });
  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    const vt = sceneT(v);                                   // the story clock (after the white: the lead-in to frame 0)
    let l = 0, r = 0, wet = 0;
    const duck = 1 - 0.55 * VE[n];
    // --- the city at night: a low hum and distant traffic ---
    { const s = humLP2.run(humLP.run(white())) * 2.6 * 0.12 * duck; l += s; r += s; }
    // --- the crowd: murmur, louder after the hit, the cheer, the hush, then (from the pour) screams ---
    {
      const mur = 0.5 * (vt < B.hit ? 1 : 1.4) * (1 - smooth(B.hush - 0.05, B.hush + 0.35, vt)) + 0.9 * smooth(B.cheer, B.cheer + 0.4, vt) * (1 - smooth(B.hush - 0.1, B.hush + 0.2, vt))
        + 0.5 * (1 - smooth(26, 30, vt));          // (panic from frame 0)
      const w = white();
      const s = (mF1.run(w, 420 + 80 * Math.sin(vt * 1.7), 0.6).bp * 0.7 + mF2.run(w, 1100 + 200 * Math.sin(vt * 2.3), 0.5).bp * 0.5 + mF3.run(w, 2500, 0.4).bp * 0.25 * smooth(B.cheer, B.cheer + 0.3, vt) * (1 - smooth(B.hush - 0.1, B.hush + 0.2, vt)))
        * (0.7 + 0.3 * Math.sin(vt * 3.1) * Math.sin(vt * 1.3)) * mur * 0.16 * duck;
      l += s; r += s * 0.95; wet += s * 0.3;
      for (const W of WHOOP) { const u = (vt - W.t) / W.d; if (u > 0 && u < 1) { W.ph += W.f * (1 + 0.4 * Math.sin(Math.PI * u)) / SR; const sq = Math.tanh(Math.sin(TAU * W.ph) * 2.5); const o = W.F.run(sq, 1400, 0.5).bp * Math.sin(Math.PI * u) * 0.05 * duck; l += o * (1 - W.pan); r += o * (1 + W.pan); wet += o * 0.3; } }
      for (const S of SCR) { const u = (vt - S.t) / S.d; if (u > 0 && u < 1) { const f = S.f * (1 + 0.25 * Math.sin(Math.PI * u) + 0.03 * Math.sin(vt * 38)); S.ph += f / SR; const sq = Math.tanh(Math.sin(TAU * S.ph) * 3); const o = S.F.run(sq, 1700 + 600 * Math.sin(Math.PI * u), 0.35).bp * Math.pow(Math.sin(Math.PI * u), 0.7) * 0.045 * S.g * duck; l += o * (1 - S.pan); r += o * (1 + S.pan); wet += o * 0.4; } }
    }
    // --- the pod's roar as it falls at you (louder as it nears), a whistle ---
    if (vt < B.hit + 0.05) {
      const p = podPos(Math.min(vt, B.hit)), d = Math.max(30, Math.hypot(p.x, p.y - 2.6, p.z));
      const k = clamp(Math.pow(60 / d, 1.1), 0, 1.6) * smooth(-1.5, -0.3, vt) * (vt > B.hit ? 1 - (vt - B.hit) / 0.05 : 1);
      const s = roarLP2.run(roarLP.run(white())) * 5.5 * k * 0.5;
      phW += (900 - 300 * smooth(0, B.hit, vt)) / SR;
      const wsl = Math.sin(TAU * phW) * 0.04 * k;
      l += s + wsl; r += s + wsl; wet += s * 0.2;
    } else roarLP2.run(roarLP.run(0));
    // --- the crash: a deep boom, a crack, water ---
    { const dt = vt - B.hit;
      if (dt >= 0 && dt < 4) {
        const boom = (Math.sin(TAU * (55 * dt - 18 * dt * dt)) * env(dt, 0.004, 0.55) + boomLP.run(white()) * 3.5 * env(dt, 0.003, 0.6)) * 0.95;
        const crack = white() * env(dt, 0.001, 0.05) * 0.8;
        const spl = splF.run(white(), 3800, 0.5).bp * env(dt - 0.05, 0.02, 0.7) * 0.45;
        l += boom + crack + spl; r += boom + crack * 0.9 + spl * 1.1; wet += (boom + crack) * 0.5 + spl * 0.3;
      } else { boomLP.run(0); splF.run(0, 3800, 0.5); } }
    // --- car alarms (right): a whoop-whoop and a beep-beep, from the hit to ~16 s ---
    if (vt > B.hit + 0.3 && vt < 17.5) {
      const k = smooth(B.hit + 0.3, B.hit + 0.5, vt) * (1 - smooth(15.5, 17.5, vt)) * (1 - 0.8 * smooth(B.hush - 0.1, B.hush + 0.3, vt) * (1 - smooth(10.8, 11.2, vt))) * duck;
      const u = ((vt - B.hit) % 0.9) / 0.9; phA += (700 + 700 * u) / SR;
      const a1 = Math.tanh(Math.sin(TAU * phA) * 2) * 0.035 * k;
      const bb = ((vt - B.hit) % 0.5) < 0.25 ? 1 : 0; phA2 += 1250 / SR;
      const a2 = alF.run(Math.sin(TAU * phA2) * bb, 2500, 0.7).lp * 0.03 * k;
      l += a1 * 0.4 + a2 * 0.5; r += a1 + a2 * 0.9; wet += (a1 + a2) * 0.5;
    }
    // --- steam hiss from the wreck ---
    if (vt > B.hit + 0.3) { const k = smooth(B.hit + 0.3, B.hit + 1, vt) * (0.3 + 0.7 * Math.exp(-(vt - B.hit) / 5)) * (1 - 0.7 * smooth(B.hush, B.hush + 0.3, vt)) * (vt < 30 ? 1 : 0.2);
      const s = hissF.run(white(), 6000, 0.6).hp * 0.035 * k * duck; l += s; r += s; }
    // --- the hatch blowing: a pressure pop and a clang ---
    { const dt = vt - B.hatch; if (dt >= 0 && dt < 1.2) { const s = white() * env(dt, 0.001, 0.06) * 0.7 + (Math.sin(TAU * 310 * dt) * 0.5 + Math.sin(TAU * 742 * dt) * 0.3) * env(dt, 0.002, 0.3) * 0.25; l += s; r += s; wet += s * 0.5; } }
    // --- the first face rising: a low metal groan under the hush ---
    { const dt = vt - B.face; if (dt > 0 && dt < 1.6) { const s = Math.sin(TAU * (98 + 6 * dt) * dt) * Math.sin(Math.PI * dt / 1.6) * 0.06; l += s; r += s; wet += s * 0.5; } }
    // --- clinks ---
    { let s0 = 0, sl = 0, sr = 0;
      if (vt < lastVt) ci0 = 0; lastVt = vt;
      while (ci0 < CL.length && CL[ci0].t < vt - 0.25) ci0++;
      for (let i = ci0; i < CL.length; i++) {
        const c = CL[i]; const dt = vt - c.t; if (dt < 0) break;
        let s = 0;
        for (let p = 0; p < 4; p++) { clinkPh[i * 4 + p] += c.f * PART[p] / SR; s += Math.sin(TAU * clinkPh[i * 4 + p]) * env(dt, 0.0015, 0.05 / (1 + p * 0.6)) / (1 + p * 0.7); }
        s *= c.g * 0.5 * (1 - 0.35 * VE[n]);
        sl += s * (1 - c.pan) * 0.7; sr += s * (1 + c.pan) * 0.7; s0 += s;
      }
      l += sl; r += sr; wet += s0 * 0.3; }
    // --- the screen flips ---
    for (const t of BLIPS) { const dt = vt - t; if (dt >= 0 && dt < 0.12) { const s = Math.sin(TAU * 1760 * dt) * env(dt, 0.002, 0.03) * 0.08 + Math.sin(TAU * 880 * dt) * env(dt, 0.002, 0.05) * 0.05; l += s * 0.7; r += s; wet += s * 0.4; } }
    // --- the bus: engine, brakes, the doors ---
    if (vt > B.bus - 0.5 && vt < B.doors + 1.2) {
      const k = smooth(B.bus - 0.5, 20.5, vt) * (1 - smooth(B.busStop - 0.3, B.busStop + 0.4, vt));
      phB += (38 + 10 * k) / SR;
      const s = (Math.tanh(Math.sin(TAU * phB) * 3) * 0.5 + busLP.run(white()) * 2) * 0.05 * k * duck;
      const br = vt > B.busStop - 0.5 && vt < B.busStop + 0.4 ? sF.run(white(), 7000, 0.4).hp * 0.05 * Math.sin(Math.PI * (vt - B.busStop + 0.5) / 0.9) : 0;
      const dr = vt > B.doors && vt < B.doors + 0.7 ? white() * 0.06 * env(vt - B.doors, 0.01, 0.25) : 0;
      l += (s + br + dr) * 0.6; r += s + br + dr; wet += (br + dr) * 0.3;
    }
    // --- thuds ---
    for (const [t, g, fc] of THUDS) { const dt = vt - t; if (dt >= 0 && dt < 1.5) {
      const s = (Math.sin(TAU * fc * dt * (1 - 0.3 * dt)) * env(dt, 0.003, 0.12) + white() * env(dt, 0.002, 0.025) * 0.5) * g * 0.6;
      l += s; r += s; wet += s * 0.4;
      if (t === B.slam || t === B.hatch) { const m = (Math.sin(TAU * 183 * dt) * 0.5 + Math.sin(TAU * 431 * dt) * 0.35 + Math.sin(TAU * 772 * dt) * 0.25) * env(dt, 0.003, 0.4) * g * 0.35; l += m; r += m; wet += m * 0.5; } } }
    // --- running feet ---
    for (const [t, g, pan] of STEPS) { const dt = vt - t; if (dt >= 0 && dt < 0.06) { const s = (white() * env(dt, 0.001, 0.012) + Math.sin(TAU * 140 * dt) * env(dt, 0.002, 0.03)) * g * 0.5 * duck; l += s * (1 - pan); r += s * (1 + pan); } }
    // --- whooshes ---
    { let w = 0; for (const [t, d, g] of WH) { const u = (vt - t) / d; if (u >= 0 && u < 1) w += Math.sin(Math.PI * u) ** 2 * g; }
      if (w > 0) { const s = whF.run(white(), 500 + 1500 * w, 0.6).bp * w * 0.8; l += s; r += s; } else whF.run(0, 500, 0.6); }
    // --- the blaster out (two clicks), the reload clicks ---
    for (const [t, g] of [[B.gun + 0.1, 0.45], [B.gun + 0.22, 0.35], [B.reload + 0.3, 0.5], [B.reload + 0.47, 0.6], [B.reload + 0.75, 0.4]]) { const dt = vt - t; if (dt >= 0 && dt < 0.08) { const s = white() * env(dt, 0.0008, 0.008) * g + Math.sin(TAU * 1600 * dt) * env(dt, 0.001, 0.015) * g * 0.5; l += s; r += s; } }
    // --- the swell into the white: a bright metal shimmer, cut by the loop ---
    { const dt = vt - (T_END + OFF - 0.08); if (dt >= 0 && dt < 0.5) { const s = (Math.sin(TAU * 1320 * dt) + Math.sin(TAU * 1980 * dt) * 0.6 + Math.sin(TAU * 2960 * dt) * 0.4) * env(dt, 0.004, 0.12) * 0.25; l += s; r += s; wet += s * 0.5; } }
    const rv = 0.32;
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
