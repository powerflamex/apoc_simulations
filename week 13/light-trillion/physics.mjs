// "What if you were 1 trillion times lighter?" — the numbers behind the video (node physics.mjs).
// You keep your size and shape; only your mass drops (so your weight AND your inertia drop N times).
// Every number on screen comes from here; BEATS.md says where they differ from the brief.
const g = 9.81, M0 = 70, LB = 0.45359237, OZ = LB / 16, MI = 1609.344, MPH = 0.44704, C = 2.99792458e8;
const V = M0 / 1010;                 // body volume (m^3): average body density ~1010 kg/m^3 with normal breath in
const A_STAND = 0.7, CD_STAND = 1.2; // standing, facing the wind
const R_E = 6.371e6, AU = 1.495978707e11, S0 = 1361, GM_SUN = 1.32712e20, GM_E = 3.986e14;
const D_MOON = 3.844e8, R_MOON = 1.7374e6;
const f = (x, d = 3) => Number(x.toPrecision(d)).toLocaleString('en-US');

// ---- US Standard Atmosphere 1976: altitude (km) -> density (kg/m^3), temperature (K) ----
const ATM = [[0, 1.225, 288], [1, 1.112, 282], [2, 1.007, 275], [3, 0.9093, 269], [4, 0.8194, 262], [5, 0.7364, 256], [6, 0.6601, 249], [8, 0.5258, 236],
  [10, 0.4135, 223], [12, 0.3119, 217], [15, 0.1948, 217], [20, 0.08891, 217], [25, 0.04008, 222], [30, 0.01841, 227], [35, 0.008463, 237], [40, 0.003996, 250],
  [45, 0.001966, 264], [50, 0.001027, 271], [55, 0.0005681, 261], [60, 0.0003097, 247], [65, 0.0001632, 233], [70, 8.283e-5, 220], [75, 3.992e-5, 206],
  [80, 1.846e-5, 199], [85, 8.22e-6, 189], [90, 3.416e-6, 187], [95, 1.393e-6, 189], [100, 5.604e-7, 195], [110, 9.708e-8, 240], [120, 2.222e-8, 360],
  [130, 8.152e-9, 469], [140, 3.831e-9, 560], [150, 2.076e-9, 634], [160, 1.233e-9, 696], [170, 7.815e-10, 747], [180, 5.194e-10, 790], [200, 2.541e-10, 855],
  [250, 6.073e-11, 941], [300, 1.916e-11, 976], [400, 2.803e-12, 996], [500, 5.215e-13, 999], [600, 1.137e-13, 1000], [700, 3.07e-14, 1000], [800, 1.136e-14, 1000], [1000, 3.561e-15, 1000]];
function air(hKm) {
  if (hKm <= 0) return { rho: ATM[0][1], T: ATM[0][2] };
  for (let i = 0; i < ATM.length - 1; i++) {
    const [a, ra, ta] = ATM[i], [b, rb, tb] = ATM[i + 1];
    if (hKm <= b) { const u = (hKm - a) / (b - a); return { rho: Math.exp(Math.log(ra) + u * (Math.log(rb) - Math.log(ra))), T: ta + u * (tb - ta) }; }
  }
  return { rho: 0, T: 1000 };
}
const altOfRho = (rho) => { let lo = 0, hi = 1000; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (air(m).rho > rho) lo = m; else hi = m; } return (lo + hi) / 2; };
const mu = (T) => 1.458e-6 * Math.pow(T, 1.5) / (T + 110.4);          // Sutherland
// drag on you, tumbling (an equivalent sphere of the same average frontal area, 0.5 m^2), any air from sea level to the
// thermosphere: sphere drag curve with the slip correction for thin air (Cunningham), and at least the free-molecular 2.2 at speed
const A_TUMBLE = 0.5, D_EQ = Math.sqrt(4 * A_TUMBLE / Math.PI);
function drag(hKm, v) {
  const { rho, T } = air(hKm);
  if (rho <= 0 || v <= 0) return 0;
  const m = mu(T), Re = rho * v * D_EQ / m;
  const lam = (m / rho) * Math.sqrt(Math.PI / (2 * 287 * T)), Kn = lam / D_EQ;
  const Cc = 1 + Kn * (1.257 + 0.4 * Math.exp(-1.1 / Kn));
  let Cd = (24 / Re) * (1 + 0.15 * Math.pow(Re, 0.687)) + 0.42 / (1 + 42500 / Math.pow(Re, 1.16));
  Cd = Cd / Cc;
  const cth = Math.sqrt(8 * 287 * T / Math.PI);
  if (v > cth) Cd = Math.max(Cd, 2.2 * Math.min(1, Kn));
  return 0.5 * rho * v * v * Cd * A_TUMBLE;
}
// the speed at which drag balances a force F (N)
function vTerm(hKm, F) { let lo = 0, hi = 1e6; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (drag(hKm, m) < F) lo = m; else hi = m; } return (lo + hi) / 2; }

