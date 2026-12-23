/**
 * E4 — hand-checked stacks.
 */
import { describe, expect, it } from 'vitest';
import { frontView, maxCubes, minCubes, picture, rightView, topsVisible, topView, total, visibleCubes } from '../../spatial/blocks';

describe('block fixtures (hand-checked)', () => {
  it('a single cube hides the floor square it stands on, and shows three faces', () => {
    const pic = picture([[1]]);
    const kinds = [...pic.values()].map((v) => v.kind).sort();
    expect(kinds).toEqual(['east', 'east', 'south', 'south', 'top', 'top']);
  });

  it('a cube on top of another covers the lower top face exactly; a neighbour hides the shared side', () => {
    // two cubes side by side: the left one's right face is hidden by the right one's top and front faces
    expect(
      [...picture([[1, 1]]).values()]
        .filter((v) => v.cube === '0,0,0')
        .map((v) => v.kind)
        .sort(),
    ).toEqual(['south', 'south', 'top', 'top']);
    const one = picture([[1]]);
    const two = picture([[2]]);
    // the lower cube's top is gone; its two side faces still show below the upper cube's
    expect([...two.values()].filter((v) => v.kind === 'top').every((v) => v.cube === '0,0,1')).toBe(true);
    expect(
      [...two.values()]
        .filter((v) => v.cube === '0,0,0')
        .map((v) => v.kind)
        .sort(),
    ).toEqual(['east', 'east', 'south', 'south']);
    expect(one.size).toBe(6);
    expect(two.size).toBe(10); // the upper cube's six triangles and the lower cube's four side triangles
  });

  it('a tall column in front of a short one hides its top', () => {
    // back-left (0,0) height 1, front-right (1,1) height 2: the front column covers the back one's top along the line of sight
    expect(
      topsVisible([
        [1, 0],
        [0, 2],
      ]),
    ).toBe(false);
    expect(
      topsVisible([
        [2, 0],
        [0, 1],
      ]),
    ).toBe(true);
  });

  it('counts: an L of heights 3, 2 / 1 — 6 cubes, 5 in view (the one under the 2-column’s top shows its sides)', () => {
    const h = [
      [3, 2],
      [1, 0],
    ];
    expect(total(h)).toBe(6);
    // every cube shows a face except the bottom cube of the 3-column, hidden behind the 2-column and the 1-column
    expect(visibleCubes(h)).toBe(5);
  });

  it('views of [[3, 0, 1], [0, 2, 2]]', () => {
    const h = [
      [3, 0, 1],
      [0, 2, 2],
    ];
    expect(frontView(h)).toEqual([3, 2, 2]); // tallest in each line, left to right
    expect(rightView(h)).toEqual([2, 3]); // front row first
    expect(topView(h)).toEqual([
      [true, false, true],
      [false, true, true],
    ]);
  });

  it('fewest and most cubes for front 3, 1, 2 and right 3, 2', () => {
    // most: each square min(front, right): rows (front-first 3, 2) → back row y=0 has right 2, front row y=1 has right 3
    // back row: min(3,2) + min(1,2) + min(2,2) = 2 + 1 + 2 = 5; front row: 3 + 1 + 2 = 6 → 11
    expect(maxCubes([3, 1, 2], [3, 2])).toBe(11);
    // fewest: height 3 needed once by each view → one column of 3; height 2: front 1, right 1 → one column of 2; height 1: front 1 → one column of 1: 3 + 2 + 1 = 6
    expect(minCubes([3, 1, 2], [3, 2])).toBe(6);
  });
});
