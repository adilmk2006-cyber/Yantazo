/**
 * First-time tour (Phase 9.7). It is offered on Home when the game is opened
 * for the first time, stays on offer until it is finished or skipped, and
 * then never comes back by itself.
 */
import type { PuzzleRef } from '../engine/types';
import type { Slices } from './slices';

/**
 * The guided puzzle: one size rule, the easiest tier. tour.test.ts fails when
 * a new generator version means that this reference no longer builds.
 */
export const TOUR_REF: PuzzleRef = { generator: 'visual.matrix', version: 2, difficulty: 1, seed: 'tour2' };

/** Whether anything has been played, solved, started or saved. */
export function hasActivity(d: Pick<Slices, 'profile' | 'recent' | 'saved' | 'sessions' | 'daily' | 'cases' | 'heists' | 'challenges'>): boolean {
  return (
    d.profile.xp > 0 ||
    Object.values(d.profile.categories).some((c) => c.attempts + c.skips + c.replay.attempts + c.practice.attempts > 0) ||
    d.recent.length > 0 ||
    d.saved.length > 0 ||
    d.sessions.length > 0 ||
    d.daily.some((x) => x.completed || x.results.some(Boolean)) ||
    Object.values(d.cases).some((c) => c.solved || c.revealed || c.inspected.length + c.interviewed.length > 0) ||
    d.heists.weekly.length > 0 ||
    d.heists.practice !== null ||
    d.challenges.length > 0
  );
}
