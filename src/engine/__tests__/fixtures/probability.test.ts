/**
 * Hand-checked fixtures for W5 `wing.probability`. Each answer was worked
 * out on paper (the working is written next to it) and must agree with the
 * brute-force enumerator the verifier uses, and with the closed forms the
 * explanations use.
 */
import { describe, expect, it } from 'vitest';
import { chanceTruth } from '../../chance/enumerate';
import { frac, show } from '../../chance/frac';
import { penneyExact } from '../../chance/scenarios';

const S = (f: ReturnType<typeof frac>) => show(f);

describe('doors', () => {
  it('classic: a knowing host, 3 doors — switching wins 2/3', () => {
    /*
     * You pick door 1. Prize behind 1 (1/3): host opens 2 or 3, switching loses.
     * Prize behind 2 (1/3): host must open 3, switching to 2 wins. Prize behind 3 (1/3): host
     * opens 2, switching wins. Switching wins 2 cases of 3: 2/3.
     */
    expect(S(chanceTruth({ mode: 'monty', doors: 3, opened: 1, host: 'knows' }))).toBe('2/3');
  });

  it('a host who opens at random and happens to show nothing — 1/2', () => {
    /*
     * You pick door 1; the host opens door 2 or 3 at random (1/2 each).
     * Prize 1 (1/3): either door is empty → 1/3 total, switching loses.
     * Prize 2 (1/3): he shows the prize half the time; empty only when he opens 3 → 1/6, switch wins.
     * Prize 3 (1/3): empty only when he opens 2 → 1/6, switch wins.
     * Given an empty door: switching wins (1/6 + 1/6) / (1/3 + 1/6 + 1/6) = (1/3)/(2/3) = 1/2.
     */
    expect(S(chanceTruth({ mode: 'monty', doors: 3, opened: 1, host: 'random' }))).toBe('1/2');
  });

  it('4 doors, a knowing host opens one, you switch at random to one of the two others — 3/8', () => {
    // first pick wrong with 3/4; then the prize is behind one of the 2 other closed doors: 3/4 × 1/2
    expect(S(chanceTruth({ mode: 'monty', doors: 4, opened: 1, host: 'knows' }))).toBe('3/8');
  });
});

describe('boys and girls', () => {
  /*
   * Older–younger: BB, BG, GB, GG equally likely.
   *   at least one boy → BB, BG, GB: P(BB) = 1/3.
   *   the older is a boy → BB, BG: P(BB) = 1/2.
   * Tuesday: 14 types per child (sex × day), 196 families. Families with no Tuesday boy:
   *   13 × 13 = 169, so 27 have one. Two boys with at least one Tuesday boy: 7 × 7 − 6 × 6 = 13.
   *   P = 13/27.
   */
  it('at least one boy 1/3, the older a boy 1/2, a Tuesday boy 13/27', () => {
    expect(S(chanceTruth({ mode: 'both-given-one', item: 'children' }))).toBe('1/3');
    expect(S(chanceTruth({ mode: 'both-given-specific', item: 'children' }))).toBe('1/2');
    expect(S(chanceTruth({ mode: 'trait-boy', trait: 'weekday' }))).toBe('13/27');
  });
});

describe('dice, cards and colours', () => {
  it('two dice add up to 7: 6/36 = 1/6; to 8 or more: 15/36 = 5/12', () => {
    // 7: (1,6),(2,5),(3,4),(4,3),(5,2),(6,1). 8+: 5 + 4 + 3 + 2 + 1 = 15 rolls.
    expect(S(chanceTruth({ mode: 'dice-sum', target: 7 }))).toBe('1/6');
    expect(S(chanceTruth({ mode: 'dice-atleast', target: 8 }))).toBe('5/12');
  });

  it('at least one six in 4 rolls (de Méré): 1 − 625/1296 = 671/1296', () => {
    expect(S(chanceTruth({ mode: 'at-least-one-six', rolls: 4 }))).toBe('671/1296');
  });

  it('second card a heart after a heart: 12/51 = 4/17', () => {
    expect(S(chanceTruth({ mode: 'second-card', prop: { kind: 'suit', suit: 'hearts' } }))).toBe('4/17');
  });

  it('3 people, 4 colours: all differ 4·3·2/64 = 24/64, so a shared colour 40/64 = 5/8', () => {
    expect(S(chanceTruth({ mode: 'collision', people: 3, colours: 4 }))).toBe('5/8');
  });

  it('Grime dice: each beats the next in 20 of 36 face pairs', () => {
    /*
     * A 2,2,4,4,9,9 vs B 1,1,6,6,8,8: the 2s beat the 1s (2·2), the 4s beat the 1s (2·2),
     * the 9s beat everything (2·6): 4 + 4 + 12 = 20 → 5/9. Likewise B over C and C over A.
     */
    const A = [2, 2, 4, 4, 9, 9];
    const B = [1, 1, 6, 6, 8, 8];
    const Cc = [3, 3, 5, 5, 7, 7];
    expect(S(chanceTruth({ mode: 'dice-cycle', dice: [A, B] }))).toBe('5/9');
    expect(S(chanceTruth({ mode: 'dice-cycle', dice: [B, Cc] }))).toBe('5/9');
    expect(S(chanceTruth({ mode: 'dice-cycle', dice: [Cc, A] }))).toBe('5/9');
  });
});

describe("Penney's game", () => {
  it('HH against TH: HH wins only if the first two tosses are HH — 1/4', () => {
    /*
     * Once a T appears, the next H completes TH, and HH can never come first (any HH would be
     * preceded by T H). So HH wins only by H H at the very start: 1/4.
     */
    expect(S(chanceTruth({ mode: 'penney', a: 'HH', b: 'TH' }))).toBe('1/4');
    expect(S(penneyExact('HH', 'TH').answer)).toBe('1/4');
  });

  it('three-toss classics: THH beats HHT 3/4 of the time; HTH vs HHT is 1/3', () => {
    expect(S(chanceTruth({ mode: 'penney', a: 'THH', b: 'HHT' }))).toBe('3/4');
    expect(S(penneyExact('THH', 'HHT').answer)).toBe('3/4');
    expect(S(chanceTruth({ mode: 'penney', a: 'HTH', b: 'HHT' }))).toBe('1/3');
    expect(S(penneyExact('HTH', 'HHT').answer)).toBe('1/3');
  });
});
