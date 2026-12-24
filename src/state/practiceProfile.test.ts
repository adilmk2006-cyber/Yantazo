/**
 * Practice profile data (Phase 9.3): the formula, day, week, month and
 * new-year boundaries, snapshots (one per finished period, also after a
 * break), the size caps, moving an old profile over, "not enough data"
 * against "blind spot", the lines under the chart and the recaps.
 */
import { describe, expect, it } from 'vitest';
import type { Category, Difficulty } from '../engine/types';
import { ALL_CATEGORIES, CATEGORIES } from '../engine/types';
import { dayNumber, dayText, monthIdOfDay, monthText, periodRange, previousPeriod, rangeText, weekIdOfDay, weekStart } from './dates';
import type { AttemptRecord, Profile } from './progress';
import { emptyProfile, recordAttempt, rollProfile, sanitizeProfile } from './progress';
import { BUCKET_DAYS, SNAPSHOTS, sanitizeLog, valueOf } from './practiceLog';
import { MIN_ATTEMPTS, insightLines, insights, profileView, recapFor, recapText, savedPeriods } from './practiceProfile';

const attempt = (over: Partial<AttemptRecord> = {}): AttemptRecord => ({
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
});
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const day = (y: number, m: number, d: number) => dayNumber(at(y, m, d));
const started = (y: number, m: number, d: number) => emptyProfile(at(y, m, d).getTime());
function play(p: Profile, recs: [Partial<AttemptRecord>, Date][]): Profile {
  for (const [r, when] of recs) p = recordAttempt(p, attempt(r), when).profile;
  return p;
}
const times = (n: number, r: Partial<AttemptRecord>, when: Date) => Array.from({ length: n }, () => [r, when] as [Partial<AttemptRecord>, Date]);
const axisOf = (p: Profile, view: 'week' | 'month' | 'all', now: Date, period: string | null = null, c: Category = 'logic') => profileView(p, [c], view, period, now).axes[0];

describe('dates', () => {
  it('counts local calendar days from 2000-01-01', () => {
    expect(dayNumber(at(2000, 1, 1, 0))).toBe(0);
    expect(dayNumber(at(2000, 1, 1, 23))).toBe(0);
    expect(day(2000, 1, 2)).toBe(1);
    expect(day(2001, 1, 1)).toBe(366); // 2000 was a leap year
    expect(day(2026, 12, 24)).toBe(9854);
  });
  it('ISO weeks and calendar months across new year and leap years', () => {
    // hand-checked against a wall calendar
    const known: [number, number, number, string][] = [
      [2026, 12, 27, '2026-W52'],
      [2026, 12, 28, '2026-W53'],
      [2027, 1, 3, '2026-W53'],
      [2027, 1, 4, '2027-W01'],
      [2024, 12, 30, '2025-W01'],
      [2028, 1, 1, '2027-W52'],
      [2028, 2, 29, '2028-W09'],
    ];
    for (const [y, m, d, id] of known) expect(weekIdOfDay(day(y, m, d)), id).toBe(id);
    expect(weekStart('2026-W53')).toBe(day(2026, 12, 28));
    expect(periodRange('week', '2026-W53')).toEqual([day(2026, 12, 28), day(2027, 1, 3)]);
    expect(previousPeriod('week', '2027-W01')).toBe('2026-W53');
    expect(periodRange('month', '2028-02')).toEqual([day(2028, 2, 1), day(2028, 2, 29)]);
    expect(periodRange('month', '2026-12')).toEqual([day(2026, 12, 1), day(2026, 12, 31)]);
    expect(previousPeriod('month', '2027-01')).toBe('2026-12');
    expect(monthIdOfDay(day(2027, 1, 1))).toBe('2027-01');
    for (let d = day(2024, 1, 1); d < day(2029, 1, 1); d++) {
      const [a, b] = periodRange('week', weekIdOfDay(d));
      expect(d >= a && d <= b && b - a === 6).toBe(true);
    }
  });
  it('writes dates and ranges in words', () => {
    expect(dayText(day(2027, 1, 14))).toBe('14 Jan 2027');
    expect(rangeText(day(2027, 1, 8), day(2027, 1, 14))).toBe('8–14 Jan 2027');
    expect(rangeText(day(2027, 1, 29), day(2027, 2, 4))).toBe('29 Jan – 4 Feb 2027');
    expect(rangeText(day(2026, 12, 28), day(2027, 1, 3))).toBe('28 Dec 2026 – 3 Jan 2027');
    expect(monthText('2027-01')).toBe('January 2027');
  });
});

