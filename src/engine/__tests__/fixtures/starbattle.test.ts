/**
 * Hand-worked Star Battle boards for 12.2. The working is in the comments;
 * the step solver, the row-by-row counter used by verify() and the rule check
 * must agree with it.
 */
import { describe, expect, it } from 'vitest';
import type { StarLevel, StarMark, StarSpec } from '../../grids/stars';
import { judgeStars, settleStars } from '../../grids/stars';
import { countStars } from '../../grids/starsCheck';
import { tellStars } from '../../grids/starsText';
import { wingStarBattle } from '../../generators/wing/starbattle';
import { buildPuzzle } from '../../registry';

const board = (...rows: string[]): StarSpec => ({ size: rows.length, regions: [...rows.join('')].map((x) => x.charCodeAt(0) - 65) });
/** Stars by column, row by row: "24135" is R1C2, R2C4, … */
const at = (cols: string) => [...cols].map((c, r) => r * cols.length + Number(c) - 1);
const marks = (n: number, stars: number[]): StarMark[] => Array.from({ length: n * n }, (_, i) => (stars.includes(i) ? 'on' : null));

function expectOnly(s: StarSpec, cols: string, level: StarLevel) {
  expect(judgeStars(s, marks(s.size, at(cols))).done).toBe(true);
  expect(countStars(s)).toBe(1);
  expect(settleStars(s, level)!.stars).toEqual(at(cols));
  if (level > 1) expect(settleStars(s, (level - 1) as StarLevel)).toBeNull();
}

const rowsAsRegions = (n: number): StarSpec => ({ size: n, regions: Array.from({ length: n * n }, (_, i) => Math.floor(i / n)) });

describe('boards worked by hand', () => {
  it('one place left', () => {
    // B is R1C2 alone. That rules out row 1, column 2, R2C1 and R2C3, so C has only R2C4 left. With row 2, column 4, R3C3 and
    // R3C4 gone too, D has only R4C3, and A only R3C1.
    expectOnly(board('ABCC', 'AACC', 'AADD', 'AADD'), '2413', 1);
  });
  it('what the places of a region have in common', () => {
    // D is R3C2 alone; with it go row 3, column 2, R2C1, R2C3, R4C1 and R4C3. E is R4C4 or R5C4, so column 4 is taken and R1C4
    // and R2C4 are out. Row 2 has only R2C5 left (C), row 4 only R4C4 (E). B: R5C3 touches it, so R1C3. A: R5C1.
    expectOnly(board('ABBBC', 'ABBCC', 'ADBCC', 'AABEC', 'AABEC'), '35241', 2);
  });
  it('two regions in two columns', () => {
    // A and E only have cells in columns 1 and 2, so both columns are theirs and C is left with R3C3. Column 4 then has R1C4
    // and R5C4 (R2C4 and R4C4 touch it); the first is in B like R4C5, the second touches R4C5, so R4C5 is out and row 4 has
    // R4C1 (E) left. A: R1C2, since column 1 is taken. B: R2C5, and D: R5C4.
    expectOnly(board('AABBB', 'ABBBB', 'CCCDB', 'EEDDB', 'EEDDD'), '25314', 3);
  });
  it('a what-if', () => {
    // B is R1C2 alone; row 1, column 2, R2C1 and R2C3 go. E is in column 3 (R3C3 or R4C3) and rules out R5C3, R3C4 and R4C4;
    // C is in column 5 (rows 2 to 4) and rules out R5C5. D has R2C4 or R5C4. In R2C4 it would rule out R3C3, R2C5 and R3C5, so
    // E would be in R4C3, and that is the row of R4C5, the last place of C. So D is R5C4, which rules out R4C3 and R4C5:
    // E is R3C3, C is R2C5 and A is R4C1.
    expectOnly(board('ABCCC', 'ACCDC', 'AAEDC', 'AAEDC', 'AAADD'), '25314', 4);
  });
  it('no solution', () => {
    // On 3 × 3 the star of the middle row touches everything in at least two columns, so rows 1 and 3 share a column.
    expect(countStars(board('AAA', 'BBB', 'CCC'))).toBe(0);
    expect(settleStars(board('AAA', 'BBB', 'CCC'))).toBeNull();
  });
  it('with rows as regions, the counts are the known ones', () => {
    // Ways to put 1 … n in a row so that neighbours differ by more than 1: 2, 14, 90, 646, 5242 for n = 4 … 8 (OEIS A002464)
    expect([4, 5, 6, 7, 8].map((n) => countStars(rowsAsRegions(n), 1e5))).toEqual([2, 14, 90, 646, 5242]);
    // several solutions are never “worked out”
    for (const n of [4, 5, 6, 7, 8]) expect(settleStars(rowsAsRegions(n))).toBeNull();
  });
});

