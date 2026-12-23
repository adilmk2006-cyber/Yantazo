/**
 * An independent backtracking tiler (W22), used by `verify()`: take the
 * first uncovered square in reading order and try a domino to its right,
 * then below. No colours, no matching.
 */
export function canTile(rows: number, cols: number, removed: Set<number>): boolean {
  const covered = new Uint8Array(rows * cols);
  for (const r of removed) covered[r] = 1;
  const go = (from: number): boolean => {
    let i = from;
    while (i < rows * cols && covered[i]) i++;
    if (i === rows * cols) return true;
    covered[i] = 1;
    if (i % cols < cols - 1 && !covered[i + 1]) {
      covered[i + 1] = 1;
      if (go(i + 1)) return true;
      covered[i + 1] = 0;
    }
    if (i + cols < rows * cols && !covered[i + cols]) {
      covered[i + cols] = 1;
      if (go(i + 1)) return true;
      covered[i + cols] = 0;
    }
    covered[i] = 0;
    return false;
  };
  return go(0);
}
