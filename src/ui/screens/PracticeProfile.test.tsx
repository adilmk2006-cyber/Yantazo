// @vitest-environment jsdom
/**
 * Practice profile (Phase 5) in the UI: dashed "not enough data yet"
 * spokes, the Endless / Curiosity Wing / All switcher, the accessible table
 * and summary label, keyboard focus showing exact values, the reduced-motion
 * path, and the wording.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { GameProvider } from '../GameContext';
import { PracticeProfile } from './PracticeProfile';
import type { Category, Difficulty } from '../../engine/types';
import { CATEGORIES, WING_CATEGORIES } from '../../engine/types';
import type { AttemptRecord, Profile } from '../../state/progress';
import { emptyProfile, recordAttempt } from '../../state/progress';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';

class MapStore implements KeyValueStore {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  get length() {
    return this.map.size;
  }
}
let store: MapStore;
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
});
afterEach(() => cleanup());

const NOW = new Date(2027, 2, 31, 12);
function rec(category: Category, difficulty: Difficulty, ok: boolean): AttemptRecord {
  return {
    ref: { generator: 'x', version: 1, difficulty, seed: 's' },
    category,
    family: 'F',
    title: 'T',
    difficulty,
    outcome: ok ? 'correct' : 'incorrect',
    score: 0,
    hintsUsed: 0,
    timeMs: 1000,
    replay: false,
    mode: 'endless',
  };
}
/** Logic: 8 first attempts, half solved at Mastermind (all time 50); visual: 6 at Initiate, all solved (25); fluid: 3 (not enough); grids: 5 Analyst solves (50). */
function fixture(): Profile {
  let p = emptyProfile(0);
  const days = (k: number) => new Date(2027, 2, 31 - k, 12);
  for (let i = 0; i < 8; i++) p = recordAttempt(p, rec('logic', 4, i % 2 === 0), days(i)).profile;
  for (let i = 0; i < 6; i++) p = recordAttempt(p, rec('visual', 1, true), days(40 + i)).profile; // all older than 30 days
  for (let i = 0; i < 3; i++) p = recordAttempt(p, rec('fluid', 2, true), days(i)).profile;
  for (let i = 0; i < 5; i++) p = recordAttempt(p, rec('grids', 2, true), days(i)).profile;
  return p;
}
function show(p: Profile) {
  render(
    <GameProvider>
      <PracticeProfile profile={p} now={NOW} />
    </GameProvider>,
  );
  return document.querySelector('svg.pp-svg')!;
}
const table = () => document.querySelector('.sr-only > table.pp-table') as HTMLTableElement;
const rows = () => [...table().querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent));

