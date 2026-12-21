/**
 * Hand-checked fixtures for W2 `wing.skyscrapers`. Every grid was worked on
 * paper first; the working is written next to it. The tests require the
 * generation-time solvers (`grids/skyscrapers.ts`) AND the verifier's
 * independent brute force (`grids/skyscrapersCheck.ts`) to agree with the
 * hand result, and the technique grader to need exactly the technique the
 * working needed.
 *
 * Cells are R(row)C(column), 1-based; arrays are row by row. Clues are
 * listed per side (top/bottom by column, left/right by row), 0 = no clue.
 */
import { describe, expect, it } from 'vitest';
import { allClues, countSkySolutions, skyLogicSolve, SKY_TIER_TECHS, visibleCount } from '../../grids/skyscrapers';
import type { SkyClues, SkyTech } from '../../grids/skyscrapers';
import { skyBruteForce } from '../../grids/skyscrapersCheck';
import { gridConflicts } from '../../grids/entry';

const T = (k: 1 | 2 | 3 | 4) => new Set<SkyTech>(SKY_TIER_TECHS[k]);
const none16 = new Array<number>(16).fill(0);
const grid = (rows: string) => rows.split('/').flatMap((r) => r.split('').map(Number));

describe('visibility', () => {
  it('counts the heights seen from the front', () => {
    // 3 1 4 2 5: 3 is seen, 1 hides behind it, 4 is seen, 2 hides, 5 is seen
    expect(visibleCount([3, 1, 4, 2, 5])).toBe(3);
    expect(visibleCount([1, 2, 3, 4])).toBe(4);
    expect(visibleCount([4, 1, 2, 3])).toBe(1);
  });

  it('the brute force enumerates all 576 Latin squares of size 4 when there are no clues', () => {
    expect(skyBruteForce(4, { top: [0, 0, 0, 0], bottom: [0, 0, 0, 0], left: [0, 0, 0, 0], right: [0, 0, 0, 0] }, none16, 1000)).toHaveLength(576);
  });
});

describe('fixture A — edge rules and singles (tier-1 shape)', () => {
  /*
   * Clues: top of column 1 = 4, top of column 2 = 1, right of row 4 = 4.
   * Working: column 1 sees all 4 from the top → 1, 2, 3, 4 downwards. Row 4
   *   sees all 4 from the right → R4C4..R4C1 = 1, 2, 3, 4 (agrees: R4C1 = 4).
   *   Column 2 sees 1 from the top → R1C2 = 4.
   *   Singles: R1C3 = 3 (row 1,4; col 2) · R1C4 = 2 · R2C2 = 1 (row 2; col 4,3)
   *   · R2C3 = 4 (row 2,1; col 3,2) · R2C4 = 3 · R3C2 = 2 (row 3; col 4,1,3)
   *   · R3C3 = 1 · R3C4 = 4.
   * Result 1432 / 2143 / 3214 / 4321; every clue checks.
   */
  const clues: SkyClues = { top: [4, 1, 0, 0], bottom: [0, 0, 0, 0], left: [0, 0, 0, 0], right: [0, 0, 0, 4] };
  const want = grid('1432/2143/3214/4321');

  it('both solvers find exactly the hand solution', () => {
    expect(countSkySolutions(4, clues, none16)).toBe(1);
    expect(skyBruteForce(4, clues, none16, 3)).toEqual([want]);
  });

  it('edge rules and naked singles finish it', () => {
    const r = skyLogicSolve(4, clues, none16, T(1));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect([...r.used].sort()).toEqual(['edge', 'naked']);
    expect(r.steps.filter((s) => s.tech === 'naked')).toHaveLength(8);
  });
});

