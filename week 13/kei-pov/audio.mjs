// The soundtrack for "What if you were a Kei on the Jupiter 2011 mission?", synced to src/timeline.js. The voice lines are the
// first video's clips (sounds/, the same cuts jupiter-rescue uses), placed one voice at a time where they land on the picture;
// every gun burst is a slice of the clip's own gunfire (sounds/gunfire.wav), never a made-up zap.
// Under them: a low hum, the keys' metal clinking all round you (you fly in the swarm; it thins as CaseOh shoots), a whoosh
// for every flight and turn, the punch, Kreek's door slam and his hand slapping the glass, the glass cracking and bursting,
// a gold "shing" at every touch, coins at each shot, the alarm from 0:13, the locker door, Mateo's fall, the reload clicks,
// the pod door's motor and the blaster charging, the last shot, and a shimmer into the white. Every onset is soft (4 ms+).
// The loop: the last 0.4 s fades over into the lead-in of frame 0 (Mateo's "Help!", which starts 0.08 s into the video).
//   node audio.mjs  -> out/soundtrack.wav
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_END, T_SHOT, B, SHOT_T, CREW, CELL } from './src/timeline.js';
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
// (mateo_help2: "Help! The Keis are chasing me! Keis! Keis! Keis!"; speed_no: "No! No!"; speed_scream: his yell as the gold
// takes him; kreek2: two "Hello?"s; joe: "He can't see me" x3; mateo_algo: "O algo! O algo!"; caseoh_gun: "I got a gun!" (at
// the first shots); mateo_yell: as he slips on the coins; caseoh_reload: "Reloading!" (only after the empty clicks at the end))
export const VOICE = [
  ['mateo_help2', -0.12, 1.0, 0.0],
  ['speed_no', 3.98, 1.0, 0.1],
  ['speed_scream', B.touch1 + 0.02, 0.85, 0.05],
  ['kreek2', B.hello, 1.0, 0.15],
  ['kreek_scream', B.burst + 0.05, 0.85, 0.12, 1.6],
  ['caseoh_gun', B.gunLine, 0.95, 0.0],
  ['joe', B.joeLine, 1.05, -0.1],
  ['mateo_algo', 21.45, 1.0, 0.0],
  ['caseoh_yell', 24.0, 0.75, 0.0],
  ['caseoh_reload', B.reload, 1.0, 0.0],
  ['mateo_yell', B.stumble + 0.08, 0.85, 0.0],
];
// the clip's own gunfire, sliced for each burst: [src start, src end, video start, gain]
// (the last three, at the Keis round you, are single short slices)
const GUNFIRE = [[2.6, 3.25, 14.0, 0.55], [0.0, 5.69, 21.0, 0.6], [0.0, 5.69, 26.69, 0.62], [0.8, 2.3, 32.38, 0.62], [3.4, 4.85, 33.88, 0.6],
  ...B.aimed.map((t, i) => [0.04 + i * 0.6, 0.26 + i * 0.6, t - 0.04, 0.8])];

