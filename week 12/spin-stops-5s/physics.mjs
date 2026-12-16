// "What if Earth stopped spinning for 5 seconds?": the numbers behind the video (node physics.mjs).
// The solid Earth (ground, roads, buildings, anything bolted or rooted to it) stops dead. Everything else keeps the
// speed it had: you, the crowd, cars, the bus, the train, water, the air, planes. The video is those 5 seconds at the
// equator, shown 9x slowed, you sliding along an avenue toward a tower at its end.
const MPH = 2.23694, G0 = 9.81, FT = 3.28084;
const line = (s = '') => console.log(s);

// ---- 1. how fast the equator moves ----
// Earth turns once every 23 h 56 min 4 s against the stars (the 24 h day is that plus the Sun's own drift), so the
// ground at the equator moves 2 pi R / 86,164 s.
const R_EQ = 6378137, SIDEREAL = 86164.0905;
const V0 = 2 * Math.PI * R_EQ / SIDEREAL;
line(`1. The equator moves at ${V0.toFixed(1)} m/s = ${(V0 * MPH).toFixed(1)} mph`);
line(`   (the well-known 1,037 mph divides by 24 h; Earth's real turn takes 23 h 56 min, so it is 1,040 mph)`);

// ---- 2. you slide: how much speed the road takes off you, and how far the tower must be ----
// A body sliding and tumbling on asphalt: mu 0.45-0.8 in crash studies (Searle & Searle 1983 use 0.66 for a sliding
// pedestrian). You are in the air part of the time (bouncing), so take 0.6 on average.
const MU = 0.6, DEC = MU * G0;
const T = 5;
const vEnd = V0 - DEC * T, dist = V0 * T - 0.5 * DEC * T * T;
line(`\n2. Sliding (mu ${MU}): you lose ${(DEC * MPH).toFixed(1)} mph every second`);
line(`   after 5 s you are still doing ${(vEnd * MPH).toFixed(0)} mph; you have slid ${dist.toFixed(0)} m = ${(dist / 1609.344).toFixed(3)} miles = ${Math.round(dist * FT).toLocaleString()} ft`);
line(`   -> the tower must stand ${(dist / 1609.344).toFixed(2)} miles away (the brief's 1.44 assumed no slowing down)`);
for (const t of [0, 1, 2, 3, 4, 5]) line(`     t=${t} s: ${((V0 - DEC * t) * MPH).toFixed(0)} mph, tower ${Math.round((dist - (V0 * t - 0.5 * DEC * t * t)) * FT).toLocaleString()} ft away`);
line(`   the heat: sliding turns ${(MU * G0 * V0 / 1000).toFixed(1)} kW per kg of you into heat (a hair dryer is 2 kW): nobody lives through this`);