describe('fixture B — needs the height-cap rule (tier-2 shape)', () => {
  /*
   * Clues: bottom of columns 1 and 4 = 3, right of row 2 = 4.
   * Working: row 2 sees all 4 from the right → 4 3 2 1.
   *   Caps from the bottom clue 3 (a height needs two taller ones visible
   *   behind it): R4C1 ≤ 2, R4C4 ≤ 2 and R3C4 ≤ 3.
   *   R4C4 ∈ {1,2} minus column 4's 1 → 2. R3C4 ≤ 3 minus 1, 2 → 3.
   *   R4C1 ≤ 2 minus row 4's 2 → 1. Row 4: R4C2 = 4 (col 2 has 3), R4C3 = 3.
   *   R1C4 = 4. Row 3: R3C1 = 2, R3C2 = 1, R3C3 = 4. Row 1: R1C1 = 3, R1C2 = 2, R1C3 = 1.
   * Result 3214 / 4321 / 2143 / 1432. With the edge rules alone only row 2 is
   *   known and singles cannot start.
   */
  const clues: SkyClues = { top: [0, 0, 0, 0], bottom: [3, 0, 0, 3], left: [0, 0, 0, 0], right: [0, 4, 0, 0] };
  const want = grid('3214/4321/2143/1432');

  it('both solvers find exactly the hand solution', () => {
    expect(countSkySolutions(4, clues, none16)).toBe(1);
    expect(skyBruteForce(4, clues, none16, 3)).toEqual([want]);
  });

  it('stalls without the caps and finishes with them', () => {
    expect(skyLogicSolve(4, clues, none16, T(1)).solved).toBe(false);
    const r = skyLogicSolve(4, clues, none16, T(2));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect(r.steps.filter((s) => s.tech === 'range').map((s) => s.text)).toEqual([
      '3 buildings are seen from the bottom of column 1, so each needs taller ones visible behind it: R4C1 at most 2.',
      '3 buildings are seen from the bottom of column 4, so each needs taller ones visible behind it: R4C4 at most 2, R3C4 at most 3.',
    ]);
  });
});

describe('fixture C — needs line reasoning (tier-3 shape)', () => {
  /*
   * Clues: top of column 3 = 2, bottom of column 2 = 4, left of row 3 = 4.
   * Working: row 3 = 1 2 3 4; column 2 from the bottom = 1 2 3 4, so R1C2 = 4, R2C2 = 3, R4C2 = 1.
   *   No single is available now (each empty cell keeps 2–3 options and every
   *   missing height has two places in each line).
   *   Column 3 reads R1C3, R2C3, 3, R4C3 with R1C3 ∈ {1,2}, R2C3 ∈ {1,2,4},
   *   R4C3 ∈ {2,4}. Trying them: 1-2-3-4 shows 4, 1-4-3-2 shows 2 ✓,
   *   2-1-3-4 shows 3, and 2-?-3-? needs R4C3 = 4 → 2-1-3-4 again. Only
   *   1-4-3-2 fits → R1C3 = 1, R2C3 = 4, R4C3 = 2.
   *   Singles: R2C1 = 2, R2C4 = 1, R4C4 = 3, R1C1 = 3, R1C4 = 2, R4C1 = 4.
   * Result 3412 / 2341 / 1234 / 4123.
   */
  const clues: SkyClues = { top: [0, 0, 2, 0], bottom: [0, 4, 0, 0], left: [0, 0, 4, 0], right: [0, 0, 0, 0] };
  const want = grid('3412/2341/1234/4123');

  it('both solvers find exactly the hand solution', () => {
    expect(countSkySolutions(4, clues, none16)).toBe(1);
    expect(skyBruteForce(4, clues, none16, 3)).toEqual([want]);
  });

  it('stalls without line reasoning; the one fitting order of column 3 unlocks it', () => {
    expect(skyLogicSolve(4, clues, none16, T(2)).solved).toBe(false);
    const r = skyLogicSolve(4, clues, none16, T(3));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    expect(r.steps.find((s) => s.tech === 'line')!.text).toBe('Along column 3 (2 buildings seen from the top), only 1-4-3-2 still fits, so R1C3 is 1, R2C3 is 4 and R4C3 is 2.');
  });
});

