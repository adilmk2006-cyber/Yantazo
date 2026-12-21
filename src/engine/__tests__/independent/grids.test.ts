/**
 * Independent ground truth for the Grid Classics room (W1 mini sudoku).
 *
 * Reads each generated puzzle the way the player sees it — the rules list,
 * the givens, the outlined boxes, the shaded cells, the diagonal marks and
 * the cage labels on the interaction — and re-solves it with code written
 * here (column-major depth-first search with whole-group checks; no
 * candidate masks), never touching `hidden`. It also re-grades the puzzle
 * with its own naked/hidden-single propagator.
 */
import { describe, expect, it } from 'vitest';
import type { GridEntryInteraction, Puzzle } from '../../types';
import { listItems, samplePuzzles } from './helpers';

interface Read {
  n: number;
  groups: number[][]; // rows, columns, boxes, diagonals: all n symbols once
  even: Set<number>;
  cages: { cells: number[]; total: number }[];
  givens: number[]; // 0 = empty, else 1..n by symbol order
}

function read(p: Puzzle): Read {
  const it = p.interaction as GridEntryInteraction;
  const n = it.rows;
  const groups: number[][] = [];
  for (let r = 0; r < n; r++) groups.push(Array.from({ length: n }, (_, c) => r * n + c));
  for (let c = 0; c < n; c++) groups.push(Array.from({ length: n }, (_, r) => r * n + c));
  const boxes = new Map<number, number[]>();
  it.boxes!.forEach((b, i) => boxes.set(b, [...(boxes.get(b) ?? []), i]));
  groups.push(...boxes.values());
  const diag = it.marks?.find((m) => m.style === 'diagonal');
  if (diag) {
    groups.push(Array.from({ length: n }, (_, i) => i * n + i));
    groups.push(Array.from({ length: n }, (_, i) => i * n + n - 1 - i));
    // the marked cells are exactly the two long diagonals
    expect(new Set(diag.cells)).toEqual(new Set([...groups.at(-1)!, ...groups.at(-2)!]));
  }
  const even = new Set(it.marks?.find((m) => m.style === 'even')?.cells ?? []);
  const cages = (it.cages ?? []).map((c) => ({ cells: c.cells, total: Number(c.label) }));
  return { n, groups, even, cages, givens: it.givens.map((g) => (g === null ? 0 : it.symbols.indexOf(g) + 1)) };
}

/** Is the (partial) grid still consistent? Checks every rule on whole groups. */
function consistent(g: Read, grid: number[]): boolean {
  for (const grp of g.groups) {
    const seen = new Set<number>();
    for (const i of grp) {
      if (!grid[i]) continue;
      if (seen.has(grid[i])) return false;
      seen.add(grid[i]);
    }
  }
  for (const i of g.even) if (grid[i] && grid[i] % 2) return false;
  for (const c of g.cages) {
    const vals = c.cells.map((i) => grid[i]).filter(Boolean);
    if (new Set(vals).size !== vals.length) return false;
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum > c.total || (vals.length === c.cells.length && sum !== c.total)) return false;
  }
  return true;
}

function solveAll(g: Read, limit = 2): number[][] {
  const order: number[] = [];
  for (let c = 0; c < g.n; c++) for (let r = 0; r < g.n; r++) order.push(r * g.n + c); // column-major
  const grid = g.givens.slice();
  const out: number[][] = [];
  if (!consistent(g, grid)) return out;
  const go = (k: number) => {
    if (out.length >= limit) return;
    if (k === order.length) {
      out.push(grid.slice());
      return;
    }
    const i = order[k];
    if (grid[i]) return go(k + 1);
    for (let v = 1; v <= g.n; v++) {
      grid[i] = v;
      if (consistent(g, grid)) go(k + 1);
      grid[i] = 0;
    }
  };
  go(0);
  return out;
}

/** Naked (and optionally hidden) singles only; returns whether the grid gets finished. */
function singles(g: Read, hidden: boolean, rules: { even: boolean }): boolean {
  const { n } = g;
  const grid = g.givens.slice();
  const options = (i: number) => {
    const out: number[] = [];
    for (let v = 1; v <= n; v++) {
      if (rules.even && g.even.has(i) && v % 2) continue;
      if (g.groups.some((grp) => grp.includes(i) && grp.some((j) => j !== i && grid[j] === v))) continue;
      out.push(v);
    }
    return out;
  };
  for (let progress = true; progress; ) {
    progress = false;
    for (let i = 0; i < n * n; i++) {
      if (grid[i]) continue;
      const o = options(i);
      if (o.length === 1) {
        grid[i] = o[0];
        progress = true;
      }
    }
    if (!hidden || progress) continue;
    for (const grp of g.groups)
      for (let v = 1; v <= n && !progress; v++) {
        if (grp.some((i) => grid[i] === v)) continue;
        const spots = grp.filter((i) => !grid[i] && options(i).includes(v));
        if (spots.length === 1) {
          grid[spots[0]] = v;
          progress = true;
        }
      }
  }
  return grid.every(Boolean);
}

const puzzles = samplePuzzles('wing.sudoku', 30);

describe('wing.sudoku re-solved from what the player sees', () => {
  it('samples every tier', () => {
    expect(new Set(puzzles.map((p) => p.difficulty))).toEqual(new Set([1, 2, 3, 4]));
  });

  it('every rule in force is stated, and every stated rule is in force', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      const rules = listItems(p).join(' ');
      expect(rules.includes('Shaded cells must hold even numbers'), p.id).toBe(!!it.marks?.some((m) => m.style === 'even'));
      expect(rules.includes('diagonals also hold every symbol'), p.id).toBe(!!it.marks?.some((m) => m.style === 'diagonal'));
      expect(rules.includes('dashed cage'), p.id).toBe(!!it.cages?.length);
      expect(rules).toContain('Every row, column and outlined box holds');
    }
  });

  it('has exactly one solution, and it is the answer', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      const sols = solveAll(read(p));
      expect(sols.length, p.id).toBe(1);
      expect(sols[0].map((v) => it.symbols[v - 1]), p.id).toEqual(p.answer.type === 'grid-entry' ? p.answer.solution : null);
    }
  });

  it('needs the technique its tier promises', () => {
    for (const p of puzzles) {
      const g = read(p);
      const variantFree = { ...g, even: new Set<number>(), cages: [] };
      if (p.difficulty === 1) expect(singles(g, false, { even: true }), `${p.id}: naked singles finish tier 1`).toBe(true);
      if (p.difficulty === 2) {
        expect(singles(g, false, { even: true }), `${p.id}: tier 2 must need more than naked singles`).toBe(false);
        expect(singles(g, true, { even: true }), `${p.id}: hidden singles finish tier 2`).toBe(true);
      }
      if (p.difficulty === 3) expect(singles(g, true, { even: true }), `${p.id}: tier 3 must need more than singles`).toBe(false);
      if (p.difficulty === 4) expect(singles(variantFree, true, { even: false }), `${p.id}: tier 4 must need its cage or parity rule`).toBe(false);
    }
  });

  it('the solution picture shows the answer with the givens in bold', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      const v = p.explanation.answerVisual;
      expect(v?.kind).toBe('numgrid');
      if (v?.kind !== 'numgrid' || p.answer.type !== 'grid-entry') continue;
      expect(v.values).toEqual(p.answer.solution);
      expect(v.given).toEqual(it.givens.map((x) => x !== null));
    }
  });
});
