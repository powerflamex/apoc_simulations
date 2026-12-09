# What if Jupiter crashed into Earth? Beat list (Dec 8)

The Mars sequel, same recipe: ONE eye-level spot for the whole video, one danger in frame from frame 0 that grows every second.

**The place (new):** the top of the wide stone steps at the head of a harbour, at dusk, packed. You stand on the upper
promenade with people beside you; the steps go down 3.6 m to a lower quay (a glass cafe pavilion on the right, a fountain on the
left, lamps along the railing, cafe tables); then the inner harbour (yachts, a tour boat, a tower crane on the left quay) between
two rows of lit waterfront buildings; then the outer bay and, 2 miles across it, a downtown skyline with one supertall tower
(the ruler, 1,500 ft with its spire). Left of the skyline the bay opens to the sea. The Sun has just set behind you: every
front you see is in shade with its lights on, and Jupiter, ahead and high, lights everything from the front.

**Camera:** your phone at 1.9 m, pitched up 12 degrees, 72 degrees tall (43 wide). Jupiter's centre stays at ~48 degrees up
(the top edge of the frame); its lower edge is the curve that comes down toward the skyline.

## The numbers (physics.mjs 45 15; top of src/timeline.js)

Jupiter falls straight in toward the Earth's centre, 15 km/s far out, 59.6 km/s (36.7 mi/s, 133,000 mph) at the end. The
point under it is 45 degrees round the Earth from you, straight ahead (east, over the sea): that is where it touches first,
3,109 mi away, 33.8 s before its clouds reach you. (40 degrees was tried first: it left too much empty sky under it on frame 0.)

| counter | cloud tops | how wide | lower edge | you are lighter | pulled toward it (of your weight) | feels like the ground tilts |
|---|---|---|---|---|---|---|
| 30:00 | 54,500 mi | 53 deg | 16.7 deg up | 0.9% | 2.9% | 1.7 deg |
| 15:00 | 29,500 mi | 74 | 5.9 | 2.0% | 6.9% | 4 |
| ~10:30 | 21,500 mi | 85 | 0 (reaches the horizon, ~0:12.4) | 2.8% | 9.5% | 5.6 |
| 2:00 | 4,360 mi | 131 | below | 6.5% | 23.5% | 14 |
| 0:34 | 1,100 mi | 155 | | 7.9% | 29% | 18 (it touches the Earth 3,109 mi ahead) |
| 0:00 | 0 | 180 | | 8.3% | 31% | 18.6 |

- Earth's centre crosses Jupiter's main ring (and the orbits of its little moons Metis and Adrastea, 80,000 mi out) 17.0-14.7
  min out, then the fine dust of the halo ring to 4.7 min. Inside the Roche limit (67,400 mi from its centre) from 9.9 min.
