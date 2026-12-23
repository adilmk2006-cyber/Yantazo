/**
 * A second way through a payoff matrix (G2), used by `verify()`: stable
 * outcomes by testing every single-player deviation from every profile,
 * dominance by pairwise comparison, elimination with COLUMNS first each round
 * (strict elimination ends in the same place whatever the order), and the
 * mixing probability by solving the two indifference equations as a 2×2
 * linear system (Cramer's rule) and checking 0 < p < 1.
 */
import type { MatrixGame } from './matrix';
import type { Frac } from '../chance/frac';
import { frac } from '../chance/frac';

export function stableByDeviation(g: MatrixGame): string[] {
  const out: string[] = [];
  for (let r = 0; r < g.rows.length; r++)
    for (let c = 0; c < g.cols.length; c++) {
      let ok = true;
      for (let r2 = 0; r2 < g.rows.length; r2++) if (g.pay[r2][c][0] > g.pay[r][c][0]) ok = false;
      for (let c2 = 0; c2 < g.cols.length; c2++) if (g.pay[r][c2][1] > g.pay[r][c][1]) ok = false;
      if (ok) out.push(`${r},${c}`);
    }
  return out;
}

export function dominantByPairs(g: MatrixGame, player: 'row' | 'col'): number | null {
  const n = player === 'row' ? g.rows.length : g.cols.length;
  const m = player === 'row' ? g.cols.length : g.rows.length;
  const v = (mine: number, theirs: number) => (player === 'row' ? g.pay[mine][theirs][0] : g.pay[theirs][mine][1]);
  for (let a = 0; a < n; a++) {
    let all = true;
    for (let b = 0; b < n && all; b++) if (b !== a) for (let t = 0; t < m; t++) if (!(v(a, t) > v(b, t))) all = false;
    if (all) return a;
  }
  return null;
}

export function eliminateColsFirst(g: MatrixGame): { rows: number[]; cols: number[] } {
  let rows = g.rows.map((_, i) => i);
  let cols = g.cols.map((_, i) => i);
  for (;;) {
    const dc = cols.find((b) => cols.some((a) => a !== b && rows.every((r) => g.pay[r][a][1] > g.pay[r][b][1])));
    if (dc !== undefined) {
      cols = cols.filter((x) => x !== dc);
      continue;
    }
    const dr = rows.find((b) => rows.some((a) => a !== b && cols.every((c) => g.pay[a][c][0] > g.pay[b][c][0])));
    if (dr !== undefined) {
      rows = rows.filter((x) => x !== dr);
      continue;
    }
    return { rows, cols };
  }
}

/** Solve x·p + y·(1−p) = z·p + w·(1−p) by writing it as A·p = B and dividing, with the fraction reduced. */
export function indifferenceP(g: MatrixGame): Frac | null {
  // column player's expected payoff from column 0 and column 1, as linear functions of p
  const a0 = g.pay[0][0][1] - g.pay[1][0][1];
  const b0 = g.pay[1][0][1];
  const a1 = g.pay[0][1][1] - g.pay[1][1][1];
  const b1 = g.pay[1][1][1];
  const A = a0 - a1;
  const B = b1 - b0;
  if (A === 0) return null;
  const p = frac(B, A);
  return p.n > 0 && p.n < p.d ? p : null;
}
