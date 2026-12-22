/**
 * Hand-checked fixtures for W9 `wing.kakuro`: entries of the combination
 * table worked out on paper, and two tiny grids solved by hand — one with a
 * single answer and its "swap the rectangle" twin with two.
 */
import { describe, expect, it } from 'vitest';
import { combosFor, comboText, countKakuroSolutions, kakuroLogicSolve, withSums } from '../../grids/kakuro';
import type { KakuroLayout } from '../../grids/kakuro';
import { kakuroBruteForce } from '../../grids/kakuroCheck';

const sets = (len: number, sum: number) => combosFor(len, sum).map(comboText);

describe('the combination table', () => {
  it('totals with one way to make them', () => {
    // two cells: 3 = 1 + 2, 4 = 1 + 3, 16 = 7 + 9, 17 = 8 + 9
    expect(sets(2, 3)).toEqual(['1 + 2']);
    expect(sets(2, 4)).toEqual(['1 + 3']);
    expect(sets(2, 16)).toEqual(['7 + 9']);
    expect(sets(2, 17)).toEqual(['8 + 9']);
    // three cells: 6 = 1 + 2 + 3, 7 = 1 + 2 + 4, 23 = 6 + 8 + 9, 24 = 7 + 8 + 9; four cells: 10 and 30
    expect(sets(3, 6)).toEqual(['1 + 2 + 3']);
    expect(sets(3, 7)).toEqual(['1 + 2 + 4']);
    expect(sets(3, 23)).toEqual(['6 + 8 + 9']);
    expect(sets(3, 24)).toEqual(['7 + 8 + 9']);
    expect(sets(4, 10)).toEqual(['1 + 2 + 3 + 4']);
    expect(sets(4, 30)).toEqual(['6 + 7 + 8 + 9']);
    // all nine digits make 45
    expect(sets(9, 45)).toEqual(['1 + 2 + 3 + 4 + 5 + 6 + 7 + 8 + 9']);
  });

  it('10 in two cells has four ways (no 5 + 5: a run never repeats a digit); 18 in two has none', () => {
    expect(sets(2, 10).sort()).toEqual(['1 + 9', '2 + 8', '3 + 7', '4 + 6']);
    expect(sets(2, 18)).toEqual([]);
    expect(sets(2, 2)).toEqual([]);
  });
});

describe('a 2 × 2 kakuro solved by hand', () => {
  // . clue  clue        R1: black, down 9 over column 2, down 11 over column 3
  // 3  [ ]  [ ]         R2: across 3  → 1 + 2
  // 17 [ ]  [ ]         R3: across 17 → 8 + 9
  // Column 2 must make 9 from {1,2} and {8,9}: only 1 + 8. So R2 = 1 2 and R3 = 8 9; column 3 is 2 + 9 = 11. ✓
  const L: KakuroLayout = { rows: 3, cols: 3, white: [false, false, false, false, true, true, false, true, true] };
  const solved = [0, 0, 0, 0, 1, 2, 0, 8, 9];

  it('has exactly the hand-found answer, by the solver, the counter and the brute force', () => {
    const runs = withSums(L, solved);
    expect(runs.map((r) => `${r.dir} ${r.sum}`).sort()).toEqual(['across 17', 'across 3', 'down 11', 'down 9']);
    const logic = kakuroLogicSolve(L, runs, new Set(['combo', 'naked']));
    expect(logic.solved).toBe(true);
    expect(logic.grid).toEqual(solved);
    expect(countKakuroSolutions(L, runs).count).toBe(1);
    const brute = kakuroBruteForce(3, 3, [{ cell: 0 }, { cell: 1, down: 9 }, { cell: 2, down: 11 }, { cell: 3, across: 3 }, { cell: 6, across: 17 }]);
    expect(brute).toEqual([solved]);
  });

  it('with both columns making 10 the rectangle can be swapped: two answers', () => {
    // 1 2 / 9 8 and 2 1 / 8 9 both give across 3 and 17, down 10 and 10
    const clues = [{ cell: 0 }, { cell: 1, down: 10 }, { cell: 2, down: 10 }, { cell: 3, across: 3 }, { cell: 6, across: 17 }];
    const brute = kakuroBruteForce(3, 3, clues);
    expect(brute.map((g) => g.join(''))).toEqual(expect.arrayContaining(['000012098', '000021089']));
    expect(brute).toHaveLength(2);
    expect(countKakuroSolutions(L, withSums(L, [0, 0, 0, 0, 1, 2, 0, 9, 8])).count).toBe(2);
  });
});
