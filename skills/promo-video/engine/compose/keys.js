// Easing and keyframe sampling, shared by the capture (node) and the compositor (browser).
export const EASE = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
};

// The value of every numeric key at time t (seconds) from keyframes [{t, <name>: value, ..., ease}]: each key is
// interpolated between the frames that set it, with the easing of the frame it moves towards (default inOut).
export function sample(keys, t) {
  const out = {};
  const names = new Set(keys.flatMap((f) => Object.keys(f)).filter((k) => k !== 't' && k !== 'ease'));
  for (const k of names) {
    const ks = keys.filter((f) => typeof f[k] === 'number');
    if (!ks.length) continue;
    if (t <= ks[0].t) { out[k] = ks[0][k]; continue; }
    if (t >= ks[ks.length - 1].t) { out[k] = ks[ks.length - 1][k]; continue; }
    const i = ks.findIndex((f) => f.t > t);
    const a = ks[i - 1], b = ks[i];
    const e = EASE[b.ease || 'inOut']((t - a.t) / (b.t - a.t));
    out[k] = a[k] + (b[k] - a[k]) * e;
  }
  return out;
}