describe('the formula', () => {
  it('is the average of score × tier ÷ 4 over first attempts, × 100, in every view', () => {
    const now = at(2027, 3, 31);
    // hand sum: 1×1 + 0.75×1 + 0.5×0.5 + (0.5×0.5)×0.5 + 0 = 2.125 over 5 attempts = 42.5
    const p = play(started(2027, 3, 20), [
      [{ difficulty: 4 }, at(2027, 3, 26)],
      [{ difficulty: 4, hintsUsed: 1 }, at(2027, 3, 27)],
      [{ difficulty: 2, hintsUsed: 3 }, at(2027, 3, 28)],
      [{ difficulty: 2, outcome: 'incorrect', score: 0.5 }, at(2027, 3, 30)],
      [{ difficulty: 1, outcome: 'revealed', score: 0 }, now],
    ]);
    for (const view of ['week', 'month', 'all'] as const) {
      const a = axisOf(p, view, now);
      expect(a.value, view).toBeCloseTo(42.5, 10);
      expect(a).toMatchObject({ state: 'ok', n: 5, c: 3 });
    }
    expect(valueOf({ n: 4, w: 1 })).toBe(25); // perfect at the easiest tier is a quarter
  });
  it('counts first attempts only: not replays, practice mode or skips', () => {
    const now = at(2027, 2, 14, 23);
    const p = play(started(2027, 2, 1), [...times(3, {}, now), [{ replay: true }, now], [{ practice: true, category: 'observation' }, now], [{ outcome: 'skipped', score: 0 }, now]]);
    expect(p.categories.logic.log.buckets).toEqual([{ day: dayNumber(now), n: 3, w: 0.75, c: 3 }]);
    expect(p.categories.logic.log.total).toEqual({ n: 3, w: 0.75 });
    expect(p.categories.observation.log.total.n).toBe(0);
  });
});

describe('week and month windows', () => {
  it('the week is today and the 6 days before; the comparison is the 7 before that', () => {
    const now = at(2027, 3, 31);
    const p = play(started(2027, 1, 1), [
      ...times(3, { difficulty: 4 }, at(2027, 3, 25)), // first day of the week view
      ...times(3, { difficulty: 2 }, at(2027, 3, 24)), // last day of the comparison
      ...times(3, { difficulty: 1 }, at(2027, 3, 18)), // first day of the comparison
      ...times(5, { difficulty: 3 }, at(2027, 3, 17)), // outside both
    ]);
    const v = profileView(p, ['logic'], 'week', null, now);
    expect(v.axes[0]).toMatchObject({ n: 3, value: 100, compareN: 6 });
    expect(v.axes[0].compare).toBeCloseTo((100 * (3 * 0.5 + 3 * 0.25)) / 6, 10);
    expect([v.range, v.compareRange]).toEqual(['25–31 Mar 2027', '18–24 Mar 2027']);
    // one day later everything moves on by a day, and nothing was played this week
    const later = axisOf(p, 'week', at(2027, 4, 1));
    expect(later).toMatchObject({ n: 0, state: 'none', value: null, compareN: 6 });
  });
  it('the month is the last 30 days against the 30 before, all inside the saved days', () => {
    const now = at(2027, 3, 31);
    const p = play(started(2026, 12, 1), [
      ...times(2, { difficulty: 4 }, at(2027, 1, 30)), // 60 days before today: outside
      ...times(5, { difficulty: 1 }, at(2027, 1, 31)), // 59 days before: the oldest day the comparison needs
      ...times(5, { difficulty: 2 }, at(2027, 3, 1)), // 30 days before: in the comparison
      ...times(5, { difficulty: 4 }, at(2027, 3, 2)), // 29 days before: in the month
      ...times(1, { difficulty: 4 }, now),
    ]);
    const a = axisOf(p, 'month', now);
    expect(a).toMatchObject({ n: 6, value: 100, compareN: 10 });
    expect(a.compare).toBeCloseTo(37.5, 10);
  });
  it('has no comparison before the player had started', () => {
    const now = at(2027, 3, 5);
    const v = profileView(play(started(2027, 3, 1), times(3, {}, now)), ['logic'], 'week', null, now);
    expect(v.compareTitle).toBeNull();
    expect(v.axes[0]).toMatchObject({ compare: null, compareN: null });
  });
});

