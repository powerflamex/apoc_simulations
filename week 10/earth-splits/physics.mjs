// "What if Earth split in half?": the numbers behind the video (node physics.mjs).
// The cut is a flat plane through the Earth's centre and through your street. Both halves are pushed apart (the "what if"),
// slow down under each other's pull and come back. You stand on one half, 40 m from the cut.
const G = 6.674e-11, R = 6371e3, MPH = 2.23694;
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const TRIP = arg('trip', 600);                  // the round trip (s): the one free choice

// ---- 1. the Earth inside (PREM, Dziewonski & Anderson 1981: density in g/cm3, x = r / 6371 km) ----
function rho(r) {
  const x = r / R, k = r / 1e3;
  let d;
  if (k < 1221.5) d = 13.0885 - 8.8381 * x * x;
  else if (k < 3480) d = 12.5815 - 1.2638 * x - 3.6426 * x * x - 5.5281 * x ** 3;
  else if (k < 5701) d = 7.9565 - 6.4761 * x + 5.5283 * x * x - 3.0807 * x ** 3;
  else if (k < 5771) d = 5.3197 - 1.4836 * x;
  else if (k < 5971) d = 11.2494 - 8.0298 * x;
  else if (k < 6151) d = 7.1089 - 3.8045 * x;
  else if (k < 6346.6) d = 2.6910 + 0.6924 * x;
  else if (k < 6356) d = 2.9;
  else if (k < 6368) d = 2.6;
  else d = 1.02;
  return d * 1e3;
}
const N = 63710, dr = R / N;
const mass = new Float64Array(N + 1), grav = new Float64Array(N + 1), P = new Float64Array(N + 1);
for (let i = 1; i <= N; i++) { const r = (i - 0.5) * dr; mass[i] = mass[i - 1] + 4 * Math.PI * r * r * rho(r) * dr; }
for (let i = 1; i <= N; i++) grav[i] = G * mass[i] / (i * dr) ** 2;
for (let i = N - 1; i >= 0; i--) P[i] = P[i + 1] + rho((i + 0.5) * dr) * (grav[i] + grav[i + 1]) / 2 * dr;
const M = mass[N], g = grav[N];
console.log(`Earth model: mass ${M.toExponential(4)} kg, surface gravity ${g.toFixed(2)} m/s2, pressure at the centre ${(P[0] / 1e9).toFixed(0)} GPa`);

// ---- 2. how hard the two halves pull on each other ----
// While they touch, that pull is exactly what the pressure across the cut was holding up: F = integral of P over the cut plane.
let F = 0;
for (let i = 0; i < N; i++) F += (P[i] + P[i + 1]) / 2 * 2 * Math.PI * (i + 0.5) * dr * dr;
const aEach = F / (M / 2), aRel = 2 * aEach;
console.log(`pull between the halves: ${F.toExponential(3)} N -> each half brakes at ${aEach.toFixed(2)} m/s2 (${(aEach / g).toFixed(2)} g), closing rate ${aRel.toFixed(2)} m/s2`);
console.log(`  (a uniform ball would give 3/8 g each = ${(0.375 * g).toFixed(2)}; the heavy core in the middle makes it stronger)`);

// How much weaker is the pull once they are apart? Monte Carlo over the real density, gap up to the turn-round.
function pullAtGap(gap, n = 400000) {
  // random point pairs: one in each half; force along x (the axis across the cut)
  let s = 0, seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = () => {                                      // a mass-weighted point in the half x > 0
    let lo = 0, hi = N; const u = rnd() * M;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (mass[m] < u) lo = m; else hi = m; }
    const r = hi * dr, c = rnd(), ph = 2 * Math.PI * rnd(), sn = Math.sqrt(1 - c * c);
    return [r * c, r * sn * Math.cos(ph), r * sn * Math.sin(ph)];
  };
  for (let i = 0; i < n; i++) {
    const a = pick(), b = pick();
    const dx = a[0] + b[0] + gap, dy = a[1] - b[1], dz = a[2] - b[2];
    const d2 = dx * dx + dy * dy + dz * dz + (30e3) ** 2;   // softened (30 km): only matters for touching pairs
    s += dx / Math.pow(d2, 1.5);
  }
  return G * (M / 2) * (M / 2) * s / n;
}
const F0 = pullAtGap(0);
console.log(`check by adding up the pull of every piece on every piece: ${F0.toExponential(3)} N at zero gap (pressure method ${F.toExponential(3)})`);
const gaps = [0, 100e3, 200e3, 400e3, 800e3];
console.log('  pull vs gap:', gaps.map((d) => `${d / 1e3} km: ${(pullAtGap(d) / F0 * 100).toFixed(1)}%`).join(', '));

