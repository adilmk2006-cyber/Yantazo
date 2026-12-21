/**
 * Hand-checked fixtures for W1 `wing.sudoku`. Every grid below was solved on
 * paper first; the working is written next to it. The tests then require the
 * generation-time solvers (`grids/sudoku.ts`) AND the verifier's independent
 * brute force (`grids/sudokuCheck.ts`) to agree with the hand result, and the
 * technique grader to need exactly the technique the working needed.
 *
 * Cells are R(row)C(column), 1-based; arrays are row by row, 0 = empty.
 */
import { describe, expect, it } from 'vitest';
import { countSolutions, logicSolve, specFor, TIER_TECHS, unitsFor } from '../../grids/sudoku';
import type { Tech } from '../../grids/sudoku';
import { bruteForceSolutions } from '../../grids/sudokuCheck';
import { gridConflicts } from '../../grids/entry';
import { narrate } from '../../generators/wing/sudoku';

const T = (...t: Tech[]) => new Set<Tech>(t);

/*
 * A valid 4×4 solution (2×2 boxes):   1 2 | 3 4
 *                                     3 4 | 1 2
 *                                     ----+----
 *                                     2 1 | 4 3
 *                                     4 3 | 2 1
 * Rows, columns (1324, 2413, 3142, 4231) and boxes (1234, 3412, 2143, 4321) all hold 1–4.
 */
const S = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];

describe('fixture 1 — 4×4 classic, naked singles only (tier-1 shape)', () => {
  /*
   * Givens:  1 . . 4
   *          . 4 1 .
   *          2 . 4 .
   *          . 3 . 1
   * Working (each cell's row, column and box already hold three values):
   *   R1C2: row {1,4} col {4,3} box {1,4}        → 2
   *   R1C3: row {1,2,4} col {1,4} box {4,1}      → 3
   *   R2C1: row {4,1} col {1,2} box {1,2,4}      → 3
   *   R2C4: row {3,4,1}                          → 2
   *   R3C2: row {2,4} col {2,4,3}                → 1
   *   R3C4: row {2,1,4}                          → 3
   *   R4C1: row {3,1} col {1,3,2}                → 4
   *   R4C3: row {4,3,1}                          → 2      → the grid S.
   */
  const givens = [1, 0, 0, 4, 0, 4, 1, 0, 2, 0, 4, 0, 0, 3, 0, 1];
  const spec = specFor(4);

  it('both solvers find exactly the hand solution', () => {
    expect(countSolutions(spec, givens)).toBe(1);
    expect(bruteForceSolutions({ ...spec }, givens, 3)).toEqual([S]);
  });

  it('naked singles alone finish it, matching the working', () => {
    const r = logicSolve(spec, givens, T('naked'));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(S);
    expect([...r.used]).toEqual(['naked']);
    expect(r.steps).toHaveLength(8);
    expect(r.steps.map((s) => s.text)).toContain('R1C2 must be 2: every other value already appears in its row, column or box (naked single).');
  });
});

/*
 * A valid 4×4 DIAGONAL solution:   1 2 | 3 4
 *                                  3 4 | 1 2
 *                                  ----+----
 *                                  4 3 | 2 1
 *                                  2 1 | 4 3
 * Main diagonal R1C1,R2C2,R3C3,R4C4 = 1,4,2,3; anti-diagonal R1C4,R2C3,R3C2,R4C1 = 4,1,3,2.
 */
const D = [1, 2, 3, 4, 3, 4, 1, 2, 4, 3, 2, 1, 2, 1, 4, 3];