describe('not enough data against blind spot', () => {
  it('tells apart too few, none and never recorded, and never shows a 0 for them', () => {
    const now = at(2027, 3, 31);
    const p = play(started(2027, 1, 1), [...times(2, {}, now), ...times(3, { category: 'visual', outcome: 'revealed', score: 0 }, now), ...times(4, { category: 'fluid' }, now)]);
    const v = profileView(p, ['logic', 'visual', 'riddle', 'fluid'], 'week', null, now);
    expect(v.axes.map((a) => [a.state, a.value])).toEqual([
      ['few', null],
      ['ok', 0], // played three times and revealed each: that is a real 0
      ['none', null],
      ['ok', 25],
    ]);
    const m = profileView(p, ['fluid', 'riddle'], 'month', null, now);
    expect(m.axes.map((a) => a.state)).toEqual(['few', 'none']); // 4 of 5
    expect(MIN_ATTEMPTS).toEqual({ week: 3, month: 5, all: 5 });
    expect(insights(v.axes).blindSpots).toEqual(['riddle']);
    // a week that was never saved is "unknown", not a blind spot
    expect(axisOf(p, 'week', now, '2027-W01', 'riddle').state).toBe('unknown');
  });
});

describe('snapshots', () => {
  it('saves each finished week and month exactly once', () => {
    let p = play(started(2026, 12, 21), [
      ...times(3, { difficulty: 4 }, at(2026, 12, 23)), // week 52
      ...times(4, { difficulty: 2 }, at(2026, 12, 31)), // week 53, December
      ...times(2, { difficulty: 2 }, at(2027, 1, 2)), // week 53, January
    ]);
    p = rollProfile(p, at(2027, 1, 5));
    const log = p.categories.logic.log;
    expect(log.weeks).toEqual([
      { id: '2026-W52', n: 3, w: 3, c: 3 },
      { id: '2026-W53', n: 6, w: 3, c: 6 },
    ]);
    expect(log.months).toEqual([{ id: '2026-12', n: 7, w: 5, c: 7 }]);
    expect(rollProfile(p, at(2027, 1, 5, 20))).toBe(p); // the same day again: nothing to do
    expect(rollProfile(p, at(2027, 1, 10))).toBe(p); // the week has not finished
    const next = rollProfile(p, at(2027, 1, 11)).categories.logic.log;
    expect(next.weeks.map((w) => w.id)).toEqual(['2026-W52', '2026-W53', '2027-W01']);
    expect(next.weeks[2].n).toBe(0);
  });
  it('after a break of three weeks, all three are there', () => {
    let p = play(started(2027, 1, 4), times(3, { difficulty: 4 }, at(2027, 1, 6)));
    p = rollProfile(p, at(2027, 1, 27)); // Wednesday of week 4
    expect(p.categories.logic.log.weeks.map((w) => [w.id, w.n])).toEqual([
      ['2027-W01', 3],
      ['2027-W02', 0],
      ['2027-W03', 0],
    ]);
  });
  it('after a break of half a year, the last periods played are not lost before the days are dropped', () => {
    let p = play(started(2027, 1, 4), times(5, { difficulty: 4 }, at(2027, 1, 20)));
    p = rollProfile(p, at(2027, 7, 1));
    const log = p.categories.logic.log;
    expect(log.months.map((m) => [m.id, m.n])).toEqual([
      ['2027-01', 5],
      ['2027-02', 0],
      ['2027-03', 0],
      ['2027-04', 0],
      ['2027-05', 0],
      ['2027-06', 0],
    ]);
    expect(log.weeks).toHaveLength(SNAPSHOTS);
    expect(log.first).toEqual({ n: 5, w: 5, c: 5 });
    expect(log.buckets).toEqual([]);
    expect(log.from).toBe(dayNumber(at(2027, 7, 1)) - BUCKET_DAYS + 1);
  });
  it('playing again after a break saves the old periods first too', () => {
    const p = play(started(2027, 1, 4), [...times(5, { difficulty: 4 }, at(2027, 1, 20)), [{ difficulty: 1 }, at(2027, 5, 3)]]);
    const log = p.categories.logic.log;
    expect(log.months.find((m) => m.id === '2027-01')).toEqual({ id: '2027-01', n: 5, w: 5, c: 5 });
    expect(log.buckets).toEqual([{ day: day(2027, 5, 3), n: 1, w: 0.25, c: 1 }]);
    expect(log.total).toEqual({ n: 6, w: 5.25 });
  });
  it('keeps at most 62 days, 12 weeks and 12 months however long someone plays', () => {
    let p = started(2025, 1, 1);
    for (let i = 0; i < 800; i++) p = recordAttempt(p, attempt({ difficulty: ((i % 4) + 1) as Difficulty }), new Date(2025, 0, 1 + i, 12)).profile;
    const now = new Date(2025, 0, 800, 12);
    p = rollProfile(p, now);
    const log = p.categories.logic.log;
    expect(log.buckets).toHaveLength(BUCKET_DAYS);
    expect(log.buckets[0].day).toBe(dayNumber(now) - 61);
    expect(log.weeks).toHaveLength(12);
    expect(log.months).toHaveLength(12);
    expect(log.total.n).toBe(800);
    for (const m of log.months) {
      const [a, b] = periodRange('month', m.id);
      expect(m.n, m.id).toBe(b - a + 1); // one puzzle a day: no day was lost or counted twice
    }
    for (const w of log.weeks) expect(w.n, w.id).toBe(7);
    // 12 categories like this one still fit easily
    expect(JSON.stringify(log).length).toBeLessThan(6000);
    expect(savedPeriods(p, ['logic'], 'week', now)[0]).toBe(log.weeks[11].id);
  });
  it('steps through history: each saved period against the one before', () => {
    const now = at(2027, 1, 20);
    const p = rollProfile(play(started(2026, 12, 28), [...times(3, { difficulty: 2 }, at(2026, 12, 30)), ...times(3, { difficulty: 4 }, at(2027, 1, 5))]), now);
    expect(savedPeriods(p, ['logic'], 'week', now)).toEqual(['2027-W02', '2027-W01', '2026-W53']);
    const v = profileView(p, ['logic'], 'week', '2027-W01', now);
    expect(v).toMatchObject({ title: 'Week of 4 Jan 2027', range: '4–10 Jan 2027', compareTitle: 'The week before', compareRange: '28 Dec 2026 – 3 Jan 2027' });
    expect(v.axes[0]).toMatchObject({ value: 100, compare: 50 });
    const first = profileView(p, ['logic'], 'week', '2026-W53', now);
    expect(first.compareTitle).toBeNull();
    expect(profileView(p, ['logic'], 'month', '2026-12', now)).toMatchObject({ title: 'December 2026', range: '1–31 Dec 2026' });
  });
});

