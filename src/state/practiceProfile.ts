/**
 * The practice profile (Phase 5, rebuilt in 9.3): one value per category,
 * 0–100, from the player's own first attempts. Every view uses one formula:
 * the average of (score × tier ÷ 4) over the first attempts in the period,
 * × 100, where a clean solve scores 1, hints lower it, a wrong answer keeps
 * half its partial credit and a reveal scores 0.
 *
 *  - Week:     the last 7 days, compared with the 7 days before
 *  - Month:    the last 30 days, compared with the 30 days before
 *  - All time: since the start, compared with the first 30 days
 *  - History:  a saved calendar week or month, compared with the one before
 *
 * These are practice statistics, not a measure of anything else.
 */
import type { Category } from '../engine/types';
import { CATEGORY_INFO } from '../engine/types';
import type { PeriodKind } from './dates';
import { dayNumber, dayText, monthText, periodOf, periodRange, previousPeriod, rangeText } from './dates';
import type { PracticeLog } from './practiceLog';
import { FIRST_DAYS, SNAPSHOTS, sumDays, valueOf } from './practiceLog';
import type { Profile } from './progress';
import { startDay } from './progress';

export type ViewId = 'week' | 'month' | 'all';
/** First attempts a category needs before a view shows a value. */
export const MIN_ATTEMPTS: Record<ViewId, number> = { week: 3, month: 5, all: 5 };

/**
 * ok: enough first attempts for a value · few: played, but too little for a
 * value · none: not played at all (a blind spot) · unknown: that period was
 * never recorded.
 */
export type AxisState = 'ok' | 'few' | 'none' | 'unknown';

export interface AxisValue {
  category: Category;
  state: AxisState;
  /** 0–100 when state is "ok", otherwise null (never 0). */
  value: number | null;
  n: number;
  /** Correct first attempts. */
  c: number;
  compare: number | null;
  compareN: number | null;
}

export interface ProfileView {
  view: ViewId;
  /** The saved calendar period shown, or null for the live view. */
  period: string | null;
  title: string;
  range: string;
  /** What the dashed shape is, or null when there is nothing to compare with. */
  compareTitle: string | null;
  compareRange: string | null;
  /** Said under the range when part of the data is estimated, incomplete or not there yet. */
  notes: string[];
  min: number;
  axes: AxisValue[];
}

type Sum = { n: number; w: number; c?: number };
function axis(category: Category, main: Sum | null, other: Sum | null, min: number): AxisValue {
  const state: AxisState = !main ? 'unknown' : main.n === 0 ? 'none' : main.n < min ? 'few' : 'ok';
  return {
    category,
    state,
    value: state === 'ok' ? valueOf(main!) : null,
    n: main?.n ?? 0,
    c: main?.c ?? 0,
    compare: other && other.n >= min ? valueOf(other) : null,
    compareN: other ? other.n : null,
  };
}

const snapshot = (log: PracticeLog, kind: PeriodKind, id: string) => (kind === 'week' ? log.weeks : log.months).find((s) => s.id === id) ?? null;

/** The finished weeks or months with a snapshot in any category, newest first (at most 12). */
export function savedPeriods(profile: Profile, categories: readonly Category[], kind: PeriodKind, now: Date = new Date()): string[] {
  const today = dayNumber(now);
  const ids = new Set<string>();
  for (const c of categories) for (const s of kind === 'week' ? profile.categories[c].log.weeks : profile.categories[c].log.months) if (periodRange(kind, s.id)[1] < today) ids.add(s.id);
  return [...ids].sort().reverse().slice(0, SNAPSHOTS);
}

export function profileView(profile: Profile, categories: readonly Category[], view: ViewId, period: string | null = null, now: Date = new Date()): ProfileView {
  const today = dayNumber(now);
  const start = startDay(profile);
  const min = MIN_ATTEMPTS[view];
  const logs = categories.map((c) => ({ c, log: profile.categories[c].log }));
  const notes: string[] = [];

  if (view === 'all') {
    const recorded = logs.some(({ log }) => log.first !== null);
    if (profile.estimatedBefore !== null) notes.push(`Includes estimated history before ${dayText(profile.estimatedBefore)}.`);
    if (!recorded)
      notes.push(
        today < start + FIRST_DAYS
          ? `The comparison with your first ${FIRST_DAYS} days appears on ${dayText(start + FIRST_DAYS)}.`
          : `Your first ${FIRST_DAYS} days were not recorded, so there is nothing to compare with.`,
      );
    return {
      view,
      period: null,
      title: 'All time',
      range: `Since ${dayText(start)}`,
      compareTitle: recorded ? `Your first ${FIRST_DAYS} days` : null,
      compareRange: recorded ? rangeText(start, start + FIRST_DAYS - 1) : null,
      notes,
      min,
      axes: logs.map(({ c, log }) => {
        const a = axis(c, log.total, log.first, min);
        return { ...a, c: profile.categories[c].correct };
      }),
    };
  }

  if (period) {
    const [a, b] = periodRange(view, period);
    const before = previousPeriod(view, period);
    const compared = logs.some(({ log }) => snapshot(log, view, before) !== null);
    if (logs.some(({ log }) => snapshot(log, view, period) === null)) notes.push('Some categories were not fully recorded in this period.');
    return {
      view,
      period,
      title: view === 'week' ? `Week of ${dayText(a)}` : monthText(period),
      range: rangeText(a, b),
      compareTitle: compared ? (view === 'week' ? 'The week before' : monthText(before)) : null,
      compareRange: compared ? rangeText(...periodRange(view, before)) : null,
      notes,
      min,
      axes: logs.map(({ c, log }) => axis(c, snapshot(log, view, period), snapshot(log, view, before), min)),
    };
  }

  const days = view === 'week' ? 7 : 30;
  const from = today - days + 1;
  // buckets go back at least to `from`; the player may have started later than the comparison period
  const compared = start < from;
  const complete = Math.max(0, ...logs.map(({ log }) => (log.from > start ? log.from : 0)));
  if (complete > from - days) notes.push(`Days before ${dayText(complete)} may be incomplete: older versions kept only the latest 40 results in each category.`);
  return {
    view,
    period: null,
    title: `Last ${days} days`,
    range: rangeText(from, today),
    compareTitle: compared ? `The ${days} days before` : null,
    compareRange: compared ? rangeText(from - days, from - 1) : null,
    notes,
    min,
    axes: logs.map(({ c, log }) => axis(c, sumDays(log.buckets, from, today), compared ? sumDays(log.buckets, from - days, from - 1) : null, min)),
  };
}