export function makeSoundtrack(outFile) {
  const LEAD = 0.6, T0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const VL = new Float32Array(N), VR = new Float32Array(N), VE = new Float32Array(N);
  const idx = (t) => Math.round((t - T0) * SR);
  const put = (x, i0, g, pan, a, b, fi = 0.004, fo = 0.08, bufL = VL, bufR = VR) => {
    const n = b - a;
    for (let i = 0; i < n && i0 + i < N; i++) { if (i0 + i < 0) continue;
      const t = i / SR, tt = (n - i) / SR; const k = Math.min(1, t / fi, tt / fo);
      const s = x[a + i] * g * k; bufL[i0 + i] += s * (1 - pan); bufR[i0 + i] += s * (1 + pan); }
  };
  // ---- the voices (and how loud they are, to duck the bed) ----
  for (const [f, t0, g, pan, dur] of VOICE) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    put(x, idx(t0), g, pan, 0, dur ? Math.min(x.length, Math.round(dur * SR)) : x.length, 0.004, dur ? 0.3 : 0.02);
  }
  { let e = 0; const a = 1 - Math.exp(-1 / (0.01 * SR)), d = 1 - Math.exp(-1 / (0.25 * SR));
    for (let n = 0; n < N; n++) { const x = Math.abs(VL[n] + VR[n]) * 0.5; e += (x > e ? a : d) * (x - e); VE[n] = Math.min(1, e * 3); } }
  // ---- the gunfire (not a voice: it doesn't duck the bed); the last shot is one big blast ----
  const GL = new Float32Array(N), GR = new Float32Array(N);
  { const x = readWav(path.join(ROOT, 'sounds', 'gunfire.wav'));
    for (const [a, b, t0, g] of GUNFIRE) put(x, idx(t0), g, 0.0, Math.round(a * SR), Math.min(x.length, Math.round(b * SR)), 0.006, 0.12, GL, GR);
    put(x, idx(T_SHOT - 0.01), 1.0, 0.0, 0, Math.round(0.4 * SR), 0.003, 0.15, GL, GR); }

  // ---- events ----
  const R0 = rng(2015);
  const CL = [];
  const addClink = (t, g, pan, f = 2400 + R0() * 2600) => CL.push({ t, f, g, pan });
  // the swarm round you: dense while you fly in it, thinning as CaseOh shoots it down, a handful at the end
  const dens = (v) => keys([[0, 0.9], [B.whipEnd, 1.0], [B.volley0, 1.0], [B.volley1, 0.28], [B.aimed[2], 0.22], [B.aimed[2] + 0.1, 0.03], [T_SHOT, 0.03]], v);
  for (let t = -LEAD; t < VIDEO_DURATION; ) {
    const d = dens(Math.max(0, Math.min(t, T_END)));
    const rate = 12 + 70 * d;
    addClink(t, 0.06 + 0.13 * d, R0() * 1.6 - 0.8);
    t += -Math.log(1 - R0() * 0.999) / rate;
  }
  // coins: a jingle at each shot, then ticks as they land
  for (const t of SHOT_T) {
    for (let i = 0; i < 12; i++) addClink(t + 0.01 + R0() * 0.12, 0.16 * (0.4 + R0()), R0() * 1.2 - 0.6, 3000 + R0() * 3500);
    for (let i = 0; i < 9; i++) addClink(t + 0.35 + R0() * 0.7, 0.1 * (0.4 + R0()), R0() * 1.2 - 0.6, 4500 + R0() * 2500); }
  // the Keis piling onto Kreek's glass, and pouring in through it
  for (let i = 0; i < 40; i++) addClink(8.4 + R0() * 0.9, 0.2 * (0.4 + R0()), R0() * 1.2 - 0.4);
  for (let i = 0; i < 70; i++) addClink(B.burst + 0.05 + R0() * 0.6, 0.25 * (0.4 + R0()), R0() * 1.6 - 0.8);
  // the last shot: you burst into coins
  for (let i = 0; i < 160; i++) addClink(T_SHOT + 0.02 + 0.45 * Math.pow(R0(), 0.7), 0.3 * (0.4 + R0()), R0() * 1.8 - 0.9, 2200 + R0() * 4200);
  CL.sort((a, b) => a.t - b.t);
  // Kreek's hand slapping the glass (the peaks of his slap, 1.6 a second)
  const SLAPS = []; for (let n = 0; n < 40; n++) { const t = (0.25 + n) / 1.6; if (t > B.hello + 0.05 && t < B.tap - 0.05) SLAPS.push(t); }
  // thuds: [t, gain, fc]
  const THUDS = [[B.hit, 1.0, 70], [B.slam, 0.7, 120], [B.door + 0.28, 0.45, 160], [B.stumble + 0.5, 0.55, 95], [B.catchCell, 0.35, 140], [T_SHOT, 1.1, 50],
    ...[0, 1, 2].map((k) => [B.belt + 0.12 + k * 0.17, 0.22, 180])];
  // whooshes: [t, dur, gain]
  const WH = [[B.under - 0.3, 0.7, 0.45], [B.hit, 0.5, 0.35], [8.35, 0.55, 0.35], [B.burst, 0.5, 0.35], [B.backOut, 0.7, 0.3], [B.toLockers, 0.9, 0.4],
    [B.door + 0.05, 0.4, 0.3], [B.run - 0.1, 0.8, 0.35], [34.3, 0.8, 0.4], [B.click, 0.25, 0.3], [B.belt, 0.25, 0.3], [B.slap - 0.1, 0.25, 0.3], [B.snap, 0.35, 0.45], ...CREW.filter((c) => c.caught > 0).map((c) => [c.caught - 0.35, 0.4, 0.3])];
  // the touches: a gold shing
  const SHING = CREW.filter((c) => c.caught > 0).map((c) => c.caught);
  const clinkPh = new Float64Array(CL.length * 4);
  const reL = new Reverb(31), reR = new Reverb(32);
  const humLP = new OnePole(90), humLP2 = new OnePole(90), whF = new SVF(), glF = new SVF(), alF = new SVF(), boomLP = new OnePole(200);
  let ci0 = 0, ph1 = 0, ph2 = 0, phA = 0, phM = 0, phC = 0;
  const PART = [1, 1.62, 2.31, 3.17];
  const white = () => R0() * 2 - 1;
  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0;
    const duck = 1 - 0.5 * VE[n];
    // --- the bed: a deep hum, a little louder as the end nears ---
    {
      const k = 0.5 + 0.5 * smooth(0, T_SHOT, v);
      ph1 += 55 / SR; ph2 += 82.6 / SR;
      const h = Math.sin(TAU * ph1) * 0.6 + Math.sin(TAU * ph2) * 0.35 + humLP2.run(humLP.run(white())) * 3.0;
      const s = h * 0.09 * k * duck;
      l += s; r += s;
    }
    // --- the alarm (from 0:13): a two-tone klaxon, ducked under the voices; gone at the last shot ---
    if (v > B.alarm && v < T_SHOT + 0.05) {
      const k = smooth(B.alarm, B.alarm + 0.05, v) * (0.55 + 0.45 * (1 - smooth(15, 18, v))) * (1 - smooth(T_SHOT - 0.05, T_SHOT + 0.05, v));
      const f = ((v - B.alarm) % 1.0) < 0.5 ? 620 : 830;
      phA += f / SR;
      const sq = Math.tanh(Math.sin(TAU * phA) * 3) * 0.6 + Math.sin(TAU * phA * 2) * 0.2;
      const o = alF.run(sq, 1800, 0.7).lp * 0.085 * k * (1 - 0.65 * VE[n]);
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
    for (const t of SLAPS) { const dt = v - t; if (dt >= 0 && dt < 0.25) { const s = (Math.sin(TAU * 140 * dt) * env(dt, 0.003, 0.05) * 0.4 + white() * env(dt, 0.001, 0.012) * 0.25 + Math.sin(TAU * 1100 * dt) * env(dt, 0.002, 0.025) * 0.12) * 0.75; l += s * 0.9; r += s * 1.1; wet += s * 0.2; } }
    // --- your tap on the glass, and the cracks running out from it ---
    { const dt = v - B.tap; if (dt >= 0 && dt < 0.2) { const s = (Math.sin(TAU * 2300 * dt) * env(dt, 0.001, 0.03) + Math.sin(TAU * 3700 * dt) * env(dt, 0.001, 0.02) * 0.6) * 0.35; l += s; r += s; wet += s * 0.5; } }
    for (let k = 0; k < 9; k++) { const t = B.tap + 0.06 + k * 0.045 + 0.02 * Math.sin(k * 7); const dt = v - t; if (dt >= 0 && dt < 0.05) { const s = white() * env(dt, 0.0005, 0.006) * 0.35 * (0.5 + k / 9); l += s; r += s; } }
    // --- thuds (the punch, the door slam ring) ---
    for (const [t, g, fc] of THUDS) { const dt = v - t; if (dt >= 0 && dt < 1.5) {
      const s = (Math.sin(TAU * fc * dt * (1 - 0.3 * dt)) * env(dt, 0.004, t === T_SHOT ? 0.4 : 0.12) + white() * env(dt, 0.002, 0.025) * 0.5) * g * 0.6;
      l += s; r += s; wet += s * 0.4;
      if (t === B.slam || t === B.door + 0.28) { const m = (Math.sin(TAU * 183 * dt) * 0.5 + Math.sin(TAU * 431 * dt) * 0.35 + Math.sin(TAU * 772 * dt) * 0.25) * env(dt, 0.003, 0.25) * g * 0.35; l += m; r += m; wet += m * 0.5; } } }
    // --- whooshes ---
    { let w = 0; for (const [t, d, g] of WH) { const u = (v - t) / d; if (u >= 0 && u < 1) w += Math.sin(Math.PI * u) ** 2 * g; }
      if (w > 0) { const s = whF.run(white(), 500 + 1500 * w, 0.6).bp * w * 0.9; l += s; r += s; } else whF.run(0, 500, 0.6); }
    // --- the window bursting: a shatter ---
    { const dt = v - B.burst; if (dt >= 0 && dt < 1.6) { const s = glF.run(white(), 6000, 0.4).hp * env(dt, 0.003, 0.25) * 0.6; l += s; r += s * 0.9; wet += s * 0.4;
      for (let k = 0; k < 6; k++) { const t2 = dt - k * 0.07; if (t2 > 0) { const p = Math.sin(TAU * (3000 + k * 700) * t2) * env(t2, 0.001, 0.04) * 0.15; l += p; r += p; } } } else glF.run(0, 6000, 0.4); }
    // --- the touches: a bright gold shing (a bell chord that rings out) ---
    for (const t of SHING) { const dt = v - t; if (dt >= 0 && dt < 1.6) {
      const s = (Math.sin(TAU * 1568 * dt) * 0.5 + Math.sin(TAU * 2093 * dt) * 0.4 + Math.sin(TAU * 2637 * dt) * 0.3 + Math.sin(TAU * 3136 * dt * (1 + 0.02 * dt)) * 0.25) * env(dt, 0.004, 0.45) * 0.24;
      l += s; r += s; wet += s * 0.8; } }
    // --- the reload: two clicks and a slap ---
    // --- the empty gun: click, click; the slap of the fresh cell going in ---
    for (const [t, g] of [[B.click, 0.75], [B.click + 0.2, 0.8], [B.slap, 1.0]]) { const dt = v - t; if (dt >= 0 && dt < 0.12) { const s = white() * env(dt, 0.0008, t === B.slap ? 0.02 : 0.008) * g + Math.sin(TAU * (t === B.slap ? 900 : 1600) * dt) * env(dt, 0.001, t === B.slap ? 0.05 : 0.015) * g * 0.6; l += s; r += s; wet += s * 0.3; } }
    // --- the spent cell hitting the floor (a hollow metal clatter at each bounce) ---
    for (const [t, sp] of CELL.bounces) { const dt = v - t; if (dt >= 0 && dt < 0.4) { const g = Math.min(1, sp / 4) * 0.5; const s = (Math.sin(TAU * 1250 * dt) * 0.5 + Math.sin(TAU * 2710 * dt) * 0.35 + Math.sin(TAU * 4180 * dt) * 0.2) * env(dt, 0.001, 0.07) * g + white() * env(dt, 0.0005, 0.006) * g * 0.6; l += s * 0.9; r += s * 1.1; wet += s * 0.4; } }
    // --- the lights coming back on: a rising beep each ---
    B.lights.forEach((t, i) => { const dt = v - t; if (dt >= 0 && dt < 0.15) { const s = Math.sin(TAU * (880 * Math.pow(1.26, i)) * dt) * env(dt, 0.004, 0.06) * 0.22; l += s; r += s; wet += s * 0.3; } });
    // --- the pod door's motor (from 38.4) and the blaster charging before the last shot ---
    if (v > B.doorShut0 && v < T_SHOT + 0.05) {
      const k = smooth(B.doorShut0, B.doorShut0 + 0.3, v) * (1 - smooth(T_SHOT - 0.02, T_SHOT + 0.04, v));
      phM += (95 + 8 * Math.sin(v * 3)) / SR;
      const s = (Math.sin(TAU * phM) * 0.6 + Math.sin(TAU * phM * 2.02) * 0.3) * 0.05 * k * duck; l += s; r += s;
      const ch = smooth(B.lights[0], T_SHOT, v);
      if (ch > 0) { phC += (300 + 1500 * ch * ch) / SR; const c = (Math.sin(TAU * phC) + 0.4 * Math.sin(TAU * phC * 1.5)) * 0.09 * ch * k; l += c; r += c; wet += c * 0.3; }
    }
    // --- the last shot: a deep boom under the clip's blast ---
    { const dt = v - T_SHOT; if (dt >= 0 && dt < 1.0) { const s = boomLP.run(white()) * 5.0 * env(dt, 0.004, 0.3); l += s; r += s; wet += s * 0.4; } }
    // --- the swell into the white: a bright metal shimmer, cut short by the loop ---
    { const dt = v - (T_SHOT + 0.1); if (dt >= 0 && dt < 0.9) { const s = (Math.sin(TAU * 1320 * dt) + Math.sin(TAU * 1980 * dt) * 0.6 + Math.sin(TAU * 2960 * dt) * 0.4) * env(dt, 0.15, 0.3) * 0.2; l += s; r += s; wet += s * 0.5; } }
    const rv = 0.35;
    l += reL.run(wet) * rv; r += reR.run(wet) * rv;
    L[n] = l + VL[n] * 0.95 + GL[n]; R[n] = r + VR[n] * 0.95 + GR[n];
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
