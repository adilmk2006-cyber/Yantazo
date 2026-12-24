/** 10.6 fixtures: Lights Out boards worked out by hand, and the rules of play. */
import { describe, expect, it } from 'vitest';
import type { LightsSpec } from '../../curios/lights';
import { lightCells, playLights, pressAll, pressList, reachOf, solveLights, weigh } from '../../curios/lights';
import { searchLights } from '../../curios/lightsCheck';

const spec = (rows: number, cols: number, more: Partial<LightsSpec> = {}): LightsSpec => ({ rows, cols, shape: 'plus', wrap: false, states: 2, ...more });
/** `.` off, `o` one step on, `*` on (or two steps on when there are three states). */
const board = (rows: string[], states = 2) => [...rows.join('')].map((x) => (x === '.' ? 0 : x === 'o' ? 1 : states - 1));

describe('what a press reaches', () => {
  it('straight neighbours, cut off at the edges', () => {
    // 0 1 2 / 3 4 5 / 6 7 8
    expect(reachOf(spec(3, 3), 4)).toEqual([1, 3, 4, 5, 7]);
    expect(reachOf(spec(3, 3), 0)).toEqual([0, 1, 3]);
    expect(reachOf(spec(3, 3), 5)).toEqual([2, 4, 5, 8]);
  });
  it('diagonal neighbours', () => {
    expect(reachOf(spec(3, 3, { shape: 'x' }), 4)).toEqual([0, 2, 4, 6, 8]);
    expect(reachOf(spec(3, 3, { shape: 'x' }), 0)).toEqual([0, 4]);
    expect(reachOf(spec(3, 3, { shape: 'x' }), 1)).toEqual([1, 3, 5]);
  });
  it('joined edges: the top left corner of a 4 × 4 board reaches the other sides', () => {
    // straight: right 1, below 4, left → end of row 1 (3), up → bottom of column 1 (12)
    expect(reachOf(spec(4, 4, { wrap: true }), 0)).toEqual([0, 1, 3, 4, 12]);
    // diagonal: below right 5, below left 7, above right 13, above left 15
    expect(reachOf(spec(4, 4, { wrap: true, shape: 'x' }), 0)).toEqual([0, 5, 7, 13, 15]);
  });
});

describe('boards solved by hand', () => {
  it('a plus of lights in the middle of 3 × 3 is one press', () => {
    const s = solveLights(spec(3, 3), board(['.*.', '***', '.*.']))!;
    expect(s.all).toHaveLength(1);
    expect(pressList(s.shortest[0])).toEqual([4]);
  });
  it('3 × 3 with every light on takes five: the corners and the middle', () => {
    // each corner has only its own corner press; each edge cell is reached by two corners and the middle (3); the middle by itself (1)
    const s = solveLights(spec(3, 3), board(['***', '***', '***']))!;
    expect(s.fewest).toBe(5);
    expect(pressList(s.shortest[0])).toEqual([0, 2, 4, 6, 8]);
  });
  it('4 × 4 with every light on: 16 solutions, the shortest with four presses', () => {
    // R1C2, R2C4, R3C1 and R4C3 reach every cell exactly once: 4 + 4 + 4 + 4 = 16
    const all = board(['****', '****', '****', '****']);
    const four = [1, 7, 8, 14];
    expect(four.flatMap((c) => reachOf(spec(4, 4), c)).sort((a, b) => a - b)).toEqual([...Array(16).keys()]);
    const s = solveLights(spec(4, 4), all)!;
    expect(s.all).toHaveLength(16);
    expect(s.fewest).toBe(4);
    // its mirror image is the other one
    expect(s.shortest.map(pressList)).toEqual([four, [2, 4, 11, 13]]);
  });
  it('some 4 × 4 patterns cannot be solved: a single light in the corner', () => {
    expect(solveLights(spec(4, 4), board(['*...', '....', '....', '....']))).toBeNull();
    expect(searchLights(4, 4, false, false, 2, board(['*...', '....', '....', '....'])).solutions).toBe(0);
  });
  it('three states: a press on a dark board has to be made twice more', () => {
    const three = spec(3, 3, { states: 3 });
    const once = pressAll(three, board(['...', '...', '...']), [4]);
    expect(lightCells(three, once)).toBe('.o.ooo.o.');
    const s = solveLights(three, once)!;
    expect(s.fewest).toBe(2);
    expect(pressList(s.shortest[0])).toEqual([4, 4]);
    // from bright one more is enough
    expect(pressList(solveLights(three, pressAll(three, once, [4]))!.shortest[0])).toEqual([4]);
  });
  it('X-shaped on 3 × 3: a corner and the middle', () => {
    // corner press R1C1 reaches R1C1 and R2C2; the edges never mix with them
    const s = solveLights(spec(3, 3, { shape: 'x' }), board(['*..', '.*.', '...']))!;
    expect(pressList(s.shortest[0])).toEqual([0]);
  });
});

describe('patterns that change nothing', () => {
  it('leave a dark 5 × 5 board dark, and there are three besides pressing nothing', () => {
    const dark = new Array<number>(25).fill(0);
    const s = solveLights(spec(5, 5), dark)!;
    expect(s.fewest).toBe(0);
    expect(s.all).toHaveLength(4);
    for (const x of s.all) expect(pressAll(spec(5, 5), dark, pressList(x)).some(Boolean)).toBe(false);
    expect(s.all.map(weigh)).toEqual([0, 12, 12, 16]);
  });
});

describe('the second method agrees with the hand-worked boards', () => {
  it.each([
    ['all on, 3 × 3', 3, 3, ['***', '***', '***'], { solutions: 1, fewest: 5, shortest: 1 }],
    ['all on, 4 × 4', 4, 4, ['****', '****', '****', '****'], { solutions: 16, fewest: 4, shortest: 2 }],
  ] as const)('%s', (_, rows, cols, lights, want) => {
    expect(searchLights(rows, cols, false, false, 2, board([...lights]))).toMatchObject(want);
  });
});

describe('playing', () => {
  const s = spec(3, 3);
  const start = board(['***', '***', '***']);
  it('the order does not matter, and two presses of one cell cancel out', () => {
    expect(playLights(s, start, [0, 2, 4, 6, 8])).toMatchObject({ solved: true, on: 0, legal: true });
    expect(playLights(s, start, [8, 1, 4, 0, 1, 6, 2]).solved).toBe(true);
    expect(playLights(s, start, [0, 2, 4, 6])).toMatchObject({ solved: false, on: 3 });
  });
  it('refuses cells outside the board and endless lists', () => {
    expect(playLights(s, start, [0, 2, 4, 6, 8, 9])).toMatchObject({ legal: false, solved: false });
    expect(playLights(s, start, [0.5]).legal).toBe(false);
    const long = Array.from({ length: 501 }, () => 0);
    expect(playLights(s, start, long).legal).toBe(false);
  });
});
