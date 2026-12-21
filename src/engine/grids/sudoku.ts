/**
 * Mini sudoku engine (4×4 with 2×2 boxes, 6×6 with 3-wide × 2-tall boxes).
 *
 * Two solvers live here, both used during generation:
 * - `countSolutions`: candidate propagation + most-constrained-cell
 *   backtracking, to keep removing givens while the solution stays unique.
 * - `logicSolve`: a human-style solver that only uses named techniques
 *   (naked single, hidden single, pointing pair / box–line reduction, naked
 *   pair, parity, cage combinations) and narrates every step. Puzzles are
 *   graded by the techniques they NEED, not by how many givens they have.
 *
 * The verifier uses a third, differently written brute force
 * (`grids/sudokuCheck.ts`).
 *
 * Values are 1..N; 0 is an empty cell. Cells are indexed row * N + column.
 */
import type { Rng } from '../rng';

export type Tech = 'naked' | 'hidden' | 'pointing' | 'pair' | 'parity' | 'cage';

export interface Cage {
  cells: number[];
  sum: number;
}

export interface SudokuSpec {
  n: 4 | 6;
  /** Box width and height in cells (4×4: 2×2, 6×6: 3 wide × 2 tall). */
  boxW: number;
  boxH: number;
  diagonal: boolean;
  /** Cells that must hold an even number (parity variant). */
  even: number[];
  /** Killer-lite cages: digits in a cage add up to the sum and do not repeat. */
  cages: Cage[];
}

export function specFor(n: 4 | 6, extra: Partial<Pick<SudokuSpec, 'diagonal' | 'even' | 'cages'>> = {}): SudokuSpec {
  return { n, boxW: n === 4 ? 2 : 3, boxH: 2, diagonal: false, even: [], cages: [], ...extra };
}

export interface Units {
  /** Rows, columns, boxes and (if used) diagonals: each holds every digit once. */
  full: { kind: 'row' | 'column' | 'box' | 'diagonal'; index: number; cells: number[] }[];
  /** For each cell, every other cell that may not share its digit. */
  peers: number[][];
  boxOf: number[];
}

const cache = new Map<string, Units>();