describe('the first 30 days', () => {
  it('are saved once day 30 has passed and then compared with all time', () => {
    let p = play(started(2027, 1, 1), times(5, { difficulty: 1 }, at(2027, 1, 30))); // day 29 after the start
    expect(rollProfile(p, at(2027, 1, 30)).categories.logic.log.first).toBeNull();
    const early = profileView(p, ['logic'], 'all', null, at(2027, 1, 30));
    expect(early.compareTitle).toBeNull();
    expect(early.notes.join(' ')).toContain('appears on 31 Jan 2027');
    p = play(p, times(5, { difficulty: 4 }, at(2027, 1, 31)));
    expect(p.categories.logic.log.first).toEqual({ n: 5, w: 1.25, c: 5 });
    const v = profileView(p, ['logic'], 'all', null, at(2027, 2, 1));
    expect(v).toMatchObject({ compareTitle: 'Your first 30 days', compareRange: '1–30 Jan 2027', range: 'Since 1 Jan 2027' });
    expect(v.axes[0]).toMatchObject({ n: 10, value: 62.5, compare: 25, compareN: 5 });
    p = play(p, times(5, { difficulty: 4 }, at(2027, 3, 1)));
    expect(p.categories.logic.log.first).toEqual({ n: 5, w: 1.25, c: 5 }); // never rewritten
  });
});

