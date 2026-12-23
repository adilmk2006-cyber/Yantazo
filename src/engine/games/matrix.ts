/**
 * G2 — payoff matrices: two players choose at once; `pay[r][c]` is
 * [row player's payoff, column player's payoff]. Generated games have no
 * ties a player could care about (each player's payoffs differ within every
 * line they choose along), so best replies are unique.
 *
 *  - `bestRow(c)` / `bestCol(r)`: best replies.
 *  - `stable()`: pure-strategy Nash equilibria (each a best reply to the other).
 *  - `dominant(player)`: a strategy strictly better against everything, or null.
 *  - `eliminate()`: repeated removal of strictly dominated strategies, rows first each round, with the steps.
 *  - `mixRow()`: in a 2×2 game, the row player's probability of the first row that leaves the column player indifferent.
 */
import type { Frac } from '../chance/frac';
import { div, frac, sub } from '../chance/frac';

export interface MatrixGame {
  rows: string[];
  cols: string[];
  pay: [number, number][][];
}

export type Cell = [number, number];

export const R = (g: MatrixGame, r: number, c: number) => g.pay[r][c][0];
export const C = (g: MatrixGame, r: number, c: number) => g.pay[r][c][1];

export function bestRow(g: MatrixGame, c: number, rows = g.rows.map((_, i) => i)): number {
  return rows.reduce((b, r) => (R(g, r, c) > R(g, b, c) ? r : b), rows[0]);
}
export function bestCol(g: MatrixGame, r: number, cols = g.cols.map((_, i) => i)): number {
  return cols.reduce((b, c) => (C(g, r, c) > C(g, r, b) ? c : b), cols[0]);
}

export function stable(g: MatrixGame): Cell[] {
  const out: Cell[] = [];
  g.rows.forEach((_, r) => g.cols.forEach((__, c) => bestRow(g, c) === r && bestCol(g, r) === c && out.push([r, c])));
  return out;
}

/** Row a strictly beats row b against every column in `cols`. */
const rowBeats = (g: MatrixGame, a: number, b: number, cols: number[]) => cols.every((c) => R(g, a, c) > R(g, b, c));
const colBeats = (g: MatrixGame, a: number, b: number, rows: number[]) => rows.every((r) => C(g, r, a) > C(g, r, b));

export function dominant(g: MatrixGame, player: 'row' | 'col'): number | null {
  const rows = g.rows.map((_, i) => i);
  const cols = g.cols.map((_, i) => i);
  if (player === 'row') return rows.find((a) => rows.every((b) => b === a || rowBeats(g, a, b, cols))) ?? null;
  return cols.find((a) => cols.every((b) => b === a || colBeats(g, a, b, rows))) ?? null;
}

export interface ElimStep {
  player: 'row' | 'col';
  removed: number;
  by: number;
}

export function eliminate(g: MatrixGame): { rows: number[]; cols: number[]; steps: ElimStep[] } {
  let rows = g.rows.map((_, i) => i);
  let cols = g.cols.map((_, i) => i);
  const steps: ElimStep[] = [];
  for (let changed = true; changed; ) {
    changed = false;
    for (const b of rows) {
      const a = rows.find((x) => x !== b && rowBeats(g, x, b, cols));
      if (a !== undefined) {
        steps.push({ player: 'row', removed: b, by: a });
        rows = rows.filter((x) => x !== b);
        changed = true;
        break;
      }
    }
    if (changed) continue;
    for (const b of cols) {
      const a = cols.find((x) => x !== b && colBeats(g, x, b, rows));
      if (a !== undefined) {
        steps.push({ player: 'col', removed: b, by: a });
        cols = cols.filter((x) => x !== b);
        changed = true;
        break;
      }
    }
  }
  return { rows, cols, steps };
}

/** 2×2: probability p of the first row that makes the column player indifferent between the columns. */
export function mixRow(g: MatrixGame): Frac {
  const [a, b, c, d] = [C(g, 0, 0), C(g, 0, 1), C(g, 1, 0), C(g, 1, 1)];
  // p·a + (1−p)·c = p·b + (1−p)·d  →  p = (d − c) / (a − b − c + d)
  return div(frac(d - c), frac(a - b - c + d));
}
/** 2×2: probability q of the first column that makes the row player indifferent between the rows. */
export function mixCol(g: MatrixGame): Frac {
  const [a, b, c, d] = [R(g, 0, 0), R(g, 0, 1), R(g, 1, 0), R(g, 1, 1)];
  return div(frac(d - b), frac(a - b - c + d));
}
/**
 * The classic mistake: the right formula for p, but with the row player's OWN payoffs in place of the
 * column player's. (In a constant-sum game, such as the penalty kick, this happens to give the right
 * answer, and the generator then drops it as a wrong option.)
 */
export function mixRowOwn(g: MatrixGame): Frac {
  const [a, b, c, d] = [R(g, 0, 0), R(g, 0, 1), R(g, 1, 0), R(g, 1, 1)];
  return div(frac(d - c), frac(a - b - c + d));
}

export const fracText = (f: Frac) => (f.d === 1 ? String(f.n) : `${f.n}/${f.d}`);
export const oneMinus = (f: Frac) => sub(frac(1), f);