export function unitsFor(spec: SudokuSpec, withCages = true): Units {
  const key = `${spec.n}|${spec.diagonal}|${withCages ? spec.cages.map((c) => c.cells.join('.')).join('/') : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { n, boxW, boxH } = spec;
  const full: Units['full'] = [];
  for (let r = 0; r < n; r++) full.push({ kind: 'row', index: r, cells: Array.from({ length: n }, (_, c) => r * n + c) });
  for (let c = 0; c < n; c++) full.push({ kind: 'column', index: c, cells: Array.from({ length: n }, (_, r) => r * n + c) });
  const boxOf = new Array<number>(n * n);
  const boxesAcross = n / boxW;
  for (let b = 0; b < n; b++) {
    const br = Math.floor(b / boxesAcross) * boxH;
    const bc = (b % boxesAcross) * boxW;
    const cells: number[] = [];
    for (let r = br; r < br + boxH; r++) for (let c = bc; c < bc + boxW; c++) cells.push(r * n + c);
    cells.forEach((i) => (boxOf[i] = b));
    full.push({ kind: 'box', index: b, cells });
  }
  if (spec.diagonal) {
    full.push({ kind: 'diagonal', index: 0, cells: Array.from({ length: n }, (_, i) => i * n + i) });
    full.push({ kind: 'diagonal', index: 1, cells: Array.from({ length: n }, (_, i) => i * n + (n - 1 - i)) });
  }
  const peerSets = Array.from({ length: n * n }, () => new Set<number>());
  const link = (cells: number[]) => {
    for (const a of cells) for (const b of cells) if (a !== b) peerSets[a].add(b);
  };
  for (const u of full) link(u.cells);
  if (withCages) for (const cage of spec.cages) link(cage.cells);
  const units = { full, peers: peerSets.map((s) => [...s].sort((a, b) => a - b)), boxOf };
  cache.set(key, units);
  return units;
}

const bit = (d: number) => 1 << d;
const popcount = (m: number) => {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
};
const digitsOf = (m: number, n: number) => Array.from({ length: n }, (_, i) => i + 1).filter((d) => m & bit(d));

/* ------------------------------------------------------------------ */
/* Full solutions                                                       */
/* ------------------------------------------------------------------ */

/** A random completed grid that respects boxes and (optionally) diagonals. */
export function randomSolution(spec: SudokuSpec, rng: Rng): number[] {
  const { n } = spec;
  const u = unitsFor({ ...spec, cages: [] }, false);
  const grid = new Array<number>(n * n).fill(0);
  const fill = (i: number): boolean => {
    if (i === n * n) return true;
    for (const d of rng.shuffle(Array.from({ length: n }, (_, k) => k + 1))) {
      if (u.peers[i].some((p) => grid[p] === d)) continue;
      grid[i] = d;
      if (fill(i + 1)) return true;
    }
    grid[i] = 0;
    return false;
  };
  if (!fill(0)) throw new Error('no sudoku solution exists for this spec');
  return grid;
}

/* ------------------------------------------------------------------ */
/* Solution counting (generation)                                       */
/* ------------------------------------------------------------------ */

function cageOk(spec: SudokuSpec, grid: number[]): boolean {
  for (const c of spec.cages) {
    let sum = 0;
    let filled = 0;
    for (const i of c.cells) if (grid[i]) {
      sum += grid[i];
      filled++;
    }
    if (sum > c.sum || (filled === c.cells.length && sum !== c.sum)) return false;
  }
  return true;
}

/** Counts solutions (stopping at `limit`). Uses parity and cages when the spec has them. */
export function countSolutions(spec: SudokuSpec, givens: number[], limit = 2): number {
  const { n } = spec;
  const u = unitsFor(spec);
  const evenSet = new Set(spec.even);
  const all = (bit(n + 1) - 1) & ~1;
  const grid = givens.slice();
  for (let i = 0; i < grid.length; i++) if (grid[i] && u.peers[i].some((p) => grid[p] === grid[i])) return 0;
  if (!cageOk(spec, grid)) return 0;
  let count = 0;
  const candidates = (i: number) => {
    let m = all;
    for (const p of u.peers[i]) if (grid[p]) m &= ~bit(grid[p]);
    if (evenSet.has(i)) for (let d = 1; d <= n; d += 2) m &= ~bit(d);
    return m;
  };
  const search = () => {
    if (count >= limit) return;
    let best = -1;
    let bestMask = 0;
    let bestCount = 99;
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]) continue;
      const m = candidates(i);
      const c = popcount(m);
      if (c === 0) return;
      if (c < bestCount) {
        best = i;
        bestMask = m;
        bestCount = c;
        if (c === 1) break;
      }
    }
    if (best < 0) {
      count++;
      return;
    }
    for (const d of digitsOf(bestMask, n)) {
      grid[best] = d;
      if (cageOk(spec, grid)) search();
      grid[best] = 0;
      if (count >= limit) return;
    }
  };
  search();
  return count;
}

/* ------------------------------------------------------------------ */
/* Human-style logical solver                                           */
/* ------------------------------------------------------------------ */

export interface LogicStep {
  tech: Tech;
  text: string;
  /** Cells that received a value in this step. */
  placed: number[];
  /** Propagation wave in which the step happened (singles placed in the same wave are independent). */
  wave: number;
}

export interface LogicResult {
  solved: boolean;
  grid: number[];
  steps: LogicStep[];
  used: Set<Tech>;
  waves: number;
}

export function cellName(i: number, n: number): string {
  return `R${Math.floor(i / n) + 1}C${(i % n) + 1}`;
}

export function boxName(b: number, spec: SudokuSpec): string {
  const across = spec.n / spec.boxW;
  const rows = spec.n / spec.boxH;
  const r = Math.floor(b / across);
  const c = b % across;
  const vertical = rows === 2 ? (r === 0 ? 'top' : 'bottom') : r === 0 ? 'top' : r === rows - 1 ? 'bottom' : 'middle';
  const horizontal = across === 2 ? (c === 0 ? 'left' : 'right') : c === 0 ? 'left' : c === across - 1 ? 'right' : 'centre';
  return `the ${vertical}-${horizontal} box`;
}

function unitName(u: Units['full'][number], spec: SudokuSpec): string {
  if (u.kind === 'row') return `row ${u.index + 1}`;
  if (u.kind === 'column') return `column ${u.index + 1}`;
  if (u.kind === 'box') return boxName(u.index, spec);
  return u.index === 0 ? 'the top-left to bottom-right diagonal' : 'the top-right to bottom-left diagonal';
}

/**
 * Solves using only the allowed techniques, one named step at a time.
 * `sym` turns a digit into the symbol the player sees.
 */
export function logicSolve(spec: SudokuSpec, givens: number[], allowed: ReadonlySet<Tech>, sym: (d: number) => string = String): LogicResult {
  const { n } = spec;
  const useCages = allowed.has('cage');
  const u = unitsFor(spec, useCages);
  const grid = givens.slice();
  const all = (bit(n + 1) - 1) & ~1;
  const cand = grid.map((v) => (v ? 0 : all));
  const steps: LogicStep[] = [];
  const used = new Set<Tech>();
  let wave = 0;
  const say = (tech: Tech, text: string, placed: number[] = []) => {
    used.add(tech);
    steps.push({ tech, text, placed, wave });
  };
  const place = (i: number, d: number) => {
    grid[i] = d;
    cand[i] = 0;
    for (const p of u.peers[i]) cand[p] &= ~bit(d);
  };
  for (let i = 0; i < grid.length; i++) if (grid[i]) for (const p of u.peers[i]) cand[p] &= ~bit(grid[i]);
  if (allowed.has('parity') && spec.even.length) {
    let removed = false;
    for (const i of spec.even) {
      const before = cand[i];
      for (let d = 1; d <= n; d += 2) cand[i] &= ~bit(d);
      if (cand[i] !== before) removed = true;
    }
    if (removed) say('parity', `Shaded cells must hold even numbers, so each can only be ${digitsOf(all, n).filter((d) => d % 2 === 0).map(sym).join(', ')}.`);
  }
  const listJoin = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

  for (let guard = 0; guard < 400; guard++) {
    if (grid.every((v) => v)) break;
    if (cand.some((m, i) => !grid[i] && m === 0)) break; // contradiction: stuck
    // 1. naked singles: place every one available now (one propagation wave)
    if (allowed.has('naked')) {
      const singles = cand.map((m, i) => (!grid[i] && popcount(m) === 1 ? i : -1)).filter((i) => i >= 0);
      if (singles.length) {
        wave++;
        for (const i of singles) {
          if (grid[i] || popcount(cand[i]) !== 1) continue;
          const d = digitsOf(cand[i], n)[0];
          place(i, d);
          say('naked', `${cellName(i, n)} must be ${sym(d)}: every other value already appears in its row, column or box (naked single).`, [i]);
        }
        continue;
      }
    }
    // 2. hidden singles
    if (allowed.has('hidden')) {
      let done = false;
      for (const unit of u.full) {
        for (let d = 1; d <= n && !done; d++) {
          if (unit.cells.some((i) => grid[i] === d)) continue;
          const spots = unit.cells.filter((i) => !grid[i] && cand[i] & bit(d));
          if (spots.length === 1) {
            wave++;
            place(spots[0], d);
            say('hidden', `In ${unitName(unit, spec)}, ${sym(d)} can only go in ${cellName(spots[0], n)} (hidden single).`, [spots[0]]);
            done = true;
          }
        }
        if (done) break;
      }
      if (done) continue;
    }
    // 3. pointing pairs and box–line reductions
    if (allowed.has('pointing')) {
      let done = false;
      const boxes = u.full.filter((x) => x.kind === 'box');
      const lines = u.full.filter((x) => x.kind === 'row' || x.kind === 'column');
      for (const box of boxes) {
        for (let d = 1; d <= n && !done; d++) {
          const spots = box.cells.filter((i) => !grid[i] && cand[i] & bit(d));
          if (spots.length < 2) continue;
          for (const line of lines) {
            if (!spots.every((i) => line.cells.includes(i))) continue;
            const hits = line.cells.filter((i) => !box.cells.includes(i) && !grid[i] && cand[i] & bit(d));
            if (!hits.length) continue;
            for (const i of hits) cand[i] &= ~bit(d);
            say('pointing', `In ${unitName(box, spec)}, every place for ${sym(d)} lies in ${unitName(line, spec)}, so no other cell of ${unitName(line, spec)} can be ${sym(d)} (pointing pair).`);
            done = true;
            break;
          }
        }
        if (done) break;
      }
      for (const line of lines) {
        if (done) break;
        for (let d = 1; d <= n && !done; d++) {
          const spots = line.cells.filter((i) => !grid[i] && cand[i] & bit(d));
          if (spots.length < 2) continue;
          const b = u.boxOf[spots[0]];
          if (!spots.every((i) => u.boxOf[i] === b)) continue;
          const box = boxes.find((x) => x.index === b)!;
          const hits = box.cells.filter((i) => !line.cells.includes(i) && !grid[i] && cand[i] & bit(d));
          if (!hits.length) continue;
          for (const i of hits) cand[i] &= ~bit(d);
          say('pointing', `In ${unitName(line, spec)}, every place for ${sym(d)} lies inside ${unitName(box, spec)}, so no other cell of that box can be ${sym(d)} (box–line reduction).`);
          done = true;
        }
      }
      if (done) continue;
    }
    // 4. naked pairs
    if (allowed.has('pair')) {
      let done = false;
      for (const unit of u.full) {
        const open = unit.cells.filter((i) => !grid[i] && popcount(cand[i]) === 2);
        for (let a = 0; a < open.length && !done; a++)
          for (let b = a + 1; b < open.length && !done; b++) {
            if (cand[open[a]] !== cand[open[b]]) continue;
            const m = cand[open[a]];
            const hits = unit.cells.filter((i) => i !== open[a] && i !== open[b] && !grid[i] && cand[i] & m);
            if (!hits.length) continue;
            for (const i of hits) cand[i] &= ~m;
            const ds = digitsOf(m, n).map(sym);
            say('pair', `${cellName(open[a], n)} and ${cellName(open[b], n)} can only be ${ds[0]} or ${ds[1]}, so no other cell of ${unitName(unit, spec)} can be ${ds[0]} or ${ds[1]} (naked pair).`);
            done = true;
          }
        if (done) break;
      }
      if (done) continue;
    }
    // 5. cage combinations
    if (useCages && spec.cages.length) {
      let done = false;
      for (const cage of spec.cages) {
        const open = cage.cells.filter((i) => !grid[i]);
        if (!open.length) continue;
        const fixed = cage.cells.filter((i) => grid[i]).map((i) => grid[i]);
        const need = cage.sum - fixed.reduce((a, b) => a + b, 0);
        const possible = open.map(() => 0);
        const pick = (k: number, used: number, sum: number, chosen: number[]) => {
          if (k === open.length) {
            if (sum === need) chosen.forEach((d, j) => (possible[j] |= bit(d)));
            return;
          }
          for (const d of digitsOf(cand[open[k]], n)) {
            if (used & bit(d) || sum + d > need) continue;
            chosen.push(d);
            pick(k + 1, used | bit(d), sum + d, chosen);
            chosen.pop();
          }
        };
        pick(0, fixed.reduce((m, d) => m | bit(d), 0), 0, []);
        const changed = open.filter((i, j) => (cand[i] & possible[j]) !== cand[i]);
        if (!changed.length) continue;
        open.forEach((i, j) => (cand[i] &= possible[j]));
        const shown = changed.map((i) => `${cellName(i, n)} can only be ${listJoin(digitsOf(cand[i], n).map(sym))}`);
        say('cage', `The cage of ${cage.sum} over ${cage.cells.length} cells: ${listJoin(shown)} (cage sum).`);
        done = true;
        break;
      }
      if (done) continue;
    }
    break;
  }
  const solved = grid.every((v) => v);
  return { solved, grid, steps, used, waves: wave };
}

/** Technique sets for each tier (parity and cages are added for variants that use them). */
export const TIER_TECHS: Record<1 | 2 | 3 | 4, Tech[]> = {
  1: ['naked'],
  2: ['naked', 'hidden'],
  3: ['naked', 'hidden', 'pointing', 'pair'],
  4: ['naked', 'hidden', 'pointing', 'pair'],
};
