// Named poses (joint angles, radians) for figure.js, and a run cycle. Signs: see figure.js (hip/shoulder x < 0 forward/up,
// knee > 0 flexes, elbow < 0 flexes, torso x > 0 leans forward, head x > 0 looks down; R = the figure's right, at -x).
export const POSE = {
  stand: { shR: [0.05, 0, -0.12], shL: [0.05, 0, 0.12], elR: -0.2, elL: -0.2, curlR: 0.35, curlL: 0.35 },
  // knocked over: arms flung up and out, one knee up, screaming
  fall: { torso: [-0.25, 0.1, 0.1], head: [-0.25, 0.2, 0], shR: [-0.7, 0, -2.1], shL: [-1.0, 0, 1.9], elR: -0.5, elL: -0.7, curlR: 0.1, curlL: 0.15,
    hipR: [-1.0, 0, -0.25], kneeR: 1.3, hipL: [0.25, 0, 0.2], kneeL: 0.5, ankL: 0.4, mouth: 1, brow: 1 },
  // on your side / back, sprawled, sliding
  sprawl: { torso: [-0.15, 0, 0.1], head: [-0.35, 0.35, 0], shR: [-0.4, 0, -1.7], shL: [-0.3, 0, 1.3], elR: -0.6, elL: -0.3, curlR: 0.5, curlL: 0.2,
    hipR: [-0.6, 0, -0.3], kneeR: 1.0, hipL: [-0.15, 0, 0.35], kneeL: 0.35, mouth: 0.85, brow: 1 },
  // rolling: tucked
  tuck: { torso: [0.45, 0, 0], head: [0.35, 0, 0], shR: [-1.3, 0, -0.35], shL: [-1.2, 0, 0.35], elR: -1.5, elL: -1.6, curlR: 0.8, curlL: 0.8,
    hipR: [-1.6, 0, -0.1], hipL: [-1.75, 0, 0.12], kneeR: 1.9, kneeL: 2.0, ankR: 0.4, ankL: 0.4, mouth: 0.6, brow: 1 },
  // scrambling on hands and knees (the body pitched forward by the placement)
  scramble: { torso: [0.1, 0, 0], head: [-0.7, 0, 0], shR: [-1.3, 0, -0.15], shL: [-1.1, 0, 0.2], elR: -0.25, elL: -0.4, curlR: 0.1, curlL: 0.1,
    hipR: [-1.4, 0, -0.1], hipL: [-1.1, 0, 0.12], kneeR: 1.9, kneeL: 1.6, mouth: 0.7, brow: 1 },
  // streaming like a flag from one hand (the holding arm is set by IK): legs streaming, the free arm thrown about
  flag: { torso: [-0.1, 0, 0], head: [-0.45, 0, 0.1], shR: [-0.3, 0, -1.3], elR: -0.5, curlR: 0.2, shL: [-2.8, 0, 0.2], elL: -0.05,
    hipR: [0.15, 0, -0.12], hipL: [-0.2, 0, 0.15], kneeR: 0.35, kneeL: 0.55, ankR: 0.6, ankL: 0.6, mouth: 0.8, brow: 1 },
  // floating up, held by one ankle: the held leg straight down, the other kicking, arms out for balance, looking down
  balloon: { torso: [0.15, 0, 0], head: [0.55, 0, 0], shR: [-0.5, 0, -1.6], shL: [-0.7, 0, 1.4], elR: -0.7, elL: -0.9, curlR: 0.3, curlL: 0.3,
    hipR: [0.05, 0, -0.05], kneeR: 0.05, hipL: [-0.9, 0, 0.25], kneeL: 1.4, ankR: 0.5, ankL: 0.2, mouth: 0.55, brow: 1 },
  // reaching for a window (the reaching arm is set by IK); legs bicycling
  reach: { torso: [0.1, 0.25, 0], head: [-0.15, 0.35, 0], shR: [-0.4, 0, -1.2], elR: -0.8, curlR: 0.3, shL: [-1.4, 0, 0.6], elL: -0.2, curlL: 0.1,
    hipR: [-0.4, 0, -0.1], kneeR: 0.9, hipL: [0.1, 0, 0.15], kneeL: 0.4, ankR: 0.4, ankL: 0.5, mouth: 0.5, brow: 0.8 },
  // pulled back by the hood: arms flung back, chin up
  hood: { torso: [-0.35, 0, 0], head: [-0.5, 0, 0], shR: [0.6, 0, -0.9], shL: [0.7, 0, 0.9], elR: -0.4, elL: -0.4, curlR: 0.6, curlL: 0.6,
    hipR: [-0.6, 0, -0.1], kneeR: 0.8, hipL: [-0.2, 0, 0.1], kneeL: 0.3, mouth: 0.9, brow: 1 },
  // holding on overhead with both hands (IK), hanging
  hang: { torso: [0.0, 0, 0], head: [-0.4, 0, 0], shR: [-2.9, 0, -0.2], shL: [-2.9, 0, 0.2], elR: -0.3, elL: -0.3, curlR: 0.9, curlL: 0.9,
    hipR: [-0.3, 0, -0.1], kneeR: 0.5, hipL: [-0.6, 0, 0.12], kneeL: 0.9, mouth: 0.4, brow: 0.9 },
  // spread out like a skydiver (face down or up by the placement)
  spread: { torso: [-0.2, 0, 0], head: [-0.55, 0, 0], shR: [-0.25, 0, -1.5], shL: [-0.25, 0, 1.5], elR: -0.7, elL: -0.7, curlR: 0.25, curlL: 0.25,
    hipR: [0.05, 0, -0.35], hipL: [0.05, 0, 0.35], kneeR: 0.7, kneeL: 0.7, ankR: 0.3, ankL: 0.3, mouth: 0.3, brow: 0.6 },
  // a star: everything flung wide
  star: { torso: [-0.15, 0, 0], head: [-0.3, 0, 0], shR: [-0.1, 0, -2.3], shL: [-0.1, 0, 2.3], elR: -0.2, elL: -0.2, curlR: 0.05, curlL: 0.05,
    hipR: [-0.05, 0, -0.55], hipL: [-0.05, 0, 0.55], kneeR: 0.15, kneeL: 0.15, ankR: 0.4, ankL: 0.4, mouth: 0.7, brow: 1 },
  // looking round in wonder, one hand reaching out (space)
  wonder: { torso: [-0.1, 0.2, 0], head: [-0.2, 0.4, 0], shR: [-1.2, 0.3, -0.6], elR: -0.25, curlR: 0.15, shL: [-0.3, 0, 1.0], elL: -0.6, curlL: 0.4,
    hipR: [-0.25, 0, -0.15], kneeR: 0.5, hipL: [0.1, 0, 0.12], kneeL: 0.25, ankR: 0.3, ankL: 0.4, mouth: 0.25, brow: 0.6 },
  // bracing against the push: arms forward, knees up
  brace: { torso: [0.35, 0, 0], head: [-0.2, 0, 0], shR: [-1.5, 0, -0.4], shL: [-1.5, 0, 0.4], elR: -0.6, elL: -0.6, curlR: 0.6, curlL: 0.6,
    hipR: [-1.0, 0, -0.15], hipL: [-0.7, 0, 0.15], kneeR: 1.4, kneeL: 1.1, ankR: 0.3, ankL: 0.3, mouth: 0.5, brow: 1 },
  // the friend: braced, holding on (arms set by IK), leaning back
  brace2: { torso: [-0.3, 0, 0], head: [-0.25, 0, 0], hipR: [-0.55, 0, -0.05], kneeR: 0.55, ankR: -0.25, hipL: [0.35, 0, 0.1], kneeL: 0.15, ankL: 0.2, mouth: 0.8, brow: 1 },
  // on tiptoe, arms up (IK), head back
  tiptoe: { torso: [-0.12, 0, 0], head: [-0.6, 0, 0], hipR: [0.05, 0, -0.04], kneeR: 0.05, ankR: 0.65, hipL: [-0.1, 0, 0.06], kneeL: 0.12, ankL: 0.55, mouth: 0.8, brow: 1 },
  // leaning out of a window over the sill (the pelvis inside), reaching (arms by IK)
  leanOut: { torso: [0.75, 0, 0], head: [-0.75, 0, 0], hipR: [-0.3, 0, -0.04], kneeR: 0.3, hipL: [-0.2, 0, 0.06], kneeL: 0.25, mouth: 0.8, brow: 1 },
  // hands to the face (shock)
  shock: { torso: [0.05, 0, 0], head: [-0.4, 0, 0], shR: [-1.5, 0.3, -0.35], shL: [-1.5, -0.3, 0.35], elR: -2.2, elL: -2.2, curlR: 0.3, curlL: 0.3, mouth: 0.9, brow: 1 },
  // kneeling upright on the cobbles (thighs down, shins along the ground), one arm out for balance
  kneel: { torso: [0.08, 0, 0], head: [-0.15, 0.2, 0], hipR: [-0.05, 0, -0.06], hipL: [0.02, 0, 0.06], kneeR: 1.62, kneeL: 1.66, ankR: 0.75, ankL: 0.75,
    shR: [-0.35, 0, -0.55], elR: -0.7, curlR: 0.4, shL: [-1.6, 0, 0.3], elL: -0.3, curlL: 0.6, mouth: 0.75, brow: 1 },
  // holding on in front of you with both hands (the hands are set by IK), legs dangling
  grab2: { torso: [0.1, 0, 0], head: [-0.3, 0, 0], shR: [-1.35, 0, -0.2], shL: [-1.35, 0, 0.2], elR: -0.6, elL: -0.6, curlR: 0.9, curlL: 0.9,
    hipR: [-0.25, 0, -0.06], kneeR: 0.45, hipL: [-0.45, 0, 0.08], kneeL: 0.7, ankR: 0.4, ankL: 0.4, mouth: 0.5, brow: 0.9 },
  // thrown back against the wall: arms flung flat, head turned
  wall: { torso: [-0.12, 0, 0], head: [0.05, 0.4, 0], shR: [0.05, 0, -1.25], shL: [0.05, 0, 1.25], elR: -0.25, elL: -0.25, curlR: 0.2, curlL: 0.2,
    hipR: [-0.15, 0, -0.12], kneeR: 0.25, hipL: [-0.35, 0, 0.12], kneeL: 0.55, ankR: 0.3, ankL: 0.3, mouth: 0.85, brow: 1 },
  // pointing up
  point: { head: [-0.6, 0, 0], shR: [-2.6, 0, -0.3], elR: -0.05, curlR: 0.8, shL: [0.1, 0, 0.2], elL: -0.3, mouth: 0.6, brow: 0.8 },
};

// a run (or walk) cycle: ph radians (one cycle = two steps), amp 0..1 (1 = running), lean (forward)
export function runPose(ph, amp = 1, lean = 0.2) {
  const P = { torso: [lean * amp, -0.12 * Math.sin(ph) * amp, 0], head: [-lean * 0.6 * amp, 0, 0], hipY: 0.9 - 0.04 * amp };
  for (const [s, off] of [['R', 0], ['L', Math.PI]]) {
    const p = ph + off;
    P['hip' + s] = [(-0.3 - 0.6 * Math.sin(p)) * amp, 0, (s === 'R' ? -1 : 1) * 0.03];
    P['knee' + s] = (0.2 + 1.6 * Math.pow(Math.max(0, Math.cos(p + 0.4)), 2)) * amp + 0.05;
    P['ank' + s] = (0.35 * Math.max(0, -Math.sin(p))) * amp;
    const q = ph + (s === 'R' ? Math.PI : 0);
    P['sh' + s] = [(0.15 - 0.8 * Math.sin(q)) * amp, 0, (s === 'R' ? -1 : 1) * 0.12];
    P['el' + s] = -1.2 * amp - 0.2;
    P['curl' + s] = 0.7;
  }
  return P;
}
