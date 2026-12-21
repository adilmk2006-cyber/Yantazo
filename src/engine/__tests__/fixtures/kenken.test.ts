/**
 * Hand-checked fixtures for W3 `wing.kenken`. Every grid was worked on paper
 * first; the working is written next to it. The tests require the
 * generation-time solvers (`grids/kenken.ts`) AND the verifier's independent
 * cage-by-cage search (`grids/kenkenCheck.ts`) to agree with the hand result,
 * and the technique grader to need what the working needed.
 *
 * Cells are R(row)C(column), 1-based; cage cells are row-major indices.
 */
import { describe, expect, it } from 'vitest';
import { cageTuples, comboText, countKenSolutions, kenLogicSolve, KEN_TIER_TECHS } from '../../grids/kenken';
import type { KenCage, KenTech } from '../../grids/kenken';
import { kenBruteForce } from '../../grids/kenkenCheck';
import { gridConflicts } from '../../grids/entry';

const T = (k: 1 | 2 | 3 | 4) => new Set<KenTech>(KEN_TIER_TECHS[k]);
const grid = (rows: string) => rows.split('/').flatMap((r) => r.split('').map(Number));
const sorted = (xs: number[][]) => xs.map((t) => t.join('')).sort();

describe('cage combinations', () => {
  it('6× in a 2-cell cage of a 4×4 grid must be {2,3}; a 6×6 grid also allows {1,6}', () => {
    // two numbers from 1–4 with product 6: only 2 × 3 (6 itself is too big)
    expect(sorted(cageTuples({ cells: [0, 1], target: 6, op: '×' }, 4))).toEqual(['23', '32']);
    expect(sorted(cageTuples({ cells: [0, 1], target: 6, op: '×' }, 6))).toEqual(['16', '23', '32', '61']);
  });

  it('− and ÷ pairs, a repeat across an L, and a hidden operation', () => {
    // 2− in a 3×3 grid: only 3 − 1
    expect(sorted(cageTuples({ cells: [0, 3], target: 2, op: '-' }, 3))).toEqual(['13', '31']);
    // 3÷ in a 6×6 grid: 3 ÷ 1 and 6 ÷ 2
    expect(sorted(cageTuples({ cells: [0, 1], target: 3, op: '÷' }, 6))).toEqual(['13', '26', '31', '62']);
    // 4× on the L R1C1, R1C2, R2C1 (4×4): a repeated number can only sit on R1C2 and R2C1, the two
    // cells that share no line — so 1·1·4 means R1C1 = 4 and 1·2·2 means R1C1 = 1
    expect(sorted(cageTuples({ cells: [0, 1, 4], target: 4, op: '×' }, 4))).toEqual(['122', '411']);
    // a hidden 6 on two cells of a 4×4 grid: 2 + 4 or 2 × 3 (no difference or quotient of 6 fits)
    expect(sorted(cageTuples({ cells: [0, 1], target: 6, op: '?' }, 4))).toEqual(['23', '24', '32', '42']);
  });
});

describe('how a combination is narrated', () => {
  it('names the operation, larger number first for − and ÷, and both ways when operations are hidden', () => {
    expect(comboText([3, 2], { cells: [0, 1], target: 6, op: '×' })).toBe('2 × 3');
    expect(comboText([1, 5], { cells: [0, 1], target: 4, op: '-' })).toBe('5 − 1');
    // hidden 6 on three cells: 1 + 2 + 3 and 1 × 2 × 3 both work; 1 · 1 · 6 only as a product
    expect(comboText([3, 1, 2], { cells: [0, 1, 6], target: 6, op: '?' })).toBe('1 + 2 + 3 (also 1 × 2 × 3)');
    expect(comboText([1, 6, 1], { cells: [0, 1, 6], target: 6, op: '?' })).toBe('1 × 1 × 6');
    // hidden 2 on a pair 2 and 4: 4 − 2 and 4 ÷ 2
    expect(comboText([2, 4], { cells: [0, 1], target: 2, op: '?' })).toBe('4 − 2 (also 4 ÷ 2)');
  });
});

