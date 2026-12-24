/** 10.7 fixtures: pipes worked out by hand, one for each kind of step, and the rules for a finished board. */
import { describe, expect, it } from 'vitest';
import type { PipesSpec } from '../../grids/pipes';
import { DOWN, judgePipes, judgeTurns, kindOf, LEFT, openings, RIGHT, settled, settlePipes, turnsFor, UP, waysOf } from '../../grids/pipes';
import { countNetworks } from '../../grids/pipesCheck';
import { pointsText, tellPipes } from '../../grids/pipesText';
import type { GridRotateInteraction } from '../../types';

/** Boards drawn with box characters; `#` is a blocked cell. */
const BOX: Record<string, number> = {
  '╵': UP,
  '╶': RIGHT,
  '╷': DOWN,
  '╴': LEFT,
  '│': UP | DOWN,
  '─': LEFT | RIGHT,
  '└': UP | RIGHT,
  '┌': RIGHT | DOWN,
  '┐': DOWN | LEFT,
  '┘': UP | LEFT,
  '├': UP | RIGHT | DOWN,
  '┬': RIGHT | DOWN | LEFT,
  '┤': UP | DOWN | LEFT,
  '┴': UP | RIGHT | LEFT,
  '┼': 15,
  '#': 0,
};
const read = (rows: string[]) => ({ rows: rows.length, cols: rows[0].length, masks: [...rows.join('')].map((x) => BOX[x]) });
const spec = (rows: string[], source = 0, locked: number[] = []): PipesSpec => {
  const b = read(rows);
  return { rows: b.rows, cols: b.cols, kinds: b.masks.map(kindOf), source, locked: Object.fromEntries(locked.map((i) => [i, b.masks[i]])) };
};
const count = (rows: string[], locked: number[] = []) => {
  const b = read(rows);
  return countNetworks(b.rows, b.cols, b.masks, locked, 99).count;
};

describe('turning tiles', () => {
  it('a quarter turn clockwise moves up to right, right to down, down to left, left to up', () => {
    expect([0, 1, 2, 3].map((r) => openings('end', r))).toEqual([UP, RIGHT, DOWN, LEFT]);
    expect([0, 1, 2, 3].map((r) => openings('corner', r))).toEqual([UP | RIGHT, RIGHT | DOWN, DOWN | LEFT, LEFT | UP]);
    expect([0, 1, 2, 3].map((r) => openings('tee', r))).toEqual([UP | RIGHT | DOWN, RIGHT | DOWN | LEFT, DOWN | LEFT | UP, LEFT | UP | RIGHT]);
  });
  it('a straight pipe has two ways of lying, a cross one, the others four', () => {
    expect(['end', 'straight', 'corner', 'tee', 'cross'].map((k) => waysOf(k as 'end').length)).toEqual([4, 2, 4, 4, 1]);
  });
  it('kind and turns are found again from the openings', () => {
    for (let m = 1; m < 16; m++) expect(openings(kindOf(m), turnsFor(m))).toBe(m);
  });
});

describe('a finished board', () => {
  const judge = (rows: string[], source = 0) => {
    const b = read(rows);
    return judgePipes(b.rows, b.cols, b.masks, source);
  };
  it('everything joined, nothing open', () => {
    expect(judge(['┌┐', '╵╵'])).toMatchObject({ done: true, leaks: [], tiles: 4 });
  });
  it('a pipe against a wall or a closed side is a leak', () => {
    const g = judge(['┌┐', '╵╶'], 1);
    // R1C2 points down at R2C2, which points right at the wall
    expect(g.done).toBe(false);
    expect(g.leaks).toEqual([
      [1, DOWN],
      [3, RIGHT],
    ]);
    expect(g.joined).toEqual([true, true, true, false]);
  });
  it('two networks without a leak are not finished', () => {
    expect(judge(['╶╴', '╶╴'])).toMatchObject({ done: false, leaks: [], joined: [true, true, false, false] });
  });
  it('nor is a ring beside the source', () => {
    expect(judge(['╷┌┐', '╵└┘'])).toMatchObject({ done: false, leaks: [], joined: [true, false, false, true, false, false] });
  });
});

