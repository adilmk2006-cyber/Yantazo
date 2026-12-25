/**
 * Hand-worked Nurikabe boards for 12.2. The working is in the comments; the
 * step solver, the island-placing counter used by verify() and the rule
 * check must agree with it.
 */
import { describe, expect, it } from 'vitest';
import type { IslandLevel, IslandSpec, ShadeMark } from '../../grids/islands';
import { judgeIslands, settleIslands, shapesOf } from '../../grids/islands';
import { countIslands } from '../../grids/islandsCheck';
import { tellIslands } from '../../grids/islandsText';
import { wingNurikabe } from '../../generators/wing/nurikabe';
import { buildPuzzle } from '../../registry';

const board = (...rows: string[]): IslandSpec => ({ rows: rows.length, cols: rows[0].length, clues: [...rows.join('')].map((x) => (x === '.' ? null : Number(x))) });
const sea = (...rows: string[]) => [...rows.join('')].map((x) => x === '#');
const marks = (x: boolean[]): ShadeMark[] => x.map((on) => (on ? 'on' : 'off'));

function expectOnly(s: IslandSpec, water: boolean[], level: IslandLevel) {
  expect(judgeIslands(s, marks(water)).done).toBe(true);
  expect(countIslands(s.rows, s.cols, s.clues)).toBe(1);
  expect(settleIslands(s, level)!.sea).toEqual(water);
  if (level > 1) expect(settleIslands(s, (level - 1) as IslandLevel)).toBeNull();
}

describe('boards worked by hand', () => {
  it('one place at a time', () => {
    // Everything round the two 1s is water: R1C2, R2C1 and R3C2. So the 2 in R1C3 can only take R2C3, and the rest is water.
    expectOnly(board('1.2', '...', '1..'), sea('.#.', '##.', '.##'), 1);
  });
  it('cells no number can reach', () => {
    // The 2 has one more cell, next to it. The two squares on the left need an island cell each, and R2C2 is the only cell
    // of theirs that touches the 2, so R2C2 it is; the squares on the right have R2C3.
    expectOnly(board('....', '..2.', '....'), sea('####', '#..#', '####'), 2);
  });
  it('all ways to finish an island', () => {
    // R1C2 and R2C1 are water, and R1C2 gets out only through R2C2. The 2 takes R1C4 or R2C3; both touch R2C4, so that is
    // water. It has to join R2C2: along the bottom row it cannot, since the 4 stands in R3C2 and needs the whole row
    // (7 island cells leave 5 for the water: R1C2, R2C1, R2C2, R2C4 and one more, which must be R2C3).
    expectOnly(board('1.2.', '....', '.4..'), sea('.#..', '####', '....'), 3);
  });
  it('a what-if', () => {
    // The 4 above has R1C2 and R1C3 (R2C3 touches the other 4, and R2C4 with R3C4 would too), the 4 below R3C1 and R3C2.
    // Water in R1C1 would make the last cell of the upper 4 R2C2 or R2C4. R2C2 touches R3C2, which belongs to the other 4.
    // R2C4 leaves R3C4 to the water, cut off from everything. So R1C1 is island, and the middle row is the water.
    expectOnly(board('...4', '....', '..4.'), sea('....', '####', '....'), 4);
  });
  it('no solution', () => {
    // R1C2 and R2C3 are water, and R1C2 gets out only through R2C2. The 3 goes down to R3C1. Then R2C2, R2C3, R3C2 and
    // R3C3 are all water, a full square.
    expect(countIslands(3, 3, board('3.1', '...', '...').clues)).toBe(0);
    expect(settleIslands(board('3.1', '...', '...'))).toBeNull();
  });
  it('several solutions are never “worked out”', () => {
    // a 2 in the corner of 2 × 2 goes right or down
    expect(countIslands(2, 2, board('2.', '..').clues)).toBe(2);
    expect(settleIslands(board('2.', '..'))).toBeNull();
    // A 3 in the corner of 3 × 3 must have the middle cell, which is in all four squares; it gets there along the top or
    // along the side. (Without the middle, one of the squares is full.)
    expect(countIslands(3, 3, board('3..', '...', '...').clues, 9)).toBe(2);
    expect(settleIslands(board('3..', '...', '...'))).toBeNull();
  });
});