describe('moving an old profile over', () => {
  const now = at(2027, 3, 31);
  const old = (tiered: unknown, attempts = 60) => ({
    version: 1,
    createdAt: at(2026, 6, 1).getTime(),
    xp: 900,
    categories: { visual: { attempts, correct: 40, byDifficulty: { 1: { attempts: 20, correct: 20 }, 3: { attempts: attempts - 20, correct: 20 } }, tiered } },
  });
  const forty = Array.from({ length: 40 }, (_, i) => ({ d: 3, s: i % 2 ? 1 : 0.2, day: dayNumber(now) - 20 + Math.floor(i / 2) }));

  it('estimates the total from the tiers, fills the days from the kept 40, and says both', () => {
    const p = sanitizeProfile(old(forty), now)!;
    const log = p.categories.visual.log;
    expect(log.total).toEqual({ n: 60, w: 20 * 0.25 + 20 * 0.75 });
    expect(log.buckets).toHaveLength(20);
    expect(log.buckets[0]).toMatchObject({ day: dayNumber(now) - 20, n: 2, c: 1 });
    expect(log.buckets[0].w).toBeCloseTo(0.9, 10); // (1 + 0.2) × 3/4
    expect(p.estimatedBefore).toBe(dayNumber(now));
    expect(log.from).toBe(dayNumber(now) - 19); // the oldest kept day may be partial
    const all = profileView(p, ['visual'], 'all', null, now);
    expect(all.notes.join(' ')).toContain('Includes estimated history before 31 Mar 2027.');
    expect(profileView(p, ['visual'], 'month', null, now).notes.join(' ')).toContain('Days before 12 Mar 2027 may be incomplete');
    // the first 30 days were not kept: say so, never invent a comparison
    expect(log.first).toBeNull();
    expect(all.compareTitle).toBeNull();
    expect(all.axes[0].compare).toBeNull();
    expect(all.notes.join(' ')).toContain('were not recorded');
    expect(rollProfile(p, at(2028, 1, 1)).categories.visual.log.first).toBeNull();
  });
  it('saves only the finished weeks that the kept days fully cover', () => {
    const p = rollProfile(sanitizeProfile(old(forty), now)!, now);
    // 12 March is a Friday, so the first fully covered week starts on Monday 15 March
    expect(p.categories.visual.log.weeks.map((w) => w.id)).toEqual(['2027-W11', '2027-W12']);
    expect(p.categories.visual.log.months).toEqual([]);
    // categories never played before are fully known: nothing was played in them
    expect(p.categories.logic.log.weeks).toHaveLength(12);
  });
  it('is done once: a saved log is kept as it is, and later saves have no second estimate', () => {
    const p = sanitizeProfile(old(forty), now)!;
    const again = sanitizeProfile(JSON.parse(JSON.stringify(p)), at(2027, 6, 1))!;
    expect(again).toEqual(p);
    expect(sanitizeProfile({ version: 1, categories: { visual: { attempts: 0 } } }, now)!.estimatedBefore).toBeNull();
  });
  it('a short history kept in full loses nothing', () => {
    const start = at(2027, 3, 1);
    const p = sanitizeProfile(
      {
        version: 1,
        createdAt: start.getTime(),
        categories: { fluid: { attempts: 3, correct: 3, byDifficulty: { 2: { attempts: 3, correct: 3 } }, tiered: [1, 2, 3].map((k) => ({ d: 2, s: 1, day: dayNumber(start) + k })) } },
      },
      now,
    )!;
    expect(p.categories.fluid.log.from).toBe(0);
    expect(rollProfile(p, at(2027, 3, 31)).categories.fluid.log.first).toEqual({ n: 3, w: 1.5, c: 3 });
  });
  it('profiles from before Phase 5, without any kept attempts, start their days tomorrow', () => {
    const p = sanitizeProfile(old(undefined), now)!;
    expect(p.categories.visual.log).toMatchObject({ buckets: [], from: dayNumber(now) + 1, total: { n: 60 } });
    for (const c of ALL_CATEGORIES) expect(p.categories[c].log.buckets).toEqual([]);
  });
  it('ignores malformed old entries', () => {
    const bad = [{ d: 5, s: 1, day: 3 }, { d: 2, s: 1.5, day: 3 }, { d: 2, s: 0.5, day: -1 }, 'x', null, { d: 3, s: 1, day: 9000, extra: true }];
    expect(sanitizeProfile(old(bad, 21), now)!.categories.visual.log.buckets).toEqual([{ day: 9000, n: 1, w: 0.75, c: 1 }]);
    expect(sanitizeProfile(old('nope'), now)!.categories.visual.log.buckets).toEqual([]);
  });
});