console.log('=== YOUR WEIGHT ===');
const weightRows = [];
for (const N of [1, 10, 100, 1000, 1e4, 1e5, 1e6, 1e9, 1e12]) {
  const m = M0 / N;
  weightRows.push({ N: N.toExponential(0), kg: m.toExponential(2), lb: f(m / LB), oz: f(m / OZ), mg: f(m * 1e6), ug: f(m * 1e9), ng: f(m * 1e12), weight_N: (m * g).toExponential(2) });
}
console.table(weightRows);
const drop = (dmm, rho) => (4 / 3) * Math.PI * Math.pow(dmm / 2000, 3) * rho;
console.log(`a big raindrop (5 mm): ${f(drop(5, 1000) * 1e6)} mg; a grain of sand (0.37 mm quartz): ${f(drop(0.37, 2650) * 1e9)} ug; a speck of dust (40 um): ${f(drop(0.04, 2000) * 1e12)} ng`);

console.log('\n=== STEP 1: THE BREEZE ===');
const windF = (mph) => 0.5 * 1.225 * Math.pow(mph * MPH, 2) * CD_STAND * A_STAND;
const vOfF = (F) => Math.sqrt(F / (0.5 * 1.225 * CD_STAND * A_STAND)) / MPH;
for (const N of [10, 30, 100, 300]) {
  const W = M0 * g / N;
  console.log(`x${N}: weight ${f(W)} N (${f(M0 / N / LB)} lb). Knocks you over: ${f(vOfF(0.13 * W / 1.0))} mph (wind torque at hip height vs your weight over half a foot); slides you along the ground (grip 0.6): ${f(vOfF(0.6 * W))} mph; pushes harder than your weight: ${f(vOfF(W))} mph. A 10 mph breeze pushes ${f(windF(10))} N = ${f(windF(10) / W)}x your weight`);
}

console.log('\n=== STEP 2: LIGHTER THAN AIR ===');
const mAir = V * 1.225;
console.log(`your body pushes aside ${f(mAir * 1000)} g = ${f(mAir / OZ)} oz of air at street level: you float once you are ${f(M0 / mAir)}x lighter`);
function riseSpeed(N, hKm) { const Fn = (air(hKm).rho * V - M0 / N) * g; return Fn > 0 ? vTerm(hKm, Fn) : 0; }
for (const N of [1000, 1500, 2000, 5000, 1e6]) console.log(`x${N}: rise speed at street level ${f(riseSpeed(N, 0))} m/s (${f(riseSpeed(N, 0) / MPH)} mph); you stop where the air is as light as you: ${f(altOfRho(M0 / N / V))} km = ${f(altOfRho(M0 / N / V) / 1.609344)} miles`);

console.log('\n=== HOW HIGH YOU FLOAT, AND HOW LONG IT TAKES ===');
function climb(N, h0, h1) { // time (s) to float from h0 to h1 km
  let t = 0, h = h0;
  const dh = 0.01;
  while (h < h1) { const v = riseSpeed(N, h); if (v <= 1e-5) return Infinity; t += dh * 1000 / v; h += dh; }
  return t;
}
for (const [N, h0] of [[1e6, 0], [1e9, altOfRho(M0 / 1e6 / V)]]) {
  const top = altOfRho(M0 / N / V);
  const rows = [];
  for (const h of [1, 2, 11, 20, 30, 40, 45, 49, top - 3, top - 1].filter((x) => x > h0 && x < top)) rows.push({ to_km: f(h), mi: f(h / 1.609344), hours: f(climb(N, h0, h) / 3600), speed_ms: f(riseSpeed(N, h)) });
  console.log(`x${N.toExponential(0)} from ${f(h0)} km: tops out at ${f(top)} km (${f(top / 1.609344)} mi)`);
  console.table(rows);
}

