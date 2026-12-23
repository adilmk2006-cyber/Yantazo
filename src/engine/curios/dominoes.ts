/**
 * W22 — covering a board with 2×1 dominoes. Squares are numbered r × cols +
 * c; a square is "shaded" when r + c is odd (a chessboard). Every domino
 * covers one shaded and one white square, so equal counts are necessary —
 * but not enough.
 *
 * `tile` finds a covering by bipartite matching (augmenting paths); when
 * none exists and the colours balance, `bottleneck` gives a set of squares
 * of one colour whose neighbours of the other colour are fewer (Hall's
 * condition fails) — the reason no covering exists.
 */
export interface Board {
  rows: number;
  cols: number;
  removed: Set<number>;
}

export const shaded = (b: Board, i: number) => (Math.floor(i / b.cols) + (i % b.cols)) % 2 === 1;
export const cells = (b: Board) => Array.from({ length: b.rows * b.cols }, (_, i) => i).filter((i) => !b.removed.has(i));

export function neighbours(b: Board, i: number): number[] {
  const r = Math.floor(i / b.cols);
  const c = i % b.cols;
  const out: number[] = [];
  if (r > 0) out.push(i - b.cols);
  if (r < b.rows - 1) out.push(i + b.cols);
  if (c > 0) out.push(i - 1);
  if (c < b.cols - 1) out.push(i + 1);
  return out.filter((j) => !b.removed.has(j));
}

export function counts(b: Board): { shaded: number; white: number } {
  const cs = cells(b);
  const s = cs.filter((i) => shaded(b, i)).length;
  return { shaded: s, white: cs.length - s };
}

/** Maximum matching from shaded to white squares. */
function match(b: Board): Map<number, number> {
  const mateOfWhite = new Map<number, number>();
  const tryAug = (s: number, seen: Set<number>): boolean => {
    for (const w of neighbours(b, s)) {
      if (seen.has(w)) continue;
      seen.add(w);
      if (!mateOfWhite.has(w) || tryAug(mateOfWhite.get(w)!, seen)) {
        mateOfWhite.set(w, s);
        return true;
      }
    }
    return false;
  };
  for (const s of cells(b).filter((i) => shaded(b, i))) tryAug(s, new Set());
  return mateOfWhite;
}

/** A covering as pairs of squares, or null. */
export function tile(b: Board): [number, number][] | null {
  const c = counts(b);
  if (c.shaded !== c.white) return null;
  const m = match(b);
  if (m.size !== c.shaded) return null;
  return [...m].map(([w, s]) => [Math.min(w, s), Math.max(w, s)] as [number, number]).sort((x, y) => x[0] - y[0]);
}

/**
 * When the colours balance but no covering exists: squares of one colour S
 * reachable from an uncovered one by alternating paths, and their
 * neighbours N — always |N| = |S| − 1 (König). Returns the smaller story.
 */
export function bottleneck(b: Board): { set: number[]; touch: number[] } | null {
  const c = counts(b);
  if (c.shaded !== c.white) return null;
  const m = match(b);
  if (m.size === c.shaded) return null;
  const matchedShaded = new Set(m.values());
  const free = cells(b).filter((i) => shaded(b, i) && !matchedShaded.has(i));
  const S = new Set<number>(free);
  const N = new Set<number>();
  const queue = [...free];
  for (let h = 0; h < queue.length; h++) {
    for (const w of neighbours(b, queue[h])) {
      if (N.has(w)) continue;
      N.add(w);
      const s = m.get(w);
      if (s !== undefined && !S.has(s)) {
        S.add(s);
        queue.push(s);
      }
    }
  }
  return { set: [...S].sort((x, y) => x - y), touch: [...N].sort((x, y) => x - y) };
}

/** Chess-style name: columns A, B, … from the left; rows 1, 2, … from the bottom. */
export const squareName = (b: Board, i: number) => `${'ABCDEFGHIJ'[i % b.cols]}${b.rows - Math.floor(i / b.cols)}`;

/** Groups of remaining squares joined side by side. */
export function components(b: Board): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const s of cells(b)) {
    if (seen.has(s)) continue;
    const comp = [s];
    seen.add(s);
    for (let h = 0; h < comp.length; h++)
      for (const n of neighbours(b, comp[h]))
        if (!seen.has(n)) {
          seen.add(n);
          comp.push(n);
        }
    out.push(comp.sort((x, y) => x - y));
  }
  return out;
}
