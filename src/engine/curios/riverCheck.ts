/**
 * A second search for river puzzles (W20), used by `verify()`: boats by a
 * plain level-by-level breadth-first search over states held as strings,
 * the torch by repeated relaxation (Bellman–Ford style) until no time
 * improves. Legal crossings come from the shared rules (`nextStates`), the
 * search itself is separate.
 */
import type { RiverSpec } from './river';
import { nextStates } from './river';

export function bestByLevels(spec: RiverSpec): number | null {
  const n = spec.items.length;
  const goal = `${(1 << n) - 1}|1`;
  let level = new Set<string>(['0|0']);
  const seen = new Set(level);
  for (let d = 0; d < 200 && level.size; d++) {
    if (level.has(goal)) return d;
    const next = new Set<string>();
    for (const k of level) {
      const [far, b] = k.split('|').map(Number);
      for (const { to } of nextStates(spec, { far, boatFar: b === 1 })) {
        const kt = `${to.far}|${to.boatFar ? 1 : 0}`;
        if (!seen.has(kt)) {
          seen.add(kt);
          next.add(kt);
        }
      }
    }
    level = next;
  }
  return null;
}

export function bestByRelaxation(spec: RiverSpec): number | null {
  const n = spec.items.length;
  const best = new Map<string, number>([['0|0', 0]]);
  for (let round = 0; round < 400; round++) {
    let changed = false;
    for (const [k, d] of [...best]) {
      const [far, b] = k.split('|').map(Number);
      for (const { c, to } of nextStates(spec, { far, boatFar: b === 1 })) {
        const kt = `${to.far}|${to.boatFar ? 1 : 0}`;
        if (!best.has(kt) || best.get(kt)! > d + c.cost) {
          best.set(kt, d + c.cost);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  return best.get(`${(1 << n) - 1}|1`) ?? null;
}