console.log('\n=== SUNLIGHT ===');
// sunlight on you, spread out face-on (0.6 m^2): ~70% absorbed, ~30% scattered back (a diffuse reflector adds 2/3 of it)
const A_SUN = 0.6, Q = 1 + (2 / 3) * 0.3;
const F_SUN = S0 * A_SUN * Q / C;
console.log(`sunlight pushes on you with ${F_SUN.toExponential(3)} N, whatever your weight`);
for (const N of [1e6, 1e8, 1e9, 1e12]) { const W = M0 / N * 9.52; console.log(`x${N.toExponential(0)}: weight at 60 mi ${W.toExponential(2)} N; sunlight / weight = ${f(F_SUN / W)}`); }
console.log(`sunlight equals your weight at x${f(M0 * 9.52 / F_SUN)}`);
const m12 = M0 / 1e12, a12 = F_SUN / m12;
console.log(`x1e12: sunlight / the Sun's own pull on you = ${f(F_SUN / (m12 * GM_SUN / AU / AU))} (above 1 it blows you out of the Solar System)`);
console.log(`x1e12: free of the air, sunlight speeds you up by ${f(a12)} m/s every second = ${f(a12 / g)} g`);
// at 60 miles at x1e12: how fast the thin air lets sunlight drag you sideways
for (const h of [96, 110, 130, 150, 200, 300, 400, 500, 700]) console.log(`  at ${h} km the air lets sunlight push you at ${f(vTerm(h, F_SUN))} m/s`);
// leaving the air: from 96 km (Earth's centre at the origin, you straight up), sunlight pushing along +x (the Sun on the
// horizon behind you), the air's lift (buoyancy) pushing straight up; in the air you drift at the speed the drag allows,
// in the direction of the push; once the air is thin enough you simply speed up
{
  let x = 0, y = R_E + 96e3, t = 0, v = 0;
  const marks = [100, 110, 130, 150, 200, 300, 500, 800];
  let h = 96;
  while (h < 1000) {
    const { rho } = air(h);
    const up = [x / Math.hypot(x, y), y / Math.hypot(x, y)];
    const Fb = rho * V * 9.5;
    const F = [F_SUN + Fb * up[0], Fb * up[1]], Fm = Math.hypot(...F);
    const vt = vTerm(h, Fm);
    const dt = Math.min(600, Math.max(0.05, 100 / Math.max(v, 1e-3)));
    v = Math.min(vt, v + a12 * dt);
    x += v * dt * F[0] / Fm; y += v * dt * F[1] / Fm; t += dt;
    h = (Math.hypot(x, y) - R_E) / 1e3;
    while (marks.length && h >= marks[0]) { console.log(`  leaving the air: ${marks[0]} km after ${f(t / 3600)} h (${f(t / 86400)} days), moving ${f(v)} m/s`); marks.shift(); }
  }
}
// free flight: from just above the air, straight out, sunlight falling off as 1/r^2 (r from the Sun) and dimmed by the Doppler
// shift as you speed up (force in your frame ~ (1 - b)/(1 + b)); dp/dt = F (1-D motion)
{
  let r = AU, x = 0, p = 0, t = 0, dt = 0.05;
  const gam = (pp) => Math.sqrt(1 + (pp / (m12 * C)) ** 2);
  const marks = [{ d: 2e7, n: 'the Earth 36 deg wide' }, { d: D_MOON, n: "the Moon's distance" }, { d: 1.5e9, n: 'Earth a dot (1 million mi)' }];
  const tMarks = [1, 10, 30, 60, 300, 600, 1800, 3600, 3 * 3600, 10 * 3600, 24 * 3600, 365 * 86400];
  const rows = [];
  const vOf = (pp) => pp / (m12 * gam(pp));
  let lastPrint = 0;
  while (t < 400 * 86400) {
    const v = vOf(p), b = v / C;
    const F = S0 * (AU / r) ** 2 * A_SUN * Q / C * (1 - b) / (1 + b) - m12 * GM_SUN / (r * r) - (x < 1e9 ? m12 * GM_E / (R_E + 500e3 + x) ** 2 : 0);
    p += F * dt; x += v * dt; r = AU + x; t += dt;
    if (t > 120) dt = 1; if (t > 7200) dt = 20;
    while (marks.length && x >= marks[0].d) { console.log(`  ${marks[0].n}: ${f(t)} s after leaving the air, ${f(v / 1e3)} km/s = ${f(v / MPH)} mph = ${f(b * 100)}% of light`); marks.shift(); }
    while (tMarks.length && t >= tMarks[0]) { rows.push({ after: tMarks[0] < 3600 ? `${tMarks[0]} s` : `${f(tMarks[0] / 3600)} h`, km: f(x / 1e3), AU: f(x / AU), mph: f(v / MPH), pct_c: f(b * 100) }); tMarks.shift(); }
    if (x > 30 * AU && !lastPrint) { console.log(`  past Neptune's orbit (30 AU) ${f(t / 3600)} h after leaving, at ${f(b * 100)}% of light`); lastPrint = 1; }
  }
  console.table(rows);
  console.log(`  after 400 days: ${f(vOf(p) / C * 100)}% of light = ${f(vOf(p) / MPH)} mph`);
}
// how big the Moon looks as you pass it (closest approach d from its centre)
for (const d of [5e6, 6.5e6, 8e6]) console.log(`Moon passed at ${d / 1e3} km from its centre (${f((d - R_MOON) / 1e3)} km above it): ${f(2 * Math.asin(R_MOON / d) * 180 / Math.PI)} deg wide`);
console.log('\n=== OTHER CHECKS ===');
console.log(`airliners cruise at 31,000-41,000 ft (9.4-12.5 km) and ~560 mph; jet stream 100-200 mph at that height`);
console.log(`the highest a jet has flown: 37.65 km (MiG-25, 1977); highest balloon: 53.0 km (BU60-1, 2002); shooting stars burn up 50-120 km; the lowest satellites stay above ~160 km (ISS ~420 km)`);

