// The soundtrack for "What if the Jupiter 2011 crew fought back?", synced to src/timeline.js and src/plan.js. The voice lines are
// the series' clips (sounds/, cut from the first video's separated voice track and screams), placed one voice at a time where they
// land on the picture; every blaster shot is a slice of the clip's own gunfire (sounds/gunfire.wav), never a made-up zap (the
// ones far away or inside the booth are muffled). Under them: a low hum, the Keis' metal clinking, a jingle of coins at every
// burst, and a sound for every picture: the whips, the throw, Mateo's catch and skid, Speed's punches, the blaster sliding across
// the floor and kicked up, Kreek's slaps on the glass and his door banging open, the flood of coins, Joe's barrel in the slot and
// his locker door, your run up to the line, the reload clicks, a moment of silence, the cheer (short pieces of the crew's own
// yells, one after another), the coins trembling and sliding away, the alarm, the airlock groaning and bursting, the lights
// popping, the face's rumble, and a shimmer into the white. Every onset is soft (4 ms+). The loop: the last 0.4 s fades over
// into the lead-in of frame 0 (Mateo's "Help!", which starts 0.08 s into the video).
//   node audio.mjs  -> out/soundtrack.wav
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VIDEO_DURATION, T_SWITCH, B, SHOTS, faceZ } from './src/timeline.js';
import { plan } from './src/plan.js';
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

// the voice lines, one at a time: [file, video start (s), gain, pan, from (s into the clip), length (s; fades out)]
// (mateo_help2: "Help! The Keis are chasing me! Keis! Keis! Keis!"; caseoh_gun: "I got a gun!"; speed_no: "No! No!";
// kreek2: "Hello? Hello?"; joe: "He can't see me" x3; caseoh_yell from 1.9 s: his long yell; caseoh_reload: "Reloading!";
// mateo_algo: "O algo! O algo!"; mateo_yell: "Aaah! No!")
export const VOICE = [
  ['mateo_help2', -0.12, 1.0, 0.0],
  ['caseoh_gun', 3.96, 1.0, 0.12],
  ['speed_no', 7.62, 1.0, 0.1],
  ['kreek2', B.hello, 1.0, -0.12],
  ['kreek_scream', 16.15, 0.72, -0.12, 0, 1.3],
  ['joe', 18.62, 1.0, 0.12],
  ['caseoh_yell', 25.3, 0.78, 0.0, 1.9],
  ['caseoh_reload', 31.0, 1.0, 0.0],
  ['speed_scream', 34.75, 0.85, 0.2, 0.0, 0.55],        // the cheer: three short yells, one after another
  ['caseoh_yell', 35.35, 1.1, -0.2, 2.05, 0.5],
  ['kreek_scream', 35.9, 1.0, 0.1, 0.3, 0.45],
  ['mateo_algo', B.algo, 1.0, 0.0],
  ['mateo_yell', 43.55, 0.9, 0.0],
];

