/**
 * G6 — hand-checked hat puzzles.
 */
import { describe, expect, it } from 'vitest';
import { knows, run, worlds } from '../../games/hats';

describe('hat fixtures (hand-checked)', () => {
  it('three in a line, 3 red and 2 white: the back two can’t tell, so the front hat is red', () => {
    // The back person would know only on seeing two whites (then theirs is red). "Can't tell" rules out W,W in front.
    // The middle would know only on seeing white in front (then theirs must be red, since W,W is gone). "Can't tell" rules out a white front hat.
    const g = { n: 3, counts: [3, 2], layout: 'line' as const };
    expect(worlds(g).length).toBe(7); // 2³ − 1 (three whites impossible)
    const st = run(g, [
      { who: 0, know: false },
      { who: 1, know: false },
    ]);
    expect(st.map((s) => s.length)).toEqual([6, 4]);
    expect(new Set(st[1].map((w) => w[2]))).toEqual(new Set([0]));
  });

  it('a circle of three with one white and three red: whoever sees two reds cannot tell', () => {
    const g = { n: 3, counts: [3, 1], layout: 'circle' as const };
    // hats R,R,R: each sees two reds; own could be R or W → nobody knows at first
    expect(knows(g, worlds(g), 0, [0, 0, 0])).toBe(false);
    // hats W,R,R: the two reds each see one white → since there is only one white, they know they are red
    expect(knows(g, worlds(g), 1, [1, 0, 0])).toBe(true);
    // and the white one sees two reds → cannot tell
    expect(knows(g, worlds(g), 0, [1, 0, 0])).toBe(false);
  });

  it('with exactly enough hats nothing is hidden, so a count can settle it', () => {
    // 2 people in a line, 1 red and 1 white: the back person sees the front hat and knows at once
    const g = { n: 2, counts: [1, 1], layout: 'line' as const };
    expect(knows(g, worlds(g), 0, [0, 1])).toBe(true);
    expect(knows(g, worlds(g), 1, [0, 1])).toBe(false);
  });
});
