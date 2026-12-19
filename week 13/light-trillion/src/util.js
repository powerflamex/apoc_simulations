// Math + deterministic randomness helpers.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const easeIn = (t) => t * t * t;
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const DEG = Math.PI / 180;

// mulberry32 seeded PRNG
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Piecewise interpolation through [t, value] keys with smoothstep easing per segment.
// log=true interpolates in log space (for distances spanning orders of magnitude).
export function keys(list, t, log = false) {
  if (t <= list[0][0]) return list[0][1];
  for (let i = 0; i < list.length - 1; i++) {
    const [t0, v0] = list[i];
    const [t1, v1] = list[i + 1];
    if (t <= t1) {
      const k = smooth(t0, t1, t);
      return log ? Math.exp(lerp(Math.log(v0), Math.log(v1), k)) : lerp(v0, v1, k);
    }
  }
  return list[list.length - 1][1];
}

// Cheap smooth 1D noise (sum of incommensurate sines), deterministic.
export function wobble(t, seed = 0) {
  return (
    Math.sin(t * 1.31 + seed * 12.9) * 0.5 +
    Math.sin(t * 2.71 + seed * 3.7) * 0.3 +
    Math.sin(t * 5.13 + seed * 7.1) * 0.2
  );
}

// Monotone cubic through keys (Fritsch-Butland tangents): ts ascending, ys the values. Unlike smoothstep per segment, the
// speed carries on through each key (no stop-and-go at every key); it never overshoots between keys and holds still where
// neighbouring keys are equal. The ends ease in and out.
export function mono(ts, ys, t) {
  const n = ts.length;
  if (t <= ts[0]) return ys[0];
  if (t >= ts[n - 1]) return ys[n - 1];
  let i = 0;
  while (i < n - 2 && t > ts[i + 1]) i++;
  const d = (k) => (ys[k + 1] - ys[k]) / (ts[k + 1] - ts[k]);
  const tan = (k) => {
    if (k <= 0 || k >= n - 1) return 0;
    const a = d(k - 1), b = d(k);
    if (a * b <= 0) return 0;
    const h0 = ts[k] - ts[k - 1], h1 = ts[k + 1] - ts[k];
    const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
    return (w1 + w2) / (w1 / a + w2 / b);
  };
  const h = ts[i + 1] - ts[i];
  const m0 = tan(i), m1 = tan(i + 1);
  const s = (t - ts[i]) / h, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * ys[i] + (s3 - 2 * s2 + s) * h * m0 + (-2 * s3 + 3 * s2) * ys[i + 1] + (s3 - s2) * h * m1;
}
// mono() over keys [[t, a, b, ...], ...]: returns [a, b, ...] at t
export function monoRows(K, t) {
  const ts = K.map((r) => r[0]);
  return K[0].slice(1).map((_, j) => mono(ts, K.map((r) => r[j + 1]), t));
}