describe('fixture 1 — 3×3 with + and − (tier-1 shape)', () => {
  /*
   * Cages: 3+ on R1C1–R1C2, 2− on R1C3–R2C3, 5+ on R2C1–R3C1, 2− on R2C2–R3C2, and R3C3 = 2.
   * Working: R3C3 = 2. 3+ in a row can only be 1 + 2, so R1C3 = 3. 2− with a 3 → R2C3 = 1
   *   (5 is too big). 5+ in column 1 can only be 2 + 3, so R1C1 = 1 and R1C2 = 2. Row 3
   *   already has 2 → R3C1 = 3, R2C1 = 2; then R3C2 = 1 and R2C2 = 3 (3 − 1 = 2 ✓).
   * Result 123 / 231 / 312.
   */
  const cages: KenCage[] = [
    { cells: [0, 1], target: 3, op: '+' },
    { cells: [2, 5], target: 2, op: '-' },
    { cells: [3, 6], target: 5, op: '+' },
    { cells: [4, 7], target: 2, op: '-' },
    { cells: [8], target: 2, op: '=' },
  ];
  const want = grid('123/231/312');

  it('both solvers find exactly the hand solution', () => {
    expect(countKenSolutions(3, cages)).toBe(1);
    expect(kenBruteForce(3, cages, 3)).toEqual([want]);
  });

  it('cage combinations and singles finish it', () => {
    const r = kenLogicSolve(3, cages, T(1));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect(r.steps[0].text).toBe('R3C3 is a one-cell cage: it is 2.');
    expect(r.steps.map((s) => s.text)).toContain('The 3+ cage on R1C1 and R1C2 can only be 1 + 2, so R1C1 and R1C2 are not 3.');
  });
});

describe('fixture 2 — 4×4 with × and ÷', () => {
  /*
   * Cages: 16× on R1C1, R1C2, R2C1 · 2× on R1C3–R2C3 · 6× on R1C4–R2C4 · R2C2 = 3 ·
   *   R3C2 = 1 · 7+ on R3C1, R4C1, R4C2 · 7+ on R3C3–R4C3 · 4÷ on R3C4–R4C4.
   * Working: R2C2 = 3, R3C2 = 1. 4÷ in 1–4 is only 4 ÷ 1, and row 3 has its 1 → R3C4 = 4,
   *   R4C4 = 1. Column 4 then leaves R2C4 = 2 (row 2 has 3) and R1C4 = 3. 16× on the L:
   *   1·4·4 with both 4s on R1C2 and R2C1 (the only two cells that share no line) or
   *   2·2·4 with both 2s there — but row 2 already has a 2 — so R1C1 = 1, R1C2 = R2C1 = 4.
   *   Singles: R1C3 = 2, R2C3 = 1, R3C3 = 3, R4C3 = 4, R4C2 = 2, R3C1 = 2, R4C1 = 3.
   * Result 1423 / 4312 / 2134 / 3241 (7+ = 3 + 4 and 2 + 3 + 2 ✓, 2× = 2 · 1 ✓, 6× = 3 · 2 ✓).
   */
  // (the solver scans cages in this order, so the narrated path follows the working below)
  const cages: KenCage[] = [
    { cells: [11, 15], target: 4, op: '÷' },
    { cells: [9], target: 1, op: '=' },
    { cells: [0, 1, 4], target: 16, op: '×' },
    { cells: [10, 14], target: 7, op: '+' },
    { cells: [8, 12, 13], target: 7, op: '+' },
    { cells: [2, 6], target: 2, op: '×' },
    { cells: [5], target: 3, op: '=' },
    { cells: [3, 7], target: 6, op: '×' },
  ];
  const want = grid('1423/4312/2134/3241');

  it('both solvers find exactly the hand solution', () => {
    expect(countKenSolutions(4, cages)).toBe(1);
    expect(kenBruteForce(4, cages, 3)).toEqual([want]);
  });

  it('the narrated path matches the working', () => {
    const r = kenLogicSolve(4, cages, T(1));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    const texts = r.steps.map((s) => s.text);
    expect(texts).toContain('The 4÷ cage on R3C4 and R4C4 can only be 4 ÷ 1, so R3C4 is 4 and R4C4 is 1.');
    expect(texts).toContain('The 16× cage on R1C1, R1C2 and R2C1 can only be 1 × 4 × 4, so R1C1 is 1, R1C2 is 4 and R2C1 is 4.');
  });
});

