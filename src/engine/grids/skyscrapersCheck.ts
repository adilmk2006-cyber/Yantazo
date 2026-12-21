/**
 * Independent brute force for skyscrapers, used by the verifier. It shares
 * no code with `skyscrapers.ts`: it enumerates Latin squares row by row from
 * a permutation table built with Heap's algorithm, keeps rows that match the
 * row's own clues and givens and do not repeat a height in any column, prunes
 * on what the top clues already rule out, and checks every column clue on
 * complete squares.
 */
export interface CheckClues {
  top: number[];
  bottom: number[];
  left: number[];
  right: number[];
}

function heapPermutations(n: number): number[][] {
  const a = Array.from({ length: n }, (_, i) => i + 1);
  const out: number[][] = [a.slice()];
  const c = new Array<number>(n).fill(0);
  let i = 0;
  while (i < n) {
    if (c[i] < i) {
      const j = i % 2 === 0 ? 0 : c[i];
      [a[j], a[i]] = [a[i], a[j]];
      out.push(a.slice());
      c[i]++;
      i = 0;
    } else {
      c[i] = 0;
      i++;
    }
  }
  return out;
}

/** Number of heights seen from the front of `xs` (strictly taller than everything before). */
function seen(xs: readonly number[]): number {
  let tallest = 0;
  let count = 0;
  for (let k = 0; k < xs.length; k++) {
    if (xs[k] > tallest) count++;
    tallest = Math.max(tallest, xs[k]);
  }
  return count;
}

/** All solutions (up to `limit`), each a flat row-major array of heights. */
export function skyBruteForce(n: number, clues: CheckClues, givens: readonly number[], limit = 2): number[][] {
  const table = heapPermutations(n);
  const rowsOk: number[][][] = [];
  for (let r = 0; r < n; r++) {
    rowsOk.push(
      table.filter((p) => {
        if (clues.left[r] && seen(p) !== clues.left[r]) return false;
        if (clues.right[r] && seen([...p].reverse()) !== clues.right[r]) return false;
        for (let c = 0; c < n; c++) if (givens[r * n + c] && givens[r * n + c] !== p[c]) return false;
        return true;
      }),
    );
  }
  const found: number[][] = [];
  const chosen: number[][] = [];
  const usedInCol = Array.from({ length: n }, () => new Set<number>());
  // Pruning on partial columns: the count seen from the top can only grow as rows are added, and it is
  // final once the tallest height is in the column.
  const topClueStillPossible = () => {
    for (let c = 0; c < n; c++) {
      if (!clues.top[c]) continue;
      const col = chosen.map((row) => row[c]);
      const k = seen(col);
      if (k > clues.top[c] || (col.includes(n) && k !== clues.top[c])) return false;
    }
    return true;
  };
  const walk = (r: number) => {
    if (found.length >= limit) return;
    if (r === n) {
      for (let c = 0; c < n; c++) {
        const col = chosen.map((row) => row[c]);
        if (clues.top[c] && seen(col) !== clues.top[c]) return;
        if (clues.bottom[c] && seen(col.reverse()) !== clues.bottom[c]) return;
      }
      found.push(chosen.flat());
      return;
    }
    for (const p of rowsOk[r]) {
      if (p.some((h, c) => usedInCol[c].has(h))) continue;
      p.forEach((h, c) => usedInCol[c].add(h));
      chosen.push(p);
      if (topClueStillPossible()) walk(r + 1);
      chosen.pop();
      p.forEach((h, c) => usedInCol[c].delete(h));
    }
  };
  walk(0);
  return found;
}
