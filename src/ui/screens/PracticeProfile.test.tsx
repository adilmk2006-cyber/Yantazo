// @vitest-environment jsdom
/**
 * Practice profile in the UI (Phase 9.3): the three views, stepping through
 * saved weeks and months, "not enough data" against blind spots, the
 * accessible table and image label, keyboard focus showing exact values, the
 * moving shape and its reduced-motion path, 12 labels on a phone, the recap
 * cards on Home, and the wording.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from '../../App';
import { GameProvider } from '../GameContext';
import { RecapCards } from '../components/RecapCards';
import { inside, labelLayout, overlaps } from '../charts/radar';
import { PracticeProfile } from './PracticeProfile';
import type { Category, Difficulty } from '../../engine/types';
import { CATEGORIES, CATEGORY_INFO, WING_CATEGORIES } from '../../engine/types';
import type { AttemptRecord, Profile } from '../../state/progress';
import { emptyProfile, recordAttempt, rollProfile } from '../../state/progress';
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
  window.location.hash = '#/';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const NOW = new Date(2027, 2, 31, 12); // a Wednesday
const ago = (k: number) => new Date(2027, 2, 31 - k, 12);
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
/**
 * This week: logic 4 at Mastermind, half solved (50); fluid 2 (not enough);
 * grids 3 Analyst solves (50). The week before: logic 4 at Mastermind, all
 * solved (100). 40 days ago: visual 6 at Initiate, all solved (25).
 */