describe('fixture 3 — 4×4 with hidden operations', () => {
  /*
   * Cages (targets only): 3 on R1C3, R1C4, R2C4 · 7 on R1C2–R2C2 · 2 on R1C1–R2C1 ·
   *   1 on R2C3–R3C3 · 6 on R3C1, R3C2, R4C1 · 32 on R3C4, R4C2, R4C3, R4C4.
   * Working: the 3 on three cells cannot be a sum (1 + 1 + 1 would put two 1s in row 1), so
   *   it is 1 · 1 · 3 with the 1s on R1C3 and R2C4 (the only pair sharing no line): R1C4 = 3.
   *   7 on two cells can only be 3 + 4 (7 is prime and > 4) and row 1 has 3 → R1C2 = 4,
   *   R2C2 = 3. Singles: R1C1 = 2, R2C1 = 4, R2C3 = 2. 32 on four cells is too big for a sum:
   *   1·2·4·4 or 2·2·2·4; three 2s cannot fit (three of the cells share row 4), so 1·2·4·4 with
   *   the two 4s on R3C4 and one of R4C2/R4C3. Column 4 already has 3 and 1 → R3C4 = 4,
   *   R4C4 = 2, and column 2 has its 4 → R4C2 = 1, R4C3 = 4. Singles: R3C2 = 2, R3C3 = 3,
   *   R4C1 = 3, R3C1 = 1. Checks: 6 = 1 + 2 + 3 = 1 · 2 · 3, 2 = 4 − 2 = 4 ÷ 2, 1 = 3 − 2.
   * Result 2413 / 4321 / 1234 / 3142.
   */
  const cages: KenCage[] = [
    { cells: [2, 3, 7], target: 3, op: '?' },
    { cells: [1, 5], target: 7, op: '?' },
    { cells: [0, 4], target: 2, op: '?' },
    { cells: [6, 10], target: 1, op: '?' },
    { cells: [8, 9, 12], target: 6, op: '?' },
    { cells: [11, 13, 14, 15], target: 32, op: '?' },
  ];
  const want = grid('2413/4321/1234/3142');

  it('both solvers find exactly the hand solution', () => {
    expect(countKenSolutions(4, cages)).toBe(1);
    expect(kenBruteForce(4, cages, 3)).toEqual([want]);
  });

  it('the narrated path matches the working', () => {
    const r = kenLogicSolve(4, cages, T(2));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect(r.steps[0].text).toBe('The cage marked 3 on R1C3, R1C4 and R2C4 can only be 1 × 1 × 3, so R1C3 is 1, R1C4 is 3 and R2C4 is 1.');
    expect(r.steps[1].text).toBe('The cage marked 7 on R1C2 and R2C2 can only be 3 + 4, so R1C2 is 4 and R2C2 is 3.');
  });
});

describe('fixture 4 — needs "a number every option must hold"', () => {
  /*
   * Cages: 3− on R1C1–R2C1 · 6+ on R1C2, R1C3, R2C2 · 24× on R1C4, R2C3, R2C4 · R4C3 = 4 ·
   *   18× on R3C1, R4C1, R4C2 · 8× on R3C2, R3C3, R3C4, R4C4.
   * Working: R4C3 = 4. 18× is 2·3·3 with the 3s on R3C1 and R4C2 (sharing no line):
   *   R4C1 = 2. Row 4 → R4C4 = 1. 24× is 2·3·4 (no 1 fits: 24 needs two numbers ≤ 4 with
   *   product 24), so R2C3 ≠ 1. 6+ is 1 + 2 + 3 or 1 + 1 + 4 → R1C3 ≠ 2, R2C2 ≠ 4.
   *   Here no single and no cage moves (checked cell by cell: every empty cell keeps 2–3
   *   options, every missing number keeps two places, the 8× and 3− cages lose nothing).
   *   But R2C3 is 2 or 3, so every option of 24× puts its 4 in R1C4 or R2C4 — column 4 —
   *   and R3C4 (2 or 4) is 2. Singles finish: R3C3 = 1, R1C3 = 3, R1C4 = 4, R2C3 = 2,
   *   R2C4 = 3, R3C2 = 4, R1C1 = 1, R1C2 = 2, R2C1 = 4, R2C2 = 1.
   * Result 1234 / 4123 / 3412 / 2341.
   */
  // (cage order as scanned; with the 6+ cage first the solver would find another sound "must"
  // step — every option of 6+ puts a 1 in column 2 — which a later test checks too)
  const cages: KenCage[] = [
    { cells: [8, 12, 13], target: 18, op: '×' },
    { cells: [3, 6, 7], target: 24, op: '×' },
    { cells: [14], target: 4, op: '=' },
    { cells: [1, 2, 5], target: 6, op: '+' },
    { cells: [9, 10, 11, 15], target: 8, op: '×' },
    { cells: [0, 4], target: 3, op: '-' },
  ];
  const want = grid('1234/4123/3412/2341');

  it('both solvers find exactly the hand solution', () => {
    expect(countKenSolutions(4, cages)).toBe(1);
    expect(kenBruteForce(4, cages, 3)).toEqual([want]);
  });

  it('stalls without the rule and finishes with it', () => {
    expect(kenLogicSolve(4, cages, T(1)).solved).toBe(false);
    const r = kenLogicSolve(4, cages, T(2));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect(r.steps.find((s) => s.tech === 'must')!.text).toBe('Every option for the 24× cage on R1C4, R2C3 and R2C4 puts a 4 in column 4, so R3C4 is 2.');
  });

  it('scanning the 6+ cage first finds the other sound "must" step and still reaches the same grid', () => {
    // 6+ is 1 + 2 + 3 (R1C3 = 3, R1C2/R2C2 = 1 and 2) or 4 + 1 + 1 (R2C2 = 1): a 1 in column 2 either way
    const other = [cages[3], ...cages.filter((_, k) => k !== 3)];
    const r = kenLogicSolve(4, other, T(2));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect(r.steps.find((s) => s.tech === 'must')!.text).toBe('Every option for the 6+ cage on R1C2, R1C3 and R2C2 puts a 1 in column 2, so R3C2 is not 1.');
  });
});

