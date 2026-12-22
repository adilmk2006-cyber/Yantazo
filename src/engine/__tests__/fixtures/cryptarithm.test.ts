/**
 * Hand-checked fixtures for W12 cryptarithms. The answers and the working
 * in the comments were done by hand; the tests check that both solvers (the
 * column search and the independent permutation search) and the step-by-step
 * deduction agree, and that the words the player reads say the right thing.
 */
import { describe, expect, it } from 'vitest';
import type { Sum, SumTechnique } from '../../codes/cryptarithm';
import { columnStatus, firstBrokenColumn, narrateSumStep, solveByLogic, solveSum } from '../../codes/cryptarithm';
import { permutationSolutions } from '../../codes/cryptarithmCheck';
import { describeSum } from '../../codes/describe';

const T = (...t: SumTechnique[]) => new Set<SumTechnique>(t);
const both = (s: Sum, given: Record<string, number> = {}) => {
  const a = solveSum(s, 10, { given });
  const b = permutationSolutions(s, given, 10);
  expect(b).toHaveLength(a.length);
  return a;
};

describe('SEND + MORE = MONEY', () => {
  // M is the carry out of a four-digit sum: M = 1. S + 1 (+ carry) reaches 10 or more, so O is 0 (it can't be 1)
  // and S is 8 or 9. In the hundreds, E + 0 + carry ends in N and can't carry (N would be 0, O's digit), so
  // nothing is carried into the thousands: S = 9. N ≠ E, so the tens carry 1 into the hundreds: N = E + 1.
  // Then the tens: N + R (+ carry) = E + 10 means R = 9 − carry, and 9 is S's, so R = 8 with 1 carried in.
  // The units: D + E = Y + 10 with the digits left (2–7) and N = E + 1 gives E = 5, N = 6, D = 7, Y = 2.
  const s: Sum = { operands: ['SEND', 'MORE'], op: '+', result: 'MONEY' };
  const answer = { S: 9, E: 5, N: 6, D: 7, M: 1, O: 0, R: 8, Y: 2 };

  it('has exactly the one answer, 9567 + 1085 = 10652, by both solvers', () => {
    expect(both(s)).toEqual([answer]);
  });

  it('needs two columns at once (the tens with the hundreds), but no what-if', () => {
    expect(solveByLogic(s, T('column')).solved).toBeNull();
    const r = solveByLogic(s, T('column', 'pair'));
    expect(r.solved).toEqual(answer);
    const pair = r.steps.find((x) => x.technique === 'pair')!;
    expect(pair.columns).toEqual([1, 2]);
    expect(pair.fixed).toContainEqual({ letter: 'R', digit: 8 });
  });

  it('starts with the carry, in words', () => {
    const r = solveByLogic(s, T('column', 'pair'));
    expect(narrateSumStep(s, r.steps[0])).toBe(
      'MONEY is longer than the numbers added, so its first letter M is only what is carried from the thousands column: M = 1 and 1 is carried into the ten-thousands column.',
    );
    expect(narrateSumStep(s, r.steps[1])).toBe('The thousands column (S + M + carry ends in O): O = 0 and S is 8 or 9.');
  });

  it('a swap breaks a named column: with E and N swapped the units give 7 + 6 = 13, not Y = 2', () => {
    expect(firstBrokenColumn(s, { ...answer, E: 6, N: 5 })).toEqual({ j: 0, got: 3, letter: 'Y' });
    expect(firstBrokenColumn(s, answer)).toBeNull();
  });

  it('the column check judges only what is known', () => {
    expect(columnStatus(s, { D: 7, E: 5, Y: 2 })).toEqual(['ok', 'open', 'open', 'open', 'open']);
    expect(columnStatus(s, { D: 7, E: 5, Y: 3 })).toEqual(['bad', 'open', 'open', 'open', 'open']);
    expect(columnStatus(s, answer)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
  });

  it('is described for screen readers, with and without digits', () => {
    expect(describeSum({ kind: 'sum', ...s })).toBe('SEND plus MORE equals MONEY, written in columns.');
    expect(describeSum({ kind: 'sum', ...s, digits: { S: '9', E: '5', N: '6', D: '7' }, wrong: ['E'] })).toBe('SEND (9567) plus MORE (???5) equals MONEY (??65?), written in columns. Wrong: E.');
  });
});

describe('MONEY − MORE = SEND (a subtraction read as an addition)', () => {
  it('has the same single answer', () => {
    expect(both({ operands: ['MONEY', 'MORE'], op: '−', result: 'SEND' })).toEqual([{ M: 1, O: 0, N: 6, E: 5, Y: 2, R: 8, S: 9, D: 7 }]);
  });
});

describe('TEN + TEN + FORTY = SIXTY (three words)', () => {
  // Units: 2N + Y ends in Y, so N is 0 or 5. Tens: 2E + T + carry ends in T, so 2E + carry ends in 0 — an
  // odd number can't, so no carry comes in: N = 0 and E = 5 (0 is N's). The tens carry 1. Then O + carry
  // ends in I with a carry out to make SIXTY one digit longer: O = 9, I = 1, 2 carried into the thousands.
  // 850 + 850 + 29786 = 31486 is the answer; two what-ifs settle T and R.
  const s: Sum = { operands: ['TEN', 'TEN', 'FORTY'], op: '+', result: 'SIXTY' };
  const answer = { T: 8, E: 5, N: 0, F: 2, O: 9, R: 7, Y: 6, S: 3, I: 1, X: 4 };

  it('has exactly the one answer by both solvers', () => {
    expect(both(s)).toEqual([answer]);
  });

  it('columns and pairs stop short; what-ifs finish it', () => {
    expect(solveByLogic(s, T('column', 'pair')).solved).toBeNull();
    const r = solveByLogic(s, T('column', 'pair', 'whatif'));
    expect(r.solved).toEqual(answer);
    expect(r.steps.filter((x) => x.technique === 'whatif').length).toBeGreaterThanOrEqual(1);
    const firstWhatIf = r.steps.find((x) => x.technique === 'whatif')!;
    // T = 7 forces R = 8 in the hundreds (14 + R + 1 = 20 + X), and the ten-thousands column then has no room
    expect(narrateSumStep(s, firstWhatIf)).toMatch(/^Suppose T were 7\. Then .*could no longer work\. So T is not 7, which leaves T = 8\.$/);
  });
});

describe('FEE × R = TIRE (a word times one letter)', () => {
  // Units: E × R ends in E, so E(R − 1) ends in 0: E = 5 with R odd, or E even with R = 6 (E = 0 makes R = 0).
  // Hand search of both cases finds four answers: 344 × 6 = 2064, 544 × 6 = 3264, 844 × 6 = 5064 and
  // 855 × 9 = 7695 (with E = 5 only R = 9 gives a tens digit equal to R). Told F = 3, only 344 × 6 = 2064 is left.
  const s: Sum = { operands: ['FEE', 'R'], op: '×', result: 'TIRE' };

  it('has four answers without the given letter, by both solvers', () => {
    const all = both(s);
    expect(all.map((x) => `${100 * x.F + 11 * x.E}×${x.R}`).sort()).toEqual(['344×6', '544×6', '844×6', '855×9']);
  });

  it('told F = 3, exactly one: 344 × 6 = 2064', () => {
    expect(both(s, { F: 3 })).toEqual([{ F: 3, E: 4, R: 6, T: 2, I: 0 }]);
    expect(solveByLogic(s, T('column', 'pair'), { F: 3 }).solved).toEqual({ F: 3, E: 4, R: 6, T: 2, I: 0 });
  });

  it('a leading zero is refused unless asked for (the wrong-option search)', () => {
    // with zero allowed at the front, 0EE × R = TIRE has no 4-digit product, but 0EE is not refused either
    expect(solveSum(s, 50, { leadingZero: true }).every((x) => x.T !== 0)).toBe(true);
    expect(solveSum(s, 50).every((x) => x.F !== 0 && x.T !== 0 && x.R !== 0)).toBe(true);
  });
});
