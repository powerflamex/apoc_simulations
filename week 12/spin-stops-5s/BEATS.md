# Fix pass 3, Dec 9 night (owner: poles in the middle of the frame, not the sides; not enough visible destruction in the middle, just stick people; the glass and leaves look bad)

- **Five vans in the middle of the frame:** delivery vans and a food truck parked (or creeping toward you) in a clear lane on the
  promenade right of you (x 4.3). Each one meets a tall yellow steel post 18-37 m ahead, in the middle of the frame:
  0:09.0, 0:15.6, 0:22.0, 0:28.0, 0:33.6. At 1,000 mph the van snaps the post (its top cartwheels away), its front folds, it
  goes up end over end, thrown back toward you and out to the right, with parcels, panels and parts flying, sparks and a crash.
- **The people's pole** (0:04.3-0:05.3): a chest-high steel bollard on the left of the walkway (x -1.9). 13 people in the
  left stream slam into it one after another (10-30 m ahead) and go up and over it. The later side poles are gone.
- **No more glass pieces, leaf scraps or paper:** the windows bursting shows on the buildings themselves (each one goes to a dark
  hole); the palms keep their crowns, blown flat downwind and thrashing; no white specks hanging in the sky.

# Fix pass 2, Dec 9 night (owner: the leaves look like an overlay, people are static, the fall looks weird and slow, add an earlier pole people visibly bump into)

- **The fall is quick:** the feet are yanked back in 0.03-0.05 s of story time, so everyone is down ~0.4-0.8 s after the stop
  (was ~2.5 s of video crouching down). It is now quicker than the physics' 0.31 s (drawn; noted in CAPTIONS).
- **People aren't static:** rolls 10-32 rad/s (story), bounces every ~0.4-1 s of video, some throwing them 1-2 m up, bigger
  spins and flips. The crowd's friction is spread (0.42-0.78), so people slide past each other: some pull ahead, some fall
  back past you (nobody in your own line, so nobody goes through you or the camera; pole-thrown people pass you on the side).
- **Leaves:** the whole palm fronds that hung still in the air are gone; the crowns shred into small leaf scraps that spin
  fast and fall.
- **A new pole at 0:05.6-0:06.2:** on the left of the walkway (x -1.7), six people in a row (9-21 m ahead) slam into it and
  flip over it, one after another, plus one of the near five at 0:06.3. All the poles are now tall steel posts (3.4 m,
  0.5 m across, yellow with black bands) so a hit reads from 20 m.

# Fix pass, Dec 9 evening (owner's notes on the rework render)

Notes: not enough wind sound; it doesn't feel fast; people float/glide at the start (you would fall at once); not enough
destruction (put a pole in the street and people slam into it); the crowd does weird looping poses; at 0:26 the train clips
through something; the glass looks bad. What changed:

- **Everyone falls at once:** the road yanks every foot back in ~0.15 s of story time (0:01.2-0:04): legs swept back first,
  arms thrown out, faces/backs/sides on the road by ~0:04. No gliding upright.
- **No more looping poses:** each person rolls and tumbles for real (a spin that changes at every bounce), limbs dragged back
  along the road and flung out when they leave it, with noise, never a repeating set of poses.
- **Poles:** five yellow steel bollard poles stand in the street (0:13.5 right, 0:20 left, 0:27 right, 0:33 right, 0:38.5
  left); whoever slides into one is stopped dead for an instant and flipped up and over it, thrown back toward you. Three of
  the near five hit one (0:13.5, 0:20, 0:27); ~75 of the crowd do in waves. Each gets a metal clang.
- **The train:** its cars fly off the end of the line at 0:18.5-0:19.5 and now really meet the road bridge (its deck is in
  their path): at 0:24.7-0:25.0 they smash into it one after another, crumple, throw concrete, and drop. The camera looks
  right for it (0:23.6-0:25.6). The old landing at 0:29.8 is gone (it went through the bridge).
- **Faster:** the slow motion eases off sooner (23x at the stop, 13x at 0:10, 9x at 0:25, 5.4x at 0:40) and the motion blur
  is longer (a 0.85-frame shutter, was 0.5).
