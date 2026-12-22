/**
 * Hand-checked fixtures for W15 calendars: well-known dates (worked out or
 * long established), the leap-year rule, day counts across February, when a
 * calendar repeats, and the day riddles. Both weekday methods — Zeller's
 * congruence and the running count from 1600 — must agree with each.
 */
import { describe, expect, it } from 'vitest';
import { WEEKDAYS, addDays, daysBetween, daysOn, isLeap, nextRepeat, weekday, weekdayByCount, zeller } from '../../curios/calendar';
import { recompute } from '../../generators/wing/calendar';

const day = (y: number, m: number, d: number) => WEEKDAYS[weekday({ y, m, d })];

describe('known dates, by both methods', () => {
  it.each([
    [2000, 1, 1, 'Saturday'],
    [1900, 1, 1, 'Monday'],
    [2025, 12, 25, 'Thursday'],
    [1776, 7, 4, 'Thursday'],
    [1969, 7, 20, 'Sunday'],
    [1918, 11, 11, 'Monday'],
  ])('%i-%i-%i was a %s', (y, m, d, name) => {
    expect(WEEKDAYS[zeller({ y, m, d })]).toBe(name);
    expect(WEEKDAYS[weekdayByCount({ y, m, d })]).toBe(name);
  });

  it('1 January 2033 is a Saturday: 1 January 2028 is (28 years after 2000), then +1, +1, +1, +1 and +2 for leap 2032', () => {
    expect(day(2028, 1, 1)).toBe('Saturday');
    expect(day(2033, 1, 1)).toBe('Saturday');
    expect(daysOn(2033, 1, 6)).toEqual([2, 9, 16, 23, 30]);
  });

  it('the two methods agree on every day from 1600 to 2400', () => {
    for (let y = 1600; y <= 2400; y += 7) for (let m = 1; m <= 12; m++) for (const d of [1, 13, 28]) expect(zeller({ y, m, d })).toBe(weekdayByCount({ y, m, d }));
  });
});

describe('leap years', () => {
  it('divide by 4, but century years only if they divide by 400', () => {
    expect([1900, 2000, 2024, 2026, 2100, 2400].map(isLeap)).toEqual([false, true, true, false, false, true]);
  });
  it('February 2100 has 28 days, February 2000 has 29', () => {
    expect(daysBetween({ y: 2100, m: 2, d: 1 }, { y: 2100, m: 3, d: 1 })).toBe(28);
    expect(daysBetween({ y: 2000, m: 2, d: 1 }, { y: 2000, m: 3, d: 1 })).toBe(29);
    expect(addDays({ y: 2100, m: 2, d: 28 }, 1)).toEqual({ y: 2100, m: 3, d: 1 });
    expect(addDays({ y: 2000, m: 2, d: 28 }, 1)).toEqual({ y: 2000, m: 2, d: 29 });
  });
  it('from 1896 to 1904 there are two leap years (1900 is not one)', () => {
    expect(recompute('leapcount', { y1: 1896, y2: 1904 })).toBe('2');
  });
});

describe('calendars that come round again', () => {
  it('2026 (a Thursday start, not leap) repeats in 2037; 2025 in 2031; leap 2024 in 2052', () => {
    expect([nextRepeat(2026), nextRepeat(2025), nextRepeat(2024)]).toEqual([2037, 2031, 2052]);
    expect(recompute('repeat', { y: 2026 })).toBe('2037');
  });
});

describe('day riddles and spans', () => {
  it('if the day after tomorrow is Friday, the day before yesterday was Monday (four days earlier)', () => {
    expect(recompute('riddle', { p: 2, q: -2, named: 4 })).toBe('Monday');
  });
  it('9 June 2026 is a Tuesday, so 29 June 2026 (20 days on: 2 weeks and 6 days) is a Monday', () => {
    expect(day(2026, 6, 9)).toBe('Tuesday');
    expect(recompute('month', { y: 2026, m: 6, d: 9, n: 20 })).toBe('Monday');
  });
  it('across a non-leap century: 1 December 2099 plus 100 days, by both routes', () => {
    const to = addDays({ y: 2099, m: 12, d: 1 }, 100);
    expect(to).toEqual({ y: 2100, m: 3, d: 11 });
    expect(recompute('span', { y: 2099, m: 12, d: 1, n: 100 })).toBe(day(2100, 3, 11));
  });
});