// ---- 3. the air keeps going too ----
// You move with the air, so at first you feel no wind. But you slow down and the air doesn't: by 5 s it is
// pulling ahead of you.
line(`\n3. The air: you feel no wind at first; by 5 s the air is ${(DEC * T * MPH).toFixed(0)} mph faster than you (a tailwind from behind)`);
// Everything that stopped meets that air at 1,040 mph: a supersonic wind (30 C at the equator)
const RHO = 1.165, GAMMA = 1.4, C = Math.sqrt(GAMMA * 287.05 * 303.15), P0 = 101325;
const M = V0 / C, q = 0.5 * RHO * V0 * V0;
// pressure on a wall facing it: the air stops behind a shock wave in front of the wall (Rayleigh pitot formula)
const pitot = Math.pow(((GAMMA + 1) ** 2 * M * M) / (4 * GAMMA * M * M - 2 * (GAMMA - 1)), GAMMA / (GAMMA - 1)) * (1 - GAMMA + 2 * GAMMA * M * M) / (GAMMA + 1);
const pWall = (pitot - 1) * P0;
line(`   every building, post and tree meets a Mach ${M.toFixed(2)} wind: 1/2 rho v^2 = ${(q / 1000).toFixed(0)} kPa (${(q / 6895).toFixed(1)} psi);`);
line(`   on a wall facing it the air piles up behind a shock: ${(pWall / 1000).toFixed(0)} kPa = ${(pWall / 6895).toFixed(0)} psi over normal`);
line(`   (the brief's "about 19 psi" is the 1/2 rho v^2 figure; a wall feels ~${(pWall / 6895).toFixed(0)} psi)`);
line(`   it hits EVERYTHING AT THE SAME INSTANT (the whole sky keeps moving at once), not as you come to it:`);
// window glass breaks at ~1 psi; a lamp post; a tree; a building
line(`   - window glass breaks at about 1 psi (7 kPa): ${Math.round(pWall / 7000)}x over -> every window bursts in the first hundredth of a second`);
{
  // steel street light: 9 m, mean diameter 0.15 m, base 0.2 m x 4 mm wall, yield 350 MPa; supersonic cylinder Cd ~1.3
  const F = 1.3 * q * 0.15 * 9, Mo = F * 4.5, S = Math.PI * 0.1 * 0.1 * 0.004, My = S * 350e6;
  line(`   - a 9 m street light: ${(F / 1000).toFixed(0)} kN of wind, ${(Mo / 1000).toFixed(0)} kN.m at its base vs ${(My / 1000).toFixed(0)} kN.m it can take (${(Mo / My).toFixed(0)}x) -> folds flat at once`);
  // a street tree: crown stripped at once; the bare 40 cm trunk, 5 m to the first branches
  const Ft = 1.3 * q * 0.4 * 5, Mt = Ft * 2.5, Mr = Math.PI * 0.4 ** 3 / 32 * 50e6;
  line(`   - a street tree: leaves and twigs go at once; even the bare 40 cm trunk gets ${(Mt / 1000).toFixed(0)} kN.m vs ${(Mr / 1000).toFixed(0)} kN.m (${(Mt / Mr).toFixed(1)}x): it snaps`);
  // a steel bollard (crash-rated, 25 cm, 1 m tall, set 1 m deep)
  const Fb = 1.3 * q * 0.25 * 1.0;
  line(`   - a 1 m steel bollard: ${(Fb / 1000).toFixed(0)} kN at 0.5 m = ${(Fb * 0.5 / 1000).toFixed(0)} kN.m: crash-rated ones take ~100 kN.m: they stand`);
  // a building: once the glass and cladding are gone the wind blows through the floors; say 30% of the face still blocks it
  const load = 0.3 * pWall, dens = 300 * G0, depth = 30;
  line(`   - a 30 m deep office block: ~30% of its face still catches ${(load / 1000).toFixed(0)} kPa = a sideways push of ${(load / (dens * depth)).toFixed(2)} g on the whole building;`);
  line(`     frames are built for ~0.1-0.2 g of earthquake: they start to give way within seconds and lean over, away from you (downwind)`);
  const loadT = 0.3 * pWall, depthT = 50;
  line(`   - the tower (50 m deep, stronger): ${(loadT / (dens * depthT)).toFixed(2)} g, still over what it can take: stripped bare at once, it leans within seconds`);
}

// ---- 4. what the wind tears off: where it goes (seen from you, moving with the air) ----
// A torn-off piece starts at rest on the ground (coming at you at V0) and the air drags it up to the air's speed.
// With quadratic drag its speed toward you is u = V0 / (1 + V0 t / L), L = 2 m / (rho Cd A), and it travels L ln(1 + V0 t / L).
line(`\n4. Torn-off pieces: how far they come at you before the air carries them along with you`);
const pieces = [
  ['a leaf / paper', 0.15, 1.2], ['a 5 mm glass shard', 12.5, 1.2], ['a 2 cm stone tile', 50, 1.0],
  ['a 15 cm concrete panel', 360, 1.0], ['a tree trunk (bare, 40 cm)', 0.4 * 700 / 1.0 * 0.785, 1.2],
];
for (const [name, mPerA, cd] of pieces) {
  const L = 2 * mPerA / (RHO * cd);
  const s = (t) => L * Math.log(1 + V0 * t / L), u = (t) => V0 / (1 + V0 * t / L);
  line(`   ${name.padEnd(28)} L ${L.toFixed(1).padStart(6)} m: comes ${s(0.5).toFixed(0).padStart(4)} m in 0.5 s, ${s(5).toFixed(0).padStart(4)} m in 5 s; still ${(u(1) * MPH).toFixed(0).padStart(4)} mph at you after 1 s`);
}
line(`   -> leaves, paper and glass stop (against you) within a few metres: they hang around you where they were torn off.`);
line(`      Heavy panels and trunks keep coming at you, slowing. Everything light drifts ahead of you as you slow (point 3).`);