describe('fixture D — needs a what-if check (tier-4 shape)', () => {
  /*
   * Clues: left of row 1 = 1, left of row 3 = 4, top of columns 3 and 4 = 2.
   * Working: R1C1 = 4; row 3 = 1 2 3 4.
   *   Column 3 (R1C3 ∈ {1,2}, R2C3, 3, R4C3): only 1-4-3-2 and 2-4-3-1 show 2 → R2C3 = 4.
   *   Row 4: 4 can only go in R4C2.
   *   Column 4 (a, b, 4, c): seeing 2 means b hides behind a, so a > b:
   *   2-1-4-3, 3-1-4-2, 3-2-4-1 → R1C4 ≠ 1, R2C4 ≠ 3.
   *   Here line reasoning and singles stall.
   *   What if R1C2 = 3? Row 1 then forces R1C4 = 2 and R1C3 = 1; column 4's
   *   2-1-4-3 forces R2C4 = 1; R2C2 sees 3, 2, 4 in its column and 1 in its
   *   row — no height left. So R1C2 = 1, and singles finish:
   *   R1C3 = 2, R1C4 = 3, R2C2 = 3, R4C3 = 1, R4C4 = 2, R2C1 = 2, R2C4 = 1, R4C1 = 3.
   * Result 4123 / 2341 / 1234 / 3412.
   */
  const clues: SkyClues = { top: [0, 0, 2, 2], bottom: [0, 0, 0, 0], left: [1, 0, 4, 0], right: [0, 0, 0, 0] };
  const want = grid('4123/2341/1234/3412');

  it('both solvers find exactly the hand solution', () => {
    expect(countSkySolutions(4, clues, none16)).toBe(1);
    expect(skyBruteForce(4, clues, none16, 3)).toEqual([want]);
  });

  it('line reasoning stalls; the what-if on R1C2 breaks the tie', () => {
    expect(skyLogicSolve(4, clues, none16, T(3)).solved).toBe(false);
    const r = skyLogicSolve(4, clues, none16, T(4));
    expect(r.solved).toBe(true);
    expect(r.grid).toEqual(want);
    const probe = r.steps.find((s) => s.tech === 'probe')!;
    expect(probe.text).toMatch(/^Suppose R1C2 were 3: then .+\. So R1C2 is not 3\.$/);
  });
});

describe('fixture E — a square whose full clue set is ambiguous', () => {
  /*
   * 3142 / 2314 / 1423 / 4231. Its 1s and 2s sit on two separate 4-cycles,
   * R1C2–R1C4–R4C4–R4C2 and R2C1–R2C3–R3C3–R3C1, and swapping 1 and 2 around
   * either cycle keeps every one of the 16 clues (checked by hand, line by
   * line: e.g. row 1 becomes 3241, still 2 seen from each side; column 2
   * becomes 2341, still 3 from the top and 2 from the bottom). So four grids
   * share these clues and no puzzle can be made from this square without
   * givens: the generator must reject it.
   */
  const grids = ['3142/2314/1423/4231', '3142/1324/2413/4231', '3241/2314/1423/4132', '3241/1324/2413/4132'].map(grid);

  it('all four grids share the clues, and both solvers find exactly those four', () => {
    const clues = allClues(grids[0], 4);
    for (const g of grids) expect(allClues(g, 4)).toEqual(clues);
    expect(clues).toEqual({ top: [2, 3, 1, 2], bottom: [1, 2, 2, 3], left: [2, 3, 2, 1], right: [2, 1, 2, 3] });
    expect(countSkySolutions(4, clues, none16, 10)).toBe(4);
    const sols = skyBruteForce(4, clues, none16, 10);
    expect(sols).toHaveLength(4);
    for (const g of grids) expect(sols).toContainEqual(g);
  });
});

describe('conflict aid — visible counts, judged only from the board', () => {
  /*
   * 4×4, left of row 1 = 2, top of column 1 = 1. Board (hand-made):
   *   row 1 = 1 2 3 4 → 4 seen from the left, clue 2: the whole row breaks it.
   *   column 1 starts with 1 and is not full → not judged yet.
   * Then row 1 = 3 1 2 4 (3 and 4 seen: 2) → fine; column 1 = 1 2 3 4 is
   * full and shows 4 from the top against a clue of 1 → flagged.
   */
  const ix = {
    type: 'grid-entry' as const,
    rows: 4,
    cols: 4,
    symbols: ['1', '2', '3', '4'],
    keys: ['1', '2', '3', '4'],
    symbolNames: ['1', '2', '3', '4'],
    givens: new Array<string | null>(16).fill(null),
    edges: { top: ['1', null, null, null], bottom: [null, null, null, null], left: ['2', null, null, null], right: [null, null, null, null] },
    edgeRule: 'visible' as const,
  };
  it('flags a full line that shows the wrong count, and nothing partial', () => {
    const b: (string | null)[] = new Array(16).fill(null);
    ['1', '2', '3', '4'].forEach((h, c) => (b[c] = h));
    expect([...gridConflicts(ix, b)].sort((x, y) => x - y)).toEqual([0, 1, 2, 3]);
    ['3', '1', '2', '4'].forEach((h, c) => (b[c] = h));
    expect([...gridConflicts(ix, b)]).toEqual([]);
    b[4] = '1';
    b[8] = '2';
    b[12] = '4';
    b[0] = '3'; // column 1 = 3 1 2 4: 3 and 4 seen from the top, clue 1
    expect([...gridConflicts(ix, b)].sort((x, y) => x - y)).toEqual([0, 4, 8, 12]);
  });
});
