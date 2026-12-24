// @vitest-environment jsdom
/** The first-time tour in the UI (Phase 9.7): offered once, skipped, finished, replayed, never over a shared link, keyboard only, and nothing recorded. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../../App';
import { regeneratePuzzle } from '../../engine/registry';
import { emptyProfile } from '../../state/progress';
import { puzzleCode } from '../../state/share';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';
import { TOUR_REF } from '../../state/tour';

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
const tour = () => (JSON.parse(store.getItem('mindvault.v1.meta') ?? '{}') as { tour?: string }).tour;
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
});
afterEach(() => cleanup());
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const open = async (hash: string) => {
  cleanup();
  window.location.hash = hash;
  render(<App />);
  await settle();
};
const click = async (name: string | RegExp) => {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name })));
  await settle();
};
const offered = () => screen.queryByRole('heading', { name: 'Take a 1-minute tour?' }) !== null;
const puzzle = regeneratePuzzle(TOUR_REF)!;
const right = puzzle.answer.type === 'choice' ? puzzle.answer.correct : '';
/** Everything saved except the note about the tour itself. */
const saved = () => Object.fromEntries([...store.map].filter(([k]) => !k.endsWith('.meta')));

describe('the offer', () => {
  it('is on Home at the first launch, waits until answered, and never returns after a skip', async () => {
    await open('#/');
    expect(offered()).toBe(true);
    await open('#/');
    expect(offered()).toBe(true);
    await click('Skip the tour');
    expect(offered()).toBe(false);
    expect(tour()).toBe('done');
    await open('#/');
    expect(offered()).toBe(false);
  });
  it('is not made to someone who has already played', async () => {
    const p = emptyProfile(Date.now());
    p.categories.logic.attempts = 3;
    store.setItem('mindvault.v1.profile', JSON.stringify(p));
    store.setItem('mindvault.v1.meta', JSON.stringify({ backupDay: 5 })); // saved before the tour existed
    await open('#/');
    expect(offered()).toBe(false);
  });
  it('never covers a shared puzzle or a challenge link, and is made afterwards', async () => {
    await open(`#/p/${puzzleCode(puzzle)}`);
    expect(offered()).toBe(false);
    fireEvent.click(screen.getAllByRole('radio')[0]);
    await click('Submit answer');
    await open('#/challenge/broken');
    expect(offered()).toBe(false);
    await open('#/');
    expect(offered()).toBe(true); // although a shared puzzle has been played by now
  });
});

describe('the tour', () => {
  it('runs with the keyboard focus on each page, ends with the guided puzzle, and records nothing', async () => {
    await open('#/');
    const before = saved();
    await act(async () => void (window.location.hash = '#/tour'));
    await settle();
    const text: string[] = [];
    for (let i = 1; i <= 5; i++) {
      expect(screen.getByText(`Step ${i} of 6`)).toBeTruthy();
      const h = screen.getByRole('heading', { level: 1 });
      expect(document.activeElement).toBe(h);
      text.push(document.querySelector('main')!.textContent!);
      await click(i < 5 ? /^Next/ : /Try a puzzle/);
    }
    for (const must of ['not an IQ test', 'Endless', 'Mysteries', 'Hints', 'Reveal answer', 'Skip', 'XP', 'Settings']) expect(text.join(' '), must).toContain(must);
    expect(screen.getByText('Step 6 of 6')).toBeTruthy();
    const pointsAt = () => document.querySelector('.tour-play')!.className.match(/point-(\w+)/)![1];
    expect(pointsAt()).toBe('prompt');
    await click('Show me the next part');
    expect(pointsAt()).toBe('options');
    await click('Show me the next part');
    expect(pointsAt()).toBe('hint');
    expect(screen.queryByRole('button', { name: 'Show me the next part' })).toBeNull();
    // no way to save, share or skip the guided puzzle itself
    expect(screen.queryByRole('button', { name: /Save puzzle/ })).toBeNull();
    await click(/\(0\/3\)/);
    fireEvent.click(screen.getAllByRole('radio').find((r) => (r as HTMLInputElement).value === right)!);
    await click('Submit answer');
    expect(pointsAt()).toBe('explanation');
    expect(screen.getByText('Correct!')).toBeTruthy();
    expect(screen.getByText('Not recorded')).toBeTruthy();
    expect(screen.queryByText(/XP$/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Share/ })).toBeNull();
    await click(/Finish the tour/);
    expect(window.location.hash).toBe('#/');
    expect(offered()).toBe(false);
    expect(tour()).toBe('done');
    expect(saved()).toEqual(before);
  });
  it('a wrong or revealed guided puzzle is not recorded either', async () => {
    for (const how of ['wrong', 'reveal']) {
      await open('#/tour');
      const before = saved();
      for (let i = 1; i <= 5; i++) await click(i < 5 ? /^Next/ : /Try a puzzle/);
      if (how === 'wrong') {
        fireEvent.click(screen.getAllByRole('radio').find((r) => (r as HTMLInputElement).value !== right)!);
        await click('Submit answer');
      } else {
        await click(/Reveal answer/);
        await click('Reveal');
      }
      expect(screen.getByText('Not recorded')).toBeTruthy();
      expect(saved(), how).toEqual(before);
    }
  });
  it('can be left at any page, and replayed from Settings', async () => {
    await open('#/tour');
    await click(/^Next/);
    await click('Back');
    expect(screen.getByText('Step 1 of 6')).toBeTruthy();
    await click('Skip the tour');
    expect(tour()).toBe('done');
    await open('#/settings');
    expect(screen.getByRole('link', { name: /Replay tutorial/ }).getAttribute('href')).toBe('#/tour');
    await open('#/tour');
    expect(screen.getByText('Step 1 of 6')).toBeTruthy();
  });
  it('every control is a real button, link or option, so the keyboard reaches it', async () => {
    await open('#/tour');
    for (let i = 1; i <= 6; i++) {
      const main = document.querySelector('main')!;
      for (const el of main.querySelectorAll<HTMLElement>('.tour *, .tour-bar *, .tour-coach *')) {
        if (el.onclick || el.getAttribute('role') === 'button') expect(['BUTTON', 'A', 'INPUT']).toContain(el.tagName);
      }
      for (const b of main.querySelectorAll<HTMLElement>('button, a[href]')) expect(b.tabIndex).toBeGreaterThanOrEqual(0);
      if (i < 6) await click(i < 5 ? /^Next/ : /Try a puzzle/);
    }
  });
});
