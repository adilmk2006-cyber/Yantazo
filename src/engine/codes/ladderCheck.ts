/**
 * A second way through the word-ladder graph (W17), used by `verify()`:
 * neighbours by trying every letter in every position against the word
 * test (no pattern buckets), distances by breadth-first layers, and the
 * number of shortest ladders by counting paths layer by layer (no listing).
 */
import { isRung } from './ladder';

const ABC = 'abcdefghijklmnopqrstuvwxyz';

function next(w: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < w.length; i++)
    for (const c of ABC) {
      if (c === w[i]) continue;
      const x = w.slice(0, i) + c + w.slice(i + 1);
      if (isRung(x)) out.push(x);
    }
  return out;
}

/** Distance from `from` to every word within `limit` steps, and the number of shortest paths to each. */
export function layers(from: string, limit: number): { dist: Map<string, number>; paths: Map<string, number> } {
  const dist = new Map<string, number>([[from, 0]]);
  const paths = new Map<string, number>([[from, 1]]);
  let frontier = [from];
  for (let d = 1; d <= limit && frontier.length; d++) {
    const nxt: string[] = [];
    for (const w of frontier)
      for (const x of next(w)) {
        if (!dist.has(x)) {
          dist.set(x, d);
          paths.set(x, 0);
          nxt.push(x);
        }
        if (dist.get(x) === d) paths.set(x, paths.get(x)! + paths.get(w)!);
      }
    frontier = nxt;
  }
  return { dist, paths };
}

/** The shortest distance, the number of shortest ladders, and how many of them pass through `via` after `at` steps. */
export function ladderFacts(from: string, to: string, limit = 12, via?: string, at?: number): { d: number | null; count: number; through: number } {
  const a = layers(from, limit);
  const d = a.dist.get(to);
  if (d === undefined) return { d: null, count: 0, through: 0 };
  let through = 0;
  if (via !== undefined && at !== undefined && a.dist.get(via) === at) {
    const b = layers(to, d);
    if (b.dist.get(via) === d - at) through = a.paths.get(via)! * b.paths.get(via)!;
  }
  return { d, count: a.paths.get(to)!, through };
}
