/**
 * W24 — hand-checked Venn sums, run through the generator's own verify on
 * hand-made puzzles: two groups (neither, only one, both from neither,
 * exactly one) and three groups (none by inclusion–exclusion, only A, A and
 * B only, and the "exactly two" form).
 */
import { describe, expect, it } from 'vitest';
import { wingVenn } from '../../generators/wing/venn';
import type { Puzzle } from '../../types';

const fake = (ask: string, facts: Record<string, number>, value: number) => ({ hidden: { ask, facts, regions: [] }, answer: { type: 'number', value } }) as unknown as Puzzle;
const ok = (ask: string, facts: Record<string, number>, value: number) => expect(wingVenn.verify!(fake(ask, facts, value))).toEqual([]);

describe('Venn fixtures (hand-checked)', () => {
  it('two groups', () => {
    // 50 asked, 30 in A, 25 in B, 10 in both: at least one 45, neither 5; only A 20
    ok('neither', { N: 50, A: 30, B: 25, AB: 10 }, 5);
    ok('onlyA', { N: 50, A: 30, B: 25, AB: 10 }, 20);
    // 50 asked, 30 in A, 25 in B, 5 in neither: at least one 45, so both = 30 + 25 − 45 = 10; exactly one = 20 + 15 = 35
    ok('both', { N: 50, A: 30, B: 25, neither: 5 }, 10);
    ok('exactlyOne', { N: 50, A: 30, B: 25, neither: 5 }, 35);
    expect(wingVenn.verify!(fake('neither', { N: 50, A: 30, B: 25, AB: 10 }, 15))).not.toEqual([]); // 50 − 30 − 25 + 2·10 is wrong
  });

  it('three groups', () => {
    // regions: only A 10, only B 8, only C 6, AB only 4, AC only 3, BC only 2, all three 5, none 7 → N 45
    // A = 10+4+3+5 = 22, B = 8+4+2+5 = 19, C = 6+3+2+5 = 16; AB = 9, AC = 8, BC = 7, T = 5
    const f = { N: 45, A: 22, B: 19, C: 16, AB: 9, AC: 8, BC: 7, T: 5 };
    ok('none3', f, 7); // 45 − (57 − 24 + 5) = 7
    ok('only3', f, 10); // 22 − 9 − 8 + 5 = 10
    ok('pairOnly', f, 4); // 9 − 5
    // exactly two = 4 + 3 + 2 = 9; exactly one = 57 − 2·9 − 3·5 = 24 = 10 + 8 + 6
    ok('one4', { N: 45, A: 22, B: 19, C: 16, E2: 9, T: 5 }, 24);
    ok('none4', { N: 45, A: 22, B: 19, C: 16, E2: 9, T: 5 }, 7);
  });
});