describe('fixture 2 — 4×4 diagonal, needs a hidden single', () => {
  /*
   * Givens:  . . 3 .
   *          3 . . 2
   *          4 . . .
   *          . . . .
   * Start: no naked single — every empty cell still has two or more options:
   *   R1C1 {1,2} R1C2 {1,2,4} R1C4 {1,4} R2C2 {1,4} R2C3 {1,4} R3C2 {1,2,3}
   *   R3C3 {1,2} R3C4 {1,3}   R4C1 {1,2} R4C2 {1,2,3} R4C3 {1,2,4} R4C4 {1,3,4}
   * Hidden singles: on the main diagonal only R4C4 can take 3 (R1C1 {1,2},
   *   R2C2 {1,4}, R3C3 {1,2}); on the anti-diagonal only R3C2 can take 3
   *   (R1C4 {1,4}, R2C3 {1,4}, R4C1 {1,2}).
   * Then singles: R3C4 = 1, R3C3 = 2, R4C3 = 4, R1C1 = 1 (diagonal holds 2,3),
   *   R2C2 = 4, R1C2 = 2, R1C4 = 4, R2C3 = 1, R4C1 = 2, R4C2 = 1 → the grid D.
   * Without the diagonal rule the givens allow several grids.
   */
  const givens = [0, 0, 3, 0, 3, 0, 0, 2, 4, 0, 0, 0, 0, 0, 0, 0];
  const spec = specFor(4, { diagonal: true });

  it('is unique only with the diagonal rule', () => {
    expect(countSolutions(spec, givens)).toBe(1);
    expect(bruteForceSolutions({ ...spec }, givens, 3)).toEqual([D]);
    expect(bruteForceSolutions({ ...specFor(4) }, givens, 3).length).toBeGreaterThan(1);
  });

  it('naked singles stall; a hidden single on a diagonal unlocks it', () => {
    expect(logicSolve(spec, givens, T('naked')).solved).toBe(false);
    const r = logicSolve(spec, givens, T('naked', 'hidden'));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(D);
    const first = r.steps[0];
    expect(first.tech).toBe('hidden');
    // the first deduction is one of the two found by hand
    expect([12 + 3, 8 + 1]).toContain(first.placed[0]);
    expect(first.text).toMatch(/diagonal/);
  });
});

describe('fixture 3 — 4×4 killer-lite, needs a cage deduction', () => {
  /*
   * Solution S with cages:  [R1C1 R1C2] = 3, [R1C3 R1C4] = 7,
   *                         [R3C3 R4C3] = 6, [R3C4 R4C4] = 4.
   * Givens: R3C1 = 2, R4C2 = 3 (everything else empty).
   * Working:
   *   cage 3 can only be 1+2; column 1 already has 2 → R1C1 = 1, R1C2 = 2.
   *   cage 7 can only be 3+4.  cage 6 can only be 2+4 (3+3 repeats, 1+5 is out
   *   of range); row 3 has 2 → R3C3 = 4, R4C3 = 2.  cage 4 can only be 1+3;
   *   row 4 has 3 → R4C4 = 1, R3C4 = 3.  Row 3: R3C2 = 1.  Column 1 holds 1, 2
   *   → R2C1, R4C1 ∈ {3,4}; row 4 has 3 → R4C1 = 4, R2C1 = 3, R2C2 = 4.
   *   Column 3 has 4 → R1C3 = 3, R1C4 = 4; then R2C3 = 1, R2C4 = 2 → the grid S.
   * Without the cages the two givens allow 24 grids.
   */
  const cages = [
    { cells: [0, 1], sum: 3 },
    { cells: [2, 3], sum: 7 },
    { cells: [10, 14], sum: 6 },
    { cells: [11, 15], sum: 4 },
  ];
  const givens = [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 3, 0, 0];
  const spec = specFor(4, { cages });

  it('the cages make it unique', () => {
    expect(countSolutions(spec, givens)).toBe(1);
    expect(bruteForceSolutions({ ...spec }, givens, 3)).toEqual([S]);
    expect(bruteForceSolutions({ ...specFor(4) }, givens, 30)).toHaveLength(24);
  });

  it('cannot be finished without the cage rule, and is with it', () => {
    expect(logicSolve({ ...spec, cages: [] }, givens, T(...TIER_TECHS[3])).solved).toBe(false);
    const r = logicSolve(spec, givens, T(...TIER_TECHS[3], 'cage'));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(S);
    expect(r.used.has('cage')).toBe(true);
    expect(r.steps[0].text).toBe('The cage of 3 over 2 cells: R1C1 can only be 1 and R1C2 can only be 2 (cage sum).');
  });
});

