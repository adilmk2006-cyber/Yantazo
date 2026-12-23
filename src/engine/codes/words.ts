/**
 * W18 — word squares and wordplay over the shared dictionary.
 *
 *  - A word square of size n has n words of n letters whose rows read the
 *    same as its columns (row i, letter j = row j, letter i). `squares`
 *    builds them by backtracking with a prefix index.
 *  - `completions(rows, missing)` lists every way to fill the missing rows
 *    (and so the same columns) with dictionary words.
 *  - Teasers: words that read the same backwards, words that read as
 *    another word backwards, and a short word hidden inside several longer ones.
 *
 * Membership uses every word a ladder may use (`isRung`: the dictionary
 * without capitalised names). Words the puzzle shows come from
 * `showableWords` (common headwords, nothing sensitive).
 */
import type { Rng } from '../rng';
import { graph, isRung, showableWords } from './ladder';
import { dictionary, displayWords } from '../content/dictionary';

export const wordsOf = (n: number) => graph(n).words;

const prefixes = new Map<number, Map<string, string[]>>();
function byPrefix(n: number): Map<string, string[]> {
  const hit = prefixes.get(n);
  if (hit) return hit;
  const m = new Map<string, string[]>();
  for (const w of wordsOf(n))
    for (let k = 0; k <= n; k++) {
      const p = w.slice(0, k);
      const list = m.get(p);
      if (list) list.push(w);
      else m.set(p, [w]);
    }
  prefixes.set(n, m);
  return m;
}

/** A random word square of size n whose words are all in `pool`, or null. */
export function randomSquare(rng: Rng, n: number, pool: Set<string>, tries = 200): string[] | null {
  const idx = byPrefix(n);
  for (let t = 0; t < tries; t++) {
    const rows: string[] = [];
    let steps = 0;
    const go = (i: number): boolean => {
      if (++steps > 4000) return false;
      if (i === n) return true;
      const prefix = rows.map((r) => r[i]).join('');
      const options = rng.shuffle((idx.get(prefix) ?? []).filter((w) => pool.has(w) && !rows.includes(w)));
      for (const w of options.slice(0, 12)) {
        rows.push(w);
        if (go(i + 1)) return true;
        rows.pop();
      }
      return false;
    };
    if (go(0)) return rows;
  }
  return null;
}

/** Every way to fill rows `missing` (and the same columns) with dictionary words, keeping the other rows. */
export function completions(rows: string[], missing: number[]): string[][] {
  const n = rows.length;
  const out: string[][] = [];
  const idx = byPrefix(n);
  const fill = (k: number, cur: string[]) => {
    if (k === missing.length) {
      out.push(missing.map((m) => cur[m]));
      return;
    }
    const m = missing[k];
    // letters of row m fixed by the known rows (column m), and by missing rows already filled
    const want = Array.from({ length: n }, (_, j) => (missing.indexOf(j) === -1 || missing.indexOf(j) < k ? cur[j][m] : null));
    for (const w of idx.get('') ?? []) {
      if (want.every((c, j) => c === null || w[j] === c)) {
        const next = cur.slice();
        next[m] = w;
        fill(k + 1, next);
      }
    }
  };
  fill(
    0,
    rows.map((r, i) => (missing.includes(i) ? ''.padEnd(n, '?') : r)),
  );
  return out;
}

export const isWordHere = (w: string) => isRung(w);
export const reverse = (w: string) => [...w].reverse().join('');

/** Showable words of length 3–6 that read the same backwards. */
export function palindromes(): string[] {
  return displayWords({ headsOnly: false }).filter((w) => w.length >= 3 && w.length <= 6 && /^[a-z]+$/.test(w) && w === reverse(w) && isRung(w));
}
/** Showable words that read as a different dictionary word backwards. */
export function reversibles(): string[] {
  return displayWords({ headsOnly: true }).filter((w) => w.length >= 3 && w.length <= 6 && /^[a-z]+$/.test(w) && w !== reverse(w) && isRung(reverse(w)) && !dictionary().sensitive.has(reverse(w)));
}
/** Showable headwords of a given length range. */
export function longWords(min: number, max: number): string[] {
  return displayWords({ headsOnly: true }).filter((w) => w.length >= min && w.length <= max && /^[a-z]+$/.test(w));
}
export { showableWords };
