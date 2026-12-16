// Mars falls on Earth: the numbers behind the video (node physics.mjs).
// Frame: you at the origin, y up, -z = down the avenue to the sea (where Mars comes from). Earth's centre at (0, -R, 0).
// Mars comes in on a straight line (its path bends a little under gravity; ignored over the last half hour) and first touches
// the ground L km out to sea. Speed from energy: v^2 = vinf^2 + 2 G (M_E + M_M) / r.
const G = 6.674e-11, ME = 5.972e24, MM = 6.417e23, MMOON = 7.342e22;
const R = 6371e3, RM = 3389.5e3, DMOON = 384400e3;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const L = arg('L', 1500) * 1e3;           // where it first touches (km along the ground, straight down the avenue)
const ER = arg('er', 8);                 // the direction it comes from (elevation of its path, deg)
const VINF = arg('vinf', 15) * 1e3;       // speed far away (m/s)
const DEG = Math.PI / 180;
const phi = L / R;
const nC = [0, Math.cos(phi), -Math.sin(phi)];
const C = [0, R * Math.cos(phi) - R, -R * Math.sin(phi)];
const Pc = C.map((c, i) => c + RM * nC[i]);
const u = [0, Math.sin(ER * DEG), -Math.cos(ER * DEG)];
const len = (a) => Math.hypot(...a);
const rOf = (P) => len([P[0], P[1] + R, P[2]]);
// integrate back in time from contact
const rows = [];
let s = 0, t = 0;
const dt = 0.5;
const at = (s) => Pc.map((c, i) => c + u[i] * s);
while (t <= 31 * 60) {
  const P = at(s);
  rows.push({ t, s, P, r: rOf(P), v: Math.sqrt(VINF ** 2 + 2 * G * (ME + MM) / rOf(P)) });
  s += rows[rows.length - 1].v * dt; t += dt;
}
const moonK = G * MMOON / DMOON ** 3;
function report(T) {
  const row = rows[Math.round(T / dt)];
  const P = row.P, D = len(P);
  const el = Math.asin(P[1] / D) / DEG;
  const a = Math.asin(Math.min(1, RM / D)) / DEG;           // angular radius
  // angle at Earth's centre between your zenith and Mars
  const Pe = [P[0], P[1] + R, P[2]];
  const th = Math.acos(Pe[1] / len(Pe));
  const k = G * MM / row.r ** 3;
  const ah = 3 * k * R * Math.sin(th) * Math.cos(th);          // horizontal tidal pull (m/s^2), toward Mars's side
  const av = k * R * (3 * Math.cos(th) ** 2 - 1);              // vertical (up)
  return { T: (T / 60).toFixed(2), Dkm: Math.round(D / 1e3), rkm: Math.round(row.r / 1e3), vkms: (row.v / 1e3).toFixed(1), el: el.toFixed(1), diam: (2 * a).toFixed(1),
    bottom: (el - a).toFixed(1), top: (el + a).toFixed(1), th: (th / DEG).toFixed(1), xMoon: Math.round(k / moonK), ah: ah.toFixed(4), slopePerKm_m: (ah / 9.81 * 1000).toFixed(1), av: av.toFixed(3) };
}
const out = [];
for (const T of [1800, 1500, 1200, 900, 720, 600, 480, 360, 300, 240, 180, 120, 90, 60, 30, 10, 0]) out.push(report(T));
console.table(out);
// Phobos: a rubble pile 9,376 km from Mars's centre. Earth's Roche limit for it (fluid) 2.44 R (rhoE/rhoP)^(1/3)
const roche = 2.44 * R * Math.cbrt(5514 / 1876);
const hill = (r) => r * Math.cbrt(MM / (3 * ME));
console.log('Phobos fluid Roche limit (km from Earth centre):', Math.round(roche / 1e3), ' Hill radius at r=28,000 km:', Math.round(hill(28000e3) / 1e3));
const rr = rows.find((x) => x.r > roche + 9376e3);
console.log('Phobos (near side) crosses that at T-', (rr.t / 60).toFixed(1), 'min; arrives ahead of Mars by ~', (9376e3 / rows[0].v / 60).toFixed(1), 'min');
const E = 0.5 * (ME * MM / (ME + MM)) * rows[0].v ** 2;
console.log('impact speed', (rows[0].v / 1e3).toFixed(1), 'km/s =', Math.round(rows[0].v * 2.23694), 'mph; energy', E.toExponential(2), 'J =', (E / 4.184e15).toExponential(2), 'Mt; x Chicxulub (4e23 J):', (E / 4e23).toExponential(2));
// Mars's surface: Earth's pull vs its own at the near side, just before contact
const rc = rows[0].r, gM = G * MM / RM ** 2, tid = 2 * G * ME * RM / (rc - RM) ** 3;
console.log('at contact: Mars surface gravity', gM.toFixed(2), 'Earth tide on its near side', tid.toFixed(2));
