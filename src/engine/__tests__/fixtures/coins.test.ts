/**
 * W19 — hand-checked counterfeit-coin facts: the classic twelve coins in
 * three weighings (4 against 4 first, and nothing else), thirteen coins
 * needing a spare genuine coin (5 against 4 and the genuine coin), the
 * fewest weighings when the direction is known (⌈log₃ N⌉), and reading
 * results by hand.
 */
import { describe, expect, it } from 'vitest';
import { consistent, firstWeighingWorks, minWeighings, start } from '../../curios/coins';

const z = { u: 0, h: 0, l: 0, g: 0 };
const P = (u: number, g = 0) => ({ ...z, u, g });

describe('counterfeit-coin fixtures (hand-checked)', () => {
  it('twelve coins, three weighings: only 4 against 4 works first', () => {
    // 3 v 3: a balance leaves 6 unknown coins = 12 possibilities > 9. 5 v 5: a tilt leaves 10 > 9.
    const s = start(12);
    expect([1, 2, 3, 4, 5, 6].filter((a) => firstWeighingWorks(s, P(a), P(a), 3))).toEqual([4]);
  });

  it('thirteen coins cannot be done in three — unless a known genuine coin helps (5 against 4 + genuine)', () => {
    expect(minWeighings(13)).toBe(4);
    const s = start(13, undefined, 1);
    expect(firstWeighingWorks(s, P(5), P(4, 1), 3)).toBe(true);
    expect(firstWeighingWorks(s, P(4), P(4), 3)).toBe(false); // a balance leaves 5 unknown coins: 10 > 9
  });

  it('fewest weighings', () => {
    // direction known: ⌈log₃ N⌉ — 3 coins in 1, 9 in 2, 10 needs 3, 27 in 3, 28 needs 4
    expect([3, 4, 9, 10, 27, 28].map((n) => minWeighings(n, 'heavy'))).toEqual([1, 2, 2, 3, 3, 4]);
    // direction unknown: 3 coins need 2; up to 12 coins need 3 ((3³ − 3) / 2 = 12)
    expect([3, 4, 12].map((n) => minWeighings(n))).toEqual([2, 3, 3]);
    // two coins can never be told apart without a genuine one
    expect(minWeighings(2)).toBe(Infinity);
  });

  it('reading results by hand', () => {
    // 8 coins, the fake is lighter. 1 3 5 6 v 2 4 7 8: right down → fake among 1 3 5 6. 1 5 8 v 2 6 7: left down → fake among 2 6 7 → coin 6.
    const r = consistent(
      8,
      [
        { left: [1, 3, 5, 6], right: [2, 4, 7, 8] },
        { left: [1, 5, 8], right: [2, 6, 7] },
      ],
      ['right', 'left'],
      'light',
    );
    expect(r).toEqual([{ coin: 6, heavy: false }]);
    // direction unknown, 3 coins: 1 v 2 balances → coin 3; 1 v 3 right down → coin 3 is heavy
    expect(
      consistent(
        3,
        [
          { left: [1], right: [2] },
          { left: [1], right: [3] },
        ],
        ['level', 'right'],
      ),
    ).toEqual([{ coin: 3, heavy: true }]);
  });
});