export const round = (x: number) => Math.round(x);
const name = (c: Category) => CATEGORY_INFO[c].name;

/* ---------------- what stands out ---------------- */

export interface Insights {
  strongest: AxisValue | null;
  /** The lowest category with enough data; null when only one has any. */
  weakest: AxisValue | null;
  /** The largest move up or down against the comparison. */
  change: { axis: AxisValue; delta: number } | null;
  /** The largest move up. */
  improvement: { axis: AxisValue; delta: number } | null;
  /** Categories not played at all in the period. */
  blindSpots: Category[];
  played: number;
  solved: number;
}

export function insights(axes: readonly AxisValue[]): Insights {
  const known = axes.filter((a) => a.value !== null).sort((a, b) => b.value! - a.value! || a.category.localeCompare(b.category));
  const moves = axes
    .filter((a) => a.value !== null && a.compare !== null)
    .map((a) => ({ axis: a, delta: round(a.value!) - round(a.compare!) }))
    .filter((m) => m.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.axis.category.localeCompare(b.axis.category));
  return {
    strongest: known[0] ?? null,
    weakest: known.length > 1 && round(known[0].value!) !== round(known[known.length - 1].value!) ? known[known.length - 1] : null,
    change: moves[0] ?? null,
    improvement: moves.find((m) => m.delta > 0) ?? null,
    blindSpots: axes.filter((a) => a.state === 'none').map((a) => a.category),
    played: axes.reduce((s, a) => s + a.n, 0),
    solved: axes.reduce((s, a) => s + a.c, 0),
  };
}

export const changeText = (m: { axis: AxisValue; delta: number }) =>
  `${name(m.axis.category)}, ${m.delta > 0 ? 'up' : 'down'} ${Math.abs(m.delta)} (${round(m.axis.compare!)} to ${round(m.axis.value!)})`;

/** The lines under the chart, as label and text. */
export function insightLines(v: ProfileView): { id: string; label: string; text: string }[] {
  const x = insights(v.axes);
  const out: { id: string; label: string; text: string }[] = [];
  if (!x.strongest) {
    out.push({ id: 'empty', label: 'Not enough data', text: `Play at least ${v.min} puzzles in a category (first attempts) to see a value here.` });
  } else {
    const level = !x.weakest && v.axes.filter((a) => a.value !== null).length > 1;
    out.push({
      id: 'strongest',
      label: 'Strongest',
      text: level ? `every category with enough data is level at ${round(x.strongest.value!)}` : `${name(x.strongest.category)} (${round(x.strongest.value!)})`,
    });
    if (x.weakest) out.push({ id: 'weakest', label: 'Weakest', text: `${name(x.weakest.category)} (${round(x.weakest.value!)})` });
  }
  if (v.compareTitle && x.change) out.push({ id: 'change', label: 'Biggest change', text: changeText(x.change) });
  if (x.blindSpots.length)
    out.push({
      id: 'blind',
      label: x.blindSpots.length === 1 ? 'Blind spot' : 'Blind spots',
      text: `${x.blindSpots.map(name).join(', ')} — not played ${v.view === 'all' ? 'yet' : 'in this period'}`,
    });
  return out;
}

/* ---------------- recaps ---------------- */

/** The finished week or month to look back on, or null if nothing was played in it or its recap was already dismissed. */
export function recapFor(profile: Profile, categories: readonly Category[], kind: PeriodKind, seen: string | null, now: Date = new Date()): ProfileView | null {
  const id = previousPeriod(kind, periodOf(kind, dayNumber(now)));
  if (seen !== null && seen >= id) return null;
  const v = profileView(profile, categories, kind, id, now);
  return v.axes.some((a) => a.n > 0) ? v : null;
}

/** The month's recap as text to share: category names and values only. */
export function recapText(v: ProfileView): string {
  const lines = v.axes.filter((a) => a.value !== null).map((a) => `${name(a.category)} ${round(a.value!)}${a.compare === null ? '' : ` (${delta(a)})`}`);
  return [`MINDVAULT · My practice · ${v.title}`, ...lines, 'Practice statistics from 0 to 100'].join('\n');
}
function delta(a: AxisValue): string {
  const d = round(a.value!) - round(a.compare!);
  return d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0';
}