describe('judging a board', () => {
  const s = board('ABCC', 'AACC', 'AADD', 'AADD');
  it('finds stars in the way of each other', () => {
    expect(judgeStars(s, marks(4, at('2413')))).toEqual({ stars: 4, clash: [], done: true });
    // R1C1 and R2C2 touch at a corner; R3C4 has nothing to do with them
    expect(judgeStars(s, marks(4, [0, 5, 11]))).toEqual({ stars: 3, clash: [0, 5], done: false });
    // the same region (A), far apart: R1C1 and R4C2
    expect(judgeStars(s, marks(4, [0, 13]))).toEqual({ stars: 2, clash: [0, 13], done: false });
    // the other way to place four stars has two of them in A and none in B
    expect(judgeStars(s, marks(4, at('3142')))).toMatchObject({ stars: 4, clash: [4, 13], done: false });
    expect(judgeStars(s, marks(4, at('2413').slice(1)))).toEqual({ stars: 3, clash: [], done: false });
  });
});

describe('the words', () => {
  it('tells the second board in order', () => {
    const s = board('ABBBC', 'ABBCC', 'ADBCC', 'AABEC', 'AABEC');
    expect(tellStars(s, settleStars(s, 2)!.steps, { star: 'star', area: 'region', areas: 'regions' })).toEqual([
      'Region D is a single cell, so there is a star in R3C2.',
      'All places left in region E are in column 4, so the star of column 4 is one of them, and R1C4 and R2C4 are ruled out.',
      'Row 2 has only one place left, so there is a star in R2C5.',
      'Row 4 has only one place left, so there is a star in R4C4.',
      'Region B has only one place left, so there is a star in R1C3.',
      'Region A has only one place left, so there is a star in R5C1.',
    ]);
  });
});

describe('verify()', () => {
  it('refuses a moved star, a moved border and a wrong drawing', () => {
    const p = buildPuzzle(wingStarBattle, 'spoil-1', 2);
    if (p.interaction.type !== 'grid-shade' || p.answer.type !== 'grid-shade' || p.interaction.board?.kind !== 'stars') throw new Error('wrong kind');
    const { board: b } = p.interaction;
    expect(wingStarBattle.verify!(p)).toEqual([]);
    const solution = p.answer.solution.slice();
    const i = solution.indexOf(true);
    [solution[i], solution[i + (i % 6 < 5 ? 1 : -1)]] = [false, true];
    expect(wingStarBattle.verify!({ ...p, answer: { type: 'grid-shade', solution } })).toContain('the answer does not meet the rules');
    const regions = b.regions.map((_, k) => Math.floor(k / 6));
    const other = wingStarBattle.verify!({ ...p, interaction: { ...p.interaction, board: { ...b, regions } } });
    expect(other).toContain('the board has 2 solutions');
    expect(other).toContain('the steps do not finish the board');
    expect(wingStarBattle.verify!({ ...p, explanation: { ...p.explanation, answerVisual: { kind: 'marked', rows: 6, cols: 6, mark: 'star', regions: b.regions, on: [0] } } })).toContain(
      'the drawing shows another board',
    );
  });
});