describe('repairing a saved log', () => {
  it('drops wrong types, impossible numbers and extras, sorts, removes duplicates and caps', () => {
    const log = sanitizeLog({
      total: { n: 5, w: 99 },
      buckets: [
        { day: 20, n: 2, w: 1, c: 1 },
        { day: 10, n: 1, w: 0.5, c: 1, extra: 1 },
        { day: 10, n: 3, w: 0.5, c: 1 },
        { day: -1, n: 1, w: 0, c: 0 },
        { day: 11, n: 'x', w: 0, c: 0 },
        { day: 12, n: 1, w: 7, c: 9 },
        null,
      ],
      weeks: [{ id: '2027-W99', n: 1, w: 1, c: 1 }, { id: '2027-W02', n: 0, w: 0, c: 0 }, { id: '2027-W01', n: 2, w: 1, c: 1 }, 'x'],
      months: Array.from({ length: 40 }, (_, i) => ({ id: `20${10 + i}-01`, n: 1, w: 1, c: 1 })),
      first: { n: -2 },
      from: 'x',
    })!;
    expect(log.total).toEqual({ n: 5, w: 0 });
    expect(log.buckets).toEqual([
      { day: 10, n: 3, w: 0.5, c: 1 },
      { day: 12, n: 1, w: 0, c: 0 },
      { day: 20, n: 2, w: 1, c: 1 },
    ]);
    expect(log.weeks.map((w) => w.id)).toEqual(['2027-W01', '2027-W02']);
    expect(log.months).toHaveLength(12);
    expect(log.first).toBeNull();
    expect(log.from).toBe(0);
    expect(sanitizeLog({})).toBeNull();
    expect(sanitizeLog(null)).toBeNull();
  });
});