describe('fixture 5 — a layout with four solutions', () => {
  /*
   * Solution 2314 / 3421 / 1243 / 4132 with 6× R1C1–R1C2, 4× R1C3–R1C4, 3÷ R2C1–R3C1,
   * 2÷ R2C2–R2C3, 2− R2C4–R3C4, 8× R3C2–R3C3, 5+ R4C1–R4C2, 1− R4C3–R4C4 (all true).
   * By hand: rows 1 and 4 are forced (2 3 1 4 and 4 1 3 2), but the middle 2×2 of {2,4}
   * (R2C2, R2C3, R3C2, R3C3) and the outer {1,3} cells (R2C1, R2C4, R3C1, R3C4) can each be
   * flipped without breaking a cage — 2÷ and 8× hold for 2 and 4 in either order, 3÷ and 2−
   * for 1 and 3 — so 2 × 2 = 4 grids. A generator must reject it.
   */
  const cages: KenCage[] = [
    { cells: [0, 1], target: 6, op: '×' },
    { cells: [2, 3], target: 4, op: '×' },
    { cells: [4, 8], target: 3, op: '÷' },
    { cells: [5, 6], target: 2, op: '÷' },
    { cells: [7, 11], target: 2, op: '-' },
    { cells: [9, 10], target: 8, op: '×' },
    { cells: [12, 13], target: 5, op: '+' },
    { cells: [14, 15], target: 1, op: '-' },
  ];

  it('both solvers count the four grids', () => {
    expect(countKenSolutions(4, cages, 10)).toBe(4);
    const sols = kenBruteForce(4, cages, 10);
    expect(sols).toHaveLength(4);
    for (const g of ['2314/3421/1243/4132', '2314/3241/1423/4132', '2314/1423/3241/4132', '2314/1243/3421/4132']) expect(sols).toContainEqual(grid(g));
  });
});

describe('conflict aid — cage arithmetic, judged only from the board', () => {
  const ix = {
    type: 'grid-entry' as const,
    rows: 3,
    cols: 3,
    symbols: ['1', '2', '3'],
    keys: ['1', '2', '3'],
    symbolNames: ['1', '2', '3'],
    givens: new Array<string | null>(9).fill(null),
    cages: [
      { cells: [0, 1], label: '3+' },
      { cells: [2, 5], label: '2−' },
      { cells: [3, 6], label: '6' }, // hidden operation
      { cells: [8], label: '2' },
    ],
    cageRule: 'arith' as const,
  };
  it('flags full cages that miss their target, never partial ones', () => {
    const b: (string | null)[] = new Array(9).fill(null);
    b[0] = '2';
    expect([...gridConflicts(ix, b)]).toEqual([]); // 3+ not full yet
    b[1] = '2'; // 2 + 2 = 4 ≠ 3
    expect([...gridConflicts(ix, b)].sort()).toEqual([0, 1]);
    b[1] = '1';
    b[2] = '3';
    b[5] = '2'; // 3 − 2 = 1 ≠ 2
    expect([...gridConflicts(ix, b)].sort()).toEqual([2, 5]);
    b[5] = '1';
    b[3] = '2';
    b[6] = '3'; // hidden 6: 2 × 3 ✓
    b[8] = '1'; // one-cell 2 holding 1
    expect([...gridConflicts(ix, b)].sort()).toEqual([8]);
  });
});
