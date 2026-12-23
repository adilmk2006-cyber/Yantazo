/**
 * E5 — hand-checked lattice facts.
 */
import { describe, expect, it } from 'vitest';
import type { P, Seg } from '../../visual/embedded';
import { bestOverlap, isChiral, mirror, placements, transform, turn } from '../../visual/embedded';

const S = (a: P, b: P): Seg => [a, b];

describe('embedded-figure fixtures (hand-checked)', () => {
  it('turns: four quarter turns (square) and six 60° turns (triangular) come back; three 60° turns make a half turn', () => {
    let p: P = [2, -1];
    for (let i = 0; i < 4; i++) p = turn('square', p);
    expect(p).toEqual([2, -1]);
    let q: P = [2, 1];
    for (let i = 0; i < 3; i++) q = turn('tri', q);
    expect(q).toEqual([-2, -1]);
    for (let i = 0; i < 3; i++) q = turn('tri', q);
    expect(q).toEqual([2, 1]);
  });

  it('a Z-shaped path is chiral (its mirror is an S); an L and a straight run are not', () => {
    const Z = [S([0, 0], [1, 0]), S([1, 0], [1, 1]), S([1, 1], [2, 1])];
    expect(isChiral('square', Z)).toBe(true);
    expect(isChiral('square', [S([0, 0], [1, 0]), S([0, 0], [0, 1])])).toBe(false);
    expect(isChiral('square', [S([0, 0], [1, 0]), S([1, 0], [2, 0])])).toBe(false);
  });

  it('a horizontal line is found in a figure with only a vertical line (by turning it)', () => {
    expect(placements('square', [S([0, 0], [1, 0])], [S([3, 3], [3, 4])]).length).toBe(1);
  });

  it('the S figure does not contain the Z, and its closest fit is 2 of 3 lines', () => {
    const Z = [S([0, 0], [1, 0]), S([1, 0], [1, 1]), S([1, 1], [2, 1])];
    const Sfig = transform(Z, (p) => mirror('square', p));
    expect(placements('square', Z, Sfig)).toEqual([]);
    expect(bestOverlap('square', Z, Sfig)).toBe(2);
  });

  it('a Z hidden in a bigger figure is found once, after a quarter turn', () => {
    // the Z turned a quarter turn: (0,0)-(0,-1), (0,-1)-(1,-1), (1,-1)-(1,-2) … moved to start at (2, 3)
    const fig = [S([2, 3], [2, 2]), S([2, 2], [3, 2]), S([3, 2], [3, 1]), S([0, 0], [1, 0]), S([4, 4], [4, 3])];
    const Z = [S([0, 0], [1, 0]), S([1, 0], [1, 1]), S([1, 1], [2, 1])];
    expect(placements('square', Z, fig).length).toBe(1);
  });
});
