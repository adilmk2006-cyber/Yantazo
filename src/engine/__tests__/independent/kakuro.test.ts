/**
 * Independent ground truth for W9 `wing.kakuro`.
 *
 * Reads the clue cells off the puzzle as shown, then (1) checks the stored
 * answer against the rules directly — every run reaches its total, no run
 * repeats a digit, every open cell holds 1–9 — and (2) counts solutions
 * with its own search: cells in reading order, each run's partial sum kept
 * within what its remaining cells could still add. Neither the engine's
 * solver nor kakuroCheck.ts is used.
 */
import { describe, expect, it } from 'vitest';
import type { GridEntryInteraction, Puzzle } from '../../types';
import { samplePuzzles } from './helpers';

interface Run {
  cells: number[];
  total: number;
}

function runsFrom(it: GridEntryInteraction): Run[] {
  const black = new Set((it.blocked ?? []).map((b) => b.cell));
  const out: Run[] = [];
  for (const b of it.blocked ?? []) {
    const r = Math.floor(b.cell / it.cols);
    const c = b.cell % it.cols;
    if (b.across !== undefined) {
      const cells: number[] = [];
      for (let k = c + 1; k < it.cols && !black.has(r * it.cols + k); k++) cells.push(r * it.cols + k);
      out.push({ cells, total: b.across });
    }
    if (b.down !== undefined) {
      const cells: number[] = [];
      for (let k = r + 1; k < it.rows && !black.has(k * it.cols + c); k++) cells.push(k * it.cols + c);
      out.push({ cells, total: b.down });
    }
  }
  return out;
}

/** Count fillings (up to 2), cell by cell, keeping each run's sum reachable. */
function countFillings(it: GridEntryInteraction, runs: Run[]): number {
  const black = new Set((it.blocked ?? []).map((b) => b.cell));
  const open = Array.from({ length: it.rows * it.cols }, (_, i) => i).filter((i) => !black.has(i));
  const runsOf = new Map<number, Run[]>();
  for (const r of runs) for (const c of r.cells) runsOf.set(c, [...(runsOf.get(c) ?? []), r]);
  const val = new Map<number, number>();
  let found = 0;
  const feasible = (r: Run) => {
    let sum = 0;
    let left = 0;
    const seen = new Set<number>();
    for (const c of r.cells) {
      const v = val.get(c);
      if (v === undefined) left++;
      else {
        if (seen.has(v)) return false;
        seen.add(v);
        sum += v;
      }
    }
    const need = r.total - sum;
    // the cells left need distinct unused digits: at least the smallest ones, at most the largest ones
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !seen.has(d));
    const min = free.slice(0, left).reduce((a, b) => a + b, 0);
    const max = free.slice(free.length - left).reduce((a, b) => a + b, 0);
    return left === 0 ? need === 0 : need >= min && need <= max;
  };
  const go = (k: number) => {
    if (found >= 2) return;
    if (k === open.length) {
      found++;
      return;
    }
    const cell = open[k];
    for (let d = 1; d <= 9; d++) {
      val.set(cell, d);
      if (runsOf.get(cell)!.every(feasible)) go(k + 1);
      val.delete(cell);
      if (found >= 2) return;
    }
  };
  go(0);
  return found;
}

const puzzles: Puzzle[] = samplePuzzles('wing.kakuro', 12);

describe('wing.kakuro re-checked from the clue cells', () => {
  it('the answer keeps every rule the clues state', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      if (p.answer.type !== 'grid-entry') throw new Error('not grid-entry');
      const sol = p.answer.solution;
      const black = new Set((it.blocked ?? []).map((b) => b.cell));
      sol.forEach((v, i) => expect(black.has(i) ? v === '' : /^[1-9]$/.test(v), `${p.id} cell ${i}`).toBe(true));
      for (const r of runsFrom(it)) {
        const ds = r.cells.map((c) => Number(sol[c]));
        expect(new Set(ds).size, `${p.id}: a run repeats a digit`).toBe(ds.length);
        expect(ds.reduce((a, b) => a + b, 0), `${p.id}: a run misses its total`).toBe(r.total);
        expect(r.cells.length, `${p.id}: runs are at least two cells long`).toBeGreaterThanOrEqual(2);
      }
      // every open cell lies on exactly one across and one down run
      const cover = new Map<number, number>();
      for (const r of runsFrom(it)) for (const c of r.cells) cover.set(c, (cover.get(c) ?? 0) + 1);
      sol.forEach((_, i) => !black.has(i) && expect(cover.get(i), `${p.id} cell ${i}`).toBe(2));
    }
  });

  it('no other filling keeps the rules', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      expect(countFillings(it, runsFrom(it)), p.id).toBe(1);
    }
  });

  it('tiers grow: about 5×5, 6×6, 7×7 and 8×8 (one side may be a cell longer)', () => {
    for (const p of puzzles) {
      const it = p.interaction as GridEntryInteraction;
      const small = Math.min(it.rows, it.cols);
      expect(small, p.id).toBe(p.difficulty + 4);
      expect(Math.max(it.rows, it.cols) - small, p.id).toBeLessThanOrEqual(1);
    }
  });
});
