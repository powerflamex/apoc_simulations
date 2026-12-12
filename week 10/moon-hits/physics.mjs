// The Moon falls on Earth from rest: the numbers behind the video (node physics.mjs [theta_deg]).
// Frame: you at the origin, y up, -z = ahead (toward the far stand). Earth's centre O = (0, -R, 0).
// The Moon falls straight in (from rest at 384,400 km, radially) toward the Earth's centre along n = (0, cos th, -sin th):
// the point under it (where it touches first) is th degrees round the Earth from you, straight ahead.
const G = 6.674e-11, ME = 5.972e24, MM = 7.342e22, R = 6371e3, RM = 1737.4e3, D0 = 384400e3, g0 = 9.81, MI = 1609.344;
const TH = Number(process.argv[2] || 40) * Math.PI / 180;
const MU = G * (ME + MM);
const vAt = (r) => Math.sqrt(2 * MU * (1 / r - 1 / D0));
const rC = R + RM;                                   // contact: centres this far apart
const n = [0, Math.cos(TH), -Math.sin(TH)], O = [0, -R, 0];
// integrate back from contact
const dt = 0.05, rows = [];
{ let r = rC, t = 0; while (t <= 3 * 3600) { rows.push({ t, r }); r += vAt(r) * dt; t += dt; } }
const at = (T) => rows[Math.round(T / dt)];
const tOfR = (r) => { let i = 0; while (rows[i].r < r) i++; return rows[i].t; };
const DEG = 180 / Math.PI;
// total fall time from rest
{ let r = D0 * 0.999999, t = 0; const h = 1; while (r > rC) { const a = MU / (r * r); /* semi-implicit */ t += h; r -= vAt(r) * h; } console.log(`fall from rest takes ${(t / 86400).toFixed(2)} days`); }
const tideNow = G * MM / D0 ** 3;
function rep(T) {
  const { r } = at(T);
  const C = O.map((o, i) => o + r * n[i]);
  const D = Math.hypot(...C);
  const el = Math.asin(C[1] / D) * DEG, a = Math.asin(Math.min(1, RM / D)) * DEG;
  const acc = (q) => { const d = C.map((c, i) => c - q[i]), L = Math.hypot(...d); return d.map((x) => G * MM * x / L ** 3); };
  const a0 = acc([0, 0, 0]), a1 = acc(O);
  const up = a0[1] - a1[1], side = -(a0[2] - a1[2]);
  // the tide on the Moon's near face vs its own surface gravity
  const tideOnMoon = 2 * G * ME * RM / r ** 3, gM = G * MM / RM ** 2;
  return {
    T: T >= 60 ? `${Math.floor(T / 60)}:${String(Math.round(T % 60)).padStart(2, '0')}` : T.toFixed(1),
    rKm: Math.round(r / 1e3), surfMi: Math.round((D - RM) / MI), surfKm: Math.round((D - RM) / 1e3), diam: (2 * a).toFixed(1), xNormal: (2 * a / 0.518).toFixed(0), elC: el.toFixed(1), bottom: (el - a).toFixed(1), top: (el + a).toFixed(1),
    mph: Math.round(vAt(r) * 2.23694), lighter: (up / g0 * 100).toFixed(3) + '%', side: (side / g0 * 100).toFixed(3) + '%',
    xTide: Math.round(G * MM / r ** 3 / tideNow), tideVsMoonG: (tideOnMoon / gM).toFixed(2),
  };
}
const Ts = [3600, 2400, 1800, 1620, 1500, 1320, 1200, 1080, 900, 720, 600, 480, 360, 300, 240, 180, 120, 90, 60, 30, 10, 0];
console.table(Ts.map(rep));
const vC = vAt(rC);
console.log(`contact speed ${(vC / 1e3).toFixed(2)} km/s = ${Math.round(vC * 2.23694)} mph; contact ${(TH * R / 1e3).toFixed(0)} km (${(TH * R / MI).toFixed(0)} mi) ahead`);
const roF = 2.44 * R * Math.cbrt(5514 / 3344), roR = 1.26 * R * Math.cbrt(5514 / 3344);
console.log(`Roche limit fluid ${Math.round(roF / 1e3)} km (T = ${(tOfR(roF) / 60).toFixed(1)} min), rigid ${Math.round(roR / 1e3)} km (T = ${(tOfR(roR) / 60).toFixed(1)} min)`);
// where the near-face tide beats the Moon's own surface gravity (loose rock lifts off the near side)
{ const gM = G * MM / RM ** 2; const rl = Math.cbrt(2 * G * ME * RM / gM); console.log(`near-side rock lifts off below ${Math.round(rl / 1e3)} km (T = ${(tOfR(rl) / 60).toFixed(1)} min)`); }
// a piece let go from the near face at r0 with the Moon's speed: how much earlier than the Moon's near face does it reach the ground?
for (const r0 of [9.5e6, 9.0e6, 8.8e6]) {
  const T0 = tOfR(r0);
  let rp = r0 - RM, vp = vAt(r0), t = 0;           // the piece (Earth's pull only; the Moon's tug ignored once it is free)
  while (rp > R) { const a = G * ME / rp ** 2; vp += a * dt; rp -= vp * dt; t += dt; }
  console.log(`piece freed at r=${r0 / 1e3} km (T=${T0.toFixed(0)} s) lands at T=${(T0 - t).toFixed(1)} s (i.e. ${(T0 - t).toFixed(1)} s before contact), ${Math.round(vp * 2.23694)} mph`);
}
// energy
const mu = ME * MM / (ME + MM), E = 0.5 * mu * vC * vC;
const KT = 4.184e12, ARSENAL_MT = 2500;            // today's ~12,100 warheads: ~2,500 megatons all told (FAS / SIPRI estimates; range 2,000-3,500)
console.log(`impact energy ${E.toExponential(3)} J = ${(E / KT / 1e3).toExponential(3)} Mt; vs ${ARSENAL_MT} Mt arsenal: ${(E / (ARSENAL_MT * 1e3 * KT)).toExponential(3)}x`);
console.log(`  vs Tsar Bomba (50 Mt): ${(E / (50e3 * KT)).toExponential(2)}x; vs Chicxulub (~1e8 Mt): ${(E / (1e8 * 1e3 * KT)).toExponential(2)}x`);
// the horizontal tidal pull: how far water moves in the last 30 minutes (a deep ocean, no friction)
{ let v = 0, x = 0; for (let i = Math.round(1800 / dt); i > 0; i--) { const { r } = rows[i]; const C = O.map((o, k) => o + r * n[k]); const acc = (q) => { const d = C.map((c, k) => c - q[k]), L = Math.hypot(...d); return d.map((xx) => G * MM * xx / L ** 3); }; const a = -(acc([0,0,0])[2] - acc(O)[2]); v += a * dt; x += v * dt; if (i % Math.round(300 / dt) === 0) console.log(`  T=${(rows[i].t / 60).toFixed(0)} min: water pulled ahead at ${v.toFixed(1)} m/s, moved ${(x / 1e3).toFixed(2)} km`); } }
// the ground under you (solid-Earth tide, Love number h2 = 0.6) and the sea's equilibrium tide over the land (1 + k2 - h2 = 0.69),
// both relative to normal; and the Moon's light compared with a normal full Moon (disc area; the phase dims it a little)
{
  const P2 = (3 * Math.cos(TH) ** 2 - 1) / 2;
  for (const T of [1800, 1500, 1320, 1200, 1000, 900, 600, 300, 120, 0]) {
    const { r } = at(T); const W = (MM / ME) * (R / r) ** 3 * R * P2;
    const C = O.map((o, i) => o + r * n[i]), D = Math.hypot(...C), a = 2 * Math.asin(RM / D) * DEG;
    console.log(`T=${(T / 60).toFixed(1)} min: ground lifted ${(0.6 * W / 1e3).toFixed(2)} km (${(0.6 * W / MI).toFixed(2)} mi), sea over land ${(0.69 * W / 1e3).toFixed(2)} km; light ${Math.round((a / 0.518) ** 2)}x a full Moon`);
  }
}
// the blast after contact: the contact rim spreads as sqrt(2 R_eff v t) until it slows below ~10 km/s; the splash then runs on at
// ~10 km/s (rough: jetted rock and vapour leave a giant impact at about the impact speed)
{
  const Reff = (R * RM / (R + RM)) / 1e3, vk = vC / 1e3, VS = 10;
  const t1 = Reff * vk / (2 * VS * VS), r1 = Math.sqrt(2 * Reff * vk * t1);
  const d0 = TH * R / 1e3, TB = t1 + (d0 - r1) / VS;
  console.log(`blast: the rim slows to ${VS} km/s at ${t1.toFixed(0)} s (${r1.toFixed(0)} km out); it reaches you ${TB.toFixed(0)} s (${(TB / 60).toFixed(1)} min) after contact`);
}