- **Glass:** each window breaks into a cluster of 6-26 see-through jagged pieces (some long slivers, some big plates) that
  leave together, green at the broken edges, sky reflected in them, a sun glint only on the big ones. No more white specks.
- **Wind:** the roar is twice as loud, buffets, and has a howl (whistles that bend with the gusts) that climbs with the speed:
  ~9 dB more in the wind's range.

# Rework, Dec 9: beat list (written before building)

Owner's notes on the Dec 8 render: no normal street before the stop; one steady slow motion is repetitive; from 0:06 to 0:40
it is one picture (the road doesn't look like it moves, nothing fixed comes at you, one look for 1.4 miles, flat poses);
limbs sunk in the road; the train beat means nothing; "the tower is giving way" is stupid language with no proof; the crowd
clips through the tower at the end. Kept: the question, the avenue and the tower as the finish line, you (red) with the
camera behind your shoulder, EARTH STOPPED FOR n s, TOWER: n FT AWAY, physics.mjs's numbers, ~45 s, the loop in white.

The clock: 1.2 s at normal speed, then the stop, then slow motion that eases off all the way (smoothed; it adds up to 5.00 s):
26x at the stop, 12x from 0:11, 8x from 0:21, 5.5x from 0:33. The ground passes 0.3 m a frame at 0:09, 0.6 at 0:13, 0.9 at
0:25, 1.35 at 0:40. Everyone is off their feet by 0:09.

Four stretches of avenue (each its own picture): A market street (low painted shophouses, awnings, stalls, palms), B the
metro station (the elevated line on the right ends at a terminus wall; grey offices; the station's stair tower), C the glass
towers (tall glass on both sides, a road bridge across the avenue with a pier in the middle), D the plaza (open granite, palm
rows, the tower). The ground: grey paving with joints, yellow strips, manhole covers, drain grates, zebra crossings and kerbs
(marks that flash past), smoke trailing off everyone who slides, sparks off everything metal.

| time | on screen | new / what fixed thing hits what | tower |
|---|---|---|---|
| 0:00 | Normal speed: you walk east down the market street in the crowd, a red bus passes, the yellow-and-red metro train runs overhead right. Title; counter EARTH STOPS IN 1.20 s racing down. Street noise. | | 7,388 ft |
| 0:01.2 | THE STOP, one hard frame: a bang, the camera jolts, the road under everyone becomes a streak, the scream; the counter flips to EARTH STOPPED FOR 0.00 s, SLOW MOTION tag. | the stop | |
| 0:01.3-0:02 | Every window on both sides bursts at once (glitter fills the air), every lamp post folds flat, the palms are stripped and bent, awnings and signs tear off. | everything at once | |
| 0:03-0:09 | Everyone pitches forward at once (on faces, backs, sides), the camera drops with you; tyres burst into sparks. | people go down | |
| 0:04.5 | Far left: the oncoming cars hit a kerb island one after another and flip end over end. | island flips cars (50 m) | |
| 0:05 | Popup THE GROUND STOPPED; 0:06.4 caption "You didn't. You are still going 1,040 mph." | | |
| 0:07 | The rental scooters on the right hit a bike rack and cartwheel. | rack takes scooters (25 m) | |
| 0:09.5 | The market stalls sliding on your left smash into a row of concrete planters: crates, fruit and canopies burst. Popup EVERY WINDOW BURSTS (the glass storm hangs everywhere). | planters take stalls (18 m) | 6,900 ft |
| 0:11-0:13.6 | Caption "The air keeps going too. It hits every building at 1,040 mph." Into the station: grey offices, the platforms overhead right. | stretch B | |
| 0:12.5 | Camera looks right: the station's concrete stair tower takes the front off the red bus; it spins away, falls back past you in sparks. | stair tower takes the bus (35 m) | 6,550 ft |
| 0:14-0:17 | Caption "Anything bolted to the ground is now coming at you at 1,000 mph." Pillars and folded posts stream past. | | |
| 0:18.5 | Camera looks right: the line ends at a terminus wall; the yellow train bursts through it and flies on over the right lanes AHEAD of you, cars tumbling, chunks of concrete with it. | wall vs train | 5,850 ft |
| 0:21-0:24 | Caption "The road only slows you by 13 mph every second." The train glides down ahead; the glass towers start. | stretch C | |
| 0:26.5 | A road bridge across the avenue: its middle pier splits the crowd into two streams inches from you; dark under the deck. | the pier (1 m) | 4,500 ft |
| 0:24.7 | (fix pass) The flying train cars smash into the road bridge one after another and drop (was: landing at 0:29.8). | bridge vs train | |
| 0:32 | Left: the next oncoming lane's cars flip over their island. | | 3,350 ft |
| 0:34 | Caption "You reach that tower in 2 seconds." (the counter reads 3.00 s) | | 2,900 ft |
| 0:37-0:40 | The plaza: the oncoming cars still ahead hit the bollards at its edge and cartwheel; palm rows, fountain basin, flagpoles stream past. The red tower fills the top of the frame. | bollards take cars | 1,600 ft |
| 0:42.5-0:44.6 | The cars and the blue coach ahead reach the tower first: they burst against its base, a lobby column breaks, the floor above sags, wreckage and dust blow back at you; the crowd ahead goes into the dust. 0:42.6 caption "You hit it at 975 mph." | the tower takes everything | 500 ft |
| 0:44-0:45 | The dust and wreck fill the frame; 0:45.0 the counter reads 5.00 s: white (0.45 s), loop to frame 0. | | 0 |

Words (at most 3 popups, 6 captions): popups THE GROUND STOPPED, EVERY WINDOW BURSTS; captions as above. Cut: the plane (its
caption was banned and it means nothing without one), the tower's lean and its caption, the statue and the avenue's bollard
line in the right lanes (the cars there must reach the tower), "THE TRAIN FLIES OFF", "THE AIR KEEPS GOING".
Physics vetoes / notes: the glass bursts in the first 0.03 s (0:01.3-0:02), so EVERY WINDOW BURSTS goes up at 0:09.5 over the
storm of glass still in the air, not at the moment itself (the title is up then). The train can't drop behind you (its
wheels skid on steel), so it flies on ahead. The red bus loses its front and most of its lead, so it falls back past you; the
bus that reaches the tower with the cars is a second one (a blue coach) further ahead. Dust from the hits at the tower sits in
the stopped air there, so from you it comes at you with the tower. The tower doesn't lean in 5 s on screen (cut).

## As built (Dec 9 rework)

- The hits that read best: the stalls on the planters (0:09.5-0:10.4), the stair tower and the bus (0:12.5; the bus's crushed
  front is on its far side, so what shows is the tower beside it and the bus falling back), the train past the end of the line
  (0:19) and coming down ahead (0:29.8-0:30.4), the bridge pier rushing between the streams (0:26.5), the bollard flips (0:35-0:38),
  the tower (0:42-0:45). The kerb-island flips (0:04-0:05) and the scooters (0:07) are small, at the edge of the crowd.
- The cars in the lane-1 island cascade are thrown higher (10-13 m/s) so they show over the crowd and the market.
- People are lifted clear of the road after posing (every joint checked with the size of what hangs off it); smoke puffs within
  4.5 m of the lens are left out (they read as blurry bubbles).
- The glass-tower stretch's paving is dark granite; the tower is a red steel lattice (diagrid) over dark glass, haze on it cut
  to a quarter so it stays a strong red shape against the sky.

# What if Earth stopped spinning for 5 seconds? Beat list (written before building, Dec 8)

ONE unbroken shot, 9x slow motion (5.00 story seconds = 45 video seconds), SLOW MOTION tag. The camera travels with you, low
behind your left shoulder, looking east down a palm avenue in a made-up equator city (mid-rise blocks of 5-14 floors), the Sun
low behind the camera (west, 4 pm). Down the middle: a promenade with palms and lamp posts on its centre line; you and the crowd
slide in two streams either side of that line. Right of it: three eastbound lanes under an elevated metro (train on it); left:
three westbound lanes. At the end of the avenue, 1.40 miles away: one glass tower, 300 m tall, the ruler and the finish line.
Counter: EARTH STOPPED FOR 0.00 s, running evenly to 5.00 s. Line under it (from 0:05): TOWER: 7,388 FT AWAY falling to 0.

The numbers are `physics.mjs`'s. What changed from the brief and why is at the bottom.

| time | on screen | new | the tower |
|---|---|---|---|
| 0:00 | Frame 0: the packed promenade at the instant the ground stops. People mid-step round you, cars and the red bus ahead-right, the metro train overhead-right, shiny glass and stone blocks, the tower small at the end. The road is already a blur under everyone. Title + counter 0.00. A scream. | everything at once | 7,388 ft |
| 0:00.1-0:01 | Every window on both sides bursts at the same instant (glass glitter blows off every face); every lamp post folds flat away from you; the palms are stripped (fronds fly); awnings, signs, umbrellas tear off. | the wind hits | |
| 0:01-0:03 | Everyone pitches: the road yanks their feet back. You fall forward onto your front (camera drops with you). Tyres burst: sparks pour from every car, the bus, the train's wheels. The crowd hits the road and slides. | people go down | |
| 0:03-0:05 | Low and fast: folded posts and stripped palms stream through the gap between the two streams of sliding people. Cladding panels peel off the near blocks and tumble at you. The fronds and paper hang in the air around you. A car in the left lanes hits a traffic island and flips over in slow motion. | the slide | 6,700 ft |
| 0:05 | Popup THE GROUND STOPPED. 0:06.4 caption "You didn't. You are still doing 1,040 mph." | | |
| 0:07 | The metro station's stair tower clips the bus beside you: its front corner caves in, every window bursts, sparks; it starts to spin. | the bus spins | 6,200 ft |
| 0:09.6 | Popup THE AIR KEEPS GOING. 0:10.9 caption "You feel no wind. The buildings feel 1,040 mph." Paper and furniture pour out of every floor; the first block ahead starts to lean away. | interiors, a block leans | 5,700 ft |
| 0:12 | The market stalls sliding on your left hit a row of planters: fruit, crates and striped canopies burst over the crowd. | the market | |
| 0:14 | The metro track curves away; the train can't: popup THE TRAIN FLIES OFF, its cars leave the curve one by one and fly on above the right lanes, sparks trailing. 0:15.6 caption "Its track turned. At 1,030 mph, the train couldn't." | the train flies | 5,000 ft |
| 0:17.5 | The rental scooters and bikes sliding on the right hit a bike rack and cartwheel over the lanes. | scooters | |
| 0:19 | 0:19.2 caption "Sliding slows you by only 13 mph a second." A block on the left gives way as you pass: its upper floors lean out and away. | a block falls | 4,300 ft |
| 0:22 | An airliner crosses ahead, low, gear down, flying calmly while the city streams under it. 0:23.4 caption "Planes in the air feel nothing. Their air never stopped." | the plane | 3,800 ft |
| 0:26 | The train comes down on the right lanes ahead and skids on, a fountain of sparks; its last car flips. | train lands | 3,300 ft |
| 0:28 | The tower: stripped to its floors, it starts to lean away; its crown crumbles. Five people slide near you, each in a different pose that changes every ~3 s. 0:29 caption "That tower is hit by 27 psi. So will you be, at 980 mph." (wording tuned in timeline.js) | the tower bends | 2,900 ft |
| 0:31-0:35 | Blocks ahead give way one after another; the hanging glass and fronds drift ahead of you (you slow, the air doesn't). | | 2,300 ft |
| 0:36 | The avenue ends at a line of steel bollards: every car hits them at once and cartwheels onto the plaza. The spinning bus slams into the granite statue's plinth and flips over it. Popup THE STREET ENDS. | everything stops but you | 1,400 ft |
| 0:39 | The plaza: the crowd slides on toward the tower's base, which now fills half the frame; its floors and columns are bare. Caption "You hit it at 980 mph. Nobody could live through this." | | 700 ft |
| 0:42-0:45 | The tower's open, glassless lobby fills the frame: columns, dark floors, the wreckage piled against it. Counter reaches 5.00 at 0:45.0. White. | the hit | 0 ft |
| 0:45.0-0:45.45 | Full white (loop point inside it), then frame 0. | loop | |

Checks against CLAUDE.md: frame 0 = you in a packed crowd with the danger (the tower) on the axis and the road already a blur;
by 0:07 a different picture (everyone down, glass gone, posts folded, the camera low, the bus hit); one spot (with you) and one
danger getting closer, its distance in the line under the counter; something breaks near the camera every ~2-3 s; the tower is
in frame from frame 0 with the floors of the side blocks, the bus and the train as rulers; the last picture is the tower filling
the frame, then white; one popup or caption at a time, captions within 1 s of each popup; nobody is shown hurt.

## What changed from the brief (the physics, `node physics.mjs`)

- **1,040 mph, not 1,037.** Earth turns once every 23 h 56 min (against the stars); 1,037 is the 24 h figure.
- **The tower is 1.40 miles away (7,388 ft), not 1.44.** You lose ~13 mph a second sliding, so you cover less than 1,040 mph x 5 s.
  You are still doing 975 mph when you reach it.
- **The wind hits everything at the same instant, not as you come to it.** The whole atmosphere keeps moving, so every window
  bursts in the first hundredth of a second (at 0:00, not in a wave at 0:10), and every lamp post folds flat at once (the wind on
  it is ~23x what it can take). So the posts and trees can't whip through the crowd standing: they stream past folded and
  stripped. The traffic-light gantry folds too: the bus is clipped by the metro station's concrete stair tower instead.
- **A wall feels ~27 psi, not 19** (19 psi is 1/2 rho v^2; at Mach 1.33 the air piles up behind a shock in front of every wall).
- **The buildings don't stay standing:** stripped of glass, they still take a sideways push of ~0.6 g, 3-6x what their frames can
  take, so blocks start to lean away (downwind) within seconds, and the tower too (it's the strongest: it only starts to lean).
- **The glass lobby wall can't be glass at 0:44:** it burst at 0:00 with everything else. The end is the open lobby.
- **The train doesn't drop behind you:** its wheels skid on steel (it loses only ~3 mph a second, less than you) and in the air it
  loses nothing, so it stays ahead. The train beat became: it slides along its elevated track beside you, and where the track
  curves away it flies on straight and comes down ahead.
- **The canal is dropped:** its water leaves the canal the instant the ground stops, so it always stays as far ahead of you as the
  canal was; it can't hang beside you when you reach the canal at 0:19.
- **You feel no wind at first, but by 5 s the air is 66 mph faster than you** (you slow down, it doesn't): the hanging glass, fronds
  and paper drift slowly ahead of you through the video.
- **Torn-off light things (glass, paper, fronds) hang around you; heavy things (panels) keep coming at you, slowing.**
- Nobody would live through this (the sliding alone turns 2.7 kW per kg of you into heat).

## As built (Dec 8)

- The camera looks right twice, briefly: at the bus as the station's stair tower clips it (0:06.6-0:08.6), and at the train as it
  bursts through the curve's parapet (0:14-0:17, chunks of concrete fly on with the cars).
- The oncoming (left) lanes each have a concrete traffic island: every car in the lane meets it in turn, the farthest first, and
  flips over it, so there is a cascade of flips in the left lanes at 0:00-0:05, 0:15-0:21 and 0:22-0:29 (the cars in view flip
  ~50, 75 and 85 m ahead at 0:04, 0:20.5 and 0:27.5). That fills the middle, where the first cut had nothing breaking near you.
- The train comes down at 0:26-0:27 mostly behind the bus (both are in the right-hand roadway, in line from the camera): what
  shows is the flight (0:14-0:25) and the chunks raining down with it.
- The airliner crosses 300 m ahead and 50 m up, just over the roofs: the front-row blocks are capped at 11 floors (42 m) so it
  reads against the sky below the captions. It is on screen ~0:18-0:41.
- The tower: a set-back crown, no spire; stripped to dark floors and slab edges with a few blue panels still hanging; it leans
  ~6 degrees away and a little left from 0:26. Its lobby columns stand either side of your line, so the last frames are its dark,
  open lobby.
