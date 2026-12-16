// Mars lands on YOU: its path is a straight line 7 degrees above the horizon (from over the sea, down the avenue), ending
// with its centre straight above you at the touch. you at origin, y up, -z to sea, Earth's centre (0,-R,0).
const G = 6.674e-11, ME = 5.972e24, MM = 6.417e23, MMOON = 7.342e22, R = 6371e3, RM = 3389.5e3, g0 = 9.81;
const ER = Number(process.argv[2] || 7) * Math.PI / 180, VINF = 15e3;
const u = [0, Math.sin(ER), -Math.cos(ER)];
const Pc = [0, RM, 0];
const rows = []; let s = 0, t = 0; const dt = 0.05;
const rOf = (P) => Math.hypot(P[0], P[1] + R, P[2]);
while (t <= 1810) { const P = Pc.map((c, i) => c + u[i] * s); const v = Math.sqrt(VINF ** 2 + 2 * G * (ME + MM) / rOf(P)); rows.push({ t, s, P, v }); s += v * dt; t += dt; }
const at = (T) => rows[Math.round(T / dt)];
const out = [];
let vin = 0, prevT = null;
for (const T of [1800, 1500, 1200, 900, 600, 420, 300, 240, 180, 120, 90, 60, 30, 20, 10, 5, 2, 1, 0.5, 0.2, 0.06, 0]) {
  const { P, v } = at(T); const D = Math.hypot(...P);
  const el = Math.asin(P[1] / D) * 180 / Math.PI, a = Math.asin(Math.min(1, RM / D)) * 180 / Math.PI;
  const Pe = [P[0], P[1] + R, P[2]], r = Math.hypot(...Pe), th = Math.acos(Pe[1] / r);
  // exact tidal acceleration at you (Mars's pull on you minus its pull on the Earth's centre)
  const ax = (q) => { const d = [P[0] - q[0], P[1] - q[1], P[2] - q[2]], L = Math.hypot(...d); return d.map((c) => G * MM * c / L ** 3); };
  const aYou = ax([0, 0, 0]), aC = ax([0, -R, 0]);
  const tid = aYou.map((c, i) => c - aC[i]);
  // the sea's slope: sideways pull / g (+ toward the sea)
  const k = G * MM / (r) ** 3;
  // ceiling: Mars's surface straight above you (km); its lowest point's height over the sea (km)
  const ceil = (P[1] - Math.sqrt(Math.max(0, RM * RM - P[2] * P[2]))) / 1e3;
  const low = (P[1] - RM + (P[2] ** 2) / (2 * R)) / 1e3;
  out.push({ T, Dkm: Math.round(D / 1e3), diam: (2 * a).toFixed(1), el: el.toFixed(1), bottom: (el - a).toFixed(2), th: (th * 180 / Math.PI).toFixed(1),
    lighter: (tid[1] / g0 * 100).toFixed(2) + '%', side: (tid[2] / g0).toFixed(4), xMoon: Math.round(k / (G * MMOON / 384400e3 ** 3)), ceilKm: ceil.toFixed(3), lowKm: low.toFixed(2), v: (v / 1e3).toFixed(2) });
}
console.table(out);
// how fast the sea is driven back at you: integrate the shoreward pull (tid z > 0 means toward +z = toward you / the shore)
let w = 0, wmax = 0;
for (let i = rows.length - 1; i > 0; i--) { const { P } = rows[i]; const ax = (q) => { const d = [P[0] - q[0], P[1] - q[1], P[2] - q[2]], L = Math.hypot(...d); return d.map((c) => G * MM * c / L ** 3); }; const a = ax([0, 0, 0])[2] - ax([0, -R, 0])[2]; w += a * dt; if (rows[i].t < 400 && rows[i].t % 30 < dt) console.log('T', rows[i].t.toFixed(0), 'sideways a', a.toFixed(4), 'accumulated v (m/s)', w.toFixed(1)); }
