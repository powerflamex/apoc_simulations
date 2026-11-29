// When things happen inside each stop, in seconds after that stop's flare (tt). Shared by the picture and the sound.
// Every stop: something big breaks near you within ~3 s, then something new every ~3 s.
import { smooth, clamp } from './util.js';

// ---- the white dwarf (flare at -0.55: frame 0 is mid-flare) ----
export const WD_DAY0 = 0.15, WD_DAY1 = 2.45;          // night -> blinding day (full by 0:02)
export const WD_FLINCH = 0.5;                           // arms up over eyes, turning away
export const WD_SAG = 1.0;                              // its pull: you weigh 1.9x; knees give
export const WD_ROLL = 1.2;                             // carts start rolling toward the sea
export const WD_SMOKE = 1.4;                            // canvas starts smoking
export const WD_CAN = [2.15, 2.75, 3.4];                // the three canopies near you burst into flame
export const WD_FIRE = 3.0;                             // the stalls' awnings go up, one after another
export const WD_STALL = 4.4;                            // the wooden stall fronts catch
export const WD_RUN = 2.4;                              // people run for the shore
export const wdDrain = (tt) => 1.8 * smooth(1.4, 7.8, tt);

// ---- the neutron star ----
export const NS_DOWN = 0.3;                             // 3x your weight: everyone drops
export const NS_UMB = 0.55;                             // umbrellas fold, bulb strings sag
export const NS_SNAP = 1.1;                             // bulb strings snap; a canopy buckles
export const NS_AWN = 1.5;                              // the awnings tear down, one after another
export const NS_ROLL = 0.45;
export const NS_LAPSE = 2.6;                            // from here on a time-lapse
export const NS_CRACK0 = 3.2, NS_CRACK1 = 6.4;          // the deck splits
export const nsDrain = (tt) => 1.6 * smooth(0.5, 2.6, tt) + 5.6 * smooth(2.7, 6.4, tt);
export const nsHill = (tt) => 0.085 * Math.pow(smooth(2.8, 7.4, tt), 1.2);   // the sea's tilt toward it (rad, roughly)

// ---- the magnetar ----
export const MAG_DOWN = 0.32;
export const MAG_AUR0 = 0.12, MAG_AUR1 = 2.3;           // the aurora spreads over the whole sky
export const MAG_ARC = 1.0;                             // arcs crackle along the bulb strings and the box
export const MAG_CUT0 = 2.9, MAG_CUT1 = 4.3;            // the bulbs pop and the lights die, from the far end of the pier to you
export const MAG_BOX = 4.35;                            // the transformer box beside you blows up
export const MAG_GLOW0 = 4.8, MAG_GLOW1 = 6.8;          // the sky glows brighter (the flash comes at the end)
// when the light at distance f (m out along the pier) dies
export const magCut = (f) => MAG_CUT0 + (MAG_CUT1 - MAG_CUT0) * (1 - clamp(f / 180));
export const magDrain = (tt) => 1.4 * smooth(0.5, 6.5, tt);

// ---- the black hole ----
export const BH_DOWN = 0.3;                              // 16x your weight: everyone slammed flat
export const BH_CRUSH = 0.35;                            // umbrellas, canopies, carts crushed flat
export const BH_LAMPS = 0.8;                             // lamp posts bend over (to ~2.4 s)
export const BH_STALLS = 1.4;                            // the stalls are crushed, near ones first (to ~3.2 s)
export const BH_WHEEL = 2.4;                             // the big wheel folds and comes down (to ~4.2 s)
export const BH_WIND = 0.45;                             // the air starts pouring out to sea
export const BH_LAPSE = 1.2;
export const BH_AIR0 = 1.3, BH_AIR1 = 4.3;               // the air: a glowing stream from the horizon, a spiral round it
export const BH_SEA0 = 4.0, BH_SEA1 = 7.0;               // the sea: drained from the bay, a column of water into it
export const BH_GROUND = 7.2;                            // the ground: pieces lift, far end of the pier first
export const BH_YOU = 10.35;                             // you go
export const bhDrain = (tt) => 0.8 * smooth(0.6, 3.5, tt) + 9.0 * smooth(BH_SEA0, BH_SEA1 - 0.6, tt);
// when the piece of ground f m out along the pier lets go (f < 0: behind the camera)
export const bhLift = (f) => BH_GROUND + (BH_YOU - 0.2 - BH_GROUND) * (1 - clamp((f - 1) / 150)) + (f < 1 ? 0.25 : 0);
// how far a piece has gone (m) t s after it let go: slowly at first, then streaming away
export const flown = (t) => (t <= 0 ? 0 : 1.6 * t * t + 2.2 * t * t * t);
// how crushed something f m out is (0 .. 1): t0 for the nearest, spreading out along the pier over `spread` s
export const crushAt = (tt, f, t0, spread, dur = 0.35) => smooth(t0 + spread * clamp(f / 120), t0 + spread * clamp(f / 120) + dur, tt);

// ---- the Sun ----
export const SUN_SMOKE = 1.2, SUN_FIRE = 2.2, SUN_BOIL = 3.8, SUN_GLOW = 5.6;   // smoke, flames, the bay boils, metal glows
export const SUN_WALL0 = 7.9, SUN_WALL1 = 10.75;         // its surface sweeps in along the pier to you
export const SUN_INSIDE0 = 8.2, SUN_INSIDE1 = 8.9;       // the sky above becomes the inside of the Sun
// where its surface is: metres out along the pier from the camera
export const sunWall = (tt) => 190 * Math.pow(1 - smooth(SUN_WALL0, SUN_WALL1, tt), 1.6) + 0.4;
// the Sun's angular radius on screen (rad) at tt: from the Moon's (drawn) out past 90 degrees
export function sunR(tt, moonR) {
  const k = smooth(0, 0.6, tt);
  const grow = Math.exp(0.36 * Math.max(0, tt - 0.4)) * (1 + 0.6 * smooth(6.5, 9.0, tt) * (tt - 6.5));
  return moonR * (1 + 1.4 * k) * grow;
}