// ---- 3. the trip (integrated with the pull falling off with the gap, fitted from the table above) ----
const fall = (() => { const a = pullAtGap(400e3) / F0; return (1 - a) / 400e3; })();   // fraction lost per metre of gap
function trip(v0) {
  let x = 0, v = v0, t = 0, xmax = 0; const dt = 0.001;
  while (t < 5000) { v -= aRel * (1 - fall * x) * dt; x += v * dt; t += dt; if (x > xmax) xmax = x; if (x <= 0) break; }
  return { t, xmax, vEnd: -v };
}
let lo = 100, hi = 20000;
for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (trip(m).t < TRIP) lo = m; else hi = m; }
const V0 = (lo + hi) / 2, tr = trip(V0);
console.log(`\na ${TRIP / 60}-minute round trip: they part at ${(V0 / 1e3).toFixed(2)} km/s (${Math.round(V0 * MPH).toLocaleString()} mph, each half ${(V0 / 2e3).toFixed(2)} km/s),`);
console.log(`  turn round ${Math.round(tr.xmax / 1e3)} km (${Math.round(tr.xmax / 1609.34)} miles) apart, and meet again at ${(tr.vEnd / 1e3).toFixed(2)} km/s = ${Math.round(tr.vEnd * MPH).toLocaleString()} mph`);
console.log(`  simple formula (constant pull): part at ${(aRel * TRIP / 2 / 1e3).toFixed(2)} km/s, ${Math.round(aRel * TRIP * TRIP / 8 / 1e3)} km apart`);
const gapAt = (T) => { let x = 0, v = V0; const dt = 0.0005; for (let t = 0; t < T; t += dt) { v -= aRel * (1 - fall * x) * dt; x += v * dt; } return x; };
console.log('  gap by time: ' + [0.009, 0.1, 0.136, 0.5, 0.73, 1, 2, 5, 10, 30, 60, 120, 300].map((T) => `${T}s ${gapAt(T) < 2000 ? Math.round(gapAt(T)) + ' m' : (gapAt(T) / 1e3).toFixed(1) + ' km'}`).join(' | '));
const Ek = 2 * 0.5 * (M / 2) * (tr.vEnd / 2) ** 2;
console.log(`  energy when they slam shut: ${Ek.toExponential(2)} J = ${(Ek / 4e23).toExponential(1)} dinosaur asteroids (4e23 J each)`);

// ---- 4. what you see across the gap (eye EYE m up, the edge EDGE m ahead) ----
const pxPerDeg = 1920 / 62;
console.log('\nfar skyline: a 150 m tower is');
for (const d of [300, 1609, 5e3, 11e3, 22e3, 50e3, 100e3, 330e3]) {
  const deg = Math.atan(150 / d) * 180 / Math.PI;
  console.log(`  ${d < 2000 ? d + ' m' : d / 1e3 + ' km'} away: ${deg.toFixed(2)} deg = ${Math.round(deg * pxPerDeg)} px tall`);
}
for (const [eye, edge] of [[1.7, 40], [5, 40], [5, 15], [5, 6]]) {
  console.log(`  eye ${eye} m above the lip, lip ${edge} m ahead: you see ${(eye / edge * 100).toFixed(0)} m down the far wall per km of gap (${Math.round(eye / edge * tr.xmax / 1e3)} km down at the turn-round)`);
}

