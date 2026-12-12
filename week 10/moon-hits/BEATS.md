# What if the Moon crashed into Earth? Beat list (Dec 12)

Third in the series after mars-hits and jupiter-hits. ONE spot for the whole video: the top of an aisle in the upper rows of a packed
harbour-side stadium at night, during a game, filming across the pitch at the far stand. The far stand's roof, its floodlight masts
and the city's towers behind it are the ruler; the Moon comes down onto them and grows the whole video.

**Camera:** your phone at the top of the aisle (row 39, 19 m above the pitch). It starts wide (70 degrees tall) and pitched up 22
degrees so the Moon and its both edges sit under the counter on frame 0; it zooms in slowly (to 53 degrees) and tilts down as the Moon
comes down the sky. Two tilts down to the action: 0:04-0:08 (the sea crossing the pitch) and 0:24-0:26 (the water at the lower rows,
people coming up the aisle past you).

## The numbers (physics.mjs 40; top of src/timeline.js)

The Moon falls from rest straight in toward the Earth's centre (4.8 days from its orbit). The point under it, where it touches first,
is 40 degrees round the Earth from you, straight ahead (2,764 mi).

| counter | its centre from Earth's | nearest surface from you | how wide | how high (centre) | its tide vs normal |
|---|---|---|---|---|---|
| 30:00 | 21,293 km | 9,431 mi | 11.8 deg (23x a normal Moon) | 36 deg | 5,900x |
| 22:06 | 18,365 km (fluid Roche limit: it starts to crack) | 7,650 mi | 14.2 | 33 | 9,200x |
| 10:00 | 13,262 km | 4,717 mi | 21.5 | 24 | 24,000x |
| 2:24 | 9,484 km (its near-side rock lifts off) | 2,750 mi | 32.6 | 9 | 66,000x |
| 0:00 | 8,108 km (contact) | 2,161 mi | 38.9 | -1.8 | 107,000x |

It hits at 9.87 km/s = **22,079 mph**. Energy: 3.5 x 10^30 J = 840 trillion megatons = **~340 billion times** today's ~2,500
megatons of nuclear weapons (estimates of the world total run 2,000-3,500 Mt: 240-420 billion; "300 billion" is in the middle).

## Corrections to the brief (what I changed and why)

1. **30 minutes out its centre is 21,300 km from the Earth's, not 24,000** (24,000 km is ~38 min out). It is 11.8 degrees wide (23x
   normal). It fills a 22-degree-wide frame at ~10 min, so the phone zooms in as it comes.
2. **It cannot sit on the far stand's roof on frame 0 and still be big at contact.** Falling toward a point beyond the horizon, it
   comes DOWN the sky as it grows: 36 degrees up on frame 0, its lower edge behind the far stand's roof from ~0:26, its centre at the
   horizon at contact. So frame 0 has it high over the stand (both edges, under the counter, the floodlight masts and the city's
   towers below it), and it comes down onto the roof and the towers the whole video. Once it is wider than the frame its lower edge
   is behind the roof and the towers stand in front of it.
3. **"4,000 times higher than a normal tide" -> its pull on the sea is 10,000 times a normal tide** at that moment (0:06.8). The sea
   cannot actually rise 10,000x in minutes (a tide takes hours to build); what it does is rush in: here, 40 degrees from the point
   under the Moon, the sea is pulled toward that point and comes in over the land. Drawn as a surge through the open end.
4. **"Pieces bigger than cities hit first" is vetoed.** Below the fluid Roche limit (22 min out) the tide overstrains its rock and it
   cracks, but nothing leaves it until the tide beats its surface gravity at 9,484 km, only 2.4 minutes before contact; that rock
   lands 1-3 seconds ahead of it, 2,760 miles from you. So: cracks at 0:12, it splits at 0:15 (the chasm opens, its two sides shift,
   dust thrown up), rock streams off its lower face from 0:33 (glowing low over the horizon), and no chunk lands near you before
   contact. The 0:18 caption is the ground instead: its pull lifts the ground under you a mile (solid-Earth tide, Love number 0.6,
   at 12 min out), every fault snaps.
5. **No fireballs rain on the stadium before contact** (nothing from it can get here first). The big screen falls in the big quake
   (0:20.5) instead of being hit; the roof comes down in a quake (0:30), not in an impact's shock.
