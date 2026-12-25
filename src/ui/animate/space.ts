/** Small 3D helpers for the folding animations: vectors, turns as quaternions, and rigid placements. */
export type V3 = [number, number, number];
export type Quat = [number, number, number, number];
/** Three rows; `turn(m, v)` is the matrix times v. */
export type M3 = [V3, V3, V3];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const turn = (m: M3, v: V3): V3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export const times = (a: M3, b: M3): M3 => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]) as V3) as M3;

/** Right-handed turn by `angle` (radians) about a unit axis. */
export function about([x, y, z]: V3, angle: number): M3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
}

/** A rotation matrix as a unit quaternion (w, x, y, z). */
export function toQuat(m: M3): Quat {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const t = a + e + i;
  const q: Quat = t > 0 ? [t + 1, h - f, c - g, d - b] : a > e && a > i ? [h - f, 1 + a - e - i, b + d, c + g] : e > i ? [c - g, b + d, 1 + e - a - i, f + h] : [d - b, c + g, f + h, 1 + i - a - e];
  return unit(q);
}

export function unit(q: Quat): Quat {
  const n = Math.hypot(...q) || 1;
  return q.map((x) => x / n) as Quat;
}

export function toMatrix(q: Quat): M3 {
  const [w, x, y, z] = unit(q);
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

/** How alike two turns are: 1 = the same, 0 = half a turn apart. */
export const likeness = (a: Quat, b: Quat) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]);

/** The same turn, written so that blending from `from` takes the short way round. */
export const nearest = (q: Quat, from: Quat): Quat => (q[0] * from[0] + q[1] * from[1] + q[2] * from[2] + q[3] * from[3] < 0 ? (q.map((x) => -x) as Quat) : q);