describe('fixture 4 — 4×4 even cells, needs the parity rule', () => {
  /*
   * Solution S; shaded (even) cells R1C2, R1C4, R2C2.  Givens: R1C1 = 1,
   * R1C2 = 2, R3C3 = 4, R4C4 = 1.
   * Working: R1C4 is even and row 1 has 2 → 4, so R1C3 = 3.  R2C2 is even and
   *   its box has 2 → 4, so R2C1 = 3.  Row 2 needs 1, 2; column 4 has 4, 1 →
   *   R2C4 = 2, R2C3 = 1.  Column 3 → R4C3 = 2; column 4 → R3C4 = 3.  Row 3
   *   needs 1, 2 and column 1 has 1, 3 → R3C1 = 2, R3C2 = 1; row 4 → R4C1 = 4,
   *   R4C2 = 3 → the grid S.
   * Without parity there is a second grid with R2C1 = 4, R2C2 = 3 — the 3
   *   would sit in a shaded cell.
   */
  const even = [1, 3, 5];
  const givens = [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1];
  const spec = specFor(4, { even });

  it('parity removes the second grid', () => {
    expect(countSolutions(spec, givens)).toBe(1);
    expect(bruteForceSolutions({ ...spec }, givens, 3)).toEqual([S]);
    const plain = bruteForceSolutions({ ...specFor(4) }, givens, 5);
    expect(plain).toHaveLength(2);
    const other = plain.find((g) => g.some((v, i) => v !== S[i]))!;
    expect([other[4], other[5]]).toEqual([4, 3]);
  });

  it('the logic solver needs the parity step', () => {
    expect(logicSolve({ ...spec, even: [] }, givens, T('naked', 'hidden', 'pointing', 'pair')).solved).toBe(false);
    const r = logicSolve(spec, givens, T('naked', 'hidden', 'parity'));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(S);
    expect(r.used.has('parity')).toBe(true);
  });
});

describe('fixture 5 — 6×6 box geometry (3 wide × 2 tall)', () => {
  /*
   * Box ids, worked out by hand:   0 0 0 1 1 1
   *                                0 0 0 1 1 1
   *                                2 2 2 3 3 3
   *                                2 2 2 3 3 3
   *                                4 4 4 5 5 5
   *                                4 4 4 5 5 5
   * A valid 6×6 grid:   1 2 3 | 4 5 6
   *                     4 5 6 | 1 2 3
   *                     2 3 1 | 5 6 4
   *                     5 6 4 | 2 3 1
   *                     3 1 2 | 6 4 5
   *                     6 4 5 | 3 1 2
   * (columns 142536, 253614, 361425, 415263, 526341, 634152; boxes 123456,
   * 456123, 231564, 564231, 312645, 645312). The cyclic Latin square
   * 123456/234561/… keeps rows and columns but repeats 2 and 3 in the first box.
   */
  const V = [1, 2, 3, 4, 5, 6, 4, 5, 6, 1, 2, 3, 2, 3, 1, 5, 6, 4, 5, 6, 4, 2, 3, 1, 3, 1, 2, 6, 4, 5, 6, 4, 5, 3, 1, 2];
  const cyclic = Array.from({ length: 36 }, (_, i) => ((Math.floor(i / 6) + (i % 6)) % 6) + 1);
  const spec = specFor(6);

  it('box ids match the hand layout', () => {
    expect(unitsFor(spec).boxOf).toEqual([0, 0, 0, 1, 1, 1, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 4, 4, 4, 5, 5, 5]);
  });

  it('both solvers accept the valid grid and reject the cyclic square', () => {
    const holes = V.map((v, i) => (i % 7 === 0 ? 0 : v));
    expect(countSolutions(spec, holes)).toBe(1);
    expect(bruteForceSolutions({ ...spec }, holes, 2)).toEqual([V]);
    expect(countSolutions(spec, cyclic)).toBe(0);
    expect(bruteForceSolutions({ ...spec }, cyclic, 2)).toEqual([]);
  });
});

