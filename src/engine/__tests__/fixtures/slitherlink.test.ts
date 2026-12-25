/**
 * Hand-worked Slitherlink boards for 12.2. The working is in the comments;
 * the step solver, the colouring counter used by verify() and the rule check
 * must agree with it.
 */
import { describe, expect, it } from 'vitest';
import type { EdgeMark, LoopLevel, SlitherSpec } from '../../grids/slither';
import { judgeLoop, outline, settleLoop, shapeOf } from '../../grids/slither';
import { countLoops } from '../../grids/slitherCheck';
import { tellLoop } from '../../grids/slitherText';
import { wingSlitherlink } from '../../generators/wing/slitherlink';
import { buildPuzzle } from '../../registry';

const board = (...rows: string[]): SlitherSpec => ({ rows: rows.length, cols: rows[0].length, clues: [...rows.join('')].map((x) => (x === '.' ? null : Number(x))) });
/** The edges round a region, written with # for inside. */
const round = (...rows: string[]): EdgeMark[] => outline(rows.length, rows[0].length, new Set([...rows.join('')].flatMap((x, i) => (x === '#' ? [i] : [])))).loop.map((on) => (on ? 'on' : 'off'));

function expectOnly(s: SlitherSpec, loop: EdgeMark[], level: LoopLevel) {
  expect(judgeLoop(s, loop).done).toBe(true);
  expect(countLoops(s.rows, s.cols, s.clues)).toBe(1);
  expect(settleLoop(s, level)!.marks).toEqual(loop);
  if (level > 1) expect(settleLoop(s, (level - 1) as LoopLevel)).toBeNull();
}

describe('the shape of a board', () => {
  it('numbers the edges as documented', () => {
    // 2 × 3: horizontal edges 0–8 in three rows of three, vertical ones 9–16 in two rows of four
    const g = shapeOf(2, 3);
    expect(g.edges).toBe(17);
    expect(g.dots).toBe(12);
    expect(g.sides[0]).toEqual([0, 10, 3, 9]);
    expect(g.sides[5]).toEqual([5, 16, 8, 15]);
    expect(g.at[0]).toEqual([0, 9]);
    expect([...g.at[5]].sort((a, b) => a - b)).toEqual([3, 4, 10, 14]);
  });
});

describe('counting loops', () => {
  it('2 × 2: four single cells, four pairs, four L-shapes and the whole board', () => {
    expect(countLoops(2, 2, [null, null, null, null])).toBe(13);
  });
  // Published counts of closed loops along the lines of an n × n board (OEIS A140517).
  it.each([
    [3, 213],
    [4, 9349],
    [5, 1222363],
  ])('%i × %i has %i', (n, loops) => {
    expect(countLoops(n, n, new Array(n * n).fill(null))).toBe(loops);
  });
  it('3 × 3 with a 0 in the middle has 20', () => {
    // The middle cell and its four neighbours are on one side of the loop. All five inside: each corner cell can be in or
    // out, 2⁴ = 16 loops. All five outside: only a loop round a single corner cell is left, 4 loops.
    expect(countLoops(3, 3, board('...', '.0.', '...').clues)).toBe(20);
    // with a 0 in a corner as well, that corner and the middle are outside: one of the other three corners
    expect(countLoops(3, 3, board('0..', '.0.', '...').clues)).toBe(3);
    // and a 3 in the corner is impossible: the corner cell has 2 or 4 sides (inside) or 2 (outside)
    expect(countLoops(3, 3, board('3..', '.0.', '...').clues)).toBe(0);
  });
});

