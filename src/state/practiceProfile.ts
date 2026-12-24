/**
 * Phase 5 — the practice profile: one value per category, 0–100, from the
 * player's own first attempts. Harder tiers count for more (a tier-d result
 * is worth d/4), so the value reflects both how often and how hard.
 *
 *  - All time:      Σ_d correct_d × (d/4) ÷ Σ_d attempts_d   (from byDifficulty)
 *  - Last 30 days:  mean of s × (d/4) over the recorded first attempts from the
 *                   last 30 days, where s is the attempt's score (1 for a clean
 *                   solve, less with hints, half the partial credit for a wrong
 *                   answer, 0 for a reveal)
 *
 * An axis needs at least MIN_ATTEMPTS first attempts (all time, or inside the
 * 30-day window for the recent value) before it shows a value. These are
 * practice statistics, not a measure of anything else.
 */
import type { Category, Difficulty } from '../engine/types';
import { CATEGORY_INFO } from '../engine/types';
import type { CategoryStats, Profile } from './progress';
import { dayNumber } from './progress';

export const MIN_ATTEMPTS = 5;
export const RECENT_DAYS = 30;

const TIERS: Difficulty[] = [1, 2, 3, 4];

export interface AxisValue {
  category: Category;
  /** 0–100, or null with fewer than MIN_ATTEMPTS first attempts. */
  allTime: number | null;
  /** 0–100, or null with fewer than MIN_ATTEMPTS first attempts in the last RECENT_DAYS days. */
  last30: number | null;
  attempts: number;
  recentAttempts: number;
}

export function allTimeValue(s: CategoryStats): number | null {
  const attempts = TIERS.reduce((a, d) => a + s.byDifficulty[d].attempts, 0);
  if (attempts < MIN_ATTEMPTS) return null;
  const weighted = TIERS.reduce((a, d) => a + s.byDifficulty[d].correct * (d / 4), 0);
  return (100 * weighted) / attempts;
}

/** First attempts from the last RECENT_DAYS days: today and the 29 days before it. */
export function recentPoints(s: CategoryStats, today: number) {
  return s.tiered.filter((t) => t.day <= today && t.day > today - RECENT_DAYS);
}

export function last30Value(s: CategoryStats, today: number): number | null {
  const pts = recentPoints(s, today);
  if (pts.length < MIN_ATTEMPTS) return null;
  return (100 * pts.reduce((a, t) => a + t.s * (t.d / 4), 0)) / pts.length;
}

export function axisValues(profile: Profile, categories: readonly Category[], now: Date = new Date()): AxisValue[] {
  const today = dayNumber(now);
  return categories.map((category) => {
    const s = profile.categories[category];
    return {
      category,
      allTime: allTimeValue(s),
      last30: last30Value(s, today),
      attempts: TIERS.reduce((a, d) => a + s.byDifficulty[d].attempts, 0),
      recentAttempts: recentPoints(s, today).length,
    };
  });
}

export const round = (x: number) => Math.round(x);

/** The sentence under the chart: strongest and weakest axis, and the biggest 30-day change. */
export function profileSummary(axes: AxisValue[]): string {
  const name = (c: Category) => CATEGORY_INFO[c].name;
  const known = axes.filter((a) => a.allTime !== null);
  if (!known.length) return `Play at least ${MIN_ATTEMPTS} puzzles in a category (first attempts) to see it on your practice profile.`;
  const parts: string[] = [];
  if (known.length === 1) parts.push(`${name(known[0].category)} is the only category with enough first attempts so far (${round(known[0].allTime!)}).`);
  else {
    const byValue = [...known].sort((a, b) => b.allTime! - a.allTime! || a.category.localeCompare(b.category));
    const top = byValue[0];
    const low = byValue[byValue.length - 1];
    parts.push(
      round(top.allTime!) === round(low.allTime!)
        ? `All ${known.length} categories with enough first attempts are level at ${round(top.allTime!)}.`
        : `Strongest: ${name(top.category)} (${round(top.allTime!)}). Weakest: ${name(low.category)} (${round(low.allTime!)}).`,
    );
  }
  const both = axes.filter((a) => a.allTime !== null && a.last30 !== null);
  if (both.length) {
    const big = [...both].sort((a, b) => Math.abs(b.last30! - b.allTime!) - Math.abs(a.last30! - a.allTime!) || a.category.localeCompare(b.category))[0];
    const delta = round(big.last30!) - round(big.allTime!);
    parts.push(
      delta === 0
        ? `Your last 30 days match your all-time values.`
        : `Biggest 30-day change: ${name(big.category)}, ${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} (${round(big.allTime!)} all time, ${round(big.last30!)} in the last 30 days).`,
    );
  } else parts.push(`Play at least ${MIN_ATTEMPTS} first attempts in a category within 30 days to see a recent value.`);
  return parts.join(' ');
}
