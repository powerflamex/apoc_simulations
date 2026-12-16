# What if Earth split in half? Beat list (Dec 5; fix pass Dec 6)

ONE viewpoint: you and a crowd on a terrace at the top of a wide flight of steps, looking down your avenue (pools down its
middle, a lane of road each side, shops, a glass tower on the left, a stone block on the right). The cut runs straight across
the avenue 40 m ahead of you. The avenue carries on on the other half, where a red-and-white tower stands astride it.
The video is about ONE thing you can follow: the other half leaves, stops, and comes back.
Counter: THE HALVES SLAM SHUT IN 10:00 racing to 00:00.000 at the white. Under it: OTHER HALF: n MILES AWAY (it climbs to 246
at 05:00, holds, and falls to 0 FEET). Tag over it once the title is gone: TIME-LAPSE, then SLOW MOTION.

## Fix pass, Dec 6 (the owner's notes)

- The other half is never hidden: the steam towers are gone (a low bank of mist drifts down in the gap, below your edge), the
  smoke over the landings and the pool's mist stay low, the white falls of fog down the far wall are gone.
- One landmark: a red-and-white lattice tower astride the far avenue, 5.5 m behind the far half's final edge. From 300 m out it
  is drawn wider and from 800 m taller than true, so it is still a striped spike at 246 miles; inside 300 m it is true size.
  What else stands on the far half (the city) is drawn taller than true past 2 km. Honest note in CAPTIONS.md.
- One look for the cut face, the whole video (`far.js`): a thin dark band under the far street with cellars (some lit), pipes
  pouring water and a metro tunnel with a lit train, and under it rock that goes dark red to orange-yellow the deeper you look.
  No stripes, no cracked-plate pattern. The picture keeps its size on screen: the band and the things in it are drawn bigger the
  further off the half is. Paler and bluer far away. (This replaces the true-depth colouring: honest note below.)
- The number that turns: OTHER HALF: n MILES AWAY. Popup IT STOPS while it reads 246 (0:19.6-0:21.0; the clock passes 05:00 at
  0:20.3), then "At 246 miles, gravity stops the two halves. Now they fall back together."
- The clock is laid out so the gap shrinks 1.6x every two seconds from 0:21 to 0:39 (the tower looks about a third bigger every
  two seconds), then slow motion.
- The slam: from 0:43.2 the phone comes down to eye level behind you; the far avenue comes in level and straight ahead (its
  lanes, a taxi, people on its edge waving), the band of cut rock between the edges shrinks to nothing, then the white. The far
  avenue has a level stretch behind its final edge so the two streets meet level. The counter shows thousandths at the end.
- You are not alone: five people stay on your right to the end (one films, a child points at the tower, one walks to the edge
  in a daze and is dragged back, one drops to the ground).

## Second pass, Dec 6 (the owner: the wording at the turn, and the wall looked the same at every distance)

- Popup THE HALVES STOP; caption "At 246 miles, gravity stops the two halves. Now they fall back together."; popup THE OTHER HALF RETURNS.
- The cut face zooms: the band of cellars, pipes and the metro is drawn sqrt(gap / 150 m) times its true 14 m (1x near, ~50x at
  246 miles), so on screen it shrinks to a thin line as the half flies off and grows back as it returns. The rock under it is
  coloured by its true depth (dark rock with red cracks for the first ~100 m, red, orange from a few km, deep orange tens of km
  down), and its cracks and veins come in fixed real sizes (8 m, 80 m, 800 m, 8 km apart) that fade once thinner than a pixel.

## The numbers (physics.mjs; top of src/timeline.js)

The cut is a flat plane through the Earth's centre. The halves pull on each other with exactly the force the pressure across
the cut was holding up: 1.4e25 N with the real Earth's heavy core (each half brakes at 4.73 m/s², 0.48 g; a uniform ball
would give 3.68).

| | uniform ball | real Earth (used) |
|---|---|---|
| a 10-minute round trip: they part at | ~2 km/s | 2.68 km/s (6,000 mph) |
| furthest apart (at 5:00) | ~330 km | 396 km (246 miles) |
| they meet again at | ~5,000 mph | 2.68 km/s = 6,000 mph |

Gap by time: 20 m at 0.007 s, 1 mile at 0.6 s, 19 miles at 12 s, 150 miles at 1:52, 246 miles at 5:00 (it reads 246 from 4:50
before to 4:50 after), 30 miles with 19 s to go, 2.2 miles with 1.35 s to go.

## Physics vetoes and notes