describe('conflict aid — judged only from the board', () => {
  /*
   * 4×4 with the rows, columns and boxes as groups, R1C2 shaded (even) and a
   * cage of 5 over R4C3–R4C4. Board (hand-made):   1 1 . .
   *                                                . . . .
   *                                                . . . .
   *                                                . . 4 2
   * R1C1/R1C2 repeat 1 in row 1 (both flagged); R1C2 is also odd in an even
   * cell; the cage holds 4 + 2 = 6 > 5 (both flagged). Nothing else is.
   */
  const rows = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => r * 4 + c));
  const cols = [0, 1, 2, 3].map((c) => [0, 1, 2, 3].map((r) => r * 4 + c));
  const boxes = [[0, 1, 4, 5], [2, 3, 6, 7], [8, 9, 12, 13], [10, 11, 14, 15]];
  const ix = {
    type: 'grid-entry' as const,
    rows: 4,
    cols: 4,
    symbols: ['1', '2', '3', '4'],
    keys: ['1', '2', '3', '4'],
    symbolNames: ['1', '2', '3', '4'],
    givens: new Array<string | null>(16).fill(null),
    unique: [...rows, ...cols, ...boxes],
    marks: [{ cells: [1], style: 'even' as const }],
    cages: [{ cells: [14, 15], label: '5' }],
    sumCages: true,
  };
  const board: (string | null)[] = new Array(16).fill(null);
  board[0] = '1';
  board[1] = '1';
  board[14] = '4';
  board[15] = '2';

  it('flags exactly the rule breaks', () => {
    expect([...gridConflicts(ix, board)].sort((a, b) => a - b)).toEqual([0, 1, 14, 15]);
  });

  it('a partly filled cage under its total, or a value that is merely wrong, is not flagged', () => {
    const b = board.slice();
    b[1] = '2'; // even, no repeat
    b[15] = null; // cage holds 4 so far, total 5: still possible
    b[5] = '3'; // fine by every rule on the board (whatever the solution says)
    expect([...gridConflicts(ix, b)]).toEqual([]);
    b[15] = '3'; // 4 + 3 = 7 ≠ 5 → both cage cells
    expect([...gridConflicts(ix, b)].sort((a, c) => a - c)).toEqual([14, 15]);
  });
});

describe('narrated explanation', () => {
  const step = (tech: Tech, k: number, placed = tech === 'pair' || tech === 'pointing' || tech === 'parity' ? 0 : 1) => ({ tech, text: `${tech} ${k}`, placed: placed ? [k] : [], wave: k });

  it('tier 1: the first six singles, then the rest by singles', () => {
    const steps = Array.from({ length: 9 }, (_, k) => step('naked', k));
    expect(narrate(steps, 'singles')).toEqual(['naked 0', 'naked 1', 'naked 2', 'naked 3', 'naked 4', 'naked 5', 'The remaining 3 cells follow by singles.']);
  });

  it('goes at least as far as the first key step and the last non-single step', () => {
    // a hidden single at step 8 (tier 2): narrated up to it
    const t2 = [...Array.from({ length: 8 }, (_, k) => step('naked', k)), step('hidden', 8), step('naked', 9)];
    expect(narrate(t2, 'hidden').slice(-2)).toEqual(['hidden 8', 'The remaining 1 cell follows by singles.']);
    // a pair at step 14 (tier 3): routine singles in between are summarised, the claim stays true
    const t3 = [...Array.from({ length: 6 }, (_, k) => step('naked', k)), step('pair', 6), ...Array.from({ length: 7 }, (_, k) => step(k % 2 ? 'hidden' : 'naked', 7 + k)), step('pointing', 14), step('naked', 15), step('naked', 16)];
    expect(narrate(t3, 'pair')).toEqual(['naked 0', 'naked 1', 'naked 2', 'Then 3 more cells follow by singles.', 'pair 6', 'Then 7 more cells follow by singles.', 'pointing 14', 'The remaining 2 cells follow by singles.']);
  });

  it('a long chain keeps nine lines and counts and names what follows', () => {
    const t = [step('cage', 0, 0), step('naked', 1), ...Array.from({ length: 12 }, (_, k) => step(k % 3 ? 'pointing' : 'pair', 2 + k)), step('cage', 14, 0), step('naked', 15), step('naked', 16)];
    const lines = narrate(t, 'cage');
    expect(lines).toHaveLength(10);
    expect(lines.slice(0, 2)).toEqual(['cage 0', 'naked 1']);
    // steps 0–8 are shown; 9–13 (pointing, pair, pointing, pointing, pair) and the cage at 14 follow
    expect(lines[9]).toBe('After that, 6 more deductions (pointing pairs, naked pairs and cage sums), with singles in between, fill the remaining 2 cells.');
  });

  it('never claims "by singles" for steps that are not singles', () => {
    const t = [step('parity', 0), ...Array.from({ length: 12 }, (_, k) => step('naked', k + 1)), step('cage', 13, 2), step('naked', 14)];
    const lines = narrate(t, 'cage');
    expect(lines).toContain('cage 13');
    expect(lines.at(-1)).toBe('The remaining 1 cell follows by singles.');
  });
});
