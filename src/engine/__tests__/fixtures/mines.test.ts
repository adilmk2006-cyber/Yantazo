/**
 * 10.5 fixtures: small fields worked out by hand, one for each technique, and
 * the rules of play.
 */
import { describe, expect, it } from 'vitest';
import type { Known, MinePress, MinesSpec } from '../../grids/mines';
import { around, countMines, nextStep, openFrom, pathFrom, playMines, safePresses, solveMines } from '../../grids/mines';
import { possible } from '../../grids/minesCheck';
import { stepText } from '../../grids/minesText';

/**
 * What is known, drawn: a digit is an open number, `#` a closed cell, `!` a
 * mine that has already been found.
 */
function known(rows: string[]): { rows: number; cols: number; k: Known; numbers: number[] } {
  const all = [...rows.join('')];
  return {
    rows: rows.length,
    cols: rows[0].length,
    k: { seen: all.map((x) => (/\d/.test(x) ? Number(x) : null)), mine: all.map((x) => x === '!') },
    numbers: all.map((x) => (/\d/.test(x) ? Number(x) : -1)),
  };
}
/** Fields drawn with `*` for a mine. */
const field = (rows: string[]) => ({ rows: rows.length, cols: rows[0].length, mines: [...rows.join('')].flatMap((x, i) => (x === '*' ? [i] : [])) });
const at = (cols: number, name: string) => {
  const [, r, c] = /R(\d+)C(\d+)/.exec(name)!;
  return (Number(r) - 1) * cols + Number(c) - 1;
};

