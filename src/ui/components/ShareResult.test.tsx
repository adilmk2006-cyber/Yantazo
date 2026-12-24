// @vitest-environment jsdom
/** The share dialog (Phase 9.5): copying, the select-by-hand fallback, the optional challenge link, never one for a heist, and the picture's buttons. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../../App';
import { GENERATORS } from '../../engine/generators';
import type { Challenge } from '../../state/challenges';
import { dailyRefs } from '../../state/daily';
import { heistPlan, isoWeekId } from '../../state/heist';
import { startHeist } from '../../state/heistPlay';
import { todayString } from '../../state/progress';
import { cardText, resultCard } from '../../state/shareCard';
import { readChallengeCode } from '../../state/share';
import { setStorageBackend } from '../../state/storage';
import type { KeyValueStore } from '../../state/storage';
import { GameProvider, useGame } from '../GameContext';
import { ShareResult } from './ShareResult';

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
let copied: string[];
beforeEach(() => {
  store = new MapStore();
  setStorageBackend(store);
  window.scrollTo = () => {};
  copied = [];
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void copied.push(t) } });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'share');
  Reflect.deleteProperty(navigator, 'canShare');
});
const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })));
const text = () => (screen.getByLabelText('Result as text') as HTMLTextAreaElement).value;

const results = [
  { outcome: 'correct' as const, hints: 0, secs: 30 },
  { outcome: 'incorrect' as const, hints: 1, secs: 45 },
];
const card = resultCard('Endless', 9000, results);
const candidates = GENERATORS.slice(0, 2).map((g, i) => ({
  ref: { generator: g.id, version: g.version, difficulty: 2 as const, seed: `s${i}` },
  title: `Title ${i}`,
  category: g.category,
  difficulty: 2 as const,
  result: results[i],
}));
const Toasts = () => (
  <p data-testid="toasts">
    {useGame()
      .toasts.map((t) => t.title)
      .join('|')}
  </p>
);
const show = async (withCandidates: boolean) => {
  render(
    <GameProvider>
      <ShareResult card={card} candidates={withCandidates ? candidates : null} />
      <Toasts />
    </GameProvider>,
  );
  await click(/Share result/);
};

describe('the share dialog', () => {
  it('copies the text; the picture has the same words as its description', async () => {
    await show(true);
    expect(text()).toBe(cardText(card));
    await click('Copy text');
    expect(copied).toEqual([cardText(card)]);
    expect(screen.getByRole('img').getAttribute('alt')).toBe(cardText(card));
    expect(screen.getByRole('img').getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
    expect(store.getItem('mindvault.v1.challenges')).toBeNull(); // no link, so nothing to remember
  });
  it('without a clipboard the text is selected for copying by hand', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } });
    await show(false);
    await click('Copy text');
    expect(screen.getByText(/The text is selected/)).toBeTruthy();
    const box = screen.getByLabelText('Result as text') as HTMLTextAreaElement;
    expect(box.selectionEnd - box.selectionStart).toBe(box.value.length);
  });
  it('can add a challenge link, and remembers the challenge once it was copied', async () => {
    await show(true);
    fireEvent.click(screen.getByRole('switch', { name: /Add a challenge link/ }));
    const line = text().split('\n').at(-1)!;
    expect(line).toMatch(/^Can you beat it\? http.*#\/challenge\//);
    const read = readChallengeCode(line.split('#/challenge/')[1]);
    expect(read.ok && read.link).toMatchObject({ kind: 'challenge', refs: candidates.map((c) => c.ref), results });
    expect(store.getItem('mindvault.v1.challenges')).toBeNull();
    await click('Copy text');
    expect(copied[0]).toContain(line);
    expect(JSON.parse(store.getItem('mindvault.v1.challenges')!) as Challenge[]).toMatchObject([{ role: 'sent', mine: results }]);
  });
  it('says so when the browser cannot draw the picture', async () => {
    vi.stubGlobal(
      'Image',
      class {
        onerror: (() => void) | null = null;
        set src(_: string) {
          queueMicrotask(() => this.onerror?.());
        }
      },
    );
    await show(false);
    await click('Download picture');
    await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
    expect(screen.getByTestId('toasts').textContent).toBe('Your browser could not make the picture');
    vi.unstubAllGlobals();
  });
  it('offers Share only where the browser can share files', async () => {
    await show(false);
    expect(screen.queryByRole('button', { name: 'Share picture' })).toBeNull();
    cleanup();
    Object.defineProperty(navigator, 'share', { configurable: true, value: async () => undefined });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    await show(false);
    expect(screen.getByRole('button', { name: 'Share picture' })).toBeTruthy();
  });
});

describe('where results can be shared', () => {
  const open = async (hash: string) => {
    window.location.hash = hash;
    render(<App />);
    await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  };
  it('a finished Daily, with the streak', async () => {
    const date = todayString();
    const detail = [{ h: 1, t: 61 }, { h: 0, t: 5 }, null, { h: 2, t: 90 }, { h: 0, t: 7 }];
    const day = { date, results: ['correct', 'correct', 'skipped', 'revealed', 'incorrect'], completed: true, xp: 10, refs: dailyRefs(date), detail };
    store.setItem('mindvault.v1.daily', JSON.stringify([day]));
    await open('#/daily');
    await click(/Share result/);
    expect(text().split('\n')[1]).toBe('🟨🟩⬜🟥🟥  2/5 · 3 hints · 2:43');
    expect(screen.getByRole('switch', { name: /Add a challenge link/ })).toBeTruthy();
  });
  it('not before the Daily is finished', async () => {
    const date = todayString();
    store.setItem('mindvault.v1.daily', JSON.stringify([{ date, results: ['correct', null, null, null, null], completed: false, xp: 10, refs: dailyRefs(date) }]));
    await open('#/daily');
    expect(screen.queryByRole('button', { name: /Share result/ })).toBeNull();
  });
  it('an opened heist, without any challenge link', async () => {
    const id = isoWeekId(new Date());
    const h = startHeist(heistPlan(id), Date.now());
    const done = { ...h, results: h.results.map((r) => ({ ...r, status: 'solved', timeMs: 60_000 })), completedAt: Date.now() };
    store.setItem('mindvault.v1.heists', JSON.stringify({ weekly: [done], practice: null }));
    await open(`#/heist/${id}/opened`);
    await click(/Share result/);
    const dialog = screen.getByRole('dialog', { name: 'Share result' });
    expect(text()).toContain('Vault opened');
    expect(within(dialog).queryByRole('switch')).toBeNull();
    expect(text()).not.toMatch(/http|#\//);
  });
});
