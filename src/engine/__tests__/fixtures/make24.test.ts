/**
 * W16 — hand-checked make-24 fixtures. Each "only way" set is a well-known
 * hard 24 whose single solution is worked out by hand in the comment.
 */
import { describe, expect, it } from 'vitest';
import { canonical, distinctSolutions, judge, parse, solve } from '../../curios/make24';
import { rpnCanonicalSolutions } from '../../curios/make24Check';
import { OPS } from '../../curios/make24';

const value = (t: string) => {
  const p = parse(t);
  return p.ok ? `${p.value!.n}/${p.value!.d}` : p.error;
};

describe('make-24 fixtures (hand-checked)', () => {
  it('reads typed calculations exactly, with precedence and brackets', () => {
    expect(value('8 / (3 - 8/3)')).toBe('24/1'); // 3 − 8/3 = 1/3; 8 ÷ 1/3 = 24
    expect(value('2 + 3 * 4')).toBe('14/1');
    expect(value('(2 + 3) x 4')).toBe('20/1');
    expect(value('12 − 6 − 2')).toBe('4/1'); // left to right
    expect(value('12 ÷ 6 ÷ 2')).toBe('1/1');
    expect(value('5 × (5 − 1 ÷ 5)')).toBe('24/1'); // 1/5 → 24/5 → 24
    expect(parse('4 / (2 − 2)').error).toMatch(/zero/);
    expect(parse('(1 + 2').error).toMatch(/not closed/);
    expect(parse('-3 + 27').error).toMatch(/minus/);
    expect(parse('3 + ').error).toMatch(/too soon/);
  });

  it('judges answers: every number once, allowed signs, the target', () => {
    const n = [3, 3, 8, 8];
    expect(judge('8 / (3 - 8 / 3)', n, 24, OPS).ok).toBe(true);
    expect(judge('8 * 3', n, 24, OPS).reason).toMatch(/each once/);
    expect(judge('8 * 3 + 8 - 8', n, 24, OPS).reason).toMatch(/each once/); // 3 used once, 8 three times
    expect(judge('8 + 8 + 3 + 3', n, 24, OPS).reason).toBe('it makes 22, not 24');
    expect(judge('8 / (3 - 8 / 3)', n, 24, ['+', '−', '×']).reason).toMatch(/÷ is not allowed/);
  });

  it('counts rearrangements of + and × once', () => {
    const forms = (t: number[]) => new Set(solve(t, 10).map(canonical));
    // 1 + 2 + 3 + 4 in every order and bracketing is one way
    const one = solve([1, 2, 3, 4], 10).filter((e) => !/[−×÷]/.test(e.s));
    expect(one.length).toBeGreaterThan(10);
    expect(new Set(one.map(canonical)).size).toBe(1);
    // a − (b − c) is the same way as a + c − b
    expect(forms([1, 2, 3, 4]).size).toBe(rpnCanonicalSolutions([1, 2, 3, 4], 10, OPS).size);
  });

  it('finds the only way for well-known hard 24s', () => {
    const only = (ns: number[], s: string) => {
      const sols = distinctSolutions(ns, 24);
      expect(sols.length, ns.join()).toBe(1);
      expect(judge(s, ns, 24, OPS).ok, s).toBe(true);
      expect(canonical(sols[0])).toBe(canonical(solve(ns, 24).find((e) => judge(e.s, ns, 24, OPS).ok && parse(e.s).ok && e.s.replace(/\s/g, '') === s.replace(/\s/g, ''))!));
      expect(rpnCanonicalSolutions(ns, 24, OPS).size).toBe(1);
    };
    only([3, 3, 8, 8], '8 ÷ (3 − 8 ÷ 3)'); // 8/3 = 2 2/3; 3 − 8/3 = 1/3; 8 ÷ 1/3 = 24
    only([1, 5, 5, 5], '5 × (5 − 1 ÷ 5)'); // 1/5; 5 − 1/5 = 24/5; × 5 = 24
    only([3, 3, 7, 7], '7 × (3 + 3 ÷ 7)'); // 3/7; 3 + 3/7 = 24/7; × 7 = 24
    only([1, 3, 4, 6], '6 ÷ (1 − 3 ÷ 4)'); // 3/4; 1 − 3/4 = 1/4; 6 ÷ 1/4 = 24
  });

  it('knows sets that cannot make 24', () => {
    // 1,1,1,1: the biggest is (1+1)×(1+1) = 4. 1,1,1,2: at most (1+1+1)×2 = 6. 1,1,2,2: at most (1+1)×2×2... = 8 or (1+2)(1+2) = 9.
    for (const ns of [
      [1, 1, 1, 1],
      [1, 1, 1, 2],
      [1, 1, 2, 2],
      [1, 1, 1, 3],
    ]) {
      expect(solve(ns, 24).length, ns.join()).toBe(0);
      expect(rpnCanonicalSolutions(ns, 24, OPS).size).toBe(0);
    }
    // 1,1,1,8: (1+1+1)×8 = 24
    expect(judge('(1 + 1 + 1) × 8', [1, 1, 1, 8], 24, OPS).ok).toBe(true);
    expect(solve([1, 1, 1, 8], 24).length).toBeGreaterThan(0);
  });

  it('respects a forbidden sign', () => {
    // 4,4,10,10: (10 × 10 − 4) ÷ 4 = 24 — with ÷; without ÷ there is no way
    expect(judge('(10 × 10 − 4) ÷ 4', [4, 4, 10, 10], 24, OPS).ok).toBe(true);
    expect(distinctSolutions([4, 4, 10, 10], 24).length).toBe(1);
    expect(distinctSolutions([4, 4, 10, 10], 24, ['+', '−', '×']).length).toBe(0);
  });
});