describe('the lines under the chart', () => {
  const now = at(2027, 3, 31);
  const p = play(started(2027, 1, 1), [
    ...times(3, { difficulty: 2 }, at(2027, 3, 20)),
    ...times(3, { difficulty: 4 }, now),
    ...times(3, { category: 'visual', difficulty: 3 }, at(2027, 3, 20)),
    ...times(3, { category: 'visual', difficulty: 1 }, now),
    ...times(3, { category: 'fluid', difficulty: 2 }, now),
    ...times(2, { category: 'spatial', difficulty: 4 }, now),
  ]);
  const lines = (cats: Category[], view: 'week' | 'all' = 'week') => insightLines(profileView(p, cats, view, null, now)).map((l) => `${l.label}: ${l.text}`);
  it('names the strongest, the weakest with enough data, the biggest change and the blind spots', () => {
    expect(lines(['logic', 'visual', 'fluid', 'spatial', 'riddle'])).toEqual([
      'Strongest: Logic & Deduction (100)',
      'Weakest: Visual Patterns (25)',
      'Biggest change: Logic & Deduction, up 50 (50 to 100)',
      'Blind spot: Riddles & Teasers — not played in this period',
    ]);
    expect(insights(profileView(p, ['visual', 'fluid'], 'week', null, now).axes)).toMatchObject({ improvement: null, change: { delta: -50 }, played: 6, solved: 6 });
  });
  it('says what to do with no data, and copes with one or equal values', () => {
    expect(lines(['spatial'])[0]).toBe('Not enough data: Play at least 3 puzzles in a category (first attempts) to see a value here.');
    expect(lines(['logic'])[0]).toBe('Strongest: Logic & Deduction (100)');
    const q = play(started(2027, 1, 1), [...times(3, {}, now), ...times(3, { category: 'visual' }, now)]);
    expect(insightLines(profileView(q, ['logic', 'visual'], 'week', null, now))[0].text).toBe('every category with enough data is level at 25');
  });
  it('uses practice wording only', () => {
    const text = [...lines([...CATEGORIES]), ...lines([...CATEGORIES], 'all')].join(' ');
    expect(text).not.toMatch(/\bIQ\b|intelligen|abilit/i);
  });
});

describe('recaps', () => {
  const p = rollProfile(play(started(2026, 12, 1), [...times(5, { difficulty: 2 }, at(2026, 12, 29)), ...times(5, { difficulty: 4 }, at(2027, 1, 6))]), at(2027, 1, 11));
  it('look back on the last finished week or month until dismissed', () => {
    expect(recapFor(p, ['logic'], 'week', null, at(2027, 1, 11))).toMatchObject({ period: '2027-W01' });
    expect(recapFor(p, ['logic'], 'week', '2026-W53', at(2027, 1, 11))).not.toBeNull();
    expect(recapFor(p, ['logic'], 'week', '2027-W01', at(2027, 1, 11))).toBeNull();
    expect(recapFor(p, ['logic'], 'month', null, at(2027, 1, 11))).toMatchObject({ period: '2026-12', title: 'December 2026' });
  });
  it('are not shown for a period without any play', () => {
    const later = rollProfile(p, at(2027, 1, 25));
    expect(recapFor(later, ['logic'], 'week', null, at(2027, 1, 25))).toBeNull();
    expect(recapFor(emptyProfile(at(2027, 1, 1).getTime()), ['logic'], 'week', null, at(2027, 1, 25))).toBeNull();
  });
  it('share category names and values only', () => {
    const v = recapFor(rollProfile(p, at(2027, 2, 2)), ['logic', 'visual'], 'month', null, at(2027, 2, 2))!;
    expect(recapText(v)).toBe('MINDVAULT · My practice · January 2027\nLogic & Deduction 100 (+50)\nPractice statistics from 0 to 100');
  });
});
