/**
 * E7 — hand-checked folds (cells numbered y·n + x; A1 is cell 0).
 */
import { describe, expect, it } from 'vitest';
import { unfold, unfoldFrom } from '../../generators/spatial/folding';

describe('folding fixtures (hand-checked)', () => {
  it('6 × 6, left half over the right, punch at E2 (4, 1): holes at B2 and E2', () => {
    // the fold line is x = 3; E (x = 4) mirrors to x = 2·3 − 1 − 4 = 1, i.e. B
    expect(unfold(6, ['L'], [[4, 1]])).toEqual([1 * 6 + 1, 1 * 6 + 4]);
  });

  it('4 × 4, left over right then top down, snip the folded corner at (2, 2): a 2 × 2 square hole in the middle', () => {
    // the corner square sits where both fold lines meet, so it opens into the four middle squares
    expect(unfold(4, ['L', 'T'], [[2, 2]])).toEqual([5, 6, 9, 10]);
  });

  it('part-unfolded: left over right, top down, punch at (3, 3); opening only the top fold gives (3, 0) and (3, 3)', () => {
    const before = { x0: 2, y0: 0, w: 2, h: 4 };
    const cells: [number, number][] = [];
    for (let y = 0; y < 4; y++) for (let x = 2; x < 4; x++) cells.push([x, y]);
    expect(unfoldFrom(4, before, cells, ['T'], [[3, 3]])).toEqual([3, 15]);
  });

  it('a diagonal fold of a 4 × 4 sheet: punch at (3, 0) gives (3, 0) and its mirror (0, 3) across the diagonal', () => {
    expect(unfold(4, ['D1'], [[3, 0]])).toEqual([3, 12]);
  });
});
