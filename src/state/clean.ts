/**
 * Small helpers for repairing data that may come from anywhere: an old save,
 * an imported backup or a link. Nothing here throws; every helper returns a
 * value of the right type and a bounded size.
 */
export const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A finite number of at least `min` (and at most `max`), or the fallback. */
export function num(x: unknown, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : fallback;
}
/** A whole number in range, or the fallback. */
export function int(x: unknown, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  return Number.isInteger(x) ? num(x, fallback, min, max) : fallback;
}
/** Text of at most `max` characters; anything that is not text becomes the fallback. */
export function str(x: unknown, max: number, fallback = ''): string {
  return typeof x === 'string' ? (x.length > max ? x.slice(0, max) : x) : fallback;
}
/** A list of short strings. */
export function strings(x: unknown, maxItems: number, maxLen = 120): string[] {
  return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string' && v.length > 0 && v.length <= maxLen).slice(-maxItems) : [];
}
/** A record with safe keys, each value repaired by `fix` (null drops it). */
export function record<T>(x: unknown, maxItems: number, fix: (v: unknown, k: string) => T | null, maxKey = 80): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isObj(x)) return out;
  for (const [k, v] of Object.entries(x).slice(-maxItems)) {
    if (!k || k.length > maxKey || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const t = fix(v, k);
    if (t !== null) out[k] = t;
  }
  return out;
}