describe('numbers and opening, by hand', () => {
  it('counts the mines around every cell', () => {
    const f = field(['*..', '...', '.**']);
    expect(countMines(3, 3, f.mines)).toEqual([-1, 1, 0, 2, 3, 2, 1, -1, -1]);
  });
  it('an empty cell opens everything around it, a number only itself', () => {
    const f = field(['*..*', '....', '....', '....']);
    const n = countMines(4, 4, f.mines);
    expect(n).toEqual([-1, 1, 1, -1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
    const from = (i: number) =>
      openFrom(
        around(4, 4),
        n,
        n.map(() => false),
        i,
      ).sort((a, b) => a - b);
    expect(from(15)).toEqual([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(from(5)).toEqual([5]);
  });
});

describe('one step at a time, by hand', () => {
  it('single numbers: a 1 with one closed cell is next to a mine; a 1 that has its mine is finished', () => {
    const a = known(['#1', '11']);
    expect(nextStep(2, 2, 1, a.k)).toMatchObject({ level: 1, mines: [0], safe: [] });
    // the 1 in the middle already touches the mine that was found
    const b = known(['!1#']);
    const d = nextStep(1, 3, 1, b.k)!;
    expect(d).toMatchObject({ level: 1, safe: [2], mines: [] });
    expect(stepText(d, 3, b.numbers)).toBe('The 1 at R1C2 already touches its mine, so R1C3 is safe.');
  });
  it('pairs: the 1–1 at a wall', () => {
    // R2C1 touches R1C1 and R1C2. R2C2 touches those and R1C3, R2C3. Both need one mine: it is in the first two.
    const f = known(['###', '11#']);
    const d = nextStep(2, 3, 1, f.k)!;
    expect(d).toMatchObject({ level: 2, mines: [], from: [3, 4], n: [1, 1] });
    expect([...d.safe].sort()).toEqual([2, 5]);
    expect(nextStep(2, 3, 1, f.k, 1)).toBeNull();
    expect(stepText(d, 3, f.numbers)).toBe(
      'Compare the 1 at R2C1 with the 1 at R2C2. Each needs 1 more mine, and every closed cell of R2C1 also touches R2C2. So the mine is in those shared cells, and R1C3 and R2C3 are safe.',
    );
  });
  it('pairs: 1–2–1 puts the mines above the 1s', () => {
    const f = known(['###', '121']);
    const d = nextStep(2, 3, 2, f.k)!;
    // the 2 needs one more than the 1 beside it, and has one cell of its own
    expect(d.level).toBe(2);
    expect(d.mines).toHaveLength(1);
    expect([0, 2]).toContain(d.mines[0]);
    // that finishes the 1 below it, which opens the middle cell; then every safe cell is open
    const all = solveMines({ rows: 2, cols: 3, total: 2, open: [3, 4, 5] }, [-1, 2, -1, 1, 2, 1])!;
    expect(all.map((s) => s.level)).toEqual([2, 1]);
    expect(all[1].safe).toEqual([1]);
  });
  it('the whole edge: three numbers in a ring, where no pair helps', () => {
    /*
     * Closed: b = R1C3, a = R3C2, c = R3C4, d = R5C3; everything else is a number or a mine already found.
     * R2C2 needs one of a, b. R2C4 needs one of b, c. R4C3 needs one of a, c, d.
     * If b were safe, a and c would both be mines, one too many for R4C3. So b is a mine, a and c are safe, and d is the mine of R4C3.
     */
    const f = known(['!!#!!', '!7!7!', '!#!#!', '!!6!!', '!!#!!']);
    expect(nextStep(5, 5, 99, f.k, 2)).toBeNull();
    const d = nextStep(5, 5, 99, f.k)!;
    expect(d.level).toBe(3);
    expect([...d.mines].sort((x, y) => x - y)).toEqual([at(5, 'R1C3'), at(5, 'R5C3')]);
    expect([...d.safe].sort((x, y) => x - y)).toEqual([at(5, 'R3C2'), at(5, 'R3C4')]);
  });
  it('the total: one mine left and a 1 that has it, so the cells away from the edge are safe', () => {
    const f = known(['#1#', '!3!', '###', '###']);
    // R1C2 touches R1C1, R1C3 and two found mines
    f.k.seen[1] = 3;
    f.k.seen[4] = null;
    f.k.mine[4] = true;
    const left = (n: number) => nextStep(4, 3, 3 + n, f.k)!;
    // R1C2 is a 3 with three found mines around it: both neighbours are safe by single numbers
    expect(left(1)).toMatchObject({ level: 1, safe: [0, 2] });
    f.k.seen[1] = 4;
    expect(nextStep(4, 3, 4, f.k, 3)).toBeNull();
    const d = left(1);
    expect(d).toMatchObject({ level: 4, mines: [], n: [1, 6] });
    expect(d.safe).toEqual([6, 7, 8, 9, 10, 11]);
    // with seven left, all six are mines
    expect(left(7)).toMatchObject({ level: 4, safe: [], mines: [6, 7, 8, 9, 10, 11] });
    // in between nothing is certain
    expect(nextStep(4, 3, 3 + 3, f.k)).toBeNull();
    expect(stepText(d, 3, [-1, 4, -1])).toBe(
      'Count the mines: 1 is left, and 6 closed cells touch no open number. In every arrangement that uses exactly one mine, R3C1, R3C2, R3C3, R4C1, R4C2 and R4C3 are safe.',
    );
  });
});

describe('the second checker agrees', () => {
  it('on the 1–1 at a wall and on the total', () => {
    const wall = { rows: 2, cols: 3, total: 1, seen: [null, null, null, 1, 1, null] };
    expect([0, 1, 2, 5].map((c) => [possible(wall, c, true), possible(wall, c, false)])).toEqual([
      [true, true],
      [true, true],
      [false, true],
      [false, true],
    ]);
    // a 1 with two closed neighbours, and one cell far away
    const far = (total: number) => ({ rows: 1, cols: 5, total, seen: [null, 1, null, 0, null] });
    expect(possible({ ...far(1), seen: [null, 1, null, null, null] }, 4, true)).toBe(false);
    expect(possible({ ...far(2), seen: [null, 1, null, null, null] }, 4, true)).toBe(true);
    expect(possible({ ...far(3), seen: [null, 1, null, null, null] }, 4, false)).toBe(false);
  });
});

describe('a whole field by hand', () => {
  const f = field(['*..*', '....', '....', '....']);
  const spec: MinesSpec = { rows: 4, cols: 4, total: 2, open: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] };
  const n = countMines(4, 4, f.mines);
  it('needs pairs, and finds both mines', () => {
    expect(solveMines(spec, n, 1)).toBeNull();
    const steps = solveMines(spec, n)!;
    expect(Math.max(...steps.map((s) => s.level))).toBe(2);
    expect(steps.flatMap((s) => s.safe).sort()).toEqual([1, 2]);
  });
  it('a fifty-fifty is refused', () => {
    // two closed cells above a row of 1s: nothing tells them apart
    const two = field(['*.', '..']);
    expect(solveMines({ rows: 2, cols: 2, total: 1, open: [2, 3] }, countMines(2, 2, two.mines))).toBeNull();
  });
});

describe('playing', () => {
  const f = field(['*..*', '....', '....', '....']);
  const spec: MinesSpec = { rows: 4, cols: 4, total: 2, open: [12] };
  const play = (...moves: MinePress[]) => playMines(spec, f.mines, moves);
  it('opening every safe cell wins, a mine ends it', () => {
    expect(play()).toMatchObject({ over: false, won: false, boom: null, legal: true });
    const won = playMines(spec, f.mines, safePresses(spec, f.mines));
    expect(won).toMatchObject({ over: true, won: true, legal: true });
    const lost = play([8, 0], [0, 0]);
    expect(lost).toMatchObject({ over: true, won: false, boom: 0 });
    expect(lost.before[8]).toBe(true);
    expect(lost.before[1]).toBe(false);
  });
  it('a flag protects its cell and can be taken off', () => {
    expect(play([0, 1], [0, 0])).toMatchObject({ over: false, boom: null });
    expect(play([0, 1], [0, 1], [0, 0])).toMatchObject({ over: true, boom: 0 });
  });
  it('a number opens its neighbours only when it has all its flags, and trusts wrong flags', () => {
    // R2C1 is a 1 next to R1C1 (a mine) and R1C2
    expect(play([8, 0], [4, 0]).shown[1]).toBe(false);
    expect(play([8, 0], [0, 1], [4, 0]).shown[1]).toBe(true);
    expect(play([8, 0], [1, 1], [4, 0])).toMatchObject({ boom: 0, over: true });
  });
  it('an empty area that opens takes flags off its cells', () => {
    const g = play([5, 1], [8, 0]);
    expect(g.shown[5]).toBe(true);
    expect(g.flags[5]).toBe(false);
  });
  it('refuses moves outside the field or after the end', () => {
    expect(play([16, 0]).legal).toBe(false);
    expect(play([1.5, 0] as MinePress).legal).toBe(false);
    expect(play([3, 2] as unknown as MinePress).legal).toBe(false);
    expect(play([0, 0], [1, 0]).legal).toBe(false);
  });
  it('after a mine, names the steps that were there to take', () => {
    const g = play([8, 0], [0, 0]);
    const n = countMines(4, 4, f.mines);
    const steps = pathFrom(spec, n, g.before);
    expect(steps[steps.length - 1].safe.length).toBeGreaterThan(0);
    for (const s of steps) {
      expect(s.safe.every((i) => n[i] >= 0)).toBe(true);
      expect(s.mines.every((i) => n[i] < 0)).toBe(true);
    }
  });
});