console.log('\n=== FIX PASS (Dec 18) ===');
// gust 2: you stream from your friend's hands; how hard do you pull on them?
for (const [N, mph] of [[30, 20], [50, 25], [80, 25], [300, 30]]) {
  const F = windF(mph), W = M0 * g / N;
  console.log(`x${N}, ${mph} mph gust: pushes you with ${f(F)} N = ${f(F / g / LB)} lb of force (your weight ${f(W / g / LB)} lb)`);
}
console.log(`your friend (70 kg) only slides if pulled with ~${f(0.6 * M0 * g)} N (a ${f(vOfF(0.6 * M0 * g))} mph wind on you): a gust pulls them off balance into stumbling steps, it can't slide them`);
// at x1,000: a puff of air vs your lift
console.log(`x1000: your lift is ${f((mAir - M0 / 1000) * 1000)} g; a 5 mph puff pushes ${f(windF(5) / g * 1000)} g, a 10 mph one ${f(windF(10) / g * 1000)} g: any puff throws you about. (A hand could hold your ${f((mAir - M0 / 1000) * 1000)} g of lift easily: the grips fail because you flail and drift, not because you pull.)`);
// a weather balloon: ~1.8 m wide at launch; the gas expands as the air thins (same temperature taken: rough)
{
  const d0 = 1.8;
  for (const h of [20, 30, 34, 38]) { const k = 1.225 / air(h).rho; console.log(`weather balloon at ${h} km: ${f(d0 * Math.cbrt(k * air(h).T / 288))} m wide (they burst at 6-12 m, usually 30-35 km = 19-22 mi)`); }
}
console.log(`so you pass the balloon as it bursts at ~34 km (21 mi) on your way up, and go on to 50 km (31 mi), where no balloon of that kind can reach`);
// the rocket at 60 miles: a launch passes 96 km ~2.5-3 min after lift-off at ~2 km/s (4,500 mph) (Falcon 9 telemetry: ~2.2-2.5 km/s at MECO/second stage)
{ const v = 2000; console.log(`a rocket at 96 km moves ~${f(v / MPH)} mph: from 2.4 km below it reaches you in ${f(2400 / v)} s (seen in real time)`); }
console.log(`its exhaust spreads out in air ${f(air(96.8).rho / 1.225 * 1e6)} millionths as thick as ours and hits you at km/s: thousands of times your weight`);
console.log(`the airliner at 11 km: ~250 m/s past you; from 500 m away it reaches you in ${f(500 / 250)} s (real time); jet blast behind an engine at cruise: ~150-250 m/s relative to the air`);
