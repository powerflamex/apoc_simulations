// You (red hoodie) and your neighbours on the roof terrace, seen from behind. Six jointed figures on the footstep planner
// (figure.js): four at the rail from the start, two more hurry over at V_NEWFOLK. Every move is real steps with a reason;
// every reaction is one pose with its own outline, used once per person and never held over ~3 s. From ~0:35 they back away
// from the rail one by one and run for the stairs (past the camera, out of the frame's bottom corners); you stay till the
// water is round your feet.
import { makeYou } from './you.js';
import { planPath, makePoser } from './figure.js';
import { Y_T, V_NEWFOLK, V_SURGE, T_HIT, V_SPILL, V_LOBBY } from './timeline.js';
import { RAIL_Z, YOU } from './layout.js';
import { smooth } from './util.js';

const N = Math.PI, RZ = RAIL_Z + 0.5;
const X = YOU.x;
// walking in from the stairs on the left: the heading from a to b
const head = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);

export const CAST = [
  { id: 'you', top: 0xd8352a, legs: 0x24365a, skin: 0xc98d68, hair: 0x2a1a10,
    START: { x: X, z: RZ, yaw: N - 0.7 },
    MOVES: [
      { t0: 0.95, t1: 1.45, yaw: N, gait: 'turn' },
      { t0: 6.1, t1: 6.5, yaw: N + 0.3, gait: 'pivot' }, { t0: 7.0, t1: 7.4, yaw: N - 0.25, gait: 'pivot' }, { t0: 8.0, t1: 8.4, yaw: N, gait: 'pivot' },
      { t0: 12.4, t1: 13.0, z: RZ + 0.5, gait: 'back' },
      { t0: 14.2, t1: 14.9, z: RZ, gait: 'walk' },
      { t0: 17.0, t1: 17.5, yaw: N + 0.75, gait: 'turn' }, { t0: 19.4, t1: 19.9, yaw: N, gait: 'turn' },
      { t0: 21.3, t1: 21.8, yaw: N - 0.7, gait: 'turn' }, { t0: 23.6, t1: 24.1, yaw: N, gait: 'turn' },
      { t0: 28.7, t1: 29.1, yaw: N + 0.35, gait: 'pivot' }, { t0: 29.9, t1: 30.3, yaw: N, gait: 'pivot' },
      { t0: 35.0, t1: 35.7, z: RZ + 0.55, gait: 'back' },
      { t0: 39.2, t1: 40.3, x: X + 0.1, z: RZ + 1.6, gait: 'back' },
      { t0: 41.2, t1: 42.2, x: X + 0.05, z: RZ + 2.5, gait: 'back', fast: true },
      { t0: 43.0, t1: 43.5, z: RZ + 2.9, gait: 'back' },
      { t0: 44.35, t1: 45.2, x: X - 0.15, z: RZ + 3.9, gait: 'back', fast: true },
    ],
    SEQ: [[-9, 'pointDown', 0.4], [1.1, 'railLow', 0.4], [2.38, 'pointR', 0.3], [3.3, 'rail', 0.35], [V_LOBBY[4] + 0.04, 'flinch', 0.14], [4.7, 'stand', 0.4], [5.9, 'startle', 0.4], [7.9, 'railOne', 0.45], [9.6, 'phone', 0.45],
      [11.9, 'stand', 0.4], [12.35, 'recoil', 0.22], [13.5, 'stand', 0.45], [14.9, 'rail', 0.4], [15.6, 'visor', 0.45], [17.0, 'shrugUp', 0.4], [18.6, 'stand', 0.4],
      [19.9, 'rail', 0.4], [21.4, 'pointFar', 0.42], [23.6, 'stand', 0.4], [24.1, 'hair', 0.4], [26.2, 'rail', 0.45], [28.7, 'lookBackL', 0.4], [29.9, 'rail', 0.4],
      [30.5, 'mouth', 0.4], [32.8, 'tense', 0.35], [35.0, 'backoff', 0.35], [36.4, 'stand', 0.4], [37.5, 'shield', 0.2], [38.6, 'stand', 0.4], [39.2, 'handsUp', 0.3],
      [40.5, 'brace', 0.3], [41.2, 'stand', 0.3], [42.6, 'lookDown', 0.35], [43.55, 'fend', 0.3], [44.3, 'armsWide', 0.2], [45.1, 'shieldUp', 0.25]],
    HEAD: [[-9, 0.1, 0], [2.2, 0.2, 0.3], [3.4, 0.1, -0.1], [8.6, 0.15, 0.2], [11, 0.0, 0], [16, -0.05, 0.1], [20.2, 0.05, -0.15], [26.5, 0.0, 0.1], [33, -0.08, -0.05], [36.5, -0.1, 0.05], [41.3, -0.15, 0], [45, -0.3, 0]] },
  { id: 'a', top: 0xe0a81f, legs: 0x2b2b33, skin: 0xb9805c, hair: 0x1d1612,
    START: { x: X - 0.93, z: RZ, yaw: N },
    MOVES: [
      { t0: 6.3, t1: 6.7, yaw: N - 0.3, gait: 'pivot' }, { t0: 7.6, t1: 8.0, yaw: N, gait: 'pivot' },
      { t0: 12.5, t1: 13.1, z: RZ + 0.35, gait: 'back' }, { t0: 14.6, t1: 15.2, z: RZ, gait: 'walk' },
      { t0: 17.2, t1: 17.7, yaw: N - 0.75, gait: 'turn' }, { t0: 19.5, t1: 20.0, yaw: N, gait: 'turn' },
      { t0: 28.6, t1: 29.1, yaw: N + 0.8, gait: 'turn' }, { t0: 30.0, t1: 30.5, yaw: N - 0.65, gait: 'turn' }, { t0: 32.3, t1: 32.8, yaw: N, gait: 'turn' },
      { t0: 35.6, t1: 36.3, z: RZ + 0.6, gait: 'back' },
      { t0: 38.4, t1: 39.4, z: RZ + 1.7, gait: 'back' },
      { t0: 40.4, t1: 42.7, x: 3.4, z: 9.6, yaw: N + 2.75, gait: 'run' },
    ],
    SEQ: [[-9, 'shout', 0.4], [1.2, 'rail', 0.4], [2.36, 'grab', 0.22], [3.5, 'rail', 0.35], [V_LOBBY[4] + 0.1, 'hair', 0.25], [5.3, 'stand', 0.4], [6.0, 'mouth', 0.35], [8.0, 'hipsHands', 0.45], [10.3, 'rail', 0.45], [12.38, 'flinch', 0.15], [13.3, 'stand', 0.45],
      [15.2, 'rail', 0.4], [17.2, 'stand', 0.4], [17.9, 'handsUp', 0.35], [19.5, 'stand', 0.4], [20.0, 'railLow', 0.45], [21.9, 'visor', 0.45], [24.0, 'rail', 0.45], [26.3, 'hug', 0.45],
      [28.6, 'wave', 0.4], [30.1, 'pointFar', 0.42], [32.3, 'stand', 0.4], [33.0, 'tense', 0.35], [35.6, 'backoff', 0.35], [37.0, 'stand', 0.4], [38.4, 'recoil', 0.3], [39.6, 'lookBack', 0.35], [40.4, 'run', 0.25]],
    HEAD: [[-9, 0.15, 0], [2.4, 0.25, -0.2], [7, 0, 0.3], [9, 0.1, -0.1], [15.5, 0.0, 0.2], [22, -0.05, 0], [26.5, 0.1, 0.1], [33, -0.05, -0.1]] },
  { id: 'b', top: 0x7a8088, legs: 0x3a3f46, skin: 0xe0ac86, hair: 0xb9b9b9,
    START: { x: X - 1.9, z: RZ, yaw: N },
    MOVES: [
      { t0: V_LOBBY[4] + 0.1, t1: V_LOBBY[4] + 0.7, z: RZ + 0.45, gait: 'back' }, { t0: 5.0, t1: 5.6, z: RZ, gait: 'walk' },
      { t0: 16.6, t1: 17.0, yaw: N + 0.5, gait: 'pivot' }, { t0: 18.6, t1: 19.0, yaw: N, gait: 'pivot' },
      { t0: 23.0, t1: 23.8, z: RZ + 0.5, gait: 'back' }, { t0: 26.0, t1: 26.7, z: RZ, gait: 'walk' },
      { t0: 28.8, t1: 29.2, yaw: N + 0.5, gait: 'pivot' }, { t0: 30.0, t1: 30.4, yaw: N, gait: 'pivot' },
      { t0: 33.6, t1: 34.4, z: RZ + 0.6, gait: 'back' },
      { t0: 36.3, t1: 37.0, yaw: N + 2.5, gait: 'turn' },
      { t0: 37.0, t1: 41.6, x: 2.4, z: 9.6, yaw: N + 2.9, gait: 'walk' },
    ],
    SEQ: [[-9, 'rail', 0.4], [2.5, 'halfTurnR', 0.35], [3.4, 'rail', 0.35], [V_LOBBY[4] + 0.06, 'armsWide', 0.22], [4.6, 'stand', 0.4], [5.6, 'rail', 0.4], [6.2, 'lookBack', 0.4], [7.9, 'stand', 0.4], [8.9, 'pointR', 0.42], [11.2, 'rail', 0.45], [12.4, 'brace', 0.3],
      [13.6, 'hug', 0.45], [16.6, 'pointFar', 0.42], [18.7, 'rail', 0.45], [21.2, 'wipe', 0.4], [23.0, 'backoff', 0.35], [24.4, 'hipsHands', 0.45], [26.7, 'rail', 0.4],
      [28.8, 'halfTurn', 0.4], [30.1, 'hair', 0.4], [32.4, 'rail', 0.4], [33.6, 'recoil', 0.3], [34.8, 'stand', 0.4], [36.3, 'walk', 0.4]],
    HEAD: [[-9, 0.2, 0.1], [2, 0.3, 0], [5.2, 0.1, 0.3], [10, 0.1, -0.2], [14, 0.15, 0], [19, 0.05, 0.1], [27, 0.0, -0.1], [34, 0, 0]] },
  { id: 'c', top: 0x1f9a8f, legs: 0x1b1b1f, skin: 0xf1c8a6, hair: 0xd8c08a,
    START: { x: X + 0.95, z: RZ, yaw: N },
    MOVES: [
      { t0: 2.4, t1: 3.0, z: RZ + 0.45, gait: 'back' }, { t0: 4.3, t1: 4.9, z: RZ, gait: 'walk' },
      { t0: 24.5, t1: 25.1, z: RZ + 0.4, gait: 'back' }, { t0: 27.0, t1: 27.6, z: RZ, gait: 'walk' },
      { t0: 37.0, t1: 37.9, z: RZ + 1.0, gait: 'back' },
      { t0: 39.3, t1: 41.3, x: 8.1, z: 9.6, yaw: N - 2.7, gait: 'run' },
    ],
    SEQ: [[-9, 'phone', 0.4], [0.9, 'railLow', 0.4], [2.36, 'backoff', 0.22], [3.5, 'stand', 0.4], [4.9, 'rail', 0.4], [6.1, 'tense', 0.3], [8.0, 'rail', 0.45], [9.0, 'wave', 0.4], [11.6, 'rail', 0.4], [12.4, 'armsWide', 0.3],
      [13.7, 'stand', 0.4], [14.4, 'mouth', 0.4], [16.2, 'pointR', 0.42], [18.6, 'rail', 0.45], [20.6, 'hipsHands', 0.45], [23.0, 'rail', 0.4], [24.5, 'shield', 0.25], [25.8, 'stand', 0.4],
      [27.6, 'rail', 0.4], [29.6, 'hug', 0.4], [31.8, 'rail', 0.4], [33.4, 'pointDown', 0.4], [35.4, 'stand', 0.4], [37.0, 'recoil', 0.3], [38.4, 'lookBackL', 0.35], [39.3, 'run', 0.25]],
    HEAD: [[-9, 0.1, 0], [3.5, 0.3, 0.2], [7, 0, 0.4], [10, -0.1, 0], [17, 0.2, 0.1], [21, 0, 0.3], [28, 0, 0], [34, 0.05, 0.3]] },
  { id: 'd', top: 0xe9e6df, legs: 0x4a6a9a, skin: 0xf6d5bd, hair: 0x8a3a1c,
    START: { x: -1.8, z: 5.4, yaw: head(-1.8, 5.4, X - 2.75, RZ + 0.05) },
    MOVES: [
      { t0: V_NEWFOLK - 1.8, t1: V_NEWFOLK + 1.0, x: X - 2.75, z: RZ + 0.05, yaw: N, gait: 'walk' },
      { t0: 34.2, t1: 34.9, z: RZ + 0.5, gait: 'back' }, { t0: 36.2, t1: 37.0, z: RZ + 1.3, gait: 'back' },
      { t0: 39.8, t1: 40.4, yaw: N + 2.5, gait: 'turn' },
      { t0: 40.4, t1: 42.5, x: 1.0, z: 9.6, yaw: N + 2.9, gait: 'run' },
    ],
    SEQ: [[-9, 'walk', 0.4], [V_NEWFOLK + 1.0, 'rail', 0.4], [30.4, 'shout', 0.35], [32.2, 'railLow', 0.45], [34.2, 'recoil', 0.3], [35.3, 'hug', 0.45], [36.2, 'backoff', 0.35], [37.6, 'mouth', 0.4], [39.8, 'run', 0.3]],
    HEAD: [[-9, 0, 0], [30, 0.1, -0.2], [33, 0.25, 0], [35, 0, -0.3]] },
  { id: 'e', top: 0x23365e, legs: 0x8a7a55, skin: 0x9a6440, hair: 0x151515,
    START: { x: -2.6, z: 6.3, yaw: head(-2.6, 6.3, X - 1.45, RZ + 1.45) },
    MOVES: [
      { t0: V_NEWFOLK - 1.2, t1: V_NEWFOLK + 1.9, x: X - 1.45, z: RZ + 1.45, yaw: N, gait: 'walk' },
      { t0: 35.8, t1: 36.5, z: RZ + 2.1, gait: 'back' },
      { t0: 38.0, t1: 38.6, yaw: N - 2.4, gait: 'turn' },
      { t0: 38.6, t1: 40.7, x: 7.4, z: 9.7, yaw: N - 2.8, gait: 'run' },
    ],
    SEQ: [[-9, 'walk', 0.4], [V_NEWFOLK + 1.9, 'phone', 0.45], [32.6, 'stand', 0.4], [33.3, 'visor', 0.4], [35.8, 'backoff', 0.3], [37.0, 'tense', 0.3], [38.0, 'run', 0.3]],
    HEAD: [[-9, 0, 0], [31, 0, 0.2], [34, -0.05, 0]] },
];
// (pure data for the soundtrack and checks)
export const PATHS = CAST.map((c) => planPath(c.START, c.MOVES));

