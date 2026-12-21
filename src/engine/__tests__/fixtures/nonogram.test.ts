/**
 * Hand-checked fixtures for W4 `wing.nonogram`. Every case was worked on
 * paper first; the working is written next to it. The tests require the
 * generation-time solvers (`grids/nonogram.ts`) AND the verifier's
 * independent row-pattern enumeration (`grids/nonogramCheck.ts`) to agree.
 *
 * Line cells: 0 unknown, 1 filled, 2 empty. Pictures: '#' filled.
 */
import { describe, expect, it } from 'vitest';
import { countNonoSolutions, nonoLogicSolve, picClues, runsOf, solveLine } from '../../grids/nonogram';
import type { Cell } from '../../grids/nonogram';
import { nonoBruteForce } from '../../grids/nonogramCheck';
import { PIXEL_ART } from '../../content/pixelart';

const pic = (rows: string[]) => rows.join('').split('').map((c) => c === '#');
const L = (s: string) => s.split('').map((c) => (c === '#' ? 1 : c === '.' ? 2 : 0)) as Cell[];
const show = (cells: Cell[] | null) => (cells ? cells.map((c) => (c === 1 ? '#' : c === 2 ? '.' : '?')).join('') : null);

describe('line logic', () => {
  it('overlap: a 4 in 5 cells covers the middle three wherever it sits', () => {
    // starts at C1 (C1–C4) or C2 (C2–C5): C2–C4 are filled either way
    expect(show(solveLine([4], L('?????')))).toBe('?###?');
  });
  it('an exact fit: 2 2 in 5 cells has one layout', () => {
    expect(show(solveLine([2, 2], L('?????')))).toBe('##.##');
  });
  it('simple spaces: a 1 already placed empties the rest of the line', () => {
    expect(show(solveLine([1], L('??#??')))).toBe('..#..');
  });
  it('simple boxes: a known filled cell anchors the block', () => {
    // 3 must cover C2: C1–C3 or C2–C4 → C2, C3 filled, C5 can never be reached
    expect(show(solveLine([3], L('?#???')))).toBe('?##?.');
    // with C1 crossed out: C2–C4 or C3–C5 → C3, C4 filled
    expect(show(solveLine([3], L('.????')))).toBe('.?##?');
  });
  it('a 0 empties the line, and an impossible line is reported', () => {
    expect(show(solveLine([], L('????')))).toBe('....');
    expect(solveLine([3], L('?.?'))).toBeNull();
    expect(solveLine([1, 1], L('##??'))).toBeNull();
  });
  it('runs are read left to right', () => {
    expect(runsOf(pic(['#.##..###']))).toEqual([1, 2, 3]);
    expect(runsOf(pic(['.....']))).toEqual([]);
  });
});

describe('fixture 1 — a 5×5 heart, line by line', () => {
  /*
   * .#.#. / ##### / ##### / .###. / ..#..   rows 1 1, 5, 5, 3, 1; columns 2, 4, 4, 4, 2.
   * Working: rows 2 and 3 (5) are full. Columns 2–4 (4 in 5) overlap on R2–R4.
   *   Row 4 (3): C2–C4 are filled, so C1 and C5 are empty. Columns 1 and 5 (2): R2–R3
   *   already make the run, so R1, R4, R5 are empty. Row 1 (1 1): C1, C5 empty → the
   *   two 1s can only be C2 and C4, so C3 is empty. Columns 2 and 4: the 4 starts at R1 →
   *   R5 empty. Column 3: R1 empty → R2–R5 → R5 filled. Row 5 (1): C3. Done.
   */
  const heart = pic(['.#.#.', '#####', '#####', '.###.', '..#..']);
  const clues = picClues(heart, 5, 5);

  it('the clues are as worked out', () => {
    expect(clues.rows).toEqual([[1, 1], [5], [5], [3], [1]]);
    expect(clues.cols).toEqual([[2], [4], [4], [4], [2]]);
  });

  it('both solvers find exactly the heart; line logic alone finishes it', () => {
    expect(countNonoSolutions(5, 5, clues)).toBe(1);
    expect(nonoBruteForce(clues.rows, clues.cols, 3)).toEqual([heart]);
    const r = nonoLogicSolve(5, 5, clues, false);
    expect(r.solved).toBe(true);
    expect(r.state.map((c) => c === 1)).toEqual(heart);
    expect(r.steps[0].text).toBe('Row 2 (5): C1–C5 are filled.');
    // the solver visits lines in index order, so its path differs from the working above, but
    // the decisive row-1 deduction is the same
    expect(r.steps.map((s) => s.text)).toContain('Row 1 (1 1): C2, C4 are filled; C3 is empty.');
  });
});

