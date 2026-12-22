/**
 * Hand-checked fixtures for W13 base-rate puzzles. The counts and answers
 * in the comments were worked out by hand; the tests check that the engine's
 * populations, counts, percentages and pictures agree, and that `verify()`
 * really counts the picture (a doctored picture fails).
 */
import { describe, expect, it } from 'vitest';
import type { Setup } from '../../chance/baserate';
import { chanceByCounting, countsOf, num, percent, population } from '../../chance/baserate';
import { describeIconArray } from '../../chance/describe';
import { wingBaserate } from '../../generators/wing/baserate';
import { buildPuzzle } from '../../registry';
import type { IconArrayVisual } from '../../types';

describe('the spam filter, as counts', () => {
  // 1,000 emails, 20 spam. The filter flags 18 of the 20 spam emails and 49 of the 980 genuine ones.
  // Flagged: 18 + 49 = 67, of which 18 are spam: 18 in 67 = 26.9% ≈ 27%.
  // The tempting wrong answers: the hit rate 18 in 20 = 90%; genuine emails let through 931 in 980 = 95%;
  // the base rate 20 in 1,000 = 2%.
  const s: Setup = { mode: 'alarm', N: 1000, base: { a: 20, b: 1000 }, hit: { a: 18, b: 20 }, falseAlarm: { a: 49, b: 980 } };

  it('counts 18 true alarms among 67', () => {
    expect(countsOf(s)).toEqual({ real: 20, hits: 18, falseAlarms: 49, hits2: 0, falseAlarms2: 0 });
    expect(chanceByCounting(s)).toEqual({ real: 18, of: 67 });
    expect(percent(18, 67)).toBe('27%');
  });

  it('the population has one individual per email', () => {
    const pop = population(s);
    expect(pop).toHaveLength(1000);
    expect(pop.filter((x) => x.real && x.alarm)).toHaveLength(18);
    expect(pop.filter((x) => x.real && !x.alarm)).toHaveLength(2);
    expect(pop.filter((x) => !x.real && x.alarm)).toHaveLength(49);
    expect(pop.filter((x) => !x.real && !x.alarm)).toHaveLength(931);
  });

  it('the wrong answers read as they should', () => {
    expect([percent(18, 20), percent(931, 980), percent(20, 1000)]).toEqual(['90%', '95%', '2%']);
  });
});

describe('the smoke alarm, as rates, asked about a quiet evening', () => {
  // 1 in 20 evenings has a fire; the alarm goes off on 4 in 5 of those and on 1 in 20 of the others.
  // Whole counts need N/20 and (N − N/20)/20 to be whole: 100 gives 4.75 false alarms, 200 gives 9.5,
  // 250 gives 12.5 fires — 400 is the first that works: 20 fires (16 caught, 4 missed), 380 without
  // (19 false alarms, 361 quiet). Quiet evenings: 4 + 361 = 365, of which 4 had a fire: 4 in 365 ≈ 1.1%.
  it('counts 4 missed fires among 365 quiet evenings', () => {
    const s: Setup = { mode: 'silent', N: 400, base: { a: 1, b: 20 }, hit: { a: 4, b: 5 }, falseAlarm: { a: 1, b: 20 } };
    expect(countsOf({ ...s, N: 200 })).toBeNull();
    expect(countsOf(s)).toEqual({ real: 20, hits: 16, falseAlarms: 19, hits2: 0, falseAlarms2: 0 });
    expect(chanceByCounting(s)).toEqual({ real: 4, of: 365 });
    expect(percent(4, 365)).toBe('1.1%');
  });
});

describe('two airport scanners in a row', () => {
  // 1 in 20 bags carries a forbidden item. Scanner 1 beeps for 49 in 50 of those and 1 in 10 harmless bags;
  // every bag it beeps for goes to scanner 2, which beeps for 3 in 4 of the real ones and 1 in 5 harmless ones.
  // Whole counts: the real bags must be a multiple of 50 (for 49 in 50), and 49/50 of them a multiple of 4
  // (for 3 in 4), so a multiple of 200: N a multiple of 4,000. With 4,000: 200 real (196 beep), 3,800 harmless
  // (380 beep). Scanner 2: 147 of the 196 and 76 of the 380. Twice flagged: 147 + 76 = 223, of which 147 real:
  // 147 in 223 ≈ 65.9% ≈ 66%. After scanner 1 alone it was 196 in 576 ≈ 34%.
  const s: Setup = { mode: 'twice', N: 4000, base: { a: 1, b: 20 }, hit: { a: 49, b: 50 }, falseAlarm: { a: 1, b: 10 }, hit2: { a: 3, b: 4 }, falseAlarm2: { a: 1, b: 5 } };

  it('counts 147 real bags among 223 flagged twice', () => {
    expect(countsOf({ ...s, N: 2000 })).toBeNull();
    expect(countsOf(s)).toEqual({ real: 200, hits: 196, falseAlarms: 380, hits2: 147, falseAlarms2: 76 });
    expect(chanceByCounting(s)).toEqual({ real: 147, of: 223 });
    expect([percent(147, 223), percent(196, 576)]).toEqual(['66%', '34%']);
  });
});

describe('formatting', () => {
  it('percentages: whole from 10% up, one decimal below', () => {
    expect([percent(1, 3), percent(2, 933), percent(1, 10), percent(99, 1000)]).toEqual(['33%', '0.2%', '10%', '9.9%']);
    expect([num(10000), num(980), num(1000)]).toEqual(['10,000', '980', '1,000']);
  });

  it('describes a picture for screen readers, kind by kind', () => {
    const v: IconArrayVisual = {
      kind: 'icon-array',
      icons: 'HHMFFFQQQQ',
      cols: 10,
      noun: 'parts',
      labels: { hit: 'faulty, rejected', miss: 'faulty, passed', false: 'good, rejected', quiet: 'good, passed' },
    };
    expect(describeIconArray(v)).toBe('10 parts, one icon each: 2 faulty, rejected; 1 faulty, passed; 3 good, rejected; and 4 good, passed.');
  });
});

describe('the puzzles', () => {
  it('verify() counts the picture: a doctored picture is caught', () => {
    for (const d of [1, 2, 3, 4] as const) {
      const p = buildPuzzle(wingBaserate, `fx-${d}`, d);
      expect(wingBaserate.verify!(p)).toEqual([]);
      const v = p.explanation.answerVisual as IconArrayVisual;
      // one true alarm turned into a false one: the count no longer gives the marked answer
      const doctored = { ...p, explanation: { ...p.explanation, answerVisual: { ...v, icons: v.icons.replace('H', 'F') } } };
      expect(wingBaserate.verify!(doctored).length).toBeGreaterThan(0);
    }
  });

  it('draws everyone, true alarms first, then misses, false alarms and the rest', () => {
    const p = buildPuzzle(wingBaserate, 'fx-order', 2);
    const v = p.explanation.answerVisual as IconArrayVisual;
    expect(v.icons).toMatch(/^H+M*F+Q+$/);
  });
});
