/**
 * Independent checks for W10 magic figures (no code shared with magic.ts).
 *
 * - Figures with a stated set: try every arrangement of the missing numbers
 *   over the empty positions (Heap's algorithm) and keep those where every
 *   line makes the total.
 * - 3×3 squares of unknown numbers: run through every top row and centre;
 *   the line rules then fix the other five cells one by one; keep the
 *   squares of different positive numbers that agree with the shown cells.
 */
export function arrangementsThatWork(lines: readonly (readonly number[])[], total: number, values: readonly number[], given: readonly (number | null)[], limit = 2): number[][] {
  const empty = given.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  const missing = values.filter((v) => !given.includes(v));
  if (missing.length !== empty.length) return [];
  const grid = given.map((v) => v ?? 0);
  const found: number[][] = [];
  const test = (perm: number[]) => {
    empty.forEach((p, k) => (grid[p] = perm[k]));
    if (lines.every((line) => line.reduce((s, p) => s + grid[p], 0) === total)) found.push(grid.slice());
  };
  // Heap's algorithm over the missing numbers
  const a = missing.slice();
  const c = new Array(a.length).fill(0);
  test(a);
  let i = 0;
  while (i < a.length && found.length < limit) {
    if (c[i] < i) {
      const j = i % 2 === 0 ? 0 : c[i];
      [a[j], a[i]] = [a[i], a[j]];
      test(a);
      c[i]++;
      i = 0;
    } else {
      c[i] = 0;
      i++;
    }
  }
  return found.slice(0, limit);
}

/** Every 3×3 magic square of different whole numbers 1…max agreeing with the shown cells. */
export function squares3ByRows(given: readonly (number | null)[], max: number): number[][] {
  const out: number[][] = [];
  const fits = (i: number, v: number) => given[i] === null || given[i] === v;
  for (let x1 = 1; x1 <= max; x1++) {
    if (!fits(0, x1)) continue;
    for (let x2 = 1; x2 <= max; x2++) {
      if (!fits(1, x2)) continue;
      for (let x3 = 1; x3 <= max; x3++) {
        if (!fits(2, x3)) continue;
        const total = x1 + x2 + x3;
        for (let m = 1; m <= max; m++) {
          if (!fits(4, m)) continue;
          const br = total - x1 - m; // main diagonal
          const bl = total - x3 - m; // other diagonal
          const ml = total - x1 - bl; // first column
          const mr = total - ml - m; // middle row
          const bm = total - x2 - m; // middle column
          const sq = [x1, x2, x3, ml, m, mr, bl, bm, br];
          if (sq.some((v) => v < 1 || v > max)) continue;
          if (x3 + mr + br !== total || bl + bm + br !== total) continue; // last column and row
          if (new Set(sq).size !== 9) continue;
          if (given.some((g, i) => g !== null && sq[i] !== g)) continue;
          out.push(sq);
        }
      }
    }
  }
  return out;
}