describe('fixture 2 — two diagonal 2×2 pictures share their clues', () => {
  /*
   * #. / .#  and  .# / #.  both have rows 1, 1 and columns 1, 1: the classic ambiguity.
   */
  it('both solvers count two', () => {
    const clues = { rows: [[1], [1]], cols: [[1], [1]] };
    expect(countNonoSolutions(2, 2, clues, 5)).toBe(2);
    const sols = nonoBruteForce(clues.rows, clues.cols, 5);
    expect(sols).toHaveLength(2);
    expect(sols).toContainEqual([true, false, false, true]);
    expect(sols).toContainEqual([false, true, true, false]);
    expect(nonoLogicSolve(2, 2, clues, true).solved).toBe(false);
  });
});

describe('fixture 3 — a 5×5 that needs a what-if', () => {
  /*
   * #..#. / .#.#. / ##### / .#.## / .##..   rows 1 1, 1 1, 5, 1 2, 2; columns 1 1, 4, 1 1, 4, 2.
   * Working: row 3 full. Row 4 (1 2): C4 in every layout. Column 1 (1 1): R2, R4 empty
   *   (they touch R3's 1). Row 4: with C1 empty only 1 at C2 and 2 at C4–C5 fit. Columns 2
   *   and 4 (4): R3–R4 filled → R2 filled. Row 2 (1 1): C2 and C4 → C1, C3, C5 empty.
   *   Column 5 (2): R3–R4 → R1, R5 empty. Here line logic stalls: rows 1 and 5 and every
   *   column still have two layouts.
   *   What if R1C1 were empty? Column 1's other 1 would be R5; row 5's 2 would be C1–C2;
   *   row 1's two 1s would be C2 and C4 — column 2 would then hold R1–R5, five cells
   *   against its 4. So R1C1 is filled, and lines finish it: R1C2 empty, R5C1 empty,
   *   R5C3 filled, R5C2 filled, R5C4 empty, R1C3 empty, R1C4 filled.
   */
  const p = pic(['#..#.', '.#.#.', '#####', '.#.##', '.##..']);
  const clues = picClues(p, 5, 5);

  it('both solvers find exactly this picture', () => {
    expect(countNonoSolutions(5, 5, clues)).toBe(1);
    expect(nonoBruteForce(clues.rows, clues.cols, 3)).toEqual([p]);
  });

  it('line logic stalls with rows 1 and 5 open; the what-if on R1C1 finishes it', () => {
    const lines = nonoLogicSolve(5, 5, clues, false);
    expect(lines.solved).toBe(false);
    const open = lines.state.map((c, i) => (c === 0 ? i : -1)).filter((i) => i >= 0);
    expect(open).toEqual([0, 1, 2, 3, 20, 21, 22, 23]);
    const r = nonoLogicSolve(5, 5, clues, true);
    expect(r.solved).toBe(true);
    expect(r.state.map((c) => c === 1)).toEqual(p);
    expect(r.steps.find((s) => s.tech === 'probe')!.text).toMatch(/^Suppose R1C1 were empty: then .+\. So R1C1 is filled\.$/);
  });
});

describe('the drawn picture pool', () => {
  const tierOf = (r: number, c: number) => (r === 5 ? 1 : r === 7 ? 2 : r === 10 && c === 10 ? 3 : 4);

  it('has at least 60 original pictures, well formed, with distinct ids', () => {
    expect(PIXEL_ART.length).toBeGreaterThanOrEqual(60);
    expect(new Set(PIXEL_ART.map((a) => a.id)).size).toBe(PIXEL_ART.length);
    for (const a of PIXEL_ART) {
      expect(a.rows.every((r) => r.length === a.rows[0].length && /^[#.]+$/.test(r)), a.id).toBe(true);
      expect([5, 7, 10, 12, 15]).toContain(a.rows.length);
      expect(a.name).toMatch(/^(a|an|the) /);
    }
    // a mirrored letter is not that letter
    for (const a of PIXEL_ART.filter((x) => x.name.startsWith('the letter'))) expect(a.mirror, a.id).toBe(false);
    const perTier = [1, 2, 3, 4].map((t) => PIXEL_ART.filter((a) => tierOf(a.rows.length, a.rows[0].length) === t).length);
    expect(Math.min(...perTier)).toBeGreaterThanOrEqual(12);
  });

  it('every picture is unique, and tiers 1–3 fall to line logic alone (tier 4 may need a what-if)', () => {
    for (const a of PIXEL_ART) {
      const R = a.rows.length;
      const C = a.rows[0].length;
      const clues = picClues(pic(a.rows), R, C);
      expect(countNonoSolutions(R, C, clues), a.id).toBe(1);
      expect(nonoBruteForce(clues.rows, clues.cols, 2).length, a.id).toBe(1);
      expect(nonoLogicSolve(R, C, clues, tierOf(R, C) === 4).solved, a.id).toBe(true);
    }
  });
});
