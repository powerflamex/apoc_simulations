// The physics check for "the deadliest things in space replace the Moon": node physics.mjs prints every number the
// video uses. Everything sits where the Moon is (384,400 km), seen from the pier with it 7 degrees above the sea.
const G = 6.674e-11, c = 2.998e8, sigma = 5.670e-8, g0 = 9.81;
const MSUN = 1.989e30, MMOON = 7.342e22, RSUN = 6.957e8, AU = 1.496e11, RE = 6.371e6, D = 3.844e8, MI = 1609.344;
const LSUN = 3.828e26, S0 = LSUN / (4 * Math.PI * AU * AU);        // the solar constant, 1,361 W/m²
const EL = 7 * Math.PI / 180;                                     // how high it hangs over the sea
const RMOON = 1.7374e6, MOON_ANG = Math.asin(RMOON / D);
const f = (x, d = 3) => Number(x.toPrecision(d)).toLocaleString('en-US');
// Planck at 550 nm (what the eye sees): surface brightness relative to the Sun's 5,772 K
const B550 = (T) => 1 / (Math.exp(1.4388e-2 / (550e-9 * T)) - 1);
const vis = (T, R) => (B550(T) / B550(5772)) * ((R / D) ** 2 / (RSUN / AU) ** 2);
const heat = (T, R) => (sigma * T ** 4 * (R / D) ** 2) / S0;
// the tidal pull at your spot, in g: down (positive = heavier) and sideways toward it
function tide(M) {
  const u = (G * M * RE / D ** 3) / g0;
  return { unit: u, weight: 1 - u * (3 * Math.sin(EL) ** 2 - 1), side: u * 3 * Math.sin(EL) * Math.cos(EL) };
}
console.log(`Moon distance ${f(D / 1000)} km = ${f(D / MI)} mi; Moon width in the sky ${f(2 * MOON_ANG * 180 / Math.PI)} deg`);
console.log(`Sun = ${f(MSUN / MMOON)} Moons; Sun ${f(2 * RSUN / MI)} mi wide; its radius ${f(RSUN / MI)} mi > ${f(D / MI)} mi: you are inside it`);
const wd = { M: 0.6 * MSUN, R: 8.7e6, T: 8500 };
console.log(`\nWHITE DWARF 0.6 Suns = ${f(wd.M / MMOON)} Moons, radius ${f(wd.R / 1000)} km = ${f(wd.R / RE)} Earths, ${f(wd.R / RMOON)}x the Moon's width`);
console.log(`  visible light ${f(vis(wd.T, wd.R))}x the Sun's; heat ${f(heat(wd.T, wd.R))}x sunlight = ${f(heat(wd.T, wd.R) * S0 / 1000)} kW/m² above the air`);
console.log(`  pull: you weigh ${f(tide(wd.M).weight, 2)}x, sideways ${f(tide(wd.M).side, 2)} g`);
const ns = { M: 1.4 * MSUN, R: 1.0e4, T: 3e4 };
const mag = (T) => -2.5 * Math.log10(vis(T, ns.R)) - 26.74;
console.log(`\nNEUTRON STAR 1.4 Suns = ${f(ns.M / MMOON)} Moons, ${f(2 * ns.R / MI)} mi wide, ${f(2 * ns.R / D * 206265)} arcsec: a point`);
console.log(`  an old one at ${ns.T} K: ${f(vis(ns.T, ns.R), 2)}x the Sun's light, magnitude ${f(mag(ns.T))} = ${f(10 ** ((-12.7 - mag(ns.T)) / 2.5))}x a full Moon`);
console.log(`  pull: you weigh ${f(tide(ns.M).weight, 2)}x, sideways ${f(tide(ns.M).side, 2)} g (Roche limit for Earth, rigid: ${f(RE * Math.cbrt(2 * ns.M / 5.972e24) / 1000)} km > ${f(D / 1000)} km: Earth is torn apart)`);
const B = 1e11 * (1e4 / D) ** 3, LX = 1e27;
console.log(`\nMAGNETAR surface field 1e11 T -> here ${f(B)} T = ${f(B / 5e-5)}x Earth's field (a fridge magnet is ~0.005 T)`);
console.log(`  switched on in ~1 s through a 100 km power line loop: ${f(B * 1e10)} V; a 15 cm phone: ${f(B * 0.015)} V (nothing)`);
console.log(`  X-rays ${LX} W: ${f(LX / (4 * Math.PI * D * D) / S0)}x the Sun's power on the top of the air`);
const bh = { M: 10 * MSUN };
const rs = 2 * G * bh.M / c ** 2;
console.log(`\nBLACK HOLE 10 Suns = ${f(bh.M / MMOON)} Moons, event horizon ${f(2 * rs / 1000)} km = ${f(2 * rs / MI)} mi wide`);
console.log(`  Einstein ring radius sqrt(2 Rs / d) = ${f(Math.sqrt(2 * rs / D) * 180 / Math.PI)} deg: the ring is ${f(Math.sqrt(2 * rs / D) / MOON_ANG)}x the Moon's width across; shadow ${f(2 * Math.sqrt(27) * G * bh.M / c ** 2 / D * 180 / Math.PI * 3600)} arcsec`);
console.log(`  pull: you weigh ${f(tide(bh.M).weight, 2)}x, sideways ${f(tide(bh.M).side, 2)} g; Earth falls in in ${f(Math.PI / 2 * Math.sqrt(D ** 3 / (2 * G * bh.M)))} s`);
console.log(`\nTHE SUN at the Moon's spot: pull: you weigh ${f(tide(MSUN).weight, 2)}x`);
