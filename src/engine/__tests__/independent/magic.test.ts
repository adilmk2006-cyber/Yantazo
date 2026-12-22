/**
 * Independent ground truth for W10 `wing.magic`.
 *
 * Everything is read from what the player sees: the numbers and the total
 * from the rules, the shown numbers from the grid or the figure, and — for
 * triangles and stars — the lines from the figure's description. Each
 * puzzle is then solved with code written here: a plain search that tries
 * the missing numbers position by position and checks every full line, and,
 * for squares of unknown numbers, a run through every middle row and top-
 * left corner (the other cells follow from the line rules).
 */
import { describe, expect, it } from 'vitest';
import type { GridEntryInteraction, MagicVisual, NumGridVisual, Puzzle } from '../../types';
import { describeMagic } from '../../grids/describe';
import { magicLetters } from '../../grids/magic';
import { samplePuzzles } from './helpers';

const rulesOf = (p: Puzzle) => p.display.blocks.flatMap((b) => (b.type === 'list' ? b.items : b.type === 'text' ? [b.text] : [])).join(' ');
const pictureOf = (p: Puzzle) => {
  const b = p.display.blocks.find((x) => x.type === 'visual');
  return b && b.type === 'visual' ? b.visual : null;
};

function readSet(rules: string): number[] {
  let m = rules.match(/numbers (\d+) to (\d+)(, except (\d+) and (\d+))?/);
  if (!m) throw new Error(`no number set in "${rules}"`);
  const out: number[] = [];
  for (let v = Number(m[1]); v <= Number(m[2]); v++) if (v !== Number(m[4]) && v !== Number(m[5])) out.push(v);
  m = null;
  return out;
}

function squareLines(n: number): number[][] {
  const r = Array.from({ length: n }, (_, k) => k);
  return [...r.map((i) => r.map((j) => i * n + j)), ...r.map((j) => r.map((i) => i * n + j)), r.map((k) => k * n + k), r.map((k) => k * n + n - 1 - k)];
}

/** Lines of a triangle or star, read from the figure's description ("line A, D, G, J: …"), as positions (the drawn lettering). */
function linesFromDescription(v: MagicVisual): number[][] {
  const letters = magicLetters(v.shape);
  return [...describeMagic(v).matchAll(/line ([A-J](?:, [A-J])+):/g)].map((m) => m[1].split(', ').map((l) => letters.indexOf(l)));
}

function solveCount(lines: number[][], total: number | null, values: number[], given: (number | null)[]): number[][] {
  const missing = values.filter((v) => !given.includes(v));
  const empty = given.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  const grid = given.slice();
  const out: number[][] = [];
  const target = total ?? values.reduce((a, b) => a + b, 0) / (lines.length === 8 ? 3 : 4);
  const go = (k: number, left: number[]) => {
    if (out.length > 2) return;
    if (k === empty.length) {
      if (lines.every((line) => line.reduce((s, p) => s + grid[p]!, 0) === target)) out.push(grid.slice() as number[]);
      return;
    }
    for (const v of left) {
      grid[empty[k]] = v;
      go(
        k + 1,
        left.filter((x) => x !== v),
      );
      grid[empty[k]] = null;
    }
  };
  go(0, missing);
  return out;
}

/** Every 3×3 magic square of different numbers 1–max that shows these cells: middle row and top-left first. */
function squaresByMiddleRow(given: (number | null)[], max: number): number[][] {
  const out: number[][] = [];
  const ok = (i: number, v: number) => given[i] === null || given[i] === v;
  for (let ml = 1; ml <= max; ml++) {
    if (!ok(3, ml)) continue;
    for (let m = 1; m <= max; m++) {
      if (!ok(4, m)) continue;
      for (let mr = 1; mr <= max; mr++) {
        if (!ok(5, mr)) continue;
        const M = ml + m + mr;
        for (let x1 = 1; x1 <= max; x1++) {
          if (!ok(0, x1)) continue;
          const br = M - x1 - m;
          const bl = M - x1 - ml;
          const x3 = M - m - bl;
          const x2 = M - x1 - x3;
          const bm = M - x2 - m;
          const sq = [x1, x2, x3, ml, m, mr, bl, bm, br];
          if (sq.some((v) => v < 1 || v > max) || new Set(sq).size !== 9) continue;
          if (x3 + mr + br !== M || bl + bm + br !== M) continue;
          if (given.some((g, i) => g !== null && g !== sq[i])) continue;
          out.push(sq);
        }
      }
    }
  }
  return out;
}

const puzzles = samplePuzzles('wing.magic', 16);

describe('wing.magic re-solved from what the player sees', () => {
  it('covers every kind of question', () => {
    expect(new Set(puzzles.map((p) => (p.hidden as { mode: string }).mode))).toEqual(new Set(['fill3', 'open3', 'total3', 'square4', 'triangle', 'star']));
  });

  it('each puzzle has exactly one answer, and it is the stored one', () => {
    for (const p of puzzles) {
      const rules = rulesOf(p);
      const mode = (p.hidden as { mode: string }).mode;
      if (mode === 'total3') {
        const v = pictureOf(p) as NumGridVisual;
        const given = v.values.map((x) => (x === null ? null : Number(x)));
        const totals = new Set(squaresByMiddleRow(given, 40).map((s) => s[0] + s[1] + s[2]));
        expect([...totals], p.id).toEqual([p.answer.type === 'number' ? p.answer.value : NaN]);
        continue;
      }
      const values = readSet(rules);
      const stated = rules.match(/add(?:s)? up to (\d+)/);
      if (mode === 'fill3' || mode === 'open3') {
        const it = p.interaction as GridEntryInteraction;
        const given = it.givens.map((g) => (g === null ? null : Number(g)));
        const sols = solveCount(squareLines(3), stated ? Number(stated[1]) : null, values, given);
        expect(sols.length, p.id).toBe(1);
        if (p.answer.type !== 'grid-entry') throw new Error('not grid-entry');
        expect(sols[0].map(String), p.id).toEqual(p.answer.solution);
        expect(!!stated, `${p.id}: the total is stated exactly when the mode says so`).toBe(mode === 'fill3');
        continue;
      }
      const v = pictureOf(p)!;
      const given = v.kind === 'numgrid' ? v.values.map((x) => (x === null ? null : Number(x))) : (v as MagicVisual).values;
      const star = v.kind === 'numgrid' ? v.star! : (v as MagicVisual).star!;
      const lines = v.kind === 'numgrid' ? squareLines(4) : linesFromDescription(v as MagicVisual);
      expect(lines.length, p.id).toBe(v.kind === 'numgrid' ? 10 : (v as MagicVisual).shape === 'triangle' ? 3 : 5);
      const sols = solveCount(lines, Number(stated![1]), values, given);
      expect(sols.length, p.id).toBe(1);
      expect(p.answer.type === 'number' && p.answer.value, p.id).toBe(sols[0][star]);
    }
  });
});
