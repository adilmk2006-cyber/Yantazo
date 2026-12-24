/**
 * Phase 9.3 — what the practice profile remembers per category. Every first
 * attempt adds its points (adaptiveScore × tier ÷ 4, so 0 to 1) to a bucket
 * for its day and to the all-time total. Finished weeks and months, and the
 * player's first 30 days, are saved as snapshots before their days leave the
 * 62-day window. All functions take today's day number.
 */
import type { Difficulty } from '../engine/types';
import { int, isObj, num } from './clean';
import type { PeriodKind } from './dates';
import { isMonthId, isWeekId, periodOf, periodRange, previousPeriod } from './dates';

export const BUCKET_DAYS = 62;
export const SNAPSHOTS = 12;
export const FIRST_DAYS = 30;

/** n = first attempts, w = their points, c = how many were correct. */
export interface Sum {
  n: number;
  w: number;
  c: number;
}
export interface Bucket extends Sum {
  day: number;
}
export interface Snapshot extends Sum {
  /** "2027-W03" or "2027-01" */
  id: string;
}
export interface PracticeLog {
  buckets: Bucket[];
  total: { n: number; w: number };
  /** The player's first 30 days, saved once they are over; null before that, or when they were never recorded. */
  first: Sum | null;
  weeks: Snapshot[];
  months: Snapshot[];
  /** Every first attempt since this day is in the buckets or in a snapshot; earlier days may be incomplete. */
  from: number;
}
export const emptyLog = (): PracticeLog => ({ buckets: [], total: { n: 0, w: 0 }, first: null, weeks: [], months: [], from: 0 });

/** Points for one first attempt, 0 to 1. */
export const points = (score: number, tier: Difficulty) => score * (tier / 4);
/** The one formula behind every spoke: average points, out of 100. */
export const valueOf = (s: { n: number; w: number }) => (s.n > 0 ? (100 * s.w) / s.n : 0);

export function sumDays(buckets: readonly Bucket[], from: number, to: number): Sum {
  const out: Sum = { n: 0, w: 0, c: 0 };
  for (const b of buckets)
    if (b.day >= from && b.day <= to) {
      out.n += b.n;
      out.w += b.w;
      out.c += b.c;
    }
  return out;
}

const byId = (a: Snapshot, b: Snapshot) => (a.id < b.id ? -1 : 1);

/**
 * Saves every finished week and month that is not saved yet and that the
 * buckets fully cover, and the first 30 days once they are over; then lets go
 * of days older than the window. `created` is the day the player started.
 * Returns the same object when nothing changed.
 */
export function rollLog(log: PracticeLog, created: number, today: number): PracticeLog {
  const whole = log.from <= created; // nothing was ever missed
  let first = log.first;
  if (!first && whole && today >= created + FIRST_DAYS) first = sumDays(log.buckets, 0, created + FIRST_DAYS - 1);

  const finished = (kind: PeriodKind, saved: Snapshot[]) => {
    const fresh: Snapshot[] = [];
    let id = previousPeriod(kind, periodOf(kind, today));
    for (let k = 0; k < SNAPSHOTS; k++, id = previousPeriod(kind, id)) {
      const [a, b] = periodRange(kind, id);
      if (b < created || !(whole || a >= log.from)) break;
      if (!saved.some((s) => s.id === id)) fresh.push({ id, ...sumDays(log.buckets, a, b) });
    }
    return fresh.length ? [...saved, ...fresh].sort(byId).slice(-SNAPSHOTS) : saved;
  };
  const weeks = finished('week', log.weeks);
  const months = finished('month', log.months);

  const oldest = today - BUCKET_DAYS + 1;
  const drop = log.buckets.some((b) => b.day < oldest);
  const buckets = drop ? log.buckets.filter((b) => b.day >= oldest) : log.buckets;
  const from = drop ? Math.max(log.from, oldest) : log.from;
  if (first === log.first && weeks === log.weeks && months === log.months && !drop) return log;
  return { ...log, first, weeks, months, buckets, from };
}