export function makeSoundtrack(outFile) {
  const P = plan();
  const LEAD = 0.6, T0 = -LEAD;
  const N = Math.round((VIDEO_DURATION - T0) * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const VL = new Float32Array(N), VR = new Float32Array(N), VE = new Float32Array(N);
  const GL = new Float32Array(N), GR = new Float32Array(N), FL = new Float32Array(N), FR = new Float32Array(N);
  const idx = (t) => Math.round((t - T0) * SR);
  const put = (x, i0, g, pan, a, b, fi = 0.004, fo = 0.08, OL = VL, OR = VR) => {
    const n = b - a;
    for (let i = 0; i < n && i0 + i < N; i++) { if (i0 + i < 0) continue;
      const t = i / SR, tt = (n - i) / SR; const k = Math.min(1, t / fi, tt / fo);
      const s = x[a + i] * g * k; OL[i0 + i] += s * (1 - pan); OR[i0 + i] += s * (1 + pan); }
  };
  // ---- the voices (and how loud they are, to duck the bed) ----
  for (const [f, t0, g, pan, from = 0, dur] of VOICE) {
    const x = readWav(path.join(ROOT, 'sounds', `${f}.wav`));
    const a = Math.round(from * SR), b = dur ? Math.min(x.length, a + Math.round(dur * SR)) : x.length;
    put(x, idx(t0), g, pan, a, b, from ? 0.01 : 0.004, dur ? 0.18 : 0.02);
  }
  { let e = 0; const a = 1 - Math.exp(-1 / (0.01 * SR)), d = 1 - Math.exp(-1 / (0.25 * SR));
    for (let n = 0; n < N; n++) { const x = Math.abs(VL[n] + VR[n]) * 0.5; e += (x > e ? a : d) * (x - e); VE[n] = Math.min(1, e * 3); } }

  // ---- the gunfire: slices of the clip's own (a stream of blaster fire). Bursts get one long slice; single shots a short one ----
  const gf = readWav(path.join(ROOT, 'sounds', 'gunfire.wav'));
  const GLEN = gf.length / SR;
  const slice = (t, len, g, pan, far = false, from = null) => {
    const a = from !== null ? from : ((t * 7.31) % (GLEN - len - 0.05));
    put(gf, idx(t - 0.01), g, pan, Math.round(a * SR), Math.round((a + len) * SR), 0.006, Math.min(0.08, len * 0.4), far ? FL : GL, far ? FR : GR);
  };
  slice(6.58, 1.08, 0.62, 0.0, false, 0.2);                        // Mateo's first volley
  slice(B.sfire0 - 0.02, 1.15, 0.6, 0.15, false, 1.3);             // Speed shoots the ring
  slice(B.inside0 - 0.02, 0.5, 0.55, -0.2, true, 2.6);             // Kreek inside the booth (muffled)
  slice(24.93, 3.25, 0.72, 0.0, false, 0.0);                       // the line (two long slices, overlapped)
  slice(28.1, 2.8, 0.72, 0.0, false, 2.85);
  slice(41.15, 2.0, 0.6, 0.0, false, 0.6);                         // at the giant (it does nothing)
  slice(43.1, 2.0, 0.6, 0.0, false, 3.3);
  for (const S of SHOTS) {
    if (S.by === 'kreek' && S.kind === 'loit') slice(S.t, 0.16, 0.5, -0.15);
    if (S.by === 'joe') slice(S.t, S.kind === 'guard' ? 0.2 : 0.16, 0.5, 0.15);
    if (S.by === 'mateo' && S.kind === 'swarm' && S.k % 3 === 0) slice(S.t, 0.46, 0.32, -0.1, true);    // far down the corridor
  }

  // ---- events ----
  const R0 = rng(2017);
  const CL = [];
  const addClink = (t, g, pan, f = 2400 + R0() * 2600) => CL.push({ t, f, g, pan });
  // the Keis' own clinking: louder when many are close in the frame
  const busy = (v) => keys([[0, 0.5], [3.4, 0.6], [4.6, 0.35], [5.6, 0.7], [7.6, 0.75], [13, 0.5], [18.6, 0.75], [23.9, 0.9], [27, 1.0], [30.5, 0.4], [31.5, 0.2], [37, 0.15], [39, 0.6], [45.3, 1.2]], v);
  for (let t = -LEAD; t < VIDEO_DURATION; ) {
    const k = busy(Math.max(0, Math.min(t, T_SWITCH)));
    const quiet = t > B.silence0 && t < B.cheer ? 0.05 : 1;
    addClink(t, (0.04 + 0.12 * k) * quiet, R0() * 1.6 - 0.8);
    t += -Math.log(1 - R0() * 0.999) / (8 + 55 * k);
  }
  // coins: a jingle at every burst, then ticks as they land (fewer and softer for the far swarm)
  for (const q of P.pops) {
    const near = ['punch', 'ring', 'booth', 'boothBurst', 'guard', 'loit', 'rush'].includes(q.kind);
    const far = q.kind === 'swarm' || q.kind === 'swarmDeep' || q.kind === 'eruptDeep';
    const n = near ? 12 : far ? 2 : 4, gg = near ? 0.16 : far ? 0.06 : 0.1;
    for (let i = 0; i < n; i++) addClink(q.t + 0.01 + R0() * 0.12, gg * (0.4 + R0()), R0() * 1.2 - 0.6, 3000 + R0() * 3500);
    for (let i = 0; i < n; i++) addClink(q.t + 0.35 + R0() * 0.7, gg * 0.7 * (0.4 + R0()), R0() * 1.2 - 0.6, 4500 + R0() * 2500);
  }
  // the flood out of the booth door: a pouring cascade of coins
  for (let i = 0; i < 560; i++) { const t = B.kickDoor + 0.04 + 1.3 * Math.pow(R0(), 1.4); addClink(t, 0.2 * (0.4 + R0()), -0.5 + R0() * 0.6, 2600 + R0() * 4200); }
  // the coins trembling, then sliding away into the airlock (a long rattle moving off)
  for (let i = 0; i < 260; i++) { const t = B.tremble + 0.8 * R0(); addClink(t, 0.07 * (0.4 + R0()), R0() * 1.6 - 0.8, 5000 + R0() * 2500); }
  for (let i = 0; i < 700; i++) { const u = Math.pow(R0(), 0.8); const t = B.slideC + 2.8 * u; addClink(t, 0.13 * (1 - 0.7 * u) * (0.4 + R0()), R0() * 1.4 - 0.7, 3500 + R0() * 3500); }
  // the swell into the white
  for (let i = 0; i < 240; i++) addClink(B.fill - 0.4 + 0.9 * Math.pow(R0(), 0.6), 0.28 * (0.4 + R0()), R0() * 1.6 - 0.8, 2200 + R0() * 3800);
  CL.sort((a, b) => a.t - b.t);
  // Kreek's hand slapping the glass (the peaks of his slap, 1.6 a second)
  const SLAPS = []; for (let n = 0; n < 40; n++) { const t = (0.25 + n) / 1.6; if (t > B.hello + 0.05 && t < 15.15) SLAPS.push(t); }
  // thuds: [t, gain, fc, ring]
  const THUDS = [[B.catch, 0.35, 220], ...B.punch.map((t) => [t + 0.02, 0.75, 95]), [B.kick, 0.3, 300], [B.kickUp, 0.35, 240],
    [B.kickDoor, 0.95, 85, 1], [B.door + 0.33, 0.45, 160, 1], [B.guardShot, 0.2, 400], ...B.rushK.map((t) => [t, 0.8, 90]),
    [B.burst, 1.0, 50, 1], [B.faceIn, 0.9, 45, 1], [40.25, 0.8, 60, 1], [B.fill - 0.2, 0.9, 40]];
  // whooshes: [t, dur, gain]
  const WH = [[B.whipCase, 0.4, 0.35], [B.release - 0.05, 0.65, 0.4], [B.whipSpeed, 0.4, 0.35], [B.kick, 0.4, 0.25], [B.whipBooth, 0.35, 0.3],
    [B.whipLock, 0.4, 0.3], [22.6, 1.8, 0.18], [B.rush, 1.05, 0.6], [B.cheerEnd, 0.5, 0.2]];
  // scrapes (filtered noise): [t0, t1, gain, fc]: Mateo's skid, the blaster sliding to Speed, Joe's barrel in the slot
  const SCR = [[B.skid, B.turnM, 0.25, 1800], [B.slide0, B.slide1, 0.3, 2600], [B.barrel, B.barrel + 0.25, 0.22, 3400]];
  // clicks: the reload (all five at once: a ragged volley), Joe's latch
  const CLK = [[B.door, 0.4]]; for (const t of [31.15, 31.38, 31.62, 31.95, 32.18]) for (let k = 0; k < 4; k++) CLK.push([t + 0.025 * k + 0.01 * R0(), k ? 0.3 : 0.55]);
  // the lights bursting as the face passes them (a crackle each)
  const POPS_L = []; for (let z = 1.5 - 2.5; z > -61; z -= 4) { let t = 39.0; while (t < 46 && faceZ(t) + 1.2 < z - 1.5) t += 0.01; if (t > B.burst && t < 45.4) POPS_L.push(t); }
  const clinkPh = new Float64Array(CL.length * 4);
  const reL = new Reverb(31), reR = new Reverb(32);
  const humLP = new OnePole(90), humLP2 = new OnePole(90), whF = new SVF(), scF = new SVF(), rumLP = new OnePole(120), rumLP2 = new OnePole(90), alF = new SVF(), grF = new SVF();
  const farL = new OnePole(900), farR = new OnePole(900), farL2 = new OnePole(900), farR2 = new OnePole(900);
  let ci0 = 0, ph1 = 0, ph2 = 0, phA = 0, phG = 0;
  const PART = [1, 1.62, 2.31, 3.17];
  const white = () => R0() * 2 - 1;
  for (let n = 0; n < N; n++) {
    const v = T0 + n / SR;
    let l = 0, r = 0, wet = 0;
    const duck = 1 - 0.5 * VE[n];
    // the silence after the last Kei (all but a faint hum)
    const hush = 1 - 0.9 * smooth(B.silence0 - 0.05, B.silence0 + 0.1, v) * (1 - smooth(B.cheer - 0.1, B.cheer + 0.1, v));
    // --- the bed: a deep hum ---
    {
      ph1 += 55 / SR; ph2 += 82.6 / SR;
      const h = Math.sin(TAU * ph1) * 0.6 + Math.sin(TAU * ph2) * 0.35 + humLP2.run(humLP.run(white())) * 3.0;
      const s = h * 0.08 * (0.55 + 0.45 * smooth(36, 45, v)) * duck * (0.3 + 0.7 * hush);
      l += s; r += s;
    }
    // --- the gunfire (near and far/muffled) ---
    { const fl = farL2.run(farL.run(FL[n])) * 1.6, fr = farR2.run(farR.run(FR[n])) * 1.6;
      const gk = 0.8 + 0.2 * (1 - VE[n]);
      l += (GL[n] + fl) * gk; r += (GR[n] + fr) * gk; wet += (GL[n] + GR[n]) * 0.08; }
    // --- the alarm (from 38.4): a two-tone klaxon, ducked under the voices ---
    if (v > B.alarm) {
      const k = smooth(B.alarm, B.alarm + 0.05, v) * (1 - smooth(45.2, 45.6, v));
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
    for (const t of SLAPS) { const dt = v - t; if (dt >= 0 && dt < 0.25) { const s = (Math.sin(TAU * 140 * dt) * env(dt, 0.003, 0.05) * 0.4 + white() * env(dt, 0.001, 0.012) * 0.25 + Math.sin(TAU * 1100 * dt) * env(dt, 0.002, 0.025) * 0.12) * 0.8; l += s * 1.1; r += s * 0.9; wet += s * 0.2; } }
    // --- thuds (punches, the door, the airlock; some ring like metal) ---
    for (const [t, g, fc, ring] of THUDS) { const dt = v - t; if (dt >= 0 && dt < 1.5) {
      const s = (Math.sin(TAU * fc * dt * (1 - 0.3 * dt)) * env(dt, 0.004, 0.12) + white() * env(dt, 0.002, 0.025) * 0.5) * g * 0.6;
      l += s; r += s; wet += s * 0.4;
      if (ring) { const m = (Math.sin(TAU * 183 * dt) * 0.5 + Math.sin(TAU * 431 * dt) * 0.35 + Math.sin(TAU * 772 * dt) * 0.25) * env(dt, 0.003, 0.35) * g * 0.35; l += m; r += m; wet += m * 0.5; } } }
    // --- whooshes ---
    { let w = 0; for (const [t, d, g] of WH) { const u = (v - t) / d; if (u >= 0 && u < 1) w += Math.sin(Math.PI * u) ** 2 * g; }
      if (w > 0) { const s = whF.run(white(), 500 + 1500 * w, 0.6).bp * w * 0.9; l += s; r += s; } else whF.run(0, 500, 0.6); }
    // --- scrapes ---
    { let sc = 0, fc = 2000; for (const [a, b, g, f] of SCR) if (v >= a && v < b + 0.1) { sc += g * smooth(a, a + 0.02, v) * (1 - smooth(b - 0.05, b + 0.1, v)); fc = f; }
      if (sc > 0) { const s = scF.run(white(), fc, 0.3).bp * sc * 1.2; l += s; r += s * 0.9; wet += s * 0.2; } else scF.run(0, fc, 0.3); }
    // --- clicks ---
    for (const [t, g] of CLK) { const dt = v - t; if (dt >= 0 && dt < 0.08) { const s = white() * env(dt, 0.0008, 0.008) * g + Math.sin(TAU * 1600 * dt) * env(dt, 0.001, 0.015) * g * 0.5; l += s; r += s; } }
    // --- the airlock: a metal groan as it bends, then the face's rumble, growing as it comes ---
    { const g = smooth(B.bulge - 0.1, B.burst, v) * (1 - smooth(40.4, 41.0, v));
      if (g > 0) { phG += (48 + 14 * Math.sin(v * 2.3) + 9 * Math.sin(v * 7.1)) / SR; const s = grF.run(Math.tanh(Math.sin(TAU * phG) * 2) + white() * 0.3, 380, 0.4).bp * g * 0.55; l += s; r += s; wet += s * 0.5; }
      const rk = smooth(B.faceIn, 40.4, v) * 0.35 + 0.75 * smooth(B.backAway, B.fill, v);
      if (rk > 0 && v < T_SWITCH) { const s = rumLP2.run(rumLP.run(white())) * 7.5 * rk * (1 - smooth(45.6, 45.95, v)); l += s; r += s; wet += s * 0.2; } }
    // --- the lights bursting ---
    for (const t of POPS_L) { const dt = v - t; if (dt >= 0 && dt < 0.2) { const s = white() * env(dt, 0.001, 0.03) * 0.35 + Math.sin(TAU * 2400 * dt) * env(dt, 0.001, 0.02) * 0.1; l += s * 0.9; r += s; wet += s * 0.4; } }
    // --- the last swell into the white: a bright metal shimmer, cut short by the loop ---
    { const dt = v - (B.fill + 0.1); if (dt >= 0 && dt < 0.8) { const s = (Math.sin(TAU * 1320 * dt) + Math.sin(TAU * 1980 * dt) * 0.6 + Math.sin(TAU * 2960 * dt) * 0.4) * env(dt, 0.2, 0.3) * 0.2; l += s; r += s; wet += s * 0.5; } }
    const rv = 0.35;
    l += reL.run(wet) * rv; r += reR.run(wet) * rv;
    L[n] = (l * hush + l * (1 - hush) * 0.15) + VL[n] * 0.95; R[n] = (r * hush + r * (1 - hush) * 0.15) + VR[n] * 0.95;
  }
  // the video's track: [0, VIDEO_DURATION); the last 0.4 s fades over into the lead-in of frame 0 (the loop)
  const M = Math.round(VIDEO_DURATION * SR), o0 = Math.round(LEAD * SR), xf = Math.round((VIDEO_DURATION - T_SWITCH) * SR);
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