6. **No shadows on frame 0:** with the Sun behind you it is exactly full, and a full Moon shows no shadows. The Sun is 36 degrees
   under the horizon behind you; as the Moon comes down the sky it is lit a little from below, and from ~0:25 long shadows show
   along its top edge (as the brief wanted for 0:27).
7. **"It's falling at 22,000 mph, straight at you" -> "It lands 2,760 miles from you, at 22,000 mph."** It falls straight at the
   Earth's centre, not at you.
8. **After contact a second countdown:** THE BLAST HITS YOU IN 06:18. The splash of rock and vapour runs out from the contact zone at
   roughly the impact speed (rough: ~10 km/s once the contact rim slows, 67 s in, 1,347 km out) and reaches you 377 s after contact.
   Time-lapse; the last 150 m in slow motion.
9. **Honest simplifications (CAPTIONS.md note):** the Earth's own turn (7.5 degrees in the half hour) is ignored; after contact the
   Moon is drawn ploughing on at ~70% of its speed and sinking out of sight in ~3 s of video (really it would flatten and spread);
   the blast wall's height and speed are rough; the cracks' glow deep down is a guess; people and short events run at normal speed
   while the counter races.

## Viewer order (one line per ~3 s)

| time | the Moon (counter) | what is new near you |
|---|---|---|
| **0:00** | 11.8 deg, high over the far stand, both edges, under the counter (30:00, 9,431 mi) | a packed stadium, floodlights, the match on the big screen, the city's lit towers over the roof; a scream; title, counter, the line |
| 0:03 | 12.9 deg | the big screen cuts to the Moon close-up; the first quake: the camera jolts, players go down, the far stand jumps |
| 0:04 | | the camera tilts down to the pitch: the sea pours in from the left, a white wall of spray |
| 0:05.2 | | popup THE SEA IS COMING IN; the front races across the pitch, players run for the far stand's wall and climb over |
| 0:06.8 | 14.5 deg (21:13) | caption: its pull on the sea is now 10,000 times a normal tide; the flood carries the dugouts and the ad boards away, debris afloat |
| 0:09 | | second quake: the floodlight mast behind the far stand's left end buckles and crashes onto its roof (sparks, dust, its lights out) |
| 0:09.9 | | caption: it lands 2,760 miles from you, at 22,000 mph |
| 0:12 | 17 deg (16:00) | a crack runs across its face (on the big screen too) |
| 0:15 | 18.7 deg | it splits: the chasm opens, the two sides no longer line up, dust along it; popup IT'S BREAKING APART; a gasp |
| 0:16.6 | | caption: its pull lifts the ground under you a mile: every fault snaps |
| 0:18 | 20.5 deg (11:07) | the big quake: the far stand's lights go out left to right (sparks), the city goes dark block by block; torches come on |
| 0:20.5 | | the big screen glitches, tears off the roof and falls into the stand (sparks, dust) |
| 0:22-0:26 | 22-26 deg; its lower edge reaches the towers | the sky turns twilight blue; the camera tilts down: the flood at the lower rows, people come up the aisle past you |
| 0:25.8 | 26 deg (06:10) | caption: its light is now 2,500 times a full Moon's: night turns to day |
| 0:27 | 27 deg, its lower edge behind the roof, the towers black against it | long shadows along its top edge |
| 0:30 | 29.5 deg, wider than the frame (04:00) | a quake: the far stand's roof comes down section by section, dust rolling |
| 0:33 | | rock streams off its lower face, glowing low over the horizon; a warm glow under it |
| 0:35-0:36.6 | 35.5 deg (01:16) | the floodlight mast at the near corner bends and falls across the picture, lights blazing, into the flood (a wall of spray) |
| 0:39 | contact (00:00) | a white flash, the white-hot line along the horizon behind the towers, it glows orange from below; popup IT TOUCHED DOWN; "oh my god" |
| 0:39.6 | it sinks behind the horizon | THE BLAST HITS YOU IN 06:06, THE BLAST IS 2,406 MILES AWAY |
| 0:40.8 | | caption: it hits harder than every nuke on Earth, 300 billion times over |
| 0:41-0:44 | | a wall of molten rock and fire rises over the horizon behind the city and towers over it; "nooo" |
| 0:44.5 | | it takes the city's towers (they glow and are gone) |
| 0:45.6 | | it reaches the far stand: the stand is flung at you, the flood flashes to steam |
| 0:46.4 | | it fills the frame: white; the loop cuts inside it to frame 0 |
