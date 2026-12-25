// @vitest-environment jsdom
/**
 * Phase 6d — Progress (level ring, personal bests, small multiples, solving
 * time), achievement badges (one per achievement; locked and unlocked told
 * apart in words), History filters and the "unavailable after an update"
 * state, Settings' confirmation dialogs, the Daily "day complete" state and
 * the heist key ring.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App';
import { ACHIEVEMENTS, emptyProfile, todayString } from '../../state/progress';
import { BADGE_IDS } from '../art/AchievementBadge';
import { GENERATORS } from '../../engine/generators';
import { buildPuzzle } from '../../engine/registry';
import { dailyRefs } from '../../state/daily';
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
const put = (k: string, v: unknown) => store.setItem(`mindvault.v1.${k}`, JSON.stringify(v));
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
});
afterEach(() => cleanup());
const open = async (hash: string) => {
  window.location.hash = hash;
  render(<App />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
};

/** Some real recent puzzles: solved, missed, and one whose generator version has moved on. */
function recentFixture() {
  const out: unknown[] = [];
  const defs = GENERATORS.filter((g) => ['visual.matrix', 'logic.implication', 'spatial.rotation', 'visual.analogy'].includes(g.id));
  defs.forEach((def, k) => {
    const p = buildPuzzle(def, `h6d-${k}`, 1);
    out.push({
      ref: { generator: p.generator, version: k === 3 ? p.version + 99 : p.version, difficulty: 1, seed: p.seed },
      title: p.title,
      family: p.family,
      category: p.category,
      outcome: k === 1 ? 'incorrect' : 'correct',
      hintsUsed: 0,
      timeMs: 10000 + k * 5000,
      at: Date.now() - k * 1000,
      replay: false,
    });
  });
  return out as { title: string; category: string; outcome: string }[];
}

describe('achievement badges', () => {
  it('every achievement has its own badge glyph', () => {
    for (const a of ACHIEVEMENTS) expect(BADGE_IDS).toContain(a.id);
  });
  it('shows earned badges with the unlock date and locked ones as Locked', async () => {
    put('profile', { ...emptyProfile(0), achievements: { 'first-solve': new Date(2026, 11, 20).getTime() } });
    await open('#/dashboard');
    const grid = document.querySelector('.badge-grid')!;
    expect(grid.querySelectorAll('li')).toHaveLength(ACHIEVEMENTS.length);
    const first = [...grid.querySelectorAll('li')].find((li) => li.textContent!.includes('First Lock Picked'))!;
    expect(first.className).toContain('is-earned');
    expect(first.textContent).toMatch(/Unlocked .*2026/);
    const locked = grid.querySelectorAll('li.is-locked');
    expect(locked).toHaveLength(ACHIEVEMENTS.length - 1);
    for (const l of locked) {
      expect(l.textContent).toContain('Locked');
      expect(l.querySelector('.badge-lock')).toBeTruthy();
    }
  });
});

describe('Progress', () => {
  it('has the level ring, personal bests, a small multiple per category and the solving-time strips', async () => {
    put('recent', recentFixture());
    await open('#/dashboard');
    expect(screen.getByRole('img', { name: /Level 1: 0 of 50 XP towards level 2/ })).toBeTruthy();
    expect(document.querySelectorAll('.records .record-plaque').length).toBeGreaterThanOrEqual(6);
    // a tier's name is one long word and may shrink to fit its plaque; numbers keep their size
    for (const v of document.querySelectorAll('.records .rp-value')) expect(v.classList.contains('is-word'), v.textContent!).toBe(!/\d/.test(v.textContent!));
    expect(document.querySelectorAll('.small-multiples .stat-card').length).toBeGreaterThanOrEqual(7);
    expect(screen.getAllByRole('img', { name: /Accuracy by tier/ }).length).toBeGreaterThanOrEqual(7);
    expect(screen.getAllByRole('img', { name: /median .* fastest/ }).length).toBeGreaterThan(0);
  });
});