// ---- 5. the air: it expands into the empty gap (a rarefaction fan, ideal gas, gamma 1.4) ----
const c0 = 340, gam = 1.4;
const uLip = 2 / (gam + 1) * c0, pLip = Math.pow(2 / (gam + 1), 2 * gam / (gam - 1)), dLip = Math.pow(2 / (gam + 1), 2 / (gam - 1));
console.log(`\nair at the lip: wind ${Math.round(uLip)} m/s (${Math.round(uLip * MPH)} mph) toward the gap, pressure ${(pLip * 100).toFixed(0)}% of normal (Everest's summit: 33%), density ${(dLip * 100).toFixed(0)}%`);
console.log('  wind 40 m back from the lip: ' + [0.2, 0.5, 1, 2, 5].map((t) => `${t}s ${Math.round(Math.max(0, 2 / (gam + 1) * (c0 - 40 / t)) * MPH)} mph`).join(', '));
const Tlip = 288 * Math.pow(pLip, (gam - 1) / gam);
console.log(`  that air cools as it expands: ${Math.round(Tlip - 273)} C at the lip -> its moisture turns to fog (the white pouring over the edge is cloud, not steam)`);
console.log(`  drag on a car side-on (Cd*A 2.5 m2): ${Math.round(0.5 * 1.225 * dLip * 2.5 * uLip ** 2 / 1e3)} kN; the braking of your half pushes it the other way with ${Math.round(1500 * aEach / 1e3)} kN -> the wind wins: things go INTO the gap`);
console.log(`  your half brakes at ${(aEach / g).toFixed(2)} g: without the wind everything would feel a ${Math.round(Math.atan(aEach / g) * 180 / Math.PI)} degree hill, the gap at the TOP`);

// ---- 6. the walls of the gap ----
const depth = (k) => Math.round((R - k * 1e3) / dr);
const strength = 150e6;                           // crushing strength of good rock (Pa)
console.log(`\ncliff: rock can hold a free face ~${(strength / (2700 * g) / 1e3).toFixed(1)} km tall; this one is ${Math.round(R / 1e3)} km tall. It crumbles: the edge walks back toward you.`);
console.log('  the walls swell into the gap as their pressure is let go (speed ~ pressure / (density x sound speed)):');
for (const [z, c] of [[1, 5800], [35, 6500], [100, 8000], [400, 9000], [700, 10500], [1700, 12500], [2890, 13700]]) {
  const i = Math.round((R - z * 1e3) / dr);
  console.log(`    ${z} km down: ${(P[i] / 1e9).toFixed(1)} GPa -> ${Math.round(P[i] / (rho(i * dr) * c))} m/s  (each wall retreats at ${Math.round(V0 / 2)} m/s at the start)`);
}
console.log('  -> below ~1,500 km the walls swell as fast as the halves part: the cut only opens near the top, a slit, never down to the core.');
console.log('  rock glows from ~600 C: ~30-40 km down under a continent; the hot soft layer (1,300 C) starts 60-100 km down.');
console.log(`  to be thrown from 60 km down up to the street, molten rock must leave at ${Math.round(Math.sqrt(2 * g * 60e3))} m/s (Io's volcanoes, also erupting into a vacuum: ~1,000 m/s). It takes ~${Math.round(Math.sqrt(2 * 60e3 / g))} s to arrive.`);
console.log('  water in a vacuum boils at any temperature: the sea pouring into the gap flashes to vapour and ice mist by itself.');

// ---- 7. the last second ----
console.log('\nthe last second: gap ' + [1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01].map((t) => `${t}s ${Math.round(tr.vEnd * t)} m`).join(' | '));
console.log(`  the air and fog caught between the walls is squeezed out upward: a sheet of gas leaving faster than the ${(tr.vEnd / 1e3).toFixed(1)} km/s the walls close at.`);