export function makePeople(scene) {
  const figs = CAST.map((c, i) => {
    const fig = makeYou(scene, { hoodie: c.top, jeans: c.legs, skin: c.skin, hair: c.hair });
    const pose = makePoser(fig, PATHS[i], c.SEQ, c.HEAD, Y_T, i * 1.37);
    return { fig, pose, c, last: [0, 0] };
  });
  return {
    figs,
    frame(v, s, fx, terrace) {
      const fl = terrace.flood(v);
      const fear = smooth(33, 42, v);
      figs.forEach((f, i) => {
        const st = f.pose(v, 0, fear);
        // feet in the water once it is over the kerb: a little splash where a foot comes down or drags
        if (i === 0 && v > V_SPILL) {
          st.feet.forEach((ft, k) => {
            const wetHere = fl.front - (ft.z - RAIL_Z);
            if (wetHere > 0 && ft.swing >= 0) {
              const u = ft.swing;
              for (let j = 0; j < 3; j++) fx.smoke.puff(ft.x + 0.12 * Math.sin(j * 2.1 + k), Y_T + 0.05 + 0.18 * u * (1 - u) * 4 * (0.4 + 0.3 * j), ft.z + 0.12 * Math.cos(j * 2.1 + k), 0.1 + 0.16 * u, 0.6 * (1 - u), 1, 0, j + k * 3 + Math.floor(v * 3));
            }
          });
        }
      });
      void V_SURGE; void T_HIT;
    },
  };
}
