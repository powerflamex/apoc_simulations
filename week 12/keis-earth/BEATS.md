# What if the Keis from Jupiter 2011 came to Earth? (keis-earth, Dec 11)

A meme sequel to `jupiter-2011`: CaseOh's escape pod comes home to a packed city plaza at night, and he didn't come back
alone. You stand on the top step of a fountain at the near end of the plaza (one spot for the whole video; the phone
zooms). The pod lands ~45 m ahead in the plaza's middle fountain; the Keis spread from it and come nearer the whole
time; the finish line is you.

Places (y up, -z ahead, you at z = 0, eye 2.62 m on the top step): middle fountain (0, -42), r 5 m; the pod rests in its
far half; food stalls far left (x -17..-6, z -48..-57); a news kiosk left (-9, -30) where CaseOh hides; the bus street
along the right (x 18..27) with the bus stop at z -34; the far side at z -85: low lit shops, and the tall tower (x 8..30)
with the big screen (the ruler).

**Dec 12 fix pass (new opening).** The first cut kept 42.8% past the first seconds: frame 0 was a far-off falling pod and the
first Kei came at 0:09. Now the video starts with the pod already crashed. The scene runs on a story clock 9 s ahead of the
video (`OFF` in timeline.js: frame 0 = story 9.0); the first cut's later beats got extra seconds (`LS()`: the faces at the lens
+2.0 s, the gun +3.5 s, the wall of faces +1.4 s). The fall and the crash are still in the code but never shown.

| video s | on screen | new | sound |
|---|---|---|---|
| 0.0 | tele on the crashed pod: a big Kei face halfway out of the hatch (~410 px wide), CaseOh half out beside it twisted round to stare at it, a dozen Keis rising behind the pod, the crowd filming in front | title, KEIS REACH YOU IN 0:45, PEOPLE 1,200, roster (CaseOh LANDED) | a loud scream, clinking |
| 0.5-1.5 | the face rises all the way out; CaseOh flinches back, scrambles off the pod into the basin | the phone pushes in | screams |
| 2.0 | the Keis pour out in a gold fountain; the phone pulls up and wide; CaseOh runs for the kiosk | | the pour swell |
| 3.0 | the cloud over the plaza | | |
| 4.0 | the food stalls: the swarm takes the people there, phones spinning on the ground | PEOPLE 1,160 -> 1,110; caption "Every Kei that touches someone takes them." (4.95) | |
| 6.4 | back to the plaza: one Kei dives at you, hangs a metre and a half from the lens (its face fills the frame at ~7.0), whips past on the left | | whoosh, close clinks |
| 7.9 | the tower's big screen: every square turns into the gold face | | blips |
| 9.9 | the bus comes round the corner; the swarm flows over it; it stops empty, doors open | PEOPLE 1,050 | bus, brakes |
| 13.7 | the wave toward you; people run past you up the steps | PEOPLE drops in steps | screams, feet |
| 17.0 | one Kei glides up to your lens and stares | | close clinks |
| 19.2 | a second face pushes in beside it | | |
| 21.3 | they drift off; CaseOh reaches your step (22.0) | | |
| 23.6 | he turns to you with the blaster | popup I GOT A GUN! | "I got a gun!" |
| 25.35 | he fires: each shot bursts a Kei into coins | | the clip's gunfire + his yell |
| 28.0 | the phone zooms in on the Keis bursting | | |
| 29.1 | one drifts right in front of you, face to the lens; 30.0 he blasts it: its coins fly at the lens | | gunfire back, coins on the lens |
| 31.0 | the coins piled round your feet, then back on him firing | | gunfire (second pass) |
| 34.7 | | popup RELOADING! | "Reloading!", clicks |
| 35.9 | he looks at you, looks at the pod... and runs back across the plaza through the swarm | the phone follows him | feet |
| 41.5 | he dives into his pod and slams the hatch | caption "Only CaseOh got away. Again." | slam |
| 42.45 | the camera pulls back: a wall of bored gold faces right in front of you, pressing in | | clink swell |
| 45.3 | white; it clears to frame 0 (45.65) | KEIS 0:00 | the loop |

Physics note (the first cut's 300 mph caption; the crash is not shown since Dec 12): a Soyuz-sized pod (~3 t, 2.2 m wide) with no parachute falls at its terminal speed,
v = sqrt(2mg / (rho Cd A)) = sqrt(2 x 2950 x 9.81 / (1.225 x 1.0 x 3.7)) = 113 m/s = 253 mph heat shield first; a smaller,
denser 2.5 t pod (1.9 m wide) or one tumbling edge-first falls at ~135 m/s = 300 mph. So "300 mph" is the right size for a
pod whose parachutes failed. 3 s before landing it is ~400 m away (the opening frame).