describe('practice profile', () => {
  it('shows a dashed spoke, never a zero, for categories with fewer than 5 first attempts', () => {
    const svg = show(fixture());
    expect(svg.querySelectorAll('.pp-spoke')).toHaveLength(7);
    // Endless: logic and visual have data; the other five (fluid has only 3) do not
    expect(svg.querySelectorAll('.pp-spoke-empty')).toHaveLength(5);
    expect(svg.querySelectorAll('.pp-mark-all')).toHaveLength(2);
    expect(svg.querySelectorAll('.pp-mark-recent')).toHaveLength(1); // visual's attempts are all older than 30 days
    expect(rows().find((r) => r[0] === 'Fluid Reasoning')).toEqual(['Fluid Reasoning', 'not enough data yet', 'not enough data yet', '3 / 3']);
    expect(screen.getByText(/Not enough data yet \(fewer than 5 first attempts\)/)).toBeTruthy();
  });

  it('has an image with a summary label and a hidden table with the same numbers', () => {
    const svg = show(fixture());
    expect(svg.getAttribute('role')).toBe('img');
    const label = svg.getAttribute('aria-label')!;
    expect(label).toContain('Logic 50 all time, 50 last 30 days');
    expect(label).toContain('Visual 25 all time, not enough data yet last 30 days');
    expect(table().querySelector('caption')!.textContent).toContain('Endless');
    expect(rows()).toHaveLength(7);
    expect(rows().find((r) => r[0] === 'Logic & Deduction')).toEqual(['Logic & Deduction', '50', '50', '8 / 8']);
    expect(rows().find((r) => r[0] === 'Visual Patterns')).toEqual(['Visual Patterns', '25', 'not enough data yet', '6 / 0']);
    expect(screen.getByText(/Strongest: Logic & Deduction \(50\)\. Weakest: Visual Patterns \(25\)\./)).toBeTruthy();
  });

  it('switches between Endless (7 axes), the Curiosity Wing (5) and All (12)', () => {
    const svg = show(fixture());
    const group = screen.getByRole('group', { name: 'Categories shown' });
    fireEvent.click(within(group).getByRole('button', { name: 'Curiosity Wing' }));
    expect(svg.querySelectorAll('.pp-spoke')).toHaveLength(WING_CATEGORIES.length);
    expect(rows().map((r) => r[0])).toContain('Grid Classics');
    expect(
      rows()
        .find((r) => r[0] === 'Grid Classics')!
        .slice(1, 3),
    ).toEqual(['50', '50']);
    expect(within(group).getByRole('button', { name: 'Curiosity Wing' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(group).getByRole('button', { name: 'All' }));
    expect(svg.querySelectorAll('.pp-spoke')).toHaveLength(CATEGORIES.length + WING_CATEGORIES.length);
    expect(svg.querySelectorAll('.pp-label')).toHaveLength(12);
    expect(svg.querySelectorAll('.pp-spoke-empty')).toHaveLength(12 - 3);
  });

  it('keyboard focus on an axis shows a tooltip with the exact values', () => {
    show(fixture());
    const buttons = document.querySelectorAll<HTMLButtonElement>('.pp-hotspot');
    expect(buttons).toHaveLength(7);
    const logic = [...buttons].find((b) => b.getAttribute('aria-label')!.startsWith('Logic & Deduction'))!;
    act(() => logic.focus());
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('Logic & Deduction: all time 50 (8 first attempts); last 30 days 50 (8 first attempts).');
    expect(logic.getAttribute('aria-describedby')).toBe(tip.id);
    act(() => logic.blur());
    expect(screen.queryByRole('tooltip')).toBeNull();
    const fluid = [...buttons].find((b) => b.getAttribute('aria-label')!.startsWith('Fluid'))!;
    act(() => fluid.focus());
    expect(screen.getByRole('tooltip').textContent).toBe('Fluid Reasoning: not enough data yet (3 of 5 first attempts).');
  });

  it('animates the shapes in, unless motion is reduced', () => {
    let svg = show(fixture());
    expect(svg.classList.contains('pp-animate')).toBe(true); // jsdom has no reduced-motion preference
    cleanup();
    store.setItem('mindvault.v1.settings', JSON.stringify({ reducedMotion: 'on' }));
    svg = show(fixture());
    expect(svg.classList.contains('pp-animate')).toBe(false);
    expect(svg.getAttribute('data-motion')).toBe('reduced');
  });

  it('explains the calculation in plain words, and never speaks of IQ, intelligence or ability', () => {
    show(fixture());
    const how = screen.getByText('How is this calculated?').closest('details')!;
    expect(how.textContent).toMatch(/first attempts only/);
    expect(how.textContent).toMatch(/Mastermind a whole\s+point/);
    const text = document.querySelector('.practice-profile')!.textContent!;
    expect(text).toMatch(/Practice profile/);
    expect(text).not.toMatch(/\bIQ\b|intelligen|abilit/i);
  });

  it('with no data at all, every spoke is dashed and the sentence says what to do', () => {
    const svg = show(emptyProfile(0));
    expect(svg.querySelectorAll('.pp-spoke-empty')).toHaveLength(7);
    expect(svg.querySelectorAll('.pp-series')).toHaveLength(0);
    expect(screen.getByText(/Play at least 5 puzzles in a category/)).toBeTruthy();
  });
});
