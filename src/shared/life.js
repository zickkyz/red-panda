// LEAD-OWNED. Shared rhythm, so all parts breathe and move together.
export const BREATH_PERIOD = 3.4;
// 0 = empty, 1 = full. Faster in, slower out.
export function breath(t) {
  const p = (t / BREATH_PERIOD) % 1, x = p < 0.42 ? p / 0.42 : 1 - (p - 0.42) / 0.58;
  return x * x * (3 - 2 * x);
}
// Smooth seeded noise in -1..1. Use this instead of Math.random for living variation.
const hash = (n) => { const s = Math.sin(n * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
export function drift(t, seed = 0) {
  const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f);
  return hash(i + seed * 57.3) * (1 - k) + hash(i + 1 + seed * 57.3) * k;
}