// ---- 5. people fall: the road grabs your feet ----
// A person as a rod (1.75 m, centre 0.95 m up, I = m L^2 / 12), feet on the road, mu 0.8 (rubber soles) while standing.
line(`\n5. People: the road yanks your feet back, you pitch forward`);
{
  const L = 1.75, h = 0.95, I = L * L / 12, mu = 0.8;
  let th = 0, w = 0, t = 0; const dt = 1e-5;
  // pivot-free: the base slides; torque about the centre from friction (mu N at the feet) and the normal force N;
  // with the centre's vertical acceleration small at first N ~ m g.
  while (th < Math.PI / 2 && t < 2) {
    const N = G0 * (1 - 0.6 * Math.sin(th) ** 2);       // (the body drops as it tips: N falls)
    const torque = mu * N * h * Math.cos(th) + N * h * Math.sin(th);
    w += torque / I * dt; th += w * dt; t += dt;
  }
  line(`   flat on the road after ~${t.toFixed(2)} s (at 9x slow motion: ${(t * 9).toFixed(1)} s of video). Then you slide and bounce.`);
}

// ---- 6. vehicles ----
line(`\n6. Vehicles`);
{
  // a car wheel: 20 kg, r 0.33, I ~ 1.5; friction 0.8 x 3.6 kN per wheel
  const I = 1.5, r = 0.33, F = 0.8 * 3600, a = F * r / I, w = V0 / r;
  line(`   car tyres: the road tries to spin each wheel up to ${(w * 60 / (2 * Math.PI)).toFixed(0)} rpm (it would take ${(w / a).toFixed(1)} s); the tread is ground off and the tyres burst first`);
  line(`   -> cars and the bus slide on their rims and bellies (mu ~0.5): sparks from every wheel, ~${(0.5 * G0 * MPH).toFixed(0)} mph lost a second`);
  // a train wheelset: 1.2 t, r 0.43, I ~ 133; 100 kN on it, steel on steel at huge slip mu ~0.15
  const It = 133, rt = 0.43, Ft = 0.15 * 100e3, at = Ft * rt / It, wt = V0 / rt;
  line(`   train wheels: spinning them up would take ${(wt / at).toFixed(0)} s, so they skid on the rails the whole time (sparks), mu ~0.15:`);
  line(`   the train loses only ${(0.15 * G0 * MPH).toFixed(0)} mph a second, less than you: it creeps ahead of you (${(0.5 * (DEC - 0.15 * G0) * 25).toFixed(0)} m in 5 s). Where its track curves, it flies on straight.`);
  // falling from the viaduct: 9 m
  const tf = Math.sqrt(2 * 7 / G0);
  line(`   off a 7 m high viaduct it takes ${tf.toFixed(2)} s to come down (${(tf * 9).toFixed(0)} s of video)`);
}
line(`   planes in the air: they ride the air, so they feel nothing; the ground under them now goes by ${(V0 * MPH).toFixed(0)} mph faster`);

// ---- 7. water ----
line(`\n7. Water: a canal's water slams its far bank ${(20 / V0 * 1000).toFixed(0)} ms after the stop and is thrown on with the air;`);
line(`   it stays as far ahead of you as the canal was, so you never pass it hanging beside you at 0:19 (beat dropped).`);
line(`   Water already in the air (a fountain's jets) keeps going with you while the basin is left behind.`);

// ---- 8. the video clock ----
const SLOW = 9;
line(`\n8. Video: ${SLOW}x slow motion -> 5.00 s takes ${(5 * SLOW).toFixed(0)} s. The ground streams past at ${(V0 / SLOW).toFixed(1)} m per video second`);
line(`   (${(V0 / SLOW / 60).toFixed(2)} m a frame at the start, ${(vEnd / SLOW / 60).toFixed(2)} at the end). The tower comes ${(dist / 45 * FT).toFixed(0)} ft closer each video second on average.`);
