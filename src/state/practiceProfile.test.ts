/**
 * Phase 5 — practice profile data: the formulas on fixed fixtures, what is
 * recorded (first attempts only, with the local day, at most 40), the
 * sanitiser on an old profile, and the summary sentence.
 */
import { describe, expect, it } from 'vitest';
import type { Category, Difficulty } from '../engine/types';
import { ALL_CATEGORIES, CATEGORIES } from '../engine/types';
import type { AttemptRecord, Profile } from './progress';
import { TIERED_LIMIT, dayNumber, emptyProfile, recordAttempt, sanitizeProfile } from './progress';
import { MIN_ATTEMPTS, allTimeValue, axisValues, last30Value, profileSummary } from './practiceProfile';

function attempt(over: Partial<AttemptRecord> = {}): AttemptRecord {
  return {
    ref: { generator: 'logic.order', version: 1, difficulty: 1, seed: 'x' },
    category: 'logic',
    family: 'Ordering',
    title: 'T',
    difficulty: 1,
    outcome: 'correct',
    score: 1,
    hintsUsed: 0,
    timeMs: 1000,
    replay: false,
    mode: 'endless',
    ...over,
  };
}
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
function play(p: Profile, recs: [Partial<AttemptRecord>, Date][]): Profile {
  for (const [r, when] of recs) p = recordAttempt(p, attempt(r), when).profile;
  return p;
}

describe('practice profile — formulas', () => {
  it('day numbers count local calendar days from 2000-01-01', () => {
    expect(dayNumber(at(2000, 1, 1, 0))).toBe(0);
    expect(dayNumber(at(2000, 1, 1, 23))).toBe(0);
    expect(dayNumber(at(2000, 1, 2, 0))).toBe(1);
    expect(dayNumber(at(2001, 1, 1))).toBe(366); // 2000 was a leap year
    expect(dayNumber(at(2026, 12, 24))).toBe(9854);
  });

  it('all time is Σ correct × (tier / 4) over Σ attempts, from byDifficulty', () => {
    const p = emptyProfile(0);
    const s = p.categories.logic;
    s.byDifficulty = { 1: { attempts: 2, correct: 0 }, 2: { attempts: 2, correct: 2 }, 3: { attempts: 0, correct: 0 }, 4: { attempts: 4, correct: 4 } };
    // (2 × 0.5 + 4 × 1) / 8 = 0.625
    expect(allTimeValue(s)).toBeCloseTo(62.5, 10);
    s.byDifficulty = { 1: { attempts: 5, correct: 5 }, 2: { attempts: 0, correct: 0 }, 3: { attempts: 0, correct: 0 }, 4: { attempts: 0, correct: 0 } };
    expect(allTimeValue(s)).toBeCloseTo(25, 10); // perfect at the easiest tier is a quarter
    s.byDifficulty = { 1: { attempts: 1, correct: 1 }, 2: { attempts: 1, correct: 1 }, 3: { attempts: 1, correct: 1 }, 4: { attempts: 1, correct: 1 } };
    expect(allTimeValue(s)).toBeNull(); // 4 attempts: not enough data yet
  });

  it('works at once for an existing player, from data recorded before the profile existed', () => {
    const old = sanitizeProfile({ version: 1, categories: { visual: { attempts: 10, correct: 6, byDifficulty: { 1: { attempts: 4, correct: 4 }, 3: { attempts: 6, correct: 2 } } } } })!;
    // (4 × 0.25 + 2 × 0.75) / 10 = 0.25
    expect(allTimeValue(old.categories.visual)).toBeCloseTo(25, 10);
    expect(last30Value(old.categories.visual, dayNumber(at(2027, 1, 1)))).toBeNull();
  });

  it('the last 30 days is the mean of score × (tier / 4) over today and the 29 days before', () => {
    const today = at(2027, 3, 31);
    let p = emptyProfile(0);
    p = play(p, [
      [{ difficulty: 4 }, at(2027, 3, 2)], // 29 days before today: in
      [{ difficulty: 4, hintsUsed: 1 }, at(2027, 3, 10)], // 0.75 × 1
      [{ difficulty: 2, hintsUsed: 3 }, at(2027, 3, 20)], // 0.5 × 0.5
      [{ difficulty: 2, outcome: 'incorrect', score: 0.5 }, at(2027, 3, 30)], // 0.25 × 0.5
      [{ difficulty: 1, outcome: 'revealed', score: 0 }, at(2027, 3, 31)], // 0
      [{ difficulty: 4 }, at(2027, 3, 1)], // 30 days before: out
    ]);
    const s = p.categories.logic;
    expect(s.tiered).toHaveLength(6);
    // (1 + 0.75 + 0.25 + 0.125 + 0) / 5 = 0.425
    expect(last30Value(s, dayNumber(today))).toBeCloseTo(42.5, 10);
    // one fewer inside the window → not enough data yet
    expect(last30Value(s, dayNumber(at(2027, 4, 1)))).toBeNull();
    const [axis] = axisValues(p, ['logic'], today);
    expect(axis).toMatchObject({ category: 'logic', attempts: 6, recentAttempts: 5 });
    expect(axis.last30).toBeCloseTo(42.5, 10);
  });
});