describe('History', () => {
  it('filters by outcome and category and marks puzzles that can no longer be rebuilt', async () => {
    const rec = recentFixture();
    put('recent', rec);
    await open('#/history');
    const list = () => document.querySelector('.history-list')!;
    expect(list().querySelectorAll('li')).toHaveLength(4);
    // one generator version has moved on: no replay, an explicit state instead
    const stale = [...list().querySelectorAll('li')].find((li) => li.textContent!.includes(rec[3].title))!;
    expect(stale.textContent).toContain('Unavailable after an update');
    expect(within(stale as HTMLElement).queryByRole('link', { name: /Replay/ })).toBeNull();
    expect(list().querySelectorAll('a[href^="#/replay/"]')).toHaveLength(3);
    fireEvent.click(screen.getByRole('radio', { name: 'Missed' }));
    expect(list().querySelectorAll('li')).toHaveLength(1);
    expect(list().textContent).toContain(rec[1].title);
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Outcome' })).getByRole('radio', { name: 'All' }));
    const calm = rec.find((r) => !rec.some((x) => x.category === r.category && x.outcome === 'incorrect'))!.category;
    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), { target: { value: calm } });
    expect([...list().querySelectorAll('li')].every((li) => li.className.includes(`cat-${calm}`))).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Missed' }));
    expect(screen.getByText('Nothing matches these filters')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(list().querySelectorAll('li')).toHaveLength(4);
  });
});

describe('Settings', () => {
  it('groups the controls and asks before deleting, naming what will be lost', async () => {
    put('profile', { ...emptyProfile(0), xp: 500 });
    await open('#/settings');
    for (const g of ['Display', 'Accessibility', 'Gameplay', 'Data']) expect(screen.getByRole('heading', { name: g })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    expect(JSON.parse(store.getItem('mindvault.v1.settings')!).textSize).toBe('large');
    fireEvent.click(screen.getByRole('button', { name: /Reset all progress/ }));
    const d = screen.getByRole('dialog', { name: 'Reset all progress?' });
    expect(d.textContent).toMatch(/statistics and XP, achievements, saved puzzles/);
    fireEvent.click(within(d).getByRole('button', { name: 'Keep my progress' }));
    expect(JSON.parse(store.getItem('mindvault.v1.profile')!).xp).toBe(500);
    fireEvent.click(screen.getByRole('button', { name: /Reset all progress/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete everything' }));
    expect(JSON.parse(store.getItem('mindvault.v1.profile') ?? '{"xp":0}').xp).toBe(0);
  });
});

describe('Daily', () => {
  it('shows the five pips and a day-complete state once the day is done', async () => {
    const date = todayString();
    put('daily', [{ date, results: ['correct', 'correct', 'incorrect', 'skipped', 'correct'], completed: true, xp: 31, refs: dailyRefs(date) }]);
    await open('#/daily');
    const pips = screen.getByRole('list', { name: 'Today’s puzzles' });
    expect(pips.querySelectorAll('li')).toHaveLength(5);
    expect(pips.textContent).toContain('Puzzle 3, Analyst: missed');
    expect(screen.getByRole('status').textContent).toContain('Day complete');
    expect(document.querySelector('.day-summary')!.textContent).toContain('+31');
  });

  const saved = () => JSON.parse(store.getItem('mindvault.v1.daily')!)[0] as { results: (string | null)[]; completed: boolean };
  const reveal = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Reveal answer' }));
    const sure = within(document.body).queryByRole('alertdialog');
    if (sure) fireEvent.click(within(sure).getByRole('button', { name: /Reveal/ }));
  };

  it('keeps the result and the explanation on screen after a first attempt', async () => {
    await open('#/daily');
    fireEvent.click(screen.getByRole('button', { name: /^Start/ }));
    reveal();
    expect(document.querySelector('.pill-replay')).toBeNull();
    expect(saved().results).toEqual(['revealed', null, null, null, null]);
    expect(document.querySelector('.result-head')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Submit answer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Next daily puzzle/ }));
    expect(document.querySelector('.session-count')!.textContent).toBe('Puzzle 2 / 5');
    expect(document.querySelector('.result-head')).toBeNull();
  });

  it('passes over a puzzle that an update retired, and a replay changes nothing', async () => {
    const date = todayString();
    const refs = dailyRefs(date).map((r, i) => (i === 3 || i === 4 ? { ...r, version: r.version + 99 } : r));
    put('daily', [{ date, results: ['correct', null, null, null, null], completed: false, xp: 5, refs }]);
    await open('#/daily');
    fireEvent.click(screen.getByRole('button', { name: 'Continue with puzzle 2' }));
    reveal();
    fireEvent.click(screen.getByRole('button', { name: /Next daily puzzle/ }));
    reveal();
    expect(saved()).toMatchObject({ results: ['correct', 'revealed', 'revealed', null, null], completed: true });
    fireEvent.click(screen.getByRole('button', { name: /Back to the daily overview/ }));
    fireEvent.click(screen.getAllByRole('button', { name: /^Replay/ })[0]);
    expect(document.querySelector('.pill-replay')).toBeTruthy();
    reveal();
    expect(document.querySelector('.result-head')).toBeTruthy();
    expect(saved().results[0]).toBe('correct');
  });
});
