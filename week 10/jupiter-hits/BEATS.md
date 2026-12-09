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

## Fix pass (Dec 9, the owner's three notes)

1. **"We lose tension after it fills the sky" (0:17-0:39).** Jupiter's face gets close-up layers that fade in as it nears
   (storm cells, then separate cloud towers with a lit and a shaded side, and long dark-brown cloud lanes between bright zones at
   every scale), fixed to its surface so they stream outward from its nearest point and grow. The aurora is gone by 0:19.8.
   After the blackout the cream sky lights the ground like an overcast day. The phone goes up 25 cm at 0:16.2 and a lane opens
   down the middle of the steps (a handrail runs down it). A big thing near the camera every ~3 s:
   - 0:17 quake: the steps crack down the middle and their left side drops 55 cm; the cafe folds; a lamp post falls.
   - 0:17.5 the lower quay's middle and front clear (people walk to the sides, each when its way is clear).
   - 0:19.4 EVERYTHING SLIDES: every table and chair slides in one mass and piles against the railing; the fountain's water
     pours across the quay in a sheet; the police car (now mid-quay, 22 m out) rolls through the railing (~0:21.9) and drops onto
     the mud; the people by you are dragged down a step, lean back, grab the handrail; two fall and slide.
   - 0:23 THE BAY SLIDES AWAY: every grounded boat, the tour boat (it rolls over), the car and the fallen crane slide away over
     the mud toward Jupiter, ploughing dark furrows, mud spraying off their bows. Caption: its sideways pull at 0:24.9 is 24.1% of
     your weight ("nearly a quarter"). The sea hill is gone (it read as a strip of haze).
   - 0:26.5 the near waterfront block on the left sheds its harbour face (104 m tall): it peels off, breaks at 45% of its height
     and lands across the mud at ~0:28.4, concrete flying, its dust streaming off toward Jupiter. The supertall goes at 0:27.4.
   - 0:28 the lower quay's front 8 m tears off with the railing, two lamps and the piled furniture and slides out over the mud.
     Caption: its tide at 0:28.4 is 2.99 million times the Moon's ("3 million"). "You weigh 8% less" is dropped.
   - 0:30.1 it touches the Earth: a 0.25 s white flash on the horizon ahead, every shadow on the quay swings toward you (its light
     drops to the horizon), its clouds lit from below; the glow stays on the horizon and widens. Then the caption.
2. **"The fire sky texture is ass" (0:33-0:47).** The streaky orange layer is gone; the sky stays Jupiter's cloud face and the
   fire is added to it: flames with white-yellow cores, orange bodies and ragged tongues where the gap under its clouds is
   under 250 km (it reaches the horizon at ~0:31.8 and is ~14 degrees up by 0:33.8, when the popup goes up); above the front its
   clouds are lit hard from below, lightning in them. No near/far switch any more (that was the seam at 0:37). From 0:36 the
   front is held 23-28 degrees up so a dark cloud mass always sits over the wall (the deck below ~15 km is in the Earth's shadow:
   the Sun has set for it too), and the burning foot is drawn with flame shapes along the line where the deck meets the ground.
   The slow motion: the wall comes in over the sea behind the skyline (0:39.5-0:43), crosses the skyline (0:43-0:43.5), the outer
   bay, the harbour mouth (~0:46.1), the crane and boats, the quay (0:46.8), you (0:46.85), white. At 0:38 the phone tips down
   9 degrees to the people running up the steps at you (from 0:38.2; 18 of them cut into the lane), faces to the lens, rim-lit by
   the wall. The slow-motion caption ends at 0:44.3: the last 2.5 s is picture only. No smeared fill at the end.
3. **"'The bay empties' is said too late."** The waterline still leaves the quay steps at 0:01.2, then runs out across the
   harbour more slowly: 290 m at 0:07, 470 m at 0:08.3, the harbour mouth (700 m) at 0:09.6, the far shore by 0:15. Caption:
   "Its pull on the sea is 330,000x the Moon's: the whole bay runs out."

**Every popup and caption against its event:**
| text | on screen | what is happening then |
|---|---|---|
| THE SEA RUNS TO JUPITER | 5.2-6.7 | the waterline racing out across the harbour (1.2-9.6) |
| Its pull on the sea... the whole bay runs out. | 6.8-10.3 | waterline 250 m -> past the harbour mouth |
| ITS RINGS HIT US | 10.6-12.1 | meteors 8.0-14, the burst 9.8, its pieces in the mud 10.45-11.25 |
| Its rings rain down on you at 107,000 mph. | 12.2-14.1 | meteors still falling |
| THE LIGHTS GO OUT | 14.3-15.8 | the blackout running toward you 13.5-16.4 |
| Its magnetic field is 3x Earth's: every light around you dies. | 15.9-18.9 | the lamps by you go 15.9-16.4 |
| EVERYTHING SLIDES | 19.6-21.1 | furniture and the car sliding 19.4-23.5 |
| Jupiter drags you toward it with a fifth of your weight. | 21.2-23.1 | pile at the railing, the car over the edge |
| THE BAY SLIDES AWAY | 23.2-24.7 | boats sliding from 23.0 |
| Its pull is now nearly a quarter of your weight: the bay slides toward it. | 24.8-27.6 | boats, crane, car still sliding |
| Its tide is 3 million times the Moon's: the quay tears off. | 28.3-30.0 | the quay's edge tearing off 28.0-30 |
| It has hit the Earth, 3,100 miles from you. | 30.5-33.6 | the flash 30.1, the glow widening |
| THE SKY CATCHES FIRE | 33.8-35.3 | the burning front ~14 degrees up and climbing |
| The sky over you burns: its air hits ours at 37 miles a second. | 35.4-39.3 | the front at 23 degrees, flames, lightning |
| In slow motion: it lands on you at 133,000 mph. | 39.6-44.3 | the wall coming in over the sea and the skyline |

## Second fix pass (Dec 9: "the fire at the end is still unprofessional", "the rings falling more destructive")

- **Ring boulders (0:08.7-0:12.5).** Besides the meteor storm, six house-size boulders from the ring get through the air, each
  seen streaking in on fire: 0:08.7 one explodes 1.1 km over the skyline (a flash, a fireball, a shock ring racing out, burning
  pieces raining on the skyline, roof fires); 0:10.3 the harbour floor 210 m out; 0:10.75 a waterfront front on the right; 0:11.25
  the harbour floor 96 m from you (the biggest: a fireball and a mushroom of smoke over the harbour, a shock ring across the mud,
  the ground jolts under you); 0:11.9 the hotel tower on the left, 64 m up; 0:12.5 the harbour 430 m out. Each leaves fires burning.
  Explosions are balls of burning puffs that swell, boil up and turn to smoke (flat flame cards read as giant candles).
  Honest note: Jupiter's main ring is mostly dust and pebbles; bodies this size among its parent bodies are plausible but unproven.
- **Fire.** The flame tongues, the flat flame cards and the 3D puff wall are gone. The burning air is turbulent fire drawn into the
  sky (noise warped by noise, flowing upward, no grid): white-yellow in the swirls' cores, orange, sooty in the folds, a thin smoke
  edge on top, its clouds lit from below above that. It climbs off the horizon from ~0:31 (gap under 420 km there, the thin top of
  its atmosphere already burning), is well above the skyline by 0:33, and from 0:36 is held 22-26 degrees up, so Jupiter's dark
  cloud lanes stay above the wall until the last half second.