describe('practice profile — what is recorded', () => {
  it('records first attempts only (not replays, practice or skips), with the attempt’s local day', () => {
    const when = at(2027, 2, 14, 23);
    let p = emptyProfile(0);
    p = play(p, [
      [{}, when],
      [{ outcome: 'revealed', score: 0 }, when],
      [{ replay: true }, when],
      [{ practice: true, category: 'observation' }, when],
      [{ outcome: 'skipped', score: 0 }, when],
    ]);
    expect(p.categories.logic.tiered).toEqual([
      { d: 1, s: 1, day: dayNumber(when) },
      { d: 1, s: 0, day: dayNumber(when) },
    ]);
    expect(p.categories.observation.tiered).toEqual([]);
  });

  it('keeps at most 40 entries, newest last', () => {
    let p = emptyProfile(0);
    for (let i = 0; i < 45; i++) p = recordAttempt(p, attempt({ difficulty: ((i % 4) + 1) as Difficulty }), at(2027, 1, 1 + i)).profile;
    const t = p.categories.logic.tiered;
    expect(t).toHaveLength(TIERED_LIMIT);
    expect(t[t.length - 1].day).toBe(dayNumber(at(2027, 1, 45)));
    expect(t[0].day).toBe(dayNumber(at(2027, 1, 6)));
  });
});

describe('practice profile — sanitiser', () => {
  it('fills an empty list for profiles saved before the practice profile, in every category', () => {
    const old = { version: 1, xp: 120, categories: { logic: { attempts: 3, correct: 2, byDifficulty: { 1: { attempts: 3, correct: 2 } } } } };
    const p = sanitizeProfile(old)!;
    for (const c of ALL_CATEGORIES) expect(p.categories[c].tiered).toEqual([]);
    expect(p.categories.logic.attempts).toBe(3);
  });

  it('drops malformed entries and trims to the newest 40', () => {
    const tiered = [
      { d: 5, s: 1, day: 3 },
      { d: 2, s: 1.5, day: 3 },
      { d: 2, s: 0.5, day: -1 },
      'x',
      null,
      { d: 3, s: 0.75, day: 9000, extra: true },
      ...Array.from({ length: 45 }, (_, i) => ({ d: 1, s: 1, day: i })),
    ];
    const p = sanitizeProfile({ version: 1, categories: { fluid: { attempts: 1, tiered } } })!;
    const t = p.categories.fluid.tiered;
    expect(t).toHaveLength(TIERED_LIMIT);
    expect(t.every((x) => [1, 2, 3, 4].includes(x.d) && x.s >= 0 && x.s <= 1 && Number.isInteger(x.day) && x.day >= 0)).toBe(true);
    expect(Object.keys(t[0]).sort()).toEqual(['d', 'day', 's']);
    expect(t[t.length - 1].day).toBe(44);
    expect(sanitizeProfile({ version: 1, categories: { fluid: { tiered: 'nope' } } })!.categories.fluid.tiered).toEqual([]);
  });
});

describe('practice profile — summary sentence', () => {
  const make = (rows: [Category, number, number][]) => {
    // [category, all time, last 30] as AxisValue-like rows
    return rows.map(([category, a, r]) => ({ category, allTime: a < 0 ? null : a, last30: r < 0 ? null : r, attempts: a < 0 ? 2 : 10, recentAttempts: r < 0 ? 1 : 6 }));
  };
  it('names the strongest and weakest axis and the biggest 30-day change', () => {
    const s = profileSummary(
      make([
        ['visual', 40, 45],
        ['logic', 70, 58],
        ['fluid', 20, -1],
        ['riddle', -1, -1],
      ]),
    );
    expect(s).toBe('Strongest: Logic & Deduction (70). Weakest: Fluid Reasoning (20). Biggest 30-day change: Logic & Deduction, down 12 (70 all time, 58 in the last 30 days).');
  });
  it('says what to do when there is no data', () => {
    expect(profileSummary(make([['visual', -1, -1]]))).toMatch(new RegExp(`at least ${MIN_ATTEMPTS} puzzles`));
    expect(
      profileSummary(
        make([
          ['visual', 33, -1],
          ['logic', -1, -1],
        ]),
      ),
    ).toMatch(/only category with enough first attempts so far \(33\)\. Play at least 5 first attempts in a category within 30 days/);
  });
  it('uses practice-profile wording only', () => {
    const p = play(
      emptyProfile(0),
      Array.from({ length: 6 }, (_, i) => [{ difficulty: 3 as Difficulty }, at(2027, 1, 1 + i)] as [Partial<AttemptRecord>, Date]),
    );
    const text = profileSummary(axisValues(p, [...CATEGORIES], at(2027, 1, 10)));
    expect(text).not.toMatch(/\bIQ\b|intelligen|abilit/i);
  });
});
