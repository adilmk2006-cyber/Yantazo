/**
 * Second method for Star Battle, for `verify()` and to throw out boards early
 * while they are made (the certain steps prove the rest): tries every way to
 * put one star into each row, from the top, never in a column or region that
 * has one, and never touching the star of the row above.
 */
import type { StarSpec } from './stars';

export function countStars({ size: n, regions }: StarSpec, most = 2): number {
  let found = 0;
  const go = (row: number, above: number, cols: number, areas: number) => {
    if (row === n) {
      found++;
      return;
    }
    for (let c = 0; c < n && found < most; c++) {
      const area = 1 << regions[row * n + c];
      if (cols & (1 << c) || areas & area || Math.abs(c - above) < 2) continue;
      go(row + 1, c, cols | (1 << c), areas | area);
    }
  };
  go(0, -9, 0, 0);
  return found;
}