/** Adds one first attempt (after rolling the log to its day). */
export function addToLog(log: PracticeLog, created: number, today: number, p: number, correct: boolean): PracticeLog {
  const rolled = rollLog(log, created, today);
  const old = rolled.buckets.find((b) => b.day === today) ?? { day: today, n: 0, w: 0, c: 0 };
  const next: Bucket = { day: today, n: old.n + 1, w: old.w + p, c: old.c + (correct ? 1 : 0) };
  return {
    ...rolled,
    buckets: [...rolled.buckets.filter((b) => b.day !== today), next].sort((a, b) => a.day - b.day).slice(-BUCKET_DAYS),
    total: { n: rolled.total.n + 1, w: rolled.total.w + p },
  };
}

/* ---------------- saved data ---------------- */

/** A first attempt as Phases 5 to 8 stored it (the newest 40 per category). */
interface TierPoint {
  d: Difficulty;
  s: number;
  day: number;
}
const isTierPoint = (x: unknown): x is TierPoint =>
  isObj(x) && [1, 2, 3, 4].includes(x.d as number) && typeof x.s === 'number' && x.s >= 0 && x.s <= 1 && Number.isInteger(x.day) && (x.day as number) >= 0;

/**
 * Moves a category saved before Phase 9 over, once: the total is estimated
 * from the results per tier (hints were not stored there), and the daily
 * buckets come from the latest 40 attempts that were kept.
 */
export function migrateLog(old: { attempts: number; byDifficulty: Record<Difficulty, { attempts: number; correct: number }>; tiered: unknown }, today: number): PracticeLog {
  const tiers = [1, 2, 3, 4] as const;
  const total = {
    n: tiers.reduce((a, d) => a + old.byDifficulty[d].attempts, 0),
    w: tiers.reduce((a, d) => a + Math.min(old.byDifficulty[d].correct, old.byDifficulty[d].attempts) * (d / 4), 0),
  };
  const kept = (Array.isArray(old.tiered) ? old.tiered : []).filter(isTierPoint).sort((a, b) => a.day - b.day);
  const buckets: Bucket[] = [];
  for (const t of kept) {
    let b = buckets[buckets.length - 1];
    if (!b || b.day !== t.day) buckets.push((b = { day: t.day, n: 0, w: 0, c: 0 }));
    b.n++;
    b.w += points(t.s, t.d);
    if (t.s >= 0.5) b.c++; // a correct answer scored at least a half; a wrong one always less
  }
  // Nothing is missing if every attempt was kept; otherwise only days after the oldest kept one are complete.
  const from = Math.max(old.attempts, total.n) <= kept.length ? 0 : kept.length ? kept[0].day + 1 : today + 1;
  return { ...emptyLog(), total, buckets: buckets.slice(-BUCKET_DAYS), from };
}

const cleanSum = (x: Record<string, unknown>): Sum | null => {
  const n = int(x.n, -1, 0, 100_000);
  if (n < 0) return null;
  return { n, w: num(x.w, 0, 0, n), c: int(x.c, 0, 0, n) };
};

/** Repairs a saved log; null when there is none, so the caller migrates. */
export function sanitizeLog(raw: unknown): PracticeLog | null {
  if (!isObj(raw) || !isObj(raw.total)) return null;
  const n = int(raw.total.n);
  const buckets = new Map<number, Bucket>();
  for (const b of Array.isArray(raw.buckets) ? raw.buckets.slice(-500) : []) {
    const day = isObj(b) ? int(b.day, -1, 0, 1_000_000) : -1;
    const s = day >= 0 ? cleanSum(b as Record<string, unknown>) : null;
    if (s && s.n > 0) buckets.set(day, { day, ...s });
  }
  const snaps = (x: unknown, ok: (id: string) => boolean) => {
    const out = new Map<string, Snapshot>();
    for (const v of Array.isArray(x) ? x.slice(-200) : []) {
      if (!isObj(v) || typeof v.id !== 'string' || !ok(v.id)) continue;
      const s = cleanSum(v);
      if (s) out.set(v.id, { id: v.id, ...s });
    }
    return [...out.values()].sort(byId).slice(-SNAPSHOTS);
  };
  return {
    buckets: [...buckets.values()].sort((a, b) => a.day - b.day).slice(-BUCKET_DAYS),
    total: { n, w: num(raw.total.w, 0, 0, n) },
    first: isObj(raw.first) ? cleanSum(raw.first) : null,
    weeks: snaps(raw.weeks, isWeekId),
    months: snaps(raw.months, isMonthId),
    from: int(raw.from, 0, 0, 1_000_000),
  };
}
