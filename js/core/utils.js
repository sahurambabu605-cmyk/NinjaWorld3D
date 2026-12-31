export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const angleTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const turnTo = (a, b, step) => a + clamp(angleDiff(a, b), -step, step);
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

/** Deterministic random generator so the world is identical on every load. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, z) => {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
export function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const u = smooth(0, 1, x - xi), v = smooth(0, 1, z - zi);
  return lerp(lerp(hash(xi, zi), hash(xi + 1, zi), u), lerp(hash(xi, zi + 1), hash(xi + 1, zi + 1), u), v);
}
export const fbm = (x, z) => noise(x, z) * 0.57 + noise(x * 2.1, z * 2.1) * 0.29 + noise(x * 4.3, z * 4.3) * 0.14;