1. **Nothing rolls into the gap by gravity. The wind takes it.** Your half is braking at 0.48 g, which on its own would make
   the street feel like a 26° hill with the gap at the TOP. The gap is empty space and your air expands into it: 634 mph at the
   edge within a second, thinner than on Everest's summit. **Shown far weaker than real**: nobody would be standing there.
2. **The cut face is the school-book picture, not the true one.** Really the top of the wall is cold rock and it only glows
   from ~30 km down, so on frame 0 (when you can see 4 m down it) there would be no glow at all. The video shows the same
   picture at every distance: a thin band of cellars, pipes and a metro tunnel, glowing rock under it.
3. **Molten rock on your street: marginal, kept.** From 60 km down it must leave at ~1,100 m/s (Io's volcanoes reach ~1,000)
   and takes ~110 s: the first piece is seen at 1:47 on the clock (0:09.6).
4. **The edge walks to you: true, and slower here than real.** Rock can hold a free face ~6 km tall; this one is 6,371 km.
5. **The cut does not open to the core.** Below ~1,500 km the walls swell into the gap as fast as the halves part. Not seen.
6. **The end.** The crumbled edges leave a 78 m notch at the surface when the deep faces meet; the two streets carry on at the
   same 2.68 km/s for 0.03 s more until their ends touch. The counter's zero is that touch.
7. People, cars and fire move at the video's own pace in the time-lapse; in the last seconds they are slowed to 0.3x while the
   far half is slowed far more.

## Viewer order

| time | clock / OTHER HALF | the other half | your side |
|---|---|---|---|
| **0:00** | 09:59.99 | 66 feet off: a blade of light in the slit; beyond it the far street, its two nearest buildings cut open, the red-and-white tower astride it | title; a scream; you step back; people on the avenue start running up it |
| 0:01 | | a city on a cliff; under its street the dark band (cellars, the metro train, pipes pouring) and glowing rock | the pool the cut went through empties into the gap |
| 0:02 | 1 mile | the tower among its skyline | the wind starts: papers, the trees bend |
| 0:03-0:05 | 19 miles | the tower a spike on the far edge | umbrellas torn away; the cars dragged over the edge one by one |
| 0:05 | | | title out; popup THE AIR POURS IN |
| **0:06.2** | | | the road, a pool, the kiosk and the column tip in; caption (600 mph) |
| 0:08.6 | | | the stone block on the right goes over |
| 0:09.4 | 150 miles | fire fountains come up behind your edge | popup THE GAP SPITS FIRE; a piece lands at the black car's nose (0:10.8); caption (40 miles down) |
| 0:12.3 / 0:13.4 | | | the next pool pours over the edge; a piece lands in it |
| 0:14.6-0:17 | 219 miles | | popup THE EDGE WALKS TO YOU; the glass tower leans and goes; caption (4,000 miles tall) |
| 0:18.3 | | | the crowd on the steps scatters; the foot of the steps goes |
| **0:19.6-0:21** | 246 miles, 05:00 at 0:20.3 | the tower at its smallest: a striped spike on the far edge | popup THE HALVES STOP |
| 0:21.2 | falling | bigger every two seconds from here | caption "At 246 miles, gravity stops the two halves. Now they fall back together." |
| 0:20.8-0:24.6 | 120 miles | | the shops go; pieces land on the steps; the lower steps go |
| 0:26.4 | 75 miles | | the terrace crowd runs past the camera; five stay with you; the upper steps go (0:26.9) |
| 0:27.5 | 47 miles | | caption "Nothing is left to run on. The edge is 6 m from you."; the child points at the tower (0:28.5) |
| 0:31.6 / 0:32.6 | 18 miles | a skyline round the tower | a piece lands beside you; the terrace's front goes; caption "Half the planet is falling back at you..." |
| 0:33.3-0:37.7 | 7 miles | | one of the five walks to the edge; a piece lands (0:35.7) and one drops to the ground; the walker is dragged back |
| 0:36 | 7.2 miles | | popup THE OTHER HALF RETURNS; caption "That tower stood at the end of your street 10 minutes ago." |
| 0:38.9 | 3.5 miles | | the slab at your feet goes |
| **0:39-0:46.4** | 2.2 miles -> 0 feet | SLOW MOTION: the far cliff and city fill the sky, the tower climbs out of the top of the frame | caption "The halves slam shut at 6,000 mph. On you." |
| 0:43.2-0:45.4 | 0.2 miles | | the phone comes down to eye level behind you |
| 0:46.4 | 00:00.000, 0 feet | its avenue comes in level under the tower's legs, people on its edge waving; the band of rock between the edges closes; its kerb reaches yours | white; the loop cuts inside it to frame 0 |
