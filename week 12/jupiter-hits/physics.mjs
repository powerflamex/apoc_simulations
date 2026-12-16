// Jupiter falls on Earth: the numbers behind the video (node physics.mjs [theta_deg] [vinf_km_s]).
// Frame: you at the origin, y up, -z = ahead (east, across the bay, toward Jupiter). Earth's centre O = (0, -R, 0).
// Jupiter falls straight in (radially) toward the Earth's centre along n = (0, cos th, -sin th): the point under it (where it
// touches first) is th degrees round the Earth from you, straight ahead. Speed from energy: v^2 = vinf^2 + 2 G (MJ + ME) / r.
// Its surface ("cloud tops") is the 1-bar level, radius RJ.
const G = 6.674e-11, ME = 5.972e24, MJ = 1.898e27, MMOON = 7.342e22;
const R = 6371e3, RJ = 71492e3, RJP = 66854e3, DMOON = 384400e3, g0 = 9.81, MI = 1609.344;
const TH = Number(process.argv[2] || 40) * Math.PI / 180;
const VINF = Number(process.argv[3] || 15) * 1e3;
const n = [0, Math.cos(TH), -Math.sin(TH)];
const O = [0, -R, 0];
const vAt = (r) => Math.sqrt(VINF * VINF + 2 * G * (MJ + ME) / r);
// r (Jupiter's centre from the Earth's centre) when its cloud tops reach you: |O + r n| = RJ
const rYou = (() => { const b = -2 * R * Math.cos(TH), c = R * R - RJ * RJ; return (-b + Math.sqrt(b * b - 4 * c)) / 2; })();
const rTouch = R + RJ;
// integrate back in time from the moment it reaches you
const dt = 0.05;
const rows = [];
{ let r = rYou, t = 0; while (t <= 3 * 3600) { rows.push({ t, r, v: vAt(r) }); r += vAt(r) * dt; t += dt; } }
const at = (T) => rows[Math.round(T / dt)];
const tOfR = (r) => { let i = 0; while (rows[i].r < r) i++; return rows[i].t; };
const tTouch = tOfR(rTouch);
const DEG = 180 / Math.PI;
function report(T) {
  const { r, v } = at(T);
  const C = O.map((o, i) => o + r * n[i]);
  const D = Math.hypot(...C);
  const el = Math.asin(C[1] / D) * DEG, a = Math.asin(Math.min(1, RJ / D)) * DEG;
  // tidal pull at you: Jupiter's pull on you minus its pull on the Earth's centre
  const acc = (q) => { const d = C.map((c, i) => c - q[i]), L = Math.hypot(...d); return d.map((x) => G * MJ * x / L ** 3); };
  const a0 = acc([0, 0, 0]), a1 = acc(O);
  const up = a0[1] - a1[1], side = -(a0[2] - a1[2]);          // side > 0: toward Jupiter (ahead)
  const k = G * MJ / r ** 3;
  const tilt = Math.atan2(side, g0 - up) * DEG;
  return {
    T: T >= 60 ? `${Math.floor(T / 60)}:${String(Math.round(T % 60)).padStart(2, '0')}` : T.toFixed(2),
    cloudKm: Math.round(D - RJ), cloudMi: Math.round((D - RJ) / MI), diam: (2 * a).toFixed(1), elC: el.toFixed(1), bottom: (el - a).toFixed(1),
    vKms: (v / 1e3).toFixed(1), mph: Math.round(v * 2.23694), lighter: (up / g0 * 100).toFixed(1) + '%', side: (side / g0 * 100).toFixed(1) + '%', tilt: tilt.toFixed(1),
    xMoonTide: Math.round(k / (G * MMOON / DMOON ** 3)), rKm: Math.round(r / 1e3),
  };
}
const Ts = [10800, 7200, 3600, 2700, 1800, 1500, 1200, 900, 720, 600, 480, 420, 360, 300, 240, 180, 120, 90, 60, 45, 30, 26, 25, 20, 15, 10, 5, 2, 1, 0.5, 0.1, 0.03, 0];
console.table(Ts.map(report));
console.log(`It touches the Earth first ${(TH * R / 1e3).toFixed(0)} km (${(TH * R / MI).toFixed(0)} mi) ahead, ${tTouch.toFixed(1)} s before it reaches you.`);
console.log(`Speed when it touches: ${(vAt(rTouch) / 1e3).toFixed(1)} km/s = ${Math.round(vAt(rTouch) * 2.23694)} mph = ${(vAt(rTouch) / MI).toFixed(1)} mi/s`);
// the last seconds: its cloud deck is (nearly) a flat plane, normal n, h from you; over you it is h / cos(th), it meets the ground
// h / sin(th) ahead; that line runs at v / sin(th) across the ground
{
  const v = vAt(rYou);
  console.log(`Last seconds: the deck over you is h x ${(1 / Math.cos(TH)).toFixed(2)}; it meets the ground h x ${(1 / Math.sin(TH)).toFixed(2)} ahead; that line runs at ${(v / Math.sin(TH) / 1e3).toFixed(0)} km/s`);
  for (const d of [8e3, 3e3, 1.5e3, 500, 100]) console.log(`  the line ${d} m ahead: ${(d * Math.sin(TH) / v * 1000).toFixed(1)} ms before it reaches you; deck over you ${(d * Math.sin(TH) / Math.cos(TH) / 1000).toFixed(2)} km`);
}
// Roche limit for the Earth at Jupiter (fluid body): 2.44 RJ (rhoJ / rhoE)^(1/3)
const rhoJ = MJ / (4 / 3 * Math.PI * RJ * RJ * RJP), rhoE = ME / (4 / 3 * Math.PI * R ** 3);
const roche = 2.44 * RJ * Math.cbrt(rhoJ / rhoE);
console.log(`Roche limit (fluid) ${Math.round(roche / 1e3)} km = ${Math.round(roche / MI)} mi from Jupiter's centre: crossed ${(tOfR(roche) / 60).toFixed(1)} min before it reaches you`);
// its rings (km from its centre) and inner moons
for (const [name, rr] of [['halo ring inner edge', 92000], ['main ring inner edge (halo outer)', 122500], ['main ring outer edge, Adrastea, Metis', 129000], ['Amalthea', 181400], ['Thebe', 221900], ['Io', 421700]]) {
  const T = rr * 1e3 > rows[rows.length - 1].r ? NaN : tOfR(rr * 1e3);
  console.log(`  Earth's centre passes ${name} (${rr} km = ${Math.round(rr * 1e3 / MI)} mi): ${(T / 60).toFixed(1)} min before`);
}
// Earth's surface tide (equilibrium, solid Earth) at 30 min out: absurdly large, so the rock is overstrained -> quakes everywhere
{ const { r } = at(1800); const kR = G * MJ / r ** 3 * R; console.log(`30 min out: tidal accel kR = ${kR.toFixed(3)} m/s^2 (${(kR / g0 * 100).toFixed(1)}% g); Moon's: ${(G * MMOON / DMOON ** 3 * R).toExponential(2)}`); }
// Jupiter's magnetic field (dipole, ~4.2 gauss at the equator) at the Earth: crushes Earth's own (~0.3-0.6 gauss)
for (const T of [1800, 600, 60]) { const { r } = at(T); const B = 4.2 * (RJ / r) ** 3; console.log(`  Jupiter's field at Earth, ${T / 60} min out: ${B.toFixed(2)} gauss (Earth's own: 0.25-0.65)`); }
{ const B1 = 4.2 * (RJ / at(1800).r) ** 3, B2 = 4.2 * (RJ / at(600).r) ** 3; console.log(`  field change 30 -> 10 min: ${((B2 - B1) * 1e5 / 1200).toFixed(0)} nT per second (a grid-killing storm: a few nT/s)`); }
// how the time-lapse can be paced (the distance to the cloud tops)
const v1 = vAt(rYou);
console.log(`impact energy (relative KE): ${(0.5 * ME * MJ / (ME + MJ) * v1 * v1).toExponential(2)} J`);
// Jupiter's day: 9.925 h -> in 30 min it turns
console.log(`Jupiter turns ${(1800 / (9.925 * 3600) * 360).toFixed(1)} degrees in 30 min`);
// the Earth's own turn in 30 min (ignored in the video): 7.5 degrees
