/**
 * Independent brute-force counter for mini sudoku. It is used by the
 * verifier and shares no code with `sudoku.ts`: plain bitmasks per row,
 * column, box and diagonal, cells filled strictly in reading order (no
 * candidate lists, no most-constrained-cell choice), cage sums tracked as
 * running totals.
 */
export interface CheckSpec {
  n: number;
  boxW: number;
  boxH: number;
  diagonal: boolean;
  even: number[];
  cages: { cells: number[]; sum: number }[];
}

/** All solutions up to `limit`, each as a flat array of 1..n. */
export function bruteForceSolutions(spec: CheckSpec, givens: readonly number[], limit = 2): number[][] {
  const { n, boxW, boxH } = spec;
  const boxesPerRow = n / boxW;
  const rows = new Array<number>(n).fill(0);
  const cols = new Array<number>(n).fill(0);
  const boxes = new Array<number>(n).fill(0);
  const diags = [0, 0];
  const cageOf = new Array<number>(n * n).fill(-1);
  spec.cages.forEach((c, k) => c.cells.forEach((i) => (cageOf[i] = k)));
  const cageSum = spec.cages.map(() => 0);
  const cageUsed = spec.cages.map(() => 0);
  const cageLeft = spec.cages.map((c) => c.cells.length);
  const even = new Set(spec.even);
  const grid = givens.slice();
  const out: number[][] = [];

  const boxIndex = (r: number, c: number) => Math.floor(r / boxH) * boxesPerRow + Math.floor(c / boxW);
  const fits = (i: number, d: number) => {
    const r = Math.floor(i / n);
    const c = i % n;
    const b = 1 << d;
    if (rows[r] & b || cols[c] & b || boxes[boxIndex(r, c)] & b) return false;
    if (spec.diagonal && r === c && diags[0] & b) return false;
    if (spec.diagonal && r + c === n - 1 && diags[1] & b) return false;
    if (even.has(i) && d % 2 === 1) return false;
    const k = cageOf[i];
    if (k >= 0) {
      if (cageUsed[k] & b) return false;
      const total = cageSum[k] + d;
      if (total > spec.cages[k].sum) return false;
      if (cageLeft[k] === 1 && total !== spec.cages[k].sum) return false;
    }
    return true;
  };
  const toggle = (i: number, d: number, on: boolean) => {
    const r = Math.floor(i / n);
    const c = i % n;
    const b = 1 << d;
    rows[r] ^= b;
    cols[c] ^= b;
    boxes[boxIndex(r, c)] ^= b;
    if (spec.diagonal && r === c) diags[0] ^= b;
    if (spec.diagonal && r + c === n - 1) diags[1] ^= b;
    const k = cageOf[i];
    if (k >= 0) {
      cageUsed[k] ^= b;
      cageSum[k] += on ? d : -d;
      cageLeft[k] += on ? -1 : 1;
    }
  };

  // load the givens, rejecting any that already clash
  for (let i = 0; i < n * n; i++) {
    const d = grid[i];
    if (!d) continue;
    if (!fits(i, d)) return [];
    toggle(i, d, true);
  }

  const walk = (i: number) => {
    if (out.length >= limit) return;
    if (i === n * n) {
      out.push(grid.slice());
      return;
    }
    if (givens[i]) {
      walk(i + 1);
      return;
    }
    for (let d = 1; d <= n; d++) {
      if (!fits(i, d)) continue;
      grid[i] = d;
      toggle(i, d, true);
      walk(i + 1);
      toggle(i, d, false);
      grid[i] = 0;
      if (out.length >= limit) return;
    }
  };
  walk(0);
  return out;
}