describe('island shapes', () => {
  it('counts the ways to complete an island on an empty board', () => {
    // Free polyominoes through a fixed cell: a domino can lie 4 ways; a straight three 6 ways and a corner 12 ways.
    const five = (k: number) => shapesOf({ rows: 9, cols: 9, clues: new Array(81).fill(null).map((_, i) => (i === 40 ? k : null)) }, new Uint8Array(81), 40, 1e6).length;
    expect([1, 2, 3, 4].map(five)).toEqual([1, 4, 18, 76]);
  });
});

describe('judging a board', () => {
  const s = board('1.2', '...', '1..');
  it('finds pools, parts and wrong numbers', () => {
    expect(judgeIslands(s, marks(sea('.#.', '##.', '.##')))).toMatchObject({ done: true, shaded: 5, target: 5, parts: 1, pools: [], wrong: [] });
    // R2C3 instead of R1C2: the 1 and the 2 run together, and the lower right square is full
    expect(judgeIslands(s, marks(sea('...', '###', '.##')))).toMatchObject({ done: false, parts: 1, pools: [[4, 5, 7, 8]], wrong: [0, 2] });
    // two parts
    expect(judgeIslands(s, marks(sea('.#.', '#..', '.##')))).toMatchObject({ done: false, parts: 3 });
    // an island without a number: sizes are right, but R3C3 is left over
    expect(judgeIslands(s, marks(sea('.#.', '##.', '.#.')))).toMatchObject({ done: false, wrong: [2] });
    // blank counts as not shaded, a number may not be shaded
    expect(
      judgeIslands(
        s,
        sea('.#.', '##.', '.##').map((x) => (x ? 'on' : null)),
      ).done,
    ).toBe(true);
    expect(judgeIslands(s, marks(sea('##.', '##.', '.##'))).wrong).toEqual([0]);
  });
});

describe('the words', () => {
  it('tells the first board in order', () => {
    const s = board('1.2', '...', '1..');
    expect(tellIslands(s, settleIslands(s, 1)!.steps, { shade: 'water', isle: 'island' })).toEqual([
      'The 1s in R1C1 and R3C1 are each complete as they are, so everything next to them is water: R1C2, R2C1 and R3C2 are part of the water.',
      'The 2 in R1C3 needs more cells and can only grow one way, so R2C3 belongs to an island.',
      'Every island is complete, so everything else is water: R2C2 and R3C3 are part of the water.',
    ]);
  });
});

describe('verify()', () => {
  it('refuses a changed answer, a missing number and a wrong drawing', () => {
    const p = buildPuzzle(wingNurikabe, 'spoil-1', 2);
    if (p.interaction.type !== 'grid-shade' || p.answer.type !== 'grid-shade' || p.interaction.board?.kind !== 'islands') throw new Error('wrong kind');
    expect(wingNurikabe.verify!(p)).toEqual([]);
    const solution = p.answer.solution.slice();
    solution[solution.indexOf(true)] = false;
    expect(wingNurikabe.verify!({ ...p, answer: { type: 'grid-shade', solution } })).toContain('the answer does not meet the rules');
    const clues = p.interaction.board.clues.slice();
    clues[clues.findIndex((k) => k !== null)] = null;
    expect(wingNurikabe.verify!({ ...p, interaction: { ...p.interaction, board: { ...p.interaction.board, clues } } }).join()).toMatch(/does not meet the rules.*solutions/);
    expect(wingNurikabe.verify!({ ...p, explanation: { ...p.explanation, answerVisual: { kind: 'marked', rows: 6, cols: 6, mark: 'shade', clues, on: [0] } } })).toContain(
      'the drawing shows another board',
    );
  });
});