function fixture(): Profile {
  let p = emptyProfile(ago(80).getTime());
  const add = (n: number, k: number, c: Category, d: Difficulty, ok: (i: number) => boolean = () => true) => {
    for (let i = 0; i < n; i++) p = recordAttempt(p, rec(c, d, ok(i)), ago(k)).profile;
  };
  add(6, 40, 'visual', 1);
  add(4, 9, 'logic', 4);
  add(4, 1, 'logic', 4, (i) => i % 2 === 0);
  add(2, 1, 'fluid', 2);
  add(3, 0, 'grids', 2);
  return rollProfile(p, NOW);
}
function show(p: Profile) {
  render(
    <GameProvider>
      <PracticeProfile profile={p} now={NOW} />
    </GameProvider>,
  );
  return chart();
}
const chart = () => document.querySelector('svg.pp-svg')!;
const rows = () => [...document.querySelectorAll('.sr-only > table.pp-table tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent));
const row = (name: string) => rows().find((r) => r[0] === name);
const facts = () => [...document.querySelectorAll('.practice-profile .pp-facts > div')].map((d) => [...d.children].map((c) => c.textContent).join(': '));
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const button = (name: string) => screen.getByRole('button', { name });

describe('the three views', () => {
  it('Week: solid shape against the 7 days before, with dates, facts and a table', () => {
    const svg = show(fixture());
    expect(screen.getByRole('tab', { name: 'Week' }).getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('.pp-range')!.textContent).toBe('Last 7 days25–31 Mar 2027compared with the 7 days before (18–24 Mar 2027)');
    expect(row('Logic & Deduction')).toEqual(['Logic & Deduction', '50', '4', '100']);
    expect(row('Fluid Reasoning')).toEqual(['Fluid Reasoning', 'not enough data (2 of 3 first attempts)', '2', 'not played']);
    expect(row('Visual Patterns')).toEqual(['Visual Patterns', 'blind spot, not played', '0', 'not played']);
    expect(svg.querySelectorAll('.pp-mark-main')).toHaveLength(1);
    expect(svg.querySelectorAll('.pp-mark-compare')).toHaveLength(1);
    expect(facts()).toEqual([
      'Strongest: Logic & Deduction (50)',
      'Biggest change: Logic & Deduction, down 50 (100 to 50)',
      expect.stringMatching(/^Blind spots: Visual Patterns, .* — not played in this period$/),
    ]);
  });
  it('Month and All time use their own periods and the same numbers', () => {
    show(fixture());
    tab('Month');
    expect(row('Logic & Deduction')).toEqual(['Logic & Deduction', '75', '8', 'not played']);
    expect(row('Visual Patterns')).toEqual(['Visual Patterns', 'blind spot, not played', '0', '25']);
    tab('All time');
    expect(document.querySelector('.pp-range')!.textContent).toContain('Since 10 Jan 2027');
    expect(row('Visual Patterns')!.slice(0, 3)).toEqual(['Visual Patterns', '25', '6']);
    expect(screen.queryByRole('button', { name: /Previous/ })).toBeNull();
    expect(facts()[1]).toBe('Weakest: Visual Patterns (25)');
  });
  it('opens on all time when nothing was played this week', () => {
    show(emptyProfile(ago(3).getTime()));
    expect(screen.getByRole('tab', { name: 'All time' }).getAttribute('aria-selected')).toBe('true');
    expect(chart().querySelectorAll('.pp-blind')).toHaveLength(7);
    expect(chart().querySelectorAll('.pp-series')).toHaveLength(0);
    expect(facts()[0]).toMatch(/Play at least 5 puzzles in a category/);
  });
});

describe('not enough data against blind spots', () => {
  it('draws a dotted spoke for the first and a crossed-out eye for the second, never a zero', () => {
    const svg = show(fixture());
    expect([...svg.querySelectorAll('.pp-spoke')].map((l) => l.getAttribute('data-state'))).toEqual(CATEGORIES.map((c) => (c === 'logic' ? 'ok' : c === 'fluid' ? 'few' : 'none')));
    expect(svg.querySelectorAll('.pp-spoke-few')).toHaveLength(1);
    expect(svg.querySelectorAll('.pp-blind')).toHaveLength(5);
    const legend = document.querySelector('.pp-legend')!.textContent!;
    expect(legend).toContain('Not enough data (fewer than 3 first attempts)');
    expect(legend).toContain('Blind spot (not played)');
  });
});

describe('history', () => {
  it('steps back and forward through saved weeks and stops at both ends', () => {
    show(fixture());
    const title = () => document.querySelector('.pp-range strong')!.textContent;
    expect(button('Next week').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button('Next week'));
    expect(title()).toBe('Last 7 days');
    fireEvent.click(button('Previous week'));
    expect(title()).toBe('Week of 22 Mar 2027'); // logic was played on the 22nd
    expect(row('Logic & Deduction')!.slice(1, 3)).toEqual(['100', '4']);
    expect(document.querySelector('.pp-range')!.getAttribute('aria-live')).toBe('polite');
    for (let i = 0; i < 20; i++) fireEvent.click(button('Previous week'));
    expect(button('Previous week').getAttribute('aria-disabled')).toBe('true');
    expect(title()).toBe('Week of 4 Jan 2027'); // the player started on 10 January
    fireEvent.click(button('Next week'));
    expect(title()).toBe('Week of 11 Jan 2027');
    tab('Month');
    expect(title()).toBe('Last 30 days');
    fireEvent.click(button('Previous month'));
    expect(title()).toBe('February 2027');
    expect(row('Visual Patterns')!.slice(1, 3)).toEqual(['25', '6']);
  });
});

describe('sections', () => {
  it('switches between Endless (7 axes), the Curiosity Wing (5) and All (12)', () => {
    show(fixture());
    const group = screen.getByRole('group', { name: 'Categories shown' });
    fireEvent.click(within(group).getByRole('button', { name: 'Curiosity Wing' }));
    expect(chart().querySelectorAll('.pp-spoke')).toHaveLength(WING_CATEGORIES.length);
    expect(row('Grid Classics')!.slice(1, 3)).toEqual(['50', '3']);
    expect(within(group).getByRole('button', { name: 'Curiosity Wing' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(group).getByRole('button', { name: 'All' }));
    expect(chart().querySelectorAll('.pp-spoke')).toHaveLength(CATEGORIES.length + WING_CATEGORIES.length);
    expect(chart().querySelectorAll('.pp-label')).toHaveLength(12);
  });
  it('keeps all 12 labels apart, inside the drawing and readable on a 390 px phone', () => {
    const cats = [...CATEGORIES, ...WING_CATEGORIES];
    const boxes = cats.map((c, i) => labelLayout(CATEGORY_INFO[c].short, i, cats.length).box);
    boxes.forEach((a, i) => {
      expect(inside(a), cats[i]).toBe(true);
      boxes.slice(i + 1).forEach((b, k) => expect(overlaps(a, b), `${cats[i]} / ${cats[i + 1 + k]}`).toBe(false));
    });
  });
});

describe('accessibility', () => {
  it('has an image with a summary label and a hidden table with the same numbers', () => {
    const svg = show(fixture());
    expect(svg.getAttribute('role')).toBe('img');
    const label = svg.getAttribute('aria-label')!;
    expect(label).toContain('Practice profile, Endless, Last 7 days, 25–31 Mar 2027');
    expect(label).toContain('Logic 50 (before: 100)');
    expect(label).toContain('Visual blind spot, not played');
    const table = document.querySelector('.sr-only > table.pp-table')!;
    expect(table.querySelector('caption')!.textContent).toContain('Endless, Last 7 days');
    expect([...table.querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['Category', 'Last 7 days', 'First attempts', 'The 7 days before']);
    expect(rows()).toHaveLength(7);
  });
  it('keyboard focus on a label shows a tooltip with the exact values', () => {
    show(fixture());
    const spots = [...document.querySelectorAll<HTMLButtonElement>('.pp-hotspot')];
    expect(spots).toHaveLength(7);
    const logic = spots.find((b) => b.getAttribute('aria-label')!.startsWith('Logic & Deduction'))!;
    act(() => logic.focus());
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('Logic & Deduction: 50 from 4 first attempts. The 7 days before: 100 from 4 first attempts.');
    expect(logic.getAttribute('aria-describedby')).toBe(tip.id);
    act(() => logic.blur());
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => spots.find((b) => b.getAttribute('aria-label')!.startsWith('Visual'))!.focus());
    expect(screen.getByRole('tooltip').textContent).toBe('Visual Patterns: blind spot, not played. The 7 days before: not played.');
  });
  it('explains the calculation in plain words, and never speaks of IQ, intelligence or ability', () => {
    show(fixture());
    const how = screen.getByText('How is this calculated?').closest('details')!;
    expect(how.textContent).toMatch(/first attempt earns between 0 and 1 point/);
    expect(how.textContent).toMatch(/three views use this same sum/);
    expect(document.querySelector('.practice-profile')!.textContent).not.toMatch(/\bIQ\b|intelligen|abilit/i);
  });
});

describe('motion', () => {
  const markAt = () => document.querySelector('.pp-mark-main')?.getAttribute('cy');
  it('moves the shape smoothly from one period to the next', async () => {
    show(fixture());
    const before = markAt();
    fireEvent.click(button('Previous week'));
    expect(markAt()).toBe(before); // still at the old place in the first frame
    await waitFor(() => expect(markAt()).not.toBe(before));
    const logic = CATEGORIES.indexOf('logic');
    const end = (160 - 100 * Math.cos((2 * Math.PI * logic) / 7)).toFixed(3);
    await waitFor(() => expect(Number(markAt()).toFixed(3)).toBe(end), { timeout: 2000 });
  });
  it('changes at once, with no entrance, under reduced motion', () => {
    store.setItem('mindvault.v1.settings', JSON.stringify({ reducedMotion: 'on' }));
    const svg = show(fixture());
    expect(svg.classList.contains('pp-animate')).toBe(false);
    expect(svg.getAttribute('data-motion')).toBe('reduced');
    const before = markAt();
    fireEvent.click(button('Previous week'));
    expect(markAt()).not.toBe(before);
  });
});

describe('recaps on Home', () => {
  const open = (now: Date) =>
    render(
      <GameProvider>
        <RecapCards now={now} />
      </GameProvider>,
    );
  it('shows last week once, with its facts, until it is dismissed', () => {
    store.setItem('mindvault.v1.profile', JSON.stringify(fixture()));
    store.setItem('mindvault.v1.meta', JSON.stringify({ recapMonth: '2027-02' }));
    open(NOW);
    const card = screen.getByRole('article', { name: 'Your week' });
    expect(card.textContent).toContain('22–28 Mar 2027');
    expect(card.textContent).toContain('StrongestLogic & Deduction (100)');
    expect(card.textContent).toContain('Puzzles solved4 of 4 first attempts');
    expect(card.textContent).toMatch(/Blind spotsVisual Patterns, .* and \d+ more/);
    expect(card.textContent).toContain('Daily streak0 days');
    expect(card.querySelector('svg.pp-svg')!.getAttribute('aria-label')).toContain('Week of 22 Mar 2027');
    expect(within(card).queryByRole('button', { name: 'Share' })).toBeNull();
    fireEvent.click(within(card).getByRole('button', { name: 'Dismiss your week' }));
    expect(screen.queryByRole('article')).toBeNull();
    cleanup();
    open(NOW);
    expect(screen.queryByRole('article')).toBeNull();
    expect(JSON.parse(store.getItem('mindvault.v1.meta')!)).toMatchObject({ recapWeek: '2027-W12', recapMonth: '2027-02' });
  });
  it('shows last month with a Share button that copies names and values only', async () => {
    store.setItem('mindvault.v1.profile', JSON.stringify(fixture()));
    const writeText = vi.fn(async (_: string) => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    open(NOW);
    const card = screen.getByRole('article', { name: 'Your month' });
    expect(card.textContent).toContain('1–28 Feb 2027');
    await act(async () => fireEvent.click(within(card).getByRole('button', { name: 'Share' })));
    expect(writeText).toHaveBeenCalledWith('MINDVAULT · My practice · February 2027\nVisual Patterns 25\nPractice statistics from 0 to 100');
    // without a clipboard, the text can be selected by hand
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    await act(async () => fireEvent.click(within(card).getByRole('button', { name: 'Share' })));
    expect((screen.getByLabelText('Text to copy') as HTMLTextAreaElement).value).toContain('Visual Patterns 25');
  });
  it('a visit after a break saves the finished weeks, and an old profile is moved over and stored', () => {
    const old = JSON.parse(JSON.stringify(emptyProfile(new Date(2026, 0, 1).getTime()))) as { categories: Record<string, Record<string, unknown>>; estimatedBefore?: unknown };
    delete old.estimatedBefore;
    for (const c of Object.values(old.categories)) delete c.log;
    Object.assign(old.categories.logic, { attempts: 50, correct: 30, byDifficulty: { 2: { attempts: 50, correct: 30 } }, tiered: [] });
    store.setItem('mindvault.v1.profile', JSON.stringify(old));
    render(<App />);
    const saved = JSON.parse(store.getItem('mindvault.v1.profile')!) as Profile;
    expect(saved.categories.logic.log.total).toEqual({ n: 50, w: 15 });
    expect(saved.estimatedBefore).toBeGreaterThan(9000);
    expect(saved.categories.visual.log.weeks).toHaveLength(12);
  });
});