- Its magnetic field at the Earth: 0.35 gauss at 30 min (as strong as Earth's own), ~1.5 at 8 min (3x), 3.5 at the end; it
  changes by ~70 nT every second (a grid-killing solar storm is a few nT/s).
- Its tide on the Earth is 335,000x the Moon's at 30 min, 3.4 million x at the end.

## Corrections to the brief (what I changed and why)

1. **30 minutes out it is 54,000 miles away and 53 degrees wide** (not 62,000 / 50): it speeds up from 26 to 37 mi/s on the way
   in, so it covers less ground in the half hour than 37 mi/s x 30 min.
2. **You weigh 8% less at the end, not a third.** A third needs Jupiter straight overhead; then it would be at the top of the
   sky, not over the bay. Over the bay, most of its pull is SIDEWAYS: 30% of your weight, toward it, which feels like the
   promenade tipping 20 degrees down toward the water. So the "weigh less" beat becomes: everything slides toward the bay
   (chairs, tables, a car, the fountain's jets lean). Nobody floats and nobody bounds.
3. **The counter is JUPITER HITS YOU IN** (as in mars-hits): it touches the Earth first 3,109 miles ahead of you, 34 s before
   its clouds reach you; the counter runs to the moment they reach you. A caption says so at 0:30.
4. **Rings, not moons:** Earth only tears through the main ring if it comes in along Jupiter's equator, so it does here
   (that also puts the bands level and the Red Spot on the lower half of its face). The ring is dust and pebbles: thousands of
   meteors that burn up; one bigger piece breaks up overhead and its fragments thump into the bay's mud. Its little moons are
   tiny targets: Earth would almost surely miss them, so they are not in it.
5. **The Red Spot is wider than the skyline at ~0:15, not 0:27.** It is on the face's lower half (22 degrees south), so as
   Jupiter nears it sinks toward the horizon: it sits on the skyline, wider than it, at ~0:15 and goes down behind it by ~0:18.
6. **The ring of fire is ahead, not all round:** Jupiter's cloud deck is lowest toward the point under it, so the air burns
   first at the horizon ahead and the fire climbs from there (and round the sides as far as the frame shows).
7. **Lightning:** Jupiter does have lightning bigger than Earth's; how visible it would be by day is my guess. Drawn faint, in
   its dark belts near the horizon.
8. **Honest simplifications (notes in CAPTIONS.md):** the Earth's own turn (7.5 degrees in the half hour) is ignored, so
   Jupiter stays put in the sky; the sea is drawn tilted at the full slope its pull asks for (real water lags); the heat of the
   burning sky would kill you a second or two before the clouds arrive; the picture keeps you to the end. People and short
   events run at normal speed while the counter races (a time-lapse of Jupiter only).

## The pace

Time-lapse paced on the distance to its clouds: ~10% closer every second at the start, ~20% by 0:25 (it looks bigger every
2 s), never slower than 1.6x real time; the last real second (00:01.0) in slow motion from 0:39.5: the tenths race down to
0.032 s by 0:43.5 (the cloud wall reaches the skyline), then the thousandths tick evenly to 0:46.85 (it reaches you), white.

## Viewer order (one line per ~3 s)

| time | Jupiter (counter) | what is new near you |
|---|---|---|
| **0:00** | 53 deg, its lower half over the skyline, the Red Spot on it; the harbour mirrors it (30:00, 54,439 mi) | packed steps, phones up, people beside you pointing; a scream. Title, counter, JUPITER: n MILES AWAY |
| 0:01.5 | | the water slides back off the quay steps; yachts strain on their lines and swing toward it |
| 0:03 | 58 deg | the harbour drains out toward it: the reflection slides away, boats settle and tip on the mud; people lean over the rail, point down |
| 0:04.3 | | QUAKE 1: lamp posts whip, the cafe pavilion's glass front bursts and drops on the right, people stagger and grab each other |
| 0:05.2 | | popup THE SEA RUNS TO JUPITER; caption at 0:06.7 (its tide 330,000x the Moon's; the bay at your feet empties) |
| 0:07 | 70 deg (17:12) | the tower crane on the left quay goes over across the harbour; bare mud with boats on their sides; water piled against the far shore |
| 0:08 | | Earth hits its ring: meteors start streaking from the upper left, dozens, then thousands |
| 0:09.8 | | a fireball bursts overhead; its pieces thump into the mud 100-200 m out (mud fountains); everyone ducks |
| 0:10.6 | | popup ITS RINGS HIT US; caption at 0:12 (they hit the air at 105,000 mph) |
| 0:12.5 | 84 deg | aurora sweeps over the strip of sky and across Jupiter's face; lights flicker |
| 0:13.5 | | BLACKOUT: the skyline goes dark block by block, then the harbour fronts toward you, then the cafe and the lamps by you |
| 0:14.3 | | popup THE LIGHTS GO OUT; caption at 0:15.8 (its magnetic field is 3x Earth's: every power line burns out) |
| 0:15.5 | 94 deg, its lower edge reaches the horizon (8:00) | the Red Spot sits on the skyline, wider than it |
| 0:17 | | QUAKE 2 (inside the Roche limit): the steps crack across, the cafe pavilion folds, a lamp post comes down across the lower quay |
| 0:19.5 | 108 deg | THE PULL: tables lurch and tip toward the water; a police car rolls through the railing into the empty harbour; the fountain (dead since the blackout) spills toward the bay; people lean back and back away from the edge; 0:23.6 a lamp post goes over the railing |
| 0:20.3 | | popup EVERYTHING SLIDES TO JUPITER; caption at 0:21.8 (it pulls you sideways with a seventh of your weight) |
| 0:23 | 126 deg | through the bay mouth the sea climbs toward it: a hill of water on the horizon; boats in the outer bay slide out |
| 0:24 | | popup THE SEA STANDS UP; caption at 0:25.5 (the sea is pulled up into a hill a mile high) |
| 0:26.5 | 140 deg | the supertall tower on the skyline (the ruler) leans away and breaks at mid-height; lightning flickers in its belts |
| 0:28 | | the lower quay splits along the railing: its front edge drops toward the harbour (the crowd backed off it at 0:19.6) |
| 0:28.1 | 148 deg | caption (you weigh 8% less) |
| 0:30.1 | it touches the Earth (00:34) | caption: it has hit the Earth, 3,100 miles from you |
| 0:33 | | the sky under its clouds catches fire on the horizon ahead and climbs; popup THE SKY CATCHES FIRE; caption at 0:34.5 (its air hits ours at 133,000 mph) |
| 0:36.5 | | the fire is halfway up; the broken tower black against it; the crowd turns their backs, crouches |
| **0:39.5** | SLOW MOTION (00:01.0) | the fire overhead; the cloud deck sinks; caption (it lands on you at 133,000 mph) |
| 0:43.5 | (00:00.032) | the cloud wall, wrapped in fire, comes down behind the skyline and swallows it, then the bay mouth, the outer bay |
| 0:45 | | it crosses the inner harbour's mud and the boats; the harbour fronts go |
| 0:46.5 | | the lower quay, the steps, the people round you; it fills the frame |
| **0:46.85** | (00:00.000) | white; the loop cuts inside it to frame 0 |