describe('boards worked by hand', () => {
  it('counting alone: a 0 between two 3s', () => {
    // R2C2 = 0: its four sides are out. R1C2 = 3 has only top, left and right left: drawn. At its bottom left corner the
    // line can only go left, between R1C1 and R2C1. At its top left corner there are two lines already, so the top of R1C1
    // is out, and then its left side would lead nowhere. So the line goes down the left side of R2C1. The same from below
    // and on the right: the loop runs round a plus sign.
    expectOnly(board('.3.', '.0.', '.3.'), round('.#.', '###', '.#.'), 1);
  });
  it('corners: a 3 and two 1s', () => {
    // A line in the corner of the board turns there and uses two sides of the corner cell. R1C1 = 3 must have both outer
    // sides (without them only two are left). R1C2 = 1 and R2C2 = 1 cannot have them. So the line along the top of R1C1
    // turns down its right side, R1C1 is full, R1C2 has its line, and the way on is down the right side of R2C1 and round.
    expectOnly(board('31', '.1'), round('#.', '#.'), 2);
  });
  it('two numbers together: three 3s', () => {
    // R1C2 over R2C2: if the side between them were out, the other six sides would close a small loop and leave out R3C3.
    // So it is drawn, with the top of R1C2 and the bottom of R2C2. R2C2 and R3C3 touch at a corner: each needs a line
    // there, so R2C2 has its top and left side and R3C3 its right and bottom side. R2C2 is full: its right side is out.
    // At its top left corner there are two lines, so the left side of R1C2 is out and the right one drawn. The rest follows.
    expectOnly(board('.3.', '.3.', '..3'), round('##.', '#..', '###'), 3);
  });
  it('no solution: a 3 above a 0 at the edge of the board', () => {
    // R2C1 = 0, so R1C1 = 3 has top, left and right. The left line stops at the dot between the two cells.
    expect(countLoops(2, 2, board('3.', '0.').clues)).toBe(0);
    expect(settleLoop(board('3.', '0.'))).toBeNull();
  });
  it('several solutions are never “worked out”', () => {
    // 3 in the corner of 2 × 2: the corner cell with one of its neighbours, with or without the last cell
    expect(countLoops(2, 2, board('3.', '..').clues)).toBe(4);
    expect(settleLoop(board('3.', '..'))).toBeNull();
  });
});

describe('judging a drawing', () => {
  const s = board('.3.', '.0.', '.3.');
  it('counts wrong numbers, loose ends and loops', () => {
    // two single cells in opposite corners: two loops; the 3s have one side each and the 0 none
    const two = round('#..', '...', '...').map((m, e) => (round('...', '...', '..#')[e] === 'on' ? 'on' : m));
    expect(judgeLoop(s, two)).toMatchObject({ lines: 8, loops: 2, loose: [], wrong: [1, 7], done: false });
    // one side missing from the plus sign: two loose ends and no loop
    const open = round('.#.', '###', '.#.');
    open[open.indexOf('on')] = 'off';
    expect(judgeLoop(s, open)).toMatchObject({ lines: 11, loops: 0, wrong: [1], done: false });
    expect(judgeLoop(s, open).loose).toHaveLength(2);
    // an undecided side counts as not drawn
    expect(
      judgeLoop(
        s,
        round('.#.', '###', '.#.').map((m) => (m === 'on' ? m : null)),
      ).done,
    ).toBe(true);
  });
});

describe('the words', () => {
  it('tells the plus sign from the 0 outwards', () => {
    const s = board('.3.', '.0.', '.3.');
    const t = tellLoop(s, settleLoop(s, 1)!.steps);
    expect(t[0]).toBe('R2C2 is 0, so none of its sides is part of the loop: cross them out.');
    // both 3s are ready at once, and the lower one is taken first
    expect(t[1]).toBe('R3C2 needs 3 lines. Only 3 sides are still open, so the right, bottom and left sides of R3C2 are drawn.');
    expect(t.join(' ')).toContain('the top, right and left sides of R1C2 are drawn');
  });
});

describe('verify()', () => {
  it('refuses a changed answer, a missing number and a wrong drawing', () => {
    const p = buildPuzzle(wingSlitherlink, 'spoil-1', 2);
    if (p.interaction.type !== 'grid-edges' || p.answer.type !== 'grid-edges') throw new Error('wrong kind');
    expect(wingSlitherlink.verify!(p)).toEqual([]);
    const edges = p.answer.edges.slice();
    edges[0] = !edges[0];
    expect(wingSlitherlink.verify!({ ...p, answer: { type: 'grid-edges', edges } })).not.toEqual([]);
    const clues = p.interaction.clues.map((k, i) => (i < 18 ? null : k));
    expect(wingSlitherlink.verify!({ ...p, interaction: { ...p.interaction, clues } }).join()).toMatch(/solutions/);
    expect(wingSlitherlink.verify!({ ...p, explanation: { ...p.explanation, answerVisual: { kind: 'loop', rows: 6, cols: 6, clues, on: [0] } } })).toContain('the drawing shows another loop');
  });
});