describe('steps, by hand', () => {
  it('walls and neighbours are enough: a 2 × 2 hook', () => {
    // the corners can only lie one way in the corners of the board; the ends must answer them
    const s = spec(['┌┐', '╵╵']);
    const steps = settlePipes(s)!;
    expect(steps.every((x) => x.level === 1)).toBe(true);
    expect(settled(s, steps)).toEqual(read(['┌┐', '╵╵']).masks);
    expect(tellPipes(s, steps)[0]).toBe('The corner at R1C1 has a wall above and on its left, so it points down and right.');
  });
  it('a group may not be shut off: two ends beside each other', () => {
    /*
     * ╷╷╷╷   Walls settle R2C1 (up, down, right), R3C1 (up), R3C2 (up and right), R3C3 (up, left and right),
     * ├┤├┘   R3C4 (left), R2C4 (up and left) and R1C4 (down). R1C1 is met by R2C1.
     * ╵└┴╴   That leaves the ends R1C2 and R1C3 and the T-pieces under them. R2C2 is met from the left and from below, so its
     * third side is up or right; R2C3 is met from the right and from below, so its third side is up or left. Either both turn up
     * and meet the ends, or both turn to each other and the ends have only each other: a pair by itself.
     */
    const rows = ['╷╷╷╷', '├┤├┘', '╵└┴╴'];
    const s = spec(rows, 9);
    expect(settlePipes(s, 1)).toBeNull();
    const steps = settlePipes(s)!;
    const hard = steps.filter((x) => x.level > 1);
    expect(hard).toHaveLength(1);
    expect(hard[0]).toMatchObject({ level: 2, cell: 1, out: [RIGHT], left: [DOWN] });
    expect([...hard[0].group].sort()).toEqual([1, 2]);
    expect(settled(s, steps)).toEqual(read(rows).masks);
    expect(tellPipes(s, steps)).toContain('If the end at R1C2 pointed right, it would be shut off together with R1C3, away from the rest. So it points down.');
    expect(count(rows)).toBe(1);
  });
  it('no ring: four tiles in the middle', () => {
    /*
     * ╶─┐╷   The walls settle the top row, the right column (R2C4 and R3C4 point up, down and left) and R1C1, and R3C2 has
     * ╷┌┴┤   three sides of its own. R2C3 is met from above and from the right. If its third side pointed down instead of left,
     * └┤┌┤   it would meet R3C3, which is met by R3C4: R2C3, R2C4, R3C4 and R3C3 would run in a ring.
     * ╶┘╵╵
     */
    const rows = ['╶─┐╷', '╷┌┴┤', '└┤┌┤', '╶┘╵╵'];
    const s = spec(rows, 15);
    expect(settlePipes(s, 2)).toBeNull();
    const hard = settlePipes(s)!.filter((x) => x.level > 1);
    expect(hard).toHaveLength(1);
    expect(hard[0]).toMatchObject({ level: 3, cell: 6, out: [UP | RIGHT | DOWN], left: [UP | RIGHT | LEFT] });
    expect(count(rows)).toBe(1);
  });
  it('refuses a board with two solutions, unless a locked tile decides it', () => {
    // the second solution is the mirror image along the diagonal from top left to bottom right
    const rows = ['╶┐╷', '┌┼┘', '╵└╴'];
    const mirror = ['╷┌╴', '└┼┐', '╶┘╵'];
    expect(count(rows)).toBe(2);
    expect(settlePipes(spec(rows, 4))).toBeNull();
    for (const r of [rows, mirror]) {
      expect(judgePipes(3, 3, read(r).masks, 4).done).toBe(true);
      const s = spec(r, 4, [0]); // R1C1 points right in one and down in the other
      expect(settled(s, settlePipes(s)!)).toEqual(read(r).masks);
      expect(count(r, [0])).toBe(1);
    }
  });
  it('blocked cells work like walls', () => {
    // the way round a blocked cell can only be opened between the two ends
    const rows = ['┌─┐', '╵#│', '╶─┘'];
    const steps = settlePipes(spec(rows, 0))!;
    expect(steps.every((x) => x.level === 1)).toBe(true);
    expect(tellPipes(spec(rows, 0), steps).join(' ')).toContain('has a blocked cell');
    expect(count(rows)).toBe(1);
  });
});

describe('judging a player', () => {
  const it4 = (): GridRotateInteraction => ({
    type: 'grid-rotate',
    rows: 1,
    cols: 4,
    tiles: [
      { kind: 'end', rot: 0 },
      { kind: 'straight', rot: 0 },
      { kind: 'end', rot: 3, fixed: true },
      { kind: 'blocked', rot: 0, fixed: true },
    ],
    source: 0,
  });
  it('a straight pipe is right both ways round', () => {
    expect(judgeTurns(it4(), [1, 1, 3, 0])).toMatchObject({ done: true, legal: true });
    expect(judgeTurns(it4(), [1, 3, 3, 0])).toMatchObject({ done: true, legal: true });
    expect(judgeTurns(it4(), [1, 0, 3, 0]).done).toBe(false);
  });
  it('refuses a turned locked tile, wrong lengths and strange numbers', () => {
    expect(judgeTurns(it4(), [1, 1, 2, 0]).legal).toBe(false);
    expect(judgeTurns(it4(), [1, 1, 3]).legal).toBe(false);
    expect(judgeTurns(it4(), [5, 1, 3, 0])).toMatchObject({ legal: false, done: false });
    expect(judgeTurns(it4(), [1, 1.5, 3, 0]).legal).toBe(false);
  });
  it('names the ways a tile points', () => {
    expect(pointsText(LEFT | RIGHT)).toBe('left and right');
    expect(pointsText(UP | RIGHT | DOWN)).toBe('up, down and right');
  });
});
