/** The tour's rules (Phase 9.7): what counts as activity, the guided puzzle still builds, and saved data from before the tour. */
import { describe, expect, it } from 'vitest';
import { regeneratePuzzle } from '../engine/registry';
import { validatePuzzle } from '../engine/validation';
import { SLICES, SLICE_KEYS } from './slices';
import type { Slices } from './slices';
import { emptyCaseProgress, sanitizeMeta } from './stores';
import { TOUR_REF, hasActivity } from './tour';

const empty = () => Object.fromEntries(SLICE_KEYS.map((k) => [k, SLICES[k].empty()])) as unknown as Slices;

describe('the guided puzzle', () => {
  it('still builds, is easy, and has options, three hints and an explanation', () => {
    const p = regeneratePuzzle(TOUR_REF);
    // If this fails, the generator has a new version: choose a new easy seed for TOUR_REF.
    expect(p).not.toBeNull();
    expect(validatePuzzle(p!)).toEqual([]);
    expect(p!.difficulty).toBe(1);
    expect(p!.interaction.type).toBe('choice');
    expect(p!.hints).toHaveLength(3);
    expect(p!.explanation.alternatives.length).toBeGreaterThan(2);
  });
});

describe('activity', () => {
  it('an empty profile has none; anything played, started or saved counts', () => {
    expect(hasActivity(empty())).toBe(false);
    const ref = { ...TOUR_REF };
    const with_ = (f: (s: Slices) => void) => {
      const s = structuredClone(empty());
      f(s);
      return hasActivity(s);
    };
    expect(with_((s) => void (s.profile.categories.logic.attempts = 1))).toBe(true);
    expect(with_((s) => void (s.profile.categories.visual.skips = 1))).toBe(true);
    expect(with_((s) => void s.saved.push({ ref, title: 'T', family: 'F', category: 'visual', savedAt: 1 }))).toBe(true);
    expect(with_((s) => void (s.cases['case-x'] = { ...emptyCaseProgress(), inspected: ['e1'] }))).toBe(true);
    // opening the Daily or a case without doing anything there is not activity
    expect(with_((s) => void (s.cases['case-x'] = emptyCaseProgress()))).toBe(false);
    expect(with_((s) => void s.daily.push({ date: '2027-01-01', results: [null, null, null, null, null], completed: false, xp: 0 }))).toBe(false);
  });
});

describe('saved state', () => {
  it('keeps the two known values and repairs the rest', () => {
    for (const tour of ['offer', 'done'] as const) expect(sanitizeMeta({ tour })!.tour).toBe(tour);
    for (const tour of [undefined, null, true, 'x', 1]) expect(sanitizeMeta({ tour })!.tour).toBeNull();
  });
});
